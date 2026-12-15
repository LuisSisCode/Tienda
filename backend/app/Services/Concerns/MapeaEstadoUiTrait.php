<?php

namespace App\Services\Concerns;

use App\Enums\EstadoVenta;

/**
 * MapeaEstadoUiTrait
 *
 * Centraliza la traducción entre los términos que usa la UI ('emitido' / 'anulado')
 * y los valores reales que vive en la BD ('completada' / 'anulada').
 *
 * Confirmado: EstadoVenta::class solo define dos casos (COMPLETADA y ANULADA).
 * No existe estado 'pendiente' en este sistema — si en el futuro se agrega uno,
 * solo hay que añadir la entrada aquí, no volver a tocar cada Service/Controller
 * que filtre por estado.
 *
 * Uso: cualquier Service de reportes que necesite traducir un filtro de estado
 * de la UI puede hacer `use MapeaEstadoUiTrait;` y llamar a mapEstadoUiADb().
 */
trait MapeaEstadoUiTrait
{
    /**
     * Mapa UI → BD. Claves en minúscula.
     */
    private function mapaEstadoUiADb(): array
    {
        return [
            'emitido'    => EstadoVenta::COMPLETADA->value,
            'completada' => EstadoVenta::COMPLETADA->value, // alias, por si el filtro ya llega en términos de BD
            'anulado'    => EstadoVenta::ANULADA->value,
            'anulada'    => EstadoVenta::ANULADA->value,
            'devuelta'   => EstadoVenta::DEVUELTA->value,
        ];
    }

    /**
     * Traduce un término de estado de la UI (o de BD) a su valor real en BD.
     * Devuelve null si el término no es reconocido (ej. 'todos'), para que el
     * caller decida no aplicar ningún filtro de estado en ese caso.
     */
    private function mapEstadoUiADb(?string $estadoUi): ?string
    {
        if ($estadoUi === null) {
            return null;
        }

        return $this->mapaEstadoUiADb()[strtolower(trim($estadoUi))] ?? null;
    }
}