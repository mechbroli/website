import { shufflePlayers } from "./imposter.js";

const tasks = [
  ["Speech", "Say “please” twice in one sentence."],
  ["Speech", "Use the word ‘probably’ three times in the same conversation."],
  ["Speech", "Sing aloud for five seconds."],
  ["Speech", "Work ‘technically’ into two different sentences."],
  ["Speech", "Use the same three-word phrase in two different conversations."],
  ["Movement", "Switch seats twice during the game."],
  ["Movement", "Give a thumbs-up three times."],
  ["Movement", "Put both hands on your head for three seconds."],
  ["Movement", "Stand up and sit back down twice."],
  ["Movement", "Cross your arms and hold the pose for ten seconds."],
  ["Interaction", "Say sorry to another player."],
  ["Interaction", "Get another player to give you a high five."],
  ["Interaction", "Get another player to repeat a word you just said."],
  ["Interaction", "Ask two different players for their opinion."],
  ["Interaction", "Get someone to ask you what you mean."]
];

export function startMystery(room, { id, story, count, clues, vote, detective, shuffled }) {
  if (room.scoreboard.round) return "Finish the current game before starting the mystery.";
  if (["playing", "voting"].includes(room.scoreboard.mystery?.stage)) return "The mystery is already running.";
  const eligible = Object.keys(room.roster ?? {}).filter((uid) => room.roster[uid].online);
  const players = shuffled.filter((uid) => eligible.includes(uid));
  if (players.length < 4) return "The mystery needs at least four joined players.";
  if (!story) return "Enter a short story for this mystery.";
  if (!Number.isInteger(count) || count < 2 || count > players.length - 2) {
    return "Choose at least two imposters and leave room for a detective and a civilian.";
  }
  const assignedDetective = detective && players.includes(detective) ? detective : players[0];
  const imposters = players.filter((uid) => uid !== assignedDetective).slice(0, count);
  const names = Object.fromEntries(players.map((uid) => [uid, room.roster[uid].name]));
  room.mysterySecret = { detective: assignedDetective, imposters, usedTasks: [] };
  room.mysteryCards = Object.fromEntries(players.map((uid) => [uid, {
    id,
    role: uid === assignedDetective ? "Detective" : imposters.includes(uid) ? "Imposter" : "Civilian"
  }]));
  room.scoreboard.mystery = { id, story, clues, vote, stage: "playing", names };
  delete room.ballots;
}

// Choose the shuffled order outside the Firebase transaction so retries deal the same tasks.
export function shuffledTasks() {
  return shufflePlayers(tasks.map((_, index) => index));
}

export function attachMissions(room, id, evidence, taskOrder) {
  const mystery = room.scoreboard.mystery;
  if (mystery?.stage === "voting") return "Finish the final vote before starting another game.";
  if (mystery?.stage !== "playing") return;
  const availableClues = [evidence.first, evidence.second].filter(Boolean);
  if (availableClues.length !== 2 || (mystery.clues === "guaranteed" && !evidence.main)) {
    return mystery.clues === "guaranteed" ? "Enter one guaranteed clue and two removable clues." : "Enter two removable clues.";
  }
  const secret = room.mysterySecret;
  const used = new Set(secret.usedTasks ?? []);
  const assigned = new Set();
  secret.lastTasks ??= {};
  const assignments = Object.fromEntries(secret.imposters.map((uid) => {
    const previous = secret.lastTasks[uid];
    const eligible = taskOrder.filter((index) => index !== previous);
    const index = eligible.find((item) => !used.has(item) && !assigned.has(item))
      ?? eligible.find((item) => !assigned.has(item)) ?? eligible[0];
    const [type, text] = tasks[index];
    assigned.add(index);
    secret.lastTasks[uid] = index;
    room.mysteryCards[uid].mission = { roundId: id, text };
    return [uid, { index, type, text }];
  }));
  const seen = new Set([...used, ...assigned]);
  secret.usedTasks = seen.size === tasks.length ? [...assigned] : [...seen];
  secret.pending = { id, assignments, availableClues };
  if (mystery.clues === "guaranteed") secret.pending.main = evidence.main;
}

export function resolveMissions(room, id, successful, game) {
  const secret = room.mysterySecret;
  const pending = secret?.pending;
  if (pending?.id !== id) return;
  const types = [...new Set(successful)].filter((uid) => pending.assignments[uid]).map((uid) => pending.assignments[uid].type);
  const clues = [pending.main, ...pending.availableClues.slice(0, Math.max(0, pending.availableClues.length - types.length))].filter(Boolean);
  const mystery = room.scoreboard.mystery;
  mystery.reports ??= {};
  const report = { game, success: types.length, number: Object.keys(mystery.reports).length + 1 };
  if (clues.length) report.clues = clues;
  mystery.reports[id] = report;
  if (types.length) {
    const card = room.mysteryCards[secret.detective];
    card.notes ??= {};
    card.notes[id] = { number: report.number, game, types };
  }
  for (const uid of secret.imposters) delete room.mysteryCards[uid].mission;
  delete secret.pending;
}

export function openMysteryVote(room) {
  if (room.scoreboard.round) return "Close the game and record its mission results first.";
  if (room.scoreboard.mystery?.stage !== "playing") return "This mystery isn’t accepting votes yet.";
  room.scoreboard.mystery.stage = "voting";
}

export function finishMysteryVote(room) {
  const mystery = room.scoreboard.mystery;
  if (mystery?.stage !== "voting") return "Voting is already closed.";
  const tallies = Object.fromEntries(Object.keys(mystery.names).map((uid) => [uid, 0]));
  let ballots = 0;
  for (const [uid, ballot] of Object.entries(room.ballots ?? {})) {
    if (!mystery.names[uid] || ballot.id !== mystery.id) continue;
    const picks = [ballot.first, ballot.second, ballot.third];
    if (new Set(picks).size !== 3 || !picks.every((pick) => mystery.names[pick] && pick !== uid)) continue;
    ballots++;
    picks.forEach((pick, index) => { tallies[pick] += mystery.vote === "ranked" ? 3 - index : 1; });
  }
  mystery.stage = "revealed";
  mystery.result = { tallies, ballots, imposters: room.mysterySecret.imposters };
  delete room.ballots;
}
