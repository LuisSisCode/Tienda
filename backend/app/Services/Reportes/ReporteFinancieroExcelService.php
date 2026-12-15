<?php

namespace App\Services\Reportes;

use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Worksheet\PageSetup;
use PhpOffice\PhpSpreadsheet\Shared\Date;
use Illuminate\Http\Response;

class ReporteFinancieroExcelService
{
    public function export(array $data, string $filename): Response
    {
        $spreadsheet = new Spreadsheet();
        
        $this->buildResumenSheet($spreadsheet, 0, $data);
        $this->buildGastosSheet($spreadsheet, 1, $data);
        $this->buildIngresosSheet($spreadsheet, 2, $data);
        $this->buildMovimientosSheet($spreadsheet, 3, $data);
        $this->buildRetirosSheet($spreadsheet, 4, $data);
        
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

    private function applyPercentageFormat($sheet, $range)
    {
        $sheet->getStyle($range)->getNumberFormat()->setFormatCode('0.0%');
    }

    private function applyPageSetup($sheet, $headerRow = 7)
    {
        $sheet->getPageSetup()->setOrientation(PageSetup::ORIENTATION_LANDSCAPE);
        $sheet->getPageSetup()->setPaperSize(PageSetup::PAPERSIZE_LETTER);
        $sheet->getPageSetup()->setFitToPage(true);
        $sheet->getPageSetup()->setFitToWidth(1);
        $sheet->getPageSetup()->setFitToHeight(0);
        $sheet->setShowGridLines(true);
        $sheet->getPageSetup()->setRowsToRepeatAtTopByStartAndEnd($headerRow, $headerRow);

        $margin = 0.5;
        $sheet->getPageMargins()->setTop($margin);
        $sheet->getPageMargins()->setBottom($margin);
        $sheet->getPageMargins()->setLeft($margin);
        $sheet->getPageMargins()->setRight($margin);
    }

    private function buildMetadata($sheet, $data, $title, $maxCol)
    {
        $sheet->setCellValue('A1', 'GIANNA MODA - ' . strtoupper($title));
        $sheet->mergeCells('A1:' . $maxCol . '1');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14);
        
        $sheet->setCellValue('A2', 'Período: ' . $data['periodo_legible']);
        $sheet->setCellValue('A3', 'Fecha de emisión: ' . now()->format('d/m/Y H:i'));
        $sheet->setCellValue('A4', 'Usuario: ' . ($data['usuario_exporta'] ?? 'Admin Giana'));
        
        $sheet->getStyle('A2:A4')->getFont()->setBold(true);
        
        $filtroTexto = 'Filtros aplicados: Ninguno';
        if (!empty($data['filtros_aplicados'])) {
            $fText = [];
            if (!empty($data['filtros_aplicados']['buscar'])) $fText[] = 'Búsqueda "' . $data['filtros_aplicados']['buscar'] . '"';
            if (!empty($data['filtros_aplicados']['tipo'])) $fText[] = 'Tipo "' . $data['filtros_aplicados']['tipo'] . '"';
            if (count($fText) > 0) {
                $filtroTexto = 'Filtros aplicados: ' . implode(' | ', $fText);
            }
        }
        
        $sheet->setCellValue('A5', $filtroTexto);
        $sheet->getStyle('A5')->getFont()->setItalic(true)->setBold(true);
    }

    private function buildResumenSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->setActiveSheetIndex($index);
        $sheet->setTitle('Resumen Ejecutivo');

        $this->buildMetadata($sheet, $data, 'REPORTE FINANCIERO Y CONTABLE', 'B');

        if (isset($data['capital_snapshot']['productos_sin_costo']) && $data['capital_snapshot']['productos_sin_costo'] > 0) {
            $sheet->setCellValue('A7', '⚠️ ADVERTENCIA: ' . $data['capital_snapshot']['productos_sin_costo'] . ' producto(s) activo(s) no tienen costo de adquisición registrado. Su valor no está incluido en el patrimonio.');
            $sheet->mergeCells('A7:B7');
            $sheet->getStyle('A7')->getFont()->setBold(true)->getColor()->setRGB('991B1B');
        }

        // KPIs
        $sheet->setCellValue('A9', 'Resumen Ejecutivo');
        $this->applyHeaderStyle($sheet, 'A9:B9');
        
        $sheet->setCellValue('A10', 'Ingresos Totales');
        $sheet->setCellValue('B10', $data['kpis']['total_ingresos']['valor']);
        
        $sheet->setCellValue('A11', 'Gastos de Operación');
        $sheet->setCellValue('B11', $data['kpis']['total_gastos']['valor']);
        
        $sheet->setCellValue('A12', 'Balance Neto');
        $sheet->setCellValue('B12', $data['kpis']['balance_neto']['valor']);
        $sheet->getStyle('A12:B12')->getFont()->setBold(true);
        $sheet->getStyle('A12:B12')->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB('F1F5F9');
        
        $rentabilidad = 0;
        if ($data['kpis']['total_ingresos']['valor'] > 0) {
            $rentabilidad = ($data['kpis']['balance_neto']['valor'] / $data['kpis']['total_ingresos']['valor']);
        }
        $sheet->setCellValue('A13', 'Rentabilidad Operativa');
        if ($data['kpis']['total_ingresos']['valor'] > 0) {
            $sheet->setCellValue('B13', $rentabilidad);
            $this->applyPercentageFormat($sheet, 'B13');
        } else {
            $sheet->setCellValue('B13', '—');
        }

        $sheet->setCellValue('A14', 'Retiros Personales');
        $sheet->setCellValue('B14', $data['kpis']['total_retiros']['valor']);

        $sheet->getStyle('A9:B14')->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
        
        $this->applyCurrencyFormat($sheet, 'B10:B12');
        $this->applyCurrencyFormat($sheet, 'B14');

        $sheet->setCellValue('A15', '* Nota: El Balance Neto representa el resultado contable del período (todos los ingresos registrados en caja menos todos los egresos).');
        $sheet->mergeCells('A15:B15');
        $sheet->getStyle('A15')->getFont()->setItalic(true)->setSize(9);

        // Capital
        $sheet->setCellValue('A17', 'Desglose de Capital / Patrimonio (Snapshot al ' . $data['capital_snapshot']['fecha_calculo'] . ')');
        $this->applyHeaderStyle($sheet, 'A17:B17');
        
        $sheet->setCellValue('A18', 'Liquidez Líquida (Caja)');
        $sheet->setCellValue('B18', $data['capital_snapshot']['saldo_liquido_caja']);
        
        $sheet->setCellValue('A19', 'Activo en Inventario (Costo)');
        if ($data['capital_snapshot']['valor_inventario_costo'] !== null) {
            $sheet->setCellValue('B19', $data['capital_snapshot']['valor_inventario_costo']);
        } else {
            $sheet->setCellValue('B19', '—');
        }
        
        $sheet->setCellValue('A20', 'CAPITAL TOTAL TIENDA');
        if ($data['capital_snapshot']['capital_total_tienda'] !== null) {
            $sheet->setCellValue('B20', $data['capital_snapshot']['capital_total_tienda']);
        } else {
            $sheet->setCellValue('B20', '—');
        }

        $sheet->getStyle('A20:B20')->getFont()->setBold(true);
        $sheet->getStyle('A20:B20')->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB('F1F5F9');
        $sheet->getStyle('A17:B20')->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
        
        $this->applyCurrencyFormat($sheet, 'B18:B20');

        $sheet->setCellValue('A22', '* Nota: El Capital Total Tienda es un "snapshot" exacto al momento de la emisión del reporte y NO depende del período filtrado.');
        $sheet->mergeCells('A22:B22');
        $sheet->getStyle('A22')->getFont()->setItalic(true)->setSize(9);

        // Anchos explícitos y wrapText
        $sheet->getColumnDimension('A')->setWidth(42);
        $sheet->getColumnDimension('B')->setWidth(22);
        $sheet->getStyle('A9:A20')->getAlignment()->setWrapText(true);

        $this->applyPageSetup($sheet, 9);
    }

    private function buildGastosSheet($spreadsheet, $index, $data)
    {
        $spreadsheet->createSheet($index);
        $sheet = $spreadsheet->setActiveSheetIndex($index);
        $sheet->setTitle('Gastos por Categoría');

        $this->buildMetadata($sheet, $data, 'GASTOS OPERATIVOS POR CATEGORÍA', 'C');

        $headers = ['Categoría', 'Monto', '% del Total'];
        $headerRow = 7;
        $sheet->fromArray([$headers], NULL, 'A' . $headerRow);
        $this->applyHeaderStyle($sheet, 'A' . $headerRow . ':C' . $headerRow);
        
        $sheet->freezePane('A' . ($headerRow + 1));
        $sheet->setAutoFilter('A' . $headerRow . ':C' . $headerRow);

        $rowNum = $headerRow + 1;
        $totalMonto = 0;
        
        if (count($data['donuts']['gastos_por_categoria']) === 0) {
            $sheet->setCellValue('A' . $rowNum, 'Sin movimientos registrados en el período seleccionado.');
            $sheet->mergeCells('A' . $rowNum . ':C' . $rowNum);
            $sheet->getStyle('A' . $rowNum . ':C' . $rowNum)->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
        } else {
            $idx = 0;
            foreach ($data['donuts']['gastos_por_categoria'] as $gasto) {
                $sheet->setCellValue('A' . $rowNum, $gasto['nombre']);
                $sheet->setCellValue('B' . $rowNum, $gasto['monto']);
                $sheet->setCellValue('C' . $rowNum, $gasto['percent'] / 100);
                $totalMonto += $gasto['monto'];
                
                if ($idx % 2 !== 0) {
                    $sheet->getStyle('A' . $rowNum . ':C' . $rowNum)->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB('F8FAFC');
                }
                
                $rowNum++;
                $idx++;
            }

            $sheet->setCellValue('A' . $rowNum, 'TOTAL EGRESOS OPERATIVOS');
            $ultimaFila = $rowNum - 1;
            if ($ultimaFila >= ($headerRow + 1)) {
                $sheet->setCellValue('B' . $rowNum, "=SUM(B" . ($headerRow + 1) . ":B{$ultimaFila})");
                $sheet->setCellValue('C' . $rowNum, "=SUM(C" . ($headerRow + 1) . ":C{$ultimaFila})");
            }
            $sheet->getStyle('A' . $rowNum . ':C' . $rowNum)->getFont()->setBold(true);
            $sheet->getStyle('A' . $rowNum . ':C' . $rowNum)->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB('F1F5F9');
            $sheet->getStyle('A' . $rowNum . ':C' . $rowNum)->getBorders()->getTop()->setBorderStyle(Border::BORDER_DOUBLE);
            
            $sheet->getStyle('A' . $headerRow . ':C' . $rowNum)->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            $this->applyCurrencyFormat($sheet, 'B' . ($headerRow + 1) . ':B' . $rowNum);
            $this->applyPercentageFormat($sheet, 'C' . ($headerRow + 1) . ':C' . $rowNum);
        }

        // Anchos explícitos
        $sheet->getColumnDimension('A')->setWidth(38);
        $sheet->getColumnDimension('B')->setWidth(18);
        $sheet->getColumnDimension('C')->setWidth(16);
        $sheet->getStyle('A' . ($headerRow + 1) . ':A' . $rowNum)->getAlignment()->setWrapText(true);

        $this->applyPageSetup($sheet, $headerRow);
    }

    private function buildIngresosSheet($spreadsheet, $index, $data)
    {
        $spreadsheet->createSheet($index);
        $sheet = $spreadsheet->setActiveSheetIndex($index);
        $sheet->setTitle('Ingresos por Origen');

        $this->buildMetadata($sheet, $data, 'INGRESOS POR ORIGEN', 'C');

        $headers = ['Origen', 'Monto', '% del Total'];
        $headerRow = 7;
        $sheet->fromArray([$headers], NULL, 'A' . $headerRow);
        $this->applyHeaderStyle($sheet, 'A' . $headerRow . ':C' . $headerRow);
        
        $sheet->freezePane('A' . ($headerRow + 1));
        $sheet->setAutoFilter('A' . $headerRow . ':C' . $headerRow);

        $rowNum = $headerRow + 1;
        $totalMonto = 0;
        
        if (count($data['donuts']['ingresos_por_origen']) === 0) {
            $sheet->setCellValue('A' . $rowNum, 'Sin movimientos registrados en el período seleccionado.');
            $sheet->mergeCells('A' . $rowNum . ':C' . $rowNum);
            $sheet->getStyle('A' . $rowNum . ':C' . $rowNum)->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
        } else {
            $idx = 0;
            foreach ($data['donuts']['ingresos_por_origen'] as $ingreso) {
                $sheet->setCellValue('A' . $rowNum, $ingreso['nombre']);
                $sheet->setCellValue('B' . $rowNum, $ingreso['monto']);
                $sheet->setCellValue('C' . $rowNum, $ingreso['percent'] / 100);
                $totalMonto += $ingreso['monto'];
                
                if ($idx % 2 !== 0) {
                    $sheet->getStyle('A' . $rowNum . ':C' . $rowNum)->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB('F8FAFC');
                }
                
                $rowNum++;
                $idx++;
            }

            $sheet->setCellValue('A' . $rowNum, 'TOTAL INGRESOS');
            $ultimaFila = $rowNum - 1;
            if ($ultimaFila >= ($headerRow + 1)) {
                $sheet->setCellValue('B' . $rowNum, "=SUM(B" . ($headerRow + 1) . ":B{$ultimaFila})");
                $sheet->setCellValue('C' . $rowNum, "=SUM(C" . ($headerRow + 1) . ":C{$ultimaFila})");
            }
            $sheet->getStyle('A' . $rowNum . ':C' . $rowNum)->getFont()->setBold(true);
            $sheet->getStyle('A' . $rowNum . ':C' . $rowNum)->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB('F1F5F9');
            $sheet->getStyle('A' . $rowNum . ':C' . $rowNum)->getBorders()->getTop()->setBorderStyle(Border::BORDER_DOUBLE);
            
            $sheet->getStyle('A' . $headerRow . ':C' . $rowNum)->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            $this->applyCurrencyFormat($sheet, 'B' . ($headerRow + 1) . ':B' . $rowNum);
            $this->applyPercentageFormat($sheet, 'C' . ($headerRow + 1) . ':C' . $rowNum);
        }

        // Anchos explícitos
        $sheet->getColumnDimension('A')->setWidth(38);
        $sheet->getColumnDimension('B')->setWidth(18);
        $sheet->getColumnDimension('C')->setWidth(16);
        $sheet->getStyle('A' . ($headerRow + 1) . ':A' . $rowNum)->getAlignment()->setWrapText(true);

        $this->applyPageSetup($sheet, $headerRow);
    }

    private function buildMovimientosSheet($spreadsheet, $index, $data)
    {
        $spreadsheet->createSheet($index);
        $sheet = $spreadsheet->setActiveSheetIndex($index);
        $sheet->setTitle('Movimientos');

        $this->buildMetadata($sheet, $data, 'DETALLE DE MOVIMIENTOS', 'I');

        $headers = ['Fecha', 'Hora', 'Tipo', 'Categoría', 'Descripción', 'Referencia', 'Ingreso', 'Egreso', 'Saldo Acumulado'];
        $headerRow = 7;
        
        $sheet->fromArray([$headers], NULL, 'A' . $headerRow);
        $this->applyHeaderStyle($sheet, 'A' . $headerRow . ':I' . $headerRow);
        $sheet->freezePane('A' . ($headerRow + 1));
        $sheet->setAutoFilter('A' . $headerRow . ':I' . $headerRow);

        $movsAsc = array_reverse($data['tabla']['data']);
        $rowNum = $headerRow + 1;
        $saldoAcumulado = 0;

        if (count($movsAsc) === 0) {
            $sheet->setCellValue('A' . $rowNum, 'Sin movimientos registrados en el período seleccionado.');
            $sheet->mergeCells('A' . $rowNum . ':I' . $rowNum);
            $sheet->getStyle('A' . $rowNum . ':I' . $rowNum)->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
        } else {
            foreach ($movsAsc as $idx => $mov) {
                $fechaObj = \Carbon\Carbon::parse($mov['fecha']);
                $isIngreso = $mov['tipo'] === 'ingreso';
                if ($isIngreso) {
                    $saldoAcumulado += $mov['monto'];
                } else {
                    $saldoAcumulado -= $mov['monto'];
                }

                $excelDate = Date::PHPToExcel($fechaObj);

                $sheet->setCellValue('A' . $rowNum, $excelDate);
                $sheet->setCellValue('B' . $rowNum, $fechaObj->format('H:i'));
                $sheet->setCellValue('C' . $rowNum, ucfirst($mov['tipo']));
                $sheet->setCellValue('D' . $rowNum, $mov['categoria']);
                $sheet->setCellValue('E' . $rowNum, $mov['descripcion']);
                $sheet->setCellValue('F' . $rowNum, $mov['origen']['label'] ?? '—');
                
                if ($isIngreso) {
                    $sheet->setCellValue('G' . $rowNum, $mov['monto']);
                }
                
                if (!$isIngreso) {
                    $sheet->setCellValue('H' . $rowNum, $mov['monto']);
                }
                
                $sheet->setCellValue('I' . $rowNum, $saldoAcumulado);
                
                if ($idx % 2 !== 0) {
                    $sheet->getStyle('A' . $rowNum . ':I' . $rowNum)->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB('F8FAFC');
                }
                
                $rowNum++;
            }

            // Totals Row
            $sheet->setCellValue('F' . $rowNum, 'TOTALES');
            $ultimaFila = $rowNum - 1;
            if ($ultimaFila >= ($headerRow + 1)) {
                $sheet->setCellValue('G' . $rowNum, "=SUM(G" . ($headerRow + 1) . ":G{$ultimaFila})");
                $sheet->setCellValue('H' . $rowNum, "=SUM(H" . ($headerRow + 1) . ":H{$ultimaFila})");
            }
            $sheet->setCellValue('I' . $rowNum, $saldoAcumulado);
            
            $sheet->getStyle('A' . $rowNum . ':I' . $rowNum)->getFont()->setBold(true);
            $sheet->getStyle('A' . $rowNum . ':I' . $rowNum)->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB('F1F5F9');
            $sheet->getStyle('A' . $rowNum . ':I' . $rowNum)->getBorders()->getTop()->setBorderStyle(Border::BORDER_DOUBLE);
            
            $sheet->getStyle('A' . $headerRow . ':I' . $rowNum)->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            
            $this->applyCurrencyFormat($sheet, 'G' . ($headerRow + 1) . ':I' . $rowNum);
            $sheet->getStyle('A' . ($headerRow + 1) . ':A' . ($rowNum - 1))->getNumberFormat()->setFormatCode('[$-es-BO]dd/mm/yyyy;@');
            
            $sheet->getStyle('E' . ($headerRow + 1) . ':E' . ($rowNum - 1))->getAlignment()->setWrapText(true);
        }

        // Anchos explícitos
        $sheet->getColumnDimension('A')->setWidth(14);
        $sheet->getColumnDimension('B')->setWidth(10);
        $sheet->getColumnDimension('C')->setWidth(12);
        $sheet->getColumnDimension('D')->setWidth(26);
        $sheet->getColumnDimension('E')->setWidth(38);
        $sheet->getColumnDimension('F')->setWidth(24);
        $sheet->getColumnDimension('G')->setWidth(16);
        $sheet->getColumnDimension('H')->setWidth(16);
        $sheet->getColumnDimension('I')->setWidth(18);
        
        $sheet->setCellValue('A' . ($rowNum + 2), 'Nota: El saldo acumulado se calcula en orden cronológico ascendente, independientemente del orden de visualización en pantalla.');
        $sheet->getStyle('A' . ($rowNum + 2))->getFont()->setItalic(true)->setSize(9);

        $this->applyPageSetup($sheet, $headerRow);
    }

    private function buildRetirosSheet($spreadsheet, $index, $data)
    {
        $spreadsheet->createSheet($index);
        $sheet = $spreadsheet->setActiveSheetIndex($index);
        $sheet->setTitle('Retiros Personales');

        $this->buildMetadata($sheet, $data, 'RETIROS PERSONALES', 'E');

        $headers = ['Fecha', 'Hora', 'Responsable', 'Monto', 'Motivo'];
        $headerRow = 7;
        
        $sheet->fromArray([$headers], NULL, 'A' . $headerRow);
        $this->applyHeaderStyle($sheet, 'A' . $headerRow . ':E' . $headerRow);
        $sheet->freezePane('A' . ($headerRow + 1));
        $sheet->setAutoFilter('A' . $headerRow . ':E' . $headerRow);

        $retiros = array_values(array_filter($data['tabla']['data'], function($m) {
            return $m['clasificacion'] === 'retiro_personal';
        }));

        $rowNum = $headerRow + 1;

        if (count($retiros) === 0) {
            $sheet->setCellValue('A' . $rowNum, 'Sin movimientos registrados en el período seleccionado.');
            $sheet->mergeCells('A' . $rowNum . ':E' . $rowNum);
            $sheet->getStyle('A' . $rowNum . ':E' . $rowNum)->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
        } else {
            foreach ($retiros as $idx => $ret) {
                $fechaObj = \Carbon\Carbon::parse($ret['fecha']);
                $excelDate = Date::PHPToExcel($fechaObj);

                $sheet->setCellValue('A' . $rowNum, $excelDate);
                $sheet->setCellValue('B' . $rowNum, $fechaObj->format('H:i'));
                $sheet->setCellValue('C' . $rowNum, $ret['usuario'] ?? 'Admin Giana');
                $sheet->setCellValue('D' . $rowNum, $ret['monto']);
                $sheet->setCellValue('E' . $rowNum, $ret['descripcion']);
                
                if ($idx % 2 !== 0) {
                    $sheet->getStyle('A' . $rowNum . ':E' . $rowNum)->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB('F8FAFC');
                }
                
                $rowNum++;
            }

            $sheet->setCellValue('C' . $rowNum, 'TOTAL RETIROS');
            $ultimaFila = $rowNum - 1;
            if ($ultimaFila >= ($headerRow + 1)) {
                $sheet->setCellValue('D' . $rowNum, "=SUM(D" . ($headerRow + 1) . ":D{$ultimaFila})");
            }
            $sheet->getStyle('A' . $rowNum . ':E' . $rowNum)->getFont()->setBold(true);
            $sheet->getStyle('A' . $rowNum . ':E' . $rowNum)->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB('F1F5F9');
            $sheet->getStyle('A' . $rowNum . ':E' . $rowNum)->getBorders()->getTop()->setBorderStyle(Border::BORDER_DOUBLE);
            
            $sheet->getStyle('A' . $headerRow . ':E' . $rowNum)->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            
            $this->applyCurrencyFormat($sheet, 'D' . ($headerRow + 1) . ':D' . $rowNum);
            $sheet->getStyle('A' . ($headerRow + 1) . ':A' . ($rowNum - 1))->getNumberFormat()->setFormatCode('[$-es-BO]dd/mm/yyyy;@');
        }

        // Anchos explícitos
        $sheet->getColumnDimension('A')->setWidth(14);
        $sheet->getColumnDimension('B')->setWidth(10);
        $sheet->getColumnDimension('C')->setWidth(26);
        $sheet->getColumnDimension('D')->setWidth(18);
        $sheet->getColumnDimension('E')->setWidth(38);
        $sheet->getStyle('E' . ($headerRow + 1) . ':E' . $rowNum)->getAlignment()->setWrapText(true);

        $this->applyPageSetup($sheet, $headerRow);
    }
}
