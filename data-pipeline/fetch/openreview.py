"""Fetch accepted papers from OpenReview (API v2, anonymous read).

Usage:
    from fetch.openreview import fetch_venue
    papers = fetch_venue("ICLR.cc/2024/Conference", limit=None)

Each paper: {id, title, abstract, venue, year, track, url, source}. Requires the
`openreview-py` package. Venue group ids change yearly — verify at runtime, don't
assume. Rejected/withdrawn notes carry a different `venueid`, so filtering by the
canonical venue id yields only accepted papers.
"""
from __future__ import annotations

import re
import time

API2 = "https://api2.openreview.net"


def _year_from_venueid(venueid: str) -> int | None:
    m = re.search(r"(20\d{2})", venueid)
    return int(m.group(1)) if m else None


def _short_venue(venueid: str) -> str:
    # "ICLR.cc/2024/Conference" -> "ICLR"
    return venueid.split(".")[0].split("/")[0]


def fetch_venue(venueid: str, limit: int | None = None, pause: float = 0.0) -> list[dict]:
    import openreview  # lazy import so the rest of the pipeline works without it

    client = openreview.api.OpenReviewClient(baseurl=API2)
    notes = client.get_all_notes(content={"venueid": venueid})
    year = _year_from_venueid(venueid)
    short = _short_venue(venueid)

    out: list[dict] = []
    for n in notes:
        c = n.content or {}

        def val(key):
            v = c.get(key)
            if isinstance(v, dict):
                return v.get("value")
            return v

        title = val("title")
        abstract = val("abstract")
        if not title or not abstract:
            continue
        track = val("venue") or short  # e.g. "ICLR 2024 oral"
        out.append(
            {
                "id": f"openreview:{n.id}",
                "title": title.strip(),
                "abstract": abstract.strip(),
                "venue": short,
                "year": year,
                "track": _track_label(track),
                "url": f"https://openreview.net/forum?id={n.id}",
                "source": "paper",
            }
        )
        if limit and len(out) >= limit:
            break
        if pause:
            time.sleep(pause)
    return out


def _track_label(track: str | None) -> str | None:
    if not track:
        return None
    t = track.lower()
    for k in ("oral", "spotlight", "poster", "notable", "findings"):
        if k in t:
            return k
    return None
