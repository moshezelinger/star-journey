"use strict";
// Every speech bubble line (issue #148) on a computer screen and on a phone: the opening and the
// homecoming (js/story.js LINES), the talking scenes of star 4 (talk() in js/furnace-moon.js) and
// the bubbles said over the play (ctx.say in the levels). Each line is typed in full over the hero
// and its bubble must stay inside the screen; no line is longer than 42 letters.
//   node tools/dialogue-frames.js [label]   -> checks, and tools/out/dialogue-<label>-*.png of the longest line
const fs = require("fs");
const path = require("path");
const H = require("./harness");

const MAX = 42;
const read = f => fs.readFileSync(path.join(H.ROOT, f), "utf8");
function levelLines() {
  const out = [];
  for (const m of read("js/furnace-moon.js").matchAll(/\{ who: "(\w+)",(?: voice: true,)? text: "([^"]+)"/g)) out.push([m[1], m[2], "star 4"]);
  // the talks of star 1 (issue #156): { who, gestures and shot..., text }
  for (const m of read("js/wind-gardens.js").matchAll(/\{ who: "(\w+)",[^{}]*?text: "([^"]+)"/g)) out.push([m[1], m[2], "star 1"]);
  for (const f of ["js/wind-gardens.js", "js/basalt-mines.js", "js/ink-swamp.js", "js/furnace-moon.js"])
    for (const m of read(f).matchAll(/ctx\.say\("(\w+)", "([^"]+)"/g)) out.push([m[1], m[2], f]);
  return out;
}

(async () => {
  const label = process.argv[2] || "now";
  const c = H.checker("dialogue frames");
  for (const vp of [{ name: "desktop", width: 1280, height: 720 }, { name: "phone", width: 390, height: 844 }]) {
    const h = await H.open({ viewport: { width: vp.width, height: vp.height } });
    const { page } = h;
    const story = await page.evaluate(() => { const L = window.__dbg.Story.debug.LINES; return [].concat(...Object.keys(L).map(k => L[k].map(([, who, text]) => [who, text, k]))); });
    const lines = story.concat(levelLines());
    const bad = [], long = [];
    let longest = null;
    for (const [who, text, where] of lines) {
      if ([...text].length > MAX) long.push({ who, text, where });
      const r = await page.evaluate(([who, text]) => {
        const d = window.__dbg;
        d.Dialogue.debug.say(who, text, player, { keep: true });
        d.Dialogue.finish();
        for (let i = 0; i < 3; i++) d.step(1);
        const b = d.Dialogue.debug.rect();
        return b && { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), W: innerWidth, H: innerHeight };
      }, [who, text]);
      const inside = r && r.x >= 0 && r.y >= 0 && r.x + r.w <= r.W && r.y + r.h <= r.H;
      if (!inside) bad.push({ who, text, where, r });
      if (r && (!longest || r.w * r.h > longest.r.w * longest.r.h)) longest = { who, text, r };
    }
    c.ok(vp.name + ": every bubble (" + lines.length + " lines) stays inside the screen", bad.length === 0, bad.length ? bad : { biggest: longest });
    c.ok(vp.name + ": no line is longer than " + MAX + " letters", long.length === 0, long);
    if (longest) {
      await page.evaluate(([who, text]) => { const d = window.__dbg; d.Dialogue.debug.say(who, text, player, { keep: true }); d.Dialogue.finish(); for (let i = 0; i < 3; i++) d.step(1); }, [longest.who, longest.text]);
      await h.shot("dialogue-" + label + "-" + vp.name);
    }
    c.ok(vp.name + ": no page errors", h.errors.length === 0, h.errors);
    await h.close();
  }
  process.exit(c.report() ? 1 : 0);
})();
