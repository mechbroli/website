import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { child, get, getDatabase, onValue, ref, runTransaction, serverTimestamp, set, update } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

const app = initializeApp({
  apiKey: "AIzaSyCiFmKjoubfKJTyzE2AAh3U7_bJ8kwgrM8",
  authDomain: "game-night-fam.firebaseapp.com",
  databaseURL: "https://game-night-fam-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "game-night-fam",
  appId: "1:647618160421:web:e92c5bb99f1242ce14dccc"
});
const auth = getAuth(app);
const database = getDatabase(app);
export const roomCodePattern = /^[A-Z0-9]{4,10}$/;
let userPromise;

function validateCode(code) {
  if (!roomCodePattern.test(code)) throw new Error("That room code is invalid. · 房间码无效。");
}

function roomRef(code) {
  validateCode(code);
  return ref(database, `gameNightRooms/${code}`);
}

export function connect() {
  userPromise ??= auth.authStateReady()
    .then(async () => auth.currentUser ?? (await signInAnonymously(auth)).user)
    .catch((error) => {
      userPromise = undefined;
      throw error;
    });
  return userPromise;
}

export function watchConnection(callback) {
  return onValue(ref(database, ".info/connected"), (snapshot) => callback(snapshot.val() === true));
}

export async function createRoom(title, mode = "regular", customCode = "", group = null) {
  const user = await connect();
  const custom = customCode.trim().toUpperCase();
  if (custom) validateCode(custom);
  const createdAt = Date.now();
  const sessionId = crypto.randomUUID();
  const scoreboard = {
    sessionId, title, mode,
    teams: {
      red: { name: "Red Team", score: 0, order: 1 },
      blue: { name: "Blue Team", score: 0, order: 2 }
    }
  };
  if (group?.guests && Object.keys(group.guests).length) scoreboard.guestList = group.guests;
  const fresh = { host: user.uid, createdAt, lastActiveAt: serverTimestamp(), scoreboard };
  if (group?.clues && Object.keys(group.clues).length) fresh.mysteryBank = { clues: group.clues };
  // New rooms get a simple 4-digit code. If one is taken (or belongs to someone else), try another.
  for (let attempt = 0; attempt < (custom ? 1 : 25); attempt++) {
    const code = custom || String(crypto.getRandomValues(new Uint32Array(1))[0] % 9000 + 1000);
    const result = await runTransaction(roomRef(code), (current) => {
      if (current) return;
      return fresh;
    }, { applyLocally: false }).catch((error) => {
      if (/permission.denied/i.test(String(error.code ?? error.message))) return { committed: false };
      throw error;
    });
    if (result.committed) return code;
  }
  throw new Error(custom ? "That room code is already in use. · 此房间码已被使用。" : "Couldn’t find a free room code. Try again. · 请重试。");
}

export async function endRoom(code) {
  await connect();
  validateCode(code);
  return update(ref(database), {
    [`gameNightRooms/${code}`]: null,
    [`gameNightGuests/${code}`]: null
  });
}

export function watchRoom(code, view, receive, reject) {
  const room = roomRef(code);
  const target = view === "tv" ? child(room, "scoreboard") : room;
  return onValue(target, (snapshot) => receive(snapshot.val()), reject);
}

function guestsRef(code) {
  validateCode(code);
  return ref(database, `gameNightGuests/${code}`);
}

export function watchGuests(code, receive, reject) {
  return onValue(guestsRef(code), (snapshot) => receive(snapshot.val() ?? {}), reject);
}

export async function joinRoom(code, nickname, username = "") {
  const name = nickname.trim();
  if (!name || name.length > 24) throw new Error("Enter a nickname with 1–24 characters. · 请输入昵称。");
  const room = roomRef(code);
  const user = await connect();
  const scoreboard = (await get(child(room, "scoreboard"))).val();
  if (!scoreboard) throw new Error("No room matches that code. · 找不到该房间。");
  const membership = child(guestsRef(code), user.uid);
  const existing = (await get(membership)).val();
  if (existing) return { uid: user.uid, name: guestName(existing), username: existing.username, sessionId: scoreboard.sessionId };
  const listed = username && scoreboard.guestList?.[username];
  if (scoreboard.mode === "mystery" && scoreboard.mystery && !listed) {
    throw new Error("This mystery has already begun. · 推理之夜已经开始。");
  }
  const entry = { name, joinedAt: serverTimestamp() };
  if (listed) entry.username = username;
  const result = await runTransaction(membership, (current) => current ?? entry, { applyLocally: false });
  if (!result.committed) throw new Error("Couldn’t join this room. · 无法加入房间。");
  return { uid: user.uid, name: guestName(result.snapshot.val()), username: result.snapshot.val()?.username, sessionId: scoreboard.sessionId };
}

export function guestName(guest) {
  return typeof guest === "string" ? guest : guest?.name;
}

// Change this phone's display name. The host page copies it to the roster.
export async function renameGuest(code, nickname) {
  const name = nickname.trim();
  if (!name || name.length > 24) throw new Error("Enter a display name with 1–24 characters. · 请输入 1–24 个字符的昵称。");
  const user = await connect();
  await set(child(guestsRef(code), `${user.uid}/name`), name);
  return name;
}

export async function joinedPlayer(code) {
  const user = await connect();
  const guest = (await get(child(guestsRef(code), user.uid))).val();
  const name = guestName(guest);
  return name ? { uid: user.uid, name, username: guest?.username } : null;
}

export async function readScoreboard(code) {
  await connect();
  return (await get(child(roomRef(code), "scoreboard"))).val();
}

export function watchRoster(code, receive, reject) {
  return onValue(child(roomRef(code), "roster"), (snapshot) => receive(snapshot.val() ?? {}), reject);
}

export function watchTeamRequest(code, uid, receive, reject) {
  return onValue(child(roomRef(code), `teamRequests/${uid}`), (snapshot) => receive(snapshot.val()), reject);
}

export function watchPlayerCard(code, uid, receive, reject) {
  return onValue(child(roomRef(code), `imposter/cards/${uid}`), (snapshot) => receive(snapshot.val()), reject);
}

export async function requestTeam(code, teamId) {
  const { uid } = await connect();
  return set(child(roomRef(code), `teamRequests/${uid}`), teamId || null);
}

export function orderedTeams(scoreboard) {
  return Object.entries(scoreboard?.teams ?? {}).sort(([, a], [, b]) => a.order - b.order);
}

export async function changeRoom(code, transform) {
  let reason = "This room is no longer available.";
  const result = await runTransaction(roomRef(code), (current) => {
    if (!current) return;
    const error = transform(current);
    if (error) {
      reason = error;
      return;
    }
    if (current.cleanupClaim) {
      reason = "This session has expired.";
      return;
    }
    current.lastActiveAt = serverTimestamp();
    return current;
  }, { applyLocally: false });
  if (!result.committed) throw new Error(reason);
}

export function recordPoints(room, { id, teamId, amount, reason }) {
  const team = room.scoreboard.teams?.[teamId];
  if (!team) return "Choose an existing team.";
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 999) return "Enter a whole number from −999 to 999, excluding zero.";
  if (Math.abs(team.score + amount) > 9999) return "A team’s total must stay between −9999 and 9999.";
  if (room.history?.[id]) return "This entry was already recorded.";
  const order = (room.pointOrder ?? 0) + 1;
  team.score += amount;
  room.pointOrder = order;
  room.history ??= {};
  room.history[id] = { teamId, teamName: team.name, amount, reason, order };
}

export function latestEntries(room) {
  return Object.entries(room.history ?? {}).sort(([, a], [, b]) => b.order - a.order);
}

export function undoPoints(room, expectedId) {
  const latest = latestEntries(room)[0];
  if (!latest || latest[0] !== expectedId) return "The points changed in another tab. Check the latest entry before undoing.";
  const [id, entry] = latest;
  const team = room.scoreboard.teams?.[entry.teamId];
  if (!team) return "The team for that entry is missing.";
  team.score -= entry.amount;
  delete room.history[id];
}

export function watchRoomDetail(code, path, receive, reject) {
  return onValue(child(roomRef(code), path), (snapshot) => receive(snapshot.val()), reject);
}

export async function savePlayerData(code, kind, value) {
  const { uid } = await connect();
  return set(child(roomRef(code), `${kind}/${uid}`), value);
}


export async function nominateLeader(code, uid) {
  return savePlayerData(code, "nominations", uid || null);
}

export async function sendLetter(code, letter) {
  const { uid } = await connect();
  const id = crypto.randomUUID();
  await set(child(roomRef(code), `outbox/${uid}/${id}`), { ...letter, sentAt: serverTimestamp() });
  return id;
}

// Move a player to a new phone: their team, bubble, mystery role, letters and votes follow them.
export function transferPlayer(room, from, to, guest) {
  if (room.scoreboard.round) return "Finish the current game before moving a player to a new phone.";
  const player = room.roster?.[from];
  if (!player) return "That player has already moved.";
  if (room.roster[to]) return "This phone is already playing as someone else.";
  room.roster[to] = { ...player, online: true };
  if (guest?.username) room.roster[to].username = guest.username;
  delete room.roster[from];
  for (const path of ["profiles", "mysteryCards", "mail", "letterStatus", "teamRequests", "ballots", "taskReports"]) {
    if (room[path]?.[from] === undefined) continue;
    room[path][to] = room[path][from];
    delete room[path][from];
  }
  const secret = room.mysterySecret;
  if (secret) {
    if (secret.detective === from) secret.detective = to;
    secret.imposters = (secret.imposters ?? []).map((uid) => uid === from ? to : uid);
    for (const holder of [secret.stacks, secret.lastTasks, secret.pending?.assignments]) {
      if (holder?.[from] === undefined) continue;
      holder[to] = holder[from];
      delete holder[from];
    }
  }
  const names = room.scoreboard.mystery?.names;
  if (names?.[from]) {
    names[to] = names[from];
    delete names[from];
  }
  room.replaced ??= {};
  room.replaced[from] = to;
}

// A device opening a co-host link claims a spot with the link's one-time token.
export async function claimCohost(code, token) {
  const { uid } = await connect();
  await set(child(roomRef(code), `cohosts/${uid}`), token);
  return uid;
}

export async function currentUid() {
  return (await connect()).uid;
}

export async function readRoomDetail(code, path) {
  await connect();
  return (await get(child(roomRef(code), path))).val();
}

// Firebase fills this in with its own clock when the write arrives (used to settle who buzzed first).
export const serverNow = () => serverTimestamp();
