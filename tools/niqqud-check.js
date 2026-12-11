// The voices read the lines with niqqud (js/speech-he.js). Checks, with no browser:
//  1. every line a voice says (the story's LINES in js/story.js and the `text:` of the talks in
//     the levels) has its vocalized entry;
//  2. every entry still matches a line in the game (no stale entry after a line is rewritten);
//  3. every entry is vocalized and keeps the line's punctuation, so the pauses fall in the same places.
// Run: node tools/niqqud-check.js
"use strict";
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const S = require(path.join(root, "js/speech-he.js"));
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const files = ["js/story.js", "js/wind-gardens.js", "js/basalt-mines.js", "js/ink-swamp.js", "js/furnace-moon.js"];
// toasts and hints break a line with \n and quote it with ״: compare without them
const src = files.map(read).join("\n").replace(/\\n/g, " ").replace(/״/g, "");
const hebrew = s => /[א-ת]/.test(s);
let fail = 0;
const bad = (m) => { fail++; console.log("FAIL " + m); };

// 1. the spoken lines
const spoken = new Set();
const story = read("js/story.js");
for (const m of story.matchAll(/\[\s*[\d.]+\s*,\s*"(\w+)"\s*,\s*"((?:[^"\\]|\\.)*)"\s*\]/g)) if (m[1] !== "narrator") spoken.add(m[2]);
for (const f of files.slice(1)) {
  const t = read(f);
  // a talk line: { who: ..., text: "..." } or text: cond ? "..." : "..."
  for (const m of t.matchAll(/who:\s*"\w+"[^\n]*?text:\s*([^\n]*)/g)) {
    for (const q of m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)) if (hebrew(q[1])) { spoken.add(q[1]); break; }
  }
  // a talk line whose text is chosen on the spot: text: cond\n ? "..."\n : "..."
  for (const m of t.matchAll(/text:\s*[^"\n]*\n\s*\?\s*"((?:[^"\\]|\\.)*)"\s*\n\s*:\s*"((?:[^"\\]|\\.)*)"/g)) { spoken.add(m[1]); spoken.add(m[2]); }
}
let missing = 0;
for (const line of spoken) if (!S.NIQQUD[line]) { missing++; bad("no niqqud for a spoken line: " + line); }
console.log((spoken.size - missing) + "/" + spoken.size + " spoken lines have niqqud");

// 2. no stale entries
for (const k of Object.keys(S.NIQQUD)) if (!src.includes(k)) bad("entry matches no line in the game: " + k);

// 3. vocalized, same punctuation
const punct = s => s.replace(/[^.,!?:…]/g, "");
for (const [k, v] of Object.entries(S.NIQQUD)) {
  if (!/[ְ-ּ]/.test(v) && hebrew(v.replace(/ו+י+|גוואה|אממ/g, ""))) bad("not vocalized: " + v);
  if (punct(k) !== punct(v)) bad("punctuation differs: " + k + " | " + v);
}
console.log(Object.keys(S.NIQQUD).length + " entries");
console.log(fail ? "niqqud-check: " + fail + " failed" : "niqqud-check: all passed");
process.exit(fail ? 1 : 0);
