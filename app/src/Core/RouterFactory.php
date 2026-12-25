<?php

declare(strict_types=1);

namespace App\Core;

use Nette\Application\Routers\RouteList;

final class RouterFactory
{
    public static function createRouter(): RouteList
    {
        $router = new RouteList();
        $router->addRoute('sitemap.xml', 'Seo:sitemap');
        $router->addRoute('robots.txt', 'Seo:robots');
        $router->addRoute('llms.txt', 'Seo:llms');
        $router->addRoute('api/catalogue.json', 'Api:catalogue');
        $router->addRoute('api/results.json', 'Api:results');
        $router->addRoute('api/openapi.json', 'Api:openapi');
        $router->addRoute('results', 'Results:default');
        $router->addRoute('projects/<category [a-z-]+>', 'Projects:category');
        $router->addRoute('projects', 'Projects:default');
        $router->addRoute('healthz', 'Home:health');
        $router->addRoute('<presenter>/<action>', 'Home:default');
        $router->addRoute('', 'Home:default');
        return $router;
    }
}
