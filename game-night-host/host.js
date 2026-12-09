import {
  changeRoom, connect, createRoom, endRoom, guestName, transferPlayer, latestEntries, orderedTeams, recordPoints,
  roomCodePattern, undoPoints, watchConnection, watchGuests, watchRoom, watchRoomDetail
} from "./room.js";
import { canProcess, controlGame, currentActions, processActions } from "../games/online-games.js";
import { playerBubble } from "../games/profile.js";
import { renderPublicGame, renderPublicMystery, setProfiles, showTimer } from "../games/game-view.js";
import { createGameControls } from "./host-games.js";
import { renderTV } from "../games/tv-view.js";
import { deliverLetters, letterRules, pendingLetters, saveLetterRules } from "../games/letters.js";
import { mysteryName } from "../games/mystery.js";
import { clueCounts, deleteGroup, findGroup, parseGroup, saveGroup, savedGroups } from "./groups.js";

const byId = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const view = params.has("tv") ? "tv" : "host";
let roomCode = params.get(view === "tv" ? "tv" : "room")?.toUpperCase();
let room;
let online = false;
let busy = false;
let stopGuests;
let stopRoom;
let roomSeen = false;
let sessionId;
let guests = null;
let assigning = false;
let workingActions = false;
let attemptedAction;
let timedOutRound;
let previousTeams;
let previousPublicGame;
let previousPublicMystery;
let dragging;
let previousTV;
let tvProfilesWatch;
let tvProfiles = {};
let lastScoreboard;
let workingLetters = false;
let syncingPeople = false;
let lettersKey;
const lastRoomKey = "game-night-host:last-room";

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, label, action) {
  const node = element("button", text, "secondary");
  node.type = "button";
  if (label) node.setAttribute("aria-label", label);
  node.addEventListener("click", () => perform(action));
  return node;
}

function status(text, error = false) {
  byId("status").textContent = text;
  byId("status").toggleAttribute("data-error", error);
}

function errorMessage(error) {
  const code = String(error?.code ?? error?.message ?? "").toLowerCase();
  if (code === "permission_denied" || code === "permission-denied") {
    return "Firebase denied access. Check the published dashboard rules and use the browser that created the room.";
  }
  return error.message || "The change couldn’t be saved.";
}

async function perform(action) {
  if (busy) return;
  if (!online) {
    status("Waiting for Firebase to reconnect. · 正在重新连接…", true);
    return;
  }
  busy = true;
  status("Saving… · 正在保存…");
  try {
    await action();
    status(roomSeen || roomCode ? (online ? "Saved · 已保存" : "Reconnecting… · 正在重新连接…") : "");
  } catch (error) {
    status(errorMessage(error), true);
  } finally {
    busy = false;
  }
}

function rememberRoom(code) {
  try { localStorage.setItem(lastRoomKey, code); } catch { /* The current room URL still works. */ }
}

function savedRoom() {
  try { return localStorage.getItem(lastRoomKey); } catch { return null; }
}

function linkFor(param, code) {
  const url = new URL(location.href);
  url.search = "";
  url.searchParams.set(param, code);
  return url;
}

function duplicateTeam(teams, name, except) {
  const match = name.toLocaleLowerCase();
  return Object.entries(teams ?? {}).some(([id, team]) => id !== except && team.name.toLocaleLowerCase() === match);
}

function teamOptions(select, teams, selected = select.value) {
  select.replaceChildren(...teams.map(([id, team]) => {
    const option = element("option", team.name);
    option.value = id;
    return option;
  }));
  if (teams.some(([id]) => id === selected)) select.value = selected;
}

function score(teamId, amount, reason = "") {
  const entry = { id: crypto.randomUUID(), teamId, amount, reason };
  return changeRoom(roomCode, (current) => recordPoints(current, entry));
}

function renderLeaderboard(scoreboard) {
  byId("room-name").textContent = scoreboard.title;
  const mystery = scoreboard.mode === "mystery" || Boolean(scoreboard.mystery);
  const lobby = !scoreboard.mystery && !scoreboard.round;
  byId("join-banner").hidden = !lobby;
  byId("lobby-status").textContent = mystery ? "Mystery lobby · 推理大厅" : "Game Night lobby · 游戏大厅";
  const codeTarget = byId("room-code");
  if (codeTarget.dataset.code !== roomCode) {
    codeTarget.dataset.code = roomCode;
    codeTarget.replaceChildren(element("span", roomCode, "visually-hidden"), ...[...roomCode].map((character) => {
      const tile = element("span", character, "code-tile");
      tile.setAttribute("aria-hidden", "true");
      return tile;
    }));
  }
  byId("room-phase").textContent = scoreboard.mystery?.stage === "briefing" ? "Mystery briefing · 故事与身份"
    : mystery ? "Mystery Night · 推理之夜" : "Regular Game Night · 普通游戏夜";
  document.body.dataset.phase = scoreboard.mystery?.stage ?? (lobby ? "lobby" : "playing");
  const teams = orderedTeams(scoreboard);
  const focused = document.activeElement?.dataset.shortcut;
  const cards = teams.map(([id, team]) => {
    const node = element("article", undefined, "score-card");
    node.append(element("h3", team.name), element("strong", team.score, "score-value"));
    if (view === "host") {
      const row = element("div", undefined, "score-actions");
      const minus = button("−1", `Deduct 1 point from ${team.name}`, () => score(id, -1));
      minus.dataset.shortcut = `${id}-minus`;
      const plus = button("+1", `Give 1 point to ${team.name}`, () => score(id, 1));
      plus.dataset.shortcut = `${id}-plus`;
      row.append(minus, plus);
      node.append(row);
    }
    return node;
  });
  byId("scores").replaceChildren(...(cards.length ? cards : [element("p", "No teams yet. · 暂无队伍。")]));
  if (focused) byId("scores").querySelector(`[data-shortcut="${focused}"]`)?.focus();
}

function commit(transform) {
  return perform(() => changeRoom(roomCode, transform));
}

const renderGameControls = createGameControls({ commit, getRoom: () => room });

function movePlayer(uid, teamId) {
  commit((current) => {
    const player = current.roster?.[uid];
    if (!player || !current.scoreboard.teams?.[teamId]) return "That team or player is unavailable.";
    player.teamId = teamId;
    if (current.teamRequests?.[uid] === teamId) delete current.teamRequests[uid];
  });
}

function makeDraggable(bubble, uid, container) {
  let start;
  let preview;
  let target;

  function clear() {
    target?.classList.remove("drop-ready");
    target = undefined;
    preview?.remove();
    preview = undefined;
    const moved = dragging === uid;
    if (moved) dragging = undefined;
    start = undefined;
    if (moved && room) render(room);
  }

  bubble.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || dragging) return;
    start = { x: event.clientX, y: event.clientY };
    bubble.setPointerCapture(event.pointerId);
  });
  bubble.addEventListener("pointermove", (event) => {
    if (!start || (!preview && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6)) return;
    if (!preview) {
      dragging = uid;
      preview = bubble.cloneNode(true);
      preview.classList.add("drag-preview");
      preview.setAttribute("aria-hidden", "true");
      document.body.append(preview);
    }
    const column = document.elementFromPoint(event.clientX, event.clientY)?.closest(".team-column");
    const next = column && container.contains(column) ? column : undefined;
    if (target !== next) {
      target?.classList.remove("drop-ready");
      target = next;
      target?.classList.add("drop-ready");
    }
    preview.style.left = `${event.clientX + 10}px`;
    preview.style.top = `${event.clientY + 10}px`;
  });
  bubble.addEventListener("pointerup", () => {
    const id = target?.dataset.teamId;
    clear();
    if (id && room?.roster?.[uid]?.teamId !== id) movePlayer(uid, id);
  });
  bubble.addEventListener("pointercancel", clear);
  bubble.addEventListener("lostpointercapture", clear);
}

function renderTeams(teams, players, entries) {
  const signature = JSON.stringify([teams.map(([id, { name }]) => [id, name]), players, room.profiles,
    room.teamRequests, entries.map(([, entry]) => entry.teamId), room.scoreboard.round?.id]);
  if (previousTeams === signature) return;
  if (dragging) return;
  previousTeams = signature;
  const container = byId("teams");
  const focused = document.activeElement?.dataset.movePlayer;
  const columns = teams.map(([id, team]) => {
    const column = element("section", undefined, "team-column");
    const members = players.filter(([, player]) => player.teamId === id);
    const header = element("div", undefined, "team-heading");
    header.append(element("h3", team.name), element("span", members.length, "team-count"));
    column.append(header);
    column.dataset.teamId = id;
    const roster = element("div", undefined, "bubble-list");
    if (!members.length) roster.append(element("p", "No players yet · 暂无玩家", "muted"));
    for (const [uid, player] of members) {
      const row = element("div", undefined, "bubble-row");
      const bubble = playerBubble(player.name, room.profiles?.[uid]);
      bubble.classList.add("draggable-bubble");
      makeDraggable(bubble, uid, container);
      const move = element("select");
      move.setAttribute("aria-label", `Move ${player.name} to a team`);
      move.dataset.movePlayer = uid;
      teamOptions(move, teams, id);
      move.addEventListener("change", () => {
        movePlayer(uid, move.value);
        move.value = id;
      });
      row.append(bubble, move);
      const real = player.username ? room.scoreboard.guestList?.[player.username] : "";
      if (real && real.toLowerCase() !== player.name.toLowerCase()) row.append(element("small", real, "muted"));
      const requested = room.teamRequests?.[uid];
      if (requested && requested !== id && room.scoreboard.teams[requested]) {
        row.append(element("small", `Requested ${room.scoreboard.teams[requested].name} · 申请此队`, "muted"));
      }
      if (player.online) {
        const isCohost = Boolean(room.cohosts?.[uid]);
        const cohost = button(isCohost ? "Co-host ✓" : "Co-host", `${isCohost ? "Remove" : "Make"} ${player.name} ${isCohost ? "as" : "a"} co-host`,
          () => changeRoom(roomCode, (current) => {
            current.cohosts ??= {};
            if (current.cohosts[uid]) delete current.cohosts[uid];
            else current.cohosts[uid] = "player";
          }));
        cohost.classList.add("cohost-toggle");
        cohost.toggleAttribute("data-on", isCohost);
        row.append(cohost);
      }
      if (!player.online) {
        row.append(button("Remove", `Remove ${player.name}`, () => changeRoom(roomCode, (current) => {
          if (current.roster?.[uid]?.online) return "Only in-person players can be removed here.";
          delete current.roster[uid];
        })));
      }
      roster.append(row);
    }
    column.append(roster);
    const settings = element("details", undefined, "team-settings");
    settings.append(element("summary", "Team settings · 队伍设置"));
    const name = element("input");
    name.value = team.name;
    name.maxLength = 32;
    name.setAttribute("aria-label", `Name for ${team.name}`);
    const save = button("Rename · 改名", `Rename ${team.name}`, () => changeRoom(roomCode, (current) => {
      const submitted = name.value.trim();
      if (!submitted || !current.scoreboard.teams?.[id]) return "Enter an existing team’s new name.";
      if (duplicateTeam(current.scoreboard.teams, submitted, id)) return "That team name is already in use.";
      current.scoreboard.teams[id].name = submitted;
    }));
    const remove = button("Remove · 移除", `Remove ${team.name}`, () => changeRoom(roomCode, (current) => {
      const inUse = Object.values(current.roster ?? {}).some((player) => player.teamId === id)
        || Object.values(current.history ?? {}).some((entry) => entry.teamId === id);
      if (current.scoreboard.round || inUse) return "Finish the round and move any players or points before removing this team.";
      delete current.scoreboard.teams[id];
      for (const [playerId, request] of Object.entries(current.teamRequests ?? {})) {
        if (request === id) delete current.teamRequests[playerId];
      }
    }));
    remove.disabled = Boolean(room.scoreboard.round) || members.length > 0 || entries.some(([, entry]) => entry.teamId === id);
    settings.append(name, save, remove);
    column.append(settings);
    return column;
  });
  container.replaceChildren(...columns);
  if (focused) [...container.querySelectorAll("select")].find((control) => control.dataset.movePlayer === focused)?.focus();
}

// A guest whose real name is already playing on another phone waits for the host to approve the move.
function claimFor(uid, guest, roster) {
  if (!guest?.username || roster?.[uid]) return null;
  const holder = Object.entries(roster ?? {}).find(([id, player]) => id !== uid && player.username === guest.username);
  return holder ? holder[0] : null;
}

function guestChanges(current) {
  const replaced = current.replaced ?? {};
  const added = [];
  const renamed = [];
  for (const [uid, data] of Object.entries(guests ?? {})) {
    if (replaced[uid]) continue;
    const player = current.roster?.[uid];
    if (!player) {
      if (!claimFor(uid, data, current.roster)) added.push([uid, data]);
    } else if (player.online && (guestName(data) !== player.name || (data.username ?? null) !== (player.username ?? null))) renamed.push([uid, data]);
  }
  added.sort(([uidA, a], [uidB, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0) || uidA.localeCompare(uidB));
  return { added, renamed };
}

async function assignGuests() {
  if (assigning || !online || !roomsHaveTeams()) return;
  const { added, renamed } = guestChanges(room);
  if (!added.length && !renamed.length) return;
  assigning = true;
  let saved = false;
  try {
    await changeRoom(roomCode, (current) => {
      const teams = orderedTeams(current.scoreboard);
      if (!teams.length) return "Add a team before assigning joined players.";
      current.roster ??= {};
      const changes = guestChanges(current);
      let cursor = current.assignmentCursor ?? Object.values(current.roster).filter((player) => player.online).length;
      for (const [uid, data] of changes.added) {
        if (current.roster[uid]) continue;
        current.roster[uid] = { name: guestName(data), teamId: teams[cursor % teams.length][0], online: true, seat: cursor + 1 };
        if (data.username) current.roster[uid].username = data.username;
        cursor += 1;
      }
      // Display names change on phones; copy them to the roster and the mystery's name list.
      for (const [uid, data] of changes.renamed) {
        const player = current.roster[uid];
        player.name = guestName(data);
        if (data.username) player.username = data.username;
        const names = current.scoreboard.mystery?.names;
        if (names?.[uid]) names[uid] = mysteryName(player, current.scoreboard.guestList);
      }
      current.assignmentCursor = cursor;
    });
    saved = true;
  } catch (error) {
    status(errorMessage(error), true);
  } finally {
    assigning = false;
    if (saved) queueMicrotask(assignGuests);
  }
}

function renderClaims() {
  const holder = byId("claims");
  const claims = Object.entries(guests ?? {}).filter(([uid]) => !room.replaced?.[uid])
    .map(([uid, data]) => [uid, data, claimFor(uid, data, room.roster)]).filter(([, , from]) => from);
  const key = JSON.stringify([claims.map(([uid, , from]) => [uid, from]), Boolean(room.scoreboard.round)]);
  if (holder.dataset.key === key) return;
  holder.dataset.key = key;
  holder.hidden = !claims.length;
  holder.replaceChildren(...claims.map(([uid, data, from]) => {
    const real = room.scoreboard.guestList?.[data.username] ?? data.username;
    const row = element("div", undefined, "claim");
    row.append(element("p", `${real} wants to switch to a new phone. Their team, bubble and any secret role will move with them. · ${real} 想换一部手机继续。`));
    const approve = button("Move to new phone · 同意", `Move ${real} to the new phone`,
      () => changeRoom(roomCode, (current) => transferPlayer(current, from, uid, data)));
    approve.className = "";
    approve.disabled = Boolean(room.scoreboard.round);
    row.append(approve);
    if (room.scoreboard.round) row.append(element("small", "Available after this game · 本局结束后可操作", "muted"));
    return row;
  }));
}

function roomsHaveTeams() {
  return room && orderedTeams(room.scoreboard).length > 0;
}

async function handleActions() {
  const round = room?.scoreboard.round;
  if (!online || workingActions || !round?.stage || round.game === "crops" ||
    (round.game === "imposter" && round.stage !== "clues")) return;
  const now = Date.now();
  const actions = currentActions(room).filter(([uid, action]) => canProcess(round, uid, action, now));
  if (!actions.length) return;
  const attempt = JSON.stringify([round.id, round.tick, actions]);
  if (attemptedAction === attempt) return;
  attemptedAction = attempt;
  workingActions = true;
  try {
    await changeRoom(roomCode, (current) => processActions(current, round.id, now));
  } catch (error) {
    if (!["The game has changed.", "The action has already been handled."].includes(error.message)) status(errorMessage(error), true);
  } finally {
    workingActions = false;
    queueMicrotask(handleActions);
  }
}

function renderHistory(entries) {
  byId("undo").disabled = entries.length === 0;
  byId("history-empty").hidden = entries.length > 0;
  byId("recent").replaceChildren(...entries.slice(0, 12).map(([, entry]) => {
    const sign = entry.amount > 0 ? "+" : "−";
    const row = element("li", `${entry.teamName} ${sign}${Math.abs(entry.amount)}`);
    if (entry.reason) row.append(element("span", ` · ${entry.reason}`));
    return row;
  }));
}

function render(current) {
  const scoreboard = view === "tv" ? current : current?.scoreboard;
  byId("leaderboard").hidden = !scoreboard;
  byId("host-controls").hidden = view !== "host" || !scoreboard;
  if (!scoreboard || current.cleanupClaim || (sessionId && scoreboard.sessionId !== sessionId)) {
    byId("join-banner").hidden = true;
    byId("leaderboard").hidden = true;
    byId("host-controls").hidden = true;
    byId("public-game").hidden = true;
    byId("public-mystery").hidden = true;
    if (roomSeen) showEnded();
    else status("This room could not be found. · 找不到房间。", true);
    return;
  }
  roomSeen = true;
  sessionId = scoreboard.sessionId;
  if (view === "tv") {
    if (!tvProfilesWatch) {
      tvProfilesWatch = watchRoomDetail(roomCode, "profiles", (value) => {
        tvProfiles = value ?? {};
        previousTV = undefined;
        if (lastScoreboard) render(lastScoreboard);
      }, () => { /* Older rules hide profiles from the TV; names still show. */ });
    }
    lastScoreboard = scoreboard;
    const key = JSON.stringify([scoreboard, tvProfiles]);
    if (key !== previousTV) {
      previousTV = key;
      byId("tv-stage").hidden = false;
      renderTV(byId("tv-stage"), scoreboard, roomCode, tvProfiles);
    }
    return;
  }
  renderLeaderboard(scoreboard);
  const publicGameKey = JSON.stringify([scoreboard.round ?? null, scoreboard.teams]);
  if (previousPublicGame !== publicGameKey) {
    previousPublicGame = publicGameKey;
    setProfiles(room?.profiles);
    renderPublicGame(byId("public-game"), scoreboard);
  }
  const publicMysteryKey = JSON.stringify(scoreboard.mystery ?? null);
  if (previousPublicMystery !== publicMysteryKey) {
    previousPublicMystery = publicMysteryKey;
    const story = byId("public-mystery");
    renderPublicMystery(story, scoreboard.mystery);
    if (scoreboard.mystery?.stage === "briefing") byId("leaderboard").before(story);
    else document.querySelector("main").append(story);
  }
  if (view === "tv") return;

  room = current;
  const teams = orderedTeams(scoreboard);
  const players = Object.entries(room.roster ?? {}).sort(([, a], [, b]) => (a.seat ?? 0) - (b.seat ?? 0) || a.name.localeCompare(b.name));
  const entries = latestEntries(room);
  for (const [select, form] of [["player-team", "add-player"], ["points-team", "add-points"]]) {
    teamOptions(byId(select), teams);
    byId(form).querySelector("button").disabled = teams.length === 0;
  }
  renderTeams(teams, players, entries);
  renderGameControls(room);
  renderHistory(entries);
  const onlineCount = players.filter(([, player]) => player.online).length;
  byId("guest-empty").textContent = guests
    ? `${onlineCount} joined · ${teams.length} teams`
    : "Loading players… · 正在加载…";
  renderLetterSettings(scoreboard);
  renderScoringSettings(scoreboard);
  renderCohosts();
  assignGuests();
  renderClaims();
  handleActions();
  handleLetters();
  syncPeople();
}

// The TV can only read the scoreboard, so copy joined players' names there for the lobby screen.
async function syncPeople() {
  if (!online || syncingPeople || busy || !room) return;
  const wanted = Object.fromEntries(Object.entries(room.roster ?? {}).filter(([, player]) => player.online)
    .map(([uid, { name, teamId, username }]) => [uid, username ? { name, teamId, username } : { name, teamId }]));
  const sorted = (value) => JSON.stringify(Object.entries(value ?? {}).sort(([a], [b]) => a.localeCompare(b)));
  if (sorted(wanted) === sorted(room.scoreboard.people)) return;
  syncingPeople = true;
  try {
    await changeRoom(roomCode, (current) => {
      const people = Object.fromEntries(Object.entries(current.roster ?? {}).filter(([, player]) => player.online)
        .map(([uid, { name, teamId, username }]) => [uid, username ? { name, teamId, username } : { name, teamId }]));
      if (sorted(people) === sorted(current.scoreboard.people)) return "unchanged";
      current.scoreboard.people = people;
    });
  } catch { /* The next update tries again. */ } finally {
    syncingPeople = false;
  }
}

async function handleLetters() {
  if (!online || workingLetters || !pendingLetters(room).length) return;
  workingLetters = true;
  try {
    await changeRoom(roomCode, (current) => deliverLetters(current, Date.now()));
  } catch (error) {
    if (error.message !== "No letters to deliver.") status(errorMessage(error), true);
  } finally {
    workingLetters = false;
  }
}

// ---- Co-hosts ----
let cohostKey;
let cohostWorking = false;
function renderCohosts() {
  const invite = room.cohostInvite;
  // A co-host link works once: when a device has claimed it, take it down.
  if (invite && !cohostWorking && Object.values(room.cohosts ?? {}).includes(invite.token)) {
    cohostWorking = true;
    changeRoom(roomCode, (current) => {
      if (current.cohostInvite?.token !== invite.token) return "done";
      delete current.cohostInvite;
    }).catch(() => {}).finally(() => { cohostWorking = false; });
  }
  const entries = Object.entries(room.cohosts ?? {});
  const live = invite && invite.expires > Date.now() && !Object.values(room.cohosts ?? {}).includes(invite.token);
  const key = JSON.stringify([entries, live ? invite.token : null, Object.keys(room.roster ?? {}).map((uid) => room.roster[uid].name)]);
  if (key === cohostKey) return;
  cohostKey = key;
  byId("cohost-list").replaceChildren(...entries.map(([uid, kind]) => {
    const item = element("li", room.roster?.[uid]?.name ?? (kind === "player" ? "Player" : "Linked device · 已连接设备"));
    item.append(" ", button("Remove · 移除", "Remove this co-host", () => changeRoom(roomCode, (current) => { delete current.cohosts?.[uid]; })));
    return item;
  }));
  if (!entries.length) byId("cohost-list").append(element("li", "No co-hosts yet · 暂无协助主持人", "muted"));
  byId("cohost-invite").hidden = !live;
  if (live) {
    const link = new URL("./remote.html", location.href);
    link.search = "";
    link.searchParams.set("room", roomCode);
    link.searchParams.set("invite", invite.token);
    byId("cohost-url").value = link.href;
  }
}

byId("cohost-link").addEventListener("click", () => perform(() => changeRoom(roomCode, (current) => {
  current.cohostInvite = { token: crypto.randomUUID(), expires: Date.now() + 30 * 60 * 1000 };
})));
byId("copy-cohost").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(byId("cohost-url").value);
    status("Co-host link copied · 已复制");
  } catch {
    byId("cohost-url").select();
  }
});

function renderScoringSettings(scoreboard) {
  if (document.activeElement?.closest("#scoring-settings")) return;
  byId("scoring-mode").value = scoreboard.scoring?.placings ? "placings" : "winner";
}

function renderLetterSettings(scoreboard) {
  const rules = letterRules(scoreboard);
  const sent = Object.values(room.letterStatus ?? {}).reduce((total, entry) => total + (entry.sent ?? 0), 0);
  const key = JSON.stringify([rules, sent]);
  if (key === lettersKey) return;
  lettersKey = key;
  if (document.activeElement?.closest("#letter-settings")) return;
  byId("letters-enabled").value = rules.enabled ? "on" : "off";
  byId("letters-anonymous").value = rules.anonymous;
  byId("letters-limit").value = rules.limit;
  byId("letters-per").value = rules.per;
  byId("letters-summary").textContent = `${sent} letter${sent === 1 ? "" : "s"} passed so far · 已传 ${sent} 张纸条`;
}

function showEnded() {
  const endedCode = roomCode;
  stopRoom?.();
  stopGuests?.();
  stopRoom = stopGuests = undefined;
  for (const id of ["join-banner", "leaderboard", "host-controls", "public-game", "public-mystery", "room-home"]) byId(id).hidden = true;
  byId("room-ended").hidden = false;
  try { if (savedRoom() === endedCode) localStorage.removeItem(lastRoomKey); } catch { /* Storage is optional. */ }
  if (view === "host") history.replaceState(null, "", location.pathname);
  room = undefined;
  guests = null;
  roomCode = undefined;
  roomSeen = false;
  status("");
}

function openRoom(code) {
  roomCode = code;
  byId("setup").hidden = true;
  if (view === "host") {
    history.replaceState(null, "", linkFor("room", code));
    byId("room-home").hidden = false;
    byId("tv-link").href = linkFor("tv", code).href;
    byId("tv-link").hidden = false;
    byId("end-room").hidden = false;
    byId("copy-invite").hidden = false;
    const invite = new URL("../online/index.html", import.meta.url);
    invite.searchParams.set("join", code);
    byId("invite-url").value = invite.href;
    byId("invite").hidden = false;
  }
  stopRoom = watchRoom(code, view, (snapshot) => {
    if (view === "host" && snapshot) {
      rememberRoom(code);
      if (!stopGuests) {
        stopGuests = watchGuests(code, (value) => {
          guests = value;
          if (room) render(room);
        }, () => {
          byId("guest-empty").textContent = "Online guests unavailable. Check the Firebase rules. · 请检查 Firebase 规则。";
        });
      }
    }
    render(snapshot);
  }, (error) => roomSeen ? showEnded() : status(errorMessage(error), true));
}

function onSubmit(id, task) {
  byId(id).addEventListener("submit", (event) => {
    event.preventDefault();
    perform(task);
  });
}

onSubmit("create-room", async () => {
  const title = byId("room-title").value.trim();
  if (!title) throw new Error("Enter a name for this game night.");
  const mode = document.querySelector('input[name="room-mode"]:checked').value;
  const group = byId("room-group").value ? findGroup(byId("room-group").value) : null;
  openRoom(await createRoom(title, mode, byId("custom-code").value, group));
});

// ---- Saved groups: guest lists and clue sheets kept in this browser ----
function describeGroup(group) {
  const guests = Object.keys(group.guests).length;
  const clues = Object.keys(group.clues).length;
  return `${guests} guest${guests === 1 ? "" : "s"} · ${clues} clue${clues === 1 ? "" : "s"}`;
}

function downloadGroup(text, title) {
  const link = element("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  link.download = `${title.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "group"}.txt`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function localButton(text, label, action) {
  const node = element("button", text, "secondary");
  node.type = "button";
  node.setAttribute("aria-label", label);
  node.addEventListener("click", action);
  return node;
}

function renderGroups() {
  const groups = savedGroups().map(({ text }) => ({ text, group: parseGroup(text) }));
  const choice = byId("room-group");
  const selected = choice.value;
  choice.replaceChildren(new Option("No guest list · 不使用名单", ""), ...groups.map(({ group }) => new Option(group.title, group.title)));
  choice.value = groups.some(({ group }) => group.title === selected) ? selected : "";
  byId("group-list").replaceChildren(...groups.map(({ text, group }) => {
    const row = element("div", undefined, "group-row");
    const info = element("div");
    info.append(element("strong", group.title), element("small", describeGroup(group), "muted"));
    row.append(info,
      localButton("Edit · 编辑", `Edit ${group.title}`, () => { byId("group-text").value = text; checkGroupText(); byId("group-text").focus(); }),
      localButton("Export · 导出", `Export ${group.title}`, () => downloadGroup(text, group.title)),
      localButton("Delete · 删除", `Delete ${group.title}`, () => {
        if (!confirm(`Delete the saved group “${group.title}” from this browser? Export it first if you want a copy.`)) return;
        deleteGroup(group.title);
        renderGroups();
      }));
    return row;
  }));
  if (!groups.length) byId("group-list").append(element("p", "No saved groups yet. Paste a sheet below or import a .txt file. · 还没有保存的名单。", "muted"));
  showGroupSummary();
}

function showGroupSummary() {
  const title = byId("room-group").value;
  const group = title ? findGroup(title) : null;
  byId("group-summary").hidden = !group;
  if (!group) return;
  const counts = clueCounts(group);
  const without = Object.entries(counts).filter(([, count]) => !count).map(([key]) => group.guests[key]);
  byId("group-summary").textContent = `${group.title}: ${describeGroup(group)}. Joining phones will tap their name from this list.` +
    (without.length ? ` No clues yet for ${without.join(", ")}.` : "");
}

function checkGroupText() {
  const text = byId("group-text").value;
  if (!text.trim()) { byId("group-check").textContent = ""; return; }
  const group = parseGroup(text);
  byId("group-check").textContent = [`${group.title || "No title yet"} · ${describeGroup(group)}`, ...group.warnings.slice(0, 3)].join(" · ");
}

byId("group-text").addEventListener("input", checkGroupText);
byId("group-file").addEventListener("change", async (event) => {
  const file = event.currentTarget.files[0];
  if (!file) return;
  byId("group-text").value = await file.text();
  event.currentTarget.value = "";
  checkGroupText();
});
byId("group-form").addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const group = saveGroup(byId("group-text").value);
    renderGroups();
    byId("room-group").value = group.title;
    byId("room-title").value = group.title;
    showGroupSummary();
    status(`Saved ${group.title}: ${describeGroup(group)}. · 已保存。`);
  } catch (error) {
    status(error.message, true);
  }
});
byId("room-group").addEventListener("change", () => {
  if (byId("room-group").value) byId("room-title").value = byId("room-group").value;
  showGroupSummary();
});
// Typing a saved group's name picks that group.
byId("room-title").addEventListener("input", () => {
  const group = findGroup(byId("room-title").value);
  if (group) byId("room-group").value = group.title;
  showGroupSummary();
});
renderGroups();

onSubmit("scoring-settings", async () => {
  const placings = byId("scoring-mode").value === "placings";
  await changeRoom(roomCode, (current) => { current.scoreboard.scoring = { placings }; });
});

onSubmit("letter-settings", async () => {
  const settings = {
    enabled: byId("letters-enabled").value === "on",
    anonymous: byId("letters-anonymous").value,
    limit: byId("letters-limit").valueAsNumber || 0,
    per: byId("letters-per").value
  };
  lettersKey = undefined;
  await changeRoom(roomCode, (current) => saveLetterRules(current, settings));
});

onSubmit("add-team", async () => {
  const input = byId("team-name");
  const requestedName = input.value.trim();
  const id = crypto.randomUUID();
  await changeRoom(roomCode, (current) => {
    current.scoreboard.teams ??= {};
    const teams = current.scoreboard.teams;
    const order = Math.max(0, ...Object.values(teams).map((team) => team.order)) + 1;
    const name = requestedName || `Team ${order}`;
    if (duplicateTeam(teams, name)) return "That team name is already in use.";
    teams[id] = { name, score: 0, order };
  });
  if (input.value.trim() === requestedName) input.value = "";
});

onSubmit("add-player", async () => {
  const input = byId("player-name");
  const name = input.value.trim();
  const teamId = byId("player-team").value;
  const id = crypto.randomUUID();
  await changeRoom(roomCode, (current) => {
    if (!name) return "Enter a nickname.";
    if (!current.scoreboard.teams?.[teamId]) return "Choose an existing team.";
    current.roster ??= {};
    current.roster[id] = { name, teamId };
  });
  if (input.value.trim() === name) input.value = "";
});

onSubmit("add-points", async () => {
  const reason = byId("points-reason");
  const submitted = reason.value.trim();
  await score(byId("points-team").value, byId("points-value").valueAsNumber, submitted);
  if (reason.value.trim() === submitted) reason.value = "";
});

byId("undo").addEventListener("click", () => {
  const entryId = room && latestEntries(room)[0]?.[0];
  if (entryId) perform(() => changeRoom(roomCode, (current) => undoPoints(current, entryId)));
});

async function start() {
  document.body.dataset.view = view;
  if (view === "tv") {
    byId("online-home").hidden = true;
    byId("subtitle").textContent = "Live scoreboard · 实时记分板";
  }
  await connect();
  watchConnection((connected) => {
    online = connected;
    byId("create-room").querySelector("button").disabled = !connected;
    if (connected && view === "host") {
      attemptedAction = undefined;
      assignGuests();
      handleActions();
    }
    if (!busy) status(connected ? "Connected · 已连接" : "Connecting to Firebase… · 正在连接…");
  });
  if (roomCode) {
    openRoom(roomCode);
    return;
  }
  if (view === "tv") {
    status("Open the TV link from your host dashboard.", true);
    return;
  }
  const previous = savedRoom();
  if (previous && roomCodePattern.test(previous)) {
    byId("resume").href = linkFor("room", previous).href;
    byId("resume").hidden = false;
  }
  byId("setup").hidden = false;
}

byId("end-room").addEventListener("click", () => {
  if (!roomCode || !window.confirm("End this room and permanently delete its players, scores and game data? · 结束房间并删除本局数据？")) return;
  const code = roomCode;
  perform(async () => {
    await endRoom(code);
    if (roomCode === code) showEnded();
  });
});

byId("copy-invite").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(byId("invite-url").value);
    status("Invite link copied · 邀请链接已复制");
  } catch {
    byId("invite-url").select();
    status("Select and copy the invite link below. · 请复制下方的邀请链接。");
  }
});

byId("invite-url").addEventListener("focus", (event) => event.currentTarget.select());

setInterval(() => {
  showTimer();
  const round = room?.scoreboard.round;
  const now = Date.now();
  if (view === "host" && online && !busy && ((round?.game === "charades" && round.stage === "acting") ||
    (round?.game === "translation" && round.stage === "playing" && round.deadline)) && now > round.deadline && timedOutRound !== round.id) {
    timedOutRound = round.id;
    commit((current) => controlGame(current, round.id, round.game === "translation" ? "finishTranslation" : "finishCharades", undefined, now));
  }
}, 250);

start().catch((error) => {
  byId("room-home").hidden = view === "tv";
  status(errorMessage(error), true);
});
