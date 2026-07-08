"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Puzzle, Direction, PlacedWord } from "@/lib/types";

const key = (r: number, c: number) => `${r},${c}`;

function getWordAt(puzzle: Puzzle, r: number, c: number, dir: Direction): PlacedWord | null {
  for (const w of puzzle.words) {
    if (w.dir !== dir) continue;
    const len = w.entry.answer.length;
    if (dir === "across" && w.row === r && c >= w.col && c < w.col + len) return w;
    if (dir === "down" && w.col === c && r >= w.row && r < w.row + len) return w;
  }
  return null;
}

function wordCells(w: PlacedWord): string[] {
  const out: string[] = [];
  const len = w.entry.answer.length;
  for (let i = 0; i < len; i++) {
    out.push(w.dir === "across" ? key(w.row, w.col + i) : key(w.row + i, w.col));
  }
  return out;
}

export interface BoardProps {
  puzzle: Puzzle;
  values: Record<string, string>;
  status: Record<string, "correct" | "wrong">;
  onChange: (next: Record<string, string>) => void;
  onActiveWord?: (w: PlacedWord | null) => void;
  jumpTo?: { number: number; dir: Direction; nonce: number } | null;
}

export default function Board({ puzzle, values, status, onChange, onActiveWord, jumpTo }: BoardProps) {
  const cellSet = useMemo(() => new Set(puzzle.cells.map((c) => key(c.row, c.col))), [puzzle]);
  const cellMap = useMemo(() => {
    const m = new Map<string, (typeof puzzle.cells)[number]>();
    for (const c of puzzle.cells) m.set(key(c.row, c.col), c);
    return m;
  }, [puzzle]);

  const [sel, setSel] = useState<{ r: number; c: number } | null>(null);
  const [dir, setDir] = useState<Direction>("across");
  const inputs = useRef<Map<string, HTMLInputElement>>(new Map());

  const exists = (r: number, c: number) => cellSet.has(key(r, c));

  // Resolve the active word for the current selection + direction (fallback to the other dir).
  const activeWord = useMemo(() => {
    if (!sel) return null;
    return getWordAt(puzzle, sel.r, sel.c, dir) ?? getWordAt(puzzle, sel.r, sel.c, dir === "across" ? "down" : "across");
  }, [sel, dir, puzzle]);

  const activeCells = useMemo(() => new Set(activeWord ? wordCells(activeWord) : []), [activeWord]);

  useEffect(() => {
    onActiveWord?.(activeWord);
  }, [activeWord, onActiveWord]);

  // Respond to "jump to clue" from the clue list.
  useEffect(() => {
    if (!jumpTo) return;
    const w = puzzle.words.find((x) => x.number === jumpTo.number && x.dir === jumpTo.dir);
    if (!w) return;
    setDir(w.dir);
    setSel({ r: w.row, c: w.col });
    inputs.current.get(key(w.row, w.col))?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpTo?.nonce]);

  function focusCell(r: number, c: number) {
    inputs.current.get(key(r, c))?.focus();
  }

  function selectCell(r: number, c: number) {
    if (sel && sel.r === r && sel.c === c) {
      // toggle direction if both exist
      const other = dir === "across" ? "down" : "across";
      if (getWordAt(puzzle, r, c, other)) setDir(other);
    } else {
      setSel({ r, c });
      if (!getWordAt(puzzle, r, c, dir)) {
        setDir(dir === "across" ? "down" : "across");
      }
    }
  }

  function advance(r: number, c: number, back = false) {
    const step = back ? -1 : 1;
    const nr = dir === "down" ? r + step : r;
    const nc = dir === "across" ? c + step : c;
    if (exists(nr, nc)) {
      setSel({ r: nr, c: nc });
      focusCell(nr, nc);
    }
  }

  function setVal(r: number, c: number, ch: string) {
    const next = { ...values };
    if (ch) next[key(r, c)] = ch;
    else delete next[key(r, c)];
    onChange(next);
  }

  function onKeyDown(e: React.KeyboardEvent, r: number, c: number) {
    if (e.key === "ArrowRight") { e.preventDefault(); setDir("across"); if (exists(r, c + 1)) { setSel({ r, c: c + 1 }); focusCell(r, c + 1); } }
    else if (e.key === "ArrowLeft") { e.preventDefault(); setDir("across"); if (exists(r, c - 1)) { setSel({ r, c: c - 1 }); focusCell(r, c - 1); } }
    else if (e.key === "ArrowDown") { e.preventDefault(); setDir("down"); if (exists(r + 1, c)) { setSel({ r: r + 1, c }); focusCell(r + 1, c); } }
    else if (e.key === "ArrowUp") { e.preventDefault(); setDir("down"); if (exists(r - 1, c)) { setSel({ r: r - 1, c }); focusCell(r - 1, c); } }
    else if (e.key === "Backspace") {
      e.preventDefault();
      if (values[key(r, c)]) setVal(r, c, "");
      else advance(r, c, true);
    } else if (e.key === " ") {
      e.preventDefault();
      const other = dir === "across" ? "down" : "across";
      if (getWordAt(puzzle, r, c, other)) setDir(other);
    }
  }

  function onInput(e: React.ChangeEvent<HTMLInputElement>, r: number, c: number) {
    const raw = e.target.value;
    const ch = raw.slice(-1).toUpperCase();
    if (/[A-Z0-9\-/.+]/.test(ch)) {
      setVal(r, c, ch);
      advance(r, c);
    } else if (raw === "") {
      setVal(r, c, "");
    }
  }

  const cellPx = puzzle.cols > 14 ? 34 : puzzle.cols > 10 ? 40 : 46;

  return (
    <div
      className="inline-block border-3 border-ink bg-ink p-[2px] shadow-memphis"
      style={{ display: "grid", gridTemplateColumns: `repeat(${puzzle.cols}, ${cellPx}px)`, gap: 2 }}
    >
      {Array.from({ length: puzzle.rows * puzzle.cols }).map((_, i) => {
        const r = Math.floor(i / puzzle.cols);
        const c = i % puzzle.cols;
        const k = key(r, c);
        if (!cellSet.has(k)) return <div key={k} style={{ width: cellPx, height: cellPx }} className="bg-ink" />;
        const cell = cellMap.get(k)!;
        const isSel = sel?.r === r && sel?.c === c;
        const inWord = activeCells.has(k);
        const st = status[k];
        const bg = st === "correct" ? "bg-mint" : st === "wrong" ? "bg-pink" : isSel ? "bg-yellow" : inWord ? "bg-cyan/40" : "bg-paper";
        return (
          <div key={k} style={{ width: cellPx, height: cellPx }} className={`relative ${bg}`}>
            {cell.number != null && (
              <span className="pointer-events-none absolute left-[2px] top-[1px] text-[9px] font-bold leading-none text-ink">
                {cell.number}
              </span>
            )}
            <input
              ref={(el) => {
                if (el) inputs.current.set(k, el);
                else inputs.current.delete(k);
              }}
              value={values[k] ?? ""}
              onChange={(e) => onInput(e, r, c)}
              onKeyDown={(e) => onKeyDown(e, r, c)}
              onFocus={() => setSel({ r, c })}
              onClick={() => selectCell(r, c)}
              inputMode="text"
              autoComplete="off"
              spellCheck={false}
              className="cell-input h-full w-full bg-transparent text-center text-lg font-extrabold uppercase outline-none"
            />
          </div>
        );
      })}
    </div>
  );
}
