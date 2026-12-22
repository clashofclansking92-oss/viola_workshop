"""Codici di stato salvati nel database. Le etichette italiane sono nel frontend e nei PDF."""

from typing import Literal

AppointmentStatus = Literal["programmato", "confermato", "in_lavorazione", "completato", "annullato"]
APPOINTMENT_STATUS_LABELS = {
    "programmato": "Programmato",
    "confermato": "Confermato",
    "in_lavorazione": "In lavorazione",
    "completato": "Completato",
    "annullato": "Annullato",
}

WorkOrderStatus = Literal[
    "aperto", "in_lavorazione", "attesa_ricambi", "attesa_autorizzazione", "completato", "consegnato"
]
WORK_ORDER_STATUS_LABELS = {
    "aperto": "Aperto",
    "in_lavorazione": "In lavorazione",
    "attesa_ricambi": "In attesa ricambi",
    "attesa_autorizzazione": "In attesa autorizzazione cliente",
    "completato": "Completato",
    "consegnato": "Consegnato",
}
WORK_ORDER_OPEN_STATUSES = ("aperto", "in_lavorazione", "attesa_ricambi", "attesa_autorizzazione")

TaskStatus = Literal["da_fare", "in_corso", "completata"]
TASK_STATUS_LABELS = {"da_fare": "Da fare", "in_corso": "In corso", "completata": "Completata"}

EstimateStatus = Literal["bozza", "in_attesa", "approvato", "rifiutato"]
ESTIMATE_STATUS_LABELS = {
    "bozza": "Bozza",
    "in_attesa": "In attesa di approvazione",
    "approvato": "Approvato",
    "rifiutato": "Rifiutato",
}

EstimateItemType = Literal["manodopera", "ricambio", "altro"]

ReminderStatus = Literal["attivo", "completato"]
ReminderDueStatus = Literal["scaduta", "in_scadenza", "programmata", "completata"]

TireSeason = Literal["estive", "invernali"]
TIRE_SEASON_LABELS = {"estive": "estive", "invernali": "invernali"}

# montato = sul veicolo; in_deposito = custodito in officina;
# riconsegnato = restituito al cliente; smaltito = eliminato.
TireStatus = Literal["montato", "in_deposito", "riconsegnato", "smaltito"]
TireRemovedAction = Literal["in_deposito", "riconsegnato", "smaltito"]

MAINTENANCE_TYPES = [
    "Cambio olio",
    "Tagliando",
    "Rotazione pneumatici",
    "Cambio pneumatici",
    "Controllo freni",
    "Revisione ministeriale",
    "Controllo batteria",
    "Cinghia di distribuzione",
]

DEFAULT_TASK_CATEGORIES = [
    "Tagliando",
    "Cambio olio",
    "Freni",
    "Pneumatici",
    "Distribuzione",
    "Diagnosi elettronica",
    "Sospensioni",
    "Frizione",
    "Altro",
]
