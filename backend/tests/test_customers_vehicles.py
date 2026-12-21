def test_customer_crud(auth_client):
    resp = auth_client.post(
        "/api/customers",
        json={"first_name": "Luca", "last_name": "Bianchi", "phone": "+39 02 1234567",
              "email": "luca@example.com", "tax_code": "bnclcu80a01f205x", "company_name": ""},
    )  # fmt: skip
    assert resp.status_code == 201, resp.text
    created = resp.json()
    assert created["tax_code"] == "BNCLCU80A01F205X"
    assert created["company_name"] is None
    assert created["vehicles"] == []

    cid = created["id"]
    resp = auth_client.put(
        f"/api/customers/{cid}",
        json={"first_name": "Luca", "last_name": "Bianchi", "city": "Milano", "email": ""},
    )
    assert resp.status_code == 200
    assert resp.json()["city"] == "Milano"

    assert auth_client.get(f"/api/customers/{cid}").json()["last_name"] == "Bianchi"
    assert auth_client.delete(f"/api/customers/{cid}").status_code == 204
    assert auth_client.get(f"/api/customers/{cid}").status_code == 404


def test_customer_validation_errors_in_italian(auth_client):
    resp = auth_client.post("/api/customers", json={"first_name": "", "last_name": "X", "email": "non-email"})
    assert resp.status_code == 422
    errors = {e["field"]: e["message"] for e in resp.json()["errors"]}
    assert errors["first_name"] == "Campo obbligatorio"
    assert errors["email"] == "Indirizzo email non valido"


def test_customer_search(auth_client, customer):
    for q in ("ross", "Mario Rossi", "333", "mario@"):
        body = auth_client.get("/api/customers", params={"q": q}).json()
        assert body["total"] == 1, q
    assert auth_client.get("/api/customers", params={"q": "zzz"}).json()["total"] == 0


def test_customer_delete_blocked_by_vehicles(auth_client, customer, vehicle):
    resp = auth_client.delete(f"/api/customers/{customer['id']}")
    assert resp.status_code == 409
    assert "veicoli" in resp.json()["detail"]


def test_vehicle_crud_and_plate_normalization(auth_client, customer, vehicle):
    assert vehicle["plate"] == "AB123CD"
    assert vehicle["customer"]["id"] == customer["id"]

    vid = vehicle["id"]
    resp = auth_client.put(
        f"/api/vehicles/{vid}",
        json={"customer_id": customer["id"], "plate": "AB123CD", "brand": "Fiat", "model": "Panda",
              "version": "1.2 Easy", "mileage": None, "vin": ""},
    )  # fmt: skip
    assert resp.status_code == 200, resp.text
    assert resp.json()["description"] == "Fiat Panda 1.2 Easy"
    assert resp.json()["mileage"] == 0

    detail = auth_client.get(f"/api/customers/{customer['id']}").json()
    assert [v["plate"] for v in detail["vehicles"]] == ["AB123CD"]

    assert auth_client.delete(f"/api/vehicles/{vid}").status_code == 204
    assert auth_client.get(f"/api/vehicles/{vid}").status_code == 404


def test_vehicle_plate_unique(auth_client, customer, vehicle):
    resp = auth_client.post(
        "/api/vehicles",
        json={"customer_id": customer["id"], "plate": "AB-123-CD", "brand": "Fiat", "model": "Uno"},
    )
    assert resp.status_code == 409
    assert "AB123CD" in resp.json()["detail"]


def test_vehicle_search_by_plate(auth_client, vehicle):
    body = auth_client.get("/api/vehicles", params={"q": "ab 123"}).json()
    assert body["total"] == 1
    assert body["items"][0]["plate"] == "AB123CD"


def test_multiple_vehicles_per_customer(auth_client, customer, vehicle):
    resp = auth_client.post(
        "/api/vehicles",
        json={"customer_id": customer["id"], "plate": "EF456GH", "brand": "VW", "model": "Golf"},
    )
    assert resp.status_code == 201
    body = auth_client.get("/api/vehicles", params={"customer_id": customer["id"]}).json()
    assert body["total"] == 2


def test_vehicle_history(auth_client, vehicle):
    body = auth_client.get(f"/api/vehicles/{vehicle['id']}/history").json()
    assert set(body) == {"work_orders", "estimates", "appointments", "reminders", "maintenance_history"}
