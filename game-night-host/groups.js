// Saved groups: a guest list and a clue sheet for a regular crowd, kept in this browser
// (and in a .txt file the host can export and import). Nothing here is published with the website.

const storageKey = "game-night-host:groups";

// A guest-list key: the real name, lower-cased, safe to use as a Firebase key.
export function nameKey(name) {
  return String(name ?? "").trim().toLowerCase().replace(/[.#$\[\]\/\s]+/g, "-").slice(0, 24);
}

export function savedGroups() {
  try {
    const groups = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(groups) ? groups.filter((group) => group?.text) : [];
  } catch {
    return [];
  }
}

function store(groups) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(groups));
  } catch {
    throw new Error("This browser couldn’t save the group. Check that site storage is allowed.");
  }
}

// Save or replace a group by its title. Returns the parsed group.
export function saveGroup(text) {
  const group = parseGroup(text);
  if (!group.title) throw new Error("Start the sheet with a line like “Title: Bran Fam Game Night”.");
  if (!Object.keys(group.guests).length) throw new Error("Add a line like “Guests: Brandon, Kevin, May”.");
  const groups = savedGroups().filter((saved) => parseGroup(saved.text).title.toLowerCase() !== group.title.toLowerCase());
  store([...groups, { text }]);
  return group;
}

export function deleteGroup(title) {
  store(savedGroups().filter((saved) => parseGroup(saved.text).title.toLowerCase() !== title.toLowerCase()));
}

export function findGroup(title) {
  const wanted = title.trim().toLowerCase();
  const saved = savedGroups().find((group) => parseGroup(group.text).title.toLowerCase() === wanted);
  return saved ? parseGroup(saved.text) : null;
}

/*
  The clue sheet format:

  Title: Bran Fam Game Night
  Guests: Brandon, Kevin, May

  ## Brandon
  1. A clue that only narrows things down.
  4. A sharp clue. Lines that follow a clue
     belong to the same clue (good for poems).

  ## Brandon + Theresa
  2. A decoy clue that fits either of them.

  The number is the clue's stage: 1 vague, 2 decoy, 3 poem, 4 sharp. Lower stages are released first.
  Write "English || 中文" to give one clue in both languages. Lines starting with # are notes for you.
*/
export function parseGroup(text) {
  const guests = {};
  const clues = {};
  const warnings = [];
  let title = "";
  let names = null;
  let current = null;
  let count = 0;
  const addGuest = (name) => {
    const key = nameKey(name);
    if (key && !guests[key]) guests[key] = name.trim().slice(0, 24);
    return key;
  };
  const finish = () => {
    if (!current) return;
    const body = current.lines.join("\n").trim();
    if (body) {
      const [en, zh] = body.split("||").map((part) => part.trim());
      clues[`c${count++}`] = { names: current.names, level: current.level, text: zh ? { en, zh } : body };
    }
    current = null;
  };
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (/^##\s*/.test(line)) {
      finish();
      names = line.replace(/^##\s*/, "").split(/\s*(?:,|\+|&|\/|，|、)\s*/).filter(Boolean).map(addGuest);
      continue;
    }
    if (line.startsWith("#")) continue;
    const titled = /^title\s*[:：]\s*(.+)$/i.exec(line);
    if (titled && !names) { title = titled[1].trim().slice(0, 48); continue; }
    const listed = /^guests\s*[:：]\s*(.+)$/i.exec(line);
    if (listed && !names) { listed[1].split(/\s*(?:,|，|、)\s*/).filter(Boolean).forEach(addGuest); continue; }
    const clue = /^([1-4])[.)、]\s*(.*)$/.exec(line);
    if (clue) {
      finish();
      if (!names) { warnings.push(`A clue appears before any “## Name” heading: ${line.slice(0, 40)}`); continue; }
      current = { names, level: Number(clue[1]), lines: [clue[2]] };
      continue;
    }
    if (current && line) current.lines.push(line);
    else if (current && !line) finish();
  }
  finish();
  return { title, guests, clues, warnings };
}

// How many clues each guest has, for the host's summary.
export function clueCounts(group) {
  const counts = Object.fromEntries(Object.keys(group.guests).map((key) => [key, 0]));
  for (const clue of Object.values(group.clues)) for (const key of clue.names) counts[key] = (counts[key] ?? 0) + 1;
  return counts;
}
