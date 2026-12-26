import datetime as dt

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select

from app.api.deps import DbSession, bad_request, get_or_404, get_workshop_settings
from app.api.loaders import WORK_ORDER_DETAIL_LOAD, WORK_ORDER_LIST_LOAD, like
from app.models import (
    Customer,
    Vehicle,
    WorkOrder,
    WorkOrderOtherCost,
    WorkOrderPart,
    WorkOrderTask,
)
from app.schemas.work_order import (
    OtherCostIn,
    PartIn,
    TaskIn,
    WorkOrderDetail,
    WorkOrderIn,
)
from app.services.numbering import next_number
from app.services.pdf import work_order_pdf
from app.services.reminders import sync_work_order_reminder
from app.services.serializers import work_order_detail, work_order_list_item

router = APIRouter(prefix="/work-orders", tags=["interventi"])

NOT_FOUND = "Intervento non trovato."


def load_work_order(db: DbSession, work_order_id: int) -> WorkOrder:
    wo = db.scalar(
        select(WorkOrder).options(*WORK_ORDER_DETAIL_LOAD).where(WorkOrder.id == work_order_id)
    )
    if wo is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return wo


def _detail(db: DbSession, work_order_id: int) -> WorkOrderDetail:
    db.expire_all()
    return work_order_detail(load_work_order(db, work_order_id))


def _apply(db: DbSession, wo: WorkOrder, data: WorkOrderIn) -> None:
    get_or_404(db, Customer, data.customer_id, "Cliente non trovato.")
    vehicle = get_or_404(db, Vehicle, data.vehicle_id, "Veicolo non trovato.")
    if vehicle.customer_id != data.customer_id:
        raise bad_request("Il veicolo selezionato non appartiene al cliente.")
    values = data.model_dump(exclude={"next_reminder"})
    if values["vat_rate"] is None:
        values["vat_rate"] = wo.vat_rate if wo.vat_rate is not None else get_workshop_settings(db).vat_rate
    if values["status"] in ("completato", "consegnato") and values["completion_date"] is None:
        values["completion_date"] = dt.date.today()
    for key, value in values.items():
        setattr(wo, key, value)
    if data.mileage is not None and data.mileage > vehicle.mileage:
        vehicle.mileage = data.mileage


@router.get("")
def list_work_orders(
    db: DbSession,
    q: str = Query(default="", max_length=100),
    status_filter: str | None = Query(default=None, alias="status", max_length=200),
    customer_id: int | None = None,
    vehicle_id: int | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> dict:
    stmt = select(WorkOrder).join(WorkOrder.customer).join(WorkOrder.vehicle)
    if q.strip():
        pattern = like(q.strip())
        stmt = stmt.where(
            or_(
                WorkOrder.number.ilike(pattern, escape="\\"),
                Vehicle.plate.ilike(like(q.strip().replace(" ", "").upper()), escape="\\"),
                Customer.last_name.ilike(pattern, escape="\\"),
                Customer.company_name.ilike(pattern, escape="\\"),
            )
        )
    if status_filter:
        stmt = stmt.where(WorkOrder.status.in_(status_filter.split(",")))
    if customer_id is not None:
        stmt = stmt.where(WorkOrder.customer_id == customer_id)
    if vehicle_id is not None:
        stmt = stmt.where(WorkOrder.vehicle_id == vehicle_id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(
        stmt.options(*WORK_ORDER_LIST_LOAD)
        .order_by(WorkOrder.entry_date.desc(), WorkOrder.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return {"items": [work_order_list_item(w) for w in rows], "total": total}


@router.post("", response_model=WorkOrderDetail, status_code=status.HTTP_201_CREATED)
def create_work_order(data: WorkOrderIn, db: DbSession) -> WorkOrderDetail:
    # Un oggetto nuovo non ha ancora vat_rate: _apply usa l'IVA delle impostazioni.
    wo = WorkOrder(number=next_number(db, WorkOrder, "OL", data.entry_date.year))
    _apply(db, wo, data)
    db.add(wo)
    db.flush()
    sync_work_order_reminder(db, wo, data.next_reminder)
    db.commit()
    return _detail(db, wo.id)


@router.get("/{work_order_id}", response_model=WorkOrderDetail)
def get_work_order(work_order_id: int, db: DbSession) -> WorkOrderDetail:
    return work_order_detail(load_work_order(db, work_order_id))


@router.put("/{work_order_id}", response_model=WorkOrderDetail)
def update_work_order(work_order_id: int, data: WorkOrderIn, db: DbSession) -> WorkOrderDetail:
    wo = get_or_404(db, WorkOrder, work_order_id, NOT_FOUND)
    _apply(db, wo, data)
    db.flush()
    sync_work_order_reminder(db, wo, data.next_reminder)
    db.commit()
    return _detail(db, work_order_id)


@router.delete("/{work_order_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_work_order(work_order_id: int, db: DbSession) -> Response:
    wo = get_or_404(db, WorkOrder, work_order_id, NOT_FOUND)
    db.delete(wo)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{work_order_id}/pdf")
def work_order_pdf_view(work_order_id: int, db: DbSession) -> Response:
    wo = load_work_order(db, work_order_id)
    pdf = work_order_pdf(wo, get_workshop_settings(db))
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="intervento_{wo.number}.pdf"'},
    )


# --- Righe: lavorazioni, ricambi, altri costi --------------------------------------------


def _line(db: DbSession, model, work_order_id: int, line_id: int):
    line = db.get(model, line_id)
    if line is None or line.work_order_id != work_order_id:
        raise HTTPException(status_code=404, detail="Riga non trovata.")
    return line


def _task_values(db: DbSession, data: TaskIn) -> dict:
    values = data.model_dump()
    if values["hourly_rate"] is None:
        values["hourly_rate"] = get_workshop_settings(db).default_hourly_rate
    return values


@router.post("/{work_order_id}/tasks", response_model=WorkOrderDetail)
def add_task(work_order_id: int, data: TaskIn, db: DbSession) -> WorkOrderDetail:
    get_or_404(db, WorkOrder, work_order_id, NOT_FOUND)
    db.add(WorkOrderTask(work_order_id=work_order_id, **_task_values(db, data)))
    db.commit()
    return _detail(db, work_order_id)


@router.put("/{work_order_id}/tasks/{task_id}", response_model=WorkOrderDetail)
def update_task(work_order_id: int, task_id: int, data: TaskIn, db: DbSession) -> WorkOrderDetail:
    task = _line(db, WorkOrderTask, work_order_id, task_id)
    for key, value in _task_values(db, data).items():
        setattr(task, key, value)
    db.commit()
    return _detail(db, work_order_id)


@router.delete("/{work_order_id}/tasks/{task_id}", response_model=WorkOrderDetail)
def delete_task(work_order_id: int, task_id: int, db: DbSession) -> WorkOrderDetail:
    db.delete(_line(db, WorkOrderTask, work_order_id, task_id))
    db.commit()
    return _detail(db, work_order_id)


@router.post("/{work_order_id}/parts", response_model=WorkOrderDetail)
def add_part(work_order_id: int, data: PartIn, db: DbSession) -> WorkOrderDetail:
    get_or_404(db, WorkOrder, work_order_id, NOT_FOUND)
    db.add(WorkOrderPart(work_order_id=work_order_id, **data.model_dump()))
    db.commit()
    return _detail(db, work_order_id)


@router.put("/{work_order_id}/parts/{part_id}", response_model=WorkOrderDetail)
def update_part(work_order_id: int, part_id: int, data: PartIn, db: DbSession) -> WorkOrderDetail:
    part = _line(db, WorkOrderPart, work_order_id, part_id)
    for key, value in data.model_dump().items():
        setattr(part, key, value)
    db.commit()
    return _detail(db, work_order_id)


@router.delete("/{work_order_id}/parts/{part_id}", response_model=WorkOrderDetail)
def delete_part(work_order_id: int, part_id: int, db: DbSession) -> WorkOrderDetail:
    db.delete(_line(db, WorkOrderPart, work_order_id, part_id))
    db.commit()
    return _detail(db, work_order_id)


@router.post("/{work_order_id}/other-costs", response_model=WorkOrderDetail)
def add_other_cost(work_order_id: int, data: OtherCostIn, db: DbSession) -> WorkOrderDetail:
    get_or_404(db, WorkOrder, work_order_id, NOT_FOUND)
    db.add(WorkOrderOtherCost(work_order_id=work_order_id, **data.model_dump()))
    db.commit()
    return _detail(db, work_order_id)


@router.put("/{work_order_id}/other-costs/{cost_id}", response_model=WorkOrderDetail)
def update_other_cost(
    work_order_id: int, cost_id: int, data: OtherCostIn, db: DbSession
) -> WorkOrderDetail:
    cost = _line(db, WorkOrderOtherCost, work_order_id, cost_id)
    for key, value in data.model_dump().items():
        setattr(cost, key, value)
    db.commit()
    return _detail(db, work_order_id)


@router.delete("/{work_order_id}/other-costs/{cost_id}", response_model=WorkOrderDetail)
def delete_other_cost(work_order_id: int, cost_id: int, db: DbSession) -> WorkOrderDetail:
    db.delete(_line(db, WorkOrderOtherCost, work_order_id, cost_id))
    db.commit()
    return _detail(db, work_order_id)
