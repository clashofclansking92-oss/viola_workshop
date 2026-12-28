import datetime as dt
from typing import Literal

from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import select

from app.api.deps import DbSession, bad_request, get_workshop_settings
from app.api.estimates import load_estimate
from app.api.tires import load_tire_set
from app.api.loaders import APPOINTMENT_LOAD, REMINDER_LOAD
from app.api.work_orders import load_work_order
from app.core.config import get_settings
from app.models import Appointment, MaintenanceReminder
from app.schemas.settings import EmailIn, EmailTestIn, MessageOut
from app.services import messages
from app.services.email import EmailNotConfigured, EmailSendError, send_email
from app.services.pdf import estimate_pdf, work_order_pdf
from app.services.reminder_notices import record_manual

router = APIRouter(prefix="/notifications", tags=["notifiche"])

Kind = Literal["reminder", "estimate", "work_order", "appointment", "tire_set"]


def _one(db: DbSession, model, load, obj_id: int, message: str):
    obj = db.scalar(select(model).options(*load).where(model.id == obj_id))
    if obj is None:
        raise HTTPException(status_code=404, detail=message)
    return obj


def _draft(db: DbSession, kind: Kind, obj_id: int) -> tuple[messages.Draft, bytes | None]:
    """Restituisce il testo precompilato e, se previsto, il PDF da allegare."""
    ws = get_workshop_settings(db)
    if kind == "reminder":
        r = _one(db, MaintenanceReminder, REMINDER_LOAD, obj_id, "Promemoria non trovato.")
        return messages.reminder_draft(r, ws), None
    if kind == "tire_set":
        return messages.tire_set_draft(load_tire_set(db, obj_id), ws), None
    if kind == "appointment":
        a = _one(db, Appointment, APPOINTMENT_LOAD, obj_id, "Appuntamento non trovato.")
        return messages.appointment_draft(a, ws), None
    if kind == "estimate":
        e = load_estimate(db, obj_id)
        return messages.estimate_draft(e, ws), estimate_pdf(e, ws)
    wo = load_work_order(db, obj_id)
    return messages.work_order_draft(wo, ws), work_order_pdf(wo, ws)


@router.get("/{kind}/{obj_id}/message", response_model=MessageOut)
def get_message(kind: Kind, obj_id: int, db: DbSession) -> MessageOut:
    draft, _ = _draft(db, kind, obj_id)
    phone = messages.whatsapp_phone(draft.customer.phone, get_settings().default_phone_prefix)
    return MessageOut(
        subject=draft.subject,
        text=draft.text,
        email=draft.customer.email,
        phone=draft.customer.phone,
        whatsapp_phone=phone,
        whatsapp_url=messages.whatsapp_url(phone, draft.text),
        email_enabled=get_settings().email_enabled,
        attachment=draft.attachment,
    )


def _not_configured() -> HTTPException:
    return HTTPException(
        status_code=503,
        detail="L'invio email non è configurato. Impostare le variabili SMTP nel file .env.",
    )


def _send(db: DbSession, to: str, subject: str, text: str, attachment: tuple[str, bytes] | None = None) -> None:
    """Invia l'email traducendo gli errori SMTP in risposte leggibili."""
    try:
        send_email(
            get_settings(),
            to=to,
            subject=subject,
            text=text,
            sender_name=get_workshop_settings(db).workshop_name,
            attachment=attachment,
        )
    except EmailNotConfigured as exc:
        raise _not_configured() from exc
    except EmailSendError as exc:
        raise HTTPException(
            status_code=502, detail=f"Invio email non riuscito: {exc}. Verificare le impostazioni SMTP."
        ) from exc


@router.post("/email/test", status_code=status.HTTP_204_NO_CONTENT)
def send_test_email(data: EmailTestIn, db: DbSession) -> Response:
    """Invia un promemoria di esempio all'indirizzo indicato, per verificare i dati SMTP."""
    draft = messages.test_reminder_draft(get_workshop_settings(db), dt.date.today())
    _send(db, data.to, draft.subject, draft.text)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{kind}/{obj_id}/email", status_code=status.HTTP_204_NO_CONTENT)
def send_message_email(kind: Kind, obj_id: int, data: EmailIn, db: DbSession) -> Response:
    if not get_settings().email_enabled:
        raise _not_configured()
    draft, pdf = _draft(db, kind, obj_id)
    if not draft.customer.email:
        raise bad_request("Il cliente non ha un indirizzo email.")
    attachment = (draft.attachment, pdf) if draft.attachment and pdf else None
    _send(db, draft.customer.email, data.subject, data.text, attachment)
    if kind == "reminder":
        reminder = _one(db, MaintenanceReminder, REMINDER_LOAD, obj_id, "Promemoria non trovato.")
        record_manual(db, reminder, "email", get_workshop_settings(db), get_settings())
    return Response(status_code=status.HTTP_204_NO_CONTENT)
