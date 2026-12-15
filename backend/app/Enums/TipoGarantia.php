<?php

namespace App\Enums;

enum TipoGarantia: string
{
    case EFECTIVO = 'efectivo';
    case PRENDA_IDENTIDAD = 'prenda_identidad';
    case OTRO = 'otro';
}
