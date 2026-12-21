"""Numerazione progressiva annuale per interventi (OL-AAAA-NNNN) e preventivi (PR-AAAA-NNNN)."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session


def next_number(db: Session, model, prefix: str, year: int) -> str:
    base = f"{prefix}-{year}-"
    last = db.scalar(select(func.max(model.number)).where(model.number.like(f"{base}%")))
    seq = int(last.rsplit("-", 1)[1]) + 1 if last else 1
    return f"{base}{seq:04d}"
