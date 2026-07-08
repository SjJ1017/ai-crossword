"""Turn an abstract into a one-sentence, spoiler-free clue for a method name."""
from __future__ import annotations

import re

_INTRO = re.compile(r"\b(we\s+(propose|present|introduce|develop|design)|is\s+a|we\s+call)\b", re.I)
_LATEX = re.compile(r"\$[^$]*\$|\\[a-zA-Z]+\{[^}]*\}|\\[a-zA-Z]+")
_CITE = re.compile(r"\[[0-9,\-\s]+\]|\((?:[A-Za-z.]+\s+et\s+al\.?,?\s*\d{4})\)")
_WS = re.compile(r"\s+")
MAX_CLUE = 220


def _sentences(text: str) -> list[str]:
    text = _LATEX.sub(" ", text or "")
    text = _CITE.sub(" ", text)
    text = text.replace("*", "")  # markdown emphasis (**Bold** leaks acronym initials)
    text = re.sub(r"([a-z])-\s+([a-z])", r"\1\2", text)  # rejoin PDF line-break hyphenation
    text = re.sub(r"-{2,}", " ", text)  # em-dash written as -- / ---
    # naive sentence split on ., ! ? followed by space + capital
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9])", text)
    return [_WS.sub(" ", p).strip() for p in parts if p.strip()]


# "Long Form Expansion (____)" -> "____" so acronym clues don't reveal the expansion.
_EXPANSION_RE = re.compile(r"([A-Z][A-Za-z0-9\-]*(?:\s+[A-Za-z][A-Za-z0-9\-]*){0,6})\s*\(\s*____\s*\)")


def _mask(sentence: str, name: str, display: str | None) -> str:
    for token in sorted(filter(None, {name, display}), key=len, reverse=True):
        # word-boundary mask so short names don't blank inside longer words
        # (e.g. "PO" must not turn "propose" into "pro____se")
        pat = r"(?<![A-Za-z0-9])" + re.escape(token) + r"(?![A-Za-z0-9])"
        sentence = re.sub(pat, "____", sentence, flags=re.I)
    # collapse a preceding expansion + parenthetical acronym into a single blank
    sentence = _EXPANSION_RE.sub("____", sentence)
    return sentence


def make_clue(abstract: str, name: str, display: str | None = None,
              subtitle: str | None = None) -> str | None:
    sents = _sentences(abstract)
    chosen = None
    # 1) a sentence in the abstract that actually mentions the name (real description)
    for s in sents:
        if re.search(r"(?<![A-Za-z0-9])" + re.escape(name) + r"(?![A-Za-z0-9])", s, re.I):
            chosen = s
            break
    # 2) fall back to the title's post-colon subtitle, which describes the named thing
    #    (avoids clues that accidentally describe a *different* method from the abstract)
    if not chosen and subtitle and len(subtitle.strip()) >= 15:
        chosen = re.sub(r"-{2,}", " ", subtitle.replace("*", "")).strip()
    if not chosen:
        return None
    clue = _mask(chosen, name, display).strip()
    if len(clue) > MAX_CLUE:
        clue = clue[: MAX_CLUE - 1].rsplit(" ", 1)[0] + "…"
    # reject if masking swallowed everything meaningful
    if len(clue.replace("_", "").strip()) < 15:
        return None
    # reject uninformative clues that are essentially just boilerplate + blank
    # (e.g. "In this paper, we propose ____.")
    if not _informative(clue):
        return None
    return clue


_BOILERPLATE = re.compile(
    r"\b(in this (paper|work|study|article)|we (propose|present|introduce|develop|design|"
    r"proposed|build|call)|here|thus|therefore|moreover|furthermore|specifically|"
    r"in addition|finally|a novel|an? new)\b",
    re.I,
)


def _informative(clue: str) -> bool:
    core = _BOILERPLATE.sub(" ", clue)
    core = re.sub(r"[_\W]+", " ", core).strip()
    return len(core) >= 20 and len(core.split()) >= 4
