<?php

declare(strict_types=1);

namespace App\Presentation\Projects;

use App\Model\Catalogue;
use App\Presentation\BasePresenter;
use Nette\Application\BadRequestException;

final class ProjectsPresenter extends BasePresenter
{
    public function __construct(private readonly Catalogue $catalogue)
    {
        parent::__construct();
    }

    public function renderDefault(): void
    {
        $catalogue = $this->catalogue->in($this->translator->language);
        $this->template->categories = $catalogue->categories();
        $this->template->counts = $catalogue->counts();
        $this->template->byCategory = array_map(
            fn(array $c) => $catalogue->byCategory($c['key']),
            $catalogue->categories(),
        );
        $this->template->projectCount = count($catalogue->projects());
        $this->breadcrumbs([$this->t('Projects') => '/projects']);
    }

    public function renderCategory(string $category): void
    {
        $catalogue = $this->catalogue->in($this->translator->language);
        $cat = $catalogue->category($category);
        if ($cat === null) {
            throw new BadRequestException("No category '$category'.");
        }
        $this->template->category = $cat;
        $this->template->projects = $catalogue->byCategory($category);
        $this->template->categories = $catalogue->categories();
        $this->template->counts = $catalogue->counts();
        $this->breadcrumbs([$this->t('Projects') => '/projects', $cat['name'] => '/projects/' . $cat['key']]);
    }
}
