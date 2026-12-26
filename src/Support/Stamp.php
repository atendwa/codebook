<?php

declare(strict_types=1);

namespace Atendwa\Codebook\Support;

use Illuminate\Support\Facades\File;

final readonly class Stamp
{
    public function __construct(private string $file, private string $program) {}

    /**
     * @phpstan-impure
     */
    public function isCurrent(string $book): bool
    {
        clearstatcache();

        $files = is_file($this->file) ? json_decode(File::get($this->file), associative: true) : null;

        if (! is_array($files) || filemtime($this->file) < filemtime($this->program)) {
            return false;
        }

        return collect($files)->every(
            fn (mixed $known, int|string $name): bool => is_string($known)
                && self::state("{$book}/{$name}") === preg_replace('/\d{3}:/', ':', $known)
        );
    }

    private static function state(string $path): string
    {
        return match (true) {
            is_file($path) => filemtime($path) . ':' . filesize($path),
            is_dir($path) => filemtime($path) . ':',
            default => '',
        };
    }
}
