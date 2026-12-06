import {
  joinedPlayer, joinRoom, orderedTeams, readScoreboard, requestTeam, roomCodePattern,
  watchPlayerCard, watchRoom, watchRoster, watchTeamRequest
} from "../game-night-host/room.js";

const byId = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const resumeCode = params.get("room")?.toUpperCase();
const inviteCode = params.get("join")?.toUpperCase();
const codeField = byId("join-code");
const nameField = byId("nickname");
const joinButton = byId("join-button");
const joinTeam = byId("join-team");
const requestedTeam = byId("requested-team");
let previewRequest = 0;
let active;

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function status(message, error = false, output = "join-status") {
  const node = byId(output);
  node.textContent = message;
  node.toggleAttribute("data-error", error);
}

function showForm(code) {
  active?.stop.forEach((stop) => stop());
  active = undefined;
  byId("entry-header").hidden = false;
  byId("portal").hidden = false;
  byId("joined-room").hidden = true;
  byId("join-panel").open = true;
  codeField.value = code ?? "";
  previewTeams();
}

function fillTeamChoices(select, scoreboard, selected) {
  const options = [element("option", "No preference · 无偏好")];
  options[0].value = "";
  orderedTeams(scoreboard).forEach(([id, { name }]) => {
    const option = element("option", name);
    option.value = id;
    options.push(option);
  });
  select.replaceChildren(...options);
  select.value = options.some((option) => option.value === selected) ? selected : "";
}

async function previewTeams() {
  const request = ++previewRequest;
  const code = codeField.value.trim().toUpperCase();
  const selected = joinTeam.dataset.room === code ? joinTeam.value : "";
  joinTeam.disabled = true;
  fillTeamChoices(joinTeam, null, "");
  if (!roomCodePattern.test(code)) return;
  try {
    const scoreboard = await readScoreboard(code);
    if (request !== previewRequest) return;
    fillTeamChoices(joinTeam, scoreboard, selected);
    joinTeam.disabled = orderedTeams(scoreboard).length === 0;
    joinTeam.dataset.room = code;
  } catch {
    // Joining reports any connection or room-code problem on submit.
  }
}

function renderScores(session) {
  const { code, scoreboard, uid, roster } = session;
  const assigned = roster[uid]?.teamId;
  byId("joined-title").textContent = scoreboard.title;
  byId("joined-code").textContent = `Room ${code} · 房间 ${code}`;
  const cards = orderedTeams(scoreboard).map(([id, { name, score }]) => {
    const card = element("article", undefined, "score-card");
    card.toggleAttribute("data-own-team", id === assigned);
    card.append(element("h3", name), element("strong", score, "score-value"));
    return card;
  });
  byId("joined-scores").replaceChildren(...cards);
}

function renderRole(session) {
  const round = session.scoreboard.round;
  const card = session.card?.roundId === round?.id ? session.card : null;
  const imposter = card?.role === "imposter";
  const role = imposter ? "Imposter · 内鬼" : "Civilian · 平民";
  const waiting = round ? "Waiting for the next deal · 等待下一轮发牌" : "Waiting for a round · 等待开局";
  byId("player-role").textContent = card ? role : waiting;
  byId("private-card").hidden = !card;
  byId("private-role").textContent = card ? role : "";
  byId("private-word").hidden = !card?.word;
  byId("private-word").textContent = card?.word ?? "";
  byId("private-help").textContent = !card ? "" : imposter
    ? "Blend in and work out the civilians’ word. · 别露馅，试着猜出平民的词语。"
    : "Give a clue without saying the word. Work out who is bluffing. · 给出提示，但别说出词语。找出谁在假装知道。";
}

function renderProfile(session) {
  const { scoreboard, roster, uid, name } = session;
  const teamId = roster[uid]?.teamId;
  const team = scoreboard.teams?.[teamId];
  const teammates = team ? Object.entries(roster)
    .filter(([id, player]) => id !== uid && player.teamId === teamId)
    .map(([, player]) => player.name)
    .sort((a, b) => a.localeCompare(b)) : [];
  byId("player-name").textContent = name;
  byId("player-team").textContent = team?.name ?? "Unassigned · 待分配";
  byId("player-teammates").textContent = teammates.join(" · ") || (team ? "No teammates yet · 暂无队友" : "—");
}

function renderRequest(session) {
  fillTeamChoices(requestedTeam, session.scoreboard, session.pendingTeam ?? session.preference);
  requestedTeam.disabled = session.pendingTeam !== undefined || orderedTeams(session.scoreboard).length === 0;
}

function render(session) {
  if (active !== session || !session.scoreboard) return;
  renderScores(session);
  renderProfile(session);
  renderRole(session);
  renderRequest(session);
  byId("entry-header").hidden = true;
  byId("portal").hidden = true;
  byId("joined-room").hidden = false;
  status("");
}

function openRoom(code, player) {
  active?.stop.forEach((stop) => stop());
  const session = { ...player, code, stop: [], roster: {}, preference: "", card: null };
  active = session;
  const url = new URL(location.href);
  url.search = "";
  url.searchParams.set("room", code);
  history.replaceState(null, "", url);
  status("", false, "player-status");

  const roomError = () => {
    if (active !== session) return;
    showForm(code);
    status("Couldn’t connect to this room. · 无法连接房间。", true);
  };
  const playerError = () => {
    if (active === session) {
      status("Player details are unavailable. Ask your host to publish the updated Firebase rules. · 请主持人发布新版 Firebase 规则。", true, "player-status");
    }
  };
  session.stop.push(
    watchRoom(code, "tv", (value) => {
      if (active !== session) return;
      if (!value) {
        showForm(code);
        status("This room is no longer available. · 房间已关闭。", true);
        return;
      }
      session.scoreboard = value;
      render(session);
    }, roomError),
    watchRoster(code, (value) => {
      session.roster = value;
      if (active === session && session.scoreboard) {
        renderProfile(session);
        renderScores(session);
      }
    }, playerError),
    watchTeamRequest(code, player.uid, (value) => {
      session.preference = value ?? "";
      if (active === session && session.scoreboard) renderRequest(session);
    }, playerError),
    watchPlayerCard(code, player.uid, (value) => {
      session.card = value;
      if (active === session && session.scoreboard) renderRole(session);
    }, playerError)
  );
  return session;
}

async function savePreference(session, teamId) {
  session.pendingTeam = teamId;
  if (session.scoreboard) renderRequest(session);
  try {
    await requestTeam(session.code, teamId);
    if (active === session) status("Team request saved. · 已保存队伍申请。", false, "player-status");
  } catch {
    if (active === session) status("Couldn’t save your team request. Check the available teams or ask your host. · 无法保存队伍申请。", true, "player-status");
  } finally {
    delete session.pendingTeam;
    if (active === session && session.scoreboard) renderRequest(session);
  }
}

codeField.addEventListener("input", previewTeams);
requestedTeam.addEventListener("change", () => {
  if (active) savePreference(active, requestedTeam.value);
});

byId("join-room").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (joinButton.disabled) return;
  const code = codeField.value.trim().toUpperCase();
  if (!roomCodePattern.test(code)) {
    status("Enter the eight-character code from your host. · 请输入八位房间码。", true);
    return;
  }
  const preferred = joinTeam.value;
  joinButton.disabled = true;
  status("Joining… · 正在加入…");
  try {
    const player = await joinRoom(code, nameField.value);
    const session = openRoom(code, player);
    if (preferred) await savePreference(session, preferred);
  } catch (error) {
    const denied = ["permission_denied", "permission-denied"].includes(String(error?.code ?? "").toLowerCase());
    status(denied ? "Couldn’t join. Ask your host to check the Firebase rules." : error.message, true);
  } finally {
    joinButton.disabled = false;
  }
});

async function start() {
  if (resumeCode || inviteCode) showForm(resumeCode || inviteCode);
  if (resumeCode && roomCodePattern.test(resumeCode)) {
    status("Rejoining… · 正在重新加入…");
    try {
      const player = await joinedPlayer(resumeCode);
      if (player) openRoom(resumeCode, player);
      else status("");
    } catch {
      status("Enter your nickname to rejoin. · 请输入昵称重新加入。");
    }
  }
  joinButton.disabled = false;
}

start();
