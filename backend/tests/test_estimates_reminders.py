import datetime as dt

from app.services.messages import whatsapp_phone
from app.services.reminders import add_months


def _estimate(customer, vehicle, status="bozza"):
    return {
        "customer_id": customer["id"], "vehicle_id": vehicle["id"], "issue_date": "2026-03-01",
        "description": "Sostituzione distribuzione", "status": status,
        "items": [
            {"item_type": "manodopera", "description": "Smontaggio e montaggio", "quantity": "4",
             "unit_price": "40", "category": "Distribuzione"},
            {"item_type": "ricambio", "description": "Kit distribuzione", "part_number": "KD1",
             "quantity": "1", "unit_price": "250"},
            {"item_type": "altro", "description": "Liquido refrigerante", "quantity": "2", "unit_price": "7.50"},
        ],
    }  # fmt: skip


def test_estimate_totals_and_conversion(auth_client, customer, vehicle):
    resp = auth_client.post("/api/estimates", json=_estimate(customer, vehicle))
    assert resp.status_code == 201, resp.text
    est = resp.json()
    assert est["number"] == "PR-2026-0001"
    assert est["totals"]["subtotal"] == "425.00"
    assert est["totals"]["total"] == "518.50"

    # Non approvato: conversione rifiutata
    assert auth_client.post(f"/api/estimates/{est['id']}/convert").status_code == 409

    auth_client.put(f"/api/estimates/{est['id']}", json=_estimate(customer, vehicle, status="approvato"))
    resp = auth_client.post(f"/api/estimates/{est['id']}/convert")
    assert resp.status_code == 201, resp.text
    wo = resp.json()
    assert wo["estimate_number"] == "PR-2026-0001"
    assert wo["totals"]["total"] == "518.50"
    assert wo["tasks"][0]["estimated_hours"] == "4.00"
    assert wo["parts"][0]["part_number"] == "KD1"

    # Già convertito: non modificabile né riconvertibile
    assert auth_client.post(f"/api/estimates/{est['id']}/convert").status_code == 409
    assert auth_client.put(f"/api/estimates/{est['id']}", json=_estimate(customer, vehicle)).status_code == 409
    assert auth_client.get(f"/api/estimates/{est['id']}").json()["work_order_id"] == wo["id"]
    assert auth_client.get(f"/api/estimates/{est['id']}/pdf").content.startswith(b"%PDF")


def test_estimate_item_validation_field_path(auth_client, customer, vehicle):
    data = _estimate(customer, vehicle)
    data["items"][0]["description"] = ""
    resp = auth_client.post("/api/estimates", json=data)
    assert resp.status_code == 422
    assert resp.json()["errors"][0]["field"] == "items.0.description"


def test_reminder_due_status(auth_client, vehicle):
    today = dt.date.today()

    def create(**kw):
        resp = auth_client.post("/api/reminders", json={"vehicle_id": vehicle["id"], "maintenance_type": "Tagliando", **kw})
        assert resp.status_code == 201, resp.text
        return resp.json()

    assert create(next_date=(today - dt.timedelta(days=1)).isoformat())["due_status"] == "scaduta"
    assert create(next_date=(today + dt.timedelta(days=10)).isoformat())["due_status"] == "in_scadenza"
    assert create(next_date=(today + dt.timedelta(days=90)).isoformat())["due_status"] == "programmata"
    # Veicolo a 50.000 km
    assert create(next_mileage=50000)["due_status"] == "scaduta"
    assert create(next_mileage=50500)["due_status"] == "in_scadenza"
    assert create(next_mileage=60000)["due_status"] == "programmata"

    listed = auth_client.get("/api/reminders").json()
    assert [r["due_status"] for r in listed][:2] == ["scaduta", "scaduta"]
    assert len(auth_client.get("/api/reminders", params={"due_status": "programmata"}).json()) == 2

    dash = auth_client.get("/api/dashboard").json()
    assert len(dash["upcoming_maintenance"]) == 6


def test_reminder_requires_next_date_or_mileage(auth_client, vehicle):
    resp = auth_client.post("/api/reminders", json={"vehicle_id": vehicle["id"], "maintenance_type": "Cambio olio"})
    assert resp.status_code == 422


def test_complete_reminder_schedules_next(auth_client, vehicle):
    reminder = auth_client.post("/api/reminders", json={
        "vehicle_id": vehicle["id"], "maintenance_type": "Cambio olio", "next_date": "2026-01-31",
        "interval_months": 12, "interval_km": 15000}).json()  # fmt: skip

    resp = auth_client.post(f"/api/reminders/{reminder['id']}/complete",
                            json={"performed_date": "2026-02-01", "mileage": 52000, "notes": "Olio 5W30"})  # fmt: skip
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["completed"]["status"] == "completato"
    assert body["completed"]["due_status"] == "completata"
    assert body["next"]["next_date"] == "2027-02-01"
    assert body["next"]["next_mileage"] == 67000
    assert body["next"]["last_mileage"] == 52000

    history = auth_client.get(f"/api/vehicles/{vehicle['id']}/history").json()
    assert history["maintenance_history"][0]["maintenance_type"] == "Cambio olio"
    assert auth_client.get(f"/api/vehicles/{vehicle['id']}").json()["mileage"] == 52000

    # Non si può completare due volte
    again = auth_client.post(f"/api/reminders/{reminder['id']}/complete", json={"performed_date": "2026-02-02"})
    assert again.status_code == 400


def test_complete_reminder_without_next(auth_client, vehicle):
    reminder = auth_client.post("/api/reminders", json={
        "vehicle_id": vehicle["id"], "maintenance_type": "Controllo batteria", "next_date": "2026-05-01"}).json()  # fmt: skip
    body = auth_client.post(f"/api/reminders/{reminder['id']}/complete",
                            json={"performed_date": "2026-04-20", "schedule_next": False}).json()  # fmt: skip
    assert body["next"] is None


def test_add_months_end_of_month():
    assert add_months(dt.date(2026, 1, 31), 1) == dt.date(2026, 2, 28)
    assert add_months(dt.date(2026, 11, 15), 3) == dt.date(2027, 2, 15)


def test_whatsapp_phone_normalization():
    assert whatsapp_phone("333 123 4567", "39") == "393331234567"
    assert whatsapp_phone("+39 333-1234567", "39") == "393331234567"
    assert whatsapp_phone("0039 333 1234567", "39") == "393331234567"
    assert whatsapp_phone("393331234567", "39") == "393331234567"
    assert whatsapp_phone("02 1234567", "39") == "39021234567"
    assert whatsapp_phone("", "39") is None


def test_notification_message(auth_client, vehicle):
    reminder = auth_client.post("/api/reminders", json={
        "vehicle_id": vehicle["id"], "maintenance_type": "Tagliando", "next_date": "2026-06-30"}).json()  # fmt: skip
    msg = auth_client.get(f"/api/notifications/reminder/{reminder['id']}/message").json()
    assert "AB123CD" in msg["text"]
    assert "30/06/2026" in msg["text"]
    assert msg["whatsapp_phone"] == "393331234567"
    assert msg["whatsapp_url"].startswith("https://wa.me/393331234567?text=")
    assert msg["email_enabled"] is False

    resp = auth_client.post(f"/api/notifications/reminder/{reminder['id']}/email",
                            json={"subject": "Promemoria", "text": "Testo"})  # fmt: skip
    assert resp.status_code == 503


def test_categories(auth_client):
    resp = auth_client.post("/api/categories", json={"name": "Climatizzazione"})
    assert resp.status_code == 201
    assert auth_client.post("/api/categories", json={"name": "climatizzazione"}).status_code == 409
    names = [c["name"] for c in auth_client.get("/api/categories").json()]
    assert "Climatizzazione" in names
    assert auth_client.delete(f"/api/categories/{resp.json()['id']}").status_code == 204


def test_settings_update(auth_client):
    data = auth_client.get("/api/settings").json()
    data.pop("email_enabled")
    data.update(vat_rate="10", default_hourly_rate="50")
    resp = auth_client.put("/api/settings", json=data)
    assert resp.status_code == 200, resp.text
    assert resp.json()["vat_rate"] == "10.00"
