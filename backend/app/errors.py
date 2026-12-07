import json
import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)

TITLES = {
    400: "Bad Request",
    401: "Unauthorized",
    403: "Forbidden",
    404: "Not Found",
    405: "Method Not Allowed",
    406: "Not Acceptable",
    409: "Conflict",
    415: "Unsupported Media Type",
    422: "Unprocessable Entity",
    500: "Internal Server Error",
}


class ProblemException(Exception):
    def __init__(
        self,
        status: int,
        detail: str,
        *,
        errors: list[dict[str, str]] | None = None,
        headers: dict[str, str] | None = None,
        title: str | None = None,
    ) -> None:
        self.status = status
        self.detail = detail
        self.errors = errors
        self.headers = headers
        self.title = title or TITLES.get(status, "Error")
        super().__init__(detail)


class ProblemJSONResponse(JSONResponse):
    media_type = "application/problem+json"

    def render(self, content: Any) -> bytes:
        return json.dumps(content, ensure_ascii=False).encode("utf-8")


def problem_response(
    status: int,
    title: str,
    detail: str | None,
    instance: str,
    errors: list[dict[str, str]] | None = None,
    headers: dict[str, str] | None = None,
) -> ProblemJSONResponse:
    body: dict[str, Any] = {
        "type": "about:blank",
        "title": title,
        "status": status,
        "instance": instance,
    }
    if detail:
        body["detail"] = detail
    if errors:
        body["errors"] = errors
    return ProblemJSONResponse(status_code=status, content=body, headers=headers)


def _validation_field(loc: tuple[Any, ...] | list[Any]) -> str:
    parts = [str(item) for item in list(loc)[1:]]
    return ".".join(parts) if parts else "body"


def _clean_message(message: str) -> str:
    prefix = "Value error, "
    if message.startswith(prefix):
        return message[len(prefix) :]
    return message


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(ProblemException)
    async def handle_problem(request: Request, exc: ProblemException) -> ProblemJSONResponse:
        return problem_response(
            exc.status,
            exc.title,
            exc.detail,
            request.url.path,
            exc.errors,
            exc.headers,
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http(request: Request, exc: StarletteHTTPException) -> ProblemJSONResponse:
        detail = exc.detail if isinstance(exc.detail, str) else "Żądanie zostało odrzucone."
        headers = {key: value for key, value in (exc.headers or {}).items()}
        return problem_response(
            exc.status_code,
            TITLES.get(exc.status_code, "Error"),
            detail,
            request.url.path,
            None,
            headers or None,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation(request: Request, exc: RequestValidationError) -> ProblemJSONResponse:
        error_list = exc.errors()
        bad_request = False
        for err in error_list:
            loc = err.get("loc") or ()
            if err.get("type") == "json_invalid" or (loc and loc[0] == "query"):
                bad_request = True
                break
        status_code = 400 if bad_request else 422
        errors = [
            {
                "field": _validation_field(err.get("loc") or ()),
                "message": _clean_message(str(err.get("msg") or "Niepoprawna wartość")),
            }
            for err in error_list
        ]
        detail = errors[0]["message"] if errors else "Treść żądania nie spełnia kontraktu."
        return problem_response(
            status_code,
            TITLES[status_code],
            detail,
            request.url.path,
            errors,
        )

    @app.exception_handler(Exception)
    async def handle_unexpected(request: Request, exc: Exception) -> ProblemJSONResponse:
        logger.exception("Nieobsłużony wyjątek podczas obsługi %s", request.url.path)
        return problem_response(
            500,
            TITLES[500],
            "Wystąpił nieoczekiwany błąd serwera.",
            request.url.path,
        )
