import { charadeDecks, closeGame, controlGame, cropChoices, currentActions, games, prepareGame,
  startGame, whispersModes } from "../games/online-games.js";
import { finishMysteryVote, openMysteryVote, shuffledTasks, startMystery } from "../games/mystery.js";
import { shufflePlayers } from "../games/imposter.js";
import { addItems, button, field, form, input, number, select } from "../games/game-view.js";
import { node } from "../games/profile.js";
import { orderedTeams, recordPoints } from "./room.js";

export function createGameControls({ commit, getRoom }) {
  const picker = document.getElementById("game-picker");
  const settings = document.getElementById("game-settings");
  const active = document.getElementById("game-controls");
  const mysteryControls = document.getElementById("mystery-controls");
  let gameKey;
  let mysteryKey;
  let activeKey;
  let suggestedGame = "imposter";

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
    const game = suggestedGame;
    const mystery = room.scoreboard.mystery;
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
      const replaceLeaders = (lead, team) => lead.replaceChildren(...select(members(team.value)).children);
      red.addEventListener("change", () => replaceLeaders(redLead, red));
      blue.addEventListener("change", () => replaceLeaders(blueLead, blue));
      replaceLeaders(redLead, red);
      replaceLeaders(blueLead, blue);
      if (eligible.length > 2) fields.push(field("Red team · 红队", red), field("Blue team · 蓝队", blue));
      fields.push(field("Red clue-giver · 红队提示者", redLead),
        field("Blue clue-giver · 蓝队提示者", blueLead));
      if (eligible.length < 2) fields.push(node("p", "Two teams need at least two players each.", "muted"));
      gameOptions = () => ({ red: red.value, blue: blue.value, redLead: redLead.value, blueLead: blueLead.value });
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

    const main = input("", 240);
    const first = input("", 240);
    const second = input("", 240);
    if (mystery?.stage === "playing") {
      const clueFields = node("details", undefined, "evidence-fields");
      clueFields.open = true;
      clueFields.append(node("summary", "Mystery evidence for this game · 本局证据"));
      const row = node("div", undefined, "form-row");
      if (mystery.clues === "guaranteed") row.append(field("Guaranteed clue · 必发线索", main));
      row.append(field("Removable clue 1 · 线索一", first), field("Removable clue 2 · 线索二", second));
      clueFields.append(row);
      fields.push(clueFields);
    }
    const launch = form("Start game · 开始", () => {
      const options = gameOptions();
      const data = { id: crypto.randomUUID(), game, options, seed: prepareGame(game, options),
        now: Date.now(), taskOrder: shuffledTasks(), evidence: {
          main: main.value.trim(), first: first.value.trim(), second: second.value.trim()
        } };
      commit((current) => startGame(current, data));
    }, ...fields);
    launch.querySelector("button").disabled = onlinePlayers.length < 2 || mystery?.stage === "voting";
    settings.replaceChildren(launch);
  }

  function renderActive(room) {
    const { round } = room.scoreboard;
    const pending = room.mysterySecret?.pending;
    const locked = round.game === "crops" ? cropChoices(room).length :
      round.game === "imposter" && round.stage === "voting" ? currentActions(room).length : 0;
    const key = JSON.stringify([round.id, round.tick, round.stage, round.lastGuess, Object.keys(round.clues ?? {}).length, locked]);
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
    const label = round.stage === "complete" || !round.stage ? "Close game · 关闭游戏" : "End game early · 提前结束";
    active.append(button(label, () => {
      const successful = [...active.querySelectorAll("[data-mission]:checked")].map((item) => item.value);
      commit((current) => closeGame(current, round.id, successful, recordPoints));
    }));
  }

  function renderMystery(room, onlinePlayers) {
    const mystery = room.scoreboard.mystery;
    const activeRound = Boolean(room.scoreboard.round);
    const ballots = Object.keys(room.ballots ?? {}).length;
    const key = JSON.stringify([mystery?.id, mystery?.stage, activeRound, ballots,
      onlinePlayers.map(([uid, { name }]) => [uid, name])]);
    if (mysteryKey === key) return;
    mysteryKey = key;
    if (mystery?.stage === "playing" || mystery?.stage === "voting") {
      const voting = mystery.stage === "voting";
      mysteryControls.replaceChildren(node("p", voting
        ? `${ballots}/${Object.keys(mystery.names).length} ballots received · 已收到的选票`
        : `Mystery in progress · ${mystery.clues === "guaranteed" ? "1 guaranteed + 2 removable clues" : "2 removable clues"} · ${mystery.vote} vote`),
      voting ? button("Close vote and reveal · 公布结果", () => commit(finishMysteryVote))
        : button("Open the final vote · 开始最终投票", () => commit(openMysteryVote), activeRound));
      return;
    }
    const story = input("", 240);
    story.placeholder = "The trophy has gone missing…";
    const count = number(2, 2, Math.max(2, onlinePlayers.length - 2));
    const clues = select([["guaranteed", "1 guaranteed + 2 removable"], ["removable", "2 removable"]]);
    const vote = select([["ranked", "Ranked · 3 / 2 / 1"], ["equal", "Equal · 1 / 1 / 1"]]);
    const detective = select([["", "Random · 随机"], ...onlinePlayers.map(([uid, { name }]) => [uid, name])]);
    const setup = form("Start mystery · 开启推理", () => {
      const data = { id: crypto.randomUUID(), story: story.value.trim(), count: count.valueAsNumber,
        clues: clues.value, vote: vote.value, detective: detective.value,
        shuffled: shufflePlayers(onlinePlayers.map(([uid]) => uid)) };
      commit((current) => startMystery(current, data));
    }, field("Story · 故事", story), field("Imposters · 内鬼人数", count), field("Evidence · 证据设置", clues),
    field("Final anonymous vote · 最终匿名投票", vote), field("Detective · 侦探", detective));
    setup.querySelector("button").disabled = activeRound || onlinePlayers.length < 4;
    mysteryControls.replaceChildren(setup);
    if (onlinePlayers.length < 4) mysteryControls.prepend(node("p", "Four joined players needed. · 至少需要四位玩家。", "muted"));
  }

  function render(room) {
    if (!room) return;
    const onlinePlayers = Object.entries(room.roster ?? {}).filter(([, row]) => row.online);
    picker.disabled = Boolean(room.scoreboard.round);
    settings.hidden = picker.disabled;
    active.hidden = !picker.disabled;
    if (picker.disabled) {
      gameKey = undefined;
      renderActive(room);
    } else {
      activeKey = undefined;
      renderSetup(room, onlinePlayers, orderedTeams(room.scoreboard));
    }
    renderMystery(room, onlinePlayers);
  }
  return render;
}
