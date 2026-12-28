from contextlib import asynccontextmanager
import logging
from collections.abc import AsyncGenerator
from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError

from app.api import (
    appointments,
    auth,
    customers,
    dashboard,
    estimates,
    notifications,
    reminders,
    reports,
    settings,
    tires,
    vehicles,
    whatsapp,
    work_orders,
)
from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.database import SessionLocal
from app.services.auto_messages import Scheduler

logger = logging.getLogger("officina")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator[None]:
    """Avvia i promemoria automatici solo se WhatsApp o email sono configurati nel file .env."""
    scheduler = None
    if get_settings().whatsapp_configured or get_settings().email_enabled:
        scheduler = Scheduler(get_settings(), SessionLocal)
        scheduler.start()
    yield
    if scheduler:
        scheduler.stop()


_docs = get_settings().enable_api_docs
app = FastAPI(
    title="Gestionale Officina",
    lifespan=lifespan,
    docs_url="/api/docs" if _docs else None,
    redoc_url=None,
    openapi_url="/api/openapi.json" if _docs else None,
)

_cors = get_settings().cors_origin_list
if _cors:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_cors,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )


# --- Messaggi di errore in italiano --------------------------------------------------------

_MESSAGES = {
    "missing": "Campo obbligatorio",
    "string_too_short": "Campo obbligatorio",
    "int_parsing": "Inserire un numero intero",
    "int_from_float": "Inserire un numero intero",
    "decimal_parsing": "Inserire un numero valido",
    "float_parsing": "Inserire un numero valido",
    "date_parsing": "Data non valida",
    "date_from_datetime_parsing": "Data non valida",
    "time_parsing": "Orario non valido",
    "bool_parsing": "Valore non valido",
    "literal_error": "Valore non consentito",
    "extra_forbidden": "Campo non previsto",
    "json_invalid": "Dati inviati non validi",
}


def _italian_message(err: dict) -> str:
    kind = err.get("type", "")
    ctx = err.get("ctx") or {}
    if kind == "string_too_short" and ctx.get("min_length", 1) > 1:
        return f"Inserire almeno {ctx['min_length']} caratteri"
    if kind == "string_too_long":
        return f"Massimo {ctx.get('max_length')} caratteri"
    if kind in ("greater_than_equal", "greater_than"):
        return f"Il valore deve essere {'almeno' if kind.endswith('equal') else 'maggiore di'} {ctx.get('ge', ctx.get('gt'))}"
    if kind in ("less_than_equal", "less_than"):
        return f"Il valore deve essere al massimo {ctx.get('le', ctx.get('lt'))}"
    if kind == "decimal_max_places":
        return f"Massimo {ctx.get('decimal_places')} decimali"
    if kind == "decimal_max_digits":
        return "Numero troppo grande"
    if kind == "too_long":
        return "Troppi elementi"
    if kind == "value_error":
        loc = [str(p) for p in err.get("loc", ())]
        # Per EmailStr | "" il percorso termina con il tipo, non con il nome del campo.
        if "email" in loc or "valid email" in str(err.get("msg", "")):
            return "Indirizzo email non valido"
        msg = str(err.get("msg", ""))
        return msg.removeprefix("Value error, ")
    return _MESSAGES.get(kind, "Valore non valido")


@app.exception_handler(RequestValidationError)
async def validation_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    errors = []
    for err in exc.errors():
        loc = [str(p) for p in err.get("loc", ()) if p not in ("body", "query", "path")]
        # Per i campi Literal | EmailStr pydantic aggiunge il nome del tipo al percorso.
        loc = [p for p in loc if not p.startswith(("literal[", "function-"))]
        field = ".".join(loc)
        errors.append({"field": field, "message": _italian_message(err), "generic": err.get("type") == "literal_error"})
    # Un solo messaggio per campo: le union (es. EmailStr | "") producono più errori sullo stesso
    # campo; si preferisce quello specifico ("Indirizzo email non valido") a quello generico.
    by_field: dict[str, dict] = {}
    for e in errors:
        current = by_field.get(e["field"])
        if current is None or (current["generic"] and not e["generic"]):
            by_field[e["field"]] = e
    unique = [{"field": e["field"], "message": e["message"]} for e in by_field.values()]
    first = unique[0] if unique else None
    detail = f"Dati non validi: {first['message'].lower()}" if first and not first["field"] else "Dati non validi"
    return JSONResponse(status_code=422, content={"detail": detail, "errors": unique})


@app.exception_handler(IntegrityError)
async def integrity_handler(_: Request, exc: IntegrityError) -> JSONResponse:
    logger.warning("Violazione di integrità: %s", exc.orig)
    return JSONResponse(
        status_code=409,
        content={"detail": "Operazione non consentita: dati duplicati o collegati ad altri elementi."},
    )


@app.exception_handler(Exception)
async def generic_handler(_: Request, exc: Exception) -> JSONResponse:
    logger.exception("Errore non gestito", exc_info=exc)
    return JSONResponse(status_code=500, content={"detail": "Errore interno del server. Riprovare."})


# --- Rotte ---------------------------------------------------------------------------------

api = APIRouter(prefix="/api")


@api.get("/health", tags=["sistema"])
def health() -> dict:
    return {"status": "ok"}


api.include_router(auth.router)

protected = APIRouter(dependencies=[Depends(get_current_user)])
for module in (
    customers, vehicles, appointments, work_orders, estimates,
    reminders, tires, notifications, whatsapp, settings, dashboard, reports,
):  # fmt: skip
    protected.include_router(module.router)
api.include_router(protected)

app.include_router(api)
