"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Dataset, Direction, PlacedWord, Puzzle } from "@/lib/types";
import { generatePuzzle } from "@/lib/crossword";
import { applyFilter, emptyFilter, facets, FilterState } from "@/lib/filter";
import MemphisBg from "@/components/MemphisBg";
import Board from "@/components/Board";
import ClueList from "@/components/ClueList";
import SolvedPanel from "@/components/SolvedPanel";

const key = (r: number, c: number) => `${r},${c}`;
const DEFAULT_SEED = "0";
type PuzzleMode = "pack" | "custom";

function cleanSeed(seed: string | null): string {
  const cleaned = (seed ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16);
  return cleaned || DEFAULT_SEED;
}

function randomSeed(): string {
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    const bytes = new Uint32Array(2);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (n) => n.toString(36)).join("").slice(0, 12);
  }
  return Date.now().toString(36);
}

function clampWordCount(value: string | null): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 12;
  return Math.max(5, Math.min(18, Math.round(n)));
}

function parseShareState(ds: Dataset): {
  mode: PuzzleMode;
  packId: string | null;
  seed: string;
  wordCount: number;
  filter: FilterState;
} {
  const params = new URLSearchParams(window.location.search);
  const fx = facets(ds);
  const selected = (name: string, allowed: string[]) =>
    params.getAll(name).filter((v) => allowed.includes(v));
  const years = params
    .getAll("year")
    .map(Number)
    .filter((y) => Number.isInteger(y) && fx.years.includes(y));

  const mode: PuzzleMode = params.get("m") === "custom" ? "custom" : "pack";
  const requestedPack = params.get("p");
  const packId = ds.packs.some((p) => p.id === requestedPack)
    ? requestedPack
    : ds.packs[0]?.id ?? null;

  return {
    mode,
    packId,
    seed: cleanSeed(params.get("s")),
    wordCount: clampWordCount(params.get("n")),
    filter: {
      ...emptyFilter(),
      sources: selected("src", fx.sources),
      themes: selected("theme", fx.themes),
      venues: selected("venue", fx.venues),
      years,
      excludeSpecial: params.get("x") === "1",
    },
  };
}

function buildShareUrl({
  mode,
  packId,
  filter,
  wordCount,
  seed,
}: {
  mode: PuzzleMode;
  packId: string | null;
  filter: FilterState;
  wordCount: number;
  seed: string;
}): string {
  if (typeof window === "undefined") return "";
  const params = new URLSearchParams();
  params.set("m", mode);
  params.set("s", cleanSeed(seed));
  if (mode === "pack") {
    if (packId) params.set("p", packId);
  } else {
    params.set("n", String(wordCount));
    for (const source of filter.sources) params.append("src", source);
    for (const theme of filter.themes) params.append("theme", theme);
    for (const venue of filter.venues) params.append("venue", venue);
    for (const year of filter.years) params.append("year", String(year));
    if (filter.excludeSpecial) params.set("x", "1");
  }
  return `${window.location.origin}${window.location.pathname}?${params.toString()}`;
}

function buildResultText({
  puzzle,
  values,
  status,
  solved,
  url,
}: {
  puzzle: Puzzle;
  values: Record<string, string>;
  status: Record<string, "correct" | "wrong">;
  solved: boolean;
  url: string;
}): string {
  const filled = puzzle.cells.filter((cell) => values[key(cell.row, cell.col)]).length;
  const cellSet = new Set(puzzle.cells.map((cell) => key(cell.row, cell.col)));
  const rows = Array.from({ length: puzzle.rows }, (_, r) =>
    Array.from({ length: puzzle.cols }, (_, c) => {
      const k = key(r, c);
      if (!cellSet.has(k)) return "⬛";
      if (solved || status[k] === "correct") return "🟩";
      if (status[k] === "wrong") return "🟥";
      if (values[k]) return "🟨";
      return "⬜";
    }).join("")
  );

  return [
    `AI Crossword ${puzzle.words.length} words`,
    solved ? "Solved" : `${filled}/${puzzle.cells.length} squares filled`,
    ...rows,
    url,
  ].join("\n");
}

export default function Page() {
  const [ds, setDs] = useState<Dataset | null>(null);
  const [urlReady, setUrlReady] = useState(false);
  const [mode, setMode] = useState<PuzzleMode>("pack");
  const [packId, setPackId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterState>(emptyFilter());
  const [wordCount, setWordCount] = useState(12);
  const [seed, setSeed] = useState(DEFAULT_SEED);

  const [values, setValues] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Record<string, "correct" | "wrong">>({});
  const [solved, setSolved] = useState(false);
  const [active, setActive] = useState<{ number: number; dir: Direction } | null>(null);
  const [jumpTo, setJumpTo] = useState<{ number: number; dir: Direction; nonce: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);

  useEffect(() => {
    fetch("/dataset.json")
      .then((r) => r.json())
      .then((d: Dataset) => {
        const shared = parseShareState(d);
        setDs(d);
        setMode(shared.mode);
        setPackId(shared.packId);
        setFilter(shared.filter);
        setWordCount(shared.wordCount);
        setSeed(shared.seed);
        setUrlReady(true);
      });
  }, []);

  const shareUrl = useMemo(
    () => buildShareUrl({ mode, packId, filter, wordCount, seed }),
    [mode, packId, filter, wordCount, seed]
  );

  useEffect(() => {
    if (!urlReady || !shareUrl) return;
    window.history.replaceState(null, "", shareUrl);
  }, [urlReady, shareUrl]);

  const puzzle: Puzzle | null = useMemo(() => {
    if (!ds) return null;
    let pool = ds.entries;
    let puzzleSeed = `custom-${seed}`;
    let target = wordCount;
    if (mode === "pack") {
      const pack = ds.packs.find((p) => p.id === packId) ?? ds.packs[0];
      if (!pack) return null;
      const idset = new Set(pack.entry_ids);
      pool = ds.entries.filter((e) => idset.has(e.id));
      puzzleSeed = `${pack.seed}-${seed}`;
      target = pack.entry_ids.length;
    } else {
      pool = applyFilter(ds.entries, filter);
    }
    if (pool.length < 3) return { rows: 0, cols: 0, cells: [], words: [], unplaced: [] };
    return generatePuzzle(pool, puzzleSeed, target);
  }, [ds, mode, packId, filter, wordCount, seed]);

  useEffect(() => {
    if (typeof window !== "undefined") (window as unknown as { __puzzle?: Puzzle }).__puzzle = puzzle ?? undefined;
  }, [puzzle]);

  // Reset interaction state whenever the puzzle *inputs* change (not on incidental
  // memo re-derivations, which would clobber a freshly-solved state).
  useEffect(() => {
    setValues({});
    setStatus({});
    setSolved(false);
    setActive(null);
    setNote(null);
  }, [mode, packId, filter, wordCount, seed]);

  const onActiveWord = useCallback((w: PlacedWord | null) => {
    setActive(w ? { number: w.number, dir: w.dir } : null);
  }, []);

  function check() {
    if (!puzzle) return;
    const st: Record<string, "correct" | "wrong"> = {};
    let allFilled = true;
    let allCorrect = true;
    for (const cell of puzzle.cells) {
      const k = key(cell.row, cell.col);
      const v = values[k];
      if (!v) { allFilled = false; allCorrect = false; continue; }
      if (v === cell.solution) st[k] = "correct";
      else { st[k] = "wrong"; allCorrect = false; }
    }
    setStatus(st);
    if (allCorrect && allFilled) { setSolved(true); setNote(null); }
    else setNote(allFilled ? "Some letters are off — the pink ones." : "Keep going — fill every cell, then check.");
  }

  function revealCell() {
    if (!puzzle || !active) return;
    // reveal the whole active word
    const w = puzzle.words.find((x) => x.number === active.number && x.dir === active.dir);
    if (!w) return;
    const next = { ...values };
    const len = w.entry.answer.length;
    for (let i = 0; i < len; i++) {
      const k = w.dir === "across" ? key(w.row, w.col + i) : key(w.row + i, w.col);
      next[k] = w.entry.answer[i];
    }
    setValues(next);
  }

  function solveAll() {
    if (!puzzle) return;
    const next: Record<string, string> = {};
    for (const cell of puzzle.cells) next[key(cell.row, cell.col)] = cell.solution;
    setValues(next);
    setStatus(Object.fromEntries(puzzle.cells.map((c) => [key(c.row, c.col), "correct" as const])));
    setSolved(true);
  }

  async function copyText(text: string, label: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement("textarea");
        el.value = text;
        el.setAttribute("readonly", "");
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setShareStatus(label);
      window.setTimeout(() => setShareStatus(null), 1800);
    } catch {
      setShareStatus("Copy failed");
      window.setTimeout(() => setShareStatus(null), 1800);
    }
  }

  function copyShareLink() {
    if (!shareUrl) return;
    void copyText(shareUrl, "Link copied");
  }

  function copyResult() {
    if (!puzzle || !shareUrl) return;
    void copyText(buildResultText({ puzzle, values, status, solved, url: shareUrl }), "Result copied");
  }

  const fx = ds ? facets(ds) : { themes: [], venues: [], years: [], sources: [] };

  function toggle<T>(arr: T[], v: T): T[] {
    return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
  }

  return (
    <main data-solved={String(solved)} data-words={puzzle?.words.length ?? 0} className="relative min-h-screen px-4 py-8 sm:px-8">
      <MemphisBg />
      <header className="mx-auto mb-8 max-w-6xl">
        <h1 className="font-display text-4xl uppercase leading-none title-shadow text-pink sm:text-6xl">
          AI Crossword
        </h1>
        <p className="mt-3 max-w-2xl text-sm sm:text-base">
          Fill the grid with the <b>names of the field</b> — models, architectures, companies,
          conferences (and, later, paper method names). Clues are one-liners; solve to unlock what
          each answer actually is.
        </p>
        {ds && (
          <p className="mt-1 text-xs opacity-50">
            {ds.counts.total} entries loaded · curated {ds.counts.curated} · papers {ds.counts.paper}
          </p>
        )}
      </header>

      <div className="mx-auto max-w-6xl">
        {/* Controls */}
        <section className="mb-6 border-3 border-ink bg-white p-4 shadow-memphis">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button
              onClick={() => setMode("pack")}
              className={`border-3 border-ink px-3 py-1 font-display text-sm uppercase ${mode === "pack" ? "bg-pink text-paper shadow-memphis-sm" : "bg-paper"}`}
            >
              Featured packs
            </button>
            <button
              onClick={() => setMode("custom")}
              className={`border-3 border-ink px-3 py-1 font-display text-sm uppercase ${mode === "custom" ? "bg-cyan shadow-memphis-sm" : "bg-paper"}`}
            >
              Build your own
            </button>
            <div className="ml-auto flex gap-2">
              <button onClick={() => setSeed(randomSeed())} className="border-3 border-ink bg-yellow px-3 py-1 text-sm font-bold shadow-memphis-sm hover:-translate-y-[1px]">
                ↻ Shuffle
              </button>
              <button onClick={copyShareLink} className="border-3 border-ink bg-mint px-3 py-1 text-sm font-bold shadow-memphis-sm hover:-translate-y-[1px]">
                Share
              </button>
              <button onClick={copyResult} className="border-3 border-ink bg-paper px-3 py-1 text-sm font-bold shadow-memphis-sm hover:-translate-y-[1px]">
                Result
              </button>
            </div>
          </div>
          {shareStatus && <div className="mb-3 text-xs font-bold uppercase text-violet">{shareStatus}</div>}

          {mode === "pack" ? (
            <div className="flex flex-wrap gap-2">
              {ds?.packs.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPackId(p.id)}
                  title={p.description}
                  className={`border-3 border-ink px-3 py-2 text-left text-sm ${packId === p.id ? "bg-violet text-paper shadow-memphis-sm" : "bg-paper hover:bg-mint/40"}`}
                >
                  <div className="font-display uppercase">{p.title}</div>
                  <div className="text-xs opacity-70">{p.entry_ids.length} words · {p.theme_mix.join(" + ")}</div>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <FacetRow label="Source" values={fx.sources} selected={filter.sources} onToggle={(v) => setFilter((f) => ({ ...f, sources: toggle(f.sources, v) }))} />
              <FacetRow label="Theme" values={fx.themes} selected={filter.themes} onToggle={(v) => setFilter((f) => ({ ...f, themes: toggle(f.themes, v) }))} />
              {fx.venues.length > 0 && (
                <FacetRow label="Venue" values={fx.venues} selected={filter.venues} onToggle={(v) => setFilter((f) => ({ ...f, venues: toggle(f.venues, v) }))} />
              )}
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2">
                  Words: <b>{wordCount}</b>
                  <input type="range" min={5} max={18} value={wordCount} onChange={(e) => setWordCount(Number(e.target.value))} />
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={filter.excludeSpecial} onChange={(e) => setFilter((f) => ({ ...f, excludeSpecial: e.target.checked }))} />
                  Exclude answers with - / . symbols
                </label>
              </div>
            </div>
          )}
        </section>

        {/* Board + clues */}
        {puzzle && puzzle.words.length > 0 ? (
          <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
            <div className="shrink-0">
              <Board puzzle={puzzle} values={values} status={status} onChange={setValues} onActiveWord={onActiveWord} jumpTo={jumpTo} />
              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={check} className="border-3 border-ink bg-mint px-4 py-2 font-display text-sm uppercase shadow-memphis-sm hover:-translate-y-[1px]">Check</button>
                <button onClick={revealCell} className="border-3 border-ink bg-coral px-4 py-2 font-display text-sm uppercase text-paper shadow-memphis-sm hover:-translate-y-[1px]">Reveal word</button>
                <button onClick={solveAll} className="border-3 border-ink bg-paper px-4 py-2 font-display text-sm uppercase shadow-memphis-sm hover:-translate-y-[1px]">Solve</button>
                <button onClick={() => { setValues({}); setStatus({}); setSolved(false); }} className="border-3 border-ink bg-paper px-4 py-2 font-display text-sm uppercase shadow-memphis-sm hover:-translate-y-[1px]">Clear</button>
              </div>
              {note && <p className="mt-2 text-sm font-semibold text-coral">{note}</p>}
              {puzzle.unplaced.length > 0 && (
                <p className="mt-2 text-xs opacity-50">{puzzle.unplaced.length} candidate(s) couldn’t cross into this grid.</p>
              )}
            </div>
            <div className="flex-1">
              <ClueList words={puzzle.words} activeNumber={active?.number ?? null} activeDir={active?.dir ?? null} onPick={(n, d) => setJumpTo({ number: n, dir: d, nonce: Date.now() })} />
            </div>
          </div>
        ) : (
          <div className="border-3 border-ink bg-white p-8 text-center shadow-memphis">
            <p className="font-semibold">Not enough words match these filters to build a grid.</p>
            <p className="text-sm opacity-70">Loosen the filters or pick a featured pack.</p>
          </div>
        )}

        {solved && puzzle && <SolvedPanel words={puzzle.words} papers={ds?.papers ?? {}} />}
      </div>

      <footer className="mx-auto mt-12 max-w-6xl text-xs opacity-50">
        Built from open data (OpenReview / ACL Anthology / curated). Track A curated content ships first; paper track plugs into the same grid.
      </footer>
    </main>
  );
}

function FacetRow({
  label,
  values,
  selected,
  onToggle,
}: {
  label: string;
  values: string[];
  selected: string[];
  onToggle: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-16 shrink-0 font-display text-xs uppercase opacity-70">{label}</span>
      {values.map((v) => (
        <button
          key={v}
          onClick={() => onToggle(v)}
          className={`border-2 border-ink px-2 py-[2px] text-xs uppercase ${selected.includes(v) ? "bg-yellow font-bold" : "bg-paper hover:bg-cyan/30"}`}
        >
          {v}
        </button>
      ))}
    </div>
  );
}
