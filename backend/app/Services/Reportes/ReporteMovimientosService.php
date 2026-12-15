<?php

namespace App\Services\Reportes;

use App\Models\MovimientoFinanciero;
use App\Enums\TipoMovimientoFin;

class ReporteMovimientosService
{
    public function getExportData(array $filtros, $usuarioQueExporta): array
    {
        $query = MovimientoFinanciero::with(['categoria', 'usuario', 'venta', 'alquiler']);

        if (!empty($filtros['id_movimiento'])) {
            $query->where('id_movimiento', (int) $filtros['id_movimiento']);
        }

        if (!empty($filtros['tipo'])) {
            $tipo = $filtros['tipo'];
            $query->whereHas('categoria', fn ($q) => $q->where('tipo', $tipo));
        }

        if (!empty($filtros['fecha_desde'])) {
            $query->where('fecha', '>=', $filtros['fecha_desde']);
        }
        if (!empty($filtros['fecha_hasta'])) {
            $query->where('fecha', '<=', $filtros['fecha_hasta'] . ' 23:59:59');
        }

        if (!empty($filtros['buscar'])) {
            $term = $filtros['buscar'];
            $query->where(function ($q) use ($term) {
                $q->where('descripcion', 'ILIKE', "%{$term}%")
                  ->orWhere('numero_comprobante', 'ILIKE', "%{$term}%");
            });
        }

        $sortBy  = $filtros['sort_by'] ?? 'fecha';
        $sortDir = $filtros['sort_dir'] ?? 'desc';

        // Obtenemos TODOS los movimientos del periodo filtrado (sin paginar)
        $movimientos = $query->orderBy($sortBy, $sortDir)->get();

        // Calcular totales basados EXACTAMENTE en los datos que se van a exportar
        $totalIngresos = 0;
        $totalEgresos = 0;
        
        $categoriasIngreso = [];
        $categoriasEgreso = [];

        $filas = [];
        $saldoAcumulado = 0;
        
        // Ordenamos temporalmente por fecha ASC para calcular el saldo acumulado correctamente
        $movsParaSaldo = $movimientos->sortBy('fecha');
        $saldosPorId = [];
        foreach ($movsParaSaldo as $mov) {
            $monto = (float) $mov->monto;
            $esIngreso = $mov->categoria?->tipo?->value === TipoMovimientoFin::INGRESO->value;
            
            if ($esIngreso) {
                $saldoAcumulado += $monto;
            } else {
                $saldoAcumulado -= $monto;
            }
            $saldosPorId[$mov->id_financiero] = $saldoAcumulado;
        }

        foreach ($movimientos as $mov) {
            $monto = (float) $mov->monto;
            $esIngreso = $mov->categoria?->tipo?->value === TipoMovimientoFin::INGRESO->value;
            
            $catNombre = $mov->categoria?->nombre ?? 'General';

            if ($esIngreso) {
                $totalIngresos += $monto;
                if (!isset($categoriasIngreso[$catNombre])) {
                    $categoriasIngreso[$catNombre] = ['cantidad' => 0, 'monto' => 0];
                }
                $categoriasIngreso[$catNombre]['cantidad']++;
                $categoriasIngreso[$catNombre]['monto'] += $monto;
            } else {
                $totalEgresos += $monto;
                if (!isset($categoriasEgreso[$catNombre])) {
                    $categoriasEgreso[$catNombre] = ['cantidad' => 0, 'monto' => 0];
                }
                $categoriasEgreso[$catNombre]['cantidad']++;
                $categoriasEgreso[$catNombre]['monto'] += $monto;
            }

            $referencia = 'Movimiento Directo';
            if ($mov->id_venta) {
                $referencia = 'Venta #' . $mov->id_venta;
            } elseif ($mov->id_alquiler) {
                $referencia = 'Alquiler #' . $mov->id_alquiler;
            }

            $filas[] = [
                'id_financiero' => $mov->id_financiero,
                'fecha' => $mov->fecha?->toIso8601String(),
                'comprobante' => $mov->numero_comprobante ?? '-',
                'concepto' => $mov->descripcion,
                'categoria' => $catNombre,
                'clasificacion' => $mov->categoria?->clasificacion?->value ?? '-',
                'tipo' => $esIngreso ? 'Ingreso' : 'Egreso',
                'ingreso' => $esIngreso ? $monto : 0,
                'egreso' => !$esIngreso ? $monto : 0,
                'saldo_acumulado' => $saldosPorId[$mov->id_financiero] ?? 0,
                'registrado_por' => $mov->usuario?->nombre_completo ?? 'Sistema',
                'referencia' => $referencia,
            ];
        }

        // Calcular porcentajes
        foreach ($categoriasIngreso as $cat => $data) {
            $categoriasIngreso[$cat]['porcentaje'] = $totalIngresos > 0 ? ($data['monto'] / $totalIngresos) * 100 : 0;
        }
        foreach ($categoriasEgreso as $cat => $data) {
            $categoriasEgreso[$cat]['porcentaje'] = $totalEgresos > 0 ? ($data['monto'] / $totalEgresos) * 100 : 0;
        }

        // Ordenar categorías por monto
        uasort($categoriasIngreso, fn($a, $b) => $b['monto'] <=> $a['monto']);
        uasort($categoriasEgreso, fn($a, $b) => $b['monto'] <=> $a['monto']);

        $periodo = $filtros['periodo'] ?? 'personalizado';
        $periodoLegible = ucfirst(str_replace('_', ' ', $periodo));
        if ($periodo === 'personalizado' && !empty($filtros['fecha_desde'])) {
            $fHasta = !empty($filtros['fecha_hasta']) ? \Carbon\Carbon::parse($filtros['fecha_hasta'])->format('d/m/Y') : \Carbon\Carbon::now()->format('d/m/Y');
            $periodoLegible = 'Del ' . \Carbon\Carbon::parse($filtros['fecha_desde'])->format('d/m/Y') . ' al ' . $fHasta;
        }


        return [
            'periodo_legible' => $periodoLegible,
            'usuario_exporta' => $usuarioQueExporta,
            'filtros_aplicados' => [
                'buscar' => $filtros['buscar'] ?? null,
                'tipo' => $filtros['tipo'] ?? null,
                'id_movimiento' => $filtros['id_movimiento'] ?? null,
            ],
            'resumen' => [
                'ingresos' => $totalIngresos,
                'egresos' => $totalEgresos,
                'balance' => $totalIngresos - $totalEgresos,
                'cantidad_asientos' => count($filas),
            ],
            'categorias' => [
                'ingresos' => $categoriasIngreso,
                'egresos' => $categoriasEgreso,
            ],
            'asientos' => $filas,
        ];
    }
}
