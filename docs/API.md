# Contratto API (backend FastAPI)

Tutte le rotte sono sotto `/api`. Tutte tranne `POST /api/auth/login` e `GET /api/health`
richiedono l'header `Authorization: Bearer <token>`.

## Convenzioni

- JSON. Date `YYYY-MM-DD`, orari `HH:MM:SS`, timestamp ISO 8601.
- **Importi e quantità decimali sono serializzati come stringhe** (`"12.50"`). In input si
  accettano stringhe o numeri, massimo 2 decimali.
- Errori: `{"detail": "Messaggio in italiano"}`.
- Errori di validazione (422): `{"detail": "Dati non validi", "errors": [{"field": "email", "message": "..."}]}`.
- 401 = sessione scaduta o token non valido → il frontend deve fare logout.
- Liste paginate: query `limit` (default 50, max 200) e `offset`; risposta `{"items": [...], "total": n}`.
- Conflitto orario appuntamenti: 409 con `{"detail": "...", "code": "overlap"}`.

## Oggetti ricorrenti

```
CustomerRef  { id, display_name, phone }
VehicleRef   { id, plate, description, mileage }
Totals       { labor, parts, other, subtotal, vat_rate, vat, total }   // stringhe decimali
```

## Stati (codici → etichette)

- Appuntamento: `programmato` Programmato, `confermato` Confermato, `in_lavorazione` In lavorazione,
  `completato` Completato, `annullato` Annullato
- Intervento: `aperto` Aperto, `in_lavorazione` In lavorazione, `attesa_ricambi` In attesa ricambi,
  `attesa_autorizzazione` In attesa autorizzazione cliente, `completato` Completato, `consegnato` Consegnato
- Lavorazione (task): `da_fare` Da fare, `in_corso` In corso, `completata` Completata
- Preventivo: `bozza` Bozza, `in_attesa` In attesa di approvazione, `approvato` Approvato, `rifiutato` Rifiutato
- Voce preventivo `item_type`: `manodopera` (quantity = ore, unit_price = tariffa oraria), `ricambio`, `altro`
- Promemoria `status`: `attivo`, `completato`; `due_status` calcolato: `scaduta`, `in_scadenza`
  (entro 30 giorni o 1000 km), `programmata`, `completata`

## Autenticazione

| Metodo | Rotta | Corpo | Risposta |
|---|---|---|---|
| POST | /api/auth/login | `{username, password}` | `{access_token, token_type, expires_at}`; 401 credenziali errate; 429 troppi tentativi |
| GET | /api/auth/me | | `{id, username, full_name}` |
| POST | /api/auth/change-password | `{current_password, new_password}` (min 8) | 204 |
| GET | /api/health | | `{"status": "ok"}` |

## Clienti

```
CustomerIn  { first_name*, last_name*, company_name?, tax_code?, phone, email, address, postal_code, city, notes, whatsapp_consent, email_consent }
CustomerOut { id, ...CustomerIn, display_name, created_at }
CustomerDetail = CustomerOut + { vehicles: VehicleOut[] }
```

| GET | /api/customers?q=&limit=&offset= | ricerca su nome, cognome, ragione sociale, telefono, email | `{items: CustomerOut[], total}` |
|---|---|---|---|
| POST | /api/customers | CustomerIn | CustomerDetail (201) |
| GET | /api/customers/{id} | | CustomerDetail |
| PUT | /api/customers/{id} | CustomerIn | CustomerDetail |
| DELETE | /api/customers/{id} | | 204; 409 se ha veicoli, interventi o preventivi |
| GET | /api/customers/{id}/history | | `{work_orders: WorkOrderListItem[], estimates: EstimateListItem[], appointments: AppointmentOut[]}` |

## Veicoli

```
VehicleIn  { customer_id*, plate*, brand*, model*, version, fuel_type, engine_cc?, registration_year?, vin?, mileage, notes }
VehicleOut { id, ...VehicleIn, description, created_at }          // plate normalizzata maiuscola senza spazi
VehicleListItem = VehicleOut + { customer: CustomerRef }
```

| GET | /api/vehicles?q=&customer_id=&limit=&offset= | ricerca su targa, marca, modello, telaio | `{items: VehicleListItem[], total}` |
|---|---|---|---|
| POST | /api/vehicles | VehicleIn | VehicleListItem (201); 409 targa/telaio già presenti |
| GET | /api/vehicles/{id} | | VehicleListItem |
| PUT | /api/vehicles/{id} | VehicleIn | VehicleListItem |
| DELETE | /api/vehicles/{id} | | 204; 409 se ha interventi o preventivi |
| GET | /api/vehicles/{id}/history | | `{work_orders: WorkOrderListItem[], estimates: EstimateListItem[], appointments: AppointmentOut[], reminders: ReminderOut[], maintenance_history: MaintenanceHistoryOut[]}` |

`MaintenanceHistoryOut { id, maintenance_type, performed_date, mileage, notes, work_order_id }`

## Appuntamenti

```
AppointmentIn  { customer_id*, vehicle_id*, date*, start_time* ("HH:MM"), duration_minutes (5..720), description, technician, status }
AppointmentOut { id, customer_id, vehicle_id, customer: CustomerRef, vehicle: VehicleRef, date, start_time, end_time,
                 duration_minutes, description, technician, status, created_at }
```

| GET | /api/appointments?date_from=&date_to=&status=&customer_id=&vehicle_id= | | AppointmentOut[] (array, ordinato per data/ora) |
|---|---|---|---|
| POST | /api/appointments?force=false | AppointmentIn | AppointmentOut (201); 409 `code: overlap` se si sovrappone → richiedere conferma e reinviare con `force=true` |
| GET | /api/appointments/{id} | | AppointmentOut |
| PUT | /api/appointments/{id}?force=false | AppointmentIn | AppointmentOut; 409 overlap come sopra |
| POST | /api/appointments/{id}/cancel | | AppointmentOut (stato `annullato`) |
| DELETE | /api/appointments/{id} | | 204 |

Il veicolo deve appartenere al cliente (400 altrimenti). Sovrapposizione = stesso giorno, orari
sovrapposti, entrambi non annullati e (tecnico uguale oppure uno dei due senza tecnico).

## Interventi (schede di lavoro)

```
WorkOrderIn { customer_id*, vehicle_id*, entry_date*, expected_completion_date?, completion_date?, paid_date?,
              mileage?, complaint, diagnosis, work_performed, internal_notes, status, vat_rate? }
  // vat_rate assente/null in creazione → IVA dalle impostazioni
  // stato completato/consegnato senza completion_date → impostata ad oggi
  // mileage maggiore di quello del veicolo → aggiorna il veicolo
WorkOrderListItem { id, number, customer: CustomerRef, vehicle: VehicleRef, entry_date, expected_completion_date,
                    completion_date, paid_date, status, total }
WorkOrderDetail = WorkOrderListItem + { customer_id, vehicle_id, mileage, complaint, diagnosis, work_performed,
                  internal_notes, vat_rate, estimate_id, estimate_number, tasks: TaskOut[], parts: PartOut[],
                  other_costs: OtherCostOut[], totals: Totals, created_at }

TaskIn      { description*, category, estimated_hours, actual_hours?, hourly_rate?, status, notes }
            // hourly_rate assente/null → tariffa oraria predefinita delle impostazioni
TaskOut     { id, ...TaskIn, hourly_rate, labor_total }     // labor_total = (actual_hours ?? estimated_hours) × hourly_rate
PartIn      { description*, part_number, quantity, unit_price }
PartOut     { id, ...PartIn, total }
OtherCostIn { description*, quantity, unit_cost }
OtherCostOut{ id, ...OtherCostIn, total }
```

| GET | /api/work-orders?q=&status=a,b&customer_id=&vehicle_id=&limit=&offset= | q cerca numero, targa, cognome | `{items: WorkOrderListItem[], total}` |
|---|---|---|---|
| POST | /api/work-orders | WorkOrderIn | WorkOrderDetail (201) |
| GET | /api/work-orders/{id} | | WorkOrderDetail |
| PUT | /api/work-orders/{id} | WorkOrderIn | WorkOrderDetail |
| | | WorkOrderIn accetta `next_reminder: {maintenance_type*, next_date*, interval_months, next_mileage, interval_km} \| null`: crea o aggiorna l'unico promemoria dell'intervento; null = invariato | WorkOrderDetail include `reminder` |
| DELETE | /api/work-orders/{id} | | 204 |
| POST | /api/work-orders/{id}/tasks | TaskIn | WorkOrderDetail |
| PUT | /api/work-orders/{id}/tasks/{task_id} | TaskIn | WorkOrderDetail |
| DELETE | /api/work-orders/{id}/tasks/{task_id} | | WorkOrderDetail |
| POST/PUT/DELETE | /api/work-orders/{id}/parts[/{part_id}] | PartIn | WorkOrderDetail |
| POST/PUT/DELETE | /api/work-orders/{id}/other-costs[/{cost_id}] | OtherCostIn | WorkOrderDetail |
| GET | /api/work-orders/{id}/pdf | | application/pdf (riepilogo stampabile) |

## Preventivi

```
EstimateItemIn  { item_type*, description*, part_number, category, quantity, unit_price }
EstimateItemOut { id, ...EstimateItemIn, total }
EstimateIn { customer_id*, vehicle_id*, issue_date*, valid_until?, description, notes, status, vat_rate?, items: EstimateItemIn[] }
           // PUT sostituisce tutte le voci
EstimateListItem { id, number, customer: CustomerRef, vehicle: VehicleRef, issue_date, valid_until, status, total, work_order_id }
EstimateDetail = EstimateListItem + { customer_id, vehicle_id, description, notes, vat_rate, items: EstimateItemOut[],
                 totals: Totals, work_order_number, created_at }
```

| GET | /api/estimates?q=&status=a,b&customer_id=&vehicle_id=&limit=&offset= | | `{items: EstimateListItem[], total}` |
|---|---|---|---|
| POST | /api/estimates | EstimateIn | EstimateDetail (201) |
| GET | /api/estimates/{id} | | EstimateDetail |
| PUT | /api/estimates/{id} | EstimateIn | EstimateDetail; 409 se già convertito in intervento |
| DELETE | /api/estimates/{id} | | 204; 409 se già convertito |
| POST | /api/estimates/{id}/convert | | WorkOrderDetail (201); 409 se non approvato o già convertito |
| GET | /api/estimates/{id}/pdf | | application/pdf |

## Promemoria manutenzione

```
ReminderIn  { vehicle_id*, maintenance_type*, last_date?, last_mileage?, next_date?, next_mileage?,
              interval_months?, interval_km?, notes }     // almeno uno tra next_date e next_mileage
ReminderOut { id, ...ReminderIn, status, due_status, vehicle: VehicleRef, customer: CustomerRef }
ReminderCompleteIn { performed_date*, mileage?, notes, next_date?, next_mileage?, schedule_next (default true), work_order_id? }
```

| GET | /api/reminders?vehicle_id=&due_status=&include_completed=false | | ReminderOut[] (scadute prima, poi per data) |
|---|---|---|---|
| GET | /api/reminders/types | | string[] (tipi standard; si può usare qualsiasi testo come tipo personalizzato) |
| POST | /api/reminders | ReminderIn | ReminderOut (201) |
| GET | /api/reminders/{id} | | ReminderOut |
| PUT | /api/reminders/{id} | ReminderIn | ReminderOut |
| DELETE | /api/reminders/{id} | | 204 |
| POST | /api/reminders/{id}/complete | ReminderCompleteIn | `{completed: ReminderOut, next: ReminderOut \| null}` |

## Gomme (treni di pneumatici, deposito e cambi stagionali)

Stagione (`season`): `estive`, `invernali`. Stato (`status`): `montato` (sul veicolo),
`in_deposito` (custodito in officina), `riconsegnato` (restituito al cliente), `smaltito`.
Al massimo un treno `montato` per veicolo (indice univoco parziale): altrimenti 409.

```
TireSetData { season*, brand*, model, code* (misura, es. "205/55 R16 91H", salvata in maiuscolo),
              dot, quantity (1-10, default 4), with_rims, tread_depth_mm?, notes }
TireSetIn   { vehicle_id*, ...TireSetData, status (default "montato"), storage_location, stored_since? }
              // storage_location e stored_since vengono azzerati se status != in_deposito
TireSetOut  { id, ...TireSetIn, vehicle: VehicleRef, customer: CustomerRef }
TireChangeIn { vehicle_id*, change_date*, mileage?, mounted_set_id? | new_set?: TireSetData,
               removed_action?: in_deposito|riconsegnato|smaltito, storage_location, notes }
              // esattamente uno tra mounted_set_id e new_set; removed_action obbligatorio se il
              // veicolo ha un treno montato; mileage aggiorna i km del veicolo se maggiore
TireChangeOut { id, vehicle_id, change_date, mileage, removed_action, notes,
                mounted_set: TireSetSummary?, removed_set: TireSetSummary?, vehicle, customer }
```

| GET | /api/tires/sets?vehicle_id=&status=&season=&q= | | TireSetOut[] (`q`: targa, cliente, marca, codice, posizione) |
|---|---|---|---|
| POST | /api/tires/sets | TireSetIn | TireSetOut (201); 409 se esiste già un treno montato |
| GET | /api/tires/sets/{id} | | TireSetOut |
| PUT | /api/tires/sets/{id} | TireSetIn | TireSetOut |
| DELETE | /api/tires/sets/{id} | | 204 (lo storico dei cambi resta) |
| GET | /api/tires/changes?vehicle_id= | | TireChangeOut[] (più recenti prima) |
| POST | /api/tires/changes | TireChangeIn | TireChangeOut (201): smonta il treno attuale, monta quello indicato |

Un veicolo con gomme `in_deposito` non può essere eliminato (409).

## Notifiche al cliente (email / WhatsApp)

`kind` ∈ `reminder`, `estimate`, `work_order`, `appointment`, `tire_set` (gomme in deposito: invito al cambio stagionale).

```
MessageOut { subject, text, email, phone, whatsapp_phone, whatsapp_url, email_enabled, attachment }
  // whatsapp_phone: solo cifre con prefisso internazionale (es. "393331234567"), null se manca il telefono
  // whatsapp_url: https://wa.me/<whatsapp_phone>?text=<testo codificato>, null se manca il telefono
  // email_enabled: true se SMTP è configurato sul server
  // attachment: nome del PDF allegato all'email (preventivo / intervento) oppure null
EmailIn { subject* (max 200), text* (max 5000) }
```

| GET | /api/notifications/{kind}/{id}/message | | MessageOut (testo precompilato in italiano) |
|---|---|---|---|
| POST | /api/notifications/{kind}/{id}/email | EmailIn | 204; 400 se il cliente non ha email; 503 se SMTP non configurato; 502 se l'invio fallisce |

L'invio WhatsApp avviene nel browser aprendo `https://wa.me/<whatsapp_phone>?text=<testo>` (nessun servizio esterno).

## Impostazioni e categorie

```
SettingsIn  { workshop_name*, address, phone, email, vat_number, vat_rate, default_hourly_rate, document_notes }
SettingsOut = SettingsIn + { email_enabled }    // email_enabled sola lettura
Category    { id, name }
```

| GET / PUT | /api/settings | SettingsIn | SettingsOut |
| GET / PUT | /api/whatsapp/settings | `{wa_auto_reminders, wa_auto_tires, wa_days_before, tire_winter_day, tire_winter_month, tire_summer_day, tire_summer_month}` | + `{configured, customers_with_consent}` |
| GET | /api/whatsapp/messages?limit=50 | | `{id, kind, status, phone, error, attempted_at, customer_name, plate}[]` |
| POST | /api/whatsapp/test | `{phone}` | messaggio registrato (503 se non configurato, 502 se rifiutato) |
|---|---|---|---|
| GET | /api/categories | | Category[] |
| POST | /api/categories | `{name}` | Category (201); 409 se esiste |
| DELETE | /api/categories/{id} | | 204 |

## Dashboard

`GET /api/dashboard` →

```
{
  today_appointments: AppointmentOut[],
  vehicles_in_shop_count: int,              // interventi non consegnati
  in_progress: WorkOrderListItem[],         // stato in_lavorazione
  to_complete: WorkOrderListItem[],         // aperto, attesa_ricambi, attesa_autorizzazione
  pending_estimates: EstimateListItem[],    // in_attesa
  completed_month_count: int,               // completati/consegnati con completion_date nel mese
  recent_completed: WorkOrderListItem[],    // ultimi 5 completati/consegnati
  revenue_month: string,                    // somma totali (IVA inclusa) con paid_date nel mese corrente
  upcoming_maintenance: ReminderOut[]       // max 10, non completati, scadute prima
}
```

## Report

Aggiungere `format=csv` per scaricare CSV (separatore `;`, UTF-8 con BOM, decimali con virgola).

| GET | /api/reports/completed-work-orders?date_from=&date_to= | `{items: (WorkOrderListItem + {labor, parts, other, subtotal, vat})[], totals: Totals}` |
|---|---|---|
| GET | /api/reports/monthly?year= | `{year, months: [{month (1-12), work_orders, labor, parts, other, subtotal, vat, total}], totals: {work_orders, labor, parts, other, subtotal, vat, total}}` (in base a paid_date = incassi) |
| GET | /api/reports/outstanding-estimates | `{items: EstimateListItem[], total_amount}` (bozza + in_attesa) |
| GET | /api/reports/customer-history/{customer_id}?format=csv | solo CSV |
| GET | /api/reports/vehicle-history/{vehicle_id}?format=csv | solo CSV |
