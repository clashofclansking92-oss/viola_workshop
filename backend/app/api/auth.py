from fastapi import APIRouter, HTTPException, Request, status

from app.api.deps import CurrentUser, DbSession
from app.core.security import (
    create_access_token,
    hash_password,
    ip_login_limiter,
    login_limiter,
    verify_password,
)
from app.models import User
from app.schemas.auth import LoginIn, PasswordChangeIn, TokenOut, UserOut

router = APIRouter(prefix="/auth", tags=["autenticazione"])

# Hash fittizio: verifica eseguita anche per utenti inesistenti, per tempi di risposta uniformi.
_DUMMY_HASH = hash_password("password-fittizia-per-tempi-costanti")


@router.post("/login", response_model=TokenOut)
def login(data: LoginIn, request: Request, db: DbSession) -> TokenOut:
    client_ip = request.client.host if request.client else "sconosciuto"
    key = f"{client_ip}:{data.username.lower()}"
    if login_limiter.is_blocked(key) or ip_login_limiter.is_blocked(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Troppi tentativi di accesso falliti. Riprova tra qualche minuto.",
        )

    user = db.query(User).filter(User.username == data.username).one_or_none()
    valid = verify_password(data.password, user.password_hash if user else _DUMMY_HASH)
    if not user or not valid or not user.is_active:
        login_limiter.register_failure(key)
        ip_login_limiter.register_failure(client_ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Nome utente o password non corretti."
        )

    login_limiter.reset(key)
    token, expires_at = create_access_token(user.username, user.password_hash)
    return TokenOut(access_token=token, expires_at=expires_at)


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> UserOut:
    return UserOut(id=user.id, username=user.username, full_name=user.full_name)


@router.post("/change-password", response_model=TokenOut)
def change_password(data: PasswordChangeIn, user: CurrentUser, db: DbSession) -> TokenOut:
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="La password attuale non è corretta.")
    if data.new_password.strip().lower() == user.username.lower():
        raise HTTPException(status_code=400, detail="La password non può essere uguale al nome utente.")
    user.password_hash = hash_password(data.new_password)
    db.commit()
    # Le altre sessioni aperte vengono invalidate: si restituisce un nuovo token per questa.
    token, expires_at = create_access_token(user.username, user.password_hash)
    return TokenOut(access_token=token, expires_at=expires_at)
