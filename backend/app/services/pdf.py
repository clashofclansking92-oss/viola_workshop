"""PDF stampabili: riepilogo intervento e preventivo per il cliente (ReportLab)."""

import io
from pathlib import Path
from decimal import Decimal
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.models import Estimate, WorkOrder, WorkshopSettings
from app.models.enums import ESTIMATE_STATUS_LABELS, WORK_ORDER_STATUS_LABELS
from app.services.costs import Totals, estimate_totals, line_total, work_order_totals

# Colori del marchio Autofficina Viola (viola del logo).
ACCENT = colors.HexColor("#693c7c")
LIGHT = colors.HexColor("#f4eef7")
GRID = colors.HexColor("#d9cbe1")

BRAND_NAME = "Autofficina Viola"
# Contatti usati se non compilati in Impostazioni.
BRAND_CONTACTS = ("Via Nazionale, 144 - 25052 Piancogno (BS)", "Tel. 331 349 5932", "autofficinaviola@gmail.com")
LOGO_PATH = Path(__file__).resolve().parent.parent / "assets" / "logo.png"
LOGO_RATIO = 437 / 1000  # altezza / larghezza del file del logo

_styles = getSampleStyleSheet()
BODY = ParagraphStyle("body", parent=_styles["Normal"], fontName="Helvetica", fontSize=9, leading=12)
SMALL = ParagraphStyle("small", parent=BODY, fontSize=8, leading=10, textColor=colors.HexColor("#555555"))
H1 = ParagraphStyle("h1", parent=BODY, fontName="Helvetica-Bold", fontSize=15, leading=19, textColor=ACCENT)
H2 = ParagraphStyle("h2", parent=BODY, fontName="Helvetica-Bold", fontSize=10.5, leading=14,
                    textColor=ACCENT, spaceBefore=8, spaceAfter=3)  # fmt: skip
RIGHT = ParagraphStyle("right", parent=BODY, alignment=TA_RIGHT)


def _p(text: str | None, style: ParagraphStyle = BODY) -> Paragraph:
    return Paragraph(escape(text or "").replace("\n", "<br/>"), style)


def _euro(value: Decimal) -> str:
    formatted = f"{value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"€ {formatted}"


def _num(value: Decimal | None) -> str:
    if value is None:
        return ""
    text = f"{value:.2f}".rstrip("0").rstrip(".")
    return text.replace(".", ",")


def _date(value) -> str:
    return value.strftime("%d/%m/%Y") if value else "-"


def _logo(width_mm: float) -> Image | None:
    if not LOGO_PATH.is_file():
        return None
    return Image(str(LOGO_PATH), width=width_mm * mm, height=width_mm * LOGO_RATIO * mm)


def _header(ws: WorkshopSettings, title: str, subtitle: str, branded: bool = False) -> list:
    contacts = " · ".join(
        p for p in (ws.address, f"Tel. {ws.phone}" if ws.phone else "", ws.email,
                    f"P.IVA {ws.vat_number}" if ws.vat_number else "") if p
    )  # fmt: skip
    right = [_p(title, ParagraphStyle("t", parent=H2, alignment=TA_RIGHT, spaceBefore=0)),
             _p(subtitle, ParagraphStyle("s", parent=SMALL, alignment=TA_RIGHT))]  # fmt: skip

    logo = _logo(48) if branded else None
    if logo is not None:
        # Intestazione con marchio: logo + "Autofficina Viola" + contatti.
        address = ws.address or BRAND_CONTACTS[0]
        reach = " · ".join(p for p in (f"Tel. {ws.phone}" if ws.phone else "", ws.email) if p) \
            or " · ".join(BRAND_CONTACTS[1:])
        lines = [address, reach] + ([f"P.IVA {ws.vat_number}"] if ws.vat_number else [])
        brand = [_p(BRAND_NAME, H1), _p("\n".join(lines), SMALL)]
        table = Table([[logo, brand, right]], colWidths=[52 * mm, 70 * mm, 58 * mm])
        valign = "MIDDLE"
    else:
        table = Table([[[_p(ws.workshop_name, H1), _p(contacts, SMALL)], right]], colWidths=[110 * mm, 70 * mm])
        valign = "TOP"
    table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), valign),
                ("LINEBELOW", (0, 0), (-1, 0), 1.2, ACCENT),
                ("LEFTPADDING", (0, 0), (0, 0), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return [table, Spacer(1, 5 * mm)]


def _parties(customer, vehicle, extra_vehicle_rows: list[str]) -> Table:
    c_lines = [f"<b>{escape(customer.display_name)}</b>"]
    address = " ".join(p for p in (customer.address, customer.postal_code, customer.city) if p)
    for line in (address, f"Tel. {customer.phone}" if customer.phone else "", customer.email,
                 f"CF/P.IVA {customer.tax_code}" if customer.tax_code else ""):  # fmt: skip
        if line:
            c_lines.append(escape(line))
    v_lines = [f"<b>{escape(vehicle.plate)}</b> — {escape(vehicle.description)}"]
    if vehicle.vin:
        v_lines.append(f"Telaio: {escape(vehicle.vin)}")
    if vehicle.registration_year:
        v_lines.append(f"Immatricolazione: {vehicle.registration_year}")
    v_lines += [escape(r) for r in extra_vehicle_rows]

    table = Table(
        [
            [_p("CLIENTE", SMALL), _p("VEICOLO", SMALL)],
            [Paragraph("<br/>".join(c_lines), BODY), Paragraph("<br/>".join(v_lines), BODY)],
        ],
        colWidths=[90 * mm, 90 * mm],
    )
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), LIGHT),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, 0), 5),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 7),
                ("LINEAFTER", (0, 0), (0, -1), 3, colors.white),
            ]
        )
    )
    return table


def _lines_table(title: str, header: list[str], rows: list[list], widths: list[float]) -> list:
    if not rows:
        return []
    data = [[_p(h, ParagraphStyle("th", parent=SMALL, textColor=colors.white)) for h in header]]
    for row in rows:
        data.append([cell if isinstance(cell, Paragraph) else _p(str(cell)) for cell in row])
    table = Table(data, colWidths=[w * mm for w in widths], repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), ACCENT),
                ("LINEBELOW", (0, 1), (-1, -1), 0.4, GRID),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("ALIGN", (1, 1), (-1, -1), "RIGHT"),
            ]
        )
    )
    return [_p(title, H2), table]


def _money_cell(value: Decimal) -> Paragraph:
    return _p(_euro(value), RIGHT)


def _num_cell(value: Decimal | None) -> Paragraph:
    return _p(_num(value), RIGHT)


def _totals_table(t: Totals) -> Table:
    rows = [
        ("Manodopera", t.labor),
        ("Ricambi", t.parts),
        ("Altri costi", t.other),
        ("Imponibile", t.subtotal),
        (f"IVA {_num(t.vat_rate)}%", t.vat),
    ]
    data = [[_p(label), _money_cell(v)] for label, v in rows]
    bold = ParagraphStyle("b", parent=BODY, fontName="Helvetica-Bold", fontSize=11, textColor=colors.white)
    data.append([_p("TOTALE", bold), _p(_euro(t.total), ParagraphStyle("br", parent=bold, alignment=TA_RIGHT))])
    table = Table(data, colWidths=[45 * mm, 35 * mm], hAlign="RIGHT")
    table.setStyle(
        TableStyle(
            [
                ("LINEABOVE", (0, 3), (-1, 3), 0.6, GRID),
                ("BACKGROUND", (0, -1), (-1, -1), ACCENT),
                ("TOPPADDING", (0, -1), (-1, -1), 5),
                ("BOTTOMPADDING", (0, -1), (-1, -1), 5),
            ]
        )
    )
    return table


def _text_section(title: str, text: str) -> list:
    return [_p(title, H2), _p(text)] if text and text.strip() else []


def _signatures(left: str, right: str) -> Table:
    table = Table([["", ""], [_p(left, SMALL), _p(right, SMALL)]], colWidths=[85 * mm, 85 * mm],
                  rowHeights=[14 * mm, None], hAlign="CENTER")  # fmt: skip
    table.setStyle(
        TableStyle(
            [
                ("LINEBELOW", (0, 0), (0, 0), 0.6, colors.black),
                ("LINEBELOW", (1, 0), (1, 0), 0.6, colors.black),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    return table


def _build(story: list, title: str) -> bytes:
    buffer = io.BytesIO()

    def footer(canvas, doc):
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(colors.HexColor("#777777"))
        canvas.drawRightString(A4[0] - 15 * mm, 10 * mm, f"Pagina {doc.page}")
        canvas.restoreState()

    doc = SimpleDocTemplate(
        buffer, pagesize=A4, title=title, leftMargin=15 * mm, rightMargin=15 * mm,
        topMargin=14 * mm, bottomMargin=18 * mm,
    )  # fmt: skip
    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return buffer.getvalue()


def work_order_pdf(wo: WorkOrder, ws: WorkshopSettings) -> bytes:
    status = WORK_ORDER_STATUS_LABELS.get(wo.status, wo.status)
    story = _header(ws, f"Scheda intervento n. {wo.number}", f"Stato: {status}")
    km = f"Km all'ingresso: {wo.mileage:,}".replace(",", ".") if wo.mileage is not None else ""
    story.append(_parties(wo.customer, wo.vehicle, [km] if km else []))

    dates = Table(
        [[Paragraph(f"<b>Ingresso:</b> {_date(wo.entry_date)}", BODY),
          Paragraph(f"<b>Consegna prevista:</b> {_date(wo.expected_completion_date)}", BODY),
          Paragraph(f"<b>Completato:</b> {_date(wo.completion_date)}", BODY)]],
        colWidths=[60 * mm] * 3,
    )  # fmt: skip
    dates.setStyle(TableStyle([("TOPPADDING", (0, 0), (-1, -1), 6)]))
    story.append(dates)

    story += _text_section("Richiesta del cliente", wo.complaint)
    story += _text_section("Diagnosi", wo.diagnosis)
    story += _text_section("Lavori eseguiti", wo.work_performed)

    story += _lines_table(
        "Manodopera",
        ["Descrizione", "Ore", "Tariffa", "Totale"],
        [
            [_p(f"{t.description}" + (f" ({t.category})" if t.category else "")),
             _num_cell(t.billed_hours), _money_cell(t.hourly_rate),
             _money_cell(line_total(t.billed_hours, t.hourly_rate))]
            for t in wo.tasks
        ],
        [105, 20, 27, 28],
    )  # fmt: skip
    story += _lines_table(
        "Ricambi",
        ["Descrizione", "Codice", "Q.tà", "Prezzo unit.", "Totale"],
        [
            [_p(p.description), _p(p.part_number), _num_cell(p.quantity),
             _money_cell(p.unit_price), _money_cell(line_total(p.quantity, p.unit_price))]
            for p in wo.parts
        ],
        [80, 30, 15, 27, 28],
    )  # fmt: skip
    story += _lines_table(
        "Altri costi",
        ["Descrizione", "Q.tà", "Costo unit.", "Totale"],
        [
            [_p(o.description), _num_cell(o.quantity), _money_cell(o.unit_cost),
             _money_cell(line_total(o.quantity, o.unit_cost))]
            for o in wo.other_costs
        ],
        [110, 15, 27, 28],
    )  # fmt: skip

    story += [Spacer(1, 5 * mm), _totals_table(work_order_totals(wo))]
    if ws.document_notes:
        story += [Spacer(1, 6 * mm), _p(ws.document_notes, SMALL)]
    story += [Spacer(1, 12 * mm), _signatures("Firma dell'officina", "Firma del cliente per ritiro")]
    return _build(story, f"Intervento {wo.number}")


def estimate_pdf(e: Estimate, ws: WorkshopSettings) -> bytes:
    status = ESTIMATE_STATUS_LABELS.get(e.status, e.status)
    subtitle = f"Data: {_date(e.issue_date)}"
    if e.valid_until:
        subtitle += f" · Valido fino al: {_date(e.valid_until)}"
    story = _header(ws, f"Preventivo n. {e.number}", f"{subtitle} · {status}", branded=True)
    story.append(_parties(e.customer, e.vehicle, []))
    story += _text_section("Descrizione dei lavori", e.description)

    labels = {"manodopera": "Manodopera", "ricambio": "Ricambio", "altro": "Altro"}
    story += _lines_table(
        "Voci del preventivo",
        ["Descrizione", "Tipo", "Q.tà / Ore", "Prezzo unit.", "Totale"],
        [
            [_p(i.description + (f" — cod. {i.part_number}" if i.part_number else "")),
             _p(labels.get(i.item_type, i.item_type)), _num_cell(i.quantity),
             _money_cell(i.unit_price), _money_cell(line_total(i.quantity, i.unit_price))]
            for i in e.items
        ],
        [85, 25, 18, 25, 27],
    )  # fmt: skip
    story += [Spacer(1, 5 * mm), _totals_table(estimate_totals(e))]
    story += _text_section("Note", e.notes)
    if ws.document_notes:
        story += [Spacer(1, 6 * mm), _p(ws.document_notes, SMALL)]
    story += [Spacer(1, 12 * mm), _signatures("Firma dell'officina", "Per accettazione del cliente")]
    return _build(story, f"Preventivo {e.number}")
