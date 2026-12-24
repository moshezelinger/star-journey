"use strict";
/* The hero's body as something his hands can feel (issue #172).

   Before, a gesture was a direction for the upper arm and a bend for the elbow, and nothing knew where
   the head was: in fear both gloves went 0.14 into his face. Here the head and the torso get a shape:
   from a centre, how far the drawn surface is in every direction (a small table measured once from
   the model's own triangles, in the frame of the bone that carries them, so it moves with him).

     HeroBody.init(o)            once the model has loaded: { bones, frame, solveLimb }
     HeroBody.guard()            after a pose: a hand or forearm that ended inside comes out to the surface,
                                 the shoulder and the elbow solved again (two-bone IK), the wrist first
     HeroBody.touch(side, T, k)  a hand laid on his own head or body: T = { at, fingers, ... }

   Rotations only, no meshes. Check: node tools/body-check.js. */
const HeroBody = (() => {
  const LAT = 24, LON = 48;                    // the table's directions: 7.5 degrees apart
  const SKIN = 0.004;                          // how far off the surface a guarded hand stays (hero units)
  const SOFT = 0.012;                          // a glove this deep is a touch, and is left alone
  const GLOVE = 0.35;                          // from the wrist to the fingertips
  const ARMS = {
    R: { sign: -1, arm: "ArmR_026", elbow: "ElbowR_027", hand: "HandR_028", parts: ["ElbowR_027", "HandR_028", "Finger1R_029", "Finger2R_030", "Thumb1R_031", "Thumb2R_032"] },
    L: { sign: 1, arm: "ArmL_018", elbow: "ElbowL_019", hand: "HandL_020", parts: ["ElbowL_019", "HandL_020", "Finger1L_021", "Finger2L_022", "Thumb1L_023", "Thumb2L_024"] }
  };
  const POINTS = { Elbow: 9, Hand: 40, Finger1: 24, Finger2: 24, Thumb1: 8, Thumb2: 14 };   // sample points on each part of the arm
  const V3 = THREE.Vector3;
  let bones = null, frame = null, solve = null, shapes = null, ready = false;
  const _hq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _turn = new THREE.Quaternion(), _part = new THREE.Quaternion();

  // ---------- measuring the model, once ----------
  const _v = new V3(), _m = new THREE.Matrix4();
  // the drawn vertices in world space as he stands now, each with the bone that moves it most
  function surface(root) {
    const out = [];
    root.traverse(o => {
      if (!o.isSkinnedMesh) return;
      o.skeleton.update();
      const g = o.geometry, n = g.attributes.position.count, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array;
      const pts = [], owner = [];
      for (let i = 0; i < n; i++) {
        let b = 0, w = -1;
        for (let k = 0; k < 4; k++) if (sw[i * 4 + k] > w) { w = sw[i * 4 + k]; b = si[i * 4 + k]; }
        owner.push(o.skeleton.bones[b].name);
        _v.fromBufferAttribute(g.attributes.position, i);
        o.boneTransform(i, _v);
        pts.push(_v.clone().applyMatrix4(o.matrixWorld));
      }
      out.push({ pts, owner, index: g.index.array });
    });
    return out;
  }
  // distance along a ray from the origin to a triangle, or 0
  const _e1 = new V3(), _e2 = new V3(), _h = new V3(), _q = new V3();
  function rayHit(d, a, b, c) {
    _e1.subVectors(b, a); _e2.subVectors(c, a); _h.crossVectors(d, _e2);
    const det = _e1.dot(_h);
    if (Math.abs(det) < 1e-12) return 0;
    const f = 1 / det, u = -f * a.dot(_h);
    if (u < -1e-6 || u > 1 + 1e-6) return 0;
    _q.copy(a).negate().cross(_e1);
    const v = f * d.dot(_q);
    if (v < -1e-6 || u + v > 1 + 1e-6) return 0;
    return Math.max(0, f * _e2.dot(_q));
  }
  // a shape: the farthest drawn surface from `centre` (hero frame) in each direction, among the
  // triangles whose corners all belong to `mine` (no farther than `most`). A direction with no surface (the neck, the
  // arm holes) holds nothing.
  function shape(parts, boneName, centre, mine, most) {
    const bone = bones[boneName], inv = new THREE.Matrix4().copy(bone.matrixWorld).invert();
    const c = frame.localToWorld(new V3(...centre));
    // the axes of the table are the hero's own (x left, y up, z forward) as he stands at rest
    const fq = frame.getWorldQuaternion(new THREE.Quaternion()), size = frame.getWorldScale(new V3()).x;
    const toTable = new THREE.Matrix4().compose(c, fq, new V3(size, size, size)).invert();
    const tris = [];
    for (const { pts, owner, index } of parts) for (let i = 0; i < index.length; i += 3) {
      const t = [index[i], index[i + 1], index[i + 2]];
      if (t.every(j => mine.test(owner[j]))) tris.push(t.map(j => pts[j].clone().applyMatrix4(toTable)));
    }
    const r = new Float32Array((LAT + 1) * (LON + 1)), d = new V3();
    for (let i = 0; i <= LAT; i++) for (let j = 0; j <= LON; j++) {
      direction(i, j, d);
      let far = 0;
      for (const t of tris) far = Math.max(far, rayHit(d, t[0], t[1], t[2]));
      r[i * (LON + 1) + j] = Math.min(far, most || 1);
    }
    return { bone, r, fromBone: new THREE.Matrix4().multiplyMatrices(toTable, bone.matrixWorld), inv: new THREE.Matrix4(), out: new THREE.Matrix4() };
  }
  function direction(i, j, d) {
    const a = i / LAT * Math.PI, b = j / LON * Math.PI * 2;
    return d.set(Math.sin(a) * Math.sin(b), Math.cos(a), Math.sin(a) * Math.cos(b));
  }
  // how far the surface is in the unit direction d (table frame), between the four nearest entries
  function radius(S, d) {
    const a = Math.acos(Math.max(-1, Math.min(1, d.y))) / Math.PI * LAT;
    let b = Math.atan2(d.x, d.z) / (Math.PI * 2) * LON; if (b < 0) b += LON;
    const i = Math.min(LAT - 1, Math.floor(a)), j = Math.min(LON - 1, Math.floor(b)), u = a - i, v = b - j, w = LON + 1, r = S.r;
    return (r[i * w + j] * (1 - v) + r[i * w + j + 1] * v) * (1 - u) + (r[(i + 1) * w + j] * (1 - v) + r[(i + 1) * w + j + 1] * v) * u;
  }
  // points spread over the arm's surface: each the farthest from those already taken
  function spread(pts, n) {
    const out = [];
    if (!pts.length) return out;
    const c = pts.reduce((s, p) => s.add(p), new V3()).multiplyScalar(1 / pts.length), near = pts.map(p => p.distanceTo(c));
    for (let k = 0; k < Math.min(n, pts.length); k++) {
      let best = 0;
      if (k) for (let i = 1; i < pts.length; i++) { if (near[i] > near[best]) best = i; }
      else for (let i = 1; i < pts.length; i++) if (near[i] > near[best]) best = i;
      out.push(pts[best].clone());
      for (let i = 0; i < pts.length; i++) { const e = pts[i].distanceTo(pts[best]); near[i] = k ? Math.min(near[i], e) : e; }
    }
    return out;
  }
  function init(o) {
    bones = o.bones; frame = o.frame; solve = o.solveLimb;
    if (!bones.Head_011 || !bones.Spine1_09 || !bones.HandR_028) return;
    frame.updateWorldMatrix(true, false);
    frame.updateMatrixWorld(true);               // (a skinned mesh refreshes its bind matrix only here, not in updateWorldMatrix)
    const parts = surface(frame);
    shapes = {
      head: shape(parts, "Head_011", [0, 1.2, 0.01], /^(Head|Cap|Hair|Mouth|Must)/),
      torso: shape(parts, "Spine1_09", [0, 0.72, 0], /^(Skl_Root|_root|Hip|Spine|Leg)/, 0.32)      // with the top of the thighs
    };
    for (const side of ["R", "L"]) {
      const A = ARMS[side];
      A.points = [];
      for (const name of A.parts) {
        const inv = new THREE.Matrix4().copy(bones[name].matrixWorld).invert(), own = [];
        for (const { pts, owner } of parts) pts.forEach((p, i) => { if (owner[i] === name) own.push(p.clone().applyMatrix4(inv)); });
        A.points.push({ bone: bones[name], sleeve: /^Elbow/.test(name), pts: spread(own, POINTS[name.replace(/[LR]_.*/, "")]) });
      }
      // the glove, measured in the hand's own frame: the fingers along sign * X, the thumb on the -Y
      // side, the palm looking along -Z. The middle of the palm and the fingertips (fingers open)
      const inv = new THREE.Matrix4().copy(bones[A.hand].matrixWorld).invert(), k1 = bones[A.parts[2]].getWorldPosition(new V3()).applyMatrix4(inv);
      const reach = k1.length();
      let palm = 0, tip = 0;
      for (const { pts, owner } of parts) pts.forEach((p, i) => {
        if (!A.parts.slice(1, 4).includes(owner[i])) return;
        const q = p.clone().applyMatrix4(inv), along = q.x * A.sign;
        tip = Math.max(tip, along);
        if (along > reach * 0.35 && along < reach * 1.05) palm = Math.min(palm, q.z);
      });
      A.palm = new V3(A.sign * reach * 0.75, 0, palm);
      A.tips = new V3(A.sign * tip * 0.93, 0, 0.01);
      A.size = bones[A.hand].getWorldScale(new V3()).x / frame.getWorldScale(new V3()).x;
    }
    ready = true;
  }

  // ---------- keeping the hands out ----------
  const _p = new V3(), _d = new V3(), _push = new V3(), _s = new V3(), _e = new V3(), _w = new V3(), _t = new V3(), _pole = new V3(), _side = new V3(), _x = new V3(), _y = new V3();
  function refresh() {
    for (const n in shapes) {
      const S = shapes[n];
      S.bone.updateWorldMatrix(true, false);
      S.inv.copy(S.bone.matrixWorld).invert().premultiply(S.fromBone);      // world -> table
      S.out.copy(S.inv).invert();
    }
  }
  // how deep the deepest sample point of an arm is
  function deepest(A) {
    let most = 0;
    for (const { bone, pts, sleeve } of A.points) {
      bone.updateWorldMatrix(false, false);
      for (const local of pts) {
        _p.copy(local).applyMatrix4(bone.matrixWorld);
        for (const n in shapes) {
          const S = shapes[n];
          if (sleeve && n === "torso") continue;             // the sleeve lies against the body
          _d.copy(_p).applyMatrix4(S.inv);
          const far = _d.length();
          if (far < 1e-5 || far > 0.6) continue;
          const R = radius(S, _d.multiplyScalar(1 / far));
          if (R > 0 && R + SKIN - far > most) { most = R + SKIN - far; A.inside = n; }
        }
      }
    }
    return most;
  }
  // put the wrist at _t and the hand at _hq (world), the elbow toward _pole
  function place(arm, elbow, hand) {
    solve(arm, elbow, hand, _t, _pole, 1);
    elbow.updateWorldMatrix(true, false);
    hand.quaternion.copy(elbow.getWorldQuaternion(_pq).invert().multiply(_hq));
    arm.updateMatrixWorld(true);
  }
  // the side of the arm the elbow is on now, in _pole
  function elbowSide(arm, elbow, hand) {
    arm.getWorldPosition(_s); elbow.getWorldPosition(_e).sub(_s); hand.getWorldPosition(_w);
    _d.copy(_w).sub(_s).normalize();
    _pole.copy(_e).addScaledVector(_d, -_e.dot(_d));
    if (_pole.lengthSq() < 1e-8) _pole.set(0, -1, 0).transformDirection(frame.matrixWorld);
    return _pole.normalize();
  }
  let frameSize = 1;
  const last = { R: 0, L: 0 };                  // QA: how deep each arm was before the guard, this frame
  function guard() {
    last.R = last.L = 0;
    if (!ready) return;
    frame.updateWorldMatrix(true, true);
    frameSize = frame.getWorldScale(_s).x;
    refresh();
    for (const side of ["R", "L"]) {
      const A = ARMS[side], arm = bones[A.arm], elbow = bones[A.elbow], hand = bones[A.hand];
      let deep = last[side] = deepest(A);
      if (deep < SOFT) continue;
      // one way out for the whole push, so it does not jump from frame to frame: away from the middle
      // of the shape through the wrist, leaning to the arm's own side and to the front, so a hand
      // never comes out at the back of the neck or across the face
      const S = shapes[A.inside];
      elbowSide(arm, elbow, hand); hand.getWorldQuaternion(_hq);
      _push.copy(_w).applyMatrix4(S.inv).normalize().add(_side.set(A.sign * 0.6, 0, 0.6)).normalize().transformDirection(S.out);
      for (let i = 0; i < 12 && deep >= SOFT; i++) {
        // the arm is short: what the wrist cannot give, the hand gives by turning its fingers away
        if (i > 1) {
          _x.set(A.sign, 0, 0).applyQuaternion(_hq); _y.crossVectors(_x, _push);
          if (_y.lengthSq() > 1e-6) _hq.premultiply(_turn.setFromAxisAngle(_y.normalize(), Math.min(0.25, deep / GLOVE)));
        }
        _t.copy(_w.addScaledVector(_push, deep * frameSize));
        place(arm, elbow, hand);
        deep = deepest(A);
      }
    }
  }

  // ---------- a hand on his own head or body ----------
  // T.on: "head" (default) or "torso"; T.at: where on it, a direction from its middle in his own frame
  // (x left, y up, z forward); T.fingers: where the fingers point (laid flat along the surface;
  // T.flat 0: just as given); T.tips: the fingertips touch instead of the palm;
  // T.off: a gap off the surface; T.out: the palm away from the head (a shield); T.pole: where the
  // elbow points. k blends from the pose.
  const _n = new V3(), _f = new V3(), _z = new V3();
  // from one way of holding the hand to another, in _hq. Half a turn has no shortest way (palm on the
  // belly, then palm out), and it would change its mind on the road: such a turn goes through the
  // hand held as for a handshake
  const _mid = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
  function turnHand(A, S, from, to, k) {
    const half = clamp01((0.6 - Math.abs(from.dot(to))) / 0.35);
    _qa.copy(from).slerp(to, k);
    if (half > 0) {
      _x.set(0, 0.6, 0.8).multiplyScalar(A.sign).transformDirection(S.out); _z.set(A.sign, 0, 0).transformDirection(S.out);
      _y.crossVectors(_z, _x); _mid.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
      _qb.copy(from).slerp(_mid, k); _mid.slerp(to, k);
      _qa.slerp(_qb.slerp(_mid, k), half);
    }
    _hq.copy(_qa);
  }
  const clamp01 = x => Math.max(0, Math.min(1, x));
  function touch(side, T, k) {
    if (!ready || k <= 0) return;
    const A = ARMS[side], arm = bones[A.arm], elbow = bones[A.elbow], hand = bones[A.hand], S = shapes[T.on || "head"];
    frame.updateWorldMatrix(true, true);
    frameSize = frame.getWorldScale(_s).x;
    refresh();
    _n.set(T.at[0], T.at[1], T.at[2]).normalize();
    const far = radius(S, _n) + (T.off || 0);
    _t.copy(_n).multiplyScalar(far).applyMatrix4(S.out);                          // the place on the surface
    _n.transformDirection(S.out);                                                // out of the body there
    _f.set(T.fingers[0], T.fingers[1], T.fingers[2]).transformDirection(S.out);
    // the palm faces the surface, the fingers along it
    _f.addScaledVector(_n, -_f.dot(_n) * (T.flat === undefined ? 1 : T.flat)).normalize();
    _x.copy(_f).multiplyScalar(A.sign);
    _z.copy(_n).addScaledVector(_f, -_n.dot(_f)).normalize();                      // the back of the hand looks out
    if (T.out) _z.negate();                                                       // or the palm does
    _y.crossVectors(_z, _x);
    _m.makeBasis(_x, _y, _z);
    _hq.setFromRotationMatrix(_m);
    // the wrist: back from the touching point by the hand's own shape
    _p.copy(T.tips ? A.tips : A.palm).multiplyScalar(A.size * frameSize).applyQuaternion(_hq);
    _t.sub(_p);
    // on the way there the wrist goes round the shape, not through it: its direction from the middle
    // turns and its distance changes, instead of the joints turning on their own
    if (k < 1) {
      elbowSide(arm, elbow, hand); hand.getWorldQuaternion(_pq);
      turnHand(A, S, _pq, _hq, k);
      _w.applyMatrix4(S.inv); _t.applyMatrix4(S.inv);
      const from = _w.length(), to = _t.length();
      _turn.setFromUnitVectors(_w.normalize(), _t.normalize());
      _t.copy(_w).applyQuaternion(_part.set(0, 0, 0, 1).slerp(_turn, k)).multiplyScalar(from + (to - from) * k).applyMatrix4(S.out);
      // past his own shoulder, in front of it: a wrist cannot fold into the joint
      const near = 0.17 - _s.distanceTo(_t) / frameSize;
      if (near > 0) _t.addScaledVector(_x.set(A.sign * 0.3, 0, 1).transformDirection(frame.matrixWorld), near * frameSize);
      _pole.lerp(_x.set(...(T.pole || [A.sign * 0.7, -1, -0.1])).transformDirection(frame.matrixWorld), k).normalize();
    } else _pole.set(...(T.pole || [A.sign * 0.7, -1, -0.1])).transformDirection(frame.matrixWorld);
    place(arm, elbow, hand);
  }
  return { init, guard, touch, get ready() { return ready; }, last,
    // QA: how far the drawn surface is from the middle of a shape in a direction (hero frame)
    radius: (name, d) => radius(shapes[name], _n.set(...d).normalize()) };
})();
