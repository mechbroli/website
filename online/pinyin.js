// Pinyin under Chinese prompts, so players who read characters slowly can still give clues.
// The pinyin library is only downloaded the first time a Chinese prompt appears.
import { node } from "../games/profile.js";
import { preferences } from "./preferences.js";

const source = "https://cdn.jsdelivr.net/npm/pinyin-pro@3.29.5/+esm";
let library;

function load() {
  library ??= import(source).catch(() => null);
  return library;
}

export function hasChinese(text) {
  return /\p{Script=Han}/u.test(text ?? "");
}

// Add a pinyin line after `element` once it's ready. Nothing happens if the player turned pinyin off or it can't load.
export function addPinyin(element, text) {
  if (preferences.pinyin === false || !hasChinese(text)) return;
  const line = node("p", "", "pinyin");
  line.lang = "zh-Latn-pinyin";
  element.after(line);
  load().then((module) => {
    if (!module?.pinyin) { line.remove(); return; }
    line.textContent = module.pinyin(text, { nonZh: "consecutive" });
  });
}
