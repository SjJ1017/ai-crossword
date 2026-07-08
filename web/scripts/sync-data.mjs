// Merges curated + (optional) paper-pipeline data into web/public/dataset.json.
// Runs automatically before `dev` and `build`. Safe to run repeatedly.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATASET_DIR = resolve(__dirname, "../../dataset");
const OUT = resolve(__dirname, "../public/dataset.json");

const SPECIAL = /[-/.+_]/;

function readJson(p, fallback) {
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : fallback;
}

function normalizeAnswer(display) {
  // Grid answer: uppercase, drop spaces. Special chars kept (occupy a cell).
  return display.toUpperCase().replace(/\s+/g, "");
}

function enrich(e, source) {
  const answer = (e.answer || normalizeAnswer(e.display || "")).toUpperCase();
  return {
    id: e.id,
    source,
    theme: e.theme ?? null,
    answer,
    display: e.display ?? e.answer,
    clue: e.clue,
    length: answer.length,
    has_space: /\s/.test(e.display || ""),
    has_special: SPECIAL.test(answer),
    source_kind: e.source_kind ?? (source === "curated" ? "curated" : "colon"),
    venue: e.venue ?? null,
    year: e.year ?? null,
    track: e.track ?? null,
    url: e.url ?? null,
    title: e.title ?? null,
    difficulty: e.difficulty ?? null,
  };
}

// Safety: if the source dataset isn't present (e.g. an unusual build environment
// that excludes files outside the app root), keep the committed dataset.json rather
// than overwriting it with an empty one.
const CURATED_SRC = resolve(DATASET_DIR, "curated_entries.json");
if (!existsSync(CURATED_SRC)) {
  if (existsSync(OUT)) {
    console.log(`[sync-data] source dataset not found; keeping existing ${OUT}`);
    process.exit(0);
  }
  console.warn(`[sync-data] WARNING: no source dataset and no existing output; writing empty dataset`);
}

// ---- curated (track A) ----
const curated = readJson(CURATED_SRC, { entries: [], packs: [] });
const curatedEntries = (curated.entries || []).map((e) => enrich(e, "curated"));

// ---- papers pipeline (track B), optional ----
const paperEntries = (readJson(resolve(DATASET_DIR, "entries.json"), [])).map((e) =>
  enrich(e, "paper")
);
const papers = readJson(resolve(DATASET_DIR, "papers.json"), []);
const papersById = Object.fromEntries(papers.map((p) => [p.id, p]));

const entries = [...curatedEntries, ...paperEntries];

const previous = readJson(OUT, null);
const dataset = {
  generatedAt: previous?.generatedAt ?? new Date().toISOString(),
  counts: {
    total: entries.length,
    curated: curatedEntries.length,
    paper: paperEntries.length,
  },
  entries,
  packs: curated.packs || [],
  papers: papersById,
};

if (previous) {
  const { generatedAt: _oldGeneratedAt, ...previousComparable } = previous;
  const { generatedAt: _newGeneratedAt, ...nextComparable } = dataset;
  if (JSON.stringify(previousComparable) !== JSON.stringify(nextComparable)) {
    dataset.generatedAt = new Date().toISOString();
  }
}

writeFileSync(OUT, JSON.stringify(dataset));
console.log(
  `[sync-data] wrote ${OUT} — ${entries.length} entries (curated=${curatedEntries.length}, paper=${paperEntries.length}), ${dataset.packs.length} packs`
);
