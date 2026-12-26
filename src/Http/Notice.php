<?php

declare(strict_types=1);

namespace Atendwa\Codebook\Http;

use Illuminate\Http\Response;

final class Notice
{
    public static function noBook(): Response
    {
        return self::show('No book yet', <<<'HTML'
            Ask your agent to use the skill <code>writing-codebook</code> in this project.
            It writes the book in the folder <code>.codebook</code>.
            HTML);
    }

    public static function notBuilt(string $reason): Response
    {
        return self::show('The book is not built', <<<HTML
            Run <code>php artisan codebook build</code> in the project, then reload this page.<br><br>{$reason}
            HTML);
    }

    private static function show(string $title, string $text): Response
    {
        return response(<<<HTML
            <!doctype html>
            <html lang="en">
            <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>{$title}</title>
            <style>
            :root{color-scheme:light dark}
            body{font:17px/1.6 system-ui,sans-serif;max-width:36rem;margin:20vh auto;padding:0 24px}
            h1{font-size:30px;font-weight:600}
            code{font-family:ui-monospace,monospace}
            </style>
            </head>
            <body><h1>{$title}</h1><p>{$text}</p></body>
            </html>
            HTML, 200, ['Cache-Control' => 'no-cache']);
    }
}
