import {
  joinedPlayer, joinRoom, orderedTeams, readScoreboard, requestTeam, roomCodePattern,
  savePlayerData, watchPlayerCard, watchRoom, watchRoomDetail, watchRoster, watchTeamRequest
} from "../game-night-host/room.js";
import { createPlayerGames } from "./player-games.js";
import { emojis, playerBubble, preparePhoto } from "../games/profile.js";
import { showTimer } from "../games/game-view.js";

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
const renderGames = createPlayerGames((message) => status(message, true, "player-status"));
const avatarEmoji = byId("avatar-emoji");
const bubbleColour = byId("bubble-colour");
const avatarPhoto = byId("avatar-photo");
for (const emoji of emojis) {
  const option = element("option", emoji);
  option.value = emoji;
  avatarEmoji.append(option);
}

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
  const gameCard = session.gameCard?.id === round?.id ? session.gameCard : null;
  const mysteryCard = session.mysteryCard?.id === session.scoreboard.mystery?.id
    && session.scoreboard.mystery?.stage !== "revealed" ? session.mysteryCard : null;
  const waiting = round ? "Waiting for the next game · 等待下一局" : "Waiting for a game · 等待开局";
  byId("player-role").textContent = [mysteryCard?.role, gameCard?.role ?? (card ? role : undefined)].filter(Boolean).join(" · ") || waiting;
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
    .sort(([, a], [, b]) => a.name.localeCompare(b.name)) : [];
  byId("player-name").textContent = name;
  byId("profile-preview").replaceChildren(playerBubble(name, session.profiles?.[uid]));
  const teammatesNode = byId("player-teammates");
  if (teammates.length) {
    teammatesNode.replaceChildren(...teammates.map(([id, { name }]) => playerBubble(name, session.profiles?.[id])));
  } else {
    teammatesNode.textContent = team ? "No teammates yet · 暂无队友" : "—";
  }
  byId("player-team").textContent = team?.name ?? "Unassigned · 待分配";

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
  renderGames(session);
  byId("entry-header").hidden = true;
  byId("portal").hidden = true;
  byId("joined-room").hidden = false;
  status("");
}

function openRoom(code, player) {
  active?.stop.forEach((stop) => stop());
  const session = { ...player, code, stop: [], roster: {}, preference: "", card: null, profiles: {} };
  active = session;
  avatarPhoto.value = "";
  avatarEmoji.value = emojis[0];
  bubbleColour.value = "#f2dce3";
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
    }, playerError),
    watchRoomDetail(code, "profiles", (value) => {
      if (active !== session) return;
      session.profiles = value ?? {};
      if (!session.profileReady) {
        session.profileReady = true;
        const saved = session.profiles[player.uid];
        avatarEmoji.value = saved?.emoji ?? emojis[0];
        bubbleColour.value = saved?.colour ?? "#f2dce3";
      }
      if (session.scoreboard) renderProfile(session);
    }, playerError),
    ...Object.entries({ gameCard: "gameCards", mysteryCard: "mysteryCards", action: "inbox", ballot: "ballots" }).map(([key, path]) =>
      watchRoomDetail(code, `${path}/${player.uid}`, (value) => {
        if (active !== session) return;
        session[key] = value;
        if (session.scoreboard) {
          renderRole(session);
          renderGames(session);
        }
      }, playerError))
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

byId("edit-profile").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!active) return;
  const session = active;
  const save = byId("save-profile");
  const profile = { emoji: avatarEmoji.value, colour: bubbleColour.value };
  const file = avatarPhoto.files[0];
  if (!file && session.profiles[session.uid]?.emoji === profile.emoji && session.profiles[session.uid]?.photo) {
    profile.photo = session.profiles[session.uid].photo;
  }
  save.disabled = true;
  try {
    if (file) profile.photo = await preparePhoto(file);
    await savePlayerData(session.code, "profiles", profile);
    if (active === session) {
      avatarPhoto.value = "";
      status("Player bubble saved. · 已保存。", false, "player-status");
    }
  } catch (error) {
    if (active === session) status(error.message || "Couldn’t save your profile.", true, "player-status");
  } finally {
    save.disabled = false;
  }
});

const useEmoji = element("button", "Use emoji · 使用表情", "secondary");
useEmoji.type = "button";
useEmoji.addEventListener("click", async () => {
  if (!active) return;
  const session = active;
  useEmoji.disabled = true;
  try {
    await savePlayerData(session.code, "profiles", { emoji: avatarEmoji.value, colour: bubbleColour.value });
    if (active === session) {
      avatarPhoto.value = "";
      status("Emoji saved. · 已保存表情。", false, "player-status");
    }
  } catch (error) {
    if (active === session) status(error.message || "Couldn’t save your emoji.", true, "player-status");
  } finally {
    useEmoji.disabled = false;
  }
});
byId("edit-profile").append(useEmoji);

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

setInterval(showTimer, 250);
start();
