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

// ---- Team turns, shared by Charades, Telephone and Lost in Translation ----
// "turns": each team takes a timed turn, for a set number of rounds. "open": one player gives clues and
// whoever calls out first scores for their team (Charades and Lost in Translation only).
const minimumForTurns = 2;

export function turnTeams(room, round) {
  return gameTeams(room).map(([id]) => id).filter((id) => memberIds(round, id).length >= minimumForTurns);
}

export function turnInfo(round) {
  const turns = round?.turns;
  if (!turns) return null;
  return { team: turns.order[turns.index % turns.order.length], number: Math.floor(turns.index / turns.order.length) + 1,
    rounds: turns.rounds, turn: turns.index + 1, total: turns.order.length * turns.rounds };
}

function setupStyle(room, round, options, now) {
  round.style = round.game !== "whispers" && options.style === "open" ? "open" : "turns";
  round.scores = {};
  round.passLimit = passLimit(options);
  round.turnLength = [30, 45, 60, 90, 120].includes(options.seconds) ? options.seconds * 1000 : 60000;
  if (round.style === "open") {
    // One actor (or clue-giver) per team for the whole game. They take turns giving a few prompts each,
    // and whoever calls out (or buzzes) first scores for their own team.
    if (Object.keys(round.players).length < 2) return "Wait for at least two players.";
    const teams = gameTeams(room).map(([id]) => id);
    round.rotation = teams.map((team) => {
      const pick = options.actors?.[team];
      return pick && round.players[pick]?.teamId === team ? pick : memberIds(round, team)[0];
    }).filter(Boolean);
    if (!round.rotation.length) return "Choose who gives the clues.";
    round.perActor = Number.isInteger(options.perActor) && options.perActor >= 1 && options.perActor <= 10 ? options.perActor : 3;
    round.openRounds = Number.isInteger(options.rounds) && options.rounds >= 1 && options.rounds <= 5 ? options.rounds : 2;
    round.openTurn = 0;
    round.actorCards = 0;
    round.cardNumber = 0;
    for (const team of teams) round.scores[team] = 0;
    return;
  }
  const order = turnTeams(room, round);
  if (!order.length) return `Each team that plays needs at least ${minimumForTurns} joined players.`;
  round.turns = { order, rounds: Number.isInteger(options.rounds) && options.rounds >= 1 && options.rounds <= 5 ? options.rounds : 1, index: 0 };
  for (const team of order) round.scores[team] = 0;
}

// Start the current team's turn: pick who acts or gives clues, deal a card and start the clock.
function beginTurn(room, round, now) {
  const info = turnInfo(round);
  round.team = info.team;
  const players = memberIds(round, round.team);
  const k = info.number - 1;
  round.passed = 0;
  round.correct = 0;
  delete round.lastGuess;
  delete round.answer;
  delete round.turnResult;
  delete round.recital;
  if (round.game === "whispers") {
    const start = k % players.length;
    Object.assign(round, { lineup: [...players.slice(start), ...players.slice(0, start)], step: 0, stage: "passing" });
    delete round.deadline;
    drawActingCard(room, round, room.roundSecret);
    return;
  }
  round.deadline = now + round.turnLength;
  if (round.game === "charades") {
    const actor = players[k % players.length];
    Object.assign(round, { actor, lineup: players.filter((uid) => uid !== actor), step: 0, stage: "acting" });
    drawActingCard(room, round, room.roundSecret);
  } else {
    round.lead = players[k % players.length];
    round.stage = "playing";
    drawTranslation(room, round, room.roundSecret);
  }
}

// A team's turn is over: hand over to the next team, or end the game after the last turn.
function endTurn(room, round) {
  if (round.style === "open" || !round.turns) {
    completeRound(round);
    return;
  }
  round.turnResult = { team: round.team, points: round.correct ?? 0 };
  if (round.turns.index + 1 >= round.turns.order.length * round.turns.rounds) {
    completeRound(round);
    return;
  }
  round.turns.index += 1;
  round.team = turnInfo(round).team;
  round.stage = "turnOver";
  delete round.deadline;
  if (round.game !== "whispers") delete round.lastGuess;
  room.gameCards = {};
}

function recitalOriginal(secret) {
  return secret.prompt[secret.language === "zh" ? 1 : 0];
}

// Words in a recital: each Chinese character counts as one, other words are split on spaces and punctuation.
function recitalWords(text) {
  return String(text ?? "").toLocaleLowerCase().normalize("NFKC").replace(/['’]/g, "").match(/\p{Script=Han}|[\p{L}\p{N}]+/gu) ?? [];
}

// Count words the guess shares with the original. A word said once only counts once, however often the original repeats it.
export function recitalScore(original, guess) {
  const wanted = new Map();
  for (const word of recitalWords(original)) wanted.set(word, (wanted.get(word) ?? 0) + 1);
  let matched = 0;
  for (const word of recitalWords(guess)) {
    const left = wanted.get(word) ?? 0;
    if (left > 0) {
      matched += 1;
      wanted.set(word, left - 1);
    }
  }
  return matched;
}

function judgeWhispers(room, round, value) {
  round.correct = value;
  score(round, round.team, value);
  round.answer = round.mode === "recital" ? [recitalOriginal(room.roundSecret)] : room.roundSecret.prompt;
  if (round.mode === "recital") round.recital = { matched: value, total: recitalWords(recitalOriginal(room.roundSecret)).length };
  endTurn(room, round);
}

function score(round, team, amount = 1) {
  round.scores ??= {};
  round.scores[team] = (round.scores[team] ?? 0) + amount;
}

// Whoever-calls-first: the clue-giver on now (one per team, taking turns).
export function openClueGiver(round) {
  return round.rotation?.[(round.openTurn ?? 0) % round.rotation.length];
}

export function openInfo(round) {
  if (round?.style !== "open" || !round.rotation) return null;
  return { uid: openClueGiver(round), prompt: Math.min((round.actorCards ?? 0) + 1, round.perActor), perActor: round.perActor,
    round: Math.floor((round.openTurn ?? 0) / round.rotation.length) + 1, rounds: round.openRounds };
}

// A prompt is used up (guessed or passed): after a few, the next team's clue-giver takes over. Returns true when the game is over.
function openAdvance(room, round) {
  delete round.buzz;
  delete round.lockedOut;
  round.actorCards = (round.actorCards ?? 0) + 1;
  if (round.actorCards < round.perActor) return false;
  round.actorCards = 0;
  round.passed = 0;
  round.openTurn += 1;
  if (round.openTurn >= round.rotation.length * round.openRounds) {
    completeRound(round);
    room.gameCards = {};
    return true;
  }
  if (round.game === "charades") round.actor = openClueGiver(round);
  else round.lead = openClueGiver(round);
  return false;
}

function startActing(room, round, secret, options, seed, now) {
  if (!seed.deck.length) return "Choose an available prompt deck.";
  const error = setupStyle(room, round, options, now);
  if (error) return error;
  const seen = new Set(room.deckHistory?.[round.game] ?? []);
  secret.deck = seed.deck.filter((card) => !seen.has(card[0]));
  if (!secret.deck.length) {
    secret.deck = seed.deck;
    room.deckHistory ??= {};
    room.deckHistory[round.game] = [];
  }
  round.mode = options.mode;
  if (round.game === "whispers") secret.language = options.language;
  room.roundSecret = secret;
  if (round.style === "open") {
    Object.assign(round, { actor: openClueGiver(round), lineup: [], step: 0, stage: "acting", passed: 0, correct: 0 });
    drawActingCard(room, round, secret);
  } else beginTurn(room, round, now);
}

function drawActingCard(room, round, secret) {
  const next = secret.deck?.shift();
  if (next) {
    secret.prompt = next;
    room.deckHistory ??= {};
    room.deckHistory[round.game] = [...(room.deckHistory[round.game] ?? []), next[0]];
  }
  room.gameCards = {};
  for (const uid of Object.keys(round.players)) {
    let role = "Spectator";
    if (round.game === "charades") {
      if (uid === round.actor) role = "Actor";
      else if (round.style === "open") role = "Guesser";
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

// Word games that can be played as a call-out, a team battle or a one-on-one face-off.
export const battleGames = new Set(["letters", "saying", "idiom", "running", "sylla", "section", "lyrics"]);

function startTableGame(room, round, secret, options) {
  round.kind = "table";
  round.stage = "playing";
  const format = battleGames.has(round.game) && ["battle", "duel"].includes(options.format) ? options.format : "callout";
  if (format === "callout") {
    if (options.logAnswers !== false && battleGames.has(round.game)) round.logAnswers = true;
  } else {
    round.format = format;
    if (format === "duel") round.duelPick = ["rotate", "nominee", "random"].includes(options.duelPick) ? options.duelPick : "rotate";
    round.answerSeconds = [10, 15, 20, 30, 45].includes(options.answerSeconds) ? options.answerSeconds : 0;
    const error = startFight(room, round, options.duelists, Date.now());
    if (error) return error;
  }
  if (localText(options.shared)) round.shared = options.shared;
  const recipient = options.recipient;
  if (recipient && Object.hasOwn(round.players, recipient) && localText(options.privatePrompt)) {
    room.gameCards[recipient] = { id: round.id, role: "Performer", localizedPrompt: options.privatePrompt };
    round.recipientName = round.players[recipient].name;
  }
}

function startTranslation(room, round, secret, options, seed, now) {
  const error = setupStyle(room, round, options, now);
  if (error) return error;
  round.cardNumber = 0;
  secret.direction = options.direction;
  secret.decks = seed;
  room.roundSecret = secret;
  if (round.style === "open") {
    Object.assign(round, { stage: "playing", lead: openClueGiver(round), passed: 0 });
    drawTranslation(room, round, secret);
  } else beginTurn(room, round, now);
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
  room.gameCards = { [round.lead]: { id: round.id, role: "Clue-giver", prompt: [prompt] } };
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

// ---- Team battles and face-offs: sides answer in turn until all but one are out ----
// A battle side is a whole team. A face-off side is one player from each team.
function startFight(room, round, duelists, now) {
  const teams = gameTeams(room).map(([id]) => id);
  let sides;
  if (round.format === "duel") {
    sides = teams.map((team) => ({ team, uid: duelists?.[team] })).filter((side) => side.uid && round.players[side.uid]?.teamId === side.team);
    if (sides.length < 2) return "Choose a player from at least two teams for the face-off.";
  } else {
    sides = teams.map((team) => ({ team }));
    if (sides.length < 2) return "A team battle needs at least two teams with players.";
  }
  const number = (round.fight?.number ?? 0) + 1;
  round.fight = { sides, alive: sides.map((_, index) => index), number, turn: (number - 1) % sides.length };
  if (round.answerSeconds) round.fight.deadline = now + round.answerSeconds * 1000;
  delete round.used;
  delete round.usedKeys;
  delete round.log;
}

// What a host device should do by itself when a clock runs out, with a key so it only happens once.
export function dueAction(round, now) {
  if (!round) return null;
  const fight = round.fight;
  if (fight?.deadline && fight.winner === undefined && now > fight.deadline) return ["fightTimeout", `${round.id}:${fight.deadline}`, fight.deadline];
  if (round.deadline && now > round.deadline) {
    if ((round.game === "charades" && round.stage === "acting") || (round.game === "translation" && round.stage === "playing")) {
      return ["turnTimeout", `${round.id}:${round.deadline}`, round.deadline];
    }
  }
  return null;
}

export function fightSide(round) {
  const fight = round.fight;
  return fight && fight.winner === undefined ? fight.sides[fight.turn] : null;
}

function passTurn(round, now) {
  const fight = round.fight;
  const alive = fight.alive;
  const position = alive.indexOf(fight.turn);
  fight.turn = alive[(position + 1) % alive.length];
  if (round.answerSeconds) fight.deadline = now + round.answerSeconds * 1000;
}

// The side whose turn it is is out. When one side is left, it wins the battle and a point.
function knockOut(round, now) {
  const fight = round.fight;
  const out = fight.turn;
  fight.out = fight.sides[out].uid ?? fight.sides[out].team;
  if (fight.alive.length > 2) passTurn(round, now);
  fight.alive = fight.alive.filter((index) => index !== out);
  if (fight.alive.length === 1) {
    fight.winner = fight.alive[0];
    delete fight.deadline;
    const team = fight.sides[fight.winner].team;
    round.tally ??= {};
    round.tally[team] = (round.tally[team] ?? 0) + 1;
  }
}

// "Already said": an answer, who said it, and a point for their team (host-added answers score nothing).
function addUsed(round, text, uid, scores = true) {
  const clean = String(text).trim().slice(0, 60);
  const key = normalise(clean);
  round.usedKeys ??= [];
  if (!key || round.usedKeys.includes(key)) return false;
  const player = uid ? round.players?.[uid] : null;
  round.used = [...(round.used ?? []), player ? `${clean} · ${player.name}` : clean];
  round.usedKeys.push(key);
  round.log ??= [];
  round.log.push(player?.teamId ? { team: player.teamId } : { team: "" });
  if (player?.teamId && scores) {
    round.tally ??= {};
    round.tally[player.teamId] = (round.tally[player.teamId] ?? 0) + 1;
  }
  return true;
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
    addUsed(round, value, null);
    return true;
  }
  if (action === "usedUndo" && round.log?.length) {
    const last = round.log.pop();
    round.used.pop();
    round.usedKeys.pop();
    if (last.team && round.tally?.[last.team]) round.tally[last.team] -= 1;
    return true;
  }
  if (action === "usedClear") { delete round.used; delete round.usedKeys; delete round.log; return true; }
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

export function startGame(room, { id, game, options, seed, now, taskOrder }) {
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
    default: error = startTableGame(room, round, secret, options);
  }
  if (error) return error;
  const missionError = attachMissions(room, id, game, taskOrder);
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

// The 抢答 buzzer: in whoever-calls-first games, anyone but the clue-giver can buzz in while nobody holds the buzz.
function canBuzz(round, uid) {
  return round.style === "open" && ["charades", "translation"].includes(round.game) && ["acting", "playing"].includes(round.stage)
    && uid !== openClueGiver(round) && !round.buzz && !round.lockedOut?.[uid];
}

export function canProcess(round, uid, action, now) {
  if (!round?.players?.[uid] || round.stage === "complete") return false;
  if (action.kind === "buzz") return canBuzz(round, uid);
  if (round.kind === "party") return canProcessParty(round, uid, action);
  if (round.kind === "answers") {
    return round.stage === "answering" && action.kind === "answer" && Boolean(action.text?.trim()) && !round.answered?.[uid];
  }
  if (round.kind === "table") {
    if (action.kind !== "answer" || !action.text?.trim()) return false;
    if (round.fight) {
      const side = fightSide(round);
      return Boolean(side) && (side.uid ? side.uid === uid : round.players[uid]?.teamId === side.team);
    }
    return Boolean(round.logAnswers);
  }
  if (round.game === "imposter") {
    return (round.stage === "clues" && action.kind === "clue" && action.text?.trim() && !round.clues?.[uid])
      || (round.stage === "voting" && action.kind === "suspect" && action.target !== uid && Object.hasOwn(round.players, action.target));
  }
  if (round.game === "codenames") {
    if (round.stage === "clue" && uid === round.leaders[round.turn]) {
      return action.kind === "clue" && /^[^\s]+$/u.test(action.text ?? "")
        && Number.isInteger(action.count) && action.count >= 1 && action.count <= round.left[round.turn];
    }
    // The clue can be typed or just said out loud, so guessers may tap as soon as it's their team's turn.
    return round.players[uid].teamId === round.teams[round.turn] && uid !== round.leaders[round.turn]
      && (action.kind === "pass" || (action.kind === "word" && Number.isInteger(action.index)
        && action.index >= 0 && action.index < round.words.length && !round.opened?.["c" + action.index]));
  }
  if (round.game === "translation") {
    return round.stage === "playing" && uid === round.lead && action.kind === "pass" && canPass(round)
      && (!round.deadline || now <= round.deadline);
  }
  if (round.game === "charades") {
    if (round.stage !== "acting" || (round.deadline && now > round.deadline)) return false;
    if (uid === round.actor) return (action.kind === "correct" && round.style !== "open") || (action.kind === "pass" && canPass(round));
    if (round.style === "open") return false;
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
  if (action.kind === "clue") {
    round.clue = { text: action.text, count: action.count };
    round.guesses = action.count + 1;
    round.stage = "guessing";
    return;
  }
  // A guess before any typed clue: the clue was said out loud, so guessing runs until a miss or a pass.
  if (round.stage === "clue") {
    round.stage = "guessing";
    delete round.guesses;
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
  if (role !== round.turn) nextCodeTurn(round);
  else if (round.guesses !== undefined && --round.guesses === 0) nextCodeTurn(round);
}

function applyCharadeAction(room, round, action) {
  if (action.kind === "guess") {
    round.lastGuess = action.text.trim();
    return;
  }
  delete round.lastGuess;
  if (action.kind === "correct") {
    round.correct += 1;
    score(round, round.team);
    if (round.mode === "relay") round.step = (round.step + 1) % round.lineup.length;
  } else if (action.kind === "team") {
    // Whoever called out first: their team scores.
    score(round, action.team);
    if (openAdvance(room, round)) return;
  } else {
    round.passed += 1;
    if (round.style === "open" && openAdvance(room, round)) return;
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
  const buzzes = entries.filter(([, action]) => action.kind === "buzz");
  if (buzzes.length) {
    // Firebase stamps each buzz when it arrives, so the earliest stamp wins, not the fastest phone to be read.
    const [uid, action] = buzzes.sort(([, a], [, b]) => (a.at ?? Infinity) - (b.at ?? Infinity))[0];
    round.buzz = { uid, team: round.players[uid].teamId, at: action.at ?? now };
    return;
  }
  if (round.game === "translation") {
    round.passed += 1;
    if (round.style !== "open" || !openAdvance(room, round)) drawTranslation(room, round, room.roundSecret);
    round.tick += 1;
    delete room.inbox;
    return;
  }
  if (round.kind === "table") {
    if (round.fight) {
      // The side on turn answered from a phone: a fresh answer passes the turn on, a repeat knocks them out.
      const [uid, action] = entries[0];
      delete round.fight.timeUp;
      delete round.fight.repeat;
      if (addUsed(round, action.text, uid, false)) passTurn(round, now);
      else {
        round.fight.repeat = action.text.trim().slice(0, 60);
        knockOut(round, now);
      }
      round.tick += 1;
      delete room.inbox;
      return;
    }
    // Players log answers they said out loud. A repeat scores nothing.
    for (const [uid, action] of entries) addUsed(round, action.text, uid);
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
      // Recitals score themselves: one point per word (or Chinese character) of the original that the guesser kept.
      if (round.mode === "recital") judgeWhispers(room, round, recitalScore(recitalOriginal(room.roundSecret), round.lastGuess));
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
  if (action === "turnTimeout") {
    // Only end a turn whose own clock has run out, so a late signal can't cut the next turn short.
    if (!round.deadline || now <= round.deadline || value !== round.deadline) return "Not time yet.";
    action = round.game === "translation" ? "finishTranslation" : "finishCharades";
  }
  if (action === "buzzCorrect" || action === "buzzWrong") {
    if (!round.buzz) return "Nobody has buzzed.";
    if (action === "buzzWrong") {
      // A wrong buzz: that player sits out the rest of this prompt and the buzzers reopen.
      round.lockedOut = { ...(round.lockedOut ?? {}), [round.buzz.uid]: true };
      delete round.buzz;
      round.tick += 1;
      delete room.inbox;
      return;
    }
    action = round.game === "translation" ? "translationPoint" : "markCharade";
    value = round.buzz.team;
  }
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
  if (round.kind === "table" && round.fight) {
    const fight = round.fight;
    if (action === "fightGood" && fightSide(round)) {
      // Said out loud without a phone: count it and pass the turn on.
      if (typeof value === "string" && value.trim()) {
        const holder = fightSide(round).uid ?? Object.keys(round.players).find((uid) => round.players[uid].teamId === fightSide(round).team);
        if (!addUsed(round, value, holder, false)) { fight.repeat = value.trim().slice(0, 60); knockOut(round, now); round.tick += 1; delete room.inbox; return; }
      }
      delete fight.repeat;
      passTurn(round, now);
    } else if (action === "fightOut" && fightSide(round)) knockOut(round, now);
    else if (action === "fightTimeout" && fightSide(round) && fight.deadline === value && now >= fight.deadline - 100) {
      fight.timeUp = true;
      knockOut(round, now);
    }
    else if (action === "fightNext" && fight.winner !== undefined) {
      const error = startFight(room, round, value, now);
      if (error) return error;
    } else if (!["share", "sendTablePrompt", "tablePoint"].includes(action)) return "That move isn’t available now.";
    if (action !== "fightTimeout") delete fight.timeUp;
    if (["fightGood", "fightOut", "fightNext", "fightTimeout"].includes(action)) {
      round.tick += 1;
      delete room.inbox;
      return;
    }
  }
  if (round.kind === "table" && action === "tablePoint" && room.scoreboard.teams?.[value?.team] && [1, -1].includes(value.amount)) {
    round.tally ??= {};
    round.tally[value.team] = Math.max(0, (round.tally[value.team] ?? 0) + value.amount);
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
  if (action === "nextTurn" && round.stage === "turnOver" && ["charades", "whispers", "translation"].includes(round.game)) {
    beginTurn(room, round, now);
    round.tick += 1;
    delete room.inbox;
    return;
  }
  if (round.game === "translation" && round.stage === "playing") {
    if (action === "finishTranslation") { endTurn(room, round); if (round.stage === "complete") room.gameCards = {}; }
    else if (round.deadline && now > round.deadline) return "Time is up. End the turn.";
    else if (action === "translationPoint") {
      if (round.style === "open") {
        if (!room.scoreboard.teams?.[value]) return "Choose a team.";
        score(round, value);
        if (!openAdvance(room, round)) drawTranslation(room, round, room.roundSecret);
      } else {
        score(round, round.team);
        round.correct = (round.correct ?? 0) + 1;
        drawTranslation(room, round, room.roundSecret);
      }
    } else if (action === "translationPass" && canPass(round)) {
      round.passed += 1;
      if (round.style !== "open" || !openAdvance(room, round)) drawTranslation(room, round, room.roundSecret);
    } else return "That move isn’t available.";
    round.tick += 1;
    delete room.inbox;
    return;
  }
  if (action === "resolveCrops") return resolveCrops(room);
  if (action === "advanceCrops") return advanceCrops(room);
  if (action === "skipCode" && round.game === "codenames" && ["clue", "guessing"].includes(round.stage)) {
    nextCodeTurn(round);
  } else if (action === "codeWord" && round.game === "codenames" && ["clue", "guessing"].includes(round.stage) &&
    Number.isInteger(value) && value >= 0 && value < round.words.length && !round.opened?.["c" + value]) {
    // The host or a co-host taps a word for a player without a phone.
    applyCodeAction(round, room.roundSecret, { kind: "word", index: value });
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
      (!round.deadline || now <= round.deadline) &&
      ((value === "correct" && round.style !== "open") || (value === "pass" && canPass(round)) ||
        (round.style === "open" && room.scoreboard.teams?.[value]))) {
    applyCharadeAction(room, round, value === "correct" || value === "pass" ? { kind: value } : { kind: "team", team: value });
  } else if (action === "finishCharades" && round.game === "charades" && round.stage === "acting") {
    endTurn(room, round);
    if (round.stage === "complete") room.gameCards = {};
  } else if (action === "judgeWhispers" && round.game === "whispers" && round.stage === "judging" &&
    Number.isInteger(value) && value >= 0 && value <= (round.mode === "recital" ? 999 : 1)) {
    judgeWhispers(room, round, value);
  } else if (action === "fixTurnScore" && round.turnResult && ["turnOver", "complete"].includes(round.stage) &&
    Number.isInteger(value) && value >= 0 && value <= 999) {
    // The host corrects the last turn's score, e.g. after checking an automatic recital score.
    score(round, round.turnResult.team, value - round.turnResult.points);
    round.turnResult.points = value;
    if (round.recital) round.recital.fixed = true;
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
  if (["charades", "whispers", "translation"].includes(round.game) && round.scores) {
    return Object.fromEntries(Object.entries(round.scores).filter(([, points]) => points));
  }
  if (round.kind === "table" && round.tally) return Object.fromEntries(Object.entries(round.tally).filter(([, points]) => points));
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
