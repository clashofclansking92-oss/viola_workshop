from tests.conftest import ADMIN_PASSWORD, ADMIN_USER


def test_login_success(client):
    resp = client.post("/api/auth/login", json={"username": ADMIN_USER, "password": ADMIN_PASSWORD})
    assert resp.status_code == 200
    body = resp.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["expires_at"]


def test_login_wrong_password(client):
    resp = client.post("/api/auth/login", json={"username": ADMIN_USER, "password": "sbagliata"})
    assert resp.status_code == 401
    assert "non corretti" in resp.json()["detail"]


def test_protected_endpoint_requires_token(client):
    assert client.get("/api/customers").status_code == 401
    resp = client.get("/api/customers", headers={"Authorization": "Bearer token-non-valido"})
    assert resp.status_code == 401


def test_health_is_public(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_me(auth_client):
    resp = auth_client.get("/api/auth/me")
    assert resp.status_code == 200
    assert resp.json()["username"] == ADMIN_USER


def test_login_rate_limit(client):
    for _ in range(5):
        client.post("/api/auth/login", json={"username": ADMIN_USER, "password": "sbagliata"})
    resp = client.post("/api/auth/login", json={"username": ADMIN_USER, "password": ADMIN_PASSWORD})
    assert resp.status_code == 429


def test_change_password(auth_client):
    resp = auth_client.post(
        "/api/auth/change-password",
        json={"current_password": "errata", "new_password": "NuovaPassword-1"},
    )
    assert resp.status_code == 400

    resp = auth_client.post(
        "/api/auth/change-password",
        json={"current_password": ADMIN_PASSWORD, "new_password": "NuovaPassword-1"},
    )
    assert resp.status_code == 204

    auth_client.headers.pop("Authorization")
    old = auth_client.post("/api/auth/login", json={"username": ADMIN_USER, "password": ADMIN_PASSWORD})
    assert old.status_code == 401
    new = auth_client.post("/api/auth/login", json={"username": ADMIN_USER, "password": "NuovaPassword-1"})
    assert new.status_code == 200


def test_password_is_hashed(db_session):
    from app.models import User

    with db_session() as db:
        user = db.query(User).filter_by(username=ADMIN_USER).one()
        assert user.password_hash != ADMIN_PASSWORD
        assert user.password_hash.startswith("$argon2")
