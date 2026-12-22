"""Hash delle password (Argon2), token JWT e limitazione dei tentativi di login."""

import hashlib
import hmac
import threading
import time
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.core.config import get_settings

_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def password_fingerprint(password_hash: str) -> str:
    """Impronta dell'hash della password inserita nel token.

    Quando la password cambia l'impronta cambia: tutte le sessioni aperte
    (anche su altri dispositivi) diventano non valide.
    """
    key = get_settings().secret_key.encode()
    return hmac.new(key, password_hash.encode(), hashlib.sha256).hexdigest()[:32]


def create_access_token(subject: str, password_hash: str) -> tuple[str, datetime]:
    settings = get_settings()
    now = datetime.now(UTC)
    expires_at = now + timedelta(minutes=settings.access_token_expire_minutes)
    token = jwt.encode(
        {"sub": subject, "exp": expires_at, "iat": now, "pwd": password_fingerprint(password_hash)},
        settings.secret_key,
        algorithm=settings.jwt_algorithm,
    )
    return token, expires_at


def decode_access_token(token: str) -> tuple[str, str] | None:
    """Restituisce (username, impronta password) se il token è valido."""
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.secret_key,
            algorithms=[settings.jwt_algorithm],
            options={"require": ["exp", "iat", "sub", "pwd"]},
        )
    except jwt.PyJWTError:
        return None
    sub, pwd = payload.get("sub"), payload.get("pwd")
    if not isinstance(sub, str) or not isinstance(pwd, str):
        return None
    return sub, pwd


class LoginRateLimiter:
    """Limita i tentativi di login falliti per chiave, in memoria."""

    def __init__(self, max_attempts: int, window_seconds: int):
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._failures: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> deque[float]:
        attempts = self._failures[key]
        while attempts and now - attempts[0] > self.window_seconds:
            attempts.popleft()
        return attempts

    def is_blocked(self, key: str) -> bool:
        with self._lock:
            return len(self._prune(key, time.monotonic())) >= self.max_attempts

    def register_failure(self, key: str) -> None:
        with self._lock:
            now = time.monotonic()
            self._prune(key, now).append(now)

    def reset(self, key: str) -> None:
        with self._lock:
            self._failures.pop(key, None)


_settings = get_settings()
# Per coppia IP + nome utente.
login_limiter = LoginRateLimiter(_settings.login_max_attempts, _settings.login_window_minutes * 60)
# Per solo IP: impedisce di provare molti nomi utente diversi dallo stesso indirizzo.
ip_login_limiter = LoginRateLimiter(_settings.login_max_attempts_per_ip, _settings.login_window_minutes * 60)
