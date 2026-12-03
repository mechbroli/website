import { joinRoom, joinedNickname, roomCodePattern, watchRoom } from "../game-night-host/room.js";

const byId = (id) => document.getElementById(id);
const portal = byId("portal");
const panel = byId("join-panel");
const form = byId("join-room");
const joinButton = byId("join-button");
const codeField = byId("join-code");
const nameField = byId("nickname");
const joined = byId("joined-room");
const params = new URLSearchParams(location.search);
const resumeCode = params.get("room")?.toUpperCase();
const inviteCode = params.get("join")?.toUpperCase();
let stopRoom;

function status(message, error = false) {
  const output = byId("join-status");
  output.textContent = message;
  output.toggleAttribute("data-error", error);
}

function showForm(code) {
  portal.hidden = false;
  joined.hidden = true;
  panel.open = true;
  codeField.value = code ?? "";
}

function renderScores(scoreboard) {
  byId("joined-title").textContent = scoreboard.title;
  const teams = Object.values(scoreboard.teams ?? {}).sort((a, b) => a.order - b.order);
  const cards = teams.map(({ name, score }) => {
    const card = document.createElement("article");
    card.className = "score-card";
    const title = document.createElement("h3");
    title.textContent = name;
    const points = document.createElement("strong");
    points.className = "score-value";
    points.textContent = score;
    card.append(title, points);
    return card;
  });
  byId("joined-scores").replaceChildren(...cards);
}

function openRoom(code, name) {
  const url = new URL(location.href);
  url.search = "";
  url.searchParams.set("room", code);
  history.replaceState(null, "", url);
  byId("joined-as").textContent = `${name} · Room ${code}`;

  stopRoom?.();
  stopRoom = watchRoom(code, "tv", (scoreboard) => {
    if (!scoreboard) {
      showForm(code);
      status("This room is no longer available. · 房间已关闭。", true);
      return;
    }
    renderScores(scoreboard);
    portal.hidden = true;
    joined.hidden = false;
    status("");
  }, () => {
    showForm(code);
    status("Couldn’t connect to this room. · 无法连接房间。", true);
  });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (joinButton.disabled) return;
  const code = codeField.value.trim().toUpperCase();
  if (!roomCodePattern.test(code)) {
    status("Enter the eight-character code from your host. · 请输入八位房间码。", true);
    return;
  }
  joinButton.disabled = true;
  status("Joining… · 正在加入…");
  try {
    const name = await joinRoom(code, nameField.value);
    openRoom(code, name);
  } catch (error) {
    const denied = ["permission_denied", "permission-denied"].includes(String(error?.code ?? "").toLowerCase());
    status(denied ? "Couldn’t join. Ask your host to check the online rules in Firebase." : error.message, true);
  } finally {
    joinButton.disabled = false;
  }
});

async function start() {
  if (resumeCode || inviteCode) showForm(resumeCode || inviteCode);
  if (resumeCode && roomCodePattern.test(resumeCode)) {
    status("Rejoining… · 正在重新加入…");
    try {
      const nickname = await joinedNickname(resumeCode);
      if (nickname) openRoom(resumeCode, nickname);
      else status("");
    } catch {
      status("Enter your nickname to rejoin. · 请输入昵称重新加入。");
    }
  }
  joinButton.disabled = false;
}

start();
