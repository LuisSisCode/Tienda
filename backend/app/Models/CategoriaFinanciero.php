<?php

namespace App\Models;

use App\Enums\ClasificacionGasto;
use App\Enums\TipoMovimientoFin;
use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CategoriaFinanciero extends Model
{
    use HasFactory;
    use Auditable;
    protected $table = 'categoria_financiero';
    protected $primaryKey = 'id_movimiento';

    public $timestamps = false;

    protected $fillable = [
        'nombre',
        'descripcion',
        'tipo',
        'clasificacion',
        'activo',
    ];

    protected $casts = [
        'tipo' => TipoMovimientoFin::class,
        'clasificacion' => ClasificacionGasto::class,
        'es_sistema' => 'boolean',
        'activo' => 'boolean',
    ];

    protected $attributes = [
        'activo' => true,
    ];

    /**
     * Scope: solo categorías activas.
     */
    public function scopeActivas($query)
    {
        return $query->where($this->getTable() . '.activo', true);
    }

    /**
     * Relation with Movimientos Financieros.
     */
    public function movimientosFinancieros()
    {
        return $this->hasMany(MovimientoFinanciero::class, 'id_movimiento', 'id_movimiento');
    }
}
