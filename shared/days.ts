/** Calendar days as "YYYY-MM-DD". All math runs in UTC, so daylight saving never shifts a day. */
export type Day = string;

const pad = (n: number, size = 2) => String(n).padStart(size, "0");

export const localDay = (now: Date): Day =>
  `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

const toNumber = (day: Day): number => {
  const [y, m, d] = day.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

export const daysBetween = (from: Day, to: Day): number => toNumber(to) - toNumber(from);

export const addDays = (day: Day, amount: number): Day =>
  new Date((toNumber(day) + amount) * 86_400_000).toISOString().slice(0, 10);

/** First day of the app. Never change this: every puzzle index is counted from here. */
export const FIRST_DAY: Day = "2026-12-27";

/** Fixed index into a list of puzzles: same day, same puzzle. Wraps around at the end of the list. */
export const dayIndex = (day: Day, length: number): number =>
  ((daysBetween(FIRST_DAY, day) % length) + length) % length;

export const msToMidnight = (now: Date): number =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
