from __future__ import annotations

import datetime as dt

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin
from app.models.customer import Customer
from app.models.vehicle import Vehicle


class WhatsAppMessage(TimestampMixin, Base):
    """Registro degli avvisi ai clienti (WhatsApp o email), automatici e manuali.

    La riga viene salvata PRIMA dell'invio: la chiave univoca impedisce che lo stesso
    avviso parta due volte, anche dopo un riavvio.
    """

    __tablename__ = "whatsapp_messages"
    __table_args__ = (Index("ix_whatsapp_messages_attempted_at", "attempted_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    dedupe_key: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("customers.id", ondelete="SET NULL"), index=True
    )
    vehicle_id: Mapped[int | None] = mapped_column(
        ForeignKey("vehicles.id", ondelete="SET NULL"), index=True
    )
    # Ultimo canale usato: whatsapp oppure email.
    channel: Mapped[str] = mapped_column(String(10), nullable=False, default="whatsapp")
    phone: Mapped[str] = mapped_column(String(50), nullable=False, default="")
    email: Mapped[str] = mapped_column(String(150), nullable=False, default="")
    manual: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    # in_invio = esito sconosciuto (invio in corso o interrotto): non viene mai ritentato.
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="in_invio")
    error: Mapped[str] = mapped_column(Text, nullable=False, default="")
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    attempted_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    wa_message_id: Mapped[str] = mapped_column(String(200), nullable=False, default="")

    customer: Mapped[Customer | None] = relationship()
    vehicle: Mapped[Vehicle | None] = relationship()
