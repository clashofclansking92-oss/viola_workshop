from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import Date, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import Money, Quantity, TimestampMixin
from app.models.customer import Customer
from app.models.vehicle import Vehicle
from app.models.work_order import WorkOrder


class Estimate(TimestampMixin, Base):
    """Preventivo per il cliente."""

    __tablename__ = "estimates"
    __table_args__ = (Index("ix_estimates_status", "status"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    number: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    customer_id: Mapped[int] = mapped_column(
        ForeignKey("customers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    vehicle_id: Mapped[int] = mapped_column(
        ForeignKey("vehicles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    issue_date: Mapped[dt.date] = mapped_column(Date, nullable=False)
    valid_until: Mapped[dt.date | None] = mapped_column(Date)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="bozza")
    vat_rate: Mapped[Decimal] = mapped_column(Money, nullable=False, default=Decimal("22.00"))

    customer: Mapped[Customer] = relationship()
    vehicle: Mapped[Vehicle] = relationship()
    items: Mapped[list[EstimateItem]] = relationship(
        back_populates="estimate", cascade="all, delete-orphan", order_by="EstimateItem.id"
    )
    work_order: Mapped[WorkOrder | None] = relationship(
        primaryjoin="Estimate.id == foreign(WorkOrder.estimate_id)", viewonly=True, uselist=False
    )


class EstimateItem(TimestampMixin, Base):
    """Voce di preventivo: manodopera (quantità = ore), ricambio o altro costo."""

    __tablename__ = "estimate_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    estimate_id: Mapped[int] = mapped_column(
        ForeignKey("estimates.id", ondelete="CASCADE"), nullable=False, index=True
    )
    item_type: Mapped[str] = mapped_column(String(20), nullable=False)
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    part_number: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    category: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    quantity: Mapped[Decimal] = mapped_column(Quantity, nullable=False, default=Decimal("1"))
    unit_price: Mapped[Decimal] = mapped_column(Money, nullable=False, default=Decimal("0"))

    estimate: Mapped[Estimate] = relationship(back_populates="items")
