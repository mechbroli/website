import { decks } from "./decks.js";
import { canProcessParty, controlParty, partyGames, processParty, startParty } from "./party-games.js";
import { shufflePlayers } from "./imposter.js";
import { attachMissions, resolveMissions, upcomingGame } from "./mystery.js";
import { catalog, gameName, interactiveGames, localText, translationDecks } from "./catalog.js";

export const games = Object.fromEntries(Object.keys(catalog).map((id) => [id, gameName(id)]));

export const charadeDecks = {
  actions: "Actions · 动作", any: "Mixed · 混合", sayings: "English sayings · 英语俗语",
  idioms: "Chengyu · 成语", films: "Films · 电影", pinyin: "Pinyin · 拼音猜词"
};

export const whispersModes = {
  actions: "Actions · 动作", recital: "Recital · 独白", sfx: "Sound effects · 音效"
};

const colours = ["red", "blue"];
const otherColour = (colour) => colour === "red" ? "blue" : "red";
const pool = [2, 3, 4, 5, 6, 7, 8, 9, 10];
const values = (object) => Object.values(object ?? {});
const nameOf = (round, uid) => round.players[uid]?.name ?? "Player";

export function prepareGame(game, options) {
  if (game === "codenames") {
    const start = shufflePlayers(colours)[0];
    return {
      start,
      words: shufflePlayers(decks.codeWords),
      roles: shufflePlayers([...Array(5).fill("red"), ...Array(5).fill("blue"), start, ...Array(4).fill("neutral"), "loss"])
    };
  }
  if (game === "translation") {
    const chosen = options.topic === "all" ? Object.values(translationDecks) : [translationDecks[options.topic]].filter(Boolean);
    // Only a slice of each shuffled deck is stored with the round, which keeps every room save small.
    return Object.fromEntries(["en", "zh"].map((language) =>
      [language, shufflePlayers(chosen.flatMap((deck) => deck[language])).slice(0, 80)]));
  }
  if (game === "crops") return { pots: Array.from({ length: 6 }, () => shufflePlayers(pool)) };
  if (game === "heads") return { cards: shufflePlayers(decks.heads).slice(0, 40) };
  if (game === "charades") {
    const deck = options.theme === "any"
      ? [...decks.actions, ...decks.sayings, ...decks.idioms, ...decks.films] : decks[options.theme];
    return { deck: shufflePlayers(deck ?? []) };
  }
  if (game === "whispers") return { deck: shufflePlayers(decks[options.mode] ?? []) };
  return {};
}

export function gameTeams(room) {
  const active = new Set(values(room.roster).filter(({ online }) => online).map(({ teamId }) => teamId));
  return Object.entries(room.scoreboard.teams ?? {})
    .filter(([id]) => active.has(id))
    .sort(([, a], [, b]) => a.order - b.order);
}

function activePlayers(room) {
  return Object.fromEntries(Object.entries(room.roster ?? {}).filter(([, record]) => record.online)
    .sort(([, a], [, b]) => (a.seat ?? 0) - (b.seat ?? 0))
    .map(([uid, { name, teamId }]) => [uid, { name, teamId }]));
}

function memberIds(round, team) {
  return Object.keys(round.players).filter((uid) => round.players[uid].teamId === team);
}

function startImposter(room, round, secret, options) {
  const { word, decoy, count, order } = options;
  const players = order.filter((uid) => round.players[uid]);
  if (!word || (decoy && decoy.toLowerCase() === word.toLowerCase())) return "Enter a secret word and use a different clue word for imposters.";
  if (!Number.isInteger(count) || count < 1 || count >= players.length) return "Leave at least one player on the secret word.";
  Object.assign(secret, { word, imposters: players.slice(0, count) });
  round.stage = "clues";
  for (const uid of players) {
    const imposter = secret.imposters.includes(uid);
    const wordToShow = imposter ? decoy : word;
    const card = { id: round.id, role: imposter ? "Imposter" : "Civilian" };
    if (wordToShow) card.prompt = [wordToShow];
    room.gameCards[uid] = card;
  }
}

function startCodenames(room, round, secret, options, seed) {
  const { red, blue, redLead, blueLead } = options;
  if (!red || !blue || red === blue || !redLead || !blueLead ||
      round.players[redLead]?.teamId !== red || round.players[blueLead]?.teamId !== blue ||
      memberIds(round, red).length < 2 || memberIds(round, blue).length < 2) {
    return "Choose two different teams with at least one clue-giver and one guesser each.";
  }
  const seen = new Set(room.deckHistory?.codenames ?? []);
  const words = seed.words.filter(([word]) => !seen.has(word));
  const board = (words.length >= 16 ? words : seed.words).slice(0, 16);
  room.deckHistory ??= {};
  room.deckHistory.codenames = [...(words.length >= 16 ? seen : []), ...board.map(([word]) => word)];
  Object.assign(round, { teams: { red, blue }, leaders: { red: redLead, blue: blueLead }, words: board,
    left: { red: seed.start === "red" ? 6 : 5, blue: seed.start === "blue" ? 6 : 5 },
    turn: seed.start, stage: "clue" });
  secret.roles = seed.roles;
  for (const [uid, player] of Object.entries(round.players)) {
    const colour = colours.find((item) => round.teams[item] === player.teamId);
    const leader = round.leaders[colour] === uid;
    room.gameCards[uid] = { id: round.id, role: colour ? (leader ? "Clue-giver" : "Guesser") : "Spectator" };
    if (leader) room.gameCards[uid].key = seed.roles;
  }
}

function startCrops(room, round, secret, seed) {
  const teams = gameTeams(room);
  if (teams.length < 2 || teams.length > 6) return "Crops needs two to six teams with a joined player on each.";
  round.teams = Object.fromEntries(teams.map(([id, { name }]) => [id, name]));
  round.captains = Object.fromEntries(teams.map(([id]) => [id, memberIds(round, id)[0]]));
  round.balances = Object.fromEntries(teams.map(([id]) => [id, 0]));
  round.step = 0;
  secret.pots = seed.pots;
  nextPots(round, secret);
  for (const [uid, player] of Object.entries(round.players)) {
    room.gameCards[uid] = { id: round.id, role: round.captains[player.teamId] === uid ? "Team captain" : "Teammate" };
  }
}

function nextPots(round, secret) {
  round.phase = round.step < 3 ? 1 : 2;
  round.pots = secret.pots[round.step].slice(0, round.phase === 1 ? Math.max(2, Object.keys(round.teams).length - 1) : 1);
  round.stage = "choosing";
}

function startActing(room, round, secret, options, seed, now) {
  const team = options.team;
  const players = memberIds(round, team);
  if (players.length < 2) return "Choose a team with at least two joined players.";
  if (!seed.deck.length) return "Choose an available prompt deck.";
  const seen = new Set(room.deckHistory?.[round.game] ?? []);
  secret.deck = seed.deck.filter((card) => !seen.has(card[0]));
  if (!secret.deck.length) {
    secret.deck = seed.deck;
    room.deckHistory[round.game] = [];
  }
  round.team = team;
  round.mode = options.mode;
  round.passLimit = passLimit(options);
  if (round.game === "charades") {
    const actor = players.includes(options.actor) ? options.actor : players[0];
    Object.assign(round, { actor, lineup: players.filter((uid) => uid !== actor), step: 0, stage: "acting",
      passed: 0, correct: 0, deadline: now + 60000 });
  } else {
    Object.assign(round, { lineup: players, step: 0, stage: "passing" });
    secret.language = options.language;
  }
  drawActingCard(room, round, secret);
}

function drawActingCard(room, round, secret) {
  const next = secret.deck?.shift();
  if (next) {
    secret.prompt = next;
    room.deckHistory ??= {};
    room.deckHistory[round.game] = [...(room.deckHistory[round.game] ?? []), next[0]];
  }
  for (const uid of Object.keys(round.players)) {
    let role = "Spectator";
    if (round.game === "charades") {
      if (uid === round.actor) role = "Actor";
      else if (round.lineup.includes(uid)) role = round.mode === "classic" || uid === round.lineup[round.step] ? "Guesser" : "Waiting guesser";
    } else if (round.lineup.includes(uid)) role = uid === round.lineup.at(-1) ? "Final guesser" : "Relay player";
    const card = { id: round.id, role };
    if (next && uid === (round.actor ?? round.lineup[0])) {
      card.prompt = round.mode === "recital" ? [next[secret.language === "zh" ? 1 : 0]] : next;
    }
    room.gameCards[uid] = card;
  }
  if (!next) completeRound(round);
}

function completeRound(round, winner) {
  round.stage = "complete";
  if (winner) round.winner = winner;
}

function startTableGame(room, round, secret, options) {
  round.kind = "table";
  round.stage = "playing";
  if (localText(options.shared)) round.shared = options.shared;
  const recipient = options.recipient;
  if (recipient && Object.hasOwn(round.players, recipient) && localText(options.privatePrompt)) {
    room.gameCards[recipient] = { id: round.id, role: "Performer", localizedPrompt: options.privatePrompt };
    round.recipientName = round.players[recipient].name;
  }
}

function startTranslation(room, round, secret, options, seed, now) {
  if (!Object.hasOwn(round.players, options.lead)) return "Choose a joined clue-giver.";
  if (!room.scoreboard.teams?.[options.team]) return "Choose the playing team.";
  if (options.mode === "versus" && (options.otherTeam === options.team || !room.scoreboard.teams[options.otherTeam])) {
    return "Choose two different teams for Head-to-head.";
  }
  Object.assign(round, { stage: "playing", lead: options.lead, mode: options.mode, passed: 0, cardNumber: 0,
    teams: { first: options.team }, points: { first: 0 }, passLimit: passLimit(options) });
  if (options.mode === "timed") round.deadline = now + 60000;
  else {
    round.teams.second = options.otherTeam;
    round.points.second = 0;
  }
  secret.direction = options.direction;
  secret.decks = seed;
  drawTranslation(room, round, secret);
}

function drawTranslation(room, round, secret) {
  let source = secret.direction === "alternate" ? (round.cardNumber % 2 ? "en" : "zh") : secret.direction;
  const other = source === "zh" ? "en" : "zh";
  const used = new Set(room.deckHistory?.translation ?? []);
  let prompt = secret.decks[source]?.find((text) => !used.has(text));
  if (!prompt && secret.direction === "alternate") {
    source = other;
    prompt = secret.decks[source]?.find((text) => !used.has(text));
  }
  if (!prompt) {
    if (round.cardNumber) {
      completeRound(round);
      return;
    }
    used.clear();
    prompt = secret.decks[source]?.[0];
  }
  room.deckHistory ??= {};
  room.deckHistory.translation = [...used, prompt];
  round.cardNumber += 1;
  round.source = source;
  room.gameCards[round.lead] = { id: round.id, role: "Clue-giver", prompt: [prompt] };
}

// Passes per turn, set by the host: a number, or -1 for unlimited. Older rounds default to 2.
export function canPass(round) {
  const limit = Number.isInteger(round?.passLimit) ? round.passLimit : 2;
  return limit < 0 || (round.passed ?? 0) < limit;
}
const passLimit = (options) => Number.isInteger(options?.passes) && options.passes >= -1 && options.passes <= 9 ? options.passes : 2;

// ---- Question games: everyone answers on their phone, the TV reveals the answers together ----
export const answerGames = new Set(["herd", "match", "who", "trivia"]);
const normalise = (text) => String(text ?? "").toLocaleLowerCase().normalize("NFKC").replace(/[\s\p{P}\p{S}]+/gu, "");

function setQuestion(round, secret, { question, choices, answer }) {
  round.question = question;
  if (choices?.length) round.choices = choices;
  else delete round.choices;
  if (answer && localText(answer)) secret.answer = answer;
  else delete secret.answer;
  round.stage = "answering";
  round.answered = {};
  secret.answers = {};
  for (const key of ["groups", "scoring", "points", "answer", "subjectAnswer"]) delete round[key];
}

function startAnswers(room, round, secret, options) {
  if (!localText(options.question)) return "Choose or type a question.";
  if (round.game === "who" && !Object.hasOwn(round.players, options.subject)) return "Choose the guest who answers about themselves.";
  round.kind = "answers";
  round.questionNumber = 1;
  round.total = {};
  if (round.game === "who") round.subject = options.subject;
  setQuestion(round, secret, options);
  for (const uid of Object.keys(round.players)) {
    room.gameCards[uid] = { id: round.id, role: round.game === "who" ? (uid === round.subject ? "Guest" : "Guesser") : "Player" };
  }
}

function answerPoints(round) {
  const points = {};
  const add = (team, amount = 1) => { if (team) points[team] = (points[team] ?? 0) + amount; };
  const teamOf = (uid) => round.players[uid]?.teamId;
  const scoring = (round.groups ?? []).filter((group, index) => round.scoring?.[index]);
  if (round.game === "herd") scoring.forEach(({ uids }) => uids.forEach((uid) => add(teamOf(uid))));
  if (round.game === "who") scoring.forEach(({ uids }) => uids.filter((uid) => uid !== round.subject).forEach((uid) => add(teamOf(uid))));
  if (round.game === "trivia") {
    const teams = new Set(scoring.flatMap(({ uids }) => uids.map(teamOf)));
    teams.forEach((team) => add(team));
  }
  if (round.game === "match") {
    const byTeam = {};
    (round.groups ?? []).forEach(({ uids }, index) => uids.forEach((uid) => { (byTeam[teamOf(uid)] ??= new Set()).add(index); }));
    for (const [team, groups] of Object.entries(byTeam)) {
      const members = (round.groups ?? []).flatMap(({ uids }) => uids).filter((uid) => teamOf(uid) === team);
      if (members.length >= 2 && groups.size === 1) add(team);
    }
  }
  return points;
}

function revealAnswers(room, round) {
  const secret = room.roundSecret ??= {};
  const answers = { ...(secret.answers ?? {}) };
  if (round.game === "who" && answers[round.subject]) {
    round.subjectAnswer = answers[round.subject];
    delete answers[round.subject];
  }
  const groups = [];
  for (const [uid, text] of Object.entries(answers)) {
    const key = normalise(text);
    let group = groups.find((item) => item.key === key);
    if (!group) groups.push(group = { key, text, uids: [] });
    group.uids.push(uid);
  }
  groups.sort((a, b) => b.uids.length - a.uids.length);
  round.groups = groups.map(({ text, uids }) => ({ text, uids }));
  round.scoring = {};
  const matches = (target) => {
    const keys = [target?.en, target?.zh, typeof target === "string" ? target : null].filter(Boolean).map(normalise);
    groups.forEach((group, index) => { if (keys.includes(group.key)) round.scoring[index] = true; });
  };
  if (round.game === "herd" && groups.length && (groups.length === 1 || groups[0].uids.length > groups[1].uids.length)) round.scoring[0] = true;
  if (round.game === "who") matches(round.subjectAnswer);
  if (round.game === "trivia" && secret.answer) {
    round.answer = secret.answer;
    matches(secret.answer);
  }
  round.stage = "revealed";
  round.points = answerPoints(round);
}

function addPoints(total, points) {
  for (const [team, amount] of Object.entries(points ?? {})) total[team] = (total[team] ?? 0) + amount;
  return total;
}

// ---- Celebrity Heads: every phone shows everyone else's identity ----
function startHeads(room, round, secret, seed) {
  const ids = Object.keys(round.players);
  if (ids.length < 2) return "Celebrity Heads needs at least two joined players.";
  if (seed.cards.length < ids.length) return "There aren't enough identity cards for everyone.";
  secret.identities = Object.fromEntries(ids.map((uid, index) => [uid, seed.cards[index]]));
  round.kind = "heads";
  round.stage = "playing";
  round.solved = {};
  if (!round.order?.length) round.order = shufflePlayers(ids);
  round.turn = 0;
  for (const uid of ids) {
    room.gameCards[uid] = { id: round.id, role: "Guesser",
      others: Object.fromEntries(ids.filter((other) => other !== uid).map((other) => [other, secret.identities[other]])) };
  }
}

function nextHeadsTurn(round) {
  const order = round.order ?? [];
  for (let step = 1; step <= order.length; step++) {
    const index = (round.turn + step) % order.length;
    if (!round.solved?.[order[index]]) {
      round.turn = index;
      return;
    }
  }
  completeRound(round);
}

// ---- Shared round features: title card, turn order, what the TV shows, used answers, timer ----
function applyOrder(round, options) {
  const order = Array.isArray(options.turnOrder) ? options.turnOrder.filter((uid) => Object.hasOwn(round.players, uid)) : [];
  if (!order.length) return;
  round.order = [...new Set(order)];
  round.orderMode = options.orderMode === "random" ? "random" : "chosen";
  round.turn = 0;
}

function cleanBlocks(blocks) {
  if (!Array.isArray(blocks)) return null;
  return blocks.slice(0, 24).map((block) => ({
    type: String(block.type ?? "text").slice(0, 12),
    text: String(block.text ?? "").slice(0, 400),
    ...(Array.isArray(block.items) ? { items: block.items.slice(0, 16).map((item) => String(item).slice(0, 160)) } : {})
  })).filter((block) => block.text || block.items?.length);
}

function sharedControl(room, round, action, value) {
  if (action === "begin") { delete round.intro; return true; }
  if (action === "showIntro") { round.intro = true; return true; }
  if (action === "turn" && round.order?.length && Number.isInteger(value)) {
    round.turn = ((value % round.order.length) + round.order.length) % round.order.length;
    return true;
  }
  if (action === "display") {
    const blocks = cleanBlocks(value?.blocks);
    if (blocks?.length) round.display = { blocks, title: String(value.title ?? "").slice(0, 80) };
    else delete round.display;
    return true;
  }
  if (action === "used" && typeof value === "string" && value.trim()) {
    round.used = [...(round.used ?? []), value.trim().slice(0, 60)].slice(-60);
    return true;
  }
  if (action === "usedClear") { delete round.used; return true; }
  if (action === "timer") {
    if (Number.isFinite(value?.deadline)) round.timer = { deadline: value.deadline };
    else if (Number.isFinite(value?.remaining)) round.timer = { remaining: value.remaining };
    else delete round.timer;
    return true;
  }
  return false;
}

export function suggestedLeader(room, teamId) {
  const members = Object.entries(room.roster ?? {}).filter(([, player]) => player.online && player.teamId === teamId);
  if (!members.length) return "";
  const tally = new Map(members.map(([uid]) => [uid, 0]));
  for (const [uid] of members) {
    const nominee = room.nominations?.[uid];
    if (tally.has(nominee)) tally.set(nominee, tally.get(nominee) + 1);
  }
  return members.sort(([a, one], [b, two]) => tally.get(b) - tally.get(a) || (one.seat ?? 0) - (two.seat ?? 0))[0][0];
}

export function startGame(room, { id, game, options, seed, now, evidence, taskOrder }) {
  if (room.scoreboard.round) return "Close the current game first.";
  if (!Object.hasOwn(games, game)) return "Choose a game.";
  const mystery = room.scoreboard.mystery;
  if (mystery?.lineup && mystery.stage === "playing" && upcomingGame(mystery) !== game) return "Start the next game from the mystery lineup.";
  const players = activePlayers(room);
  if (interactiveGames.has(game) && Object.keys(players).length < 2) return "Wait for at least two players to join and be assigned.";
  if (room.scoreboard.match && room.scoreboard.match.game !== game) {
    return `Finish ${games[room.scoreboard.match.game]?.split(" · ")[0] ?? "the last game"} first: award its night point or discard its score.`;
  }
  const round = { id, game, tick: 0, players, intro: true };
  const secret = {};
  room.gameCards = {};
  applyOrder(round, options ?? {});
  let error;
  switch (game) {
    case "herd":
    case "match":
    case "who":
    case "trivia": error = startAnswers(room, round, secret, options); break;
    case "heads": error = startHeads(room, round, secret, seed); break;
    case "karaoke": case "sketch": case "improv": case "pitch": case "hotseat":
    case "react": case "smuggle": case "crabs": case "contact": error = startParty(room, round, options ?? {}); break;
    case "imposter": error = startImposter(room, round, secret, options); break;
    case "codenames": error = startCodenames(room, round, secret, options, seed); break;
    case "crops": error = startCrops(room, round, secret, seed); break;
    case "translation": error = startTranslation(room, round, secret, options, seed, now); break;
    case "charades":
    case "whispers": error = startActing(room, round, secret, options, seed, now); break;
    default: startTableGame(room, round, secret, options);
  }
  if (error) return error;
  const missionError = attachMissions(room, id, evidence, taskOrder);
  if (missionError) return missionError;
  if (round.kind !== "party") room.roundSecret = secret;
  room.scoreboard.round = round;
  delete room.inbox;
}

export function currentActions(room) {
  const { round } = room.scoreboard;
  if (!round) return [];
  return Object.entries(room.inbox ?? {}).filter(([, action]) => action.id === round.id && action.tick === round.tick);
}

export function canProcess(round, uid, action, now) {
  if (!round?.players?.[uid] || round.stage === "complete") return false;
  if (round.kind === "party") return canProcessParty(round, uid, action);
  if (round.kind === "answers") {
    return round.stage === "answering" && action.kind === "answer" && Boolean(action.text?.trim()) && !round.answered?.[uid];
  }
  if (round.game === "imposter") {
    return (round.stage === "clues" && action.kind === "clue" && action.text?.trim() && !round.clues?.[uid])
      || (round.stage === "voting" && action.kind === "suspect" && action.target !== uid && Object.hasOwn(round.players, action.target));
  }
  if (round.game === "codenames") {
    if (round.stage === "clue") {
      return uid === round.leaders[round.turn] && action.kind === "clue" && /^[^\s]+$/u.test(action.text ?? "")
        && Number.isInteger(action.count) && action.count >= 1 && action.count <= round.left[round.turn];
    }
    return round.players[uid].teamId === round.teams[round.turn] && uid !== round.leaders[round.turn]
      && (action.kind === "pass" || (action.kind === "word" && Number.isInteger(action.index)
        && action.index >= 0 && action.index < round.words.length && !round.opened?.["c" + action.index]));
  }
  if (round.game === "translation") {
    return round.stage === "playing" && uid === round.lead && action.kind === "pass" && canPass(round)
      && (!round.deadline || now <= round.deadline);
  }
  if (round.game === "charades") {
    if (now > round.deadline) return false;
    if (uid === round.actor) return action.kind === "correct" || (action.kind === "pass" && canPass(round));
    return action.kind === "guess" && action.text?.trim()
      && (round.mode === "classic" ? round.lineup.includes(uid) : uid === round.lineup[round.step]);
  }
  if (round.game === "whispers") {
    return uid === round.lineup[round.step] && ((round.stage === "passing" && action.kind === "pass")
      || (round.stage === "guessing" && action.kind === "guess" && action.text?.trim()));
  }
  return false;
}

function nextCodeTurn(round) {
  round.turn = otherColour(round.turn);
  round.stage = "clue";
  delete round.clue;
  delete round.guesses;
}

function applyCodeAction(round, secret, action) {
  if (round.stage === "clue") {
    round.clue = { text: action.text, count: action.count };
    round.guesses = action.count + 1;
    round.stage = "guessing";
    return;
  }
  if (action.kind === "pass") {
    nextCodeTurn(round);
    return;
  }
  const role = secret.roles[action.index];
  round.opened ??= {};
  round.opened["c" + action.index] = role;
  if (role === "loss") {
    completeRound(round, round.teams[otherColour(round.turn)]);
    return;
  }
  if (colours.includes(role) && --round.left[role] === 0) {
    completeRound(round, round.teams[role]);
    return;
  }
  if (role !== round.turn || --round.guesses === 0) nextCodeTurn(round);
}

function applyCharadeAction(room, round, action) {
  if (action.kind === "guess") {
    round.lastGuess = action.text.trim();
    return;
  }
  delete round.lastGuess;
  if (action.kind === "correct") {
    round.correct += 1;
    if (round.mode === "relay") round.step = (round.step + 1) % round.lineup.length;
  } else {
    round.passed += 1;
  }
  drawActingCard(room, round, room.roundSecret);
}

export function processActions(room, id, now) {
  const round = room.scoreboard.round;
  if (round?.id !== id) return "The game has changed.";
  const entries = currentActions(room).filter(([uid, action]) => canProcess(round, uid, action, now));
  if (!entries.length) return "The action has already been handled.";
  if (round.game === "imposter" && round.stage === "clues") {
    round.clues ??= {};
    for (const [uid, action] of entries) round.clues[uid] = action.text.trim();
    return;
  }
  if (round.kind === "party") {
    processParty(room, round, entries);
    return;
  }
  if (round.game === "translation") {
    round.passed += 1;
    drawTranslation(room, round, room.roundSecret);
    round.tick += 1;
    delete room.inbox;
    return;
  }
  if (round.kind === "answers") {
    room.roundSecret ??= {};
    room.roundSecret.answers ??= {};
    round.answered ??= {};
    for (const [uid, action] of entries) {
      room.roundSecret.answers[uid] = action.text.trim().slice(0, 80);
      round.answered[uid] = true;
    }
    return;
  }
  const [uid, action] = entries[0];
  if (round.game === "codenames") applyCodeAction(round, room.roundSecret, action);
  if (round.game === "charades") applyCharadeAction(room, round, action);
  if (round.game === "whispers") {
    if (action.kind === "pass") {
      round.step += 1;
      if (round.step === round.lineup.length - 1) round.stage = "guessing";
    } else {
      round.lastGuess = action.text.trim();
      round.stage = "judging";
    }
  }
  round.lastAction = { player: nameOf(round, uid), kind: action.kind };
  round.tick += 1;
  delete room.inbox;
}

export function cropChoices(room) {
  const round = room.scoreboard.round;
  if (round?.game !== "crops" || round.stage !== "choosing") return [];
  return currentActions(room).flatMap(([uid, action]) => {
    const team = round.players[uid]?.teamId;
    if (!team || round.captains[team] !== uid) return [];
    if (action.kind === "pot" && Number.isInteger(action.index) && action.index >= 0 && action.index < round.pots.length) return [[team, action]];
    if (round.phase === 2 && action.kind === "defend") return [[team, action]];
    if (round.phase === 2 && action.kind === "steal" && action.target !== team && Object.hasOwn(round.teams, action.target)
      && Number.isInteger(action.count) && action.count >= 1 && action.count <= 3) return [[team, action]];
    return [];
  });
}

export function resolveCrops(room) {
  const round = room.scoreboard.round;
  if (round?.game !== "crops" || round.stage !== "choosing") return "This Crops round is closed.";
  const choices = cropChoices(room);
  if (choices.length !== Object.keys(round.teams).length) return "Wait until every captain locks a choice.";
  const targets = {};
  for (const [, action] of choices) {
    const key = action.kind === "pot" ? "pot:" + action.index : "team:" + action.target;
    if (action.kind !== "defend") targets[key] = (targets[key] ?? 0) + 1;
  }
  const defended = new Set(choices.filter(([, { kind }]) => kind === "defend").map(([team]) => team));
  const before = { ...round.balances };
  const changes = { ...Object.fromEntries(Object.keys(before).map((id) => [id, 0])) };
  const result = {};
  for (const [team, action] of choices) {
    let label = "Defended";
    if (action.kind === "pot") {
      const won = targets["pot:" + action.index] === 1;
      if (won) changes[team] += round.pots[action.index];
      label = `${round.phase === 2 ? "Centre pot" : "Pot " + String.fromCharCode(65 + action.index)} · ${won ? "+" + round.pots[action.index] : "contested"}`;
    }
    if (action.kind === "steal") {
      const amount = targets["team:" + action.target] === 1 && !defended.has(action.target) ? Math.min(3, action.count, before[action.target]) : 0;
      changes[team] += amount;
      changes[action.target] -= amount;
      label = `Steal from ${round.teams[action.target]} · +${amount}`;
    }
    result[team] = label;
  }
  for (const team of Object.keys(before)) round.balances[team] += changes[team];
  round.reveal = result;
  round.stage = "revealed";
  round.tick += 1;
  delete room.inbox;
}

export function advanceCrops(room) {
  const round = room.scoreboard.round;
  if (round?.game !== "crops" || round.stage !== "revealed") return "Reveal the choices first.";
  if (round.step < 5) {
    round.step += 1;
    nextPots(round, room.roundSecret);
    return;
  }
  const best = Math.max(...Object.values(round.balances));
  const leaders = Object.keys(round.balances).filter((id) => round.balances[id] === best);
  completeRound(round, leaders.length === 1 ? leaders[0] : null);
  if (leaders.length > 1) round.tied = leaders;
}

export function controlGame(room, id, action, value, now) {
  const round = room.scoreboard.round;
  if (round?.id !== id) return "The game has changed.";
  if (sharedControl(room, round, action, value)) return;
  if (round.kind === "answers") {
    if (action === "revealAnswers" && round.stage === "answering") revealAnswers(room, round);
    else if (action === "toggleGroup" && round.stage === "revealed" && round.groups?.[value]) {
      round.scoring ??= {};
      if (round.scoring[value]) delete round.scoring[value];
      else round.scoring[value] = true;
      round.points = answerPoints(round);
    } else if (action === "mergeGroups" && round.stage === "revealed" && Array.isArray(value)) {
      const [into, from] = value;
      const target = round.groups?.[into];
      const source = round.groups?.[from];
      if (!target || !source || into === from) return "Choose two different answers to merge.";
      const flags = round.groups.map((group, index) => Boolean(round.scoring?.[index]));
      flags[into] = flags[into] || flags[from];
      flags.splice(from, 1);
      target.uids = [...target.uids, ...source.uids];
      target.text = `${target.text} / ${source.text}`;
      round.groups.splice(from, 1);
      round.scoring = Object.fromEntries(flags.flatMap((flag, index) => flag ? [[index, true]] : []));
      round.points = answerPoints(round);
    } else if (action === "nextQuestion" && round.stage === "revealed") {
      if (!localText(value?.question)) return "Choose or type the next question.";
      round.total = addPoints(round.total ?? {}, round.points);
      round.questionNumber = (round.questionNumber ?? 1) + 1;
      setQuestion(round, room.roundSecret ??= {}, value);
    } else return "That action is no longer available.";
    round.tick += 1;
    delete room.inbox;
    return;
  }
  if (round.kind === "party") {
    const error = controlParty(room, round, action, value);
    if (error) return error;
    round.tick += 1;
    delete room.inbox;
    return;
  }
  if (round.kind === "heads") {
    const current = round.order?.[round.turn];
    if (action === "headsSolved" && round.stage === "playing" && current && !round.solved?.[current]) {
      round.solved ??= {};
      round.solved[current] = room.roundSecret.identities[current];
      nextHeadsTurn(round);
    } else if (action === "headsNext" && round.stage === "playing") nextHeadsTurn(round);
    else if (action === "headsFinish") {
      round.reveal = room.roundSecret.identities;
      completeRound(round);
    } else return "That action is no longer available.";
    if (round.stage === "complete") round.reveal = room.roundSecret.identities;
    round.tick += 1;
    return;
  }
  if (round.kind === "table" && action === "share") {
    if (localText(value)) round.shared = value;
    else delete round.shared;
    return;
  }
  if (round.kind === "table" && action === "sendTablePrompt") {
    if (!Object.hasOwn(round.players ?? {}, value.recipient) || !localText(value.prompt)) return "Choose a player and enter a private prompt.";
    room.gameCards ??= {};
    room.gameCards[value.recipient] = { id: round.id, role: "Performer", localizedPrompt: value.prompt };
    round.recipientName = round.players[value.recipient].name;
    return;
  }
  if (round.game === "translation" && round.stage === "playing") {
    if (action === "finishTranslation") completeRound(round);
    else if (round.deadline && now > round.deadline) return "Time is up.";
    else if (action === "translationPoint" && Object.hasOwn(round.points, value)) {
      round.points[value] += 1;
      drawTranslation(room, round, room.roundSecret);
    } else if (action === "translationPass" && canPass(round)) {
      round.passed += 1;
      drawTranslation(room, round, room.roundSecret);
    } else return "That move isn’t available.";
    round.tick += 1;
    return;
  }
  if (action === "resolveCrops") return resolveCrops(room);
  if (action === "advanceCrops") return advanceCrops(room);
  if (action === "skipCode" && round.game === "codenames" && ["clue", "guessing"].includes(round.stage)) {
    nextCodeTurn(round);
  } else if (action === "openVote" && round.game === "imposter" && round.stage === "clues" && room.roundSecret) {
    round.stage = "voting";
  } else if (action === "revealImposter" && round.game === "imposter" && round.stage === "voting") {
    round.tallies = Object.fromEntries(Object.keys(round.players).map((uid) => [uid, 0]));
    for (const [uid, vote] of currentActions(room)) {
      if (canProcess(round, uid, vote, now)) round.tallies[vote.target] += 1;
    }
    round.solution = { word: room.roundSecret.word, imposters: room.roundSecret.imposters };
    completeRound(round);
  } else if (action === "markCharade" && round.game === "charades" && round.stage === "acting" &&
      now <= round.deadline && (value === "correct" || (value === "pass" && canPass(round)))) {
    applyCharadeAction(room, round, { kind: value });
  } else if (action === "finishCharades" && round.game === "charades" && round.stage === "acting") {
    completeRound(round);
  } else if (action === "judgeWhispers" && round.game === "whispers" && round.stage === "judging" &&
    Number.isInteger(value) && value >= 0 && value <= (round.mode === "recital" ? 999 : 1)) {
    round.correct = value;
    round.answer = round.mode === "recital" ? [room.roundSecret.prompt[room.roundSecret.language === "zh" ? 1 : 0]] : room.roundSecret.prompt;
    completeRound(round);
  } else {
    return "That action is no longer available.";
  }
  round.tick += 1;
  delete room.inbox;
}

// Points scored inside the current game, by team. Shown live on the TV and phones.
export function liveScores(round) {
  if (!round) return {};
  if (round.kind === "answers") return addPoints({ ...(round.total ?? {}) }, round.stage === "revealed" ? round.points : {});
  if (round.kind === "party") return { ...(round.tally ?? {}) };
  if (round.kind === "heads") {
    const solved = {};
    for (const uid of Object.keys(round.solved ?? {})) addPoints(solved, { [round.players[uid]?.teamId]: 1 });
    return solved;
  }
  if ((round.game === "charades" || round.game === "whispers") && round.team) return round.correct ? { [round.team]: round.correct } : {};
  if (round.game === "translation" && round.points && round.teams) {
    return Object.fromEntries(Object.entries(round.points).filter(([, points]) => points).map(([side, points]) => [round.teams[side], points]));
  }
  if (round.winner && typeof round.winner === "string") return { [round.winner]: 1 };
  return {};
}

// The game's running score: rounds of the same game add up until the host finishes the game.
export function matchScores(scoreboard) {
  const round = scoreboard.round;
  const match = scoreboard.match;
  const carried = match && (!round || match.game === round.game) ? { ...(match.scores ?? {}) } : {};
  return addPoints(carried, liveScores(round));
}

export function topTeams(scores, teams) {
  const entries = Object.entries(scores).filter(([team, points]) => teams?.[team] && points > 0);
  const best = Math.max(0, ...entries.map(([, points]) => points));
  return best ? entries.filter(([, points]) => points === best).map(([team]) => team) : [];
}

// Night points for a finished game: winners get 1, or with placings each team scores by its place.
function nightAwards(scoreboard, scores, winners) {
  const awards = {};
  if (!scoreboard.scoring?.placings) {
    for (const team of winners) awards[team] = 1;
    return awards;
  }
  const playing = Object.keys(scoreboard.teams ?? {});
  const ranked = playing.map((team) => [team, winners.includes(team) ? Infinity : scores[team] ?? 0]).sort((a, b) => b[1] - a[1]);
  let place = 0;
  ranked.forEach(([team, value], index) => {
    if (index === 0 || value !== ranked[index - 1][1]) place = index;
    const points = playing.length - place;
    if (points > 0 && (value > 0 || winners.includes(team))) awards[team] = points;
  });
  return awards;
}

export function finishMatch(room, winners, recordPoints, id = crypto.randomUUID()) {
  const scoreboard = room.scoreboard;
  const game = scoreboard.match?.game;
  if (!game) return "There's no game score to award.";
  const scores = scoreboard.match.scores ?? {};
  const awards = nightAwards(scoreboard, scores, winners.filter((team) => scoreboard.teams?.[team]));
  const name = games[game]?.split(" · ")[0] ?? game;
  for (const [team, amount] of Object.entries(awards)) {
    const error = recordPoints(room, { id: `${id}-${team}`, teamId: team, amount, reason: `${name} win` });
    if (error) return error;
  }
  scoreboard.lastResult = { game, scores, awards, at: Date.now() };
  delete scoreboard.match;
}

export function closeGame(room, id, successful, recordPoints, { finish = true, winners } = {}) {
  const round = room.scoreboard.round;
  if (round?.id !== id) return "The game is already closed.";
  const scores = matchScores(room.scoreboard);
  room.scoreboard.match = { game: round.game, scores, rounds: (room.scoreboard.match?.game === round.game ? room.scoreboard.match.rounds ?? 1 : 0) + 1 };
  if (!Object.keys(scores).length) room.scoreboard.match.scores = {};
  resolveMissions(room, id, successful, games[round.game], round.game);
  room.scoreboard.letterPeriod = (room.scoreboard.letterPeriod ?? 0) + 1;
  delete room.scoreboard.round;
  delete room.roundSecret;
  delete room.gameCards;
  delete room.inbox;
  delete room.imposter;
  if (finish) {
    const error = finishMatch(room, winners ?? topTeams(scores, room.scoreboard.teams), recordPoints, id);
    if (error) return error;
  }
}
