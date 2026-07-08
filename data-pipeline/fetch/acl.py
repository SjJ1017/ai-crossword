"""Fetch papers from the ACL Anthology via its bulk BibTeX (with abstracts).

The Anthology publishes one consolidated file including abstracts. We cache it
locally and parse with bibtexparser. Filter by year/venue prefix as needed.

Usage:
    from fetch.acl import fetch_acl
    papers = fetch_acl(years={2023, 2024}, venues={"acl", "emnlp", "naacl"})
"""
from __future__ import annotations

import os
import re
import urllib.request

BULK_URL = "https://aclanthology.org/anthology+abstracts.bib.gz"
CACHE = os.path.join(os.path.dirname(__file__), "..", "cache", "anthology+abstracts.bib")

# ACL anthology ids look like 2023.acl-long.1 / 2023.emnlp-main.5 / P19-1001 (legacy)
_ID_RE = re.compile(r"^(\d{4})\.([a-z]+)-", re.I)


def _ensure_bib(path: str = CACHE) -> str:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        return path
    import gzip

    tmp = path + ".gz"
    req = urllib.request.Request(BULK_URL, headers={"User-Agent": "ai-crossword/0.1 (jiajun.shen@epfl.ch)"})
    with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as f:
        f.write(r.read())
    with gzip.open(tmp, "rb") as g, open(path, "wb") as f:
        f.write(g.read())
    os.remove(tmp)
    return path


def _venue_year(anth_id: str) -> tuple[str | None, int | None]:
    m = _ID_RE.match(anth_id or "")
    if not m:
        return None, None
    return m.group(2).lower(), int(m.group(1))


_FIELD_RE = re.compile(r"(\w+)\s*=\s*", re.I)


def _read_value(s: str, i: int) -> tuple[str, int]:
    """Read a bibtex field value starting at index i; returns (value, next_index)."""
    n = len(s)
    while i < n and s[i] in " \t\r\n":
        i += 1
    if i >= n:
        return "", i
    if s[i] == "{":
        depth = 0
        j = i
        while j < n:
            if s[j] == "{":
                depth += 1
            elif s[j] == "}":
                depth -= 1
                if depth == 0:
                    return s[i + 1 : j], j + 1
            j += 1
        return s[i + 1 :], n
    if s[i] == '"':
        j = i + 1
        while j < n and s[j] != '"':
            j += 1
        return s[i + 1 : j], j + 1
    j = i
    while j < n and s[j] not in ",}\n":
        j += 1
    return s[i:j].strip(), j


def _parse_bib(text: str):
    """Yield (citekey, {field: value}) for each @entry. Dependency-free, brace-aware."""
    n = len(text)
    i = 0
    while True:
        at = text.find("@", i)
        if at < 0:
            return
        brace = text.find("{", at)
        if brace < 0:
            return
        # find matching close brace for the whole entry
        depth = 0
        j = brace
        while j < n:
            if text[j] == "{":
                depth += 1
            elif text[j] == "}":
                depth -= 1
                if depth == 0:
                    break
            j += 1
        body = text[brace + 1 : j]
        i = j + 1
        comma = body.find(",")
        if comma < 0:
            continue
        key = body[:comma].strip()
        fields: dict[str, str] = {}
        p = comma + 1
        m = _FIELD_RE.search(body, p)
        while m:
            name = m.group(1).lower()
            val, nxt = _read_value(body, m.end())
            fields[name] = val
            m = _FIELD_RE.search(body, nxt)
        yield key, fields


def fetch_acl(years: set[int] | None = None, venues: set[str] | None = None,
              limit: int | None = None, bib_path: str | None = None) -> list[dict]:
    path = bib_path or _ensure_bib()
    with open(path, encoding="utf-8", errors="replace") as f:
        text = f.read()

    out: list[dict] = []
    for citekey, e in _parse_bib(text):
        # the anthology id (e.g. 2024.acl-long.1) lives in the url, not the citekey
        m = re.search(r"aclanthology\.org/(\d{4}\.[a-z]+-[a-z0-9]+\.\d+)", e.get("url", ""))
        anth_id = m.group(1) if m else citekey
        venue, year = _venue_year(anth_id)
        if venue is None:
            continue
        if years and year not in years:
            continue
        if venues and venue not in venues:
            continue
        title = (e.get("title") or "").strip("{} ").strip()
        abstract = (e.get("abstract") or "").strip()
        if not title or not abstract:
            continue
        out.append(
            {
                "id": f"acl:{anth_id}",
                "title": _clean(title),
                "abstract": _clean(abstract),
                "venue": venue.upper(),
                "year": year,
                "track": _track(venue),
                "url": e.get("url") or f"https://aclanthology.org/{anth_id}/",
                "source": "paper",
            }
        )
        if limit and len(out) >= limit:
            break
    return out


def _clean(s: str) -> str:
    return re.sub(r"\s+", " ", s.replace("{", "").replace("}", "")).strip()


def _track(venue: str) -> str | None:
    if "findings" in venue:
        return "findings"
    if venue.endswith("main") or venue in {"acl", "emnlp", "naacl", "eacl"}:
        return "main"
    return None
