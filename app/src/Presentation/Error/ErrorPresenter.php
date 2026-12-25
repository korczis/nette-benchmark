<?php

declare(strict_types=1);

namespace App\Presentation\Error;

use App\Core\Assets;
use Nette\Application\Request;
use Nette\Application\Response;
use Nette\Application\Responses\CallbackResponse;
use Nette\Http\IRequest;
use Nette\Http\IResponse;
use Tracy\ILogger;

final class ErrorPresenter implements \Nette\Application\IPresenter
{
    public function __construct(private readonly ILogger $logger)
    {
    }

    public function run(Request $request): Response
    {
        $exception = $request->getParameter('exception');
        $code = $exception instanceof \Nette\Application\BadRequestException ? $exception->getHttpCode() : 500;
        if ($code >= 500) {
            $this->logger->log($exception, ILogger::EXCEPTION);
        }

        return new CallbackResponse(function (IRequest $httpRequest, IResponse $httpResponse) use ($code): void {
            // A template that failed halfway has left its beginning in the output buffer.
            while (ob_get_level() > 0 && ob_end_clean());
            $httpResponse->setCode($code);
            $httpResponse->setContentType('text/html', 'UTF-8');
            $css = Assets::url('app.css');
            $theme = Assets::url('theme.js');
            $title = $code === 404 ? 'Page not found' : 'Something went wrong';
            $lead = $code === 404
                ? "This page is not in the benchmark replica. Only a representative subset of the hub is reimplemented here."
                : "The page could not be rendered. If this persists, it is a bug worth reporting.";
            echo <<<HTML
<!doctype html>
<html lang="en" class="scroll-smooth">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>$code · $title · Nette benchmark</title>
<meta name="robots" content="noindex">
<meta name="color-scheme" content="light dark">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'">
<link rel="stylesheet" href="$css">
<script src="$theme"></script>
</head>
<body class="min-h-screen bg-neutral-primary-soft text-body antialiased">
<main class="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-4 text-center">
<p class="text-6xl font-extrabold text-fg-brand">$code</p>
<h1 class="mt-4 text-2xl font-bold text-heading">$title</h1>
<p class="mt-3 text-body">$lead</p>
<div class="mt-8 flex flex-wrap justify-center gap-3">
<a href="/" class="inline-flex min-h-11 items-center rounded-base bg-brand px-5 font-medium text-white hover:bg-brand-strong">Home</a>
<a href="/projects" class="inline-flex min-h-11 items-center rounded-base border border-default bg-neutral-primary px-5 font-medium text-body hover:bg-neutral-secondary">Projects</a>
</div>
</main>
</body>
</html>
HTML;
        });
    }
}
