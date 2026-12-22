from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import Boolean, Date, ForeignKey, Index, Integer, Numeric, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin
from app.models.vehicle import Vehicle


class TireSet(TimestampMixin, Base):
    """Treno di pneumatici (estivi o invernali) di un veicolo, montato o in deposito."""

    __tablename__ = "tire_sets"
    __table_args__ = (
        Index("ix_tire_sets_status_season", "status", "season"),
        # Al massimo un treno montato per veicolo.
        Index(
            "uq_tire_sets_vehicle_mounted",
            "vehicle_id",
            unique=True,
            postgresql_where=text("status = 'montato'"),
            sqlite_where=text("status = 'montato'"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    vehicle_id: Mapped[int] = mapped_column(
        ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    season: Mapped[str] = mapped_column(String(20), nullable=False)
    brand: Mapped[str] = mapped_column(String(60), nullable=False)
    model: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    # Codice/misura del pneumatico, es. "205/55 R16 91V".
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    dot: Mapped[str] = mapped_column(String(20), nullable=False, default="")
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    with_rims: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    tread_depth_mm: Mapped[Decimal | None] = mapped_column(Numeric(3, 1))
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="montato")
    storage_location: Mapped[str] = mapped_column(String(60), nullable=False, default="")
    stored_since: Mapped[dt.date | None] = mapped_column(Date)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")

    vehicle: Mapped[Vehicle] = relationship()


class TireChange(TimestampMixin, Base):
    """Storico dei cambi gomme: quale treno è stato montato/smontato e dove è finito quello smontato."""

    __tablename__ = "tire_changes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    vehicle_id: Mapped[int] = mapped_column(
        ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    change_date: Mapped[dt.date] = mapped_column(Date, nullable=False, index=True)
    mileage: Mapped[int | None] = mapped_column(Integer)
    mounted_set_id: Mapped[int | None] = mapped_column(
        ForeignKey("tire_sets.id", ondelete="SET NULL")
    )
    removed_set_id: Mapped[int | None] = mapped_column(
        ForeignKey("tire_sets.id", ondelete="SET NULL")
    )
    # Destinazione del treno smontato: deposito, riconsegnato, smaltito.
    removed_action: Mapped[str | None] = mapped_column(String(20))
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")

    vehicle: Mapped[Vehicle] = relationship()
    mounted_set: Mapped[TireSet | None] = relationship(foreign_keys=[mounted_set_id])
    removed_set: Mapped[TireSet | None] = relationship(foreign_keys=[removed_set_id])
