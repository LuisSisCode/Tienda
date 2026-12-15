<?php

namespace App\Console\Commands;

use App\Models\Usuario;
use Illuminate\Console\Command;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;

class EncryptLegacyMfaSecrets extends Command
{
    /**
     * El nombre y firma del comando Artisan.
     *
     * @var string
     */
    protected $signature = 'mfa:encrypt-legacy {--dry-run : Ejecuta una simulación sin realizar cambios en la base de datos}';

    /**
     * La descripción del comando.
     *
     * @var string
     */
    protected $description = 'Migra de forma segura e idempotente los secretos MFA (google2fa_secret) guardados en texto plano a formato cifrado AES-256';

    /**
     * Ejecuta el comando de consola.
     */
    public function handle(): int
    {
        $isDryRun = $this->option('dry-run');

        if ($isDryRun) {
            $this->warn('--- MODO SIMULACIÓN (--dry-run) ACTIVADO: No se modificará la base de datos ---');
        }

        $query = Usuario::whereNotNull('google2fa_secret')
            ->where('google2fa_secret', '!=', '');

        $totalUsuarios = $query->count();

        if ($totalUsuarios === 0) {
            $this->info('No se encontraron usuarios con secreto MFA registrado para procesar.');
            return Command::SUCCESS;
        }

        $this->info("Iniciando escaneo de {$totalUsuarios} usuario(s) con secreto MFA...");

        $alreadyEncryptedCount = 0;
        $migratedCount = 0;

        $progressBar = $this->output->createProgressBar($totalUsuarios);
        $progressBar->start();

        $query->chunk(100, function ($usuarios) use (&$alreadyEncryptedCount, &$migratedCount, $isDryRun, $progressBar) {
            foreach ($usuarios as $usuario) {
                $rawSecret = $usuario->getRawOriginal('google2fa_secret');

                if (empty($rawSecret)) {
                    $progressBar->advance();
                    continue;
                }

                $alreadyEncrypted = false;
                try {
                    Crypt::decryptString($rawSecret);
                    $alreadyEncrypted = true;
                } catch (DecryptException $e) {
                    $alreadyEncrypted = false;
                }

                if ($alreadyEncrypted) {
                    $alreadyEncryptedCount++;
                } else {
                    $migratedCount++;

                    if (!$isDryRun) {
                        // El mutator setGoogle2faSecretAttribute en Usuario.php cifrará automáticamente el texto plano
                        $usuario->google2fa_secret = $rawSecret;
                        $usuario->saveQuietly();
                    }
                }

                $progressBar->advance();
            }
        });

        $progressBar->finish();
        $this->newLine(2);

        $this->info('===================================================');
        $this->info('         RESUMEN DE MIGRACIÓN DE SECRETOS MFA      ');
        $this->info('===================================================');
        $this->line(" Total de usuarios analizados : <fg=cyan>{$totalUsuarios}</>");
        $this->line(" Secretos ya cifrados previamente: <fg=green>{$alreadyEncryptedCount}</>");

        if ($isDryRun) {
            $this->line(" Secretos pendientes de cifrar  : <fg=yellow>{$migratedCount}</> (Modo simulación)");
            $this->comment("\nEjecute 'php artisan mfa:encrypt-legacy' sin el flag --dry-run para aplicar los cambios.");
        } else {
            $this->line(" Secretos migrados a AES-256    : <fg=green>{$migratedCount}</>");
            $this->info("\nMigración completada con éxito.");
        }

        return Command::SUCCESS;
    }
}
