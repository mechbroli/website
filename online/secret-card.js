// A full-screen card for whatever is secret on this phone right now: a word, song, role, item or task.
// It opens by itself when a new secret arrives. "Hide" covers it; tapping the cover peeks again.
import { localText } from "../games/catalog.js";
import { canPass } from "../games/online-games.js";
import { node } from "../games/profile.js";
import { addPinyin, hasChinese } from "./pinyin.js";
import { label } from "./experience.js";
import { preferences, roleText } from "./preferences.js";

const pair = (value, lang) => Array.isArray(value) ? (lang === "zh" ? value[1] ?? value[0] : value[0]) : localText(value, lang) || String(value ?? "");

// Describe the current secret as { key, role, main, lines, note, actions } or null.
export function describeSecret(session) {
  const lang = preferences.language;
  const round = session.scoreboard?.round;
  if (!round || round.stage === "complete") return null;
  const card = session.gameCard?.id === round.id ? session.gameCard : null;
  const uid = session.uid;
  const base = { role: card ? roleText(card.role, lang) : "", lines: [], actions: [] };
  let secret = null;

  if (round.game === "imposter") {
    const own = session.card?.roundId === round.id ? session.card : null;
    if (own) {
      const imposter = own.role === "imposter";
      secret = { ...base, role: imposter ? label("Imposter", "内鬼") : label("Civilian", "平民"),
        main: own.word ?? label("You don't know the word", "你不知道秘密词"),
        note: imposter ? label("Blend in and work out the real word.", "别露馅，猜出真正的词。") : label("Give clues without saying it.", "给提示，但别说出来。") };
    }
  } else if (card?.prompt?.length) {
    secret = { ...base, main: card.prompt[0], lines: card.prompt.slice(1) };
    if (round.game === "translation") {
      secret.note = round.source === "zh" ? label("Clue it in English.", "用英语给提示。") : label("Clue it in Chinese.", "用中文给提示。");
      if (uid === round.lead) secret.actions.push({ kind: "pass", text: passLabel(round), disabled: !canPass(round) });
    }
    if (round.game === "charades" && uid === round.actor) {
      if (round.style !== "open") secret.actions.push({ kind: "correct", text: label("Got it right", "猜对了") });
      secret.actions.push({ kind: "pass", text: passLabel(round), disabled: !canPass(round) });
      if (round.style === "open") secret.note = label("Act it out. Whoever shouts it first scores for their team.", "开始表演，先猜中的队伍得分。");
    }
  } else if (card?.localizedPrompt) {
    secret = { ...base, main: localText(card.localizedPrompt, lang) };
  } else if (round.kind === "party" && card) {
    if (card.song) {
      secret = { ...base, main: pair(card.song, lang), note: label("Hum, whistle or tap it. No words!", "哼唱或打拍子，不能唱歌词！") };
      if (round.stage === "playing") secret.actions.push({ kind: "pass", text: passLabel(round), disabled: !canPass(round) });
    }
    if (card.details) secret = { ...base, main: label("Memorise these", "记住这些细节"), lines: Object.values(card.details).map((detail) => pair(detail, lang)) };
    if (card.item && round.players[uid]?.teamId === round.card?.team && round.stage === "turns") {
      secret = { ...base, main: pair(card.item, lang), note: card.odd ? label("You have the odd one. Don't react!", "你拿到的是特殊的，别露馅！") : label("You have the normal one.", "你拿到的是普通的。") };
    }
    if (card.feeling && round.stage !== "revealed") {
      secret = { ...base, main: pair(round.card.target, lang), note: card.real ? label("You're feeling the real one. Describe it honestly.", "你摸到的是真的，如实描述。")
        : label(`You're feeling the decoy (${pair(card.feeling, lang)}). Bluff!`, `你摸到的是假的（${pair(card.feeling, lang)}），假装是目标！`) };
    }
    if (card.signal) secret = { ...base, main: pair(card.signal, lang), note: label("Your team's secret signal", "你们队的暗号") };
  }
  // Mystery Night secret tasks never pop up: a card appearing only on imposters' phones would give them away.
  // They're inside the tap-to-reveal role panel on the Play tab instead.
  if (!secret) return null;
  secret.key = JSON.stringify([round.id, secret.role, secret.main, secret.lines, secret.actions.map((action) => action.kind === "task" ? "task" : [action.text, action.disabled]), secret.kind === "task" ? null : secret.note]);
  return secret;
}

function passLabel(round) {
  const limit = Number.isInteger(round.passLimit) ? round.passLimit : 2;
  if (limit < 0) return label("Pass", "跳过");
  const left = Math.max(0, limit - (round.passed ?? 0));
  return label(`Pass (${left} left)`, `跳过（剩 ${left} 次）`);
}

export function createSecretCard(act) {
  const overlay = node("div", undefined, "secret-overlay");
  overlay.hidden = true;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "secret-role");
  const role = node("p", "", "secret-role");
  role.id = "secret-role";
  const face = node("div", undefined, "secret-face");
  const cover = node("button", "", "secret-cover");
  cover.type = "button";
  const actions = node("div", undefined, "secret-actions");
  overlay.append(role, face, cover, actions);
  document.body.append(overlay);
  const hint = node("p", "", "secret-hint");
  overlay.append(hint);
  // Pinned above the tab bar on every tab while this phone has a secret, so a closed card is one tap away.
  const reopen = node("button", "", "secret-reopen");
  reopen.type = "button";
  reopen.hidden = true;
  document.body.append(reopen);
  const showReopen = (visible) => {
    reopen.hidden = !visible;
    document.body.classList.toggle("has-secret", visible);
  };
  let current = null;
  let dismissed = null;
  let covered = false;

  const close = () => {
    dismissed = current?.key ?? null;
    overlay.hidden = true;
    document.body.classList.remove("secret-open");
    showReopen(Boolean(current));
    reopen.focus?.();
  };
  const setCovered = (value) => {
    covered = value;
    face.hidden = covered;
    cover.hidden = !covered;
    cover.textContent = label("Tap to peek", "点击查看");
  };
  cover.addEventListener("click", () => setCovered(false));
  overlay.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
  reopen.addEventListener("click", () => {
    dismissed = null;
    if (current) show(current, true);
  });

  function show(secret, focus) {
    role.textContent = secret.role;
    const main = node("p", secret.main, "secret-main");
    face.replaceChildren(main);
    addPinyin(main, secret.main);
    if (secret.lines?.length) {
      const list = node("ul", undefined, "secret-lines");
      secret.lines.forEach((line) => {
        const item = node("li", line);
        list.append(item);
        if (hasChinese(line) && !hasChinese(secret.main)) {
          const holder = node("span");
          item.append(holder);
          addPinyin(holder, line);
        }
      });
      face.append(list);
    }
    if (secret.note) face.append(node("p", secret.note, "secret-note"));
    actions.replaceChildren();
    for (const action of secret.actions) {
      const control = node("button", action.text);
      control.type = "button";
      control.disabled = Boolean(action.disabled);
      control.addEventListener("click", () => act(action.kind));
      actions.append(control);
    }
    const hide = node("button", label("Hide", "遮住"), "secondary");
    hide.type = "button";
    hide.addEventListener("click", () => setCovered(true));
    const done = node("button", label("Close", "关闭"), "secondary");
    done.type = "button";
    done.addEventListener("click", close);
    actions.append(hide, done);
    setCovered(false);
    const opening = overlay.hidden;
    overlay.hidden = false;
    document.body.classList.add("secret-open");
    showReopen(false);
    hint.textContent = label("Closed cards come back from the gold button at the bottom.", "关闭后，点底部的金色按钮可以再次打开。");
    if (focus || opening) done.focus();
  }

  return {
    reopen,
    open() {
      dismissed = null;
      if (current) show(current, true);
    },
    update(session) {
      const secret = describeSecret(session);
      const changed = secret?.key !== current?.key;
      current = secret;
      reopen.textContent = label("🀄 Show my card", "🀄 查看我的卡片");
      if (!secret) {
        overlay.hidden = true;
        document.body.classList.remove("secret-open");
        showReopen(false);
        return;
      }
      if (secret.key === dismissed) { showReopen(true); return; }
      if (changed || !overlay.hidden) show(secret, false);
    }
  };
}
