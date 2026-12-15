import io
from typing import Any, Dict, List, Optional
from reportlab.lib.pagesizes import letter, landscape
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

def generar_pdf_reporte(
    titulo: str,
    headers: List[str],
    filas: List[List[Any]],
    kpis: Optional[Dict[str, Any]] = None,
    periodo: Optional[str] = None
) -> bytes:
    """
    Genera un archivo PDF estructurado y formateado en memoria utilizando reportlab.
    """
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(letter),
        rightMargin=30,
        leftMargin=30,
        topMargin=30,
        bottomMargin=30
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        name="ReportTitle",
        parent=styles["Heading1"],
        fontSize=16,
        leading=20,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=6
    )
    subtitle_style = ParagraphStyle(
        name="ReportSubtitle",
        parent=styles["Normal"],
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#64748B"),
        spaceAfter=14
    )
    cell_style = ParagraphStyle(
        name="TableCell",
        parent=styles["Normal"],
        fontSize=8,
        leading=10,
        textColor=colors.HexColor("#1E293B")
    )
    header_cell_style = ParagraphStyle(
        name="TableHeaderCell",
        parent=styles["Normal"],
        fontSize=9,
        leading=11,
        fontName="Helvetica-Bold",
        textColor=colors.white
    )

    elements = []

    # 1. Título y Subtítulo
    elements.append(Paragraph(f"<b>AMERICAN GIANA</b> — {titulo.upper()}", title_style))
    sub = f"Período: {periodo}" if periodo else "Reporte Analítico Oficial"
    elements.append(Paragraph(sub, subtitle_style))

    # 2. Resumen de KPIs
    if kpis:
        kpi_data = [
            [Paragraph(f"<b>{k.upper()}</b>", cell_style) for k in kpis.keys()],
            [Paragraph(f"<b>{v}</b>", cell_style) for v in kpis.values()]
        ]
        kpi_table = Table(kpi_data)
        kpi_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#F8FAFC")),
            ('BOX', (0, 0), (-1, -1), 1, colors.HexColor("#CBD5E1")),
            ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('TOPPADDING', (0, 0), (-1, -1), 6),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ]))
        elements.append(kpi_table)
        elements.append(Spacer(1, 14))

    # 3. Tabla Principal de Datos
    formatted_headers = [Paragraph(f"<b>{h}</b>", header_cell_style) for h in headers]
    table_data = [formatted_headers]

    for fila in filas:
        formatted_row = []
        for val in fila:
            if isinstance(val, float):
                val_str = f"{val:,.2f}"
            else:
                val_str = str(val if val is not None else "-")
            formatted_row.append(Paragraph(val_str, cell_style))
        table_data.append(formatted_row)

    data_table = Table(table_data, repeatRows=1)
    data_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#1E293B")),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
    ]))
    elements.append(data_table)

    doc.build(elements)
    buffer.seek(0)
    return buffer.getvalue()
