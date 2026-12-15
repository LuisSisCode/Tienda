<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class HardwareController extends Controller
{
    /**
     * Ejecuta un script de PowerShell de forma segura usando EncodedCommand UTF-16LE
     */
    private function runPowerShell(string $script): ?string
    {
        try {
            $fullScript = '$ProgressPreference = "SilentlyContinue"; [Console]::OutputEncoding = [System.Text.Encoding]::UTF8; ' . $script;
            $utf16le = mb_convert_encoding($fullScript, 'UTF-16LE', 'UTF-8');
            $base64 = base64_encode($utf16le);
            $output = shell_exec("powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand {$base64}");
            
            if (!$output) return null;

            // Asegurar codificación UTF-8 limpia y válida
            $detected = mb_detect_encoding($output, ['UTF-8', 'Windows-1252', 'ISO-8859-1', 'CP850'], true) ?: 'UTF-8';
            $output = mb_convert_encoding($output, 'UTF-8', $detected);

            // Filtrar cualquier cabecera XML de stream si existiera
            if (str_contains($output, '{') || str_contains($output, '[')) {
                $startPos = min(
                    strpos($output, '{') !== false ? strpos($output, '{') : PHP_INT_MAX,
                    strpos($output, '[') !== false ? strpos($output, '[') : PHP_INT_MAX
                );
                if ($startPos !== PHP_INT_MAX) {
                    $output = substr($output, $startPos);
                }
            }

            return trim($output);
        } catch (\Throwable $e) {
            return null;
        }
    }

    /**
     * Determina si una impresora de Windows está verdaderamente conectada y encendida
     * verificando tanto el Spooler como los dispositivos físicos PnP (USB/Bluetooth/Serie)
     */
    private function isPrinterPhysicallyOnline(array $printer, array $presentPnpList): bool
    {
        if (!empty($printer['WorkOffline'])) {
            return false;
        }

        $name = strtolower($printer['Name'] ?? '');
        $driver = strtolower($printer['DriverName'] ?? '');
        $port = strtolower($printer['PortName'] ?? '');

        // Impresoras virtuales de software de Windows (PDF, XPS, Fax)
        if (
            str_contains($port, 'portprompt') || 
            str_contains($port, 'shrfax') || 
            str_contains($name, 'pdf') || 
            str_contains($name, 'xps') || 
            str_contains($name, 'fax')
        ) {
            return true;
        }

        // Si la lista de dispositivos PnP no está disponible o viene vacía, confiar en el estado del Spooler
        if (empty($presentPnpList)) {
            return true;
        }

        // Para impresoras físicas (USB, Bluetooth, Serie): Debe haber un dispositivo PnP activo actualmente conectado
        foreach ($presentPnpList as $pnpItem) {
            $itemLower = strtolower($pnpItem);
            if (
                (!empty($driver) && str_contains($itemLower, $driver)) ||
                (!empty($name) && str_contains($itemLower, $name)) ||
                (str_contains($name, 'rongta') && str_contains($itemLower, '80series')) ||
                (str_contains($driver, '80normal') && str_contains($itemLower, '80series')) ||
                (str_contains($name, 'dp30') && str_contains($itemLower, 'dp30')) ||
                str_contains($itemLower, 'usb printing support') ||
                str_contains($itemLower, 'compatibilidad con impresoras usb') ||
                str_contains($itemLower, 'usbprint')
            ) {
                return true;
            }
        }

        // Fallback: Si el puerto es USB/COM o el spooler indica estado disponible (0 ó 3)
        $printerStatus = (int) ($printer['PrinterStatus'] ?? 0);
        if ($printerStatus === 3 || $printerStatus === 0 || str_starts_with($port, 'usb') || str_starts_with($port, 'com')) {
            return true;
        }

        return false;
    }

    /**
     * Obtiene la lista completa de impresoras y dispositivos de puertos (USB, Bluetooth, COM) en Windows
     */
    public function getPrinters(Request $request): JsonResponse
    {
        $forceRefresh = $request->boolean('refresh', false);
        $cacheKey = 'hardware_devices_detected_v3';

        if (!$forceRefresh && Cache::has($cacheKey)) {
            return new JsonResponse(Cache::get($cacheKey));
        }

        $printers = [];
        $devices = [];
        $ports = [];
        $presentPnpList = [];
        $isWindows = strtoupper(substr(PHP_OS, 0, 3)) === 'WIN';

        if ($isWindows) {
            // Script consolidado de PowerShell para capturar estado real de hardware físico PnP
            $consolidatedScript = <<<'POWERSHELL'
$p = @(Get-CimInstance Win32_Printer 2>$null | Select-Object Name,DriverName,PortName,PrinterStatus,WorkOffline,Default);
$c = @([System.IO.Ports.SerialPort]::GetPortNames());
$presentPnp = @(Get-PnpDevice -PresentOnly 2>$null | Where-Object { $_.Class -in 'Printer','USB','USBDevice','SoftwareDevice','Ports','Bluetooth' } | ForEach-Object { "$($_.FriendlyName)|$($_.InstanceId)" });
@{ printers = $p; ports = $c; pnp = $presentPnp } | ConvertTo-Json -Depth 3 -Compress
POWERSHELL;

            $output = $this->runPowerShell($consolidatedScript);

            if ($output) {
                $decoded = json_decode($output, true);
                if (is_array($decoded)) {
                    if (!empty($decoded['printers'])) {
                        $rawPrinters = $decoded['printers'];
                        $printers = isset($rawPrinters['Name']) ? [$rawPrinters] : (is_array($rawPrinters) ? $rawPrinters : []);
                    }
                    if (!empty($decoded['ports'])) {
                        $rawPorts = $decoded['ports'];
                        $ports = is_array($rawPorts) ? $rawPorts : [$rawPorts];
                    }
                    if (!empty($decoded['pnp'])) {
                        $rawPnp = $decoded['pnp'];
                        $presentPnpList = is_array($rawPnp) ? $rawPnp : [$rawPnp];
                    }
                }
            }
        }

        // Combinar todo en una lista unificada de dispositivos disponibles
        $allDevices = [];

        // Agregar impresoras con estado de hardware físico real
        foreach ($printers as $p) {
            if (empty($p['Name'])) continue;
            $isOnline = $this->isPrinterPhysicallyOnline($p, $presentPnpList);
            $isDefault = !empty($p['Default']);

            $allDevices[] = [
                'id' => 'printer_' . md5($p['Name']),
                'name' => $p['Name'],
                'type' => 'Impresora Windows',
                'category' => 'printer',
                'port' => $p['PortName'] ?? 'Spooler',
                'driver' => $p['DriverName'] ?? 'Genérico',
                'status' => $isOnline ? 'En Línea' : 'Desconectada / Offline',
                'is_online' => $isOnline,
                'is_offline' => !$isOnline,
                'is_default' => $isDefault,
                'source' => 'windows_printer'
            ];
        }

        // Agregar puertos COM detectados
        foreach ($ports as $portName) {
            if (empty($portName)) continue;
            $allDevices[] = [
                'id' => 'port_' . md5($portName),
                'name' => 'Puerto Serie (' . $portName . ')',
                'type' => 'Puerto COM',
                'category' => 'ports',
                'port' => $portName,
                'driver' => 'Serial',
                'status' => 'Disponible',
                'is_online' => true,
                'source' => 'serial_port'
            ];
        }

        $responseData = [
            'success' => true,
            'is_windows' => $isWindows,
            'installed_printers' => $printers,
            'pnp_devices' => $devices,
            'com_ports' => $ports,
            'available_devices' => $allDevices,
            'total_detected' => count($allDevices)
        ];

        // Cachear durante 15 segundos para respuesta ágil con refresco rápido de hardware
        Cache::put($cacheKey, $responseData, now()->addSeconds(15));

        return new JsonResponse($responseData);
    }

    /**
     * Establece una impresora como la predeterminada de Windows
     */
    public function setAsDefaultPrinter(Request $request): JsonResponse
    {
        $printerName = trim($request->input('printer_name', ''));
        if (empty($printerName)) {
            return response()->json(['success' => false, 'message' => 'Nombre de impresora inválido.'], 422);
        }

        $escapedName = addslashes($printerName);
        $psScript = <<<POWERSHELL
Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Windows' -Name 'LegacyDefaultPrinterMode' -Value 1 -Force
(New-Object -ComObject WScript.Network).SetDefaultPrinter('{$escapedName}')
POWERSHELL;

        $this->runPowerShell($psScript);

        // Invalidar caché
        Cache::forget('hardware_devices_detected_v3');

        return response()->json([
            'success' => true,
            'message' => "Impresora '{$printerName}' establecida como predeterminada de Windows."
        ]);
    }

    /**
     * Prepara el entorno antes de imprimir:
     * 1. Verifica que la impresora solicitada exista en Windows.
     * 2. Comprueba que esté verdaderamente conectada y encendida mediante hardware PnP.
     * 3. La establece como la predeterminada de Windows para que el navegador dirija la impresión al dispositivo exacto.
     */
    public function preparePrint(Request $request): JsonResponse
    {
        $printerName = trim($request->input('printer_name', ''));
        $jobType = trim($request->input('job_type', 'ticket')); // 'ticket' | 'label'

        $isWindows = strtoupper(substr(PHP_OS, 0, 3)) === 'WIN';
        if (!$isWindows) {
            return response()->json([
                'success' => true,
                'connected' => true,
                'is_windows' => false,
                'is_local_windows' => false,
                'message' => 'Entorno no Windows (modo prueba).'
            ]);
        }

        // Script PowerShell para obtener todas las impresoras instaladas y los dispositivos físicos PnP en vivo
        $psCheckScript = <<<'POWERSHELL'
$printers = @(Get-CimInstance Win32_Printer 2>$null | Select-Object Name,DriverName,PortName,PrinterStatus,WorkOffline,Default);
$presentPnp = @(Get-PnpDevice -PresentOnly 2>$null | Where-Object { $_.Class -in 'Printer','USB','USBDevice','SoftwareDevice','Ports','Bluetooth' } | ForEach-Object { "$($_.FriendlyName)|$($_.InstanceId)" });
@{ printers = $printers; pnp = $presentPnp } | ConvertTo-Json -Depth 3 -Compress
POWERSHELL;

        $output = $this->runPowerShell($psCheckScript);
        $printers = [];
        $presentPnpList = [];

        if ($output) {
            $decoded = json_decode($output, true);
            if (is_array($decoded)) {
                if (!empty($decoded['printers'])) {
                    $rawPrinters = $decoded['printers'];
                    $printers = isset($rawPrinters['Name']) ? [$rawPrinters] : (is_array($rawPrinters) ? $rawPrinters : []);
                }
                if (!empty($decoded['pnp'])) {
                    $rawPnp = $decoded['pnp'];
                    $presentPnpList = is_array($rawPnp) ? $rawPnp : [$rawPnp];
                }
            }
        }

        // Buscar impresora según la selección configurada por el usuario
        $targetPrinter = null;
        if (!empty($printerName)) {
            foreach ($printers as $p) {
                if (isset($p['Name']) && strcasecmp(trim($p['Name']), trim($printerName)) === 0) {
                    $targetPrinter = $p;
                    break;
                }
            }
        }

        // Si no se pasó un nombre específico o no se encontró, buscar sugerencia inicial según el tipo
        if (!$targetPrinter && empty($printerName)) {
            foreach ($printers as $p) {
                $nameLower = strtolower($p['Name'] ?? '');
                if ($jobType === 'label') {
                    if (str_contains($nameLower, 'dp30') || str_contains($nameLower, 'dp23') || str_contains($nameLower, 'label') || str_contains($nameLower, 'etiqueta') || str_contains($nameLower, 'barcode') || str_contains($nameLower, 'zebra') || str_contains($nameLower, 'xprinter') || str_contains($nameLower, 'niimbot')) {
                        $targetPrinter = $p;
                        break;
                    }
                } else {
                    if (str_contains($nameLower, 'rongta') || str_contains($nameLower, 'rp328') || str_contains($nameLower, 'pos-80') || str_contains($nameLower, '80mm') || str_contains($nameLower, 'epson') || str_contains($nameLower, 'tm-t') || str_contains($nameLower, 'bixolon') || str_contains($nameLower, 'thermal') || str_contains($nameLower, 'ticket')) {
                        $targetPrinter = $p;
                        break;
                    }
                }
            }
        }

        if (!$targetPrinter) {
            $tipoTexto = ($jobType === 'label' ? 'Etiquetas (50x25mm)' : 'Boletas / Ventas (80mm)');
            $targetLabel = !empty($printerName) ? $printerName : "ninguna impresora asignada";
            return response()->json([
                'success' => false,
                'connected' => false,
                'is_windows' => true,
                'is_local_windows' => true,
                'error_code' => 'NOT_INSTALLED',
                'message' => "No se encontró la impresora de {$tipoTexto} ('{$targetLabel}'). Conéctela o selecciónela en el menú de Impresoras."
            ]);
        }

        $matchedName = $targetPrinter['Name'];
        $isOnline = $this->isPrinterPhysicallyOnline($targetPrinter, $presentPnpList);

        if (!$isOnline) {
            return response()->json([
                'success' => false,
                'connected' => false,
                'is_windows' => true,
                'is_local_windows' => true,
                'error_code' => 'OFFLINE',
                'printer_name' => $matchedName,
                'message' => "Impresora '{$matchedName}' no conectada o apagada. Enciéndala o conéctela por USB antes de imprimir."
            ]);
        }

        // Si está en línea, establecerla inmediatamente como predeterminada de Windows
        $escapedName = addslashes($matchedName);
        $psSetDefaultScript = <<<POWERSHELL
Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Windows' -Name 'LegacyDefaultPrinterMode' -Value 1 -Force
(New-Object -ComObject WScript.Network).SetDefaultPrinter('{$escapedName}')
POWERSHELL;
        $this->runPowerShell($psSetDefaultScript);

        // Invalidar caché
        Cache::forget('hardware_devices_detected_v3');

        return response()->json([
            'success' => true,
            'connected' => true,
            'is_windows' => true,
            'is_local_windows' => true,
            'printer_name' => $matchedName,
            'message' => "Impresora '{$matchedName}' lista y configurada."
        ]);
    }

    /**
     * Limpia la cola de impresión de Windows para evitar atascos y acumulación de documentos
     */
    public function clearPrintQueue(Request $request): JsonResponse
    {
        $printerName = trim($request->input('printer_name', ''));
        $escapedName = addslashes($printerName);

        if (!empty($printerName)) {
            $psScript = <<<POWERSHELL
Get-PrintJob -PrinterName '{$escapedName}' -ErrorAction SilentlyContinue | Remove-PrintJob -ErrorAction SilentlyContinue
POWERSHELL;
        } else {
            $psScript = <<<'POWERSHELL'
Get-Printer -ErrorAction SilentlyContinue | ForEach-Object {
    Get-PrintJob -PrinterName $_.Name -ErrorAction SilentlyContinue | Remove-PrintJob -ErrorAction SilentlyContinue
}
POWERSHELL;
        }

        $this->runPowerShell($psScript);

        return response()->json([
            'success' => true,
            'message' => 'Cola de impresión vaciada correctamente. Se eliminaron los trabajos pendientes.'
        ]);
    }

    /**
     * Obtiene la configuración de impresoras guardada en el backend (BD)
     * GET /admin/hardware/config
     */
    public function getConfig(): JsonResponse
    {
        $labelPrinter = DB::table('configuracion')->where('clave', 'impresora_etiquetas')->value('valor') ?: 'DP30S Label Printer';
        $ticketPrinter = DB::table('configuracion')->where('clave', 'impresora_tickets')->value('valor') ?: 'RONGTA 80mm Series Printer';

        return response()->json([
            'success' => true,
            'data' => [
                'impresora_etiquetas' => $labelPrinter,
                'impresora_tickets'   => $ticketPrinter,
            ]
        ]);
    }

    /**
     * Guarda la configuración de impresoras en el backend (BD)
     * POST /admin/hardware/config
     */
    public function saveConfig(Request $request): JsonResponse
    {
        $labelPrinter = trim($request->input('impresora_etiquetas', ''));
        $ticketPrinter = trim($request->input('impresora_tickets', ''));

        if (!empty($labelPrinter)) {
            DB::table('configuracion')->updateOrInsert(
                ['clave' => 'impresora_etiquetas'],
                ['valor' => $labelPrinter, 'descripcion' => 'Impresora térmica asignada para etiquetas de código de barras (50x25mm)', 'actualizado_en' => now()]
            );
        }

        if (!empty($ticketPrinter)) {
            DB::table('configuracion')->updateOrInsert(
                ['clave' => 'impresora_tickets'],
                ['valor' => $ticketPrinter, 'descripcion' => 'Impresora térmica asignada para tickets y boletas (80mm)', 'actualizado_en' => now()]
            );
        }

        \App\Services\ConfiguracionService::invalidarCache();

        return response()->json([
            'success' => true,
            'message' => 'Configuración de impresoras guardada en el servidor con éxito.',
            'data' => [
                'impresora_etiquetas' => $labelPrinter,
                'impresora_tickets'   => $ticketPrinter,
            ]
        ]);
    }

    /**
     * Firma criptográfica SHA-512 para QZ Tray.
     * Al validar contra el certificado instalado en QZ Tray,
     * elimina por completo el diálogo de seguridad "Untrusted website / Action Required".
     */
    public function signQz(Request $request)
    {
        $toSign = $request->input('request') ?? $request->getContent();
        if (empty($toSign)) {
            return response('No request payload to sign', 400);
        }

        $keyPath = storage_path('app/qz/private-key.pem');
        if (!file_exists($keyPath)) {
            return response('QZ signing key not configured on server (local override cert active)', 404);
        }

        $privKey = openssl_pkey_get_private(file_get_contents($keyPath));
        if (!$privKey) {
            return response('Unable to load private key', 500);
        }

        $signature = '';
        openssl_sign($toSign, $signature, $privKey, OPENSSL_ALGO_SHA512);

        return response(base64_encode($signature), 200)->header('Content-Type', 'text/plain');
    }

    /**
     * Retorna el certificado digital X.509 de Gianna Moda para QZ Tray
     */
    public function getQzCert()
    {
        $certPath = storage_path('app/qz/digital-certificate.txt');
        if (!file_exists($certPath)) {
            return response('Certificate not found', 404);
        }

        return response(file_get_contents($certPath), 200)->header('Content-Type', 'text/plain');
    }
}
