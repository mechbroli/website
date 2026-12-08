// Phone-screen engine for the party games that need secret cards, votes or ratings.
// Every game takes turns through round.order; secret parts stay in room.roundSecret
// and on each player's own card in room.gameCards.
import { decks } from "./decks.js";

export const partyGames = new Set(["karaoke", "sketch", "improv", "pitch", "hotseat", "react", "smuggle", "crabs", "contact"]);

const shuffle = (items) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};
const pick = (items) => items[Math.floor(Math.random() * items.length)];
const englishInitials = "ABCDEFGHIJKLMNOPRSTW".split("");
const pinyinInitials = "B P M F D T N L G K H J Q X ZH CH SH R Z C S Y W".split(" ");

const teamOf = (round, uid) => round.players?.[uid]?.teamId;
const current = (round) => round.order?.[round.turn ?? 0];
const teammate = (round, uid) => {
  const team = teamOf(round, uid);
  const others = (round.order ?? []).filter((other) => other !== uid);
  return others.find((other) => teamOf(round, other) === team) ?? others[0];
};

// Draws the next card. Returns { card, secret } where card is public and secret is host-only.
function draw(round, options) {
  switch (round.game) {
    case "karaoke": {
      const pool = options.songs === "zh" ? decks.songsZh : options.songs === "en" ? decks.songsEn : [...decks.songsEn, ...decks.songsZh];
      return { card: {}, secret: { song: pick(pool) } };
    }
    case "sketch": {
      const details = Object.entries(decks.sketchDetails).map(([field, options]) => [field, pick(options)[1]]);
      return { card: {}, secret: { details: Object.fromEntries(details) } };
    }
    case "improv": {
      const letters = options.alphabet === "pinyin" ? pinyinInitials : englishInitials;
      return { card: { letters: shuffle(letters).slice(0, Number(options.initials) === 3 ? 3 : 2) }, secret: {} };
    }
    case "pitch": return { card: { object: pick(decks.objects), buyer: pick(decks.buyers) }, secret: {} };
    case "hotseat": {
      const teams = [...new Set(Object.values(round.players).map((player) => player.teamId))];
      const count = Math.min(5, Math.max(2, Number(options.traps) || 3));
      const traps = shuffle(decks.traps);
      return { card: { scene: pick(decks.scenes),
        traps: Object.fromEntries(teams.map((team, index) => [team, traps.slice(index * count, (index + 1) * count)])) }, secret: {} };
    }
    case "react": {
      const [text, odd, usual] = pick(options.reaction === "drinks" ? decks.drinks : decks.reactions);
      // One team takes turns and the other team guesses, so the odd item goes to someone on the current player's team.
      const team = teamOf(round, current(round));
      const holder = pick(Object.keys(round.players).filter((uid) => teamOf(round, uid) === team));
      return { card: { text, team }, secret: { odd, usual, holder } };
    }
    case "smuggle": {
      const [target, decoy] = pick(decks.props);
      const first = current(round);
      const second = teammate(round, first);
      const pair = shuffle([first, second]);
      return { card: { target, volunteers: [first, second] }, secret: { decoy, real: pair[0], bluffer: pair[1] } };
    }
    case "crabs": {
      const teams = [...new Set(Object.values(round.players).map((player) => player.teamId))];
      const signals = shuffle(decks.signals);
      return { card: {}, secret: { signals: Object.fromEntries(teams.map((team, index) => [team, signals[index % signals.length]])) } };
    }
    case "contact": {
      if (options.source === "zh") {
        const [meaning, word, pinyin] = pick(decks.contactZh);
        const spelling = pinyin.toUpperCase().split(" ");
        return { card: { letters: spelling.length, shown: [spelling[0]] }, secret: { word: [meaning, word], spelling } };
      }
      const word = pick(decks.contactEn);
      return { card: { letters: word.length, shown: [word[0]] }, secret: { word: [word, word], spelling: [...word] } };
    }
  }
  return { card: {}, secret: {} };
}

// What each player's phone shows for the current card.
function deal(room, round, secret) {
  const performer = current(round);
  room.gameCards = {};
  for (const uid of Object.keys(round.players)) {
    const card = { id: round.id, role: "Player", turn: round.turn ?? 0 };
    const mine = uid === performer;
    switch (round.game) {
      case "karaoke":
        if (mine) Object.assign(card, { role: "Performer", song: secret.song });
        else card.role = "Guesser";
        break;
      case "sketch":
        if (mine) Object.assign(card, { role: "Witness", details: secret.details });
        else if (uid === round.artist) card.role = "Artist";
        break;
      case "improv":
      case "pitch":
        card.role = mine ? "Performer" : "Judge";
        break;
      case "hotseat":
        card.role = "Player";
        break;
      case "react":
        Object.assign(card, { item: uid === secret.holder ? secret.odd : secret.usual, odd: uid === secret.holder });
        break;
      case "smuggle":
        if (uid === secret.real) Object.assign(card, { role: "Volunteer", feeling: round.card.target, real: true });
        else if (uid === secret.bluffer) Object.assign(card, { role: "Volunteer", feeling: secret.decoy, real: false });
        else card.role = "Questioner";
        break;
      case "crabs":
        Object.assign(card, { signal: secret.signals[teamOf(round, uid)] });
        break;
      case "contact":
        card.role = "Guesser";
        break;
    }
    room.gameCards[uid] = card;
  }
}

function newCard(room, round, options) {
  const { card, secret } = draw(round, options);
  if (round.game === "sketch") round.artist = (round.order ?? [])[((round.turn ?? 0) + 1) % (round.order?.length || 1)];
  round.card = card;
  round.stage = round.game === "sketch" ? "study" : round.game === "react" ? "turns" : "playing";
  for (const key of ["revealed", "rated", "ratings", "voted", "votes", "result", "deadline"]) delete round[key];
  if (round.game === "sketch") round.deadline = Date.now() + 20000;
  room.roundSecret = { ...secret, options, ratings: {}, votes: {} };
  deal(room, round, room.roundSecret);
}

export function startParty(room, round, options) {
  round.passLimit = Number.isInteger(options.passes) && options.passes >= -1 && options.passes <= 9 ? options.passes : 2;
  round.passed = 0;
  const players = Object.keys(round.players);
  if (players.length < 2) return "This game needs at least two joined players.";
  if (["smuggle", "react", "hotseat"].includes(round.game) && new Set(Object.values(round.players).map((p) => p.teamId)).size < 2) {
    return "This game needs players on at least two teams.";
  }
  round.kind = "party";
  if (!round.order?.length) round.order = shuffle(players);
  round.turn = 0;
  round.tally = {};
  newCard(room, round, options);
}

const add = (round, team, amount) => {
  if (!team || !amount) return;
  round.tally ??= {};
  round.tally[team] = (round.tally[team] ?? 0) + amount;
};

function voters(round) {
  if (round.game === "react") return Object.keys(round.players).filter((uid) => teamOf(round, uid) !== round.card.team);
  if (round.game === "smuggle") {
    const team = teamOf(round, round.card.volunteers[0]);
    return Object.keys(round.players).filter((uid) => !round.card.volunteers.includes(uid) && teamOf(round, uid) !== team);
  }
  return [];
}

const canPass = (round) => round.passLimit < 0 || (round.passed ?? 0) < (round.passLimit ?? 2);

export function canProcessParty(round, uid, action) {
  if (round.game === "karaoke" && round.stage === "playing" && action.kind === "pass") return uid === current(round) && canPass(round);
  if (round.stage === "rating") return action.kind === "rate" && uid !== current(round) && !round.rated?.[uid]
    && Number.isInteger(action.count) && action.count >= 1 && action.count <= 5;
  if (round.stage === "voting") return action.kind === "suspect" && voters(round).includes(uid) && !round.voted?.[uid]
    && Object.hasOwn(round.players, action.target);
  return false;
}

export function processParty(room, round, entries) {
  const secret = room.roundSecret ??= {};
  if (round.game === "karaoke" && entries.some(([, action]) => action.kind === "pass")) {
    round.passed = (round.passed ?? 0) + 1;
    newCard(room, round, secret.options ?? {});
    round.tick += 1;
    delete room.inbox;
    return;
  }
  for (const [uid, action] of entries) {
    if (action.kind === "rate") {
      (secret.ratings ??= {})[uid] = action.count;
      (round.rated ??= {})[uid] = true;
    }
    if (action.kind === "suspect") {
      (secret.votes ??= {})[uid] = action.target;
      (round.voted ??= {})[uid] = true;
    }
  }
}

export function controlParty(room, round, action, value) {
  const secret = room.roundSecret ??= {};
  const performer = current(round);
  const options = secret.options ?? {};
  switch (action) {
    case "partyNext": {
      round.turn = ((round.turn ?? 0) + 1) % round.order.length;
      round.passed = 0;
      newCard(room, round, options);
      return;
    }
    case "partyRedraw": newCard(room, round, options); return;
    case "partyTimer": round.deadline = Date.now() + Math.max(5, Math.min(300, Number(value) || 30)) * 1000; return;
    case "partyAward": {
      if (!Object.hasOwn(room.scoreboard.teams ?? {}, value?.team)) return "Choose a team.";
      add(round, value.team, Number.isInteger(value.amount) ? value.amount : 1);
      return;
    }
    case "partyGuessed":
    case "partyReveal": {
      if (action === "partyGuessed") add(round, teamOf(round, performer), 1);
      if (round.game === "karaoke") round.revealed = { song: secret.song };
      if (round.game === "contact") round.revealed = { word: secret.word };
      round.stage = "revealed";
      return;
    }
    case "contactLetter": {
      if (round.game !== "contact") return "That action is no longer available.";
      const shown = round.card.shown?.length ?? 1;
      if (shown < round.card.letters) round.card.shown = secret.spelling.slice(0, shown + 1);
      return;
    }
    case "sketchDescribe": {
      if (round.stage !== "study") return "That action is no longer available.";
      round.stage = "describe";
      round.deadline = Date.now() + 45000;
      const witness = room.gameCards?.[performer];
      if (witness) delete witness.details;
      return;
    }
    case "sketchScore": {
      const details = Number(value);
      if (!Number.isInteger(details) || details < 0 || details > 6) return "Choose 0 to 6 details.";
      add(round, teamOf(round, performer), details);
      round.revealed = { details: secret.details, score: details };
      round.stage = "revealed";
      delete round.deadline;
      return;
    }
    case "partyRate": round.stage = "rating"; round.rated = {}; secret.ratings = {}; delete round.deadline; return;
    case "partyScore": {
      const scores = Object.values(secret.ratings ?? {});
      const average = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
      add(round, teamOf(round, performer), Math.round(average));
      round.result = { average: Math.round(average * 10) / 10, count: scores.length };
      round.stage = "revealed";
      return;
    }
    case "hotseatBreach": {
      if (!round.card?.traps?.[value]) return "Choose a team.";
      round.breaches ??= {};
      round.breaches[value] = (round.breaches[value] ?? 0) + 1;
      return;
    }
    case "hotseatFinish": {
      const breaches = Object.keys(round.card.traps).map((team) => [team, round.breaches?.[team] ?? 0]).sort((a, b) => a[1] - b[1]);
      if (breaches.length > 1 && breaches[0][1] < breaches[1][1]) add(round, breaches[0][0], 1);
      round.result = { breaches: Object.fromEntries(breaches) };
      round.stage = "revealed";
      delete round.breaches;
      return;
    }
    case "partyVote": {
      if (!["react", "smuggle"].includes(round.game)) return "That action is no longer available.";
      round.stage = "voting";
      round.voted = {};
      secret.votes = {};
      return;
    }
    case "partyResult": {
      if (round.stage !== "voting") return "That action is no longer available.";
      const answer = round.game === "react" ? secret.holder : secret.bluffer;
      const votes = secret.votes ?? {};
      const correct = Object.entries(votes).filter(([, target]) => target === answer).map(([uid]) => uid);
      const hidingTeam = round.game === "react" ? teamOf(round, secret.holder) : teamOf(round, round.card.volunteers[0]);
      if (correct.length * 2 > Object.keys(votes).length && correct.length) {
        new Set(correct.map((uid) => teamOf(round, uid))).forEach((team) => add(round, team, 1));
      } else add(round, hidingTeam, 1);
      round.votes = votes;
      round.revealed = round.game === "react"
        ? { holder: secret.holder, odd: secret.odd, usual: secret.usual }
        : { real: secret.real, bluffer: secret.bluffer, decoy: secret.decoy };
      round.stage = "revealed";
      return;
    }
  }
  return "That action is no longer available.";
}
