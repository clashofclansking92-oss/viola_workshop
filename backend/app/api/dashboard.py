import datetime as dt
from decimal import Decimal

from fastapi import APIRouter
from sqlalchemy import func, select

from app.api.deps import DbSession
from app.api.loaders import APPOINTMENT_LOAD, ESTIMATE_LOAD, WORK_ORDER_LIST_LOAD
from app.api.reminders import list_reminder_outs
from app.models import Appointment, Estimate, WorkOrder
from app.services.costs import work_order_totals
from app.services.serializers import appointment_out, estimate_list_item, work_order_list_item

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def month_bounds(day: dt.date) -> tuple[dt.date, dt.date]:
    start = day.replace(day=1)
    next_month = (start + dt.timedelta(days=32)).replace(day=1)
    return start, next_month


@router.get("")
def dashboard(db: DbSession) -> dict:
    today = dt.date.today()
    month_start, next_month = month_bounds(today)

    def work_orders(*conditions, order=(WorkOrder.entry_date, WorkOrder.id), limit=None):
        stmt = select(WorkOrder).options(*WORK_ORDER_LIST_LOAD).where(*conditions).order_by(*order)
        if limit:
            stmt = stmt.limit(limit)
        return [work_order_list_item(w) for w in db.scalars(stmt)]

    appointments = db.scalars(
        select(Appointment)
        .options(*APPOINTMENT_LOAD)
        .where(Appointment.date == today, Appointment.status != "annullato")
        .order_by(Appointment.start_time)
    )
    # Prossimi appuntamenti: quelli di oggi non ancora finiti e quelli dei giorni seguenti.
    now = dt.datetime.now()
    upcoming = []
    for a in db.scalars(
        select(Appointment)
        .options(*APPOINTMENT_LOAD)
        .where(Appointment.date >= today, Appointment.status.not_in(("annullato", "completato")))
        .order_by(Appointment.date, Appointment.start_time)
        .limit(30)
    ):
        end = dt.datetime.combine(a.date, a.start_time) + dt.timedelta(minutes=a.duration_minutes)
        if end > now:
            upcoming.append(appointment_out(a))
        if len(upcoming) == 4:
            break
    pending = db.scalars(
        select(Estimate)
        .options(*ESTIMATE_LOAD)
        .where(Estimate.status == "in_attesa")
        .order_by(Estimate.issue_date)
    )
    done = ("completato", "consegnato")
    completed_month = db.scalar(
        select(func.count())
        .select_from(WorkOrder)
        .where(
            WorkOrder.status.in_(done),
            WorkOrder.completion_date >= month_start,
            WorkOrder.completion_date < next_month,
        )
    )
    paid = db.scalars(
        select(WorkOrder)
        .options(*WORK_ORDER_LIST_LOAD)
        .where(WorkOrder.paid_date >= month_start, WorkOrder.paid_date < next_month)
    )
    revenue = sum((work_order_totals(w).total for w in paid), Decimal("0.00"))

    return {
        "today_appointments": [appointment_out(a) for a in appointments],
        "upcoming_appointments": upcoming,
        "vehicles_in_shop_count": db.scalar(
            select(func.count()).select_from(WorkOrder).where(WorkOrder.status != "consegnato")
        ),
        "in_progress": work_orders(WorkOrder.status == "in_lavorazione"),
        "to_complete": work_orders(
            WorkOrder.status.in_(("aperto", "attesa_ricambi", "attesa_autorizzazione"))
        ),
        "pending_estimates": [estimate_list_item(e) for e in pending],
        "completed_month_count": completed_month,
        "recent_completed": work_orders(
            WorkOrder.status.in_(done),
            order=(WorkOrder.completion_date.desc(), WorkOrder.id.desc()),
            limit=5,
        ),
        "revenue_month": revenue,
        "upcoming_maintenance": list_reminder_outs(db, today=today)[:10],
    }
