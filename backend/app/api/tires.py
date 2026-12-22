"""Gomme: treni di pneumatici estivi/invernali, deposito e cambi stagionali."""

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import DbSession, bad_request, conflict, get_or_404
from app.api.loaders import like
from app.models import Customer, TireChange, TireSet, Vehicle
from app.models.enums import TireSeason, TireStatus
from app.schemas.tire import TireChangeIn, TireChangeOut, TireSetIn, TireSetOut
from app.services.serializers import tire_change_out, tire_set_out

router = APIRouter(prefix="/tires", tags=["gomme"])

NOT_FOUND = "Treno di gomme non trovato."
VEHICLE_NOT_FOUND = "Veicolo non trovato."
ALREADY_MOUNTED = "Il veicolo ha già un treno di gomme montato: usare «Cambio gomme»."

TIRE_SET_LOAD = (joinedload(TireSet.vehicle).joinedload(Vehicle.customer),)
TIRE_CHANGE_LOAD = (
    joinedload(TireChange.vehicle).joinedload(Vehicle.customer),
    joinedload(TireChange.mounted_set),
    joinedload(TireChange.removed_set),
)


def load_tire_set(db: Session, set_id: int) -> TireSet:
    tire_set = db.scalar(select(TireSet).options(*TIRE_SET_LOAD).where(TireSet.id == set_id))
    if tire_set is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return tire_set


def _mounted(db: Session, vehicle_id: int, exclude_id: int | None = None) -> TireSet | None:
    stmt = select(TireSet).where(TireSet.vehicle_id == vehicle_id, TireSet.status == "montato")
    if exclude_id is not None:
        stmt = stmt.where(TireSet.id != exclude_id)
    return db.scalar(stmt)


def _clear_storage_if_not_stored(tire_set: TireSet) -> None:
    """Posizione e data di deposito hanno senso solo per le gomme in deposito."""
    if tire_set.status != "in_deposito":
        tire_set.storage_location = ""
        tire_set.stored_since = None


# --- Treni di gomme -----------------------------------------------------------------------


@router.get("/sets", response_model=list[TireSetOut])
def list_sets(
    db: DbSession,
    vehicle_id: int | None = None,
    status_filter: TireStatus | None = Query(default=None, alias="status"),
    season: TireSeason | None = None,
    q: str = Query(default="", max_length=100),
    limit: int = Query(default=500, ge=1, le=1000),
) -> list[TireSetOut]:
    stmt = select(TireSet).join(TireSet.vehicle).join(Vehicle.customer).options(*TIRE_SET_LOAD)
    if vehicle_id is not None:
        stmt = stmt.where(TireSet.vehicle_id == vehicle_id)
    if status_filter:
        stmt = stmt.where(TireSet.status == status_filter)
    if season:
        stmt = stmt.where(TireSet.season == season)
    if q.strip():
        pattern = like(q.strip())
        plate_pattern = like(q.strip().replace(" ", "").replace("-", "").upper())
        stmt = stmt.where(
            or_(
                Vehicle.plate.ilike(plate_pattern, escape="\\"),
                TireSet.brand.ilike(pattern, escape="\\"),
                TireSet.code.ilike(pattern, escape="\\"),
                TireSet.storage_location.ilike(pattern, escape="\\"),
                Customer.first_name.ilike(pattern, escape="\\"),
                Customer.last_name.ilike(pattern, escape="\\"),
                Customer.company_name.ilike(pattern, escape="\\"),
            )
        )
    rows = db.scalars(stmt.order_by(Vehicle.plate, TireSet.season, TireSet.id).limit(limit)).unique()
    return [tire_set_out(t) for t in rows]


@router.post("/sets", response_model=TireSetOut, status_code=status.HTTP_201_CREATED)
def create_set(data: TireSetIn, db: DbSession) -> TireSetOut:
    get_or_404(db, Vehicle, data.vehicle_id, VEHICLE_NOT_FOUND)
    if data.status == "montato" and _mounted(db, data.vehicle_id):
        raise conflict(ALREADY_MOUNTED)
    tire_set = TireSet(**data.model_dump())
    _clear_storage_if_not_stored(tire_set)
    db.add(tire_set)
    db.commit()
    return tire_set_out(load_tire_set(db, tire_set.id))


@router.get("/sets/{set_id}", response_model=TireSetOut)
def get_set(set_id: int, db: DbSession) -> TireSetOut:
    return tire_set_out(load_tire_set(db, set_id))


@router.put("/sets/{set_id}", response_model=TireSetOut)
def update_set(set_id: int, data: TireSetIn, db: DbSession) -> TireSetOut:
    tire_set = load_tire_set(db, set_id)
    get_or_404(db, Vehicle, data.vehicle_id, VEHICLE_NOT_FOUND)
    if data.status == "montato" and _mounted(db, data.vehicle_id, exclude_id=set_id):
        raise conflict(ALREADY_MOUNTED)
    for key, value in data.model_dump().items():
        setattr(tire_set, key, value)
    _clear_storage_if_not_stored(tire_set)
    db.commit()
    db.expire_all()
    return tire_set_out(load_tire_set(db, set_id))


@router.delete("/sets/{set_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_set(set_id: int, db: DbSession) -> Response:
    # Lo storico dei cambi resta: il riferimento al treno viene azzerato.
    db.delete(get_or_404(db, TireSet, set_id, NOT_FOUND))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Cambi gomme --------------------------------------------------------------------------


@router.get("/changes", response_model=list[TireChangeOut])
def list_changes(
    db: DbSession,
    vehicle_id: int | None = None,
    limit: int = Query(default=200, ge=1, le=1000),
) -> list[TireChangeOut]:
    stmt = select(TireChange).options(*TIRE_CHANGE_LOAD)
    if vehicle_id is not None:
        stmt = stmt.where(TireChange.vehicle_id == vehicle_id)
    rows = db.scalars(stmt.order_by(TireChange.change_date.desc(), TireChange.id.desc()).limit(limit))
    return [tire_change_out(c) for c in rows]


@router.post("/changes", response_model=TireChangeOut, status_code=status.HTTP_201_CREATED)
def create_change(data: TireChangeIn, db: DbSession) -> TireChangeOut:
    """Esegue il cambio gomme: smonta il treno attuale (deposito/riconsegna/smaltimento)
    e monta quello indicato, registrando l'operazione nello storico."""
    vehicle = get_or_404(db, Vehicle, data.vehicle_id, VEHICLE_NOT_FOUND)
    current = _mounted(db, vehicle.id)

    if data.mounted_set_id is not None:
        to_mount = get_or_404(db, TireSet, data.mounted_set_id, NOT_FOUND)
        if to_mount.vehicle_id != vehicle.id:
            raise bad_request("Il treno di gomme indicato appartiene a un altro veicolo.")
        if to_mount.status == "montato":
            raise bad_request("Questo treno di gomme è già montato sul veicolo.")
        if to_mount.status == "smaltito":
            raise bad_request("Questo treno di gomme risulta smaltito e non può essere montato.")
    else:
        to_mount = TireSet(vehicle_id=vehicle.id, **data.new_set.model_dump())
        db.add(to_mount)

    if current is not None:
        if data.removed_action is None:
            raise bad_request("Indicare cosa fare con le gomme smontate: deposito, riconsegna o smaltimento.")
        current.status = data.removed_action
        if data.removed_action == "in_deposito":
            current.storage_location = data.storage_location
            current.stored_since = data.change_date
        else:
            current.storage_location = ""
            current.stored_since = None
        # Libera il vincolo "un solo treno montato" prima di montare il nuovo.
        db.flush()

    to_mount.status = "montato"
    to_mount.storage_location = ""
    to_mount.stored_since = None
    db.flush()

    if data.mileage is not None and data.mileage > vehicle.mileage:
        vehicle.mileage = data.mileage

    change = TireChange(
        vehicle_id=vehicle.id,
        change_date=data.change_date,
        mileage=data.mileage,
        mounted_set_id=to_mount.id,
        removed_set_id=current.id if current else None,
        removed_action=data.removed_action if current else None,
        notes=data.notes,
    )
    db.add(change)
    db.commit()
    change = db.scalar(select(TireChange).options(*TIRE_CHANGE_LOAD).where(TireChange.id == change.id))
    return tire_change_out(change)
