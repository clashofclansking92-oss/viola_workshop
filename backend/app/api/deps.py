import hmac
from typing import Annotated, TypeVar

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.database import Base, get_db
from app.core.security import decode_access_token, password_fingerprint
from app.models import User, WorkshopSettings

DbSession = Annotated[Session, Depends(get_db)]

_bearer = HTTPBearer(auto_error=False)


def get_current_user(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Sessione scaduta o non valida. Accedi di nuovo.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None:
        raise unauthorized
    decoded = decode_access_token(credentials.credentials)
    if decoded is None:
        raise unauthorized
    username, fingerprint = decoded
    user = db.query(User).filter(User.username == username).one_or_none()
    if user is None or not user.is_active:
        raise unauthorized
    # Password cambiata dopo l'emissione del token: sessione non più valida.
    if not hmac.compare_digest(fingerprint, password_fingerprint(user.password_hash)):
        raise unauthorized
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]

M = TypeVar("M", bound=Base)


def get_or_404(db: Session, model: type[M], obj_id: int, message: str) -> M:
    obj = db.get(model, obj_id)
    if obj is None:
        raise HTTPException(status_code=404, detail=message)
    return obj


def get_workshop_settings(db: Session) -> WorkshopSettings:
    settings = db.get(WorkshopSettings, 1)
    if settings is None:
        settings = WorkshopSettings(id=1)
        db.add(settings)
        db.flush()
    return settings


def conflict(message: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=message)


def bad_request(message: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=message)
