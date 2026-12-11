import { node } from "../games/profile.js";

export const palettes = {
  redgold: ["Red & Gold", "红金", "#a8131e", "#fbf3e2", "#e3b04b"],
  classic: ["Classic", "经典", "#f6efe5", "#fffaf3", "#8a233b"],
  midnight: ["Midnight", "午夜", "#11182a", "#19243a", "#9bc5ff"],
  jade: ["Jade Garden", "翡翠庭院", "#eaf4ec", "#fbfef8", "#276453"],
  sunset: ["Sunset", "晚霞", "#ffede1", "#fff9f3", "#9b452a"],
  brass: ["Brushed Brass", "拉丝黄铜", "#1e1c18", "#2b2822", "#d1b378"],
  gunmetal: ["Gunmetal", "枪灰", "#22262c", "#30363f", "#bcc7d1"],
  bronze: ["Antique Bronze", "古铜", "#251c18", "#362923", "#d99b77"],
  chrome: ["Satin Chrome", "缎面铬", "#e7eaee", "#f9fafc", "#43647f"],
  white: ["Matt White", "哑光白", "#f3f2ed", "#ffffff", "#675b4b"]
};

const key = "game-night:appearance";
const hex = /^#[0-9a-f]{6}$/i;
const defaults = { language: "en", palette: "redgold", custom: palettes.redgold.slice(2), pinyin: true };
const forgeFinishes = ["brass", "gunmetal", "bronze", "chrome", "white"];

export function savedValue(storageKey) {
  try { return localStorage.getItem(storageKey); } catch { return null; }
}

export function storeValue(storageKey, value) {
  try { localStorage.setItem(storageKey, value); return true; } catch { return false; }
}

function loadPreferences() {
  try {
    const saved = JSON.parse(savedValue(key));
    if (!saved) return { ...defaults };
    const custom = Array.isArray(saved.custom) && saved.custom.length === 3 && saved.custom.every((value) => hex.test(value));
    return {
      language: saved.language === "zh" ? "zh" : "en",
      palette: saved.palette === "custom" || Object.hasOwn(palettes, saved.palette) ? saved.palette : "redgold",
      custom: custom ? saved.custom : [...defaults.custom],
      pinyin: saved.pinyin !== false
    };
  } catch { return { ...defaults }; }
}

export const preferences = loadPreferences();
export const wording = (language, en, zh) => language === "zh" ? zh : en;

const names = {
  Imposter: "内鬼", Detective: "侦探", Civilian: "平民", "Clue-giver": "提示者", Guesser: "猜词者",
  Spectator: "观众", Actor: "表演者", Performer: "表演者", "Team captain": "队长", Teammate: "队友",
  "Waiting guesser": "候场猜词者", "Final guesser": "最后一位猜题者", "Relay player": "接力玩家",
  Speech: "说话", Movement: "动作", Interaction: "互动", Guest: "嘉宾", Player: "玩家", Witness: "目击者", Artist: "画手", Judge: "评委", Volunteer: "志愿者", Questioner: "提问者"
};
export const roleText = (name, language) => language === "zh" ? names[name] ?? name : name;

export function bilingual(text, language) {
  const [en, zh, tail] = text.split(" · ");
  return zh && tail === undefined && /[\p{Script=Han}]/u.test(zh) ? wording(language, en, zh) : text;
}

function luminance(colour) {
  const [r, g, b] = colour.slice(1).match(/../g).map((pair) => {
    const channel = parseInt(pair, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  });
  return r * .2126 + g * .7152 + b * .0722;
}

function contrast(a, b) {
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}

export function readableOn(colour) {
  const level = luminance(colour);
  return contrast(level, 0) >= contrast(level, 1) ? "#000000" : "#ffffff";
}

function applyPalette() {
  const [surface, panel, accent] = preferences.palette === "custom" ? preferences.custom : palettes[preferences.palette].slice(2);
  const panelInk = readableOn(panel);
  const accentText = contrast(luminance(accent), luminance(panel)) >= 4.5 ? accent : panelInk;
  const introAccent = contrast(luminance(accent), luminance("#3b0a0e")) >= 4.5 ? accent : "#e3b04b";
  for (const [property, value] of Object.entries({
    "--theme-bg": surface, "--theme-bg-ink": readableOn(surface), "--theme-card": panel,
    "--theme-ink": panelInk, "--theme-accent": accent, "--theme-accent-ink": readableOn(accent),
    "--theme-link": accentText, "--briefing-accent": introAccent
  })) document.body.style.setProperty(property, value);
  document.body.dataset.appearance = "";
  document.body.dataset.palette = preferences.palette;
  document.documentElement.lang = preferences.language === "zh" ? "zh-Hans" : "en";
}

export function appearanceControls(onChange) {
  const containers = [...document.querySelectorAll("[data-appearance-settings]")];

  function renderControls() {
    for (const container of containers) {
      const lang = preferences.language;
      const label = (en, zh) => wording(lang, en, zh);
      const language = node("select");
      for (const [value, title] of [["en", "English"], ["zh", "简体中文"]]) {
        const option = node("option", title);
        option.value = value;
        language.append(option);
      }
      language.value = lang;
      language.addEventListener("change", () => {
        preferences.language = language.value;
        save();
        container.querySelector("select").focus();
      });
      const preset = node("fieldset", undefined, "palette-picker");
      preset.append(node("legend", label("Colour scheme", "配色")));
      const swatch = (id, title, colours) => {
        const option = node("label", undefined, "palette-swatch");
        const input = node("input");
        input.type = "radio";
        input.name = `palette-${containers.indexOf(container)}`;
        input.value = id;
        input.checked = preferences.palette === id;
        input.addEventListener("change", () => {
          preferences.palette = id;
          save();
          container.querySelector(`input[value="${id}"]`)?.focus();
        });
        const preview = node("span", undefined, "palette-preview");
        preview.setAttribute("aria-hidden", "true");
        preview.style.setProperty("--swatch-bg", colours[0]);
        preview.style.setProperty("--swatch-card", colours[1]);
        preview.style.setProperty("--swatch-accent", colours[2]);
        if (id === "custom") option.dataset.custom = "";
        option.append(input, preview, node("span", title, "palette-name"));
        return option;
      };
      const group = (title, ids) => {
        const list = node("div", undefined, "palette-grid");
        for (const id of ids) list.append(swatch(id, label(...palettes[id].slice(0, 2)), palettes[id].slice(2)));
        if (title) preset.append(node("p", title, "palette-group"));
        preset.append(list);
      };
      group("", Object.keys(palettes).filter((id) => !forgeFinishes.includes(id)));
      group("Forge Hardware Finishes", forgeFinishes);
      const customGrid = node("div", undefined, "palette-grid");
      customGrid.append(swatch("custom", label("Custom colours", "自定义颜色"), preferences.custom));
      preset.append(customGrid);
      const pair = (title, control) => {
        const row = node("label", title);
        control.setAttribute("aria-label", title);
        row.append(control);
        return row;
      };
      const choices = node("div", undefined, "appearance-choices");
      choices.append(pair(label("Language", "语言"), language));
      const pinyin = node("input");
      pinyin.type = "checkbox";
      pinyin.checked = preferences.pinyin !== false;
      pinyin.addEventListener("change", () => {
        preferences.pinyin = pinyin.checked;
        save();
      });
      choices.append(pair(label("Show pinyin under Chinese prompts", "中文题目下显示拼音"), pinyin));
      const colourFields = node("div", undefined, "custom-colours");
      colourFields.hidden = preferences.palette !== "custom";
      [[label("Background", "背景"), 0], [label("Cards", "卡片"), 1], [label("Accent", "强调色"), 2]].forEach(([title, index]) => {
        const colour = node("input");
        colour.type = "color";
        colour.value = preferences.custom[index];
        colour.addEventListener("input", () => {
          preferences.custom[index] = colour.value;
          applyPalette();
          for (const preview of document.querySelectorAll(".palette-swatch[data-custom] .palette-preview")) {
            preview.style.setProperty(["--swatch-bg", "--swatch-card", "--swatch-accent"][index], colour.value);
          }
        });
        colour.addEventListener("change", () => {
          preferences.custom[index] = colour.value;
          storeValue(key, JSON.stringify(preferences));
          for (const target of containers) {
            const matching = target.querySelectorAll('input[type="color"]')[index];
            if (matching !== colour) matching.value = colour.value;
          }
        });
        colourFields.append(pair(title, colour));
      });
      container.replaceChildren(choices, preset, colourFields);
    }
  }

  function save() {
    storeValue(key, JSON.stringify(preferences));
    applyPalette();
    renderControls();
    onChange();
  }

  applyPalette();
  renderControls();
}
