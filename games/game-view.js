import { games, whispersModes } from "./online-games.js";
import { node } from "./profile.js";

export function button(label, onClick, disabled = false) {
  const control = node("button", label);
  control.type = "button";
  control.disabled = disabled;
  control.addEventListener("click", onClick);
  return control;
}

export function field(label, control) {
  const container = node("label", label);
  container.append(control);
  return container;
}

export function select(options, value) {
  const control = node("select");
  for (const [id, label] of options) {
    const option = node("option", label);
    option.value = id;
    control.append(option);
  }
  if (value !== undefined) control.value = value;
  return control;
}

export function input(value = "", maxLength = 80, required = true) {
  const control = node("input");
  control.value = value;
  control.maxLength = maxLength;
  control.required = required;
  control.autocomplete = "off";
  return control;
}

export function number(value, min, max) {
  const control = node("input");
  control.type = "number";
  control.min = min;
  control.max = max;
  control.value = value;
  control.required = true;
  return control;
}

export function form(label, onSubmit, ...fields) {
  const wrapper = node("form", undefined, "form-row");
  const submit = node("button", label);
  submit.type = "submit";
  wrapper.append(...fields, submit);
  wrapper.addEventListener("submit", (event) => {
    event.preventDefault();
    onSubmit();
  });
  return wrapper;
}

export function addItems(target, items) {
  const list = node("ul", undefined, "game-list");
  for (const item of items) list.append(node("li", item));
  target.append(list);
}

function teamName(scoreboard, id) {
  return scoreboard.teams?.[id]?.name ?? "Team";
}

function roundName(round, id) {
  return round.players?.[id]?.name ?? "Player";
}

export function showTimer() {
  for (const timer of document.querySelectorAll("[data-deadline]")) {
    const seconds = Math.max(0, Math.ceil((Number(timer.dataset.deadline) - Date.now()) / 1000));
    timer.textContent = `${seconds}s`;
  }
  for (const control of document.querySelectorAll("[data-acting-deadline]")) {
    if (Number(control.dataset.actingDeadline) < Date.now()) control.disabled = true;
  }
}

export function wordGrid(round, key, guess) {
  const grid = node("div", undefined, "word-grid");
  round.words.forEach(([en, zh], index) => {
    const open = round.opened?.["c" + index];
    const tile = guess ? button(en, () => guess(index), Boolean(open)) : node("div", en);
    tile.classList.add("word-tile");
    if (zh && en !== zh) tile.append(node("small", zh));
    if (open || key?.[index]) {
      const type = open ?? key[index];
      tile.dataset.wordRole = type;
      tile.append(node("small", { red: "Red", blue: "Blue", neutral: "Neutral", loss: "Loss" }[type]));
    }
    grid.append(tile);
  });
  return grid;
}

export function renderPublicGame(target, scoreboard, board = true) {
  const round = scoreboard?.round;
  target.replaceChildren();
  target.hidden = !round;
  if (!round) return;
  target.append(node("h2", games[round.game]));
  if (round.winner) target.append(node("p", `${teamName(scoreboard, round.winner)} wins · 获胜`, "game-result"));
  if (round.game === "codenames") {
    if (round.stage !== "complete") {
      const next = round.stage === "clue" ? "waiting for a clue · 等待提示" : "choosing words · 正在猜词";
      target.append(node("p", `${teamName(scoreboard, round.teams[round.turn])} · ${next}`));
    }
    target.append(node("p", `Red 红队 ${round.left.red} · Blue 蓝队 ${round.left.blue} · words left / 剩余词语`));
    if (round.clue) target.append(node("p", `Clue 提示 · ${round.clue.text} (${round.clue.count})`, "game-result"));
    if (board) target.append(wordGrid(round));
  } else if (round.game === "crops") {
    target.append(node("p", `Phase ${round.phase} · Round ${(round.step % 3) + 1} of 3`));
    if (round.stage === "choosing") {
      addItems(target, round.pots.map((amount, i) => `${round.phase === 2 ? "Centre pot" : "Pot " + String.fromCharCode(65 + i)} · ${amount} tokens`));
    }
    if (round.tied) target.append(node("p", `Tie · ${round.tied.map((id) => round.teams[id]).join(", ")}`, "game-result"));
    addItems(target, Object.entries(round.teams).map(([id, name]) =>
      `${name} · ${round.balances[id]} tokens${["revealed", "complete"].includes(round.stage) && round.reveal?.[id] ? " · " + round.reveal[id] : ""}`));
    if (round.stage === "choosing") target.append(node("p", "Captains lock in a choice on their phones. · 队长在手机上秘密选择。", "muted"));
  } else if (round.game === "charades") {
    const timer = node("strong", "", "game-timer");
    timer.dataset.deadline = round.deadline;
    if (round.stage !== "complete") target.append(timer);
    target.append(node("p", `${teamName(scoreboard, round.team)} · ${round.mode === "relay" ? "Relay" : "Classic"} · ${round.correct} correct · ${round.passed}/2 passes`));
    if (round.stage !== "complete") {
      target.append(node("p", `Acting · ${roundName(round, round.actor)}`));
      if (round.mode === "relay") target.append(node("p", `Guessing · ${roundName(round, round.lineup[round.step])}`));
    }
    if (round.lastGuess) target.append(node("p", `Last guess · ${round.lastGuess}`));
    showTimer();
  } else if (round.game === "whispers") {
    target.append(node("p", `${teamName(scoreboard, round.team)} · ${whispersModes[round.mode]}`));
    if (round.stage === "passing" || round.stage === "guessing") {
      target.append(node("p", `Turn ${round.step + 1}/${round.lineup.length} · ${roundName(round, round.lineup[round.step])}`));
    }
    if (round.lastGuess) target.append(node("p", `Final answer · ${round.lastGuess}`));
    if (round.answer) target.append(node("p", `Original · ${round.answer.join(" / ")}`, "game-result"));
    if (round.stage === "complete") target.append(node("p", `${round.correct} points · 得分`));
  } else if (round.game === "imposter") {
    if (!round.stage) {
      target.append(node("p", "Private cards have been dealt. · 秘密身份卡已发出。"));
      return;
    }
    if (round.stage === "clues" || round.stage === "voting") {
      target.append(node("p", round.stage === "clues" ? "Give a short clue for your word. · 写一句线索。" : "Vote for a suspect on your phone. · 在手机上投票。"));
    }
    if (round.clues) addItems(target, Object.entries(round.clues).map(([uid, clue]) => `${roundName(round, uid)} · ${clue}`));
    if (round.solution) {
      target.append(node("p", `Secret word · ${round.solution.word}`, "game-result"));
      target.append(node("p", `Imposters · ${round.solution.imposters.map((uid) => roundName(round, uid)).join(", ")}`, "game-result"));
      addItems(target, Object.entries(round.tallies).sort((a, b) => b[1] - a[1]).map(([uid, total]) => `${roundName(round, uid)} · ${total} votes`));
    }
  }
}

export function renderPublicMystery(target, mystery) {
  target.replaceChildren();
  target.hidden = !mystery;
  if (!mystery) return;
  target.append(node("h2", "The Mystery · 推理之夜"), node("p", mystery.story, "story"));
  const reports = Object.values(mystery.reports ?? {}).sort((a, b) => a.number - b.number);
  for (const { game, number: order, success, clues } of reports) {
    const report = node("details", undefined, "mystery-report");
    report.open = order === reports.length;
    report.append(node("summary", `Game ${order} · ${game} · ${success} secret task${success === 1 ? "" : "s"} completed`));
    if (clues) addItems(report, clues);
    else report.append(node("p", "No public evidence recovered. · 没有获得公开线索。"));
    target.append(report);
  }
  if (mystery.stage === "voting") target.append(node("p", "Final voting is open on player phones. · 请在手机上投票。", "game-result"));
  if (mystery.result) {
    target.append(node("p", `Imposters · ${mystery.result.imposters.map((uid) => mystery.names[uid]).join(", ")}`, "game-result"));
    target.append(node("p", `${mystery.result.ballots} anonymous ballots · 匿名投票`));
    const weight = mystery.vote === "ranked" ? "points" : "votes";
    addItems(target, Object.entries(mystery.result.tallies).sort((a, b) => b[1] - a[1]).map(([uid, total]) => `${mystery.names[uid]} · ${total} ${weight}`));
  }
}
