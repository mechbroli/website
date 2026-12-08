// Secret letters: players post to an outbox, the host tab delivers them to each player's mailbox.
// Delivery runs on the host so anonymous senders stay hidden and the host's limit is enforced.

export function letterRules(scoreboard) {
  const rules = scoreboard?.letters ?? {};
  return {
    enabled: rules.enabled !== false,
    anonymous: ["choice", "always", "never"].includes(rules.anonymous) ? rules.anonymous : "choice",
    limit: Number.isInteger(rules.limit) && rules.limit > 0 ? rules.limit : 0,
    per: rules.per === "game" ? "game" : "night"
  };
}

// Letters a player has sent that count against the limit: all night, or since the last game closed.
export function lettersUsed(scoreboard, status) {
  const rules = letterRules(scoreboard);
  if (rules.per === "night") return status?.sent ?? 0;
  return status?.period === (scoreboard?.letterPeriod ?? 0) ? status.periodSent ?? 0 : 0;
}

export function saveLetterRules(room, { enabled, anonymous, limit, per }) {
  if (!["choice", "always", "never"].includes(anonymous)) return "Choose how sender names are shown.";
  if (!Number.isInteger(limit) || limit < 0 || limit > 99) return "Enter a letter limit from 0 to 99, where 0 means unlimited.";
  room.scoreboard.letters = { enabled: Boolean(enabled), anonymous, limit, per: per === "game" ? "game" : "night" };
}

export function pendingLetters(room) {
  return Object.entries(room?.outbox ?? {}).flatMap(([uid, letters]) =>
    Object.entries(letters ?? {}).map(([id, letter]) => ({ uid, id, letter })));
}

export function deliverLetters(room, now) {
  const rules = letterRules(room.scoreboard);
  const pending = pendingLetters(room).sort((a, b) => (a.letter.sentAt ?? 0) - (b.letter.sentAt ?? 0));
  if (!pending.length) return "No letters to deliver.";
  room.letterStatus ??= {};
  room.mail ??= {};
  for (const { uid, id, letter } of pending) {
    const sender = room.roster?.[uid];
    const status = room.letterStatus[uid] ??= { sent: 0 };
    const text = String(letter.text ?? "").trim().slice(0, 280);
    const online = (other) => other !== uid && room.roster?.[other]?.online;
    const recipients = letter.to === "all" ? Object.keys(room.roster ?? {}).filter(online) : [letter.to].filter(online);
    let problem = "";
    if (!rules.enabled) problem = "The host has switched letters off.";
    else if (!sender) problem = "Join a team before sending letters.";
    else if (rules.limit && lettersUsed(room.scoreboard, status) >= rules.limit) {
      problem = rules.per === "game" ? "You’ve used all your letters for this game." : "You’ve used all your letters.";
    }
    else if (!text) problem = "Write something first.";
    else if (!recipients.length) problem = "That player isn’t in the room any more.";
    if (problem) {
      status.rejected = { id, reason: problem };
      continue;
    }
    const anonymous = rules.anonymous === "always" || (rules.anonymous === "choice" && letter.anonymous === true);
    for (const to of recipients) {
      const box = room.mail[to] ??= {};
      box[id] = { text, at: now, ...(letter.to === "all" ? { toAll: true } : {}), ...(anonymous ? {} : { from: sender.name }) };
      const ids = Object.keys(box).sort((a, b) => box[a].at - box[b].at);
      while (ids.length > 100) delete box[ids.shift()];
    }
    status.sent += 1;
    const period = room.scoreboard.letterPeriod ?? 0;
    status.periodSent = status.period === period ? (status.periodSent ?? 0) + 1 : 1;
    status.period = period;
    status.delivered = id;
    delete status.rejected;
  }
  delete room.outbox;
}
