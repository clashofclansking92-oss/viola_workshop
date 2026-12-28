# Autofficina Viola - Sito e Gestionale Officina

[![CI](https://github.com/clashofclansking92-oss/viola_workshop/actions/workflows/ci.yml/badge.svg)](https://github.com/clashofclansking92-oss/viola_workshop/actions/workflows/ci.yml)
[![Licenza: MIT](https://img.shields.io/badge/licenza-MIT-green.svg)](LICENSE)
[![Ultimo commit](https://img.shields.io/github/last-commit/clashofclansking92-oss/viola_workshop)](https://github.com/clashofclansking92-oss/viola_workshop/commits/main)
[![Stelle](https://img.shields.io/github/stars/clashofclansking92-oss/viola_workshop?style=flat)](https://github.com/clashofclansking92-oss/viola_workshop/stargazers)

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker_Compose-2496ED?logo=docker&logoColor=white)
![Lingua: italiano](https://img.shields.io/badge/lingua-italiano-009246)

> **Avvio rapido:** `docker compose up -d --build` e apri `http://localhost:8080` nel browser (porta impostabile con `APP_PORT` nel file `.env`).

Questo progetto contiene due parti, servite dallo stesso indirizzo:

| Indirizzo | Cosa contiene | Chi lo vede |
|-----------|---------------|-------------|
| `/` | **Sito pubblico** di Autofficina Viola: servizi, orari, contatti, mappa, pulsanti per chiamare e scrivere su WhatsApp. | Chiunque |
| `/administrator` | **Gestionale** dell'officina: clienti, veicoli, appuntamenti, interventi, preventivi, promemoria di manutenzione e report. | Solo chi ha nome utente e password |

Tutto funziona sul PC dell'officina (con Docker). Sito e gestionale si adattano a computer, tablet e
smartphone. Il sito può essere pubblicato su Internet in modo sicuro con **Cloudflare Tunnel**
(vedi [sezione 12](#12-sicurezza)).

---

## Indice

1. [Cosa fa l'applicazione](#1-cosa-fa-lapplicazione)
2. [Requisiti](#2-requisiti)
3. [Installazione passo per passo](#3-installazione-passo-per-passo)
4. [Accesso dagli altri PC della rete](#4-accesso-dagli-altri-pc-della-rete)
5. [Primo accesso](#5-primo-accesso)
6. [Uso quotidiano](#6-uso-quotidiano)
7. [Notifiche ai clienti: email e WhatsApp](#7-notifiche-ai-clienti-email-e-whatsapp)
8. [Backup dei dati](#8-backup-dei-dati)
9. [Ripristino di un backup](#9-ripristino-di-un-backup)
10. [Avvio, arresto, aggiornamento e log](#10-avvio-arresto-aggiornamento-e-log)
11. [Dove sono salvati i dati](#11-dove-sono-salvati-i-dati)
12. [Sicurezza](#12-sicurezza)
13. [Risoluzione dei problemi](#13-risoluzione-dei-problemi)
14. [Sezione tecnica](#14-sezione-tecnica)
15. [Licenza](#15-licenza)

---

## 1. Cosa fa l'applicazione

| Sezione | A cosa serve |
|---|---|
| **Dashboard** | Riepilogo della giornata: appuntamenti di oggi, veicoli in officina, lavori in corso e da completare, preventivi in attesa, interventi completati, incassi del mese, prossime manutenzioni. |
| **Clienti** | Anagrafica clienti (privati e aziende), ricerca per nome, cognome, telefono o email, storico completo e veicoli associati. |
| **Veicoli** | Veicoli di ogni cliente (targa, marca, modello, alimentazione, chilometri...), ricerca per targa, storico interventi e manutenzioni previste. |
| **Appuntamenti** | Calendario giornaliero e settimanale, elenco appuntamenti, avviso in caso di sovrapposizione di orari. |
| **Interventi** | Scheda di lavoro per ogni veicolo che entra in officina: richiesta del cliente, diagnosi, lavorazioni, ricambi, altri costi, stato, totali con IVA e stampa PDF. |
| **Preventivi** | Preventivi per il cliente con manodopera, ricambi e altri costi; stampa PDF; un preventivo approvato si trasforma in intervento con un clic. |
| **Promemoria** | Manutenzioni programmate per ogni veicolo (tagliando, cambio olio, revisione, pneumatici, freni, batteria, distribuzione o personalizzate), con avvisi *Scaduta*, *In scadenza*, *Programmata*. Segnando una manutenzione come eseguita viene programmata automaticamente la successiva. |
| **Report** | Interventi completati, incassi mensili, costi di manodopera e ricambi, preventivi in sospeso, storico clienti e veicoli. Esportazione in CSV (apribile con Excel). |
| **Impostazioni** | Dati dell'officina (per i documenti stampati), aliquota IVA, tariffa oraria predefinita, categorie di lavorazione personalizzate, cambio password. |

---

## 2. Requisiti

- Un PC con **Windows 10 o 11** (64 bit), almeno 8 GB di RAM consigliati.
- **Docker Desktop** installato e avviato: <https://www.docker.com/products/docker-desktop/>
  (durante l'installazione lasciare attiva l'opzione "WSL 2"; al termine riavviare il PC).
- Facoltativo: un account email (es. Gmail) se si vogliono inviare email ai clienti.

Per sapere se Docker è pronto: l'icona della balena in basso a destra (vicino all'orologio)
deve essere ferma e Docker Desktop deve indicare "Engine running".

> Consiglio: in Docker Desktop, *Settings > General*, attivare
> **"Start Docker Desktop when you sign in"**, così l'applicazione riparte da sola
> all'accensione del PC.

---

## 3. Installazione passo per passo

Tutti i comandi vanno scritti in **PowerShell** (menu Start > digitare "PowerShell" > Invio).

### Passo 1 - Copiare i file del programma

Copiare la cartella del programma sul PC, ad esempio in `C:\Officina`.
Poi aprire PowerShell in quella cartella:

```powershell
cd C:\Officina
```

### Passo 2 - Creare il file di configurazione `.env`

```powershell
Copy-Item .env.example .env
notepad .env
```

Nel Blocco note che si apre **cambiare obbligatoriamente** questi tre valori:

| Variabile | Cosa inserire |
|---|---|
| `POSTGRES_PASSWORD` | Password del database (solo lettere e numeri). |
| `SECRET_KEY` | Chiave segreta casuale di almeno 32 caratteri (vedi sotto). |
| `ADMIN_PASSWORD` | Password iniziale per entrare nel programma (almeno 12 caratteri). |

Facoltativi: `ADMIN_USERNAME` (nome utente, predefinito `admin`), `APP_PORT` (porta, predefinita `8080`).

**Come generare valori casuali sicuri** (copiare il risultato nel file `.env`):

```powershell
# Per SECRET_KEY
$b = New-Object byte[] 48; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)

# Per POSTGRES_PASSWORD (solo lettere e numeri)
$b = New-Object byte[] 20; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [BitConverter]::ToString($b).Replace('-','')
```

In alternativa, con Docker:

```powershell
docker run --rm python:3.12-alpine python -c "import secrets;print(secrets.token_urlsafe(48))"
```

Salvare il file e chiudere il Blocco note.

> Il file `.env` contiene le password: non inviarlo a nessuno e conservarne una copia sicura
> (ad esempio su una chiavetta USB tenuta in cassaforte). Senza di esso i backup restano
> utilizzabili, ma andrà ricreata la configurazione.

> Se dimenticate di impostare una delle tre variabili obbligatorie, Docker si ferma con un
> messaggio del tipo `Impostare SECRET_KEY nel file .env`.

### Passo 3 - Avviare l'applicazione

```powershell
docker compose up -d --build
```

La prima volta servono alcuni minuti (vengono scaricati e preparati i componenti).
Al termine controllare che tutto sia attivo:

```powershell
docker compose ps
```

I tre servizi `db`, `backend` e `frontend` devono risultare `running` / `healthy`.

### Passo 4 - Aprire il programma

Aprire il browser (Chrome, Edge, Firefox) all'indirizzo:

- Sito pubblico: **<http://localhost:8080>**
- Gestionale: **<http://localhost:8080/administrator>**

(se avete cambiato `APP_PORT`, sostituite `8080` con il numero scelto).

---

## 4. Accesso dagli altri PC della rete

Da altri computer, tablet o telefoni collegati alla **stessa rete** (stesso Wi-Fi / router):

1. Sul PC dove gira il programma, in PowerShell scrivere:
   ```powershell
   ipconfig
   ```
   e annotare l'**Indirizzo IPv4** della scheda di rete in uso (es. `192.168.1.50`).
2. Dagli altri dispositivi aprire il browser su `http://192.168.1.50:8080/administrator`.

Consigli:

- Conviene assegnare al PC un **indirizzo IP fisso** (dal router o dalle impostazioni di rete
  di Windows), così l'indirizzo non cambia nel tempo.
- La rete di Windows deve essere impostata come **"Privata"**
  (Impostazioni > Rete e Internet > proprietà della rete).
- Se dagli altri PC la pagina non si apre, potrebbe bloccarla il **Firewall di Windows**.
  Aprire PowerShell **come amministratore** e consentire la porta:
  ```powershell
  New-NetFirewallRule -DisplayName "Gestionale Officina" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow -Profile Private
  ```

---

## 5. Primo accesso

1. Aprire `/administrator` e accedere con `ADMIN_USERNAME` e `ADMIN_PASSWORD` scritti nel file `.env`.
2. Andare in **Impostazioni** e:
   - **cambiare subito la password** (la nuova password vale da quel momento; quella nel file
     `.env` serve solo per creare l'amministratore al primo avvio). Servono almeno
     **12 caratteri**; cambiando password tutte le altre sessioni aperte vengono chiuse;
   - inserire i dati dell'officina (nome, indirizzo, telefono, partita IVA) che compariranno
     sui PDF;
   - verificare **aliquota IVA** e **tariffa oraria** predefinita;
   - aggiungere eventuali categorie di lavorazione personalizzate.

La sessione scade automaticamente dopo 8 ore (valore `ACCESS_TOKEN_EXPIRE_MINUTES`):
a quel punto viene richiesto di nuovo l'accesso.

---

## 6. Uso quotidiano

Un flusso di lavoro tipico:

1. **Cliente nuovo** → *Clienti > Nuovo cliente*, poi aggiungere il suo veicolo
   (*Veicoli > Nuovo veicolo* oppure dalla scheda del cliente).
2. **Prenotazione** → *Appuntamenti*: scegliere giorno e ora nel calendario. Se l'orario si
   sovrappone a un altro appuntamento il programma avvisa e chiede conferma.
3. **Preventivo** (se richiesto) → *Preventivi > Nuovo*: aggiungere manodopera, ricambi e altri
   costi; i totali e l'IVA sono calcolati in automatico. Stampare il PDF o inviarlo al cliente.
   Quando il cliente accetta, impostare lo stato **Approvato** e premere **Converti in intervento**.
4. **Arrivo del veicolo** → *Interventi > Nuovo* (o dal preventivo approvato): registrare
   chilometri, richiesta del cliente, diagnosi. Aggiungere le lavorazioni (con ore e tariffa),
   i ricambi usati e gli altri costi. Aggiornare lo stato: *Aperto → In lavorazione →
   In attesa ricambi / In attesa autorizzazione cliente → Completato → Consegnato*.
5. **Consegna e pagamento** → impostare lo stato *Consegnato* e la **data di pagamento**:
   l'importo entra negli **incassi del mese**. Stampare il riepilogo PDF dell'intervento.
   Alla creazione e al pagamento viene proposto il **promemoria della prossima manutenzione**:
   tra 1, 2 o 4 anni, a una data scelta dal calendario oppure dopo un certo numero di km.
   Al pagamento viene aggiornato lo stesso promemoria, senza duplicati.
6. **Manutenzioni future** → *Promemoria*: programmare il prossimo tagliando, la revisione,
   ecc. per data e/o chilometri. Le scadenze compaiono in Dashboard; quando la manutenzione
   viene eseguita, segnarla come completata e il programma propone la successiva.
7. **Cambio gomme stagionale** → *Gomme > Cambio gomme* (o dalla scheda del veicolo): scegliere
   il veicolo, indicare cosa fare con le gomme smontate (**tenerle in deposito** con la posizione,
   es. "Scaffale A3", **riconsegnarle** al cliente o **smaltirle**) e quali montare: quelle già in
   deposito oppure gomme nuove (stagione estive/invernali, marca, codice/misura, DOT, cerchi).
   La scheda *In deposito* mostra quante gomme estive e invernali sono custodite e di chi sono;
   il pulsante **Contatta** prepara il messaggio WhatsApp/email per invitare il cliente al cambio.
   Per gomme già montate o portate solo in deposito usare *Registra gomme*.
8. **Fine mese** → *Report*: incassi, manodopera, ricambi; pulsante **CSV** per aprire i dati
   con Excel.

Le eliminazioni chiedono sempre conferma. Un cliente con veicoli, interventi o preventivi
non può essere eliminato, per non perdere lo storico; lo stesso vale per un veicolo che ha
gomme in deposito.

---

## 7. Notifiche ai clienti: email e WhatsApp

Dalle schede di promemoria, preventivi, interventi e appuntamenti è possibile inviare un
messaggio al cliente con il testo già pronto in italiano (modificabile prima dell'invio).
I promemoria sono comunque **sempre visibili dentro l'applicazione**, anche senza configurare
nulla.

### WhatsApp manuale - nessuna configurazione

Il pulsante **WhatsApp** apre WhatsApp Web o WhatsApp Desktop (link `wa.me`) con il numero del
cliente e il messaggio già scritto: basta premere **Invio**. Non serve alcun account aziendale né
servizio a pagamento; è sufficiente aver effettuato l'accesso a WhatsApp sul PC.
Ai numeri salvati senza prefisso internazionale viene aggiunto il prefisso
`DEFAULT_PHONE_PREFIX` (predefinito `39`, Italia).

### Promemoria automatici

Il programma può inviare **da solo** i promemoria di manutenzione, **7 giorni prima** della
scadenza: su **WhatsApp** se è configurato e il cliente ha dato il consenso, altrimenti via
**email** (anche quando WhatsApp rifiuta il messaggio). Per attivarli:

1. Configurare almeno un canale: *WhatsApp automatico* o *Email* (vedi sotto).
2. In *Impostazioni > Promemoria automatici* spuntare *Invia i promemoria di manutenzione*.
   Qui si cambiano anche i giorni di anticipo.
3. Nella scheda di ogni cliente spuntare il **consenso** WhatsApp e/o email, dopo averlo ottenuto.
   Senza consenso non parte nulla.

La colonna **Avviso al cliente** della pagina *Promemoria* mostra la data di invio e lo stato:

| Stato | Significato |
|---|---|
| **Programmato** | Partirà nella data indicata. |
| **Inviato** | Accettato da WhatsApp o dal provider email (la consegna non viene verificata). |
| **Invio non riuscito** | Sotto è indicato il motivo. Viene ritentato, fino a 3 volte se il messaggio è rifiutato. |
| **Esito incerto** | La connessione è caduta durante l'invio: non viene ripetuto, contattare il cliente a mano. |
| **Inviato manualmente** | Inviato con *Contatta*: sostituisce l'avviso automatico di quella scadenza. Per WhatsApp viene registrato all'apertura della chat. |
| **Bloccato** | Fermato con *Blocca invio*, oppure manca il consenso, un recapito o la configurazione. |
| **Da inviare di nuovo** | La scadenza è passata e dopo il primo avviso il veicolo non ha avuto interventi: parte un secondo e ultimo avviso, almeno 7 giorni dopo il primo. |

### WhatsApp automatico - facoltativo

Oltre ai promemoria di manutenzione, su WhatsApp può partire l'avviso del cambio gomme
(10 ottobre a chi ha le estive montate, 10 aprile a chi ha le invernali).
Le date si cambiano in *Impostazioni > Promemoria automatici*.

L'app WhatsApp Business da sola non permette l'invio automatico: serve **WhatsApp Cloud API**
di Meta. Ogni messaggio ha un costo stabilito da Meta.

1. Collegare il numero a WhatsApp Cloud API da <https://business.facebook.com>. Per continuare a
   usare **anche l'app** sullo stesso numero serve la modalità *Coexistence*, di solito attivata
   tramite un fornitore: **non** scollegare o cancellare il numero dall'app prima di aver verificato.
   Se il fornitore usa un indirizzo API proprio, l'invio da questo programma non funziona: serve
   l'accesso diretto a `graph.facebook.com`.
2. In *WhatsApp Manager > Modelli di messaggio* creare due modelli in **italiano**, categoria
   *Utilità* (Meta può riclassificarli come *Marketing*), con esattamente questi segnaposto:

   **`promemoria_manutenzione`**
   ```text
   Gentile {{1}}, le ricordiamo che per il veicolo {{2}} targato {{3}} è prevista la manutenzione "{{4}}" {{5}}. Per fissare un appuntamento contatti {{6}}. Se non desidera più ricevere questi promemoria, ci avvisi rispondendo STOP.
   ```
   (1 cliente, 2 veicolo, 3 targa, 4 manutenzione, 5 scadenza, 6 nome e telefono dell'officina)

   **`cambio_gomme`**
   ```text
   Gentile {{1}}, è il momento del cambio stagionale: {{2}} per il veicolo {{3}} targato {{4}}. Per fissare un appuntamento contatti {{5}}. Se non desidera più ricevere questi promemoria, ci avvisi rispondendo STOP.
   ```
   (1 cliente, 2 gomme da montare, 3 veicolo, 4 targa, 5 nome e telefono dell'officina)
3. Creare un token **permanente** (utente di sistema) con permesso `whatsapp_business_messaging`
   e copiarlo nel file `.env` insieme all'ID del numero (non è il numero di telefono):
   ```ini
   WHATSAPP_TOKEN=<token>
   WHATSAPP_PHONE_NUMBER_ID=<ID del numero>
   ```
4. Applicare con `docker compose up -d`, poi in *Impostazioni* premere **Invia prova** e attivare
   gli invii desiderati.
5. Nella scheda di ogni cliente spuntare il **consenso WhatsApp**, dopo averlo ottenuto. Senza
   consenso non parte nulla. Se un cliente risponde STOP, togliere la spunta a mano.

Come funziona:

- I messaggi partono tra le 9 e le 19, **solo con il programma acceso**. Se il PC era spento
  partono alla riaccensione: entro 14 giorni per le gomme, fino a 30 giorni dopo la scadenza per
  le manutenzioni.
- Per le manutenzioni a km conta l'ultimo chilometraggio registrato (avviso da 1.000 km prima).
- Se il veicolo ha un intervento aperto, il promemoria di manutenzione è rimandato.
- Per il cambio gomme sono avvisati solo i veicoli con le gomme montate registrate in *Gomme*.
- Lo stesso avviso non parte mai due volte. Un messaggio rifiutato viene ritentato fino a 3 volte; se
  l'esito è incerto non viene ripetuto: contattare il cliente a mano.
- *Ultimi messaggi* mostra gli invii. «Inviato» significa accettato da WhatsApp, non consegnato.

### Email - facoltativa

Per inviare email (con il PDF di preventivo o intervento allegato) compilare nel file `.env`
la sezione SMTP. Esempio con **Gmail**:

1. Attivare la *Verifica in due passaggi* sull'account Google.
2. Creare una **Password per le app**: <https://myaccount.google.com/apppasswords>
   (si ottiene un codice di 16 lettere).
3. Nel file `.env`:
   ```ini
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_SECURITY=starttls
   SMTP_USERNAME=officina.rossi@gmail.com
   SMTP_PASSWORD=abcdefghijklmnop
   SMTP_FROM="Officina Rossi <officina.rossi@gmail.com>"
   ```
4. Applicare la modifica:
   ```powershell
   docker compose up -d
   ```

5. Verificare l'invio con *Promemoria > Prova ora*: spedisce un promemoria di esempio
   all'indirizzo indicato, mai ai clienti.

Per un altro provider (Aruba, Libero, la casella del proprio dominio...) usare i dati SMTP
forniti dal provider; per la porta 465 impostare `SMTP_SECURITY=ssl`.
Se `SMTP_HOST` è vuoto, il pulsante email resta disattivato.

---

## 8. Backup dei dati

**Fate backup regolari.** Il backup salva tutto il database in un unico file nella cartella
`backups` del programma, con nome tipo `officina_20250131_190000.dump`.
Lo script **non cancella mai** i backup precedenti.

### Backup manuale

Con l'applicazione avviata, da PowerShell nella cartella del programma:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\backup.ps1
```

(su Linux/macOS: `./scripts/backup.sh`)

### Backup automatico ogni sera (Utilità di pianificazione di Windows)

Questo comando crea un'attività che esegue il backup ogni giorno alle 19:00
(sostituire `C:\Officina` con la cartella reale del programma):

```powershell
schtasks /Create /TN "Backup Gestionale Officina" /SC DAILY /ST 19:00 /TR "powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\Officina\scripts\backup.ps1"
```

- L'attività funziona quando l'utente ha effettuato l'accesso a Windows e Docker Desktop è avviato.
- Per provarla subito: `schtasks /Run /TN "Backup Gestionale Officina"`
- Per eliminarla: `schtasks /Delete /TN "Backup Gestionale Officina"`
- Se il percorso contiene spazi, usare: `/TR "powershell.exe -NoProfile -ExecutionPolicy Bypass -File \"C:\Mia Officina\scripts\backup.ps1\""`

### Copia su disco esterno

Un backup sullo stesso PC non protegge da guasti o furti. **Almeno una volta alla settimana**
copiare la cartella `backups` su un disco esterno o una chiavetta USB, ad esempio:

```powershell
robocopy C:\Officina\backups E:\BackupOfficina *.dump
```

(`E:` è la lettera del disco esterno). Insieme ai backup conservare una copia del file `.env`.

Poiché i backup non vengono mai cancellati automaticamente, ogni tanto è possibile spostare
quelli più vecchi sul disco esterno per liberare spazio.

---

## 9. Ripristino di un backup

> **Attenzione:** il ripristino **sostituisce** tutti i dati attuali con quelli del backup.

1. Vedere i backup disponibili:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\restore.ps1
   ```
2. Ripristinare quello scelto:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\restore.ps1 .\backups\officina_20250131_190000.dump
   ```
3. Scrivere `RIPRISTINA` quando richiesto.

Lo script, in ordine: crea un **backup di sicurezza** dello stato attuale, ferma il backend,
ripristina il database, riavvia il backend. Se qualcosa va storto, il backup di sicurezza
appena creato è nella cartella `backups`.

Per saltare la conferma (uso esperto): aggiungere `-Force` (su Linux/macOS:
`./scripts/restore.sh <file> --yes`).

**Ripristino su un PC nuovo:** installare il programma come al punto 3 (con un file `.env`
che abbia le stesse impostazioni `POSTGRES_USER` / `POSTGRES_DB`), avviarlo, copiare il file
`.dump` nella cartella `backups` ed eseguire il ripristino.

---

## 10. Avvio, arresto, aggiornamento e log

Tutti i comandi vanno eseguiti nella cartella del programma.

| Operazione | Comando |
|---|---|
| Avviare | `docker compose up -d` |
| Fermare (i dati restano) | `docker compose stop` oppure `docker compose down` |
| Riavviare | `docker compose restart` |
| Stato dei servizi | `docker compose ps` |
| Log del backend (Ctrl+C per uscire) | `docker compose logs -f backend` |
| Log di tutti i servizi | `docker compose logs -f` |

I servizi ripartono automaticamente dopo un riavvio del PC (se Docker Desktop si avvia
all'accesso a Windows).

### Aggiornare il programma

1. Fare un backup (`.\scripts\backup.ps1`).
2. Sostituire i file del programma con la nuova versione **mantenendo** il file `.env` e la
   cartella `backups`.
3. Ricostruire e riavviare:
   ```powershell
   docker compose up -d --build
   ```
   Gli aggiornamenti del database (migrazioni) vengono applicati automaticamente all'avvio.

---

## 11. Dove sono salvati i dati

I dati sono salvati in un **volume Docker** chiamato `postgres_data`, separato dai container.
Fermare, riavviare, aggiornare o ricostruire l'applicazione **non** cancella i dati.

> **ATTENZIONE: il comando `docker compose down -v` (con `-v`) CANCELLA DEFINITIVAMENTE il
> database.** Non usatelo mai, a meno di voler davvero ripartire da zero dopo aver fatto un
> backup. Lo stesso vale per "Delete" sui volumi in Docker Desktop o per
> `docker volume prune`.

---

## 12. Sicurezza

### Protezioni già attive

- **Area riservata separata**: il gestionale è solo sotto `/administrator`; il suo codice non viene
  nemmeno scaricato da chi visita il sito pubblico. L'area riservata e le API non sono indicizzate
  dai motori di ricerca (`X-Robots-Tag: noindex`).
- **Tutte le API (tranne login e stato) richiedono il login.** La protezione vera è sul server:
  conoscere l'indirizzo `/administrator` non basta per vedere alcun dato.
- **Password** salvate solo come hash Argon2, mai in chiaro. Minimo 12 caratteri.
- **Cambio password = chiusura di tutte le altre sessioni** (anche su altri dispositivi).
- **Blocco dei tentativi**: dopo 5 errori per lo stesso utente e IP, oppure 20 errori totali dallo
  stesso IP, l'accesso è bloccato per 15 minuti (`LOGIN_MAX_ATTEMPTS`,
  `LOGIN_MAX_ATTEMPTS_PER_IP`, `LOGIN_WINDOW_MINUTES`). In più nginx limita il login a pochi
  tentativi al minuto per IP e limita il traffico generale.
- **IP reale del visitatore** letto dall'header `CF-Connecting-IP` di Cloudflare solo per le
  connessioni provenienti da reti private (cloudflared): da Internet non è falsificabile.
- **Header di sicurezza**: Content-Security-Policy restrittiva (solo script e stili locali),
  `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`,
  `Cross-Origin-Opener-Policy`, HSTS quando la pagina è servita in HTTPS.
- **Nessuna risorsa esterna e nessun cookie** sul sito pubblico: font inclusi nel sito; la mappa
  Google viene caricata solo se il visitatore preme "Mostra la mappa".
- **Documentazione API (`/api/docs`) disattivata** (`ENABLE_API_DOCS=false`).
- File nascosti (`.env`, `.git`...) e file di backup non vengono mai serviti.
- Database e backend non sono raggiungibili dalla rete: è esposta solo la porta web.
- La sessione scade automaticamente (predefinito 8 ore, `ACCESS_TOKEN_EXPIRE_MINUTES`).

### Pubblicare il sito su Internet con Cloudflare Tunnel

Cloudflare Tunnel pubblica il sito **senza aprire porte sul router**: è cloudflared che si
collega a Cloudflare, e il traffico arriva già in HTTPS.

1. Su <https://one.dash.cloudflare.com> > **Networks > Tunnels** creare un tunnel di tipo
   *Cloudflared* e copiare il **token**.
2. Nella scheda **Public Hostname** del tunnel aggiungere il dominio (es. `www.autofficinaviola.it`)
   con servizio **HTTP** e URL **`frontend:80`**.
3. Nel file `.env` aggiungere:
   ```
   COMPOSE_PROFILES=tunnel
   CLOUDFLARE_TUNNEL_TOKEN=<token copiato>
   APP_BIND=127.0.0.1
   ```
   `APP_BIND=127.0.0.1` è facoltativo: rende il sito raggiungibile solo tramite il tunnel e da
   questo PC (non dagli altri dispositivi della rete locale).
4. Riavviare: `docker compose up -d --build`.

**Fortemente consigliato - proteggere `/administrator` con Cloudflare Access** (gratuito fino a
50 utenti). Così chi non è autorizzato non vede nemmeno la pagina di login:

1. Zero Trust > **Access > Applications > Add an application > Self-hosted**.
2. Dominio: quello del sito; **Path: `administrator`**. Aggiungere una seconda voce di percorso
   con lo stesso dominio e **Path: `api`**.
3. Policy **Allow** con *Include > Emails* = gli indirizzi email del titolare e dei collaboratori.
4. All'accesso Cloudflare invierà un codice via email; dopo si vede il normale login del gestionale.

Altre impostazioni consigliate nel pannello Cloudflare del dominio: **SSL/TLS > Edge Certificates >
Always Use HTTPS** attivo; **Security > WAF**: regola di *rate limiting* su `/api/auth/login`;
**Security > Bots > Bot Fight Mode** attivo.

### Buone abitudini

- Cambiare **tutte** le password di esempio del file `.env` prima del primo avvio, usare una
  `SECRET_KEY` casuale e cambiare la password dell'amministratore al primo accesso.
- Usare password lunghe e diverse per ogni utente (un gestore di password aiuta).
- Il file `.env` e i backup contengono dati riservati dei clienti: custodirli con cura.
- Aggiornare periodicamente le immagini Docker: `docker compose pull && docker compose up -d --build`.
- Bloccare il PC (Win+L) quando ci si allontana e usare un account Windows con password.

### Modificare i contenuti del sito pubblico

Indirizzo, telefono, email, orari, link social e testi sono in
`frontend/src/landing/business.ts` e `frontend/src/landing/LandingPage.tsx`; il logo è in
`frontend/public/landing/`. Le informazioni per Google (dati strutturati) sono in
`frontend/index.html`. Dopo una modifica: `docker compose up -d --build`.

---

## 13. Risoluzione dei problemi

**"port is already allocated" / la porta 8080 è occupata**
Un altro programma usa la porta. Nel file `.env` cambiare ad esempio `APP_PORT=8090`, poi
`docker compose up -d` e aprire `http://localhost:8090`.

**Il backend risulta `unhealthy` o la pagina mostra errori di connessione**
Guardare i log: `docker compose logs --tail 100 backend`. Cause frequenti:
- `SECRET_KEY` più corta di 32 caratteri;
- `POSTGRES_PASSWORD` cambiata **dopo** il primo avvio: il database conserva la password
  iniziale. Rimettere nel `.env` la password originale.
- caratteri speciali (`@ : / ? # %`) nella password del database: usare solo lettere e numeri
  (solo al primo avvio; dopo vale il punto precedente).

**"Impostare ... nel file .env"**
Manca il file `.env` o una delle variabili obbligatorie: vedere il passo 2 dell'installazione.

**Docker non risponde / "cannot connect to the Docker daemon"**
Avviare Docker Desktop e attendere che sia pronto ("Engine running").

**Password dell'amministratore dimenticata**
1. Nel file `.env` scrivere una nuova password in `ADMIN_PASSWORD`.
2. Eseguire:
   ```powershell
   docker compose up -d
   docker compose exec backend python -m app.reset_admin_password
   ```
3. Accedere con la nuova password e, se si vuole, cambiarla da *Impostazioni*.

**Gli altri PC non raggiungono il programma**
Vedere il punto 4 (indirizzo IP, rete "Privata", firewall).

**Le email non partono**
Verificare i dati SMTP nel `.env` (per Gmail serve la *password per le app*, non la password
normale), applicare con `docker compose up -d` e controllare `docker compose logs backend`.

---

## 14. Sezione tecnica

### Architettura

| Servizio | Tecnologia | Note |
|---|---|---|
| `db` | PostgreSQL 16 (alpine) | Volume persistente `postgres_data`, non esposto in rete. |
| `backend` | Python 3.12, FastAPI, SQLAlchemy 2.0, Pydantic, Alembic | API REST su `/api` (porta interna 8000, non esposta). All'avvio esegue `alembic upgrade head`, poi `python -m app.initial_data` (amministratore e impostazioni predefinite), poi uvicorn. Autenticazione JWT, password con hash. |
| `frontend` | React, TypeScript, Vite, Tailwind CSS, servito da nginx | Unica porta pubblicata (`APP_PORT` → 80). nginx inoltra `/api/` al backend, quindi browser e API condividono la stessa origine. |

Ordine di avvio garantito dagli healthcheck: `db` (pg_isready) → `backend` (`/api/health`) →
`frontend`. Tutti i servizi hanno `restart: unless-stopped` e log limitati (3 file da 10 MB).

Il contratto delle API è documentato in [docs/API.md](docs/API.md).

### Variabili d'ambiente

Tutte le variabili sono descritte in [.env.example](.env.example). Al container del database
vengono passate solo le variabili `POSTGRES_*`; al backend solo quelle che gli servono
(`DATABASE_URL` è composta da docker-compose). Nessun segreto arriva al frontend.

### Modalità sviluppo

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

- backend con ricaricamento automatico (`uvicorn --reload`), codice montato da `./backend`,
  dipendenze di test installate (`INSTALL_DEV=true`); API su `http://127.0.0.1:8000`
  (documentazione interattiva su `/docs` se abilitata dal backend);
- frontend con server di sviluppo Vite su `http://localhost:5173` (codice montato da
  `./frontend`, `VITE_API_TARGET=http://backend:8000`);
- PostgreSQL raggiungibile da questo PC su `127.0.0.1:5432`.

Richiede Docker Compose 2.24 o successivo.

### Test

Test automatici del backend (pytest, usano SQLite in memoria, non serve il database):

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm backend pytest
```

Verifica della compilazione del frontend (richiede Node.js 22):

```powershell
cd frontend; npm install; npm run build
```

### Elenco marche e modelli

I suggerimenti di *Marca* e *Modello* nella scheda del veicolo vengono dal database offline
[@meterapp/vehicle-db](https://github.com/MeterApp/vehicle-db), ridotto alle auto e ai furgoni
diffusi in Europa. L'elenco è nel file `frontend/src/data/vehicleCatalog.json` e non richiede
connessione a internet. Dopo un aggiornamento del pacchetto si rigenera con:

```powershell
cd frontend; npm run gen:vehicles
```

Vehicle data from @meterapp/vehicle-db, © MeterApp and contributors,
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (dati filtrati e normalizzati), which
includes data from the sources listed in its
[DATA-LICENSE.md](https://github.com/MeterApp/vehicle-db/blob/main/DATA-LICENSE.md), each under
its own terms.

### Struttura del progetto

```
.
├── backend/                 API FastAPI
│   ├── app/
│   │   ├── api/             rotte REST
│   │   ├── core/            configurazione, sicurezza, database
│   │   ├── models/          modelli SQLAlchemy
│   │   ├── schemas/         schemi Pydantic
│   │   ├── services/        logica (calcolo costi, PDF, email, ...)
│   │   └── main.py
│   ├── migrations/          migrazioni Alembic
│   ├── tests/               test pytest
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/                interfaccia React + TypeScript
│   ├── src/
│   │   ├── main.tsx         sceglie sito pubblico o gestionale in base al percorso
│   │   ├── landing/         sito pubblico (/)
│   │   ├── AdminRoot.tsx    gestionale (/administrator), caricato solo quando serve
│   │   └── components, pages, services, hooks, types
│   ├── public/landing/      logo dell'officina
│   ├── nginx/               configurazione nginx: header di sicurezza, limiti, proxy API
│   ├── package.json
│   └── Dockerfile
├── docs/API.md              contratto delle API
├── scripts/
│   ├── backup.ps1 / backup.sh
│   └── restore.ps1 / restore.sh
├── backups/                 file di backup (esclusi da Git)
├── docker-compose.yml       configurazione di produzione
├── docker-compose.dev.yml   override per lo sviluppo
├── .env.example             esempio di configurazione
└── README.md
```

### Backup: dettagli tecnici

`backup.ps1` esegue `pg_dump -Fc` dentro il container `db` su un file temporaneo in `/tmp`,
lo copia con `docker compose cp` in `./backups/` e rimuove il file temporaneo (si evita il
reindirizzamento dell'output binario, che in Windows PowerShell 5.1 corromperebbe il file).
`restore.ps1` crea un backup di sicurezza, ferma il backend, esegue
`pg_restore --clean --if-exists --no-owner` e riavvia il backend. Gli script possono essere
lanciati da qualunque cartella e leggono `POSTGRES_USER` / `POSTGRES_DB` dal file `.env`
(predefinito `officina`).

---

## 15. Licenza

Distribuito con licenza **MIT**: è possibile usare, copiare, modificare e distribuire il
software liberamente, anche per scopi commerciali, mantenendo l'avviso di copyright.
Il testo completo è nel file [LICENSE](LICENSE).

Le segnalazioni di sicurezza vanno inviate in privato: vedi [SECURITY.md](.github/SECURITY.md).
