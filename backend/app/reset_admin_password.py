"""Reimposta la password dell'amministratore con il valore di ADMIN_PASSWORD (file .env).

Uso: docker compose exec backend python -m app.reset_admin_password
"""

import sys

from sqlalchemy import select

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import User


def main() -> int:
    settings = get_settings()
    if len(settings.admin_password) < 8:
        print("ADMIN_PASSWORD mancante o troppo corta (minimo 8 caratteri).")
        return 1
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.username == settings.admin_username))
        if user is None:
            user = User(username=settings.admin_username, full_name=settings.admin_full_name, password_hash="")
            db.add(user)
        user.password_hash = hash_password(settings.admin_password)
        user.is_active = True
        db.commit()
    print(f"Password dell'utente '{settings.admin_username}' reimpostata.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
