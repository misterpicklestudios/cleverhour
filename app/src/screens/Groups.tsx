import { useEffect, useState } from "preact/hooks";
import { GROUP_NAME_MAX, showCode, type Group } from "../../../shared/ranking";
import { inviteLink, joinGroup, leaveGroup, loadGroups, lookUp, makeGroup } from "../core/groups";
import { messageOf } from "../core/ranking";
import { share } from "../core/share";
import { go, goNext, remember, store } from "../core/store";
import { t } from "../i18n/en";
import { Icon } from "../ui/Icon";
import { Page } from "../ui/Page";
import { OneField } from "../ui/OneField";

const g = t.groups;
const toBoard = () => goNext({ name: "ranking", board: "group" });

export function Groups() {
  const { groups, ranking, invite, api } = store;
  const on = ranking.status === "on";
  const [adding, setAdding] = useState<"make" | "join" | null>(null);
  useEffect(() => void loadGroups(), []);
  return (
    <Page title={g.title} kind="groups" onTop>
      {invite && api && <Invite code={invite} on={on} />}
      {!api ? <p>{t.ranking.noServer}</p> : !on ? (
        !invite && <><p>{g.text}</p><button class="big" onClick={() => go({ name: "account" })}>{t.account.joinTitle}</button></>
      ) : (
        <>
          {!groups.length && <p>{g.text}</p>}
          {groups.map((group) => <Card key={group.id} group={group} />)}
          {adding === "make" && <OneField label={g.name} button={g.make} max={GROUP_NAME_MAX} onSave={async (name) => { await makeGroup(name); setAdding(null); }} />}
          {adding === "join" && <OneField label={g.code} button={g.join} max={12} onSave={async (code) => { await joinGroup(code); toBoard(); }} />}
          {adding !== "make" && <button class="big" onClick={() => setAdding("make")}>{g.makeNew}</button>}
          {adding !== "join" && <button class="quiet" onClick={() => setAdding("join")}>{g.haveCode}</button>}
        </>
      )}
    </Page>
  );
}

function Invite({ code, on }: { code: string; on: boolean }) {
  const [group, setGroup] = useState<{ name: string; members: number } | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    setGroup(null);
    lookUp(code).then(setGroup, (error) => setProblem(messageOf(error)));
  }, [code]);
  const accept = () => {
    if (!on) return go({ name: "account" });
    joinGroup(code).then(toBoard, (error) => setProblem(messageOf(error)));
  };
  return (
    <section class="invite-card">
      {group && <><p>{g.invited}</p><h2>{group.name}</h2><p>{g.members(group.members)}</p></>}
      {problem && <p class="problem" role="alert">{problem}</p>}
      {group && <button class="big" onClick={accept}>{on ? g.accept : g.acceptNew}</button>}
      <button class="quiet" onClick={() => remember("invite", null)}>{t.savePrompt.later}</button>
    </section>
  );
}

function Card({ group }: { group: Group }) {
  const [sure, setSure] = useState(false);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState("");
  return (
    <section class="group-card">
      <button class="name" onClick={() => { remember("group", group.id); toBoard(); }}>
        <span><b>{group.name}</b><small>{g.members(group.members)}</small></span><span class="flip"><Icon name="back" /></span>
      </button>
      <button class="big" onClick={async () => setCopied((await share(g.message(group.name, inviteLink(group)))) === "copied")}><Icon name="share" size={20} />{copied ? t.share.copied : g.invite}</button>
      <p class="small">{g.codeIs} <b>{showCode(group.code)}</b></p>
      {problem && <p class="problem" role="alert">{problem}</p>}
      <button class="quiet" onClick={() => (sure ? leaveGroup(group.id).catch((error) => setProblem(messageOf(error))) : setSure(true))}>{sure ? g.leaveSure : g.leave}</button>
    </section>
  );
}
