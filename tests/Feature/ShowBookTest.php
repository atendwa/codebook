<?php

declare(strict_types=1);

use Atendwa\Codebook\Engine;
use Illuminate\Support\Facades\File;

it('shows the book, its styles and nothing else', function (): void {
    $this->get('/dev/codebook')->assertRedirect('/dev/codebook/index.html');
    $this->get('/dev/codebook/index.html')->assertOk()->assertSee('What the shop is')->assertSee('data-editor="phpstorm://open?file=' . $this->shop . '/{file}', false);
    $this->get('/dev/codebook/assets/style.css')->assertOk()->assertHeader('Content-Type', 'text/css; charset=utf-8');
    $this->get('/dev/codebook/code/app/Models/Order.php.html')->assertOk()->assertSee('isPaid');
    $this->get('/dev/codebook/stamp.json')->assertNotFound();
    $this->get('/dev/codebook/..%2f..%2f..%2f..%2f..%2fcomposer.json')->assertNotFound();
    $this->get('/dev/codebook/nothing.html')->assertNotFound();
});

it('builds again only when a file changed', function (): void {
    $engine = app(Engine::class);
    $book = (string) $engine->book();
    $this->get('/dev/codebook/index.html');
    expect($engine->isStale($book))->toBeFalse();

    File::put($this->shop . '/app/Jobs/NewJob.php', "<?php\nnamespace App\\Jobs;\nclass NewJob { public function handle(): void {} }\n");
    touch($this->shop . '/app/Jobs', time() + 5);
    expect($engine->isStale($book))->toBeTrue();
    $this->get('/dev/codebook/facts.html')->assertSee('NewJob');
});

it('says what is not true any more, and recovers', function (): void {
    $observer = $this->shop . '/app/Observers/OrderObserver.php';
    $before = File::get($observer);
    File::put($observer, str_replace('updated', 'wasUpdated', $before));
    $this->get('/dev/codebook/index.html')->assertOk()->assertSee('not true any more')->assertSee('OrderObserver.updated');

    File::put($observer, $before);
    $this->get('/dev/codebook/index.html')->assertSee('What the shop is')->assertDontSee('not true any more');
});

it('shows a book about several programs, and notices when a missing one appears', function (): void {
    $other = basename($this->shop) . '-other';
    $folder = dirname($this->shop) . '/' . $other;
    $settings = $this->shop . '/.codebook/book.json';
    File::put($settings, json_encode([...File::json($settings), 'root' => '../..', 'source' => [$other]]));
    File::put($this->shop . '/.codebook/chapters/paying-an-order.md', "---\ntitle: Paying\nsummary: One.\n---\n\nText.\n");
    $this->get('/dev/codebook/index.html')->assertOk()->assertSee('does not exist');

    File::ensureDirectoryExists($folder);
    File::put($folder . '/Till.php', "<?php\nclass Till {}\n");
    $page = $this->get('/dev/codebook/index.html');
    File::deleteDirectory($folder);

    $page->assertDontSee('does not exist')->assertSee('data-editor="phpstorm://open?file=' . dirname($this->shop) . '/{file}', false);
});

it('says what to do when there is no Node', function (): void {
    config(['codebook.node' => '/no/such/node']);
    $this->get('/dev/codebook/index.html')->assertOk()->assertSee('php artisan codebook build')->assertSee('CODEBOOK_NODE');

    config(['codebook.node' => null]);
    $this->get('/dev/codebook/index.html')->assertSee('What the shop is');
    config(['codebook.node' => '/no/such/node']);
    File::append($this->shop . '/routes/console.php', "\n// more\n");
    $this->get('/dev/codebook/index.html')->assertSee('What the shop is')->assertSee('older than the code');
});

it('finds the book in the chosen folder, or else in the usual ones', function (): void {
    $engine = app(Engine::class);
    expect($engine->book())->toBe($this->shop . '/.codebook');

    File::ensureDirectoryExists($this->shop . '/docs');
    File::moveDirectory($this->shop . '/.codebook', $this->shop . '/docs/codebook');
    expect($engine->book())->toBe($this->shop . '/docs/codebook');
    $this->get('/dev/codebook/paying-an-order.html')->assertOk()->assertSee('OrderObserver.php');

    config(['codebook.path' => 'elsewhere']);
    expect($engine->book())->toBeNull();
    $this->get('/dev/codebook/index.html')->assertSee('No book yet');
});

it('does not exist outside the local environment', function (): void {
    app()->detectEnvironment(fn (): string => 'production');
    $this->get('/dev/codebook/index.html')->assertNotFound();
});

it('is not found when it is switched off', function (): void {
    $this->get('/dev/codebook/index.html')->assertOk();

    config(['codebook.enabled' => false]);
    $this->get('/dev/codebook/index.html')->assertNotFound();
});

it('checks, builds and lists from the terminal', function (): void {
    $this->artisan('codebook')->assertSuccessful()->expectsOutputToContain('everything in it is still true');
    $this->artisan('codebook facts')->assertSuccessful()->expectsOutputToContain('shop:close-day');
    $this->artisan('codebook facts jobs')->assertSuccessful()->doesntExpectOutputToContain('shop:close-day');
    $this->artisan('codebook build')->assertSuccessful()->expectsOutputToContain('/dev/codebook');
    $this->artisan('codebook nonsense')->assertFailed();

    File::replaceInFile('focus: SendOrderToKitchen::dispatch', 'focus: gone', $this->shop . '/.codebook/chapters/paying-an-order.md');
    $this->artisan('codebook check')->assertFailed()->expectsOutputToContain('points at "gone"');
});

it('can write the pages elsewhere and link back to an app with several books', function (): void {
    $output = $this->shop . '-pages';
    config(['codebook.output' => $output, 'codebook.home' => '/shelf']);
    $page = $this->get('/dev/codebook/index.html');
    File::put($this->shop . '/.codebook/chapters/paying-an-order.md', "---\ntitle: Paying\nsummary: One.\n---\n\n[Gone](app/Gone.php#Gone)\n");
    $broken = $this->get('/dev/codebook/index.html');
    $isThere = is_file($output . '/site/index.html');
    File::deleteDirectory($output);

    $page->assertOk()->assertSee('<a class="all-books" href="/shelf">All books</a>', false);
    $broken->assertSee('is not shown')->assertSee('<p class="part"><a href="/shelf">All books</a></p>', false);
    expect($isThere)->toBeTrue();
});

it('says what is wrong in the terminal', function (): void {
    $this->artisan('codebook nonsense')->assertFailed()->expectsOutputToContain('Use check, build');

    config(['codebook.node' => '/no/such/node']);
    $this->artisan('codebook')->assertFailed()->expectsOutputToContain('CODEBOOK_NODE');

    config(['codebook.path' => 'elsewhere', 'codebook.node' => null]);
    $this->artisan('codebook gaps')->assertFailed()->expectsOutputToContain('There is no book');
});

it('confirms a chapter that was read again', function (): void {
    $this->artisan('codebook confirm paying-an-order')->assertSuccessful()->expectsOutputToContain('Confirmed paying-an-order');
    $this->artisan('codebook confirm nothing')->assertFailed();
});

it('explains when the pages cannot be made', function (): void {
    $program = $this->shop . '/node';
    File::put($program, "#!/bin/sh\nexit 1\n");
    chmod($program, 0755);
    config(['codebook.node' => $program]);

    $this->get('/dev/codebook/index.html')->assertOk()
        ->assertSee('The book is not built')
        ->assertSee('Codebook could not build the book.');
});

it('sends no file from outside the book', function (string $page): void {
    File::put($this->shop . '/secret.html', 'secret');
    $this->get('/dev/codebook/index.html')->assertOk();

    $this->get("/dev/codebook/{$page}")->assertNotFound();
})->with(['../../../../../secret.html', '..%2f..%2f..%2f..%2f..%2fsecret.html', '/etc/hostname', 'assets', 'stamp.json']);

it('sends nothing when the book was never built', function (): void {
    $this->get('/dev/codebook/assets/style.css')->assertNotFound();
    $this->get('/dev/codebook/etc/hostname.css')->assertNotFound();
});

it('links to no editor when none is chosen', function (): void {
    config(['codebook.editor' => null]);

    $this->get('/dev/codebook/index.html')->assertOk()->assertSee('What the shop is')->assertDontSee('data-editor', false);
});

it('explains when it may not write the pages', function (): void {
    $output = $this->shop . '/closed';
    File::makeDirectory($output, 0o555);
    config(['codebook.output' => $output]);

    $this->get('/dev/codebook/index.html')->assertOk()->assertSee('The book is not built')->assertSee($output);
})->skip(fn (): bool => posix_getuid() === 0, 'The root user may write everywhere.');

it('copies the skills, and replaces changed ones only when told to', function (): void {
    putenv('CLAUDE_CONFIG_DIR=' . $_SERVER['CLAUDE_CONFIG_DIR'] = $this->shop);
    $skill = $this->shop . '/skills/writing-codebook/SKILL.md';

    try {
        $this->artisan('codebook skills')->assertSuccessful();
        File::put($skill, 'my own');
        $this->artisan('codebook skills')->assertFailed()->expectsOutputToContain('is different');
        $kept = File::get($skill);
        $this->artisan('codebook skills --force')->assertSuccessful();
    } finally {
        putenv('CLAUDE_CONFIG_DIR');
        unset($_SERVER['CLAUDE_CONFIG_DIR']);
    }

    expect($kept)->toBe('my own')->and(File::get($skill))->not->toBe('my own');
});
