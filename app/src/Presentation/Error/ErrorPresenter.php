<?php

declare(strict_types=1);

namespace App\Presentation\Error;

use Nette\Application\Request;
use Nette\Application\Response;
use Nette\Application\Responses\CallbackResponse;
use Nette\Http\IRequest;
use Nette\Http\IResponse;

final class ErrorPresenter implements \Nette\Application\IPresenter
{
    public function run(Request $request): Response
    {
        $exception = $request->getParameter('exception');
        $code = $exception instanceof \Nette\Application\BadRequestException ? $exception->getHttpCode() : 500;

        return new CallbackResponse(function (IRequest $httpRequest, IResponse $httpResponse) use ($code): void {
            $httpResponse->setCode($code);
            $httpResponse->setContentType('text/html', 'UTF-8');
            $title = $code === 404 ? 'Not found' : 'Error';
            echo "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
                . "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
                . "<title>$code · $title</title></head>"
                . "<body style=\"font-family:system-ui;max-width:40rem;margin:4rem auto;padding:0 1rem\">"
                . "<h1>$code · $title</h1><p><a href=\"/\">Home</a> · <a href=\"/projects\">Projects</a></p>"
                . "</body></html>";
        });
    }
}
