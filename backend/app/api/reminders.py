import datetime as dt

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import select

from app.api.deps import DbSession, bad_request, get_or_404
from app.api.loaders import REMINDER_LOAD
from app.models import MaintenanceReminder, Vehicle, WorkOrder
from app.models.enums import MAINTENANCE_TYPES
from app.schemas.maintenance import (
    ReminderCompleteIn,
    ReminderCompleteOut,
    ReminderIn,
    ReminderOut,
)
from app.services.reminders import complete_reminder
from app.services.serializers import reminder_out, reminder_sort_key

router = APIRouter(prefix="/reminders", tags=["promemoria"])

NOT_FOUND = "Promemoria non trovato."


def _load(db: DbSession, reminder_id: int) -> MaintenanceReminder:
    reminder = db.scalar(
        select(MaintenanceReminder)
        .options(*REMINDER_LOAD)
        .where(MaintenanceReminder.id == reminder_id)
    )
    if reminder is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return reminder


def list_reminder_outs(
    db: DbSession,
    vehicle_id: int | None = None,
    include_completed: bool = False,
    today: dt.date | None = None,
) -> list[ReminderOut]:
    stmt = select(MaintenanceReminder).options(*REMINDER_LOAD)
    if vehicle_id is not None:
        stmt = stmt.where(MaintenanceReminder.vehicle_id == vehicle_id)
    if not include_completed:
        stmt = stmt.where(MaintenanceReminder.status == "attivo")
    items = [reminder_out(r, today) for r in db.scalars(stmt)]
    return sorted(items, key=reminder_sort_key)


@router.get("/types", response_model=list[str])
def maintenance_types() -> list[str]:
    return MAINTENANCE_TYPES


@router.get("", response_model=list[ReminderOut])
def list_reminders(
    db: DbSession,
    vehicle_id: int | None = None,
    due_status: str | None = Query(default=None, max_length=20),
    include_completed: bool = False,
) -> list[ReminderOut]:
    if due_status == "completata":
        include_completed = True
    items = list_reminder_outs(db, vehicle_id, include_completed)
    if due_status:
        items = [r for r in items if r.due_status == due_status]
    return items


@router.post("", response_model=ReminderOut, status_code=status.HTTP_201_CREATED)
def create_reminder(data: ReminderIn, db: DbSession) -> ReminderOut:
    get_or_404(db, Vehicle, data.vehicle_id, "Veicolo non trovato.")
    reminder = MaintenanceReminder(**data.model_dump(), status="attivo")
    db.add(reminder)
    db.commit()
    return reminder_out(_load(db, reminder.id))


@router.get("/{reminder_id}", response_model=ReminderOut)
def get_reminder(reminder_id: int, db: DbSession) -> ReminderOut:
    return reminder_out(_load(db, reminder_id))


@router.put("/{reminder_id}", response_model=ReminderOut)
def update_reminder(reminder_id: int, data: ReminderIn, db: DbSession) -> ReminderOut:
    reminder = _load(db, reminder_id)
    get_or_404(db, Vehicle, data.vehicle_id, "Veicolo non trovato.")
    for key, value in data.model_dump().items():
        setattr(reminder, key, value)
    db.commit()
    db.expire_all()
    return reminder_out(_load(db, reminder_id))


@router.delete("/{reminder_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_reminder(reminder_id: int, db: DbSession) -> Response:
    db.delete(get_or_404(db, MaintenanceReminder, reminder_id, NOT_FOUND))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{reminder_id}/complete", response_model=ReminderCompleteOut)
def complete(reminder_id: int, data: ReminderCompleteIn, db: DbSession) -> ReminderCompleteOut:
    reminder = _load(db, reminder_id)
    if reminder.status == "completato":
        raise bad_request("Questo promemoria è già stato segnato come eseguito.")
    if data.work_order_id is not None:
        wo = get_or_404(db, WorkOrder, data.work_order_id, "Intervento non trovato.")
        if wo.vehicle_id != reminder.vehicle_id:
            raise bad_request("L'intervento indicato riguarda un altro veicolo.")
    new = complete_reminder(
        db,
        reminder,
        performed_date=data.performed_date,
        mileage=data.mileage,
        notes=data.notes,
        work_order_id=data.work_order_id,
        next_date=data.next_date,
        next_mileage=data.next_mileage,
        schedule_next=data.schedule_next,
    )
    db.commit()
    new_id = new.id if new else None
    db.expire_all()
    return ReminderCompleteOut(
        completed=reminder_out(_load(db, reminder_id)),
        next=reminder_out(_load(db, new_id)) if new_id else None,
    )
