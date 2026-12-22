SUMMER = {"season": "estive", "brand": "Michelin", "model": "Primacy 4", "code": "205/55 r16  91v"}
WINTER = {"season": "invernali", "brand": "Pirelli", "model": "Cinturato Winter", "code": "205/55 R16 91H"}


def _mount_summer(client, vehicle):
    resp = client.post("/api/tires/sets", json={**SUMMER, "vehicle_id": vehicle["id"], "status": "montato"})
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_create_set_normalizes_code(auth_client, vehicle):
    s = _mount_summer(auth_client, vehicle)
    assert s["code"] == "205/55 R16 91V"
    assert s["status"] == "montato"
    assert s["quantity"] == 4
    assert s["vehicle"]["plate"] == vehicle["plate"]


def test_only_one_mounted_set_per_vehicle(auth_client, vehicle):
    _mount_summer(auth_client, vehicle)
    resp = auth_client.post("/api/tires/sets", json={**WINTER, "vehicle_id": vehicle["id"], "status": "montato"})
    assert resp.status_code == 409


def test_seasonal_change_stores_removed_set(auth_client, vehicle):
    summer = _mount_summer(auth_client, vehicle)
    resp = auth_client.post(
        "/api/tires/changes",
        json={
            "vehicle_id": vehicle["id"],
            "change_date": "2026-11-10",
            "mileage": 61000,
            "new_set": WINTER,
            "removed_action": "in_deposito",
            "storage_location": "Scaffale A3",
        },
    )
    assert resp.status_code == 201, resp.text
    change = resp.json()
    assert change["removed_set"]["id"] == summer["id"]
    assert change["mounted_set"]["season"] == "invernali"
    assert change["removed_action"] == "in_deposito"

    stored = auth_client.get("/api/tires/sets", params={"status": "in_deposito"}).json()
    assert [s["id"] for s in stored] == [summer["id"]]
    assert stored[0]["storage_location"] == "Scaffale A3"
    assert stored[0]["stored_since"] == "2026-11-10"

    # Il chilometraggio del veicolo viene aggiornato.
    assert auth_client.get(f"/api/vehicles/{vehicle['id']}").json()["mileage"] == 61000

    # In primavera si rimonta il treno estivo dal deposito.
    winter_id = change["mounted_set"]["id"]
    resp = auth_client.post(
        "/api/tires/changes",
        json={
            "vehicle_id": vehicle["id"],
            "change_date": "2027-04-15",
            "mounted_set_id": summer["id"],
            "removed_action": "in_deposito",
            "storage_location": "Scaffale B1",
        },
    )
    assert resp.status_code == 201, resp.text
    sets = {s["id"]: s for s in auth_client.get("/api/tires/sets", params={"vehicle_id": vehicle["id"]}).json()}
    assert sets[summer["id"]]["status"] == "montato"
    assert sets[summer["id"]]["storage_location"] == ""
    assert sets[winter_id]["status"] == "in_deposito"
    assert sets[winter_id]["storage_location"] == "Scaffale B1"

    history = auth_client.get("/api/tires/changes", params={"vehicle_id": vehicle["id"]}).json()
    assert [h["change_date"] for h in history] == ["2027-04-15", "2026-11-10"]


def test_change_requires_removed_action_when_set_mounted(auth_client, vehicle):
    _mount_summer(auth_client, vehicle)
    resp = auth_client.post(
        "/api/tires/changes",
        json={"vehicle_id": vehicle["id"], "change_date": "2026-11-10", "new_set": WINTER},
    )
    assert resp.status_code == 400
    assert "gomme smontate" in resp.json()["detail"]


def test_change_without_mounted_set_and_validation(auth_client, vehicle):
    # Nessun treno registrato: si monta direttamente quello nuovo.
    resp = auth_client.post(
        "/api/tires/changes",
        json={"vehicle_id": vehicle["id"], "change_date": "2026-11-10", "new_set": WINTER},
    )
    assert resp.status_code == 201, resp.text
    assert resp.json()["removed_set"] is None

    # Né treno esistente né nuovo: errore di validazione.
    resp = auth_client.post("/api/tires/changes", json={"vehicle_id": vehicle["id"], "change_date": "2026-11-10"})
    assert resp.status_code == 422


def test_cannot_mount_set_of_other_vehicle(auth_client, customer, vehicle):
    other = auth_client.post(
        "/api/vehicles", json={"customer_id": customer["id"], "plate": "ZZ999ZZ", "brand": "Fiat", "model": "Punto"}
    ).json()
    stored = auth_client.post(
        "/api/tires/sets", json={**SUMMER, "vehicle_id": other["id"], "status": "in_deposito"}
    ).json()
    resp = auth_client.post(
        "/api/tires/changes",
        json={"vehicle_id": vehicle["id"], "change_date": "2026-11-10", "mounted_set_id": stored["id"]},
    )
    assert resp.status_code == 400


def test_search_and_filters(auth_client, vehicle):
    auth_client.post("/api/tires/sets", json={**WINTER, "vehicle_id": vehicle["id"], "status": "in_deposito"})
    assert len(auth_client.get("/api/tires/sets", params={"q": "pirelli"}).json()) == 1
    assert len(auth_client.get("/api/tires/sets", params={"q": "Rossi"}).json()) == 1
    assert len(auth_client.get("/api/tires/sets", params={"season": "estive"}).json()) == 0


def test_vehicle_with_stored_tires_cannot_be_deleted(auth_client, vehicle):
    s = auth_client.post("/api/tires/sets", json={**WINTER, "vehicle_id": vehicle["id"], "status": "in_deposito"}).json()
    resp = auth_client.delete(f"/api/vehicles/{vehicle['id']}")
    assert resp.status_code == 409
    assert "gomme in deposito" in resp.json()["detail"]

    # Riconsegnate al cliente: ora il veicolo può essere eliminato.
    resp = auth_client.put(f"/api/tires/sets/{s['id']}", json={**WINTER, "vehicle_id": vehicle["id"], "status": "riconsegnato"})
    assert resp.status_code == 200
    assert auth_client.delete(f"/api/vehicles/{vehicle['id']}").status_code == 204


def test_contact_message_for_stored_tires(auth_client, vehicle):
    s = auth_client.post("/api/tires/sets", json={**WINTER, "vehicle_id": vehicle["id"], "status": "in_deposito"}).json()
    resp = auth_client.get(f"/api/notifications/tire_set/{s['id']}/message")
    assert resp.status_code == 200, resp.text
    text = resp.json()["text"]
    assert "gomme invernali" in text
    assert vehicle["plate"] in text


def test_tires_require_login(client):
    assert client.get("/api/tires/sets").status_code == 401
