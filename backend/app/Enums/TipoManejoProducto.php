<?php

namespace App\Enums;

enum TipoManejoProducto: string
{
    case STOCK = 'stock';
    case PIEZA_UNICA = 'pieza_unica';
}
