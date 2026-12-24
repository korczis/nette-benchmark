<?php

declare(strict_types=1);

// Front controller. One entry point; the bootstrap wires the container.
require __DIR__ . '/../vendor/autoload.php';

App\Bootstrap::boot()
    ->createContainer()
    ->getByType(Nette\Application\Application::class)
    ->run();
