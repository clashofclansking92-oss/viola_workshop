import datetime as dt
from decimal import Decimal

from pydantic import Field

from app.models.enums import EstimateItemType, EstimateStatus
from app.schemas.common import (
    CustomerRef,
    InputModel,
    LongText,
    MoneyIn,
    OutputModel,
    QuantityIn,
    TotalsOut,
    VatRateIn,
    VehicleRef,
)


class EstimateItemIn(InputModel):
    item_type: EstimateItemType
    description: str = Field(min_length=1, max_length=255)
    part_number: str = Field(default="", max_length=80)
    category: str = Field(default="", max_length=80)
    quantity: QuantityIn = Decimal("1")
    unit_price: MoneyIn = Decimal("0")


class EstimateItemOut(OutputModel):
    id: int
    item_type: str
    description: str
    part_number: str
    category: str
    quantity: Decimal
    unit_price: Decimal
    total: Decimal


class EstimateIn(InputModel):
    customer_id: int = Field(gt=0)
    vehicle_id: int = Field(gt=0)
    issue_date: dt.date
    valid_until: dt.date | None = None
    description: LongText = ""
    notes: LongText = ""
    status: EstimateStatus = "bozza"
    vat_rate: VatRateIn | None = None
    items: list[EstimateItemIn] = Field(default_factory=list, max_length=200)


class EstimateListItem(OutputModel):
    id: int
    number: str
    customer: CustomerRef
    vehicle: VehicleRef
    issue_date: dt.date
    valid_until: dt.date | None
    status: str
    total: Decimal
    work_order_id: int | None


class EstimateDetail(EstimateListItem):
    customer_id: int
    vehicle_id: int
    description: str
    notes: str
    vat_rate: Decimal
    items: list[EstimateItemOut]
    totals: TotalsOut
    work_order_number: str | None
    created_at: dt.datetime
