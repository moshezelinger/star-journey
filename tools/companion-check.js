"use strict";
// The friends help the hero think (issue #154, js/companion-hints.js). At four puzzles:
//   - a player who stands there gets nothing before TUNE.companion.nudge, then the friend's bubble,
//     a plainer one, and only at the end the full instruction in the hint box;
//   - a failed try moves one step on, but never sooner than TUNE.companion.gap after the last one;
//   - leaving the area stops the clock and lets the bubble go;
//   - a player who solves it before the first step hears the friend's praise and no hint.
// Drives the game through window.__dbg.step, so it checks logic and timing, not feel.
//   node tools/companion-check.js            -> checks only
//   node tools/companion-check.js --shots    -> also writes tools/out/companion-*.png
const H = require("./harness");

(async () => {
  const shots = process.argv.includes("--shots");
  const h = await H.open();
  const { page } = h;
  const c = H.checker("companion hints");
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = async (name) => { if (!shots) return; await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await h.shot("companion-" + name); };

  // shared helpers inside the page
  await ev(() => {
    const d = window.__dbg;
    window.__ch = {
      // seconds of game time, in steps of 1/30 s
      wait(sec) { d.step(Math.round(sec * 30), 1 / 30); },
      st: id => CompanionHints.debug.state(id),
      line: () => Dialogue.debug.line,
      hintBox: () => document.getElementById("hint").classList.contains("show") ? document.getElementById("hintText").textContent : "",
      onScreen() { const r = Dialogue.debug.rect(); return !!r && r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; },
      clear() { document.getElementById("hintOk").click(); Dialogue.clear(); },
      T: TUNE.companion
    };
  });
  const T = await ev(() => __ch.T);

  // ---------------- star 2: the junction, Luigi at the switch ----------------
  let r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug, ch = window.__ch;
    d.goTo(1); d.step(20);
    d.BasaltMines.reset(); d.P.hasPower = true; d.health = 3; d.setInvuln(0);
    bm.luigiReady(); bm.setSwitch(false); ch.clear();
    d.place(109, 1, 9.05); d.step(5);
    ch.wait(ch.T.nudge - 1);
    const before = { step: ch.st("junction").step, line: ch.line() };
    ch.wait(1.5);
    const one = { step: ch.st("junction").step, line: ch.line(), box: ch.hintBox(), on: ch.onScreen() };
    return { before, one };
  });
  c.ok("junction: nothing before the thinking time", r.before.step === 0 && !(r.before.line && r.before.line.who === "brother"), r.before);
  c.ok("junction: then Luigi asks, in his own bubble, without the answer", r.one.step === 1 && r.one.line && r.one.line.who === "brother" && /\?/.test(r.one.line.text) && !/לכוון את המסילה ישר/.test(r.one.box), r.one);
  c.ok("junction: his bubble is on screen", r.one.on, r.one);
  await shot("junction");

  r = await ev(() => {
    const d = window.__dbg, ch = window.__ch;
    const clock = ch.st("junction").clock;
    d.setInvuln(99);                                          // the monkeys' stones do not matter here
    d.place(97, 0, 9.05); ch.wait(12);                        // back down the mine track
    const away = { clock: ch.st("junction").clock, step: ch.st("junction").step, line: ch.line() };
    d.place(109, 1, 9.05); d.step(5);
    ch.wait(ch.T.point - clock + 0.5);
    const two = { step: ch.st("junction").step, line: ch.line(), box: ch.hintBox() };
    ch.wait(ch.T.tell - ch.T.point);
    const three = { step: ch.st("junction").step, box: ch.hintBox() };
    return { clock, away, two, three };
  });
  c.ok("junction: away from it the clock waits and the bubble goes", Math.abs(r.away.clock - r.clock) < 0.01 && r.away.step === 1 && !r.away.line, r.away);
  c.ok("junction: back there, Luigi says it more plainly", r.two.step === 2 && r.two.line && r.two.line.who === "brother" && /ידית/.test(r.two.line.text) && !/לכוון את המסילה ישר/.test(r.two.box), r.two);
  c.ok("junction: the full instruction comes last, in the hint box", r.three.step === 3 && /לכוון את המסילה ישר/.test(r.three.box) && /אגרוף עוצמה/.test(r.three.box), r.three);

  // a player who works it out alone: switch straight, block broken, the cart reaches DK
  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug, ch = window.__ch;
    d.BasaltMines.reset(); d.P.hasPower = true; d.health = 3; d.setInvuln(0);
    bm.luigiReady(); bm.setSwitch(true); ch.clear();
    d.place(109.9, 0, 9.05, true); d.step(10);
    for (let i = 0; i < 60 * 30 && Drama.locked; i++) d.step(1);   // the junction talk (issue #155) turns him to Luigi
    d.place(109.9, 0, 9.05, true); d.step(10); d.powerPunch(); d.step(24);
    d.place(104, 7, 9.05); d.step(1);
    let praise = null;
    for (let i = 0; i < 60 * 15 && !ch.st("junction").solved; i++) d.step(1);
    const l = ch.line(); if (l) praise = l;
    return { st: ch.st("junction"), praise, box: ch.hintBox() };
  });
  c.ok("junction: solving it alone brings Luigi's praise and no hint", r.st.solved && r.st.praised && r.st.step === 0 && r.praise && r.praise.who === "brother" && !/לכוון את המסילה ישר/.test(r.box), r);

  // the cart in the wrong tunnel: Luigi reacts at once, the next step waits for the gap
  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug, ch = window.__ch;
    for (let i = 0; i < 60 * 30 && Drama.locked; i++) d.step(1);
    d.BasaltMines.reset(); d.P.hasPower = true; d.health = 3; d.setInvuln(0);
    bm.luigiReady(); bm.setSwitch(false); ch.clear();
    d.place(109.9, 0, 9.05, true); d.step(10);
    for (let i = 0; i < 60 * 30 && Drama.locked; i++) d.step(1);   // the junction talk (issue #155) turns him to Luigi
    d.place(109.9, 0, 9.05, true); d.step(10); d.powerPunch(); d.step(24);
    d.place(104, 7, 9.05); d.step(1);
    for (let i = 0; i < 60 * 9 && bm.cart.state !== "crashed"; i++) d.step(1);
    const st = ch.st("junction");
    return { step: st.step, misses: st.misses, clock: st.clock, line: ch.line() };
  });
  c.ok("junction: the crash moves Luigi to his first line before the thinking time", r.misses === 1 && r.step === 1 && r.clock < T.nudge && r.line && r.line.who === "brother", r);

  // ---------------- star 3: the paint pool (Yoshi) and the huts (Toad) ----------------
  r = await ev(() => {
    const d = window.__dbg, sw = d.InkSwamp.debug, ch = window.__ch;
    d.goTo(2); d.step(1);
    for (let i = 0; i < 660 && Drama.id === "swamp-curse"; i++) d.step(1);
    Drama.dismiss && Drama.dismiss();
    sw.mount(); ch.clear();
    const pace = 0.6;
    d.place(24, 0, 0.2); d.step(5);
    ch.wait(ch.T.nudge * pace - 1);
    const before = ch.st("pool").step;
    ch.wait(1.5);
    const one = { step: ch.st("pool").step, line: ch.line() };
    ch.wait(ch.T.point * pace - ch.T.nudge * pace);
    const two = { step: ch.st("pool").step, box: ch.hintBox() };
    return { before, one, two };
  });
  c.ok("pool: Yoshi waits, then shows the flutter in his bubble", r.before === 0 && r.one.step === 1 && r.one.line && r.one.line.who === "dino", r);
  c.ok("pool: then the controls in the hint box", r.two.step === 2 && /מרחף/.test(r.two.box), r.two);
  await shot("pool");

  r = await ev(() => {
    const d = window.__dbg, sw = d.InkSwamp.debug, L = sw.layout, ch = window.__ch;
    ch.clear();
    d.place(90, 0, 0.2); d.step(10);
    const entry = ch.hintBox();
    const tongueAt = (l) => { d.place(92.6, l, 0.2); d.step(5); const a = sw.worldPos(92.6, l, 0.2), b = sw.worldPos(L.leverS, l, 0.2); d.P.face.copy(b.sub(a)).normalize(); d.punch(); d.step(30); };
    ch.wait(3);
    tongueAt(L.huts[0].l);
    const one = { step: ch.st("huts").step, line: ch.line(), box: ch.hintBox(), on: ch.onScreen() };
    const fake2 = L.huts.findIndex((x, i) => i !== L.realHut && i !== 0);
    tongueAt(L.huts[fake2].l);
    const soon = { step: ch.st("huts").step, misses: ch.st("huts").misses };
    ch.wait(ch.T.gap);
    const two = { step: ch.st("huts").step, line: ch.line(), box: ch.hintBox() };
    return { entry, one, soon, two };
  });
  c.ok("huts: on arrival the question, not the answer", /איזו מהן אמיתית/.test(r.entry) && !/משתקף|השתקפ/.test(r.entry), r.entry);
  c.ok("huts: a wrong hut brings Toad's call from the real one, without the answer", r.one.step === 1 && r.one.line && r.one.line.who === "toad" && !/משתקף/.test(r.one.line.text), r.one);
  c.ok("huts: a second wrong hut right after waits for the gap", r.soon.step === 1 && r.soon.misses === 2, r.soon);
  c.ok("huts: after the gap Toad points at the water", r.two.step === 2 && r.two.line && r.two.line.who === "toad" && /משתקף/.test(r.two.line.text), r.two);
  await shot("huts");

  r = await ev(() => {
    const d = window.__dbg, sw = d.InkSwamp.debug, L = sw.layout, ch = window.__ch;
    const l = L.huts[L.realHut].l;
    d.place(92.6, l, 0.2); d.step(5); const a = sw.worldPos(92.6, l, 0.2), b = sw.worldPos(L.leverS, l, 0.2); d.P.face.copy(b.sub(a)).normalize(); d.punch(); d.step(30);
    ch.wait(3);
    const line = ch.line();
    return { st: ch.st("huts"), line };
  });
  c.ok("huts: the real hut solves it and Toad's hint bubble goes", r.st.solved && !(r.line && /משתקף/.test(r.line.text)), r);

  // ---------------- star 4: the painted bridges, Luigi on the rim ----------------
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, L = f.layout, ch = window.__ch;
    window.goToStar(3); d.step(30);
    d.health = 3; d.setInvuln(0); ch.clear();
    d.place(18.5, 0, 0.5); d.step(10);
    const entry = ch.hintBox();
    ch.wait(ch.T.nudge - 1);
    const before = ch.st("bridges").step;
    ch.wait(1.5);
    const one = { step: ch.st("bridges").step, line: ch.line(), on: ch.onScreen() };
    return { entry, before, one };
  });
  c.ok("bridges: on arrival the question, not the answer", /איזה\?/.test(r.entry) && !/הסתכלו על הלבה/.test(r.entry), r.entry);
  c.ok("bridges: Luigi waits, then asks how he found the real hut on star 3", r.before === 0 && r.one.step === 1 && r.one.line && r.one.line.who === "brother" && /בקתות/.test(r.one.line.text), r.one);
  c.ok("bridges: his bubble is on screen", r.one.on, r.one);
  await shot("bridges");

  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, L = f.layout, ch = window.__ch;
    ch.wait(ch.T.gap);
    const fakeI = L.bridges.findIndex((b, i) => i !== L.realBridge);
    d.place(23, L.bridges[fakeI].l, 0.6); d.step(30);
    for (let i = 0; i < 60 * 3 && !HeroReaction.kind; i++) d.step(1);                    // he sinks into the lava
    for (let i = 0; i < 60 * 15 && (HeroReaction.kind || Drama.locked); i++) d.step(1);   // the burn, then back on the rim
    const two = { step: ch.st("bridges").step, misses: ch.st("bridges").misses, line: ch.line() };
    d.place(16.5, 0, 0.5); d.step(5);                         // on the shore: the melted bridge has not grown back yet
    ch.wait(ch.T.tell);
    const three = { step: ch.st("bridges").step, box: ch.hintBox() };
    return { two, three };
  });
  c.ok("bridges: a melted bridge brings Luigi's second line", r.two.misses === 1 && r.two.step === 2 && r.two.line && /השתקף/.test(r.two.line.text), r.two);
  c.ok("bridges: the full instruction comes last", r.three.step === 3 && /הסתכלו על הלבה/.test(r.three.box), r.three);

  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, L = f.layout, ch = window.__ch;
    window.goToStar(3); d.step(30);
    d.health = 3; d.setInvuln(0); ch.clear();
    d.place(18.5, 0, 0.5); d.step(10);
    const rb = L.bridges[L.realBridge];
    d.place(17, rb.l, 0.5); d.keys.KeyW = true;
    for (let i = 0; i < 60 * 6 && !ch.st("bridges").solved; i++) d.step(1);
    d.keys.KeyW = false;
    return { st: ch.st("bridges"), line: ch.line() };
  });
  c.ok("bridges: crossing on the real one at once brings Luigi's praise", r.st.solved && r.st.praised && r.st.step === 0 && r.line && r.line.who === "brother", r);

  c.ok("no page errors", h.errors.length === 0, h.errors);
  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})();
