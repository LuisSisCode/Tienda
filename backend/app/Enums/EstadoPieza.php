<?php

namespace App\Enums;

enum EstadoPieza: string
{
    case DISPONIBLE = 'disponible';
    case RESERVADA = 'reservada';
    case VENDIDA = 'vendida';
    case ALQUILADA = 'alquilada';
    case EN_MANTENIMIENTO = 'en_mantenimiento';
    case BAJA = 'baja';
}
