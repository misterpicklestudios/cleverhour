import type { Day } from "../../shared/days";
import type { RankedGame } from "../../shared/games";
import { weekStart, type Board, type BoardRow, type Mode, type Range, type Standing } from "../../shared/ranking";

export const TOP = 100;
const AROUND = 3;

type Line = Omit<BoardRow, "name">;
const cache = new Map<string, { until: number; rows: Line[] }>();
export const clearCache = () => cache.clear();

/** Everybody on this board, best first. */
async function lines(db: D1Database, mode: Mode, game: RankedGame | "all", range: Range, today: Day, group: number | null): Promise<Line[]> {
  const from = range === "today" ? today : range === "week" ? weekStart(today) : "";
  if (mode === "infinite") return bestRuns(db, game as RankedGame, from, today, group);
  const { results } = await db
    .prepare(
      `SELECT r.player_id AS id, r.game, SUM(r.points) AS points, MAX(r.score) AS score
       FROM results r JOIN players p ON p.id = r.player_id AND p.hidden = 0
       WHERE r.day >= ?1 AND r.day <= ?2 AND (?3 = 'all' OR r.game = ?3)
         AND (?4 IS NULL OR r.player_id IN (SELECT player_id FROM members WHERE group_id = ?4))
       GROUP BY r.player_id, r.game`,
    )
    .bind(from, today, game, group)
    .all<{ id: number; game: RankedGame; points: number; score: number }>();

  const exact = game !== "all" && range === "today";
  const players = new Map<number, Line>();
  for (const r of results) {
    const line = players.get(r.id) ?? { rank: 0, id: r.id, points: 0, score: exact ? r.score : null, parts: {} };
    line.points += r.points;
    if (game === "all") line.parts[r.game] = r.points;
    players.set(r.id, line);
  }
  // One game on one day: the exact score decides, because two players can have equal points.
  const value = (l: Line) => (exact ? l.score! : l.points);
  const rows = [...players.values()].sort((a, b) => value(b) - value(a) || a.id - b.id);
  rows.forEach((row, i) => (row.rank = i && value(rows[i - 1]) === value(row) ? rows[i - 1].rank : i + 1));
  return rows;
}

/** Best single run of every player in this period. SQLite takes `rounds` from the row with the highest points. */
async function bestRuns(db: D1Database, game: RankedGame, from: string, to: Day, group: number | null): Promise<Line[]> {
  const { results } = await db
    .prepare(
      `SELECT r.player_id AS id, MAX(r.points) AS points, r.rounds AS score, r.received_at AS at
       FROM runs r JOIN players p ON p.id = r.player_id AND p.hidden = 0
       WHERE r.game = ?1 AND r.day >= ?2 AND r.day <= ?3
         AND (?4 IS NULL OR r.player_id IN (SELECT player_id FROM members WHERE group_id = ?4))
       GROUP BY r.player_id ORDER BY points DESC, at`,
    )
    .bind(game, from, to, group)
    .all<{ id: number; points: number; score: number }>();
  const rows: Line[] = results.map(({ id, points, score }) => ({ rank: 0, id, points, score, parts: {} }));
  rows.forEach((row, i) => (row.rank = i && rows[i - 1].points === row.points ? rows[i - 1].rank : i + 1));
  return rows;
}

export async function board(db: D1Database, mode: Mode, game: RankedGame | "all", range: Range, today: Day, me: number | null, now: number, group: number | null = null): Promise<Board> {
  const key = `${mode}/${game}/${range}/${today}/${group ?? ""}`;
  let hit = cache.get(key);
  if (!hit || hit.until < now) {
    hit = { until: now + (range === "all" ? 60_000 : 10_000), rows: await lines(db, mode, game, range, today, group) };
    if (cache.size > 200) cache.clear();
    cache.set(key, hit);
  }
  const { rows } = hit;
  const mine = me === null ? -1 : rows.findIndex((r) => r.id === me);
  const top = rows.slice(0, TOP);
  const near = mine >= TOP ? rows.slice(Math.max(TOP, mine - AROUND), mine + AROUND + 1) : [];
  const ids = [...new Set([...top, ...near].map((r) => r.id))];
  const names = new Map<number, string>();
  for (let i = 0; i < ids.length; i += 90) {
    const part = ids.slice(i, i + 90);
    const { results } = await db.prepare(`SELECT id, name FROM players WHERE id IN (${part.map(() => "?").join(",")})`).bind(...part).all<{ id: number; name: string }>();
    results.forEach((p) => names.set(p.id, p.name));
  }
  const show = (r: Line): BoardRow => ({ ...r, name: names.get(r.id) ?? "Player" });
  let waiting: string[] | undefined;
  if (group !== null) {
    const played = new Set(rows.map((r) => r.id));
    const { results } = await db.prepare(`SELECT p.id, p.name FROM members m JOIN players p ON p.id = m.player_id WHERE m.group_id = ? ORDER BY m.joined_at`).bind(group).all<{ id: number; name: string }>();
    waiting = results.filter((p) => !played.has(p.id)).map((p) => p.name);
  }
  return { waiting, rows: top.map(show), around: near.map(show), me: mine >= 0 ? show(rows[mine]) : null, players: rows.length };
}

/** Where one player stands in each game of a day. */
export async function standings(db: D1Database, day: Day, me: number): Promise<Record<string, Standing>> {
  const { results } = await db
    .prepare(
      `SELECT m.game, COUNT(*) AS players, SUM(r.score > m.score) + 1 AS rank
       FROM results m JOIN results r ON r.day = m.day AND r.game = m.game
       JOIN players p ON p.id = r.player_id AND (p.hidden = 0 OR p.id = m.player_id)
       WHERE m.player_id = ? AND m.day = ? GROUP BY m.game`,
    )
    .bind(me, day)
    .all<Standing & { game: string }>();
  return Object.fromEntries(results.map(({ game, rank, players }) => [game, { rank, players }]));
}
