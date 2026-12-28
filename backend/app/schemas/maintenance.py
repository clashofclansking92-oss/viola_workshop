import datetime as dt
from typing import Literal

from pydantic import Field, model_validator

from app.schemas.common import CustomerRef, InputModel, Mileage, OutputModel, VehicleRef


class ReminderIn(InputModel):
    vehicle_id: int = Field(gt=0)
    maintenance_type: str = Field(min_length=1, max_length=80)
    last_date: dt.date | None = None
    last_mileage: Mileage | None = None
    next_date: dt.date | None = None
    next_mileage: Mileage | None = None
    interval_months: int | None = Field(default=None, ge=1, le=240)
    interval_km: int | None = Field(default=None, ge=1, le=1_000_000)
    notes: str = Field(default="", max_length=5000)

    @model_validator(mode="after")
    def check_next(self):
        if self.next_date is None and self.next_mileage is None:
            raise ValueError("Indicare la data o il chilometraggio della prossima manutenzione")
        return self


class NoticeOut(OutputModel):
    """Stato dell'avviso al cliente (vedi services/reminder_notices.py)."""

    status: str
    reason: str
    send_date: dt.date | None
    channel: str | None
    sent_at: dt.datetime | None
    error: str
    blocked: bool


class BlockIn(InputModel):
    blocked: bool


class ManualNoticeIn(InputModel):
    channel: Literal["whatsapp"]


class ReminderOut(OutputModel):
    id: int
    vehicle_id: int
    maintenance_type: str
    last_date: dt.date | None
    last_mileage: int | None
    next_date: dt.date | None
    next_mileage: int | None
    interval_months: int | None
    interval_km: int | None
    notes: str
    status: str
    due_status: str
    vehicle: VehicleRef
    customer: CustomerRef
    notice: NoticeOut | None = None


class ReminderCompleteIn(InputModel):
    performed_date: dt.date
    mileage: Mileage | None = None
    notes: str = Field(default="", max_length=5000)
    next_date: dt.date | None = None
    next_mileage: Mileage | None = None
    schedule_next: bool = True
    work_order_id: int | None = None


class ReminderCompleteOut(OutputModel):
    completed: ReminderOut
    next: ReminderOut | None


class MaintenanceHistoryOut(OutputModel):
    id: int
    maintenance_type: str
    performed_date: dt.date
    mileage: int | None
    notes: str
    work_order_id: int | None
