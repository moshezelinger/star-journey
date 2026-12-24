"use strict";
/* The hero leans his hands on what stops him (issue #172).

   When he keeps walking into a wall, a rock, a crate or a trunk, he used to stand before it with his
   arms down. Now both palms go to it, his body leans in, his feet keep pushing and his face strains;
   he lets go as soon as he turns, jumps, strikes or stops walking.

     Press.step(dt, o)   in the hero's step, after the walls: o = { on (he walks straight into it and his
                         hands are free), busy (his hands strike: they leave at once), n (out of the wall, js/walls.js), pos, up, hit(pos, h) (is there
                         something at this point that is higher than h above his feet) }
     Press.w             how much he leans, 0..1; Press.at: where his wrists are; Press.n
     Press.shove(T, dt, push, free)   a heavy thing that gives way: T = { s, l, half, mass, v }; push = where his
                         hands are and which way he pushes ({ s, l, ds, dl }) or null; free(s, l): may it stand
                         there. It starts slowly, by its mass, slides straight along one side, and stops
                         when he does. Returns how fast it moves. The level's push() calls it, and
                         Press.load (0..1) bends him further while it moves

   The palms look for the wall the way the walls do, with the level's own query(): up to 10 points a
   hand, and only while he leans. A low thing gets the hands lower. No meshes.
   Switch: ?fx=-press. Check: node tools/press-check.js. */
const Press = (() => {
  const V3 = THREE.Vector3;
  const AFTER = 0.14, GRACE = 0.1;              // seconds of pushing before the hands go up; a break this short does not count
  const HIGH = [0.84, 0.62, 0.42], SIDE = 0.19, REACH = 0.62, HAND = 0.075;
  const api = { w: 0, n: new V3(0, 0, 1), at: [new V3(), new V3()], high: 0, load: 0, step, shove, clear };
  const _p = new V3(), _side = new V3(), _go = new V3();
  let t = 0, off = 9;
  // how far the wall is along the way from p; -1: nothing there
  function far(o, p, h) {
    let free = 0, d = 0.1;
    for (; d <= REACH; d += 0.1) { if (o.hit(_p.copy(p).addScaledVector(_go, d), h)) break; free = d; }
    if (d > REACH) return -1;
    for (let k = 0; k < 4; k++) { const m = (free + d) / 2; if (o.hit(_p.copy(p).addScaledVector(_go, m), h)) d = m; else free = m; }
    return free;
  }
  const hand = [new V3(), new V3()];
  function step(dt, o) {
    off = o.on ? 0 : o.busy ? 9 : off + dt;
    t = off < GRACE && FX.press ? t + dt : 0;
    let found = false;
    if (t > AFTER) {
      if (o.on) { if (api.w < 0.02) api.n.copy(o.n); else api.n.lerp(o.n, Math.min(1, dt * 10)).normalize(); }
      _go.copy(api.n).addScaledVector(o.up, -api.n.dot(o.up)).normalize().negate();
      _side.crossVectors(o.up, _go).normalize();
      for (const h of HIGH) {
        const d = [far(o, hand[0].copy(o.pos).addScaledVector(_side, SIDE), h), far(o, hand[1].copy(o.pos).addScaledVector(_side, -SIDE), h)];
        if (d[0] < 0 && d[1] < 0) continue;                  // it is lower than that
        if (Math.min(d[0], d[1]) < 0 || Math.abs(d[0] - d[1]) > 0.2) d[0] = d[1] = d[0] < 0 ? d[1] : d[1] < 0 ? d[0] : Math.min(d[0], d[1]);   // a corner: both hands on this side of it
        for (const i of [0, 1]) {
          hand[i].addScaledVector(_go, d[i] - HAND).addScaledVector(o.up, h);
          if (api.w < 0.02) api.at[i].copy(hand[i]); else api.at[i].lerp(hand[i], Math.min(1, dt * 14));
        }
        api.high = h; found = true;
        break;
      }
    }
    api.w += ((found ? 1 : 0) - api.w) * Math.min(1, dt * (found ? 9 : o.busy ? 30 : 12));
    if (api.w < 0.005 && !found) api.w = 0;
  }
  const SPEED = 0.85;                            // metres a second for mass 1, once it moves
  function shove(T, dt, push, free) {
    let want = 0;
    if (push) {
      const alongS = Math.abs(push.ds) > Math.abs(push.dl), side = alongS ? Math.abs(push.l - T.l) : Math.abs(push.s - T.s), face = alongS ? Math.abs(push.s - T.s) : Math.abs(push.l - T.l);
      if (side < T.half + 0.1 && face < T.half + 0.35) { want = SPEED / T.mass; T.ds = alongS ? Math.sign(push.ds) : 0; T.dl = alongS ? 0 : Math.sign(push.dl); }
    }
    T.v += (want - T.v) * Math.min(1, dt * (want ? 2.4 / T.mass : 9));
    if (T.v < 0.02 && !want) T.v = 0;
    if (T.v > 0) {
      const s = T.s + T.ds * T.v * dt, l = T.l + T.dl * T.v * dt;
      if (free(s, l)) { T.s = s; T.l = l; } else T.v = 0;
    }
    api.load += (Math.min(1, T.v / SPEED) - api.load) * Math.min(1, dt * 6);
    return T.v;
  }
  function clear() { t = 0; off = 9; api.w = 0; api.load = 0; }
  return api;
})();
