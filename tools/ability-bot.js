"use strict";
// A bot that walks Wind Gardens like a player and takes the ability coins (issue #114). It
// steers with the camera direction and the W key, one game step at a time, and jumps only when
// it is stuck. It never sets a flag: every coin is taken by the level's own pickup.
//   const Bot = require("./ability-bot");
//   await Bot.install(page);                 // window.__ab in the page
//   await page.evaluate(() => __ab.zone(0)); // walk zone 0's coins, then its big coin
// Each walk reports how far the hero went and whether it got there.

async function install(page) {
  await page.evaluate(() => {
    const d = window.__dbg, W = d.WindGardens.debug, L = W.layout;
    const V = THREE.Vector3;
    const coords = () => W.coordsOf(d.P.pos);
    window.__ab = {
      // walk to (s, l); arrive within `near` units (s, l plane). Returns { ok, walked, steps }.
      walkTo(s, l, near = 0.7, max = 60 * 40) {
        let walked = 0, last = d.P.pos.clone(), stuck = 0, bestD = Infinity;
        for (let k = 0; k < max; k++) {
          if (Drama.locked) { d.keys.KeyW = false; d.step(1); continue; }   // a scene: wait for it
          const c = coords(), dist = Math.hypot(c.s - s, c.l - l);
          if (dist < near) { d.keys.KeyW = false; d.step(2); return { ok: true, walked: +walked.toFixed(1), steps: k }; }
          const target = W.worldPos(s, l, W.terrainH(s, l));
          const up = d.P.pos.clone().sub(d.active.center).normalize();
          const dir = target.sub(d.P.pos); dir.addScaledVector(up, -dir.dot(up)).normalize();
          d.camDir.copy(dir);
          d.keys.KeyW = true;
          d.step(1);
          walked += d.P.pos.distanceTo(last); last.copy(d.P.pos);
          // stuck against something (the pedestal on the route): jump, and again in the air
          if (dist < bestD - 0.05) { bestD = dist; stuck = 0; } else if (++stuck > 60) { d.jump(); d.step(18); d.jump(); stuck = 0; }
        }
        d.keys.KeyW = false;
        const c = coords();
        return { ok: false, walked: +walked.toFixed(1), at: [+c.s.toFixed(1), +c.l.toFixed(1)] };
      },
      // wait until no scene plays (the reveal and the celebration)
      settle(max = 60 * 8) { for (let k = 0; k < max && Drama.locked; k++) d.step(1); d.step(10); hintOff(); },
      // walk all coins of zone i in order, then its big coin
      zone(i) {
        const z = L.zones[i], st = () => W.zones[i], log = [];
        for (const [s, l] of z.coins) {
          const r = this.walkTo(s, l, 0.6);
          log.push({ to: [s, l], ...r, got: st().got });
        }
        this.settle();
        const shown = st().big === "shown";
        const r = this.walkTo(z.big[0], z.big[1], 0.8);
        this.settle();
        return { zone: z.id, log, shown, big: r, gift: d.gifts[z.gift], walked: +log.concat([r]).reduce((a, x) => a + x.walked, 0).toFixed(1) };
      },
      // from wherever the hero is, back to the route at (s, 0)
      toRoute(s) { return this.walkTo(s, 0, 1); }
    };
  });
}

// the whole tour from the landing: oasis, falls, hills, back to the route before the bridge
async function tour(page) {
  return page.evaluate(() => {
    const d = window.__dbg, out = [];
    d.WindGardens.reset();
    d.place(0, 0, 0.3); d.step(20);
    for (const i of [0, 1, 2]) out.push(__ab.zone(i));
    const back = __ab.toRoute(-4);
    return { zones: out, back, gifts: d.gifts };
  });
}

module.exports = { install, tour };
