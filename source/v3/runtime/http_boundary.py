"""Fail-closed request boundary for an explicitly configured local HTTPS proxy."""

from dataclasses import dataclass, field
import hmac
import ipaddress
import re


_LABEL = r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
_FINAL_LABEL = r"[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?"
_ORIGIN = re.compile(
    rf"https://(?P<host>(?:{_LABEL}\.)+{_FINAL_LABEL})(?::(?P<port>[1-9][0-9]{{0,4}}))?"
)
_TOKEN = re.compile(r"[A-Za-z0-9_-]{32,128}")


class BoundaryError(Exception):
    """A request did not satisfy the configured boundary."""

    def __init__(self, status: int, code: str):
        super().__init__(code)
        self.status = status
        self.code = code


def _require(condition: bool, code: str) -> None:
    if not condition:
        raise BoundaryError(403, code)


def _single(headers, name: str, code: str, *, optional: bool = False) -> str | None:
    values = headers.get_all(name, [])
    if optional and not values:
        return None
    _require(len(values) == 1, code)
    return values[0]


@dataclass(frozen=True)
class ProxyBoundary:
    """Accept only canonical requests from the designated loopback proxy."""

    origin: str
    authority: str
    proxy_token: str = field(repr=False)
    secure = True

    def verify(self, peer: str, headers, method: str) -> None:
        _require(peer == "127.0.0.1", "untrusted_proxy")
        token = _single(headers, "X-Shiji-Proxy-Token", "untrusted_proxy")
        _require(
            _TOKEN.fullmatch(token) is not None and hmac.compare_digest(token, self.proxy_token),
            "untrusted_proxy",
        )
        _require(not headers.get_all("Forwarded", []), "invalid_forwarded")
        host = _single(headers, "Host", "invalid_host")
        _require(host == self.authority, "invalid_host")
        forwarded_host = _single(headers, "X-Forwarded-Host", "invalid_forwarded_host")
        _require(forwarded_host == self.authority, "invalid_forwarded_host")
        proto = _single(headers, "X-Forwarded-Proto", "invalid_forwarded_proto")
        _require(proto == "https", "invalid_forwarded_proto")

        forwarded_for = _single(headers, "X-Forwarded-For", "invalid_forwarded_for", optional=True)
        if forwarded_for is not None:
            # The application does not use this value as an identity or an authorization input.
            try:
                if "%" in forwarded_for:
                    raise ValueError
                ipaddress.ip_address(forwarded_for)
            except ValueError:
                raise BoundaryError(403, "invalid_forwarded_for") from None

        fetch_site = _single(headers, "Sec-Fetch-Site", "cross_site_request", optional=True)
        _require(fetch_site in {None, "same-origin", "same-site", "none"}, "cross_site_request")
        origin = _single(headers, "Origin", "invalid_origin", optional=method in {"GET", "HEAD"})
        _require(origin is None or origin == self.origin, "invalid_origin")


def load_proxy_config(env) -> ProxyBoundary | None:
    """Validate settings before opening state or accepting requests."""

    mode = env.get("SHIJI_HTTP_MODE", "loopback")
    origin_name = "SHIJI_HTTPS_ORIGIN"
    token_name = "SHIJI_PROXY_TOKEN"
    if mode == "loopback":
        if origin_name in env or token_name in env:
            raise ValueError("Proxy settings require SHIJI_HTTP_MODE=https-proxy")
        return None
    if mode != "https-proxy":
        raise ValueError("SHIJI_HTTP_MODE must be loopback or https-proxy")

    origin = env.get(origin_name)
    match = _ORIGIN.fullmatch(origin) if isinstance(origin, str) and len(origin) <= 267 else None
    if not match or len(match["host"]) > 253:
        raise ValueError("SHIJI_HTTPS_ORIGIN must be a canonical HTTPS DNS origin")
    if match["port"] and (int(match["port"]) == 443 or int(match["port"]) > 65535):
        raise ValueError("SHIJI_HTTPS_ORIGIN must use a canonical HTTPS port")
    token = env.get(token_name)
    if not isinstance(token, str) or _TOKEN.fullmatch(token) is None:
        raise ValueError("SHIJI_PROXY_TOKEN must contain 32–128 URL-safe characters")

    return ProxyBoundary(origin=origin, authority=origin.removeprefix("https://"), proxy_token=token)
