<?php

declare(strict_types=1);

namespace Atendwa\Codebook\Console;

use Atendwa\Codebook\Engine;
use Illuminate\Console\Command;
use RuntimeException;
use Symfony\Component\Console\Output\OutputInterface;

class CodebookCommand extends Command
{
    protected $signature = 'codebook
        {action=check : check, build, facts, gaps, confirm or skills}
        {chapter? : the chapter you read again, for confirm}
        {--force : replace skills that are different, for skills}';

    protected $description = 'Check the book of this project against its code, build it, or list what the documentation must mention';

    public function handle(Engine $engine): int
    {
        $action = $this->argument('action');
        $chapter = $this->argument('chapter');
        $book = $engine->book();

        if (! in_array($action, ['check', 'build', 'facts', 'gaps', 'confirm', 'skills'], true)) {
            $this->components->error('Use check, build, facts, gaps, confirm or skills.');

            return self::FAILURE;
        }

        if ($book === null && ! in_array($action, ['facts', 'skills'], true)) {
            $this->components->error('There is no book in this project yet. Ask your agent to use the skill writing-codebook.');

            return self::FAILURE;
        }

        $arguments = match ($action) {
            'facts' => ['facts', base_path()],
            'skills' => $this->option('force') === true ? ['skills', '--force'] : ['skills'],
            'build' => ['site', (string) $book, $engine->output()],
            'confirm' => ['confirm', (string) $book, is_string($chapter) ? $chapter : ''],
            default => [$action, (string) $book],
        };

        try {
            $result = $engine->run($arguments, fn (string $type, string $text) => $this->output->write($text, false, OutputInterface::OUTPUT_RAW));
        } catch (RuntimeException $exception) {
            $this->components->error($exception->getMessage());

            return self::FAILURE;
        }

        if ($action === 'build' && $result->successful()) {
            $this->components->info('Read it at ' . url(config()->string('codebook.route')));
        }

        return $result->exitCode() ?? self::FAILURE;
    }
}
