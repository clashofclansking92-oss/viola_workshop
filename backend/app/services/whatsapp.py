"""Invio di messaggi modello tramite WhatsApp Cloud API (Meta).

Meta consente di scrivere per primi a un cliente solo con modelli approvati: il testo dei
modelli è nel README, qui vengono inviati soltanto i valori dei segnaposto {{1}}, {{2}}...
"""

import http.client
import json
import re
import urllib.error
import urllib.request

from app.core.config import Settings


class WhatsAppError(Exception):
    """Messaggio rifiutato da Meta: sicuramente non inviato."""


class WhatsAppUnavailable(WhatsAppError):
    """Problema generale (rete, token, limiti, modello): inutile proseguire con gli altri."""


class WhatsAppUncertain(Exception):
    """Connessione interrotta dopo la richiesta: il messaggio potrebbe essere partito."""


# 190 token scaduto; 4/80007/130429 limiti di invio; 131042 pagamento; 132xxx modello.
_GENERAL_CODES = {4, 10, 190, 80007, 130429, 131042, 132001, 132007, 132015, 132016}


def _clean(value: str) -> str:
    """Meta rifiuta segnaposto vuoti, con a capo, tabulazioni o molti spazi consecutivi."""
    return re.sub(r"\s+", " ", value).strip() or "-"


def _error_from_http(exc: urllib.error.HTTPError) -> Exception:
    if exc.code >= 500:
        return WhatsAppUncertain(f"Errore del servizio WhatsApp (HTTP {exc.code})")
    try:
        error = json.loads(exc.read())["error"]
        code, text = int(error.get("code", 0)), str(error.get("message", ""))
    except (ValueError, KeyError, TypeError, AttributeError, OSError):
        code, text = 0, ""
    message = f"{text or 'Richiesta rifiutata'} (HTTP {exc.code}, codice {code})"
    if exc.code in (401, 403, 429) or code in _GENERAL_CODES:
        return WhatsAppUnavailable(message)
    return WhatsAppError(message)


def send_template(settings: Settings, phone: str, template: str, params: list[str]) -> str:
    """Invia un modello e restituisce l'identificativo assegnato da Meta."""
    payload = {
        "messaging_product": "whatsapp",
        "to": phone,
        "type": "template",
        "template": {
            "name": template,
            "language": {"code": settings.whatsapp_template_language},
            "components": [
                {"type": "body", "parameters": [{"type": "text", "text": _clean(p)} for p in params]}
            ],
        },
    }
    request = urllib.request.Request(
        f"https://graph.facebook.com/{settings.whatsapp_api_version}"
        f"/{settings.whatsapp_phone_number_id}/messages",
        data=json.dumps(payload).encode(),
        headers={
            "Authorization": f"Bearer {settings.whatsapp_token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            body = json.loads(response.read())
        return str(body["messages"][0]["id"])
    except urllib.error.HTTPError as exc:
        raise _error_from_http(exc) from exc
    except urllib.error.URLError as exc:
        raise WhatsAppUnavailable(f"Connessione a WhatsApp non riuscita: {exc.reason}") from exc
    except (OSError, http.client.HTTPException, ValueError, KeyError, IndexError, TypeError) as exc:
        raise WhatsAppUncertain("Risposta di WhatsApp non ricevuta") from exc
