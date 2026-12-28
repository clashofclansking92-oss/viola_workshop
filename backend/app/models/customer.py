from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin

if TYPE_CHECKING:
    from app.models.vehicle import Vehicle


class Customer(TimestampMixin, Base):
    __tablename__ = "customers"
    __table_args__ = (
        Index("ix_customers_last_name", "last_name"),
        Index("ix_customers_phone", "phone"),
        Index("ix_customers_email", "email"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    first_name: Mapped[str] = mapped_column(String(100), nullable=False)
    last_name: Mapped[str] = mapped_column(String(100), nullable=False)
    company_name: Mapped[str | None] = mapped_column(String(200))
    tax_code: Mapped[str | None] = mapped_column(String(20))
    phone: Mapped[str] = mapped_column(String(50), nullable=False, default="")
    email: Mapped[str] = mapped_column(String(150), nullable=False, default="")
    address: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    postal_code: Mapped[str] = mapped_column(String(10), nullable=False, default="")
    city: Mapped[str] = mapped_column(String(100), nullable=False, default="")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    # Consenso a ricevere promemoria automatici su WhatsApp.
    whatsapp_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    # Consenso a ricevere promemoria automatici via email.
    email_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    vehicles: Mapped[list[Vehicle]] = relationship(
        back_populates="customer", order_by="Vehicle.plate", passive_deletes=True
    )

    @property
    def display_name(self) -> str:
        name = f"{self.last_name} {self.first_name}".strip()
        return f"{self.company_name} ({name})" if self.company_name else name
