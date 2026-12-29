"use strict";
// The big ape's rescue on star 2 (issue #179), checked on the running game: from the punch that
// frees the cart to the three of them running out, at the real pace, a sample every few frames.
//   - who each shot is about is seen: his head inside the picture, nothing between it and the camera;
//   - nothing jumps: a rock never moves faster than it can fall, nobody faster than a run, but at a cut;
//   - his fists are on what he holds: the rocks he throws, the beams he carries;
//   - he steps: the foot and the fist that carry him stay where they stand as he walks out;
//   - Luigi's hammer lands on the stake, and he runs out with them (he used to jump back to the lever).
//   node tools/rescue-check.js      (about a minute; tools/rescue-film.js shows what it sees)
const H = require("./harness");
const FPS = 31.25;            // 32 ms: two of the game's own frames

// who has to be seen: [name, when, who, the share of the samples]; R: the rescue clock, T: its times
const SEEN = [
  ["he throws the rocks", (m, T) => !m.talk && m.R > T.free + 0.2 && m.R < T.dig, ["ape"], 0.7],         // a rock he lifts passes before his face
  ["dig, line 1: Luigi shows them the elbow", m => m.dig === 0, ["brother", "hero"], 0.95],
  ["dig, line 2: the ape", m => m.dig === 1, ["ape"], 0.95],
  ["dig, line 3: they try the rock", m => m.dig === 2, ["brother", "hero"], 0.95],
  ["dig, line 4: Luigi counts and lifts, and they carry it", m => m.dig === 3, ["brother"], 0.95],
  ["dig, line 4: the carry, both of them", m => m.dig === 3 && m.lt > 1.7, ["brother", "hero"], 0.95],
  ["dig, line 5: the second rock", m => m.dig === 4, ["brother", "hero"], 0.9],
  ["dig, line 6: he pulls his arm out", m => m.dig === 5, ["ape", "brother", "hero"], 0.9],
  ["he gets up and looks at the roof", (m, T) => !m.talk && m.R > T.dig + 0.2 && m.R < T.build, ["ape"], 0.95],
  ["the posts and the cap", (m, T) => !m.talk && m.R > T.build && m.R < T.stake, ["ape"], 0.7],          // a beam passes before his face
  ["Luigi's hammer", (m, T) => !m.talk && m.R > T.stake + 0.6 && m.R < T.talk, ["brother"], 0.9],
  ["after it, line 1", m => m.freed === 0, ["ape", "brother", "hero"], 0.75],                             // his fist goes up past his face
  ["after it, the hero's lines", m => m.freed === 1 || m.freed === 4, ["hero", "brother"], 0.95],
  ["after it, Luigi's line", m => m.freed === 2, ["brother"], 0.95],
  ["after it, the ape's lines", m => m.freed === 3 || m.freed === 5, ["ape"], 0.95],
  ["he walks out, and the blows", (m, T) => !m.talk && m.R > T.talk + 0.7 && m.R < T.strike + 3 * T.strikePeriod + 1.2, ["ape"], 0.85]
];

(async () => {
  const h = await H.open({ clock: true, autoTalk: false, viewport: { width: 960, height: 540 } });
  const { page } = h, c = H.checker("the big ape's rescue (star 2)");
  const ev = (fn, arg) => page.evaluate(fn, arg);
  try {
    const T = await ev(() => {
      const d = window.__dbg, bm = d.BasaltMines.debug, S = bm.state;
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: null });
      d.goTo(1); d.step(20); d.BasaltMines.reset(); bm.luigiReady();
      Object.assign(S.talked, { landing: true, wall: true, junction: true, switch: true });
      d.P.hasPower = true; S.switchStraight = true;
      d.place(109.9, 0, 9.05, true); d.step(10); d.powerPunch(); d.step(4);
      return bm.times;
    });
    await page.clock.pauseAt(await ev(() => Date.now() + 15000));
    await ev(() => {
      // nothing is drawn: the frames only move the matrices the poses read
      renderer.render = (sc, cam) => { sc.updateMatrixWorld(); cam.updateMatrixWorld(); };
      FriendView.render = () => {};
      const d = window.__dbg, bm = d.BasaltMines.debug, S = bm.state, V = THREE.Vector3, ray = new THREE.Raycaster(), v = new V();
      const { luigi, dk } = bm.models(), rigOf = g => Characters.rigs().find(c => { if (!c.probe.visible) return false; for (let p = c.probe; p; p = p.parent) { if (!p.visible) return false; if (p === g) return true; } return false; });
      const heads = { hero: () => player.userData.bones.Head_011.getWorldPosition(new V()).addScaledVector(d.P.up, 0.12),
        brother: () => rigOf(luigi).head.localToWorld(new V(0, 0.17, 0.1)), ape: () => rigOf(dk).head.localToWorld(new V(0, 0.35, 0.5)) };
      const height = p => p.distanceTo(d.active.center) - d.active.radius, st = p => { const q = bm.coordsOf(p); return [q.s, q.l, height(p) - bm.floorH(q.s)]; };
      const own = { hero: [], brother: luigi, ape: dk };
      window.__see = who => {
        const at = heads[who](), n = at.clone().project(d.camera);
        const inside = n.z < 1 && Math.abs(n.x) < 0.95 && n.y < 0.98 && n.y > -0.75;
        const dir = at.clone().sub(d.camera.position), far = dir.length();
        ray.set(d.camera.position, dir.divideScalar(far)); ray.near = 0.05; ray.far = far - 0.35;
        const things = [S.pileMesh, S.boulderMesh, S.slabMesh, S.rubbleMesh].concat(d.BasaltMines.colliders, S.frameParts.filter(f => f.m.visible).map(f => f.m), [luigi, dk].filter(o => o !== own[who]));
        const hit = ray.intersectObjects(things, true).find(x => { for (let p = x.object; p; p = p.parent) if (!p.visible) return false; return true; });
        return { inside, clear: !hit, at: [+n.x.toFixed(2), +n.y.toFixed(2)] };
      };
      const c0 = rigOf(dk), fistAt = i => Characters.fistAt(dk, i, new V());
      window.__look = () => {
        const cam = st(d.camera.position), out = { R: S.rescueT, talk: Drama.talking, dig: S.digTalk === "on" && Drama.talking ? S.digLine : null, lt: S.lineT, freed: S.freedTalk === "on" && Drama.talking ? S.freedLine : null,
          state: S.dk.state, luigiState: S.luigi.state, cam, ape: st(dk.getWorldPosition(v)), brother: st(luigi.getWorldPosition(v)), hero: st(player.position),
          rocks: S.rocks.map(k => [k.s, k.l, k.h, k.state]) };
        // his fist on the rock in it, and on the beam he holds
        const n = S.pin.near;
        const i = S.rocks.slice(3, 6).findIndex(k => k.state === "held");
        if (i >= 0) { const k = S.rocks[3 + i]; out.onRock = fistAt(n).distanceTo(bm.worldPos(k.s, k.l, k.h)) - [0.6, 0.55, 0.5][i]; }
        const u = S.rescueT - bm.times.dig, b = bm.times.build - bm.times.dig, hold = [[0, b + 0.45, b + 1.9], [1, b + 2.75, b + 3.6], [2, bm.times.cap - bm.times.dig + 0.45, bm.times.cap - bm.times.dig + 1.6]].find(([, a, z]) => u > a && u < z);
        if (hold && !Drama.talking) { const f = S.frameParts[hold[0]]; const ax = new V(0, 1, 0).applyQuaternion(f.m.getWorldQuaternion(new THREE.Quaternion())), mid = f.m.getWorldPosition(new V());
          out.onBeam = Math.max(...[0, 1].map(k => { const p = fistAt(k).sub(mid), a = p.dot(ax); return p.addScaledVector(ax, -a).length(); })); }
        // what carries him: the ankles and the wrists that are down
        if (c0.knuckles) out.feet = c0.knuckles.feet.map(F => F.foot.getWorldPosition(new V())).concat(c0.fists.map(f => f.K.getWorldPosition(new V()))).map((p, k) => { const q = st(p); return [q[0], q[1], q[2] - (k < 2 ? 0.4 : 0.6)]; });
        const ham = rigOf(luigi).hammer;
        if (ham && ham.held) { const p = st(ham.localToWorld(new V(0, 0.28, 0))), L = bm.layout.stake, k = S.stake; out.hammer = [Math.hypot(p[0] - L.s, p[1] - L.l), p[2] - (st(k.getWorldPosition(v))[2] + 0.4)]; }
        return out;
      };
      window.__dbg.pause = false;
    });
    const seen = SEEN.map(() => ({})), jumps = [], rock = [], beam = [], slip = { way: 0, n: 0, speed: 0, m: 0 }, hammer = [];
    let prev = null, waitT = 0, last = null, n = 0, after = 0;
    for (; n < 200 * FPS; n++) {
      const ready = await ev(() => Drama.talking && document.getElementById("storyNext").classList.contains("on"));
      waitT = ready ? waitT + 1 / FPS : 0;
      if (waitT > 0.8) { await ev(() => Drama.advance()); waitT = 0; }
      await page.clock.runFor(32);
      const m = await ev(() => window.__look());
      const cut = prev && Math.hypot(m.cam[0] - prev.cam[0], m.cam[1] - prev.cam[1]) > 0.6;
      if (prev && !cut) {
        const v = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * FPS;
        for (const who of ["ape", "brother", "hero"]) if (v(m[who], prev[who]) > 8.5) jumps.push([who, +m.R.toFixed(2), +v(m[who], prev[who]).toFixed(0)]);
        m.rocks.forEach((k, i) => { if (v(k, prev.rocks[i]) > 15) jumps.push(["rock " + i, +m.R.toFixed(2), +v(k, prev.rocks[i]).toFixed(0)]); });
        // the walk out: how far a foot that is down goes along the floor, against how far he goes
        if (m.feet && prev.feet && m.R > T.talk + 0.9 && m.R < T.strike - 0.8 && !m.talk) {
          slip.speed += v(m.ape, prev.ape); slip.m++;
          m.feet.forEach((p, k) => { if (p[2] < 0.05 && prev.feet[k][2] < 0.05) { slip.way += Math.hypot(p[0] - prev.feet[k][0], p[1] - prev.feet[k][1]) * FPS; slip.n++; } });
        }
      }
      if (m.onRock !== undefined) rock.push(m.onRock);
      if (m.onBeam !== undefined) { beam.push(m.onBeam); if (process.env.VERBOSE && m.onBeam > 0.3) console.log("beam", (m.R - T.dig).toFixed(2), m.onBeam.toFixed(2)); }
      if (m.hammer) hammer.push(m.hammer);
      if (n % 5 === 0) for (let i = 0; i < SEEN.length; i++) {
        const [, when, who] = SEEN[i];
        if (!when(m, T) || cut) continue;
        for (const w of who) {
          const s = await ev(w => window.__see(w), w), r = seen[i][w] || (seen[i][w] = { n: 0, ok: 0, bad: [] });
          r.n++; if (s.inside && s.clear) r.ok++; else if (r.bad.length < 3) r.bad.push([+m.R.toFixed(2), +(m.lt || 0).toFixed(1), s.inside ? "hidden" : "outside " + s.at]);
        }
      }
      prev = m; last = m;
      if (m.state === "walk" && (after += 1 / FPS) > 2.5) break;
    }
    SEEN.forEach(([name, , who, share], i) => {
      const r = seen[i], ok = who.every(w => r[w] && r[w].n > 1 && r[w].ok / r[w].n >= share);
      c.ok("seen: " + name + " (" + who.join(", ") + ")", ok, Object.fromEntries(Object.entries(r).map(([w, x]) => [w, x.ok + "/" + x.n + (x.ok < x.n ? " " + JSON.stringify(x.bad) : "")])));
    });
    c.ok("nothing jumps but at a cut", !jumps.length, jumps.slice(0, 6));
    const span = a => a.length ? { n: a.length, min: +Math.min(...a).toFixed(2), max: +Math.max(...a).toFixed(2) } : { n: 0 };
    c.ok("his fist is on each rock he lifts and hurls", rock.length > 20 && Math.min(...rock) > -0.2 && Math.max(...rock) < 0.35, span(rock));
    c.ok("both his fists are on the beam he carries", beam.length > 40 && Math.max(...beam) < 0.45, span(beam));
    c.ok("he steps out: what carries him stays where it stands", slip.n > 20 && slip.way / slip.n < 0.25 * slip.speed / slip.m, { slides: +(slip.way / slip.n).toFixed(2), walks: +(slip.speed / slip.m).toFixed(2), samples: slip.n });
    const hits = hammer.filter(([d, up]) => d < 0.08 && Math.abs(up) < 0.12).length;
    c.ok("Luigi's hammer lands on the stake", hits >= 3, { frames: hammer.length, on: hits, nearest: hammer.length && +Math.min(...hammer.map(x => x[0])).toFixed(2) });
    c.ok("Luigi runs out with them, not back to the lever", last.luigiState === "leave" && last.brother[0] > 128, { state: last.luigiState, s: +last.brother[0].toFixed(1) });
    c.ok("no page errors", !h.errors.length, h.errors.slice(0, 3));
    console.log((n / FPS).toFixed(1) + " s of the game");
  } finally { c.report(); await h.close(); }
})();
