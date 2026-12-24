"use strict";
/* The hero and his friends do not pass through each other (issue #172).

   Before, he walked straight through them. A level lists the friends standing there now (folk():
   [[object, radius, height, give], ...]), each an upright cylinder on its own spot. A step into one
   stops at the surface and turns along it, so a hero who runs straight at a friend goes round him;
   the friend gives way a little, stepping aside, and comes back. Nobody is ever stuck: where a
   wall leaves no room round the friend, the hero passes as before.

     Folk.part(o)          inside the hero's step, after he moved and before the ground: o = { list, pos,
                           prev, vel, up, dt, r (his radius), free(pos) (no wall there) }
     Folk.settle(list, dt) after the level placed the friends: the steps aside laid on their places
     Folk.bump             0 to 1: he has just run into somebody (his face shows it)

   No meshes. Switch: ?fx=-folk. Check: node tools/folk-check.js. */
const Folk = (() => {
  const EASE = 2.6;                     // metres per second out of a friend he is already inside (a talk that ended, one who walked onto him)
  const state = new Map();              // object -> { off, put, side, seen }
  const V3 = THREE.Vector3;
  const _f = new V3(), _d = new V3(), _n = new V3(), _s = new V3(), _v = new V3(), _was = new V3(), _q = new THREE.Quaternion();
  let bump = 0, touching = null;
  function of(g) {
    let S = state.get(g);
    if (!S) state.set(g, S = { off: new V3(), put: new V3(1e9, 0, 0), side: 0, t: 0 });
    return S;
  }
  const flat = (v, up) => v.addScaledVector(up, -v.dot(up));
  function part(o) {
    touching = null;
    if (!FX.folk || !o.list) return;
    for (const [g, r, h, give] of o.list) {
      if (!g.visible || !g.parent) continue;
      g.updateWorldMatrix(true, false);
      _f.setFromMatrixPosition(g.matrixWorld);
      _d.subVectors(o.pos, _f);
      const S = of(g), high = _d.dot(o.up), room = r + o.r;
      if (high > h || high < -h) { S.side = 0; continue; }
      const dist = flat(_d, o.up).length();
      if (dist >= room) { if (dist > room + 0.4) S.side = 0; continue; }
      const before = flat(_was.subVectors(o.prev, _f), o.up).length();
      flat(_v.copy(o.vel), o.up);
      const speed = _v.length();
      if (dist > 1e-3) _n.copy(_d).multiplyScalar(1 / dist);
      else if (speed > 0.1) _n.copy(_v).multiplyScalar(-1 / speed);
      else _n.set(o.up.y, o.up.z, o.up.x).cross(o.up).normalize();
      _s.crossVectors(o.up, _n);
      const into = Math.max(0, -_v.dot(_n)), along = _v.dot(_s);
      touching = g;
      // which way round: the way he leans, and the same one as long as they touch
      if (!S.side) S.side = Math.abs(along) > 0.03 * speed ? Math.sign(along) : 1;
      // out by as much as this step took him in; what he was in before it (a talk that ended, a friend
      // who walked onto him) goes slowly
      const out = Math.min(room - dist, Math.max(0, before - dist) + EASE * o.dt);
      let done = false;
      for (let i = 0; i < 2 && !done; i++) {
        const go = into * (0.3 + 0.5 * into / (speed || 1)) * o.dt * S.side;
        _was.copy(o.pos).addScaledVector(_n, out).addScaledVector(_s, go);
        done = o.free(_was);
        if (done) o.pos.copy(_was); else S.side = -S.side;
      }
      if (done) o.vel.addScaledVector(_n, into);       // the step into him is gone, the one along him stays
      if (speed > 3 && S.t <= 0) bump = Math.max(bump, Math.min(1, into / 7));
      S.t = 0.5;
      // he makes way: a step back and to the other side
      if (give && into > 0.5) S.off.addScaledVector(_n, -into * 0.22 * o.dt).addScaledVector(_s, -into * 0.3 * o.dt * S.side).clampLength(0, give);
    }
  }
  function settle(list, dt) {
    bump = Math.max(0, bump - dt * 1.8);
    if (!FX.folk || !list) return;
    for (const [g] of list) {
      const S = state.get(g);
      if (!S || !g.parent) continue;
      S.t = Math.max(0, S.t - dt);
      // a level that places him every frame wrote his own spot; one that does not left ours
      if (g.position.distanceToSquared(S.put) < 1e-10) g.position.sub(S.local);
      if (S.t <= 0) S.off.multiplyScalar(Math.max(0, 1 - 2.2 * dt));
      if (S.off.lengthSq() < 1e-6) { S.off.set(0, 0, 0); S.put.set(1e9, 0, 0); continue; }
      S.local = (S.local || new V3()).copy(S.off).applyQuaternion(g.parent.getWorldQuaternion(_q).invert()).divideScalar(g.parent.getWorldScale(_s).x);
      g.position.add(S.local); S.put.copy(g.position);
    }
  }
  function clear() { state.clear(); bump = 0; touching = null; }
  return { part, settle, clear, get bump() { return bump; }, get touching() { return touching; }, offset: g => { const S = state.get(g); return S ? S.off.length() : 0; } };
})();
