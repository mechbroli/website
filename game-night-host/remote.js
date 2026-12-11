// The co-host remote: big buttons for whatever game is being played, for a phone in the host's hand.
// It changes the same room as the main host page, so both stay in step. Setting games up stays on the main host page.
import { changeRoom, orderedTeams, recordPoints, watchRoom } from "./room.js";
import { canPass, canProcess, closeGame, controlGame, currentActions, dueAction, fightSide, finishMatch, matchScores, processActions,
  topTeams, turnInfo } from "../games/online-games.js";
import { gameName } from "../games/catalog.js";
import { button, wordGrid } from "../games/game-view.js";
import { node } from "../games/profile.js";

export function createRemote(container, code, { onEnded } = {}) {
  let room;
  let key;
  let busy = false;
  let processing = false;
  const status = node("p", "", "status-line remote-status");
  status.setAttribute("role", "status");
  const body = node("div", undefined, "remote-body");
  container.replaceChildren(node("h2", "Host remote · 遥控", "remote-title"), status, body);

  const say = (text, error = false) => {
    status.textContent = text;
    status.toggleAttribute("data-error", error);
  };

  async function act(change) {
    if (busy) return;
    busy = true;
    say("Saving… · 正在保存…");
    try {
      await changeRoom(code, change);
      say("");
    } catch (error) {
      say(error.message || "That didn’t save. Try again.", true);
    } finally {
      busy = false;
    }
  }

  // Phones' moves are handled by whichever host device sees them first.
  async function processInbox() {
    const round = room?.scoreboard.round;
    if (processing || !round?.stage || round.game === "crops" || (round.game === "imposter" && round.stage !== "clues")) return;
    const now = Date.now();
    if (!currentActions(room).some(([uid, action]) => canProcess(round, uid, action, now))) return;
    processing = true;
    try {
      await changeRoom(code, (current) => processActions(current, round.id, now));
    } catch { /* Another host device got there first. */ } finally {
      processing = false;
    }
  }

  const stop = watchRoom(code, "host", (value) => {
    if (!value) { onEnded?.(); return; }
    room = value;
    render();
    processInbox();
  }, () => say("This device isn’t a co-host for this room any more. · 此设备已不是协助主持人。", true));

  function render() {
    const round = room.scoreboard.round;
    const fresh = JSON.stringify([round, room.scoreboard.match, room.scoreboard.teams, room.taskReports ? Object.keys(room.taskReports) : null]);
    if (fresh === key) return;
    if (container.contains(document.activeElement) && document.activeElement.matches("input")) return;
    key = fresh;
    const teams = orderedTeams(room.scoreboard);
    const teamName = (id) => room.scoreboard.teams?.[id]?.name ?? "Team";
    const nameOf = (uid) => round?.players?.[uid]?.name ?? "Player";
    const update = (action, value) => act((current) => controlGame(current, round.id, action, value, Date.now()));
    const row = (...items) => { const holder = node("div", undefined, "remote-row"); holder.append(...items); return holder; };
    const parts = [];

    const scores = matchScores(room.scoreboard);
    const game = round?.game ?? room.scoreboard.match?.game;
    parts.push(node("p", game ? gameName(game) : "No game running · 暂无游戏", "remote-game"));
    if (game) parts.push(row(...teams.map(([id, team]) => node("span", `${team.name} ${scores[id] ?? 0}`, "remote-score"))));

    if (!round) {
      if (room.scoreboard.match) {
        parts.push(node("p", "This game’s score is still open. · 本局比分尚未结算。", "muted"),
          button("Finish and award night points · 结束并计入总分", () => act((current) =>
            finishMatch(current, topTeams(matchScores(current.scoreboard), current.scoreboard.teams), recordPoints))));
      } else parts.push(node("p", "Start the next game on the main host screen. · 请在主屏幕开始下一局。", "muted"));
    } else if (round.intro) {
      parts.push(node("p", "The TV is showing the title card. · 大屏正在显示标题卡。", "muted"), button("Begin · 开始", () => update("begin")));
    } else {
      parts.push(...gameControls(round, update, teamName, nameOf));
      if (round.order?.length && round.kind !== "heads") {
        parts.push(node("p", `Up now · 当前: ${nameOf(round.order[round.turn ?? 0])}`, "muted"),
          row(button("◀ Previous", () => update("turn", (round.turn ?? 0) - 1)), button("Next player ▶", () => update("turn", (round.turn ?? 0) + 1))));
      }
      // Secret tasks on a remote count what imposters reported on their phones.
      parts.push(node("hr"),
        button("Finish game and award night points · 结束并计入总分", () =>
          act((current) => closeGame(current, round.id, null, recordPoints, { finish: true }))),
        button("Close this round, keep the game score going · 结束本轮，保留比分", () =>
          act((current) => closeGame(current, round.id, null, recordPoints, { finish: false })), false));
      parts.at(-1).className = "secondary";
    }

    const night = node("details", undefined, "remote-night");
    night.append(node("summary", "Night points · 总分"));
    for (const [id, team] of teams) {
      const change = (amount) => act((current) => recordPoints(current, { id: crypto.randomUUID(), teamId: id, amount, reason: "Co-host" }));
      night.append(row(node("span", `${team.name} · ${team.score}`, "remote-score"), button("−1", () => change(-1)), button("+1", () => change(1))));
    }
    parts.push(night);
    body.replaceChildren(...parts);
  }

  function gameControls(round, update, teamName, nameOf) {
    const out = [];
    const say = (text, className = "remote-note") => out.push(node("p", text, className));
    const big = (label, action, value, disabled = false) => {
      const control = button(label, () => update(action, value), disabled);
      control.classList.add("remote-big");
      out.push(control);
      return control;
    };
    const small = (label, action, value, disabled = false) => {
      const control = button(label, () => update(action, value), disabled);
      control.className = "secondary";
      out.push(control);
      return control;
    };

    // Charades, Telephone and Lost in Translation
    if (["charades", "whispers", "translation"].includes(round.game) && round.scores) {
      const info = turnInfo(round);
      if (round.stage === "turnOver") {
        if (round.turnResult) say(`${teamName(round.turnResult.team)} scored ${round.turnResult.points} that turn · 本轮得 ${round.turnResult.points} 分`);
        big(`Start ${teamName(round.team)}’s turn · 开始`, "nextTurn");
        return out;
      }
      if (round.stage === "complete") { say("Game over. Finish it below to award the night point. · 游戏结束。"); return out; }
      if (round.style === "open") say(`Whoever calls first · ${round.game === "charades" ? `acting: ${nameOf(round.actor)}` : `clues: ${nameOf(round.lead)}`}`);
      else say(`${teamName(info.team)}’s turn · round ${info.number} of ${info.rounds} · ${round.game === "charades" ? nameOf(round.actor) : round.game === "translation" ? nameOf(round.lead) : ""}`);
      if (round.deadline) {
        const timer = node("strong", "", "game-timer");
        timer.dataset.deadline = round.deadline;
        out.push(timer);
      }
      const point = round.game === "charades" ? "markCharade" : "translationPoint";
      if (round.game !== "whispers") {
        if (round.buzz) {
          say(`🔔 ${nameOf(round.buzz.uid)} (${teamName(round.buzz.team)}) buzzed first`, "remote-note game-result");
          big(`Right · ${teamName(round.buzz.team)} +1 · 答对`, "buzzCorrect");
          small("Wrong · let others buzz · 答错", "buzzWrong");
        }
        if (round.style === "open") Object.keys(round.scores).forEach((team) => big(`${teamName(team)} got it · 答对`, point, team));
        else big(`Correct · ${teamName(round.team)} +1`, point, round.game === "charades" ? "correct" : round.team);
        small(`Pass · 跳过`, round.game === "charades" ? "markCharade" : "translationPass", round.game === "charades" ? "pass" : undefined, !canPass(round));
        small(round.style === "open" ? "Finish game · 结束" : "End this turn · 结束本轮", round.game === "charades" ? "finishCharades" : "finishTranslation");
      } else if (round.stage === "judging") {
        big("Correct · 正确", "judgeWhispers", 1);
        small("Missed · 未猜中", "judgeWhispers", 0);
      } else say(`Passing along: ${nameOf(round.lineup?.[round.step])} · 传递中`);
      return out;
    }

    // Word games: battles, face-offs and call-outs
    if (round.kind === "table") {
      const fight = round.fight;
      if (fight) {
        const sideName = (side) => side.uid ? nameOf(side.uid) : teamName(side.team);
        if (fight.winner !== undefined) {
          say(`${sideName(fight.sides[fight.winner])} wins this one! +1 · 获胜`, "remote-note game-result");
          // The next face-off moves to each team's next player; change them on the main screen if you want someone else.
          const next = round.format === "duel" ? Object.fromEntries(fight.sides.map((side) => {
            const members = Object.keys(round.players).filter((uid) => round.players[uid].teamId === side.team);
            return [side.team, members[(members.indexOf(side.uid) + 1) % members.length]];
          })) : null;
          big(round.format === "duel" ? "Next face-off · 下一场单挑" : "Next battle · 下一场对决", "fightNext", next);
        } else {
          const side = fightSide(round);
          say(`Turn: ${sideName(side)} · 轮到`, "remote-note your-turn");
          if (fight.deadline) {
            const timer = node("strong", "", "game-timer");
            timer.dataset.deadline = fight.deadline;
            out.push(timer);
          }
          big("Good answer, next turn · 下一位", "fightGood", "");
          const outButton = big(`Out · ${sideName(side)} 出局`, "fightOut");
          outButton.classList.add("remote-out");
        }
      } else if (round.logAnswers) say("Players add answers on their phones. · 玩家在手机上提交答案。");
      if (round.used?.length) say(`Already said: ${round.used.slice(-6).join(" · ")}`, "muted");
      if (round.log?.length && !fight) small("Undo last answer · 撤销上一个", "usedUndo");
      for (const [team, info] of orderedTeams(room.scoreboard)) {
        const plus = button(`${info.name} +1`, () => update("tablePoint", { team, amount: 1 }));
        const minus = button("−1", () => update("tablePoint", { team, amount: -1 }));
        minus.className = "secondary";
        const line = node("div", undefined, "remote-row");
        line.append(plus, minus);
        out.push(line);
      }
      return out;
    }

    if (round.kind === "answers") {
      const total = Object.keys(round.players).length;
      if (round.stage === "answering") {
        say(`${Object.keys(round.answered ?? {}).length}/${total} answered · 已作答`);
        big("Reveal answers on the TV · 公布答案", "revealAnswers");
      } else {
        say("Tick the answers that score · 勾选得分答案");
        (round.groups ?? []).forEach((group, index) => {
          const control = button(`${round.scoring?.[index] ? "✓ " : ""}${group.text} (${group.uids.length})`, () => update("toggleGroup", index));
          control.className = round.scoring?.[index] ? "remote-big" : "secondary";
          out.push(control);
        });
        say("Pick the next question on the main host screen. · 下一题请在主屏幕选择。", "muted");
      }
      return out;
    }

    if (round.kind === "heads" && round.stage === "playing") {
      const current = round.order?.[round.turn ?? 0];
      say(`${nameOf(current)} is asking · 正在提问`);
      big(`${nameOf(current)} guessed it · 猜对了`, "headsSolved");
      small("Skip to the next player · 下一位", "headsNext");
      small("Reveal everyone and finish · 公布全部", "headsFinish");
      return out;
    }

    if (round.kind === "party") {
      const tally = Object.entries(round.tally ?? {}).map(([team, amount]) => `${teamName(team)} ${amount}`);
      if (tally.length) say(`Points this game · 本局得分: ${tally.join(", ")}`);
      if (round.game === "karaoke" && round.stage === "playing") {
        big("Their team guessed it · 猜对了 (+1)", "partyGuessed");
        small("Reveal the song · 公布歌名", "partyReveal");
      } else if (["crabs", "contact"].includes(round.game)) {
        for (const team of Object.keys(room.scoreboard.teams ?? {})) big(`${teamName(team)} +1`, "partyAward", { team, amount: 1 });
        if (round.game === "contact" && round.stage === "playing") small("Reveal the next letter · 揭示下一个字母", "contactLetter");
      }
      if (["revealed", "complete"].includes(round.stage) || ["crabs"].includes(round.game)) small("Next turn · 下一轮", "partyNext");
      if (!out.length) say("Score this step on the main host screen. · 请在主屏幕计分。", "muted");
      return out;
    }

    if (round.game === "codenames" && round.stage !== "complete") {
      say(`${teamName(round.teams[round.turn])}’s turn${round.clue ? ` · ${round.clue.text} ${round.clue.count}` : ""} · tap a word they pick · 代为点词`);
      out.push(wordGrid(round, null, (index) => update("codeWord", index), "en"));
      small("End this team’s turn · 结束回合", "skipCode");
      return out;
    }
    if (round.game === "imposter") {
      if (round.stage === "clues") big("Open the suspect vote · 开始投票", "openVote");
      if (round.stage === "voting") big("Close vote and reveal · 公布结果", "revealImposter");
      return out;
    }
    say("Use the main host screen for this game’s controls. · 请在主屏幕操作本游戏。", "muted");
    return out;
  }

  // Clocks that run out are handled by whichever host device notices first.
  let handled;
  const clock = setInterval(() => {
    const round = room?.scoreboard.round;
    const now = Date.now();
    const due = dueAction(round, now);
    if (!due || handled === due[1]) return;
    handled = due[1];
    changeRoom(code, (current) => controlGame(current, round.id, due[0], due[2], now)).catch(() => {});
  }, 400);

  return { stop() { stop?.(); clearInterval(clock); } };
}
