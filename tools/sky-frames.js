"use strict";
// Save menu, ground-level skies and flight frames; use --legacy to compare the old sky.
const H = require("./harness");

const SIZES = [
  ["desktop", { width: 1280, height: 720 }],
  ["phone-landscape", { width: 740, height: 360 }],
  ["phone-portrait", { width: 390, height: 844 }]
];

async function frame(page, setup) {
  if (setup) await page.evaluate(setup);
  return page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => {
    resolve({ ...renderer.info.render });
  }))));
}

async function main() {
  const legacy = process.argv.includes("--legacy");
  const query = legacy ? "?fx=-cosmos" : "";
  for (const [name, viewport] of SIZES) {
    const h = await H.open({ play: false, viewport, query, context: { reducedMotion: "reduce", hasTouch: name !== "desktop" } });
    try {
      const label = (legacy ? "legacy-" : "sky-") + name;
      console.log(label, await frame(h.page));
      await h.shot(label);
      if (name === "desktop") {
        await h.page.click("#playBtn");
        await H.skipIntro(h.page);
        for (let i = 0; i < 4; i++) {
          await h.page.evaluate(i => {
            __dbg.pause = true;
            __dbg.goTo(i);
            __dbg.step(24);
            hint("", 1);
            DayCycle.setMoment("night");
          }, i);
          console.log("night", i + 1, await frame(h.page));
          await h.shot(label + "-night-" + (i + 1));
          if (i === 3) continue;
          await h.page.evaluate(i => {
            const exit = active.exitDir || active.def.spawnDir.clone().normalize();
            P.pos.copy(active.center).addScaledVector(exit, active.radius + 1);
            startTransition(i + 1);
          }, i);
          await h.page.waitForFunction(() => __dbg.transition?.k >= 0.43);
          console.log("flight", i + 1, await frame(h.page));
          await h.shot(label + "-flight-" + (i + 1));
        }
      }
      if (h.errors.length) throw new Error(h.errors.join("\n"));
    } finally {
      await h.close();
    }
  }
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { SIZES, frame };
