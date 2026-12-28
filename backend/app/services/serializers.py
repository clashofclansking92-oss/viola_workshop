"""Conversione dei modelli ORM negli schemi di risposta (con i campi calcolati)."""

import datetime as dt

from app.models import (
    Appointment,
    Customer,
    Estimate,
    MaintenanceReminder,
    TireChange,
    TireSet,
    Vehicle,
    WorkOrder,
)
from app.schemas.appointment import AppointmentOut
from app.schemas.common import CustomerRef, TotalsOut, VehicleRef
from app.schemas.estimate import EstimateDetail, EstimateItemOut, EstimateListItem
from app.schemas.maintenance import ReminderOut
from app.schemas.tire import TireChangeOut, TireSetOut
from app.schemas.vehicle import VehicleListItem
from app.schemas.work_order import (
    OtherCostOut,
    PartOut,
    TaskOut,
    WorkOrderDetail,
    WorkOrderListItem,
)
from app.services.costs import estimate_totals, line_total, work_order_totals
from app.services.reminder_notices import Notice
from app.services.reminders import due_status


def customer_ref(c: Customer) -> CustomerRef:
    return CustomerRef(id=c.id, display_name=c.display_name, phone=c.phone)


def vehicle_ref(v: Vehicle) -> VehicleRef:
    return VehicleRef(id=v.id, plate=v.plate, description=v.description, mileage=v.mileage)


def vehicle_list_item(v: Vehicle) -> VehicleListItem:
    return VehicleListItem.model_validate(
        {**_columns(v), "description": v.description, "customer": customer_ref(v.customer)}
    )


def appointment_out(a: Appointment) -> AppointmentOut:
    end = dt.datetime.combine(a.date, a.start_time) + dt.timedelta(minutes=a.duration_minutes)
    return AppointmentOut.model_validate(
        {
            **_columns(a),
            "customer": customer_ref(a.customer),
            "vehicle": vehicle_ref(a.vehicle),
            "end_time": end.time(),
        }
    )


def work_order_list_item(wo: WorkOrder) -> WorkOrderListItem:
    return WorkOrderListItem.model_validate(
        {
            **_columns(wo),
            "customer": customer_ref(wo.customer),
            "vehicle": vehicle_ref(wo.vehicle),
            "total": work_order_totals(wo).total,
        }
    )


def work_order_detail(wo: WorkOrder) -> WorkOrderDetail:
    totals = work_order_totals(wo)
    return WorkOrderDetail.model_validate(
        {
            **_columns(wo),
            "customer": customer_ref(wo.customer),
            "vehicle": vehicle_ref(wo.vehicle),
            "total": totals.total,
            "estimate_number": wo.estimate.number if wo.estimate else None,
            "tasks": [
                TaskOut.model_validate(
                    {**_columns(t), "labor_total": line_total(t.billed_hours, t.hourly_rate)}
                )
                for t in wo.tasks
            ],
            "parts": [
                PartOut.model_validate({**_columns(p), "total": line_total(p.quantity, p.unit_price)})
                for p in wo.parts
            ],
            "other_costs": [
                OtherCostOut.model_validate(
                    {**_columns(o), "total": line_total(o.quantity, o.unit_cost)}
                )
                for o in wo.other_costs
            ],
            "totals": TotalsOut(**totals.as_dict()),
            "reminder": wo.reminder,
        }
    )


def estimate_list_item(e: Estimate) -> EstimateListItem:
    return EstimateListItem.model_validate(
        {
            **_columns(e),
            "customer": customer_ref(e.customer),
            "vehicle": vehicle_ref(e.vehicle),
            "total": estimate_totals(e).total,
            "work_order_id": e.work_order.id if e.work_order else None,
        }
    )


def estimate_detail(e: Estimate) -> EstimateDetail:
    totals = estimate_totals(e)
    return EstimateDetail.model_validate(
        {
            **_columns(e),
            "customer": customer_ref(e.customer),
            "vehicle": vehicle_ref(e.vehicle),
            "total": totals.total,
            "work_order_id": e.work_order.id if e.work_order else None,
            "work_order_number": e.work_order.number if e.work_order else None,
            "items": [
                EstimateItemOut.model_validate(
                    {**_columns(i), "total": line_total(i.quantity, i.unit_price)}
                )
                for i in e.items
            ],
            "totals": TotalsOut(**totals.as_dict()),
        }
    )


def reminder_out(
    r: MaintenanceReminder, today: dt.date | None = None, notice: Notice | None = None
) -> ReminderOut:
    today = today or dt.date.today()
    return ReminderOut.model_validate(
        {
            **_columns(r),
            "due_status": due_status(r, r.vehicle.mileage, today),
            "vehicle": vehicle_ref(r.vehicle),
            "customer": customer_ref(r.vehicle.customer),
            "notice": notice,
        }
    )


_DUE_ORDER = {"scaduta": 0, "in_scadenza": 1, "programmata": 2, "completata": 3}


def reminder_sort_key(r: ReminderOut):
    return (_DUE_ORDER[r.due_status], r.next_date or dt.date.max, r.next_mileage or 0)


def _columns(obj) -> dict:
    return {c.key: getattr(obj, c.key) for c in obj.__mapper__.column_attrs}


def tire_set_out(t: TireSet) -> TireSetOut:
    return TireSetOut.model_validate(
        {**_columns(t), "vehicle": vehicle_ref(t.vehicle), "customer": customer_ref(t.vehicle.customer)}
    )


def tire_change_out(c: TireChange) -> TireChangeOut:
    return TireChangeOut.model_validate(
        {
            **_columns(c),
            "mounted_set": c.mounted_set,
            "removed_set": c.removed_set,
            "vehicle": vehicle_ref(c.vehicle),
            "customer": customer_ref(c.vehicle.customer),
        }
    )
