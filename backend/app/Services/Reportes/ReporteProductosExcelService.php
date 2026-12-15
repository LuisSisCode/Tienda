<?php

namespace App\Services\Reportes;

use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Worksheet\PageSetup;
use Illuminate\Http\Response;

class ReporteProductosExcelService
{
    public function export(array $data, string $filename): Response
    {
        $spreadsheet = new Spreadsheet();
        
        $this->buildResumenSheet($spreadsheet, 0, $data);
        $this->buildCatalogoSheet($spreadsheet, 1, $data);
        $this->buildTopProductosSheet($spreadsheet, 2, $data);
        $this->buildAlertasStockSheet($spreadsheet, 3, $data);
        $this->buildDistribucionesSheet($spreadsheet, 4, $data);
        
        $spreadsheet->setActiveSheetIndex(0);
        
        $writer = new Xlsx($spreadsheet);
        $tempFile = tempnam(sys_get_temp_dir(), 'excel');
        $writer->save($tempFile);
        $content = file_get_contents($tempFile);
        @unlink($tempFile);
        
        return new Response($content, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="' . $filename . '"',
            'Access-Control-Expose-Headers' => 'Content-Disposition',
        ]);
    }

    private function applyPageSetup($sheet, ?int $repeatHeaderRow = null)
    {
        $sheet->getPageSetup()->setOrientation(PageSetup::ORIENTATION_LANDSCAPE);
        $sheet->getPageSetup()->setPaperSize(PageSetup::PAPERSIZE_LETTER);
        $sheet->getPageSetup()->setFitToWidth(1);
        $sheet->getPageSetup()->setFitToHeight(0);

        if ($repeatHeaderRow !== null) {
            $sheet->getPageSetup()->setRowsToRepeatAtTopByStartAndEnd($repeatHeaderRow, $repeatHeaderRow);
        }

        $sheet->getPageMargins()->setTop(0.5);
        $sheet->getPageMargins()->setBottom(0.5);
        $sheet->getPageMargins()->setLeft(0.4);
        $sheet->getPageMargins()->setRight(0.4);
    }

    private function setExplicitWidths($sheet, array $widths)
    {
        foreach ($widths as $col => $w) {
            $sheet->getColumnDimension($col)->setAutoSize(false);
            $sheet->getColumnDimension($col)->setWidth($w);
        }
    }

    private function applyHeaderStyle($sheet, $range, $bgColor = '1E3A8A')
    {
        $sheet->getStyle($range)->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'color' => ['rgb' => $bgColor]],
            'alignment' => [
                'vertical' => Alignment::VERTICAL_CENTER,
                'horizontal' => Alignment::HORIZONTAL_CENTER,
                'wrapText' => true,
            ],
            'borders' => [
                'allBorders' => [
                    'borderStyle' => Border::BORDER_THIN,
                    'color' => ['argb' => 'FFCBD5E1'],
                ],
            ],
        ]);
    }

    private function applyCurrencyFormat($sheet, $range)
    {
        $sheet->getStyle($range)->getNumberFormat()->setFormatCode('[$Bs-es-BO] #,##0.00');
    }

    private function applyPercentFormat($sheet, $range)
    {
        $sheet->getStyle($range)->getNumberFormat()->setFormatCode('0.00%');
    }

    private function buildResumenSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Resumen');
        $this->applyPageSetup($sheet);

        $kpis = $data['kpis'] ?? [];
        $utilidad  = $kpis['utilidad_total'] ?? $kpis['utilidad_neta'] ?? [];
        $ingresos  = $kpis['ingresos_totales'] ?? [];
        $margen    = $kpis['margen_ponderado'] ?? $kpis['margen_promedio'] ?? [];
        $modelos   = $kpis['productos_activos'] ?? [];
        $stockBajo = $kpis['stock_bajo'] ?? [];
        $agotados  = $kpis['productos_agotados'] ?? $kpis['stock_agotado'] ?? [];
        $saludCosteo = $kpis['salud_costeo'] ?? $kpis['costeo_auditoria'] ?? [];

        // Encabezados de Marca y Metadatos
        $sheet->setCellValue('A1', 'GIANNA MODA — Reporte de Productos e Inventario');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14)->setColor(new \PhpOffice\PhpSpreadsheet\Style\Color('1E3A8A'));
        
        $metaStr = 'Período: ' . ($data['periodo_legible'] ?? 'Este mes') . ' | Categoría: ' . ($data['categoria_legible'] ?? 'Todas las categorías') . ' | Emisión: ' . date('d/m/Y H:i') . ' | Usuario: ' . ($data['usuario_exporta'] ?? 'Admin Giana');
        $sheet->setCellValue('A2', $metaStr);
        $sheet->getStyle('A2')->getFont()->setBold(true)->getColor()->setRGB('334155');

        $sheet->setCellValue('A3', 'Nota: Este reporte incluye todos los productos del período y la categoría seleccionados. Los filtros locales de la tabla en pantalla no se aplican a este documento.');
        $sheet->getStyle('A3')->getFont()->setItalic(true)->getColor()->setRGB('64748B');
        
        $sheet->setCellValue('A5', '1. Resumen Ejecutivo (Métricas Principales)');
        $sheet->getStyle('A5')->getFont()->setBold(true)->setSize(12);

        $sheet->setCellValue('A6', 'Métrica');
        $sheet->setCellValue('B6', 'Valor Actual');
        $sheet->setCellValue('C6', 'Vs Período Anterior');
        $this->applyHeaderStyle($sheet, 'A6:C6', '1E3A8A');

        $sheet->setCellValue('A7', 'Ganancia de Productos (Utilidad Bruta)');
        $sheet->setCellValue('B7', $utilidad['valor'] ?? 0);
        $this->applyCurrencyFormat($sheet, 'B7');
        $sheet->setCellValue('C7', (($utilidad['variacion_pct'] ?? null) !== null) ? ($utilidad['variacion_pct'] / 100) : '—');
        if (($utilidad['variacion_pct'] ?? null) !== null) $this->applyPercentFormat($sheet, 'C7');

        $sheet->setCellValue('A8', 'Ventas Catálogo (Facturación)');
        $sheet->setCellValue('B8', $ingresos['valor'] ?? 0);
        $this->applyCurrencyFormat($sheet, 'B8');
        if (($ingresos['variacion_anual_pct'] ?? null) !== null) {
            $sheet->setCellValue('C8', ($ingresos['variacion_anual_pct'] / 100));
            $this->applyPercentFormat($sheet, 'C8');
        } elseif (($ingresos['variacion_pct'] ?? null) !== null) {
            $sheet->setCellValue('C8', ($ingresos['variacion_pct'] / 100));
            $this->applyPercentFormat($sheet, 'C8');
        } else {
            $sheet->setCellValue('C8', '—');
        }

        $sheet->setCellValue('A9', '% Ganancia (Margen Comercial Ponderado)');
        $sheet->setCellValue('B9', ($margen['valor'] ?? 0) / 100);
        $this->applyPercentFormat($sheet, 'B9');
        $sheet->setCellValue('C9', (($margen['variacion_pct'] ?? null) !== null) ? ($margen['variacion_pct'] / 100) : '—');
        if (($margen['variacion_pct'] ?? null) !== null) $this->applyPercentFormat($sheet, 'C9');

        $sheet->setCellValue('A10', 'Modelos Activos');
        $sheet->setCellValue('B10', ($modelos['valor'] ?? 0) . ' productos');
        $sheet->setCellValue('C10', (($modelos['variacion_pct'] ?? null) !== null) ? ($modelos['variacion_pct'] / 100) : '—');
        if (($modelos['variacion_pct'] ?? null) !== null) $this->applyPercentFormat($sheet, 'C10');

        $sheet->setCellValue('A11', 'Stock Crítico');
        $sheet->setCellValue('B11', ($stockBajo['valor'] ?? 0) . ' por agotar');
        $sheet->setCellValue('C11', ($agotados['valor'] ?? 0) . ' sin stock');

        // Bordes para el cuadro de Resumen
        $sheet->getStyle('A6:C11')->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN)->getColor()->setRGB('CBD5E1');

        if (($saludCosteo['unidades_sin_costo'] ?? 0) > 0) {
            $sheet->setCellValue('A13', '⚠️ ADVERTENCIA: ' . $saludCosteo['unidades_sin_costo'] . ' unidad(es) vendida(s) sin costo registrado en este período. Su utilidad se contabiliza como cero y el margen comercial real puede ser mayor.');
            $sheet->getStyle('A13')->getFont()->setBold(true)->getColor()->setRGB('991B1B');
        }

        $this->setExplicitWidths($sheet, [
            'A' => 45,
            'B' => 22,
            'C' => 22,
        ]);
    }

    private function buildCatalogoSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Catálogo de Productos');
        $this->applyPageSetup($sheet, 4);

        $tablaData = $data['tabla']['data'] ?? [];

        $sheet->setCellValue('A1', 'GIANNA MODA — Catálogo General de Productos');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(12);

        $sheet->setCellValue('A2', 'Período: ' . ($data['periodo_legible'] ?? 'Este mes') . ' | Categoría: ' . ($data['categoria_legible'] ?? 'Todas las categorías'));
        $sheet->getStyle('A2')->getFont()->setItalic(true);

        // 12 columnas optimizadas (Se eliminaron ID Producto interno redundante y Estado Stock)
        $headers = [
            'A4' => 'Código/SKU',
            'B4' => 'Producto',
            'C4' => 'Categoría',
            'D4' => 'Marca',
            'E4' => 'Manejo',
            'F4' => 'Stock',
            'G4' => 'Mínimo',
            'H4' => 'Precio (Bs)',
            'I4' => 'Vendidos',
            'J4' => 'Ingresos (Bs)',
            'K4' => 'Utilidad (Bs)',
            'L4' => 'Margen %',
        ];

        foreach ($headers as $cell => $text) {
            $sheet->setCellValue($cell, $text);
        }
        $this->applyHeaderStyle($sheet, 'A4:L4', '1E3A8A');

        $row = 5;
        foreach ($tablaData as $p) {
            $isEven = ($row % 2 === 0);
            $sheet->setCellValue("A{$row}", $p['codigo_barras'] ?? 'Sin código');
            $sheet->setCellValue("B{$row}", $p['nombre'] ?? '');
            $sheet->setCellValue("C{$row}", $p['categoria'] ?? 'Sin categoría');
            $sheet->setCellValue("D{$row}", $p['marca'] ?? 'Sin marca');
            $sheet->setCellValue("E{$row}", ($p['tipo_manejo'] === 'pieza_unica') ? 'Pieza Única' : 'Por Stock');
            $sheet->setCellValue("F{$row}", (int) ($p['stock_actual'] ?? 0));
            $sheet->setCellValue("G{$row}", (int) ($p['stock_minimo'] ?? 0));
            $sheet->setCellValue("H{$row}", (float) ($p['precio_venta'] ?? 0));
            $sheet->setCellValue("I{$row}", (int) ($p['unidades_vendidas'] ?? 0));
            $sheet->setCellValue("J{$row}", (float) ($p['ingresos'] ?? 0));
            $sheet->setCellValue("K{$row}", (float) ($p['utilidad'] ?? 0));
            $sheet->setCellValue("L{$row}", ($p['margen_pct'] ?? 0) / 100);

            // Ajustes de formato y alineación
            $sheet->getStyle("B{$row}")->getAlignment()->setWrapText(true);
            $sheet->getStyle("F{$row}:G{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("I{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);

            $this->applyCurrencyFormat($sheet, "H{$row}");
            $this->applyCurrencyFormat($sheet, "J{$row}");
            $this->applyCurrencyFormat($sheet, "K{$row}");
            $this->applyPercentFormat($sheet, "L{$row}");

            if ($isEven) {
                $sheet->getStyle("A{$row}:L{$row}")->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB('F8FAFC');
            }

            $row++;
        }

        $lastRow = $row;
        $firstDataRow = 5;
        $prevRow = $lastRow - 1;

        if ($prevRow >= $firstDataRow) {
            $sheet->setCellValue("A{$lastRow}", 'TOTALES ACUMULADOS');
            $sheet->mergeCells("A{$lastRow}:E{$lastRow}");
            $sheet->getStyle("A{$lastRow}")->getFont()->setBold(true);
            $sheet->getStyle("A{$lastRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);

            $sheet->setCellValue("F{$lastRow}", "=SUM(F{$firstDataRow}:F{$prevRow})");
            $sheet->setCellValue("I{$lastRow}", "=SUM(I{$firstDataRow}:I{$prevRow})");
            $sheet->setCellValue("J{$lastRow}", "=SUM(J{$firstDataRow}:J{$prevRow})");
            $sheet->setCellValue("K{$lastRow}", "=SUM(K{$firstDataRow}:K{$prevRow})");
            $sheet->setCellValue("L{$lastRow}", "=IF(J{$lastRow}>0, K{$lastRow}/J{$lastRow}, 0)");

            $sheet->getStyle("F{$lastRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("I{$lastRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $this->applyCurrencyFormat($sheet, "J{$lastRow}");
            $this->applyCurrencyFormat($sheet, "K{$lastRow}");
            $this->applyPercentFormat($sheet, "L{$lastRow}");

            $sheet->getStyle("A{$lastRow}:L{$lastRow}")->applyFromArray([
                'font' => ['bold' => true],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'color' => ['rgb' => 'E2E8F0']],
                'borders' => [
                    'top' => ['borderStyle' => Border::BORDER_THIN],
                    'bottom' => ['borderStyle' => Border::BORDER_DOUBLE],
                ],
            ]);
        }

        $sheet->freezePane('A5');
        $sheet->setAutoFilter('A4:L4');

        $this->setExplicitWidths($sheet, [
            'A' => 16, // Código/SKU
            'B' => 36, // Producto (WrapText)
            'C' => 16, // Categoría
            'D' => 14, // Marca
            'E' => 12, // Manejo
            'F' => 9,  // Stock
            'G' => 9,  // Mínimo
            'H' => 13, // Precio (Bs)
            'I' => 10, // Vendidos
            'J' => 14, // Ingresos (Bs)
            'K' => 14, // Utilidad (Bs)
            'L' => 10, // Margen %
        ]);
    }

    private function buildTopProductosSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Top Productos');
        $this->applyPageSetup($sheet, 3);

        $topList = $data['top_productos']['por_ingresos'] ?? [];

        $sheet->setCellValue('A1', 'GIANNA MODA — Top Productos Más Demandados');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(12);

        $headers = [
            'A3' => '#',
            'B3' => 'Producto',
            'C3' => 'Categoría',
            'D3' => 'Manejo',
            'E3' => 'Vendidos',
            'F3' => 'Ingresos (Bs)',
            'G3' => 'Utilidad (Bs)',
            'H3' => 'Margen %',
        ];

        foreach ($headers as $cell => $text) {
            $sheet->setCellValue($cell, $text);
        }
        $this->applyHeaderStyle($sheet, 'A3:H3', '1E3A8A');

        $row = 4;
        foreach ($topList as $idx => $p) {
            $sheet->setCellValue("A{$row}", $idx + 1);
            $sheet->setCellValue("B{$row}", $p['nombre'] ?? '');
            $sheet->setCellValue("C{$row}", $p['categoria'] ?? '');
            $sheet->setCellValue("D{$row}", ($p['tipo_manejo'] === 'pieza_unica') ? 'Pieza Única' : 'Por Stock');
            $sheet->setCellValue("E{$row}", (int) ($p['unidades_vendidas'] ?? 0));
            $sheet->setCellValue("F{$row}", (float) ($p['ingresos'] ?? 0));
            $sheet->setCellValue("G{$row}", (float) ($p['utilidad'] ?? 0));
            $sheet->setCellValue("H{$row}", ($p['margen_pct'] ?? 0) / 100);

            $sheet->getStyle("B{$row}")->getAlignment()->setWrapText(true);
            $sheet->getStyle("A{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("E{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);

            $this->applyCurrencyFormat($sheet, "F{$row}");
            $this->applyCurrencyFormat($sheet, "G{$row}");
            $this->applyPercentFormat($sheet, "H{$row}");

            $row++;
        }

        $sheet->freezePane('A4');
        $this->setExplicitWidths($sheet, [
            'A' => 6,  // #
            'B' => 36, // Producto
            'C' => 16, // Categoría
            'D' => 12, // Manejo
            'E' => 10, // Vendidos
            'F' => 14, // Ingresos (Bs)
            'G' => 14, // Utilidad (Bs)
            'H' => 10, // Margen %
        ]);
    }

    private function buildAlertasStockSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Alertas de Stock');
        $this->applyPageSetup($sheet, 3);

        $alertas = $data['alertas_stock'] ?? [];

        $sheet->setCellValue('A1', 'GIANNA MODA — Alertas de Stock (Reposición Sugerida)');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(12);

        $headers = [
            'A3' => '#',
            'B3' => 'Código/SKU',
            'C3' => 'Producto',
            'D3' => 'Categoría',
            'E3' => 'Stock',
            'F3' => 'Mínimo',
            'G3' => 'Estado',
        ];

        foreach ($headers as $cell => $text) {
            $sheet->setCellValue($cell, $text);
        }
        $this->applyHeaderStyle($sheet, 'A3:G3', 'B91C1C'); // Rojo alerta

        $row = 4;
        foreach ($alertas as $idx => $al) {
            $sheet->setCellValue("A{$row}", $idx + 1);
            $sheet->setCellValue("B{$row}", $al['codigo_barras'] ?? 'Sin código');
            $sheet->setCellValue("C{$row}", $al['nombre'] ?? '');
            $sheet->setCellValue("D{$row}", $al['categoria'] ?? '');
            $sheet->setCellValue("E{$row}", (int) ($al['stock_actual'] ?? 0));
            $sheet->setCellValue("F{$row}", (int) ($al['stock_minimo'] ?? 0));
            $sheet->setCellValue("G{$row}", ucfirst($al['estado_stock'] ?? 'normal'));

            $sheet->getStyle("C{$row}")->getAlignment()->setWrapText(true);
            $sheet->getStyle("A{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $sheet->getStyle("E{$row}:F{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);

            $row++;
        }

        $sheet->freezePane('A4');
        $this->setExplicitWidths($sheet, [
            'A' => 6,  // #
            'B' => 16, // Código/SKU
            'C' => 36, // Producto
            'D' => 16, // Categoría
            'E' => 10, // Stock
            'F' => 10, // Mínimo
            'G' => 12, // Estado
        ]);
    }

    private function buildDistribucionesSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Distribuciones');
        $this->applyPageSetup($sheet);

        $donuts = $data['donuts']['distribucion_talla_color'] ?? [];
        $tallas  = $donuts['tallas'] ?? [];
        $colores = $donuts['colores'] ?? [];

        // 1. Distribución por Talla
        $sheet->setCellValue('A1', 'Distribución por Talla');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(12);

        $sheet->setCellValue('A2', 'Talla');
        $sheet->setCellValue('B2', 'Unidades');
        $sheet->setCellValue('C2', '% del Total');
        $this->applyHeaderStyle($sheet, 'A2:C2', '1E3A8A');

        $row = 3;
        foreach ($tallas as $t) {
            $sheet->setCellValue("A{$row}", $t['label'] ?? '');
            $sheet->setCellValue("B{$row}", (int) ($t['count'] ?? 0));
            $sheet->setCellValue("C{$row}", ($t['percent'] ?? 0) / 100);
            $sheet->getStyle("B{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $this->applyPercentFormat($sheet, "C{$row}");
            $row++;
        }

        // 2. Distribución por Color
        $rowColorStart = $row + 2;
        $sheet->setCellValue("A{$rowColorStart}", 'Distribución por Color');
        $sheet->getStyle("A{$rowColorStart}")->getFont()->setBold(true)->setSize(12);

        $rowHeader = $rowColorStart + 1;
        $sheet->setCellValue("A{$rowHeader}", 'Color');
        $sheet->setCellValue("B{$rowHeader}", 'Unidades');
        $sheet->setCellValue("C{$rowHeader}", '% del Total');
        $this->applyHeaderStyle($sheet, "A{$rowHeader}:C{$rowHeader}", '1E3A8A');

        $rowC = $rowHeader + 1;
        foreach ($colores as $c) {
            $sheet->setCellValue("A{$rowC}", $c['label'] ?? '');
            $sheet->setCellValue("B{$rowC}", (int) ($c['count'] ?? 0));
            $sheet->setCellValue("C{$rowC}", ($c['percent'] ?? 0) / 100);
            $sheet->getStyle("B{$rowC}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $this->applyPercentFormat($sheet, "C{$rowC}");
            $rowC++;
        }

        $this->setExplicitWidths($sheet, [
            'A' => 16, // Talla / Color
            'B' => 12, // Unidades
            'C' => 14, // % del Total
        ]);
    }
}
