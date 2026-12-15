<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
    ],

    'reports' => [
        'url' => env('REPORTS_SERVICE_URL', 'http://127.0.0.1:8001'),
        'internal_key' => env('REPORTS_SERVICE_INTERNAL_KEY', 'american_giana_internal_secret_key_2026'),
        'laravel_internal_key' => env('LARAVEL_INTERNAL_API_KEY', 'laravel_internal_secret_key_2026'),
        'timeout' => (int) env('REPORTS_SERVICE_TIMEOUT', 15),
    ],

    'next' => [
        'revalidate_url' => env('NEXT_REVALIDATE_URL', 'http://localhost:3000/api/revalidate'),
        'revalidate_secret' => env('NEXT_REVALIDATE_SECRET', 'american_gianna_revalidate_secret_2026'),
    ],

];

