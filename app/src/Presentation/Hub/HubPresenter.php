<?php

declare(strict_types=1);

namespace App\Presentation\Hub;

use App\Model\Catalogue;
use App\Presentation\BasePresenter;

/** The replica of the hub's home page: the first of the three measured pages. */
final class HubPresenter extends BasePresenter
{
    public function __construct(private readonly Catalogue $catalogue)
    {
        parent::__construct();
    }

    public function renderDefault(): void
    {
        $catalogue = $this->catalogue->in($this->translator->language);
        $this->template->featured = $catalogue->featured();
        $this->template->counts = $catalogue->counts();
        $this->template->categories = $catalogue->categories();
        $this->template->projectCount = count($catalogue->projects());
        $this->breadcrumbs([$this->t('Replica') => '/hub']);
    }
}
