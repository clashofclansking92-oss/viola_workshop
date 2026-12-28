import re
from datetime import datetime
from typing import Literal

from pydantic import EmailStr, Field, field_validator

from app.schemas.common import InputModel, OutputModel
from app.schemas.vehicle import VehicleOut


class CustomerIn(InputModel):
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    company_name: str | None = Field(default=None, max_length=200)
    tax_code: str | None = Field(default=None, max_length=20)
    phone: str = Field(default="", max_length=50)
    email: EmailStr | Literal[""] = ""
    address: str = Field(default="", max_length=255)
    postal_code: str = Field(default="", max_length=10)
    city: str = Field(default="", max_length=100)
    notes: str = Field(default="", max_length=10_000)
    whatsapp_consent: bool = False
    email_consent: bool = False

    @field_validator("company_name", "tax_code", mode="before")
    @classmethod
    def empty_to_none(cls, v):
        if isinstance(v, str) and not v.strip():
            return None
        return v

    @field_validator("tax_code")
    @classmethod
    def check_tax_code(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.upper().replace(" ", "")
        if not re.fullmatch(r"[A-Z0-9]{11,16}", v):
            raise ValueError("Codice fiscale / Partita IVA non valido")
        return v

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        if v and not re.fullmatch(r"[0-9+()./\s-]{3,50}", v):
            raise ValueError("Numero di telefono non valido")
        return v

    @field_validator("postal_code")
    @classmethod
    def check_cap(cls, v: str) -> str:
        if v and not re.fullmatch(r"[0-9A-Za-z -]{3,10}", v):
            raise ValueError("CAP non valido")
        return v


class CustomerOut(OutputModel):
    id: int
    first_name: str
    last_name: str
    company_name: str | None
    tax_code: str | None
    phone: str
    email: str
    address: str
    postal_code: str
    city: str
    notes: str
    whatsapp_consent: bool
    email_consent: bool
    display_name: str
    created_at: datetime


class CustomerDetail(CustomerOut):
    vehicles: list[VehicleOut]
