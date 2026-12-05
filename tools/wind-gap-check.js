"use strict";
// Statistical tuning check for the Wind Gardens bridge (issue #1, "the puzzle is too easy").
// Measures, instead of guessing, three things the bridge's numbers in js/tuning.js depend on:
//   1. how far a double jump actually reaches, straight and diagonal, at a range of second-jump
//      timings -- this is what js/wind-gardens.js's three gap widths (TUNE.bridge.gap1/2/3) are
//      sized against;
//   2. each gap's calm-window crossing (TUNE.wind.gustOn/gustPeriod open a window to jump in):
//      success rate over several tries, each a fresh real-time wait for the window, since the
//      wind's own clock runs on the wall clock (see route-check.js's note on ctx.t);
//   3. whether the gust, at its tuned strength (TUNE.wind.gustBoost), can beat a jump aimed and
//      steered at the target the whole way, when it blows the wrong way for that gap -- the
//      claim the "wait for the calm window" puzzle rests on.
// This does not gate commits (it takes a couple of minutes and samples real time); run it by
// hand after retuning gap1/2/3 or gustBoost, and keep the printed numbers next to the change in
// the issue. For the fast pass/fail regression, see route-check.js.
const H = require("./harness");

(async () => {
  const h = await H.open();
  const { page } = h;
  const ev = (fn, arg) => page.evaluate(fn, arg);

  async function waitFor(s, cond, maxMs) {
    const start = Date.now();
    while (Date.now() - start < (maxMs || 12000)) {
      const g = await ev((s) => { window.__dbg.step(1); return window.__dbg.WindGardens.debug.gustAt(s); }, s);
      if (cond(g)) return g;
      await page.waitForTimeout(150);
    }
    return null;
  }
  async function waitOpposing(s, maxMs) {
    const start = Date.now();
    while (Date.now() - start < (maxMs || 20000)) {
      const d = await ev((s) => {
        window.__dbg.step(1);
        const wg = window.__dbg.WindGardens.debug;
        return { g: wg.gustAt(s), sign: wg.gustSign };
      }, s);
      if (d.g > 2 && d.sign < 0) return d.g;
      await page.waitForTimeout(150);
    }
    return null;
  }

  // ---------- 1. double-jump reach vs. second-jump timing, no wind ----------
  // Approach-then-jump, matching how the bridge is actually crossed: run from rest for 10 units,
  // jump at the line, trigger the second jump tJump seconds later, measure where it lands.
  async function reach(tJump, diagonal) {
    return ev(([tJump, diagonal]) => {
      const d = window.__dbg;
      d.WindGardens.reset();
      d.place(0, 0, 0.8, false); d.step(30);
      d.keys.KeyW = true; if (diagonal) d.keys.KeyD = true;
      let jumped = false, second = false, t = 0, landed = null;
      for (let i = 0; i < 60 * 4; i++) {
        const c0 = d.WindGardens.debug.coordsOf(d.P.pos);
        if (!jumped && c0.s >= 10) { d.jump(); jumped = true; }
        if (jumped) t += 1 / 60;
        if (jumped && !second && t > tJump) { d.jump(); second = true; }
        d.step(1);
        if (jumped && t > 0.2 && d.P.grounded) { const c1 = d.WindGardens.debug.coordsOf(d.P.pos); landed = { s: c1.s, l: c1.l }; break; }
      }
      d.keys.KeyW = false; d.keys.KeyD = false;
      return landed && Math.hypot(landed.s - 10, landed.l);
    }, [tJump, diagonal]);
  }
  console.log("\n== 1. double-jump reach (no wind) ==");
  for (const tJump of [0.2, 0.3, 0.35, 0.4, 0.42, 0.45, 0.5, 0.6, 0.7]) {
    const straight = await reach(tJump, false), diag = await reach(tJump, true);
    console.log(`tJump ${tJump.toFixed(2)}s  straight ${straight.toFixed(2)}  diagonal ${diag.toFixed(2)}`);
  }

  // ---------- 2. each gap's calm-window crossing, several tries ----------
  async function crossAtCalm(gapIndex, tJumpThresh) {
    const L = await ev(() => window.__dbg.WindGardens.debug.layout);
    const from = L.planks[gapIndex], gap = L.gaps[gapIndex], toPlank = L.planks[gapIndex + 1];
    const startS = Math.max(from.s0 + 0.3, gap.s0 - 3);
    await ev(([s, l]) => { const d = window.__dbg; d.WindGardens.reset(); d.place(s, l, 0.8, false); d.step(40); }, [startS, from.l]);
    const mid = (gap.s0 + gap.s1) / 2;
    const g = await waitFor(mid, g => g <= 0.05, 12000);
    if (g === null) return { timedOut: true };
    return ev(([gi, tJumpThresh]) => {
      const d = window.__dbg, wg = d.WindGardens.debug, L = wg.layout;
      const gap = L.gaps[gi], toPlank = L.planks[gi + 1], edge = gap.s0;
      d.keys.KeyW = true;
      let jumped = false, second = false, tJump = 0, fell = false, landed = null;
      for (let i = 0; i < 300; i++) {
        const c0 = wg.coordsOf(d.P.pos);
        const dl = toPlank.l - c0.l;
        d.keys.KeyD = dl > 0.15; d.keys.KeyA = dl < -0.15;
        const past = c0.s >= edge - 0.25;
        if (!jumped && past) { d.jump(); jumped = true; tJump = 0; }
        if (jumped) tJump += 1 / 60;
        if (jumped && !second && tJump > tJumpThresh) { d.jump(); second = true; }
        d.step(1);
        const c1 = wg.coordsOf(d.P.pos);
        const h = d.P.pos.distanceTo(d.active.center) - d.active.radius;
        if (h < -5) { fell = true; break; }
        if (jumped && tJump > 0.2 && d.P.grounded) { landed = { s: c1.s, l: c1.l, h }; break; }
      }
      d.keys.KeyW = false; d.keys.KeyA = false; d.keys.KeyD = false;
      const onPlank = landed && landed.s >= toPlank.s0 && landed.s <= toPlank.s1 && Math.abs(landed.l - toPlank.l) <= L.bridgeHalf + 0.1;
      return { fell, landed, onPlank: !!onPlank };
    }, [gapIndex, tJumpThresh]);
  }
  console.log("\n== 2. calm-window crossing, 5 tries per gap ==");
  const TJUMP = [0.4, 0.45, 0.5];   // matches route-check.js's continuous crossing
  for (let gi = 0; gi < 3; gi++) {
    let ok = 0, n = 5;
    for (let i = 0; i < n; i++) {
      const r = await crossAtCalm(gi, TJUMP[gi]);
      if (r.onPlank) ok++;
      console.log(`  gap ${gi + 1} try ${i + 1}: ${JSON.stringify(r)}`);
    }
    console.log(`gap ${gi + 1}: ${ok}/${n} landed on the far plank`);
  }

  // ---------- 3. does the gust, at its tuned strength, beat a steered jump into the wrong wind? ----------
  async function jumpIntoOpposingGust() {
    const L = await ev(() => window.__dbg.WindGardens.debug.layout);
    const gap = L.gaps[0], from = L.planks[0], mid = (gap.s0 + gap.s1) / 2;
    await ev(([s, l]) => { const d = window.__dbg; d.WindGardens.reset(); d.place(s, l, 0.8, false); d.step(40); }, [from.s1 - 3, from.l]);
    const g = await waitOpposing(mid, 20000);
    if (g === null) return { timedOut: true };
    return ev(() => {
      const d = window.__dbg, wg = d.WindGardens.debug, L = wg.layout;
      const gap = L.gaps[0], toPlank = L.planks[1], edge = gap.s0;
      d.keys.KeyW = true;
      let jumped = false, second = false, tJump = 0, fell = false, landed = null;
      for (let i = 0; i < 300; i++) {
        const c0 = wg.coordsOf(d.P.pos);
        const dl = toPlank.l - c0.l;
        d.keys.KeyD = dl > 0.15; d.keys.KeyA = dl < -0.15;
        const past = c0.s >= edge - 0.25;
        if (!jumped && past) { d.jump(); jumped = true; tJump = 0; }
        if (jumped) tJump += 1 / 60;
        if (jumped && !second && tJump > 0.4) { d.jump(); second = true; }
        d.step(1);
        const c1 = wg.coordsOf(d.P.pos);
        const h = d.P.pos.distanceTo(d.active.center) - d.active.radius;
        if (h < -5) { fell = true; break; }
        if (jumped && tJump > 0.2 && d.P.grounded) { landed = { s: c1.s, l: c1.l, h }; break; }
      }
      d.keys.KeyW = false; d.keys.KeyA = false; d.keys.KeyD = false;
      return { fell, landed };
    });
  }
  console.log("\n== 3. a steered jump straight into the opposing gust, at the tuned gustBoost, 5 tries ==");
  const boost = await ev(() => TUNE.wind.gustBoost);
  console.log(`gustBoost = ${boost}`);
  let misses = 0;
  for (let i = 0; i < 5; i++) {
    const r = await jumpIntoOpposingGust();
    const missed = r.timedOut || r.fell || !r.landed || Math.abs(r.landed.l - 3.2) > 2.9;
    if (missed) misses++;
    console.log(`  try ${i + 1}: ${JSON.stringify(r)}  ${missed ? "MISSED" : "landed on the plank"}`);
  }
  console.log(`opposing gust beat the jump ${misses}/5 times`);

  await h.close();
})();
