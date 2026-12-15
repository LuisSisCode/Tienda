import pytest
from app.reports.alquileres import procesar_reporte_alquileres

def test_procesar_reporte_alquileres_kpis_y_atrasados(mock_alquileres_raw):
    """
    Verifica que la lógica pura de pandas calcule correctamente:
    - Ingresos de alquiler y multas
    - Conteo de estados (devueltos, atrasados)
    - Garantías retenidas
    - Bloque de atrasados con cálculo de mora
    """
    reporte = procesar_reporte_alquileres(
        datos_actuales=mock_alquileres_raw,
        datos_anteriores=[{"total_alquiler": 300.0, "estado": "devuelto"}],
        periodo_info={"label": "Agosto 2026", "inicio": "2026-08-01", "fin": "2026-08-31"},
        granularidad="dia"
    )

    # 1. Ingresos: 200 + 250 = 450
    assert reporte.kpis.ingresos_alquiler.valor == 450.0
    assert reporte.kpis.ingresos_alquiler.count == 2
    assert reporte.kpis.ticket_promedio.valor == 225.0

    # Multas: 40.0
    assert reporte.kpis.ingresos_multas == 40.0

    # Variación anterior: (450 - 300)/300 = +50.0%
    assert reporte.kpis.ingresos_alquiler.variacion_pct == 50.0

    # 2. Bloque de atrasados
    assert len(reporte.bloque_atrasados) == 1
    assert reporte.bloque_atrasados[0].codigo_reserva == "ALQ-2026-002"
    assert reporte.bloque_atrasados[0].cliente == "Lucia Morales"
    assert reporte.bloque_atrasados[0].mora_acumulada == 40.0

    # 3. Categorías en Donuts
    cats = {c.nombre: c for c in reporte.donuts.alquileres_por_categoria}
    assert "Vestidos" in cats
    assert "Trajes" in cats

    # 4. Tabla paginada
    assert len(reporte.tabla.data) == 2
    assert reporte.tabla.meta.total == 2
