import seeds from "./data/solitaire-seeds.json";
import { dayIndex, type Day } from "./days";

/** Card = suit * 13 + rank. Suits: 0 clubs, 1 diamonds, 2 hearts, 3 spades. Rank 0 is the ace. */
export type Card = number;
export const rankOf = (card: Card) => card % 13;
export const suitOf = (card: Card) => Math.floor(card / 13);
export const isRed = (card: Card) => suitOf(card) === 1 || suitOf(card) === 2;

export interface Column {
  readonly cards: readonly Card[];
  /** Index of the first card that lies face up. */
  readonly up: number;
}
export interface Table {
  readonly columns: readonly Column[];
  /** Last card is on top. */
  readonly stock: readonly Card[];
  readonly waste: readonly Card[];
  /** Number of cards on each foundation, by suit. */
  readonly home: readonly number[];
}

/**
 * Moves: "d" draw or turn the waste over, "w:f" and "w:3" from the waste, "2:f" and "2:5:4" from a column
 * (4 cards), "f1:3" back from a foundation. The log also holds "u" for undo and "h" for hint.
 */
export type Entry = string;

export const seedFor = (day: Day): number => seeds[dayIndex(day, seeds.length)];

/** Same shuffle as content/scripts/solve-klondike.c, which proves that every seed can be solved. */
export function deal(seed: number): Table {
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = random() % (i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const columns: Column[] = [];
  let next = 0;
  for (let c = 0; c < 7; c++) {
    columns.push({ cards: deck.slice(next, next + c + 1), up: c });
    next += c + 1;
  }
  return { columns, stock: deck.slice(next).reverse(), waste: [], home: [0, 0, 0, 0] };
}

const last = <T>(list: readonly T[]): T | undefined => list[list.length - 1];

export const fitsColumn = (card: Card, column: Column): boolean => {
  const top = last(column.cards);
  return top === undefined ? rankOf(card) === 12 : rankOf(top) === rankOf(card) + 1 && isRed(top) !== isRed(card);
};
export const fitsHome = (card: Card, table: Table): boolean => table.home[suitOf(card)] === rankOf(card);

/** Plays one move, or returns null if it is against the rules. */
export function play(table: Table, move: Entry): Table | null {
  if (move === "d") {
    if (table.stock.length)
      return { ...table, stock: table.stock.slice(0, -1), waste: [...table.waste, last(table.stock)!] };
    return table.waste.length ? { ...table, stock: [...table.waste].reverse(), waste: [] } : null;
  }
  const parts = /^(w|f[0-3]|[0-6]):(f|[0-6])(?::(\d+))?$/.exec(move);
  if (!parts) return null;
  const [, from, to, amount] = parts;
  const columns = [...table.columns];
  const home = [...table.home];
  let waste = table.waste;
  let moving: readonly Card[];

  if (from === "w") {
    if (!waste.length) return null;
    moving = [last(waste)!];
    waste = waste.slice(0, -1);
  } else if (from[0] === "f") {
    const suit = Number(from[1]);
    if (!home[suit]) return null;
    moving = [suit * 13 + --home[suit]];
  } else {
    const column = columns[Number(from)];
    const start = column.cards.length - Number(amount ?? 1);
    if (start < column.up || start >= column.cards.length) return null;
    moving = column.cards.slice(start);
    columns[Number(from)] = { cards: column.cards.slice(0, start), up: Math.max(0, Math.min(column.up, start - 1)) };
  }

  if (to === "f") {
    if (moving.length !== 1 || from[0] === "f" || !fitsHome(moving[0], table)) return null;
    home[suitOf(moving[0])]++;
  } else {
    const target = columns[Number(to)];
    if (from === to || !fitsColumn(moving[0], target)) return null;
    columns[Number(to)] = { cards: [...target.cards, ...moving], up: target.cards.length ? target.up : 0 };
  }
  return { columns, stock: table.stock, waste, home };
}

export interface Game {
  table: Table;
  /** Earlier tables, for undo. */
  past: Table[];
  /** Every move made, undone ones too. */
  moves: number;
  hints: number;
}

export const newGame = (seed: number): Game => ({ table: deal(seed), past: [], moves: 0, hints: 0 });

export function step(game: Game, entry: Entry): Game | null {
  if (entry === "h") return { ...game, hints: game.hints + 1 };
  if (entry === "u")
    return game.past.length ? { ...game, table: last(game.past)!, past: game.past.slice(0, -1) } : null;
  const table = play(game.table, entry);
  return table && { ...game, table, past: [...game.past, game.table], moves: game.moves + 1 };
}

export function replay(seed: number, log: readonly Entry[]): Game {
  let game = newGame(seed);
  for (const entry of log) {
    const next = step(game, entry);
    if (!next) throw new Error(`Illegal move ${entry}`);
    game = next;
  }
  return game;
}

export const cardsHome = (table: Table) => table.home.reduce((a, b) => a + b, 0);
export const isWon = (table: Table) => cardsHome(table) === 52;

export const HINT_COST = 3;
/** Solved beats unsolved, then fewer moves (a hint counts as three), then less time. */
export function solitaireScore(game: Game, ms: number): number {
  if (!isWon(game.table)) return cardsHome(game.table);
  const cost = game.moves + game.hints * HINT_COST;
  return Math.max(1_000, 10_000_000 - cost * 10_000 - Math.min(9_999, Math.floor(ms / 1000)));
}

/** Moves behind a score, hints included, or null when not solved. */
export const solitaireCost = (score: number): number | null => (score > 52 ? Math.floor((10_000_000 - score) / 10_000) : null);

/** All cards are face up: the rest plays itself. */
export const canFinish = (table: Table) => !isWon(table) && table.columns.every((c) => !c.cards.length || c.up === 0);
export function finishMove(table: Table): Entry {
  const c = table.columns.findIndex((column) => column.cards.length && fitsHome(last(column.cards)!, table));
  if (c >= 0) return `${c}:f`;
  return table.waste.length && fitsHome(last(table.waste)!, table) ? "w:f" : "d";
}

/** Best place for a tapped card: foundation first, then a filled column, then an empty one. */
export function bestMove(table: Table, from: string, count: number): Entry | null {
  const tail = count > 1 ? `:${count}` : "";
  if (count === 1 && play(table, `${from}:f`)) return `${from}:f`;
  const open = table.columns.map((column, i) => ({ i, empty: !column.cards.length })).sort((a, b) => Number(a.empty) - Number(b.empty));
  for (const { i, empty } of open) {
    const whole = /^[0-6]$/.test(from) && table.columns[Number(from)].cards.length === count;
    if (!(empty && whole) && play(table, `${from}:${i}${tail}`)) return `${from}:${i}${tail}`;
  }
  return null;
}

/** A sensible next move, or null when only undoing helps. */
export function hint(table: Table): Entry | null {
  const { columns, waste, stock } = table;
  // The foundation, unless the card may still be needed in the columns.
  const safe = (card: Card) => rankOf(card) <= 1 || table.home.every((n, suit) => (suit === 1 || suit === 2) === isRed(card) || n >= rankOf(card) - 1);
  const tops = columns.map((c) => last(c.cards));
  for (let c = 0; c < 7; c++) if (tops[c] !== undefined && fitsHome(tops[c]!, table) && safe(tops[c]!)) return `${c}:f`;
  if (waste.length && fitsHome(last(waste)!, table) && safe(last(waste)!)) return "w:f";
  // Turn over a hidden card, longest hidden pile first.
  const hidden = columns.map((c, i) => ({ c, i })).filter(({ c }) => c.up > 0).sort((a, b) => b.c.up - a.c.up);
  for (const { c, i } of hidden) {
    const move = bestMove(table, String(i), c.cards.length - c.up);
    if (move) return move;
  }
  for (let c = 0; c < 7; c++) if (tops[c] !== undefined && fitsHome(tops[c]!, table)) return `${c}:f`;
  if (waste.length) {
    const move = bestMove(table, "w", 1);
    if (move) return move;
  }
  // Move part of a run if that frees a card for the foundation.
  for (let c = 0; c < 7; c++)
    for (let i = columns[c].up + 1; i < columns[c].cards.length; i++)
      if (fitsHome(columns[c].cards[i - 1], table)) {
        const move = bestMove(table, String(c), columns[c].cards.length - i);
        if (move && !move.endsWith(":f")) return move;
      }
  const useful = [...stock, ...waste].some((card) => fitsHome(card, table) || columns.some((c) => fitsColumn(card, c)));
  return useful && stock.length + waste.length > 1 ? "d" : useful && stock.length ? "d" : null;
}
