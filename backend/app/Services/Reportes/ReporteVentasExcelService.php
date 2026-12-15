<?php

namespace App\Services\Reportes;

use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use Illuminate\Http\Response;

use PhpOffice\PhpSpreadsheet\Worksheet\PageSetup;

class ReporteVentasExcelService
{
    public function export(array $data, string $filename): Response
    {
        $spreadsheet = new Spreadsheet();
        
        $this->buildResumenSheet($spreadsheet, 0, $data);
        $this->buildDistribucionSheet($spreadsheet, 1, $data);
        $this->buildVendedoresSheet($spreadsheet, 2, $data);
        $this->buildTransaccionesSheet($spreadsheet, 3, $data);
        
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

    private function buildResumenSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Evolución y Resumen');

        $kpis = $data['kpis'] ?? [];
        $totVentas = $kpis['total_ventas'] ?? [];
        $tckProm = $kpis['ticket_promedio'] ?? [];
        $anulaciones = $kpis['anulaciones'] ?? [];

        // 1. Resumen Ejecutivo
        $sheet->setCellValue('A1', '1. Resumen Ejecutivo (Ventas)');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14);
        
        $sheet->setCellValue('A2', 'Nota: Este reporte incluye todas las transacciones del período seleccionado. Los filtros de estado y búsqueda de la tabla no se aplican a este documento.');
        $sheet->getStyle('A2')->getFont()->setItalic(true)->getColor()->setRGB('64748B');
        
        $sheet->setCellValue('A4', 'Métrica');
        $sheet->setCellValue('B4', 'Valor Actual');
        $sheet->setCellValue('C4', 'Vs Año Anterior');
        $this->applyHeaderStyle($sheet, 'A4:C4');

        $sheet->setCellValue('A5', 'Total Vendido (Dinero)');
        $sheet->setCellValue('B5', $totVentas['valor'] ?? 0);
        $this->applyCurrencyFormat($sheet, 'B5');
        $sheet->setCellValue('C5', (($totVentas['variacion_anual_pct'] ?? null) !== null) ? $totVentas['variacion_anual_pct'] . '%' : '— sin datos previos');

        $sheet->setCellValue('A6', 'Ventas Realizadas (Cantidad)');
        $sheet->setCellValue('B6', ($totVentas['count'] ?? 0) . ' ventas');
        $sheet->setCellValue('C6', '—');

        $sheet->setCellValue('A7', 'Promedio por Cliente (Ticket)');
        $sheet->setCellValue('B7', $tckProm['valor'] ?? 0);
        $this->applyCurrencyFormat($sheet, 'B7');
        $sheet->setCellValue('C7', (($tckProm['variacion_anual_pct'] ?? null) !== null) ? $tckProm['variacion_anual_pct'] . '%' : '— sin datos previos');

        $sheet->setCellValue('A8', 'Anulaciones');
        $sheet->setCellValue('B8', ($anulaciones['monto'] ?? 0));
        $this->applyCurrencyFormat($sheet, 'B8');
        $sheet->setCellValue('C8', ($anulaciones['count'] ?? 0) . ' anuladas');

        $sheet->getStyle('A4:C8')->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);

        // 2. Evolución Temporal
        $row = 10;
        $sheet->setCellValue("A{$row}", '2. Evolución de Ventas en el Período');
        $sheet->getStyle("A{$row}")->getFont()->setBold(true)->setSize(14);
        $row += 2;
        
        $curva = $data['curva_temporal'] ?? [];
        
        if (empty($curva)) {
            $sheet->setCellValue("A{$row}", 'Sin datos registrados en el período seleccionado.');
            $sheet->mergeCells("A{$row}:C{$row}");
            $sheet->getStyle("A{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        } else {
            $sheet->setCellValue("A{$row}", 'Período');
            $sheet->setCellValue("B{$row}", 'Transacciones');
            $sheet->setCellValue("C{$row}", 'Ingresos (Bs)');
            $this->applyHeaderStyle($sheet, "A{$row}:C{$row}");
            
            $startRow = $row + 1;
            foreach ($curva as $pt) {
                $row++;
                $lbl = $pt['label'] ?? '';
                if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $lbl)) {
                    $lbl = date('d/m/Y', strtotime($lbl));
                }
                $sheet->setCellValue("A{$row}", $lbl);
                $sheet->setCellValue("B{$row}", $pt['ventas'] ?? 0);
                $sheet->setCellValue("C{$row}", $pt['monto'] ?? 0);
                $this->applyCurrencyFormat($sheet, "C{$row}");
            }
            
            // Totales Evolución
            $row++;
            $sheet->setCellValue("A{$row}", 'TOTAL');
            $sheet->setCellValue("B{$row}", "=SUM(B{$startRow}:B" . ($row - 1) . ")");
            $sheet->setCellValue("C{$row}", "=SUM(C{$startRow}:C" . ($row - 1) . ")");
            $this->applyCurrencyFormat($sheet, "C{$row}");
            $sheet->getStyle("A{$row}:C{$row}")->getFont()->setBold(true);
            
            $sheet->getStyle("A" . ($startRow - 1) . ":C{$row}")->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            $this->applyPageSetup($sheet, 3);
            $this->setExplicitWidths($sheet, [
                'A' => 24,
                'B' => 16,
                'C' => 22,
            ]);
        }
    }

    private function buildDistribucionSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Distribución de Ventas');

        $donuts = $data['donuts'] ?? [];
        
        // A. Estados
        $sheet->setCellValue('A1', 'A. Estado de Transacciones');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14);
        
        $row = 3;
        $estados = $donuts['estado_ventas'] ?? [];
        if (empty($estados)) {
            $sheet->setCellValue("A{$row}", 'Sin datos registrados en el período seleccionado.');
            $sheet->mergeCells("A{$row}:B{$row}");
            $sheet->getStyle("A{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $row += 2;
        } else {
            $sheet->setCellValue("A{$row}", 'Estado');
            $sheet->setCellValue("B{$row}", 'Transacciones');
            $sheet->setCellValue("C{$row}", '% del Total');
            $this->applyHeaderStyle($sheet, "A{$row}:C{$row}");
            
            $startRow = $row + 1;
            foreach ($estados as $est) {
                $row++;
                $sheet->setCellValue("A{$row}", ucfirst($est['nombre'] ?? $est['name'] ?? ''));
                $sheet->setCellValue("B{$row}", $est['count'] ?? 0);
                $sheet->setCellValue("C{$row}", str_replace('.', ',', ($est['percent'] ?? 0)) . '%');
            }
            $sheet->getStyle("A" . ($startRow - 1) . ":C{$row}")->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            $row += 3;
        }

        // B. Categorías
        $sheet->setCellValue("A{$row}", 'B. Ventas por Categoría');
        $sheet->getStyle("A{$row}")->getFont()->setBold(true)->setSize(14);
        $row += 2;
        
        $categorias = $donuts['ventas_por_categoria'] ?? [];
        if (empty($categorias)) {
            $sheet->setCellValue("A{$row}", 'Sin datos registrados en el período seleccionado.');
            $sheet->mergeCells("A{$row}:C{$row}");
            $sheet->getStyle("A{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $row += 2;
        } else {
            $sheet->setCellValue("A{$row}", 'Categoría');
            $sheet->setCellValue("B{$row}", 'Ingresos Generados');
            $sheet->setCellValue("C{$row}", '% del Total');
            $this->applyHeaderStyle($sheet, "A{$row}:C{$row}");
            
            $startRow = $row + 1;
            foreach ($categorias as $cat) {
                $row++;
                $sheet->setCellValue("A{$row}", $cat['nombre'] ?? $cat['name'] ?? '');
                $sheet->setCellValue("B{$row}", $cat['monto'] ?? $cat['amount'] ?? 0);
                $this->applyCurrencyFormat($sheet, "B{$row}");
                $sheet->setCellValue("C{$row}", str_replace('.', ',', ($cat['percent'] ?? 0)) . '%');
            }
            
            // Totales Categoría
            $row++;
            $sheet->setCellValue("A{$row}", 'TOTAL');
            $sheet->setCellValue("B{$row}", "=SUM(B{$startRow}:B" . ($row - 1) . ")");
            $this->applyCurrencyFormat($sheet, "B{$row}");
            $sheet->setCellValue("C{$row}", '100,0%');
            $sheet->getStyle("A{$row}:C{$row}")->getFont()->setBold(true);
            
            $sheet->getStyle("A" . ($startRow - 1) . ":C{$row}")->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
        }

        $this->applyPageSetup($sheet);
        $this->setExplicitWidths($sheet, [
            'A' => 32,
            'B' => 20,
            'C' => 16,
        ]);
        $sheet->getStyle('A1:A' . $row)->getAlignment()->setWrapText(true);
    }

    private function buildVendedoresSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Vendedores');

        $sheet->setCellValue('A1', 'GIANNA MODA - DESEMPEÑO POR VENDEDOR');
        $sheet->mergeCells('A1:E1');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14);

        $vendedores = $data['desempeno_vendedores'] ?? [];

        if (empty($vendedores)) {
            $sheet->setCellValue('A3', 'Sin datos de vendedores en el período seleccionado.');
            $sheet->mergeCells('A3:E3');
            $sheet->getStyle('A3')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $lastRow = 3;
        } else {
            $sheet->setCellValue('A3', 'Ranking');
            $sheet->setCellValue('B3', 'Vendedor / Cargo');
            $sheet->setCellValue('C3', 'Ventas');
            $sheet->setCellValue('D3', 'Generado (Bs)');
            $sheet->setCellValue('E3', '% del Total');
            $this->applyHeaderStyle($sheet, 'A3:E3');

            $row = 3;
            $startRow = 4;
            foreach ($vendedores as $idx => $v) {
                $row++;
                $sheet->setCellValue("A{$row}", '#' . ($idx + 1));
                $vendedorLabel = ($v['nombre'] ?? $v['name'] ?? '') . ' (' . ($v['role'] ?? 'Vendedor/a') . ')';
                $sheet->setCellValue("B{$row}", $vendedorLabel);
                $sheet->setCellValue("C{$row}", $v['ventas_count'] ?? $v['salesCount'] ?? 0);
                $sheet->setCellValue("D{$row}", $v['monto'] ?? $v['revenue'] ?? 0);
                $this->applyCurrencyFormat($sheet, "D{$row}");
                $sheet->setCellValue("E{$row}", str_replace('.', ',', ($v['percent'] ?? $v['percentage'] ?? 0)) . '%');
            }

            // Totales
            $row++;
            $sheet->setCellValue("A{$row}", 'TOTAL');
            $sheet->setCellValue("C{$row}", "=SUM(C{$startRow}:C" . ($row - 1) . ")");
            $sheet->setCellValue("D{$row}", "=SUM(D{$startRow}:D" . ($row - 1) . ")");
            $this->applyCurrencyFormat($sheet, "D{$row}");
            $sheet->setCellValue("E{$row}", "100,0%");
            $sheet->getStyle("A{$row}:E{$row}")->getFont()->setBold(true);

            $sheet->getStyle("A3:E{$row}")->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            $sheet->setAutoFilter("A3:E" . ($row - 1));
            $lastRow = $row;
        }

        $this->applyPageSetup($sheet, 3);
        $this->setExplicitWidths($sheet, [
            'A' => 10,
            'B' => 38,
            'C' => 14,
            'D' => 20,
            'E' => 14,
        ]);
        $sheet->getStyle("B4:B{$lastRow}")->getAlignment()->setWrapText(true);
    }

    private function buildTransaccionesSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Transacciones');
        
        $sheet->freezePane('A2');

        $tabla = $data['tabla']['data'] ?? [];

        if (empty($tabla)) {
            $sheet->setCellValue('A1', 'Sin transacciones encontradas en el período seleccionado.');
            $sheet->mergeCells('A1:G1');
            $sheet->getStyle('A1')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $lastRow = 1;
        } else {
            $sheet->setCellValue('A1', 'ID Venta');
            $sheet->setCellValue('B1', 'Numero Boleta');
            $sheet->setCellValue('C1', 'Fecha/Hora');
            $sheet->setCellValue('D1', 'Estado');
            $sheet->setCellValue('E1', 'Vendedor');
            $sheet->setCellValue('F1', 'Subtotal (Bs)');
            $sheet->setCellValue('G1', 'Descuento (Bs)');
            $sheet->setCellValue('H1', 'Total (Bs)');
            $this->applyHeaderStyle($sheet, 'A1:H1');

            $row = 1;
            $startRow = 2;
            foreach ($tabla as $t) {
                $row++;
                $sheet->setCellValue("A{$row}", $t['id_venta'] ?? '');
                $sheet->setCellValue("B{$row}", $t['numero_boleta'] ?? '');
                
                $dateStr = $t['fecha_hora'] ?? $t['date'] ?? null;
                if ($dateStr) {
                    $sheet->setCellValue("C{$row}", date('d/m/Y H:i', strtotime($dateStr)));
                } else {
                    $sheet->setCellValue("C{$row}", '-');
                }
                
                $estadoUi = $t['estado'] === 'completada' ? 'Emitido' 
                          : ($t['estado'] === 'anulada' ? 'Anulado' 
                          : ($t['estado'] === 'devuelta' ? 'Devuelto' 
                          : ucfirst($t['estado'] ?? '')));
                $sheet->setCellValue("D{$row}", $estadoUi);
                $vendedorMetodo = $t['vendedor'] ?? $t['seller'] ?? '-';
                if (!empty($t['metodo_pago']) || !empty($t['paymentMethod'])) {
                    $vendedorMetodo .= ' - ' . ($t['metodo_pago'] ?? $t['paymentMethod']);
                }
                $sheet->setCellValue("E{$row}", $vendedorMetodo);
                $sheet->setCellValue("F{$row}", $t['subtotal'] ?? 0);
                $this->applyCurrencyFormat($sheet, "F{$row}");
                $sheet->setCellValue("G{$row}", $t['descuento'] ?? 0);
                $this->applyCurrencyFormat($sheet, "G{$row}");
                $sheet->setCellValue("H{$row}", $t['total'] ?? 0);
                $this->applyCurrencyFormat($sheet, "H{$row}");

                // Zebra striping
                if ($row % 2 === 0) {
                    $sheet->getStyle("A{$row}:H{$row}")->getFill()
                        ->setFillType(Fill::FILL_SOLID)
                        ->getStartColor()->setARGB('FFF9FAFB');
                }
            }

            // Totales
            $row++;
            $sheet->setCellValue("A{$row}", 'TOTAL');
            $sheet->setCellValue("F{$row}", "=SUM(F{$startRow}:F" . ($row - 1) . ")");
            $this->applyCurrencyFormat($sheet, "F{$row}");
            $sheet->setCellValue("G{$row}", "=SUM(G{$startRow}:G" . ($row - 1) . ")");
            $this->applyCurrencyFormat($sheet, "G{$row}");
            $sheet->setCellValue("H{$row}", "=SUM(H{$startRow}:H" . ($row - 1) . ")");
            $this->applyCurrencyFormat($sheet, "H{$row}");
            
            $sheet->getStyle("A{$row}:H{$row}")->getFont()->setBold(true);
            $sheet->getStyle("A1:H{$row}")->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            $sheet->setAutoFilter("A1:H" . ($row - 1));
            $lastRow = $row;
        }

        $this->applyPageSetup($sheet, 1);
        $this->setExplicitWidths($sheet, [
            'A' => 14,
            'B' => 18,
            'C' => 18,
            'D' => 14,
            'E' => 32,
            'F' => 16,
            'G' => 16,
            'H' => 18,
        ]);
        $sheet->getStyle("E2:E{$lastRow}")->getAlignment()->setWrapText(true);
    }
}
