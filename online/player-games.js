import { addItems, button, field, form, input, number, renderPublicGame,
  renderPublicMystery, select, wordGrid } from "../games/game-view.js";
import { node } from "../games/profile.js";
import { savePlayerData } from "../game-night-host/room.js";

const byId = (id) => document.getElementById(id);

export function createPlayerGames(reportError) {
  const publicGame = byId("public-game");
  const privateGame = byId("phone-controls");
  const publicMystery = byId("public-mystery");
  const privateMystery = byId("mystery-phone");
  let mysteryDisplay;
  let mysteryControls;
  let gameDisplay;
  let previousSession;

  function render(session) {
    if (previousSession !== session) {
      previousSession = session;
      mysteryDisplay = mysteryControls = gameDisplay = undefined;
    }
    if (!session.scoreboard) return;
    const { round, mystery } = session.scoreboard;
    const mysteryKey = JSON.stringify(mystery ?? null);
    if (mysteryKey !== mysteryDisplay) {
      mysteryDisplay = mysteryKey;
      renderPublicMystery(publicMystery, mystery);
    }
    const roundKey = JSON.stringify([round ?? null, session.gameCard, session.action, session.sending]);
    if (roundKey !== gameDisplay) {
      gameDisplay = roundKey;
      const ownAction = session.action?.id === round?.id && session.action?.tick === round?.tick;
      const guessing = round?.game === "codenames" && round.stage === "guessing" &&
        round.players[session.uid]?.teamId === round.teams[round.turn] && session.uid !== round.leaders[round.turn] &&
        !ownAction && !session.sending;
      const privateBoard = round?.game === "codenames" && round.stage !== "complete" &&
        (session.gameCard?.id === round.id && session.gameCard.key || guessing);
      renderPublicGame(publicGame, session.scoreboard, !privateBoard);
      renderGameControls(session, round);
    }
    const mysteryControlKey = JSON.stringify([mystery?.id, mystery?.stage, mystery?.vote, round?.id,
      session.mysteryCard, session.ballot, session.sendingBallot]);
    if (mysteryControlKey !== mysteryControls) {
      mysteryControls = mysteryControlKey;
      renderMysteryControls(session, mystery);
    }
  }

  async function send(session, round, value) {
    if (session.sending) return;
    session.sending = true;
    for (const control of privateGame.querySelectorAll("button,input,select")) control.disabled = true;
    try {
      await savePlayerData(session.code, "inbox", { id: round.id, tick: round.tick, ...value });
    } catch (error) {
      reportError("This move couldn’t be saved. It may no longer be your turn.");
      if (previousSession === session) gameDisplay = undefined;
    } finally {
      session.sending = false;
      if (previousSession === session) render(session);
    }
  }

  function renderGameControls(session, round) {
    const card = session.gameCard?.id === round?.id ? session.gameCard : null;
    const uid = session.uid;
    privateGame.replaceChildren();
    privateGame.hidden = !round?.stage || !card;
    if (!round?.stage || !card) return;
    privateGame.append(node("h2", card.role, "game-result"));
    if (round.stage === "complete") return;
    if (card.prompt) {
      card.prompt.forEach((text) => privateGame.append(node("p", text, "private-prompt")));
    }
    if (card.key) privateGame.append(wordGrid(round, card.key));
    const locked = session.sending || (session.action?.id === round.id && session.action.tick === round.tick);
    const push = (action) => send(session, round, action);
    const waiting = (text) => privateGame.append(node("p", text, "muted"));
    const addText = (label, action, max, submitLabel = "Send · 提交") => {
      const entry = input("", max);
      privateGame.append(form(submitLabel, () => {
        if (entry.value.trim()) push({ kind: action, text: entry.value.trim() });
      }, field(label, entry)));
    };

    if (round.game === "imposter") {
      if (round.stage === "clues") {
        if (locked || round.clues?.[uid]) waiting("Clue submitted · 已提交线索");
        else addText("A short clue for your word · 一句简短线索", "clue", 80);
      } else if (locked) {
        waiting("Your vote is locked in. · 已锁定你的投票。");
      } else {
        const options = Object.entries(round.players).filter(([id]) => id !== uid).map(([id, { name }]) => [id, name]);
        const pick = select(options);
        privateGame.append(form("Lock vote · 锁定投票", () => push({ kind: "suspect", target: pick.value }), field("Your suspect · 嫌疑人", pick)));
      }
    }
    if (round.game === "codenames") {
      const leader = round.leaders[round.turn] === uid;
      const team = round.players[uid].teamId === round.teams[round.turn];
      if (leader && round.stage === "clue" && !locked) {
        const text = input("", 30);
        text.pattern = "\\S+";
        const count = number(1, 1, round.left[round.turn]);
        privateGame.append(form("Give clue · 提交提示", () => push({ kind: "clue", text: text.value.trim(), count: count.valueAsNumber }),
          field("One word · 一个词", text), field("Number · 数字", count)));
      } else if (team && !leader && round.stage === "guessing" && !locked) {
        waiting(`Tap a word · ${round.guesses} guesses available`);
        privateGame.append(wordGrid(round, null, (index) => push({ kind: "word", index })),
          button("Pass · 结束猜词", () => push({ kind: "pass" })));
      } else {
        waiting(locked ? "Move sent · 行动已提交" : "Wait for your turn. · 等待你的回合。");
      }
    }
    if (round.game === "crops" && round.stage === "choosing") {
      const team = round.players[uid].teamId;
      if (round.captains[team] !== uid) {
        waiting(`${round.players[round.captains[team]]?.name ?? "Your captain"} locks your team’s choice.`);
      } else if (locked) {
        waiting("Your team’s choice is locked in. · 已锁定队伍选择。");
      } else {
        const choices = round.pots.map((amount, i) => [`pot${i}`, `${round.phase === 2 ? "Centre pot" : "Pot " + String.fromCharCode(65 + i)} · ${amount}`]);
        if (round.phase === 2) {
          choices.push(["defend", "Defend · 防守"],
            ...Object.entries(round.teams).filter(([id]) => id !== team).map(([id, name]) => ["steal:" + id, `Steal from ${name} · 抢筹码`]));
        }
        const choice = select(choices);
        const amount = number(1, 1, 3);
        const amountField = field("Tokens to steal · 抢几枚", amount);
        amountField.hidden = true;
        choice.addEventListener("change", () => { amountField.hidden = !choice.value.startsWith("steal:"); });
        privateGame.append(form("Lock choice · 锁定选择", () => {
          if (choice.value === "defend") push({ kind: "defend" });
          else if (choice.value.startsWith("steal:")) push({ kind: "steal", target: choice.value.slice(6), count: amount.valueAsNumber });
          else push({ kind: "pot", index: Number(choice.value.slice(3)) });
        }, field("Team choice · 队伍选择", choice), amountField));
      }
    }
    if (round.game === "charades") {
      if (uid === round.actor && !locked) {
        const correct = button("Correct · 答对", () => push({ kind: "correct" }));
        const pass = button("Pass · 跳过", () => push({ kind: "pass" }), round.passed >= 2);
        correct.dataset.actingDeadline = pass.dataset.actingDeadline = round.deadline;
        privateGame.append(correct, pass);
      } else if (card.role === "Guesser" && !locked) {
        addText("Your guess · 你的答案", "guess", 80);
        privateGame.querySelector("form button").dataset.actingDeadline = round.deadline;
      } else if (locked) waiting("Move sent · 行动已提交");
    }
    if (round.game === "whispers") {
      if (round.stage === "judging") waiting("The host is checking the final answer. · 等待主持人评分。");
      else if (uid !== round.lineup[round.step]) {
        waiting(uid === round.lineup[round.step + 1] ? "Watch or listen to the current player. · 看或听上一位玩家。" : "Look away until it’s your turn. · 轮到你之前请转过身。");
      } else if (round.stage === "guessing" && !locked) {
        addText(round.mode === "recital" ? "Retell the monologue · 复述独白" : "Guess the original prompt · 猜原题", "guess", 500);
      } else if (!locked) {
        waiting({ actions: "Act it out silently for the next player.", sfx: "Make the sound once for the next player.", recital: "Whisper the monologue once to the next player." }[round.mode]);
        privateGame.append(button("Passed it on · 已传给下一位", () => push({ kind: "pass" })));
      }
    }
  }

  async function castBallot(session, mystery, picks) {
    if (new Set(picks).size !== 3) {
      reportError("Choose three different suspects. · 请选择三位不同的嫌疑人。");
      return;
    }
    session.sendingBallot = true;
    render(session);
    try {
      const [first, second, third] = picks;
      await savePlayerData(session.code, "ballots", { id: mystery.id, first, second, third });
    } catch {
      reportError("Couldn’t save your ballot. Voting may have closed. · 无法保存投票。");
    } finally {
      session.sendingBallot = false;
      if (previousSession === session) render(session);
    }
  }

  function renderMysteryControls(session, mystery) {
    const card = session.mysteryCard?.id === mystery?.id ? session.mysteryCard : null;
    privateMystery.replaceChildren();
    privateMystery.hidden = !card || mystery.stage === "revealed";
    if (privateMystery.hidden) return;
    privateMystery.append(node("h2", `Mystery role · ${card.role}`));
    if (card.mission?.roundId === session.scoreboard.round?.id && card.mission) {
      privateMystery.append(node("p", "Your secret task · 你的秘密任务", "muted"), node("p", card.mission.text, "private-prompt"));
    }
    if (card.notes) {
      const details = node("details", undefined, "mystery-report");
      details.open = true;
      details.append(node("summary", "Private detective notes · 侦探线索"));
      addItems(details, Object.values(card.notes).sort((a, b) => a.number - b.number).map(({ number: order, types }) => `Game ${order} · ${types.join(", ")}`));
      privateMystery.append(details);
    }
    if (mystery.stage !== "voting") return;
    if (session.ballot?.id === mystery.id || session.sendingBallot) {
      privateMystery.append(node("p", session.sendingBallot ? "Submitting… · 提交中…" : "Your anonymous ballot is locked. · 已锁定匿名选票。"));
      return;
    }
    const choices = [["", "Choose a suspect · 选择嫌疑人"], ...Object.entries(mystery.names).filter(([id]) => id !== session.uid)];
    const picks = ["First · 第一", "Second · 第二", "Third · 第三"].map((label, index) => {
      const choice = select(choices);
      choice.required = true;
      const weight = mystery.vote === "ranked" ? 3 - index : 1;
      return [field(`${label} · ${weight} pt`, choice), choice];
    });
    privateMystery.append(form("Lock anonymous ballot · 提交匿名投票", () => castBallot(session, mystery, picks.map(([, choice]) => choice.value)),
      ...picks.map(([label]) => label)));
  }

  return render;
}
