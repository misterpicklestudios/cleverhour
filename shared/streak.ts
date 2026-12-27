import { addDays, daysBetween, type Day } from "./days";

/**
 * Number of played days in the current streak.
 * One missed day is forgiven in any stretch of 7 days. Today only counts once it is played,
 * but an unplayed today never breaks the streak.
 */
export function streak(played: ReadonlySet<Day>, today: Day): number {
  let count = 0;
  let forgiven: Day | null = null;
  let day = played.has(today) ? today : addDays(today, -1);
  for (;;) {
    if (played.has(day)) count++;
    else if (forgiven === null || daysBetween(day, forgiven) >= 7) forgiven = day;
    else return count;
    day = addDays(day, -1);
  }
}
