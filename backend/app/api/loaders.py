"""Opzioni di caricamento condivise (evitano query N+1) e utilità per le ricerche."""

from sqlalchemy.orm import joinedload, selectinload

from app.models import (
    Appointment,
    Estimate,
    MaintenanceReminder,
    Vehicle,
    WorkOrder,
)

WORK_ORDER_LIST_LOAD = (
    joinedload(WorkOrder.customer),
    joinedload(WorkOrder.vehicle),
    selectinload(WorkOrder.tasks),
    selectinload(WorkOrder.parts),
    selectinload(WorkOrder.other_costs),
)
WORK_ORDER_DETAIL_LOAD = (*WORK_ORDER_LIST_LOAD, joinedload(WorkOrder.estimate), joinedload(WorkOrder.reminder))

ESTIMATE_LOAD = (
    joinedload(Estimate.customer),
    joinedload(Estimate.vehicle),
    selectinload(Estimate.items),
    selectinload(Estimate.work_order),
)

APPOINTMENT_LOAD = (joinedload(Appointment.customer), joinedload(Appointment.vehicle))

REMINDER_LOAD = (joinedload(MaintenanceReminder.vehicle).joinedload(Vehicle.customer),)


def like(q: str) -> str:
    """Pattern ILIKE con i caratteri jolly dell'utente neutralizzati (usare escape='\\')."""
    escaped = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"
