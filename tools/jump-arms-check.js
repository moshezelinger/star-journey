// Measure both wrists relative to their shoulders on the imported Mario skeleton.
const assert = require("node:assert/strict");
const H = require("./harness");

(async () => {
  const h = await H.open({ play: false, query: "?q=low&fx=-drama", viewport: { width: 360, height: 360 } });
  try {
    await h.page.evaluate(() => { goToStar(0); __dbg.pause = true; __dbg.grant(); });   // the double jump, earned on star 1 (issue #114)
    await h.page.waitForFunction(() => __dbg.ready);
    const poses = await h.page.evaluate(() => {
      const d = __dbg;
      d.place(10, 0, .3);
      d.step(35);
      function sample(frames) {
        d.step(frames);
        const { fistHigh: right, guardHigh: left } = d.punchVisual;
        return { right, left, grounded: d.P.grounded };
      }
      const rest = sample(1);
      d.jump();
      const first = sample(12);
      const apex = sample(17);
      d.jump();
      const second = sample(12);
      const fall = sample(28);
      const settled = sample(60);
      return { rest, first, apex, second, fall, settled };
    });
    console.table(poses);
    const { rest, first, apex, second, fall, settled } = poses;
    assert.ok(rest.grounded && settled.grounded && !fall.grounded);
    assert.ok(first.right > .1 && first.left < 0);
    assert.ok(apex.right < first.right);
    assert.ok(second.left > .1 && second.right < 0);
    assert.ok(Math.abs(fall.left - fall.right) < .08);
    assert.ok(Math.abs(settled.right - rest.right) < .02 && Math.abs(settled.left - rest.left) < .02);
    assert.deepEqual(h.errors, []);
  } finally { await h.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
