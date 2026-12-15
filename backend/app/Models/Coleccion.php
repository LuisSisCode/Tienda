<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Coleccion extends Model
{
    use HasFactory;

    protected $table = 'colecciones';
    protected $primaryKey = 'id_coleccion';

    protected $fillable = [
        'titulo',
        'subtitulo',
        'texto_script',
        'imagen',
        'fotos',
        'categoria_slug',
        'enlace_url',
        'mostrar_carrusel',
        'orden',
        'activo',
    ];

    protected $casts = [
        'fotos' => 'array',
        'mostrar_carrusel' => 'boolean',
        'orden' => 'integer',
        'activo' => 'boolean',
    ];
}
