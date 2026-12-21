import datetime as dt

from fastapi import APIRouter, HTTPException, Query, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy import select

from app.api.deps import DbSession, bad_request, get_or_404
from app.api.loaders import APPOINTMENT_LOAD
from app.models import Appointment, Customer, Vehicle
from app.schemas.appointment import AppointmentIn, AppointmentOut
from app.services.serializers import appointment_out

router = APIRouter(prefix="/appointments", tags=["appuntamenti"])

NOT_FOUND = "Appuntamento non trovato."


def _minutes(t: dt.time) -> int:
    return t.hour * 60 + t.minute


def find_overlaps(
    db: DbSession, data: AppointmentIn, exclude_id: int | None = None
) -> list[Appointment]:
    """Appuntamenti non annullati dello stesso giorno con orario sovrapposto.

    Due appuntamenti con tecnici diversi (entrambi indicati) non sono considerati in conflitto.
    """
    if data.status == "annullato":
        return []
    stmt = select(Appointment).options(*APPOINTMENT_LOAD).where(
        Appointment.date == data.date, Appointment.status != "annullato"
    )
    if exclude_id is not None:
        stmt = stmt.where(Appointment.id != exclude_id)
    start = _minutes(data.start_time)
    end = start + data.duration_minutes
    overlaps = []
    for other in db.scalars(stmt):
        o_start = _minutes(other.start_time)
        o_end = o_start + other.duration_minutes
        if start < o_end and o_start < end:
            if data.technician and other.technician and data.technician != other.technician:
                continue
            overlaps.append(other)
    return overlaps


def _validate_refs(db: DbSession, data: AppointmentIn) -> None:
    get_or_404(db, Customer, data.customer_id, "Cliente non trovato.")
    vehicle = get_or_404(db, Vehicle, data.vehicle_id, "Veicolo non trovato.")
    if vehicle.customer_id != data.customer_id:
        raise bad_request("Il veicolo selezionato non appartiene al cliente.")


def _overlap_response(overlaps: list[Appointment]) -> JSONResponse:
    descr = "; ".join(
        f"{a.start_time.strftime('%H:%M')} {a.vehicle.plate} ({a.customer.display_name})"
        for a in overlaps
    )
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content={
            "detail": f"L'appuntamento si sovrappone ad altri appuntamenti: {descr}.",
            "code": "overlap",
        },
    )


def _load(db: DbSession, appointment_id: int) -> Appointment:
    appointment = db.scalar(
        select(Appointment).options(*APPOINTMENT_LOAD).where(Appointment.id == appointment_id)
    )
    if appointment is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return appointment


@router.get("", response_model=list[AppointmentOut])
def list_appointments(
    db: DbSession,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    status_filter: str | None = Query(default=None, alias="status", max_length=200),
    customer_id: int | None = None,
    vehicle_id: int | None = None,
) -> list[AppointmentOut]:
    stmt = select(Appointment).options(*APPOINTMENT_LOAD)
    if date_from:
        stmt = stmt.where(Appointment.date >= date_from)
    if date_to:
        stmt = stmt.where(Appointment.date <= date_to)
    if status_filter:
        stmt = stmt.where(Appointment.status.in_(status_filter.split(",")))
    if customer_id is not None:
        stmt = stmt.where(Appointment.customer_id == customer_id)
    if vehicle_id is not None:
        stmt = stmt.where(Appointment.vehicle_id == vehicle_id)
    if not (date_from or date_to or customer_id or vehicle_id):
        stmt = stmt.limit(500)
    rows = db.scalars(stmt.order_by(Appointment.date, Appointment.start_time, Appointment.id))
    return [appointment_out(a) for a in rows]


@router.post("", response_model=AppointmentOut, status_code=status.HTTP_201_CREATED)
def create_appointment(data: AppointmentIn, db: DbSession, force: bool = False):
    _validate_refs(db, data)
    if not force and (overlaps := find_overlaps(db, data)):
        return _overlap_response(overlaps)
    appointment = Appointment(**data.model_dump())
    db.add(appointment)
    db.commit()
    return appointment_out(_load(db, appointment.id))


@router.get("/{appointment_id}", response_model=AppointmentOut)
def get_appointment(appointment_id: int, db: DbSession) -> AppointmentOut:
    return appointment_out(_load(db, appointment_id))


@router.put("/{appointment_id}", response_model=AppointmentOut)
def update_appointment(appointment_id: int, data: AppointmentIn, db: DbSession, force: bool = False):
    appointment = get_or_404(db, Appointment, appointment_id, NOT_FOUND)
    _validate_refs(db, data)
    if not force and (overlaps := find_overlaps(db, data, exclude_id=appointment_id)):
        return _overlap_response(overlaps)
    for key, value in data.model_dump().items():
        setattr(appointment, key, value)
    db.commit()
    return appointment_out(_load(db, appointment_id))


@router.post("/{appointment_id}/cancel", response_model=AppointmentOut)
def cancel_appointment(appointment_id: int, db: DbSession) -> AppointmentOut:
    appointment = get_or_404(db, Appointment, appointment_id, NOT_FOUND)
    appointment.status = "annullato"
    db.commit()
    return appointment_out(_load(db, appointment_id))


@router.delete("/{appointment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_appointment(appointment_id: int, db: DbSession) -> Response:
    appointment = get_or_404(db, Appointment, appointment_id, NOT_FOUND)
    db.delete(appointment)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
