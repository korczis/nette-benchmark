<?php

declare(strict_types=1);

// The floor arm: what nginx -> FastCGI -> PHP costs before any framework or template runs.
$pages = ['/hub' => 'hub', '/projects' => 'projects', '/projects/ai' => 'category'];
$page = $pages[$_SERVER['REQUEST_URI']] ?? null;
if ($page === null) {
    http_response_code(404);
    exit;
}
header('Content-Type: text/html; charset=UTF-8');
readfile("/tmp/snapshot/$page.html");
