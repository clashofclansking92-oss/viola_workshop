"""Invio automatico su WhatsApp ed email: impostazioni, messaggio di prova e registro."""

import datetime as dt
import uuid

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import joinedload

from app.api.deps import DbSession, bad_request, get_workshop_settings
from app.core.config import get_settings
from app.models import Customer, WhatsAppMessage
from app.schemas.whatsapp import (
    WhatsAppMessageOut,
    WhatsAppSettingsIn,
    WhatsAppSettingsOut,
    WhatsAppTestIn,
)
from app.services.auto_messages import deliver, workshop_contact
from app.services.messages import whatsapp_phone

router = APIRouter(prefix="/whatsapp", tags=["whatsapp"])


def _message_out(m: WhatsAppMessage) -> WhatsAppMessageOut:
    return WhatsAppMessageOut(
        id=m.id,
        kind=m.kind,
        status=m.status,
        channel=m.channel,
        manual=m.manual,
        phone=m.phone,
        email=m.email,
        error=m.error,
        attempted_at=m.attempted_at,
        customer_name=m.customer.display_name if m.customer else None,
        plate=m.vehicle.plate if m.vehicle else None,
    )


def _settings_out(db: DbSession) -> WhatsAppSettingsOut:
    out = WhatsAppSettingsOut.model_validate(get_workshop_settings(db))
    out.configured = get_settings().whatsapp_configured
    out.email_configured = get_settings().email_enabled
    out.customers_with_consent = db.scalar(
        select(func.count()).select_from(Customer).where(Customer.whatsapp_consent.is_(True))
    )
    out.customers_with_email_consent = db.scalar(
        select(func.count()).select_from(Customer).where(Customer.email_consent.is_(True))
    )
    return out


@router.get("/settings", response_model=WhatsAppSettingsOut)
def read_settings(db: DbSession) -> WhatsAppSettingsOut:
    return _settings_out(db)


@router.put("/settings", response_model=WhatsAppSettingsOut)
def update_settings(data: WhatsAppSettingsIn, db: DbSession) -> WhatsAppSettingsOut:
    ws = get_workshop_settings(db)
    for key, value in data.model_dump().items():
        setattr(ws, key, value)
    db.commit()
    return _settings_out(db)


@router.get("/messages", response_model=list[WhatsAppMessageOut])
def list_messages(db: DbSession, limit: int = Query(default=50, ge=1, le=200)) -> list[WhatsAppMessageOut]:
    rows = db.scalars(
        select(WhatsAppMessage)
        .options(joinedload(WhatsAppMessage.customer), joinedload(WhatsAppMessage.vehicle))
        .order_by(WhatsAppMessage.attempted_at.desc(), WhatsAppMessage.id.desc())
        .limit(limit)
    )
    return [_message_out(m) for m in rows]


@router.post("/test", response_model=WhatsAppMessageOut)
def send_test(data: WhatsAppTestIn, db: DbSession) -> WhatsAppMessageOut:
    """Invia il modello dei promemoria con dati di esempio al numero indicato."""
    settings = get_settings()
    if not settings.whatsapp_configured:
        raise HTTPException(
            status_code=503,
            detail="WhatsApp non è configurato. Impostare le variabili WHATSAPP nel file .env.",
        )
    phone = whatsapp_phone(data.phone, settings.default_phone_prefix)
    if phone is None:
        raise bad_request("Numero di telefono non valido.")
    now = dt.datetime.now().astimezone()
    row = WhatsAppMessage(
        dedupe_key=f"test:{uuid.uuid4()}", kind="test", phone=phone,
        status="in_invio", attempts=1, attempted_at=now,
    )  # fmt: skip
    db.add(row)
    db.commit()
    params = [
        "Mario Rossi", "Fiat Panda", "AB123CD", "Tagliando (messaggio di prova)",
        f"entro il {now:%d/%m/%Y}", workshop_contact(get_workshop_settings(db)),
    ]  # fmt: skip
    deliver(db, settings, row, settings.whatsapp_template_reminder, params)
    if row.status != "inviato":
        raise HTTPException(status_code=502, detail=f"Invio non riuscito: {row.error}")
    return _message_out(row)
