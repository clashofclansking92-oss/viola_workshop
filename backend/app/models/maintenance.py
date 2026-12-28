from __future__ import annotations

import datetime as dt

from sqlalchemy import Boolean, Date, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin
from app.models.vehicle import Vehicle


class MaintenanceReminder(TimestampMixin, Base):
    """Promemoria di manutenzione programmata per un veicolo."""

    __tablename__ = "maintenance_reminders"
    __table_args__ = (Index("ix_maintenance_reminders_status_next", "status", "next_date"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    vehicle_id: Mapped[int] = mapped_column(
        ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Intervento da cui è nato il promemoria: al massimo uno per intervento.
    work_order_id: Mapped[int | None] = mapped_column(
        ForeignKey("work_orders.id", ondelete="SET NULL"), unique=True
    )
    maintenance_type: Mapped[str] = mapped_column(String(80), nullable=False)
    last_date: Mapped[dt.date | None] = mapped_column(Date)
    last_mileage: Mapped[int | None] = mapped_column(Integer)
    next_date: Mapped[dt.date | None] = mapped_column(Date)
    next_mileage: Mapped[int | None] = mapped_column(Integer)
    # Intervalli usati per programmare automaticamente il promemoria successivo.
    interval_months: Mapped[int | None] = mapped_column(Integer)
    interval_km: Mapped[int | None] = mapped_column(Integer)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="attivo")
    # Avviso automatico al cliente bloccato dall'officina.
    auto_blocked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    vehicle: Mapped[Vehicle] = relationship()


class MaintenanceHistory(TimestampMixin, Base):
    """Storico delle manutenzioni eseguite su un veicolo."""

    __tablename__ = "maintenance_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    vehicle_id: Mapped[int] = mapped_column(
        ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reminder_id: Mapped[int | None] = mapped_column(
        ForeignKey("maintenance_reminders.id", ondelete="SET NULL")
    )
    work_order_id: Mapped[int | None] = mapped_column(
        ForeignKey("work_orders.id", ondelete="SET NULL")
    )
    maintenance_type: Mapped[str] = mapped_column(String(80), nullable=False)
    performed_date: Mapped[dt.date] = mapped_column(Date, nullable=False)
    mileage: Mapped[int | None] = mapped_column(Integer)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
