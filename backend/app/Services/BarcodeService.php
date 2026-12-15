<?php

namespace App\Services;

class BarcodeService
{
    // Code 128 Character Set B mappings
    private static $code128B = [
        ' ' => 0, '!' => 1, '"' => 2, '#' => 3, '$' => 4, '%' => 5, '&' => 6, '\'' => 7,
        '(' => 8, ')' => 9, '*' => 10, '+' => 11, ',' => 12, '-' => 13, '.' => 14, '/' => 15,
        '0' => 16, '1' => 17, '2' => 18, '3' => 19, '4' => 20, '5' => 21, '6' => 22, '7' => 23,
        '8' => 24, '9' => 25, ':' => 26, ';' => 27, '<' => 28, '=' => 29, '>' => 30, '?' => 31,
        '@' => 32, 'A' => 33, 'B' => 34, 'C' => 35, 'D' => 36, 'E' => 37, 'F' => 38, 'G' => 39,
        'H' => 40, 'I' => 41, 'J' => 42, 'K' => 43, 'L' => 44, 'M' => 45, 'N' => 46, 'O' => 47,
        'P' => 48, 'Q' => 49, 'R' => 50, 'S' => 51, 'T' => 52, 'U' => 53, 'V' => 54, 'W' => 55,
        'X' => 56, 'Y' => 57, 'Z' => 58, '[' => 59, '\\' => 60, ']' => 61, '^' => 62, '_' => 63,
        '`' => 64, 'a' => 65, 'b' => 66, 'c' => 67, 'd' => 68, 'e' => 69, 'f' => 70, 'g' => 71,
        'h' => 72, 'i' => 73, 'j' => 74, 'k' => 75, 'l' => 76, 'm' => 77, 'n' => 78, 'o' => 79,
        'p' => 80, 'q' => 81, 'r' => 82, 's' => 83, 't' => 84, 'u' => 85, 'v' => 86, 'w' => 87,
        'x' => 88, 'y' => 89, 'z' => 90, '{' => 91, '|' => 92, '}' => 93, '~' => 94,
    ];

    // Patterns for 0-106 (bars/spaces widths)
    private static $patterns = [
        0 => '212222', 1 => '222122', 2 => '222221', 3 => '121223', 4 => '121322', 5 => '131222',
        6 => '122213', 7 => '122312', 8 => '132212', 9 => '221213', 10 => '221312', 11 => '231212',
        12 => '112232', 13 => '122132', 14 => '122231', 15 => '113222', 16 => '123122', 17 => '123221',
        18 => '223211', 19 => '221132', 20 => '221231', 21 => '213212', 22 => '223112', 23 => '312131',
        24 => '311222', 25 => '321122', 26 => '321221', 27 => '312212', 28 => '322112', 29 => '322211',
        30 => '212123', 31 => '212321', 32 => '232121', 33 => '111323', 34 => '131123', 35 => '131321',
        36 => '112313', 37 => '132113', 38 => '132311', 39 => '211313', 40 => '231113', 41 => '231311',
        42 => '112133', 43 => '112331', 44 => '132131', 45 => '113123', 46 => '113321', 47 => '133121',
        48 => '313121', 49 => '211331', 50 => '231131', 51 => '213113', 52 => '213311', 53 => '213131',
        54 => '311123', 55 => '311321', 56 => '331121', 57 => '312113', 58 => '312311', 59 => '332111',
        60 => '314111', 61 => '221411', 62 => '431111', 63 => '111224', 64 => '111422', 65 => '121124',
        66 => '121421', 67 => '141122', 68 => '141221', 69 => '112214', 70 => '112412', 71 => '122114',
        72 => '122411', 73 => '142112', 74 => '142211', 75 => '241211', 76 => '221114', 77 => '413111',
        78 => '241112', 79 => '134111', 80 => '111242', 81 => '121142', 82 => '121241', 83 => '114212',
        84 => '124112', 85 => '124211', 86 => '411212', 87 => '421112', 88 => '421211', 89 => '212141',
        90 => '214121', 91 => '412121', 92 => '111143', 93 => '111341', 94 => '131141', 95 => '114113',
        96 => '114311', 97 => '411113', 98 => '411311', 99 => '113141', 100 => '114131', 101 => '311141',
        102 => '411131', 103 => '211412', 104 => '211214', 105 => '211232', 106 => '2331112'
    ];

    /**
     * Genera un string SVG con el código de barras Code 128
     */
    public function generateSVG(string $text, int $height = 40, int $barWidth = 1, int $padding = 4): string
    {
        $code = [104]; // Start Code B
        $sum = 104;

        for ($i = 0; $i < strlen($text); $i++) {
            $char = $text[$i];
            if (isset(self::$code128B[$char])) {
                $val = self::$code128B[$char];
                $code[] = $val;
                $sum += $val * ($i + 1);
            }
        }

        $checksum = $sum % 103;
        $code[] = $checksum;
        $code[] = 106; // Stop Code

        $totalWidth = $padding * 2;
        $rects = [];
        $currentX = $padding;

        foreach ($code as $c) {
            $pattern = self::$patterns[$c];
            for ($j = 0; $j < strlen($pattern); $j++) {
                $width = (int)$pattern[$j] * $barWidth;
                if ($j % 2 === 0) { // Bar
                    $rects[] = sprintf('<rect x="%d" y="%d" width="%d" height="%d" fill="#000000" />', $currentX, $padding, $width, $height);
                }
                $currentX += $width;
            }
        }

        $totalWidth = $currentX + $padding;
        $totalHeight = $height + ($padding * 2) + 14; // Added space for text

        $svg = [];
        $svg[] = sprintf('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">', $totalWidth, $totalHeight, $totalWidth, $totalHeight);
        $svg[] = sprintf('<rect width="%d" height="%d" fill="#ffffff" />', $totalWidth, $totalHeight);
        
        // Add barcode rects
        $svg[] = implode("\n", $rects);
        
        // Add human readable text below barcode
        $svg[] = sprintf(
            '<text x="%d" y="%d" font-family="monospace" font-size="12" fill="#000000" text-anchor="middle">%s</text>',
            $totalWidth / 2,
            $height + 12,
            $text
        );
        $svg[] = '</svg>';

        return implode("\n", $svg);
    }

    /**
     * Genera el siguiente código de barras único correlativo global con prefijo P (ej. P000000037).
     */
    public static function generarCodigoBarrasUnico(): string
    {
        // MED-3 (2DA): obtener el correlativo numérico máximo directamente desde SQL sin cargar miles de filas en memoria
        $maxP = (int) \Illuminate\Support\Facades\DB::table('productos')
            ->whereRaw("codigo_barras ~* '^[GP][0-9]+$'")
            ->selectRaw("MAX(CAST(SUBSTRING(codigo_barras FROM 2) AS INTEGER)) as max_num")
            ->value('max_num');

        $maxV = (int) \Illuminate\Support\Facades\DB::table('variantes_producto')
            ->whereRaw("codigo_barra ~* '^[GP][0-9]+$'")
            ->selectRaw("MAX(CAST(SUBSTRING(codigo_barra FROM 2) AS INTEGER)) as max_num")
            ->value('max_num');

        $maxU = (int) \Illuminate\Support\Facades\DB::table('piezas_unicas')
            ->whereRaw("codigo_barra ~* '^[GP][0-9]+$'")
            ->selectRaw("MAX(CAST(SUBSTRING(codigo_barra FROM 2) AS INTEGER)) as max_num")
            ->value('max_num');

        $maxNum = max($maxP, $maxV, $maxU, 0);
        $siguiente = $maxNum + 1;

        do {
            $codigo = sprintf('P%012d', $siguiente);
            $exists = self::existeCodigoBarrasGlobal($codigo);
            if ($exists) {
                $siguiente++;
            }
        } while ($exists);

        return $codigo;
    }

    /**
     * Verifica si un código de barras ya existe en cualquiera de las 3 tablas del catálogo
     * (productos, variantes_producto o piezas_unicas), permitiendo opcionalmente ignorar un registro.
     */
    public static function existeCodigoBarrasGlobal(string $codigo, ?string $ignorarTabla = null, ?int $ignorarId = null): bool
    {
        $codigoTrimmed = strtoupper(trim($codigo));
        if (empty($codigoTrimmed)) {
            return false;
        }

        $queryProductos = \Illuminate\Support\Facades\DB::table('productos')
            ->where('codigo_barras', $codigoTrimmed);
        if ($ignorarTabla === 'productos' && $ignorarId !== null) {
            $queryProductos->where('id_producto', '!=', $ignorarId);
        }
        if ($queryProductos->exists()) {
            return true;
        }

        $queryVariantes = \Illuminate\Support\Facades\DB::table('variantes_producto')
            ->where('codigo_barra', $codigoTrimmed);
        if ($ignorarTabla === 'variantes_producto' && $ignorarId !== null) {
            $queryVariantes->where('id_variante', '!=', $ignorarId);
        }
        if ($queryVariantes->exists()) {
            return true;
        }

        $queryPiezas = \Illuminate\Support\Facades\DB::table('piezas_unicas')
            ->where('codigo_barra', $codigoTrimmed);
        if ($ignorarTabla === 'piezas_unicas' && $ignorarId !== null) {
            $queryPiezas->where('id_pieza', '!=', $ignorarId);
        }
        return $queryPiezas->exists();
    }
}
