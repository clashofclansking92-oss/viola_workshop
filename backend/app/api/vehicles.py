from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import joinedload

from app.api.deps import DbSession, conflict, get_or_404
from app.api.loaders import (
    APPOINTMENT_LOAD,
    ESTIMATE_LOAD,
    REMINDER_LOAD,
    WORK_ORDER_LIST_LOAD,
    like,
)
from app.models import (
    Appointment,
    Customer,
    Estimate,
    MaintenanceHistory,
    MaintenanceReminder,
    TireSet,
    Vehicle,
    WorkOrder,
)
from app.schemas.maintenance import MaintenanceHistoryOut
from app.schemas.vehicle import VehicleIn, VehicleListItem
from app.services.serializers import (
    appointment_out,
    estimate_list_item,
    reminder_out,
    reminder_sort_key,
    vehicle_list_item,
    work_order_list_item,
)

router = APIRouter(prefix="/vehicles", tags=["veicoli"])

NOT_FOUND = "Veicolo non trovato."


@router.get("")
def list_vehicles(
    db: DbSession,
    q: str = Query(default="", max_length=100),
    customer_id: int | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> dict:
    stmt = select(Vehicle)
    if customer_id is not None:
        stmt = stmt.where(Vehicle.customer_id == customer_id)
    if q.strip():
        pattern = like(q.strip())
        plate_pattern = like(q.strip().replace(" ", "").replace("-", "").upper())
        stmt = stmt.where(
            or_(
                Vehicle.plate.ilike(plate_pattern, escape="\\"),
                Vehicle.brand.ilike(pattern, escape="\\"),
                Vehicle.model.ilike(pattern, escape="\\"),
                Vehicle.vin.ilike(pattern, escape="\\"),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(
        stmt.options(joinedload(Vehicle.customer)).order_by(Vehicle.plate).limit(limit).offset(offset)
    ).all()
    return {"items": [vehicle_list_item(v) for v in rows], "total": total}


def _check_unique(db: DbSession, data: VehicleIn, vehicle_id: int | None = None) -> None:
    def exists(column, value) -> bool:
        stmt = select(Vehicle.id).where(column == value)
        if vehicle_id is not None:
            stmt = stmt.where(Vehicle.id != vehicle_id)
        return db.scalar(stmt) is not None

    if exists(Vehicle.plate, data.plate):
        raise conflict(f"Esiste già un veicolo con targa {data.plate}.")
    if data.vin and exists(Vehicle.vin, data.vin):
        raise conflict(f"Esiste già un veicolo con numero di telaio {data.vin}.")


def _load(db: DbSession, vehicle_id: int) -> Vehicle:
    vehicle = db.scalar(
        select(Vehicle).options(joinedload(Vehicle.customer)).where(Vehicle.id == vehicle_id)
    )
    if vehicle is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return vehicle


@router.post("", response_model=VehicleListItem, status_code=status.HTTP_201_CREATED)
def create_vehicle(data: VehicleIn, db: DbSession) -> VehicleListItem:
    get_or_404(db, Customer, data.customer_id, "Cliente non trovato.")
    _check_unique(db, data)
    vehicle = Vehicle(**data.model_dump())
    db.add(vehicle)
    db.commit()
    return vehicle_list_item(_load(db, vehicle.id))


@router.get("/{vehicle_id}", response_model=VehicleListItem)
def get_vehicle(vehicle_id: int, db: DbSession) -> VehicleListItem:
    return vehicle_list_item(_load(db, vehicle_id))


@router.put("/{vehicle_id}", response_model=VehicleListItem)
def update_vehicle(vehicle_id: int, data: VehicleIn, db: DbSession) -> VehicleListItem:
    vehicle = get_or_404(db, Vehicle, vehicle_id, NOT_FOUND)
    get_or_404(db, Customer, data.customer_id, "Cliente non trovato.")
    _check_unique(db, data, vehicle_id)
    for key, value in data.model_dump().items():
        setattr(vehicle, key, value)
    db.commit()
    return vehicle_list_item(_load(db, vehicle_id))


@router.delete("/{vehicle_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vehicle(vehicle_id: int, db: DbSession) -> Response:
    vehicle = get_or_404(db, Vehicle, vehicle_id, NOT_FOUND)
    linked = [
        label
        for model, label in ((WorkOrder, "interventi"), (Estimate, "preventivi"))
        if db.scalar(select(func.count()).select_from(model).where(model.vehicle_id == vehicle_id))
    ]
    if db.scalar(
        select(func.count()).select_from(TireSet).where(
            TireSet.vehicle_id == vehicle_id, TireSet.status == "in_deposito"
        )
    ):
        linked.append("gomme in deposito")
    if linked:
        raise conflict(
            "Impossibile eliminare il veicolo: sono presenti "
            + " e ".join(linked)
            + " collegati. Lo storico deve essere conservato."
        )
    # Appuntamenti, promemoria, storico manutenzioni e gomme non in deposito vengono eliminati in cascata.
    db.delete(vehicle)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{vehicle_id}/history")
def vehicle_history(vehicle_id: int, db: DbSession) -> dict:
    get_or_404(db, Vehicle, vehicle_id, NOT_FOUND)
    work_orders = db.scalars(
        select(WorkOrder)
        .options(*WORK_ORDER_LIST_LOAD)
        .where(WorkOrder.vehicle_id == vehicle_id)
        .order_by(WorkOrder.entry_date.desc(), WorkOrder.id.desc())
    ).all()
    estimates = db.scalars(
        select(Estimate)
        .options(*ESTIMATE_LOAD)
        .where(Estimate.vehicle_id == vehicle_id)
        .order_by(Estimate.issue_date.desc(), Estimate.id.desc())
    ).all()
    appointments = db.scalars(
        select(Appointment)
        .options(*APPOINTMENT_LOAD)
        .where(Appointment.vehicle_id == vehicle_id)
        .order_by(Appointment.date.desc(), Appointment.start_time.desc())
    ).all()
    reminders = db.scalars(
        select(MaintenanceReminder)
        .options(*REMINDER_LOAD)
        .where(MaintenanceReminder.vehicle_id == vehicle_id)
    ).all()
    history = db.scalars(
        select(MaintenanceHistory)
        .where(MaintenanceHistory.vehicle_id == vehicle_id)
        .order_by(MaintenanceHistory.performed_date.desc(), MaintenanceHistory.id.desc())
    ).all()
    return {
        "work_orders": [work_order_list_item(w) for w in work_orders],
        "estimates": [estimate_list_item(e) for e in estimates],
        "appointments": [appointment_out(a) for a in appointments],
        "reminders": sorted((reminder_out(r) for r in reminders), key=reminder_sort_key),
        "maintenance_history": [MaintenanceHistoryOut.model_validate(h) for h in history],
    }
