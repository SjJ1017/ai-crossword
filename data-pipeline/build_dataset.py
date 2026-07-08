"""Build the paper-track dataset: fetch -> extract method names -> write JSON.

Outputs (consumed by web/scripts/sync-data.mjs alongside curated data):
    dataset/papers.json   list of {id,title,url,venue,year}
    dataset/entries.json  list of griddable {id,answer,display,clue,...}

Examples:
    python build_dataset.py --source acl --years 2023 2024 --venues acl emnlp --limit 400
    python build_dataset.py --source openreview --venueids ICLR.cc/2024/Conference
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(__file__))

from extract.candidates import extract_candidates  # noqa: E402
from extract.filters import classify, is_valid_answer, to_answer  # noqa: E402
from extract.clue import make_clue  # noqa: E402

REPO_DATASET = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "dataset"))


def entries_from_paper(p: dict, stats: Counter) -> list[dict]:
    subtitle = p["title"].split(":", 1)[1].strip() if ":" in p["title"] else None
    cands = extract_candidates(p["title"], p["abstract"])
    colon = [c for c in cands if c.source_kind == "colon"]
    acronym = [c for c in cands if c.source_kind == "acronym"]

    def build(cand) -> dict | None:
        stats["candidates"] += 1
        if not is_valid_answer(cand.name):
            stats[f"reject:{cand.source_kind}"] += 1
            return None
        sub = subtitle if cand.source_kind == "colon" else None
        clue = make_clue(p["abstract"], cand.name, cand.name, subtitle=sub)
        if not clue:
            stats["reject:no_clue"] += 1
            return None
        # Precision gate for acronyms: the name must actually be referenced in its
        # clue (a real defining sentence), else it's likely incidental noise.
        if cand.source_kind == "acronym" and "____" not in clue:
            stats["reject:acronym_noise"] += 1
            return None
        cls = classify(cand.name)
        answer = to_answer(cand.name)
        stats["accepted"] += 1
        return {
            "id": f"{p['id']}#{answer}",
            "answer": answer,
            "display": cand.name,
            "clue": clue,
            "source_kind": cand.source_kind,
            "has_space": cls["has_space"],
            "has_special": cls["has_special"],
            "venue": p.get("venue"),
            "year": p.get("year"),
            "track": p.get("track"),
            "url": p.get("url"),
            "title": p["title"],
            "paper_id": p["id"],
        }

    out = [e for e in (build(c) for c in colon) if e]
    # If the paper already yielded a colon-prefixed method name, don't also emit
    # acronym candidates from the same paper (that's where the noise/dupes come from).
    if not out:
        out = [e for e in (build(c) for c in acronym) if e]
    return out


def dedup(entries: list[dict]) -> list[dict]:
    # One entry per answer; prefer colon-source and shorter clue (usually cleaner).
    best: dict[str, dict] = {}
    for e in entries:
        k = e["answer"]
        cur = best.get(k)
        if cur is None:
            best[k] = e
            continue
        score = (e["source_kind"] == "colon", -len(e["clue"]))
        cur_score = (cur["source_kind"] == "colon", -len(cur["clue"]))
        if score > cur_score:
            best[k] = e
    return list(best.values())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", choices=["acl", "openreview", "both"], default="acl")
    ap.add_argument("--years", type=int, nargs="*", default=[2023, 2024])
    ap.add_argument("--venues", nargs="*", default=["acl", "emnlp", "naacl"])
    ap.add_argument("--venueids", nargs="*", default=[])
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--bib", default=None, help="path to a local .bib (skip download)")
    ap.add_argument("--out", default=REPO_DATASET)
    args = ap.parse_args()

    papers: list[dict] = []
    if args.source in ("acl", "both"):
        from fetch.acl import fetch_acl

        papers += fetch_acl(set(args.years), set(args.venues), limit=args.limit, bib_path=args.bib)
    if args.source in ("openreview", "both"):
        from fetch.openreview import fetch_venue

        for vid in args.venueids:
            papers += fetch_venue(vid, limit=args.limit)

    print(f"[build] fetched {len(papers)} papers")

    stats: Counter = Counter()
    raw_entries: list[dict] = []
    for p in papers:
        raw_entries += entries_from_paper(p, stats)
    entries = dedup(raw_entries)

    os.makedirs(args.out, exist_ok=True)
    papers_out = [
        {"id": p["id"], "title": p["title"], "url": p.get("url"), "venue": p.get("venue"), "year": p.get("year")}
        for p in papers
    ]
    with open(os.path.join(args.out, "papers.json"), "w", encoding="utf-8") as f:
        json.dump(papers_out, f, ensure_ascii=False, indent=1)
    with open(os.path.join(args.out, "entries.json"), "w", encoding="utf-8") as f:
        json.dump(entries, f, ensure_ascii=False, indent=1)

    print(f"[build] wrote {len(entries)} unique entries (from {len(raw_entries)} raw)")
    print("[build] stats:", dict(stats))


if __name__ == "__main__":
    main()
