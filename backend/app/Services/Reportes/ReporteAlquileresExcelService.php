<?php

namespace App\Services\Reportes;

use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use Illuminate\Http\Response;

use PhpOffice\PhpSpreadsheet\Worksheet\PageSetup;

class ReporteAlquileresExcelService
{
    public function export(array $data, string $filename): Response
    {
        $spreadsheet = new Spreadsheet();
        
        $this->buildResumenSheet($spreadsheet, 0, $data);
        $this->buildHistorialSheet($spreadsheet, 1, $data);
        $this->buildAtrasadosSheet($spreadsheet, 2, $data);
        $this->buildProximasSheet($spreadsheet, 3, $data);
        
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
            'fill' => ['fillType' => Fill::FILL_SOLID, 'color' => ['rgb' => '047857']], // Emerald header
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
        $sheet->setTitle('Resumen');

        $kpis = $data['kpis'] ?? [];
        $ingresos   = $kpis['ingresos'] ?? [];
        $activos    = $kpis['activos'] ?? [];
        $atrasados  = $kpis['atrasados'] ?? [];
        $multas     = $kpis['multas'] ?? [];
        $ticketProm = $kpis['ticket_promedio'] ?? [];

        // 1. Resumen Ejecutivo
        $sheet->setCellValue('A1', 'GIANNA MODA — Reporte de Alquileres');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14);
        
        $metaStr = 'Período: ' . ($data['periodo_legible'] ?? 'General') . ' | Fecha de emisión: ' . date('d/m/Y H:i') . ' | Usuario: ' . ($data['usuario_exporta'] ?? 'Admin Giana');
        $sheet->setCellValue('A2', $metaStr);
        $sheet->getStyle('A2')->getFont()->setBold(true)->getColor()->setRGB('334155');

        $sheet->setCellValue('A3', 'Nota: Este reporte incluye todos los alquileres del período seleccionado. Los filtros locales de la tabla en pantalla no se aplican a este documento.');
        $sheet->getStyle('A3')->getFont()->setItalic(true)->getColor()->setRGB('64748B');
        
        $sheet->setCellValue('A5', '1. Resumen Ejecutivo (Alquileres)');
        $sheet->getStyle('A5')->getFont()->setBold(true)->setSize(12);

        $sheet->setCellValue('A6', 'Métrica');
        $sheet->setCellValue('B6', 'Valor Actual');
        $sheet->setCellValue('C6', 'Vs Año Anterior');
        $this->applyHeaderStyle($sheet, 'A6:C6');

        $sheet->setCellValue('A7', 'Dinero Cobrado por Alquileres');
        $sheet->setCellValue('B7', $ingresos['valor'] ?? 0);
        $this->applyCurrencyFormat($sheet, 'B7');
        $sheet->setCellValue('C7', (($ingresos['variacion_anual_pct'] ?? null) !== null) ? $ingresos['variacion_anual_pct'] . '%' : '—');

        $sheet->setCellValue('A8', 'Prendas en Curso (Activos)');
        $sheet->setCellValue('B8', ($activos['valor'] ?? 0) . ' prendas');
        $sheet->setCellValue('C8', '—');

        $sheet->setCellValue('A9', 'Alquileres Atrasados');
        $sheet->setCellValue('B9', ($atrasados['valor'] ?? 0) . ' prendas');
        $sheet->setCellValue('C9', '—');

        $sheet->setCellValue('A10', 'Multas Cobradas (Reales)');
        $sheet->setCellValue('B10', $multas['valor'] ?? 0);
        $this->applyCurrencyFormat($sheet, 'B10');
        $sheet->setCellValue('C10', '—');

        $sheet->setCellValue('A11', 'Promedio por Alquiler');
        $sheet->setCellValue('B11', $ticketProm['valor'] ?? 0);
        $this->applyCurrencyFormat($sheet, 'B11');
        $sheet->setCellValue('C11', '—');

        $sheet->getStyle('A6:C11')->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);

        // 2. Resumen por Estado
        $row = 13;
        $sheet->setCellValue("A{$row}", '2. Resumen por Estado de Alquileres');
        $sheet->getStyle("A{$row}")->getFont()->setBold(true)->setSize(12);
        $row += 2;

        $donuts = $data['donuts']['estado_alquileres'] ?? [];
        if (empty($donuts)) {
            $sheet->setCellValue("A{$row}", 'Sin alquileres registrados en el período seleccionado.');
            $sheet->mergeCells("A{$row}:C{$row}");
            $sheet->getStyle("A{$row}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        } else {
            $sheet->setCellValue("A{$row}", 'Estado');
            $sheet->setCellValue("B{$row}", 'Cantidad');
            $sheet->setCellValue("C{$row}", '% del Total');
            $this->applyHeaderStyle($sheet, "A{$row}:C{$row}");

            $startRow = $row + 1;
            foreach ($donuts as $item) {
                $row++;
                $sheet->setCellValue("A{$row}", $item['nombre'] ?? $item['name'] ?? '');
                $sheet->setCellValue("B{$row}", $item['count'] ?? 0);
                $sheet->setCellValue("C{$row}", str_replace('.', ',', ($item['percent'] ?? 0)) . '%');
            }
            $sheet->getStyle("A" . ($startRow - 1) . ":C{$row}")->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
        }
        $this->applyPageSetup($sheet, 6);
        $this->setExplicitWidths($sheet, [
            'A' => 45,
            'B' => 20,
            'C' => 25,
        ]);
        $sheet->getStyle('A6:A' . $row)->getAlignment()->setWrapText(true);
    }

    private function buildHistorialSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Historial de Alquileres');
        
        $sheet->freezePane('A2');

        $tabla = $data['tabla']['data'] ?? [];

        if (empty($tabla)) {
            $sheet->setCellValue('A1', 'Sin alquileres registrados en el período seleccionado.');
            $sheet->mergeCells('A1:J1');
            $sheet->getStyle('A1')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $lastRow = 1;
        } else {
            $sheet->setCellValue('A1', 'ID Alquiler');
            $sheet->setCellValue('B1', 'Fecha Alquiler');
            $sheet->setCellValue('C1', 'Cliente');
            $sheet->setCellValue('D1', 'Teléfono');
            $sheet->setCellValue('E1', 'Vendedor');
            $sheet->setCellValue('F1', 'Prenda(s)');
            $sheet->setCellValue('G1', 'Devolución Prevista');
            $sheet->setCellValue('H1', 'Devolución Real');
            $sheet->setCellValue('I1', 'Estado');
            $sheet->setCellValue('J1', 'Garantía');
            $sheet->setCellValue('K1', 'Multas (Bs)');
            $sheet->setCellValue('L1', 'Total Alquiler (Bs)');
            $this->applyHeaderStyle($sheet, 'A1:L1');

            $row = 1;
            $startRow = 2;
            foreach ($tabla as $t) {
                $row++;
                $sheet->setCellValue("A{$row}", $t['id'] ?? "#ALQ-{$t['id_alquiler']}");
                
                $fAlq = !empty($t['fecha_alquiler']) ? date('d/m/Y', strtotime($t['fecha_alquiler'])) : '-';
                $fEst = !empty($t['fecha_devolucion_estimada']) ? date('d/m/Y', strtotime($t['fecha_devolucion_estimada'])) : '-';
                $fReal = !empty($t['fecha_devolucion_real']) ? date('d/m/Y', strtotime($t['fecha_devolucion_real'])) : '-';

                $sheet->setCellValue("B{$row}", $fAlq);
                $sheet->setCellValue("C{$row}", $t['cliente'] ?? '-');
                $sheet->setCellValue("D{$row}", $t['telefono'] ?? '-');
                $sheet->setCellValue("E{$row}", $t['vendedor'] ?? '-');

                $prendas = '';
                if (!empty($t['items']) && is_array($t['items'])) {
                    $nombres = array_map(fn($it) => $it['nombre'] ?? '', $t['items']);
                    $prendas = implode(', ', array_filter($nombres));
                }
                $sheet->setCellValue("F{$row}", $prendas ?: ($t['producto'] ?? 'Prenda de Alquiler'));

                $sheet->setCellValue("G{$row}", $fEst);
                $sheet->setCellValue("H{$row}", $fReal);
                
                $stLabel = match (strtolower($t['estado'] ?? '')) {
                    'activo' => 'Activo',
                    'atrasado' => 'Atrasado',
                    'devuelto' => 'Devuelto',
                    'cancelado' => 'Cancelado',
                    default => ucfirst($t['estado'] ?? ''),
                };
                $sheet->setCellValue("I{$row}", $stLabel);

                $garant = ($t['garantia']['tipo'] ?? 'Efectivo') . ' (Bs ' . number_format($t['garantia']['monto'] ?? 0, 2, ',', '.') . ')';
                $sheet->setCellValue("J{$row}", $garant);

                $sheet->setCellValue("K{$row}", $t['multas'] ?? 0);
                $this->applyCurrencyFormat($sheet, "K{$row}");

                $sheet->setCellValue("L{$row}", $t['total_alquiler'] ?? $t['total'] ?? 0);
                $this->applyCurrencyFormat($sheet, "L{$row}");

                // Zebra striping
                if ($row % 2 === 0) {
                    $sheet->getStyle("A{$row}:L{$row}")->getFill()
                        ->setFillType(Fill::FILL_SOLID)
                        ->getStartColor()->setARGB('FFF9FAFB');
                }
            }

            // Totales
            $row++;
            $sheet->setCellValue("A{$row}", 'TOTAL');
            $sheet->setCellValue("K{$row}", "=SUM(K{$startRow}:K" . ($row - 1) . ")");
            $this->applyCurrencyFormat($sheet, "K{$row}");
            $sheet->setCellValue("L{$row}", "=SUM(L{$startRow}:L" . ($row - 1) . ")");
            $this->applyCurrencyFormat($sheet, "L{$row}");
            
            $sheet->getStyle("A{$row}:L{$row}")->getFont()->setBold(true);
            $sheet->getStyle("A1:L{$row}")->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            $sheet->setAutoFilter("A1:L" . ($row - 1));
            $lastRow = $row;
        }

        $this->applyPageSetup($sheet, 1);
        $this->setExplicitWidths($sheet, [
            'A' => 14,
            'B' => 14,
            'C' => 28,
            'D' => 16,
            'E' => 24,
            'F' => 32,
            'G' => 16,
            'H' => 16,
            'I' => 14,
            'J' => 22,
            'K' => 16,
            'L' => 18,
        ]);
        $sheet->getStyle("C2:F{$lastRow}")->getAlignment()->setWrapText(true);
    }

    private function buildAtrasadosSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Alertas Atrasos');

        $sheet->setCellValue('A1', 'Alertas de Alquileres Atrasados');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14);

        $atrasados = $data['bloque_atrasados'] ?? [];

        if (empty($atrasados)) {
            $sheet->setCellValue('A3', 'Excelente: no hay alquileres con mora pendiente en el período.');
            $sheet->mergeCells('A3:G3');
            $sheet->getStyle('A3')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $lastRow = 3;
        } else {
            $sheet->setCellValue('A3', 'ID Alquiler');
            $sheet->setCellValue('B3', 'Cliente');
            $sheet->setCellValue('C3', 'Teléfono');
            $sheet->setCellValue('D3', 'Prenda');
            $sheet->setCellValue('E3', 'Devolución Prevista');
            $sheet->setCellValue('F3', 'Días Mora');
            $sheet->setCellValue('G3', 'Multa (Bs)');
            $sheet->setCellValue('H3', 'Tipo de Multa');
            $this->applyHeaderStyle($sheet, 'A3:H3');

            $row = 3;
            $startRow = 4;
            foreach ($atrasados as $a) {
                $row++;
                $sheet->setCellValue("A{$row}", $a['id'] ?? "#ALQ-{$a['id_alquiler']}");
                $sheet->setCellValue("B{$row}", $a['cliente'] ?? '-');
                $sheet->setCellValue("C{$row}", $a['telefono'] ?? '-');
                $sheet->setCellValue("D{$row}", $a['producto'] ?? '-');
                
                $fEst = !empty($a['fecha_devolucion_estimada']) ? date('d/m/Y', strtotime($a['fecha_devolucion_estimada'])) : '-';
                $sheet->setCellValue("E{$row}", $fEst);
                $sheet->setCellValue("F{$row}", ($a['dias_atraso'] ?? $a['daysOverdue'] ?? 0) . ' días');

                $sheet->setCellValue("G{$row}", $a['multa_monto'] ?? $a['multa_estimada'] ?? $a['fineAmount'] ?? 0);
                $this->applyCurrencyFormat($sheet, "G{$row}");

                $esEstimada = $a['es_estimada'] ?? true;
                $sheet->setCellValue("H{$row}", $esEstimada ? 'Multa estimada (sujeta a confirmación)' : 'Multa aplicada');

                if ($row % 2 === 0) {
                    $sheet->getStyle("A{$row}:H{$row}")->getFill()
                        ->setFillType(Fill::FILL_SOLID)
                        ->getStartColor()->setARGB('FFFFF1F2');
                }
            }

            $row++;
            $sheet->setCellValue("A{$row}", 'TOTAL MORA');
            $sheet->setCellValue("G{$row}", "=SUM(G{$startRow}:G" . ($row - 1) . ")");
            $this->applyCurrencyFormat($sheet, "G{$row}");
            $sheet->getStyle("A{$row}:H{$row}")->getFont()->setBold(true);

            $sheet->getStyle("A3:H{$row}")->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            $sheet->setAutoFilter("A3:H" . ($row - 1));
            $lastRow = $row;
        }

        $this->applyPageSetup($sheet, 3);
        $this->setExplicitWidths($sheet, [
            'A' => 14,
            'B' => 26,
            'C' => 16,
            'D' => 28,
            'E' => 18,
            'F' => 14,
            'G' => 16,
            'H' => 32,
        ]);
        $sheet->getStyle("B4:D{$lastRow}")->getAlignment()->setWrapText(true);
    }

    private function buildProximasSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->createSheet($index);
        $sheet->setTitle('Próximas Devoluciones');

        $sheet->setCellValue('A1', 'Próximas Devoluciones (Siguientes 7 Días)');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14);

        $proximas = $data['proximas_devoluciones'] ?? [];

        if (empty($proximas)) {
            $sheet->setCellValue('A3', 'Sin devoluciones programadas en los próximos 7 días.');
            $sheet->mergeCells('A3:E3');
            $sheet->getStyle('A3')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
            $lastRow = 3;
        } else {
            $sheet->setCellValue('A3', 'ID Alquiler');
            $sheet->setCellValue('B3', 'Cliente');
            $sheet->setCellValue('C3', 'Teléfono');
            $sheet->setCellValue('D3', 'Prenda');
            $sheet->setCellValue('E3', 'Devolución Prevista');
            $sheet->setCellValue('F3', 'Agenda');
            $this->applyHeaderStyle($sheet, 'A3:F3');

            $row = 3;
            foreach ($proximas as $p) {
                $row++;
                $sheet->setCellValue("A{$row}", $p['id'] ?? "#ALQ-{$p['id_alquiler']}");
                $sheet->setCellValue("B{$row}", $p['client'] ?? $p['cliente'] ?? '-');
                $sheet->setCellValue("C{$row}", $p['phone'] ?? $p['telefono'] ?? '-');
                $sheet->setCellValue("D{$row}", $p['product'] ?? $p['producto'] ?? '-');
                
                $fEst = !empty($p['fecha_devolucion_estimada']) ? date('d/m/Y', strtotime($p['fecha_devolucion_estimada'])) : '-';
                $sheet->setCellValue("E{$row}", $fEst);
                $sheet->setCellValue("F{$row}", $p['statusBadge'] ?? 'Próximo');
            }

            $sheet->getStyle("A3:F{$row}")->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            $sheet->setAutoFilter("A3:F{$row}");
            $lastRow = $row;
        }

        $this->applyPageSetup($sheet, 3);
        $this->setExplicitWidths($sheet, [
            'A' => 14,
            'B' => 28,
            'C' => 16,
            'D' => 30,
            'E' => 18,
            'F' => 16,
        ]);
        $sheet->getStyle("B4:D{$lastRow}")->getAlignment()->setWrapText(true);
    }
}
