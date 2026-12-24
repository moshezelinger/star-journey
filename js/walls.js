"use strict";
/* The hero's body stops at a wall, and he slides along it (issue #172).

   A level's query() answers for one point, the middle of his body: he went into every wall up to his
   axis (0.01 to 0.05 from it, while his belly reaches 0.24 ahead of it), and a step into a wall at any
   angle stopped him dead. Here the same question is asked on a circle of his own radius round him.
   What the wall takes is only the part of the step that goes into it; the part along it stays.
   Between two walls the pushes cancel, so a passage he can stand in he can walk through; a gap
   narrower than his body stops him.

     Walls.part(o)   inside the hero's step, after he moved and before the ground: o = { pos, prev, vel,
                     up, dt, r, hit(pos) (a wall at this point) }; returns how fast he ran into it
                     (Walls.n: the way out of it)

   A point query costs little and there are 16 of them, plus 3 for each that met a wall. No meshes.
   Switch: ?fx=-walls. Check: node tools/wall-check.js. */
const Walls = (() => {
  const N = 16, EASE = 1.5;             // directions round him; metres per second out of a wall he is already pressed into
  const V3 = THREE.Vector3;
  const _a = new V3(), _b = new V3(), _dir = new V3(), _at = new V3(), _n = new V3();
  function part(o) {
    if (!FX.walls || o.hit(o.prev)) return 0;        // already inside something: the step itself lets him walk out
    _a.set(o.up.y, o.up.z, o.up.x).cross(o.up).normalize(); _b.crossVectors(o.up, _a);
    _n.set(0, 0, 0);
    let sum = 0, deep = 0;
    for (let i = 0; i < N; i++) {
      const t = i / N * Math.PI * 2;
      _dir.copy(_a).multiplyScalar(Math.cos(t)).addScaledVector(_b, Math.sin(t));
      if (!o.hit(_at.copy(o.pos).addScaledVector(_dir, o.r))) continue;
      let free = 0, wall = o.r;
      for (let k = 0; k < 3; k++) { const m = (free + wall) / 2; if (o.hit(_at.copy(o.pos).addScaledVector(_dir, m))) wall = m; else free = m; }
      const d = o.r - free;
      _n.addScaledVector(_dir, -d); sum += d; deep = Math.max(deep, d);
    }
    if (!sum || _n.length() < 0.35 * sum) return 0;  // nothing there, or walls on both sides
    _n.normalize();
    const into = -o.vel.dot(_n);
    if (into <= 0) return 0;
    o.vel.addScaledVector(_n, into);
    o.pos.addScaledVector(_n, Math.min(deep, (into + EASE) * o.dt));
    return into;
  }
  return { part, n: _n };                            // n: out of the wall he met last
})();
