<?php

namespace App\Services\Auth;

use InvalidArgumentException;

class GenerateSecurePasswordService
{
    public function generate(int $length = 16): string
    {
        if ($length < 12 || $length > 128) {
            throw new InvalidArgumentException("La longitud debe estar entre 12 y 128 caracteres.");
        }

        $uppercase = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Excluidos 'I', 'O' para legibilidad
        $lowercase = 'abcdefghjkmnpqrstuvwxyz'; // Excluido 'l'
        $numbers = '23456789';                   // Excluidos '0', '1'
        $symbols = '!@#$%^&*()_+-=[]{}|;:,.<>?';

        // Garantizar al menos un carácter de cada tipo
        $password = [
            $uppercase[random_int(0, strlen($uppercase) - 1)],
            $lowercase[random_int(0, strlen($lowercase) - 1)],
            $numbers[random_int(0, strlen($numbers) - 1)],
            $symbols[random_int(0, strlen($symbols) - 1)],
        ];

        $allChars = $uppercase . $lowercase . $numbers . $symbols;
        $allCharsLength = strlen($allChars) - 1;

        for ($i = 4; $i < $length; $i++) {
            $password[] = $allChars[random_int(0, $allCharsLength)];
        }

        // Mezclar criptográficamente el array
        shuffle($password);

        return implode('', $password);
    }
}
