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
        $router->addRoute('api/rounds.csv', 'Api:rounds');
        $router->addRoute('api/academy.json', 'Api:academy');
        $router->addRoute('api/openapi.json', 'Api:openapi');
        $router->addRoute('[<lang cs>/]results', 'Results:default');
        $router->addRoute('[<lang cs>/]paper', 'Paper:default');
        $router->addRoute('[<lang cs>/]academy/<slug [a-z-]+>', 'Academy:lesson');
        $router->addRoute('[<lang cs>/]academy', 'Academy:default');
        $router->addRoute('[<lang cs>/]projects/<category [a-z-]+>', 'Projects:category');
        $router->addRoute('[<lang cs>/]projects', 'Projects:default');
        $router->addRoute('[<lang cs>/]hub', 'Hub:default');
        $router->addRoute('healthz', 'Home:health');
        $router->addRoute('[<lang cs>]', 'Home:default');
        return $router;
    }
}
