import {
  joinedPlayer, joinRoom, nominateLeader, orderedTeams, readScoreboard, renameGuest, requestTeam, roomCodePattern,
  savePlayerData, watchPlayerCard, watchRoom, watchRoomDetail, watchRoster, watchTeamRequest
} from "../game-night-host/room.js";
import { createPlayerGames } from "./player-games.js";
import { emojis, playerBubble, preparePhoto } from "../games/profile.js";
import { select, showTimer } from "../games/game-view.js";
import { createExperience, label, translatePage } from "./experience.js";
import { appearanceControls, bilingual, preferences, roleText, savedValue, storeValue } from "./preferences.js";
import { createLetters } from "./letters-phone.js";
import { createRemote } from "../game-night-host/remote.js";
import { battleGames, matchScores } from "../games/online-games.js";
import { gameName } from "../games/catalog.js";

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
let pickedUsername = "";
let active;
const experience = createExperience(render, (tab) => letters.viewing(tab === "letters"));
const letters = createLetters();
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
  node.textContent = bilingual(message, preferences.language);
  node.toggleAttribute("data-error", error);
}

function showForm(code) {
  active?.stop.forEach((stop) => stop());
  active = undefined;
  byId("entry-header").hidden = false;
  byId("entry-preferences").hidden = false;
  byId("portal").hidden = false;
  byId("joined-room").hidden = true;
  byId("join-panel").open = true;
  codeField.value = code ?? "";
  previewTeams();
}

function fillTeamChoices(select, scoreboard, selected) {
  const options = [element("option", label("No preference", "无偏好"))];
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
  if (!roomCodePattern.test(code)) { renderNamePicker(null); return; }
  try {
    const scoreboard = await readScoreboard(code);
    if (request !== previewRequest) return;
    renderNamePicker(scoreboard);
    fillTeamChoices(joinTeam, scoreboard, selected);
    joinTeam.disabled = orderedTeams(scoreboard).length === 0;
    joinTeam.dataset.room = code;
  } catch {
    // Joining reports any connection or room-code problem on submit.
  }
}

// Rooms made from a saved group list everyone's real name. Tap yours, then choose a display name.
function renderNamePicker(scoreboard) {
  const list = Object.entries(scoreboard?.guestList ?? {}).sort(([, a], [, b]) => a.localeCompare(b));
  const picker = byId("name-picker");
  picker.hidden = !list.length;
  if (!list.length) { pickedUsername = ""; return; }
  if (pickedUsername && !scoreboard.guestList[pickedUsername]) pickedUsername = "";
  const playing = new Set(Object.values(scoreboard.people ?? {}).map((person) => person.username).filter(Boolean));
  const choices = list.map(([key, real]) => {
    const choice = element("button", real, "secondary name-choice");
    choice.type = "button";
    choice.setAttribute("aria-pressed", String(key === pickedUsername));
    if (playing.has(key)) {
      choice.dataset.playing = "";
      choice.append(element("small", label("already joined", "已加入")));
    }
    choice.addEventListener("click", () => {
      const previous = scoreboard.guestList[pickedUsername];
      pickedUsername = key;
      // Fill in the real name unless the player has typed their own nickname.
      if (!nameField.dataset.typed || !nameField.value.trim() || nameField.value.trim() === previous) {
        nameField.value = real;
        delete nameField.dataset.typed;
      }
      renderNamePicker(scoreboard);
    });
    return choice;
  });
  const other = element("button", label("I’m not on the list", "名单上没有我"), "secondary name-choice name-choice-other");
  other.type = "button";
  other.setAttribute("aria-pressed", String(!pickedUsername));
  other.addEventListener("click", () => {
    if (nameField.value.trim() === scoreboard.guestList[pickedUsername]) nameField.value = "";
    pickedUsername = "";
    renderNamePicker(scoreboard);
    nameField.focus();
  });
  byId("name-choices").replaceChildren(...choices, other);
  const real = scoreboard.guestList[pickedUsername];
  byId("name-picked").textContent = !real ? label("Tap your name, then choose how it shows on the TV.", "点你的名字，再填写在大屏上显示的昵称。")
    : playing.has(pickedUsername) ? label(`${real} is already playing on another phone. Join, and your host can move you to this phone.`, `${real} 已在其他手机上。加入后，主持人可以把你转到这部手机。`)
    : label(`Joining as ${real}. Change the nickname below if you like.`, `以 ${real} 的身份加入。可以修改下面的昵称。`);
}

function renderScores(session) {
  const { code, scoreboard, uid, roster } = session;
  const assigned = roster[uid]?.teamId;
  byId("joined-title").textContent = scoreboard.title;
  byId("joined-code").textContent = label(`Room ${code}`, `房间 ${code}`);
  const cards = orderedTeams(scoreboard).map(([id, { name, score }]) => {
    const card = element("article", undefined, "score-card");
    card.toggleAttribute("data-own-team", id === assigned);
    card.append(element("h3", name), element("strong", score, "score-value"));
    return card;
  });
  byId("joined-scores").replaceChildren(...cards);
  const game = scoreboard.round?.game ?? scoreboard.match?.game;
  const thisGame = matchScores(scoreboard);
  byId("game-score-heading").hidden = byId("game-score-list").hidden = !game;
  if (game) {
    byId("game-score-heading").textContent = label(`This game · ${gameName(game, "en")}`, `本局 · ${gameName(game, "zh")}`);
    byId("game-score-list").replaceChildren(...orderedTeams(scoreboard).map(([id, { name }]) => element("li", `${name} ${thisGame[id] ?? 0}`)));
  }
  byId("night-score-heading").textContent = label("Tonight", "今晚总分");
  const ranked = orderedTeams(scoreboard).sort(([, a], [, b]) => b.score - a.score);
  byId("scores-list").replaceChildren(...ranked.map(([id, { name, score }], index) => {
    const row = element("li", undefined, "score-row");
    row.toggleAttribute("data-own-team", id === assigned);
    const members = Object.values(roster).filter((player) => player.teamId === id && player.online).map((player) => player.name);
    const info = element("div");
    info.append(element("strong", name), element("small", members.join(", ") || label("No players yet", "暂无玩家")));
    row.append(element("span", String(index + 1), "score-rank"), info, element("span", score, "score-value"));
    return row;
  }));
}

function renderRole(session) {
  const round = session.scoreboard.round;
  const card = session.card?.roundId === round?.id ? session.card : null;
  const imposter = card?.role === "imposter";
  const role = imposter ? label("Imposter", "内鬼") : label("Civilian", "平民");
  const gameCard = session.gameCard?.id === round?.id ? session.gameCard : null;
  const mysteryCard = session.mysteryCard?.id === session.scoreboard.mystery?.id
    && session.scoreboard.mystery?.stage !== "revealed" ? session.mysteryCard : null;
  // The mystery role is left out here: it only shows when the player taps to reveal it on the Play tab.
  const roles = [gameCard?.role].filter(Boolean).map((item) => roleText(item, preferences.language));
  byId("player-role").textContent = roles.join(" · ") || (card ? role : label("Waiting for a game", "等待开局"));
  byId("private-card").hidden = !card;
  byId("private-role").textContent = card ? role : "";
  byId("private-word").hidden = !card?.word;
  byId("private-word").textContent = card?.word ?? "";
  byId("private-help").textContent = !card ? "" : imposter
    ? label("Blend in and work out the civilians’ word.", "别露馅，试着猜出平民的词语。")
    : label("Give a clue without saying the word. Work out who is bluffing.", "给出提示，但别说出词语。找出谁在假装知道。");
}

function renderProfile(session) {
  const { scoreboard, roster, uid } = session;
  const name = roster[uid]?.name ?? session.name;
  const teamId = roster[uid]?.teamId;
  const team = scoreboard.teams?.[teamId];
  const teammates = team ? Object.entries(roster)
    .filter(([id, player]) => id !== uid && player.teamId === teamId)
    .sort(([, a], [, b]) => a.name.localeCompare(b.name)) : [];
  byId("player-name").textContent = name;
  const real = scoreboard.guestList?.[roster[uid]?.username ?? session.username];
  byId("player-username").hidden = !real;
  byId("player-username").textContent = real ? label(`Playing as ${real}`, `真实身份：${real}`) : "";
  const display = byId("display-name");
  if (document.activeElement !== display && display.dataset.saved !== name) {
    display.value = name;
    display.dataset.saved = name;
  }
  byId("profile-preview").replaceChildren(playerBubble(name, session.profiles?.[uid]));
  const teammatesNode = byId("player-teammates");
  if (teammates.length) {
    teammatesNode.replaceChildren(...teammates.map(([id, { name }]) => playerBubble(name, session.profiles?.[id])));
  } else {
    teammatesNode.textContent = team ? label("No teammates yet", "暂无队友") : "—";
  }
  byId("player-team").textContent = team?.name ?? label("Unassigned", "待分配");
  byId("profile-button-bubble").replaceChildren(playerBubble(name, session.profiles?.[uid]));
  const ranked = orderedTeams(scoreboard).sort(([, a], [, b]) => b.score - a.score);
  const place = ranked.findIndex(([id]) => id === teamId) + 1;
  const sent = session.letterStatus?.sent ?? 0;
  const received = Object.keys(session.mail ?? {}).length;
  const facts = [];
  if (team) facts.push(label(`${team.score} points · ${["1st", "2nd", "3rd"][place - 1] ?? `${place}th`} of ${ranked.length}`, `${team.score} 分 · 第 ${place} 名`));
  facts.push(label(`${sent} letter${sent === 1 ? "" : "s"} sent · ${received} received`, `已传 ${sent} 张纸条 · 收到 ${received} 张`));
  byId("profile-stats").replaceChildren(...facts.map((fact) => element("span", fact)));

}

function renderRequest(session) {
  fillTeamChoices(requestedTeam, session.scoreboard, session.pendingTeam ?? session.preference);
  requestedTeam.disabled = session.pendingTeam !== undefined || orderedTeams(session.scoreboard).length === 0;
  const team = session.roster[session.uid]?.teamId;
  const nominee = byId("nominate-leader");
  // Only ask for a nomination when the host has Codenames or a word game (for face-offs) lined up next.
  const next = session.scoreboard.next;
  const nominating = Boolean(team) && (["codenames", "charades", "translation"].includes(next) || battleGames.has(next)) && !session.scoreboard.round;
  byId("nominate-text").textContent = next === "codenames" ? label("Nominate your Codenames clue-giver", "提名代号游戏提示者")
    : next === "charades" ? label("Nominate your team’s actor for Charades", "提名本队的你比我猜表演者")
    : next === "translation" ? label("Nominate your team’s clue-giver for Lost in Translation", "提名本队的出题者")
    : label(`Nominate a teammate for ${gameName(next, preferences.language)} face-offs`, `提名队友参加${gameName(next, preferences.language)}单挑`);
  byId("nominate-label").hidden = !nominating;
  byId("nominate-help").hidden = !nominating;
  if (team) {
    const candidates = Object.entries(session.roster).filter(([, player]) => player.teamId === team && player.online);
    const choice = session.pendingNomination ?? session.nomination ?? "";
    nominee.replaceChildren(...select([["", label("No nomination", "未提名")], ...candidates.map(([id, { name }]) => [id, name])]).children);
    nominee.value = candidates.some(([id]) => id === choice) ? choice : "";
    nominee.disabled = Boolean(session.scoreboard.round) || session.pendingNomination !== undefined;
  }
}

function render(session) {
  if (active !== session || !session.scoreboard) return;
  const intro = experience.render(session);
  byId("entry-header").hidden = true;
  byId("entry-preferences").hidden = true;
  byId("portal").hidden = true;
  byId("joined-room").hidden = intro;
  if (!intro) {
    renderScores(session);
    renderProfile(session);
    renderRole(session);
    renderRequest(session);
    renderGames(session);
    letters.render(session);
  }
  status("");
}

const lastRoomKey = "game-night:last-room";
function rememberRoom(code, name, username) { storeValue(lastRoomKey, JSON.stringify({ code, name, username })); }
function forgetRoom() { try { localStorage.removeItem(lastRoomKey); } catch { /* Storage may be blocked. */ } }
function lastRoom() {
  try { return JSON.parse(savedValue(lastRoomKey)) ?? null; } catch { return null; }
}

function openRoom(code, player) {
  active?.stop.forEach((stop) => stop());
  active?.remote?.stop();
  rememberRoom(code, player.name, player.username);
  byId("rejoin-card").hidden = true;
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

  function ended() {
    if (active !== session) return;
    session.stop.forEach((stop) => stop());
    session.remote?.stop();
    byId("remote-tab").hidden = true;
    active = undefined;
    forgetRoom();
    byId("joined-room").hidden = true;
    byId("entry-header").hidden = true;
    byId("entry-preferences").hidden = true;
    byId("portal").hidden = true;
    history.replaceState(null, "", location.pathname);
    experience.showEnded(session);
  }

  const roomError = () => {
    if (active !== session) return;
    if (session.scoreboard) { ended(); return; }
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
      if (!value || ((session.sessionId || session.scoreboard?.sessionId) &&
        value.sessionId !== (session.sessionId ?? session.scoreboard.sessionId))) {
        ended();
        return;
      }
      session.scoreboard = value;
      render(session);
    }, roomError),
    watchRoster(code, (value) => {
      session.roster = value;
      if (active === session && session.scoreboard) render(session);
    }, playerError),
    watchTeamRequest(code, player.uid, (value) => {
      session.preference = value ?? "";
      if (active === session && session.scoreboard) renderRequest(session);
    }, playerError),
    watchPlayerCard(code, player.uid, (value) => {
      session.card = value;
      if (active === session && session.scoreboard && !session.inBriefing) {
        renderRole(session);
        renderGames(session);
      }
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
      if (session.scoreboard) {
        renderProfile(session);
        if (!session.inBriefing) renderGames(session);
      }
    }, playerError),
    // The host can make this phone a co-host: it then gets a Host tab with a remote for the current game.
    watchRoomDetail(code, `cohosts/${player.uid}`, (value) => {
      if (active !== session) return;
      const tab = byId("remote-tab");
      if (value && !session.remote) {
        session.remote = createRemote(byId("remote-panel"), code);
        tab.hidden = false;
      } else if (!value && session.remote) {
        session.remote.stop();
        delete session.remote;
        tab.hidden = true;
        byId("remote-panel").replaceChildren();
        if (document.body.dataset.tab === "remote") document.querySelector('[data-page="play"]').click();
      }
    }, () => {}),
    watchRoomDetail(code, `nominations/${player.uid}`, (value) => {
      if (active !== session) return;
      session.nomination = value;
      if (session.scoreboard && !session.inBriefing) renderRequest(session);
    }, playerError),
    ...Object.entries({ gameCard: "gameCards", mysteryCard: "mysteryCards", action: "inbox", ballot: "ballots", mail: "mail", letterStatus: "letterStatus", taskReport: "taskReports" }).map(([key, path]) =>
      watchRoomDetail(code, `${path}/${player.uid}`, (value) => {
        if (active !== session) return;
        session[key] = value;
        if (session.scoreboard) {
          if (key === "mail" || key === "letterStatus") { if (!session.inBriefing) letters.render(session); }
          else if (key === "mysteryCard" || key === "gameCard" || key === "ballot" || key === "taskReport") render(session);
          else if (!session.inBriefing) {
            renderRole(session);
            renderGames(session);
          }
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
    const wanted = byId("display-name").value.trim();
    const current = session.roster[session.uid]?.name ?? session.name;
    if (wanted && wanted !== current) {
      session.name = await renameGuest(session.code, wanted);
      rememberRoom(session.code, session.name, session.username);
    }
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
useEmoji.dataset.text = "use-emoji";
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

byId("nominate-leader").addEventListener("change", async (event) => {
  if (!active) return;
  const session = active;
  session.pendingNomination = event.currentTarget.value;
  renderRequest(session);
  try {
    await nominateLeader(session.code, session.pendingNomination);
    if (active === session) status("Nomination saved · 已保存提名", false, "player-status");
  } catch {
    if (active === session) status("Couldn’t save your nomination. · 无法保存提名。", true, "player-status");
  } finally {
    delete session.pendingNomination;
    if (active === session) renderRequest(session);
  }
});

appearanceControls(() => {
  translatePage();
  if (active?.scoreboard) render(active);
  else previewTeams();
});
translatePage();

codeField.addEventListener("input", previewTeams);
nameField.addEventListener("input", () => { nameField.dataset.typed = ""; });
requestedTeam.addEventListener("change", () => {
  if (active) savePreference(active, requestedTeam.value);
});

byId("join-room").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (joinButton.disabled) return;
  const code = codeField.value.trim().toUpperCase();
  if (!roomCodePattern.test(code)) {
    status("Enter the room code from your host, like 4827. · 请输入主持人提供的房间码。", true);
    return;
  }
  const preferred = joinTeam.value;
  joinButton.disabled = true;
  status("Joining… · 正在加入…");
  try {
    const player = await joinRoom(code, nameField.value, pickedUsername);
    const session = openRoom(code, player);
    if (preferred) await savePreference(session, preferred);
  } catch (error) {
    const denied = ["permission_denied", "permission-denied"].includes(String(error?.code ?? "").toLowerCase());
    status(denied ? "Couldn’t join. Ask your host to check the Firebase rules." : error.message, true);
  } finally {
    joinButton.disabled = false;
  }
});

function showRejoin(saved) {
  byId("rejoin-card").hidden = false;
  byId("rejoin-bubble").replaceChildren(playerBubble(saved.name, {}));
  byId("rejoin-title").textContent = label(`Rejoin room ${saved.code}`, `重新加入房间 ${saved.code}`);
  byId("rejoin-help").textContent = label(`You were playing as ${saved.name}.`, `你上次的昵称是 ${saved.name}。`);
  byId("rejoin-button").textContent = label(`Rejoin as ${saved.name}`, `以 ${saved.name} 重新加入`);
  byId("rejoin-forget").textContent = label("Join a different room", "加入其他房间");
}

byId("rejoin-button").addEventListener("click", async () => {
  const saved = lastRoom();
  if (!saved) return;
  byId("rejoin-button").disabled = true;
  status("Rejoining… · 正在重新加入…");
  try {
    const player = await joinRoom(saved.code, saved.name, saved.username ?? "");
    openRoom(saved.code, player);
  } catch (error) {
    byId("rejoin-card").hidden = true;
    forgetRoom();
    showForm(saved.code);
    nameField.value = saved.name;
    status(error.message, true);
  } finally {
    byId("rejoin-button").disabled = false;
  }
});
byId("rejoin-forget").addEventListener("click", () => {
  forgetRoom();
  byId("rejoin-card").hidden = true;
  showForm("");
});

async function start() {
  const saved = lastRoom();
  // Go straight back into the last room when this phone is still a member of it.
  if (!resumeCode && !inviteCode && saved?.code && roomCodePattern.test(saved.code)) {
    status("Checking your last room… · 正在查找上次的房间…");
    try {
      const player = await joinedPlayer(saved.code);
      const scoreboard = player && await readScoreboard(saved.code);
      if (player && scoreboard) {
        openRoom(saved.code, player);
        joinButton.disabled = false;
        return;
      }
      if (!scoreboard) forgetRoom();
      else showRejoin(saved);
    } catch {
      showRejoin(saved);
    }
    status("");
  } else if (inviteCode && saved?.code === inviteCode) nameField.value = saved.name ?? "";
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
