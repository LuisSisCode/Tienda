import pytest
from app.reports.productos import procesar_reporte_productos
from app.reports.general import procesar_reporte_general

def test_procesar_reporte_productos_kpis_y_alertas():
    mock_prods = [
        {
            "id_producto": 1,
            "nombre": "Vestido Sirena",
            "categoria": "Vestidos",
            "tipo_manejo": "pieza_unica",
            "stock_actual": 0,
            "stock_minimo": 1,
            "precio_venta": 400.0,
            "precio_alquiler": 150.0,
            "unidades_vendidas": 5,
            "ingresos": 2000.0,
            "utilidad": 800.0
        },
        {
            "id_producto": 2,
            "nombre": "Faja Postparto",
            "categoria": "Fajas",
            "tipo_manejo": "variante",
            "stock_actual": 12,
            "stock_minimo": 3,
            "precio_venta": 180.0,
            "precio_alquiler": 0.0,
            "unidades_vendidas": 10,
            "ingresos": 1800.0,
            "utilidad": 720.0
        }
    ]

    reporte = procesar_reporte_productos(
        datos_productos=mock_prods,
        categorias_lista=[{"id_inventario": 1, "nombre": "Vestidos"}, {"id_inventario": 2, "nombre": "Fajas"}]
    )

    assert reporte.kpis.total_catalogo == 2
    assert reporte.kpis.productos_activos.valor == 2.0
    assert reporte.kpis.stock_total_unidades == 12
    assert reporte.kpis.ingresos_totales.valor == 3800.0
    assert reporte.kpis.productos_agotados.valor == 1.0
    assert len(reporte.alertas_stock) == 1
    assert reporte.alertas_stock[0].estado_alerta == "agotado"
    assert len(reporte.top_productos.por_ingresos) == 2


def test_procesar_reporte_general(mock_ventas_raw, mock_alquileres_raw):
    reporte = procesar_reporte_general(
        datos_ventas=mock_ventas_raw,
        datos_alquileres=mock_alquileres_raw
    )

    # Ventas válidas: 500, Alquileres + multas: 450 + 40 = 490 -> Total: 990
    assert reporte.kpis.ingresos_totales.valor == 990.0
    assert reporte.kpis.ingresos_ventas.valor == 500.0
    assert reporte.kpis.ingresos_alquileres.valor == 490.0
    assert len(reporte.evolucion_comercial) > 0

    # Verificación de cuadre de vendedores vs ingresos totales
    total_vendedores = sum(v.total_generado for v in reporte.desempeno_vendedores)
    assert total_vendedores == 990.0

    # Verificación de Top Productos (excluyendo venta anulada)
    assert len(reporte.top_productos) > 0
    assert all(p.total_ingresos > 0 for p in reporte.top_productos)


