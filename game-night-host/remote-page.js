// A device that isn't playing (a helper's phone or a tablet) opens a co-host link here and gets the host remote.
import { claimCohost, currentUid, readRoomDetail, roomCodePattern } from "./room.js";
import { createRemote } from "./remote.js";
import { showTimer } from "../games/game-view.js";

const params = new URLSearchParams(location.search);
const code = params.get("room")?.toUpperCase();
const invite = params.get("invite");
const message = document.getElementById("remote-message");
const panel = document.getElementById("remote");

function show(text, error = false) {
  message.textContent = text;
  message.toggleAttribute("data-error", error);
}

async function start() {
  if (!code || !roomCodePattern.test(code)) {
    show("Open the co-host link from the host screen. · 请打开主持人提供的协助链接。", true);
    return;
  }
  document.getElementById("remote-room").textContent = `Co-host remote · Room ${code} · 房间 ${code}`;
  const expired = () => show("This link has expired or was already used. Ask the host for a new co-host link. · 链接已失效，请向主持人索取新的链接。", true);
  try {
    const uid = await currentUid();
    // Claim a co-host spot with the one-time link, unless this device already has one.
    const already = await readRoomDetail(code, `cohosts/${uid}`).catch(() => null);
    if (!already) {
      if (!invite) { expired(); return; }
      await claimCohost(code, invite);
    }
  } catch {
    expired();
    return;
  }
  history.replaceState(null, "", `${location.pathname}?room=${code}`);
  show("");
  panel.hidden = false;
  createRemote(panel, code, { onEnded: () => { panel.hidden = true; show("The host ended this room. · 房间已结束。"); } });
}

setInterval(showTimer, 250);
start();
