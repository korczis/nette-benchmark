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
        $this->template->featured = $this->catalogue->featured();
        $this->template->counts = $this->catalogue->counts();
        $this->template->categories = $this->catalogue->categories();
        $this->template->projectCount = count($this->catalogue->projects());
        $this->template->source = $this->catalogue->source();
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
