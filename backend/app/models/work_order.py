from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import Date, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import Money, Quantity, TimestampMixin
from app.models.customer import Customer
from app.models.vehicle import Vehicle

if TYPE_CHECKING:
    from app.models.estimate import Estimate
    from app.models.maintenance import MaintenanceReminder


class WorkOrder(TimestampMixin, Base):
    """Scheda di lavoro (intervento) per ogni veicolo che entra in officina."""

    __tablename__ = "work_orders"
    __table_args__ = (
        Index("ix_work_orders_status", "status"),
        Index("ix_work_orders_completion_date", "completion_date"),
        Index("ix_work_orders_paid_date", "paid_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    number: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    customer_id: Mapped[int] = mapped_column(
        ForeignKey("customers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    vehicle_id: Mapped[int] = mapped_column(
        ForeignKey("vehicles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    estimate_id: Mapped[int | None] = mapped_column(
        ForeignKey("estimates.id", ondelete="SET NULL"), unique=True
    )
    entry_date: Mapped[dt.date] = mapped_column(Date, nullable=False)
    expected_completion_date: Mapped[dt.date | None] = mapped_column(Date)
    completion_date: Mapped[dt.date | None] = mapped_column(Date)
    paid_date: Mapped[dt.date | None] = mapped_column(Date)
    mileage: Mapped[int | None] = mapped_column(Integer)
    complaint: Mapped[str] = mapped_column(Text, nullable=False, default="")
    diagnosis: Mapped[str] = mapped_column(Text, nullable=False, default="")
    work_performed: Mapped[str] = mapped_column(Text, nullable=False, default="")
    internal_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="aperto")
    vat_rate: Mapped[Decimal] = mapped_column(Money, nullable=False, default=Decimal("22.00"))

    customer: Mapped[Customer] = relationship()
    vehicle: Mapped[Vehicle] = relationship()
    estimate: Mapped[Estimate | None] = relationship(foreign_keys=[estimate_id])
    reminder: Mapped[MaintenanceReminder | None] = relationship(viewonly=True, uselist=False)
    tasks: Mapped[list[WorkOrderTask]] = relationship(
        back_populates="work_order", cascade="all, delete-orphan", order_by="WorkOrderTask.id"
    )
    parts: Mapped[list[WorkOrderPart]] = relationship(
        back_populates="work_order", cascade="all, delete-orphan", order_by="WorkOrderPart.id"
    )
    other_costs: Mapped[list[WorkOrderOtherCost]] = relationship(
        back_populates="work_order", cascade="all, delete-orphan", order_by="WorkOrderOtherCost.id"
    )


class WorkOrderTask(TimestampMixin, Base):
    """Lavorazione: singola attività di manodopera di una scheda di lavoro."""

    __tablename__ = "tasks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    work_order_id: Mapped[int] = mapped_column(
        ForeignKey("work_orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False, default="Altro")
    estimated_hours: Mapped[Decimal] = mapped_column(Quantity, nullable=False, default=Decimal("0"))
    actual_hours: Mapped[Decimal | None] = mapped_column(Quantity)
    hourly_rate: Mapped[Decimal] = mapped_column(Money, nullable=False, default=Decimal("0"))
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="da_fare")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")

    work_order: Mapped[WorkOrder] = relationship(back_populates="tasks")

    @property
    def billed_hours(self) -> Decimal:
        """Ore fatturate: quelle effettive se indicate, altrimenti quelle stimate."""
        return self.actual_hours if self.actual_hours is not None else self.estimated_hours


class WorkOrderPart(TimestampMixin, Base):
    """Ricambio utilizzato in una scheda di lavoro."""

    __tablename__ = "work_order_parts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    work_order_id: Mapped[int] = mapped_column(
        ForeignKey("work_orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    part_number: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    quantity: Mapped[Decimal] = mapped_column(Quantity, nullable=False, default=Decimal("1"))
    unit_price: Mapped[Decimal] = mapped_column(Money, nullable=False, default=Decimal("0"))

    work_order: Mapped[WorkOrder] = relationship(back_populates="parts")


class WorkOrderOtherCost(TimestampMixin, Base):
    """Altri costi (smaltimento, materiali di consumo, ecc.)."""

    __tablename__ = "other_costs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    work_order_id: Mapped[int] = mapped_column(
        ForeignKey("work_orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Quantity, nullable=False, default=Decimal("1"))
    unit_cost: Mapped[Decimal] = mapped_column(Money, nullable=False, default=Decimal("0"))

    work_order: Mapped[WorkOrder] = relationship(back_populates="other_costs")
