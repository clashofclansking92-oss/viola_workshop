from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from app.api.deps import DbSession, conflict, get_or_404
from app.api.loaders import APPOINTMENT_LOAD, ESTIMATE_LOAD, WORK_ORDER_LIST_LOAD, like
from app.models import Appointment, Customer, Estimate, Vehicle, WorkOrder
from app.schemas.customer import CustomerDetail, CustomerIn, CustomerOut
from app.services.serializers import (
    appointment_out,
    estimate_list_item,
    work_order_list_item,
)

router = APIRouter(prefix="/customers", tags=["clienti"])

NOT_FOUND = "Cliente non trovato."


@router.get("")
def list_customers(
    db: DbSession,
    q: str = Query(default="", max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> dict:
    stmt = select(Customer)
    if q.strip():
        pattern = like(q.strip())
        stmt = stmt.where(
            or_(
                Customer.first_name.ilike(pattern, escape="\\"),
                Customer.last_name.ilike(pattern, escape="\\"),
                Customer.company_name.ilike(pattern, escape="\\"),
                Customer.phone.ilike(pattern, escape="\\"),
                Customer.email.ilike(pattern, escape="\\"),
                (Customer.first_name + " " + Customer.last_name).ilike(pattern, escape="\\"),
                (Customer.last_name + " " + Customer.first_name).ilike(pattern, escape="\\"),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(
        stmt.order_by(Customer.last_name, Customer.first_name, Customer.id).limit(limit).offset(offset)
    ).all()
    return {"items": [CustomerOut.model_validate(c) for c in rows], "total": total}


def _detail(db: DbSession, customer_id: int) -> CustomerDetail:
    customer = db.scalar(
        select(Customer).options(selectinload(Customer.vehicles)).where(Customer.id == customer_id)
    )
    if customer is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return CustomerDetail.model_validate(customer)


@router.post("", response_model=CustomerDetail, status_code=status.HTTP_201_CREATED)
def create_customer(data: CustomerIn, db: DbSession) -> CustomerDetail:
    customer = Customer(**data.model_dump())
    db.add(customer)
    db.commit()
    return _detail(db, customer.id)


@router.get("/{customer_id}", response_model=CustomerDetail)
def get_customer(customer_id: int, db: DbSession) -> CustomerDetail:
    return _detail(db, customer_id)


@router.put("/{customer_id}", response_model=CustomerDetail)
def update_customer(customer_id: int, data: CustomerIn, db: DbSession) -> CustomerDetail:
    customer = get_or_404(db, Customer, customer_id, NOT_FOUND)
    for key, value in data.model_dump().items():
        setattr(customer, key, value)
    db.commit()
    return _detail(db, customer_id)


@router.delete("/{customer_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_customer(customer_id: int, db: DbSession) -> Response:
    customer = get_or_404(db, Customer, customer_id, NOT_FOUND)
    checks = [
        (Vehicle, "veicoli"),
        (WorkOrder, "interventi"),
        (Estimate, "preventivi"),
    ]
    linked = [
        label
        for model, label in checks
        if db.scalar(select(func.count()).select_from(model).where(model.customer_id == customer_id))
    ]
    if linked:
        raise conflict(
            "Impossibile eliminare il cliente: sono presenti "
            + ", ".join(linked)
            + " collegati. Eliminali o riassegnali prima."
        )
    db.delete(customer)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{customer_id}/history")
def customer_history(customer_id: int, db: DbSession) -> dict:
    get_or_404(db, Customer, customer_id, NOT_FOUND)
    work_orders = db.scalars(
        select(WorkOrder)
        .options(*WORK_ORDER_LIST_LOAD)
        .where(WorkOrder.customer_id == customer_id)
        .order_by(WorkOrder.entry_date.desc(), WorkOrder.id.desc())
    ).all()
    estimates = db.scalars(
        select(Estimate)
        .options(*ESTIMATE_LOAD)
        .where(Estimate.customer_id == customer_id)
        .order_by(Estimate.issue_date.desc(), Estimate.id.desc())
    ).all()
    appointments = db.scalars(
        select(Appointment)
        .options(*APPOINTMENT_LOAD)
        .where(Appointment.customer_id == customer_id)
        .order_by(Appointment.date.desc(), Appointment.start_time.desc())
    ).all()
    return {
        "work_orders": [work_order_list_item(w) for w in work_orders],
        "estimates": [estimate_list_item(e) for e in estimates],
        "appointments": [appointment_out(a) for a in appointments],
    }
