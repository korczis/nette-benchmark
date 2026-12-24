<?php

declare(strict_types=1);

namespace App\Presentation;

use Nette\Application\UI\Presenter;

abstract class BasePresenter extends Presenter
{
    protected function beforeRender(): void
    {
        parent::beforeRender();
        $this->template->phpVersion = PHP_VERSION;
        $this->template->netteVersion = \Composer\InstalledVersions::getPrettyVersion('nette/application') ?? '';
        $this->template->navSection = $this->getName();
    }
}
