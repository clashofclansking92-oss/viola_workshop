import smtplib

import pytest

from app.core.config import get_settings
from app.models import Customer, MaintenanceReminder, Vehicle
from app.services.email import EmailRejected, EmailSendError, EmailUncertain, send_email

URL = "/api/notifications/email/test"


@pytest.fixture
def smtp(monkeypatch):
    """Configura SMTP e sostituisce il provider: registra le email senza usare la rete."""
    sent = []

    class FakeSMTP:
        def __init__(self, *_, **__):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return None

        def starttls(self, context):
            pass

        def login(self, _user, password):
            if password != "giusta":
                raise smtplib.SMTPAuthenticationError(535, b"credenziali errate")

        def send_message(self, msg):
            sent.append(msg)

    cfg = get_settings().model_copy(
        update={"smtp_host": "smtp.test", "smtp_username": "officina@example.com", "smtp_password": "giusta"}
    )
    monkeypatch.setattr("app.api.notifications.get_settings", lambda: cfg)
    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    return cfg, sent


def test_email_test_not_configured(auth_client):
    resp = auth_client.post(URL, json={"to": "prova@example.com"})
    assert resp.status_code == 503
    assert "SMTP" in resp.json()["detail"]


def test_email_test_sends_sample_without_saving(auth_client, db_session, smtp):
    _, sent = smtp
    resp = auth_client.post(URL, json={"to": "prova@example.com"})
    assert resp.status_code == 204, resp.text
    assert len(sent) == 1
    assert sent[0]["To"] == "prova@example.com"
    assert sent[0]["Subject"].startswith("[PROVA]")
    assert "Fiat Panda targato AB123CD" in sent[0].get_content()
    with db_session() as db:
        assert [db.query(m).count() for m in (Customer, Vehicle, MaintenanceReminder)] == [0, 0, 0]


def test_email_test_reports_provider_error(auth_client, smtp):
    cfg, sent = smtp
    cfg.smtp_password = "sbagliata"
    resp = auth_client.post(URL, json={"to": "prova@example.com"})
    assert resp.status_code == 502
    assert "Invio email non riuscito" in resp.json()["detail"]
    assert sent == []


def test_email_test_validates_address(auth_client, smtp):
    resp = auth_client.post(URL, json={"to": "non-valido"})
    assert resp.status_code == 422
    assert resp.json()["errors"] == [{"field": "to", "message": "Indirizzo email non valido"}]


def test_customer_email_still_works(auth_client, vehicle, smtp):
    _, sent = smtp
    r = auth_client.post(
        "/api/reminders",
        json={"vehicle_id": vehicle["id"], "maintenance_type": "Tagliando", "next_date": "2027-06-30"},
    ).json()
    resp = auth_client.post(f"/api/notifications/reminder/{r['id']}/email", json={"subject": "A", "text": "B"})
    assert resp.status_code == 204, resp.text
    assert sent[0]["To"] == "mario@example.com"


def test_email_test_requires_login(client):
    assert client.post(URL, json={"to": "prova@example.com"}).status_code == 401


@pytest.mark.parametrize(
    ("error", "expected"),
    [
        (smtplib.SMTPRecipientsRefused({"a@example.com": (550, b"no")}), EmailRejected),
        (smtplib.SMTPDataError(554, b"spam"), EmailRejected),
        (smtplib.SMTPServerDisconnected("caduta"), EmailUncertain),
        (TimeoutError("tempo scaduto"), EmailUncertain),
    ],
)
def test_send_errors_are_classified(smtp, monkeypatch, error, expected):
    cfg, _ = smtp

    def fail(*_):
        raise error

    monkeypatch.setattr(smtplib.SMTP, "send_message", fail)
    with pytest.raises(EmailSendError) as info:
        send_email(cfg, "a@example.com", "Oggetto", "Testo")
    assert type(info.value) is expected


def test_wrong_password_is_a_general_problem(smtp):
    cfg, _ = smtp
    cfg.smtp_password = "sbagliata"
    with pytest.raises(EmailSendError) as info:
        send_email(cfg, "a@example.com", "Oggetto", "Testo")
    assert type(info.value) is EmailSendError
