<?php

namespace App\Enums;

enum TipoFoto: string
{
    case FRENTE = 'frente';
    case ATRAS = 'atras';
    case COSTADO = 'costado';
    case DETALLE = 'detalle';
    case OTRA = 'otra';
}
