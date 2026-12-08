import { catalog, localText } from "./catalog.js";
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

const taskChinese = [
  "在一句话里说两次「请」或 please。", "在同一次对话中说三次「大概」。", "大声唱歌五秒钟。",
  "在两句不同的话里用「严格来说」。", "在两次不同的对话中重复同一句短语。",
  "在游戏中换两次座位。", "竖起大拇指三次。", "把双手放在头上三秒钟。", "站起来再坐下，两次。", "双臂交叉保持十秒。",
  "向另一位玩家道歉。", "让另一位玩家和你击掌。", "让另一位玩家重复你刚说的词。",
  "问两位不同的玩家有什么看法。", "让别人问你是什么意思。"
];

export function upcomingGame(mystery) {
  return mystery?.lineup?.[mystery.nextGame ?? 0];
}

export function updateLineup(room, lineup) {
  if (room.scoreboard.mode !== "mystery" || room.scoreboard.mystery) return "Edit the lineup before starting the mystery.";
  if (lineup.length > 30 || lineup.some((id) => !Object.hasOwn(catalog, id))) return "Choose up to 30 games from the game list.";
  room.lineupDraft = lineup;
}

export function beginMysteryGames(room) {
  if (room.scoreboard.mystery?.stage !== "briefing") return "The briefing is already closed.";
  room.scoreboard.mystery.stage = "playing";
}

export function skipMysteryGame(room, index) {
  const mystery = room.scoreboard.mystery;
  if (room.scoreboard.round || mystery?.stage !== "playing" || mystery.nextGame !== index || !upcomingGame(mystery)) {
    return "The lineup has already moved on.";
  }
  mystery.nextGame += 1;
}

export function startMystery(room, { id, story, count, clues, vote, detective, shuffled }) {
  if (room.scoreboard.round) return "Finish the current game before starting the mystery.";
  if (room.scoreboard.mode === "regular") return "Create a Mystery Night room to use the mystery.";
  if (["briefing", "playing", "voting"].includes(room.scoreboard.mystery?.stage)) return "The mystery is already running.";
  const eligible = Object.keys(room.roster ?? {}).filter((uid) => room.roster[uid].online);
  const players = shuffled.filter((uid) => eligible.includes(uid));
  if (players.length < 4) return "The mystery needs at least four joined players.";
  if (!localText(story)) return "Enter a short story for this mystery.";
  const lineup = room.lineupDraft ?? [];
  if (room.scoreboard.mode === "mystery" && !lineup.length) return "Add at least one game to the lineup.";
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
  room.scoreboard.mystery = { id, story, clues, vote, stage: "briefing", names };
  if (lineup.length) {
    room.scoreboard.mystery.lineup = lineup;
    room.scoreboard.mystery.nextGame = 0;
  }
  delete room.lineupDraft;
  delete room.ballots;
}

// Choose the shuffled order outside the Firebase transaction so retries deal the same tasks.
export function shuffledTasks() {
  return shufflePlayers(tasks.map((_, index) => index));
}

export function attachMissions(room, id, evidence, taskOrder) {
  const mystery = room.scoreboard.mystery;
  if (room.scoreboard.mode === "mystery" && !mystery) return "Start the mystery briefing first.";
  if (mystery?.stage === "briefing") return "Open the game lineup after the briefing.";
  if (mystery?.stage === "voting") return "Finish the final vote before starting another game.";
  if (mystery?.stage !== "playing") return;
  const availableClues = [evidence.first, evidence.second].filter((clue) => localText(clue));
  if (availableClues.length !== 2 || (mystery.clues === "guaranteed" && !localText(evidence.main))) {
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
    room.mysteryCards[uid].mission = { roundId: id, text: { en: text, zh: taskChinese[index] } };
    return [uid, { index, type, text }];
  }));
  const seen = new Set([...used, ...assigned]);
  secret.usedTasks = seen.size === tasks.length ? [...assigned] : [...seen];
  secret.pending = { id, assignments, availableClues };
  if (mystery.clues === "guaranteed") secret.pending.main = evidence.main;
}

export function resolveMissions(room, id, successful, game, gameId) {
  const secret = room.mysterySecret;
  const pending = secret?.pending;
  if (pending?.id !== id) return;
  const types = [...new Set(successful)].filter((uid) => pending.assignments[uid]).map((uid) => pending.assignments[uid].type);
  const clues = [pending.main, ...pending.availableClues.slice(0, Math.max(0, pending.availableClues.length - types.length))].filter(Boolean);
  const mystery = room.scoreboard.mystery;
  mystery.reports ??= {};
  const destroyed = Math.min(types.length, pending.availableClues.length);
  const report = { game, gameId, success: types.length, destroyed, number: Object.keys(mystery.reports).length + 1, at: Date.now() };
  if (clues.length) report.clues = clues;
  mystery.reports[id] = report;
  if (types.length) {
    const card = room.mysteryCards[secret.detective];
    card.notes ??= {};
    card.notes[id] = { number: report.number, game, gameId, types };
  }
  for (const uid of secret.imposters) delete room.mysteryCards[uid].mission;
  delete secret.pending;
  if (upcomingGame(mystery) === gameId) mystery.nextGame += 1;
}

export function openMysteryVote(room) {
  if (room.scoreboard.round) return "Close the game and record its mission results first.";
  if (room.scoreboard.mystery?.stage !== "playing") return "This mystery isn’t accepting votes yet.";
  if (upcomingGame(room.scoreboard.mystery)) return "Finish or skip the remaining games in the lineup." ;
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
