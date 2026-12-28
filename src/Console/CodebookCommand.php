<?php

declare(strict_types=1);

namespace Atendwa\Codebook\Console;

use Atendwa\Codebook\Engine;
use Illuminate\Console\Command;
use RuntimeException;
use Symfony\Component\Console\Output\OutputInterface;
use Throwable;

class CodebookCommand extends Command
{
    private const array ACTIONS = ['check', 'build', 'facts', 'gaps', 'confirm', 'skills'];

    protected $signature = 'codebook
        {action=check : check, build, facts, gaps, confirm or skills}
        {name? : the chapter you read again, for confirm, or one kind such as jobs, for facts}
        {--force : replace skills that are different, for skills}';

    protected $description = 'Check the book against the code, build it, or list what it must mention';

    /**
     * @throws Throwable
     */
    public function handle(Engine $engine): int
    {
        $action = $this->argument('action');

        if (! in_array($action, self::ACTIONS, true)) {
            $this->fail('Use check, build, facts, gaps, confirm or skills.');
        }

        try {
            $result = $engine->run($this->instructions($action, $engine), $this->show(...));
        } catch (RuntimeException $exception) {
            $this->fail($exception->getMessage());
        }

        when($action === 'build' && $result->successful(), fn () => $this->components->info(
            'Read it at ' . url(config()->string('codebook.route'))
        ));

        return $result->exitCode() ?? self::FAILURE;
    }

    /**
     * @return list<string>
     *
     * @throws Throwable
     */
    private function instructions(string $action, Engine $engine): array
    {
        $name = $this->argument('name');
        $name = is_string($name) ? $name : '';

        return match ($action) {
            'skills' => $this->option('force') === true ? ['skills', '--force'] : ['skills'],
            'build' => ['site', $this->book($engine), $engine->output()],
            'confirm' => ['confirm', $this->book($engine), $name],
            'facts' => ['facts', base_path(), ...array_filter([$name])],
            default => [$action, $this->book($engine)],
        };
    }

    /**
     * @throws Throwable
     */
    private function book(Engine $engine): string
    {
        return $engine->book() ?? $this->fail(
            'There is no book in this project yet. Ask your agent to use the skill writing-codebook.'
        );
    }

    private function show(string $type, string $text): void
    {
        $this->output->write($text, options: OutputInterface::OUTPUT_RAW);
    }
}
