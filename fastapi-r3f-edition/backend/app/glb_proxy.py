from collections import OrderedDict
import ipaddress
import os
import socket
from typing import Optional, Tuple
from urllib.parse import urlparse

import httpx

ALLOWED_GLB_HOSTS = {
    "raw.githubusercontent.com",
    "cdn.jsdelivr.net",
    "static.poly.pizza",
}
MAX_GLB_BYTES = 8 * 1024 * 1024
GLB_MAGIC = b"glTF"

_candidate_cache: dict[str, dict] = {}
_binary_cache: "OrderedDict[str, Tuple[bytes, str]]" = OrderedDict()
MAX_CACHED_MODELS = 24


def _is_safe_host(url: str) -> bool:
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname:
        return False
    host = parsed.hostname.lower()
    if host not in ALLOWED_GLB_HOSTS:
        return False
    try:
        ip = ipaddress.ip_address(socket.gethostbyname(host))
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast:
            return False
    except Exception:
        return False
    return True


async def resolve_glb_candidate(slug: str, query_name: str) -> Optional[dict]:
    if slug in _candidate_cache:
        return _candidate_cache[slug]

    api_key = os.getenv("POLY_PIZZA_API_KEY", "").strip()
    if not api_key:
        return None

    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(
                "https://api.poly.pizza/v1/search",
                params={"q": query_name, "limit": 3},
                headers={"x-auth-token": api_key},
            )
            if resp.status_code != 200:
                return None
            data = resp.json()
            results = data.get("results") or []
            for item in results:
                dl = item.get("Download") or item.get("download")
                if isinstance(dl, str) and _is_safe_host(dl):
                    candidate = {
                        "url": dl,
                        "author": item.get("Creator", {}).get("Username", "Poly Pizza Creator"),
                        "license": item.get("Licence", "CC0 / CC-BY"),
                        "sourceUrl": f"https://poly.pizza/m/{item.get('ID', '')}",
                    }
                    _candidate_cache[slug] = candidate
                    return candidate
    except Exception:
        return None
    return None


async def fetch_and_cache_glb(slug: str) -> Optional[Tuple[bytes, str]]:
    if slug in _binary_cache:
        _binary_cache.move_to_end(slug)
        return _binary_cache[slug]

    candidate = _candidate_cache.get(slug)
    if not candidate or not _is_safe_host(candidate["url"]):
        return None

    try:
        async with httpx.AsyncClient(timeout=12.0, follow_redirects=False) as client:
            resp = await client.get(candidate["url"])
            if resp.status_code != 200:
                return None
            body = resp.content
            if len(body) < 12 or len(body) > MAX_GLB_BYTES:
                return None
            if body[:4] != GLB_MAGIC:
                return None
            entry = (body, "model/gltf-binary")
            _binary_cache[slug] = entry
            _binary_cache.move_to_end(slug)
            while len(_binary_cache) > MAX_CACHED_MODELS:
                _binary_cache.popitem(last=False)
            return entry
    except Exception:
        return None
