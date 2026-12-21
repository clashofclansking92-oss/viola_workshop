Project: Gestionale Officina Meccanica

Act as a senior full-stack software engineer and software architect. Build a complete, simple, secure, and maintainable web application to manage a small mechanical workshop (officina meccanica).

The application must run entirely on a local PC using Docker Compose.

The primary language of the application must be Italian. All user-facing interfaces, buttons, forms, notifications, error messages, labels, and reports must be in Italian.

1. Technology stack

Use the following technologies:

Backend
Python 3.12+
FastAPI
SQLAlchemy 2.0
Pydantic
Alembic for database migrations
JWT authentication
Password hashing using Argon2 or bcrypt
REST API
Frontend
React
TypeScript
Vite
Tailwind CSS
A clean, modern, responsive interface
Simple navigation and dashboard
Database
PostgreSQL
Persistent Docker volume
Automatic database initialization and migrations
Infrastructure
Docker
Docker Compose
Separate containers for:
Backend
Frontend
PostgreSQL

The application must be accessible from the local network browser through a configurable port.

2. Authentication and security

Implement a simple username and password login.

Requirements:

No public registration.
One initial administrator account created through environment variables.
Secure password hashing.
JWT-based authentication.
Protected API endpoints.
Automatic logout when the session expires.
Never store passwords in plaintext.
Validate and sanitize input.
Use environment variables for secrets and database credentials.
Configure CORS securely.
Avoid exposing database credentials or secrets to the frontend.
Add basic login rate limiting.
Provide a secure password change function.

The application is intended for a local workshop, not public internet exposure.

3. Main dashboard

Create an Italian dashboard displaying:

Appuntamenti di oggi.
Veicoli attualmente in officina.
Lavori in corso.
Lavori da completare.
Preventivi in attesa di approvazione.
Interventi completati.
Incassi del mese.
Prossime manutenzioni programmate.

Use simple visual cards, tables, and status indicators.

4. Client management (Clienti)

Implement a complete customer management section.

Each customer must have:

ID
Nome
Cognome
Ragione sociale (optional)
Codice fiscale / Partita IVA (optional)
Telefono
Email
Indirizzo
CAP
Città
Note
Creation date

Features:

Create customers.
Edit customers.
Delete customers with confirmation and appropriate relationship checks.
Search by name, surname, phone, or email.
View customer history.
Display all vehicles associated with a customer.
5. Vehicle management (Veicoli)

Each vehicle must contain:

Customer reference.
Targa.
Marca.
Modello.
Versione.
Alimentazione.
Cilindrata.
Year of registration.
VIN / Numero di telaio (optional).
Current mileage.
Notes.

Features:

Search by license plate.
Display vehicle history.
Display previous interventions.
Display upcoming maintenance.
Associate multiple vehicles with one customer.

The license plate should be unique where appropriate.

6. Appointment management (Appuntamenti)

Allow the owner to schedule workshop appointments.

Each appointment must include:

Customer.
Vehicle.
Date.
Start time.
Estimated duration.
Description of requested work.
Assigned technician (optional).
Status.

Statuses:

Programmato
Confermato
In lavorazione
Completato
Annullato

Features:

Daily calendar.
Weekly calendar.
Appointment list.
Create, edit, and cancel appointments.
Avoid accidental overlapping appointments.
Quick access to customer and vehicle information.
7. Workshop operations (Interventi)

This is one of the most important modules.

Create a work order for every vehicle entering the workshop.

Each work order must include:

Unique work order number.
Customer.
Vehicle.
Entry date.
Expected completion date.
Actual completion date.
Current mileage.
Customer complaint / requested work.
Diagnosis.
Work performed.
Internal notes.
Status.

Statuses:

Aperto
In lavorazione
In attesa ricambi
In attesa autorizzazione cliente
Completato
Consegnato

Allow multiple tasks to be associated with one work order.

8. Tasks and operations (Lavorazioni)

Every work order must support multiple individual tasks.

Each task should contain:

Description.
Category.
Estimated working hours.
Actual working hours.
Hourly labor cost.
Labor total.
Status.
Notes.

Example categories:

Tagliando
Cambio olio
Freni
Pneumatici
Distribuzione
Diagnosi elettronica
Sospensioni
Frizione
Altro

Allow the owner to add custom categories.

9. Costs and estimates (Costi e preventivi)

Implement a simple cost management system.

For each work order, allow the owner to add:

Labor
Description.
Hours.
Hourly rate.
Total.
Spare parts
Description.
Part number (optional).
Quantity.
Unit price.
Total.
Other costs
Description.
Quantity.
Unit cost.
Total.

Automatically calculate:

Total labor.
Total spare parts.
Other costs.
Subtotal.
VAT (IVA), configurable by the owner.
Grand total.

Allow creating a preventivo before starting work.

Preventivo statuses:

Bozza
In attesa di approvazione
Approvato
Rifiutato

Allow converting an approved estimate into a work order.

Make sure monetary calculations use decimal types rather than floating-point arithmetic.

10. Maintenance reminders (Promemoria manutenzione)

Implement a simple but useful preventive maintenance system.

For every vehicle, allow scheduling reminders for:

Cambio olio.
Tagliando.
Rotazione pneumatici.
Cambio pneumatici.
Controllo freni.
Revisione ministeriale.
Controllo batteria.
Cinghia di distribuzione.
Custom maintenance.

Each reminder should contain:

Vehicle.
Maintenance type.
Last maintenance date.
Last maintenance mileage.
Next maintenance date.
Next maintenance mileage.
Notes.
Status.

Display reminders in the dashboard.

Show warnings when maintenance is:

Scaduta.
In scadenza.
Programmata.

Allow the owner to mark maintenance as completed and automatically schedule the next reminder.

Do not require an external email or SMS service. Initially, reminders should appear inside the application.

11. Reports and history

Create simple reports:

Customer history.
Vehicle maintenance history.
Completed work orders.
Monthly revenue.
Monthly labor costs.
Spare parts costs.
Outstanding estimates.

Allow exporting basic reports to CSV.

Provide a printable work order summary and customer estimate using a clean PDF layout.

12. User interface and design

The interface must be entirely in Italian.

Design requirements:

Modern and professional workshop management interface.
Clean dashboard.
Sidebar navigation.
Responsive layout.
Easy-to-read tables.
Search and filtering.
Clear status badges.
Simple forms.
Confirmation dialogs for destructive actions.
Consistent colors and typography.

Suggested navigation:

Dashboard
Clienti
Veicoli
Appuntamenti
Interventi
Preventivi
Promemoria
Report
Impostazioni

Avoid unnecessary animations, complicated menus, and excessive features.

The application should be easy to use for a workshop owner who is not particularly technical.

13. Database architecture

Create a properly normalized PostgreSQL database.

Suggested entities:

users
customers
vehicles
appointments
work_orders
tasks
labor_entries
spare_parts
work_order_parts
other_costs
estimates
estimate_items
maintenance_reminders
maintenance_history
settings

Define proper:

Primary keys.
Foreign keys.
Relationships.
Unique constraints.
Indexes.
Timestamps.
Appropriate cascading or restricted deletion rules.

Use SQLAlchemy models and Alembic migrations.

14. Docker deployment

Create a complete Docker Compose configuration.

Expected project structure:

mechanical-workshop/ ├── backend/ │ ├── app/ │ │ ├── api/ │ │ ├── models/ │ │ ├── schemas/ │ │ ├── services/ │ │ ├── core/ │ │ └── main.py │ ├── migrations/ │ ├── tests/ │ ├── requirements.txt │ └── Dockerfile ├── frontend/ │ ├── src/ │ │ ├── components/ │ │ ├── pages/ │ │ ├── services/ │ │ ├── hooks/ │ │ └── types/ │ ├── package.json │ └── Dockerfile ├── docker-compose.yml ├── .env.example ├── .gitignore └── README.md

Requirements:

Persistent PostgreSQL storage.
Health checks.
Automatic backend startup after database readiness.
Database migrations on startup.
Restart policies.
Environment-based configuration.
No secrets committed to Git.
Separate development and production configurations if practical.
15. Backup and restore

Implement a simple backup strategy.

Provide a script to export PostgreSQL data.
Save backups in a local folder.
Provide a restore script.
Document how to back up and restore the database.
Never delete existing backups automatically.
16. Testing

Add basic automated tests for:

Authentication.
Customer CRUD.
Vehicle CRUD.
Appointment creation.
Work order creation.
Cost calculations.
Maintenance reminders.

Use pytest for backend tests.

Ensure the frontend builds successfully.

17. Development approach

Build the application incrementally.

Follow this implementation order:

Project structure and Docker Compose.
PostgreSQL database and SQLAlchemy models.
Authentication.
Customer management.
Vehicle management.
Appointment management.
Work orders and tasks.
Estimates and cost calculations.
Maintenance reminders.
Dashboard and reports.
Backup and restore.
Tests and documentation.

After each stage:

Verify that the application runs.
Fix errors before moving to the next stage.
Keep the code clean and modular.
Avoid unnecessary dependencies.
Do not implement fake functionality or placeholder buttons.
18. Final deliverables

Provide:

Complete source code.
Docker Compose configuration.
Database migrations.
Initial administrator setup.
Environment example file.
Backend and frontend Dockerfiles.
Backup and restore scripts.
Automated tests.
README.md in Italian.

The README must explain how to install and run everything on a local PC.

The final installation should be as simple as:

bash
docker compose up -d --build


The owner should then be able to open the application in a browser, log in with the administrator credentials, and start managing the workshop.

Final priorities

Prioritize these five principles:

SIMPLICITY: Easy to use every day.
SECURITY: Protect customer data and access.
RELIABILITY: Data must never disappear when containers restart.
MAINTAINABILITY: Clean architecture and understandable code.
ITALIAN LANGUAGE: All application interactions must be in Italian.

Do not overengineer the solution. Build a practical application for a small independent mechanical workshop, not a complex enterprise ERP.