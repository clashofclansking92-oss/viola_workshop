def _appt(customer, vehicle, start="09:00", duration=60, technician="", date="2026-03-10"):
    return {
        "customer_id": customer["id"], "vehicle_id": vehicle["id"], "date": date,
        "start_time": start, "duration_minutes": duration, "description": "Tagliando",
        "technician": technician,
    }  # fmt: skip


def test_create_appointment(auth_client, customer, vehicle):
    resp = auth_client.post("/api/appointments", json=_appt(customer, vehicle))
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["status"] == "programmato"
    assert body["end_time"] == "10:00:00"
    assert body["vehicle"]["plate"] == "AB123CD"


def test_overlap_detection_and_force(auth_client, customer, vehicle):
    assert auth_client.post("/api/appointments", json=_appt(customer, vehicle)).status_code == 201

    resp = auth_client.post("/api/appointments", json=_appt(customer, vehicle, start="09:30"))
    assert resp.status_code == 409
    assert resp.json()["code"] == "overlap"

    resp = auth_client.post("/api/appointments?force=true", json=_appt(customer, vehicle, start="09:30"))
    assert resp.status_code == 201


def test_no_overlap_when_adjacent_or_different_technician(auth_client, customer, vehicle):
    first = _appt(customer, vehicle, technician="Paolo")
    assert auth_client.post("/api/appointments", json=first).status_code == 201
    assert auth_client.post("/api/appointments", json=_appt(customer, vehicle, start="10:00")).status_code == 201
    # 09:15-10:00 si sovrappone solo a Paolo (tecnico diverso): nessun conflitto.
    other_tech = _appt(customer, vehicle, start="09:15", duration=45, technician="Gianni")
    assert auth_client.post("/api/appointments", json=other_tech).status_code == 201
    # Un appuntamento senza tecnico, invece, è in conflitto con chiunque.
    unassigned_overlap = _appt(customer, vehicle, start="10:30", technician="Gianni")
    assert auth_client.post("/api/appointments", json=unassigned_overlap).status_code == 409


def test_cancelled_appointment_frees_slot(auth_client, customer, vehicle):
    appt = auth_client.post("/api/appointments", json=_appt(customer, vehicle)).json()
    resp = auth_client.post(f"/api/appointments/{appt['id']}/cancel")
    assert resp.json()["status"] == "annullato"
    assert auth_client.post("/api/appointments", json=_appt(customer, vehicle)).status_code == 201


def test_vehicle_must_belong_to_customer(auth_client, customer, vehicle):
    other = auth_client.post("/api/customers", json={"first_name": "Anna", "last_name": "Verdi"}).json()
    data = _appt(customer, vehicle)
    data["customer_id"] = other["id"]
    assert auth_client.post("/api/appointments", json=data).status_code == 400


def test_list_by_date_range(auth_client, customer, vehicle):
    auth_client.post("/api/appointments", json=_appt(customer, vehicle, date="2026-03-10"))
    auth_client.post("/api/appointments", json=_appt(customer, vehicle, date="2026-03-20"))
    resp = auth_client.get("/api/appointments", params={"date_from": "2026-03-09", "date_to": "2026-03-15"})
    assert [a["date"] for a in resp.json()] == ["2026-03-10"]


def test_dashboard_upcoming_appointments(auth_client, customer, vehicle):
    import datetime as dt

    today = dt.date.today()
    tomorrow = (today + dt.timedelta(days=1)).isoformat()
    yesterday = (today - dt.timedelta(days=1)).isoformat()
    later = _appt(customer, vehicle, start="11:00", date=tomorrow)
    first = _appt(customer, vehicle, start="08:00", date=tomorrow, technician="A")
    past = _appt(customer, vehicle, start="08:00", date=yesterday)
    cancelled = _appt(customer, vehicle, start="09:30", date=tomorrow)
    for a in (later, first, past):
        assert auth_client.post("/api/appointments?force=true", json=a).status_code == 201
    c = auth_client.post("/api/appointments?force=true", json=cancelled).json()
    auth_client.post(f"/api/appointments/{c['id']}/cancel")

    upcoming = auth_client.get("/api/dashboard").json()["upcoming_appointments"]
    # Solo futuri e non annullati, in ordine di data e ora.
    assert [(a["date"], a["start_time"]) for a in upcoming] == [(tomorrow, "08:00:00"), (tomorrow, "11:00:00")]


def test_work_order_list_includes_complaint(auth_client, customer, vehicle):
    auth_client.post("/api/work-orders", json={"customer_id": customer["id"], "vehicle_id": vehicle["id"],
                                               "entry_date": "2026-03-10", "complaint": "Rumore ai freni"})  # fmt: skip
    items = auth_client.get("/api/dashboard").json()["to_complete"]
    assert items[0]["complaint"] == "Rumore ai freni"
