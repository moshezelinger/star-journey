"use strict";
// The space around the stars and the opening screen (issue #36, js/cosmos.js).
//   node tools/sky-check.js
// Checks the acceptance test of the issue: the deep sky and the four landmarks exist, each flight
// passes close to a landmark, stays clear of the ground, turns to space in the middle and lands on
// the right star, the three flights differ in length, the opening screen fits without scrolling at
// three sizes and its journey map jumps to the right star, and ?fx=-cosmos brings back the old sky.
const H = require("./harness");

(async () => {
  const c = H.checker("sky-check (issue #36)");
  let h = await H.open({ play: false });
  const ev = (f, a) => h.page.evaluate(f, a);

  // ---- the opening screen ----
  await h.page.waitForTimeout(800);
  let r = await ev(() => {
    const m = document.getElementById("menu");
    renderer.render(scene, camera);
    return { fits: m.scrollHeight <= m.clientHeight + 1, calls: renderer.info.render.calls,
      stops: [...document.querySelectorAll("#starPick button[data-star]")].map(b => +b.dataset.star),
      sun: !!(sunDisc.visible && Cosmos.debug.corona.visible), on: Cosmos.on };
  });
  c.ok("the space is on", r.on, r);
  c.ok("opening screen: the journey map has the four stars", JSON.stringify(r.stops) === "[0,1,2,3]", r.stops);
  c.ok("opening screen: the sun shows with its corona", r.sun, r);
  c.ok("opening screen: at most 350 draw calls (budget)", r.calls <= 350, r.calls);
  c.ok("opening screen fits without scrolling at 1280x720", r.fits, r);
  for (const vp of [{ width: 740, height: 360 }, { width: 390, height: 844 }]) {
    await h.page.setViewportSize(vp);
    await h.page.waitForTimeout(300);
    r = await ev(() => { const m = document.getElementById("menu"); return { sh: m.scrollHeight, ch: m.clientHeight }; });
    c.ok("opening screen fits without scrolling at " + vp.width + "x" + vp.height, r.sh <= r.ch + 1, r);
  }
  await h.page.setViewportSize({ width: 1280, height: 720 });

  // ---- the stars: many, in several sizes and colours ----
  r = await ev(() => {
    const g = Cosmos.stars.geometry, s = g.attributes.aSize.array, t = g.attributes.aTint.array;
    const sizes = new Set([...s].map(v => Math.round(v))), hues = new Set();
    for (let i = 0; i < t.length; i += 3) hues.add(Math.round((t[i + 2] - t[i]) / Math.max(t[i], t[i + 2]) * 4));
    return { n: s.length, sizes: sizes.size, hues: hues.size };
  });
  c.ok("stars: at least 2000, in 4+ sizes and 4+ colours", r.n >= 2000 && r.sizes >= 4 && r.hues >= 4, r);
  r = await ev(() => Cosmos.landmarks.map(l => l.kind));
  c.ok("the four landmarks: comet, meteor field, nebula, black hole", JSON.stringify(r) === '["comet","field","nebula","hole"]', r);

  // ---- the flights ----
  await h.page.click('#starPick button[data-star="0"]');
  await h.page.waitForFunction(() => window.__dbg.state === "PLAYING", null, { timeout: 15000 });
  await ev(() => { window.__dbg.pause = true; });
  const legs = [];
  for (const from of [0, 1, 2]) {
    const L = await ev(from => {
      const d = window.__dbg; d.goTo(from); d.step(3);
      const start = d.P.pos.clone();
      startTransition(from + 1);
      const tr = transition; tr.ambush = null;
      const out = { dur: tr.dur, curve: !!tr.curve, minLandmark: 1e9, minClear: 1e9, space: 0, bgMid: 1, steps: 0 };
      // the planned route: clear of every planet's ground (terrain included near the two stars)
      for (let i = 1; i < 200; i++) {
        const u = i / 200, p = tr.curve.getPointAt(u);
        out.minLandmark = Math.min(out.minLandmark, ...Cosmos.landmarks.map(l => p.distanceTo(l.pos)));
        if (u < 0.08 || u > 0.92) continue;        // the launch from the gate and the landing itself
        for (const pl of planets) {
          let clear = p.distanceTo(pl.center) - pl.radius;
          const lv = levelOf(pl);
          if (lv && clear < pl.radius) { const f = lv.cameraFloor(p); if (isFinite(f.floor)) clear = f.h - Math.max(0, f.floor); }
          out.minClear = Math.min(out.minClear, clear);
        }
      }
      // fly it
      const dt = 1 / 30;
      while (state === S.TRANSITION && out.steps < 2000) {
        updateTransition(dt); out.steps++;
        if (transition && Math.abs(transition.t / transition.dur - 0.5) < dt / transition.dur) {
          DayCycle.apply(camera, P.pos, skyCenter(), spaceFactor());
          out.space = spaceFactor();
          const b = scene.background; out.bgMid = (b.r + b.g + b.b) / 3;
        }
      }
      DayCycle.apply(camera, P.pos, skyCenter(), spaceFactor());
      out.landed = state === "PLAYING" && d.active === planets[from + 1];
      out.spaceAfter = DayCycle.state.space;
      out.start = start.toArray();
      return out;
    }, from);
    legs.push(L);
    const name = "flight " + (from + 1) + " to " + (from + 2);
    c.ok(name + ": takes its own route", L.curve, L);
    c.ok(name + ": passes within 250 units of a landmark", L.minLandmark < 250, Math.round(L.minLandmark));
    c.ok(name + ": stays at least 40 units above the ground", L.minClear >= 40, Math.round(L.minClear));
    c.ok(name + ": space in the middle (black sky)", L.space > 0.95 && L.bgMid < 0.05, { space: L.space, bg: L.bgMid });
    c.ok(name + ": lands on the next star with its own sky back", L.landed && L.spaceAfter === 0, L);
  }
  const durs = legs.map(l => +l.dur.toFixed(2));
  c.ok("the three flights differ in length", new Set(durs).size === 3, durs);

  // ---- the journey map jumps to the right star ----
  await ev(() => { window.__dbg.pause = false; goToMenu(); });
  await h.page.click('#starPick button[data-star="3"]');
  await h.page.waitForTimeout(400);
  r = await ev(() => ({ state: window.__dbg.state, star: window.__dbg.active.name }));
  c.ok("the journey map's star 4 lands on Furnace Moon", r.state === "PLAYING" && r.star === "Furnace Moon", r);

  // ---- by day the deep sky hides; landmarks stay faint ----
  r = await ev(() => {
    const d = window.__dbg; d.goTo(0); d.pause = true; d.DayCycle.setMoment("noon");
    DayCycle.apply(camera, P.pos, skyCenter(), 0); Cosmos.update(0, camera, renderer);
    return { far: Cosmos.debug.far.visible, stars: starfield.visible, near: Cosmos.debug.near.material.uniforms.uOpacity.value };
  });
  c.ok("noon: no deep sky, landmarks faint", !r.far && !r.stars && r.near < 0.3, r);
  c.ok("no page errors", h.errors.length === 0, h.errors);
  await h.close();

  // ---- ?fx=-cosmos: the sky and flights of before ----
  h = await H.open({ query: "?fx=-cosmos" });
  r = await h.page.evaluate(() => {
    const d = window.__dbg; d.goTo(0); d.step(3);
    startTransition(1);
    const out = { on: Cosmos.on, oldStars: Cosmos.stars.material.type === "PointsMaterial", curve: !!transition.curve };
    d.goTo(0);
    return out;
  });
  c.ok("?fx=-cosmos: old starfield, old flight, no landmarks", !r.on && r.oldStars && !r.curve, r);
  c.ok("?fx=-cosmos: no page errors", h.errors.length === 0, h.errors);
  await h.close();

  process.exit(c.report() ? 1 : 0);
})();
