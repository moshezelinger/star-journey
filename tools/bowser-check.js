"use strict";
// Bowser's attacks have weight (issue #63): wind-up, momentum and follow-through. Drives star 4 through window.__dbg.step.
//   node tools/bowser-check.js            -> checks only
//   node tools/bowser-check.js --shots    -> also writes tools/out/bowser-*.png (snort, charge, skid, inhale, breath, crouch, jump, land)
const H = require("./harness");

(async () => {
  const shots = process.argv.includes("--shots");
  const h = await H.open();
  const { page } = h;
  const c = H.checker("bowser");
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = async (name) => { if (!shots) return; await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await h.shot("bowser-" + name); };

  // to the cage fight, hero parked out of the way and unhurt
  await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug;
    window.goToStar(3); d.step(60); f.skipToBowser(); d.place(86, 0, 0.2);
    for (let i = 0; i < 1100 && f.cages.some(x => x === "none"); i++) d.step(1);
    d.step(120);
  });

  // one attack, frame by frame: his pose, his speed, the fire, the dust
  const run = (start, hero, frames, stopAt) => ev(({ start, hero, frames, stopAt }) => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, A = f.layout.arena, inner = f.models().bowser.inner;
    for (let i = 0; i < 600 && f.bowser.state !== "idle"; i++) { d.setInvuln(2); d.step(1); }
    f.state.bowser.s = A.s; f.state.bowser.l = A.l;
    const hs = A.s + hero[0], hl = A.l + hero[1];
    d.health = 3; d.setInvuln(hero[2] ? 0 : 99); f.state.shieldT = 0;
    d.place(hs, hl, f.terrainH(hs, hl) + 0.05); d.step(1);
    f.setBowser(start);
    const dust0 = f.state.dustCount || 0, out = [];
    for (let i = 0; i < frames; i++) {
      if (!hero[2]) d.setInvuln(99);
      d.place(hs, hl, f.terrainH(hs, hl) + 0.05);
      d.step(1);
      const b = f.bowser;
      out.push({ st: b.state, t: +b.t.toFixed(3), s: b.s, l: b.l, speed: b.speed || 0, reach: b.fireReach || 0,
        y: inner.position.y, rx: inner.rotation.x, sy: inner.scale.y, hp: d.health,
        flames: f.state.flames.filter(m => m.visible).length + GameFx.stats().flame,   // the old balls (?fx=-flame) or the pieces of the stream (issue #94)
        dust: (f.state.dustCount || 0) - dust0 });
      if (stopAt && b.state === stopAt) break;
    }
    return out;
  }, { start, hero, frames, stopAt });

  // ---- the charge ----
  let r = await run("snort", [-10, 0, false], 60 * 4, "dazed");
  const snort = r.filter(x => x.st === "snort"), charge = r.filter(x => x.st === "charge");
  c.ok("he paws the ground before the charge (ash at his feet, he rears back)",
    snort.length && snort[snort.length - 1].dust >= 2 && Math.min(...snort.map(x => x.rx)) < -0.05, { dust: snort.length && snort[snort.length - 1].dust, minLean: Math.min(...snort.map(x => x.rx)) });
  const v = charge.map(x => x.speed), top = Math.max(...v), peakAt = v.indexOf(top);
  c.ok("the charge speeds up over its first strides", v.length > 6 && v[0] < 0.5 * top && peakAt > 3, { first: v.slice(0, 4).map(x => +x.toFixed(1)), top });
  c.ok("he brakes before he stops", v.length > 6 && v[v.length - 1] < 0.5 * top, { last: v.slice(-3).map(x => +x.toFixed(1)), top });
  const runLean = charge.filter(x => x.speed >= 0.95 * top).map(x => x.rx);
  c.ok("the run rocks his body (lean and bounce change from stride to stride)",
    runLean.length > 3 && Math.max(...runLean) - Math.min(...runLean) > 0.03 && Math.max(...charge.map(x => x.y)) > 0.1, { lean: [Math.min(...runLean), Math.max(...runLean)].map(x => +x.toFixed(2)) });
  c.ok("braking throws ash forward", charge.length && charge[charge.length - 1].dust > snort[snort.length - 1].dust + 1, { dust: charge.length && charge[charge.length - 1].dust });
  if (shots) {
    await ev(() => { const d = window.__dbg, f = d.FurnaceMoon.debug, A = f.layout.arena; d.setCam(0.3, 12); });
    for (const [name, st, at] of [["snort", "snort", 0.35], ["charge", "charge", 0.8], ["skid", "charge", -1]]) {
      await ev(({ st, at }) => {
        const d = window.__dbg, f = d.FurnaceMoon.debug, A = f.layout.arena;
        for (let i = 0; i < 600 && f.bowser.state !== "idle"; i++) { d.setInvuln(99); d.step(1); }
        f.state.bowser.s = A.s; f.state.bowser.l = A.l; d.place(A.s - 12, A.l + 3, f.terrainH(A.s - 12, A.l + 3) + 0.05);
        { const a = f.worldPos(A.s - 12, A.l + 3, 0), t = f.worldPos(A.s, A.l, 0); d.camDir.copy(t.sub(a)).normalize(); d.P.face.copy(d.camDir); d.setCam(0.3, 12); }
        d.step(90);
        for (let i = 0; i < 600 && f.bowser.state !== "idle"; i++) { d.setInvuln(99); d.step(1); }
        f.state.bowser.s = A.s; f.state.bowser.l = A.l;
        f.setBowser("snort");
        for (let i = 0; i < 300; i++) {
          d.setInvuln(99); d.place(A.s - 12, A.l + 3, f.terrainH(A.s - 12, A.l + 3) + 0.05); d.step(1);
          const b = f.bowser;
          if (b.state === st && (at < 0 ? b.left < 1.2 : b.t >= at)) break;
        }
        const a = f.worldPos(A.s - 12, A.l + 3, 0), t = f.worldPos(f.bowser.s, f.bowser.l, 0);
        d.camDir.copy(t.sub(a)).normalize(); d.P.face.copy(d.camDir); d.setCam(0.3, 12); d.step(1);
      }, { st, at });
      await shot(name);
    }
  }

  // ---- the fire breath ----
  r = await run("inhale", [-8, 0, false], 60 * 4, "idle");
  const inhale = r.filter(x => x.st === "inhale"), breath = r.filter(x => x.st === "breath");
  c.ok("he draws breath: the chest swells and he rears back", inhale.length && Math.max(...inhale.map(x => x.sy)) > 1.02 && Math.min(...inhale.map(x => x.rx)) < -0.15, { sy: Math.max(...inhale.map(x => x.sy)), rx: Math.min(...inhale.map(x => x.rx)) });
  const mid = breath[Math.floor(breath.length / 2)];
  c.ok("the fire travels out of his mouth: short at first, full length later", breath.length > 10 && breath[1].reach < 0.5 * mid.reach && breath[1].flames < mid.flames,
    { first: [breath[1].reach, breath[1].flames], mid: [mid.reach, mid.flames] });
  // the far edge of the old reach: the first moment of the breath does not reach there yet
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, A = f.layout.arena;
    for (let i = 0; i < 600 && f.bowser.state !== "idle"; i++) { d.setInvuln(2); d.step(1); }
    f.state.bowser.s = A.s; f.state.bowser.l = A.l; f.state.shieldT = 0;
    d.place(A.s - 10, A.l, f.terrainH(A.s - 10, A.l) + 0.05); d.step(1);
    f.setBowser("inhale"); f.state.bowser.t = 0.999;
    d.health = 3; d.setInvuln(0);
    const hp = [];
    for (let i = 0; i < 60 * 2 && f.bowser.state !== "idle"; i++) {
      d.place(A.s - 10, A.l, f.terrainH(A.s - 10, A.l) + 0.05); d.step(1);
      if (f.bowser.state === "breath") { f.state.bowser.fireFrom = f.state.bowser.fireTo = Math.PI; }   // aim it straight at him
      hp.push({ t: +f.bowser.t.toFixed(2), hp: d.health });
    }
    const firstHit = hp.find(x => x.hp < 3);
    return { firstHit, end: d.health };
  });
  c.ok("standing at the far edge, the fire reaches him only after it has travelled there", !!r.firstHit && r.firstHit.t > 0.2, r);
  if (shots) {
    for (const [name, st, at] of [["inhale", "inhale", 0.8], ["breath-start", "breath", 0.12], ["breath", "breath", 0.6]]) {
      await ev(({ st, at }) => {
        const d = window.__dbg, f = d.FurnaceMoon.debug, A = f.layout.arena;
        for (let i = 0; i < 600 && f.bowser.state !== "idle"; i++) { d.setInvuln(99); d.step(1); }
        f.state.bowser.s = A.s; f.state.bowser.l = A.l; d.place(A.s - 11, A.l + 4, f.terrainH(A.s - 11, A.l + 4) + 0.05);
        { const a = f.worldPos(A.s - 11, A.l + 4, 0), t = f.worldPos(A.s, A.l, 0); d.camDir.copy(t.sub(a)).normalize(); d.P.face.copy(d.camDir); d.setCam(0.3, 12); }
        d.step(90);
        for (let i = 0; i < 600 && f.bowser.state !== "idle"; i++) { d.setInvuln(99); d.step(1); }
        f.state.bowser.s = A.s; f.state.bowser.l = A.l;
        f.setBowser("inhale");
        for (let i = 0; i < 300; i++) { d.setInvuln(99); d.step(1); if (f.bowser.state === "breath") f.state.bowser.fireFrom = f.state.bowser.fireTo = -Math.PI / 2; if (f.bowser.state === st && f.bowser.t >= at) break; }
        const a = f.worldPos(A.s - 11, A.l + 4, 0), t = f.worldPos(f.bowser.s, f.bowser.l, 0);
        d.camDir.copy(t.sub(a)).normalize(); d.P.face.copy(d.camDir); d.setCam(0.3, 12); d.step(1);
      }, { st, at });
      await shot(name);
    }
  }

  // ---- the slam ----
  r = await run("crouch", [-14, 4, false], 60 * 3, "idle");
  const crouch = r.filter(x => x.st === "crouch"), jump = r.filter(x => x.st === "jump"), rec = r.filter(x => x.st === "recover");
  const ys = jump.map(x => x.y), peak = Math.max(...ys), pk = ys.indexOf(peak);
  c.ok("he sinks into a deep crouch and leans in before the jump", crouch.length && Math.min(...crouch.map(x => x.sy)) < 0.82 && Math.max(...crouch.map(x => x.rx)) > 0.1, { sy: Math.min(...crouch.map(x => x.sy)) });
  c.ok("the jump rises slower than it falls (he drives himself down)", pk > 0 && pk > (ys.length - pk), { up: pk, down: ys.length - pk, peak: +peak.toFixed(2) });
  c.ok("the landing squashes him and he springs back", rec.length > 20 && rec[0].sy < 0.85 && Math.abs(rec[rec.length - 1].sy - 1) < 0.03, { first: rec[0] && rec[0].sy, last: rec.length && rec[rec.length - 1].sy });
  c.ok("the landing throws up a ring of ash", rec.length && rec[0].dust > (jump.length ? jump[jump.length - 1].dust : 0), { dust: rec[0] && rec[0].dust });
  if (shots) {
    for (const [name, st, at] of [["crouch", "crouch", 0.9], ["jump", "jump", 0.4], ["land", "recover", 0.05]]) {
      await ev(({ st, at }) => {
        const d = window.__dbg, f = d.FurnaceMoon.debug, A = f.layout.arena;
        for (let i = 0; i < 600 && f.bowser.state !== "idle"; i++) { d.setInvuln(99); d.step(1); }
        f.state.bowser.s = A.s; f.state.bowser.l = A.l; d.place(A.s - 9, A.l + 7, f.terrainH(A.s - 9, A.l + 7) + 0.05); d.step(1);
        f.setBowser("crouch");
        for (let i = 0; i < 300; i++) { d.setInvuln(99); d.step(1); if (f.bowser.state === st && f.bowser.t >= at) break; }
        const a = f.worldPos(A.s - 9, A.l + 7, 0), t = f.worldPos(f.bowser.s, f.bowser.l, 0);
        d.camDir.copy(t.sub(a)).normalize(); d.P.face.copy(d.camDir); d.setCam(0.3, 12); d.step(1);
      }, { st, at });
      await shot(name);
    }
  }

  // nothing left squashed or tilted once he is back to walking
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, inner = f.models().bowser.inner;
    for (let i = 0; i < 600 && f.bowser.state !== "idle"; i++) { d.setInvuln(99); d.step(1); }
    d.step(2);
    return { sx: inner.scale.x, sy: inner.scale.y, rz: inner.rotation.z, y: inner.position.y };
  });
  c.ok("back to idle he stands upright at his normal size", Math.abs(r.sx - 1) < 1e-6 && Math.abs(r.sy - 1) < 1e-6 && r.rz === 0 && r.y === 0, r);

  c.ok("no page errors", h.errors.length === 0, h.errors.slice(0, 3));
  await h.close();
  process.exit(c.report() ? 1 : 0);
})();
