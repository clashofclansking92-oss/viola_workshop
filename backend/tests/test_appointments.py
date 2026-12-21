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
    other_tech = _appt(customer, vehicle, start="09:15", technician="Gianni")
    assert auth_client.post("/api/appointments", json=other_tech).status_code == 201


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
