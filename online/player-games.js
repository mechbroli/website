import { addItems, button, field, form, input, number, renderPublicGame, setProfiles,
  renderPublicMystery, select, wordGrid } from "../games/game-view.js";
import { node, playerBubble } from "../games/profile.js";
import { localText } from "../games/catalog.js";
import { canPass, openClueGiver } from "../games/online-games.js";
import { createSecretCard } from "./secret-card.js";
import { bilingual, preferences, roleText } from "./preferences.js";
import { label } from "./experience.js";
import { savePlayerData, serverNow } from "../game-night-host/room.js";
import { addPinyin } from "./pinyin.js";
import { ballotSize } from "../games/mystery.js";

const byId = (id) => document.getElementById(id);

export function createPlayerGames(reportError) {
  const publicGame = byId("public-game");
  const privateGame = byId("phone-controls");
  const secretCard = createSecretCard((kind) => {
    const round = previousSession?.scoreboard?.round;
    if (kind === "task") { if (previousSession && round) reportTask(previousSession, round); return; }
    if (previousSession && round) send(previousSession, round, { kind });
  });
  // Tapping the word on the card panel opens it full screen again.
  privateGame.addEventListener("click", (event) => {
    if (event.target.closest(".private-prompt")) secretCard.open();
  });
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
    const language = preferences.language;
    const faces = Object.entries(session.profiles ?? {}).map(([uid, face]) => [uid, face.emoji, face.colour, face.photo?.length]);
    const mysteryKey = JSON.stringify([mystery ?? null, language, faces]);
    if (mysteryKey !== mysteryDisplay) {
      mysteryDisplay = mysteryKey;
      setProfiles(session.profiles);
      renderPublicMystery(publicMystery, mystery, language);
    }
    const roundKey = JSON.stringify([round ?? null, session.gameCard, session.action, session.sending, language, faces, preferences.pinyin]);
    if (roundKey !== gameDisplay) {
      gameDisplay = roundKey;
      const ownAction = session.action?.id === round?.id && session.action?.tick === round?.tick;
      const guessing = round?.game === "codenames" && ["clue", "guessing"].includes(round.stage) &&
        round.players[session.uid]?.teamId === round.teams[round.turn] && session.uid !== round.leaders[round.turn] &&
        !ownAction && !session.sending;
      const privateBoard = round?.game === "codenames" && round.stage !== "complete" &&
        (session.gameCard?.id === round.id && session.gameCard.key || guessing);
      setProfiles(session.profiles);
      renderPublicGame(publicGame, session.scoreboard, !privateBoard, language);
      renderGameControls(session, round);
    }
    secretCard.update(session);
    const mysteryControlKey = JSON.stringify([mystery?.id, mystery?.stage, mystery?.vote, round?.id,
      session.mysteryCard, session.ballot, session.sendingBallot, session.taskReport, mystery?.names, language]);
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
    // Keep anything half-typed when someone else's move redraws this card.
    const draft = privateGame.querySelector("input:not([type=checkbox]), textarea");
    const draftKey = JSON.stringify([round?.id, round?.tick, round?.stage]);
    const kept = draft && privateGame.dataset.draftKey === draftKey ? { value: draft.value, focused: document.activeElement === draft } : null;
    privateGame.dataset.draftKey = draftKey;
    queueMicrotask(() => {
      const next = privateGame.querySelector("input:not([type=checkbox]), textarea");
      if (!kept || !next || next.value) return;
      next.value = kept.value;
      if (kept.focused) next.focus();
    });
    privateGame.replaceChildren();
    const logging = round?.kind === "table" && (round.logAnswers || round.fight) && round.stage !== "complete" && round.players?.[uid] && !round.intro;
    const buzzing = round?.style === "open" && ["charades", "translation"].includes(round.game) && ["acting", "playing"].includes(round.stage)
      && round.players?.[uid] && uid !== openClueGiver(round) && !round.intro;
    privateGame.hidden = !round?.stage || (!card && !logging && !buzzing);
    if (!round?.stage || (!card && !logging && !buzzing)) { document.body.classList.remove("has-buzzer"); return; }
    const lang = preferences.language;
    document.body.classList.toggle("has-buzzer", Boolean(buzzing));
    if (buzzing) {
      appendBuzzer(session, round);
      return;
    }
    if (!card) {
      appendAnswerLog(session, round);
      return;
    }
    privateGame.append(node("h2", roleText(card.role, lang), "game-result"));
    if (round.order?.length && !round.intro && round.stage !== "complete") {
      const turn = round.order.indexOf(uid) - (round.turn ?? 0);
      if (turn === 0) privateGame.append(node("p", label("It’s your turn!", "轮到你了！"), "your-turn"));
      else if (turn === 1) privateGame.append(node("p", label("You’re up next.", "下一个就是你。"), "muted"));
    }
    if (round.stage === "complete") return;
    if (card.prompt) {
      card.prompt.forEach((text) => {
        const prompt = node("p", text, "private-prompt");
        privateGame.append(prompt);
        addPinyin(prompt, text);
      });
    }
    if (card.localizedPrompt) privateGame.append(node("p", localText(card.localizedPrompt, lang), "private-prompt"));
    if (logging) appendAnswerLog(session, round);
    if (round.game === "translation") {
      privateGame.append(node("p", round.source === "zh"
        ? label("Give your clues in English. Keep the original phrase on your phone.", "请用英语给提示，原文仅在你的手机上显示。")
        : label("Give your clues in Chinese. Keep the original phrase on your phone.", "请用中文给提示，原文仅在你的手机上显示。")));
      return;
    }
    if (card.key) privateGame.append(wordGrid(round, card.key, null, lang));
    const locked = session.sending || (session.action?.id === round.id && session.action.tick === round.tick);
    const push = (action) => send(session, round, action);
    const waiting = (text) => privateGame.append(node("p", bilingual(text, lang), "muted"));
    const addText = (label, action, max, submitLabel = "Send · 提交") => {
      const entry = input("", max);
      privateGame.append(form(bilingual(submitLabel, lang), () => {
        if (entry.value.trim()) push({ kind: action, text: entry.value.trim() });
      }, field(bilingual(label, lang), entry)));
    };

    if (round.kind === "party") {
      const pair = (value) => Array.isArray(value) ? (lang === "zh" ? value[1] : value[0]) : value;
      const big = (text) => privateGame.append(node("p", text, "private-prompt"));
      const note = (text) => privateGame.append(node("p", text, "muted"));
      const bubbles = (uids, onPick) => {
        const list = node("div", undefined, "bubble-choices");
        for (const other of uids) {
          const choice = node("button");
          choice.type = "button";
          choice.className = "bubble-choice";
          choice.append(playerBubble(round.players[other]?.name ?? "Player", session.profiles?.[other]));
          choice.addEventListener("click", () => onPick(other));
          list.append(choice);
        }
        privateGame.append(list);
      };
      const revealed = round.stage === "revealed";
      switch (round.game) {
        case "karaoke":
          if (revealed) big(pair(round.revealed?.song));
          else if (card.song) { note(label("Hum, whistle or tap this. No words!", "哼唱、吹口哨或打拍子，不能唱歌词！")); big(pair(card.song)); }
          else note(label("Guess the song out loud!", "大声猜歌名！"));
          break;
        case "sketch":
          if (card.details) {
            note(label("Memorise these details. They disappear when you start describing.", "记住这些细节，开始描述后会消失。"));
            addItems(privateGame, Object.values(card.details).map(pair));
          } else if (card.role === "Witness" && round.stage === "describe") big(label("Describe what you saw from memory!", "凭记忆描述你看到的！"));
          else if (card.role === "Artist") big(label("Draw what the witness describes.", "画出目击者描述的样子。"));
          else note(label("Watch the witness and the artist.", "看看目击者和画手的表现。"));
          break;
        case "improv":
        case "pitch": {
          const prompt = round.game === "improv" ? round.card.letters.join(" · ")
            : `${pair(round.card.object)} → ${pair(round.card.buyer)}`;
          big(prompt);
          if (round.stage === "rating" && card.role === "Judge") {
            if (locked || round.rated?.[uid]) waiting(label("Score sent. Waiting for the others.", "已打分，等待其他人。"));
            else {
              note(label("How good was it? · 打几分？", "表演得怎么样？"));
              const stars = node("div", undefined, "rating-buttons");
              for (let count = 1; count <= 5; count++) stars.append(button("★".repeat(count), () => push({ kind: "rate", count })));
              privateGame.append(stars);
            }
          } else if (card.role === "Performer" && round.stage === "playing") note(label("You're up! Perform when the host says go.", "轮到你了！主持人说开始就表演。"));
          if (round.result) big(label(`Average ${round.result.average} / 5`, `平均 ${round.result.average} / 5 分`));
          break;
        }
        case "hotseat":
          big(pair(round.card.scene));
          for (const [team, traps] of Object.entries(round.card.traps ?? {})) {
            note(label(`${session.scoreboard.teams?.[team]?.name ?? "Team"} must avoid:`, `${session.scoreboard.teams?.[team]?.name ?? "队伍"} 不能：`));
            addItems(privateGame, traps.map(pair));
          }
          break;
        case "react":
          if (revealed) big(label(`${round.players[round.revealed.holder]?.name} had the odd one: ${pair(round.revealed.odd)}`, `${round.players[round.revealed.holder]?.name} 拿到了特殊的：${pair(round.revealed.odd)}`));
          else if (round.stage === "voting") {
            const voting = round.players[uid]?.teamId !== round.card.team;
            if (!voting) waiting(label("The other team is voting.", "另一队正在投票。"));
            else if (locked || round.voted?.[uid]) waiting(label("Vote sent.", "已投票。"));
            else {
              note(label("Who had the odd one?", "谁拿到了特殊的？"));
              bubbles(Object.keys(round.players).filter((other) => round.players[other].teamId === round.card.team), (target) => push({ kind: "suspect", target }));
            }
          } else if (round.players[uid]?.teamId === round.card.team) {
            note(pair(round.card.text));
            big(card.odd ? label(`You have the odd one: ${pair(card.item)}. Don't react!`, `你拿到的是特殊的：${pair(card.item)}。别露馅！`)
              : label(`You have: ${pair(card.item)}`, `你拿到的是：${pair(card.item)}`));
          } else note(label("Watch the other team closely. You'll vote on who had the odd one.", "仔细观察另一队，稍后投票。"));
          break;
        case "smuggle":
          if (revealed) big(label(`${round.players[round.revealed.bluffer]?.name} was bluffing (${pair(round.revealed.decoy)})`, `${round.players[round.revealed.bluffer]?.name} 在装（${pair(round.revealed.decoy)}）`));
          else if (card.role === "Volunteer") {
            big(label(`Target: ${pair(round.card.target)}`, `目标：${pair(round.card.target)}`));
            note(card.real ? label("You're feeling the real target. Describe it honestly.", "你摸到的是真目标，如实描述。")
              : label(`You're feeling the decoy (${pair(card.feeling)}). Bluff!`, `你摸到的是假的（${pair(card.feeling)}），假装是目标！`));
          } else if (round.stage === "voting") {
            const voting = !round.card.volunteers.includes(uid) && round.players[uid]?.teamId !== round.players[round.card.volunteers[0]]?.teamId;
            if (!voting) waiting(label("The other team is voting.", "另一队正在投票。"));
            else if (locked || round.voted?.[uid]) waiting(label("Vote sent.", "已投票。"));
            else {
              note(label("Who is bluffing?", "谁在装？"));
              bubbles(round.card.volunteers, (target) => push({ kind: "suspect", target }));
            }
          } else note(label(`Target: ${pair(round.card.target)}. Ask three questions, then vote on who's bluffing.`, `目标：${pair(round.card.target)}。问三个问题后投票谁在装。`));
          break;
        case "crabs":
          note(label("Your team's secret signal:", "你们队的暗号："));
          big(pair(card.signal));
          break;
        case "contact": {
          const shown = round.card.shown ?? [];
          big([...shown, ...Array(Math.max(0, round.card.letters - shown.length)).fill("_")].join(" "));
          if (revealed) big(pair(round.revealed?.word));
          else note(label("Give clues to words that start with these letters. Call “Contact, 1, 2, 3!”", "用以这些字母开头的词给提示，喊“Contact, 1, 2, 3!”"));
          break;
        }
      }
      return;
    }
    if (round.kind === "answers") {
      privateGame.append(node("p", localText(round.question, lang), "private-prompt"));
      if (round.choices?.length) addItems(privateGame, round.choices.map((choice, index) => `${"ABCD"[index]} · ${localText(choice, lang)}`));
      if (round.stage !== "answering") waiting(label("Answers are on the TV.", "答案已在大屏公布。"));
      else if (locked || round.answered?.[uid]) waiting(label("Answer locked in. Waiting for everyone else.", "答案已锁定，等待其他人。"));
      else {
        const prompt = round.game === "who" ? (uid === round.subject ? label("Your honest answer about yourself", "关于你自己的真实答案")
          : label(`Guess what ${round.players[round.subject]?.name ?? "the guest"} will say`, `猜猜 ${round.players[round.subject]?.name ?? "嘉宾"} 会怎么答`))
          : label("Your answer", "你的答案");
        const entry = input("", 80);
        privateGame.append(form(label("Lock in answer", "锁定答案"), () => {
          if (entry.value.trim()) push({ kind: "answer", text: entry.value.trim() });
        }, field(prompt, entry)));
      }
      return;
    }
    if (round.kind === "heads") {
      const mine = round.reveal?.[uid] ?? round.solved?.[uid];
      if (mine) privateGame.append(node("p", label(`You were ${mine[0]}`, `你是 ${mine[1]}`), "private-prompt"));
      else privateGame.append(node("p", label("Your own identity is hidden. Ask yes/no questions on your turn.", "你的身份对你保密，轮到你时只能问是非题。"), "muted"));
      const list = node("ul", undefined, "game-list identity-list");
      for (const [other, identity] of Object.entries(card.others ?? {})) {
        const item = node("li");
        item.append(node("strong", round.players[other]?.name ?? "Player"), node("span", ` · ${lang === "zh" ? identity[1] : identity[0]}${lang === "zh" ? "" : identity[1] && identity[1] !== identity[0] ? " / " + identity[1] : ""}`));
        if (round.solved?.[other]) item.dataset.done = "";
        list.append(item);
      }
      privateGame.append(node("p", label("Everyone else is…", "其他人的身份："), "muted"), list);
      return;
    }
    if (round.game === "imposter") {
      if (round.stage === "clues") {
        if (locked || round.clues?.[uid]) waiting("Clue submitted · 已提交线索");
        else addText("A short clue for your word · 一句简短线索", "clue", 80);
      } else if (locked) {
        waiting("Your vote is locked in. · 已锁定你的投票。");
      } else {
        const options = Object.entries(round.players).filter(([id]) => id !== uid).map(([id, { name }]) => [id, name]);
        const pick = select(options);
        privateGame.append(form(bilingual("Lock vote · 锁定投票", preferences.language), () => push({ kind: "suspect", target: pick.value }), field(bilingual("Your suspect · 嫌疑人", preferences.language), pick)));
      }
    }
    if (round.game === "codenames") {
      const leader = round.leaders[round.turn] === uid;
      const team = round.players[uid].teamId === round.teams[round.turn];
      if (leader && round.stage === "clue" && !locked) {
        const text = input("", 30);
        text.pattern = "\\S+";
        const count = number(1, 1, round.left[round.turn]);
        privateGame.append(form(bilingual("Give clue · 提交提示", preferences.language), () => push({ kind: "clue", text: text.value.trim(), count: count.valueAsNumber }),
          field(bilingual("One word · 一个词", preferences.language), text), field(bilingual("Number · 数字", preferences.language), count)));
      } else if (team && !leader && ["clue", "guessing"].includes(round.stage) && !locked) {
        if (round.stage === "clue") waiting("Listen for your clue-giver’s clue (said out loud or typed), then tap a word. · 听完提示后点一个词。");
        else waiting(round.guesses ? `Tap a word · ${round.guesses} guesses left · 还可猜 ${round.guesses} 次` : "Tap a word. Keep going until you miss or pass. · 点一个词，猜错或结束为止。");
        privateGame.append(wordGrid(round, null, (index) => push({ kind: "word", index }), lang),
          button(bilingual("Pass · 结束猜词", preferences.language), () => push({ kind: "pass" })));
      } else if (leader && round.stage === "clue") {
        waiting("Clue sent · 提示已提交");
      } else {
        const turnTeam = session.scoreboard.teams?.[round.teams[round.turn]]?.name ?? "";
        waiting(locked ? "Move sent · 行动已提交" : `${turnTeam}’s turn. Wait for yours. · 等待你的回合。`);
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
        const amountField = field(bilingual("Tokens to steal · 抢几枚", preferences.language), amount);
        amountField.hidden = true;
        choice.addEventListener("change", () => { amountField.hidden = !choice.value.startsWith("steal:"); });
        privateGame.append(form(bilingual("Lock choice · 锁定选择", preferences.language), () => {
          if (choice.value === "defend") push({ kind: "defend" });
          else if (choice.value.startsWith("steal:")) push({ kind: "steal", target: choice.value.slice(6), count: amount.valueAsNumber });
          else push({ kind: "pot", index: Number(choice.value.slice(3)) });
        }, field(bilingual("Team choice · 队伍选择", preferences.language), choice), amountField));
      }
    }
    if (round.game === "charades") {
      if (uid === round.actor && !locked) {
        const pass = button(bilingual("Pass · 跳过", preferences.language), () => push({ kind: "pass" }), !canPass(round));
        if (round.deadline) pass.dataset.actingDeadline = round.deadline;
        if (round.style === "open") {
          waiting("Act it out. The host taps whichever team shouts it first. · 开始表演，主持人会记下先猜中的队伍。");
          privateGame.append(pass);
        } else {
          const correct = button(bilingual("Correct · 答对", preferences.language), () => push({ kind: "correct" }));
          correct.dataset.actingDeadline = round.deadline;
          privateGame.append(correct, pass);
        }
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
        privateGame.append(button(bilingual("Passed it on · 已传给下一位", preferences.language), () => push({ kind: "pass" })));
      }
    }
  }

  // Table games where players score by logging what they said out loud: it joins "Already said" and their team gets a point.
  function appendAnswerLog(session, round) {
    if (round.fight) {
      appendFight(session, round);
      return;
    }
    const lang = preferences.language;
    const entry = input("", 60);
    const key = (text) => text.toLocaleLowerCase().normalize("NFKC").replace(/[\s\p{P}\p{S}]+/gu, "");
    const team = session.scoreboard.teams?.[round.players[session.uid]?.teamId]?.name;
    privateGame.append(node("h2", label("Said something good?", "说出好答案了吗？"), "game-result"),
      node("p", label(`Type what you said out loud. It goes on the TV and scores a point${team ? ` for ${team}` : ""}.`,
        `输入你刚才说出的答案。它会显示在大屏上，并为${team ?? "你的队伍"}加一分。`), "muted"),
      form(label("Add my answer", "提交答案"), () => {
        const text = entry.value.trim();
        if (!text) return;
        if ((round.usedKeys ?? []).includes(key(text))) {
          reportError(label("Someone already said that one.", "这个答案已经有人说过了。"));
          return;
        }
        send(session, round, { kind: "answer", text });
      }, field(label("What you said", "你说的答案"), entry)));
    if (round.used?.length) privateGame.append(node("p", label("Already said", "已说过"), "muted"), node("p", round.used.slice(-8).join(" · "), "used-recent"));
  }

  // The 抢答 buzzer for whoever-calls-first games. Firebase stamps the tap, so the first tap to arrive wins.
  function appendBuzzer(session, round) {
    const uid = session.uid;
    const name = (who) => round.players[who]?.name ?? "Player";
    const team = (id) => session.scoreboard.teams?.[id]?.name ?? "";
    privateGame.append(node("p", round.game === "charades" ? label(`${name(round.actor)} is acting`, `${name(round.actor)} 正在表演`)
      : label(`${name(round.lead)} is giving clues`, `${name(round.lead)} 正在出提示`), "muted"));
    if (round.buzz) {
      privateGame.append(node("h2", round.buzz.uid === uid ? label("You buzzed first! Say your answer.", "你抢到了！说出答案。")
        : label(`${name(round.buzz.uid)} (${team(round.buzz.team)}) buzzed first`, `${name(round.buzz.uid)}（${team(round.buzz.team)}）抢到了`),
      round.buzz.uid === uid ? "your-turn" : "game-result"));
      return;
    }
    if (round.lockedOut?.[uid]) {
      privateGame.append(node("p", label("Not quite. Sit this one out; you can buzz again on the next prompt.", "答错了，这题先休息，下一题可以再抢。"), "muted"));
      return;
    }
    const pending = session.action?.kind === "buzz" && session.action.id === round.id && session.action.tick === round.tick;
    const buzz = button(pending ? label("Buzzed…", "已抢答…") : "抢答", () => send(session, round, { kind: "buzz", at: serverNow() }), pending);
    buzz.className = "buzzer";
    privateGame.append(buzz, node("p", label("Know it? Tap to buzz in, then say your answer out loud.", "知道答案？先抢答，再大声说出来。"), "muted"));
  }

  // Team battle or face-off: whoever is on turn types their answer; a repeat knocks them out.
  function appendFight(session, round) {
    const fight = round.fight;
    const teamName = (team) => session.scoreboard.teams?.[team]?.name ?? label("Team", "队伍");
    const sideName = (side) => side.uid ? (round.players[side.uid]?.name ?? "Player") : teamName(side.team);
    const versus = fight.sides.map(sideName).join(label(" vs ", " 对 "));
    privateGame.append(node("p", round.format === "duel" ? label(`Face-off ${fight.number}: ${versus}`, `第 ${fight.number} 场单挑：${versus}`)
      : label(`Team battle ${fight.number}: ${versus}`, `第 ${fight.number} 场团队对决：${versus}`), "muted"));
    if (fight.winner !== undefined) {
      privateGame.append(node("h2", label(`${sideName(fight.sides[fight.winner])} wins this one!`, `${sideName(fight.sides[fight.winner])} 赢了这一场！`), "game-result"));
      return;
    }
    const side = fight.sides[fight.turn];
    const mine = side.uid ? side.uid === session.uid : round.players[session.uid]?.teamId === side.team;
    if (fight.repeat) privateGame.append(node("p", label(`“${fight.repeat}” was already said: out!`, `“${fight.repeat}” 已经说过了，出局！`), "muted"));
    if (fight.timeUp) privateGame.append(node("p", label("Time ran out: out!", "时间到，出局！"), "muted"));
    if (!mine) {
      privateGame.append(node("h2", label(`${sideName(side)}’s turn`, `轮到 ${sideName(side)}`), "game-result"));
      return;
    }
    const entry = input("", 60);
    privateGame.append(node("h2", label("Your turn!", "轮到你了！"), "your-turn"),
      node("p", label("Say it out loud, then type it here. Repeating an answer that’s already been said puts you out.", "大声说出答案，再在这里输入。重复已说过的答案会出局。"), "muted"),
      form(label("Send my answer", "提交答案"), () => {
        if (entry.value.trim()) send(session, round, { kind: "answer", text: entry.value.trim() });
      }, field(label("Your answer", "你的答案"), entry)));
    if (fight.deadline) {
      const timer = node("strong", "", "game-timer");
      timer.dataset.deadline = fight.deadline;
      privateGame.append(timer);
    }
    if (round.used?.length) privateGame.append(node("p", label("Already said", "已说过"), "muted"), node("p", round.used.slice(-8).join(" · "), "used-recent"));
  }

  // An imposter says they finished this game's secret task. The host page counts it when the game closes.
  async function reportTask(session, round) {
    if (session.reportingTask) return;
    session.reportingTask = true;
    try {
      await savePlayerData(session.code, "taskReports", round.id);
    } catch {
      reportError("Couldn’t report your task. Tell the host instead. · 无法报告，请直接告诉主持人。");
    } finally {
      session.reportingTask = false;
      if (previousSession === session) { mysteryControls = undefined; render(session); }
    }
  }

  async function castBallot(session, mystery, picks) {
    if (new Set(picks).size !== picks.length || picks.some((pick) => !pick)) {
      reportError("Choose different suspects. · 请选择不同的嫌疑人。");
      return;
    }
    session.sendingBallot = true;
    render(session);
    try {
      const [first, second, third] = picks;
      const ballot = { id: mystery.id, first };
      if (second) ballot.second = second;
      if (third) ballot.third = third;
      await savePlayerData(session.code, "ballots", ballot);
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
    const lang = preferences.language;
    const role = roleText(card.role, lang);
    // The role stays hidden until tapped, so nobody reads it over a shoulder. It closes again when a new game starts.
    const reveal = node("details", undefined, "role-reveal");
    const roundId = session.scoreboard.round?.id ?? "between";
    reveal.open = session.roleOpen === `${mystery.id}:${roundId}`;
    const summary = node("summary");
    const caption = () => { summary.textContent = reveal.open ? label("Hide my role", "隐藏身份") : label("Tap to see your mystery role", "点此查看你的推理身份"); };
    reveal.addEventListener("toggle", () => { session.roleOpen = reveal.open ? `${mystery.id}:${roundId}` : null; caption(); });
    caption();
    reveal.append(summary);
    reveal.append(node("h2", label(`Mystery role · ${role}`, `推理身份 · ${role}`)));
    if (card.mission?.roundId === session.scoreboard.round?.id && card.mission) {
      reveal.append(node("p", label("Your secret task", "你的秘密任务"), "muted"), node("p", localText(card.mission.text, lang), "private-prompt"));
      if (session.taskReport === card.mission.roundId) reveal.append(node("p", label("Reported done ✓", "已报告完成 ✓"), "your-turn"));
      else reveal.append(button(label("Done — I did my task", "完成了秘密任务"), () => reportTask(session, session.scoreboard.round)));
    }
    privateMystery.append(reveal);
    if (card.notes) {
      const details = node("details", undefined, "mystery-report");
      details.open = true;
      details.append(node("summary", label("Private detective notes", "侦探线索")));
      addItems(details, Object.values(card.notes).sort((a, b) => a.number - b.number).map(({ number: order, types }) => `${label(`Game ${order}`, `第 ${order} 局`)} · ${types.map((type) => roleText(type, lang)).join(", ")}`));
      reveal.append(details);
    }
    if (mystery.stage !== "voting") return;
    if (session.ballot?.id === mystery.id || session.sendingBallot) {
      privateMystery.append(node("p", session.sendingBallot ? "Submitting… · 提交中…" : "Your anonymous ballot is locked. · 已锁定匿名选票。"));
      return;
    }
    const choices = [["", label("Choose a suspect", "选择嫌疑人")], ...Object.entries(mystery.names).filter(([id]) => id !== session.uid)];
    const picks = [label("First", "第一"), label("Second", "第二"), label("Third", "第三")].slice(0, ballotSize(mystery)).map((rank, index) => {
      const choice = select(choices);
      choice.required = true;
      const weight = mystery.vote === "ranked" ? 3 - index : 1;
      return [field(`${rank} · ${label(`${weight} pt`, `${weight} 分`)}`, choice), choice];
    });
    privateMystery.append(form(bilingual("Lock anonymous ballot · 提交匿名投票", preferences.language), () => castBallot(session, mystery, picks.map(([, choice]) => choice.value)),
      ...picks.map(([label]) => label)));
  }

  return render;
}
