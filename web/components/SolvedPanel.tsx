"use client";
import type { PlacedWord, Paper } from "@/lib/types";

const THEME_COLOR: Record<string, string> = {
  models: "bg-pink",
  architectures: "bg-cyan",
  companies: "bg-yellow",
  conferences: "bg-mint",
  benchmarks: "bg-coral",
};

export default function SolvedPanel({
  words,
  papers,
}: {
  words: PlacedWord[];
  papers: Record<string, Paper>;
}) {
  return (
    <div className="mt-6 animate-pop border-3 border-ink bg-paper p-5 shadow-memphis-lg">
      <h2 className="mb-1 font-display text-2xl uppercase title-shadow text-mint">Solved! 🎉</h2>
      <p className="mb-4 text-sm opacity-70">Now read up on what you just spelled out:</p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {words.map((w) => {
          const e = w.entry;
          const paper = papers[e.id];
          const url = e.url ?? paper?.url ?? null;
          const title = e.title ?? paper?.title ?? null;
          const chip = THEME_COLOR[e.theme ?? ""] ?? "bg-violet";
          return (
            <li key={e.id} className="border-3 border-ink bg-white p-3 shadow-memphis-sm">
              <div className="flex items-center gap-2">
                <span className={`inline-block border-2 border-ink px-2 py-[1px] text-xs font-bold uppercase ${chip}`}>
                  {e.display}
                </span>
                {e.theme && <span className="text-xs uppercase opacity-50">{e.theme}</span>}
                {e.venue && <span className="text-xs uppercase opacity-50">{e.venue}{e.year ? ` '${String(e.year).slice(2)}` : ""}</span>}
              </div>
              {title && <p className="mt-2 text-sm font-medium leading-snug">{title}</p>}
              <p className="mt-1 text-xs opacity-70">{e.clue}</p>
              {url && (
                <a href={url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-bold text-violet underline underline-offset-2">
                  Read more →
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
