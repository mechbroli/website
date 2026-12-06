export function shufflePlayers(players) {
  const shuffled = [...players];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function dealImposterRound(room, { id, word, decoy, imposters, players }) {
  if (room.scoreboard.round) return "End the current round before dealing again.";
  if (!word || word.length > 80 || decoy.length > 80) return "Enter a secret word of up to 80 characters.";
  if (decoy && decoy.toLowerCase() === word.toLowerCase()) return "Choose a different word for imposters.";
  if (players.length < 2) return "At least two online players are needed.";
  if (!Number.isInteger(imposters) || imposters < 1 || imposters >= players.length) {
    return "Leave at least one player on the secret word.";
  }

  const cards = Object.fromEntries(players.map(([uid, name], index) => {
    const imposter = index < imposters;
    const card = { roundId: id, name, role: imposter ? "imposter" : "civilian" };
    const cardWord = imposter ? decoy : word;
    if (cardWord) card.word = cardWord;
    return [uid, card];
  }));
  room.imposter = { word, cards };
  room.scoreboard.round = { id, game: "imposter" };
}

export function finishImposterRound(room, roundId) {
  if (room.scoreboard.round?.id !== roundId || room.scoreboard.round?.game !== "imposter") {
    return "This round has already ended.";
  }
  delete room.scoreboard.round;
  delete room.imposter;
}
