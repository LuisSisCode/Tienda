<?php

namespace App\Models;

use App\Enums\TipoGarantia;
use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class GarantiaAlquiler extends Model
{
    use HasFactory;
    use Auditable;
    protected $table = 'garantias_alquiler';
    protected $primaryKey = 'id_garantia';

    public $timestamps = false;

    protected $fillable = [
        'tipo',
        'monto',
        'devuelto',
        'detalle',
    ];

    protected $casts = [
        'tipo' => TipoGarantia::class,
        'monto' => 'decimal:2',
        'devuelto' => 'boolean',
    ];

    /**
     * Relation with Alquiler.
     */
    public function alquiler()
    {
        return $this->hasOne(Alquiler::class, 'id_garantia', 'id_garantia');
    }
}
