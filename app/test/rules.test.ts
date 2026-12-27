import { describe, expect, it } from "vitest";
import { addDays, dayIndex, daysBetween, FIRST_DAY, localDay, msToMidnight } from "../../shared/days";
import { fiveScore, isAllowed, isOver, letterMarks, markGuess, wordFor } from "../../shared/five";
import solutions from "../../shared/data/five-solutions.json";
import { streak } from "../../shared/streak";

const short = (guess: string, answer: string) => markGuess(guess, answer).map((m) => m[0]).join("");

describe("days", () => {
  it("handles leap days and the turn of the year", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2028-02-29", 1)).toBe("2028-03-01");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2028-01-01", "2029-01-01")).toBe(366);
  });
  it("is not moved by daylight saving in Brussels", () => {
    expect(process.env.TZ).toBe("Europe/Brussels");
    expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
    expect(localDay(new Date(2027, 2, 28, 23, 59))).toBe("2027-03-28");
    expect(localDay(new Date(2027, 9, 31, 0, 0))).toBe("2027-10-31");
    expect(msToMidnight(new Date(2027, 2, 28, 0, 0))).toBe(23 * 3_600_000);
    expect(msToMidnight(new Date(2027, 9, 31, 0, 0))).toBe(25 * 3_600_000);
  });
  it("wraps the puzzle index, also before the first day", () => {
    expect(dayIndex(FIRST_DAY, 10)).toBe(0);
    expect(dayIndex(addDays(FIRST_DAY, 10), 10)).toBe(0);
    expect(dayIndex(addDays(FIRST_DAY, -1), 10)).toBe(9);
  });
});

describe("Five", () => {
  it("marks hits, near misses and misses", () => {
    expect(short("toast", "toast")).toBe("hhhhh");
    expect(short("stair", "toast")).toBe("nnhmm");
    expect(short("coast", "toast")).toBe("mhhhh");
  });
  it("handles double letters", () => {
    expect(short("allay", "label")).toBe("nnnmm");
    expect(short("eerie", "there")).toBe("nmnmh");
    expect(short("speed", "abide")).toBe("mmnmn");
    expect(short("geese", "elder")).toBe("mnnmm");
    expect(short("llama", "hello")).toBe("nnmmm");
  });
  it("keeps the best mark per key", () => {
    expect(letterMarks(["stair", "coast"], "toast")).toMatchObject({ s: "hit", t: "hit", a: "hit", o: "hit", c: "miss", i: "miss" });
    expect(letterMarks(["coast", "stair"], "toast").s).toBe("hit");
  });
  it("scores and ends a game", () => {
    expect(fiveScore(["toast"], "toast")).toBe(6);
    expect(fiveScore(["stair", "coast", "roast", "boast", "beast", "toast"], "toast")).toBe(1);
    const lost = Array(6).fill("stair");
    expect(fiveScore(lost, "toast")).toBe(0);
    expect(isOver(lost, "toast")).toBe(true);
    expect(isOver(lost.slice(1), "toast")).toBe(false);
  });
  it("accepts British spelling as a guess, not nonsense", () => {
    for (const word of ["fibre", "metre", "litre", "fiber"]) expect(isAllowed(word)).toBe(true);
    expect(isAllowed("zzzzz")).toBe(false);
  });
  it("has a year of unique answers that can all be guessed", () => {
    expect(new Set(solutions).size).toBe(solutions.length);
    expect(solutions.length).toBeGreaterThan(365);
    expect(solutions.filter((w) => !isAllowed(w))).toEqual([]);
    expect(wordFor(FIRST_DAY)).toBe(solutions[0]);
  });
});

describe("streak", () => {
  const today = "2027-03-10";
  const played = (...ago: number[]) => new Set(ago.map((n) => addDays(today, -n)));
  it("counts played days", () => {
    expect(streak(played(), today)).toBe(0);
    expect(streak(played(0), today)).toBe(1);
    expect(streak(played(0, 1, 2), today)).toBe(3);
  });
  it("does not break on an unplayed today", () => expect(streak(played(1, 2), today)).toBe(2));
  it("forgives one missed day", () => expect(streak(played(0, 2, 3), today)).toBe(3));
  it("breaks on two missed days in a row", () => expect(streak(played(0, 3, 4), today)).toBe(1));
  it("breaks on a second miss within 7 days", () => expect(streak(played(0, 2, 3, 5, 6), today)).toBe(3));
  it("forgives again after 7 days", () => expect(streak(played(0, 2, 3, 4, 5, 6, 7, 9), today)).toBe(8));
});
