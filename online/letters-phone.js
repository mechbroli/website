// Phone side of secret letters: write a note to one player or everyone, and read the notes you've received.
import { sendLetter } from "../game-night-host/room.js";
import { letterRules, lettersUsed } from "../games/letters.js";
import { node } from "../games/profile.js";
import { label } from "./experience.js";
import { savedValue, storeValue } from "./preferences.js";

const byId = (id) => document.getElementById(id);

export function createLetters() {
  const form = byId("letter-form");
  const to = byId("letter-to");
  const text = byId("letter-text");
  const anonymous = byId("letter-anonymous");
  const statusLine = byId("letter-status");
  const inbox = byId("letters-inbox");
  const badge = byId("letters-badge");
  let current;
  let listKey;
  let optionsKey;
  let sending = false;
  let viewing = false;

  const readKey = (session) => `game-night:letters-read:${session.scoreboard?.sessionId ?? session.code}:${session.uid}`;
  const lastRead = (session) => Number(savedValue(readKey(session)) ?? 0);

  function markRead(session) {
    const newest = Math.max(0, ...Object.values(session.mail ?? {}).map((letter) => letter.at ?? 0));
    if (newest > lastRead(session)) storeValue(readKey(session), String(newest));
    renderBadge(session);
  }

  function renderBadge(session) {
    const read = lastRead(session);
    const unread = Object.values(session.mail ?? {}).filter((letter) => (letter.at ?? 0) > read).length;
    badge.hidden = unread === 0;
    badge.textContent = unread > 9 ? "9+" : String(unread);
    badge.setAttribute("aria-label", label(`${unread} unread`, `${unread} 张未读`));
  }

  function remaining(session, rules) {
    if (!rules.limit) return Infinity;
    return Math.max(0, rules.limit - lettersUsed(session.scoreboard, session.letterStatus));
  }

  function render(session) {
    current = session;
    const rules = letterRules(session.scoreboard);
    const left = remaining(session, rules);
    byId("letters-tab").hidden = !rules.enabled && !Object.keys(session.mail ?? {}).length;
    byId("letters-rules").textContent = !rules.enabled ? label("The host has switched letters off.", "主持人已关闭纸条功能。")
      : rules.limit ? (rules.per === "game"
        ? label(`${left} of ${rules.limit} letters left this game. They refill after each game.`, `本局还可以传 ${left}/${rules.limit} 张纸条，每局结束后补满。`)
        : label(`${left} of ${rules.limit} letters left tonight.`, `今晚还可以传 ${left}/${rules.limit} 张纸条。`))
      : label("Unlimited letters. Delivered while the host's page is open.", "纸条不限量。主持人页面打开时送达。");
    const people = Object.entries(session.roster ?? {}).filter(([uid, player]) => uid !== session.uid && player.online)
      .sort(([, a], [, b]) => a.name.localeCompare(b.name));
    const nextOptions = JSON.stringify([people.map(([uid, { name }]) => [uid, name]), session.scoreboard?.title, document.documentElement.lang]);
    if (nextOptions !== optionsKey) {
      optionsKey = nextOptions;
      const chosen = to.value;
      to.replaceChildren(...[["all", label("Everyone", "所有人")], ...people.map(([uid, { name }]) => [uid, name])].map(([value, name]) => {
        const option = node("option", name);
        option.value = value;
        return option;
      }));
      if ([...to.options].some((option) => option.value === chosen)) to.value = chosen;
    }
    byId("letter-anonymous-field").hidden = rules.anonymous !== "choice";
    if (rules.anonymous === "always") anonymous.checked = true;
    if (rules.anonymous === "never") anonymous.checked = false;
    byId("letter-send").disabled = sending || !rules.enabled || left === 0 || !people.length;
    if (session.letterStatus?.rejected?.id && session.letterStatus.rejected.id === session.lastLetter) {
      statusLine.textContent = session.letterStatus.rejected.reason;
    } else if (session.lastLetter && session.letterStatus?.delivered === session.lastLetter) {
      statusLine.textContent = label("Delivered.", "已送达。");
    }

    const letters = Object.entries(session.mail ?? {}).sort(([, a], [, b]) => (b.at ?? 0) - (a.at ?? 0));
    const read = lastRead(session);
    const key = JSON.stringify([letters, read, document.documentElement.lang]);
    if (key !== listKey) {
      listKey = key;
      inbox.replaceChildren(...(letters.length ? letters.map(([, letter]) => {
        const item = node("li", undefined, "letter");
        if ((letter.at ?? 0) > read) item.dataset.unread = "";
        const sender = letter.from ? label(`From ${letter.from}`, `来自 ${letter.from}`) : label("Anonymous", "匿名");
        const time = new Date(letter.at ?? Date.now()).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        item.append(node("p", `${sender}${letter.toAll ? label(" · to everyone", " · 发给所有人") : ""} · ${time}`, "letter-meta"), node("p", letter.text, "letter-text"));
        return item;
      }) : [node("li", label("No letters yet. Notes from other players will appear here.", "还没有纸条。其他玩家传来的纸条会出现在这里。"), "muted")]));
    }
    if (viewing) markRead(session);
    else renderBadge(session);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const session = current;
    const note = text.value.trim();
    if (!session || !note || sending) return;
    sending = true;
    statusLine.textContent = label("Passing your note…", "正在传纸条…");
    render(session);
    try {
      session.lastLetter = await sendLetter(session.code, { to: to.value, text: note, anonymous: anonymous.checked });
      text.value = "";
      statusLine.textContent = label("Sent. It arrives when the host's page picks it up.", "已发出，主持人页面处理后送达。");
    } catch {
      statusLine.textContent = label("Couldn't send your note. The host may have switched letters off.", "无法发送纸条，主持人可能已关闭此功能。");
    } finally {
      sending = false;
      render(session);
    }
  });

  return {
    render,
    viewing(open) {
      viewing = open;
      if (open && current) markRead(current);
    }
  };
}
