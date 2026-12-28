from decimal import Decimal

from sqlalchemy import Boolean, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import Money, TimestampMixin


class User(TimestampMixin, Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(100), nullable=False, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class WorkshopSettings(TimestampMixin, Base):
    """Impostazioni dell'officina: una sola riga (id = 1)."""

    __tablename__ = "settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workshop_name: Mapped[str] = mapped_column(String(150), nullable=False, default="La mia officina")
    address: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    phone: Mapped[str] = mapped_column(String(50), nullable=False, default="")
    email: Mapped[str] = mapped_column(String(150), nullable=False, default="")
    vat_number: Mapped[str] = mapped_column(String(30), nullable=False, default="")
    vat_rate: Mapped[Decimal] = mapped_column(Money, nullable=False, default=Decimal("22.00"))
    default_hourly_rate: Mapped[Decimal] = mapped_column(Money, nullable=False, default=Decimal("40.00"))
    document_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")

    # Invio automatico (WhatsApp, in alternativa email): disattivato finché il titolare non lo abilita.
    wa_auto_reminders: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    wa_auto_tires: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    wa_days_before: Mapped[int] = mapped_column(Integer, nullable=False, default=7)
    # Date annuali degli avvisi di cambio gomme.
    tire_winter_day: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    tire_winter_month: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    tire_summer_day: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    tire_summer_month: Mapped[int] = mapped_column(Integer, nullable=False, default=4)


class TaskCategory(Base):
    __tablename__ = "task_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
