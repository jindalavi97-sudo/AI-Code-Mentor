"""Per-IP rate limiting and cooldown protection for AI CodeMentor."""

from __future__ import annotations

import hashlib
import json
import logging
import threading
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Any

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class RateLimitDecision:
    """Result of checking rate limits for an incoming AI request."""

    allowed: bool
    retry_after: int = 0
    error_code: str = ""
    message: str = ""
    backend: str = "memory"


def extract_client_ip(req: Any) -> str:
    """Safely extract client IP address behind reverse proxies such as Vercel."""
    forwarded = ""
    headers = getattr(req, "headers", None)
    if headers is not None:
        forwarded = (headers.get("X-Forwarded-For") or headers.get("X-Real-IP") or "").strip()
    if forwarded:
        return forwarded.split(",")[0].strip()
    return (getattr(req, "remote_addr", None) or "unknown").strip() or "unknown"


def hash_client_identifier(raw_ip: str) -> str:
    """Hash client IP before storing in rate-limit keys or logs."""
    return hashlib.sha256(raw_ip.encode("utf-8")).hexdigest()[:24]


class InMemoryRateLimiter:
    """Thread-safe in-memory per-IP cooldown, per-minute, and daily quota store."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._last_request: dict[str, float] = {}
        self._minute_buckets: dict[str, tuple[int, int]] = {}
        self._daily_buckets: dict[str, tuple[int, int]] = {}

    def check_and_record(
        self,
        client_key: str,
        *,
        cooldown_seconds: int,
        per_minute_limit: int,
        daily_limit: int,
        now: float | None = None,
    ) -> RateLimitDecision:
        ts = time.time() if now is None else now
        minute_window = int(ts // 60)
        day_window = int(ts // 86400)

        with self._lock:
            last_ts = self._last_request.get(client_key)
            if cooldown_seconds > 0 and last_ts is not None:
                elapsed = ts - last_ts
                if elapsed < cooldown_seconds:
                    wait_sec = max(1, int(cooldown_seconds - elapsed + 0.999))
                    return RateLimitDecision(
                        allowed=False,
                        retry_after=wait_sec,
                        error_code="RATE_LIMIT_COOLDOWN",
                        message=f"Please wait {wait_sec} second(s) before submitting another AI request.",
                        backend="memory",
                    )

            m_win, m_count = self._minute_buckets.get(client_key, (minute_window, 0))
            if m_win != minute_window:
                m_win, m_count = minute_window, 0
            if per_minute_limit > 0 and m_count >= per_minute_limit:
                retry_sec = max(1, 60 - int(ts % 60))
                return RateLimitDecision(
                    allowed=False,
                    retry_after=retry_sec,
                    error_code="RATE_LIMIT_EXCEEDED",
                    message=(
                        f"Rate limit reached ({per_minute_limit} AI requests per minute). "
                        f"Try again in {retry_sec} second(s)."
                    ),
                    backend="memory",
                )

            d_win, d_count = self._daily_buckets.get(client_key, (day_window, 0))
            if d_win != day_window:
                d_win, d_count = day_window, 0
            if daily_limit > 0 and d_count >= daily_limit:
                return RateLimitDecision(
                    allowed=False,
                    retry_after=3600,
                    error_code="DAILY_QUOTA_EXCEEDED",
                    message=(
                        f"Daily usage limit reached ({daily_limit} AI requests per day for this IP). "
                        "Please come back later."
                    ),
                    backend="memory",
                )

            self._last_request[client_key] = ts
            self._minute_buckets[client_key] = (m_win, m_count + 1)
            self._daily_buckets[client_key] = (d_win, d_count + 1)
            return RateLimitDecision(allowed=True, backend="memory")


class UpstashRateLimiter:
    """Shared serverless rate limiter backed by Upstash Redis REST API."""

    def __init__(self, rest_url: str, rest_token: str, timeout_seconds: float = 2.5) -> None:
        self.rest_url = rest_url.rstrip("/")
        self.rest_token = rest_token
        self.timeout_seconds = timeout_seconds

    def _pipeline(self, commands: list[list[Any]]) -> list[dict[str, Any]]:
        req = urllib.request.Request(
            f"{self.rest_url}/pipeline",
            data=json.dumps(commands).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {self.rest_token}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=self.timeout_seconds) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def check_and_record(
        self,
        client_key: str,
        *,
        cooldown_seconds: int,
        per_minute_limit: int,
        daily_limit: int,
        now: float | None = None,
    ) -> RateLimitDecision:
        ts = time.time() if now is None else now
        minute_window = int(ts // 60)
        day_window = int(ts // 86400)

        cd_key = f"acm:cd:{client_key}"
        min_key = f"acm:min:{client_key}:{minute_window}"
        day_key = f"acm:day:{client_key}:{day_window}"

        commands: list[list[Any]] = []
        if cooldown_seconds > 0:
            commands.append(["SET", cd_key, "1", "EX", cooldown_seconds, "NX"])
        commands.append(["INCR", min_key])
        commands.append(["EXPIRE", min_key, 120])
        commands.append(["INCR", day_key])
        commands.append(["EXPIRE", day_key, 90000])

        results = self._pipeline(commands)
        cursor = 0
        if cooldown_seconds > 0:
            cd_res = results[cursor].get("result")
            cursor += 1
            if cd_res is None:
                return RateLimitDecision(
                    allowed=False,
                    retry_after=cooldown_seconds,
                    error_code="RATE_LIMIT_COOLDOWN",
                    message=f"Please wait {cooldown_seconds} second(s) before submitting another AI request.",
                    backend="upstash",
                )

        min_count = int(results[cursor].get("result") or 0)
        cursor += 2
        if per_minute_limit > 0 and min_count > per_minute_limit:
            retry_sec = max(1, 60 - int(ts % 60))
            return RateLimitDecision(
                allowed=False,
                retry_after=retry_sec,
                error_code="RATE_LIMIT_EXCEEDED",
                message=(
                    f"Rate limit reached ({per_minute_limit} AI requests per minute). "
                    f"Try again in {retry_sec} second(s)."
                ),
                backend="upstash",
            )

        day_count = int(results[cursor].get("result") or 0)
        if daily_limit > 0 and day_count > daily_limit:
            return RateLimitDecision(
                allowed=False,
                retry_after=3600,
                error_code="DAILY_QUOTA_EXCEEDED",
                message=(
                    f"Daily usage limit reached ({daily_limit} AI requests per day for this IP). "
                    "Please come back later."
                ),
                backend="upstash",
            )

        return RateLimitDecision(allowed=True, backend="upstash")


class HybridRateLimiter:
    """Uses Upstash Redis when configured and falls back safely to in-memory limits."""

    def __init__(self, upstash_url: str = "", upstash_token: str = "") -> None:
        self.memory = InMemoryRateLimiter()
        self.upstash = (
            UpstashRateLimiter(upstash_url, upstash_token)
            if upstash_url.strip() and upstash_token.strip()
            else None
        )

    def check(
        self,
        req: Any,
        *,
        cooldown_seconds: int,
        per_minute_limit: int,
        daily_limit: int,
    ) -> RateLimitDecision:
        client_key = hash_client_identifier(extract_client_ip(req))
        if self.upstash is not None:
            try:
                return self.upstash.check_and_record(
                    client_key,
                    cooldown_seconds=cooldown_seconds,
                    per_minute_limit=per_minute_limit,
                    daily_limit=daily_limit,
                )
            except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as exc:
                logger.warning("Shared rate limiter unavailable (%s); falling back to memory", type(exc).__name__)

        return self.memory.check_and_record(
            client_key,
            cooldown_seconds=cooldown_seconds,
            per_minute_limit=per_minute_limit,
            daily_limit=daily_limit,
        )
