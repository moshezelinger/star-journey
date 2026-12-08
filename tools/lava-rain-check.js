"use strict";
// Lava rain over the young villain's fight on the Furnace Moon (Moshe, 8.12.2026). The acceptance
// test written before the code:
// - while the young villain fights from his pillar, every eruption of either volcano throws a volley
//   of lava bombs onto the slope of the fight, the first one at the hero, 5 to 7 bombs a volley;
// - each bomb is warned by a ring on the ground at least 1.5 s before it lands;
// - a hero who stands still is hit and loses a heart; a hero who steps out of the rings is not hit;
// - no bombs before the fight (the slope, the bridges), while he waits on his pillar, or after he flees;
// - with ?fx=-volcano there is no rain; no page errors; at most 16 more draw calls in the fight.
//   node tools/lava-rain-check.js
const H = require("./harness");

(async () => {
  const c = H.checker("lava rain");
  const h = await H.open({});
  const ev = (fn, arg) => h.page.evaluate(fn, arg);
  // to the first fight, with the talk skipped; the hero stands at (s, l)
  const toFight = (s, l) => ev(([s, l]) => {
    const d = window.__dbg, f = d.FurnaceMoon.debug;
    window.goToStar(3); d.step(30); d.FurnaceMoon.reset(); d.step(5);
    f.giveDeflect(); f.skipToJrFight(); f.state.jr.state = "idle"; f.state.jr.t = -999;   // he does not throw paint
    d.place(s, l, f.terrainH(s, l) + 0.1); d.health = 3; d.setInvuln(0);
  }, [s, l]);
  // step until the next volley, up to 25 s of game time
  const waitVolley = () => ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, v0 = f.rain.volleys;
    for (let i = 0; i < 25 * 60 && f.rain.volleys === v0; i++) { f.state.jr.t = -999; d.setInvuln(0); d.step(1); }
    const r = f.rain;
    return { volleys: r.volleys - v0, n: r.list.length, first: r.list[0] && { s: +r.list[0].s.toFixed(1), l: +r.list[0].l.toFixed(1), t: +r.list[0].t.toFixed(2) } };
  });

  // 1. standing still in the fight: a volley, the first ring under the hero, warned in time, a heart lost
  await toFight(66, 2);
  let v = await waitVolley();
  c.ok("in the fight an eruption throws a volley of 5 to 7 bombs", v.volleys === 1 && v.n >= 5 && v.n <= 7, v);
  c.ok("the first bomb falls where the hero stands", v.first && Math.abs(v.first.s - 66.8) < 1 && Math.abs(v.first.l - 2) < 0.6, v.first);
  let r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, out = { warn: 0, rings: 0, health0: d.health }, first = Object.assign({}, f.rain.list[0]);
    for (let i = 0; i < 3000; i++) {
      f.state.jr.t = -999; d.step(1);
      const b = f.rain.list.find(x => x.s === first.s && x.l === first.l);
      if (b && b.t >= 0 && !b.landed) out.warn = b.t;
      let vis = 0; f.models && 0; d.planets[3].group.traverse(o => { if (o.parent && o.parent.visible && o.material && o.material.transparent && o.material.color && o.material.color.getHex() === 0xff5a10 && o.material.opacity > 0.2) vis++; });
      out.rings = Math.max(out.rings, vis);
      if (f.rain.list.length === 0) break;
    }
    out.health = d.health; out.hits = f.rain.hits;
    return out;
  });
  c.ok("each bomb is warned by a glowing ring at least 1.5 s before it lands", r.warn >= 1.5 && r.rings >= 3, r);
  c.ok("a hero who stands still is hit and loses a heart", r.hits >= 1 && r.health < r.health0, r);

  // 2. dodging: as soon as the rings show, the hero steps out of all of them
  await toFight(66, 2);
  await waitVolley();
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, h0 = f.rain.hits;
    // a player who keeps out of every ring: whenever a ring is within 3 of him, he moves to a clear spot
    const clear = (s, l) => f.rain.list.every(x => Math.hypot(x.s - s, x.l - l) > 3) && Math.hypot(s - 77, l) > 3;
    let at = [66, 2], moves = 0;
    for (let i = 0; i < 3000 && (i < 60 || f.rain.list.length); i++) {
      if (!clear(at[0], at[1])) {
        let best = null;
        for (let s = 60; s <= 79 && !best; s += 0.5) for (let l = -9; l <= 9; l += 0.5) if (clear(s, l)) { best = [s, l]; break; }
        at = best; moves++;
      }
      f.state.jr.t = -999; d.place(at[0], at[1], f.terrainH(at[0], at[1]) + 0.1); d.step(1);
    }
    return { moves, hits: f.rain.hits - h0, left: f.rain.list.length };
  });
  c.ok("a hero who steps out of the rings is not hit", r.hits === 0 && r.left === 0, r);

  // 3. no rain outside the fight: on the slope, while he waits on the pillar, after he flees
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, out = {};
    const run = (secs) => { const v0 = f.rain.volleys; for (let i = 0; i < secs * 60; i++) d.step(1); return f.rain.volleys - v0; };
    d.FurnaceMoon.reset(); d.place(10, 0, f.terrainH(10, 0) + 0.1); out.slope = run(25);
    d.FurnaceMoon.reset(); f.skipToJrFight(); d.place(50, 0, f.terrainH(50, 0) + 0.1); out.waiting = run(25);
    d.FurnaceMoon.reset(); f.giveDeflect(); f.skipToJrFight(); f.state.jr.phase = "gone"; d.place(66, 0, f.terrainH(66, 0) + 0.1); out.fled = run(25);
    return out;
  });
  c.ok("no lava rain on the slope, while he waits, or after he flees", r.slope === 0 && r.waiting === 0 && r.fled === 0, r);

  // 4. draw calls in the fight with the rings and bombs out
  await toFight(66, 2);
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug;
    const count = () => { updatePlanetDetail(); renderer.render(scene, camera); return renderer.info.render.calls; };
    const before = count();
    for (let i = 0; i < 6000 && !f.rain.list.some(x => x.t > 0.5); i++) { f.state.jr.t = -999; d.setInvuln(9); d.step(1); }
    return { before, during: count(), bombs: f.rain.list.length };
  }).catch(e => ({ error: String(e) }));
  c.ok("at most 16 more draw calls while the bombs fly", r.during - r.before <= 16, r);
  c.ok("no page errors", h.errors.length === 0, h.errors.slice(0, 3));
  await h.close();

  // 5. ?fx=-volcano: no rain
  const off = await H.open({ query: "?fx=-volcano" });
  r = await off.page.evaluate(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug;
    window.goToStar(3); d.step(30); f.giveDeflect(); f.skipToJrFight(); f.state.jr.state = "idle";
    d.place(66, 0, f.terrainH(66, 0) + 0.1);
    for (let i = 0; i < 25 * 60; i++) { f.state.jr.t = -999; d.setInvuln(9); d.step(1); }
    return f.rain.volleys;
  });
  c.ok("?fx=-volcano: no lava rain", r === 0, r);
  await off.close();
  const failed = c.report();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
