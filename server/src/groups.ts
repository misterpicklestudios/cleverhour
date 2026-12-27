import { CODE_LETTERS, type Group } from "../../shared/ranking";

export const newGroupCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => CODE_LETTERS[b % 32]).join("");

export async function groupsOf(db: D1Database, player: number): Promise<Group[]> {
  const { results } = await db
    .prepare(
      `SELECT g.id, g.name, g.code, g.owner_id = ?1 AS owner, (SELECT COUNT(*) FROM members x WHERE x.group_id = g.id) AS members
       FROM members m JOIN friend_groups g ON g.id = m.group_id WHERE m.player_id = ?1 ORDER BY m.joined_at`,
    )
    .bind(player)
    .all<Omit<Group, "owner"> & { owner: number }>();
  return results.map((g) => ({ ...g, owner: !!g.owner }));
}

export const isMember = async (db: D1Database, group: number, player: number) =>
  !!(await db.prepare(`SELECT 1 FROM members WHERE group_id = ? AND player_id = ?`).bind(group, player).first());

/** Takes a player out of one group, or out of all. The oldest member takes over; an empty group disappears. */
export const leave = (db: D1Database, player: number, group: number | null) => [
  db.prepare(`DELETE FROM members WHERE player_id = ?1 AND (?2 IS NULL OR group_id = ?2)`).bind(player, group),
  db.prepare(
    `UPDATE friend_groups SET owner_id = (SELECT player_id FROM members m WHERE m.group_id = friend_groups.id ORDER BY joined_at, player_id LIMIT 1)
     WHERE owner_id = ?1 AND (?2 IS NULL OR id = ?2) AND EXISTS (SELECT 1 FROM members m WHERE m.group_id = friend_groups.id)`,
  ).bind(player, group),
  db.prepare(`DELETE FROM friend_groups WHERE owner_id = ?1 AND NOT EXISTS (SELECT 1 FROM members m WHERE m.group_id = friend_groups.id)`).bind(player),
];
