"""Method-name candidate extraction from paper titles and abstracts.

Two independent strategies:
  1. colon-prefix  — the token(s) before the first ':' in the title (e.g. "ReAct: ...").
  2. Schwartz-Hearst — parenthetical abbreviations defined in title/abstract
     (e.g. "Vision Transformer (ViT)").

Each candidate is (name, source_kind). Filtering happens in filters.py.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

# token before first colon; keep internal name chars, stop at the colon
_COLON_RE = re.compile(r"^\s*([^\s:][^:]{0,40}?)\s*:\s+\S")
# a parenthetical short-form: 2-10 chars, letters/digits/-/ allowed, at least one letter
_PAREN_RE = re.compile(r"\(([A-Za-z][A-Za-z0-9\-/+.]{1,9})\)")


@dataclass(frozen=True)
class Candidate:
    name: str
    source_kind: str  # "colon" | "acronym"


def colon_prefix(title: str) -> str | None:
    """Return the raw token before the first ':' in a title, or None."""
    m = _COLON_RE.match(title or "")
    if not m:
        return None
    return m.group(1).strip()


def _matches_expansion(short: str, preceding: str) -> bool:
    """Schwartz-Hearst check: can `short` be formed from the tail of `preceding`?

    Canonical char-level match, right-to-left: every alphanumeric char of the short
    form must appear (in order) in the preceding text, and the *first* char must
    land at a word boundary. Matches "ViT" to "...Vision Transformer".
    """
    s = [c.lower() for c in short if c.isalnum()]
    if not s:
        return False
    l = preceding.lower()
    si = len(s) - 1
    li = len(l) - 1
    while si >= 0:
        c = s[si]
        found = False
        while li >= 0:
            if l[li] == c:
                if si == 0:
                    if li == 0 or not l[li - 1].isalnum():
                        found = True
                        li -= 1
                        break
                    li -= 1
                    continue
                found = True
                li -= 1
                break
            li -= 1
        if not found:
            return False
        si -= 1
    return True


def schwartz_hearst(text: str) -> list[str]:
    """Extract abbreviations whose expansion appears just before the parenthesis."""
    out: list[str] = []
    for m in _PAREN_RE.finditer(text or ""):
        short = m.group(1)
        # window of words before the '('
        start = max(0, m.start() - 80)
        preceding = text[start : m.start()]
        if _matches_expansion(short, preceding):
            out.append(short)
    return out


def extract_candidates(title: str, abstract: str) -> list[Candidate]:
    cands: list[Candidate] = []
    cp = colon_prefix(title)
    if cp:
        cands.append(Candidate(cp, "colon"))
    seen = {c.name.lower() for c in cands}
    for ab in schwartz_hearst(f"{title}. {abstract}"):
        if ab.lower() not in seen:
            cands.append(Candidate(ab, "acronym"))
            seen.add(ab.lower())
    return cands
