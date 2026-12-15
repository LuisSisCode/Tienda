<?php

namespace App\Models\Views;

use Illuminate\Database\Eloquent\Model;

class ResumenFinancieroMensual extends Model
{
    protected $table = 'vw_resumen_financiero_mensual';
    protected $primaryKey = null;

    public $incrementing = false;
    public $timestamps = false;

    protected $fillable = [];

    protected $casts = [
        'mes' => 'date',
        'ingresos_totales' => 'decimal:2',
        'gastos_corrientes' => 'decimal:2',
        'gastos_no_corrientes' => 'decimal:2',
        'retiros_personales' => 'decimal:2',
        'utilidad_operativa' => 'decimal:2',
        'utilidad_neta_negocio' => 'decimal:2',
    ];

    /**
     * Disable writing to views.
     */
    public function save(array $options = [])
    {
        return false;
    }

    public function delete()
    {
        return false;
    }

    public function update(array $attributes = [], array $options = [])
    {
        return false;
    }
}
