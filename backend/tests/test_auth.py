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
    assert resp.status_code == 200
    new_token = resp.json()["access_token"]

    # Il vecchio token non è più valido, quello nuovo sì.
    assert auth_client.get("/api/auth/me").status_code == 401
    assert auth_client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_token}"}).status_code == 200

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


def test_change_password_too_short(auth_client):
    resp = auth_client.post(
        "/api/auth/change-password",
        json={"current_password": ADMIN_PASSWORD, "new_password": "corta-1"},
    )
    assert resp.status_code == 422


def test_login_rate_limit_per_ip(client):
    # Molti nomi utente diversi dallo stesso IP: bloccato anche quello corretto.
    for i in range(20):
        client.post("/api/auth/login", json={"username": f"utente{i}", "password": "sbagliata"})
    resp = client.post("/api/auth/login", json={"username": ADMIN_USER, "password": ADMIN_PASSWORD})
    assert resp.status_code == 429


def test_token_without_password_fingerprint_rejected(client):
    import jwt
    from datetime import UTC, datetime, timedelta

    from app.core.config import get_settings

    s = get_settings()
    now = datetime.now(UTC)
    forged = jwt.encode({"sub": ADMIN_USER, "iat": now, "exp": now + timedelta(hours=1)}, s.secret_key, algorithm="HS256")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_api_docs_disabled(client):
    assert client.get("/api/docs").status_code == 404
    assert client.get("/api/openapi.json").status_code == 404
