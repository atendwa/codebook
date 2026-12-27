<?php

declare(strict_types=1);

namespace Atendwa\Codebook;

use Atendwa\Codebook\Support\Node;
use Atendwa\Codebook\Support\Setting;
use Atendwa\Codebook\Support\Stamp;
use Closure;
use Illuminate\Contracts\Process\ProcessResult;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class Engine
{
    private const string PROGRAM = __DIR__ . '/../build/codebook.mjs';

    public function book(): ?string
    {
        $chosen = Setting::text('path');
        $folders = blank($chosen) ? ['.codebook', 'docs/codebook', 'codebook'] : [$chosen];

        return collect($folders)
            ->map(fn (string $path): string|false => realpath(str_starts_with($path, '/') ? $path : base_path($path)))
            ->first(fn (string|false $folder): bool => is_file("{$folder}/book.json")) ?: null;
    }

    public function output(string $path = 'site'): string
    {
        return (Setting::text('output') ?? storage_path('framework/cache/codebook')) . "/{$path}";
    }

    /**
     * @phpstan-impure
     */
    public function isStale(string $book): bool
    {
        return ! (new Stamp($this->output('site/stamp.json'), self::PROGRAM))->isCurrent($book);
    }

    /**
     * @throws Throwable
     */
    public function build(string $book): void
    {
        if (! $this->isStale($book)) {
            return;
        }

        $lock = rescue(function (): mixed {
            File::ensureDirectoryExists($this->output(''));

            return fopen($this->output('build.lock'), 'c');
        }, rescue: false, report: false);

        if (! is_resource($lock) || ! flock($lock, LOCK_EX)) {
            throw new RuntimeException('Codebook cannot write in ' . $this->output(''));
        }

        try {
            when($this->isStale($book), fn () => $this->make($book));
        } finally {
            fclose($lock);
        }
    }

    /**
     * @param  list<string>  $arguments
     *
     * @throws RuntimeException
     */
    public function run(array $arguments, ?Closure $output = null): ProcessResult
    {
        $node = $this->node() ?? throw new RuntimeException(
            'Codebook needs Node 22 or newer and cannot find it. Set CODEBOOK_NODE to its full path.'
        );

        return Process::path(base_path())
            ->timeout(180)
            ->env(['CODEBOOK_CACHE' => $this->output('colours')])
            ->run([$node, '--disable-warning=ExperimentalWarning', self::PROGRAM, ...$arguments], $output);
    }

    public function node(): ?string
    {
        return Node::path();
    }

    /**
     * @throws Throwable
     */
    private function make(string $book): void
    {
        $result = $this->run(['site', $book, $this->output()]);
        $hasPages = ! $this->isStale($book) && is_file($this->output('site/broken.html'));

        throw_if(
            $result->failed() && ! $hasPages,
            RuntimeException::class,
            Str::trim($result->errorOutput()) ?: 'Codebook could not build the book.',
        );
    }
}
