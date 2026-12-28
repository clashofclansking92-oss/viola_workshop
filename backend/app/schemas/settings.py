from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, EmailStr, Field

from app.schemas.common import InputModel, MoneyIn, OutputModel, VatRateIn


class SettingsIn(InputModel):
    workshop_name: str = Field(min_length=1, max_length=150)
    address: str = Field(default="", max_length=255)
    phone: str = Field(default="", max_length=50)
    email: EmailStr | Literal[""] = ""
    vat_number: str = Field(default="", max_length=30)
    vat_rate: VatRateIn = Decimal("22.00")
    default_hourly_rate: MoneyIn = Decimal("40.00")
    document_notes: str = Field(default="", max_length=2000)


class SettingsOut(OutputModel):
    workshop_name: str
    address: str
    phone: str
    email: str
    vat_number: str
    vat_rate: Decimal
    default_hourly_rate: Decimal
    document_notes: str
    email_enabled: bool = False


class CategoryIn(InputModel):
    name: str = Field(min_length=1, max_length=80)


class CategoryOut(OutputModel):
    id: int
    name: str


class MessageOut(BaseModel):
    subject: str
    text: str
    email: str
    phone: str
    whatsapp_phone: str | None
    whatsapp_url: str | None
    email_enabled: bool
    attachment: str | None


class EmailTestIn(InputModel):
    to: EmailStr


class EmailIn(InputModel):
    subject: str = Field(min_length=1, max_length=200)
    text: str = Field(min_length=1, max_length=5000)
