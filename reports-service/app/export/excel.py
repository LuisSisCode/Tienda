import io
from typing import Any, Dict, List
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

def generar_excel_reporte(
    titulo: str,
    headers: List[str],
    filas: List[List[Any]],
    kpis: Dict[str, Any] = None
) -> bytes:
    """
    Genera un archivo Excel formateado profesionalmente en memoria (.xlsx)
    utilizando openpyxl.
    """
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Reporte"
    ws.views.sheetView[0].showGridLines = True

    # Estilos
    header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    title_font = Font(name="Calibri", size=14, bold=True, color="0F172A")
    kpi_title_font = Font(name="Calibri", size=10, bold=True, color="475569")
    kpi_val_font = Font(name="Calibri", size=12, bold=True, color="0F172A")
    kpi_fill = PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid")
    
    thin_border = Border(
        left=Side(style="thin", color="CBD5E1"),
        right=Side(style="thin", color="CBD5E1"),
        top=Side(style="thin", color="CBD5E1"),
        bottom=Side(style="thin", color="CBD5E1"),
    )

    current_row = 1

    # Título Principal
    ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=max(len(headers), 4))
    title_cell = ws.cell(row=current_row, column=1, value=f"AMERICAN GIANA — {titulo.upper()}")
    title_cell.font = title_font
    title_cell.alignment = Alignment(vertical="center")
    ws.row_dimensions[current_row].height = 28
    current_row += 2

    # Bloque de KPIs si existen
    if kpis:
        kpi_col = 1
        for k_label, k_val in kpis.items():
            if kpi_col > len(headers) and kpi_col > 4:
                break
            cell_lbl = ws.cell(row=current_row, column=kpi_col, value=str(k_label).upper())
            cell_lbl.font = kpi_title_font
            cell_lbl.fill = kpi_fill
            cell_lbl.alignment = Alignment(horizontal="center", vertical="center")
            cell_lbl.border = thin_border

            cell_v = ws.cell(row=current_row + 1, column=kpi_col, value=k_val)
            cell_v.font = kpi_val_font
            cell_v.fill = kpi_fill
            cell_v.alignment = Alignment(horizontal="center", vertical="center")
            cell_v.border = thin_border
            kpi_col += 1
        
        ws.row_dimensions[current_row].height = 18
        ws.row_dimensions[current_row + 1].height = 22
        current_row += 3

    # Encabezados de Tabla
    for col_idx, h in enumerate(headers, start=1):
        cell = ws.cell(row=current_row, column=col_idx, value=h)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = thin_border
    ws.row_dimensions[current_row].height = 24
    current_row += 1

    # Filas de datos
    for fila in filas:
        for col_idx, val in enumerate(fila, start=1):
            cell = ws.cell(row=current_row, column=col_idx, value=val)
            cell.border = thin_border
            if isinstance(val, (int, float)):
                cell.alignment = Alignment(horizontal="right", vertical="center")
                if isinstance(val, float):
                    cell.number_format = '#,##0.00'
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center")
        current_row += 1

    # Auto-ajuste de ancho de columnas
    for col in ws.columns:
        max_len = 0
        col_letter = get_column_letter(col[0].column)
        for cell in col:
            val_str = str(cell.value or "")
            if len(val_str) > max_len:
                max_len = len(val_str)
        ws.column_dimensions[col_letter].width = max(max_len + 4, 12)

    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    return output.getvalue()
