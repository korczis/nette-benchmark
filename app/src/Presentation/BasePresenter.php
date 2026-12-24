<?php

declare(strict_types=1);

namespace App\Presentation;

use Nette\Application\UI\Presenter;
use Nette\Http\IRequest;

abstract class BasePresenter extends Presenter
{
    /** Canonical public base URL (no trailing slash). Overridable for the Pages subpath. */
    public const DefaultSiteUrl = 'https://korczis.github.io/nette-benchmark';

    protected IRequest $httpRequestService;

    public function injectBase(IRequest $httpRequest): void
    {
        $this->httpRequestService = $httpRequest;
    }

    protected function beforeRender(): void
    {
        parent::beforeRender();

        $siteUrl = rtrim((string) (getenv('SITE_URL') ?: self::DefaultSiteUrl), '/');
        $path = $this->httpRequestService->getUrl()->getPath();
        if ($path !== '/') {
            $path = '/' . trim($path, '/');
        }

        $this->template->siteUrl = $siteUrl;
        $this->template->canonical = $siteUrl . ($path === '/' ? '/' : $path);
        $this->template->phpVersion = PHP_VERSION;
        $this->template->netteVersion = \Composer\InstalledVersions::getPrettyVersion('nette/application') ?? '';
        $this->template->navSection = $this->getName();

        // Breadcrumbs default to Home; pages append their own before render.
        $this->template->breadcrumbs ??= [['name' => 'Home', 'path' => '/']];
        $this->template->title ??= null;
        $this->template->metaDescription ??= null;
    }
}
