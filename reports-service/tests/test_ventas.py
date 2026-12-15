import pytest
from app.reports.ventas import procesar_reporte_ventas

def test_procesar_reporte_ventas_kpis_y_agregaciones(mock_ventas_raw):
    """
    Verifica que la lógica pura de pandas calcule correctamente:
    - Suma total de ventas (excluyendo anuladas)
    - Ticket promedio
    - Anulaciones
    - Distribución por donuts de estado y categorías
    """
    reporte = procesar_reporte_ventas(
        datos_actuales=mock_ventas_raw,
        datos_anteriores=[{"total": 400.0, "estado": "completada"}],
        datos_yoy=[{"total": 300.0, "estado": "completada"}],
        periodo_info={"label": "Agosto 2026", "inicio": "2026-08-01", "fin": "2026-08-31"},
        granularidad="dia"
    )

    # 1. Total Ventas = 350 + 150 = 500 (Venta 3 anulada de 100 no suma a ingresos)
    assert reporte.kpis.total_ventas.valor == 500.0
    assert reporte.kpis.total_ventas.count == 2
    assert reporte.kpis.ticket_promedio.valor == 250.0

    # 2. Variaciones
    # Anterior: 400 -> (500 - 400)/400 = +25.0%
    assert reporte.kpis.total_ventas.variacion_pct == 25.0
    # YoY: 300 -> (500 - 300)/300 = +66.67%
    assert reporte.kpis.total_ventas.variacion_anual_pct == 66.67


    # 3. Anulaciones (1 venta anulada de 3 totales = 33.33%)
    assert reporte.kpis.anulaciones.count == 1
    assert reporte.kpis.anulaciones.monto == 100.0
    assert reporte.kpis.anulaciones.percent == 33.33

    # 4. Donuts de estado y categorías
    estados = {d.estado: d for d in reporte.donuts.estado_ventas}
    assert "completada" in estados or "emitido" in estados
    
    cats = {c.nombre: c for c in reporte.donuts.ventas_por_categoria}
    assert "Vestidos" in cats
    assert cats["Vestidos"].monto == 350.0
    assert "Fajas" in cats
    assert cats["Fajas"].monto == 150.0

    # 5. Ranking de vendedores
    assert len(reporte.ranking_vendedores) == 2
    assert reporte.ranking_vendedores[0].nombre == "Ana Gomez"
    assert reporte.ranking_vendedores[0].monto == 350.0

    # 6. Tabla paginada
    assert len(reporte.tabla.data) == 3
    assert reporte.tabla.meta.total == 3
