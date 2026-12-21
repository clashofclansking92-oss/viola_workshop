from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field


class InputModel(BaseModel):
    """Base per i dati in ingresso: rimuove gli spazi superflui e rifiuta campi sconosciuti."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class OutputModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


MoneyIn = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]
QuantityIn = Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2)]
VatRateIn = Annotated[Decimal, Field(ge=0, le=100, max_digits=5, decimal_places=2)]
Mileage = Annotated[int, Field(ge=0, le=5_000_000)]
ShortText = Annotated[str, Field(max_length=255)]
LongText = Annotated[str, Field(max_length=10_000)]


class CustomerRef(OutputModel):
    id: int
    display_name: str
    phone: str


class VehicleRef(OutputModel):
    id: int
    plate: str
    description: str
    mileage: int


class TotalsOut(BaseModel):
    labor: Decimal
    parts: Decimal
    other: Decimal
    subtotal: Decimal
    vat_rate: Decimal
    vat: Decimal
    total: Decimal


class Message(BaseModel):
    detail: str
