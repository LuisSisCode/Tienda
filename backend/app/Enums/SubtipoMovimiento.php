<?php

namespace App\Enums;

enum SubtipoMovimiento: string
{
    case GarantiaRecibida = 'garantia_recibida';
    case GarantiaDevuelta = 'garantia_devuelta';
    case IngresoManual = 'ingreso_manual';
    case RetiroManual = 'retiro_manual';
    case AnulacionVenta = 'anulacion_venta';
    case DevolucionVenta = 'devolucion_venta';
    case PagoBanco = 'pago_banco';
}
