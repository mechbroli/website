import { openInfo, turnInfo, whispersModes } from "./online-games.js";
import { node, playerBubble } from "./profile.js";

// Player bubbles (emoji or photo) for whoever is drawing: phones, host and TV each pass the profiles they can read.
let profiles = {};
export function setProfiles(value) { profiles = value ?? {}; }
export function bubble(uid, name, extra) {
  const item = playerBubble(name, profiles[uid]);
  if (extra) item.append(node("small", extra, "bubble-extra"));
  return item;
}
export function bubbleRow(target, entries, className = "") {
  const row = node("div", undefined, `bubble-row ${className}`.trim());
  for (const [uid, name, extra] of entries) row.append(bubble(uid, name, extra));
  target.append(row);
  return row;
}
import { catalog, gameName, localText } from "./catalog.js";

function displayText(value, lang) {
  return !lang && value?.en && value?.zh ? `${value.en}
${value.zh}` : localText(value, lang);
}

function text(language, en, zh) {
  return language ? (language === "zh" ? zh : en) : `${en} · ${zh}`;
}

export function button(label, onClick, disabled = false) {
  const control = node("button", label);
  control.type = "button";
  control.disabled = disabled;
  control.addEventListener("click", onClick);
  return control;
}

export function field(label, control) {
  const container = node("label", label);
  if (!control.hasAttribute("aria-label")) control.setAttribute("aria-label", label);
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

const passText = (round) => round.passLimit < 0 ? "∞" : round.passLimit ?? 2;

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

export function wordGrid(round, key, guess, lang) {
  const grid = node("div", undefined, "word-grid");
  round.words.forEach(([en, zh], index) => {
    const open = round.opened?.["c" + index];
    const tile = guess ? button(en, () => guess(index), Boolean(open)) : node("div", en);
    tile.classList.add("word-tile");
    if (zh && en !== zh) tile.append(node("small", zh));
    if (open || key?.[index]) {
      const type = open ?? key[index];
      tile.dataset.wordRole = type;
      const [enRole, zhRole] = { red: ["Red", "红队"], blue: ["Blue", "蓝队"], neutral: ["Neutral", "中立"], loss: ["Loss", "淘汰"] }[type];
      tile.append(node("small", lang === "zh" ? zhRole : enRole));
    }
    grid.append(tile);
  });
  return grid;
}

export function renderPublicGame(target, scoreboard, board = true, lang) {
  const round = scoreboard?.round;
  target.replaceChildren();
  target.hidden = !round;
  if (!round) return;
  const t = (en, zh) => text(lang, en, zh);
  target.append(node("h2", gameName(round.game, lang)));
  if (round.winner) target.append(node("p", `${teamName(scoreboard, round.winner)} wins · 获胜`, "game-result"));
  if (round.intro && catalog[round.game]) {
    const rules = catalog[round.game].rules;
    target.append(node("p", t("How to play", "玩法"), "muted"), node("p", lang ? rules[lang === "zh" ? 1 : 0] : `${rules[0]}\n${rules[1]}`, "story"));
  }
  if (round.order?.length) {
    const order = node("ol", undefined, "turn-list");
    round.order.forEach((uid, index) => {
      const item = node("li");
      item.append(bubble(uid, roundName(round, uid)));
      if (index === (round.turn ?? 0) && !round.intro) item.dataset.current = "";
      if (round.solved?.[uid]) item.dataset.done = "";
      order.append(item);
    });
    target.append(node("p", t("Turn order", "出场顺序"), "muted"), order);
  }
  if (round.kind === "answers") {
    target.append(node("p", displayText(round.question, lang), "story"));
    if (round.choices?.length) addItems(target, round.choices.map((choice, index) => `${"ABCD"[index]} · ${localText(choice, lang)}`));
    if (round.stage === "answering") {
      const done = Object.keys(round.answered ?? {}).length;
      target.append(node("p", t(`${done}/${Object.keys(round.players).length} answered`, `已作答 ${done}/${Object.keys(round.players).length}`), "muted"));
    } else {
      if (round.subjectAnswer) target.append(node("p", t(`${roundName(round, round.subject)} said: ${round.subjectAnswer}`, `${roundName(round, round.subject)} 的答案：${round.subjectAnswer}`), "game-result"));
      if (round.answer) target.append(node("p", t(`Answer: ${localText(round.answer, "en")}`, `答案：${localText(round.answer, "zh")}`), "game-result"));
      for (const [index, group] of (round.groups ?? []).entries()) {
        target.append(node("p", `${round.scoring?.[index] ? "★ " : ""}${group.text}`, "answer-heading"));
        bubbleRow(target, group.uids.map((uid) => [uid, roundName(round, uid)]), "bubble-row-small");
      }
    }
    return;
  }
  if (round.kind === "heads") {
    const current = round.order?.[round.turn ?? 0];
    if (round.stage !== "complete") target.append(node("p", t(`${roundName(round, current)} is asking yes/no questions.`, `${roundName(round, current)} 正在提问。`)));
    const solved = Object.entries(round.reveal ?? round.solved ?? {});
    if (solved.length) addItems(target, solved.map(([uid, identity]) => `${roundName(round, uid)} · ${Array.isArray(identity) ? (lang === "zh" ? identity[1] : lang ? identity[0] : identity.join(" · ")) : identity}`));
    return;
  }
  if (round.kind === "table") {
    if (round.display?.blocks?.length) {
      for (const block of round.display.blocks) {
        if (block.items) addItems(target, block.items);
        else target.append(node("p", block.text, block.type === "prompt" ? "story display-prompt" : "story"));
      }
    }
    if (round.used?.length) target.append(node("p", t(`Already said: ${round.used.join(", ")}`, `已说过：${round.used.join("，")}`), "muted"));
    if (round.shared) target.append(node("p", displayText(round.shared, lang), "story"));
    else if (!round.display?.blocks?.length) target.append(node("p", t("Follow the host’s instructions and play together in the room.", "请听主持人的说明，在现场一起玩。")));
    if (round.recipientName) target.append(node("p", t(`Private prompt sent to ${round.recipientName}.`, `私人题目已发送给 ${round.recipientName}。`), "muted"));
    return;
  }
  if (["charades", "whispers", "translation"].includes(round.game) && round.scores) {
    teamTurnView(target, round, scoreboard, t);
    return;
  }
  if (round.game === "codenames") {
    if (round.stage !== "complete") {
      const next = round.stage === "clue" ? t("clue-giver, give your clue (out loud or typed)", "提示者请给出提示（口头或输入）") : t("choosing words", "正在猜词");
      target.append(node("p", `${teamName(scoreboard, round.teams[round.turn])} · ${next}`));
    }
    target.append(node("p", t(`Words left · Red ${round.left.red} · Blue ${round.left.blue}`, `剩余词语 · 红队 ${round.left.red} · 蓝队 ${round.left.blue}`)));
    if (round.clue) target.append(node("p", t(`Clue · ${round.clue.text} (${round.clue.count})`, `提示 · ${round.clue.text}（${round.clue.count}）`), "game-result"));
    if (board) target.append(wordGrid(round, null, null, lang));
  } else if (round.game === "crops") {
    target.append(node("p", t(`Phase ${round.phase} · Round ${(round.step % 3) + 1} of 3`, `第 ${round.phase} 阶段 · 第 ${(round.step % 3) + 1}/3 局`)));
    if (round.stage === "choosing") {
      addItems(target, round.pots.map((amount, i) => `${round.phase === 2 ? "Centre pot" : "Pot " + String.fromCharCode(65 + i)} · ${amount} tokens`));
    }
    if (round.tied) target.append(node("p", `Tie · ${round.tied.map((id) => round.teams[id]).join(", ")}`, "game-result"));
    addItems(target, Object.entries(round.teams).map(([id, name]) =>
      `${name} · ${round.balances[id]} tokens${["revealed", "complete"].includes(round.stage) && round.reveal?.[id] ? " · " + round.reveal[id] : ""}`));
    if (round.stage === "choosing") target.append(node("p", t("Captains lock in a choice on their phones.", "队长在手机上秘密选择。"), "muted"));
  } else if (round.game === "charades") {
    const timer = node("strong", "", "game-timer");
    timer.dataset.deadline = round.deadline;
    if (round.stage !== "complete") target.append(timer);
    target.append(node("p", `${teamName(scoreboard, round.team)} · ${round.mode === "relay" ? "Relay" : "Classic"} · ${round.correct} correct · ${round.passed}/${passText(round)} passes`));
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
      target.append(node("p", round.stage === "clues" ? t("Give a short clue for your word.", "写一句线索。") : t("Vote for a suspect on your phone.", "在手机上投票。")));
    }
    if (round.clues) addItems(target, Object.entries(round.clues).map(([uid, clue]) => `${roundName(round, uid)} · ${clue}`));
    if (round.solution) {
      target.append(node("p", `Secret word · ${round.solution.word}`, "game-result"));
      target.append(node("p", t("The imposters were", "内鬼是"), "game-result"));
      bubbleRow(target, round.solution.imposters.map((uid) => [uid, roundName(round, uid)]), "bubble-row-large");
      target.append(node("p", t("Votes", "票数"), "muted"));
      bubbleRow(target, Object.entries(round.tallies).sort((a, b) => b[1] - a[1])
        .map(([uid, total]) => [uid, roundName(round, uid), t(`${total} vote${total === 1 ? "" : "s"}`, `${total} 票`)]));
    }
  }
}

// Charades, Telephone and Lost in Translation: whose turn it is, the clock and every team's score.
export function turnHeadline(round, scoreboard, t) {
  const info = turnInfo(round);
  if (round.stage === "complete") return t("Game over", "游戏结束");
  if (round.style === "open") {
    const open = openInfo(round);
    const who = roundName(round, open.uid);
    const team = teamName(scoreboard, round.players?.[open.uid]?.teamId);
    return t(`${who} (${team}) · prompt ${open.prompt} of ${open.perActor} · round ${open.round} of ${open.rounds}`,
      `${who}（${team}）· 第 ${open.prompt}/${open.perActor} 题 · 第 ${open.round}/${open.rounds} 轮`);
  }
  if (round.stage === "turnOver") return t(`Up next: ${teamName(scoreboard, info.team)} · round ${info.number} of ${info.rounds}`, `下一队：${teamName(scoreboard, info.team)} · 第 ${info.number}/${info.rounds} 轮`);
  return t(`${teamName(scoreboard, info.team)}’s turn · round ${info.number} of ${info.rounds}`, `${teamName(scoreboard, info.team)} 上场 · 第 ${info.number}/${info.rounds} 轮`);
}

function teamTurnView(target, round, scoreboard, t) {
  target.append(node("p", turnHeadline(round, scoreboard, t), "game-result"));
  const live = !["complete", "turnOver"].includes(round.stage);
  if (live && round.deadline) {
    const timer = node("strong", "", "game-timer");
    timer.dataset.deadline = round.deadline;
    target.append(timer);
  }
  if (live) {
    if (round.game === "charades") target.append(node("p", t(`Acting · ${roundName(round, round.actor)}`, `表演 · ${roundName(round, round.actor)}`)));
    if (round.game === "translation") target.append(node("p", t(`${roundName(round, round.lead)} gives clues. Call out your answers.`, `${roundName(round, round.lead)} 出提示，大家口头抢答。`)));
    if (round.game === "charades" && round.style !== "open" && round.mode === "relay" && round.lineup?.length) {
      target.append(node("p", t(`Guessing · ${roundName(round, round.lineup[round.step])}`, `猜题 · ${roundName(round, round.lineup[round.step])}`)));
    }
    if (round.game === "whispers") {
      target.append(node("p", `${whispersModes[round.mode]}`));
      if (round.stage === "passing" || round.stage === "guessing") {
        target.append(node("p", t(`Turn ${round.step + 1}/${round.lineup.length} · ${roundName(round, round.lineup[round.step])}`, `第 ${round.step + 1}/${round.lineup.length} 位 · ${roundName(round, round.lineup[round.step])}`)));
      }
    }
    if (round.game !== "whispers") target.append(node("p", t(`${round.passed ?? 0}/${passText(round)} passes used`, `已跳过 ${round.passed ?? 0}/${passText(round)} 次`), "muted"));
  }
  if (round.buzz && live) {
    const who = roundName(round, round.buzz.uid);
    target.append(node("p", t(`🔔 ${who} (${teamName(scoreboard, round.buzz.team)}) buzzed first!`, `🔔 ${who}（${teamName(scoreboard, round.buzz.team)}）抢答成功！`), "buzz-banner"));
  } else if (round.style === "open" && live) target.append(node("p", t("Buzz in with 抢答 on your phone, or shout it out!", "在手机上点“抢答”，或者直接大声说出答案！"), "muted"));
  if (round.lastGuess) target.append(node("p", round.game === "whispers" ? t(`Final answer · ${round.lastGuess}`, `最终答案 · ${round.lastGuess}`) : t(`Last guess · ${round.lastGuess}`, `最新猜测 · ${round.lastGuess}`)));
  if (round.answer) target.append(node("p", t(`Original · ${round.answer.join(" / ")}`, `原题 · ${round.answer.join(" / ")}`), "game-result"));
  if (round.recital && !round.recital.fixed) target.append(node("p", t(`${round.recital.matched} of ${round.recital.total} words kept`, `保留了 ${round.recital.matched}/${round.recital.total} 个词`)));
  if (round.turnResult && round.stage !== "acting" && round.stage !== "playing") {
    target.append(node("p", t(`${teamName(scoreboard, round.turnResult.team)} scored ${round.turnResult.points} last turn`, `${teamName(scoreboard, round.turnResult.team)} 上一轮得 ${round.turnResult.points} 分`)));
  }
  addItems(target, Object.entries(round.scores).map(([id, points]) => `${teamName(scoreboard, id)} · ${points}`));
  showTimer();
}

export function renderPublicMystery(target, mystery, lang) {
  target.replaceChildren();
  target.hidden = !mystery;
  if (!mystery) return;
  const t = (en, zh) => text(lang, en, zh);
  target.toggleAttribute("data-briefing", mystery.stage === "briefing" && !lang);
  target.append(node("h2", t("The Mystery", "推理之夜")), node("p", displayText(mystery.story, lang), "story"));
  const reports = Object.values(mystery.reports ?? {}).sort((a, b) => a.number - b.number);
  if (lang && !reports.length) target.append(node("p", t("Recovered clues will appear here after each game.", "每局结束后，获得的线索会出现在这里。"), "muted"));
  for (const { game, gameId, number: order, round: played, bonus, success, destroyed, clues } of reports) {
    const report = node("details", undefined, "mystery-report");
    report.open = order === reports.length;
    const title = gameId ? gameName(gameId, lang) : game;
    const found = clues?.length ?? 0;
    const lost = destroyed ?? success;
    const number = played ?? order;
    report.append(node("summary", bonus ? t("Bonus clue from the host", "主持人发放的额外线索")
      : t(`Round ${number} · ${title}: ${found} clue${found === 1 ? "" : "s"} recovered${lost ? `, ${lost} destroyed by secret tasks` : ""}`,
        `第 ${number} 局 · ${title}：获得 ${found} 条线索${lost ? `，${lost} 条被秘密任务销毁` : ""}`)));
    if (clues) {
      const list = node("ul", undefined, "game-list evidence-list");
      clues.forEach((clue) => list.append(node("li", displayText(clue, lang))));
      report.append(list);
    } else report.append(node("p", t("No public evidence recovered.", "本局没有获得公开线索。")));
    target.append(report);
  }
  if (mystery.stage === "voting") target.append(node("p", t("Final voting is open on player phones.", "请在手机上完成最终投票。"), "game-result"));
  if (mystery.result) {
    target.append(node("p", t("The imposters were", "内鬼是"), "game-result"));
    bubbleRow(target, mystery.result.imposters.map((uid) => [uid, mystery.names[uid]]), "bubble-row-large");
    target.append(node("p", t(`${mystery.result.ballots} anonymous ballots`, `${mystery.result.ballots} 张匿名选票`)));
    const weight = mystery.vote === "ranked" ? ["points", "分"] : ["votes", "票"];
    bubbleRow(target, Object.entries(mystery.result.tallies).sort((a, b) => b[1] - a[1]).map(([uid, total]) =>
      [uid, mystery.names[uid], t(`${total} ${weight[0]}`, `${total} ${weight[1]}`)]));
  }
}
