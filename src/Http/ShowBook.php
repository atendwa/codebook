<?php

declare(strict_types=1);

namespace Atendwa\Codebook\Http;

use Atendwa\Codebook\Engine;
use Atendwa\Codebook\Support\EditorLink;
use Atendwa\Codebook\Support\Setting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\File;
use RuntimeException;

class ShowBook
{
    private const array TYPES = [
        'html' => 'text/html; charset=utf-8',
        'js' => 'text/javascript',
        'svg' => 'image/svg+xml',
        'woff2' => 'font/woff2',
        'jpeg' => 'image/jpeg',
        'webp' => 'image/webp',
        'avif' => 'image/avif',
        'jpg' => 'image/jpeg',
        'png' => 'image/png',
        'gif' => 'image/gif',
        'css' => 'text/css',
    ];

    public function __construct(private readonly Engine $engine) {}

    public function __invoke(string $page = ''): Response|RedirectResponse
    {
        abort_if(! self::isAllowed(), 404);

        if ($page === '') {
            return redirect()->route('codebook', ['page' => 'index.html']);
        }

        return str_ends_with($page, '.html') ? $this->page($page) : $this->send(File::get($this->find($page)), $page);
    }

    public static function isAllowed(): bool
    {
        return app()->isLocal() && config('codebook.enabled') === true;
    }

    private function page(string $page): Response
    {
        $book = $this->engine->book();

        if (blank($book)) {
            return Notice::noBook();
        }

        $problem = $this->refresh($book);

        if (filled($problem) && ! is_file($this->engine->output('site/index.html'))) {
            return Notice::notBuilt($problem);
        }

        $broken = $this->engine->output('site/broken.html');
        $body = File::get(is_file($broken) ? $broken : $this->find($page));
        $body = PageFrame::withEditor($body, EditorLink::forBook($book));
        $body = PageFrame::withHome($body, Setting::text('home'));

        return $this->send(PageFrame::withWarning($body, $problem), $page);
    }

    private function refresh(string $book): ?string
    {
        try {
            $this->engine->build($book);

            return null;
        } catch (RuntimeException $exception) {
            return e($exception->getMessage());
        }
    }

    private function find(string $page): string
    {
        $folder = $this->engine->output();
        $file = realpath("{$folder}/{$page}");

        abort_if(
            $file === false || ! is_file($file) || ! str_starts_with($file, realpath($folder) . DIRECTORY_SEPARATOR),
            404,
        );

        return $file;
    }

    private function send(string $body, string $page): Response
    {
        $type = self::TYPES[pathinfo($page, PATHINFO_EXTENSION)] ?? null;

        abort_if($type === null, 404);

        return response($body, 200, [
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'no-cache',
            'Content-Type' => $type,
        ]);
    }
}
