<?php

declare(strict_types=1);

namespace Atendwa\Codebook\Http;

final class PageFrame
{
    public static function withEditor(string $body, ?string $address): string
    {
        return blank($address)
            ? $body
            : str_replace('<html ', '<html data-served data-editor="' . e($address) . '" ', $body);
    }

    public static function withHome(string $body, ?string $address): string
    {
        if (blank($address)) {
            return $body;
        }

        $link = 'href="' . e($address) . '">All books</a>';
        $framed = preg_replace(
            '/<a class="book-title".*?<\/a>/s', "\$0<a class=\"all-books\" {$link}", $body, limit: 1, count: $count,
        );

        return $count === 1 ? (string) $framed : str_replace(
            '<header class="opening">',
            "<header class=\"opening\"><p class=\"part\"><a {$link}</p>",
            $body,
        );
    }

    public static function withWarning(string $body, ?string $problem): string
    {
        return blank($problem) ? $body : (string) preg_replace_callback(
            '/<main[^>]*>/',
            fn (array $main): string => $main[0] . '<p class="stale" role="status">This page is older than the code. '
                . "Run <code>php artisan codebook build</code>. {$problem}</p>",
            $body,
            limit: 1,
        );
    }
}
