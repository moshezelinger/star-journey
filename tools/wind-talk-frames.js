"use strict";
// Star 1's talks (issue #156): Mario thinks aloud at the landing, at night, and finds the lantern;
// Luigi calls from the windmill and tells how he got stuck. Reads every line like a player (waits
// for Next), checks it, and writes one frame per line.
//   node tools/wind-talk-frames.js [label]   -> checks, tools/out/wind-talk-<label>-*.png and
//                                               docs/frames/wind-talk/<label>.jpg (contact sheet)
const fs = require("fs");
const path = require("path");
const H = require("./harness");

(async () => {
  const label = process.argv[2] || "now";
  const h = await H.open({ autoTalk: false, levelTalks: true });
  const { page } = h;
  const c = H.checker("star 1 talks");
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const frames = n => ev(n => new Promise(r => { let i = 0; const f = () => (++i >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n || 2);
  const files = [];

  const readScene = async (id, name) => {
    const lines = [];
    for (let n = 0; n < 14; n++) {
      const st = await ev(() => ({ id: Drama.id, line: Dialogue.debug.line }));
      if (st.id !== id || !st.line) break;
      for (let w = 0; w < 80; w++) {
        const s = await ev(() => { window.__dbg.step(10); return document.getElementById("storyNext").classList.contains("on"); });
        if (s) break;
      }
      await frames(4);
      const line = await ev(() => ({ ...Dialogue.debug.line, rect: Dialogue.debug.rect(), sky: { name: DayCycle.state.name, night: +DayCycle.state.night.toFixed(2) } }));
      files.push(await h.shot("wind-talk-" + label + "-" + name + "-" + n));
      lines.push({ who: line.who, text: line.text, onScreen: !!line.rect && line.rect.width > 20, sky: line.sky });
      await ev(() => Drama.advance());
      await ev(() => window.__dbg.step(2));
    }
    const after = await ev(() => ({ id: Drama.id, bubble: !!Dialogue.debug.line, state: window.__dbg.state }));
    return { lines, after };
  };

  // 1. the landing: a new journey starts at night, and the talk starts by itself
  let r = await ev(() => { DayCycle.apply(camera); return { name: DayCycle.state.name, night: DayCycle.state.night }; });
  c.ok("a new journey lands on star 1 at night", r.night > 0.8, r);
  await ev(() => { const d = window.__dbg; for (let i = 0; i < 120 && Drama.id !== "landing-talk"; i++) d.step(1); });
  r = await readScene("landing-talk", "landing");
  c.ok("the landing talk plays: Mario asks, guesses and finds the lantern (5 lines)", r.lines.length === 5 && r.lines.every(l => l.who === "hero" && l.onScreen) && r.lines.some(l => l.text.includes("ארוך, קצר, קצר")) && r.lines.some(l => l.text.includes("תחנת הרוח")), r.lines.map(l => l.text));
  c.ok("the landing talk is at night", r.lines.every(l => l.sky.night > 0.8), r.lines.map(l => l.sky.night));
  c.ok("after the landing talk play goes on, no bubble left", !r.after.id && !r.after.bubble && r.after.state === "PLAYING", r.after);
  r = await ev(() => { const d = window.__dbg; d.step(120); return Drama.id; });
  c.ok("the landing talk plays only once", r !== "landing-talk", r);

  // 2. the windmill: Luigi calls from the balcony
  await ev(() => { const d = window.__dbg; d.place(123, -3, 0.3); for (let i = 0; i < 120 && Drama.id !== "mill-talk"; i++) d.step(1); });
  r = await readScene("mill-talk", "mill");
  c.ok("the mill talk plays: Luigi tells how he got stuck (7 lines, both brothers)", r.lines.length === 7 && r.lines.some(l => l.who === "brother") && r.lines.some(l => l.who === "hero") && r.lines.every(l => l.onScreen), r.lines.map(l => l.who + ": " + l.text));
  c.ok("after the mill talk play goes on", !r.after.id && r.after.state === "PLAYING", r.after);
  c.ok("no page errors", h.errors.length === 0, h.errors);

  // contact sheet, in the same browser
  const out = path.join(H.ROOT, "docs/frames/wind-talk");
  fs.mkdirSync(out, { recursive: true });
  const p = await h.context.newPage();
  await p.setViewportSize({ width: 1600, height: 100 });
  const imgs = files.map(f => "data:image/png;base64," + fs.readFileSync(f).toString("base64"));
  await p.setContent('<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(4,400px)">' + imgs.map(s => '<img src="' + s + '" style="width:400px;display:block">').join("") + "</body>");
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(out, label + ".jpg"), fullPage: true, type: "jpeg", quality: 80 });
  await h.close();
  process.exit(c.report() ? 1 : 0);
})();
