"""Calcolo dei totali di interventi e preventivi. Solo aritmetica Decimal."""

from collections.abc import Iterable
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

CENT = Decimal("0.01")


def money(value: Decimal | int | str) -> Decimal:
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


def line_total(quantity: Decimal, unit_price: Decimal) -> Decimal:
    return money(Decimal(quantity) * Decimal(unit_price))


@dataclass(frozen=True)
class Totals:
    labor: Decimal
    parts: Decimal
    other: Decimal
    subtotal: Decimal
    vat_rate: Decimal
    vat: Decimal
    total: Decimal

    def as_dict(self) -> dict[str, Decimal]:
        return {
            "labor": self.labor,
            "parts": self.parts,
            "other": self.other,
            "subtotal": self.subtotal,
            "vat_rate": self.vat_rate,
            "vat": self.vat,
            "total": self.total,
        }


Line = tuple[Decimal, Decimal]  # (quantità, prezzo unitario)


def compute_totals(
    labor: Iterable[Line], parts: Iterable[Line], other: Iterable[Line], vat_rate: Decimal
) -> Totals:
    labor_total = money(sum((line_total(q, p) for q, p in labor), Decimal("0")))
    parts_total = money(sum((line_total(q, p) for q, p in parts), Decimal("0")))
    other_total = money(sum((line_total(q, p) for q, p in other), Decimal("0")))
    subtotal = labor_total + parts_total + other_total
    vat = money(subtotal * Decimal(vat_rate) / Decimal("100"))
    return Totals(
        labor=labor_total,
        parts=parts_total,
        other=other_total,
        subtotal=subtotal,
        vat_rate=money(vat_rate),
        vat=vat,
        total=subtotal + vat,
    )


def work_order_totals(wo) -> Totals:
    return compute_totals(
        labor=[(t.billed_hours, t.hourly_rate) for t in wo.tasks],
        parts=[(p.quantity, p.unit_price) for p in wo.parts],
        other=[(o.quantity, o.unit_cost) for o in wo.other_costs],
        vat_rate=wo.vat_rate,
    )


def estimate_totals(est) -> Totals:
    def lines(kind: str) -> list[Line]:
        return [(i.quantity, i.unit_price) for i in est.items if i.item_type == kind]

    return compute_totals(lines("manodopera"), lines("ricambio"), lines("altro"), est.vat_rate)
