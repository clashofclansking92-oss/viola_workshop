import pytest


@pytest.fixture
def base(customer, vehicle):
    return {"customer_id": customer["id"], "vehicle_id": vehicle["id"], "entry_date": "2027-01-10"}


def nxt(date, **extra):
    return {"maintenance_type": "Tagliando", "next_date": date, "interval_months": 12, **extra}


def reminders(client, **params):
    return client.get("/api/reminders", params=params).json()


def create(client, base, **extra):
    resp = client.post("/api/work-orders", json={**base, **extra})
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_create_then_pay_leaves_one_reminder(auth_client, base):
    wo = create(auth_client, base, next_reminder=nxt("2028-01-10"))
    assert wo["reminder"]["next_date"] == "2028-01-10"
    resp = auth_client.put(
        f"/api/work-orders/{wo['id']}",
        json={**base, "mileage": 52000, "paid_date": "2027-01-20",
              "next_reminder": nxt("2029-01-20", interval_months=24, next_mileage=67000, interval_km=15000)},
    )  # fmt: skip
    assert resp.status_code == 200, resp.text
    assert resp.json()["reminder"]["id"] == wo["reminder"]["id"]
    (r,) = reminders(auth_client, include_completed=True)
    assert (r["next_date"], r["next_mileage"], r["interval_months"]) == ("2029-01-20", 67000, 24)
    assert (r["last_date"], r["last_mileage"]) == ("2027-01-20", 52000)


def test_reminder_is_optional_and_untouched_when_omitted(auth_client, base):
    assert create(auth_client, base)["reminder"] is None
    wo = create(auth_client, base, next_reminder=nxt("2028-01-10"))
    resp = auth_client.put(f"/api/work-orders/{wo['id']}", json={**base, "diagnosis": "ok"})
    assert resp.json()["reminder"]["next_date"] == "2028-01-10"


def test_km_needs_a_date_too(auth_client, base):
    body = {**base, "next_reminder": {"maintenance_type": "Tagliando", "next_mileage": 60000}}
    assert auth_client.post("/api/work-orders", json=body).status_code == 422


def test_new_reminder_supersedes_previous_of_same_type(auth_client, base, vehicle):
    create(auth_client, base, next_reminder=nxt("2028-01-10"))
    create(auth_client, base, next_reminder={**nxt("2028-05-01"), "maintenance_type": "Controllo freni"})
    create(auth_client, {**base, "entry_date": "2028-01-05"}, next_reminder=nxt("2029-01-05"))
    active = {(r["maintenance_type"], r["next_date"]) for r in reminders(auth_client)}
    assert active == {("Tagliando", "2029-01-05"), ("Controllo freni", "2028-05-01")}
    history = auth_client.get(f"/api/vehicles/{vehicle['id']}/history").json()["maintenance_history"]
    assert [h["performed_date"] for h in history] == ["2028-01-05"]


def test_reminder_after_completion_and_after_order_deletion(auth_client, base):
    wo = create(auth_client, base, next_reminder=nxt("2028-01-10"))
    auth_client.post(
        f"/api/reminders/{wo['reminder']['id']}/complete",
        json={"performed_date": "2027-02-01", "schedule_next": False},
    )
    body = {**base, "paid_date": "2027-02-02", "next_reminder": nxt("2028-02-02")}
    updated = auth_client.put(f"/api/work-orders/{wo['id']}", json=body).json()
    assert updated["reminder"]["id"] != wo["reminder"]["id"]
    assert auth_client.delete(f"/api/work-orders/{wo['id']}").status_code == 204
    assert [r["next_date"] for r in reminders(auth_client)] == ["2028-02-02"]


def test_reminder_follows_corrected_vehicle(auth_client, base, customer):
    wo = create(auth_client, base, next_reminder=nxt("2028-01-10"))
    other = auth_client.post(
        "/api/vehicles",
        json={"customer_id": customer["id"], "plate": "ZZ999ZZ", "brand": "Fiat", "model": "Punto"},
    ).json()
    auth_client.put(f"/api/work-orders/{wo['id']}", json={**base, "vehicle_id": other["id"]})
    assert reminders(auth_client)[0]["vehicle"]["plate"] == "ZZ999ZZ"
