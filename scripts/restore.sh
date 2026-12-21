#!/usr/bin/env sh
# Ripristina il database del Gestionale Officina da un file di backup.
# ATTENZIONE: i dati attuali vengono sostituiti. Prima viene creato un backup di sicurezza.
# Nessun backup viene mai cancellato.
# Uso: ./scripts/restore.sh <file-di-backup> [--yes]
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(dirname -- "$SCRIPT_DIR")

FILE=""
FORCE=0
for arg in "$@"; do
    case "$arg" in
        --yes|-y|--force) FORCE=1 ;;
        *) FILE="$arg" ;;
    esac
done

if [ -z "$FILE" ]; then
    echo "Uso: ./scripts/restore.sh <file-di-backup> [--yes]"
    echo
    if ls "$REPO_ROOT"/backups/*.dump >/dev/null 2>&1; then
        echo "Backup disponibili (dal piu' recente):"
        ls -1t "$REPO_ROOT"/backups/*.dump | while read -r f; do
            echo "  backups/$(basename "$f")  ($(du -k "$f" | cut -f1) KB)"
        done
    else
        echo "Nessun backup trovato in $REPO_ROOT/backups"
    fi
    exit 1
fi

# Percorso relativo alla cartella da cui si lancia lo script
if [ ! -f "$FILE" ]; then
    echo "ERRORE: file di backup non trovato: $FILE" >&2
    exit 1
fi
DUMP_PATH=$(CDPATH= cd -- "$(dirname -- "$FILE")" && pwd)/$(basename -- "$FILE")
if [ ! -s "$DUMP_PATH" ]; then
    echo "ERRORE: il file di backup e' vuoto: $DUMP_PATH" >&2
    exit 1
fi

cd "$REPO_ROOT"

read_env() {
    value=""
    if [ -f .env ]; then
        value=$(grep -E "^[[:space:]]*$1[[:space:]]*=" .env | tail -n 1 | cut -d= -f2- | tr -d '\r' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//") || true
    fi
    if [ -z "$value" ]; then value="$2"; fi
    printf '%s' "$value"
}
DB_USER=$(read_env POSTGRES_USER officina)
DB_NAME=$(read_env POSTGRES_DB officina)

echo
echo "ATTENZIONE: tutti i dati attuali del database '$DB_NAME' verranno SOSTITUITI"
echo "con quelli del backup: $DUMP_PATH"
echo "Prima verra' creato un backup di sicurezza dello stato attuale."
echo
if [ "$FORCE" -ne 1 ]; then
    printf "Per continuare scrivere RIPRISTINA e premere Invio: "
    read -r ANSWER || ANSWER=""
    if [ "$ANSWER" != "RIPRISTINA" ]; then
        echo "Ripristino annullato. Nessuna modifica effettuata."
        exit 1
    fi
fi

echo
echo "1/4 Backup di sicurezza dello stato attuale..."
if ! sh "$SCRIPT_DIR/backup.sh"; then
    echo "ERRORE: backup di sicurezza non riuscito. Ripristino interrotto, nessuna modifica effettuata." >&2
    exit 1
fi

echo "2/4 Arresto del backend..."
if ! docker compose stop backend; then
    echo "ERRORE: impossibile arrestare il backend. Ripristino interrotto." >&2
    exit 1
fi

TMP_IN_CONTAINER=/tmp/officina_restore.dump
RESTORE_OK=0
echo "3/4 Ripristino del database in corso..."
if docker compose cp "$DUMP_PATH" "db:$TMP_IN_CONTAINER"; then
    if docker compose exec -T db pg_restore --clean --if-exists --no-owner -U "$DB_USER" -d "$DB_NAME" "$TMP_IN_CONTAINER"; then
        RESTORE_OK=1
    else
        echo "ATTENZIONE: pg_restore ha segnalato degli errori (vedi messaggi sopra)." >&2
    fi
    docker compose exec -T db rm -f "$TMP_IN_CONTAINER" >/dev/null 2>&1 || true
else
    echo "ERRORE: impossibile copiare il backup nel container del database." >&2
fi

echo "4/4 Riavvio del backend..."
docker compose start backend || true

if [ "$RESTORE_OK" -eq 1 ]; then
    echo "Ripristino completato con successo."
    exit 0
fi
echo "Il ripristino potrebbe essere incompleto. Il backup di sicurezza si trova nella cartella 'backups'." >&2
exit 1
