import datetime as dt
from decimal import Decimal

from pydantic import Field, model_validator

from app.models.enums import TireRemovedAction, TireSeason, TireStatus
from app.schemas.common import CustomerRef, InputModel, Mileage, OutputModel, VehicleRef


class TireSetData(InputModel):
    """Dati descrittivi di un treno di gomme."""

    season: TireSeason
    brand: str = Field(min_length=1, max_length=60)
    model: str = Field(default="", max_length=80)
    code: str = Field(min_length=1, max_length=40)
    dot: str = Field(default="", max_length=20)
    quantity: int = Field(default=4, ge=1, le=10)
    with_rims: bool = False
    tread_depth_mm: Decimal | None = Field(default=None, ge=0, le=30, max_digits=3, decimal_places=1)
    notes: str = Field(default="", max_length=5000)

    @model_validator(mode="after")
    def normalize_code(self):
        self.code = " ".join(self.code.upper().split())
        return self


class TireSetIn(TireSetData):
    vehicle_id: int = Field(gt=0)
    status: TireStatus = "montato"
    storage_location: str = Field(default="", max_length=60)
    stored_since: dt.date | None = None


class TireSetOut(OutputModel):
    id: int
    vehicle_id: int
    season: str
    brand: str
    model: str
    code: str
    dot: str
    quantity: int
    with_rims: bool
    tread_depth_mm: Decimal | None
    status: str
    storage_location: str
    stored_since: dt.date | None
    notes: str
    vehicle: VehicleRef
    customer: CustomerRef


class TireChangeIn(InputModel):
    vehicle_id: int = Field(gt=0)
    change_date: dt.date
    mileage: Mileage | None = None
    # Treno da montare: uno già registrato (es. in deposito) oppure uno nuovo.
    mounted_set_id: int | None = Field(default=None, gt=0)
    new_set: TireSetData | None = None
    # Destinazione del treno attualmente montato (se presente).
    removed_action: TireRemovedAction | None = None
    storage_location: str = Field(default="", max_length=60)
    notes: str = Field(default="", max_length=5000)

    @model_validator(mode="after")
    def check_set(self):
        if (self.mounted_set_id is None) == (self.new_set is None):
            raise ValueError("Indicare le gomme da montare: un treno già registrato oppure uno nuovo")
        return self


class TireSetSummary(OutputModel):
    id: int
    season: str
    brand: str
    model: str
    code: str


class TireChangeOut(OutputModel):
    id: int
    vehicle_id: int
    change_date: dt.date
    mileage: int | None
    removed_action: str | None
    notes: str
    mounted_set: TireSetSummary | None
    removed_set: TireSetSummary | None
    vehicle: VehicleRef
    customer: CustomerRef
