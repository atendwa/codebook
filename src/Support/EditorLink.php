<?php

declare(strict_types=1);

namespace Atendwa\Codebook\Support;

use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

final class EditorLink
{
    private const array ADDRESSES = [
        'phpstorm' => 'phpstorm://open?file={file}&line={line}',
        'vscode' => 'vscode://file/{file}:{line}',
        'cursor' => 'cursor://file/{file}:{line}',
        'zed' => 'zed://file/{file}:{line}',
    ];

    public static function forBook(string $book): ?string
    {
        $editor = Setting::text('editor');

        return blank($editor)
            ? null
            : str_replace('{file}', self::root($book) . '/{file}', self::ADDRESSES[$editor] ?? $editor);
    }

    private static function root(string $book): string
    {
        $project = Str::rtrim(Setting::text('project_path') ?? base_path(), '/');
        $root = File::json("{$book}/book.json")['root'] ?? null;

        if (! is_string($root) || ! str_starts_with($book, base_path() . '/')) {
            return $project;
        }

        return self::withoutDots(
            str_starts_with($root, '/') ? $root : $project . Str::after($book, base_path()) . "/{$root}"
        );
    }

    private static function withoutDots(string $path): string
    {
        do {
            $path = (string) preg_replace(
                '#/(?!\.\.?/)[^/]+/\.\.(?=/|$)|/\.(?=/|$)#', '', Str::rtrim($path, '/'), limit: 1, count: $count,
            );
        } while ($count > 0);

        return $path;
    }
}
