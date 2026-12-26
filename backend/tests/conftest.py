import os
import warnings

# Configurazione di test: impostata prima di importare l'applicazione.
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "chiave-di-test-" + "x" * 40
os.environ["SMTP_HOST"] = ""
os.environ["CORS_ORIGINS"] = ""
os.environ["WHATSAPP_TOKEN"] = ""
os.environ["WHATSAPP_PHONE_NUMBER_ID"] = ""

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, event  # noqa: E402
from sqlalchemy.exc import SAWarning  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.core.database import Base, get_db  # noqa: E402
from app.core.security import hash_password, ip_login_limiter, login_limiter  # noqa: E402
from app.main import app  # noqa: E402
from app.models import TaskCategory, User, WorkshopSettings  # noqa: E402

# SQLite non ha un tipo decimale nativo: l'avviso è atteso nei test.
warnings.filterwarnings("ignore", category=SAWarning, message=".*Decimal.*")

ADMIN_USER = "admin"
ADMIN_PASSWORD = "Password-Sicura-123"


@pytest.fixture
def db_session():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )

    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_conn, _):
        dbapi_conn.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    session = Session()
    session.add(User(username=ADMIN_USER, password_hash=hash_password(ADMIN_PASSWORD), full_name="Admin"))
    session.add(WorkshopSettings(id=1, workshop_name="Officina Test"))
    session.add_all([TaskCategory(name="Tagliando"), TaskCategory(name="Freni")])
    session.commit()
    yield Session
    session.close()
    engine.dispose()


@pytest.fixture
def client(db_session):
    def override_get_db():
        db = db_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    login_limiter._failures.clear()
    ip_login_limiter._failures.clear()
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
def auth_client(client):
    resp = client.post("/api/auth/login", json={"username": ADMIN_USER, "password": ADMIN_PASSWORD})
    assert resp.status_code == 200, resp.text
    client.headers["Authorization"] = f"Bearer {resp.json()['access_token']}"
    return client


@pytest.fixture
def customer(auth_client):
    resp = auth_client.post(
        "/api/customers",
        json={"first_name": "Mario", "last_name": "Rossi", "phone": "333 1234567", "email": "mario@example.com"},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


@pytest.fixture
def vehicle(auth_client, customer):
    resp = auth_client.post(
        "/api/vehicles",
        json={"customer_id": customer["id"], "plate": "ab 123 cd", "brand": "Fiat", "model": "Panda",
              "mileage": 50000},
    )  # fmt: skip
    assert resp.status_code == 201, resp.text
    return resp.json()
