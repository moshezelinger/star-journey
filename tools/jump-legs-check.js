// The hero's legs in a jump (issue #133): run, jump, double jump, land, run on. Measured from the
// posed skeleton in the hero's own frame. In the air the run cycle must stop (the gap between the
// shoes, front to back, does not keep flipping), the lead knee tucks on the way up and the lead
// leg changes on the second jump; take-off and landing move the shoes without a jump between
// frames; and the run cycle comes back after landing.
const assert = require("node:assert/strict");
const H = require("./harness");

(async () => {
  const h = await H.open({ play: false, query: "?q=low&fx=-drama", viewport: { width: 360, height: 360 } });
  try {
    await h.page.evaluate(() => { goToStar(0); __dbg.pause = true; });
    await h.page.waitForFunction(() => __dbg.ready);
    const r = await h.page.evaluate(() => {
      const d = __dbg, out = [];
      d.place(10, 0, .3);
      d.step(30);
      d.keys.KeyW = true;
      const sample = (tag) => { d.step(1); const L = d.legs; out.push(Object.assign({ tag }, L)); };
      for (let i = 0; i < 40; i++) sample("run");
      d.jump();
      for (let i = 0; i < 16; i++) sample("air1");
      d.jump();
      let n = 0;
      while (n++ < 150) { sample("air2"); if (out[out.length - 1].grounded) break; }
      for (let i = 0; i < 50; i++) sample("after");
      d.keys.KeyW = false;
      return out;
    });
    const gap = s => s.fl[2] - s.fr[2];                    // + when the left shoe is in front
    const flips = list => list.slice(1).filter((s, i) => Math.sign(gap(s)) !== Math.sign(gap(list[i])) && Math.abs(gap(s) - gap(list[i])) > 1e-4).length;
    const air = r.filter(s => !s.grounded && s.tag !== "run");
    const first = r.filter(s => s.tag === "air1"), second = r.filter(s => s.tag === "air2" && !s.grounded);
    const run = r.filter(s => s.tag === "run").slice(10), after = r.filter(s => s.tag === "after").slice(20);
    const jumpStep = (a, b) => Math.max(Math.hypot(...a.fl.map((v, i) => v - b.fl[i])), Math.hypot(...a.fr.map((v, i) => v - b.fr[i])));
    let worst = 0, worstAt = "";
    for (let i = 1; i < r.length; i++) { const j = jumpStep(r[i], r[i - 1]); if (j > worst) { worst = j; worstAt = r[i].tag + "@" + i; } }
    const runWorst = Math.max(...run.slice(1).map((s, i) => jumpStep(s, run[i])));
    const rising = second.filter(s => s.vUp > 3), falling = air.filter(s => s.vUp < -3);
    const leadBend = list => Math.max(...list.map(s => Math.max(s.bendL, s.bendR)));
    const res = {
      airFrames: air.length, airFlips: flips(air), runFlips: flips(run), afterFlips: flips(after),
      firstLead: first.slice(6).reduce((a, s) => a + s.bendL - s.bendR, 0) / (first.length - 6),
      secondLead: rising.slice(4).reduce((a, s) => a + s.bendL - s.bendR, 0) / Math.max(1, rising.length - 4),
      risingBend: leadBend(first.slice(4)), fallingBend: falling.length ? falling.reduce((a, s) => a + Math.max(s.bendL, s.bendR), 0) / falling.length : 0,
      worstStep: worst, worstAt, runWorstStep: runWorst
    };
    console.table(res);
    assert.ok(res.runFlips >= 2, "the run cycle runs on the ground");
    assert.ok(res.airFlips <= 2, "no run cycle in the air: " + res.airFlips + " flips");
    assert.ok(res.firstLead > .3, "first jump: the left knee leads");
    assert.ok(res.secondLead < -.3, "double jump: the right knee leads");
    assert.ok(res.risingBend > res.fallingBend + .3, "the lead knee tucks more rising than falling");
    assert.ok(res.worstStep < runWorst * 1.6, "no jump between frames at take-off or landing");
    assert.ok(res.afterFlips >= 2, "the run cycle comes back after landing");
    assert.deepEqual(h.errors, []);
  } finally { await h.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
