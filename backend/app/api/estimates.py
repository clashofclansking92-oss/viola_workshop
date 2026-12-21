import datetime as dt

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select

from app.api.deps import DbSession, bad_request, conflict, get_or_404, get_workshop_settings
from app.api.loaders import ESTIMATE_LOAD, like
from app.api.work_orders import load_work_order
from app.models import (
    Customer,
    Estimate,
    EstimateItem,
    Vehicle,
    WorkOrder,
    WorkOrderOtherCost,
    WorkOrderPart,
    WorkOrderTask,
)
from app.schemas.estimate import EstimateDetail, EstimateIn
from app.schemas.work_order import WorkOrderDetail
from app.services.numbering import next_number
from app.services.pdf import estimate_pdf
from app.services.serializers import estimate_detail, estimate_list_item, work_order_detail

router = APIRouter(prefix="/estimates", tags=["preventivi"])

NOT_FOUND = "Preventivo non trovato."


def load_estimate(db: DbSession, estimate_id: int) -> Estimate:
    estimate = db.scalar(select(Estimate).options(*ESTIMATE_LOAD).where(Estimate.id == estimate_id))
    if estimate is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return estimate


def _apply(db: DbSession, estimate: Estimate, data: EstimateIn) -> None:
    get_or_404(db, Customer, data.customer_id, "Cliente non trovato.")
    vehicle = get_or_404(db, Vehicle, data.vehicle_id, "Veicolo non trovato.")
    if vehicle.customer_id != data.customer_id:
        raise bad_request("Il veicolo selezionato non appartiene al cliente.")
    values = data.model_dump(exclude={"items"})
    if values["vat_rate"] is None:
        values["vat_rate"] = (
            estimate.vat_rate if estimate.vat_rate is not None else get_workshop_settings(db).vat_rate
        )
    for key, value in values.items():
        setattr(estimate, key, value)
    estimate.items = [EstimateItem(**item.model_dump()) for item in data.items]


def _ensure_editable(estimate: Estimate) -> None:
    if estimate.work_order is not None:
        raise conflict(
            f"Il preventivo è già stato convertito nell'intervento {estimate.work_order.number} "
            "e non può essere modificato."
        )


@router.get("")
def list_estimates(
    db: DbSession,
    q: str = Query(default="", max_length=100),
    status_filter: str | None = Query(default=None, alias="status", max_length=200),
    customer_id: int | None = None,
    vehicle_id: int | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> dict:
    stmt = select(Estimate).join(Estimate.customer).join(Estimate.vehicle)
    if q.strip():
        pattern = like(q.strip())
        stmt = stmt.where(
            or_(
                Estimate.number.ilike(pattern, escape="\\"),
                Vehicle.plate.ilike(like(q.strip().replace(" ", "").upper()), escape="\\"),
                Customer.last_name.ilike(pattern, escape="\\"),
                Customer.company_name.ilike(pattern, escape="\\"),
            )
        )
    if status_filter:
        stmt = stmt.where(Estimate.status.in_(status_filter.split(",")))
    if customer_id is not None:
        stmt = stmt.where(Estimate.customer_id == customer_id)
    if vehicle_id is not None:
        stmt = stmt.where(Estimate.vehicle_id == vehicle_id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(
        stmt.options(*ESTIMATE_LOAD)
        .order_by(Estimate.issue_date.desc(), Estimate.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return {"items": [estimate_list_item(e) for e in rows], "total": total}


@router.post("", response_model=EstimateDetail, status_code=status.HTTP_201_CREATED)
def create_estimate(data: EstimateIn, db: DbSession) -> EstimateDetail:
    estimate = Estimate(number=next_number(db, Estimate, "PR", data.issue_date.year))
    _apply(db, estimate, data)
    db.add(estimate)
    db.commit()
    return estimate_detail(load_estimate(db, estimate.id))


@router.get("/{estimate_id}", response_model=EstimateDetail)
def get_estimate(estimate_id: int, db: DbSession) -> EstimateDetail:
    return estimate_detail(load_estimate(db, estimate_id))


@router.put("/{estimate_id}", response_model=EstimateDetail)
def update_estimate(estimate_id: int, data: EstimateIn, db: DbSession) -> EstimateDetail:
    estimate = load_estimate(db, estimate_id)
    _ensure_editable(estimate)
    _apply(db, estimate, data)
    db.commit()
    db.expire_all()
    return estimate_detail(load_estimate(db, estimate_id))


@router.delete("/{estimate_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_estimate(estimate_id: int, db: DbSession) -> Response:
    estimate = load_estimate(db, estimate_id)
    _ensure_editable(estimate)
    db.delete(estimate)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{estimate_id}/convert", response_model=WorkOrderDetail, status_code=201)
def convert_estimate(estimate_id: int, db: DbSession) -> WorkOrderDetail:
    """Crea un intervento a partire da un preventivo approvato, copiandone le voci."""
    estimate = load_estimate(db, estimate_id)
    if estimate.work_order is not None:
        raise conflict(f"Preventivo già convertito nell'intervento {estimate.work_order.number}.")
    if estimate.status != "approvato":
        raise conflict("Solo un preventivo approvato può essere convertito in intervento.")

    today = dt.date.today()
    wo = WorkOrder(
        number=next_number(db, WorkOrder, "OL", today.year),
        customer_id=estimate.customer_id,
        vehicle_id=estimate.vehicle_id,
        estimate_id=estimate.id,
        entry_date=today,
        mileage=estimate.vehicle.mileage or None,
        complaint=estimate.description,
        status="aperto",
        vat_rate=estimate.vat_rate,
    )
    for item in estimate.items:
        if item.item_type == "manodopera":
            wo.tasks.append(
                WorkOrderTask(
                    description=item.description,
                    category=item.category or "Altro",
                    estimated_hours=item.quantity,
                    hourly_rate=item.unit_price,
                )
            )
        elif item.item_type == "ricambio":
            wo.parts.append(
                WorkOrderPart(
                    description=item.description,
                    part_number=item.part_number,
                    quantity=item.quantity,
                    unit_price=item.unit_price,
                )
            )
        else:
            wo.other_costs.append(
                WorkOrderOtherCost(
                    description=item.description, quantity=item.quantity, unit_cost=item.unit_price
                )
            )
    db.add(wo)
    db.commit()
    db.expire_all()
    return work_order_detail(load_work_order(db, wo.id))


@router.get("/{estimate_id}/pdf")
def estimate_pdf_view(estimate_id: int, db: DbSession) -> Response:
    estimate = load_estimate(db, estimate_id)
    pdf = estimate_pdf(estimate, get_workshop_settings(db))
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="preventivo_{estimate.number}.pdf"'},
    )
