#!/usr/bin/env sh
# Crea un backup del database del Gestionale Officina in ./backups/officina_AAAAMMGG_HHMMSS.dump
# I backup esistenti NON vengono mai cancellati o sovrascritti.
# Uso: ./scripts/backup.sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(dirname -- "$SCRIPT_DIR")
cd "$REPO_ROOT"

read_env() {
    # read_env NOME PREDEFINITO
    value=""
    if [ -f .env ]; then
        value=$(grep -E "^[[:space:]]*$1[[:space:]]*=" .env | tail -n 1 | cut -d= -f2- | tr -d '\r' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//") || true
    fi
    if [ -z "$value" ]; then value="$2"; fi
    printf '%s' "$value"
}

if [ ! -f .env ]; then
    echo "ATTENZIONE: file .env non trovato, uso i valori predefiniti (utente/database 'officina')."
fi
DB_USER=$(read_env POSTGRES_USER officina)
DB_NAME=$(read_env POSTGRES_DB officina)

mkdir -p backups
FILE_NAME="officina_$(date +%Y%m%d_%H%M%S).dump"
TARGET="backups/$FILE_NAME"
TMP_IN_CONTAINER="/tmp/$FILE_NAME"

if [ -e "$TARGET" ]; then
    echo "ERRORE: esiste gia' un backup con nome $FILE_NAME. Riprovare tra un secondo." >&2
    exit 1
fi

echo "Creazione backup del database '$DB_NAME' in corso..."
if ! docker compose exec -T db pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc -f "$TMP_IN_CONTAINER"; then
    echo "ERRORE: pg_dump non riuscito. Il container del database e' avviato? (docker compose ps)" >&2
    exit 1
fi

COPY_OK=1
docker compose cp "db:$TMP_IN_CONTAINER" "$TARGET" || COPY_OK=0
docker compose exec -T db rm -f "$TMP_IN_CONTAINER" >/dev/null 2>&1 || true
if [ "$COPY_OK" -ne 1 ]; then
    echo "ERRORE: impossibile copiare il backup dal container." >&2
    exit 1
fi

if [ ! -s "$TARGET" ]; then
    echo "ERRORE: il file di backup risulta vuoto o mancante: $REPO_ROOT/$TARGET" >&2
    exit 1
fi

echo "Backup completato: $REPO_ROOT/$TARGET ($(du -k "$TARGET" | cut -f1) KB)"
echo "Consiglio: copiare periodicamente la cartella 'backups' su un disco esterno."
