<?php

namespace App\Services\Auth;

use App\Domain\Auth\DTOs\RegistroUsuarioDTO;
use App\Exceptions\RolInvalidoException;
use App\Mail\VerificarCorreoMail;
use App\Models\Rol;
use App\Models\Usuario;
use App\Events\Security\SecurityEvent;
use App\Enums\EstadoUsuario;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;

class CreateUserService
{
    public function __construct(
        private readonly GenerateSecurePasswordService $passwordService
    ) {}

    /**
     * @throws RolInvalidoException
     */
    public function execute(RegistroUsuarioDTO $dto, ?int $adminId = null): array
    {
        $rol = Rol::where('nombre', 'ILIKE', $dto->rol)->first();
        if (!$rol) {
            throw new RolInvalidoException("El rol '{$dto->rol}' no existe en el sistema.");
        }

        $tempPassword = $this->passwordService->generate(16);

        $user = DB::transaction(function () use ($dto, $rol, $tempPassword, $adminId) {
            $user = new Usuario();
            $user->nombre = $dto->nombre;
            $user->apellidos = $dto->apellidos;
            $user->cargo = $dto->cargo;
            $user->correo = $dto->correo->getValue();
            $user->contrasena = Hash::make($tempPassword);
            $user->password_changed = false;
            $user->mfa_enabled = false;
            $user->estado = EstadoUsuario::ACTIVO;
            $user->codigo_verificacion = null;
            $user->correo_verificado_en = now();
            $user->save();

            $user->roles()->attach($rol->id_rol);

            DB::table('historial_passwords')->insert([
                'id_usuario'    => $user->id_usuario,
                'password_hash' => $user->contrasena,
                'creado_en'     => now(),
            ]);

            event(new SecurityEvent(
                evento: 'USER_CREATED',
                actorId: $adminId,
                afectadoId: $user->id_usuario,
                metadatos: ['correo' => $user->correo, 'rol' => $dto->rol]
            ));

            return $user;
        });

        return [
            'id_usuario'        => $user->id_usuario,   // ← NUEVO
            'correo'            => $user->correo,
            'password_temporal' => $tempPassword,
        ];
    }
    /**
     * Código de verificación de 6 dígitos generado con fuente criptográficamente segura y alta entropía.
     */
    private function generarCodigoVerificacion(): string
    {
        $maxAttempts = 10;
        $codigo = '';

        for ($i = 0; $i < $maxAttempts; $i++) {
            $candidate = (string) random_int(100000, 999999);

            // 1. Descartar patrones de 3 o más dígitos idénticos consecutivos
            if (preg_match('/(.)\1{2,}/', $candidate)) {
                continue;
            }

            // 2. Descartar secuencias crecientes o decrecientes de 4 o más dígitos
            if ($this->esSecuenciaConsecutiva($candidate, 4)) {
                continue;
            }

            $codigo = $candidate;
            break;
        }

        if (empty($codigo)) {
            $codigo = (string) random_int(100000, 999999);
        }

        return $codigo;
    }

    private function esSecuenciaConsecutiva(string $cadena, int $longitudMinima = 4): bool
    {
        $len = strlen($cadena);
        if ($len < $longitudMinima) {
            return false;
        }

        for ($i = 0; $i <= $len - $longitudMinima; $i++) {
            $esAsc = true;
            $esDesc = true;
            for ($j = 0; $j < $longitudMinima - 1; $j++) {
                $curr = (int) $cadena[$i + $j];
                $next = (int) $cadena[$i + $j + 1];
                if ($next !== $curr + 1) {
                    $esAsc = false;
                }
                if ($next !== $curr - 1) {
                    $esDesc = false;
                }
            }
            if ($esAsc || $esDesc) {
                return true;
            }
        }

        return false;
    }
}