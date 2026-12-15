<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;

class BackupController extends Controller
{
    /**
     * Exporta la base de datos en formato SQL (.sql).
     *
     * GET /admin/respaldo/exportar
     */
    public function exportar(): JsonResponse
    {
        try {
            $fileName = 'american_giana_backup_' . date('Ymd_His') . '.sql';
            Storage::disk('local')->makeDirectory('temp_backups');
            $targetPath = Storage::disk('local')->path('temp_backups/' . $fileName);

            $dbHost     = config('database.connections.pgsql.host', '127.0.0.1');
            $dbPort     = config('database.connections.pgsql.port', '5432');
            $dbDatabase = config('database.connections.pgsql.database', 'american_giana_db');
            $dbUsername = config('database.connections.pgsql.username', 'postgres');
            $dbPassword = config('database.connections.pgsql.password', '');

            // 1. Intentar con pg_dump para un volcado estándar y completo
            $success = false;
            try {
                $process = new Process([
                    'pg_dump',
                    '--host=' . $dbHost,
                    '--port=' . $dbPort,
                    '--username=' . $dbUsername,
                    '--dbname=' . $dbDatabase,
                    '--no-owner',
                    '--no-privileges',
                    '--clean',
                    '--if-exists',
                    '--file=' . $targetPath,
                ], null, [
                    'PGPASSWORD' => $dbPassword,
                ]);
                $process->setTimeout(120);
                $process->run();

                if ($process->isSuccessful() && file_exists($targetPath) && filesize($targetPath) > 0) {
                    $success = true;
                }
            } catch (\Exception $e) {
                Log::warning('pg_dump falló, usando generador SQL en PHP: ' . $e->getMessage());
            }

            // 2. Si pg_dump no pudo ejecutarse, generar el script SQL directamente con PHP
            if (!$success) {
                $sqlContent = $this->generarSqlNativo();
                file_put_contents($targetPath, $sqlContent);
            }

            return response()->json([
                'success'      => true,
                'filename'     => $fileName,
                'download_url' => route('backup.descargar', ['filename' => $fileName]),
                'message'      => 'Respaldo SQL generado exitosamente.'
            ]);

        } catch (\Exception $e) {
            Log::error('Error generando respaldo SQL de BD', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'No se pudo generar el respaldo SQL de la base de datos: ' . $e->getMessage()
            ], 500);
        }
    }

    /**
     * Genera un script SQL nativo con transacciones, SET replication_role, TRUNCATE e INSERTs
     */
    private function generarSqlNativo(): string
    {
        $tablesQuery = DB::select("
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
              AND table_type = 'BASE TABLE'
            ORDER BY table_name
        ");

        $sql = "-- ========================================================\n";
        $sql .= "-- GIANNA Moda — Respaldo de Base de Datos\n";
        $sql .= "-- Generado: " . date('Y-m-d H:i:s') . "\n";
        $sql .= "-- ========================================================\n\n";
        $sql .= "SET statement_timeout = 0;\n";
        $sql .= "SET client_encoding = 'UTF8';\n";
        $sql .= "SET standard_conforming_strings = on;\n";
        $sql .= "SET check_function_bodies = false;\n";
        $sql .= "SET xmloption = content;\n";
        $sql .= "SET client_min_messages = warning;\n";
        $sql .= "SET row_security = off;\n\n";
        $sql .= "SET session_replication_role = 'replica';\n\n";
        $sql .= "BEGIN;\n\n";

        foreach ($tablesQuery as $t) {
            $tableName = $t->table_name;
            if ($tableName === 'migrations') {
                continue;
            }

            $rows = DB::table($tableName)->get();

            $sql .= "--\n-- Datos para la tabla \"$tableName\"\n--\n";
            $sql .= "TRUNCATE TABLE \"$tableName\" CASCADE;\n";

            if ($rows->count() > 0) {
                foreach ($rows as $row) {
                    $rowArray = (array) $row;
                    $columns = array_keys($rowArray);
                    $escapedCols = array_map(fn($c) => "\"$c\"", $columns);

                    $values = [];
                    foreach ($rowArray as $val) {
                        if ($val === null) {
                            $values[] = 'NULL';
                        } elseif (is_bool($val)) {
                            $values[] = $val ? 'TRUE' : 'FALSE';
                        } elseif (is_int($val) || is_float($val)) {
                            $values[] = $val;
                        } else {
                            $escaped = str_replace("'", "''", (string) $val);
                            $values[] = "'" . $escaped . "'";
                        }
                    }

                    $sql .= "INSERT INTO \"$tableName\" (" . implode(', ', $escapedCols) . ") VALUES (" . implode(', ', $values) . ");\n";
                }

                // Ajuste de secuencias
                $primaryKeyQuery = DB::select("
                    SELECT a.attname
                    FROM pg_index i
                    JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
                    WHERE i.indrelid = ?::regclass AND i.indisprimary
                ", [$tableName]);

                if (!empty($primaryKeyQuery)) {
                    $pkName = $primaryKeyQuery[0]->attname;
                    $maxId = DB::table($tableName)->max($pkName);
                    if ($maxId) {
                        $seqNameQuery = DB::select("SELECT pg_get_serial_sequence(?, ?)", [$tableName, $pkName]);
                        if (!empty($seqNameQuery) && $seqNameQuery[0]->pg_get_serial_sequence) {
                            $seqName = $seqNameQuery[0]->pg_get_serial_sequence;
                            $sql .= "SELECT setval('$seqName', $maxId, true);\n";
                        }
                    }
                }
            }

            $sql .= "\n";
        }

        $sql .= "COMMIT;\n\n";
        $sql .= "SET session_replication_role = 'origin';\n";

        return $sql;
    }

    /**
     * Descarga el archivo de respaldo generado temporalmente.
     *
     * GET /admin/respaldo/descargar/{filename}
     */
    public function descargar(string $filename)
    {
        $safeFilename = basename($filename);
        if (!preg_match('/^[a-zA-Z0-9_\-\.]+\.(sql|json)$/', $safeFilename)) {
            abort(400, 'Nombre de archivo de respaldo no válido.');
        }

        $path = 'temp_backups/' . $safeFilename;

        if (!Storage::disk('local')->exists($path)) {
            abort(404, 'El archivo de respaldo solicitado no existe.');
        }

        $filePath = Storage::disk('local')->path($path);
        $headers = [
            'Content-Type' => str_ends_with($safeFilename, '.sql') ? 'application/sql' : 'application/json',
            'Content-Disposition' => 'attachment; filename="' . $safeFilename . '"',
        ];

        return response()->download($filePath, $safeFilename, $headers)->deleteFileAfterSend(true);
    }

    /**
     * Restaura la base de datos a partir de un archivo de respaldo SQL (o JSON).
     *
     * POST /admin/respaldo/importar
     */
    public function importar(Request $request): JsonResponse
    {
        $request->validate([
            'file' => 'required|file',
        ]);

        $uploadedFile = $request->file('file');
        $extension = strtolower($uploadedFile->getClientOriginalExtension());
        $realPath = $uploadedFile->getRealPath();

        try {
            if ($extension === 'sql' || $extension === 'txt') {
                return $this->importarSql($realPath);
            }

            if ($extension === 'json') {
                return $this->importarJson($realPath);
            }

            $firstBytes = file_get_contents($realPath, false, null, 0, 50);
            if (str_contains($firstBytes, '{') || str_contains($firstBytes, '[')) {
                return $this->importarJson($realPath);
            }

            return $this->importarSql($realPath);

        } catch (\Exception $e) {
            Log::error('Error restaurando base de datos', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Falló la restauración de la base de datos: ' . $e->getMessage()
            ], 500);
        }
    }

    private function importarSql(string $filePath): JsonResponse
    {
        $dbHost     = config('database.connections.pgsql.host', '127.0.0.1');
        $dbPort     = config('database.connections.pgsql.port', '5432');
        $dbDatabase = config('database.connections.pgsql.database', 'american_giana_db');
        $dbUsername = config('database.connections.pgsql.username', 'postgres');
        $dbPassword = config('database.connections.pgsql.password', '');

        // 1. Intentar con psql CLI para máxima velocidad y soporte completo de comandos
        $success = false;
        try {
            $process = new Process([
                'psql',
                '--host=' . $dbHost,
                '--port=' . $dbPort,
                '--username=' . $dbUsername,
                '--dbname=' . $dbDatabase,
                '--file=' . $filePath,
            ], null, [
                'PGPASSWORD' => $dbPassword,
            ]);
            $process->setTimeout(300);
            $process->run();

            if ($process->isSuccessful()) {
                $success = true;
            } else {
                Log::warning('psql CLI reportó advertencia o error: ' . $process->getErrorOutput());
            }
        } catch (\Exception $e) {
            Log::warning('psql CLI falló al importar, usando DB::unprepared: ' . $e->getMessage());
        }

        // 2. Si psql no se pudo ejecutar, ejecutar mediante DB::unprepared
        if (!$success) {
            $sqlContent = file_get_contents($filePath);
            DB::unprepared($sqlContent);
        }

        return response()->json([
            'success' => true,
            'message' => 'Base de datos restaurada con éxito a partir del archivo SQL.'
        ]);
    }

    private function importarJson(string $filePath): JsonResponse
    {
        $fileContent = file_get_contents($filePath);
        $backupData = json_decode($fileContent, true);

        if (json_last_error() !== JSON_ERROR_NONE || !is_array($backupData)) {
            return response()->json([
                'success' => false,
                'message' => 'El archivo proporcionado no tiene un formato JSON válido.'
            ], 400);
        }

        DB::transaction(function () use ($backupData) {
            DB::statement("SET session_replication_role = 'replica';");

            foreach ($backupData as $table => $rows) {
                $tableExists = DB::select("
                    SELECT EXISTS (
                        SELECT FROM information_schema.tables 
                        WHERE table_schema = 'public' 
                          AND table_name = ?
                    )
                ", [$table])[0]->exists;

                if (!$tableExists) {
                    continue;
                }

                DB::table($table)->truncate();

                if (!empty($rows)) {
                    $chunks = array_chunk($rows, 200);
                    foreach ($chunks as $chunk) {
                        foreach ($chunk as &$row) {
                            foreach ($row as $colName => &$colVal) {
                                if (is_string($colVal) && ($decoded = json_decode($colVal, true)) !== null && json_last_error() === JSON_ERROR_NONE) {
                                    $colVal = $decoded;
                                }
                            }
                        }
                        DB::table($table)->insert($chunk);
                    }

                    $primaryKeyQuery = DB::select("
                        SELECT a.attname
                        FROM pg_index i
                        JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
                        WHERE i.indrelid = ?::regclass AND i.indisprimary
                    ", [$table]);

                    if (!empty($primaryKeyQuery)) {
                        $pkName = $primaryKeyQuery[0]->attname;
                        $maxId = DB::table($table)->max($pkName);
                        if ($maxId) {
                            $seqNameQuery = DB::select("SELECT pg_get_serial_sequence(?, ?)", [$table, $pkName]);
                            if (!empty($seqNameQuery) && $seqNameQuery[0]->pg_get_serial_sequence) {
                                $seqName = $seqNameQuery[0]->pg_get_serial_sequence;
                                DB::statement("SELECT setval(?, ?, true)", [$seqName, $maxId]);
                            }
                        }
                    }
                }
            }

            DB::statement("SET session_replication_role = 'origin';");
        });

        return response()->json([
            'success' => true,
            'message' => 'Base de datos restaurada con éxito a partir del archivo de respaldo.'
        ]);
    }
}

