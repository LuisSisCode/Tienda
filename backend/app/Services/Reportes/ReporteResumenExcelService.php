<?php

namespace App\Services\Reportes;

use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use Illuminate\Http\Response;

use PhpOffice\PhpSpreadsheet\Worksheet\PageSetup;

class ReporteResumenExcelService
{
    public function export(array $data, string $filename): Response
    {
        $spreadsheet = new Spreadsheet();
        
        $this->buildResumenSheet($spreadsheet, 0, $data);
        $this->buildComparativaSheet($spreadsheet, 1, $data);
        $this->buildTopProductosSheet($spreadsheet, 2, $data);
        $this->buildVendedoresSheet($spreadsheet, 3, $data);
        
        $spreadsheet->setActiveSheetIndex(0);
        
        $writer = new Xlsx($spreadsheet);
        $tempFile = tempnam(sys_get_temp_dir(), 'excel');
        $writer->save($tempFile);
        $content = file_get_contents($tempFile);
        unlink($tempFile);
        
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
        $sheet->setShowGridlines(true);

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

    private function applyHeaderStyle($sheet, $range)
    {
        $sheet->getStyle($range)->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'color' => ['rgb' => '1E3A8A']],
            'alignment' => [
                'vertical' => Alignment::VERTICAL_CENTER,
                'horizontal' => Alignment::HORIZONTAL_CENTER,
            ],
            'borders' => [
                'allBorders' => [
                    'borderStyle' => Border::BORDER_THIN,
                    'color' => ['argb' => 'FF000000'],
                ],
            ],
        ]);
    }

    private function applyCurrencyFormat($sheet, $range)
    {
        $sheet->getStyle($range)->getNumberFormat()->setFormatCode('[$Bs-es-BO] #,##0.00');
    }

    private function buildMetadata($sheet, $data, $title, $maxCol)
    {
        $sheet->setCellValue('A1', 'GIANNA MODA - ' . strtoupper($title));
        $sheet->mergeCells('A1:' . $maxCol . '1');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14);
        
        $sheet->setCellValue('A2', 'Período: ' . ($data['periodo_legible'] ?? 'General'));
        $sheet->setCellValue('A3', 'Fecha de emisión: ' . now()->format('d/m/Y H:i'));
        $sheet->setCellValue('A4', 'Usuario: ' . ($data['usuario_exporta'] ?? 'Sistema'));
        
        $sheet->getStyle('A2:A4')->getFont()->setBold(true);
    }

    private function buildResumenSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->setActiveSheetIndex($index);
        $sheet->setTitle('Resumen Ejecutivo');

        $this->buildMetadata($sheet, $data, 'REPORTE GENERAL DE ANÁLISIS', 'D');

        $sheet->setCellValue('A6', 'Métrica');
        $sheet->setCellValue('B6', 'Monto');
        $sheet->setCellValue('C6', 'Mismo Período Año Anterior');
        $sheet->setCellValue('D6', 'Variación');

        $this->applyHeaderStyle($sheet, 'A6:D6');

        $kpis = $data['kpis'] ?? [];
        
        $metrics = [
            [
                'label' => 'Utilidad Operativa Comercial',
                'amount' => $kpis['utilidad_neta']['amount'] ?? 0,
                'prev' => $kpis['utilidad_neta']['amount_prev_year'] ?? 0,
                'var' => $kpis['utilidad_neta']['variacion_anual_pct'] ?? null
            ],
            [
                'label' => 'Dinero Ingresado (Ventas + Alquileres)',
                'amount' => $kpis['ingresos_totales']['amount'] ?? 0,
                'prev' => $kpis['ingresos_totales']['amount_prev_year'] ?? 0,
                'var' => $kpis['ingresos_totales']['variacion_anual_pct'] ?? null
            ],
            [
                'label' => 'Gastos del Negocio (Egresos Operativos)',
                'amount' => $kpis['gastos_totales']['amount'] ?? 0,
                'prev' => $kpis['gastos_totales']['amount_prev_year'] ?? 0,
                'var' => $kpis['gastos_totales']['variacion_anual_pct'] ?? null
            ],
            [
                'label' => 'Dinero de Alquileres (Solo Alquileres y Multas)',
                'amount' => $kpis['rendimiento_alquileres']['amount'] ?? 0,
                'prev' => $kpis['rendimiento_alquileres']['amount_prev_year'] ?? 0,
                'var' => null
            ],
        ];

        $row = 7;
        foreach ($metrics as $m) {
            $sheet->setCellValue('A' . $row, $m['label']);
            $sheet->setCellValue('B' . $row, $m['amount']);
            
            if ($m['var'] !== null) {
                $sheet->setCellValue('C' . $row, $m['prev']);
                $sheet->setCellValue('D' . $row, ($m['var'] > 0 ? '+' : '') . $m['var'] . '%');
            } else {
                $sheet->setCellValue('C' . $row, '—');
                $sheet->setCellValue('D' . $row, '— sin datos previos');
            }
            $row++;
        }

        $this->applyCurrencyFormat($sheet, 'B7:C' . ($row - 1));
        
        $sheet->getStyle('A7:D' . ($row - 1))->applyFromArray([
            'borders' => [
                'allBorders' => [
                    'borderStyle' => Border::BORDER_THIN,
                    'color' => ['argb' => 'FF000000'],
                ],
            ],
        ]);

        $this->applyPageSetup($sheet, 6);
        $this->setExplicitWidths($sheet, [
            'A' => 45,
            'B' => 16,
            'C' => 25,
            'D' => 22,
        ]);
        $sheet->getStyle('A7:A' . ($row - 1))->getAlignment()->setWrapText(true);
    }

    private function buildComparativaSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Comparativa Mensual');

        $this->buildMetadata($sheet, $data, 'COMPARATIVA DE INGRESOS POR MES', 'F');

        $sheet->setCellValue('A6', 'Mes');
        $sheet->setCellValue('B6', 'Ventas');
        $sheet->setCellValue('C6', 'Alquileres');
        $sheet->setCellValue('D6', 'Total Actual');
        $sheet->setCellValue('E6', 'Mismo Mes Año Anterior');
        $sheet->setCellValue('F6', 'Variación %');

        $this->applyHeaderStyle($sheet, 'A6:F6');

        $evolucion = $data['evolucion_comercial'] ?? [];
        $row = 7;

        if (empty($evolucion)) {
            $sheet->setCellValue('A7', 'Sin datos registrados en el período seleccionado');
            $sheet->mergeCells('A7:F7');
            $sheet->getStyle('A7')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        } else {
            foreach ($evolucion as $item) {
                $ventas = $item['ventas'] ?? 0;
                $alquileres = $item['alquileres'] ?? 0;
                $totalActual = $ventas + $alquileres;
                $totalAnterior = $item['total_anio_anterior'] ?? 0;

                $sheet->setCellValue('A' . $row, $item['mes'] ?? 'Mes');
                $sheet->setCellValue('B' . $row, $ventas);
                $sheet->setCellValue('C' . $row, $alquileres);
                $sheet->setCellValue('D' . $row, $totalActual);
                
                if ($totalAnterior > 0) {
                    $sheet->setCellValue('E' . $row, $totalAnterior);
                    $var = (($totalActual - $totalAnterior) / $totalAnterior) * 100;
                    $sheet->setCellValue('F' . $row, ($var >= 0 ? '+' : '') . round($var, 1) . '%');
                } else {
                    $sheet->setCellValue('E' . $row, '—');
                    $sheet->setCellValue('F' . $row, '— sin datos previos');
                }
                $row++;
            }

            if ($row > 7) {
                $sheet->setCellValue('A' . $row, 'TOTALES');
                $sheet->setCellValue('B' . $row, '=SUM(B7:B' . ($row - 1) . ')');
                $sheet->setCellValue('C' . $row, '=SUM(C7:C' . ($row - 1) . ')');
                $sheet->setCellValue('D' . $row, '=SUM(D7:D' . ($row - 1) . ')');
                $sheet->setCellValue('E' . $row, '=SUM(E7:E' . ($row - 1) . ')');
                
                $sheet->getStyle('A' . $row . ':F' . $row)->getFont()->setBold(true);
                $this->applyCurrencyFormat($sheet, 'B7:E' . $row);
                
                $sheet->setAutoFilter('A6:F' . ($row - 1));
            }
        }

        $lastRow = empty($evolucion) ? 7 : $row;
        $sheet->getStyle('A6:F' . $lastRow)->applyFromArray([
            'borders' => [
                'allBorders' => [
                    'borderStyle' => Border::BORDER_THIN,
                    'color' => ['argb' => 'FF000000'],
                ],
            ],
        ]);

        $this->applyPageSetup($sheet, 6);
        $this->setExplicitWidths($sheet, [
            'A' => 18,
            'B' => 16,
            'C' => 16,
            'D' => 18,
            'E' => 25,
            'F' => 20,
        ]);
    }

    private function buildTopProductosSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Top Productos');

        $this->buildMetadata($sheet, $data, 'TOP PRODUCTOS MÁS DEMANDADOS', 'F');

        $productos = $data['top_productos'] ?? [];

        if (empty($productos)) {
            $sheet->setCellValue('A6', 'No hay productos vendidos registrados en el período seleccionado.');
            $sheet->mergeCells('A6:F6');
            $sheet->getStyle('A6')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $lastRow = 6;
        } else {
            $sheet->setCellValue('A6', 'Ranking');
            $sheet->setCellValue('B6', 'Producto');
            $sheet->setCellValue('C6', 'Categoría');
            $sheet->setCellValue('D6', 'Unidades');
            $sheet->setCellValue('E6', 'Ingresos');
            $sheet->setCellValue('F6', '% del Total');
            $this->applyHeaderStyle($sheet, 'A6:F6');

            $row = 7;
            foreach ($productos as $i => $item) {
                $sheet->setCellValue('A' . $row, $i + 1);
                $sheet->setCellValue('B' . $row, $item['name'] ?? '');
                $sheet->setCellValue('C' . $row, $item['category'] ?? '');
                $sheet->setCellValue('D' . $row, $item['units'] ?? 0);
                $sheet->setCellValue('E' . $row, $item['revenue'] ?? 0);
                $sheet->setCellValue('F' . $row, round($item['porcentaje_total'] ?? 0, 1) . '%');
                $row++;
            }

            $sheet->setCellValue('A' . $row, 'TOTALES');
            $sheet->mergeCells('A' . $row . ':C' . $row);
            $sheet->setCellValue('D' . $row, '=SUM(D7:D' . ($row - 1) . ')');
            $sheet->setCellValue('E' . $row, '=SUM(E7:E' . ($row - 1) . ')');
            $sheet->setCellValue('F' . $row, '100,0%');
            
            $sheet->getStyle('A' . $row . ':F' . $row)->getFont()->setBold(true);
            $this->applyCurrencyFormat($sheet, 'E7:E' . $row);
            
            $sheet->setAutoFilter('A6:F' . ($row - 1));
            $lastRow = $row;
        }

        $sheet->getStyle('A6:F' . $lastRow)->applyFromArray([
            'borders' => [
                'allBorders' => [
                    'borderStyle' => Border::BORDER_THIN,
                    'color' => ['argb' => 'FF000000'],
                ],
            ],
        ]);

        $this->applyPageSetup($sheet, 6);
        $this->setExplicitWidths($sheet, [
            'A' => 10,
            'B' => 38,
            'C' => 22,
            'D' => 14,
            'E' => 18,
            'F' => 14,
        ]);
        $sheet->getStyle('B7:C' . $lastRow)->getAlignment()->setWrapText(true);
    }

    private function buildVendedoresSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Ventas por Vendedor');

        $this->buildMetadata($sheet, $data, 'VENTAS POR VENDEDOR', 'E');

        $vendedores = $data['desempeno_vendedores'] ?? [];

        if (empty($vendedores)) {
            $sheet->setCellValue('A6', 'No hay ventas por vendedor registradas en el período seleccionado.');
            $sheet->mergeCells('A6:E6');
            $sheet->getStyle('A6')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $lastRow = 6;
        } else {
            $sheet->setCellValue('A6', 'Vendedor');
            $sheet->setCellValue('B6', 'Cargo');
            $sheet->setCellValue('C6', 'Transacciones');
            $sheet->setCellValue('D6', 'Ingresos Generados');
            $sheet->setCellValue('E6', '% del Total');
            $this->applyHeaderStyle($sheet, 'A6:E6');

            $row = 7;
            foreach ($vendedores as $item) {
                $sheet->setCellValue('A' . $row, $item['name'] ?? '');
                $sheet->setCellValue('B' . $row, $item['role'] ?? '');
                $sheet->setCellValue('C' . $row, $item['salesCount'] ?? 0);
                $sheet->setCellValue('D' . $row, $item['revenue'] ?? 0);
                $sheet->setCellValue('E' . $row, round($item['percentage'] ?? 0, 1) . '%');
                $row++;
            }

            $sheet->setCellValue('A' . $row, 'TOTALES');
            $sheet->mergeCells('A' . $row . ':B' . $row);
            $sheet->setCellValue('C' . $row, '=SUM(C7:C' . ($row - 1) . ')');
            $sheet->setCellValue('D' . $row, '=SUM(D7:D' . ($row - 1) . ')');
            $sheet->setCellValue('E' . $row, '100,0%');
            
            $sheet->getStyle('A' . $row . ':E' . $row)->getFont()->setBold(true);
            $this->applyCurrencyFormat($sheet, 'D7:D' . $row);
            
            $sheet->setAutoFilter('A6:E' . ($row - 1));
            $lastRow = $row;
        }

        $sheet->getStyle('A6:E' . $lastRow)->applyFromArray([
            'borders' => [
                'allBorders' => [
                    'borderStyle' => Border::BORDER_THIN,
                    'color' => ['argb' => 'FF000000'],
                ],
            ],
        ]);

        $this->applyPageSetup($sheet, 6);
        $this->setExplicitWidths($sheet, [
            'A' => 32,
            'B' => 20,
            'C' => 16,
            'D' => 20,
            'E' => 14,
        ]);
        $sheet->getStyle('A7:B' . $lastRow)->getAlignment()->setWrapText(true);
    }
}
