import {
  changeRoom, connect, createRoom, latestEntries, orderedTeams, recordPoints,
  roomCodePattern, undoPoints, watchConnection, watchGuests, watchRoom
} from "./room.js";
import { dealImposterRound, finishImposterRound, shufflePlayers } from "../games/imposter.js";

const byId = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const view = params.has("tv") ? "tv" : "host";
let roomCode = params.get(view === "tv" ? "tv" : "room")?.toUpperCase();
let room;
let online = false;
let busy = false;
let watchingGuests = false;
let guests = null;
let displayedRound;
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
  const code = String(error?.code ?? "").toLowerCase();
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
    status(online ? "Saved · 已保存" : "Reconnecting… · 正在重新连接…");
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
  byId("room-code").textContent = `Room ${roomCode} · 房间 ${roomCode}`;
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

function renderTeams(teams, players, entries) {
  const rows = teams.map(([id, team]) => {
    const row = element("form", undefined, "edit-row");
    const name = element("input");
    name.value = team.name;
    name.maxLength = 32;
    name.required = true;
    name.setAttribute("aria-label", `Team name for ${team.name}`);
    const save = element("button", "Rename · 改名", "secondary");
    save.type = "submit";
    row.addEventListener("submit", (event) => {
      event.preventDefault();
      const submitted = name.value.trim();
      perform(() => changeRoom(roomCode, (current) => {
        const currentTeam = current.scoreboard.teams?.[id];
        if (!currentTeam || !submitted) return "Enter a team name.";
        if (duplicateTeam(current.scoreboard.teams, submitted, id)) return "That team name is already in use.";
        currentTeam.name = submitted;
      }));
    });
    const remove = button("Remove · 移除", `Remove ${team.name}`, () => changeRoom(roomCode, (current) => {
      const teams = current.scoreboard.teams ?? {};
      if (!teams[id]) return "This team has already been removed.";
      const inUse = Object.values(current.roster ?? {}).some((player) => player.teamId === id)
        || Object.values(current.history ?? {}).some((entry) => entry.teamId === id);
      if (inUse) return "Move the players and undo the points before removing this team.";
      delete teams[id];
      for (const [uid, request] of Object.entries(current.teamRequests ?? {})) {
        if (request === id) delete current.teamRequests[uid];
      }
    }));
    remove.disabled = players.some(([, player]) => player.teamId === id)
      || entries.some(([, entry]) => entry.teamId === id);
    if (remove.disabled) remove.title = "Teams with players or point records stay on the scoreboard.";
    row.append(name, save, remove);
    return row;
  });
  byId("teams").replaceChildren(...rows);
}

function renderPlayers(teams, players) {
  const rows = players.map(([id, player]) => {
    const row = element("div", undefined, "edit-row");
    const team = element("select");
    team.setAttribute("aria-label", `Team for ${player.name}`);
    teamOptions(team, teams, player.teamId);
    team.addEventListener("change", () => {
      const teamId = team.value;
      team.value = player.teamId;
      perform(() => changeRoom(roomCode, (current) => {
        if (!current.roster?.[id] || !current.scoreboard.teams?.[teamId]) return "This player or team has been removed.";
        current.roster[id].teamId = teamId;
      }));
    });
    const remove = button("Remove · 移除", `Remove ${player.name}`, () => changeRoom(roomCode, (current) => {
      if (!current.roster?.[id]) return "This player has already been removed.";
      delete current.roster[id];
    }));
    row.append(element("span", player.name, "player-name"), team, remove);
    return row;
  });
  byId("players").replaceChildren(...(rows.length ? rows : [element("p", "No players added yet. · 暂无玩家。")]));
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
  if (!scoreboard) {
    status("This room could not be found. · 找不到房间。", true);
    return;
  }
  renderLeaderboard(scoreboard);
  if (view === "tv") return;

  room = current;
  const teams = orderedTeams(scoreboard);
  const players = Object.entries(room.roster ?? {}).sort(([, a], [, b]) => a.name.localeCompare(b.name));
  const entries = latestEntries(room);
  for (const [select, form] of [["player-team", "add-player"], ["points-team", "add-points"]]) {
    teamOptions(byId(select), teams);
    byId(form).querySelector("button").disabled = teams.length === 0;
  }
  renderTeams(teams, players, entries);
  renderPlayers(teams, players.filter(([, player]) => !player.online));
  renderGuests();
  renderImposter();
  renderHistory(entries);
}

function renderGuests() {
  const entries = Object.entries(guests ?? {});
  const empty = byId("guest-empty");
  if (guests) empty.textContent = "No online players yet. · 暂无在线玩家。";
  empty.hidden = entries.length > 0;
  const teams = orderedTeams(room.scoreboard);
  const focused = document.activeElement?.dataset.guestTeam;
  const assignedTeam = (uid) => room.roster?.[uid]?.teamId ?? "";
  const teamOrder = (uid) => room.scoreboard.teams?.[assignedTeam(uid)]?.order ?? 0;
  entries.sort(([a, nameA], [b, nameB]) => teamOrder(a) - teamOrder(b) || nameA.localeCompare(nameB));
  const list = byId("guests");
  list.replaceChildren(...entries.map(([uid, name]) => {
    const row = element("div", undefined, "edit-row guest-row");
    const player = element("div", undefined, "player-name");
    const requested = room.scoreboard.teams?.[room.teamRequests?.[uid]]?.name;
    player.append(element("strong", name), element("small", requested ? `Requested ${requested} · 申请此队` : "No team preference · 无队伍偏好"));
    const team = element("select");
    team.setAttribute("aria-label", `Assign team for ${name} · 分配队伍`);
    team.dataset.guestTeam = uid;
    teamOptions(team, [["", { name: "Unassigned · 待分配" }], ...teams], assignedTeam(uid));
    team.addEventListener("change", () => {
      const teamId = team.value;
      team.value = assignedTeam(uid);
      perform(() => changeRoom(roomCode, (current) => {
        if (teamId && !current.scoreboard.teams?.[teamId]) return "Choose an existing team.";
        if (!teamId) {
          if (current.roster) delete current.roster[uid];
          return;
        }
        current.roster ??= {};
        current.roster[uid] = { name, teamId, online: true };
      }));
    });
    row.append(player, team);
    return row;
  }));
  if (focused) Array.from(list.querySelectorAll("select")).find((select) => select.dataset.guestTeam === focused)?.focus();
}

function renderImposter() {
  const round = room.scoreboard.round;
  const active = round?.game === "imposter";
  const cards = active ? Object.values(room.imposter?.cards ?? {}) : [];
  const joined = Object.keys(guests ?? {}).length;
  byId("deal-imposter").hidden = active;
  byId("active-imposter").hidden = !active;
  byId("imposter-count").max = Math.max(1, joined - 1);
  byId("deal-button").disabled = joined < 2;
  byId("imposter-status").textContent = active
    ? `${cards.length} cards dealt · 已发 ${cards.length} 张卡`
    : `${joined} joined online · ${joined} 位在线玩家`;
  if (displayedRound !== round?.id) {
    byId("host-role-details").open = false;
    displayedRound = round?.id;
  }
  byId("host-secret").textContent = active && room.imposter ? `Secret word · 秘密词语: ${room.imposter.word}` : "";
  byId("host-imposters").replaceChildren(...cards
    .filter((card) => card.role === "imposter")
    .map((card) => element("li", card.word ? `${card.name} · ${card.word}` : card.name)));
}

function openRoom(code) {
  roomCode = code;
  byId("setup").hidden = true;
  if (view === "host") {
    history.replaceState(null, "", linkFor("room", code));
    byId("room-home").hidden = false;
    byId("tv-link").href = linkFor("tv", code).href;
    byId("tv-link").hidden = false;
    const invite = new URL("../online/index.html", import.meta.url);
    invite.searchParams.set("join", code);
    byId("invite-url").value = invite.href;
    byId("invite").hidden = false;
  }
  watchRoom(code, view, (snapshot) => {
    if (view === "host" && snapshot) {
      rememberRoom(code);
      if (!watchingGuests) {
        watchingGuests = true;
        watchGuests(code, (value) => {
          guests = value;
          if (room) {
            renderGuests();
            renderImposter();
          }
        }, () => {
          byId("guest-empty").textContent = "Online guests unavailable. Check the Firebase rules. · 请检查 Firebase 规则。";
        });
      }
    }
    render(snapshot);
  }, (error) => status(errorMessage(error), true));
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
  openRoom(await createRoom(title));
});

onSubmit("add-team", async () => {
  const input = byId("team-name");
  const name = input.value.trim();
  const id = crypto.randomUUID();
  await changeRoom(roomCode, (current) => {
    current.scoreboard.teams ??= {};
    const teams = current.scoreboard.teams;
    if (!name) return "Enter a team name.";
    if (duplicateTeam(teams, name)) return "That team name is already in use.";
    const order = Math.max(0, ...Object.values(teams).map((team) => team.order)) + 1;
    teams[id] = { name, score: 0, order };
  });
  if (input.value.trim() === name) input.value = "";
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

onSubmit("deal-imposter", async () => {
  const wordField = byId("secret-word");
  const decoyField = byId("decoy-word");
  const deal = {
    id: crypto.randomUUID(),
    word: wordField.value.trim(),
    decoy: decoyField.value.trim(),
    imposters: byId("imposter-count").valueAsNumber,
    players: shufflePlayers(Object.entries(guests ?? {}))
  };
  await changeRoom(roomCode, (current) => dealImposterRound(current, deal));
  wordField.value = "";
  decoyField.value = "";
});

byId("end-imposter").addEventListener("click", () => {
  const id = room?.scoreboard.round?.id;
  if (id) perform(() => changeRoom(roomCode, (current) => finishImposterRound(current, id)));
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

byId("invite-url").addEventListener("focus", (event) => event.currentTarget.select());

start().catch((error) => {
  byId("room-home").hidden = view === "tv";
  status(errorMessage(error), true);
});
