"""Inizializzazione dati all'avvio: amministratore, impostazioni e categorie predefinite.

Eseguito ad ogni avvio del container dopo le migrazioni; è idempotente.
"""

import logging
import sys

from sqlalchemy import select

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import TaskCategory, User, WorkshopSettings
from app.models.enums import DEFAULT_TASK_CATEGORIES

logging.basicConfig(level=logging.INFO, format="%(message)s")
log = logging.getLogger("initial_data")


def main() -> int:
    settings = get_settings()
    with SessionLocal() as db:
        if db.scalar(select(User.id).where(User.username == settings.admin_username)) is None:
            if len(settings.admin_password) < 12 or settings.admin_password.startswith("cambia-questa"):
                log.error("ADMIN_PASSWORD mancante, di esempio o troppo corta (minimo 12 caratteri).")
                return 1
            db.add(
                User(
                    username=settings.admin_username,
                    password_hash=hash_password(settings.admin_password),
                    full_name=settings.admin_full_name,
                )
            )
            log.info("Creato l'utente amministratore '%s'.", settings.admin_username)

        if db.get(WorkshopSettings, 1) is None:
            db.add(WorkshopSettings(id=1))
            log.info("Create le impostazioni predefinite dell'officina.")

        if db.scalar(select(TaskCategory.id).limit(1)) is None:
            db.add_all(TaskCategory(name=name) for name in DEFAULT_TASK_CATEGORIES)
            log.info("Create le categorie di lavorazione predefinite.")

        db.commit()
    return 0


if __name__ == "__main__":
    sys.exit(main())
