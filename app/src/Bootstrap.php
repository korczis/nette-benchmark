<?php

declare(strict_types=1);

namespace App;

use Nette\Bootstrap\Configurator;

final class Bootstrap
{
    public static function boot(): Configurator
    {
        $configurator = new Configurator();
        $appDir = dirname(__DIR__);

        // Debug mode is off in production; PRODUCTION=1 (set in the container) forces it off.
        $debug = getenv('NETTE_DEBUG') === '1' && getenv('PRODUCTION') !== '1';
        $configurator->setDebugMode($debug);
        $configurator->enableTracy($appDir . '/log');

        $configurator->setTempDirectory($appDir . '/temp');
        $configurator->addStaticParameters(['appDir' => $appDir]);
        if ($resultsFile = getenv('RESULTS_FILE')) {
            $configurator->addDynamicParameters(['resultsFile' => $resultsFile]);
        }

        $configurator->addConfig($appDir . '/config/common.neon');

        return $configurator;
    }
}
