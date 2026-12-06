import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { child, get, getDatabase, onValue, ref, runTransaction, serverTimestamp, set } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

const app = initializeApp({
  apiKey: "AIzaSyCiFmKjoubfKJTyzE2AAh3U7_bJ8kwgrM8",
  authDomain: "game-night-fam.firebaseapp.com",
  databaseURL: "https://game-night-fam-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "game-night-fam",
  appId: "1:647618160421:web:e92c5bb99f1242ce14dccc"
});
const auth = getAuth(app);
const database = getDatabase(app);
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const roomCodePattern = /^[A-HJ-NP-Z2-9]{8}$/;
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

export async function createRoom(title) {
  const user = await connect();
  const code = Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => alphabet[byte % alphabet.length]).join("");
  const createdAt = Date.now();
  const result = await runTransaction(roomRef(code), (current) => {
    if (current) return;
    return {
      host: user.uid,
      createdAt,
      scoreboard: {
        title,
        teams: {
          red: { name: "Red Team", score: 0, order: 1 },
          blue: { name: "Blue Team", score: 0, order: 2 }
        }
      }
    };
  }, { applyLocally: false });
  if (!result.committed) throw new Error("Couldn’t reserve that code. Try creating the room again.");
  return code;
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

export async function joinRoom(code, nickname) {
  const name = nickname.trim();
  if (!name || name.length > 24) throw new Error("Enter a nickname with 1–24 characters. · 请输入昵称。");
  const room = roomRef(code);
  const user = await connect();
  if (!(await get(child(room, "scoreboard"))).exists()) {
    throw new Error("No room matches that code. · 找不到该房间。");
  }
  const membership = child(guestsRef(code), user.uid);
  const result = await runTransaction(membership, (current) => current ?? { name, joinedAt: serverTimestamp() }, { applyLocally: false });
  if (!result.committed) throw new Error("Couldn’t join this room. · 无法加入房间。");
  return { uid: user.uid, name: guestName(result.snapshot.val()) };
}

export function guestName(guest) {
  return typeof guest === "string" ? guest : guest?.name;
}

export async function joinedPlayer(code) {
  const user = await connect();
  const name = guestName((await get(child(guestsRef(code), user.uid))).val());
  return name ? { uid: user.uid, name } : null;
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
