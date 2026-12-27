import type { Group } from "../../../shared/ranking";
import { cleanCode } from "../../../shared/ranking";
import { SITE_URL } from "../config/app";
import { checkBadges } from "./badges";
import { call } from "./ranking";
import { go, goNext, remember, store } from "./store";

const keep = (groups: Group[]) => {
  remember("groups", groups);
  if (!groups.some((g) => g.id === store.group)) remember("group", null);
  checkBadges([]);
};

export async function loadGroups() {
  if (store.ranking.status !== "on" || !store.api) return;
  try {
    keep((await call<{ groups: Group[] }>("GET", "/groups")).groups);
  } catch { /* the saved list is fine */ }
}
export async function makeGroup(name: string) {
  const { id, groups } = await call<{ id: number; groups: Group[] }>("POST", "/groups", { name });
  keep(groups);
  remember("group", id);
}
export async function joinGroup(code: string) {
  const { id, groups } = await call<{ id: number; groups: Group[] }>("POST", "/groups/join", { code });
  remember("invite", null);
  keep(groups);
  remember("group", id);
}
/** Without a player: leave the group yourself. */
export async function leaveGroup(group: number, player?: number) {
  const me = store.ranking.status === "on" ? store.ranking.id : 0;
  keep((await call<{ groups: Group[] }>("DELETE", `/groups/${group}/members/${player ?? me}`)).groups);
}
export const lookUp = (code: string) => call<{ name: string; members: number }>("GET", `/invite?code=${encodeURIComponent(cleanCode(code))}`);
export const inviteLink = (group: Group) => `${SITE_URL}join.html?c=${group.code}`;

/** Someone opened an invite link. */
export function openInvite(code: string) {
  remember("invite", cleanCode(code));
  const { name } = store.route;
  if (name === "groups") return;
  (name === "home" ? go : goNext)({ name: "groups" });
}
