import re
from datetime import date, datetime

from pydantic import Field, field_validator

from app.schemas.common import CustomerRef, InputModel, Mileage, OutputModel


def normalize_plate(value: str) -> str:
    return re.sub(r"[\s.-]", "", value).upper()


class VehicleIn(InputModel):
    customer_id: int = Field(gt=0)
    plate: str = Field(min_length=2, max_length=15)
    brand: str = Field(min_length=1, max_length=60)
    model: str = Field(min_length=1, max_length=80)
    version: str = Field(default="", max_length=100)
    fuel_type: str = Field(default="", max_length=30)
    engine_cc: int | None = Field(default=None, ge=0, le=20000)
    registration_year: int | None = Field(default=None, ge=1900)
    vin: str | None = Field(default=None, max_length=17)
    mileage: Mileage = 0
    notes: str = Field(default="", max_length=10_000)

    @field_validator("mileage", mode="before")
    @classmethod
    def mileage_default(cls, v):
        return 0 if v is None or v == "" else v

    @field_validator("plate")
    @classmethod
    def check_plate(cls, v: str) -> str:
        v = normalize_plate(v)
        if not re.fullmatch(r"[A-Z0-9]{2,10}", v):
            raise ValueError("Targa non valida: usare solo lettere e numeri")
        return v

    @field_validator("vin", mode="before")
    @classmethod
    def check_vin(cls, v):
        if v is None or (isinstance(v, str) and not v.strip()):
            return None
        v = str(v).strip().upper()
        if not re.fullmatch(r"[A-Z0-9]{5,17}", v):
            raise ValueError("Numero di telaio (VIN) non valido")
        return v

    @field_validator("registration_year")
    @classmethod
    def check_year(cls, v: int | None) -> int | None:
        if v is not None and v > date.today().year + 1:
            raise ValueError("Anno di immatricolazione non valido")
        return v


class VehicleOut(OutputModel):
    id: int
    customer_id: int
    plate: str
    brand: str
    model: str
    version: str
    fuel_type: str
    engine_cc: int | None
    registration_year: int | None
    vin: str | None
    mileage: int
    notes: str
    description: str
    created_at: datetime


class VehicleListItem(VehicleOut):
    customer: CustomerRef
