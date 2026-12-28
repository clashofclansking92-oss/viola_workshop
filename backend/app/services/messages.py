"""Testi precompilati (in italiano) per contattare il cliente via email o WhatsApp."""

import datetime as dt
import re
from dataclasses import dataclass
from urllib.parse import quote

from app.models import (
    Appointment,
    Customer,
    Estimate,
    MaintenanceReminder,
    TireSet,
    Vehicle,
    WorkOrder,
    WorkshopSettings,
)
from app.services.costs import estimate_totals, work_order_totals


@dataclass
class Draft:
    customer: Customer
    subject: str
    text: str
    attachment: str | None = None


def whatsapp_phone(phone: str, default_prefix: str) -> str | None:
    """Normalizza un numero per wa.me: solo cifre, con prefisso internazionale."""
    if not phone:
        return None
    raw = phone.strip()
    digits = re.sub(r"\D", "", raw)
    if not digits:
        return None
    if raw.startswith("+"):
        return digits
    if digits.startswith("00"):
        return digits[2:]
    # Numeri nazionali italiani: fino a 10 cifre (es. 3331234567). Oltre, il prefisso c'è già.
    if len(digits) > 10 and digits.startswith(default_prefix):
        return digits
    return f"{default_prefix}{digits}"


def whatsapp_url(phone: str | None, text: str) -> str | None:
    return f"https://wa.me/{phone}?text={quote(text)}" if phone else None


def _euro(value) -> str:
    formatted = f"{value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"€ {formatted}"


def _d(value) -> str:
    return value.strftime("%d/%m/%Y") if value else ""


def _greeting(c: Customer) -> str:
    return f"Gentile {c.first_name} {c.last_name}".strip() + ","


def _signature(ws: WorkshopSettings) -> str:
    lines = ["Cordiali saluti", ws.workshop_name]
    if ws.phone:
        lines.append(f"Tel. {ws.phone}")
    return "\n".join(lines)


def reminder_due_text(r: MaintenanceReminder) -> str:
    due = []
    if r.next_date:
        due.append(f"entro il {_d(r.next_date)}")
    if r.next_mileage:
        due.append(f"ai {r.next_mileage:,} km".replace(",", "."))
    return " o ".join(due)


def reminder_draft(r: MaintenanceReminder, ws: WorkshopSettings, due: str | None = None) -> Draft:
    v = r.vehicle
    text = (
        f"{_greeting(v.customer)}\n\n"
        f"le ricordiamo che per il veicolo {v.description} targato {v.plate} "
        f"è prevista la manutenzione \"{r.maintenance_type}\" {due or reminder_due_text(r)}.\n\n"
        "Ci contatti per fissare un appuntamento.\n\n"
        f"{_signature(ws)}"
    )
    return Draft(v.customer, f"Promemoria manutenzione {v.plate} - {r.maintenance_type}", text)


def test_reminder_draft(ws: WorkshopSettings, today: dt.date) -> Draft:
    """Promemoria di prova: stesso testo di quelli reali, con dati di esempio mai salvati."""
    vehicle = Vehicle(
        plate="AB123CD", brand="Fiat", model="Panda",
        customer=Customer(first_name="Mario", last_name="Rossi"),
    )  # fmt: skip
    draft = reminder_draft(
        MaintenanceReminder(vehicle=vehicle, maintenance_type="Tagliando", next_date=today), ws
    )
    draft.subject = f"[PROVA] {draft.subject}"
    draft.text = f"Questa è un'email di prova con dati di esempio.\n\n{draft.text}"
    return draft


def tire_set_draft(t: TireSet, ws: WorkshopSettings) -> Draft:
    v = t.vehicle
    tires = f"{t.brand} {t.model}".strip() + f" ({t.code})"
    if t.status == "in_deposito":
        body = (
            f"le ricordiamo che presso la nostra officina sono custodite le sue gomme {t.season} "
            f"{tires} del veicolo {v.description} targato {v.plate}.\n\n"
            "È il momento del cambio gomme stagionale: ci contatti per fissare un appuntamento."
        )
    else:
        body = (
            f"è il momento del cambio gomme stagionale per il veicolo {v.description} targato {v.plate}.\n\n"
            "Ci contatti per fissare un appuntamento."
        )
    text = f"{_greeting(v.customer)}\n\n{body}\n\n{_signature(ws)}"
    return Draft(v.customer, f"Cambio gomme {v.plate}", text)


def estimate_draft(e: Estimate, ws: WorkshopSettings) -> Draft:
    total = estimate_totals(e).total
    validity = f" valido fino al {_d(e.valid_until)}" if e.valid_until else ""
    text = (
        f"{_greeting(e.customer)}\n\n"
        f"le inviamo il preventivo n. {e.number} per il veicolo {e.vehicle.description} "
        f"targato {e.vehicle.plate}{validity}.\n"
        f"Importo totale (IVA inclusa): {_euro(total)}.\n\n"
        "Restiamo a disposizione per qualsiasi chiarimento e attendiamo la sua conferma.\n\n"
        f"{_signature(ws)}"
    )
    return Draft(
        e.customer, f"Preventivo {e.number} - {ws.workshop_name}", text, f"preventivo_{e.number}.pdf"
    )


def work_order_draft(wo: WorkOrder, ws: WorkshopSettings) -> Draft:
    total = work_order_totals(wo).total
    if wo.status in ("completato", "consegnato"):
        body = (
            f"il suo veicolo {wo.vehicle.description} targato {wo.vehicle.plate} è pronto per il ritiro.\n"
            f"Importo totale dell'intervento n. {wo.number} (IVA inclusa): {_euro(total)}."
        )
    elif wo.status == "attesa_autorizzazione":
        body = (
            f"per il veicolo {wo.vehicle.description} targato {wo.vehicle.plate} "
            f"(intervento n. {wo.number}) abbiamo bisogno della sua autorizzazione per procedere.\n"
            f"Importo attuale stimato (IVA inclusa): {_euro(total)}."
        )
    else:
        body = (
            f"la aggiorniamo sull'intervento n. {wo.number} per il veicolo "
            f"{wo.vehicle.description} targato {wo.vehicle.plate}."
        )
    text = f"{_greeting(wo.customer)}\n\n{body}\n\n{_signature(ws)}"
    return Draft(
        wo.customer, f"Intervento {wo.number} - {wo.vehicle.plate}", text, f"intervento_{wo.number}.pdf"
    )


def appointment_draft(a: Appointment, ws: WorkshopSettings) -> Draft:
    text = (
        f"{_greeting(a.customer)}\n\n"
        f"le confermiamo l'appuntamento del {_d(a.date)} alle ore {a.start_time.strftime('%H:%M')} "
        f"per il veicolo {a.vehicle.description} targato {a.vehicle.plate}."
        + (f"\nLavori richiesti: {a.description}" if a.description else "")
        + (f"\nIndirizzo: {ws.address}" if ws.address else "")
        + f"\n\n{_signature(ws)}"
    )
    return Draft(a.customer, f"Appuntamento del {_d(a.date)} - {ws.workshop_name}", text)
