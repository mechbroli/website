// The TV: a full-screen show for the whole room. It reads only the public scoreboard.
import { catalog, localText } from "./catalog.js";
import { node } from "./profile.js";
import { renderPublicGame, renderPublicMystery, showTimer } from "./game-view.js";

const both = (value) => {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (value && typeof value === "object") return [value.en, value.zh].filter(Boolean);
  return value ? [String(value)] : [];
};
const nameIn = (round, uid) => round.players?.[uid]?.name ?? "Player";

function bilingualBlock(className, value) {
  const wrap = node("div", undefined, className);
  const [first, second] = both(value);
  if (first) wrap.append(node("p", first, "tv-line-main"));
  if (second && second !== first) wrap.append(node("p", second, "tv-line-second"));
  return wrap;
}

function codeTiles(code) {
  const tiles = node("div", undefined, "tv-code");
  tiles.setAttribute("aria-label", `Room code ${code}`);
  for (const character of code) {
    const tile = node("span", character, "code-tile");
    tile.setAttribute("aria-hidden", "true");
    tiles.append(tile);
  }
  return tiles;
}

function timer(deadline) {
  const clock = node("strong", "", "tv-timer");
  clock.dataset.deadline = deadline;
  return clock;
}

function turnStrip(round, reveal) {
  if (!round.order?.length) return null;
  const strip = node("ol", undefined, "tv-order");
  strip.setAttribute("aria-label", "Turn order");
  round.order.forEach((uid, index) => {
    const item = node("li");
    item.append(node("span", String(index + 1), "tv-order-number"), node("span", nameIn(round, uid)));
    if (index === (round.turn ?? 0) && !round.intro) item.dataset.current = "";
    if (round.solved?.[uid]) item.dataset.done = "";
    if (reveal) item.style.setProperty("--delay", `${index * 0.45}s`);
    strip.append(item);
  });
  if (reveal) strip.dataset.reveal = "";
  return strip;
}

function lobby(main, scoreboard, code) {
  const join = node("section", undefined, "tv-join");
  const url = new URL("../online/", location.href);
  join.append(node("p", "Join on your phone · 用手机加入", "tv-kicker"), codeTiles(code),
    node("p", `${url.host}${url.pathname}`, "tv-url"));
  const people = Object.values(scoreboard.people ?? {});
  const roster = node("section", undefined, "tv-roster");
  roster.append(node("h2", people.length ? `${people.length} joined · 已加入` : "Waiting for players · 等待玩家加入"));
  const teams = Object.entries(scoreboard.teams ?? {}).sort(([, a], [, b]) => a.order - b.order);
  for (const [id, team] of teams) {
    const members = people.filter((person) => person.teamId === id);
    const column = node("div", undefined, "tv-team");
    column.append(node("h3", team.name));
    const list = node("ul");
    members.forEach((person) => list.append(node("li", person.name)));
    column.append(list);
    roster.append(column);
  }
  main.append(join, roster);
}

function titleCard(main, round) {
  const game = catalog[round.game];
  const card = node("section", undefined, "tv-title-card");
  card.append(node("h1", game?.names[1] ?? round.game, "tv-title-zh"), node("p", game?.names[0] ?? "", "tv-title-en"));
  if (game) {
    const rules = node("div", undefined, "tv-rules");
    rules.append(node("p", game.rules[0]), node("p", game.rules[1]));
    card.append(rules);
  }
  const strip = turnStrip(round, round.orderMode === "random");
  if (strip) card.append(node("p", round.orderMode === "random" ? "The draw · 抽签顺序" : "Turn order · 出场顺序", "tv-kicker"), strip);
  main.append(card);
}

function answersView(main, round, scoreboard) {
  const section = node("section", undefined, "tv-answers");
  section.append(node("p", `Question ${round.questionNumber ?? 1} · 第 ${round.questionNumber ?? 1} 题`, "tv-kicker"),
    bilingualBlock("tv-prompt", round.question));
  if (round.game === "who") section.append(node("p", `About ${nameIn(round, round.subject)} · 关于 ${nameIn(round, round.subject)}`, "tv-sub"));
  if (round.choices?.length) {
    const choices = node("ol", undefined, "tv-choices");
    round.choices.forEach((choice) => choices.append(node("li", both(choice).join(" · "))));
    section.append(choices);
  }
  if (round.stage === "answering") {
    const status = node("ul", undefined, "tv-answered");
    for (const uid of Object.keys(round.players)) {
      const item = node("li", nameIn(round, uid));
      if (round.answered?.[uid]) item.dataset.done = "";
      status.append(item);
    }
    section.append(node("p", "Answer on your phone · 在手机上作答", "tv-sub"), status);
  } else {
    if (round.subjectAnswer) section.append(node("p", `${nameIn(round, round.subject)} said · 答案: ${round.subjectAnswer}`, "tv-reveal"));
    if (round.answer) section.append(node("p", `Answer · 答案: ${both(round.answer).join(" / ")}`, "tv-reveal"));
    const groups = node("div", undefined, "tv-groups");
    (round.groups ?? []).forEach((group, index) => {
      const card = node("article", undefined, "tv-group");
      if (round.scoring?.[index]) card.dataset.scoring = "";
      card.style.setProperty("--delay", `${index * 0.25}s`);
      card.append(node("strong", group.text), node("span", group.uids.map((uid) => nameIn(round, uid)).join(", ")),
        node("span", String(group.uids.length), "tv-group-count"));
      groups.append(card);
    });
    section.append(groups);
    const points = Object.entries(round.points ?? {}).filter(([, amount]) => amount);
    if (points.length) {
      const line = node("p", undefined, "tv-points");
      points.forEach(([team, amount]) => line.append(node("span", `${scoreboard.teams?.[team]?.name ?? "Team"} +${amount}`)));
      section.append(line);
    }
  }
  main.append(section);
}

function headsView(main, round) {
  const section = node("section", undefined, "tv-heads");
  const current = round.order?.[round.turn ?? 0];
  if (round.stage !== "complete") {
    section.append(node("p", "Now asking · 正在提问", "tv-kicker"), node("p", nameIn(round, current), "tv-big-name"),
      node("p", "Ask yes/no questions. Everyone else: no hints! · 只能问是非题，其他人别提示！", "tv-sub"));
  }
  const solved = Object.entries(round.reveal ?? round.solved ?? {});
  if (solved.length) {
    const list = node("ul", undefined, "tv-solved");
    for (const [uid, identity] of solved) {
      const item = node("li");
      item.append(node("strong", nameIn(round, uid)), node("span", both(identity).join(" · ")));
      if (round.solved?.[uid]) item.dataset.done = "";
      list.append(item);
    }
    section.append(list);
  }
  main.append(section);
}

function tableView(main, round) {
  const section = node("section", undefined, "tv-table");
  const blocks = round.display?.blocks;
  if (blocks?.length) {
    for (const block of blocks) {
      if (block.items) {
        const list = node("ul", undefined, block.type === "tiles" ? "tv-tiles" : "tv-list");
        block.items.forEach((item) => list.append(node("li", item)));
        section.append(list);
      } else section.append(node("p", block.text, `tv-block tv-block-${block.type}`));
    }
  } else if (round.shared) {
    section.append(bilingualBlock("tv-prompt", round.shared));
  } else {
    section.append(node("p", "Watch the host for the next card · 请看主持人出题", "tv-sub"));
  }
  if (round.recipientName) section.append(node("p", `Secret card sent to ${round.recipientName} · 私人题目已发给 ${round.recipientName}`, "tv-sub"));
  if (round.used?.length) {
    const used = node("ul", undefined, "tv-used");
    used.setAttribute("aria-label", "Answers already used");
    round.used.forEach((answer) => used.append(node("li", answer)));
    section.append(node("p", "Already said · 已说过", "tv-kicker"), used);
  }
  main.append(section);
}

function scoreStrip(scoreboard) {
  const strip = node("footer", undefined, "tv-scores");
  for (const [, team] of Object.entries(scoreboard.teams ?? {}).sort(([, a], [, b]) => a.order - b.order)) {
    const card = node("div", undefined, "tv-score");
    card.append(node("span", team.name, "tv-score-name"), node("strong", String(team.score), "tv-score-value"));
    strip.append(card);
  }
  return strip;
}

export function renderTV(target, scoreboard, code) {
  const round = scoreboard.round;
  const mystery = scoreboard.mystery;
  const shell = node("div", undefined, "tv");
  const top = node("header", undefined, "tv-top");
  const brand = node("div", undefined, "tv-brand");
  brand.append(node("span", "游", "tv-mark"), node("span", scoreboard.title));
  const chip = node("p", `Room ${code} · 房间`, "tv-room");
  top.append(brand);
  if (round && !round.intro) {
    const game = catalog[round.game];
    top.append(node("p", game ? `${game.names[1]} · ${game.names[0]}` : round.game, "tv-now"));
  }
  const deadline = round?.timer?.deadline ?? (round?.stage !== "complete" ? round?.deadline : null);
  if (deadline && !round?.intro) top.append(timer(deadline));
  else if (Number.isFinite(round?.timer?.remaining) && !round?.intro) {
    const seconds = Math.ceil(round.timer.remaining / 1000);
    top.append(node("strong", `${seconds}s`, "tv-timer"));
  }
  top.append(chip);
  const main = node("main", undefined, "tv-main");
  shell.dataset.state = round ? (round.intro ? "intro" : round.kind ?? round.game) : mystery ? "mystery" : "lobby";

  if (!round && !mystery) lobby(main, scoreboard, code);
  else if (!round && mystery) {
    const holder = node("section", undefined, "tv-mystery");
    renderPublicMystery(holder, mystery);
    if (mystery.stage === "briefing") holder.append(node("p", "Check your phone for your secret role · 请在手机上查看你的秘密身份", "tv-kicker"));
    main.append(holder);
  } else if (round.intro) titleCard(main, round);
  else {
    const strip = round.kind === "heads" ? null : turnStrip(round, false);
    if (strip) main.append(strip);
    if (round.kind === "answers") answersView(main, round, scoreboard);
    else if (round.kind === "heads") headsView(main, round);
    else if (round.kind === "table") tableView(main, round);
    else {
      const holder = node("section", undefined, "tv-legacy");
      renderPublicGame(holder, scoreboard, true);
      holder.hidden = false;
      main.append(holder);
    }
    if (round.winner) main.append(node("p", `${scoreboard.teams?.[round.winner]?.name ?? "Team"} wins! · 获胜！`, "tv-winner"));
  }
  shell.append(top, main, scoreStrip(scoreboard));
  target.replaceChildren(shell);
  showTimer();
}
