<?php

namespace App\Services\Auth;

use App\Models\Usuario;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;
use Exception;

class PasswordValidationService
{
    public function validate(Usuario $user, string $password): void
    {
        // 1. Longitud
        $length = strlen($password);
        if ($length < 12 || $length > 128) {
            throw new Exception("La contraseña debe tener entre 12 y 128 caracteres.");
        }

        // 2. Comprobar datos personales (nombre, apellidos, parte local del correo)
        $lowerPassword = strtolower($password);
        
        $personalData = [];
        if (!empty($user->nombre)) {
            $personalData[] = strtolower($user->nombre);
        }
        if (!empty($user->apellidos)) {
            $personalData[] = strtolower($user->apellidos);
        }
        if (!empty($user->nombre_completo)) {
            $parts = explode(' ', strtolower($user->nombre_completo));
            foreach ($parts as $part) {
                if (strlen($part) > 2) {
                    $personalData[] = $part;
                }
            }
        }
        if (!empty($user->correo)) {
            $personalData[] = explode('@', strtolower($user->correo))[0];
        }

        foreach ($personalData as $data) {
            if (!empty($data) && (str_contains($lowerPassword, $data) || levenshtein($lowerPassword, $data) < 3)) {
                throw new Exception("La contraseña no puede contener o parecerse a su nombre, apellidos o correo.");
            }
        }

        // 3. Complejidad
        if (!preg_match('/[A-Z]/', $password)) {
            throw new Exception("La contraseña debe incluir al menos una letra mayúscula.");
        }
        if (!preg_match('/[a-z]/', $password)) {
            throw new Exception("La contraseña debe incluir al menos una letra minúscula.");
        }
        if (!preg_match('/[0-9]/', $password)) {
            throw new Exception("La contraseña debe incluir al menos un número.");
        }
        if (!preg_match('/[^A-Za-z0-9]/', $password)) {
            throw new Exception("La contraseña debe incluir al menos un símbolo especial.");
        }

        // 4. No reutilización de las últimas 5 contraseñas (NIST SP 800-63B)
        $historial = DB::table('historial_passwords')
            ->where('id_usuario', $user->id_usuario)
            ->orderBy('id_historial', 'desc')
            ->limit(5)
            ->get();

        foreach ($historial as $entry) {
            if (password_verify($password, $entry->password_hash)) {
                throw new Exception("No puede reutilizar ninguna de las últimas 5 contraseñas.");
            }
        }
    }
}
