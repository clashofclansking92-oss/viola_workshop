from fastapi import APIRouter, Response, status
from sqlalchemy import func, select

from app.api.deps import DbSession, conflict, get_or_404, get_workshop_settings
from app.core.config import get_settings
from app.models import TaskCategory
from app.schemas.settings import CategoryIn, CategoryOut, SettingsIn, SettingsOut

router = APIRouter(tags=["impostazioni"])


def _out(db: DbSession) -> SettingsOut:
    out = SettingsOut.model_validate(get_workshop_settings(db))
    out.email_enabled = get_settings().email_enabled
    return out


@router.get("/settings", response_model=SettingsOut)
def read_settings(db: DbSession) -> SettingsOut:
    out = _out(db)
    db.commit()  # salva la riga predefinita se appena creata
    return out


@router.put("/settings", response_model=SettingsOut)
def update_settings(data: SettingsIn, db: DbSession) -> SettingsOut:
    settings = get_workshop_settings(db)
    for key, value in data.model_dump().items():
        setattr(settings, key, value)
    db.commit()
    return _out(db)


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: DbSession) -> list[TaskCategory]:
    return list(db.scalars(select(TaskCategory).order_by(TaskCategory.name)))


@router.post("/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(data: CategoryIn, db: DbSession) -> TaskCategory:
    exists = db.scalar(
        select(TaskCategory.id).where(func.lower(TaskCategory.name) == data.name.lower())
    )
    if exists:
        raise conflict(f"La categoria «{data.name}» esiste già.")
    category = TaskCategory(name=data.name)
    db.add(category)
    db.commit()
    return category


@router.delete("/categories/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(category_id: int, db: DbSession) -> Response:
    # Le lavorazioni conservano il nome della categoria come testo: eliminarla è sicuro.
    db.delete(get_or_404(db, TaskCategory, category_id, "Categoria non trovata."))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
