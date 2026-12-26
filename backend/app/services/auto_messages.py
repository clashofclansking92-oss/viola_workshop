"""Promemoria automatici su WhatsApp: manutenzioni in scadenza e cambio gomme stagionale."""

import datetime as dt
import logging
import threading
from collections.abc import Iterator
from dataclasses import dataclass

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, sessionmaker

from app.core.config import Settings
from app.models import (
    Customer,
    MaintenanceReminder,
    TireSet,
    Vehicle,
    WhatsAppMessage,
    WorkOrder,
    WorkshopSettings,
)
from app.models.enums import WORK_ORDER_OPEN_STATUSES
from app.services import whatsapp
from app.services.messages import reminder_due_text, whatsapp_phone
from app.services.reminders import DUE_SOON_KM

logger = logging.getLogger("officina.whatsapp")

SEND_FROM_HOUR = 9
SEND_TO_HOUR = 19
CHECK_EVERY_SECONDS = 15 * 60
TIRE_CATCH_UP_DAYS = 14
# Non si avvisa per manutenzioni scadute da troppo tempo (es. alla prima attivazione).
REMINDER_MAX_LATE_DAYS = 30
MAX_ATTEMPTS = 3
RETRY_AFTER = dt.timedelta(hours=4)


@dataclass
class Outgoing:
    key: str
    kind: str
    customer: Customer
    vehicle: Vehicle
    template: str
    params: list[str]


def workshop_contact(ws: WorkshopSettings) -> str:
    return f"{ws.workshop_name} (tel. {ws.phone})" if ws.phone else ws.workshop_name


def _customer_name(c: Customer) -> str:
    return f"{c.first_name} {c.last_name}"


def due_reminders(db: Session, ws: WorkshopSettings, settings: Settings, today: dt.date) -> Iterator[Outgoing]:
    in_shop = select(WorkOrder.vehicle_id).where(WorkOrder.status.in_(WORK_ORDER_OPEN_STATUSES))
    rows = db.scalars(
        select(MaintenanceReminder)
        .join(MaintenanceReminder.vehicle)
        .join(Vehicle.customer)
        .options(joinedload(MaintenanceReminder.vehicle).joinedload(Vehicle.customer))
        .where(
            MaintenanceReminder.status == "attivo",
            Customer.whatsapp_consent.is_(True),
            Customer.phone != "",
            # Con il veicolo già in officina l'avviso è rimandato.
            MaintenanceReminder.vehicle_id.not_in(in_shop),
        )
        .order_by(MaintenanceReminder.id)
    ).all()
    for r in rows:
        if r.next_date and r.next_date < today - dt.timedelta(days=REMINDER_MAX_LATE_DAYS):
            continue
        by_date = r.next_date and r.next_date <= today + dt.timedelta(days=ws.wa_days_before)
        by_km = r.next_mileage and r.vehicle.mileage >= r.next_mileage - DUE_SOON_KM
        if not (by_date or by_km):
            continue
        v = r.vehicle
        yield Outgoing(
            # Se la scadenza viene riprogrammata la chiave cambia e il nuovo avviso può partire.
            key=f"reminder:{r.id}:{r.next_date}:{r.next_mileage}",
            kind="reminder",
            customer=v.customer,
            vehicle=v,
            template=settings.whatsapp_template_reminder,
            params=[
                _customer_name(v.customer), v.description, v.plate,
                r.maintenance_type, reminder_due_text(r), workshop_contact(ws),
            ],
        )  # fmt: skip


def active_tire_campaigns(ws: WorkshopSettings, today: dt.date) -> list[tuple[str, int]]:
    """Campagne in corso come (stagione da montare, anno). Se il PC era spento nel giorno
    previsto, l'avviso parte entro TIRE_CATCH_UP_DAYS giorni."""
    dates = {
        "invernali": (ws.tire_winter_month, ws.tire_winter_day),
        "estive": (ws.tire_summer_month, ws.tire_summer_day),
    }
    return [
        (season, year)
        for season, (month, day) in dates.items()
        for year in (today.year - 1, today.year)  # la finestra può superare il 31 dicembre
        if 0 <= (today - dt.date(year, month, day)).days <= TIRE_CATCH_UP_DAYS
    ]


def due_tire_changes(db: Session, ws: WorkshopSettings, settings: Settings, today: dt.date) -> Iterator[Outgoing]:
    for season, year in active_tire_campaigns(ws, today):
        mounted = "estive" if season == "invernali" else "invernali"
        rows = db.scalars(
            select(TireSet)
            .join(TireSet.vehicle)
            .join(Vehicle.customer)
            .options(joinedload(TireSet.vehicle).joinedload(Vehicle.customer))
            .where(
                TireSet.status == "montato",
                TireSet.season == mounted,
                Customer.whatsapp_consent.is_(True),
                Customer.phone != "",
            )
            .order_by(TireSet.id)
        ).all()
        for t in rows:
            v = t.vehicle
            yield Outgoing(
                key=f"tires:{v.id}:{season}:{year}",
                kind="tires",
                customer=v.customer,
                vehicle=v,
                template=settings.whatsapp_template_tires,
                params=[
                    _customer_name(v.customer), f"gomme {season}", v.description, v.plate,
                    workshop_contact(ws),
                ],
            )  # fmt: skip


def _claim(db: Session, item: Outgoing, phone: str, now: dt.datetime) -> WhatsAppMessage | None:
    """Prenota l'invio nel database; None se già inviato, in corso o da non ritentare ora."""
    row = db.scalar(select(WhatsAppMessage).where(WhatsAppMessage.dedupe_key == item.key))
    if row is None:
        row = WhatsAppMessage(
            dedupe_key=item.key, kind=item.kind, customer_id=item.customer.id,
            vehicle_id=item.vehicle.id, phone=phone, status="in_invio", attempts=1, attempted_at=now,
        )  # fmt: skip
        db.add(row)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            return None
        return row
    claimed = db.execute(
        update(WhatsAppMessage)
        .where(
            WhatsAppMessage.id == row.id,
            WhatsAppMessage.status == "errore",
            WhatsAppMessage.attempts < MAX_ATTEMPTS,
            WhatsAppMessage.attempted_at <= now - RETRY_AFTER,
        )
        .values(status="in_invio", attempts=WhatsAppMessage.attempts + 1, attempted_at=now, phone=phone)
        .execution_options(synchronize_session=False)
    )
    db.commit()
    if claimed.rowcount != 1:
        return None
    db.refresh(row)
    return row


def deliver(db: Session, settings: Settings, row: WhatsAppMessage, template: str, params: list[str]) -> None:
    """Invia un messaggio già prenotato e ne registra l'esito.

    Rilancia WhatsAppUnavailable per i problemi generali, senza consumare un tentativo.
    """
    try:
        row.wa_message_id = whatsapp.send_template(settings, row.phone, template, params)
        row.status, row.error = "inviato", ""
    except whatsapp.WhatsAppUncertain as exc:
        row.error = f"{exc}. Esito incerto: non verrà ritentato."
    except whatsapp.WhatsAppUnavailable as exc:
        row.status, row.error, row.attempts = "errore", str(exc), row.attempts - 1
        db.commit()
        raise
    except whatsapp.WhatsAppError as exc:
        row.status, row.error = "errore", str(exc)
    db.commit()


def run_once(db: Session, settings: Settings, now: dt.datetime) -> int:
    """Invia gli avvisi dovuti. `now` è l'ora locale con fuso orario. Restituisce gli inviati."""
    ws = db.get(WorkshopSettings, 1)
    if ws is None or not settings.whatsapp_configured or not SEND_FROM_HOUR <= now.hour < SEND_TO_HOUR:
        return 0
    items: list[Outgoing] = []
    if ws.wa_auto_reminders:
        items += due_reminders(db, ws, settings, now.date())
    if ws.wa_auto_tires:
        items += due_tire_changes(db, ws, settings, now.date())
    sent = 0
    for item in items:
        phone = whatsapp_phone(item.customer.phone, settings.default_phone_prefix)
        row = _claim(db, item, phone, now) if phone else None
        if row is None:
            continue
        try:
            deliver(db, settings, row, item.template, item.params)
        except whatsapp.WhatsAppUnavailable as exc:
            logger.warning("Invio WhatsApp sospeso: %s", exc)
            break
        sent += row.status == "inviato"
    return sent


class Scheduler:
    """Controllo periodico in un thread del backend: non serve un servizio aggiuntivo."""

    def __init__(self, settings: Settings, session_factory: sessionmaker[Session]) -> None:
        self._settings = settings
        self._session_factory = session_factory
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._run, name="whatsapp", daemon=True)

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def _run(self) -> None:
        while not self._stop.is_set():
            try:
                with self._session_factory() as db:
                    sent = run_once(db, self._settings, dt.datetime.now().astimezone())
                if sent:
                    logger.info("Messaggi WhatsApp inviati: %s", sent)
            except Exception:
                # Un errore non deve fermare i controlli successivi.
                logger.exception("Errore nell'invio automatico WhatsApp")
            self._stop.wait(CHECK_EVERY_SECONDS)
