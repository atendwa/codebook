<?php

declare(strict_types=1);

namespace Atendwa\Codebook;

use Closure;
use Illuminate\Contracts\Process\ProcessResult;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\Process\ExecutableFinder;

/**
 * Finds the book of this project and runs the Node program that checks it and makes its pages.
 */
class Engine
{
    /**
     * The folder with book.json, or null when there is no book yet.
     */
    public function book(): ?string
    {
        $chosen = config('codebook.path');

        foreach (is_string($chosen) && $chosen !== '' ? [$chosen] : ['.codebook', 'docs/codebook', 'codebook'] as $path) {
            $folder = realpath(str_starts_with($path, '/') ? $path : base_path($path));

            if ($folder !== false && is_file($folder . '/book.json')) {
                return $folder;
            }
        }

        return null;
    }

    /**
     * Git ignores framework/cache in every Laravel project, and "cache:clear" leaves this folder alone.
     */
    public function output(string $path = 'site'): string
    {
        $chosen = config('codebook.output');

        return (is_string($chosen) && $chosen !== '' ? $chosen : storage_path('framework/cache/codebook')) . "/{$path}";
    }

    /**
     * Whether a file the pages were made of has changed, or they were never made.
     *
     * @phpstan-impure
     */
    public function isStale(string $book): bool
    {
        $stamp = $this->output('site/stamp.json');
        $files = is_file($stamp) ? json_decode(File::get($stamp), true) : null;

        if (! is_array($files) || filemtime($stamp) < filemtime($this->program())) {
            return true;
        }

        clearstatcache();

        foreach ($files as $name => $known) {
            $file = "{$book}/{$name}";
            $now = file_exists($file) ? filemtime($file) . ':' . (is_file($file) ? filesize($file) : '') : '';

            // The program writes thousandths of a second, which PHP cannot read.
            if (! is_string($known) || $now !== preg_replace('/\d{3}:/', ':', $known)) {
                return true;
            }
        }

        return false;
    }

    /**
     * One build at a time: two open tabs would write the same pages.
     *
     * @throws RuntimeException
     */
    public function build(string $book): void
    {
        File::ensureDirectoryExists($this->output(''));
        $lock = fopen($this->output('build.lock'), 'c');

        if ($lock === false || ! flock($lock, LOCK_EX)) {
            throw new RuntimeException('Codebook cannot write in ' . $this->output(''));
        }

        try {
            if ($this->isStale($book)) {
                $result = $this->run(['site', $book, $this->output()]);

                // A book that is not true any more also ends with an error, and has a page that says why.
                if ($result->failed() && ($this->isStale($book) || ! is_file($this->output('site/broken.html')))) {
                    throw new RuntimeException(Str::trim($result->errorOutput()) ?: 'Codebook could not build the book.');
                }
            }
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
        $node = $this->node() ?? throw new RuntimeException('Codebook needs Node 22 or newer and cannot find it. Set CODEBOOK_NODE to its full path.');

        return Process::path(base_path())
            ->timeout(180)
            ->env(['CODEBOOK_CACHE' => $this->output('colours')])
            ->run([$node, '--disable-warning=ExperimentalWarning', $this->program(), ...$arguments], $output);
    }

    public function node(): ?string
    {
        $chosen = config('codebook.node');

        if (is_string($chosen) && $chosen !== '') {
            return is_executable($chosen) ? $chosen : null;
        }

        $home = (string) getenv('HOME');
        $installed = glob("{$home}/.nvm/versions/node/v*/bin") ?: [];
        natsort($installed);

        return (new ExecutableFinder)->find('node', null, [...array_reverse($installed), '/usr/local/bin', '/opt/homebrew/bin']);
    }

    private function program(): string
    {
        return dirname(__DIR__) . '/build/codebook.mjs';
    }
}
