<?php

namespace App\Enums;

enum EstadoAlquiler: string
{
    case ACTIVO = 'activo';
    case DEVUELTO = 'devuelto';
    case ATRASADO = 'atrasado';
    case CANCELADO = 'cancelado';
}
