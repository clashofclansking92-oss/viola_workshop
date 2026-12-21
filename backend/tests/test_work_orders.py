import datetime as dt
from decimal import Decimal

from app.services.costs import compute_totals


def _wo(customer, vehicle, **extra):
    return {"customer_id": customer["id"], "vehicle_id": vehicle["id"], "entry_date": "2026-03-10",
            "complaint": "Rumore ai freni", **extra}  # fmt: skip


def test_create_work_order(auth_client, customer, vehicle):
    resp = auth_client.post("/api/work-orders", json=_wo(customer, vehicle, mileage=51000))
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["number"] == "OL-2026-0001"
    assert body["status"] == "aperto"
    assert body["vat_rate"] == "22.00"  # dalle impostazioni
    assert body["totals"]["total"] == "0.00"
    # Il chilometraggio del veicolo viene aggiornato
    assert auth_client.get(f"/api/vehicles/{vehicle['id']}").json()["mileage"] == 51000

    second = auth_client.post("/api/work-orders", json=_wo(customer, vehicle)).json()
    assert second["number"] == "OL-2026-0002"


def test_work_order_lines_and_totals(auth_client, customer, vehicle):
    wo = auth_client.post("/api/work-orders", json=_wo(customer, vehicle)).json()
    base = f"/api/work-orders/{wo['id']}"

    # Tariffa oraria predefinita (40,00) quando non indicata
    body = auth_client.post(f"{base}/tasks", json={"description": "Sostituzione pastiglie",
                                                    "category": "Freni", "estimated_hours": "1.5"}).json()  # fmt: skip
    assert body["tasks"][0]["hourly_rate"] == "40.00"
    assert body["tasks"][0]["labor_total"] == "60.00"

    # Le ore effettive prevalgono su quelle stimate
    task_id = body["tasks"][0]["id"]
    body = auth_client.put(f"{base}/tasks/{task_id}", json={
        "description": "Sostituzione pastiglie", "estimated_hours": "1.5", "actual_hours": "2",
        "hourly_rate": "45.50", "status": "completata"}).json()  # fmt: skip
    assert body["tasks"][0]["labor_total"] == "91.00"

    body = auth_client.post(f"{base}/parts", json={"description": "Pastiglie anteriori",
                                                    "part_number": "P123", "quantity": "1",
                                                    "unit_price": "45.90"}).json()  # fmt: skip
    body = auth_client.post(f"{base}/other-costs", json={"description": "Smaltimento",
                                                          "quantity": "1", "unit_cost": "3.10"}).json()  # fmt: skip
    totals = body["totals"]
    assert totals == {
        "labor": "91.00", "parts": "45.90", "other": "3.10", "subtotal": "140.00",
        "vat_rate": "22.00", "vat": "30.80", "total": "170.80",
    }  # fmt: skip

    part_id = body["parts"][0]["id"]
    body = auth_client.delete(f"{base}/parts/{part_id}").json()
    assert body["totals"]["parts"] == "0.00"


def test_completion_date_set_automatically(auth_client, customer, vehicle):
    wo = auth_client.post("/api/work-orders", json=_wo(customer, vehicle)).json()
    resp = auth_client.put(f"/api/work-orders/{wo['id']}", json=_wo(customer, vehicle, status="completato"))
    assert resp.json()["completion_date"] == dt.date.today().isoformat()


def test_work_order_pdf(auth_client, customer, vehicle):
    wo = auth_client.post("/api/work-orders", json=_wo(customer, vehicle)).json()
    auth_client.post(f"/api/work-orders/{wo['id']}/parts",
                     json={"description": "Olio 5W30 «sintetico» & filtro", "unit_price": "30"})  # fmt: skip
    resp = auth_client.get(f"/api/work-orders/{wo['id']}/pdf")
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "application/pdf"
    assert resp.content.startswith(b"%PDF")


def test_vehicle_with_work_orders_cannot_be_deleted(auth_client, customer, vehicle):
    auth_client.post("/api/work-orders", json=_wo(customer, vehicle))
    assert auth_client.delete(f"/api/vehicles/{vehicle['id']}").status_code == 409


def test_compute_totals_decimal_rounding():
    t = compute_totals(
        labor=[(Decimal("0.33"), Decimal("33.33"))],  # 10.9989 -> 11.00
        parts=[(Decimal("3"), Decimal("0.10"))],  # 0.30 esatto (con float sarebbe 0.30000000000000004)
        other=[],
        vat_rate=Decimal("22"),
    )
    assert t.labor == Decimal("11.00")
    assert t.parts == Decimal("0.30")
    assert t.subtotal == Decimal("11.30")
    assert t.vat == Decimal("2.49")  # 2.486 -> 2.49
    assert t.total == Decimal("13.79")
    assert all(isinstance(v, Decimal) for v in t.as_dict().values())


def test_dashboard_and_reports(auth_client, customer, vehicle):
    today = dt.date.today().isoformat()
    wo = auth_client.post("/api/work-orders", json=_wo(customer, vehicle)).json()
    auth_client.post(f"/api/work-orders/{wo['id']}/parts", json={"description": "Filtro", "unit_price": "100"})
    auth_client.put(f"/api/work-orders/{wo['id']}",
                    json=_wo(customer, vehicle, status="consegnato", paid_date=today))  # fmt: skip

    dash = auth_client.get("/api/dashboard").json()
    assert dash["revenue_month"] == "122.00"
    assert dash["completed_month_count"] == 1
    assert dash["vehicles_in_shop_count"] == 0

    monthly = auth_client.get("/api/reports/monthly", params={"year": dt.date.today().year}).json()
    assert monthly["totals"]["total"] == "122.00"
    assert monthly["months"][dt.date.today().month - 1]["work_orders"] == 1

    csv = auth_client.get("/api/reports/monthly", params={"year": dt.date.today().year, "format": "csv"})
    assert csv.headers["content-type"].startswith("text/csv")
    assert "122,00" in csv.content.decode("utf-8-sig")

    completed = auth_client.get("/api/reports/completed-work-orders").json()
    assert completed["totals"]["total"] == "122.00"
