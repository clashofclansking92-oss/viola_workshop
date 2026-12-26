import datetime as dt
import io
import json
import urllib.error

import pytest

from app.core.config import get_settings
from app.models import WhatsAppMessage
from app.services import auto_messages, whatsapp
from app.services.auto_messages import run_once

ROME = dt.timezone(dt.timedelta(hours=1))
TIRES = {"brand": "Michelin", "code": "205/55 R16", "status": "montato"}


def at(day: str, hour: int = 10) -> dt.datetime:
    return dt.datetime.fromisoformat(day).replace(hour=hour, tzinfo=ROME)


@pytest.fixture
def cfg():
    return get_settings().model_copy(update={"whatsapp_token": "token", "whatsapp_phone_number_id": "123"})


@pytest.fixture
def sent(monkeypatch):
    """Sostituisce Meta: registra gli invii senza usare la rete."""
    calls = []

    def fake(_settings, phone, template, params):
        calls.append((phone, template, params))
        return f"wamid.{len(calls)}"

    monkeypatch.setattr(whatsapp, "send_template", fake)
    return calls


@pytest.fixture
def ready(auth_client, customer, vehicle):
    """Cliente con consenso e invio automatico attivo."""
    set_consent(auth_client, customer, True)
    save_settings(auth_client)
    return vehicle


def set_consent(client, customer, value):
    body = {k: customer[k] for k in ("first_name", "last_name", "phone", "email")}
    resp = client.put(f"/api/customers/{customer['id']}", json={**body, "whatsapp_consent": value})
    assert resp.status_code == 200 and resp.json()["whatsapp_consent"] is value


def save_settings(client, expected=200, **changes):
    body = {
        "wa_auto_reminders": True, "wa_auto_tires": True, "wa_days_before": 14,
        "tire_winter_day": 10, "tire_winter_month": 10, "tire_summer_day": 10, "tire_summer_month": 4,
        **changes,
    }  # fmt: skip
    resp = client.put("/api/whatsapp/settings", json=body)
    assert resp.status_code == expected, resp.text
    return resp.json()


def add_reminder(client, vehicle, **data):
    resp = client.post("/api/reminders", json={"vehicle_id": vehicle["id"], "maintenance_type": "Tagliando", **data})
    assert resp.status_code == 201, resp.text
    return resp.json()


def run(db_session, cfg, now):
    with db_session() as db:
        return run_once(db, cfg, now)


def test_defaults_are_off(auth_client):
    s = auth_client.get("/api/whatsapp/settings").json()
    assert (s["wa_auto_reminders"], s["wa_auto_tires"], s["configured"]) == (False, False, False)
    assert (s["tire_winter_day"], s["tire_winter_month"]) == (10, 10)
    assert (s["tire_summer_day"], s["tire_summer_month"]) == (10, 4)


def test_reminder_sent_once_from_14_days_before(auth_client, ready, db_session, cfg, sent):
    add_reminder(auth_client, ready, next_date="2027-06-30")
    assert run(db_session, cfg, at("2027-06-15")) == 0
    assert run(db_session, cfg, at("2027-06-16", hour=8)) == 0
    assert run(db_session, cfg, at("2027-06-16", hour=19)) == 0
    assert run(db_session, cfg, at("2027-06-16")) == 1
    assert run(db_session, cfg, at("2027-06-17")) == 0
    phone, template, params = sent[0]
    assert phone == "393331234567"
    assert template == "promemoria_manutenzione"
    assert params == ["Mario Rossi", "Fiat Panda", "AB123CD", "Tagliando", "entro il 30/06/2027", "Officina Test"]
    log = auth_client.get("/api/whatsapp/messages").json()
    assert [(m["status"], m["plate"]) for m in log] == [("inviato", "AB123CD")]


def test_rescheduled_reminder_is_sent_again(auth_client, ready, db_session, cfg, sent):
    r = add_reminder(auth_client, ready, next_date="2027-06-30")
    run(db_session, cfg, at("2027-06-20"))
    auth_client.put(
        f"/api/reminders/{r['id']}",
        json={"vehicle_id": ready["id"], "maintenance_type": "Tagliando", "next_date": "2028-06-30"},
    )
    assert run(db_session, cfg, at("2027-06-21")) == 0
    assert run(db_session, cfg, at("2028-06-20")) == 1


def test_nothing_without_consent_switch_or_credentials(auth_client, customer, ready, db_session, cfg, sent):
    add_reminder(auth_client, ready, next_date="2027-06-30")
    now = at("2027-06-20")
    assert run(db_session, get_settings(), now) == 0
    save_settings(auth_client, wa_auto_reminders=False)
    assert run(db_session, cfg, now) == 0
    save_settings(auth_client)
    set_consent(auth_client, customer, False)
    assert run(db_session, cfg, now) == 0
    assert sent == []


def test_old_reminders_and_vehicles_in_shop_are_skipped(auth_client, customer, ready, db_session, cfg, sent):
    add_reminder(auth_client, ready, next_date="2027-01-01")
    assert run(db_session, cfg, at("2027-06-20")) == 0
    add_reminder(auth_client, ready, maintenance_type="Cambio olio", next_mileage=50500)
    wo = {"customer_id": customer["id"], "vehicle_id": ready["id"], "entry_date": "2027-06-20"}
    created = auth_client.post("/api/work-orders", json=wo).json()
    assert run(db_session, cfg, at("2027-06-20")) == 0
    auth_client.put(f"/api/work-orders/{created['id']}", json={**wo, "status": "consegnato"})
    assert run(db_session, cfg, at("2027-06-21")) == 1
    assert sent[0][2][4] == "ai 50.500 km"


@pytest.mark.parametrize(
    ("season", "before", "first", "last", "after", "target"),
    [
        ("estive", "2027-10-09", "2027-10-10", "2027-10-24", "2027-10-25", "gomme invernali"),
        ("invernali", "2027-04-09", "2027-04-10", "2027-04-24", "2027-04-25", "gomme estive"),
    ],
)
def test_tire_campaign(auth_client, ready, db_session, cfg, sent, season, before, first, last, after, target):
    auth_client.post("/api/tires/sets", json={**TIRES, "vehicle_id": ready["id"], "season": season})
    assert run(db_session, cfg, at(before)) == 0
    assert run(db_session, cfg, at(after)) == 0
    assert run(db_session, cfg, at(last)) == 1
    assert run(db_session, cfg, at(first)) == 0  # già avvisato per questa stagione
    assert sent[0][1] == "cambio_gomme"
    assert sent[0][2][1] == target
    next_year = first.replace("2027", "2028")
    assert run(db_session, cfg, at(next_year)) == 1


def test_tire_dates_are_configurable(auth_client, ready, db_session, cfg, sent):
    auth_client.post("/api/tires/sets", json={**TIRES, "vehicle_id": ready["id"], "season": "estive"})
    save_settings(auth_client, tire_winter_day=28, tire_winter_month=12)
    assert run(db_session, cfg, at("2027-10-10")) == 0
    assert run(db_session, cfg, at("2028-01-05")) == 1  # finestra a cavallo dell'anno
    assert run(db_session, cfg, at("2027-12-28")) == 0
    err = save_settings(auth_client, expected=422, tire_winter_day=31, tire_winter_month=2)
    assert "invernali" in err["detail"]


def test_rejected_message_is_retried_three_times(auth_client, ready, db_session, cfg, monkeypatch):
    calls = []

    def reject(*args):
        calls.append(args)
        raise whatsapp.WhatsAppError("numero non valido")

    monkeypatch.setattr(whatsapp, "send_template", reject)
    add_reminder(auth_client, ready, next_date="2027-06-30")
    for day in range(16, 22):
        run(db_session, cfg, at(f"2027-06-{day}", hour=10))
        run(db_session, cfg, at(f"2027-06-{day}", hour=11))
    assert len(calls) == 3


def test_offline_does_not_use_attempts(auth_client, ready, db_session, cfg, sent, monkeypatch):
    working = whatsapp.send_template

    def offline(*_):
        raise whatsapp.WhatsAppUnavailable("rete assente")

    monkeypatch.setattr(whatsapp, "send_template", offline)
    add_reminder(auth_client, ready, next_date="2027-06-30")
    for day in range(16, 22):
        run(db_session, cfg, at(f"2027-06-{day}"))
    monkeypatch.setattr(whatsapp, "send_template", working)
    assert run(db_session, cfg, at("2027-06-23")) == 1


def test_uncertain_or_interrupted_send_is_never_repeated(auth_client, ready, db_session, cfg, monkeypatch):
    calls = []

    def lost(*args):
        calls.append(args)
        raise whatsapp.WhatsAppUncertain("risposta persa")

    monkeypatch.setattr(whatsapp, "send_template", lost)
    add_reminder(auth_client, ready, next_date="2027-06-30")
    for day in range(16, 20):
        run(db_session, cfg, at(f"2027-06-{day}"))
    assert len(calls) == 1
    with db_session() as db:
        assert db.query(WhatsAppMessage).one().status == "in_invio"


class _Response(io.BytesIO):
    pass


def test_client_payload_and_errors(cfg, monkeypatch):
    seen = {}

    def ok(request, timeout):
        seen.update(url=request.full_url, auth=request.get_header("Authorization"), body=json.loads(request.data))
        return _Response(b'{"messages": [{"id": "wamid.X"}]}')

    monkeypatch.setattr("urllib.request.urlopen", ok)
    assert whatsapp.send_template(cfg, "39333", "modello", ["a\n b", ""]) == "wamid.X"
    assert seen["url"].endswith("/123/messages") and seen["auth"] == "Bearer token"
    params = seen["body"]["template"]["components"][0]["parameters"]
    assert [p["text"] for p in params] == ["a b", "-"]

    def failing(error):
        def _open(*_, **__):
            raise error
        return _open

    def http_error(status, code):
        body = json.dumps({"error": {"code": code, "message": "x"}}).encode()
        return urllib.error.HTTPError("u", status, "x", {}, io.BytesIO(body))

    for error, expected in [
        (http_error(400, 131009), whatsapp.WhatsAppError),
        (http_error(401, 190), whatsapp.WhatsAppUnavailable),
        (http_error(404, 132001), whatsapp.WhatsAppUnavailable),
        (http_error(503, 0), whatsapp.WhatsAppUncertain),
        (urllib.error.URLError("dns"), whatsapp.WhatsAppUnavailable),
        (TimeoutError(), whatsapp.WhatsAppUncertain),
    ]:
        monkeypatch.setattr("urllib.request.urlopen", failing(error))
        with pytest.raises(expected) as info:
            whatsapp.send_template(cfg, "39333", "modello", ["a"])
        assert type(info.value) is expected


def test_test_message(auth_client, cfg, sent, monkeypatch):
    assert auth_client.post("/api/whatsapp/test", json={"phone": "333 1234567"}).status_code == 503
    monkeypatch.setattr("app.api.whatsapp.get_settings", lambda: cfg)
    resp = auth_client.post("/api/whatsapp/test", json={"phone": "333 1234567"})
    assert resp.status_code == 200, resp.text
    assert sent[0][0] == "393331234567"


def test_scheduler_survives_errors(db_session, cfg, monkeypatch):
    calls = []

    def broken(*_):
        calls.append(1)
        if len(calls) == 2:
            scheduler.stop()
        raise RuntimeError("errore")

    monkeypatch.setattr(auto_messages, "run_once", broken)
    monkeypatch.setattr(auto_messages, "CHECK_EVERY_SECONDS", 0)
    scheduler = auto_messages.Scheduler(cfg, db_session)
    scheduler.start()
    scheduler._thread.join(timeout=5)
    assert len(calls) == 2


def test_whatsapp_requires_login(client):
    assert client.get("/api/whatsapp/settings").status_code == 401
