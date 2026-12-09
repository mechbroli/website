import { catalog, gameName, localText } from "../games/catalog.js";
import { addItems, select } from "../games/game-view.js";
import { node } from "../games/profile.js";
import { preferences, roleText, savedValue, storeValue, wording } from "./preferences.js";

const byId = (id) => document.getElementById(id);
const text = {
  appearance: ["Appearance", "外观"], ended: ["Session ended", "房间已结束"], "ended-help": ["The host closed this room.", "主持人已关闭此房间。"],
  "my-notes": ["My Notes", "我的笔记"], "online-menu": ["Online menu", "在线菜单"], briefing: ["Mystery briefing", "故事揭晓"],
  reveal: ["Reveal my role", "查看我的身份"], continue: ["Continue", "继续"], play: ["Play", "游戏"], rules: ["Rules", "规则"],
  evidence: ["Evidence", "线索"], profile: ["Profile", "个人设置"], waiting: ["Waiting for the host", "等待主持人"],
  "notes-help": ["Private to this device. Jot down suspicions, clues or anything you noticed.", "仅保存在此设备。记下你怀疑的人、线索或其他发现。"],
  "team-help": ["Your host decides the final teams.", "最终分队由主持人决定。"], nominate: ["Nominate your Codenames clue-giver", "提名代号游戏提示者"],
  "nominate-help": ["The host can use your team’s pick when setting up Codenames.", "主持人可以采用本队的提名。"],
  "room-code": ["Room code", "房间码"], nickname: ["Nickname", "昵称"], "preferred-team": ["Preferred team", "想加入的队伍"],
  emoji: ["Emoji", "表情"], "bubble-colour": ["Bubble colour", "名字颜色"], "upload-photo": ["Upload a photo", "上传照片"],
  "request-team": ["Request a team", "申请加入队伍"], name: ["Name", "名字"], team: ["Team", "队伍"], role: ["Role", "身份"],
  teammates: ["Teammates", "队友"], "join-room": ["Join room", "加入房间"], "save-profile": ["Save", "保存"],
  "edit-bubble": ["Edit your name and bubble", "修改昵称和头像"], "display-name": ["Display name", "显示的昵称"],
  "who-are-you": ["Who are you?", "你是谁？"], "use-emoji": ["Use emoji", "使用表情"],
  "local-games": ["Local games", "本地游戏"], "online-title": ["Play online", "在线游戏"],
  "host-card": ["Host", "主持"], "host-help": ["Create or resume a room, manage teams and keep score.", "创建或继续房间、管理队伍并记分。"],
  "join-card": ["Join", "加入"], "join-help": ["Enter the room code from your host.", "输入主持人提供的房间码。"],
  scores: ["Scores", "比分"], "language-colours": ["Language and colours", "语言与配色"], letters: ["Letters", "纸条"], "letter-to": ["To", "发给"], "letter-text": ["Your note", "纸条内容"],
  "letter-anonymous": ["Send anonymously", "匿名发送"], "letter-send": ["Pass the note", "传纸条"], "letters-received": ["Received", "收到的纸条"]
};

export const label = (en, zh) => wording(preferences.language, en, zh);
export function translatePage() {
  for (const element of document.querySelectorAll("[data-text]")) {
    const copy = text[element.dataset.text];
    if (copy) element.textContent = label(...copy);
  }
}

const roleSummary = {
  Imposter: ["Complete a secret task during each game and tap “Done” on your phone. Each success destroys a clue about you.", "每局完成一项秘密任务，然后在手机上点“完成”。每成功一次，就会销毁一条关于你的线索。"],
  Detective: ["You’ll privately learn the types of successful secret tasks. Collect evidence and vote at the end.", "你会私下得知成功的秘密任务类型。收集线索并在最后投票。"],
  Civilian: ["Play the games, look for clues, and rank your suspects when the final vote opens.", "参加游戏、寻找线索，最终投票时选出你的嫌疑人。"]
};

export function createExperience(rerender, onTab) {
  let tab = "play";
  let noteKey;
  let rulesKey;
  let rulesChoice;
  let current;
  let shownBriefing;
  const notes = byId("notes-panel");
  const noteEditor = byId("player-notes");
  const briefing = byId("briefing");
  const notice = byId("action-notice");

  function renderNotice(session) {
    const round = session?.scoreboard?.round;
    const card = session?.gameCard;
    const mystery = session?.scoreboard?.mystery;
    const hasPrompt = round && round.stage !== "complete" && card?.id === round.id && (card.prompt || card.key || card.localizedPrompt);
    const vote = mystery?.stage === "voting" && session?.mysteryCard && session.ballot?.id !== mystery.id;
    notice.hidden = tab === "play" || !(hasPrompt || vote);
    notice.textContent = vote ? label("Final vote is open · Go to Play", "最终投票已开始 · 前往游戏")
      : label("Your private card is ready · Go to Play", "私人卡片已就绪 · 前往游戏");
  }

  function setPage(page) {
    tab = page;
    document.body.dataset.tab = page;
    onTab?.(page);
    for (const view of document.querySelectorAll("[data-screen]")) view.hidden = view.dataset.screen !== tab;
    for (const control of document.querySelectorAll("[data-page]")) {
      if (control.dataset.page === tab) control.setAttribute("aria-current", "page");
      else control.removeAttribute("aria-current");
    }
    renderNotice(current);
  }
  notice.addEventListener("click", () => {
    setPage("play");
    document.querySelector('[data-page="play"]').focus();
  });

  for (const container of [document.querySelector(".player-nav"), document.querySelector(".room-header")]) {
    container.addEventListener("click", (event) => {
      const control = event.target.closest("[data-page]");
      if (control && !control.hidden) setPage(control.dataset.page);
    });
  }

  noteEditor.addEventListener("input", () => {
    if (!noteKey) return;
    const stored = storeValue(noteKey, noteEditor.value);
    byId("notes-status").textContent = stored
      ? label("Saved on this device", "已保存在此设备")
      : label("This browser couldn’t save your notes.", "此浏览器无法保存笔记。");
  });

  function showEnded(session) {
    showBriefing(false);
    byId("ended-room").hidden = false;
    byId("read-ended-notes").hidden = !noteKey;
    byId("read-ended-notes").addEventListener("click", () => {
      byId("ended-room").append(notes);
      notes.hidden = false;
      noteEditor.focus();
    }, { once: false });
    current = session;
  }

  function showBriefing(show) {
    briefing.hidden = !show;
    document.body.toggleAttribute("data-mystery-briefing", show);
  }

  byId("reveal-role").addEventListener("click", () => {
    if (!current?.mysteryCard) return;
    current.briefingRevealed = true;
    rerender(current);
    byId("briefing-role").focus();
  });
  byId("continue-briefing").addEventListener("click", () => {
    const mystery = current?.scoreboard.mystery;
    if (!mystery) return;
    current.briefingSeen = mystery.id;
    storeValue(noteKey + ":briefing", mystery.id);
    setPage("play");
    rerender(current);
    byId("joined-title").focus();
  });

  function renderIntro(session, mystery, identity) {
    const card = session.mysteryCard?.id === mystery?.id ? session.mysteryCard : null;
    const intro = Boolean(mystery && mystery.stage !== "revealed" &&
      Object.hasOwn(mystery.names, session.uid) && session.briefingSeen !== mystery.id);
    showBriefing(intro);
    if (!intro) return false;
    byId("briefing-title").textContent = session.scoreboard.title;
    byId("briefing-story").textContent = localText(mystery.story, preferences.language);
    const role = byId("briefing-role");
    const showRole = session.briefingRevealed && card;
    byId("reveal-role").hidden = Boolean(showRole);
    byId("reveal-role").disabled = !card;
    role.hidden = !showRole;
    role.tabIndex = -1;
    byId("continue-briefing").hidden = !showRole;
    if (showRole) {
      role.replaceChildren(node("h2", label(`Your role is ${roleText(card.role, preferences.language)}`, `你的身份是${roleText(card.role, preferences.language)}`)),
        node("p", label(...roleSummary[card.role])));
    }
    if (shownBriefing !== identity + mystery.id) {
      shownBriefing = identity + mystery.id;
      byId("briefing-title").focus();
    }
    return true;
  }

  function renderRules(scoreboard) {
    const mystery = scoreboard.mystery;
    const activeGame = scoreboard.round?.game;
    const available = [...new Set([...(activeGame ? [activeGame] : []), ...(mystery?.lineup ?? [])])].filter((id) => catalog[id]);
    if (!available.includes(rulesChoice)) rulesChoice = available[0];
    const key = JSON.stringify([preferences.language, available, rulesChoice, scoreboard.mode, mystery?.clues, mystery?.vote, activeGame, scoreboard.round?.mode]);
    if (key === rulesKey) return;
    rulesKey = key;
    const panel = byId("rules-panel");
    panel.replaceChildren(node("h2", label("Rules", "规则")));
    if (scoreboard.mode === "mystery" || mystery) {
      panel.append(node("h3", label("Mystery Night", "推理之夜")));
      addItems(panel, [
        label("Read the story and reveal your own role when the host starts the mystery. Keep it private.", "主持人开启推理后，阅读故事并查看自己的秘密身份。"),
        label("Imposters get a secret task each game and tap “Done” on their phone when they’ve pulled it off. Each finished task destroys a clue.", "内鬼每局有秘密任务，完成后在手机上点“完成”。每完成一个，就销毁一条线索。"),
        mystery?.clues === "sheet"
          ? label("After each game, clues about the imposters appear on the TV and in Evidence. They start vague and get sharper. Some only make sense once you translate them or say them aloud.", "每局结束后，关于内鬼的线索会出现在大屏和「线索」页。线索由模糊到明确，有的需要翻译或读出声才能看懂。")
          : label("After each game, the clues that survived appear on the TV and in Evidence.", "每局结束后，留下的线索会出现在大屏和「线索」页。"),
        label("If there’s a detective, they privately learn the type of each finished task.", "如果有侦探，侦探会私下得知每项完成任务的类型。"),
        mystery?.vote === "equal"
          ? label("At the end, secretly pick your suspects. Each pick gets one point.", "最后匿名选出嫌疑人，每人获得一分。")
          : label("At the end, secretly rank your suspects. The first pick is worth the most points.", "最后匿名排列嫌疑人，第一位得分最高。")
      ]);
    } else if (!activeGame) {
      panel.append(node("p", label("The host picks the next game. Its rules will appear here at the start of the round.", "主持人选择下一局。游戏规则会在开局时出现在这里。")));
    }
    if (!rulesChoice) return;
    const game = catalog[rulesChoice];
    const choices = select(available.map((id) => [id, gameName(id, preferences.language)]), rulesChoice);
    choices.setAttribute("aria-label", label("Game rules", "游戏规则"));
    choices.addEventListener("change", () => {
      rulesChoice = choices.value;
      renderRules(scoreboard);
      panel.querySelector("select").focus();
    });
    panel.append(node("h3", label("Game rules", "游戏规则")), choices,
      node("p", game.rules[preferences.language === "zh" ? 1 : 0]));
  }

  function render(session) {
    current = session;
    const { scoreboard, uid, code } = session;
    const identity = scoreboard.sessionId ?? code;
    const key = `game-night:notes:${identity}:${uid}`;
    if (noteKey !== key) {
      noteKey = key;
      noteEditor.value = savedValue(key) ?? "";
      byId("notes-status").textContent = "";
      session.briefingSeen = savedValue(key + ":briefing");
      shownBriefing = undefined;
      rulesChoice = undefined;
      setPage("play");
    }
    const mystery = scoreboard.mystery;
    const lobby = !mystery && !scoreboard.round;
    const waiting = lobby || (!scoreboard.round && !["voting", "revealed"].includes(mystery?.stage));
    byId("lobby-wait").hidden = !waiting;
    byId("joined-title").tabIndex = -1;
    byId("joined-phase").textContent = lobby ? label("Lobby", "大厅")
      : mystery?.stage === "briefing" ? label("Mystery briefing", "故事揭晓")
      : mystery?.stage === "revealed" ? label("Case closed", "案件已结") : label("Game underway", "游戏进行中");
    const players = Object.values(session.roster).filter(({ online }) => online).map(({ name }) => name);
    byId("lobby-players").textContent = lobby
      ? (players.length ? players.join(" · ") : label("Players will appear here as they join.", "玩家加入后会出现在这里。"))
      : label("The host is preparing the next game.", "主持人正在准备下一局。");
    byId("evidence-tab").hidden = !mystery;
    if (!mystery && tab === "evidence") setPage("play");
    renderRules(scoreboard);
    session.inBriefing = renderIntro(session, mystery, identity);
    renderNotice(session);
    return session.inBriefing;
  }

  return { render, showEnded, currentTab: () => tab };
}
