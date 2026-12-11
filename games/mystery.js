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

// How many games at the start of the lineup can't change: those already played, plus the one being played now.
export function lockedGames(room) {
  const mystery = room.scoreboard.mystery;
  if (!mystery) return 0;
  if (!["briefing", "playing"].includes(mystery.stage)) return mystery.lineup?.length ?? 0;
  const next = mystery.nextGame ?? 0;
  return next + (room.scoreboard.round && upcomingGame(mystery) === room.scoreboard.round.game ? 1 : 0);
}

export function updateLineup(room, lineup) {
  if (room.scoreboard.mode !== "mystery") return "The lineup is only for Mystery Night.";
  if (lineup.length > 30 || lineup.some((id) => !Object.hasOwn(catalog, id))) return "Choose up to 30 games from the game list.";
  const mystery = room.scoreboard.mystery;
  if (!mystery) {
    room.lineupDraft = lineup;
    return;
  }
  const locked = lockedGames(room);
  const current = mystery.lineup ?? [];
  if (locked >= current.length && lineup.length === current.length) return "The lineup can’t change now.";
  if (lineup.slice(0, locked).join() !== current.slice(0, locked).join()) return "Games already played (or being played) can’t be moved. Reload and try again.";
  mystery.lineup = lineup;
  mystery.nextGame ??= 0;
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

// Show a player's display name, with their real name when the two differ: "Bran (Brandon)".
export function mysteryName(player, guestList) {
  const real = player?.username ? guestList?.[player.username] : "";
  const name = player?.name ?? "Player";
  return real && real.toLowerCase() !== name.toLowerCase() ? `${name} (${real})`.slice(0, 40) : name;
}

// Each imposter's clues from the clue sheet: vague ones first, the sharpest last.
function clueStacks(room, imposters) {
  const bank = Object.entries(room.mysteryBank?.clues ?? {});
  const order = (key) => Number(key.slice(1)) || 0;
  return Object.fromEntries(imposters.map((uid) => {
    const username = room.roster[uid]?.username;
    const stack = username ? bank.filter(([, clue]) => clue.names?.includes?.(username) || Object.values(clue.names ?? {}).includes(username))
      .sort(([a, one], [b, two]) => one.level - two.level || order(a) - order(b)).map(([key]) => key) : [];
    return [uid, stack];
  }));
}

export function startMystery(room, { id, story, count, perGame = 1, vote, detective = "none", roles = "secret", chosen = [], shuffled }) {
  if (room.scoreboard.round) return "Finish the current game before starting the mystery.";
  if (room.scoreboard.mode === "regular") return "Create a Mystery Night room to use the mystery.";
  if (["briefing", "playing", "voting"].includes(room.scoreboard.mystery?.stage)) return "The mystery is already running.";
  const eligible = Object.keys(room.roster ?? {}).filter((uid) => room.roster[uid].online);
  const players = shuffled.filter((uid) => eligible.includes(uid));
  if (players.length < 3) return "The mystery needs at least three joined players.";
  if (!localText(story)) return "Enter a short story for this mystery.";
  const lineup = room.lineupDraft ?? [];
  if (room.scoreboard.mode === "mystery" && !lineup.length) return "Add at least one game to the lineup.";
  if (!Number.isInteger(perGame) || perGame < 0 || perGame > 3) return "Choose 0–3 clues per game.";
  let imposters;
  if (roles === "chosen") {
    imposters = players.filter((uid) => chosen.includes(uid));
    if (!imposters.length) return "Tick at least one imposter.";
  }
  let assignedDetective = null;
  if (detective === "random") assignedDetective = players.find((uid) => !imposters?.includes(uid)) ?? null;
  else if (detective && detective !== "none") {
    if (!players.includes(detective)) return "Choose a joined detective.";
    if (imposters?.includes(detective)) return "The detective can’t also be an imposter.";
    assignedDetective = detective;
  }
  if (!imposters) {
    if (!Number.isInteger(count) || count < 1) return "Choose at least one imposter.";
    imposters = players.filter((uid) => uid !== assignedDetective).slice(0, count);
  }
  const civilians = players.filter((uid) => uid !== assignedDetective && !imposters.includes(uid));
  if (!civilians.length) return "Leave at least one civilian: choose fewer imposters.";
  const guestList = room.scoreboard.guestList;
  const names = Object.fromEntries(players.map((uid) => [uid, mysteryName(room.roster[uid], guestList)]));
  room.mysterySecret = { imposters, usedTasks: [], stacks: clueStacks(room, imposters), turn: 0 };
  if (assignedDetective) room.mysterySecret.detective = assignedDetective;
  room.mysteryCards = Object.fromEntries(players.map((uid) => [uid, {
    id,
    role: uid === assignedDetective ? "Detective" : imposters.includes(uid) ? "Imposter" : "Civilian"
  }]));
  const fromSheet = Object.keys(room.mysteryBank?.clues ?? {}).length > 0;
  room.scoreboard.mystery = { id, story, clues: fromSheet ? "sheet" : "written", perGame, vote, roles, stage: "briefing", names };
  if (lineup.length) {
    room.scoreboard.mystery.lineup = lineup;
    room.scoreboard.mystery.nextGame = 0;
  }
  delete room.lineupDraft;
  delete room.ballots;
  delete room.taskReports;
}

// Take the next unused clue about one imposter, or null when their stack is empty.
function takeClue(secret, uid, bank) {
  secret.usedClues ??= [];
  const key = (secret.stacks?.[uid] ?? []).find((item) => !secret.usedClues.includes(item) && bank[item]);
  if (!key) return null;
  secret.usedClues.push(key);
  return bank[key].text;
}

// Release up to `count` clues from the sheet, taking turns between imposters.
function releaseFromSheet(room, count) {
  const secret = room.mysterySecret;
  const bank = room.mysteryBank?.clues ?? {};
  const released = [];
  const imposters = secret.imposters ?? [];
  for (let given = 0; given < count; given++) {
    let clue = null;
    for (let tries = 0; tries < imposters.length && !clue; tries++) {
      const uid = imposters[(secret.turn ?? 0) % imposters.length];
      secret.turn = (secret.turn ?? 0) + 1;
      clue = takeClue(secret, uid, bank);
    }
    if (!clue) break;
    released.push(clue);
  }
  return released;
}

function nextReport(mystery) {
  mystery.reports ??= {};
  return Object.keys(mystery.reports).length + 1;
}

// Release the next clue from the sheet right now, between games.
export function releaseNextClue(room, id, now) {
  const mystery = room.scoreboard.mystery;
  if (mystery?.stage !== "playing") return "Clues can be released while the mystery is being played.";
  if (mystery.clues !== "sheet") return "This mystery has no clue sheet. Use “Add a clue” instead.";
  const clues = releaseFromSheet(room, 1);
  if (!clues.length) return "There are no clues left on the sheet for the imposters.";
  mystery.reports[id] = { game: "Bonus clue", bonus: true, number: nextReport(mystery), clues, success: 0, destroyed: 0, at: now };
}

// A clue the host writes on the spot.
export function addBonusClue(room, id, text, now) {
  const mystery = room.scoreboard.mystery;
  if (mystery?.stage !== "playing") return "Clues can be added while the mystery is being played.";
  if (!localText(text)) return "Write the clue first.";
  mystery.reports[id] = { game: "Bonus clue", bonus: true, number: nextReport(mystery), clues: [text], success: 0, destroyed: 0, at: now };
}

// Choose the shuffled order outside the Firebase transaction so retries deal the same tasks.
export function shuffledTasks() {
  return shufflePlayers(tasks.map((_, index) => index));
}

export function attachMissions(room, id, game, taskOrder) {
  const mystery = room.scoreboard.mystery;
  if (room.scoreboard.mode === "mystery" && !mystery) return "Start the mystery briefing first.";
  if (mystery?.stage === "briefing") return "Open the game lineup after the briefing.";
  if (mystery?.stage === "voting") return "Finish the final vote before starting another game.";
  if (mystery?.stage !== "playing") return;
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
  secret.pending = { id, assignments };
  // Clues written in advance for this lineup slot are used when there's no clue sheet.
  const written = upcomingGame(mystery) === game ? room.mysteryClues?.[mystery.nextGame] : null;
  const writtenClues = Object.values(written ?? {}).filter((clue) => localText(clue));
  if (writtenClues.length) secret.pending.written = writtenClues;
  delete room.taskReports;
}

// Imposters who said on their phone that they finished their secret task this game.
export function reportedTasks(room, id) {
  return Object.entries(room.taskReports ?? {}).filter(([uid, roundId]) => roundId === id && room.mysterySecret?.pending?.assignments?.[uid]).map(([uid]) => uid);
}

// After a game: each successful secret task destroys a clue, then the rest are recovered.
export function resolveMissions(room, id, successful, game, gameId) {
  const secret = room.mysterySecret;
  const pending = secret?.pending;
  if (pending?.id !== id) return;
  const winners = [...new Set(successful ?? reportedTasks(room, id))].filter((uid) => pending.assignments[uid]);
  const types = winners.map((uid) => pending.assignments[uid].type);
  const mystery = room.scoreboard.mystery;
  let clues;
  let destroyed;
  if (mystery.clues === "sheet") {
    // Draw this game's clues, then each finished secret task destroys one of them for good.
    const drawn = releaseFromSheet(room, mystery.perGame ?? 1);
    destroyed = Math.min(types.length, drawn.length);
    clues = drawn.slice(0, drawn.length - destroyed);
  } else {
    const written = pending.written ?? [];
    destroyed = Math.min(types.length, written.length);
    clues = written.slice(0, written.length - destroyed);
  }
  const played = Object.values(mystery.reports ?? {}).filter((report) => !report.bonus).length + 1;
  const report = { game, gameId, success: types.length, destroyed, number: nextReport(mystery), round: played, at: Date.now() };
  if (clues.length) report.clues = clues;
  mystery.reports[id] = report;
  if (types.length && secret.detective) {
    const card = room.mysteryCards[secret.detective];
    card.notes ??= {};
    card.notes[id] = { number: played, game, gameId, types };
  }
  for (const uid of secret.imposters) delete room.mysteryCards[uid].mission;
  delete secret.pending;
  delete room.taskReports;
  if (upcomingGame(mystery) === gameId) mystery.nextGame += 1;
}

export function openMysteryVote(room) {
  if (room.scoreboard.round) return "Close the game and record its mission results first.";
  if (room.scoreboard.mystery?.stage !== "playing") return "This mystery isn’t accepting votes yet.";
  if (upcomingGame(room.scoreboard.mystery)) return "Finish or skip the remaining games in the lineup." ;
  room.scoreboard.mystery.stage = "voting";
}

// Each ballot ranks up to three suspects, fewer in a small game.
export function ballotSize(mystery) {
  return Math.min(3, Object.keys(mystery?.names ?? {}).length - 1);
}

export function finishMysteryVote(room) {
  const mystery = room.scoreboard.mystery;
  if (mystery?.stage !== "voting") return "Voting is already closed.";
  const tallies = Object.fromEntries(Object.keys(mystery.names).map((uid) => [uid, 0]));
  let ballots = 0;
  for (const [uid, ballot] of Object.entries(room.ballots ?? {})) {
    if (!mystery.names[uid] || ballot.id !== mystery.id) continue;
    const picks = [ballot.first, ballot.second, ballot.third].filter(Boolean);
    if (picks.length !== ballotSize(mystery) || new Set(picks).size !== picks.length || !picks.every((pick) => mystery.names[pick] && pick !== uid)) continue;
    ballots++;
    picks.forEach((pick, index) => { tallies[pick] += mystery.vote === "ranked" ? 3 - index : 1; });
  }
  mystery.stage = "revealed";
  mystery.result = { tallies, ballots, imposters: room.mysterySecret.imposters };
  delete room.ballots;
}
