<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\Process;

class BackupDatabaseCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'app:backup-database
                            {--keep=14 : Días de retención para respaldos antiguos}
                            {--plain : Generar respaldo en SQL plano (.sql) en lugar de formato custom (.dump)}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Genera un respaldo diario de la base de datos PostgreSQL y limpia respaldos antiguos';

    public function handle(): int
    {
        $connectionName = config('database.default');
        $config = config("database.connections.{$connectionName}");

        if (($config['driver'] ?? null) !== 'pgsql') {
            $this->error("El driver '{$config['driver']}' no está soportado por este comando (solo pgsql).");

            return self::FAILURE;
        }

        $backupDir = storage_path('app/backups');
        File::ensureDirectoryExists($backupDir, 0750);

        $plain = (bool) $this->option('plain');
        $extension = $plain ? 'sql' : 'dump';
        $timestamp = now()->format('Ymd_His');
        $database = $config['database'];
        $filename = "backup_{$database}_{$timestamp}.{$extension}";
        $outputPath = $backupDir . DIRECTORY_SEPARATOR . $filename;

        $pgDump = env('PG_DUMP_PATH', 'pg_dump');

        $command = [
            $pgDump,
            '-h', (string) ($config['host'] ?? '127.0.0.1'),
            '-p', (string) ($config['port'] ?? '5432'),
            '-U', (string) ($config['username'] ?? 'postgres'),
            '-F', $plain ? 'p' : 'c',
            '--no-owner',
            '--no-acl',
            '-f', $outputPath,
            (string) $database,
        ];

        $process = new Process($command, null, [
            'PGPASSWORD' => (string) ($config['password'] ?? ''),
        ]);
        $process->setTimeout(300);
        $process->run();

        if (! $process->isSuccessful() || ! File::exists($outputPath) || File::size($outputPath) === 0) {
            $error = trim($process->getErrorOutput() ?: $process->getOutput());
            File::delete($outputPath);
            Log::error('Fallo al generar respaldo de base de datos', [
                'database' => $database,
                'error' => $error,
            ]);
            $this->error("Error al generar respaldo: {$error}");

            return self::FAILURE;
        }

        $deleted = $this->pruneOldBackups($backupDir, (int) $this->option('keep'));
        $sizeKb = round(File::size($outputPath) / 1024, 2);

        Log::info('Respaldo de base de datos generado correctamente', [
            'file' => $filename,
            'size_kb' => $sizeKb,
            'pruned' => $deleted,
        ]);

        $this->info("Respaldo generado: {$outputPath} ({$sizeKb} KB). Antiguos eliminados: {$deleted}.");

        return self::SUCCESS;
    }

    /**
     * Elimina archivos de respaldo más antiguos que los días configurados.
     */
    private function pruneOldBackups(string $directory, int $keepDays): int
    {
        if ($keepDays <= 0) {
            return 0;
        }

        $cutoff = now()->subDays($keepDays)->getTimestamp();
        $deleted = 0;

        foreach (File::files($directory) as $file) {
            if (! in_array($file->getExtension(), ['dump', 'sql'], true)) {
                continue;
            }

            if ($file->getMTime() < $cutoff && File::delete($file->getPathname())) {
                $deleted++;
            }
        }

        return $deleted;
    }
}
