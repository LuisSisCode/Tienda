import pytest
import sys
import os

# Asegurar que la ruta base esté en sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

@pytest.fixture
def mock_ventas_raw():
    return [
        {
            "id_venta": 1,
            "numero_boleta": "B001-0001",
            "fecha_hora": "2026-08-10 14:30:00",
            "estado": "completada",
            "total": 350.0,
            "subtotal": 350.0,
            "descuento": 0.0,
            "monto_recibido": 400.0,
            "cambio": 50.0,
            "vendedor": "Ana Gomez",
            "id_usuario": 1,
            "metodo_pago": "Efectivo",
            "items": [
                {
                    "nombre": "Vestido Gala Rojo",
                    "categoria": "Vestidos",
                    "cantidad": 1,
                    "precio_unitario": 350.0,
                    "subtotal": 350.0,
                    "anulado": False
                }
            ]
        },
        {
            "id_venta": 2,
            "numero_boleta": "B001-0002",
            "fecha_hora": "2026-08-11 16:00:00",
            "estado": "completada",
            "total": 150.0,
            "subtotal": 150.0,
            "descuento": 0.0,
            "monto_recibido": 150.0,
            "cambio": 0.0,
            "vendedor": "Carlos Perez",
            "id_usuario": 2,
            "metodo_pago": "QR / Transferencia",
            "items": [
                {
                    "nombre": "Faja Reductora M",
                    "categoria": "Fajas",
                    "cantidad": 1,
                    "precio_unitario": 150.0,
                    "subtotal": 150.0,
                    "anulado": False
                }
            ]
        },
        {
            "id_venta": 3,
            "numero_boleta": "B001-0003",
            "fecha_hora": "2026-08-12 11:15:00",
            "estado": "anulada",
            "total": 100.0,
            "subtotal": 100.0,
            "descuento": 0.0,
            "vendedor": "Ana Gomez",
            "id_usuario": 1,
            "metodo_pago": "Efectivo",
            "items": []
        }
    ]

@pytest.fixture
def mock_alquileres_raw():
    return [
        {
            "id_alquiler": 101,
            "codigo_reserva": "ALQ-2026-001",
            "cliente": "Maria Fernandez",
            "telefono": "71234567",
            "fecha_inicio": "2026-08-01 10:00:00",
            "fecha_fin_prevista": "2026-08-05 18:00:00",
            "fecha_devolucion_real": "2026-08-05 17:30:00",
            "estado": "devuelto",
            "total_alquiler": 200.0,
            "deposito_garantia": 300.0,
            "multa_retraso": 0.0,
            "multa_danio": 0.0,
            "vendedor": "Ana Gomez",
            "items": [
                {
                    "nombre": "Vestido Noche Azul",
                    "codigo_prenda": "VA-001",
                    "categoria": "Vestidos",
                    "precio_unitario": 200.0,
                    "subtotal": 200.0
                }
            ]
        },
        {
            "id_alquiler": 102,
            "codigo_reserva": "ALQ-2026-002",
            "cliente": "Lucia Morales",
            "telefono": "76543210",
            "fecha_inicio": "2026-08-10 10:00:00",
            "fecha_fin_prevista": "2026-08-14 18:00:00",
            "fecha_devolucion_real": None,
            "estado": "atrasado",
            "total_alquiler": 250.0,
            "deposito_garantia": 350.0,
            "multa_retraso": 40.0,
            "multa_danio": 0.0,
            "vendedor": "Carlos Perez",
            "items": [
                {
                    "nombre": "Traje Smokey Negro",
                    "codigo_prenda": "TS-002",
                    "categoria": "Trajes",
                    "precio_unitario": 250.0,
                    "subtotal": 250.0
                }
            ]
        }
    ]
