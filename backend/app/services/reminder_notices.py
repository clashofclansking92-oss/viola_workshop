"""Pianificazione degli avvisi ai clienti per i promemoria di manutenzione.

`plan` decide sia cosa mostrare nella pagina Promemoria sia cosa inviare: in questo modo lo
stato visualizzato coincide sempre con il comportamento dell'invio automatico.
"""

import datetime as dt
import logging
from collections.abc import Iterable
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models import Customer, MaintenanceReminder, WhatsAppMessage, WorkOrder, WorkshopSettings
from app.models.enums import WORK_ORDER_OPEN_STATUSES
from app.services.messages import whatsapp_phone
from app.services.reminders import DUE_SOON_KM

logger = logging.getLogger("officina.avvisi")

# Non si avvisa per manutenzioni scadute da troppo tempo (es. alla prima attivazione).
REMINDER_MAX_LATE_DAYS = 30
# Tra il primo avviso e il secondo (a scadenza superata) passa almeno una settimana.
REPEAT_GAP_DAYS = 7


@dataclass
class Notice:
    key: str
    # programmato, inviato, inviato_manuale, errore, in_invio (esito incerto), bloccato,
    # da_reinviare, disattivato, non_previsto
    status: str = "non_previsto"
    reason: str = ""
    send_date: dt.date | None = None
    channel: str | None = None
    sent_at: dt.datetime | None = None
    error: str = ""
    blocked: bool = False
    due: bool = False


def contacts(c: Customer, settings: Settings) -> tuple[str, str]:
    """Recapiti (WhatsApp, email) utilizzabili per l'invio automatico; vuoti se non disponibili."""
    phone = whatsapp_phone(c.phone, settings.default_phone_prefix) or ""
    return (
        phone if settings.whatsapp_configured and c.whatsapp_consent else "",
        c.email if settings.email_enabled and c.email_consent else "",
    )


def _block_reason(c: Customer, settings: Settings) -> str:
    if any(contacts(c, settings)):
        return ""
    if not (settings.whatsapp_configured or settings.email_enabled):
        return "WhatsApp ed email non configurati"
    if (settings.whatsapp_configured and c.phone) or (settings.email_enabled and c.email):
        return "Manca il consenso del cliente"
    return "Manca un recapito utilizzabile"


def _keys(r: MaintenanceReminder) -> tuple[str, str]:
    # Se la scadenza viene riprogrammata le chiavi cambiano e i nuovi avvisi possono partire.
    first = f"reminder:{r.id}:{r.next_date}:{r.next_mileage}"
    return first, f"{first}:2"


def _row_status(row: WhatsAppMessage) -> str:
    return "inviato_manuale" if row.manual and row.status == "inviato" else row.status


def plan(
    r: MaintenanceReminder,
    sent: dict[str, WhatsAppMessage],
    last_entry: dt.date | None,
    in_shop: bool,
    ws: WorkshopSettings,
    settings: Settings,
    today: dt.date,
) -> Notice:
    first_key, second_key = _keys(r)
    first, second = sent.get(first_key), sent.get(second_key)
    last = second or first
    expired = r.next_date is not None and r.next_date < today - dt.timedelta(days=REMINDER_MAX_LATE_DAYS)

    # Secondo avviso: scadenza superata e nessun intervento dopo il primo avviso.
    repeat_date = None
    if first and not second and r.next_date and not expired:
        first_day = first.attempted_at.astimezone().date()
        if last_entry is None or last_entry < first_day:
            repeat_date = max(
                r.next_date + dt.timedelta(days=1), first_day + dt.timedelta(days=REPEAT_GAP_DAYS)
            )
    repeat_now = repeat_date is not None and repeat_date <= today

    n = Notice(key=second_key if second or repeat_now else first_key, blocked=r.auto_blocked)
    if last:
        n.status, n.error = _row_status(last), last.error
        n.channel, n.sent_at = last.channel, last.attempted_at
    if r.status != "attivo":
        return n
    if r.auto_blocked:
        n.status, n.reason = "bloccato", "Bloccato dall'officina"
        return n
    if expired:
        n.reason = "" if last else f"Scadenza superata da oltre {REMINDER_MAX_LATE_DAYS} giorni"
        return n
    if not ws.wa_auto_reminders:
        n.status = n.status if last else "disattivato"
        return n
    reason = _block_reason(r.vehicle.customer, settings)
    if last and last.status != "errore" and not repeat_now:
        n.send_date = None if reason else repeat_date
        return n
    if reason:
        n.status, n.reason = "bloccato", reason
        return n

    if repeat_now:
        n.status, n.send_date, n.due = "da_reinviare", today, True
    elif last:
        n.due = True  # errore: i nuovi tentativi sono limitati al momento dell'invio
    else:
        n.status = "programmato"
        if r.next_mileage and r.vehicle.mileage >= r.next_mileage - DUE_SOON_KM:
            n.send_date = today
        elif r.next_date:
            n.send_date = max(today, r.next_date - dt.timedelta(days=ws.wa_days_before))
        else:
            n.reason = "All'avvicinarsi dei km previsti"
        n.due = n.send_date == today
    if in_shop and n.due:
        n.due, n.reason = False, "Rimandato: veicolo in officina"
    return n


def load_notices(
    db: Session,
    reminders: Iterable[MaintenanceReminder],
    ws: WorkshopSettings,
    settings: Settings,
    today: dt.date,
) -> dict[int, Notice]:
    """Stato dell'avviso per ogni promemoria (id -> Notice), con sole tre query."""
    reminders = list(reminders)
    if not reminders:
        return {}
    vehicle_ids = {r.vehicle_id for r in reminders}
    keys = [k for r in reminders for k in _keys(r)]
    rows = db.scalars(select(WhatsAppMessage).where(WhatsAppMessage.dedupe_key.in_(keys)))
    sent = {row.dedupe_key: row for row in rows}
    last_entries = db.execute(
        select(WorkOrder.vehicle_id, func.max(WorkOrder.entry_date))
        .where(WorkOrder.vehicle_id.in_(vehicle_ids))
        .group_by(WorkOrder.vehicle_id)
    ).all()
    entries = {vehicle_id: day for vehicle_id, day in last_entries}
    in_shop = set(
        db.scalars(
            select(WorkOrder.vehicle_id).where(
                WorkOrder.vehicle_id.in_(vehicle_ids), WorkOrder.status.in_(WORK_ORDER_OPEN_STATUSES)
            )
        )
    )
    return {
        r.id: plan(r, sent, entries.get(r.vehicle_id), r.vehicle_id in in_shop, ws, settings, today)
        for r in reminders
    }


def record_manual(
    db: Session, r: MaintenanceReminder, channel: str, ws: WorkshopSettings, settings: Settings
) -> None:
    """Registra un avviso inviato a mano: sostituisce quello automatico della stessa scadenza."""
    if r.status != "attivo":
        return
    now = dt.datetime.now().astimezone()
    key = load_notices(db, [r], ws, settings, now.date())[r.id].key
    customer = r.vehicle.customer
    row = db.scalar(select(WhatsAppMessage).where(WhatsAppMessage.dedupe_key == key))
    if row is None:
        row = WhatsAppMessage(dedupe_key=key, kind="reminder", attempts=1)
        db.add(row)
    row.customer_id, row.vehicle_id = customer.id, r.vehicle_id
    row.phone = (whatsapp_phone(customer.phone, settings.default_phone_prefix) or "") if channel == "whatsapp" else ""
    row.email = customer.email if channel == "email" else ""
    row.channel, row.manual, row.status, row.error, row.attempted_at = channel, True, "inviato", "", now
    try:
        db.commit()
    except IntegrityError:
        # L'invio automatico ha registrato lo stesso avviso in questo istante: il messaggio è partito.
        db.rollback()
        logger.warning("Avviso %s già registrato dall'invio automatico", key)
