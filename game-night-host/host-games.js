import { answerGames, charadeDecks, closeGame, controlGame, cropChoices, currentActions, games, prepareGame,
  startGame, suggestedLeader, whispersModes } from "../games/online-games.js";
import { decks } from "../games/decks.js";
import { beginMysteryGames, finishMysteryVote, openMysteryVote, shuffledTasks, skipMysteryGame, startMystery, upcomingGame, updateLineup } from "../games/mystery.js";
import { catalog, gameName, interactiveGames, translationDecks } from "../games/catalog.js";
import { shufflePlayers } from "../games/imposter.js";
import { addItems, button, field, form, input, number, select } from "../games/game-view.js";
import { node } from "../games/profile.js";
import { orderedTeams, recordPoints } from "./room.js";

function bilingualEditors(title, limit = 240, multiline = false) {
  const create = () => {
    const control = multiline ? node("textarea") : input("", limit, false);
    control.maxLength = limit;
    return control;
  };
  const en = create();
  const zh = create();
  const row = node("fieldset", undefined, "bilingual-fields");
  row.append(node("legend", title), field("English", en), field("中文", zh));
  return { row, value: () => ({ en: en.value.trim(), zh: zh.value.trim() }),
    set: ([english = "", chinese = ""] = []) => { en.value = english; zh.value = chinese; } };
}

// Games whose draws are secret, so the host page never copies them to the TV automatically.
const privateDraws = new Set(["hotseat", "contact", "karaoke", "lyrics", "heads", "sketch", "react", "smuggle", "crabs", "photo-lineup", "who"]);
const pick = (cards) => cards[Math.floor(Math.random() * cards.length)];

// A question card for the question games, as { question, choices, answer } with [English, Chinese] pairs.
function drawQuestion(game, style) {
  if (game === "who" && style === "choices") {
    const [question, ...choices] = pick(decks.choices);
    return { question, choices };
  }
  if (game === "who") return { question: pick(decks.personal) };
  if (game === "trivia" && style === "family") return { question: pick(decks.familyTrivia) };
  if (game === "trivia") {
    const [question, answer] = pick(decks.trivia);
    return { question, answer };
  }
  return { question: pick(decks[game === "match" ? "match" : "herd"]) };
}

// Question, optional four choices and optional answer, with a button to draw another card.
function questionEditor(game, style) {
  const question = bilingualEditors("Question · 题目", 200);
  const choices = [0, 1, 2, 3].map((index) => bilingualEditors(`Choice ${"ABCD"[index]} · 选项`, 80));
  const answer = bilingualEditors("Answer for the host · 答案（仅主持人可见）", 120);
  const wrap = node("div", undefined, "question-editor");
  const fill = () => {
    const card = drawQuestion(game, style());
    question.set(card.question);
    choices.forEach((editor, index) => editor.set(card.choices?.[index]));
    answer.set(card.answer);
    choices.forEach((editor) => { editor.row.hidden = !(game === "who" && style() === "choices"); });
    answer.row.hidden = game !== "trivia";
  };
  wrap.append(question.row, ...choices.map((editor) => editor.row), answer.row, button("Draw another question · 换一题", fill));
  fill();
  return { wrap, fill, value: () => ({
    question: question.value(),
    choices: game === "who" && style() === "choices" ? choices.map((editor) => editor.value()).filter((item) => item.en || item.zh) : [],
    answer: game === "trivia" ? answer.value() : null
  }) };
}

// Turn order: none, a random draw shown on the TV, or names tapped in order.
function turnOrderPicker(players, defaultMode = "none") {
  const mode = select([["none", "Not needed · 不需要"], ["random", "Random draw on the TV · 大屏随机抽签"], ["chosen", "Pick in order · 按顺序点选"]], defaultMode);
  const wrap = node("div", undefined, "turn-order");
  const chosen = [];
  const picks = node("div", undefined, "order-picks");
  const shown = node("ol", undefined, "order-list");
  const renderPicks = () => {
    picks.replaceChildren(...players.map(([uid, name]) => {
      const control = button(name, () => {
        if (!chosen.includes(uid)) chosen.push(uid);
        renderPicks();
      }, chosen.includes(uid));
      control.classList.add("secondary");
      return control;
    }), button("Clear · 清除", () => { chosen.length = 0; renderPicks(); }));
    shown.replaceChildren(...chosen.map((uid) => node("li", players.find(([id]) => id === uid)?.[1] ?? "")));
    picks.hidden = shown.hidden = mode.value !== "chosen";
  };
  mode.addEventListener("change", renderPicks);
  wrap.append(field("Turn order · 出场顺序", mode), picks, shown);
  renderPicks();
  return { wrap, value: () => {
    if (mode.value === "random") return { orderMode: "random", turnOrder: shufflePlayers(players.map(([uid]) => uid)) };
    if (mode.value === "chosen" && chosen.length) {
      return { orderMode: "chosen", turnOrder: [...chosen, ...players.map(([uid]) => uid).filter((uid) => !chosen.includes(uid))] };
    }
    return {};
  } };
}

export function createGameControls({ commit, getRoom }) {
  const picker = document.getElementById("game-picker");
  const settings = document.getElementById("game-settings");
  const active = document.getElementById("game-controls");
  const mysteryControls = document.getElementById("mystery-controls");
  let gameKey;
  let mysteryKey;
  let activeKey;
  let suggestedGame = "imposter";
  let lineupKey;
  let boardKey;
  const lineupControls = document.getElementById("lineup-controls");
  const board = document.getElementById("local-board");
  // The offline game inside the host page posts what it drew; the host can copy it to the TV.
  const mirror = node("input");
  mirror.type = "checkbox";
  const mirrorChoice = new Map();
  let latestDraw;
  const drawText = (draw) => draw.blocks.map((block) => block.items?.join(" · ") ?? block.text).join("\n");
  let resends = 0;
  let resendTimer;
  // A save can be skipped while another one is in progress, so check the TV caught up with the latest draw.
  const checkMirror = (round) => {
    if (!mirror.checked || !latestDraw || round?.kind !== "table" || resendTimer || resends >= 3) return;
    const shown = round.display?.blocks?.map((block) => block.text || block.items?.join()).join("|");
    const wanted = latestDraw.blocks.map((block) => (block.text ?? "").slice(0, 400) || block.items?.join()).join("|");
    if (shown === wanted || !latestDraw.blocks.length) return;
    resendTimer = setTimeout(() => {
      resendTimer = undefined;
      resends += 1;
      sendToRound("display", latestDraw);
    }, 1200);
  };
  const sendToRound = (action, value) => {
    const round = getRoom()?.scoreboard.round;
    if (round?.kind === "table") commit((current) => controlGame(current, round.id, action, value, Date.now()));
  };
  mirror.addEventListener("change", () => {
    const round = getRoom()?.scoreboard.round;
    if (round) mirrorChoice.set(round.id, mirror.checked);
    if (mirror.checked && latestDraw) sendToRound("display", latestDraw);
    activeKey = undefined;
    render(getRoom());
  });
  window.addEventListener("message", (event) => {
    if (event.origin !== location.origin || event.source !== board.contentWindow || !event.data) return;
    const round = getRoom()?.scoreboard.round;
    if (round?.kind !== "table") return;
    if (event.data.type === "game-night-draw") {
      latestDraw = { blocks: event.data.blocks ?? [], title: event.data.title ?? "" };
      resends = 0;
      if (mirror.checked) sendToRound("display", latestDraw);
      activeKey = undefined;
      render(getRoom());
    }
    if (event.data.type === "game-night-timer" && mirror.checked) sendToRound("timer", event.data.timer);
  });

  for (const [id, title] of Object.entries(games)) {
    const option = node("option", title);
    option.value = id;
    picker.append(option);
  }
  picker.addEventListener("change", () => {
    suggestedGame = picker.value;
    gameKey = undefined;
    render(getRoom());
  });

  function renderSetup(room, onlinePlayers, teams) {
    const mystery = room.scoreboard.mystery;
    const game = upcomingGame(mystery) ?? suggestedGame;
    const key = JSON.stringify([game, onlinePlayers, teams.map(([id, { name }]) => [id, name]), mystery?.stage, mystery?.clues]);
    if (gameKey === key) return;
    gameKey = key;
    const fields = [];
    let gameOptions = () => ({});
    const activeTeams = teams.filter(([id]) => onlinePlayers.some(([, player]) => player.teamId === id));
    const teamOptions = activeTeams.map(([id, team]) => [id, team.name]);
    function members(whichTeam) {
      return onlinePlayers.filter(([, player]) => player.teamId === whichTeam).map(([uid, player]) => [uid, player.name]);
    }

    if (game === "imposter") {
      const word = input();
      word.placeholder = "e.g. Airport";
      const count = number(1, 1, Math.max(1, onlinePlayers.length - 1));
      const include = node("input");
      include.type = "checkbox";
      const decoy = input();
      const revealField = field("Imposter clue word · 内鬼提示词", decoy);
      revealField.hidden = true;
      decoy.disabled = true;
      include.addEventListener("change", () => {
        revealField.hidden = !include.checked;
        decoy.disabled = !include.checked;
      });
      fields.push(field("Secret word · 秘密词语", word), field("Imposters · 内鬼人数", count),
        field("Give imposters a clue word · 给内鬼提示词", include), revealField);
      gameOptions = () => ({ word: word.value.trim(), count: count.valueAsNumber,
        decoy: include.checked ? decoy.value.trim() : "", order: shufflePlayers(onlinePlayers.map(([uid]) => uid)) });
    }
    if (game === "codenames") {
      const eligible = teamOptions.filter(([id]) => members(id).length >= 2);
      const red = select(eligible);
      const blue = select(eligible, eligible[1]?.[0]);
      const redLead = select([]);
      const blueLead = select([]);
      const replaceLeaders = (lead, team) => {
        lead.replaceChildren(...select([
          ["", "Team’s nomination · 采用队友提名"], ["random", "Random · 随机"], ...members(team.value)
        ]).children);
        lead.value = "";
      };
      red.addEventListener("change", () => replaceLeaders(redLead, red));
      blue.addEventListener("change", () => replaceLeaders(blueLead, blue));
      replaceLeaders(redLead, red);
      replaceLeaders(blueLead, blue);
      if (eligible.length > 2) fields.push(field("Red team · 红队", red), field("Blue team · 蓝队", blue));
      fields.push(field("Red clue-giver · 红队提示者", redLead),
        field("Blue clue-giver · 蓝队提示者", blueLead));
      if (eligible.length < 2) fields.push(node("p", "Two teams need at least two players each.", "muted"));
      function resolveLeader(lead, team) {
        if (lead.value === "random") return shufflePlayers(members(team.value))[0]?.[0];
        return lead.value || suggestedLeader(getRoom(), team.value);
      }
      gameOptions = () => ({ red: red.value, blue: blue.value, redLead: resolveLeader(redLead, red), blueLead: resolveLeader(blueLead, blue) });
    }
    if (game === "crops") {
      fields.push(node("p", "Six rounds · the first joined player in each team locks in its choices. · 每队由队长在手机上提交。"));
    }
    if (game === "charades" || game === "whispers") {
      const team = select(teamOptions.filter(([id]) => members(id).length >= 2));
      fields.push(field("Playing team · 上场队伍", team));
      if (game === "charades") {
        const mode = select([["classic", "Classic · 经典"], ["relay", "Relay · 接力"]]);
        const theme = select(Object.entries(charadeDecks));
        const actor = select(members(team.value));
        team.addEventListener("change", () => actor.replaceChildren(...select(members(team.value)).children));
        fields.push(field("Variation · 玩法", mode), field("Deck · 题库", theme), field("Actor · 表演者", actor));
        gameOptions = () => ({ team: team.value, mode: mode.value, theme: theme.value, actor: actor.value });
      } else {
        const mode = select(Object.entries(whispersModes));
        const language = select([["en", "English"], ["zh", "Mandarin · 普通话"]]);
        const languageField = field("Recital language · 独白语言", language);
        languageField.hidden = true;
        mode.addEventListener("change", () => { languageField.hidden = mode.value !== "recital"; });
        fields.push(field("Variation · 玩法", mode), languageField);
        gameOptions = () => ({ team: team.value, mode: mode.value, language: language.value });
      }
    }

    if (game === "translation") {
      const lead = select([["", "Random · 随机"], ...onlinePlayers.map(([uid, { name }]) => [uid, name])]);
      const topic = select([["all", "All decks · 全部题库"],
        ...Object.entries(translationDecks).map(([id, deck]) => [id, `${deck.names[0]} · ${deck.names[1]} (${deck.en.length + deck.zh.length})`])]);
      const direction = select([["alternate", "Alternate · 交替"], ["zh", "Chinese → English · 中译英"], ["en", "English → Chinese · 英译中"]]);
      const mode = select([["timed", "Timed team · 限时"], ["versus", "Head-to-head · 抢答"]]);
      const team = select(teamOptions);
      const other = select(teamOptions, teamOptions[1]?.[0]);
      const another = field("Other team · 对方队伍", other);
      another.hidden = true;
      mode.addEventListener("change", () => { another.hidden = mode.value !== "versus"; });
      fields.push(field("Clue-giver · 提示者", lead), field("Variation · 玩法", mode), field("Deck · 题库", topic),
        field("Original → clues · 原文 → 提示", direction), field("Playing team · 上场队伍", team), another);
      gameOptions = () => {
        const pool = mode.value === "timed" ? members(team.value).map(([id]) => id) : onlinePlayers.map(([id]) => id);
        return { lead: lead.value || shufflePlayers(pool)[0], mode: mode.value, topic: topic.value,
          direction: direction.value, team: team.value, otherTeam: other.value };
      };
    }
    if (answerGames.has(game)) {
      let style = () => "";
      if (game === "who") {
        const guest = select(onlinePlayers.map(([uid, { name }]) => [uid, name]));
        const kind = select([["open", "Top three · 前三名"], ["choices", "Four choices · 四选一"]]);
        style = () => kind.value;
        fields.push(field("Guest who answers about themselves · 被猜的人", guest), field("Question style · 题型", kind));
        const editor = questionEditor(game, style);
        kind.addEventListener("change", editor.fill);
        fields.push(editor.wrap);
        gameOptions = () => ({ ...editor.value(), subject: guest.value });
      } else {
        if (game === "trivia") {
          const kind = select([["general", "General trivia · 常识"], ["family", "Family question · 亲友题"]]);
          style = () => kind.value;
          fields.push(field("Question type · 题型", kind));
          const editor = questionEditor(game, style);
          kind.addEventListener("change", editor.fill);
          fields.push(editor.wrap);
          gameOptions = () => editor.value();
        } else {
          const editor = questionEditor(game, style);
          fields.push(editor.wrap);
          gameOptions = () => editor.value();
        }
      }
      fields.push(node("p", "Everyone types an answer on their phone. Answers stay hidden until you reveal them on the TV. · 大家在手机上作答，公布前答案保密。", "muted"));
    }
    if (game === "heads") {
      fields.push(node("p", "Each phone shows everyone else’s identity. Players take turns asking yes/no questions. · 每部手机显示其他人的身份，轮流提问。", "muted"));
    }
    if (!interactiveGames.has(game)) {
      const shared = bilingualEditors("Optional prompt for everyone · 公开题目");
      const personal = bilingualEditors("Optional private prompt · 私人题目");
      const recipient = select([["", "Nobody · 无"], ...onlinePlayers.map(([uid, { name }]) => [uid, name])]);
      fields.push(shared.row, field("Private prompt recipient · 私人题目接收者", recipient), personal.row);
      gameOptions = () => ({ shared: shared.value(), privatePrompt: personal.value(), recipient: recipient.value });
    }

    const order = turnOrderPicker(onlinePlayers.map(([uid, { name }]) => [uid, name]), game === "heads" ? "random" : "none");
    fields.push(order.wrap);
    const baseOptions = gameOptions;
    gameOptions = () => ({ ...baseOptions(), ...order.value() });

    const main = bilingualEditors("Guaranteed clue · 必发线索");
    const first = bilingualEditors("Removable clue 1 · 线索一");
    const second = bilingualEditors("Removable clue 2 · 线索二");
    if (mystery?.stage === "playing") {
      const clueFields = node("details", undefined, "evidence-fields");
      clueFields.open = true;
      clueFields.append(node("summary", "Mystery evidence for this game · 本局证据"));
      if (mystery.clues === "guaranteed") clueFields.append(main.row);
      clueFields.append(first.row, second.row);
      fields.push(clueFields);
    }
    const launch = form("Start game · 开始", () => {
      const options = gameOptions();
      const data = { id: crypto.randomUUID(), game, options, seed: prepareGame(game, options),
        now: Date.now(), taskOrder: shuffledTasks(), evidence: {
          main: main.value(), first: first.value(), second: second.value()
        } };
      commit((current) => startGame(current, data));
    }, ...fields);
    launch.querySelector("button").disabled = (interactiveGames.has(game) && onlinePlayers.length < 2) || mystery?.stage === "voting";
    settings.replaceChildren(launch);
    if (upcomingGame(mystery)) {
      settings.prepend(node("p", `Game ${mystery.nextGame + 1} of ${mystery.lineup.length} · ${gameName(game)}`, "next-game"));
      settings.append(button("Skip this game · 跳过此局", () => commit((current) => skipMysteryGame(current, mystery.nextGame))));
    }
  }

  function renderActive(room) {
    const { round } = room.scoreboard;
    const pending = room.mysterySecret?.pending;
    const locked = round.game === "crops" ? cropChoices(room).length :
      round.game === "imposter" && round.stage === "voting" ? currentActions(room).length : 0;
    const key = JSON.stringify([round.id, round.tick, round.stage, round.lastGuess, Object.keys(round.clues ?? {}).length, locked,
      round.intro, round.turn, round.order, Object.keys(round.answered ?? {}).length, round.groups, round.scoring, round.solved, round.used,
      round.recipientName, Boolean(round.display), mirror.checked]);
    if (activeKey === key) return;
    activeKey = key;
    const checked = new Set([...active.querySelectorAll("[data-mission]:checked")].map((item) => item.value));
    const answersOpen = active.querySelector("details")?.open ?? false;
    active.replaceChildren();
    const tools = node("div", undefined, "game-actions");
    const update = (action, value) => {
      const now = Date.now();
      commit((current) => controlGame(current, round.id, action, value, now));
    };
    const nameOf = (uid) => round.players?.[uid]?.name ?? "Player";
    const stagePanel = node("div", undefined, "game-actions stage-controls");
    stagePanel.append(round.intro
      ? button("Begin · 开始（收起大屏标题卡）", () => update("begin"))
      : button("Show title card on TV · 大屏显示标题卡", () => update("showIntro")));
    if (round.order?.length) {
      const current = round.order[round.turn ?? 0];
      stagePanel.append(node("p", `Up now · 当前: ${nameOf(current)} (${(round.turn ?? 0) + 1}/${round.order.length})`, "next-game"),
        button("Previous · 上一位", () => update("turn", (round.turn ?? 0) - 1)),
        button("Next player · 下一位", () => update("turn", (round.turn ?? 0) + 1)));
    }
    active.append(stagePanel);

    if (round.kind === "answers") {
      const total = Object.keys(round.players).length;
      if (round.stage === "answering") {
        const done = Object.keys(round.answered ?? {}).map(nameOf);
        tools.append(node("p", `${done.length}/${total} answered · 已作答${done.length ? ": " + done.join(", ") : ""}`),
          button("Reveal answers on the TV · 在大屏公布答案", () => update("revealAnswers"), done.length === 0));
      }
      if (round.stage === "revealed") {
        const list = node("div", undefined, "answer-groups");
        (round.groups ?? []).forEach((group, index) => {
          const row = node("div", undefined, "answer-group");
          const check = node("input");
          check.type = "checkbox";
          check.checked = Boolean(round.scoring?.[index]);
          check.addEventListener("change", () => update("toggleGroup", index));
          const others = (round.groups ?? []).map((item, other) => [other, item.text]).filter(([other]) => other !== index);
          row.append(field(`${group.text} · ${group.uids.map(nameOf).join(", ")}`, check));
          if (others.length) {
            const merge = select([["", "Merge another answer in · 合并答案"], ...others.map(([other, text]) => [String(other), text])]);
            merge.addEventListener("change", () => { if (merge.value) update("mergeGroups", [index, Number(merge.value)]); });
            row.append(merge);
          }
          list.append(row);
        });
        const label = { herd: "Tick the biggest group · 勾选人数最多的答案", who: "Tick answers that match the guest · 勾选猜中的答案",
          trivia: "Tick correct answers · 勾选正确答案", match: "Teams whose players all match score a point · 全队答案一致即得分" }[round.game];
        tools.append(node("p", label, "muted"), list);
        const points = Object.entries(round.points ?? {}).map(([team, amount]) => `${room.scoreboard.teams[team]?.name ?? "Team"} +${amount}`);
        tools.append(node("p", points.length ? `This question · 本题: ${points.join(", ")}` : "No points for this question yet. · 本题暂无得分。", "game-result"));
        const style = () => round.choices ? "choices" : (round.game === "trivia" && !round.answer ? "family" : "");
        const next = questionEditor(round.game, style);
        tools.append(form("Next question · 下一题", () => update("nextQuestion", next.value()), next.wrap));
      }
    }
    if (round.kind === "heads" && round.stage === "playing") {
      const current = round.order?.[round.turn ?? 0];
      tools.append(node("p", `${nameOf(current)} is asking questions · 正在提问`),
        button(`${nameOf(current)} guessed it · 猜对了`, () => update("headsSolved")),
        button("Skip to the next player · 下一位", () => update("headsNext")),
        button("Reveal everyone and finish · 公布全部并结束", () => update("headsFinish")));
    }

    if (round.kind === "table") {
      const tableStage = node("div", undefined, "game-actions");
      const hidden = privateDraws.has(catalog[round.game]?.offline ?? round.game);
      mirror.checked = mirrorChoice.get(round.id) ?? !hidden;
      tableStage.append(field(hidden ? "Show my draws on the TV (this game has secret cards) · 把抽到的题显示在大屏" : "Show my draws on the TV · 把抽到的题显示在大屏", mirror));
      if (latestDraw?.blocks?.length) {
        const recipient = select(Object.entries(round.players ?? {}).map(([uid, player]) => [uid, player.name]));
        tableStage.append(form("Send the current draw privately · 私下发送当前题目", () => update("sendTablePrompt", {
          recipient: recipient.value, prompt: { en: drawText(latestDraw), zh: "" } }), field("To · 发给", recipient)));
        if (!mirror.checked) tableStage.append(button("Show the current draw on the TV once · 显示到大屏", () => update("display", latestDraw)));
      }
      if (round.display) tableStage.append(button("Clear the TV draw · 清除大屏题目", () => update("display", null)));
      const used = input("", 60, false);
      tableStage.append(form("Add to answers so far · 添加已用答案", () => { if (used.value.trim()) update("used", used.value.trim()); },
        field("Answer said out loud · 已说过的答案", used)));
      if (round.used?.length) tableStage.append(node("p", round.used.join(" · "), "muted"), button("Clear answers · 清空", () => update("usedClear")));
      active.append(tableStage);
      const shared = bilingualEditors("Share a prompt on phones and TV · 向玩家和大屏发布题目");
      const personal = bilingualEditors("Send privately · 私人题目");
      const recipient = select(Object.entries(round.players ?? {}).map(([uid, player]) => [uid, player.name]));
      tools.append(form("Publish prompt · 公开题目", () => update("share", shared.value()), shared.row));
      if (Object.keys(round.players ?? {}).length) {
        tools.append(form("Send private prompt · 发送私人题目", () => update("sendTablePrompt", { recipient: recipient.value, prompt: personal.value() }),
          field("Recipient · 接收者", recipient), personal.row));
      }
    }
    if (round.game === "translation" && round.stage === "playing") {
      for (const [side, team] of Object.entries(round.teams)) {
        const correct = button(`Correct · ${room.scoreboard.teams[team].name}`, () => update("translationPoint", side));
        if (round.deadline) correct.dataset.actingDeadline = round.deadline;
        tools.append(correct);
      }
      const pass = button("Next card / pass · 换题", () => update("translationPass"), Boolean(round.deadline && round.passed >= 2));
      if (round.deadline) pass.dataset.actingDeadline = round.deadline;
      tools.append(pass, button("Finish round · 结束此局", () => update("finishTranslation")));
    }
    if (round.game === "imposter") {
      if (round.stage === "clues") tools.append(button("Open suspect vote · 开始投票", () => update("openVote")));
      if (round.stage === "voting") {
        tools.append(node("p", `${locked}/${Object.keys(round.players).length} votes in`),
          button("Close vote and reveal · 公布结果", () => update("revealImposter")));
      }
      const secret = room.roundSecret ?? room.imposter;
      if (secret) {
        const detail = node("details", undefined, "answer-details");
        detail.open = answersOpen;
        detail.append(node("summary", "Host answers · 主持人答案"), node("p", secret.word));
        addItems(detail, secret.imposters?.map((uid) => round.players[uid].name) ??
          Object.values(secret.cards ?? {}).filter(({ role }) => role === "imposter").map(({ name }) => name));
        active.append(detail);
      }
    }
    if (round.game === "codenames" && round.stage !== "complete") tools.append(button("End this turn · 结束回合", () => update("skipCode")));
    if (round.game === "crops") {
      if (round.stage === "choosing") tools.append(node("p", `${locked}/${Object.keys(round.teams).length} teams locked in`),
        button("Reveal choices · 公布选择", () => update("resolveCrops"), locked !== Object.keys(round.teams).length));
      if (round.stage === "revealed") tools.append(button(round.step === 5 ? "Show winner · 公布赢家" : "Next round · 下一轮", () => update("advanceCrops")));
    }
    if (round.game === "charades" && round.stage === "acting") {
      const right = button("Correct · 答对", () => update("markCharade", "correct"));
      const pass = button("Pass · 跳过", () => update("markCharade", "pass"), round.passed >= 2);
      right.dataset.actingDeadline = pass.dataset.actingDeadline = round.deadline;
      tools.append(right, pass, button("Finish turn · 结束回合", () => update("finishCharades")));
    }
    if (round.game === "whispers" && round.stage === "judging") {
      tools.append(node("p", `Original prompt for host · ${room.roundSecret.prompt.join(" / ")}`));
      if (round.mode === "recital") {
        const points = number(0, 0, 999);
        tools.append(form("Score recital · 记分", () => update("judgeWhispers", points.valueAsNumber), field("Words or phrases in order · 保留的词句", points)));
      } else {
        tools.append(button("Correct · 正确", () => update("judgeWhispers", 1)), button("Missed · 未猜中", () => update("judgeWhispers", 0)));
      }
    }
    active.append(tools);
    if (pending?.id === round.id) {
      const done = node("fieldset", undefined, "mission-checks");
      done.append(node("legend", "Mark successful missions before closing · 勾选成功的秘密任务"));
      for (const [uid, mission] of Object.entries(pending.assignments)) {
        const check = node("input");
        check.type = "checkbox";
        check.value = uid;
        check.dataset.mission = "";
        check.checked = checked.has(uid);
        done.append(field(`${room.roster[uid]?.name ?? "Imposter"} · ${mission.text}`, check));
      }
      active.append(done);
    }
    const label = round.stage === "complete" || round.kind === "table" || !round.stage ? "Close game · 关闭游戏" : "End game early · 提前结束";
    active.append(button(label, () => {
      const successful = [...active.querySelectorAll("[data-mission]:checked")].map((item) => item.value);
      commit((current) => closeGame(current, round.id, successful, recordPoints));
    }));
  }

  function renderLineup(room) {
    const mystery = room.scoreboard.mystery;
    const lineup = mystery?.lineup ?? room.lineupDraft ?? [];
    const key = JSON.stringify([lineup, mystery?.id, mystery?.nextGame]);
    if (lineupKey === key) return;
    lineupKey = key;
    lineupControls.replaceChildren();
    if (room.scoreboard.mode !== "mystery" && !lineup.length) return;
    const list = node("ol", undefined, "lineup-list");
    function revise(callback) {
      commit((current) => {
        const draft = [...(current.lineupDraft ?? [])];
        callback(draft);
        return updateLineup(current, draft);
      });
    }
    lineup.forEach((id, index) => {
      const row = node("li");
      row.append(node("span", gameName(id)));
      if (!mystery) {
        const up = button("↑", () => revise((draft) => { [draft[index], draft[index - 1]] = [draft[index - 1], draft[index]]; }), index === 0);
        const down = button("↓", () => revise((draft) => { [draft[index], draft[index + 1]] = [draft[index + 1], draft[index]]; }), index === lineup.length - 1);
        const remove = button("Remove · 移除", () => revise((draft) => draft.splice(index, 1)));
        up.setAttribute("aria-label", `Move game ${index + 1} up`);
        down.setAttribute("aria-label", `Move game ${index + 1} down`);
        row.append(up, down, remove);
      } else if (index === mystery.nextGame) row.dataset.current = "";
      list.append(row);
    });
    lineupControls.append(node("h3", "Game lineup · 游戏顺序"));
    if (lineup.length) lineupControls.append(list);
    if (!mystery) {
      const choices = select(Object.entries(games));
      const add = form("Add to lineup · 加入顺序", () => revise((draft) => draft.push(choices.value)), field("Game · 游戏", choices));
      lineupControls.append(add);
    }
  }

  function renderMystery(room, onlinePlayers) {
    const mystery = room.scoreboard.mystery;
    const activeRound = Boolean(room.scoreboard.round);
    const ballots = Object.keys(room.ballots ?? {}).length;
    const key = JSON.stringify([mystery?.id, mystery?.stage, mystery?.nextGame, activeRound, ballots,
      onlinePlayers.map(([uid, { name }]) => [uid, name])]);
    if (mysteryKey === key) return;
    mysteryKey = key;
    if (mystery?.stage === "briefing") {
      mysteryControls.replaceChildren(node("p", "Read the story aloud while players reveal their roles on their phones. · 请朗读故事，玩家可在手机上查看身份。"),
        button("Open game lineup · 进入游戏", () => commit(beginMysteryGames)));
      return;
    }
    if (mystery?.stage === "revealed") {
      mysteryControls.replaceChildren(node("p", "Case closed. The final vote is on the shared screen. · 案件已结，最终结果已公布。"));
      return;
    }
    if (mystery?.stage === "playing" || mystery?.stage === "voting") {
      const voting = mystery.stage === "voting";
      mysteryControls.replaceChildren(node("p", voting
        ? `${ballots}/${Object.keys(mystery.names).length} ballots received · 已收到的选票`
        : `Mystery in progress · ${mystery.clues === "guaranteed" ? "1 guaranteed + 2 removable clues" : "2 removable clues"} · ${mystery.vote} vote`),
      voting ? button("Close vote and reveal · 公布结果", () => commit(finishMysteryVote))
        : button("Open the final vote · 开始最终投票", () => commit(openMysteryVote), activeRound || Boolean(upcomingGame(mystery))));
      return;
    }
    const story = bilingualEditors("Story · 故事", 1600, true);
    const count = number(2, 2, Math.max(2, onlinePlayers.length - 2));
    const clues = select([["guaranteed", "1 guaranteed + 2 removable"], ["removable", "2 removable"]]);
    const vote = select([["ranked", "Ranked · 3 / 2 / 1"], ["equal", "Equal · 1 / 1 / 1"]]);
    const detective = select([["", "Random · 随机"], ...onlinePlayers.map(([uid, { name }]) => [uid, name])]);
    const setup = form("Start mystery · 开启推理", () => {
      const data = { id: crypto.randomUUID(), story: story.value(), count: count.valueAsNumber,
        clues: clues.value, vote: vote.value, detective: detective.value,
        shuffled: shufflePlayers(onlinePlayers.map(([uid]) => uid)) };
      commit((current) => startMystery(current, data));
    }, story.row, field("Imposters · 内鬼人数", count), field("Evidence · 证据设置", clues),
    field("Final anonymous vote · 最终匿名投票", vote), field("Detective · 侦探", detective));
    setup.querySelector("button").disabled = activeRound || onlinePlayers.length < 4;
    mysteryControls.replaceChildren(setup);
    if (onlinePlayers.length < 4) mysteryControls.prepend(node("p", "Four joined players needed. · 至少需要四位玩家。", "muted"));
  }

  function render(room) {
    if (!room) return;
    const onlinePlayers = Object.entries(room.roster ?? {}).filter(([, row]) => row.online);
    const { mode, round, mystery } = room.scoreboard;
    const planned = upcomingGame(mystery);
    const mysteryRoom = mode === "mystery";
    document.getElementById("mystery-panel").hidden = mode === "regular";
    document.getElementById("game-panel").hidden = !round && (mysteryRoom
      ? !(mystery?.stage === "playing" && planned) : ["briefing", "voting"].includes(mystery?.stage));
    picker.parentElement.hidden = mysteryRoom;
    picker.disabled = Boolean(round);
    settings.hidden = Boolean(round);
    active.hidden = !round;
    if (round) {
      gameKey = undefined;
      renderActive(room);
    } else {
      activeKey = undefined;
      if (!document.getElementById("game-panel").hidden) renderSetup(room, onlinePlayers, orderedTeams(room.scoreboard));
    }
    checkMirror(round);
    const tableRound = round?.kind === "table" ? round.id : null;
    if (tableRound !== boardKey) {
      boardKey = tableRound;
      latestDraw = undefined;
      board.hidden = !tableRound;
      if (tableRound) {
        const url = new URL("../index.html", import.meta.url);
        url.searchParams.set("game", catalog[round.game].offline);
        board.src = url.href;
      } else board.removeAttribute("src");
    }
    if (mode !== "regular") {
      renderLineup(room);
      renderMystery(room, onlinePlayers);
    }
  }
  return render;
}
