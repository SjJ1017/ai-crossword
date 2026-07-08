import type { Entry, Dataset } from "./types";

export interface FilterState {
  sources: string[]; // curated | paper
  themes: string[]; // model/architecture/...
  venues: string[];
  years: number[];
  excludeSpecial: boolean; // drop answers with -/./+ etc.
  maxLen: number;
}

export function emptyFilter(): FilterState {
  return { sources: [], themes: [], venues: [], years: [], excludeSpecial: false, maxLen: 18 };
}

export function facets(ds: Dataset) {
  const themes = new Set<string>();
  const venues = new Set<string>();
  const years = new Set<number>();
  const sources = new Set<string>();
  for (const e of ds.entries) {
    sources.add(e.source);
    if (e.theme) themes.add(e.theme);
    if (e.venue) venues.add(e.venue);
    if (e.year) years.add(e.year);
  }
  return {
    themes: [...themes].sort(),
    venues: [...venues].sort(),
    years: [...years].sort((a, b) => b - a),
    sources: [...sources].sort(),
  };
}

export function applyFilter(entries: Entry[], f: FilterState): Entry[] {
  return entries.filter((e) => {
    if (e.has_space) return false; // never griddable
    if (f.excludeSpecial && e.has_special) return false;
    if (e.length > f.maxLen) return false;
    if (f.sources.length && !f.sources.includes(e.source)) return false;
    if (f.themes.length && (!e.theme || !f.themes.includes(e.theme))) return false;
    if (f.venues.length && (!e.venue || !f.venues.includes(e.venue))) return false;
    if (f.years.length && (!e.year || !f.years.includes(e.year))) return false;
    return true;
  });
}
