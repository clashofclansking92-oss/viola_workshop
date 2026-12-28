"""Invio automatico: manutenzioni in scadenza (WhatsApp, in alternativa email) e cambio gomme."""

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
    WorkshopSettings,
)
from app.services import whatsapp
from app.services.email import EmailRejected, EmailSendError, EmailUncertain, send_email
from app.services.messages import reminder_draft, reminder_due_text, whatsapp_phone
from app.services.reminder_notices import contacts, load_notices

logger = logging.getLogger("officina.whatsapp")

SEND_FROM_HOUR = 9
SEND_TO_HOUR = 19
CHECK_EVERY_SECONDS = 15 * 60
TIRE_CATCH_UP_DAYS = 14
MAX_ATTEMPTS = 3
RETRY_AFTER = dt.timedelta(hours=4)
OPT_OUT = "Se non desidera più ricevere questi promemoria, ci avvisi rispondendo a questa email."


@dataclass
class Outgoing:
    key: str
    kind: str
    customer: Customer
    vehicle: Vehicle
    template: str
    params: list[str]
    phone: str = ""
    email: str = ""
    subject: str = ""
    text: str = ""


def workshop_contact(ws: WorkshopSettings) -> str:
    return f"{ws.workshop_name} (tel. {ws.phone})" if ws.phone else ws.workshop_name


def _customer_name(c: Customer) -> str:
    return f"{c.first_name} {c.last_name}"


def due_reminders(db: Session, ws: WorkshopSettings, settings: Settings, today: dt.date) -> Iterator[Outgoing]:
    rows = db.scalars(
        select(MaintenanceReminder)
        .options(joinedload(MaintenanceReminder.vehicle).joinedload(Vehicle.customer))
        .where(MaintenanceReminder.status == "attivo")
        .order_by(MaintenanceReminder.id)
    ).all()
    notices = load_notices(db, rows, ws, settings, today)
    for r in rows:
        if not notices[r.id].due:
            continue
        v = r.vehicle
        overdue = r.next_date and r.next_date < today
        due = f"(scaduta il {r.next_date:%d/%m/%Y})" if overdue else reminder_due_text(r)
        phone, email = contacts(v.customer, settings)
        draft = reminder_draft(r, ws, due)
        yield Outgoing(
            key=notices[r.id].key,
            kind="reminder",
            customer=v.customer,
            vehicle=v,
            phone=phone,
            email=email,
            subject=draft.subject,
            text=f"{draft.text}\n\n{OPT_OUT}",
            template=settings.whatsapp_template_reminder,
            params=[
                _customer_name(v.customer), v.description, v.plate,
                r.maintenance_type, due, workshop_contact(ws),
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
                phone=whatsapp_phone(v.customer.phone, settings.default_phone_prefix) or "",
                template=settings.whatsapp_template_tires,
                params=[
                    _customer_name(v.customer), f"gomme {season}", v.description, v.plate,
                    workshop_contact(ws),
                ],
            )  # fmt: skip


def _claim(db: Session, item: Outgoing, now: dt.datetime) -> WhatsAppMessage | None:
    """Prenota l'invio nel database; None se già inviato, in corso o da non ritentare ora."""
    row = db.scalar(select(WhatsAppMessage).where(WhatsAppMessage.dedupe_key == item.key))
    if row is None:
        row = WhatsAppMessage(
            dedupe_key=item.key, kind=item.kind, customer_id=item.customer.id,
            vehicle_id=item.vehicle.id, phone=item.phone, email=item.email, status="in_invio", attempts=1, attempted_at=now,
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
        .values(
            status="in_invio", attempts=WhatsAppMessage.attempts + 1, attempted_at=now,
            phone=item.phone, email=item.email,
        )
        .execution_options(synchronize_session=False)
    )
    db.commit()
    if claimed.rowcount != 1:
        return None
    db.refresh(row)
    return row


def deliver(
    db: Session,
    settings: Settings,
    row: WhatsAppMessage,
    template: str,
    params: list[str],
    subject: str = "",
    text: str = "",
    down: dict[str, str] | None = None,
) -> None:
    """Invia un messaggio già prenotato e ne registra l'esito: prima WhatsApp, poi email.

    `down` raccoglie i canali con un problema generale (rete, credenziali): per gli altri
    messaggi dello stesso giro non vengono riprovati. Un problema generale non consuma tentativi.
    Se l'esito è incerto non si passa all'altro canale: il cliente riceverebbe due avvisi.
    """
    down = {} if down is None else down
    errors: list[str] = []
    rejected = False

    def finish(status: str, error: str = "") -> None:
        row.status, row.error = status, error
        db.commit()

    if row.phone:
        row.channel = "whatsapp"
        try:
            if "whatsapp" in down:
                raise whatsapp.WhatsAppUnavailable(down["whatsapp"])
            row.wa_message_id = whatsapp.send_template(settings, row.phone, template, params)
            return finish("inviato")
        except whatsapp.WhatsAppUncertain as exc:
            return finish("in_invio", f"{exc}. Esito incerto: non verrà ritentato.")
        except whatsapp.WhatsAppUnavailable as exc:
            down["whatsapp"] = str(exc)
            errors.append(f"WhatsApp: {exc}")
        except whatsapp.WhatsAppError as exc:
            rejected = True
            errors.append(f"WhatsApp: {exc}")

    if row.email:
        row.channel = "email"
        db.commit()
        try:
            if "email" in down:
                raise EmailSendError(down["email"])
            ws = db.get(WorkshopSettings, 1)
            send_email(settings, row.email, subject, text, sender_name=ws.workshop_name if ws else "")
            return finish("inviato", "; ".join(errors))
        except EmailUncertain as exc:
            return finish("in_invio", f"Email: {exc}. Esito incerto: non verrà ritentato.")
        except EmailRejected as exc:
            rejected = True
            errors.append(f"Email: {exc}")
        except EmailSendError as exc:
            down["email"] = str(exc)
            errors.append(f"Email: {exc}")

    if not rejected:
        row.attempts -= 1
    finish("errore", "; ".join(errors))


def run_once(db: Session, settings: Settings, now: dt.datetime) -> int:
    """Invia gli avvisi dovuti. `now` è l'ora locale con fuso orario. Restituisce gli inviati."""
    ws = db.get(WorkshopSettings, 1)
    enabled = settings.whatsapp_configured or settings.email_enabled
    if ws is None or not enabled or not SEND_FROM_HOUR <= now.hour < SEND_TO_HOUR:
        return 0
    items: list[Outgoing] = []
    if ws.wa_auto_reminders:
        items += due_reminders(db, ws, settings, now.date())
    if ws.wa_auto_tires and settings.whatsapp_configured:
        items += due_tire_changes(db, ws, settings, now.date())
    sent = 0
    down: dict[str, str] = {}
    for item in items:
        row = _claim(db, item, now) if item.phone or item.email else None
        if row is None:
            continue
        deliver(db, settings, row, item.template, item.params, item.subject, item.text, down)
        sent += row.status == "inviato"
    for channel, error in down.items():
        logger.warning("Invio %s sospeso: %s", channel, error)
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
                    logger.info("Avvisi inviati ai clienti: %s", sent)
            except Exception:
                # Un errore non deve fermare i controlli successivi.
                logger.exception("Errore nell'invio automatico degli avvisi")
            self._stop.wait(CHECK_EVERY_SECONDS)
