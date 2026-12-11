import { partyGames } from "../games/party-games.js";
import { answerGames, battleGames, canPass, fightSide, turnInfo, charadeDecks, closeGame, controlGame, finishMatch, matchScores, topTeams, cropChoices, currentActions, games, prepareGame,
  startGame, suggestedLeader, whispersModes } from "../games/online-games.js";
import { decks } from "../games/decks.js";
import { addBonusClue, beginMysteryGames, lockedGames, finishMysteryVote, openMysteryVote, releaseNextClue, reportedTasks, shuffledTasks, skipMysteryGame, startMystery,
  upcomingGame, updateLineup } from "../games/mystery.js";
import { catalog, localText, gameName, interactiveGames, translationDecks } from "../games/catalog.js";
import { shufflePlayers } from "../games/imposter.js";
import { addItems, button, field, form, input, number, select, wordGrid } from "../games/game-view.js";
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

// Table games whose cards are for the host only. Every other table game shows its draws on the TV automatically.
const hostOnlyDraws = new Set(["lyrics", "photo-lineup"]);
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
  const matchPanel = document.getElementById("match-panel");
  let matchKey;

  // Winner checkboxes, ticked for the top-scoring team(s); the host can change them.
  function winnerPicker(room, scores) {
    const box = node("fieldset", undefined, "winner-picker");
    box.append(node("legend", "Who won this game? · 本局获胜队伍"));
    const top = topTeams(scores, room.scoreboard.teams);
    const checks = [];
    for (const [id, team] of orderedTeams(room.scoreboard)) {
      const check = node("input");
      check.type = "checkbox";
      check.value = id;
      check.checked = top.includes(id);
      checks.push(check);
      box.append(field(`${team.name} · ${scores[id] ?? 0}`, check));
    }
    box.append(node("p", room.scoreboard.scoring?.placings
      ? "Night points go by place: the winners score most. Ties share a place. · 按名次计分，并列同分。"
      : "Each ticked team gets 1 night point. Tick more than one for a tie. · 勾选的队伍各得 1 分，可多选表示并列。", "muted"));
    return { box, winners: () => checks.filter((check) => check.checked).map((check) => check.value) };
  }

  function renderMatch(room) {
    const match = room.scoreboard.match;
    const show = Boolean(match) && !room.scoreboard.round;
    matchPanel.hidden = !show;
    const key = JSON.stringify([show, match, room.scoreboard.teams, room.scoreboard.scoring]);
    if (key === matchKey) return;
    matchKey = key;
    if (!show) return matchPanel.replaceChildren();
    const scores = match.scores ?? {};
    const picker = winnerPicker(room, scores);
    matchPanel.replaceChildren(node("h3", `${games[match.game]?.split(" · ")[0] ?? match.game} · score so far · 当前比分`),
      node("p", `${match.rounds ?? 1} round${match.rounds === 1 ? "" : "s"} played. Play another round of the same game, or finish it. · 可以继续同一游戏，或结束并计分。`, "muted"),
      picker.box,
      button("Finish and award night points · 结束并计入总分", () => commit((current) => finishMatch(current, picker.winners(), recordPoints))),
      button("Discard this game’s score · 放弃本局比分", () => commit((current) => { delete current.scoreboard.match; })));
  }

  const mysteryControls = document.getElementById("mystery-controls");
  let gameKey;
  let mysteryKey;
  let mysteryStage;
  let activeKey;
  const seenMissions = new Set();
  let suggestedGame = "imposter";
  let lineupKey;
  let boardKey;
  const lineupControls = document.getElementById("lineup-controls");
  const board = document.getElementById("local-board");
  // The offline game inside the host page posts what it drew; the host can copy it to the TV.
  let latestDraw;
  const autoMirror = (round) => round?.kind === "table" && !hostOnlyDraws.has(catalog[round.game]?.offline ?? round.game);
  const drawText = (draw) => draw.blocks.map((block) => block.items?.join(" · ") ?? block.text).join("\n");
  let resends = 0;
  let resendTimer;
  // A save can be skipped while another one is in progress, so check the TV caught up with the latest draw.
  const checkMirror = (round) => {
    if (!autoMirror(round) || !latestDraw || resendTimer || resends >= 3) return;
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
  window.addEventListener("message", (event) => {
    if (event.origin !== location.origin || event.source !== board.contentWindow || !event.data) return;
    const round = getRoom()?.scoreboard.round;
    if (round?.kind !== "table") return;
    if (event.data.type === "game-night-draw") {
      latestDraw = { blocks: event.data.blocks ?? [], title: event.data.title ?? "" };
      resends = 0;
      if (autoMirror(round)) sendToRound("display", latestDraw);
      activeKey = undefined;
      render(getRoom());
    }
    if (event.data.type === "game-night-timer" && autoMirror(round)) sendToRound("timer", event.data.timer);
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
    // Phones show the Codenames nomination only when Codenames is next.
    const next = picker.value;
    if (getRoom()?.scoreboard.next !== next) commit((current) => { current.scoreboard.next = next; });
  });

  // Who faces off: one player per team. "Take turns" moves to each team's next player, "Nominations" uses teammates' picks.
  function duelPicker(onlinePlayers, activeTeams, previous, startMode = "rotate", title = "Face-off players · 单挑人选") {
    const wrap = node("fieldset", undefined, "duel-picker");
    wrap.append(node("legend", title));
    const mode = select([["rotate", "Take turns · 轮流"], ["nominee", "Team nominations · 队友提名"], ["random", "Random · 随机"]], startMode);
    wrap.append(field("Who faces off · 谁上场", mode));
    const pickers = activeTeams.map(([team, info]) => {
      const members = onlinePlayers.filter(([, player]) => player.teamId === team);
      const choice = select(members.map(([uid, player]) => [uid, player.name]));
      wrap.append(field(info.name, choice));
      return [team, members, choice];
    });
    const fill = () => {
      for (const [team, members, choice] of pickers) {
        if (!members.length) continue;
        let pick;
        if (mode.value === "nominee") pick = suggestedLeader(getRoom(), team);
        else if (mode.value === "random") pick = members[Math.floor(Math.random() * members.length)][0];
        else {
          const last = previous?.[team];
          const index = members.findIndex(([uid]) => uid === last);
          pick = members[(index + 1) % members.length][0];
        }
        choice.value = pick || members[0][0];
      }
    };
    mode.addEventListener("change", fill);
    fill();
    return { wrap, mode: () => mode.value,
      value: () => Object.fromEntries(pickers.filter(([, members]) => members.length).map(([team, , choice]) => [team, choice.value])) };
  }

  function renderSetup(room, onlinePlayers, teams) {
    const mystery = room.scoreboard.mystery;
    const game = upcomingGame(mystery) ?? suggestedGame;
    const key = JSON.stringify([game, onlinePlayers, teams.map(([id, { name }]) => [id, name]), mystery?.stage, mystery?.clues, mystery?.nextGame]);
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
    // Charades, Telephone and Lost in Translation: teams take timed turns, or whoever calls out first scores.
    if (["charades", "whispers", "translation"].includes(game)) {
      const style = select(game === "whispers" ? [["turns", "Teams take turns · 轮流上场"]]
        : [["turns", "Teams take turns · 轮流上场"], ["open", "Whoever calls out first · 抢答"]], "turns");
      const rounds = select([["1", "1 round · 1 轮"], ["2", "2 rounds · 2 轮"], ["3", "3 rounds · 3 轮"], ["4", "4"], ["5", "5"]], "2");
      const seconds = select([["30", "30 s"], ["45", "45 s"], ["60", "60 s"], ["90", "90 s"], ["120", "2 min"]], "60");
      const perActor = select([["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"], ["8", "8"]], "3");
      const roundsField = field("Rounds (every team plays once per round) · 轮数", rounds);
      const secondsField = field("Time per turn · 每队时间", seconds);
      const limitField = field(game === "charades" ? "Prompts each actor acts per round · 每人每轮表演题数" : "Cards each clue-giver gives per round · 每人每轮出题数", perActor);
      const actors = duelPicker(onlinePlayers, activeTeams, null, "nominee",
        game === "charades" ? "Actors (one per team, for the whole game) · 各队表演者" : "Clue-givers (one per team, for the whole game) · 各队出题者");
      const playing = teamOptions.filter(([id]) => members(id).length >= 2).map(([, name]) => name);
      const note = node("p", "", "muted");
      const sync = () => {
        const open = style.value === "open";
        secondsField.hidden = open || game === "whispers";
        limitField.hidden = !open;
        actors.wrap.hidden = !open;
        note.textContent = open
          ? "Each team’s actor takes a turn giving prompts. Everyone can answer: phones get a 抢答 buzzer, or just shout and tap the team that got it. · 各队表演者轮流出题，全场抢答。"
          : playing.length ? `Turn order: ${playing.join(" → ")}. Each team needs two joined players. · 出场顺序：${playing.join(" → ")}`
            : "Each team that plays needs two joined players. · 每队至少两位玩家。";
      };
      style.addEventListener("change", sync);
      sync();
      fields.push(field("How teams play · 玩法", style), roundsField, secondsField, limitField, actors.wrap, note);
      const styleOptions = () => ({ style: style.value, rounds: Number(rounds.value), seconds: Number(seconds.value),
        perActor: Number(perActor.value), actors: actors.value() });
      if (game === "charades") {
        const mode = select([["classic", "Classic · 经典"], ["relay", "Relay · 接力"]]);
        const theme = select(Object.entries(charadeDecks));
        const modeField = field("Guessing in a team turn · 队内猜题方式", mode);
        style.addEventListener("change", () => { modeField.hidden = style.value === "open"; });
        fields.push(modeField, field("Deck · 题库", theme));
        gameOptions = () => ({ ...styleOptions(), mode: mode.value, theme: theme.value });
      } else if (game === "whispers") {
        const mode = select(Object.entries(whispersModes));
        const language = select([["en", "English"], ["zh", "Mandarin · 普通话"]]);
        const languageField = field("Recital language · 独白语言", language);
        languageField.hidden = true;
        mode.addEventListener("change", () => { languageField.hidden = mode.value !== "recital"; });
        fields.push(field("Variation · 玩法", mode), languageField);
        gameOptions = () => ({ ...styleOptions(), mode: mode.value, language: language.value });
      } else {
        const topic = select([["all", "All decks · 全部题库"],
          ...Object.entries(translationDecks).map(([id, deck]) => [id, `${deck.names[0]} · ${deck.names[1]} (${deck.en.length + deck.zh.length})`])]);
        const direction = select([["alternate", "Alternate · 交替"], ["zh", "Chinese → English · 中译英"], ["en", "English → Chinese · 英译中"]]);
        fields.push(field("Deck · 题库", topic), field("Original → clues · 原文 → 提示", direction));
        gameOptions = () => ({ ...styleOptions(), topic: topic.value, direction: direction.value });
      }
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
    if (game === "karaoke") {
      const songs = select([["mixed", "English and Chinese songs · 中英混合"], ["en", "English songs · 英文歌"], ["zh", "Chinese songs · 中文歌"]]);
      fields.push(field("Songs · 歌曲", songs));
      gameOptions = () => ({ songs: songs.value });
    }
    if (game === "improv") {
      const alphabet = select([["english", "English letters · 英文字母"], ["pinyin", "Pinyin initials · 拼音声母"]]);
      const initials = select([["2", "Two letters · 两个字母"], ["3", "Three letters, use any two · 三选二"]]);
      fields.push(field("Letters · 字母", alphabet), field("How many · 数量", initials));
      gameOptions = () => ({ alphabet: alphabet.value, initials: Number(initials.value) });
    }
    if (game === "hotseat") {
      const traps = select([["2", "2 traps per team · 每队 2 个"], ["3", "3 traps per team · 每队 3 个"], ["4", "4 traps per team · 每队 4 个"]], "3");
      fields.push(field("Traps · 陷阱", traps));
      gameOptions = () => ({ traps: Number(traps.value) });
    }
    if (game === "react") {
      const reaction = select([["reactions", "Don’t React (props) · 别露馅（道具）"], ["drinks", "Tasty (drinks) · 口味猜猜看（饮料）"]]);
      fields.push(field("Mode · 模式", reaction));
      gameOptions = () => ({ reaction: reaction.value });
    }
    if (game === "contact") {
      const source = select([["en", "English word · 英文单词"], ["zh", "Chinese word, pinyin letters · 中文词（拼音）"]]);
      fields.push(field("Secret word · 秘密词", source));
      gameOptions = () => ({ source: source.value });
    }
    if (partyGames.has(game)) {
      fields.push(node("p", {
        karaoke: "The performer’s phone shows the song. Everyone else guesses. · 表演者手机显示歌名，其他人猜。",
        sketch: "The witness sees six details on their phone for 20 seconds, then describes them to the next player, who draws. · 目击者看 20 秒细节后描述给下一位画。",
        improv: "The letters show on the TV. After each act, everyone else rates it 1–5 on their phone. · 字母显示在大屏，表演后其他人用手机打分。",
        pitch: "The object and buyer show on the TV. After each pitch, everyone else rates it 1–5 on their phone. · 物品和买家显示在大屏，推销后其他人打分。",
        hotseat: "The scene and every team’s traps show on the TV. Count each breach on this page. · 场景和陷阱显示在大屏，在此计数犯规。",
        react: "One player on the current team secretly gets the odd item on their phone. The other team votes on their phones. · 当前队伍中一人秘密拿到特殊物品，另一队用手机投票。",
        smuggle: "Two teammates see the target on their phones. One feels the real one, one bluffs. The other team votes. · 两位队友看到目标，一真一假，另一队投票。",
        crabs: "Each team’s phones show their secret signal. · 每队手机显示本队暗号。",
        contact: "Only you see the secret word. The TV shows the letters revealed so far. · 只有你能看到秘密词，大屏显示已揭示的字母。"
      }[game], "muted"));
    }
    if (game === "heads") {
      fields.push(node("p", "Each phone shows everyone else’s identity. Players take turns asking yes/no questions. · 每部手机显示其他人的身份，轮流提问。", "muted"));
    }
    if (!interactiveGames.has(game)) {
      const shared = bilingualEditors("Optional prompt for everyone · 公开题目");
      const personal = bilingualEditors("Optional private prompt · 私人题目");
      const recipient = select([["", "Nobody · 无"], ...onlinePlayers.map(([uid, { name }]) => [uid, name])]);
      let formatOptions = () => ({});
      if (battleGames.has(game)) {
        // Word games can be a call-out, a team battle or a one-on-one face-off.
        const preferred = { saying: "battle", idiom: "battle", running: "battle", sylla: "duel" }[game] ?? "callout";
        const format = select([["callout", "Call out · 抢答：anyone answers, each new answer scores"],
          ["battle", "Team battle · 团队对决：teams take turns until one runs out"],
          ["duel", "Face-off · 单挑：one player per team, turn by turn"]], preferred);
        const seconds = select([["0", "No time limit · 不限时"], ["10", "10 s"], ["15", "15 s"], ["20", "20 s"], ["30", "30 s"], ["45", "45 s"]], "15");
        const secondsField = field("Time to answer · 每次作答时间", seconds);
        const duel = duelPicker(onlinePlayers, activeTeams, null);
        const sync = () => {
          secondsField.hidden = format.value === "callout";
          duel.wrap.hidden = format.value !== "duel";
        };
        format.addEventListener("change", sync);
        sync();
        fields.push(field("How to play · 玩法", format), secondsField, duel.wrap);
        formatOptions = () => ({ format: format.value, answerSeconds: Number(seconds.value), duelists: duel.value(), duelPick: duel.mode() });
      }
      fields.push(shared.row, field("Private prompt recipient · 私人题目接收者", recipient), personal.row);
      gameOptions = () => ({ shared: shared.value(), privatePrompt: personal.value(), recipient: recipient.value, ...formatOptions() });
    }

    const order = turnOrderPicker(onlinePlayers.map(([uid, { name }]) => [uid, name]), game === "heads" ? "random" : "none");
    fields.push(order.wrap);
    let passes = null;
    if (["translation", "charades", "karaoke"].includes(game)) {
      passes = select([["0", "No passes · 不能跳过"], ["1", "1"], ["2", "2"], ["3", "3"], ["5", "5"], ["-1", "Unlimited · 不限"]], "2");
      fields.push(field("Passes per turn · 每轮可跳过次数", passes));
    }
    const baseOptions = gameOptions;
    gameOptions = () => ({ ...baseOptions(), ...order.value(), ...(passes ? { passes: Number(passes.value) } : {}) });

    if (mystery?.stage === "playing") {
      const written = Object.values(room.mysteryClues?.[mystery.nextGame] ?? {}).filter((clue) => localText(clue)).length;
      fields.push(node("p", mystery.clues === "sheet"
        ? `After this game: ${mystery.perGame ?? 1} clue${(mystery.perGame ?? 1) === 1 ? "" : "s"} from the clue sheet, minus one for each secret task done. · 本局结束后自动发放线索。`
        : `Clues written for this game: ${written}. · 本局预写线索：${written} 条。`, "muted"));
    }
    const launch = form("Start game · 开始", () => {
      const options = gameOptions();
      const data = { id: crypto.randomUUID(), game, options, seed: prepareGame(game, options),
        now: Date.now(), taskOrder: shuffledTasks() };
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
      round.recipientName, Boolean(round.display), round.card, round.rated, round.voted, round.breaches, round.tally, round.revealed,
      room.scoreboard.match, room.scoreboard.scoring, round.correct, round.points, round.winner, room.taskReports,
      round.scores, round.team, round.actor, round.lead, round.cardNumber, round.tally, round.passed, round.turnResult, round.fight, round.buzz, round.lockedOut, round.actorCards, round.openTurn]);
    if (activeKey === key) return;
    activeKey = key;
    // Keep the host's ticks while this game redraws, but never carry them into the next game.
    const checked = new Set(active.dataset.round === round.id ? [...active.querySelectorAll("[data-mission]:checked")].map((item) => item.value) : []);
    active.dataset.round = round.id;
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

    if (round.kind === "party") {
      const performer = round.order?.[round.turn ?? 0];
      const teamName = (team) => room.scoreboard.teams?.[team]?.name ?? "Team";
      const secret = room.roundSecret ?? {};
      const say = (text, className) => tools.append(node("p", text, className));
      const next = () => button("Next turn · 下一轮", () => update("partyNext"));
      const tally = Object.entries(round.tally ?? {}).map(([team, amount]) => `${teamName(team)} ${amount}`);
      if (tally.length) say(`Points this game · 本局得分: ${tally.join(", ")}`, "game-result");
      if (round.game === "karaoke") {
        say(`${nameOf(performer)} is humming · 正在哼唱: ${secret.song?.join(" · ") ?? ""}`);
        if (round.stage === "playing") tools.append(button(`Their team guessed it · 猜对了 (+1)`, () => update("partyGuessed")),
          button("Reveal the song · 公布歌名", () => update("partyReveal")), button("Draw a different song · 换一首", () => update("partyRedraw")));
        else tools.append(next());
      }
      if (round.game === "sketch") {
        say(`Witness · 目击者: ${nameOf(performer)} → Artist · 画手: ${nameOf(round.artist)}`);
        if (secret.details) say(Object.values(secret.details).map((detail) => detail.join(" / ")).join(" · "), "muted");
        if (round.stage === "study") tools.append(button("Start describing (45s) · 开始描述", () => update("sketchDescribe")));
        if (round.stage === "describe") {
          const score = select([0, 1, 2, 3, 4, 5, 6].map((count) => [String(count), `${count} details · ${count} 项`]));
          tools.append(form("Score the drawing · 计分", () => update("sketchScore", Number(score.value)), field("Details captured · 画对几项", score)));
        }
        if (round.stage === "revealed") tools.append(next());
      }
      if (round.game === "improv" || round.game === "pitch") {
        say(`${nameOf(performer)} is ${round.game === "pitch" ? "pitching" : "performing"} · 正在表演`);
        if (round.stage === "playing") {
          if (round.game === "pitch") tools.append(button("Prep timer 45s · 准备", () => update("partyTimer", 45)), button("Pitch timer 30s · 推销", () => update("partyTimer", 30)));
          tools.append(button("Open phone voting · 开始打分", () => update("partyRate")));
        }
        if (round.stage === "rating") {
          const done = Object.keys(round.rated ?? {}).length;
          say(`${done} rating${done === 1 ? "" : "s"} in · 已打分 ${done}`);
          tools.append(button("Show the score · 公布得分", () => update("partyScore")));
        }
        if (round.stage === "revealed") tools.append(next());
      }
      if (round.game === "hotseat") {
        if (round.stage === "playing") {
          for (const team of Object.keys(round.card?.traps ?? {})) {
            tools.append(button(`${teamName(team)} breached a trap · 犯规 (${round.breaches?.[team] ?? 0})`, () => update("hotseatBreach", team)));
          }
          tools.append(button("Finish the scene · 结束本场", () => update("hotseatFinish")));
        } else tools.append(next());
      }
      if (round.game === "react" || round.game === "smuggle") {
        if (round.game === "react") say(`${nameOf(secret.holder)} has the odd item · 拿到特殊物品: ${secret.odd?.join(" / ") ?? ""}`, "muted");
        else say(`Real · 真: ${nameOf(secret.real)} · Bluffing · 假: ${nameOf(secret.bluffer)} (${secret.decoy?.join(" / ") ?? ""})`, "muted");
        if (round.stage === "turns" || round.stage === "playing") tools.append(button("Open phone voting · 开始投票", () => update("partyVote")));
        if (round.stage === "voting") {
          const done = Object.keys(round.voted ?? {}).length;
          say(`${done} vote${done === 1 ? "" : "s"} in · 已投 ${done} 票`);
          tools.append(button("Reveal on the TV · 在大屏揭晓", () => update("partyResult")));
        }
        if (round.stage === "revealed") tools.append(next());
      }
      if (round.game === "crabs") {
        say(Object.entries(secret.signals ?? {}).map(([team, signal]) => `${teamName(team)}: ${signal.join(" / ")}`).join(" · "), "muted");
        for (const team of Object.keys(room.scoreboard.teams ?? {})) tools.append(button(`${teamName(team)} +1`, () => update("partyAward", { team, amount: 1 })));
        tools.append(button("New signals · 换暗号", () => update("partyRedraw")));
      }
      if (round.game === "contact") {
        say(`Secret word · 秘密词: ${secret.word?.join(" · ") ?? ""} (${secret.spelling?.join(" ") ?? ""})`, "private-prompt");
        if (round.stage === "playing") {
          tools.append(button("Reveal the next letter · 揭示下一个字母", () => update("contactLetter"), (round.card?.shown?.length ?? 1) >= (round.card?.letters ?? 1)));
          for (const team of Object.keys(room.scoreboard.teams ?? {})) tools.append(button(`${teamName(team)} guessed it · 猜中 +1`, () => update("partyAward", { team, amount: 1 })));
          tools.append(button("Reveal the word · 公布秘密词", () => update("partyReveal")));
        } else tools.append(next());
      }
    }

    if (round.kind === "table") {
      const tableStage = node("div", undefined, "game-actions");
      tableStage.append(node("p", autoMirror(round)
        ? "Every card you draw below shows on the TV and phones. · 下方抽到的题目会自动显示在大屏和手机上。"
        : "Cards for this game stay on your screen only. · 本游戏的题目只显示在主持人页面。", "muted"));
      if (round.display) tableStage.append(button("Clear the TV draw · 清除大屏题目", () => update("display", null)));
      const teamLabel = (team) => room.scoreboard.teams?.[team]?.name ?? "Team";
      const fight = round.fight;
      if (fight) {
        const sideName = (side) => side.uid ? `${round.players[side.uid]?.name ?? "Player"} (${teamLabel(side.team)})` : teamLabel(side.team);
        const kind = round.format === "duel" ? "Face-off" : "Team battle";
        tableStage.append(node("p", `${kind} ${fight.number} · ${fight.sides.map(sideName).join(" vs ")}`, "game-result"));
        if (fight.repeat) tableStage.append(node("p", `“${fight.repeat}” was already said.`, "muted"));
        if (fight.timeUp) tableStage.append(node("p", "Time ran out. · 时间到。", "muted"));
        if (fight.winner !== undefined) {
          tableStage.append(node("p", `${sideName(fight.sides[fight.winner])} wins this one! +1 · 获胜`, "game-result"));
          const previous = Object.fromEntries(fight.sides.filter((side) => side.uid).map((side) => [side.team, side.uid]));
          const players = Object.entries(round.players).map(([uid, player]) => [uid, player]);
          const activeTeams = orderedTeams(room.scoreboard).filter(([team]) => players.some(([, player]) => player.teamId === team));
          if (round.format === "duel") {
            const duel = duelPicker(players, activeTeams, previous, round.duelPick ?? "rotate");
            tableStage.append(form("Start the next face-off · 下一场单挑", () => update("fightNext", duel.value()), duel.wrap));
          } else tableStage.append(button("Start the next battle · 下一场对决", () => update("fightNext", null)));
          tableStage.append(node("p", "Draw a new card on the board below first if you want a fresh prompt. · 如需新题，请先在下方抽题。", "muted"));
        } else {
          const side = fightSide(round);
          const turn = node("p", `Turn: ${sideName(side)} · 轮到`, "your-turn");
          tableStage.append(turn);
          const said = input("", 60, false);
          const good = form("Good answer, next turn · 答得好，下一位", () => update("fightGood", said.value.trim()),
            field("What they said (optional) · 他们说的（选填）", said));
          const out = button(`Out · ${sideName(side)} 出局`, () => update("fightOut"));
          if (fight.deadline) out.dataset.fightDeadline = fight.deadline;
          tableStage.append(good, out);
        }
      }
      const used = input("", 60, false);
      if (!fight) tableStage.append(form("Add to answers so far · 添加已用答案", () => { if (used.value.trim()) update("used", used.value.trim()); },
        field("Answer said out loud · 已说过的答案", used)));
      const points = node("div", undefined, "game-actions");
      for (const [team] of orderedTeams(room.scoreboard)) {
        points.append(button(`${teamLabel(team)} +1`, () => update("tablePoint", { team, amount: 1 })),
          button(`${teamLabel(team)} −1`, () => update("tablePoint", { team, amount: -1 })));
      }
      tableStage.append(node("p", "Adjust this game’s score · 调整本局得分", "muted"), points);
      if (round.logAnswers) tableStage.append(node("p", "Players add answers from their phones. Each new answer scores a point for their team; repeats are ignored. · 玩家在手机上提交答案，每个新答案为本队得一分。", "muted"));
      if (round.used?.length) tableStage.append(node("p", round.used.join(" · "), "muted"),
        button("Undo last answer · 撤销上一个", () => update("usedUndo")), button("Clear the list · 清空列表", () => update("usedClear")));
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
    const turnTeam = (id) => room.scoreboard.teams?.[id]?.name ?? "Team";
    // Whoever calls out first: one button per team. Team turns: one Correct button for the team playing.
    // The 抢答 buzzer: whoever buzzed first answers; the host says right or wrong.
    const buzzControls = () => {
      if (!round.buzz) return [];
      const who = `${round.players[round.buzz.uid]?.name ?? "Player"} (${turnTeam(round.buzz.team)})`;
      return [node("p", `🔔 ${who} buzzed first · 抢答成功`, "game-result"),
        button(`Right · ${turnTeam(round.buzz.team)} +1 · 答对`, () => update("buzzCorrect")),
        button("Wrong · let others buzz · 答错", () => update("buzzWrong"))];
    };
    const teamButtons = (actionName) => Object.keys(round.scores ?? {}).map((team) => {
      const scored = button(`${turnTeam(team)} got it · 答对`, () => update(actionName, team));
      if (round.deadline) scored.dataset.actingDeadline = round.deadline;
      return scored;
    });
    if (round.game === "whispers" && round.recital && round.turnResult && ["turnOver", "complete"].includes(round.stage)) {
      const points = number(round.turnResult.points, 0, 999);
      tools.append(node("p", `Scored automatically: ${round.recital.matched} of ${round.recital.total} words kept · 自动计分：${round.recital.matched}/${round.recital.total}`, "game-result"),
        form("Fix the score · 修改得分", () => update("fixTurnScore", points.valueAsNumber), field("Points for that turn · 本轮得分", points)));
    }
    if (["charades", "whispers", "translation"].includes(round.game) && round.stage === "turnOver") {
      const info = turnInfo(round);
      const last = round.turnResult;
      if (last) tools.append(node("p", `${turnTeam(last.team)} scored ${last.points} that turn · 本轮得 ${last.points} 分`, "game-result"));
      tools.append(button(`Start ${turnTeam(round.team)}’s turn · 开始 (round ${info.number} of ${info.rounds})`, () => update("nextTurn")));
    }
    if (round.game === "translation" && round.stage === "playing") {
      if (round.style === "open") tools.append(...buzzControls(), ...teamButtons("translationPoint"));
      else {
        const correct = button(`Correct · ${turnTeam(round.team)} +1`, () => update("translationPoint", round.team));
        correct.dataset.actingDeadline = round.deadline;
        tools.append(correct);
      }
      const pass = button("Next card / pass · 换题", () => update("translationPass"), !canPass(round));
      if (round.deadline) pass.dataset.actingDeadline = round.deadline;
      tools.append(pass, button(round.style === "open" ? "Finish game · 结束" : "End this turn · 结束本轮", () => update("finishTranslation")));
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
    if (round.game === "codenames" && round.stage !== "complete") {
      // Tapping here reveals a word for everyone, for guessers without a phone. Colours stay hidden until a word is opened.
      const turnName = room.scoreboard.teams?.[round.teams[round.turn]]?.name ?? "Team";
      tools.append(node("p", `${turnName}’s turn${round.clue ? ` · clue: ${round.clue.text} ${round.clue.count}` : ""} · tap a word their team picks · 代为点词`, "muted"),
        wordGrid(round, null, (index) => update("codeWord", index), "en"),
        button("End this turn · 结束回合", () => update("skipCode")));
    }
    if (round.game === "crops") {
      if (round.stage === "choosing") tools.append(node("p", `${locked}/${Object.keys(round.teams).length} teams locked in`),
        button("Reveal choices · 公布选择", () => update("resolveCrops"), locked !== Object.keys(round.teams).length));
      if (round.stage === "revealed") tools.append(button(round.step === 5 ? "Show winner · 公布赢家" : "Next round · 下一轮", () => update("advanceCrops")));
    }
    if (round.game === "charades" && round.stage === "acting") {
      const pass = button("Pass · 跳过", () => update("markCharade", "pass"), !canPass(round));
      if (round.deadline) pass.dataset.actingDeadline = round.deadline;
      if (round.style === "open") tools.append(...buzzControls(), ...teamButtons("markCharade"));
      else {
        const right = button(`Correct · ${turnTeam(round.team)} +1`, () => update("markCharade", "correct"));
        right.dataset.actingDeadline = round.deadline;
        tools.append(right);
      }
      tools.append(pass, button(round.style === "open" ? "Finish game · 结束" : "End this turn · 结束本轮", () => update("finishCharades")));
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
    const secretRoles = room.scoreboard.mystery?.roles === "secret";
    if (pending?.id === round.id) {
      const reported = new Set(reportedTasks(room, round.id));
      const done = node("fieldset", undefined, "mission-checks");
      if (secretRoles) {
        // The host is playing too: show only counts, never who has a task or what it is.
        const total = Object.keys(pending.assignments).length;
        done.append(node("legend", "Secret tasks this game · 本局秘密任务"),
          node("p", `${reported.size} of ${total} reported done on phones · 已有 ${reported.size}/${total} 位在手机上报告完成`),
          node("p", "Imposters tap “Done” on their phone. Each finished task destroys a clue. · 内鬼在手机上点“完成”。", "muted"));
      } else {
        done.append(node("legend", "Mark successful missions before closing · 勾选成功的秘密任务"));
        for (const [uid, mission] of Object.entries(pending.assignments)) {
          const check = node("input");
          check.type = "checkbox";
          check.value = uid;
          check.dataset.mission = "";
          check.checked = checked.has(uid) || (!seenMissions.has(`${round.id}:${uid}`) && reported.has(uid));
          if (reported.has(uid)) seenMissions.add(`${round.id}:${uid}`);
          done.append(field(`${room.roster[uid]?.name ?? "Imposter"} · ${mission.text}${reported.has(uid) ? " · reported done ✓" : ""}`, check));
        }
      }
      active.append(done);
    }
    const scores = matchScores(room.scoreboard);
    const closing = node("div", undefined, "closing");
    const scoreText = orderedTeams(room.scoreboard).map(([id, team]) => `${team.name} ${scores[id] ?? 0}`).join(" · ");
    closing.append(node("p", `This game · 本局: ${scoreText}`, "game-result"));
    const picker = winnerPicker(room, scores);
    closing.append(picker.box);
    const successful = () => secretRoles ? null : [...active.querySelectorAll("[data-mission]:checked")].map((item) => item.value);
    closing.append(button("Finish game and award night points · 结束并计入总分", () =>
      commit((current) => closeGame(current, round.id, successful(), recordPoints, { finish: true, winners: picker.winners() }))));
    closing.append(button("Close this round, keep the game score going · 结束本轮，保留比分", () =>
      commit((current) => closeGame(current, round.id, successful(), recordPoints, { finish: false }))));
    active.append(closing);
  }

  function renderLineup(room) {
    const mystery = room.scoreboard.mystery;
    const lineup = mystery?.lineup ?? room.lineupDraft ?? [];
    const sheet = Object.keys(room.mysteryBank?.clues ?? {}).length > 0;
    const locked = lockedGames(room);
    const editable = !mystery || ["briefing", "playing"].includes(mystery.stage);
    const key = JSON.stringify([lineup, mystery?.id, mystery?.nextGame, mystery?.stage, locked, room.mysteryClues, mystery?.clues, sheet]);
    if (lineupKey === key) return;
    if (document.activeElement?.closest("#lineup-controls .lineup-clues")) return;
    lineupKey = key;
    lineupControls.replaceChildren();
    if (room.scoreboard.mode !== "mystery" && !lineup.length) return;
    const list = node("ol", undefined, "lineup-list");
    // Clues written in advance move with their game when the lineup is reordered.
    function revise(callback) {
      commit((current) => {
        const draft = [...(current.scoreboard.mystery?.lineup ?? current.lineupDraft ?? [])];
        const clues = draft.map((_, index) => current.mysteryClues?.[index] ?? null);
        callback(draft, clues);
        const error = updateLineup(current, draft);
        if (error) return error;
        current.mysteryClues = Object.fromEntries(clues.map((clue, index) => [index, clue]).filter(([, clue]) => clue));
      });
    }
    lineup.forEach((id, index) => {
      const row = node("li");
      row.append(node("span", gameName(id)));
      if (index < (mystery?.nextGame ?? 0)) row.dataset.played = "";
      if (mystery && index === mystery.nextGame) row.dataset.current = "";
      if (editable && index >= locked) {
        const swap = (list, a, b) => { [list[a], list[b]] = [list[b], list[a]]; };
        const up = button("↑", () => revise((draft, clues) => { swap(draft, index, index - 1); swap(clues, index, index - 1); }), index <= locked);
        const down = button("↓", () => revise((draft, clues) => { swap(draft, index, index + 1); swap(clues, index, index + 1); }), index === lineup.length - 1);
        const remove = button("Remove · 移除", () => revise((draft, clues) => { draft.splice(index, 1); clues.splice(index, 1); }));
        up.setAttribute("aria-label", `Move game ${index + 1} up`);
        down.setAttribute("aria-label", `Move game ${index + 1} down`);
        row.append(up, down, remove);
      } else if (mystery) row.append(node("small", index < mystery.nextGame ? "Played · 已玩" : "Playing now · 进行中", "muted"));
      // Clues written in advance for this game; only the host page can read them. Not needed with a clue sheet.
      if (!sheet && editable && index >= locked) {
        const saved = Object.values(room.mysteryClues?.[index] ?? {});
        const pairOf = (clue) => typeof clue === "string" ? [clue, ""] : [clue?.en ?? "", clue?.zh ?? ""];
        const clues = node("details", undefined, "lineup-clues");
        const filled = saved.filter((clue) => localText(clue)).length;
        clues.append(node("summary", filled ? `Clues · 线索 (${filled} written)` : "Write clues in advance (optional) · 预先写线索（选填）"));
        const editors = [1, 2, 3].map((number) => bilingualEditors(`Clue ${number} · 线索 ${number}`, 300));
        editors.forEach((editor, slot) => editor.set(pairOf(saved[slot])));
        clues.append(node("p", "Recovered after this game. Each secret task an imposter finishes destroys one. · 每完成一个秘密任务就销毁一条。", "muted"),
          form("Save clues · 保存线索", () => commit((current) => {
            current.mysteryClues ??= {};
            const values = editors.map((editor) => editor.value()).filter((clue) => localText(clue));
            if (values.length) current.mysteryClues[index] = Object.fromEntries(values.map((clue, slot) => [slot, clue]));
            else delete current.mysteryClues[index];
          }), ...editors.map((editor) => editor.row)));
        row.append(clues);
      }
      list.append(row);
    });
    lineupControls.append(node("h3", "Game lineup · 游戏顺序"));
    if (lineup.length) lineupControls.append(list);
    if (editable) {
      const choices = select(Object.entries(games));
      const add = form("Add to lineup · 加入顺序", () => revise((draft) => draft.push(choices.value)), field("Game · 游戏", choices));
      lineupControls.append(add);
    }
  }

  function renderMystery(room, onlinePlayers) {
    const mystery = room.scoreboard.mystery;
    const activeRound = Boolean(room.scoreboard.round);
    const ballots = Object.keys(room.ballots ?? {}).length;
    const bank = room.mysteryBank?.clues ?? {};
    const sheet = Object.keys(bank).length > 0;
    const key = JSON.stringify([mystery?.id, mystery?.stage, mystery?.nextGame, activeRound, ballots, mystery?.tvRecap,
      Object.keys(mystery?.reports ?? {}).length, sheet, onlinePlayers.map(([uid, { name, username }]) => [uid, name, username])]);
    if (mysteryKey === key) return;
    // Don't wipe a half-typed story or clue when a player joins; a stage change always redraws.
    const typing = document.activeElement?.matches?.("#mystery-controls textarea, #mystery-controls input:not([type=checkbox])");
    if (typing && mysteryStage === (mystery?.stage ?? "setup")) return;
    mysteryStage = mystery?.stage ?? "setup";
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
      const rolesNote = mystery.roles === "secret" ? "Roles are hidden from you too · 你也不知道身份" : "You know the roles · 你知道身份";
      const clueNote = mystery.clues === "sheet" ? `${mystery.perGame ?? 1} clue${(mystery.perGame ?? 1) === 1 ? "" : "s"} per game from the clue sheet` : "Clues you write";
      mysteryControls.replaceChildren(node("p", voting
        ? `${ballots}/${Object.keys(mystery.names).length} ballots received · 已收到的选票`
        : `Mystery in progress · ${clueNote} · ${mystery.vote} vote`),
      node("p", rolesNote, mystery.roles === "secret" ? "role-badge" : "role-badge role-badge-known"),
      voting ? button("Close vote and reveal · 公布结果", () => commit(finishMysteryVote))
        : button("Open the final vote · 开始最终投票", () => commit(openMysteryVote), activeRound || Boolean(upcomingGame(mystery))));
      if (!voting) {
        const extra = node("details", undefined, "bonus-clues");
        extra.append(node("summary", "Give a clue now · 立即发放线索"));
        if (mystery.clues === "sheet") {
          extra.append(button("Release the next clue from the sheet · 从线索表发放下一条", () =>
            commit((current) => releaseNextClue(current, crypto.randomUUID(), Date.now()))));
        }
        const clue = bilingualEditors("Your own clue · 自己写的线索", 300);
        extra.append(form("Add this clue · 发布线索", () => {
          const text = clue.value();
          commit((current) => addBonusClue(current, crypto.randomUUID(), text.zh ? text : text.en, Date.now()));
        }, clue.row));
        const recap = node("input");
        recap.type = "checkbox";
        recap.checked = mystery.tvRecap !== false;
        recap.addEventListener("change", () => commit((current) => { current.scoreboard.mystery.tvRecap = recap.checked; }));
        mysteryControls.append(extra, field("Show recovered clues on the TV after each game · 每局结束后在大屏显示线索", recap));
      }
      return;
    }
    const story = bilingualEditors("Story · 故事", 1600, true);
    const roles = select([["secret", "Random, hidden from me too · 随机（我也不知道）"], ["shown", "Random, show me · 随机（显示给我）"],
      ["chosen", "I’ll choose · 我来指定"]], "secret");
    const count = number(1, 1, Math.max(1, onlinePlayers.length - 2));
    const countField = field("Imposters · 内鬼人数", count);
    const chosen = node("fieldset", undefined, "imposter-picker");
    chosen.append(node("legend", "Imposters · 内鬼"));
    const picks = onlinePlayers.map(([uid, { name }]) => {
      const box = node("input");
      box.type = "checkbox";
      box.value = uid;
      chosen.append(field(name, box));
      return box;
    });
    const detective = select([["none", "No detective · 不设侦探"], ["random", "Random · 随机"], ...onlinePlayers.map(([uid, { name }]) => [uid, name])], "none");
    const detectiveField = field("Detective · 侦探", detective);
    const syncRoles = () => {
      const choosing = roles.value === "chosen";
      chosen.hidden = !choosing;
      countField.hidden = choosing;
      [...detective.options].slice(2).forEach((option) => { option.hidden = !choosing; });
      if (!choosing && !["none", "random"].includes(detective.value)) detective.value = "random";
    };
    roles.addEventListener("change", syncRoles);
    syncRoles();
    const perGame = select([["0", "0 · only when I release one"], ["1", "1"], ["2", "2"], ["3", "3"]], "1");
    const vote = select([["ranked", "Ranked · 3 / 2 / 1"], ["equal", "Equal · 1 / 1 / 1"]]);
    const fields = [story.row, field("Roles · 身份分配", roles), countField, chosen, detectiveField];
    if (sheet) {
      const covered = new Set(Object.values(bank).flatMap((clue) => Object.values(clue.names ?? {})));
      const missing = onlinePlayers.filter(([, player]) => !player.username || !covered.has(player.username)).map(([, player]) => player.name);
      fields.push(field("Clues per game from the clue sheet · 每局自动发放的线索", perGame),
        node("p", missing.length ? `No clues on the sheet for: ${missing.join(", ")}. They can still play, but clues can’t point at them.`
          : `The clue sheet has clues for every joined player. · 每位玩家都有线索。`, "muted"));
    } else {
      fields.push(node("p", "No clue sheet in this room. Write clues under each game in the lineup, or add them as you go. · 没有线索表，可在游戏顺序中预写线索。", "muted"));
    }
    fields.push(field("Final anonymous vote · 最终匿名投票", vote));
    const setup = form("Start mystery · 开启推理", () => {
      const data = { id: crypto.randomUUID(), story: story.value(), count: count.valueAsNumber, perGame: Number(perGame.value),
        vote: vote.value, detective: detective.value, roles: roles.value, chosen: picks.filter((box) => box.checked).map((box) => box.value),
        shuffled: shufflePlayers(onlinePlayers.map(([uid]) => uid)) };
      commit((current) => startMystery(current, data));
    }, ...fields);
    setup.querySelector("button").disabled = activeRound || onlinePlayers.length < 3;
    mysteryControls.replaceChildren(setup);
    if (onlinePlayers.length < 3) mysteryControls.prepend(node("p", "Three joined players needed. · 至少需要三位玩家。", "muted"));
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
    renderMatch(room);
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
