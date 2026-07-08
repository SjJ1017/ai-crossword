# AI Crossword

A Memphis-style crossword built from the **names of the AI field** — models, architectures,
companies, conferences, and paper method names (ReAct, ViT, SWE-bench…). Clues are one-line
descriptions pulled from (or written about) each name; solve the grid to unlock what each answer
actually is, with a link to read more.

## What's here

```
puzzle/
├── dataset/                 # versioned data (source of truth)
│   ├── curated_entries.json # Track A: 85 hand-curated entries + 4 featured packs
│   ├── entries.json         # Track B: griddable method names mined from papers
│   └── papers.json          # Track B: source papers for back-links
├── data-pipeline/           # Python: fetch → extract method names → build dataset
│   ├── fetch/{openreview,acl}.py
│   ├── extract/{candidates,filters,clue}.py   # colon-prefix + Schwartz-Hearst + masking
│   ├── build_dataset.py
│   └── tests/test_extract.py                  # golden-sample regression
└── web/                     # Next.js + Tailwind app (Vercel-ready)
    ├── lib/crossword.ts     # seeded, crossing-maximizing layout generator (client-side)
    ├── components/          # Board, ClueList, SolvedPanel, MemphisBg
    └── scripts/sync-data.mjs# merges dataset/* → web/public/dataset.json
```

Two content tracks, one unified `entries` schema, mixed freely in the grid:
- **Track A (curated)** — no scraping; ships first; 4 fixed featured puzzles.
- **Track B (papers)** — mined from open venues (OpenReview / ACL Anthology).

## Run the web app

```bash
cd web
npm install
npm run dev          # http://localhost:3000  (prebuild syncs dataset automatically)
```

Featured packs work offline from curated data. "Build your own" lets you filter by
source / theme / venue and generate a puzzle. Check / Reveal word / Solve, then read the
solved panel with links.

## Rebuild the paper dataset (Track B)

```bash
cd data-pipeline
pip install -r requirements.txt        # (ACL path needs no deps; OpenReview needs openreview-py)
python tests/test_extract.py           # 7/7 golden tests
python build_dataset.py --source acl --years 2023 2024 --venues acl emnlp naacl --limit 1200
# OpenReview:
python build_dataset.py --source openreview --venueids ICLR.cc/2024/Conference
cd ../web && npm run sync-data          # fold new entries into the app
```

The ACL bulk bib (~41 MB gz) is cached under `data-pipeline/cache/` on first run.

## Deploy

- **Frontend** → Vercel (Next.js). Data is a static asset (`web/public/dataset.json`), no backend.
- **Data pipeline** → run locally or via GitHub Actions after each conference; commit `dataset/`.

## Notes on quality

Extraction precision is the product's crux: colon-prefix names are high-precision; parenthetical
acronyms are gated (field-generic acronyms dropped; the name must appear in its clue). Clues mask the
answer **and** its expansion to avoid spoilers. Curated entries are hand-verified. Paper-track clues
are good-but-imperfect and improve with tuning — see `data-pipeline/extract/`.
