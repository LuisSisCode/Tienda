<?php

namespace App\Enums;

enum EstadoVenta: string
{
    case COMPLETADA = 'completada';
    case ANULADA = 'anulada';
    case DEVUELTA = 'devuelta';
}
