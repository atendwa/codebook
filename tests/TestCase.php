<?php

declare(strict_types=1);

namespace Atendwa\Codebook\Tests;

use Atendwa\Codebook\CodebookServiceProvider;
use Illuminate\Filesystem\Filesystem;
use Illuminate\Support\Facades\File;
use Orchestra\Testbench\TestCase as Orchestra;

abstract class TestCase extends Orchestra
{
    public string $shop;

    protected function setUp(): void
    {
        $this->shop = sys_get_temp_dir() . '/codebook-shop-' . getmypid() . '-' . uniqid();
        (new Filesystem)->copyDirectory(__DIR__ . '/shop', $this->shop);

        parent::setUp();
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->shop);

        parent::tearDown();
    }

    protected function getPackageProviders($app): array
    {
        return [CodebookServiceProvider::class];
    }

    protected function defineEnvironment($app): void
    {
        $app['env'] = $_SERVER['CODEBOOK_TEST_ENV'] ?? 'local';
        $app->setBasePath($this->shop);
        $app->useStoragePath($this->shop . '/storage');
        $app['config']->set('codebook.node', getenv('CODEBOOK_TEST_NODE') ?: null);
    }
}
