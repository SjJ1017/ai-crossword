"use client";
import type { PlacedWord, Direction } from "@/lib/types";

export default function ClueList({
  words,
  activeNumber,
  activeDir,
  onPick,
}: {
  words: PlacedWord[];
  activeNumber: number | null;
  activeDir: Direction | null;
  onPick: (n: number, dir: Direction) => void;
}) {
  const across = words.filter((w) => w.dir === "across");
  const down = words.filter((w) => w.dir === "down");

  const Section = ({ title, list, dir }: { title: string; list: PlacedWord[]; dir: Direction }) => (
    <div className="min-w-[220px] flex-1">
      <h3 className="mb-2 inline-block border-3 border-ink bg-violet px-3 py-1 font-display text-sm uppercase text-paper shadow-memphis-sm">
        {title}
      </h3>
      <ol className="space-y-1">
        {list.map((w) => {
          const active = activeNumber === w.number && activeDir === dir;
          return (
            <li key={`${dir}-${w.number}`}>
              <button
                onClick={() => onPick(w.number, dir)}
                className={`w-full rounded-none border-3 px-2 py-1 text-left text-sm transition ${
                  active ? "border-ink bg-yellow font-semibold shadow-memphis-sm" : "border-transparent hover:border-ink hover:bg-cyan/30"
                }`}
              >
                <span className="mr-1 font-bold">{w.number}.</span>
                {w.entry.clue}{" "}
                <span className="text-xs opacity-60">({w.entry.answer.length})</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );

  return (
    <div className="flex flex-wrap gap-6">
      <Section title="Across" list={across} dir="across" />
      <Section title="Down" list={down} dir="down" />
    </div>
  );
}
