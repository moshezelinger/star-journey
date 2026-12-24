"use strict";
// The hero does not pass through his friends (issue #172). The acceptance test, written in the issue:
// - running straight at each friend, from eight sides, on every star, the two never overlap by more
//   than 0.05 (before, he went through the middle of them: 0.01 to 0.03 between the axes);
// - he is never stuck: within a second and a half he has gone round and is past him;
// - the friend steps aside a little and comes back to his place; the level's own places do not drift;
// - standing beside a friend nobody is pushed; put inside one (the end of a talk) he comes out softly;
// - with a wall that leaves no room he passes as before (?fx=-folk is the old behaviour everywhere).
//   node tools/folk-check.js
const H = require("./harness");

const FRIENDS = [[0, "WindGardens", "luigi"], [1, "BasaltMines", "luigi"], [2, "InkSwamp", "toad"],
  [3, "FurnaceMoon", "luigi"], [3, "FurnaceMoon", "yoshi"], [3, "FurnaceMoon", "toad"], [3, "FurnaceMoon", "dk"]];

(async () => {
  const [h, old] = await Promise.all([H.open({ viewport: { width: 320, height: 240 } }), H.open({ viewport: { width: 320, height: 240 }, query: "?fx=-folk" })]);
  const c = H.checker("friends are solid");
  const run = page => page.evaluate(friends => {
    const d = window.__dbg, out = {}, V = THREE.Vector3;
    const flatDist = (a, b, up) => { const t = a.clone().sub(b); return t.addScaledVector(up, -t.dot(up)).length(); };
    for (const [star, lv, key] of friends) {
      const goes = star === 1;                 // he runs ahead to the wall: a fresh start for every side
      const L = d[lv]; d.goTo(star); if (lv === "InkSwamp") L.debug.skipIntro(); d.step(30);
      const g = L.debug.models()[key], name = star + 1 + " " + key;
      if (!star) {                             // coming near Luigi on his balcony rescues him; then he stands by the cart below
        const was = g.position.clone(); P.pos.copy(g.getWorldPosition(new V())); P.pos.addScaledVector(P.pos.clone().sub(active.center).normalize(), 0.3); P.vel.set(0, 0, 0);
        let still = 0; const last = new V(); for (let f = 0; f < 6000 && still < 60; f++) { last.copy(g.position); d.step(1); still = !Drama.locked && g.position.distanceTo(was) > 3 && g.position.distanceTo(last) < 1e-3 ? still + 1 : 0; }
        P.pos.addScaledVector(P.up, 0.1);
      }
      if (key === "toad" && star === 2) {   // out of his hut, on the ground by the start
        const n = P.pos.clone().addScaledVector(P.face, 4).sub(active.center).normalize(), q = L.query(active.center.clone().addScaledVector(n, active.radius + 0.3), 0.3);
        g.visible = true; g.position.copy(g.parent.worldToLocal(active.center.clone().addScaledVector(n, q.radius))); g.quaternion.setFromUnitVectors(new V(0, 1, 0), g.position.clone().normalize()); }
      const entry = () => L.folk().find(x => x[0] === g), F = () => g.getWorldPosition(new V());
      if (!entry()) { out[name] = { missing: true }; continue; }
      Crew.before();                         // his place, without the lean or the hop of what he feels (js/crew.js)
      const room = entry()[1] + 0.3, home = F(), up = home.clone().sub(active.center).normalize();
      const a0 = new V(1, 0, 0).cross(up).normalize(), b0 = new V().crossVectors(up, a0), R = { room, closest: 9, runs: 0, stuck: 0, slowest: 0, gave: 0, back: 0 };
      for (let i = 0; i < 8; i++) {
        const dir = a0.clone().multiplyScalar(Math.cos(i * Math.PI / 4)).addScaledVector(b0, Math.sin(i * Math.PI / 4));
        const start = home.clone().addScaledVector(dir, room + 1.6), end = home.clone().addScaledVector(dir, -room - 1);
        // only where there is ground to run on, on both sides
        const h0 = home.distanceTo(active.center) - active.radius, ok = p => { const n = p.clone().sub(active.center).normalize(), q = L.query(active.center.clone().addScaledVector(n, active.radius + h0 + 0.1), h0 + 0.1); return !q.blocked && Math.abs(q.radius - active.radius - h0) < 0.35; };
        if (![1.6, 0.9, -1].every(k => ok(home.clone().addScaledVector(dir, Math.sign(k) * (room + Math.abs(k)))))) continue;
        R.runs++;
        if (goes) { L.reset(); g.updateWorldMatrix(true, false); }
        P.pos.copy(start).addScaledVector(up, 0.05); P.vel.set(0, 0, 0); P.grounded = true; P.health = 3; P.invuln = 0; P.face.copy(dir).negate();
        let past = -1;
        for (let f = 0; f < 120; f++) {
          camDir.copy(dir).negate(); camDir.addScaledVector(P.up, -camDir.dot(P.up)).normalize();
          keys.KeyW = true; d.step(1);
          if (Drama.locked || F().distanceTo(home) > 1) { past = f; break; }
          R.closest = Math.min(R.closest, flatDist(P.pos, F(), up)); R.gave = Math.max(R.gave, flatDist(F(), home, up));
          if (P.pos.clone().sub(home).dot(dir) < -room * 0.6) { past = f; break; }
        }
        keys.KeyW = false;
        if (goes) { R.slowest = Math.max(R.slowest, past); continue; }
        if (past < 0) R.stuck++; else R.slowest = Math.max(R.slowest, past);
        P.pos.copy(home).addScaledVector(dir, 5).addScaledVector(up, 0.3); P.vel.set(0, 0, 0);
        for (let f = 0, n = 0; f < 2400 && n < 130; f++) { d.step(1); if (!Drama.locked) n++; }     // a scene stops the world, and him with it
        Crew.before();
        R.back = Math.max(R.back, flatDist(F(), home, up));
      }
      for (const k of ["closest", "gave", "back"]) R[k] = +R[k].toFixed(3);
      out[name] = R;
      if (goes) continue;
      // standing beside him: nobody moves; put inside him: out softly
      const dir = a0; P.pos.copy(home).addScaledVector(dir, room + 0.05).addScaledVector(up, 0.02); P.vel.set(0, 0, 0); d.step(4); const s0 = P.pos.clone(); d.step(60); R.pushed = +P.pos.distanceTo(s0).toFixed(3);
      P.pos.copy(home).addScaledVector(dir, 0.1).addScaledVector(up, 0.02); P.vel.set(0, 0, 0); let most = 0, was = P.pos.clone(); for (let f = 0; f < 60; f++) { d.step(1); most = Math.max(most, flatDist(P.pos, was, up)); was = P.pos.clone(); }
      R.softest = +most.toFixed(3); R.out = +(flatDist(P.pos, F(), up)).toFixed(2);
    }
    return out;
  }, FRIENDS);
  const [now, before] = await Promise.all([run(h.page), run(old.page)]);
  const all = Object.entries(now), stay = all.filter(([n]) => n[0] !== "2"), some = f => Object.fromEntries(all.map(([n, r]) => [n, f(r)]));
  c.ok("every friend can be met, from several sides", all.every(([, r]) => r.runs >= 4), some(r => r.missing ? "missing" : r.runs));
  c.ok("running straight at them he never goes into them", all.every(([, r]) => r.closest >= r.room - 0.05), some(r => [r.closest, "of", r.room]));
  c.ok("without it he went through them (the check sees it)", Object.values(before).filter(r => r.closest < 0.15).length >= 4, Object.fromEntries(Object.entries(before).map(([n, r]) => [n, r.closest])));
  c.ok("he goes round, never stuck (frames to be past)", all.every(([, r]) => !r.stuck && r.slowest < 90), some(r => [r.stuck, r.slowest]));
  c.ok("a friend steps aside a little and comes back", stay.every(([, r]) => r.gave > 0.05 && r.gave < 0.5 && r.back < 0.03), some(r => [r.gave, r.back]));
  c.ok("standing beside a friend nobody is pushed", stay.every(([, r]) => r.pushed < 0.05), some(r => r.pushed));
  c.ok("inside one, he comes out softly", stay.every(([, r]) => r.softest < 0.09 && r.out >= r.room - 0.05), some(r => [r.softest, r.out]));
  c.ok("no page errors", h.errors.length + old.errors.length === 0, h.errors.concat(old.errors));
  const failed = c.report();
  await Promise.all([h.close(), old.close()]);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
