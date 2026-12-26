<?php

declare(strict_types=1);

return [
    'enabled' => env('CODEBOOK_ENABLED', true),

    'route' => env('CODEBOOK_ROUTE', 'dev/codebook'),

    'path' => env('CODEBOOK_PATH'),

    'node' => env('CODEBOOK_NODE'),

    'editor' => env('CODEBOOK_EDITOR', 'phpstorm'),

    'project_path' => env('CODEBOOK_PROJECT_PATH'),

    'output' => null,
    'home' => null,
];
