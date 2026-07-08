export type Source = "curated" | "paper";

export interface Entry {
  id: string;
  source: Source;
  theme: string | null;
  answer: string; // uppercase, no spaces
  display: string;
  clue: string;
  length: number;
  has_space: boolean;
  has_special: boolean;
  source_kind: string;
  venue: string | null;
  year: number | null;
  track: string | null;
  url: string | null;
  title: string | null;
  difficulty: number | null;
}

export interface Pack {
  id: string;
  title: string;
  description: string;
  theme_mix: string[];
  seed: string;
  entry_ids: string[];
}

export interface Paper {
  id: string;
  title: string;
  url?: string;
  venue?: string;
  year?: number;
}

export interface Dataset {
  generatedAt: string;
  counts: { total: number; curated: number; paper: number };
  entries: Entry[];
  packs: Pack[];
  papers: Record<string, Paper>;
}

export type Direction = "across" | "down";

export interface PlacedWord {
  entry: Entry;
  row: number;
  col: number;
  dir: Direction;
  number: number;
}

export interface Cell {
  row: number;
  col: number;
  solution: string; // the correct character
  number: number | null; // clue number if a word starts here
}

export interface Puzzle {
  rows: number;
  cols: number;
  cells: Cell[]; // only filled (non-block) cells
  words: PlacedWord[];
  unplaced: Entry[];
}
