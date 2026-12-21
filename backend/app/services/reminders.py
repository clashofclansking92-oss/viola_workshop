"""Logica dei promemoria di manutenzione."""

import calendar
import datetime as dt

from sqlalchemy.orm import Session

from app.models import MaintenanceHistory, MaintenanceReminder

DUE_SOON_DAYS = 30
DUE_SOON_KM = 1000


def add_months(value: dt.date, months: int) -> dt.date:
    month_index = value.month - 1 + months
    year = value.year + month_index // 12
    month = month_index % 12 + 1
    day = min(value.day, calendar.monthrange(year, month)[1])
    return dt.date(year, month, day)


def due_status(reminder: MaintenanceReminder, current_mileage: int, today: dt.date) -> str:
    """Restituisce 'scaduta', 'in_scadenza', 'programmata' o 'completata'."""
    if reminder.status == "completato":
        return "completata"
    nd, nk = reminder.next_date, reminder.next_mileage
    if (nd is not None and nd < today) or (nk is not None and current_mileage >= nk):
        return "scaduta"
    if (nd is not None and nd <= today + dt.timedelta(days=DUE_SOON_DAYS)) or (
        nk is not None and current_mileage >= nk - DUE_SOON_KM
    ):
        return "in_scadenza"
    return "programmata"


def complete_reminder(
    db: Session,
    reminder: MaintenanceReminder,
    performed_date: dt.date,
    mileage: int | None,
    notes: str,
    work_order_id: int | None = None,
    next_date: dt.date | None = None,
    next_mileage: int | None = None,
    schedule_next: bool = True,
) -> MaintenanceReminder | None:
    """Segna il promemoria come eseguito, registra lo storico e programma il successivo.

    Il promemoria successivo usa le date/km indicati oppure, se assenti, gli intervalli
    configurati (mesi / km). Restituisce il nuovo promemoria, se creato.
    """
    vehicle = reminder.vehicle
    db.add(
        MaintenanceHistory(
            vehicle_id=reminder.vehicle_id,
            reminder_id=reminder.id,
            work_order_id=work_order_id,
            maintenance_type=reminder.maintenance_type,
            performed_date=performed_date,
            mileage=mileage,
            notes=notes,
        )
    )
    reminder.status = "completato"
    reminder.last_date = performed_date
    reminder.last_mileage = mileage
    if mileage is not None and mileage > vehicle.mileage:
        vehicle.mileage = mileage

    if not schedule_next:
        return None
    if next_date is None and reminder.interval_months:
        next_date = add_months(performed_date, reminder.interval_months)
    if next_mileage is None and reminder.interval_km and mileage is not None:
        next_mileage = mileage + reminder.interval_km
    if next_date is None and next_mileage is None:
        return None

    new_reminder = MaintenanceReminder(
        vehicle_id=reminder.vehicle_id,
        maintenance_type=reminder.maintenance_type,
        last_date=performed_date,
        last_mileage=mileage,
        next_date=next_date,
        next_mileage=next_mileage,
        interval_months=reminder.interval_months,
        interval_km=reminder.interval_km,
        notes=reminder.notes,
        status="attivo",
    )
    db.add(new_reminder)
    return new_reminder
