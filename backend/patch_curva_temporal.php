<?php
/**
 * Patch script: Adds business-hours-aware hour slots to calcularCurvaTemporal
 * in ReporteVentasService.php
 *
 * Run: php patch_curva_temporal.php
 */

$filePath = __DIR__ . '/app/Services/Reportes/ReporteVentasService.php';
$content  = file_get_contents($filePath);

// ─── Detect line endings ──────────────────────────────────────────────────────
$lineEnding = strpos($content, "\r\n") !== false ? "\r\n" : "\n";
$le = $lineEnding;

// ─── The old calcularCurvaTemporal signature block (unique anchor) ────────────
$anchor = "    private function calcularCurvaTemporal({$le}        ?Carbon \$inicio,{$le}        ?Carbon \$fin,{$le}        ?array  \$rangoAnioAnterior,{$le}        string  \$granularidad,{$le}        array   \$filtros{$le}    ): array {";

if (strpos($content, $anchor) === false) {
    echo "ERROR: anchor not found in file. Check line endings or content.\n";
    exit(1);
}

// ─── The old 'hora' case block (unique text) ─────────────────────────────────
$oldHoraCase = "        switch (\$granularidad) {{$le}            case 'hora':{$le}                \$q->selectRaw(\"TO_CHAR(fecha_hora, 'HH24:00') as label, COUNT(id_venta) as ventas, SUM(total) as monto\"){$le}                  ->groupByRaw(\"TO_CHAR(fecha_hora, 'HH24:00')\"){$le}                  ->orderByRaw(\"TO_CHAR(fecha_hora, 'HH24:00')\");{$le}                break;{$le}{$le}            case 'dia':";

$newSwitchStart = "        // Delegamos el caso 'hora' al método especializado que rellena todos los{$le}        // slots del horario de atención aunque no haya ventas en ellos.{$le}        switch (\$granularidad) {{$le}            case 'dia':";

if (strpos($content, $oldHoraCase) === false) {
    echo "ERROR: old hora case block not found.\n";
    exit(1);
}

// ─── Find the end of calcularCurvaTemporal (last closing brace before ranking) ─
// We will replace the entire method body start to just before ranking method
$methodStart = strpos($content, $anchor);

// Find closing brace of calcularCurvaTemporal by looking for "    // RANKING DE VENDEDORES"
$rankingAnchor = "    // RANKING DE VENDEDORES";
$rankingPos = strpos($content, $rankingAnchor, $methodStart);

if ($rankingPos === false) {
    echo "ERROR: ranking anchor not found after method start.\n";
    exit(1);
}

// Backtrack to find the closing brace of calcularCurvaTemporal
// It's the last "    }" before rankingPos
$beforeRanking = substr($content, $methodStart, $rankingPos - $methodStart);
$lastBrace = strrpos($beforeRanking, "    }" . $le);
if ($lastBrace === false) {
    echo "ERROR: could not find closing brace of calcularCurvaTemporal.\n";
    exit(1);
}

$oldMethodBody = substr($content, $methodStart, $lastBrace + strlen("    }" . $le));

// ─── Build the new method ────────────────────────────────────────────────────
$newMethod = <<<'PHPEOF'
    private function calcularCurvaTemporal(
        ?Carbon $inicio,
        ?Carbon $fin,
        ?array  $rangoAnioAnterior,
        string  $granularidad,
        array   $filtros
    ): array {
        // En modo hora, usamos el método especializado que respeta el horario
        // de atención configurado en el sistema.
        if ($granularidad === 'hora') {
            return $this->calcularCurvaTemporalPorHora($inicio, $fin, $rangoAnioAnterior, $filtros);
        }

        $q = Venta::query()
            ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
        $this->aplicarFiltroFecha($q, 'fecha_hora', $inicio, $fin);
        if (!empty($filtros['id_usuario'])) {
            $q->where('id_usuario', (int) $filtros['id_usuario']);
        }

        switch ($granularidad) {
            case 'dia':
                $q->selectRaw("DATE(fecha_hora) as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                  ->groupByRaw('DATE(fecha_hora)')
                  ->orderByRaw('DATE(fecha_hora)');
                break;

            case 'semana':
                $q->selectRaw("TO_CHAR(DATE_TRUNC('week', fecha_hora), 'YYYY-WW') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                  ->groupByRaw("DATE_TRUNC('week', fecha_hora)")
                  ->orderByRaw("DATE_TRUNC('week', fecha_hora)");
                break;

            case 'mes':
            default:
                $q->selectRaw("TO_CHAR(DATE_TRUNC('month', fecha_hora), 'YYYY-MM') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                  ->groupByRaw("DATE_TRUNC('month', fecha_hora)")
                  ->orderByRaw("DATE_TRUNC('month', fecha_hora)");
                break;
        }

        $rowsActual = $q->get();

        // Si hay rango del año anterior, consultamos las métricas comparativas del año pasado
        $rowsYoYMap = collect();
        if ($rangoAnioAnterior) {
            [$inicioYoY, $finYoY] = $rangoAnioAnterior;
            $qYoY = Venta::query()
                ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value]);
            $this->aplicarFiltroFecha($qYoY, 'fecha_hora', $inicioYoY, $finYoY);
            if (!empty($filtros['id_usuario'])) {
                $qYoY->where('id_usuario', (int) $filtros['id_usuario']);
            }

            switch ($granularidad) {
                case 'dia':
                    $qYoY->selectRaw("TO_CHAR(fecha_hora, 'MM-DD') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                      ->groupByRaw("TO_CHAR(fecha_hora, 'MM-DD')");
                    break;
                case 'semana':
                    $qYoY->selectRaw("TO_CHAR(DATE_TRUNC('week', fecha_hora), 'WW') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                      ->groupByRaw("DATE_TRUNC('week', fecha_hora)");
                    break;
                case 'mes':
                default:
                    $qYoY->selectRaw("TO_CHAR(DATE_TRUNC('month', fecha_hora), 'MM') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                      ->groupByRaw("DATE_TRUNC('month', fecha_hora)");
                    break;
            }
            $rowsYoYMap = $qYoY->get()->keyBy('label');
        }

        return $rowsActual->map(function ($r) use ($granularidad, $rowsYoYMap) {
            $rawLabel = (string) $r->label;
            $yoyKey = $rawLabel;
            if ($granularidad === 'dia' && strlen($rawLabel) >= 10) {
                $yoyKey = substr($rawLabel, 5); // MM-DD
            } elseif ($granularidad === 'semana' && str_contains($rawLabel, '-')) {
                $yoyKey = explode('-', $rawLabel)[1] ?? $rawLabel;
            } elseif ($granularidad === 'mes' && str_contains($rawLabel, '-')) {
                $yoyKey = explode('-', $rawLabel)[1] ?? $rawLabel;
            }

            $yoyData = $rowsYoYMap->get($yoyKey);

            return [
                'label'          => $rawLabel,
                'ventas'         => (int) $r->ventas,
                'monto'          => round((float) $r->monto, 2),
                'ventas_anterior'=> $yoyData ? (int) $yoyData->ventas : 0,
                'monto_anterior' => $yoyData ? round((float) $yoyData->monto, 2) : 0.0,
            ];
        })->values()->all();
    }

    /**
     * Curva temporal por hora del día.
     *
     * Genera TODOS los slots horarios dentro del horario de atención de la
     * tienda (desde hora_apertura hasta hora_cierre), leyendo ambos valores
     * de la tabla `configuracion`. Las horas sin ventas se incluyen con
     * monto = 0 y ventas = 0, de modo que el eje X del gráfico muestre siempre
     * el horario completo aunque no se haya vendido en alguna franja horaria.
     *
     * Ejemplo: apertura=09:00, cierre=20:00 → slots 09:00 10:00 ... 20:00
     */
    private function calcularCurvaTemporalPorHora(
        ?Carbon $inicio,
        ?Carbon $fin,
        ?array  $rangoAnioAnterior,
        array   $filtros
    ): array {
        // ── 1. Leer horario de atención desde configuracion ─────────────────────
        $configs = DB::table('configuracion')
            ->whereIn('clave', ['hora_apertura', 'hora_cierre'])
            ->pluck('valor', 'clave');

        // Parsear HH:mm → solo la hora entera (int)
        $horaApertura = (int) explode(':', $configs->get('hora_apertura', '08:00'))[0];
        $horaCierre   = (int) explode(':', $configs->get('hora_cierre',   '20:00'))[0];

        // Garantizar orden mínimo (apertura < cierre)
        if ($horaCierre <= $horaApertura) {
            $horaCierre = $horaApertura + 1;
        }

        // ── 2. Generar array de todos los slots de hora del horario ─────────────
        // Ejemplo: apertura=09, cierre=20 → ['09:00', '10:00', ..., '20:00']
        $allSlots = [];
        for ($h = $horaApertura; $h <= $horaCierre; $h++) {
            $allSlots[] = str_pad($h, 2, '0', STR_PAD_LEFT) . ':00';
        }

        // ── 3. Consultar ventas reales agrupadas por hora ───────────────────────
        $q = Venta::query()
            ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
            ->selectRaw("TO_CHAR(fecha_hora, 'HH24:00') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
            ->groupByRaw("TO_CHAR(fecha_hora, 'HH24:00')")
            ->orderByRaw("TO_CHAR(fecha_hora, 'HH24:00')");

        $this->aplicarFiltroFecha($q, 'fecha_hora', $inicio, $fin);
        if (!empty($filtros['id_usuario'])) {
            $q->where('id_usuario', (int) $filtros['id_usuario']);
        }

        $rowsActual = $q->get()->keyBy('label');

        // ── 4. Consultar año anterior por hora (si aplica) ──────────────────────
        $rowsYoYMap = collect();
        if ($rangoAnioAnterior) {
            [$inicioYoY, $finYoY] = $rangoAnioAnterior;
            $qYoY = Venta::query()
                ->whereIn('estado', [EstadoVenta::COMPLETADA->value, EstadoVenta::DEVUELTA->value])
                ->selectRaw("TO_CHAR(fecha_hora, 'HH24:00') as label, COUNT(id_venta) as ventas, SUM(total) as monto")
                ->groupByRaw("TO_CHAR(fecha_hora, 'HH24:00')");
            $this->aplicarFiltroFecha($qYoY, 'fecha_hora', $inicioYoY, $finYoY);
            if (!empty($filtros['id_usuario'])) {
                $qYoY->where('id_usuario', (int) $filtros['id_usuario']);
            }
            $rowsYoYMap = $qYoY->get()->keyBy('label');
        }

        // ── 5. Combinar slots del horario con datos reales ──────────────────────
        // Las horas sin ventas obtienen monto=0, ventas=0 (no se omiten).
        return array_map(function (string $slot) use ($rowsActual, $rowsYoYMap) {
            $row    = $rowsActual->get($slot);
            $yoyRow = $rowsYoYMap->get($slot);

            return [
                'label'          => $slot,
                'ventas'         => $row ? (int) $row->ventas : 0,
                'monto'          => $row ? round((float) $row->monto, 2) : 0.0,
                'ventas_anterior'=> $yoyRow ? (int) $yoyRow->ventas : 0,
                'monto_anterior' => $yoyRow ? round((float) $yoyRow->monto, 2) : 0.0,
            ];
        }, $allSlots);
    }

PHPEOF;

// Normalize line endings to match the file
$newMethod = str_replace("\n", $le, $newMethod);

// Perform the replacement
$newContent = str_replace($oldMethodBody, $newMethod, $content);

if ($newContent === $content) {
    echo "ERROR: replacement did not change the content. Old body may not match exactly.\n";
    // Print first 200 chars of old body for debug
    echo "Old body start (hex):\n";
    echo bin2hex(substr($oldMethodBody, 0, 80)) . "\n";
    exit(1);
}

file_put_contents($filePath, $newContent);
echo "SUCCESS: ReporteVentasService.php patched successfully.\n";
echo "New file size: " . strlen($newContent) . " bytes\n";
