<?php

declare(strict_types=1);

namespace App\Presentation;

use App\Core\Assets;
use App\Core\Translator;
use Nette\Application\UI\Presenter;

abstract class BasePresenter extends Presenter
{
    /** Canonical public base URL (no trailing slash). Overridable for the Pages subpath. */
    public const DefaultSiteUrl = 'https://korczis.github.io/nette-benchmark';

    protected Translator $translator;

    protected function startup(): void
    {
        parent::startup();
        $this->translator = new Translator($this->getParameter('lang') ?? 'en');
    }

    protected function t(string $message): string
    {
        return $this->translator->translate($message);
    }

    /** @param array<string, string> $trail page name => path, below Home */
    protected function breadcrumbs(array $trail = []): void
    {
        $this->template->breadcrumbs = [];
        foreach ([$this->t('Home') => '/'] + $trail as $name => $path) {
            $this->template->breadcrumbs[] = ['name' => $name, 'path' => $this->translator->path($path)];
        }
    }

    /**
     * The results with their names and claims in the language of the page.
     * @param array<string, mixed>|null $results
     * @return array<string, mixed>|null
     */
    protected function localized(?array $results): ?array
    {
        if ($results === null) {
            return null;
        }
        foreach ($results['arms'] as &$arm) {
            $arm['name'] = $this->t($arm['name']);
            $arm['what'] = $this->t($arm['what']);
        }
        foreach ($results['hypotheses'] as &$hypothesis) {
            $hypothesis['claim'] = $this->t($hypothesis['claim']);
            $hypothesis['verdict'] = $this->t($hypothesis['verdict']);
        }
        return $results;
    }

    protected function siteUrl(): string
    {
        return rtrim(getenv('SITE_URL') ?: self::DefaultSiteUrl, '/');
    }

    /** Three significant digits, as bench/report.mjs prints them. */
    private function num(float|int $value): string
    {
        $decimals = $value == 0 ? 0 : max(0, 2 - (int) floor(log10(abs($value))));
        $rounded = round($value, $value == 0 ? 0 : 2 - (int) floor(log10(abs($value))));
        [$point, $thousands] = $this->translator->language === 'cs' ? [',', "\u{a0}"] : ['.', ','];
        $text = number_format($rounded, $decimals, $point, $thousands);
        return $decimals ? rtrim(rtrim($text, '0'), $point) : $text;
    }

    protected function beforeRender(): void
    {
        parent::beforeRender();
        $language = $this->translator->language;
        $this->template->setTranslator($this->translator, $language);
        $this->template->addFilter('num', $this->num(...));
        $this->template->addFunction('page', $this->translator->path(...));
        $this->template->addFunction('asset', Assets::url(...));

        $siteUrl = $this->siteUrl();
        $path = '/' . trim($this->getHttpRequest()->getUrl()->getPath(), '/');
        // The same page in every language: the address without its language prefix.
        $neutral = $language === 'en' ? $path : (substr($path, strlen("/$language")) ?: '/');
        $alternates = [];
        foreach (Translator::Languages as $code => $name) {
            $alternates[$code] = ['name' => $name, 'path' => (new Translator($code))->path($neutral)];
        }

        $this->template->lang = $language;
        $this->template->alternates = $alternates;
        $this->template->siteUrl = $siteUrl;
        $this->template->canonical = $siteUrl . $path;
        $this->template->phpVersion = PHP_VERSION;
        $this->template->netteVersion = \Composer\InstalledVersions::getPrettyVersion('nette/application') ?? '';
        $this->template->navSection = $this->getName();

        if (!isset($this->template->breadcrumbs)) {
            $this->breadcrumbs();
        }
        $this->template->citation ??= [];
        $this->template->about ??= [];
        $this->template->title ??= null;
        $this->template->metaDescription ??= null;
    }
}
