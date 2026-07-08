import { RNG } from "./rng";
import type { Entry, Puzzle, PlacedWord, Cell, Direction } from "./types";

const key = (r: number, c: number) => `${r},${c}`;

interface Grid {
  chars: Map<string, string>;
  across: Set<string>; // cells belonging to an across word
  down: Set<string>; // cells belonging to a down word
}

function newGrid(): Grid {
  return { chars: new Map(), across: new Set(), down: new Set() };
}

interface Candidate {
  row: number;
  col: number;
  dir: Direction;
}

function delta(dir: Direction): [number, number] {
  return dir === "down" ? [1, 0] : [0, 1];
}

/** Can `word` be placed at (r,c) going `dir` without conflicts? Returns crossing count or -1. */
function tryPlace(grid: Grid, word: string, r: number, c: number, dir: Direction): number {
  const [dr, dc] = delta(dir);
  // Boundaries: the cell just before the start and just after the end must be empty.
  if (grid.chars.has(key(r - dr, c - dc))) return -1;
  if (grid.chars.has(key(r + dr * word.length, c + dc * word.length))) return -1;

  let crossings = 0;
  const [pdr, pdc] = dir === "across" ? [1, 0] : [0, 1]; // perpendicular unit
  const sameDir = dir === "across" ? grid.across : grid.down;

  for (let i = 0; i < word.length; i++) {
    const cr = r + dr * i;
    const cc = c + dc * i;
    const k = key(cr, cc);
    const existing = grid.chars.get(k);
    if (existing !== undefined) {
      if (existing !== word[i]) return -1; // mismatch at crossing
      // A crossing is only legal if it's perpendicular; sharing a cell with a word
      // of the SAME direction would merge two words collinearly.
      if (sameDir.has(k)) return -1;
      crossings++;
    } else {
      // New letter: perpendicular neighbours must be empty (avoid unintended parallel words).
      if (grid.chars.has(key(cr + pdr, cc + pdc))) return -1;
      if (grid.chars.has(key(cr - pdr, cc - pdc))) return -1;
    }
  }
  return crossings;
}

function commit(grid: Grid, word: string, r: number, c: number, dir: Direction) {
  const [dr, dc] = delta(dir);
  const dirSet = dir === "across" ? grid.across : grid.down;
  for (let i = 0; i < word.length; i++) {
    const k = key(r + dr * i, c + dc * i);
    grid.chars.set(k, word[i]);
    dirSet.add(k);
  }
}

/** Best placement for one candidate word against the current grid. */
function bestPlacement(
  grid: Grid,
  charIndex: Map<string, [number, number][]>,
  word: string
): { cand: Candidate; crossings: number } | null {
  let best: { cand: Candidate; crossings: number } | null = null;
  for (let i = 0; i < word.length; i++) {
    const spots = charIndex.get(word[i]);
    if (!spots) continue;
    for (const [gr, gc] of spots) {
      // Place perpendicular to how the anchor is more likely oriented — try both dirs.
      for (const dir of ["across", "down"] as Direction[]) {
        const [dr, dc] = delta(dir);
        const r = gr - dr * i;
        const c = gc - dc * i;
        const crossings = tryPlace(grid, word, r, c, dir);
        if (crossings < 1) continue;
        // Score: more crossings first, then more compact (closer to origin cluster).
        const compact = Math.abs(r) + Math.abs(c);
        const score = crossings * 1000 - compact;
        if (!best || score > best.crossings) {
          best = { cand: { row: r, col: c, dir }, crossings: score };
        }
      }
    }
  }
  return best;
}

function rebuildIndex(grid: Grid): Map<string, [number, number][]> {
  const idx = new Map<string, [number, number][]>();
  for (const [k, ch] of grid.chars) {
    const [r, c] = k.split(",").map(Number);
    if (!idx.has(ch)) idx.set(ch, []);
    idx.get(ch)!.push([r, c]);
  }
  return idx;
}

/**
 * Generate a crossword from entries. Greedy: seed with the longest word, then
 * repeatedly place the candidate whose best placement yields the most crossings.
 * Deterministic given `seed`.
 */
export function generatePuzzle(pool: Entry[], seed: string, targetWords = 12, attempts = 10): Puzzle {
  // Griddable entries only: no spaces, sane length, unique answers.
  const seen = new Set<string>();
  const candidates = pool.filter((e) => {
    if (e.has_space) return false;
    if (e.length < 2 || e.length > 18) return false;
    if (seen.has(e.answer)) return false;
    seen.add(e.answer);
    return true;
  });
  if (candidates.length === 0) {
    return { rows: 0, cols: 0, cells: [], words: [], unplaced: [] };
  }
  // Try several shuffles; keep the layout that places the most words (then most compact).
  let best: Puzzle | null = null;
  for (let a = 0; a < attempts; a++) {
    const p = generateOnce(candidates, `${seed}#${a}`, targetWords);
    if (!best) best = p;
    else if (
      p.words.length > best.words.length ||
      (p.words.length === best.words.length && p.rows * p.cols < best.rows * best.cols)
    ) {
      best = p;
    }
    if (best.words.length >= Math.min(targetWords, candidates.length)) break;
  }
  return best!;
}

function generateOnce(candidatesIn: Entry[], seed: string, targetWords: number): Puzzle {
  const rng = new RNG(seed);
  const candidates = rng.shuffle(candidatesIn);
  const grid: Grid = newGrid();
  const placed: { entry: Entry; row: number; col: number; dir: Direction }[] = [];

  // Seed: pick a long word to anchor.
  const bySeedLen = [...candidates].sort((a, b) => b.length - a.length);
  const seedEntry = bySeedLen[0];
  commit(grid, seedEntry.answer, 0, 0, "across");
  placed.push({ entry: seedEntry, row: 0, col: 0, dir: "across" });
  const remaining = candidates.filter((e) => e.id !== seedEntry.id);

  while (placed.length < targetWords && remaining.length > 0) {
    const charIndex = rebuildIndex(grid);
    let choice: { idx: number; place: Candidate; score: number } | null = null;

    for (let i = 0; i < remaining.length; i++) {
      const bp = bestPlacement(grid, charIndex, remaining[i].answer);
      if (!bp) continue;
      if (!choice || bp.crossings > choice.score) {
        choice = { idx: i, place: bp.cand, score: bp.crossings };
      }
    }
    if (!choice) break; // nothing else can connect

    const entry = remaining[choice.idx];
    commit(grid, entry.answer, choice.place.row, choice.place.col, choice.place.dir);
    placed.push({ entry, row: choice.place.row, col: choice.place.col, dir: choice.place.dir });
    remaining.splice(choice.idx, 1);
  }

  return finalize(placed, remaining);
}

function finalize(
  placed: { entry: Entry; row: number; col: number; dir: Direction }[],
  remaining: Entry[]
): Puzzle {
  // Normalize coordinates to start at (0,0).
  let minR = Infinity,
    minC = Infinity,
    maxR = -Infinity,
    maxC = -Infinity;
  const solution = new Map<string, string>();
  for (const p of placed) {
    const [dr, dc] = delta(p.dir);
    for (let i = 0; i < p.entry.answer.length; i++) {
      const r = p.row + dr * i;
      const c = p.col + dc * i;
      solution.set(key(r, c), p.entry.answer[i]);
      minR = Math.min(minR, r);
      minC = Math.min(minC, c);
      maxR = Math.max(maxR, r);
      maxC = Math.max(maxC, c);
    }
  }
  const rows = maxR - minR + 1;
  const cols = maxC - minC + 1;

  // Numbering in reading order.
  const has = (r: number, c: number) => solution.has(key(r + minR, c + minC));
  const numberMap = new Map<string, number>();
  let n = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!has(r, c)) continue;
      const acrossStart = !has(r, c - 1) && has(r, c + 1);
      const downStart = !has(r - 1, c) && has(r + 1, c);
      if (acrossStart || downStart) numberMap.set(key(r, c), ++n);
    }
  }

  const cells: Cell[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const s = solution.get(key(r + minR, c + minC));
      if (s === undefined) continue;
      cells.push({ row: r, col: c, solution: s, number: numberMap.get(key(r, c)) ?? null });
    }
  }

  const words: PlacedWord[] = placed.map((p) => {
    const r = p.row - minR;
    const c = p.col - minC;
    return { entry: p.entry, row: r, col: c, dir: p.dir, number: numberMap.get(key(r, c)) ?? 0 };
  });
  words.sort((a, b) => a.number - b.number);

  return { rows, cols, cells, words, unplaced: remaining };
}
