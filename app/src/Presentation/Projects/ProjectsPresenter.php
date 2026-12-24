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
        $this->template->categories = $this->catalogue->categories();
        $this->template->counts = $this->catalogue->counts();
        $this->template->byCategory = array_map(
            fn(array $c) => $this->catalogue->byCategory($c['key']),
            $this->catalogue->categories(),
        );
        $this->template->projectCount = count($this->catalogue->projects());
        $this->template->breadcrumbs = [
            ['name' => 'Home', 'path' => '/'],
            ['name' => 'Projects', 'path' => '/projects'],
        ];
    }

    public function renderCategory(string $category): void
    {
        $cat = $this->catalogue->category($category);
        if ($cat === null) {
            throw new BadRequestException("No category '$category'.");
        }
        $this->template->category = $cat;
        $this->template->projects = $this->catalogue->byCategory($category);
        $this->template->categories = $this->catalogue->categories();
        $this->template->counts = $this->catalogue->counts();
        $this->template->breadcrumbs = [
            ['name' => 'Home', 'path' => '/'],
            ['name' => 'Projects', 'path' => '/projects'],
            ['name' => $cat['name'], 'path' => '/projects/' . $cat['key']],
        ];
    }
}
