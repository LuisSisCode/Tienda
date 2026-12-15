<?php

namespace App\Models;

use App\Enums\EstadoCaja;
use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Caja extends Model
{
    use HasFactory;
    use Auditable;

    protected $table = 'cajas';
    protected $primaryKey = 'id_caja';

    public $timestamps = false;

    /**
     * Solo los campos de APERTURA son asignables masivamente.
     * Los campos de cierre (estado, monto_cierre, fecha_cierre, id_usuario_cierre)
     * se setean explícitamente en CajaService::cerrarCaja() para evitar mass assignment.
     */
    protected $fillable = [
        'id_usuario_apertura',
        'monto_apertura',
        'fecha_apertura',
        'observaciones',
        'es_prueba',
    ];

    protected $casts = [
        'monto_apertura' => 'decimal:2',
        'monto_cierre'   => 'decimal:2',
        'fecha_apertura' => 'datetime',
        'fecha_cierre'   => 'datetime',
        'estado'         => EstadoCaja::class,
        'es_prueba'      => 'boolean',
    ];

    /**
     * Observer: bloquea cualquier modificación sobre una caja que ya esté cerrada.
     * Esto protege la integridad de auditoría a nivel de modelo, independientemente
     * de qué código PHP llame a update() sobre el registro.
     */
    protected static function booted(): void
    {
        static::updating(function (Caja $caja) {
            // Permitir el propio cierre (cambio de abierta → cerrada) pero no
            // ediciones posteriores una vez que la caja ya está cerrada.
            $estadoOriginal = $caja->getOriginal('estado');

            $yaCerrada = $estadoOriginal instanceof EstadoCaja
                ? $estadoOriginal === EstadoCaja::CERRADA
                : $estadoOriginal === EstadoCaja::CERRADA->value;

            if ($yaCerrada && !app()->runningInConsole()) {
                throw new \RuntimeException(
                    "Integridad de auditoría: no se puede modificar una caja con estado 'cerrada' (ID: {$caja->id_caja})."
                );
            }
        });
    }

    /** Relation with Usuario Apertura. */
    public function usuarioApertura()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario_apertura', 'id_usuario');
    }

    /** Relation with Usuario Cierre. */
    public function usuarioCierre()
    {
        return $this->belongsTo(Usuario::class, 'id_usuario_cierre', 'id_usuario');
    }

    /** Relation with Ventas. */
    public function ventas()
    {
        return $this->hasMany(Venta::class, 'id_caja', 'id_caja');
    }

    /** Relation with Alquileres. */
    public function alquileres()
    {
        return $this->hasMany(Alquiler::class, 'id_caja', 'id_caja');
    }

    /** Relation with Movimientos Financieros. */
    public function movimientosFinancieros()
    {
        return $this->hasMany(MovimientoFinanciero::class, 'id_caja', 'id_caja');
    }

    /** Relation with Devoluciones. */
    public function devoluciones()
    {
        return $this->hasMany(Devolucion::class, 'id_caja', 'id_caja');
    }
}

