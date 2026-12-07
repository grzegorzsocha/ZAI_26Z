import json
from typing import Any

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.errors import TITLES

JSON_TYPES = {
    "application/json",
    "application/problem+json",
    "application/*",
    "*/*",
}
STREAM_TYPES = JSON_TYPES | {"text/event-stream", "text/*"}


def _headers(scope: Scope) -> dict[str, str]:
    found: dict[str, str] = {}
    for key, value in scope.get("headers", []):
        name = key.decode("latin-1").lower()
        text = value.decode("latin-1")
        found[name] = f"{found[name]}, {text}" if name in found else text
    return found


def _media_types(header: str) -> list[str]:
    types: list[str] = []
    for part in header.split(","):
        mime = part.split(";", 1)[0].strip().lower()
        if mime:
            types.append(mime)
    return types


def _accept_ok(path: str, accept_header: str | None) -> bool:
    if accept_header is None or not accept_header.strip():
        return True
    requested = _media_types(accept_header)
    if not requested:
        return True
    allowed = STREAM_TYPES if path.rstrip("/") == "/api/measurements/stream" else JSON_TYPES
    return any(mime in allowed for mime in requested)


def _content_length(headers: dict[str, str]) -> int:
    raw = headers.get("content-length", "0")
    try:
        return int(raw)
    except ValueError:
        return 0


class ContentNegotiationAndSecurityMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        method = scope.get("method", "GET").upper()
        headers = _headers(scope)

        if path.startswith("/api"):
            if not _accept_ok(path, headers.get("accept")):
                await _send_problem(send, 406, path, "Żądany format odpowiedzi nie jest obsługiwany.")
                return
            if method in {"POST", "PUT", "PATCH"}:
                has_body = _content_length(headers) > 0 or "transfer-encoding" in headers
                content_type = headers.get("content-type")
                if has_body or content_type is not None:
                    if content_type is None or not content_type.lower().startswith("application/json"):
                        await _send_problem(send, 415, path, "Treść żądania musi mieć typ application/json.")
                        return

        async def send_with_nosniff(message: Message) -> None:
            if message["type"] == "http.response.start":
                raw_headers = list(message.get("headers", []))
                if not any(key.lower() == b"x-content-type-options" for key, _ in raw_headers):
                    raw_headers.append((b"x-content-type-options", b"nosniff"))
                message = {**message, "headers": raw_headers}
            await send(message)

        await self.app(scope, receive, send_with_nosniff)


async def _send_problem(send: Send, status: int, instance: str, detail: str) -> None:
    body: dict[str, Any] = {
        "type": "about:blank",
        "title": TITLES[status],
        "status": status,
        "detail": detail,
        "instance": instance,
    }
    payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
    await send(
        {
            "type": "http.response.start",
            "status": status,
            "headers": [
                (b"content-type", b"application/problem+json"),
                (b"x-content-type-options", b"nosniff"),
                (b"content-length", str(len(payload)).encode("ascii")),
            ],
        }
    )
    await send({"type": "http.response.body", "body": payload})
