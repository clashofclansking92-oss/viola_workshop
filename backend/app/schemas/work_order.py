import datetime as dt
from decimal import Decimal

from pydantic import Field

from app.models.enums import TaskStatus, WorkOrderStatus
from app.schemas.common import (
    CustomerRef,
    InputModel,
    LongText,
    Mileage,
    MoneyIn,
    OutputModel,
    QuantityIn,
    TotalsOut,
    VatRateIn,
    VehicleRef,
)


class WorkOrderIn(InputModel):
    customer_id: int = Field(gt=0)
    vehicle_id: int = Field(gt=0)
    entry_date: dt.date
    expected_completion_date: dt.date | None = None
    completion_date: dt.date | None = None
    paid_date: dt.date | None = None
    mileage: Mileage | None = None
    complaint: LongText = ""
    diagnosis: LongText = ""
    work_performed: LongText = ""
    internal_notes: LongText = ""
    status: WorkOrderStatus = "aperto"
    vat_rate: VatRateIn | None = None


class TaskIn(InputModel):
    description: str = Field(min_length=1, max_length=255)
    category: str = Field(default="Altro", max_length=80)
    estimated_hours: QuantityIn = Decimal("0")
    actual_hours: QuantityIn | None = None
    hourly_rate: MoneyIn | None = None
    status: TaskStatus = "da_fare"
    notes: str = Field(default="", max_length=5000)


class TaskOut(OutputModel):
    id: int
    description: str
    category: str
    estimated_hours: Decimal
    actual_hours: Decimal | None
    hourly_rate: Decimal
    status: str
    notes: str
    labor_total: Decimal


class PartIn(InputModel):
    description: str = Field(min_length=1, max_length=255)
    part_number: str = Field(default="", max_length=80)
    quantity: QuantityIn = Decimal("1")
    unit_price: MoneyIn = Decimal("0")


class PartOut(OutputModel):
    id: int
    description: str
    part_number: str
    quantity: Decimal
    unit_price: Decimal
    total: Decimal


class OtherCostIn(InputModel):
    description: str = Field(min_length=1, max_length=255)
    quantity: QuantityIn = Decimal("1")
    unit_cost: MoneyIn = Decimal("0")


class OtherCostOut(OutputModel):
    id: int
    description: str
    quantity: Decimal
    unit_cost: Decimal
    total: Decimal


class WorkOrderListItem(OutputModel):
    id: int
    number: str
    customer: CustomerRef
    vehicle: VehicleRef
    entry_date: dt.date
    expected_completion_date: dt.date | None
    completion_date: dt.date | None
    paid_date: dt.date | None
    status: str
    total: Decimal
    # Richiesta del cliente: mostrata nelle schede della dashboard.
    complaint: str = ""


class WorkOrderDetail(WorkOrderListItem):
    customer_id: int
    vehicle_id: int
    mileage: int | None
    complaint: str
    diagnosis: str
    work_performed: str
    internal_notes: str
    vat_rate: Decimal
    estimate_id: int | None
    estimate_number: str | None
    tasks: list[TaskOut]
    parts: list[PartOut]
    other_costs: list[OtherCostOut]
    totals: TotalsOut
    created_at: dt.datetime
