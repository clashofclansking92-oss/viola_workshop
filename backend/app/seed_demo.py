"""Dati dimostrativi (clienti, veicoli, appuntamenti, schede di lavoro, preventivi, promemoria, gomme).

Tutti i dati sono inventati. Le date sono calcolate rispetto a oggi, così il calendario
e i promemoria risultano sempre "vivi".

Uso: docker compose exec backend python -m app.seed_demo
     docker compose exec backend python -m app.seed_demo --force   (anche se esistono già clienti)
"""

import datetime as dt
import sys
from decimal import Decimal as D

from sqlalchemy import func, select

from app.core.database import SessionLocal
from app.models import (
    Appointment,
    Customer,
    Estimate,
    EstimateItem,
    MaintenanceHistory,
    MaintenanceReminder,
    TireChange,
    TireSet,
    Vehicle,
    WorkOrder,
    WorkOrderOtherCost,
    WorkOrderPart,
    WorkOrderTask,
)
from app.services.numbering import next_number

RATE = D("45.00")

CUSTOMERS = [
    # nome, cognome, azienda, telefono, email, indirizzo, cap, città
    ("Marco", "Bianchi", None, "+39 333 1234567", "marco.bianchi@example.com", "Via Roma 12", "20121", "Milano"),
    ("Giulia", "Rossi", None, "+39 347 2345678", "giulia.rossi@example.com", "Corso Italia 45", "20122", "Milano"),
    ("Luca", "Ferrari", "Ferrari Trasporti S.r.l.", "+39 02 3456789", "info@ferraritrasporti.example.com", "Via dell'Industria 8", "20090", "Segrate"),
    ("Francesca", "Esposito", None, "+39 320 4567890", "f.esposito@example.com", "Via Garibaldi 3", "20900", "Monza"),
    ("Andrea", "Colombo", None, "+39 349 5678901", "andrea.colombo@example.com", "Piazza Duomo 1", "20123", "Milano"),
    ("Sara", "Ricci", None, "+39 338 6789012", "", "Via Manzoni 27", "20811", "Cesano Maderno"),
    ("Paolo", "Marino", "Marino Edilizia S.n.c.", "+39 02 7890123", "amministrazione@marinoedilizia.example.com", "Via Verdi 90", "20099", "Sesto San Giovanni"),
    ("Elena", "Greco", None, "+39 351 8901234", "elena.greco@example.com", "Viale Monza 150", "20127", "Milano"),
]

VEHICLES = [
    # indice cliente, targa, marca, modello, versione, alimentazione, cc, anno, km
    (0, "FG123AB", "Fiat", "Panda", "1.2 Easy", "Benzina", 1242, 2017, 98500),
    (1, "GA456CD", "Volkswagen", "Golf", "2.0 TDI Style", "Diesel", 1968, 2020, 72300),
    (2, "EZ789EF", "Iveco", "Daily", "35C14", "Diesel", 2287, 2015, 245000),
    (2, "FR321GH", "Ford", "Transit Custom", "2.0 EcoBlue", "Diesel", 1995, 2018, 168000),
    (3, "GD654IJ", "Toyota", "Yaris", "1.5 Hybrid", "Ibrida", 1490, 2021, 41200),
    (4, "FL987KL", "BMW", "Serie 3", "320d Touring", "Diesel", 1995, 2018, 131000),
    (5, "EV147MN", "Renault", "Clio", "1.5 dCi", "Diesel", 1461, 2014, 176400),
    (6, "FS258OP", "Dacia", "Duster", "1.5 Blue dCi 4x4", "Diesel", 1461, 2019, 112800),
    (7, "GF369QR", "Peugeot", "208", "1.2 PureTech", "Benzina", 1199, 2022, 23900),
    (0, "DX741ST", "Lancia", "Ypsilon", "1.2 GPL", "GPL", 1242, 2011, 154000),
]


def seed(db) -> None:
    today = dt.date.today()

    customers = [
        Customer(first_name=fn, last_name=ln, company_name=co, phone=ph, email=em,
                 address=ad, postal_code=cap, city=city,
                 tax_code=None)
        for fn, ln, co, ph, em, ad, cap, city in CUSTOMERS
    ]
    db.add_all(customers)
    db.flush()

    vehicles = [
        Vehicle(customer_id=customers[ci].id, plate=plate, brand=b, model=m, version=v,
                fuel_type=f, engine_cc=cc, registration_year=y, mileage=km)
        for ci, plate, b, m, v, f, cc, y, km in VEHICLES
    ]
    db.add_all(vehicles)
    db.flush()

    # --- Appuntamenti: alcuni passati, oggi e prossimi giorni ---
    appts = [
        (0, -6, "08:30", 60, "Tagliando", "completato"),
        (4, -2, "14:00", 90, "Controllo freni", "completato"),
        (1, 0, "09:00", 120, "Tagliando 75.000 km", "in_lavorazione"),
        (8, 0, "15:30", 30, "Spia motore accesa", "confermato"),
        (6, 1, "08:30", 60, "Cambio pneumatici invernali", "confermato"),
        (2, 2, "10:00", 240, "Sostituzione frizione", "programmato"),
        (5, 3, "11:00", 60, "Diagnosi rumore sospensioni", "programmato"),
        (7, 5, "09:30", 45, "Revisione ministeriale", "programmato"),
        (3, 8, "14:30", 60, "Cambio olio", "programmato"),
        (9, 1, "16:00", 30, "Controllo impianto GPL", "annullato"),
    ]
    for vi, days, hhmm, dur, desc, status in appts:
        v = vehicles[vi]
        db.add(Appointment(customer_id=v.customer_id, vehicle_id=v.id,
                           date=today + dt.timedelta(days=days),
                           start_time=dt.time.fromisoformat(hhmm), duration_minutes=dur,
                           description=desc, technician="Giuseppe", status=status))

    # --- Preventivi ---
    def estimate(vi, days_ago, desc, status, items):
        v = vehicles[vi]
        issue = today - dt.timedelta(days=days_ago)
        e = Estimate(number=next_number(db, Estimate, "PR", issue.year), customer_id=v.customer_id,
                     vehicle_id=v.id, issue_date=issue, valid_until=issue + dt.timedelta(days=30),
                     description=desc, status=status)
        e.items = [EstimateItem(item_type=t, description=d, part_number=pn, category=cat,
                                quantity=D(q), unit_price=D(p)) for t, d, pn, cat, q, p in items]
        db.add(e)
        db.flush()
        return e

    est_clutch = estimate(2, 5, "Sostituzione kit frizione e volano", "approvato", [
        ("manodopera", "Smontaggio e rimontaggio cambio", "", "Frizione", "5", "45.00"),
        ("ricambio", "Kit frizione completo", "LUK 624 3541 09", "", "1", "389.00"),
        ("ricambio", "Volano bimassa", "LUK 415 0571 10", "", "1", "520.00"),
        ("altro", "Smaltimento rifiuti", "", "", "1", "8.00"),
    ])
    estimate(5, 2, "Sostituzione ammortizzatori anteriori", "in_attesa", [
        ("manodopera", "Sostituzione ammortizzatori e convergenza", "", "Sospensioni", "2.5", "45.00"),
        ("ricambio", "Ammortizzatore anteriore", "SACHS 317 579", "", "2", "112.50"),
        ("ricambio", "Kit cuscinetti duomi", "SKF VKDA 35626", "", "2", "34.90"),
    ])
    estimate(9, 20, "Revisione impianto GPL", "rifiutato", [
        ("manodopera", "Revisione riduttore GPL", "", "Altro", "2", "45.00"),
        ("ricambio", "Kit revisione riduttore", "BRC 09SQ99020005", "", "1", "65.00"),
    ])
    estimate(7, 0, "Tagliando completo 120.000 km", "bozza", [
        ("manodopera", "Tagliando", "", "Tagliando", "1.5", "45.00"),
        ("ricambio", "Olio motore 5W-30 (litri)", "", "", "5", "12.00"),
        ("ricambio", "Filtro olio", "MANN W 7015", "", "1", "14.50"),
        ("ricambio", "Filtro gasolio", "MANN WK 939/2", "", "1", "32.00"),
    ])

    # --- Schede di lavoro ---
    def work_order(vi, entry_days_ago, status, complaint, diagnosis="", performed="",
                   tasks=(), parts=(), others=(), done_days_ago=None, paid=False, estimate_id=None):
        v = vehicles[vi]
        entry = today - dt.timedelta(days=entry_days_ago)
        done = today - dt.timedelta(days=done_days_ago) if done_days_ago is not None else None
        wo = WorkOrder(number=next_number(db, WorkOrder, "OL", entry.year), customer_id=v.customer_id,
                       vehicle_id=v.id, estimate_id=estimate_id, entry_date=entry,
                       expected_completion_date=entry + dt.timedelta(days=2), completion_date=done,
                       paid_date=done if paid else None, mileage=v.mileage, complaint=complaint,
                       diagnosis=diagnosis, work_performed=performed, status=status)
        wo.tasks = [WorkOrderTask(description=d, category=c, estimated_hours=D(eh),
                                  actual_hours=D(ah) if ah else None, hourly_rate=RATE, status=s)
                    for d, c, eh, ah, s in tasks]
        wo.parts = [WorkOrderPart(description=d, part_number=pn, quantity=D(q), unit_price=D(p))
                    for d, pn, q, p in parts]
        wo.other_costs = [WorkOrderOtherCost(description=d, quantity=D(q), unit_cost=D(c))
                          for d, q, c in others]
        db.add(wo)
        db.flush()
        return wo

    wo_panda = work_order(0, 6, "consegnato", "Tagliando programmato",
                          "Nessuna anomalia rilevata", "Tagliando completo, sostituiti olio e filtri",
                          tasks=[("Tagliando", "Tagliando", "1.5", "1.5", "completata")],
                          parts=[("Olio motore 5W-40 (litri)", "", "4", "11.00"),
                                 ("Filtro olio", "MANN W 712/75", "1", "9.80"),
                                 ("Filtro aria", "MANN C 2433/2", "1", "16.40")],
                          others=[("Smaltimento olio esausto", "1", "5.00")],
                          done_days_ago=6, paid=True)
    wo_bmw = work_order(5, 2, "completato", "Rumore in frenata",
                        "Pastiglie e dischi anteriori usurati", "Sostituiti dischi e pastiglie anteriori",
                        tasks=[("Sostituzione dischi e pastiglie anteriori", "Freni", "1.5", "1.8", "completata")],
                        parts=[("Dischi freno anteriori (coppia)", "BREMBO 09.B338.11", "1", "148.00"),
                               ("Pastiglie freno anteriori", "BREMBO P 06 075", "1", "62.00")],
                        done_days_ago=2)
    work_order(1, 0, "in_lavorazione", "Tagliando 75.000 km e spia service",
               tasks=[("Tagliando", "Tagliando", "1.5", None, "in_corso"),
                      ("Reset spia service", "Diagnosi elettronica", "0.3", None, "da_fare")],
               parts=[("Olio motore 5W-30 VW 507.00 (litri)", "", "5", "13.50"),
                      ("Filtro olio", "MANN HU 6004 x", "1", "15.20")])
    work_order(2, 1, "attesa_ricambi", "Frizione che slitta",
               "Kit frizione e volano bimassa da sostituire",
               tasks=[("Sostituzione kit frizione e volano", "Frizione", "5", None, "da_fare")],
               parts=[("Kit frizione completo", "LUK 624 3541 09", "1", "389.00"),
                      ("Volano bimassa", "LUK 415 0571 10", "1", "520.00")],
               others=[("Smaltimento rifiuti", "1", "8.00")],
               estimate_id=est_clutch.id)
    work_order(8, 0, "aperto", "Spia motore accesa, perdita di potenza")
    work_order(3, 3, "attesa_autorizzazione", "Rumore dalla distribuzione",
               "Cinghia distribuzione usurata, consigliata sostituzione con pompa acqua",
               tasks=[("Diagnosi", "Diagnosi elettronica", "0.5", "0.5", "completata")])
    work_order(6, 40, "consegnato", "Cambio pneumatici estivi",
               performed="Montati pneumatici estivi del cliente, equilibratura",
               tasks=[("Cambio ed equilibratura pneumatici", "Pneumatici", "1", "1", "completata")],
               done_days_ago=40, paid=True)

    # --- Storico manutenzioni e promemoria ---
    hist = [
        (0, "Tagliando", 6, 98500, wo_panda.id),
        (5, "Controllo freni", 2, 131000, wo_bmw.id),
        (1, "Tagliando", 380, 52000, None),
        (2, "Cambio olio", 200, 228000, None),
        (4, "Tagliando", 300, 30100, None),
        (6, "Revisione ministeriale", 700, 150000, None),
    ]
    for vi, mtype, days_ago, km, wo_id in hist:
        db.add(MaintenanceHistory(vehicle_id=vehicles[vi].id, maintenance_type=mtype,
                                  performed_date=today - dt.timedelta(days=days_ago),
                                  mileage=km, work_order_id=wo_id))

    reminders = [
        # veicolo, tipo, ultimo (giorni fa, km), prossimo tra giorni, prossimi km, mesi, km intervallo
        (0, "Tagliando", 6, 98500, 359, 113500, 12, 15000),
        (1, "Tagliando", 380, 52000, -15, 72000, 12, 20000),             # scaduto
        (6, "Revisione ministeriale", 700, 150000, 30, None, 24, None),   # in scadenza
        (4, "Tagliando", 300, 30100, 65, 45100, 12, 15000),
        (2, "Cambio olio", 200, 228000, 10, 248000, 6, 20000),             # in scadenza
        (5, "Cinghia di distribuzione", 1500, 20000, 210, 160000, 60, 140000),
        (8, "Controllo batteria", 365, 12000, -3, None, 12, None),        # scaduto
    ]
    for vi, mtype, last_ago, last_km, next_in, next_km, months, km in reminders:
        db.add(MaintenanceReminder(vehicle_id=vehicles[vi].id, maintenance_type=mtype,
                                   last_date=today - dt.timedelta(days=last_ago), last_mileage=last_km,
                                   next_date=today + dt.timedelta(days=next_in), next_mileage=next_km,
                                   interval_months=months, interval_km=km))

    seed_tires(db, vehicles, today)


# Treni di gomme: veicolo, marca/modello/codice estive, marca/modello/codice invernali,
# cerchi, posizione in deposito. None = nessun treno di quella stagione.
TIRES = [
    (0, ("Michelin", "Energy Saver+", "175/65 R14 82T"), ("Michelin", "Alpin A4", "175/65 R14 82T"), False, "A1"),
    (1, ("Continental", "PremiumContact 6", "225/45 R17 91W"), ("Continental", "WinterContact TS 870", "205/55 R16 91H"), True, "A2"),
    (4, ("Bridgestone", "Turanza T005", "185/65 R15 88H"), ("Bridgestone", "Blizzak LM005", "185/65 R15 88T"), False, "B1"),
    (5, ("Pirelli", "Cinturato P7", "225/50 R17 94W"), ("Pirelli", "Sottozero 3", "225/50 R17 94H"), True, "B2"),
    (7, ("Goodyear", "EfficientGrip 2 SUV", "215/60 R17 96H"), ("Goodyear", "UltraGrip Performance+ SUV", "215/60 R17 96H"), False, "C1"),
    (8, ("Michelin", "Primacy 4+", "195/55 R16 87H"), ("Nokian", "Snowproof 1", "195/55 R16 87H"), False, "C2"),
    # Furgone: solo gomme estive, il cliente non fa il cambio stagionale.
    (2, ("Michelin", "Agilis 3", "215/65 R16C 109/107T"), None, False, ""),
]


def seed_tires(db, vehicles, today: dt.date) -> None:
    """Gomme della stagione in corso montate, quelle dell'altra stagione in deposito,
    con lo storico degli ultimi due cambi."""
    winter_now = today.month >= 11 or today.month <= 4
    # Ultimo cambio: inizio novembre (verso invernali) o metà aprile (verso estive).
    if winter_now:
        last_change = dt.date(today.year if today.month >= 11 else today.year - 1, 11, 5)
    else:
        last_change = dt.date(today.year, 4, 15)
    if last_change > today:
        last_change = today - dt.timedelta(days=7)
    previous_change = last_change - dt.timedelta(days=200)

    for i, (vi, summer, winter, rims, shelf) in enumerate(TIRES):
        v = vehicles[vi]
        sets = {}
        for season, spec in (("estive", summer), ("invernali", winter)):
            if spec is None:
                continue
            brand, model, code = spec
            mounted = (season == "invernali") == winter_now or winter is None
            sets[season] = TireSet(
                vehicle_id=v.id, season=season, brand=brand, model=model, code=code,
                dot=f"{12 + i * 5:02d}{21 + i % 3}", quantity=4, with_rims=rims,
                tread_depth_mm=D("6.5") if mounted else D("4.8"),
                status="montato" if mounted else "in_deposito",
                storage_location="" if mounted else f"Scaffale {shelf}",
                stored_since=None if mounted else last_change,
            )
            db.add(sets[season])
        db.flush()
        if len(sets) < 2:
            continue
        current, other = (sets["invernali"], sets["estive"]) if winter_now else (sets["estive"], sets["invernali"])
        km_last = max(v.mileage - 1500, 0)
        db.add(TireChange(vehicle_id=v.id, change_date=previous_change, mileage=max(km_last - 9000, 0),
                          mounted_set_id=other.id, removed_set_id=current.id,
                          removed_action="in_deposito"))
        db.add(TireChange(vehicle_id=v.id, change_date=last_change, mileage=km_last,
                          mounted_set_id=current.id, removed_set_id=other.id,
                          removed_action="in_deposito"))

    # Gomme vecchie riconsegnate al cliente al momento dell'acquisto di quelle nuove.
    db.add(TireSet(vehicle_id=vehicles[6].id, season="estive", brand="Hankook", model="Kinergy Eco 2",
                   code="185/60 R15 84H", quantity=4, status="riconsegnato",
                   notes="Usurate, riconsegnate al cliente."))
    db.add(TireSet(vehicle_id=vehicles[6].id, season="estive", brand="Kleber", model="Dynaxer HP4",
                   code="185/60 R15 84H", quantity=4, status="montato", tread_depth_mm=D("7.5")))


def main() -> int:
    force = "--force" in sys.argv
    with SessionLocal() as db:
        if not force and db.scalar(select(func.count(Customer.id))):
            print("Il database contiene già clienti: nessun dato inserito (usare --force per forzare).")
            return 1
        seed(db)
        db.commit()
    print("Dati dimostrativi inseriti: 8 clienti, 10 veicoli, appuntamenti, preventivi, "
          "schede di lavoro, promemoria e gomme.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
