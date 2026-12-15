<?php

namespace App\Enums;

enum ClasificacionGasto: string
{
    case CORRIENTE = 'corriente';
    case NO_CORRIENTE = 'no_corriente';
    case RETIRO_PERSONAL = 'retiro_personal';
}
