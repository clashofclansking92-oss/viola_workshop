import datetime as dt

from sqlalchemy import func, select

from app.models import Customer, TireChange, TireSet
from app.seed_demo import seed


def test_seed_demo_runs_and_creates_tires(db_session):
    with db_session() as db:
        seed(db)
        db.commit()
        assert db.scalar(select(func.count(Customer.id))) >= 8

        stored = db.scalars(select(TireSet).where(TireSet.status == "in_deposito")).all()
        mounted = db.scalars(select(TireSet).where(TireSet.status == "montato")).all()
        assert len(stored) == 6
        # Un solo treno montato per veicolo.
        assert len({t.vehicle_id for t in mounted}) == len(mounted)

        # Per chi fa il cambio stagionale: montate quelle della stagione, in deposito le altre.
        month = dt.date.today().month
        current = "invernali" if month >= 11 or month <= 4 else "estive"
        stored_vehicles = {t.vehicle_id for t in stored}
        assert all(t.season == current for t in mounted if t.vehicle_id in stored_vehicles)
        assert all(t.season != current and t.storage_location for t in stored)

        assert db.scalar(select(func.count(TireChange.id))) == 12
