import datetime as dt

import pytest

from app.core.config import get_settings
from app.models import WhatsAppMessage
from app.services import auto_messages, whatsapp
from app.services.auto_messages import run_once
from app.services.email import EmailRejected, EmailSendError, EmailUncertain
from app.services.reminder_notices import load_notices

DUE = dt.date.today() + dt.timedelta(days=60)


def day(offset: int, hour: int = 10) -> dt.datetime:
    """Istante locale a `offset` giorni dalla scadenza."""
    return dt.datetime.combine(DUE + dt.timedelta(days=offset), dt.time(hour)).astimezone()


@pytest.fixture
def cfg(monkeypatch):
    """WhatsApp ed email configurati, anche per le API."""
    c = get_settings().model_copy(update={
        "whatsapp_token": "t", "whatsapp_phone_number_id": "1", "smtp_host": "smtp.test", "smtp_from": "o@example.com",
    })  # fmt: skip
    for module in ("reminders", "notifications"):
        monkeypatch.setattr(f"app.api.{module}.get_settings", lambda: c)
    return c


@pytest.fixture
def out(monkeypatch):
    """Registra gli invii; `fail` contiene l'errore da simulare per canale."""

    class Out:
        pass

    o = Out()
    o.sent, o.fail = [], {}

    def wa(_settings, phone, _template, params):
        if "whatsapp" in o.fail:
            raise o.fail["whatsapp"]
        o.sent.append(("whatsapp", phone, params[4]))
        return "wamid"

    def mail(_settings, to, subject, text, **_):
        if "email" in o.fail:
            raise o.fail["email"]
        o.sent.append(("email", to, text))

    monkeypatch.setattr(whatsapp, "send_template", wa)
    monkeypatch.setattr(auto_messages, "send_email", mail)
    monkeypatch.setattr("app.api.notifications.send_email", mail)
    return o


@pytest.fixture
def consent(auth_client, customer):
    def _set(wa=True, email=True):
        body = {k: customer[k] for k in ("first_name", "last_name", "phone", "email")}
        resp = auth_client.put(f"/api/customers/{customer['id']}", json={**body, "whatsapp_consent": wa, "email_consent": email})
        assert resp.json()["email_consent"] is email

    return _set


@pytest.fixture
def reminder(auth_client, vehicle, consent, cfg):
    consent()
    s = auth_client.get("/api/whatsapp/settings").json()
    assert s["wa_days_before"] == 7
    keys = [k for k in s if k.startswith(("wa_", "tire_"))]
    auth_client.put("/api/whatsapp/settings", json={**{k: s[k] for k in keys}, "wa_auto_reminders": True})
    resp = auth_client.post("/api/reminders", json={
        "vehicle_id": vehicle["id"], "maintenance_type": "Tagliando", "next_date": DUE.isoformat(),
    })  # fmt: skip
    return resp.json()


@pytest.fixture
def run(db_session, cfg, out):  # `out` impedisce invii reali durante i test
    def _run(offset, hour=10):
        with db_session() as db:
            return run_once(db, cfg, day(offset, hour))

    return _run


@pytest.fixture
def notice(db_session, cfg, reminder):
    """Stato dell'avviso in un certo giorno, come lo mostrerebbe la pagina."""
    from app.models import MaintenanceReminder, WorkshopSettings

    def _notice(offset):
        with db_session() as db:
            r = db.get(MaintenanceReminder, reminder["id"])
            return load_notices(db, [r], db.get(WorkshopSettings, 1), cfg, day(offset).date())[r.id]

    return _notice


def rows(db_session):
    with db_session() as db:
        return db.query(WhatsAppMessage).order_by(WhatsAppMessage.id).all()


def api_notice(client, reminder):
    return client.get(f"/api/reminders/{reminder['id']}").json()["notice"]


def test_scheduled_one_week_before_on_whatsapp(auth_client, reminder, run, notice, out):
    n = api_notice(auth_client, reminder)
    assert (n["status"], n["send_date"]) == ("programmato", (DUE - dt.timedelta(days=7)).isoformat())
    assert run(-8) == 0
    assert run(-7) == 1
    assert run(-6) == 0
    assert [s[:2] for s in out.sent] == [("whatsapp", "393331234567")]
    assert (notice(-6).status, notice(-6).channel) == ("inviato", "whatsapp")


@pytest.mark.parametrize("error", [whatsapp.WhatsAppError("rifiutato"), whatsapp.WhatsAppUnavailable("token scaduto")])
def test_falls_back_to_email(reminder, run, notice, out, error):
    out.fail["whatsapp"] = error
    assert run(-7) == 1
    assert out.sent[0][:2] == ("email", "mario@example.com")
    n = notice(-6)
    assert (n.status, n.channel) == ("inviato", "email")
    assert str(error) in n.error
    assert run(-6) == 0


def test_email_when_whatsapp_has_no_consent(reminder, consent, run, out):
    consent(wa=False)
    assert run(-7) == 1
    assert out.sent[0][0] == "email"


def test_uncertain_whatsapp_does_not_fall_back(reminder, run, notice, out):
    out.fail["whatsapp"] = whatsapp.WhatsAppUncertain("persa")
    assert run(-7) == run(-6) == 0
    assert out.sent == []
    assert notice(-6).status == "in_invio"


def test_failure_is_shown_and_general_problems_keep_attempts(reminder, run, notice, out, db_session):
    out.fail = {"whatsapp": whatsapp.WhatsAppUnavailable("rete"), "email": EmailSendError("password errata")}
    for offset in range(-7, -2):
        assert run(offset) == 0
    n = notice(-3)
    assert n.status == "errore"
    assert "rete" in n.error and "password errata" in n.error
    assert rows(db_session)[0].attempts == 0
    out.fail = {}
    assert run(-2) == 1


def test_rejected_on_both_channels_stops_after_three(reminder, run, out, db_session):
    out.fail = {"whatsapp": whatsapp.WhatsAppError("no"), "email": EmailRejected("no")}
    for offset in range(-7, 0):
        run(offset)
    assert rows(db_session)[0].attempts == 3


def test_uncertain_email_is_not_retried(reminder, consent, run, notice, out):
    consent(wa=False)
    out.fail["email"] = EmailUncertain("caduta")
    run(-7)
    out.fail = {}
    assert run(-6) == 0
    assert notice(-6).status == "in_invio"


def test_sent_again_once_when_date_passed(reminder, run, notice, out):
    run(-7)
    assert notice(0).send_date == DUE + dt.timedelta(days=1)
    assert run(0) == 0
    assert notice(1).status == "da_reinviare"
    assert run(1) == 1
    assert out.sent[1][2] == f"(scaduta il {DUE:%d/%m/%Y})"
    assert notice(2).status == "inviato"
    assert [run(o) for o in (2, 9, 20, 40)] == [0, 0, 0, 0]


def test_second_notice_waits_a_week_after_a_late_first_one(reminder, run):
    assert [run(o) for o in (5, 6, 11, 12, 13)] == [1, 0, 0, 1, 0]


def test_not_sent_again_after_an_intervention(auth_client, customer, vehicle, reminder, run, notice):
    run(-7)
    wo = {"customer_id": customer["id"], "vehicle_id": vehicle["id"], "entry_date": day(-2).date().isoformat()}
    created = auth_client.post("/api/work-orders", json=wo).json()
    auth_client.put(f"/api/work-orders/{created['id']}", json={**wo, "status": "consegnato"})
    assert run(1) == run(10) == 0
    assert notice(1).status == "inviato"


def test_not_sent_after_completion(auth_client, reminder, run):
    run(-7)
    auth_client.post(f"/api/reminders/{reminder['id']}/complete", json={"performed_date": dt.date.today().isoformat()})
    assert run(1) == 0


def test_block_and_unblock(auth_client, reminder, run, out):
    url = f"/api/reminders/{reminder['id']}/block"
    n = auth_client.post(url, json={"blocked": True}).json()["notice"]
    assert (n["status"], n["blocked"]) == ("bloccato", True)
    assert run(-7) == 0
    assert auth_client.post(url, json={"blocked": False}).json()["notice"]["status"] == "programmato"
    assert run(-7) == 1


def test_blocked_reasons(auth_client, reminder, consent, run, monkeypatch):
    consent(wa=False, email=False)
    n = api_notice(auth_client, reminder)
    assert (n["status"], n["reason"], n["blocked"]) == ("bloccato", "Manca il consenso del cliente", False)
    assert run(-7) == 0
    monkeypatch.undo()  # nessun canale configurato
    assert "non configurati" in api_notice(auth_client, reminder)["reason"]


def test_disabled_switch_is_shown(auth_client, reminder, db_session, run):
    from app.models import WorkshopSettings

    with db_session() as db:
        db.get(WorkshopSettings, 1).wa_auto_reminders = False
        db.commit()
    assert api_notice(auth_client, reminder)["status"] == "disattivato"
    assert run(-7) == 0


@pytest.mark.parametrize("channel", ["whatsapp", "email"])
def test_manual_notice_replaces_automatic_one(auth_client, reminder, run, out, channel):
    base = f"/api/{'reminders' if channel == 'whatsapp' else 'notifications/reminder'}/{reminder['id']}"
    if channel == "whatsapp":
        resp = auth_client.post(f"{base}/manual-notice", json={"channel": "whatsapp"})
    else:
        resp = auth_client.post(f"{base}/email", json={"subject": "A", "text": "B"})
    assert resp.status_code == 204, resp.text
    n = api_notice(auth_client, reminder)
    assert (n["status"], n["channel"]) == ("inviato_manuale", channel)
    out.sent.clear()
    assert run(-7) == 0
    assert run(1) == 1  # scadenza passata senza intervento: secondo avviso
