import datetime as dt
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Query
from fastapi.encoders import jsonable_encoder
from sqlalchemy import select

from app.api.deps import DbSession, bad_request, get_or_404
from app.api.loaders import ESTIMATE_LOAD, WORK_ORDER_LIST_LOAD
from app.models import Customer, Estimate, MaintenanceHistory, Vehicle, WorkOrder
from app.models.enums import ESTIMATE_STATUS_LABELS, WORK_ORDER_STATUS_LABELS
from app.services.costs import estimate_totals, work_order_totals
from app.services.csv_export import csv_response
from app.services.serializers import estimate_list_item, work_order_list_item

router = APIRouter(prefix="/reports", tags=["report"])

Format = Literal["json", "csv"]
AMOUNT_KEYS = ("labor", "parts", "other", "subtotal", "vat", "total")
MONTHS = [
    "Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno",
    "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre",
]  # fmt: skip


CENT = Decimal("0.01")


def _json(data):
    """Importi come stringhe esatte a 2 decimali ("122.00"), come nel resto dell'API: mai float."""
    return jsonable_encoder(data, custom_encoder={Decimal: lambda d: str(d.quantize(CENT))})


def _zero_totals() -> dict[str, Decimal]:
    return {k: Decimal("0.00") for k in AMOUNT_KEYS}


@router.get("/completed-work-orders")
def completed_work_orders(
    db: DbSession,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    format: Format = "json",
):
    if date_from and date_to and date_from > date_to:
        raise bad_request("La data iniziale deve precedere quella finale.")
    stmt = (
        select(WorkOrder)
        .options(*WORK_ORDER_LIST_LOAD)
        .where(WorkOrder.status.in_(("completato", "consegnato")))
    )
    if date_from:
        stmt = stmt.where(WorkOrder.completion_date >= date_from)
    if date_to:
        stmt = stmt.where(WorkOrder.completion_date <= date_to)
    rows = list(db.scalars(stmt.order_by(WorkOrder.completion_date, WorkOrder.id)))

    totals = _zero_totals()
    items = []
    for wo in rows:
        t = work_order_totals(wo)
        amounts = {k: getattr(t, k) for k in AMOUNT_KEYS}
        for k in AMOUNT_KEYS:
            totals[k] += amounts[k]
        items.append((wo, amounts))

    if format == "csv":
        return csv_response(
            "interventi_completati.csv",
            ["Numero", "Data completamento", "Cliente", "Targa", "Veicolo", "Stato",
             "Manodopera", "Ricambi", "Altri costi", "Imponibile", "IVA", "Totale", "Pagato il"],
            [
                [wo.number, wo.completion_date, wo.customer.display_name, wo.vehicle.plate,
                 wo.vehicle.description, WORK_ORDER_STATUS_LABELS.get(wo.status, wo.status),
                 *(a[k] for k in AMOUNT_KEYS), wo.paid_date]
                for wo, a in items
            ]
            + [["TOTALE", "", "", "", "", "", *(totals[k] for k in AMOUNT_KEYS), ""]],
        )  # fmt: skip
    return _json({
        "items": [
            {**work_order_list_item(wo).model_dump(), **{k: a[k] for k in AMOUNT_KEYS if k != "total"}}
            for wo, a in items
        ],
        "totals": {**totals, "vat_rate": None},
    })


@router.get("/monthly")
def monthly_report(
    db: DbSession, year: int = Query(default_factory=lambda: dt.date.today().year, ge=2000, le=2100),
    format: Format = "json",
):
    """Incassi mensili: interventi con data di pagamento nell'anno indicato."""
    rows = db.scalars(
        select(WorkOrder)
        .options(*WORK_ORDER_LIST_LOAD)
        .where(WorkOrder.paid_date >= dt.date(year, 1, 1), WorkOrder.paid_date <= dt.date(year, 12, 31))
    )
    months = [{"month": m, "work_orders": 0, **_zero_totals()} for m in range(1, 13)]
    totals = {"work_orders": 0, **_zero_totals()}
    for wo in rows:
        t = work_order_totals(wo)
        month = months[wo.paid_date.month - 1]
        month["work_orders"] += 1
        totals["work_orders"] += 1
        for k in AMOUNT_KEYS:
            month[k] += getattr(t, k)
            totals[k] += getattr(t, k)

    if format == "csv":
        header = ["Mese", "Interventi", "Manodopera", "Ricambi", "Altri costi", "Imponibile", "IVA", "Totale"]
        body = [[MONTHS[m["month"] - 1], m["work_orders"], *(m[k] for k in AMOUNT_KEYS)] for m in months]
        body.append(["TOTALE", totals["work_orders"], *(totals[k] for k in AMOUNT_KEYS)])
        return csv_response(f"incassi_{year}.csv", header, body)
    return _json({"year": year, "months": months, "totals": totals})


@router.get("/outstanding-estimates")
def outstanding_estimates(db: DbSession, format: Format = "json"):
    rows = list(
        db.scalars(
            select(Estimate)
            .options(*ESTIMATE_LOAD)
            .where(Estimate.status.in_(("bozza", "in_attesa")))
            .order_by(Estimate.issue_date, Estimate.id)
        )
    )
    if format == "csv":
        return csv_response(
            "preventivi_in_sospeso.csv",
            ["Numero", "Data", "Valido fino al", "Cliente", "Telefono", "Targa", "Stato", "Totale"],
            [
                [e.number, e.issue_date, e.valid_until, e.customer.display_name, e.customer.phone,
                 e.vehicle.plate, ESTIMATE_STATUS_LABELS.get(e.status, e.status), estimate_totals(e).total]
                for e in rows
            ],
        )  # fmt: skip
    items = [estimate_list_item(e) for e in rows]
    return _json({"items": items, "total_amount": sum((i.total for i in items), Decimal("0.00"))})


@router.get("/customer-history/{customer_id}")
def customer_history_csv(customer_id: int, db: DbSession, format: Literal["csv"] = "csv"):
    customer = get_or_404(db, Customer, customer_id, "Cliente non trovato.")
    work_orders = db.scalars(
        select(WorkOrder)
        .options(*WORK_ORDER_LIST_LOAD)
        .where(WorkOrder.customer_id == customer_id)
        .order_by(WorkOrder.entry_date)
    )
    estimates = db.scalars(
        select(Estimate)
        .options(*ESTIMATE_LOAD)
        .where(Estimate.customer_id == customer_id)
        .order_by(Estimate.issue_date)
    )
    rows = [
        ["Intervento", wo.number, wo.entry_date, wo.completion_date, wo.vehicle.plate,
         wo.complaint, WORK_ORDER_STATUS_LABELS.get(wo.status, wo.status), work_order_totals(wo).total]
        for wo in work_orders
    ] + [
        ["Preventivo", e.number, e.issue_date, None, e.vehicle.plate, e.description,
         ESTIMATE_STATUS_LABELS.get(e.status, e.status), estimate_totals(e).total]
        for e in estimates
    ]  # fmt: skip
    return csv_response(
        f"storico_cliente_{customer.id}.csv",
        ["Tipo", "Numero", "Data", "Data completamento", "Targa", "Descrizione", "Stato", "Totale"],
        rows,
    )


@router.get("/vehicle-history/{vehicle_id}")
def vehicle_history_csv(vehicle_id: int, db: DbSession, format: Literal["csv"] = "csv"):
    vehicle = get_or_404(db, Vehicle, vehicle_id, "Veicolo non trovato.")
    work_orders = db.scalars(
        select(WorkOrder)
        .options(*WORK_ORDER_LIST_LOAD)
        .where(WorkOrder.vehicle_id == vehicle_id)
        .order_by(WorkOrder.entry_date)
    )
    history = db.scalars(
        select(MaintenanceHistory)
        .where(MaintenanceHistory.vehicle_id == vehicle_id)
        .order_by(MaintenanceHistory.performed_date)
    )
    rows = [
        ["Intervento", wo.entry_date, wo.number, wo.mileage,
         " / ".join(p for p in (wo.complaint, wo.work_performed) if p),
         WORK_ORDER_STATUS_LABELS.get(wo.status, wo.status), work_order_totals(wo).total]
        for wo in work_orders
    ] + [
        ["Manutenzione", h.performed_date, h.maintenance_type, h.mileage, h.notes, "Eseguita", None]
        for h in history
    ]  # fmt: skip
    rows.sort(key=lambda r: r[1])
    return csv_response(
        f"storico_veicolo_{vehicle.plate}.csv",
        ["Tipo", "Data", "Riferimento", "Km", "Descrizione", "Stato", "Totale"],
        rows,
    )
