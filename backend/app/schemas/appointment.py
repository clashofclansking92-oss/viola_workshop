import datetime as dt

from pydantic import Field

from app.models.enums import AppointmentStatus
from app.schemas.common import CustomerRef, InputModel, OutputModel, VehicleRef


class AppointmentIn(InputModel):
    customer_id: int = Field(gt=0)
    vehicle_id: int = Field(gt=0)
    date: dt.date
    start_time: dt.time
    duration_minutes: int = Field(default=60, ge=5, le=720)
    description: str = Field(default="", max_length=5000)
    technician: str = Field(default="", max_length=100)
    status: AppointmentStatus = "programmato"


class AppointmentOut(OutputModel):
    id: int
    customer_id: int
    vehicle_id: int
    customer: CustomerRef
    vehicle: VehicleRef
    date: dt.date
    start_time: dt.time
    end_time: dt.time
    duration_minutes: int
    description: str
    technician: str
    status: str
    created_at: dt.datetime
