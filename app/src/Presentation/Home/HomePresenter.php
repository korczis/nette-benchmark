<?php

declare(strict_types=1);

namespace App\Presentation\Home;

use App\Model\Catalogue;
use App\Presentation\BasePresenter;

final class HomePresenter extends BasePresenter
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
    }

    public function actionHealth(): void
    {
        $this->sendJson([
            'status' => 'ok',
            'framework' => 'nette',
            'projects' => count($this->catalogue->projects()),
            'commit' => getenv('COMMIT') ?: null,
        ]);
    }
}
