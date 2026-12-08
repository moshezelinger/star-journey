// Issue #133: in the air the hero's legs hold a jump pose instead of running on.
// Runs at full speed on star 1, jumps, double-jumps and lands, reading the legs in the
// hero's own frame every frame (__dbg.legVisual). Written before the fix.
//   node tools/jump-legs-check.js            the check
//   node tools/jump-legs-check.js --report   also prints the numbers
const assert = require("node:assert/strict");
const H = require("./harness");
const REPORT = process.argv.includes("--report");

(async () => {
  const h = await H.open({ play: false, query: "?q=low&fx=-drama", viewport: { width: 360, height: 360 } });
  try {
    await h.page.evaluate(() => { goToStar(0); __dbg.pause = true; });
    await h.page.waitForFunction(() => __dbg.ready);
    const runs = await h.page.evaluate(() => {
      const d = __dbg;
      // one run: start running, jump after `lead` frames, second jump `second` frames later (or none)
      function run(lead, second) {
        d.place(10, 0, .3);
        d.step(35);
        const frames = [];
        const rec = tag => { d.step(1); frames.push(Object.assign({ tag }, d.legVisual)); };
        d.keys.KeyW = true;
        for (let i = 0; i < lead; i++) rec("run");
        d.jump();
        let i = 0, landed = 0;
        while (i < 400) {
          if (second && i === second) d.jump();
          rec("jump"); i++;
          const f = frames[frames.length - 1];
          if (i > 3 && f.grounded && ++landed > 60) break;
        }
        d.keys.KeyW = false;
        return frames;
      }
      return { single: run(70, 0), double: run(70, 14) };
    });

    function analyse(frames) {
      const air = [], before = [], after = [];
      let state = "before";
      frames.forEach((f, i) => {
        if (state === "before" && f.tag === "jump" && !f.grounded) state = "air";
        if (state === "air" && f.grounded) state = "after";
        (state === "before" ? before : state === "air" ? air : after).push(Object.assign({ i }, f));
      });
      const flips = list => { let n = 0, s = 0; for (const f of list) { const g = Math.abs(f.gap) < .03 ? 0 : Math.sign(f.gap); if (g && s && g !== s) n++; if (g) s = g; } return n; };
      const step = (a, b) => Math.hypot(...a.footL.map((v, k) => v - b.footL[k])) + Math.hypot(...a.footR.map((v, k) => v - b.footR[k]));
      const maxStep = (list) => { let m = 0; for (let k = 1; k < list.length; k++) m = Math.max(m, step(list[k - 1], list[k])); return m; };
      const runTail = before.slice(-40), afterTail = after.slice(-40);
      const edges = frames.slice(Math.max(0, air[0].i - 3), air[0].i + 4).concat(frames.slice(after[0].i - 3, after[0].i + 5));
      const range = list => Math.max(...list.map(f => f.gap)) - Math.min(...list.map(f => f.gap));
      // the lead knee: rising half of the jump against the falling half
      const up = air.filter(f => f.vUp > 1), down = air.filter(f => f.vUp < -1);
      const lead = list => list.reduce((a, f) => a + Math.max(f.bendL, f.bendR), 0) / Math.max(1, list.length);
      return {
        airFrames: air.length, runFlips: flips(runTail), airFlips: flips(air), afterFlips: flips(afterTail),
        runGapRange: +range(runTail).toFixed(3), afterGapRange: +range(afterTail).toFixed(3),
        edgeStep: +maxStep(edges).toFixed(3), runStep: +maxStep(runTail).toFixed(3),
        riseKnee: +lead(up).toFixed(2), fallKnee: +lead(down).toFixed(2),
        leadRise: Math.sign(up.length ? up[Math.floor(up.length / 2)].gap : 0)
      };
    }
    const single = analyse(runs.single), dbl = analyse(runs.double);
    if (REPORT) {
      console.table({ single, double: dbl });
      for (const f of runs.double.filter((_, i) => i % 3 === 0).slice(20, 60)) console.log(f.tag, f.grounded ? "G" : "A", f.gap.toFixed(3), f.bendL.toFixed(2), f.bendR.toFixed(2), f.vUp.toFixed(1));
    }
    for (const [name, r] of [["single", single], ["double", dbl]]) {
      assert.ok(r.runFlips >= 3, `${name}: the run before the jump swings the legs (${r.runFlips})`);
      assert.ok(r.airFrames > 25, `${name}: a real jump (${r.airFrames} frames)`);
      // a double jump may swap the lead leg once more
      assert.ok(r.airFlips <= (name === "double" ? 2 : 1), `${name}: the legs do not run in the air (${r.airFlips} swaps)`);
      assert.ok(r.riseKnee > r.fallKnee, `${name}: the lead knee is tucked going up (${r.riseKnee}) more than coming down (${r.fallKnee})`);
      assert.ok(r.edgeStep < r.runStep * 1.6, `${name}: take-off and landing move the feet no faster than a running stride (${r.edgeStep} vs ${r.runStep})`);
      assert.ok(r.afterFlips >= 3 && r.afterGapRange > r.runGapRange * .8, `${name}: the run comes back after landing (${r.afterFlips}, ${r.afterGapRange} vs ${r.runGapRange})`);
    }
    assert.deepEqual(h.errors, []);
    console.log("jump-legs-check: ok");
  } finally { await h.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
