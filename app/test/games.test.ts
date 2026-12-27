import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addDays, FIRST_DAY } from "../../shared/days";
import { judge, POINTS, promptsFor, totalPoints, type Prompt } from "../../shared/deep-cut";
import cuts from "../../shared/data/deep-cut.json";
import seeds from "../../shared/data/solitaire-seeds.json";
import { storyFor, yearScore } from "../../shared/on-this-day";
import {
  bestMove, canFinish, cardsHome, deal, finishMove, hint, isWon, newGame, play, replay, solitaireScore, step, type Table,
} from "../../shared/solitaire";

describe("On This Day", () => {
  it("has a story for every day of the year", () => {
    for (let i = 0; i < 366; i++) expect(storyFor(addDays(FIRST_DAY, i)), addDays(FIRST_DAY, i)).not.toBeNull();
    expect(storyFor("2028-02-29")).not.toBeNull();
  });
  it("gives more points the closer the guess is", () => {
    expect(yearScore(1900, 1900)).toBe(100);
    expect(yearScore(1901, 1900)).toBe(yearScore(1899, 1900));
    expect(yearScore(1890, 1900)).toBeGreaterThan(yearScore(1880, 1900));
    expect(yearScore(1600, 2000)).toBe(0);
  });
});

const prompts = cuts.prompts as unknown as Prompt[];
const ask = (q: string) => prompts.find((p) => p.q === q)!;
const name = (q: string, input: string) => judge(ask(q), input)?.name ?? null;

describe("Deep Cut", () => {
  it("accepts capitals, accents, articles, spelling variants and plurals", () => {
    expect(name("A country in Africa", "KENYA")).toBe("Kenya");
    expect(name("A country in Africa", "the gambia")).toBe("Gambia");
    expect(name("A country in Africa", "côte d’ivoire")).toBe("Ivory Coast");
    expect(name("A chemical element", "sulphur")).toBe("Sulfur");
    expect(name("A chemical element", "aluminium")).toBe("Aluminum");
    expect(name("A whale or dolphin", "grey whale")).toBe("Gray whale");
    expect(name("A vegetable", "carrots")).toBe("Carrot");
    expect(name("A vegetable", "peas")).toBe("Pea");
    expect(name("A dog breed", "st bernard")).toBe("Saint Bernard");
  });
  it("forgives small typos", () => {
    expect(name("A country in Africa", "Ethopia")).toBe("Ethiopia");
    expect(name("A country in Africa", "Madagasacr")).toBe("Madagascar");
    expect(name("A Shakespeare play", "Mackbeth")).toBe("Macbeth");
  });
  it("never turns a typo into another answer", () => {
    expect(name("A country in Oceania", "Austria")).toBeNull();
    expect(name("A country in Africa", "Niger")).toBe("Niger");
    expect(name("A country in Africa", "Nigeria")).toBe("Nigeria");
    expect(name("A country that borders China", "South Korea")).toBeNull();
    expect(name("A fruit", "beach")).toBeNull();
    expect(name("A country with exactly four letters", "Iram")).toBeNull();
    expect(name("A Pixar film made before 2023", "Toy Story 5")).toBeNull();
    expect(name("A fruit or vegetable starting with C", "maize")).toBeNull();
    expect(name("A country in Africa", "")).toBeNull();
  });
  it("finds every listed answer as itself", () => {
    const wrong: string[] = [];
    for (const p of prompts) for (const [forms] of p.a) for (const form of forms.split("|"))
      if (judge(p, form)?.name !== forms.split("|")[0]) wrong.push(`${p.q}: ${form} -> ${judge(p, form)?.name}`);
    expect(wrong).toEqual([]);
  });
  it("adds up points by tier", () => {
    const list = promptsFor(FIRST_DAY);
    expect(list).toHaveLength(7);
    const best = list.map((p) => p.a[p.a.length - 1][0].split("|")[0]);
    expect(totalPoints(list, best)).toBe(700);
    expect(totalPoints(list, ["", "nonsense!!"])).toBe(0);
    expect(POINTS).toEqual([10, 25, 40, 60, 80, 100]);
  });
  it("keeps the same question away for at least 40 days", () => {
    const seen = new Map<number, number>();
    cuts.days.forEach((day, d) => day.forEach((i) => {
      if (seen.has(i)) expect(d - seen.get(i)!).toBeGreaterThanOrEqual(40);
      seen.set(i, d);
    }));
  });
});

const solutions = gunzipSync(readFileSync(new URL("../../content/sources/solitaire-solutions.txt.gz", import.meta.url)))
  .toString().trim().split("\n").map((line) => line.trim().split(" "));

/** Turns a step of the solver into real moves, drawing until the card is on top. */
function* realMoves(getTable: () => Table, entry: string) {
  const [kind, card, to] = entry.split(".").map(Number);
  const column = () => getTable().columns.findIndex((c) => c.cards.includes(card));
  if (kind < 2) {
    for (let i = 0; getTable().waste[getTable().waste.length - 1] !== card; i++) {
      if (i > 60) throw new Error("card not in stock");
      yield "d";
    }
    yield kind === 0 ? "w:f" : `w:${to}`;
  } else if (kind === 2) yield `${to}:f`;
  else {
    const from = column();
    const { cards } = getTable().columns[from];
    yield `${from}:${to}:${cards.length - cards.indexOf(card)}`;
  }
}

describe("Solitaire", () => {
  it("deals 52 different cards", () => {
    const t = deal(seeds[0]);
    expect(new Set([...t.columns.flatMap((c) => c.cards), ...t.stock]).size).toBe(52);
    expect(t.columns.map((c) => c.cards.length)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("can win every deal with the solver's moves, played by the app's own rules", () => {
    expect(solutions.map(([seed]) => Number(seed))).toEqual(seeds);
    for (const [seed, ...entries] of solutions) {
      let game = newGame(Number(seed));
      for (const entry of entries) for (const move of realMoves(() => game.table, entry)) {
        const next = step(game, move);
        if (!next) throw new Error(`Seed ${seed}: illegal ${move}`);
        game = next;
      }
      expect(isWon(game.table), seed).toBe(true);
    }
  });
  it("refuses illegal moves", () => {
    const t = deal(seeds[0]);
    for (const move of ["w:f", "f0:1", "0:0", "3:1:4", "9:1", "", "u"]) expect(play(t, move)).toBeNull();
  });
  it("undoes without limit and still counts the moves", () => {
    const log = Array(30).fill("d");
    const game = replay(seeds[0], [...log, ...Array(30).fill("u")]);
    expect(game.table).toEqual(deal(seeds[0]));
    expect(game.moves).toBe(30);
    expect(step(game, "u")).toBeNull();
  });
  it("only hints at legal moves, and finishes by itself once all cards are up", () => {
    let won = 0;
    for (const seed of seeds.slice(0, 120)) {
      let game = newGame(seed);
      for (let i = 0; i < 600 && !isWon(game.table); i++) {
        const move = canFinish(game.table) ? finishMove(game.table) : hint(game.table);
        if (!move) break;
        const next = step(game, move);
        expect(next, `${seed} ${move}`).not.toBeNull();
        game = next!;
      }
      if (isWon(game.table)) won++;
    }
    expect(won).toBeGreaterThan(20);
  });
  it("taps a card to its best place", () => {
    const t = deal(seeds[0]);
    t.columns.forEach((c, i) => { const m = bestMove(t, String(i), 1); if (m) expect(play(t, m)).not.toBeNull(); expect(c.up).toBe(i); });
  });
  it("ranks solved first, then moves and hints, then time", () => {
    const table: Table = { columns: [], stock: [], waste: [], home: [13, 13, 13, 13] };
    const solved = { table, past: [], moves: 100, hints: 0 };
    const half = { ...solved, table: { ...table, home: [13, 13, 13, 12] } };
    expect(cardsHome(half.table)).toBe(51);
    expect(solitaireScore({ ...solved, moves: 900 }, 9e9)).toBeGreaterThan(solitaireScore(half, 0));
    expect(solitaireScore(solved, 60_000)).toBeGreaterThan(solitaireScore({ ...solved, moves: 101 }, 0));
    expect(solitaireScore(solved, 60_000)).toBeGreaterThan(solitaireScore({ ...solved, hints: 1 }, 0));
    expect(solitaireScore(solved, 60_000)).toBeGreaterThan(solitaireScore(solved, 61_000));
  });
});
