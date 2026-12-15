<?php

namespace App\Domain\Auth\ValueObjects;

use App\Exceptions\CorreoInvalidoException;

class CorreoCorporativo
{
    private string $value;

    public function __construct(string $correo)
    {
        $correoNormalizado = filter_var(trim(strtolower($correo)), FILTER_VALIDATE_EMAIL);

        if (!$correoNormalizado) {
            throw new CorreoInvalidoException('El correo proporcionado no es válido.');
        }

        $dominio = substr(strrchr($correoNormalizado, '@'), 1);

        if (!$this->dominioResuelveCorreo($dominio)) {
            throw new CorreoInvalidoException('El dominio del correo no es válido o no puede recibir correos.');
        }

        $this->value = $correoNormalizado;
    }

    public function getValue(): string
    {
        return $this->value;
    }

    public function __toString(): string
    {
        return $this->value;
    }

    private function dominioResuelveCorreo(string $dominio): bool
    {
        return checkdnsrr($dominio, 'MX') || checkdnsrr($dominio, 'A');
    }
}