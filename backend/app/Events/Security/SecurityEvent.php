<?php

namespace App\Events\Security;

use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class SecurityEvent
{
    use Dispatchable, SerializesModels;

    public readonly string $ip;
    public readonly string $userAgent;
    public readonly string $os;
    public readonly string $browser;
    public readonly string $device;

    public function __construct(
        public readonly string $evento,
        public readonly ?int $actorId,
        public readonly ?int $afectadoId = null,
        public readonly array $metadatos = []
    ) {
        if (app()->bound('request')) {
            $request = request();
            $this->ip = $request->ip() ?? '0.0.0.0';
            $ua = $request->userAgent() ?? 'Unknown';
            $this->userAgent = substr($ua, 0, 300);
            $this->os = $this->parseOS($ua);
            $this->browser = $this->parseBrowser($ua);
            $this->device = $this->parseDevice($ua);
        } else {
            $this->ip = '0.0.0.0';
            $this->userAgent = 'CLI';
            $this->os = 'N/A';
            $this->browser = 'N/A';
            $this->device = 'sistema';
        }
    }

    private function parseOS(string $ua): string
    {
        if (preg_match('/windows|win32/i', $ua)) return 'Windows';
        if (preg_match('/macintosh|mac os x/i', $ua)) return 'macOS';
        if (preg_match('/android/i', $ua)) return 'Android';
        if (preg_match('/iphone|ipad/i', $ua)) return 'iOS';
        if (preg_match('/linux/i', $ua)) return 'Linux';
        return 'Unknown';
    }

    private function parseBrowser(string $ua): string
    {
        if (preg_match('/chrome/i', $ua)) return 'Chrome';
        if (preg_match('/firefox/i', $ua)) return 'Firefox';
        if (preg_match('/safari/i', $ua)) return 'Safari';
        if (preg_match('/edge/i', $ua)) return 'Edge';
        return 'Unknown';
    }

    private function parseDevice(string $ua): string
    {
        if (preg_match('/mobile|android|iphone|ipad/i', $ua)) return 'Mobile';
        return 'Desktop';
    }
}
