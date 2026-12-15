<?php

namespace App\Domain\Auth\DTOs;

use App\Domain\Auth\ValueObjects\CorreoCorporativo;

class RegistroUsuarioDTO
{
    public function __construct(
        public readonly string $nombre,
        public readonly string $apellidos,
        public readonly string $cargo,
        public readonly string $rol,
        public readonly CorreoCorporativo $correo
    ) {}

    public static function fromRequest(array $data): self
    {
        return new self(
            nombre: $data['nombre'],
            apellidos: $data['apellidos'],
            cargo: $data['cargo'],
            rol: $data['rol'],
            correo: new CorreoCorporativo($data['correo'] ?? $data['correo_corporativo'] ?? '')
        );
    }
}
