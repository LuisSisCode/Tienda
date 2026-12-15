<?php

namespace App\Services\Reportes;

use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Worksheet\PageSetup;
use PhpOffice\PhpSpreadsheet\Shared\Date;
use Illuminate\Http\Response;

class ReporteMovimientosExcelService
{
    public function export(array $data, string $filename): Response
    {
        $spreadsheet = new Spreadsheet();
        
        $this->buildResumenSheet($spreadsheet, 0, $data);
        $this->buildMovimientosSheet($spreadsheet, 1, $data);
        $this->buildCategoriasSheet($spreadsheet, 2, $data);
        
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
        $hayFiltros = false;
        if (!empty($data['filtros_aplicados']['buscar'])) {
            $filtroTexto = 'Búsqueda "' . $data['filtros_aplicados']['buscar'] . '" | ';
            $hayFiltros = true;
        }
        if (!empty($data['filtros_aplicados']['tipo'])) {
            $filtroTexto = ($hayFiltros ? $filtroTexto : 'Filtros aplicados: ') . 'Tipo "' . $data['filtros_aplicados']['tipo'] . '" | ';
            $hayFiltros = true;
        }
        if (!empty($data['filtros_aplicados']['id_movimiento'])) {
            $filtroTexto = ($hayFiltros ? $filtroTexto : 'Filtros aplicados: ') . 'Categoría ID "' . $data['filtros_aplicados']['id_movimiento'] . '" | ';
            $hayFiltros = true;
        }
        
        $sheet->setCellValue('A5', $hayFiltros ? rtrim($filtroTexto, ' | ') : $filtroTexto);
        $sheet->getStyle('A5')->getFont()->setItalic(true)->setBold(true);
    }

    private function buildResumenSheet($spreadsheet, $index, $data)
    {
        $sheet = $spreadsheet->setActiveSheetIndex($index);
        $sheet->setTitle('Resumen');

        $this->buildMetadata($sheet, $data, 'LIBRO DIARIO - RESUMEN DEL PERÍODO', 'B');

        // Totales
        $sheet->setCellValue('A8', 'Resumen del Período');
        $this->applyHeaderStyle($sheet, 'A8:B8');
        
        $sheet->setCellValue('A9', 'Ingresos Totales');
        $sheet->setCellValue('B9', $data['resumen']['ingresos']);
        $sheet->setCellValue('A10', 'Egresos Totales');
        $sheet->setCellValue('B10', $data['resumen']['egresos']);
        
        $sheet->setCellValue('A11', 'Balance Neto');
        $sheet->setCellValue('B11', $data['resumen']['balance']);
        $sheet->getStyle('A11:B11')->getFont()->setBold(true);
        
        $sheet->setCellValue('A12', 'Cantidad de Asientos');
        $sheet->setCellValue('B12', $data['resumen']['cantidad_asientos']);
        
        $sheet->getStyle('A8:B12')->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
        
        $this->applyCurrencyFormat($sheet, 'B9:B11');

        $sheet->getColumnDimension('A')->setWidth(36);
        $sheet->getColumnDimension('B')->setWidth(20);
        $sheet->getStyle('A8:A12')->getAlignment()->setWrapText(true);
        
        $sheet->setCellValue('A14', 'Nota: El Balance Neto representa la diferencia entre Ingresos y Egresos del período filtrado.');
        $sheet->getStyle('A14')->getFont()->setItalic(true)->setSize(9);

        $this->applyPageSetup($sheet, 8);
    }

    private function buildMovimientosSheet($spreadsheet, $index, $data)
    {
        $spreadsheet->createSheet($index);
        $sheet = $spreadsheet->setActiveSheetIndex($index);
        $sheet->setTitle('Libro Diario');

        $this->buildMetadata($sheet, $data, 'ASIENTOS DEL LIBRO DIARIO', 'K');

        $headers = ['Fecha', 'Comprobante', 'Concepto', 'Categoría', 'Clasificación Contable', 'Tipo', 'Ingreso', 'Egreso', 'Saldo Acumulado', 'Registrado Por', 'Referencia'];
        $headerRow = 7;
        
        $sheet->fromArray([$headers], NULL, 'A' . $headerRow);
        $this->applyHeaderStyle($sheet, 'A' . $headerRow . ':K' . $headerRow);
        
        $sheet->freezePane('A' . ($headerRow + 1));
        $sheet->setAutoFilter('A' . $headerRow . ':K' . $headerRow);

        $rowNum = $headerRow + 1;

        if (count($data['asientos']) === 0) {
            $sheet->setCellValue('A' . $rowNum, 'Sin movimientos registrados en el período seleccionado.');
            $sheet->mergeCells('A' . $rowNum . ':K' . $rowNum);
            $sheet->getStyle('A' . $rowNum . ':K' . $rowNum)->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
        } else {
            foreach ($data['asientos'] as $idx => $mov) {
                $fechaObj = \Carbon\Carbon::parse($mov['fecha']);
                $excelDate = Date::PHPToExcel($fechaObj);

                $sheet->setCellValue('A' . $rowNum, $excelDate);
                $sheet->setCellValue('B' . $rowNum, $mov['comprobante']);
                $sheet->setCellValue('C' . $rowNum, $mov['concepto']);
                $sheet->setCellValue('D' . $rowNum, $mov['categoria']);
                $sheet->setCellValue('E' . $rowNum, ucfirst(str_replace('_', ' ', $mov['clasificacion'])));
                $sheet->setCellValue('F' . $rowNum, $mov['tipo']);
                
                if ($mov['ingreso'] > 0) {
                    $sheet->setCellValue('G' . $rowNum, $mov['ingreso']);
                }
                
                if ($mov['egreso'] > 0) {
                    $sheet->setCellValue('H' . $rowNum, $mov['egreso']);
                }

                $sheet->setCellValue('I' . $rowNum, $mov['saldo_acumulado']);
                $sheet->setCellValue('J' . $rowNum, $mov['registrado_por']);
                $sheet->setCellValue('K' . $rowNum, $mov['referencia']);
                
                if ($idx % 2 !== 0) {
                    $sheet->getStyle('A' . $rowNum . ':K' . $rowNum)
                          ->getFill()
                          ->setFillType(Fill::FILL_SOLID)
                          ->getStartColor()
                          ->setRGB('F8FAFC');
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
            $sheet->getStyle('A' . $rowNum . ':K' . $rowNum)->getFont()->setBold(true);
            $sheet->getStyle('A' . $rowNum . ':K' . $rowNum)->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB('F1F5F9');
            $sheet->getStyle('A' . $rowNum . ':K' . $rowNum)->getBorders()->getTop()->setBorderStyle(Border::BORDER_DOUBLE);
            
            $this->applyCurrencyFormat($sheet, 'G' . ($headerRow + 1) . ':I' . $rowNum);
            $sheet->getStyle('A' . ($headerRow + 1) . ':A' . ($rowNum - 1))->getNumberFormat()->setFormatCode('[$-es-BO]dd/mm/yyyy;@');
            $sheet->getStyle('A' . $headerRow . ':K' . $rowNum)->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            
            $sheet->getStyle('C' . ($headerRow + 1) . ':C' . ($rowNum - 1))->getAlignment()->setWrapText(true);
            $sheet->getStyle('K' . ($headerRow + 1) . ':K' . ($rowNum - 1))->getAlignment()->setWrapText(true);
        }

        // Anchos explícitos
        $sheet->getColumnDimension('A')->setWidth(14);
        $sheet->getColumnDimension('B')->setWidth(18);
        $sheet->getColumnDimension('C')->setWidth(38);
        $sheet->getColumnDimension('D')->setWidth(26);
        $sheet->getColumnDimension('E')->setWidth(22);
        $sheet->getColumnDimension('F')->setWidth(12);
        $sheet->getColumnDimension('G')->setWidth(16);
        $sheet->getColumnDimension('H')->setWidth(16);
        $sheet->getColumnDimension('I')->setWidth(18);
        $sheet->getColumnDimension('J')->setWidth(22);
        $sheet->getColumnDimension('K')->setWidth(24);

        $this->applyPageSetup($sheet, $headerRow);
    }

    private function buildCategoriasSheet($spreadsheet, $index, $data)
    {
        $spreadsheet->createSheet($index);
        $sheet = $spreadsheet->setActiveSheetIndex($index);
        $sheet->setTitle('Resumen por Categoría');

        $this->buildMetadata($sheet, $data, 'RESUMEN POR CATEGORÍA', 'D');

        $headers = ['Categoría', 'Tipo', 'Cant. Asientos', 'Monto Total', '% del Total'];
        $headerRow = 7;
        
        $sheet->fromArray([$headers], NULL, 'A' . $headerRow);
        $this->applyHeaderStyle($sheet, 'A' . $headerRow . ':E' . $headerRow);
        $sheet->freezePane('A' . ($headerRow + 1));
        $sheet->setAutoFilter('A' . $headerRow . ':E' . $headerRow);

        $rowNum = $headerRow + 1;

        $hasIngresos = count($data['categorias']['ingresos']) > 0;
        $hasEgresos = count($data['categorias']['egresos']) > 0;

        if (!$hasIngresos && !$hasEgresos) {
            $sheet->setCellValue('A' . $rowNum, 'Sin datos para resumir.');
            $sheet->mergeCells('A' . $rowNum . ':E' . $rowNum);
            $sheet->getStyle('A' . $rowNum . ':E' . $rowNum)->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
        } else {
            // Ingresos
            foreach ($data['categorias']['ingresos'] as $cat => $info) {
                $sheet->setCellValue('A' . $rowNum, $cat);
                $sheet->setCellValue('B' . $rowNum, 'Ingreso');
                $sheet->setCellValue('C' . $rowNum, $info['cantidad']);
                $sheet->setCellValue('D' . $rowNum, $info['monto']);
                $sheet->setCellValue('E' . $rowNum, $info['porcentaje'] / 100);
                $rowNum++;
            }

            // Egresos
            foreach ($data['categorias']['egresos'] as $cat => $info) {
                $sheet->setCellValue('A' . $rowNum, $cat);
                $sheet->setCellValue('B' . $rowNum, 'Egreso');
                $sheet->setCellValue('C' . $rowNum, $info['cantidad']);
                $sheet->setCellValue('D' . $rowNum, $info['monto']);
                $sheet->setCellValue('E' . $rowNum, $info['porcentaje'] / 100);
                $rowNum++;
            }

            $sheet->getStyle('A' . $headerRow . ':E' . ($rowNum - 1))->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
            $this->applyCurrencyFormat($sheet, 'D' . ($headerRow + 1) . ':D' . ($rowNum - 1));
            $this->applyPercentageFormat($sheet, 'E' . ($headerRow + 1) . ':E' . ($rowNum - 1));
        }

        // Anchos explícitos
        $sheet->getColumnDimension('A')->setWidth(36);
        $sheet->getColumnDimension('B')->setWidth(14);
        $sheet->getColumnDimension('C')->setWidth(16);
        $sheet->getColumnDimension('D')->setWidth(18);
        $sheet->getColumnDimension('E')->setWidth(16);
        $sheet->getStyle('A' . ($headerRow + 1) . ':A' . $rowNum)->getAlignment()->setWrapText(true);

        $this->applyPageSetup($sheet, $headerRow);
    }
}
