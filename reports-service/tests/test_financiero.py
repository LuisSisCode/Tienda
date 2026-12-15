import pytest
from app.reports.financiero import procesar_reporte_financiero

def test_procesar_reporte_financiero_kpis_y_donuts():
    """
    Verifica que procesar_reporte_financiero calcule correctamente:
    - Ingresos totales
    - Gastos operativos (excluyendo retiros personales)
    - Retiros personales como KPI informativo
    - Balance neto y margen de rentabilidad
    - Agrupación en donuts de gastos e ingresos
    - Paginación y metadata
    """
    mock_libro_caja = [
        {
            "id_financiero": 1,
            "fecha": "2026-08-01 10:00:00",
            "categoria": "Ventas Mostrador",
            "tipo": "ingreso",
            "monto": 1000.0,
            "descripcion": "Venta vestidos",
            "id_venta": 10
        },
        {
            "id_financiero": 2,
            "fecha": "2026-08-02 11:00:00",
            "categoria": "Alquileres Vestidos",
            "tipo": "ingreso",
            "monto": 500.0,
            "descripcion": "Alquiler gala",
            "id_alquiler": 20
        },
        {
            "id_financiero": 3,
            "fecha": "2026-08-03 12:00:00",
            "categoria": "Servicios Básicos",
            "tipo": "egreso",
            "clasificacion": "gasto_operativo",
            "monto": 300.0,
            "descripcion": "Pago de luz"
        },
        {
            "id_financiero": 4,
            "fecha": "2026-08-04 15:00:00",
            "categoria": "Retiro Dueño",
            "tipo": "egreso",
            "clasificacion": "retiro_personal",
            "monto": 200.0,
            "descripcion": "Retiro de utilidades del dueño"
        }
    ]

    mock_snapshot = {
        "fecha_calculo": "15/08/2026 18:00",
        "saldo_liquido_caja": 15000.0,
        "valor_inventario_costo": 45000.0,
        "valor_inventario_venta": 90000.0,
        "capital_total_tienda": 60000.0,
        "productos_sin_costo": 2
    }

    mock_ant = [
        {"tipo": "ingreso", "monto": 1200.0},
        {"tipo": "egreso", "monto": 200.0, "clasificacion": "gasto_operativo"}
    ]

    reporte = procesar_reporte_financiero(
        datos_libro_caja=mock_libro_caja,
        snapshot_raw=mock_snapshot,
        datos_anteriores=mock_ant,
        periodo_info={"label": "Agosto 2026", "inicio": "2026-08-01", "fin": "2026-08-31"}
    )

    # 1. Total Ingresos = 1000 + 500 = 1500
    assert reporte.kpis.total_ingresos.valor == 1500.0
    # 2. Total Gastos = 300 (excluyendo el retiro de 200)
    assert reporte.kpis.total_gastos.valor == 300.0
    # 3. Retiros personales = 200
    assert reporte.kpis.total_retiros.valor == 200.0
    # 4. Balance Neto = 1500 - 300 = 1200
    assert reporte.kpis.balance_neto.valor == 1200.0
    # 5. Margen de Rentabilidad = (1200 / 1500) * 100 = 80.0%
    assert reporte.kpis.margen_rentabilidad.valor == 80.0

    # 6. Variaciones
    # Ingresos Ant: 1200 -> (1500 - 1200)/1200 = +25.0%
    assert reporte.kpis.total_ingresos.variacion_pct == 25.0

    # 7. Snapshot Patrimonial
    assert reporte.capital_snapshot.saldo_liquido_caja == 15000.0
    assert reporte.capital_snapshot.capital_total_tienda == 60000.0

    # 8. Donuts
    assert len(reporte.donuts.gastos_por_categoria) == 1
    assert reporte.donuts.gastos_por_categoria[0].nombre == "Servicios Básicos"
    assert reporte.donuts.gastos_por_categoria[0].monto == 300.0

    assert len(reporte.donuts.ingresos_por_origen) == 2

    # 9. Tabla
    assert len(reporte.tabla.data) == 4
    assert reporte.tabla.meta.total == 4
