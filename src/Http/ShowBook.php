<?php

declare(strict_types=1);

namespace Atendwa\Codebook\Http;

use Atendwa\Codebook\Engine;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Shows the book inside the app. The pages hold the source code, so this works in the local environment only.
 */
class ShowBook
{
    private const TYPES = [
        'html' => 'text/html; charset=utf-8', 'css' => 'text/css', 'js' => 'text/javascript', 'svg' => 'image/svg+xml', 'woff2' => 'font/woff2',
        'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'gif' => 'image/gif', 'webp' => 'image/webp', 'avif' => 'image/avif',
    ];

    private const EDITORS = [
        'phpstorm' => 'phpstorm://open?file={file}&line={line}',
        'vscode' => 'vscode://file/{file}:{line}',
        'cursor' => 'cursor://file/{file}:{line}',
        'zed' => 'zed://file/{file}:{line}',
    ];

    public function __construct(private readonly Engine $engine) {}

    public function __invoke(string $page = ''): Response|RedirectResponse
    {
        // Again, because the routes may have been cached in another environment.
        abort_unless(self::isAllowed(), 404);

        if ($page === '') {
            return redirect()->route('codebook', ['page' => 'index.html']);
        }

        $isPage = str_ends_with($page, '.html');
        $warning = $isPage ? $this->refresh() : null;

        if ($warning instanceof Response) {
            return $warning;
        }

        $output = $this->engine->output();
        $file = $isPage && is_file("{$output}/broken.html") ? "{$output}/broken.html" : realpath("{$output}/{$page}");
        $type = self::TYPES[pathinfo($page, PATHINFO_EXTENSION)] ?? null;

        abort_unless($type !== null && is_string($file) && is_file($file) && str_starts_with($file, realpath($output) . DIRECTORY_SEPARATOR), 404);

        $body = File::get($file);

        if ($isPage) {
            $body = $this->prepare($body, $warning);
        }

        return response($body, 200, ['Content-Type' => $type, 'Cache-Control' => 'no-cache', 'X-Content-Type-Options' => 'nosniff']);
    }

    public static function isAllowed(): bool
    {
        return app()->isLocal() && config('codebook.enabled') === true;
    }

    /**
     * Builds when something changed. Returns a page when there is nothing to show, or a warning when what there is, is old.
     */
    private function refresh(): Response|string|null
    {
        $book = $this->engine->book();

        if ($book === null) {
            return $this->message('No book yet', 'Ask your agent to use the skill <code>writing-codebook</code> in this project. It writes the book in the folder <code>.codebook</code>.');
        }

        if (! $this->engine->isStale($book)) {
            return null;
        }

        try {
            $this->engine->build($book);

            return null;
        } catch (RuntimeException $exception) {
            $reason = e($exception->getMessage());

            return is_file($this->engine->output('site/index.html'))
                ? "This page is older than the code. Run <code>php artisan codebook build</code>. {$reason}"
                : $this->message('The book is not built', "Run <code>php artisan codebook build</code> in the project, then reload this page.<br><br>{$reason}");
        }
    }

    private function prepare(string $body, ?string $warning): string
    {
        $editor = config('codebook.editor');

        if (is_string($editor) && $editor !== '') {
            $address = str_replace('{file}', $this->root() . '/{file}', self::EDITORS[$editor] ?? $editor);
            $body = str_replace('<html ', '<html data-served data-editor="' . e($address) . '" ', $body);
        }

        $home = config('codebook.home');

        if (is_string($home) && $home !== '') {
            $body = (string) preg_replace('/<a class="book-title".*?<\/a>/s', '$0<a class="all-books" href="' . e($home) . '">All books</a>', $body, 1, $count);
            // The page about what is wrong has no bar.
            $body = $count === 1 ? $body : str_replace('<header class="opening">', '<header class="opening"><p class="part"><a href="' . e($home) . '">All books</a></p>', $body);
        }

        return $warning === null ? $body : (string) preg_replace_callback('/<main[^>]*>/', static fn (array $main): string => "{$main[0]}<p class=\"stale\" role=\"status\">{$warning}</p>", $body, 1);
    }

    /**
     * The folder that the names of files in the book start from, on the computer of the reader. A book about several programs
     * says in book.json that it starts higher than this app.
     */
    private function root(): string
    {
        $project = config('codebook.project_path');
        $project = Str::rtrim(is_string($project) && $project !== '' ? $project : base_path(), '/');
        $book = (string) $this->engine->book();
        $root = File::json("{$book}/book.json")['root'] ?? null;

        if (! is_string($root) || ! str_starts_with($book, base_path() . '/')) {
            return $project;
        }

        $path = str_starts_with($root, '/') ? $root : $project . Str::after($book, base_path()) . '/' . $root;

        do {
            $path = (string) preg_replace('#/(?!\.\.?/)[^/]+/\.\.(?=/|$)|/\.(?=/|$)#', '', Str::rtrim($path, '/'), 1, $count);
        } while ($count > 0);

        return $path;
    }

    private function message(string $title, string $text): Response
    {
        return response(<<<HTML
            <!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{$title}</title>
            <style>:root{color-scheme:light dark}body{font:17px/1.6 system-ui,sans-serif;max-width:36rem;margin:20vh auto;padding:0 24px}h1{font-size:30px;font-weight:600}code{font-family:ui-monospace,monospace}</style></head>
            <body><h1>{$title}</h1><p>{$text}</p></body></html>
            HTML, 200, ['Cache-Control' => 'no-cache']);
    }
}
