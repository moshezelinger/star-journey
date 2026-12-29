"use strict";

/* ============================================================
   Characters built in code (Moshe, November 2026: "improve them with what the game already
   has, without a GLB for each character").

   Every character here is an original design for this game. Each fills the role of a
   character in the story (the brother, the mushroom walker, the winged turtle, the basalt
   beetle, the mine monkeys, the young villain, the ink squid, the big ape, the dinosaur, the
   mushroom friend, the swamp snapper) and keeps the parts and sizes the level code moves,
   but none of them copies an existing character.

   How they stay cheap (docs/performance-rules.md):
   - A character is a few rigid parts (body, head, each arm, each leg). Every part is ONE mesh:
     its spheres, limbs and tubes are merged into one geometry and coloured per vertex, so a
     character costs 4 to 8 draw calls instead of 10 to 30.
   - Three materials are shared by every character (matte, gloss, lit). Parts the level code
     changes at run time (the lantern glass, the brush tip, the glowing cracks) keep their own.
   - Animation is a handful of rotations per frame: blinking (the eye part squashes flat),
     breathing, a walk cycle driven by how fast the character actually moves in the world,
     and small extras (a swaying tail, pulsing tentacles, a snapping jaw).
   Characters.update(dt) runs once per frame from index.html.
   ============================================================ */
const Characters = (() => {
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const live = [];            // every character built, for update()
  let time = 0;

  // ---------- shared materials ----------
  let MAT = null;
  function mats() {
    if (MAT) return MAT;
    MAT = {
      matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 }),
      gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0 }),
      lit: new THREE.MeshBasicMaterial({ vertexColors: true })        // glows: lamps, spots, dazed stars
    };
    return MAT;
  }

  // ---------- transforms ----------
  const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new V3(), _s = new V3();
  function matrix(o) {
    o = o || {};
    const at = o.at || [0, 0, 0], rot = o.rot || [0, 0, 0], s = o.size === undefined ? 1 : o.size;
    _p.set(at[0], at[1], at[2]);
    _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], o.order || "XYZ"));
    if (typeof s === "number") _s.set(s, s, s); else _s.set(s[0], s[1], s[2]);
    return new THREE.Matrix4().compose(_p, _q, _s);
  }
  const UNIT = new Map();
  function unit(key, make) { let g = UNIT.get(key); if (!g) { g = make(); UNIT.set(key, g); } return g; }

  // a tube along a smooth curve, its radius going from r0 to r1 (tails, tentacles, stems)
  function tubeGeometry(points, r0, r1, segs, rad) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new V3(p[0], p[1], p[2])));
    const fr = curve.computeFrenetFrames(segs, false);
    const pos = [], nrm = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs, P = curve.getPointAt(u), r = r0 + (r1 - r0) * u;
      const N = fr.normals[i], B = fr.binormals[i];
      for (let j = 0; j <= rad; j++) {
        const a = j / rad * Math.PI * 2, c = -Math.cos(a), s = Math.sin(a);
        const n = new V3().addScaledVector(N, c).addScaledVector(B, s).normalize();
        pos.push(P.x + r * n.x, P.y + r * n.y, P.z + r * n.z); nrm.push(n.x, n.y, n.z);
      }
    }
    for (let i = 0; i < segs; i++) for (let j = 0; j < rad; j++) {
      const a = i * (rad + 1) + j, b = (i + 1) * (rad + 1) + j, c = b + 1, d = a + 1;
      idx.push(a, b, d, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    g.setIndex(idx);
    return { geo: g, start: curve.getPointAt(0), end: curve.getPointAt(1) };
  }

  // fewer triangles for small shapes: a nose gets 6 segments, a head 18
  function sizeOf(o) { const s = o && o.size !== undefined ? o.size : 1; return typeof s === "number" ? s : Math.max(s[0], s[1], s[2]); }
  function segs(o, hk) {
    const w = clamp(Math.round(3 + sizeOf(o) * 44), 6, 18);
    return [w, clamp(Math.round(w * hk), 3, 10)];
  }

  // ---------- a rigid part: many shapes, one mesh per material kind ----------
  // color: a hex number, or a function (p, local) -> hex, where p is the vertex in the part's
  // space and local is the vertex in the shape's own unit space (for stripes, spots, gradients).
  class Part {
    constructor() { this.items = []; this.stack = [new THREE.Matrix4()]; }
    get top() { return this.stack[this.stack.length - 1]; }
    within(o, fn) { this.stack.push(this.top.clone().multiply(matrix(o))); fn(this); this.stack.pop(); return this; }
    add(geo, color, o, m) {
      o = o || {};
      this.items.push({ geo, color, m: this.top.clone().multiply(m || matrix(o)), kind: o.mat || o.kind || "matte" });
      return this;
    }
    ball(color, o) { const sg = (o && o.seg) || segs(o, 0.62); return this.add(unit("s" + sg, () => new THREE.SphereGeometry(1, sg[0], sg[1])), color, o); }
    dome(color, o) { const sg = (o && o.seg) || segs(o, 0.35); return this.add(unit("d" + sg, () => new THREE.SphereGeometry(1, sg[0], sg[1], 0, Math.PI * 2, 0, Math.PI / 2)), color, o); }
    bowl(color, o) { const sg = (o && o.seg) || segs(o, 0.35); return this.add(unit("b" + sg, () => new THREE.SphereGeometry(1, sg[0], sg[1], 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), color, o); }
    cyl(color, o) {          // radius 1, height 1, centred; o.taper = top radius / bottom radius
      const t = (o && o.taper !== undefined) ? o.taper : 1, n = (o && o.sides) || 14;
      return this.add(unit("c" + t + "," + n, () => new THREE.CylinderGeometry(t, 1, 1, n)), color, o);
    }
    cone(color, o) { const n = (o && o.sides) || 12; return this.add(unit("k" + n, () => new THREE.ConeGeometry(1, 1, n)), color, o); }
    box(color, o) { return this.add(unit("box", () => new THREE.BoxGeometry(1, 1, 1)), color, o); }
    torus(color, o) {        // ring radius 1 in the XY plane; o.tube = tube radius, o.arc
      const tube = (o && o.tube) || 0.2, arc = (o && o.arc) || Math.PI * 2;
      const n = clamp(Math.round((8 + sizeOf(o) * 30) * arc / (Math.PI * 2)), 5, 22);
      return this.add(unit("t" + tube + "," + arc + "," + n, () => new THREE.TorusGeometry(1, tube, 6, n, arc)), color, o);
    }
    // the profile may run either way round: it is turned counter-clockwise in (r, y) so the
    // surface faces out
    lathe(profile, color, o) {
      const seg = (o && o.seg) || 24;
      let area = 0;
      for (let i = 0; i < profile.length; i++) { const [r0, y0] = profile[i], [r1, y1] = profile[(i + 1) % profile.length]; area += r0 * y1 - r1 * y0; }
      const pts = area < 0 ? profile.slice().reverse() : profile;
      return this.add(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), color, o);
    }
    star(color, o) {
      return this.add(unit("star", () => {
        const sh = new THREE.Shape();
        for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.42 : 1; sh[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.35, bevelEnabled: false }); g.translate(0, 0, -0.175); return g;
      }), color, o);
    }
    // a rounded limb from a to b, radius r0 at a and r1 at b
    limb(a, b, r0, r1, color, o) {
      const A = new V3(a[0], a[1], a[2]), Bv = new V3(b[0], b[1], b[2]);
      const d = Bv.clone().sub(A), len = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize());
      const m = new THREE.Matrix4().compose(A.clone().add(Bv).multiplyScalar(0.5), q, new V3(1, len, 1));
      const sides = (o && o.sides) || clamp(Math.round(6 + Math.max(r0, r1) * 40), 6, 14);
      this.add(new THREE.CylinderGeometry(r1, r0, 1, sides, 1, true), color, o, m);
      if (!(o && o.noEnds)) {
        this.ball(color, Object.assign({}, o, { at: a, size: r0, seg: segs({ size: r0 * 0.8 }, 0.62) }));
        this.ball(color, Object.assign({}, o, { at: b, size: r1, seg: segs({ size: r1 * 0.8 }, 0.62) }));
      }
      return this;
    }
    tube(points, r0, r1, color, o) {
      const t = tubeGeometry(points, r0, r1, (o && o.segs) || 12, (o && o.sides) || 7);
      this.add(t.geo, color, Object.assign({}, o, { at: [0, 0, 0], rot: [0, 0, 0], size: 1 }));
      if (!(o && o.noEnds)) {
        this.ball(color, Object.assign({}, o, { at: [t.start.x, t.start.y, t.start.z], size: r0, seg: null }));
        this.ball(color, Object.assign({}, o, { at: [t.end.x, t.end.y, t.end.z], size: r1, seg: null }));
      }
      return this;
    }
    // merge everything into one mesh per material and add them to parent
    build(parent, opts) {
      const M = mats(), groups = new Map(), col = new THREE.Color(), lp = new V3(), pp = new V3();
      for (const it of this.items) {
        let g = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone();
        const local = g.attributes.position.array.slice();
        g.applyMatrix4(it.m);
        const n = g.attributes.position.count, c = new Float32Array(n * 3), P = g.attributes.position.array;
        for (let i = 0; i < n; i++) {
          if (typeof it.color === "function") {
            pp.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); lp.set(local[i * 3], local[i * 3 + 1], local[i * 3 + 2]);
            col.set(it.color(pp, lp));
          } else col.set(it.color);
          c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
        }
        g.setAttribute("color", new THREE.BufferAttribute(c, 3));
        if (!groups.has(it.kind)) groups.set(it.kind, []);
        groups.get(it.kind).push(g);
      }
      const meshes = [];
      for (const [kind, geos] of groups) {
        let n = 0; for (const g of geos) n += g.attributes.position.count;
        const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), clr = new Float32Array(n * 3);
        let k = 0;
        for (const g of geos) {
          pos.set(g.attributes.position.array, k * 3); nrm.set(g.attributes.normal.array, k * 3); clr.set(g.attributes.color.array, k * 3);
          k += g.attributes.position.count; g.dispose();
        }
        const bg = new THREE.BufferGeometry();
        bg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        bg.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
        bg.setAttribute("color", new THREE.BufferAttribute(clr, 3));
        bg.computeBoundingSphere();
        const material = typeof kind === "string" ? M[kind] : kind;
        const mesh = new THREE.Mesh(bg, material);
        mesh.castShadow = !(opts && opts.noShadow) && kind !== "lit";
        parent.add(mesh); meshes.push(mesh);
      }
      return meshes.length === 1 ? meshes[0] : meshes;
    }
  }
  function part() { return new Part(); }
  function group(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); if (parent) parent.add(g); return g; }
  // a limb on its own joint: the pivot sits at `at`, and fn draws the limb in the coordinates of
  // the parent (the same numbers it had when it was merged into the body), so splitting a limb
  // off a body does not move it. j is the joint the level may turn, sw the inner swing the walk
  // cycle turns, so the two never fight.
  function joint(parent, at, fn) {
    const j = group(parent, at[0], at[1], at[2]), sw = group(j);
    const p = part();
    p.within({ at: [-at[0], -at[1], -at[2]] }, fn);
    p.build(sw);
    return { j, sw };
  }

  // ---------- colour helpers ----------
  const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(k, 0, 1)).getHex();
  function hash(x, y, z) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }

  // ---------- faces ----------
  // A pair of eyes in their own part, so a blink can squash them flat. The group sits on the
  // line through both eye centres; its scale.y goes to ~0.1 and back.
  function eyes(parent, o) {
    const g = group(parent, 0, o.y, o.z);
    const p = part(), ir = o.rx * (o.iris2 || 0.62), dy = -o.ry * 0.06;
    for (const sx of [-1, 1]) {
      p.within({ at: [sx * o.gap, 0, 0], rot: [o.tilt || 0, sx * (o.yaw === undefined ? 0.3 : o.yaw), 0] }, () => {
        p.ball(o.white || 0xfffcf4, { size: [o.rx, o.ry, o.rz], kind: "gloss", seg: [12, 9] });
        p.ball(o.iris, { at: [o.look || 0, dy, o.rz * 0.74], size: [ir, ir * 1.12, ir * 0.5], kind: "gloss", seg: [12, 8] });
        const ps = o.pupil || [0.52, 0.6];
        p.ball(0x15101c, { at: [o.look || 0, dy, o.rz * 0.86], size: [ir * ps[0], ir * ps[1], ir * 0.42], kind: "gloss", seg: [10, 6] });
        p.ball(0xffffff, { at: [(o.look || 0) + ir * 0.32, dy + ir * 0.38, o.rz * 1.0], size: ir * 0.22, kind: "gloss", seg: [6, 4] });
      });
    }
    p.build(g, { noShadow: true });
    return g;
  }
  // ---------- faces that feel (issue #172) ----------
  // The brows and the mouth in one mesh of their own (one draw call), moved vertex by vertex, and
  // only while the face changes. A face is: raise (brows up), tilt (1 worried, the inner ends up;
  // -1 angry), one (the right brow higher), bend (0 the smile he was built with, 1 turned down),
  // open (the mouth), eye (how open the eyes are, 1 as built).
  //   spec: { brow: [x, y], skin: { c, r } (the ball the mouth slides on), mouth: [x, y, half width],
  //           lift [up, down], turn [worried, angry], drop (this face's sizes for raise, tilt and bend), brows(part, side), lips(part), hole(part) }
  const FACES = {
    rest:     { raise: 0, tilt: 0, one: 0, bend: 0, open: 0, eye: 1 },
    joy:      { raise: 0.6, tilt: 0.15, one: 0, bend: -0.25, open: 0.55, eye: 0.92 },
    worry:    { raise: 0.3, tilt: 1, one: 0, bend: 0.9, open: 0, eye: 1 },
    fear:     { raise: 0.9, tilt: 1, one: 0, bend: 0.9, open: 0.6, eye: 1.18 },
    surprise: { raise: 1, tilt: 0.25, one: 0, bend: 0.45, open: 0.9, eye: 1.2 },
    think:    { raise: 0, tilt: 0.1, one: 1, bend: 0.6, open: 0, eye: 0.88 },
    focus:    { raise: -0.35, tilt: -0.6, one: 0, bend: 0.4, open: 0, eye: 0.85 },
    strain:   { raise: -0.5, tilt: -0.5, one: 0, bend: 0.8, open: 0.25, eye: 0.6 },
    anger:    { raise: -0.5, tilt: -1, one: 0, bend: 0.9, open: 0.1, eye: 0.82 }
  };
  // The same faces on a model whose face is one piece with his head (the mushroom friend: he laughed
  // in every scene). The points of the mouth and of the eyes move in the model's own rest space, only
  // while the face changes; nothing is added to draw and the file is untouched. As the smile turns
  // over the mouth closes, unless the feeling opens it; the eyes tilt where the others move a brow
  // (worried: their tops lean in).
  function faceOfModel(c, mesh, S) {
    const A = mesh.geometry.attributes.position, U = mesh.geometry.attributes.uv;
    if (!U) return;
    const inBox = (b, i) => U.getX(i) > b[0] && U.getX(i) < b[2] && U.getY(i) > b[1] && U.getY(i) < b[3];
    const eyes = S.eyes.map(() => ({ at: [], c: new V3() })), skin = [], [mx, my, w] = S.mouth;
    for (let i = 0; i < A.count; i++) {
      const x = A.getX(i), y = A.getY(i), z = A.getZ(i), e = S.eyes.findIndex(b => inBox(b, i));
      if (e >= 0) { eyes[e].at.push(i, x, y, z); eyes[e].c.x += x; eyes[e].c.y += y; eyes[e].c.z += z; continue; }
      const tongue = inBox(S.tongue, i);
      if (z < S.skin.c[2] || y > S.skin.c[1] + S.skin.r[1] || y < S.skin.c[1] - S.skin.r[1]) continue;
      const u = (x - mx) / w, v = (y - my - S.smile * 0.2) / (S.smile * 0.85), far = Math.hypot(u, v);
      const k = tongue ? 1 : 1 - THREE.MathUtils.smoothstep(far, 1.1, 3);
      if (k > 0) skin.push(i, x, y, z, k, tongue ? 1 : 0);
    }
    for (const e of eyes) {
      if (!e.at.length) return;
      e.c.multiplyScalar(4 / e.at.length); e.side = Math.sign(e.c.x - mx);
      e.n = new V3((e.c.x - S.skin.c[0]) / S.skin.r[0] ** 2, (e.c.y - S.skin.c[1]) / S.skin.r[1] ** 2, (e.c.z - S.skin.c[2]) / S.skin.r[2] ** 2).normalize();   // out of the head
      e.up = new V3(0, 1, 0).addScaledVector(e.n, -e.n.y).normalize(); e.across = new V3().crossVectors(e.up, e.n);
    }
    A.usage = THREE.DynamicDrawUsage;
    const eyeG = new THREE.Object3D();                              // a blink squashes it, as the eyes of the others
    c.face = { mesh, eyeG, spec: S, eyes, skin, now: Object.assign({}, FACES.rest), drawn: null, name: "rest", drawnN: 0, draw: drawModelFace };
    addBlink(c, eyeG);
    c.face.drawn = Object.assign({ lid: 1 }, c.face.now);
  }
  const _f = new THREE.Vector3();
  function drawModelFace(F) {
    const S = F.spec, q = F.now, A = F.mesh.geometry.attributes.position, V = A.array, [mx, my, w] = S.mouth, lid = F.eyeG.scale.y;
    const deep = (x, y) => { const a = (x - S.skin.c[0]) / S.skin.r[0], b = (y - S.skin.c[1]) / S.skin.r[1]; return S.skin.r[2] * Math.sqrt(Math.max(0.05, 1 - a * a - b * b)); };
    const turned = clamp(q.bend * 2.5, 0, 1), laugh = F.talking ? 0.25 + 1.4 * q.open : 1 + 0.25 * clamp(-q.bend, 0, 1);
    const gap = laugh + (0.04 + 1.1 * q.open - laugh) * turned, wide = 1 - 0.32 * turned - 0.16 * turned * clamp(q.open, 0, 1);
    for (let j = 0; j < F.skin.length; j += 6) {
      const i = F.skin[j] * 3, x = F.skin[j + 1], y = F.skin[j + 2], k = F.skin[j + 4], u = clamp((x - mx) / w, -1, 1), uu = u * u;
      const half = S.gap * Math.max(0.4, 1 - uu), line = my + S.smile * uu;
      const nx = x + (clamp(x, mx - w, mx + w) - mx) * (wide - 1) * k;
      const ny = y + (S.smile * -1.45 * q.bend * (uu - 0.4) + (gap - 1) * clamp(y - line, -half, half)) * k;
      V[i] = nx; V[i + 1] = ny; V[i + 2] = F.skin[j + 3] + deep(nx, ny) - deep(x, y) - (F.skin[j + 5] ? 0.07 * clamp(1 - gap, 0, 1) : 0);
    }
    // an eye turns whole on the skin, about the line out of the head, so it stays the shape it is
    for (const e of F.eyes) {
      const a = e.side * q.tilt * 0.5, C = Math.cos(a), N = Math.sin(a), up = 0.008 * q.raise + 0.006 * q.one * -e.side, off = 0.004 * Math.min(1, Math.abs(q.tilt) + Math.abs(q.raise));
      for (let j = 0; j < e.at.length; j += 4) {
        const i = e.at[j] * 3;
        _f.set(e.at[j + 1], e.at[j + 2], e.at[j + 3]).sub(e.c);
        const s0 = _f.dot(e.across) * (1 + (q.eye - 1) * 0.6), t0 = _f.dot(e.up) * lid, n0 = _f.dot(e.n) + off;
        _f.copy(e.c).addScaledVector(e.across, s0 * C - t0 * N).addScaledVector(e.up, s0 * N + t0 * C + up).addScaledVector(e.n, n0);
        V[i] = _f.x; V[i + 1] = _f.y; V[i + 2] = _f.z;
      }
    }
    A.needsUpdate = true;
    F.drawn = Object.assign({ lid }, q); F.drawnN++;
  }
  // what a gesture says about how he feels, when nobody names it
  const FEELS = { wave: "joy", up: "joy", fist: "focus", shy: "worry", heave: "strain", flail: "fear", cower: "fear" };
  const FKEYS = Object.keys(FACES.rest);
  function features(c, head, eyeG, spec) {
    const tmp = group(), ranges = [];
    let n = 0;
    const take = (tag, fn) => {
      const p = part(); fn(p);
      const m = p.build(tmp, { noShadow: true });
      ranges.push({ tag, from: n, to: n += m.geometry.attributes.position.count, geo: m.geometry });
    };
    for (const s of [-1, 1]) take(s, p => spec.brows(p, s));
    take("lips", spec.lips); take("hole", spec.hole);
    const all = name => { const out = new Float32Array(n * 3); for (const r of ranges) out.set(r.geo.attributes[name].array, r.from * 3); return out; };
    const geo = new THREE.BufferGeometry();
    for (const name of ["position", "normal", "color"]) geo.setAttribute(name, new THREE.BufferAttribute(all(name), 3));
    for (const r of ranges) r.geo.dispose();
    geo.attributes.position.usage = THREE.DynamicDrawUsage;
    geo.computeBoundingSphere(); geo.boundingSphere.radius *= 1.3;
    const mesh = new THREE.Mesh(geo, mats().matte);
    head.add(mesh);
    c.face = { mesh, eyeG, spec, ranges, rest: all0(geo), now: Object.assign({}, FACES.rest), drawn: null, name: "rest", drawnN: 0 };
    drawFace(c.face);
  }
  const all0 = geo => geo.attributes.position.array.slice();
  function drawFace(F) {
    const S = F.spec, w = F.now, A = F.mesh.geometry.attributes.position, V = A.array, R = F.rest;
    const deep = (x, y) => { const a = (x - S.skin.c[0]) / S.skin.r[0], b = (y - S.skin.c[1]) / S.skin.r[1]; return S.skin.r[2] * Math.sqrt(Math.max(0.05, 1 - a * a - b * b)); };
    for (const r of F.ranges) for (let i = r.from * 3; i < r.to * 3; i += 3) {
      let x = R[i], y = R[i + 1], z = R[i + 2];
      if (r.tag === -1 || r.tag === 1) {
        const a = -r.tag * w.tilt * (w.tilt < 0 ? S.turn[1] : S.turn[0]), dx = x - r.tag * S.brow[0], dy = y - S.brow[1];
        x = r.tag * S.brow[0] + dx * Math.cos(a) - dy * Math.sin(a);
        y = S.brow[1] + dx * Math.sin(a) + dy * Math.cos(a) + (w.raise < 0 ? S.lift[1] : S.lift[0]) * w.raise + S.lift[0] * (r.tag === 1 ? w.one : -0.6 * w.one);
      } else {
        const x0 = x, y0 = y, u = (x - S.mouth[0]) / S.mouth[2];
        if (r.tag === "hole") { y = S.mouth[1] + (y - S.mouth[1]) * (0.05 + w.open) - S.drop * 0.25 * w.open; x = S.mouth[0] + (x - S.mouth[0]) * (0.75 + 0.25 * w.open); z -= (1 - Math.min(1, w.open * 4)) * S.skin.r[2] * 0.25; }
        else y -= S.drop * 0.55 * w.open;                        // the lower lip goes down with the jaw
        y += w.bend * S.drop * (0.55 - u * u);
        z += deep(x, y) - deep(x0, y0);                          // along the skin, not off it
      }
      V[i] = x; V[i + 1] = y; V[i + 2] = z;
    }
    A.needsUpdate = true;
    F.drawn = Object.assign({}, w); F.drawnN++;
  }
  // whoever speaks in a bubble moves his mouth and shows what his line feels (js/dialogue.js)
  let speaking = null;
  function speaker(s) { speaking = s && s.obj ? s : null; }
  function feel(c, dt) {
    const F = c.face, want = F.want || (F.want = {});
    Object.assign(want, FACES.rest); F.name = "rest";
    const lay = (name, k) => { const f = FACES[name]; if (!f || k <= 0.01) return; if (k > 0.5) F.name = name; for (const q of FKEYS) want[q] += (f[q] - want[q]) * k; };
    if (c.act && c.act.face) lay(c.act.face, c.act.faceK);
    if (c.gest) for (const G of c.gest) if (FEELS[G.name]) lay(FEELS[G.name], G.k);
    lay("joy", c.cheerE || 0);
    let mine = false;
    if (speaking) for (let p = c.root; p; p = p.parent) if (p === speaking.obj) { mine = true; break; }
    if (mine && speaking.feel) lay(speaking.feel, 1);
    if (c.startleT > 0 && !gestureK(c, "cower")) lay("surprise", c.startleE || 0);
    if (mine && speaking.talking) want.open = Math.max(want.open * 0.6, 0.12) + 0.4 * Math.abs(Math.sin(time * 11 + 1.3 * Math.sin(time * 5.3)));
    const k = Math.min(1, dt * 9), lips = mine && speaking.talking ? Math.min(1, dt * 26) : k;      // talking lips are quicker than a feeling
    let moved = 0;
    for (const q of FKEYS) { F.now[q] += (want[q] - F.now[q]) * (q === "open" ? lips : k); moved = Math.max(moved, Math.abs(F.now[q] - F.drawn[q])); }
    F.eyeG.scale.y *= F.now.eye;                                  // over the blink, which sets it every frame
    if (F.draw) {                                                 // a model's face: the lids are points of it too
      F.talking = mine && speaking.talking;
      let left = 0; for (const q of FKEYS) left = Math.max(left, Math.abs(want[q] - F.now[q]));
      const there = left < 0.002 && F.eyeG.scale.y === F.now.eye;      // arrived: written once more, exactly, so at rest he is the file again
      if (there) { for (const q of FKEYS) moved = Math.max(moved, Math.abs((F.now[q] = want[q]) - F.drawn[q])); F.eyeG.scale.y = F.now.eye; }
      const lid = Math.abs(F.eyeG.scale.y - F.drawn.lid);
      if (moved > 0.015 || lid > 0.03 || (there && (moved > 0 || lid > 0))) F.draw(F);
    } else if (moved > 0.015) drawFace(F);
  }
  // a little ring of spinning stars over a dazed head; hidden until the level shows it
  function dazedStars(parent, y, r) {
    const g = group(parent, 0, y, 0);
    const p = part();
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2;
      p.star([0xffe25a, 0xfff3a8, 0xffc840][i], { at: [Math.cos(a) * r, 0, Math.sin(a) * r], size: 0.11, rot: [0, -a, 0], kind: "lit" });
    }
    p.build(g, { noShadow: true });
    g.visible = false;
    return g;
  }

  // ---------- registry and animation ----------
  function rig(root, probe) {
    const c = { root, probe: probe || root, blink: [], phase: Math.random() * 6, speed: 0, vUp: 0, last: null, seed: Math.random() * 10, drive: null, driveT: 0 };
    live.push(c);
    return c;
  }
  function addBlink(c, g) { c.blink.push({ g, next: 1 + Math.random() * 3, t: -1 }); }
  // fit a built body to a height: scale the inner group and stand its lowest point on y = 0
  function fit(inner, height) {
    inner.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner);
    const k = height / (box.max.y - box.min.y);
    inner.scale.setScalar(k);
    inner.position.y = -box.min.y * k;
    return k;
  }
  function showing(o) {
    for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p.isScene) return true; }
    return false;
  }
  const _w = new V3(), _d = new V3(), _up = new V3(), _fw = new V3(), _x = new V3(), _wq = new THREE.Quaternion();
  function update(dt, onStep) {
    dt = Math.min(dt || 0, 0.1);
    if (!dt) return;
    time += dt;
    for (const c of live) {
      if (!showing(c.probe)) { c.last = null; c.fw = null; c.startleT = 0; continue; }
      // how fast it moves in the world, along the ground and up
      c.root.getWorldPosition(_w);
      let speed = 0, vUp = 0, turn = 0;
      c.root.getWorldQuaternion(_wq); _up.set(0, 1, 0).applyQuaternion(_wq); _fw.set(0, 0, 1).applyQuaternion(_wq);
      if (c.last) {
        _d.subVectors(_w, c.last);
        const v = _d.length() / dt;
        if (v < 40) {              // a teleport is not a step
          vUp = _d.dot(_up) / dt; speed = Math.sqrt(Math.max(0, v * v - vUp * vUp));
        }
      } else c.last = new V3();
      c.last.copy(_w);
      // how fast it turns about its own up (positive: to its left), for leaning into a turn
      if (c.fw) { turn = Math.atan2(_x.crossVectors(c.fw, _fw).dot(_up), c.fw.dot(_fw)) / dt; if (Math.abs(turn) > 20) turn = 0; }
      else c.fw = new V3();
      c.fw.copy(_fw);
      c.speed += (speed - c.speed) * Math.min(1, dt * 8);
      c.vUp += (vUp - c.vUp) * Math.min(1, dt * 8);
      if (c.knuckles) {                                 // which way he goes, in his own frame (x to his +x side, z ahead)
        const G = c.knuckles.go, e = Math.min(1, dt * 10);
        if (speed > 0) _d.divideScalar(dt).applyQuaternion(_wq.invert()); else _d.set(0, 0, 0);
        G.x += (_d.x - G.x) * e; G.z += (_d.z - G.z) * e;
      }
      c.turn = (c.turn || 0) + (turn - (c.turn || 0)) * Math.min(1, dt * 6);
      if (c.driveT > 0) c.driveT -= dt; else c.drive = null;
      // his gestures now: what he does of himself (act, js/crew.js), a scene's over it
      c.all = c.act && c.act.layers.length ? c.act.layers.concat(c.gest || []) : c.gest;
      // blinking: a quick squash every few seconds, now and then twice
      for (const b of c.blink) {
        if (b.t < 0) { b.next -= dt; if (b.next <= 0) b.t = 0; }
        if (b.t >= 0) {
          b.t += dt;
          const k = b.t / 0.14;
          b.g.scale.y = k < 1 ? Math.max(0.08, Math.abs(1 - 2 * k)) : 1;
          if (k >= 1) { b.t = -1; b.next = Math.random() < 0.2 ? 0.18 : 1.8 + Math.random() * 3.2; }
        } else if (c.face) b.g.scale.y = 1;            // the face widens or narrows the eyes from here (feel)
      }
      if (c.breathe) {
        const s = Math.sin(time * 2.2 + c.seed);
        c.breathe.scale.set(1 - s * c.breatheAmt * 0.5, 1 + s * c.breatheAmt, 1 - s * c.breatheAmt * 0.5);
      }
      if (c.pk) unplant(c);           // take back last frame's planted hands and feet
      if (c.head && c.lk) { c.head.rotation.y -= c.lk.y; c.head.rotation.x -= c.lk.x; }   // take back last frame's look
      if (c.head && c.gh) { c.head.rotation.y -= c.gh.y; c.head.rotation.x -= c.gh.x; c.head.rotation.z -= c.gh.z; }   // and its gesture
      if (c.cheerT > 0) c.cheerT = Math.max(0, c.cheerT - dt);
      c.cheerE = c.cheerT > 0 && !c.drive ? clamp(c.cheerT / 0.3, 0, 1) * clamp((CHEER - c.cheerT) / 0.3, 0, 1) : 0;
      c.startleT = Math.max(0, (c.startleT || 0) - dt);
      const elapsed = STARTLE - c.startleT;
      c.startleE = c.drive ? 0 : clamp(elapsed / 0.12, 0, 1) * clamp(c.startleT / 0.65, 0, 1);
      // a gesture of cowering is the startle held (arms over the face, the body pulled back)
      c.startleE = Math.max(c.startleE, gestureK(c, "cower"));
      if (c.tq) { c.tq.A.rotation.copy(c.tq.r); c.tq = null; }                 // take back last frame's reach (touch)
      if (c.sk) unstrike(c);          // take back last frame's cross, so the walk eases from its own pose
      if (c.walk) walk(c, dt, onStep && speed > 0.8 && Math.abs(vUp) < 2.6 ? onStep : null);
      if (c.tick) c.tick(time, dt, c);
      if (c.head) lookAtHero(c, dt);
      if (c.head) gestureHead(c);
      if (c.face && (typeof FX === "undefined" || FX.face)) feel(c, dt);      // tools/lineup.html has no tuning.js
      if (c.walk && c.walk.strike && c.drive && c.drive.cross) strike(c, c.drive.cross);
      if (c.hold) holdArms(c, c.hold);
      if (c.fists) plant(c, dt);
      if (c.hammer && c.hammer.hit && c.hammer.hit.w > 0) strikeHammer(c, c.hammer.hit);
      if (c.touch && c.touch.k > 0) touchArm(c, c.touch);
      if (c.settle) c.settle();
    }
    for (const M of mounts) ride(M);
  }
  // ---------- behaviour: noticing the hero ----------
  // index.html gives the hero's head every frame (look); a character with a head turns it toward
  // him when he comes within 8 units (fully within 5), up to 0.9 rad to the side and 0.35 up or
  // down, and turns it back slowly when he leaves. The turn is added after the character's own
  // head motion and taken back before it next frame, so the two never fight. The character the
  // player is driving (c.drive) does not look at itself.
  let target = null, storyRange = 1, lookSkip = null;
  // skip: an object whose characters keep their own heads (the speaker in a story scene)
  function look(p, story, skip) {
    if (p) (target || (target = new V3())).copy(p); else target = null;
    storyRange = story ? 1.8 : 1;
    lookSkip = skip || null;
  }
  const _hp = new V3(), _hl = new V3();
  function lookAtHero(c, dt) {
    const L = c.lk || (c.lk = { x: 0, y: 0 });
    let wy = 0, wx = 0;
    c.near = false;
    const own = c.act && c.act.gazeK > 0 && !c.drive && c.head.parent;                  // his eyes are on something of his own (js/crew.js)
    if (own) {
      c.near = true;
      c.head.parent.updateWorldMatrix(true, false);
      _hl.copy(c.act.gaze); c.head.parent.worldToLocal(_hl).sub(c.head.position);
      const yaw = Math.atan2(_hl.x, _hl.z), pitch = -Math.atan2(_hl.y, Math.hypot(_hl.x, _hl.z));
      wy = clamp(yaw, -1, 1) * c.act.gazeK; wx = clamp(pitch, -0.5, 0.4) * c.act.gazeK;
    } else if (target && !c.drive && c.head.parent && !(lookSkip && under(c.root, lookSkip))) {
      c.head.getWorldPosition(_hp);
      const far = (c.lookFar || 1) * storyRange;                                     // a big character notices from farther
      const dist = _hp.distanceTo(target), w = clamp((8 * far - dist) / (3 * far), 0, 1);
      c.near = w > 0;
      if (w > 0) {
        c.head.parent.updateWorldMatrix(true, false);
        _hl.copy(target); c.head.parent.worldToLocal(_hl).sub(c.head.position);
        const yaw = Math.atan2(_hl.x, _hl.z), pitch = -Math.atan2(_hl.y, Math.hypot(_hl.x, _hl.z));
        if (Math.abs(yaw) < 2.4) { wy = clamp(yaw, -0.9, 0.9) * w; wx = clamp(pitch, -0.35, 0.35) * w; }   // not over its shoulder
      }
    }
    const e = Math.min(1, dt * (own ? 9 : wy || wx ? 5 : 2));
    L.y += (wy - L.y) * e; L.x += (wx - L.x) * e;
    c.head.rotation.y += L.y; c.head.rotation.x += L.x;
  }

  // ---------- behaviour: small things to do while waiting ----------
  // idle(c, dt, dur) gives how far into an idle action the character is (0, rising to 1, held,
  // and back to 0 over dur seconds). It runs only while the character is calm: nobody drives
  // it, it stands still and the hero is not near (c.near, from lookAtHero). It waits 4 to 10
  // seconds between actions, and an action the hero interrupts winds down quickly.
  function idle(c, dt, dur) {
    const I = c.idleS || (c.idleS = { wait: 4 + Math.random() * 6, t: -1 });
    const calm = !c.drive && c.speed < 0.3 && !c.near && !(c.all && c.all.length);
    if (I.t < 0) { if (calm) { I.wait -= dt; if (I.wait <= 0) I.t = 0; } return 0; }
    I.t += dt * (calm ? 1 : 4);
    const u = I.t / dur;
    if (u >= 1) { I.t = -1; I.wait = 6 + Math.random() * 8; return 0; }
    const ease = (x) => x * x * (3 - 2 * x);
    return u < 0.25 ? ease(u / 0.25) : u > 0.75 ? ease((1 - u) / 0.25) : 1;
  }

  // ---------- behaviour: cheering ----------
  // cheer() (index.html calls it with the victory jingle: every rescue, every friend freed, the
  // win) makes the friends on screen throw their arms up and hop for a moment. An arm that is
  // already up (the big ape holding the beam) stays as the level has it.
  const CHEER = 2.4, STARTLE = 0.9;
  function startle() {
    for (const c of live) if (c.friend && showing(c.probe)) c.startleT = STARTLE;
  }
  function cheer() { for (const c of live) if (c.friend && showing(c.probe)) c.cheerT = CHEER; }

  // ---------- behaviour: gestures (issue #92) ----------
  // gesture(obj, name, k) puts a named gesture on the character under obj at weight k (0 to 1);
  // gesture(obj, [[name, k], ...]) puts several in layers, each blended over the ones before it,
  // so one gesture fades into the next. They stay until the caller changes them, so the story
  // scenes (js/story.js) blend them in and out on their own clock. It moves only the parts each
  // character already has: the arms of the walk cycle (the code characters and the rigged
  // models), the brother's elbow and lantern, and the head. An arm the level holds up (restZ
  // past 1.3) is left alone, as with cheering.
  // Each entry gives an arm's target (x: forward and up when negative; z: outward, signed by
  // side s; e: the elbow, bent when negative) for the gesturing arm (main: the free hand) and the
  // other one (null: the other arm keeps its own pose). Units as in walk().
  const HAMMER_HITS = [0.95, 1.4, 1.85];
  // how far a blow is on its way down to what it hits, on the hammer gesture's clock: quick down, a moment there, back up
  function hammerDown(t) { let w = 0; for (const h of HAMMER_HITS) w = Math.max(w, t < h ? clamp((t - h + 0.11) / 0.11, 0, 1) ** 2 : 1 - clamp((t - h - 0.05) / 0.14, 0, 1)); return w; }
  const GESTURES = {
    talk:  (main, t, s) => main ? { x: -0.75 + 0.22 * Math.sin(t * 5.3), z: s * (0.3 + 0.1 * Math.sin(t * 3.1)), e: -1.15 } : { x: -0.12, z: s * 0.1, e: -0.3 },
    show:  (main, t, s) => main ? { x: -0.75 + 0.22 * Math.sin(t * 5.3), z: s * 0.3, e: -1.15 } : null,     // the brother holds the lantern out (his tick)
    wave:  (main, t, s) => main ? { x: -2.55, z: s * (0.5 + 0.42 * Math.sin(t * 11)), e: -0.35 } : null,
    point: (main, t, s) => main ? { x: -1.5, z: s * 0.1, e: 0 } : { x: 0.1, z: s * 0.05, e: -0.2 },
    fist:  (main, t, s) => main ? { x: -2.15 + 0.28 * Math.sin(t * 15), z: s * 0.35, e: -1.5 } : null,
    up:    (main, t, s) => ({ x: -2.7 + 0.15 * Math.sin(t * 12 + s), z: s * 0.32, e: -0.2 }),
    wide:  (main, t, s) => ({ x: -0.9, z: s * 1.05, e: -0.15 }),
    shy:   (main, t, s) => ({ x: -0.42, z: -s * 0.32, e: -0.75 }),
    // both hands low and forward under a heavy rock, trembling (star 2, the dig)
    heave: (main, t, s) => ({ x: -0.95 + 0.03 * Math.sin(t * 5 + s), z: -s * 0.12, e: -0.75 }),
    // a hammer in the free hand (star 2, the wedge; its own clock): up, and down on it at HAMMER_HITS
    hammer: (main, t, s) => {
      if (!main) return null;
      let up = t < HAMMER_HITS[0] - 0.4 ? 0.35 : 0;
      for (const h of HAMMER_HITS) if (t < h) up = Math.max(up, clamp((t - h + 0.36) / 0.2, 0, 1));
      return { x: -0.7 - 1.6 * up, z: s * 0.08, e: -0.3 - 1.05 * up };
    },
    flail: (main, t, s) => ({ x: -1.3 + 1.2 * Math.sin(t * 9 + (s > 0 ? Math.PI : 0)), z: s * (1.0 + 0.45 * Math.sin(t * 7 + s * 2)), e: -0.5 }),
    // what the friends do while the hero fights (js/crew.js, issue #174)
    clutch: (main, t, s) => ({ x: -0.95 + 0.03 * Math.sin(t * 29), z: -s * 0.3, e: -1.95 }),                 // both hands under the chin
    ready:  (main, t, s) => ({ x: -0.75 + 0.08 * Math.sin(t * 6.5 + s), z: -s * 0.05, e: -1.75 }),           // fists up, on his toes
    warn:   (main, t, s) => ({ x: -2.6, z: s * (0.42 + 0.5 * Math.sin(t * 12)), e: -0.25 }),                  // both arms cross and open overhead
    shield: (main, t, s) => ({ x: -1.75, z: -s * 0.3, e: -1.25 }),                                            // the forearms before the face
    reach:  (main, t, s) => main ? { x: -1.5 + 0.06 * Math.sin(t * 7), z: s * 0.02, e: -0.05 } : { x: -1.05, z: s * 0.18, e: -0.7 },
    palm:   (main, t, s) => main ? { x: -1.7, z: -s * 0.42, e: -1.9 } : { x: 0.05, z: s * 0.05, e: -0.15 },   // a hand on the face
    droop:  (main, t, s) => ({ x: 0.12 + 0.05 * Math.sin(t * 2.2), z: s * 0.02, e: -0.08 }),
    grip:   (main, t, s) => ({ x: -1.4 + 0.05 * Math.sin(t * 19), z: s * 0.14, e: -0.45 }),                   // both hands on the bars
    slam:   (main, t, s) => { const u = (t % 0.7) / 0.7; return u < 0.55 ? { x: -2.6, z: s * 0.2, e: -0.6 } : { x: -0.65, z: s * 0.1, e: -0.15 }; },
    pump:   (main, t, s) => main ? { x: t < 0.28 ? -2.5 : -1.05 - 0.15 * Math.sin(t * 14), z: s * 0.18, e: t < 0.28 ? -0.5 : -1.85 } : { x: -0.3, z: s * 0.12, e: -1.2 },
    jab:    (main, t, s) => { const p = Math.max(0, Math.sin(t * 9 + (s > 0 ? 0 : Math.PI))); return { x: -0.85 - 0.65 * p, z: -s * 0.14, e: -1.9 + 1.8 * p }; },
    clap:   (main, t, s) => ({ x: -1.3, z: -s * (0.16 + 0.24 * Math.sin(t * 15)), e: -0.75 }),
    five:   (main, t, s) => main ? { x: t < 0.24 ? -2.7 : -1.7, z: s * 0.1, e: t < 0.24 ? -0.6 : -0.12 } : { x: 0.15, z: s * 0.2, e: -0.4 },   // the hand up, then forward (js/mates.js)
    belly:  (main, t, s) => ({ x: -0.6 + 0.07 * Math.sin(t * 20), z: -s * 0.38, e: -1.35 }),                  // both hands on a laughing belly
    pat:    (main, t, s) => main ? { x: -1.5 + 0.08 * Math.sin(t * 13), z: -s * 0.05, e: -0.2 } : { x: -0.5, z: s * 0.05, e: -0.9 },
    relief: (main, t, s) => main ? { x: -0.75, z: -s * 0.42, e: -1.75 } : { x: 0.05, z: s * 0.1, e: -0.25 },  // a hand on the heart
    pound:  (main, t, s) => { const p = Math.max(0, Math.sin(t * 11 + (s > 0 ? 0 : Math.PI))); return { x: -0.95 - 0.35 * p, z: s * (0.5 - 0.75 * p), e: -1.75 }; }
  };
  // the head: x nods (down when positive), y turns, z tilts
  const HEADS = {
    talk: (t) => ({ x: 0.07 * Math.sin(t * 6.5), y: 0, z: 0.05 * Math.sin(t * 2.3) }),
    show: (t) => ({ x: 0.06 * Math.sin(t * 6.5), y: 0, z: 0.06 }),
    fist: (t) => ({ x: 0.08, y: 0.16 * Math.sin(t * 9), z: 0 }),
    up:   (t) => ({ x: -0.22, y: 0, z: 0.06 * Math.sin(t * 7) }),
    wave: (t) => ({ x: -0.05, y: 0, z: 0.1 * Math.sin(t * 5.5) }),
    shy:  (t) => ({ x: 0.36, y: 0.22, z: 0.12 }),
    heave: (t) => ({ x: -0.12, y: 0, z: 0.05 * Math.sin(t * 13) }),
    flail: (t) => ({ x: -0.15, y: 0.2 * Math.sin(t * 6), z: 0 }),
    clutch: (t) => ({ x: 0.1, y: 0.05 * Math.sin(t * 27), z: 0 }),
    warn: (t) => ({ x: -0.08, y: 0.22 * Math.sin(t * 12), z: 0 }),
    shield: (t) => ({ x: 0.2, y: 0, z: 0.12 }),
    palm: (t) => ({ x: 0.3, y: 0.14 * Math.sin(t * 6), z: 0.08 }),
    droop: (t) => ({ x: 0.42, y: 0.1 * Math.sin(t * 2.6), z: 0 }),
    slam: (t) => ({ x: (t % 0.7) < 0.385 ? -0.25 : 0.25, y: 0, z: 0 }),
    pump: (t) => ({ x: t < 0.28 ? -0.18 : 0.12, y: 0, z: 0 }),
    clap: (t) => ({ x: -0.05, y: 0, z: 0.1 * Math.sin(t * 7) }),
    five: (t) => ({ x: t < 0.24 ? -0.12 : 0.06, y: 0, z: 0.08 }),
    pat: (t) => ({ x: 0.12 + 0.05 * Math.sin(t * 8), y: 0, z: 0.14 }),
    relief: (t) => ({ x: t < 0.5 ? -0.22 : 0.14, y: 0, z: 0.05 }),
    pound: (t) => ({ x: -0.28, y: 0.12 * Math.sin(t * 11), z: 0 })
  };
  const _g0 = { x: 0, y: 0, z: 0 };
  function gesture(obj, name, k) {
    if (!obj) return;
    const list = (Array.isArray(name) ? name : [[name, k]])
      .filter(([n, w]) => n && w > 0.001 && (GESTURES[n] || HEADS[n] || n === "cower" || n === "kneel"))
      .map(([n, w, t]) => ({ name: n, k: clamp(w, 0, 1), t }));                    // t: the gesture's own clock (else the common one)
    for (const c of live) {
      for (let p = c.root; p; p = p.parent) if (p === obj) { c.gest = list.length ? list : null; break; }
    }
  }
  // act(obj, A): what a character does of himself while the game plays (js/crew.js): layers
  // [{ name, k, t }] under a scene's gestures (t: his own clock, else the common one), the point he
  // looks at from any distance (gaze, gazeK) and the face he wears (face, faceK). null: nothing.
  function act(obj, A) { for (const c of live) for (let p = c.root; p; p = p.parent) if (p === obj) { c.act = A; if (!A) c.all = c.gest; break; } }
  // touch(obj, { to, k }): his free hand goes to a point in the world (another one's palm, a shoulder;
  // js/mates.js): the whole arm turns from the shoulder, on top of the gesture that shapes it. null: nothing.
  function touch(obj, T) { for (const c of live) for (let p = c.root; p; p = p.parent) if (p === obj) { c.touch = T; break; } }
  // the middle of his free hand now, in the world (null: no arm of his own shows)
  function handOf(c) {
    if (!c.walk || !c.walk.arms || !showing(c.probe)) return null;
    const i = mainArm(c), A = c.walk.arms[i];
    if (!A) return null;
    if (!c.tips) c.tips = [];
    if (!c.tips[i] && c.reachArms) c.tips[i] = { node: c.reachArms[i].el, at: new V3(0, -c.reachLen[1], 0) };
    return c.tips[i] ? { A, node: c.tips[i].node, at: c.tips[i].at } : null;
  }
  function palm(obj, out) {
    for (const c of live) for (let p = c.root; p; p = p.parent) if (p === obj) { const H = handOf(c); if (H) { H.node.updateWorldMatrix(true, false); return out.copy(H.at).applyMatrix4(H.node.matrixWorld); } break; }
    return null;
  }
  // the middle of his head
  function headAt(obj, out) {
    for (const c of live) if (c.head && showing(c.probe)) for (let p = c.root; p; p = p.parent) if (p === obj) return c.head.getWorldPosition(out);
    return null;
  }
  const _ta = new V3(), _tb = new V3(), _tq = new THREE.Quaternion(), _t1 = new THREE.Quaternion();
  function touchArm(c, T) {
    const H = handOf(c);
    if (!H) return;
    c.tq = { A: H.A, r: H.A.rotation.clone() };
    const par = H.A.parent;
    H.node.updateWorldMatrix(true, false);
    _ta.copy(H.at).applyMatrix4(H.node.matrixWorld); par.worldToLocal(_ta).sub(H.A.position).normalize();
    _tb.copy(T.to); par.worldToLocal(_tb).sub(H.A.position).normalize();
    H.A.quaternion.premultiply(_tq.setFromUnitVectors(_ta, _tb).slerp(_t1, 1 - Math.min(1, T.k)));
  }
  // the weight of one gesture among a character's layers
  function gestureK(c, name) { let k = 0; if (c.all) for (const G of c.all) if (G.name === name) k = Math.max(k, G.k); return k; }
  // the arm that gestures: the free hand (the brother's left holds the lantern, the young
  // villain's right the brush), else the right one
  function mainArm(c) { return c.gestArm !== undefined ? c.gestArm : (c.walk && c.walk.arms[1] ? 1 : 0); }
  function gestureHead(c) {
    const out = c.gh || (c.gh = { x: 0, y: 0, z: 0 });
    out.x = out.y = out.z = 0;
    if (c.all) for (const G of c.all) {
      const f = HEADS[G.name], h = f ? f(G.t === undefined ? time : G.t) : _g0;
      out.x += (h.x - out.x) * G.k; out.y += (h.y - out.y) * G.k; out.z += (h.z - out.z) * G.k;
    }
    c.head.rotation.x += out.x; c.head.rotation.y += out.y; c.head.rotation.z += out.z;
  }

  // a seat on a mount (the brother on the dinosaur, star 3) follows the body of whichever mount
  // is showing, the code version or the installed model: its bob, landing dip, lean and breath
  const mounts = [];
  const _mq = new THREE.Quaternion();
  function under(o, top) { for (let p = o; p; p = p.parent) if (p === top) return true; return false; }
  function mount(seat, top) { mounts.push({ seat, top, base: seat.position.clone(), c: null }); }
  function ride(M) {
    if (!M.c || !showing(M.c.probe)) M.c = live.find(c => c.walk && c.walk.bob && showing(c.probe) && under(c.root, M.top)) || null;
    const c = M.c;
    if (!c) return;
    const bob = c.walk.bob, s = M.seat;
    _mq.setFromEuler(bob.rotation);
    s.position.copy(M.base);
    if (c.breathe) s.position.y *= c.breathe.scale.y;
    s.position.applyQuaternion(_mq);
    s.position.x += bob.position.x; s.position.y += bob.position.y - (c.walk.bobBase || 0); s.position.z += bob.position.z;
    s.quaternion.copy(_mq);
  }
  // legs swing with the distance covered (the stride), arms against them; in the air the
  // legs tuck and the arms rise; a punch throws the right arm forward
  function walk(c, dt, onStep) {
    const W = c.walk, k = clamp(c.speed / W.full, 0, 1);
    const previousStep = Math.floor(c.phase / Math.PI);
    // how he feels shows in his walk (js/crew.js): afraid, small quick steps, bent over; full of hope,
    // long springy ones, upright
    const mood = c.act && c.act.gait, fear = mood ? mood.afraid : 0, hope = mood ? mood.eager : 0;
    const stride = c.knuckles ? knuckleStride(c) : W.stride;
    c.phase += dt * c.speed / (stride * (1 - 0.35 * fear + 0.1 * hope)) * Math.PI;
    const air = c.drive ? !!c.drive.air : Math.abs(c.vUp) > 3;
    if (onStep && !air && !c.drive && Math.floor(c.phase / Math.PI) !== previousStep) {
      onStep(_w, W.mass || clamp(0.55 + (W.stride - 0.45) * 1.08, 0.55, 2.5), c.speed);
    }
    // landing: a short dip (knees bend, hips sink) right after the feet touch down
    if (W.wasAir && !air) c.land = 1;
    W.wasAir = air;
    const land = c.land = Math.max(0, (c.land || 0) - dt * 5);
    const dip = W.dip ? Math.sin(land * Math.PI) : 0;
    const s = Math.sin(c.phase) * W.amp * k * (1 - 0.3 * fear + 0.15 * hope);
    const knee = (x) => Math.max(0, x) * 1.1;
    // hovering (the dinosaur's flutter): the legs kick fast, one against the other
    const flutter = W.flutter && c.drive && c.drive.flutter;
    W.legs.forEach((L, i) => {
      if (!L || c.knuckles) return;
      const sw = i ? -s : s;
      let hipT = air ? (i ? 0.5 : -0.9) : -sw - dip * 0.45;
      let kneeT = air ? (i ? 0.4 : 1.2) : knee(Math.sin(c.phase + (i ? Math.PI : 0) + 0.6)) * k + dip * 0.9;
      if (flutter) { const f = Math.sin(time * 26 + (i ? Math.PI : 0)); hipT = -0.35 + f * 0.7; kneeT = 0.55 + f * 0.45; }
      const ease = Math.min(1, dt * (flutter ? 30 : 14));
      L.hip.rotation.x += (hipT - L.hip.rotation.x) * ease;
      if (L.knee) L.knee.rotation.x += (kneeT - L.knee.rotation.x) * ease;
    });
    const punch = c.drive && c.drive.punch || 0;
    const surprise = c.startleE || 0;
    // the gestures (gesture()): their arm targets, each blended in by its weight, in layers
    const layers = c.all ? c.all.filter(G => GESTURES[G.name]) : null, main = layers && layers.length ? mainArm(c) : -1;
    W.arms.forEach((A, i) => {
      if (!A) return;
      let x = c.knuckles ? 0 : (i ? -s : s) * 0.9, z = 0;                          // against the leg on the same side
      if (air) { x = -0.6; z = (i ? 1 : -1) * 0.9; }              // +z lifts the right arm outward, -z the left
      if (i === 1 && punch > 0 && !W.noPunch && !(W.strike && c.drive.cross)) { x = -1.55 * punch; z = -0.12 * punch; }
      const ch = (c.cheerE || 0) * (1 - surprise);
      if (ch > 0 && Math.abs(A.userData.restZ || 0) < 1.3) { x += (-2.7 + Math.sin(time * 12 + i) * 0.15 - x) * ch; z += ((i ? 1 : -1) * 0.3 - z) * ch; }
      let ge = null, gk = 0;                                    // the elbow the gestures want, and how much
      if (main >= 0 && Math.abs(A.userData.restZ || 0) < 1.3) for (const G of layers) {
        const gt = GESTURES[G.name](i === main, G.t === undefined ? time : G.t, i ? 1 : -1);
        if (!gt) continue;
        const w = G.k * (1 - surprise);
        x += (gt.x - x) * w; z += (gt.z - z) * w;
        ge = ge === null ? gt.e : ge + (gt.e - ge) * w; gk = Math.max(gk, w);
      }
      const guard = Math.abs(A.userData.restZ || 0) < 1.3 ? surprise : 0;
      x += (-1.45 - x) * guard;
      z += ((i ? 1 : -1) * 0.22 - z) * guard;
      A.rotation.x += (x + (A.userData.restX || 0) - A.rotation.x) * Math.min(1, dt * 16);
      A.rotation.z += (z + (A.userData.restZ || 0) - A.rotation.z) * Math.min(1, dt * 16);
      // the elbow: a little bent at rest, more as the arm swings forward and when running,
      // bent in the air, straight at the end of a punch
      const E = W.elbows && W.elbows[i];
      if (E) {
        let e = air ? -0.7 : -(0.15 + Math.max(0, -x) * 0.7 * k + 0.25 * k);
        if (ge !== null) e += (ge - e) * gk;
        e += (-0.95 - e) * guard;
        if (i === 1 && punch > 0) e *= 1 - punch;
        E.rotation.x += (e - E.rotation.x) * Math.min(1, dt * 16);
      }
      A.userData.ge = ge; A.userData.gk = ge === null ? 0 : gk;            // for elbows moved elsewhere (attach)
    });
    // lean into the run (rotation about the feet), less in the air
    if ((W.lean || c.friend) && W.bob) W.bob.rotation.x += ((air ? 0.3 : k) * ((W.lean || 0) + 0.2 * fear - 0.06 * hope) - 0.29 * surprise - W.bob.rotation.x) * Math.min(1, dt * 8);
    // sideways: a heavy step rocks the body onto the leg that carries it (W.sway), and a turn
    // leans it in, toward the inside of the turn (W.bank, radians per radian a second)
    if (W.bob) {
      const bank = air ? 0 : clamp(-c.turn * k * (W.bank === undefined ? 0.05 : W.bank), -0.18, 0.18);
      W.bob.rotation.z += ((W.sway ? Math.sin(c.phase) * W.sway * k : 0) + bank - W.bob.rotation.z) * Math.min(1, dt * 10);
    }
    const hop = (c.cheerE || 0) * Math.abs(Math.sin(time * 9)) * (W.bobAmt || 0.04) * 3;
    if (W.bob) {
      W.bob.position.y = (W.bobBase || 0) + Math.abs(Math.sin(c.phase)) * W.bobAmt * k * (1 - 0.6 * fear + 2 * hope) - dip * (W.dip || 0) + hop + 0.16 * surprise;
      if (c.friend) W.bob.position.z = (W.bobBaseZ ??= W.bob.position.z) - 0.18 * surprise;
    }
    // under a heavy rock (heave, star 2): a squat, hips back and knees bent, the body as low as the
    // bent legs make it (thigh and shin of the strike's leg), so the feet stay on the floor
    const hv = gestureK(c, "heave");
    const down = gestureK(c, "kneel"), step = c.hold && c.hold.step;       // kneel: lower still, for work at the floor
    W.legs.forEach((L, i) => { if (L && W.strike) L.hip.rotation.z += ((step && hv > 0 ? Math.atan(step.x[i] / 0.5) * hv : 0) - L.hip.rotation.z) * Math.min(1, dt * 18); });
    if (down > 0 && W.bob && W.strike) {
      const [l1, l2] = W.strike.leg, hip = [-1.5, -0.35], kn = [1.62, 1.75];                // one foot ahead, the other knee near the floor
      W.legs.forEach((L, i) => { if (!L) return; L.hip.rotation.x += (hip[i] - L.hip.rotation.x) * down; if (L.knee) L.knee.rotation.x += (kn[i] - L.knee.rotation.x) * down; });
      W.bob.position.y -= (l1 + l2 - l1 * Math.cos(hip[0]) - l2 * Math.cos(hip[0] + kn[0])) * down;
      W.bob.rotation.x += (0.28 - W.bob.rotation.x) * down;
    }
    if (hv > 0 && W.bob && W.strike) {
      const [l1, l2] = W.strike.leg, hip = -0.8, kn = 1.45 + 0.04 * Math.sin(time * 4.3);
      // side steps with it (hold's step): each foot out to its place and up on the way
      W.legs.forEach((L, i) => { if (!L) return; const u = step ? step.up[i] : 0;
        L.hip.rotation.x += (hip - 0.3 * u - L.hip.rotation.x) * hv; if (L.knee) L.knee.rotation.x += (kn + 0.42 * u - L.knee.rotation.x) * hv; });
      W.bob.position.y -= (l1 + l2 - l1 * Math.cos(hip) - l2 * Math.cos(hip + kn)) * hv;
      // the back leans over the rock a little: to 0.12, not by it (the walk only eases its lean back
      // a part of the way each frame, so adding 0.12 a frame folded him over, into the rock)
      W.bob.rotation.x += (0.12 - W.bob.rotation.x) * hv;
    }
  }
  // ---------- the cross (the hero's punch, on a character built here) ----------
  // index.html samples the hero's own cross (CROSS_POWER / CROSS_NORMAL: pelvis, chest, lean, sink,
  // legs, wrist targets) and hands the values over in drive.cross; here they move the rigid parts:
  // the body (W.bob) turns, leans, sinks and travels, the legs reach their shoes (a planar two-bone
  // solve), and each arm reaches its wrist target, the elbow pointing at the pole. The hero's
  // right hand is this character's +x arm (arms[1]), so every turn is mirrored. Units: the hero is
  // 1.55 tall; W.strike.k scales his distances to this body. Rotations and offsets only.
  const _sd = new V3(), _sp = new V3(), _su = new V3(), _sz = new V3(), _sx = new V3(), _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion();
  function save(c, o) { c.sk.push(o, o.position.clone(), o.quaternion.clone()); }
  function unstrike(c) {
    const a = c.sk;
    for (let i = 0; i < a.length; i += 3) { a[i].position.copy(a[i + 1]); a[i].quaternion.copy(a[i + 2]); }
    c.sk = null;
  }
  // aim the upper arm `sw` so the wrist lands at dir * dist from the shoulder (sw's parent frame),
  // the elbow toward `pole`; l1, l2: upper arm and forearm; w blends from the current pose
  function reachArm(sw, el, dir, dist, pole, l1, l2, w) {
    const d = clamp(dist, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.995);
    _sp.copy(pole).addScaledVector(dir, -pole.dot(dir));
    if (_sp.lengthSq() < 1e-6) _sp.set(0, -1, 0);
    _sp.normalize();
    const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    _su.copy(dir).multiplyScalar(cosA).addScaledVector(_sp, Math.sqrt(1 - cosA * cosA));   // shoulder -> elbow
    _sz.copy(dir).addScaledVector(_su, -dir.dot(_su)).normalize();                         // the side the forearm folds to
    _sd.copy(_su).negate();                                                                  // the arm hangs along local -y
    _sx.crossVectors(_sd, _sz);
    _sm.makeBasis(_sx, _sd, _sz);
    _sq.setFromRotationMatrix(_sm);
    sw.quaternion.slerp(_sq, w);
    const bend = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
    el.rotation.x += (-bend - el.rotation.x) * w;                                          // -x folds the forearm to +z
  }
  // a leg in its hip's plane: the ankle to (z forward, y down from the hip), knee forward
  function reachLeg(L, z, y, l1, l2, extra, w) {
    const d = clamp(Math.hypot(z, y), 0.05, (l1 + l2) * 0.998);
    const knee = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
    const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const hip = -(Math.atan2(z, y) + a) - extra;                                             // -x swings the thigh forward
    L.hip.rotation.x += (hip - L.hip.rotation.x) * w;
    if (L.knee) L.knee.rotation.x += (knee - L.knee.rotation.x) * w;
  }
  function strike(c, X) {
    const W = c.walk, S = W.strike, bob = W.bob;
    c.sk = [];
    save(c, bob); if (S.chest) save(c, S.chest); W.legs.forEach(L => { if (L) { save(c, L.hip); if (L.knee) save(c, L.knee); } });
    W.arms.forEach((A, i) => { if (A) { save(c, A); if (W.elbows[i]) save(c, W.elbows[i]); } });
    if (c.head) save(c, c.head);
    const w = X.ik, k = S.k, sc = bob.scale.y;              // k: hero units -> this body's (inner) units
    const turn = X.pelvis + X.chest;                        // the shoulders' turn (the torso is one part)
    // the body: mass back then forward, sinking, leaning into the punch, the shoulders turning
    bob.position.z += X.travel * k * sc;
    bob.position.x -= X.shift * k * sc;
    bob.position.y += X.sink * k * sc;
    const lean = X.lean * S.lean;                           // one rigid torso: it tips from the feet
    // with a chest on its own pivot the hips turn first and the chest about 30 ms after them
    bob.rotation.set(bob.rotation.x + lean, S.chest ? -X.pelvis : -turn, bob.rotation.z - X.side);
    if (S.chest) S.chest.rotation.y = -X.chest;
    // the legs turn with the pelvis, not with the chest
    const legTurn = (S.chest ? X.pelvis : turn) - X.pelvis * 0.6;
    const [lead, rear] = W.legs, hipY = lead.hip.position.y, [l1, l2] = S.leg;
    if (X.grounded) {
      // the shoes stay where they stood (the hero's leadStep / rearStep), the body sinks between
      // them; the lean tips the whole body about the ground, so the hips come forward with it
      const down = hipY * Math.cos(lean) - S.ankle - X.sink * k, ahead = hipY * Math.sin(lean) + X.travel * k;
      reachLeg(lead, X.leadStep * k - ahead, down, l1, l2, lean, w);
      reachLeg(rear, X.rearStep * k - ahead, down - S.heel * X.heel, l1, l2, lean, w);
    } else {
      lead.hip.rotation.x -= X.leadHip * 0.66 * w; rear.hip.rotation.x += -X.rearHip * 0.66 * w;
      if (lead.knee) lead.knee.rotation.x += X.leadKnee * 0.66 * w;
      if (rear.knee) rear.knee.rotation.x += X.rearKnee * 0.66 * w;
    }
    lead.hip.rotation.y += legTurn * w;
    rear.hip.rotation.y += (legTurn - X.rearToe * (X.grounded ? 1 : 0)) * w;
    // the eyes stay on the target
    if (c.head) { c.head.rotation.y += turn * 0.82; c.head.rotation.x += X.tuck - lean * 0.7; }
    // arms: the hero's wrist targets (forward, up, out) mirrored onto this body's sides;
    // the punching hand rides the turning chest until it aims at the target
    const [a1, a2] = S.arm, len = a1 + a2;
    const R = W.arms[1], RE = W.elbows[1];
    if (S.karate) { karate(c, X, turn, a1, a2); return; }
    if (R && RE) {
      const back = turn * (1 - X.ride);
      _sd.set(X.rO, X.rU, X.rF).normalize().applyAxisAngle(Y_AXIS, back);
      _sx.set(X.poleO, -1, X.poleF).normalize().applyAxisAngle(Y_AXIS, back);
      reachArm(R, RE, _sd, X.reach * len, _sx, a1, a2, w);
    }
    const G = W.arms[0], GE = W.elbows[0];
    if (G && GE) {
      _sd.set(-X.lO, X.lU, X.lF).normalize().applyAxisAngle(Y_AXIS, turn);
      _sx.set(-0.4, -1, -0.3).normalize().applyAxisAngle(Y_AXIS, turn);
      reachArm(G, GE, _sd, X.lReach * len, _sx, a1, a2, w);
    }
  }
  const Y_AXIS = new V3(0, 1, 0);
  // Hands on a thing (star 2: a heavy rock he carries with the hero): hold(obj, { at: [two world
  // points], up, w }); each arm reaches the point on its own side (reachArm, the elbow out and
  // down), and c.onHold(w) frees the hands (the brother sets his lantern down). It stays until the
  // level moves it or lets go: hold(obj, null).
  function hold(obj, H) {
    for (const c of live) for (let p = c.root; p; p = p.parent) if (p === obj) { c.hold = H; break; }
  }
  const _ha1 = new V3(), _ha2 = new V3(), _hm = new V3(), _ht = new V3(), _hpq = new THREE.Quaternion();
  function holdArms(c, H) {
    const A = c.reachArms, w = Math.min(1, H.w || 0);
    if (!A || !H.at || H.at.length < 2 || w <= 0) return;
    if (c.onHold) c.onHold(w);
    c.root.updateWorldMatrix(true, true);
    A[0].sw.getWorldPosition(_ha1); A[1].sw.getWorldPosition(_ha2);
    const [p, q] = H.at, first = p.distanceToSquared(_ha1) + q.distanceToSquared(_ha2) <= p.distanceToSquared(_ha2) + q.distanceToSquared(_ha1);
    _hm.copy(_ha1).add(_ha2).multiplyScalar(0.5);
    const [l1, l2] = c.reachLen;
    A.forEach((a, i) => {
      const T = (i === 0) === first ? p : q, S = i === 0 ? _ha1 : _ha2, par = a.sw.parent;
      par.updateWorldMatrix(true, false);
      _ht.copy(T); par.worldToLocal(_ht).sub(a.sw.position);
      const dist = _ht.length();
      _hpq.copy(par.getWorldQuaternion(_hpq)).invert();
      _sx.copy(S).sub(_hm).normalize().addScaledVector(H.up, -1.2).normalize().applyQuaternion(_hpq);   // the elbow: out and down
      reachArm(a.sw, a.el, _ht.normalize(), dist, _sx, l1, l2, w);
    });
  }

  // ---------- the big ape on his knuckles (issue #179, docs/characters.md) ----------
  // A rigged model that names its ankles and wrists (rig.limbs in js/models.js) walks like a gorilla:
  // a foot and the fist across from it stand on the floor while the body passes over them, then swing
  // forward lifted; the shoulders roll and turn over the arm that carries, the head stays level. The
  // feet go the way he goes (also back and sideways). Faster than a walk he bounds: both fists, then
  // both feet. Standing, the same code keeps his feet where they are while a level leans him.
  // A level can also lay his fists on things: pose(obj, { hands: [{ to, w }, ...], lean, drop }), to: a
  // point in the world for the middle of the fist (0: his -x side, 1: +x), lean: [down, turn, tilt] of
  // the back from the hips, drop: how far the hips sink. It stays until the level changes it (null).
  const _kA = new V3(), _kB = new V3(), _kC = new V3(), _kD = new V3(), _kE = new V3(), _kN = new V3(), _kM = new THREE.Matrix4();
  const _k1 = new THREE.Quaternion(), _k2 = new THREE.Quaternion(), _k3 = new THREE.Quaternion(), X_AXIS = new V3(1, 0, 0);
  const ease01 = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  // the brother's hammer, out of his bag into his free hand or back (a brother built with hammer: true).
  // hit: { to, w }: how far (w) the blow is on its way to a point in the world; the hammer's head lands there
  function takeHammer(obj, on, hit) { for (const c of live) if (c.hammer) for (let p = c.root; p; p = p.parent) if (p === obj) { c.hammer.take(!!on); c.hammer.hit = on && hit; break; } }
  function strikeHammer(c, H) {
    const a = c.hammer.arm;
    c.pk = c.pk || [];
    keep(c, a.A); keep(c, a.E);
    // the head goes from where the raised arm holds it, over the front, down to its mark: the arm follows
    // it all the way (turning the arm itself from pose to pose took it round behind his back)
    a.E.updateWorldMatrix(true, false);
    const from = a.fore.clone().applyMatrix4(a.E.matrixWorld), w = Math.min(1, H.w);
    c.root.getWorldQuaternion(_k3);
    const to = from.lerp(H.to, w).addScaledVector(_kD.set(0, 0.35, 1).applyQuaternion(_k3), 0.22 * Math.sin(Math.PI * w));
    armTo(a, to, a.up, a.fore, _kD.set(0.7, -0.4, -0.8).applyQuaternion(_k3).clone(), Math.min(1, w * 8));
  }
  function pose(obj, H) { for (const c of live) if (c.fists) for (let p = c.root; p; p = p.parent) if (p === obj) { c.posed = H; break; } }
  // the middle of his fist i now, in the world
  function fistAt(obj, i, out) {
    for (const c of live) if (c.fists && showing(c.probe)) for (let p = c.root; p; p = p.parent) if (p === obj) {
      const f = c.fists[i]; f.E.updateWorldMatrix(true, false);
      return out.copy(f.fore).applyMatrix4(f.E.matrixWorld);
    }
    return null;
  }
  function knuckleStride(c) {                              // how far each step goes: longer as he speeds up, short to the side
    const v = c.speed, G = c.knuckles.go, side = Math.abs(G.x) / (Math.hypot(G.x, G.z) + 1e-3);
    const run = ease01(3.3, 4.6, v), ahead = clamp(0.5 + 0.15 * v, 0.5, 1.3) + 0.35 * run;
    return ahead + (Math.min(ahead, 0.42) - ahead) * side;
  }
  function keep(c, o) { c.pk.push(o, o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z); }
  function unplant(c) {
    const a = c.pk;
    for (let i = 0; i < a.length; i += 7) { a[i].position.set(a[i + 1], a[i + 2], a[i + 3]); a[i].rotation.set(a[i + 4], a[i + 5], a[i + 6]); }
    a.length = 0;
  }
  // turn a bone so that `rest`, a direction in its own frame, points at a point in the world
  function aimBone(b, rest, to) {
    b.parent.updateWorldMatrix(true, false);
    _kN.copy(to); b.parent.worldToLocal(_kN).sub(b.position);
    b.quaternion.setFromUnitVectors(_kC.copy(rest).normalize(), _kD.copy(_kN).normalize());
    b.updateMatrixWorld(true);
    return _kN;                                            // from the joint to the point, in the parent's frame
  }
  // an arm to a point: the far end (rest offsets up, fore) at `to`, the elbow toward `pole` (world); w blends
  function armTo(f, to, up, fore, pole, w) {
    f.A.updateWorldMatrix(true, false);
    _k1.copy(f.A.quaternion); _k2.copy(f.E.quaternion);
    f.A.getWorldPosition(_kA);
    const k = f.A.matrixWorld.getMaxScaleOnAxis(), l1 = up.length() * k, l2 = fore.length() * k;
    _kB.copy(to).sub(_kA);
    const d = clamp(_kB.length(), Math.abs(l1 - l2) + 0.12 * k, (l1 + l2) * 0.999);
    _kB.normalize();
    _kE.copy(pole).addScaledVector(_kB, -pole.dot(_kB)).normalize();
    const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const hand = _kM.elements;                             // (three numbers kept over the aims below)
    hand[0] = _kA.x + _kB.x * d; hand[1] = _kA.y + _kB.y * d; hand[2] = _kA.z + _kB.z * d;
    _kE.multiplyScalar(Math.sqrt(1 - cosA * cosA) * l1).addScaledVector(_kB, cosA * l1).add(_kA);      // the elbow
    aimBone(f.A, up, _kE);
    aimBone(f.E, fore, _kE.set(hand[0], hand[1], hand[2]));
    if (w < 1) { f.A.quaternion.slerp(_k1, 1 - w); f.E.quaternion.slerp(_k2, 1 - w); f.A.updateMatrixWorld(true); }
  }
  // one limb's step: u in 0..1 round the cycle -> how far ahead (-1..1), how high (0..1), and where in the swing
  function stepOf(u, duty) {
    u -= Math.floor(u);
    if (u < duty) return { ahead: 1 - 2 * u / duty, lift: 0, off: Math.max(0, (u / duty - 0.72) / 0.28), swing: -1 };
    const v = (u - duty) / (1 - duty);
    return { ahead: -1 + 2 * v * v * (3 - 2 * v), lift: Math.sin(Math.PI * Math.pow(v, 0.8)), off: Math.max(0, 1 - v * 2.2), swing: v };
  }
  // a foot or a fist that is down stays at the spot in the world where it came down (L.down), whatever
  // the body does over it, a turn too; lifted, it goes from there to where the next step should be
  function holdSpot(L, to, S, w) {
    const o = L.off || (L.off = new V3()), spot = L.down || (L.down = new V3());
    if (S.lift <= 0 && w > 0.5) {
      if (!L.on) { L.on = true; spot.copy(to).add(o); }
      o.copy(spot).sub(to);
      _kN.set(0, 1, 0).applyQuaternion(_k3); o.addScaledVector(_kN, -o.dot(_kN));      // along the floor only: the heel may rise over it
      if (o.length() > 0.45) { o.setLength(0.45); spot.copy(to).add(o); }        // it cannot reach that far back: it gives
      to.add(o);
    } else {
      if (L.on) { L.on = false; L.left = (L.left || (L.left = new V3())).copy(o); }
      if (L.left && S.swing >= 0) o.copy(L.left).multiplyScalar(1 - ease01(0, 0.8, S.swing)); else o.multiplyScalar(0.8);
      to.addScaledVector(o, w);
    }
    return to;
  }
  function plant(c, dt) {
    const W = c.walk, K = c.knuckles, H = c.posed, hands = H && H.hands;
    c.pk = c.pk || [];
    c.fists.forEach(f => { keep(c, f.A); keep(c, f.E); if (f.K) keep(c, f.K); });
    let w = 0, run = 0, duty = 0.6, amp = 0;
    if (K) {
      keep(c, W.bob); keep(c, K.body); K.feet.forEach(L => { keep(c, L.hip); keep(c, L.foot); });
      if (c.head) keep(c, c.head);
      const v = c.speed, air = Math.abs(c.vUp) > 3;
      const turn = Math.min(4, Math.abs(c.turn || 0)) * (1 - ease01(0.5, 1.2, v));          // turning on the spot: he steps round
      if (turn > 0.3) c.phase += dt * turn * 1.5;
      K.w += ((air ? 0 : Math.max(ease01(0.12, 0.7, v), 0.8 * ease01(0.4, 1.6, turn))) - K.w) * Math.min(1, dt * 12);
      w = K.w; run = ease01(3.3, 4.6, v);
      duty = 0.6 - 0.16 * run;
      amp = Math.min(0.56 + 0.1 * run, duty * knuckleStride(c));
      const G = K.go, gl = Math.hypot(G.x, G.z) + 1e-3, gx = G.x / gl, gz = G.z / gl;
      const ph = c.phase, L = (H && H.lean) || [0, 0, 0], drop = (H && H.drop) || 0;
      // the body: down a little on bent arms, lowest as the weight passes from one pair to the other;
      // the shoulders roll onto the fist that carries and turn with the one that reaches
      const walk = w * (1 - run), bound = w * run;
      const yaw = -0.13 * Math.sin(ph - 0.2) * walk * gz, roll = 0.075 * Math.sin(ph - 1.0) * walk;
      const pitch = 0.05 * walk + 0.028 * Math.sin(2 * ph + 0.6) * walk + (0.05 + 0.2 * Math.cos(ph + 1.7)) * bound;
      W.bob.position.y += (-0.075 - 0.03 * Math.cos(2 * ph - 1.2)) * walk + (-0.06 + 0.13 * Math.cos(ph - 2.9)) * bound - drop;
      W.bob.position.x += 0.045 * Math.sin(ph - 1.0) * walk;
      K.body.rotation.set(K.body.rotation.x + pitch + L[0], K.body.rotation.y + yaw + L[1], K.body.rotation.z + roll + L[2]);
      if (c.head) { c.head.rotation.x -= 0.75 * (pitch + L[0]); c.head.rotation.y -= 0.7 * yaw; c.head.rotation.z -= 0.8 * (roll + L[2]); }
      const base = W.bob.parent;                             // the model's own frame: feet on y = 0, facing +z
      base.updateWorldMatrix(true, true);
      base.getWorldQuaternion(_k3);
      const at = (rest, x, y, z) => _kE.set(rest.x + x, rest.y + y, rest.z + z).applyMatrix4(base.matrixWorld).clone();
      K.feet.forEach((F, i) => {
        const S = stepOf((ph + (i ? Math.PI + (0.5 - Math.PI) * run : 0)) / (2 * Math.PI), duty);
        const toe = (0.55 * S.off - (S.swing > 0.6 ? 0.25 * Math.sin(Math.PI * (S.swing - 0.6) / 0.4) : 0)) * w * Math.max(0, gz);   // the heel leaves first, the toes last
        const to = at(F.ankle, gx * amp * S.ahead * w, (0.2 + 0.1 * run) * S.lift * w + 0.42 * Math.sin(Math.max(0, toe)), gz * amp * S.ahead * w + 0.1 * Math.max(0, toe));
        holdSpot(F, to, S, w);
        const t = aimBone(F.hip, F.len, to), over = clamp(t.length() - F.len.length(), -0.42, 0.16);      // no knee: the thigh slides into the hip
        F.hip.position.addScaledVector(t.normalize(), over);
        F.hip.updateMatrixWorld(true);
        F.foot.quaternion.copy(F.hip.getWorldQuaternion(_k1).invert()).multiply(_k3).multiply(_k2.setFromAxisAngle(X_AXIS, toe));
        F.foot.updateMatrixWorld(true);
      });
      const busy = Math.max(c.cheerE || 0, c.startleE || 0);
      c.fists.forEach((f, i) => {
        const A = f.A, free = A.userData.held || Math.abs(A.userData.restZ || 0) > 1.3 ? 0 : 1 - Math.max(busy, A.userData.gk || 0, hands && hands[i] ? hands[i].w : 0);
        // a level takes the arm, or gives it back, over a moment: at once, it jumped
        f.free = (f.free === undefined ? free : f.free) + clamp(free - (f.free === undefined ? free : f.free), -7 * dt, 7 * dt);
        const wa = w * f.free * f.free * (3 - 2 * f.free);
        if (wa < 0.01) return;
        const off = (i ? 0.35 + (Math.PI - 0.6) * run : Math.PI + 0.35 - 0.1 * run), S = stepOf((ph + off) / (2 * Math.PI), duty);
        const to = at(f.wrist, gx * amp * S.ahead, 0.27 * S.lift + 0.02, gz * amp * S.ahead + 0.14 * gz);
        holdSpot(f, to, S, wa);
        armTo(f, to, f.up, f.wr, _kD.set(i ? 0.45 : -0.45, 0, -1).applyQuaternion(_k3).clone(), wa);
        const curl = (0.9 * S.lift + 0.35 * S.off) * Math.max(0, gz);                            // a lifted fist hangs back
        _k2.setFromAxisAngle(X_AXIS, curl);
        f.K.quaternion.slerp(_k1.copy(f.E.getWorldQuaternion(_k1)).invert().multiply(_k3).multiply(_k2), wa);
        f.K.updateMatrixWorld(true);
      });
    }
    if (hands) {
      c.root.getWorldQuaternion(_k3);
      hands.forEach((h, i) => {
        if (!h || !(h.w > 0)) return;
        const f = c.fists[i], P = h.pole || [i ? 0.8 : -0.8, -0.7, -0.35];
        // on its way to the place or back, the fist itself travels, round the front; blending the arm's
        // turns sent it over his head and behind him, from one frame to the next
        const w = Math.min(1, h.w), to = h.to.clone();
        if (w < 1) {
          f.E.updateWorldMatrix(true, false);
          const own = f.fore.clone().applyMatrix4(f.E.matrixWorld);
          to.sub(own).multiplyScalar(w).add(own).addScaledVector(_kD.set(0, 0, 1).applyQuaternion(_k3), 0.55 * Math.sin(Math.PI * w) * Math.min(1, own.distanceTo(h.to) / 1.6));
        }
        armTo(f, to, f.up, f.fore, _kD.set(P[0], P[1], P[2]).applyQuaternion(_k3).clone(), Math.min(1, w * 5));
      });
    }
  }

  // The karate straight punch (choku-zuki / gyaku-zuki), for the brother: the punching fist waits
  // at the hip palm up (supination), travels in a straight line to the target, and corkscrews in
  // the last stretch so it lands palm down; the other hand pulls back to the hip the opposite way
  // (hikite), its palm turning up. Keys: wrist from the shoulder (forward, up, out) in arm
  // lengths, where the elbow points (forward, up, out), and the turn of the fist (0 palm up,
  // 1 palm down). Times are the hero's (contact at 114 ms); t = 0 is the loaded pose.
  const HIP = [0.02, -0.78, 0.1, -1, -0.25, 0.15], REACH = [0.98, 0.02, -0.12, 0, -1, 0.1];
  const KARATE_PUNCH = [            // [time, F, U, O, poleF, poleU, poleO, ease]
    [0, ...HIP], [0.04, ...HIP, "s"], [0.112, ...REACH, "in"], [0.17, ...REACH, "s"], [0.30, ...HIP, "s"], [0.38, ...HIP, "s"]];
  const KARATE_TURN = [[0, 0], [0.04, 0], [0.085, 0.12], [0.112, 1], [0.17, 1], [0.27, 0], [0.38, 0]];
  const KARATE_PULL = [             // the other hand: out in front while loading, to the hip at contact
    [0, ...REACH], [0.04, ...REACH, "s"], [0.112, ...HIP, "in"], [0.17, ...HIP, "s"], [0.30, ...REACH, "s"], [0.38, ...HIP, "s"]];
  const KARATE_PULL_TURN = [[0, 1], [0.04, 1], [0.112, 0], [0.17, 0], [0.30, 1], [0.38, 0]];
  const _kv = [], _kw = new V3(), _kp = new V3(), _kt = new V3(), _kq = new THREE.Quaternion();
  function sampleKeys(keys, t, into) {
    let i = 1;
    while (i < keys.length - 1 && t > keys[i][0]) i++;
    const a = keys[i - 1], b = keys[i];
    let k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
    k = b[b.length - 1] === "in" ? k * k * (2.2 - 1.2 * k) : k * k * (3 - 2 * k);   // "in": speeds up, stops dead at the target (kime)
    const n = typeof b[b.length - 1] === "string" ? b.length - 2 : b.length - 1;
    for (let j = 0; j < n; j++) into[j] = a[j + 1] + (b[j + 1] - a[j + 1]) * k;
    return into;
  }
  // one arm: wrist and elbow from the keys, then the forearm turns about itself so the thumb
  // (the hand's +z side) points where the fist's turn wants it: out (palm up) -> up -> in (palm down)
  function karateArm(sw, el, keys, turnKeys, t, side, yaw, a1, a2, w) {
    const v = sampleKeys(keys, t, _kv), len = a1 + a2;
    _kw.set(v[2] * side, v[1], v[0]).applyAxisAngle(Y_AXIS, yaw);           // wrist (out is +x on the +x arm)
    _kp.set(v[5] * side, v[4], v[3]).normalize().applyAxisAngle(Y_AXIS, yaw);
    const dist = _kw.length() * len;
    reachArm(sw, el, _kw.normalize(), dist, _kp, a1, a2, w);
    const f = sampleKeys(turnKeys, t, _kv)[0] * Math.PI;
    _kt.set(Math.cos(f) * side, Math.sin(f), 0).applyAxisAngle(Y_AXIS, yaw);  // the thumb, in the shoulder's frame
    _kt.applyQuaternion(_kq.copy(sw.quaternion).invert());                     // into the upper arm
    _kt.applyAxisAngle(_sx.set(1, 0, 0), -el.rotation.x);                      // undo the elbow's bend
    const roll = Math.atan2(_kt.x, _kt.z);
    el.rotation.y += (roll - el.rotation.y) * w;
  }
  function karate(c, X, turn, a1, a2) {
    const W = c.walk, t = X.t, w = X.ik;
    // the punching fist rides the chest until it leaves the hip, then holds the line to the target
    const back = turn * (1 - X.ride);
    if (W.arms[1] && W.elbows[1]) karateArm(W.arms[1], W.elbows[1], KARATE_PUNCH, KARATE_TURN, t, 1, back, a1, a2, w);
    if (W.arms[0] && W.elbows[0]) karateArm(W.arms[0], W.elbows[0], KARATE_PULL, KARATE_PULL_TURN, t, -1, turn * 0.5, a1, a2, w);
  }

  // A model rigged at load (js/models.js) moves like the characters built here. rig = { bones,
  // root }; o = the model's rig spec: o.walk names the bones of the walk cycle, o.rest turns
  // bones away from the file's pose (Yoshi's arms down from the T), o.tail and o.head sway and
  // nod with the steps, o.follow copies the arms the level turns on the code stand-in (marked
  // userData.drives in the builder) onto the model's arm bones, o.breathe names the chest bone.
  function attach(root, probe, rigged, o, standIn) {
    const bones = rigged.bones, c = rig(root, probe), W = o.walk || {};
    c.friend = !!o.friend;
    c.lookFar = o.lookFar || 1;
    for (const [n, r] of Object.entries(o.rest || {})) {
      bones[n].rotation.set(r[0], r[1], r[2]);
      bones[n].userData.restX = r[0]; bones[n].userData.restZ = r[2];
    }
    c.walk = Object.assign({}, W, {
      legs: (W.legs || []).map(([h, k]) => ({ hip: bones[h], knee: k ? bones[k] : null })),
      arms: (W.arms || []).map(n => n ? bones[n] : null),
      bob: rigged.root, bobBase: 0
    });
    // where the hands are: in the frame of the last bone of each arm
    c.tips = (W.arms || []).map((n, i) => {
      const b = W.gestElbows ? W.gestElbows[i] : n, seg = n && (o.segs || []).find(q => q[0] === n), to = (o.tips && o.tips[i]) || (seg && seg[2]);
      return n && to ? { node: bones[b], at: new V3().fromArray(to).sub(new V3().fromArray(o.bones[b].at)) } : null;
    });
    if (o.limbs) {                                        // ankles and wrists: he plants them (plant)
      const at = n => new V3().fromArray(o.bones[n].at), gap = (a, b) => at(b).sub(at(a));
      c.knuckles = { body: bones[o.breathe], go: { x: 0, z: 0 }, w: 0,
        feet: o.limbs.feet.map((n, i) => ({ hip: bones[W.legs[i][0]], foot: bones[n], ankle: at(n), len: gap(W.legs[i][0], n) })) };
      c.fists = o.limbs.fists.map((n, i) => { const A = W.arms[i], E = W.gestElbows[i];
        return { A: bones[A], E: bones[E], K: bones[n], wrist: at(n), up: gap(A, E), wr: gap(E, n), fore: new V3().fromArray(o.tips[i]).sub(at(E)) }; });
    }
    const follow = [];
    if (o.follow && standIn) standIn.traverse(s => {
      const f = s.userData.drives && o.follow[s.userData.drives];
      if (f) follow.push({ src: s, bone: bones[s.userData.drives], z0: f.z0, direct: f.direct, sign: f.sign || 1, rest: (o.rest && o.rest[s.userData.drives]) || [0, 0, 0] });
    });
    if (o.breathe) { c.breathe = bones[o.breathe]; c.breatheAmt = o.breatheAmt || 0.015; }     // the chest rises and falls
    const tail = o.tail && bones[o.tail], head = o.head && bones[o.head];
    if (head) c.head = head;
    if (o.face && rigged.meshes && rigged.meshes[0] && (typeof FX === "undefined" || FX.face)) faceOfModel(c, rigged.meshes[0], o.face);
    c.tick = (t, dt) => {
      const k = clamp(c.speed / (W.full || 4), 0, 1);
      if (tail) {
        const want = Math.sin(t * 2 + c.seed) * 0.25 * (1 - k) - Math.sin(c.phase) * 0.32 * k;
        tail.rotation.y += (want - tail.rotation.y) * Math.min(1, dt * 10);
      }
      if (head) head.rotation.x = Math.sin(t * 1.1 + c.seed) * 0.04 * (1 - k) + Math.sin(c.phase * 2) * 0.05 * k;
      // the level raises the stand-in's arms (holding the beam): the model's arms go with them
      for (const F of follow) {
        if (F.direct) {
          F.bone.rotation.x = F.rest[0] + F.sign * clamp(F.src.rotation.x, 0, 1.25);
          F.bone.rotation.z = F.rest[2] + F.src.rotation.z;
        } else {
          F.bone.userData.restZ = F.rest[2] + F.src.rotation.z - F.z0;
          F.bone.userData.restX = F.rest[0] + F.src.rotation.x;
          F.bone.userData.held = !!F.src.userData.rescuePose;
          if (F.src.userData.rescuePose) {
            F.bone.rotation.x = F.bone.userData.restX;
            F.bone.rotation.z = F.bone.userData.restZ;
          }
        }
      }
      // the elbows of a model that has them (the ape) bend with a gesture, over what the level gave them
      if (W.gestElbows) W.gestElbows.forEach((n, i) => {
        const A = c.walk.arms[i], E = bones[n], G = c.ges || (c.ges = [0, 0]), w = A.userData.gk || 0;
        if (E.rotation.x !== E.userData.wrote) E.userData.base = E.rotation.x;      // the level has moved it since
        G[i] += (w * ((A.userData.ge || 0) - E.userData.base) - G[i]) * Math.min(1, dt * 14);
        E.userData.wrote = E.rotation.x = E.userData.base + G[i];
      });
    };
    return c;
  }

  // the game tells the player's avatar what the hero is doing (index.html)
  function drive(obj, d) {
    if (!obj) return;
    for (const c of live) {
      for (let p = c.root; p; p = p.parent) if (p === obj) { c.drive = d; c.driveT = 0.2; break; }
    }
  }

  // ============================================================
  // the brother: tall and lanky, knitted green beanie with a pompom, a brown mustache with
  // curled tips, a green jacket over a cream shirt, an orange scarf, teal trousers, laced
  // boots, an open bag of tools on his hip (he is the one who fixes things: a hammer, a wrench, a
  // screwdriver, a folding ruler) and his lantern. hammer: true keeps the hammer a part of its own,
  // so a level can put it in his hand (takeHammer, star 2)
  // ============================================================
  const SKIN = 0xf7c9a0;
  function brother(o) {
    o = Object.assign({ height: 1.85, lantern: true, lit: false, sit: false, carry: false, hammer: false }, o || {});
    // carry (the player's brother, star 3): the lantern hangs on his left forearm, so the walk, the
    // jump, the guard hand of the cross and the startle move it with no code of its own
    const own = o.lantern && !o.carry;
    const g = new THREE.Group();
    const inner = group(g);
    const jacket = 0x3d8b4f, trousers = 0x2f5864, boot = 0x6b4423, hair = 0x6a4122;
    // legs: hip -> knee -> boot
    const legs = [];
    for (const sx of [-1, 1]) {
      const hip = group(inner, sx * 0.115, 0.84, 0);
      part().limb([0, 0, 0], [0, -0.34, 0.01], 0.088, 0.075, trousers).build(hip);
      const knee = group(hip, 0, -0.34, 0.01);
      part()
        .limb([0, 0, 0], [0, -0.3, 0], 0.075, 0.068, trousers)
        .torus(0x8a5a33, { at: [0, -0.3, 0], rot: [Math.PI / 2, 0, 0], size: 0.07, tube: 0.3 })
        .ball(boot, { at: [0, -0.38, 0.045], size: [0.095, 0.085, 0.155] })
        .ball(0x2e1d12, { at: [0, -0.445, 0.05], size: [0.1, 0.03, 0.165] })
        .box(0xd9c39a, { at: [0, -0.34, 0.13], size: [0.07, 0.012, 0.03], rot: [0.5, 0, 0] })
        .build(knee);
      legs.push({ hip, knee });
    }
    // torso, belt, scarf, satchel. The player's brother (star 3) has his chest on its
    // own pivot at the waist (`chest`), so a punch turns the hips first and the chest after them;
    // the others keep one torso part (one draw call less)
    // the bag: open at the top, a pocket and a brass buckle outside, the tools standing in it
    const BAG = { at: [0.235, 0.82, -0.075], rot: [0, 0.16, -0.07], size: 1.24 };
    const hammerPart = (p) => p.limb([0, 0, 0], [0, 0.27, 0], 0.017, 0.015, 0xc98f4e).box(0x8f97a6, { at: [0, 0.28, 0.0], size: [0.052, 0.056, 0.15] })
      .box(0x6d7482, { at: [0, 0.28, 0.08], size: [0.062, 0.066, 0.03] });
    const HAMMER_IN_BAG = { at: [0.0, 0.0, -0.07], rot: [-0.12, 0.25, 0.05] };
    const toolBag = (p) => {
      p.box(0x8a5530, { at: [0, -0.02, 0], size: [0.105, 0.2, 0.25] })
        .box(0x5f3819, { at: [0, 0.085, 0], size: [0.12, 0.028, 0.265] })
        .box(0x5f3819, { at: [0, -0.118, 0], size: [0.112, 0.02, 0.256] })
        .box(0xa06a3c, { at: [0.056, -0.035, 0], size: [0.026, 0.11, 0.16] })
        .box(0x74451f, { at: [0.066, 0.012, 0], size: [0.024, 0.035, 0.17] })
        .box(0xf0c040, { at: [0.08, 0.0, 0], size: [0.012, 0.036, 0.036] })
        // a wrench, its open jaw up
        .limb([0.01, 0.02, 0.02], [0.015, 0.2, 0.04], 0.017, 0.015, 0xaab2c0)
        .torus(0xaab2c0, { at: [0.015, 0.235, 0.045], rot: [0, Math.PI / 2, 0.75 * Math.PI], size: 0.034, tube: 0.42, arc: 1.5 * Math.PI })
        // a screwdriver by its red and yellow handle
        .limb([0.0, 0.05, 0.09], [0.0, 0.17, 0.1], 0.024, 0.02, 0xd8382c).ball(0xf2c230, { at: [0.0, 0.18, 0.101], size: 0.023 })
        // a folded yellow ruler
        .box(0xf4cf3a, { at: [-0.028, 0.12, -0.01], size: [0.014, 0.14, 0.045], rot: [0.12, 0, 0] })
        .box(0x3a3a3a, { at: [-0.02, 0.16, -0.012], size: [0.004, 0.008, 0.045], rot: [0.12, 0, 0] });
      if (!o.hammer) p.within(HAMMER_IN_BAG, hammerPart);
      return p;
    };
    const split = !own && !o.sit;
    const chest = split ? group(inner, 0, 0.92, 0) : null, upper = split ? group(chest, 0, -0.92, 0) : inner;
    const hips = (p) => p
      .ball(trousers, { at: [0, 0.86, 0], size: [0.19, 0.12, 0.14] })
      .torus(0x5a3a22, { at: [0, 0.92, 0], rot: [Math.PI / 2, 0, 0], size: [0.18, 0.145, 0.18], tube: 0.16 })
      .box(0xe0b040, { at: [0, 0.92, 0.15], size: [0.06, 0.045, 0.02] })
      .within(BAG, toolBag);
    const torso = (p) => p
      .ball(jacket, { at: [0, 1.1, 0], size: [0.215, 0.3, 0.16] })
      .ball(jacket, { at: [-0.18, 1.3, 0], size: 0.08 }).ball(jacket, { at: [0.18, 1.3, 0], size: 0.08 })
      .ball(0xf3ead2, { at: [0, 1.17, 0.115], size: [0.07, 0.15, 0.05] })
      .ball(0xe0b040, { at: [0, 1.06, 0.155], size: 0.016 }).ball(0xe0b040, { at: [0, 1.15, 0.16], size: 0.016 })
      // the bag's strap, over his -x shoulder, close to the jacket down the chest and the back
      .tube([[-0.15, 1.385, 0], [-0.12, 1.33, 0.09], [-0.055, 1.22, 0.158], [0.02, 1.1, 0.176], [0.1, 0.99, 0.158], [0.18, 0.925, 0.09], [0.225, 0.9, 0.0]], 0.018, 0.018, 0x7a4a2a, { segs: 10, sides: 5, noEnds: true })
      .tube([[-0.15, 1.385, 0], [-0.12, 1.33, -0.09], [-0.055, 1.22, -0.158], [0.02, 1.1, -0.176], [0.1, 1.0, -0.158], [0.17, 0.95, -0.12]], 0.018, 0.018, 0x7a4a2a, { segs: 8, sides: 5, noEnds: true })
      .cyl(SKIN, { at: [0, 1.43, 0], size: [0.055, 0.1, 0.055] })
      .torus(0xe9892c, { at: [0, 1.4, 0], rot: [Math.PI / 2, 0, 0], size: 0.1, tube: 0.48 })
      .ball(0xe9892c, { at: [0.07, 1.29, 0.12], size: [0.045, 0.12, 0.025], rot: [0.2, 0, 0.25] })
      .ball(0xd07420, { at: [0.12, 1.31, 0.1], size: [0.04, 0.09, 0.022], rot: [0.2, 0, 0.45] });
    if (split) { hips(part()).build(inner); torso(part()).build(upper); }
    else torso(hips(part())).build(inner);
    // head: long kind face, round nose, brown hair, knitted beanie
    const head = group(upper, 0, 1.45, 0);
    part()
      .ball(SKIN, { at: [0, 0.17, 0], size: [0.24, 0.255, 0.23], seg: [20, 14] })
      .ball(0xf2b48c, { at: [0, 0.115, 0.235], size: [0.06, 0.055, 0.055], seg: [12, 8] })
      // mustache: two full brown lobes under the nose, the tips curling up
      .ball(hair, { at: [-0.054, 0.07, 0.218], size: [0.07, 0.036, 0.035], rot: [0, -0.35, 0.22], seg: [12, 8] })
      .ball(hair, { at: [0.054, 0.07, 0.218], size: [0.07, 0.036, 0.035], rot: [0, 0.35, -0.22], seg: [12, 8] })
      .ball(hair, { at: [-0.116, 0.088, 0.186], size: [0.034, 0.022, 0.022], rot: [0, -0.7, -0.6] })
      .ball(hair, { at: [0.116, 0.088, 0.186], size: [0.034, 0.022, 0.022], rot: [0, 0.7, 0.6] })
      .ball(SKIN, { at: [-0.235, 0.14, -0.01], size: [0.045, 0.065, 0.035] }).ball(SKIN, { at: [0.235, 0.14, -0.01], size: [0.045, 0.065, 0.035] })
      .ball(hair, { at: [0, 0.22, -0.05], size: [0.25, 0.21, 0.225] })
      .ball(hair, { at: [-0.21, 0.1, 0.02], size: [0.04, 0.08, 0.05] }).ball(hair, { at: [0.21, 0.1, 0.02], size: [0.04, 0.08, 0.05] })
      .ball(hair, { at: [-0.08, 0.32, 0.17], size: [0.08, 0.045, 0.05], rot: [0, 0, 0.3] })
      .ball(hair, { at: [0.06, 0.33, 0.18], size: [0.07, 0.04, 0.05], rot: [0, 0, -0.2] })
      .dome((p, l) => Math.sin(Math.atan2(l.x, l.z) * 14) > 0.2 ? 0x2c6b3a : 0x347a44, { at: [0, 0.29, -0.01], size: [0.255, 0.24, 0.245], seg: [20, 6] })
      .torus((p, l) => Math.sin(Math.atan2(l.y, l.x) * 20) > 0 ? 0x8cc475 : 0x7ab866, { at: [0, 0.29, -0.01], rot: [Math.PI / 2 - 0.06, 0, 0], size: [0.25, 0.245, 0.25], tube: 0.2 })
      .ball(0xf2c94c, { at: [0, 0.55, -0.04], size: 0.075 })
      .ball(0xf29a8a, { at: [-0.13, 0.075, 0.19], size: [0.045, 0.028, 0.02], rot: [0, -0.6, 0] })
      .ball(0xf29a8a, { at: [0.13, 0.075, 0.19], size: [0.045, 0.028, 0.02], rot: [0, 0.6, 0] })
      .build(head);
    const eyeG = eyes(head, { y: 0.205, z: 0.185, gap: 0.085, rx: 0.052, ry: 0.066, rz: 0.04, iris: 0x4e8a3a, yaw: 0.3 });
    // arms: shoulder pivot (the level turns it: waving, pulling the lever) -> swing (the walk)
    const arms = [];
    for (const sx of [-1, 1]) {
      const sh = group(upper, sx * 0.24, 1.31, 0);
      const sw = group(sh); sw.userData.restZ = sx > 0 ? 0.27 : -0.1; sw.rotation.z = sw.userData.restZ;      // the free arm hangs clear of the bag
      // upper arm on the shoulder, the forearm and hand on an elbow joint (it bends as the arm swings)
      part().limb([0, 0, 0], [sx * 0.02, -0.22, 0.01], 0.062, 0.057, jacket).build(sw);
      const el = joint(sw, [sx * 0.02, -0.22, 0.01], (p) => p
        .limb([sx * 0.02, -0.22, 0.01], [sx * 0.04, -0.44, 0.02], 0.057, 0.052, jacket)
        .torus(0xf3ead2, { at: [sx * 0.04, -0.43, 0.02], rot: [Math.PI / 2, 0, 0], size: 0.05, tube: 0.35 })
        .ball(SKIN, { at: [sx * 0.045, -0.51, 0.03], size: [0.058, 0.068, 0.058] })
        .ball(SKIN, { at: [sx * 0.0, -0.49, 0.07], size: 0.025 })).sw;
      arms.push({ sh, sw, el });
    }
    const armL = arms[0].sh, armR = arms[1].sh;
    // the hammer: in the bag, or in his free hand (its handle ahead of the fist, its face down as he strikes)
    let hammer = null;
    if (o.hammer) {
      hammer = new THREE.Group(); hammerPart(part()).build(hammer);
      hammer.home = group(inner, ...BAG.at); hammer.home.rotation.set(...BAG.rot); hammer.home.scale.setScalar(BAG.size);
      hammer.take = (on) => {
        if (on === hammer.held) return;
        hammer.held = on;
        const at = on ? { at: [0.025, -0.27, 0], rot: [2.5, 0, 0] } : HAMMER_IN_BAG;      // in the fist, the elbow's own frame
        (on ? arms[1].el : hammer.home).add(hammer); hammer.scale.setScalar(on ? BAG.size : 1);
        hammer.position.set(...at.at); hammer.rotation.set(...at.rot);
      };
      hammer.take(false);
      // the arm that swings it, for a blow that lands where it should (takeHammer's hit): the elbow,
      // and from there to the middle of the hammer's head
      hammer.arm = { A: arms[1].sw, E: arms[1].el, up: new V3(0.02, -0.22, 0.01), fore: new V3(0.025, -0.27 + 0.28 * BAG.size * Math.cos(2.5), 0.28 * BAG.size * Math.sin(2.5)) };
    }
    const k = fit(inner, o.height);
    // the lantern hangs from the left hand; it is a child of g so a level can keep it with a model
    let lantern = null, bulb = null, glass = null;
    if (o.lantern) {
      arms[0].sw.rotation.set(-0.45, 0, -0.05); arms[0].sw.userData.restZ = -0.05;
      g.updateMatrixWorld(true);
      const hand = arms[0].sw.localToWorld(new V3(-0.04, -0.56, 0.03));
      g.worldToLocal(hand);
      lantern = o.carry ? group(arms[0].el, -0.02, -0.34, 0.02) : group(g, hand.x, hand.y, hand.z);
      const ls = o.carry ? 1.35 : k * 1.35;          // carried: the elbow's space is already scaled by k
      const fr = group(lantern); fr.scale.setScalar(ls);
      part()
        .torus(0xc8a040, { at: [0, 0.03, 0], size: 0.05, tube: 0.18, arc: Math.PI })
        .cone(0x34343e, { at: [0, -0.02, 0], size: [0.085, 0.07, 0.085] })
        .cyl(0x34343e, { at: [0, -0.06, 0], size: [0.085, 0.02, 0.085] })
        .cyl(0x34343e, { at: [0, -0.245, 0], size: [0.085, 0.03, 0.085] })
        .box(0x34343e, { at: [0.068, -0.15, 0], size: [0.012, 0.18, 0.012] }).box(0x34343e, { at: [-0.068, -0.15, 0], size: [0.012, 0.18, 0.012] })
        .box(0x34343e, { at: [0, -0.15, 0.068], size: [0.012, 0.18, 0.012] }).box(0x34343e, { at: [0, -0.15, -0.068], size: [0.012, 0.18, 0.012] })
        .build(fr);
      glass = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.17, 12),
        new THREE.MeshStandardMaterial({ color: 0xffe9a0, emissive: 0xffc860, emissiveIntensity: o.lit ? 1.2 : 0.5, roughness: 0.3, transparent: true, opacity: 0.85 }));
      glass.position.y = -0.15 * ls; glass.scale.setScalar(ls); lantern.add(glass);
      bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06 * ls, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.2 }));
      bulb.position.y = -0.15 * ls; lantern.add(bulb);
    }
    const c = rig(g, inner);
    c.friend = true;                   // cheers with the hero (cheer())
    c.head = head;                     // it turns to look at the hero (look())
    c.hammer = hammer;
    addBlink(c, eyeG);
    // the brows sit in front of the top of his eyes: the beanie's brim covers everything over them
    features(c, head, eyeG, { brow: [0.088, 0.264], skin: { c: [0, 0.17, 0], r: [0.24, 0.255, 0.23] }, mouth: [0, 0.014, 0.05], lift: [0.016, 0.016], turn: [0.42, 0.42], drop: 0.045,
      brows: (p, s) => p.ball(hair, { at: [s * 0.088, 0.264, 0.243], size: [0.052, 0.0135, 0.016], rot: [0, s * 0.3, -s * 0.1], seg: [10, 6] }),
      lips: p => p.torus(0x6a2a20, { at: [0, 0.028, 0.214], rot: [-0.25, 0, Math.PI], size: 0.042, tube: 0.25, arc: Math.PI }),
      hole: p => p.ball(0x4a1418, { at: [0, 0.014, 0.206], size: [0.036, 0.03, 0.014], seg: [10, 6] }) });
    c.walk = { legs, arms: [own ? null : arms[0].sw, arms[1].sw], elbows: [own ? null : arms[0].el, arms[1].el],
      stride: 1.3, full: 4, amp: 0.65, bob: inner, bobBase: inner.position.y, bobAmt: 0.03 * k, lean: 0.13, dip: 0.09 * k,
      // the hero's cross (strike): his units to this body's, thigh and shin+boot, upper arm and
      // forearm to the wrist, the ankle's height, how far the rear heel lifts the shoe
      strike: { k: 1.3, leg: [0.34, 0.475], arm: [0.22, 0.27], ankle: 0.025, heel: 0.07, lean: 0.5, chest, karate: true } };
    if (o.sit) {                     // riding: hips on the origin, legs astride, both hands forward on the reins
      c.walk = null;
      inner.position.y = -0.84 * k;
      legs.forEach((L, i) => { L.hip.rotation.set(-1.35, 0, (i ? -1 : 1) * 0.42); L.knee.rotation.x = 1.45; });
      arms.forEach((A, i) => { A.sw.rotation.set(-0.7, 0, (i ? 1 : -1) * 0.25); A.el.rotation.x = -0.6; });
    }
    // waiting: now and then he lifts the lantern and looks into it; the lantern follows his hand
    const grip = new V3(-0.02, -0.34, 0.02), _g = new V3();       // the handle, in the left elbow's space
    c.tick = (t, dt) => {
      const e = own && !o.sit ? idle(c, dt, 3) : 0;
      head.rotation.y = Math.sin(t * 0.5 + c.seed) * 0.12 * (1 - e) - 0.3 * e;
      head.rotation.x = Math.sin(t * 0.37 + c.seed) * 0.04 * (1 - e) + 0.22 * e;
      if (!own) return;
      // gestures (issue #92): he holds the lantern out to show it, lifts it with both hands up,
      // and raises it before his face when he cowers
      const show = Math.max(gestureK(c, "show"), 0.7 * gestureK(c, "reach")), guard = Math.max(c.startleE || 0, gestureK(c, "shield"), 0.55 * gestureK(c, "clutch"));
      const ch = Math.max(c.cheerE || 0, gestureK(c, "up"), gestureK(c, "wave"), gestureK(c, "warn")) * (1 - guard);   // cheering: the lantern high over his head
      arms[0].sw.rotation.x = (-0.45 - 0.75 * e - 2.2 * ch) * (1 - show) - 1.65 * show - 0.75 * guard * (1 - show);
      arms[0].el.rotation.x = -1.1 * e * (1 - ch) * (1 - show) - 0.35 * show - 0.9 * guard;
      arms[0].sw.rotation.z = (-0.05 + 0.2 * e) * (1 - show) + 0.12 * show;
      const hv = gestureK(c, "heave");                   // both hands under a heavy rock: the lantern hand too
      if (hv > 0) {
        arms[0].sw.rotation.x += (-0.95 + 0.03 * Math.sin(t * 5) - arms[0].sw.rotation.x) * hv;
        arms[0].el.rotation.x += (-0.75 - arms[0].el.rotation.x) * hv;
        arms[0].sw.rotation.z += (0.12 - arms[0].sw.rotation.z) * hv;
      }
      arms[0].el.updateWorldMatrix(true, false); g.updateWorldMatrix(true, false);
      lantern.position.copy(g.worldToLocal(arms[0].el.localToWorld(_g.copy(grip))));
    };
    c.reachArms = arms; c.reachLen = [0.22, 0.29];                  // the shoulder to the elbow, the elbow to the middle of the hand
    // both hands on a rock (hold): the lantern stands on the floor at his left, behind his heel
    if (lantern) {
      const floorAt = new V3(-0.32, 0.27 * k * 1.35, -0.18);         // g's units: its bottom (0.25 of its scale, k 1.35, under the handle) on the floor
      c.onHold = (w) => { if (!o.carry) lantern.position.lerp(floorAt, w); };
    }
    // a carried lantern stays upright whatever the forearm does: undo the arm's turn, keep the body's.
    // Runs after the walk, the tick and the cross (c.settle), so it sees the arm's final pose
    if (o.carry && lantern) {
      const hold = arms[0].el, qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
      c.settle = () => {
        hold.getWorldQuaternion(qa).invert(); g.getWorldQuaternion(qb);
        lantern.quaternion.copy(qa).multiply(qb);
      };
    }
    return { g, inner, head, armL, armR, legs, lantern, bulb, glass, scale: k };
  }

  // ============================================================
  // the mushroom walker: rust cap with cream spots and a leaf sprout, a cream stem face with
  // big amber eyes and grumpy brows, stubby feet that waddle
  // ============================================================
  function mushroomWalker() {
    const g = new THREE.Group();
    const body = group(g);
    const squash = group(body);
    const capProf = [[0, 1.32], [0.3, 1.29], [0.6, 1.17], [0.82, 0.96], [0.9, 0.8], [0.84, 0.72], [0.6, 0.7], [0, 0.72]];
    const p = part()
      .lathe([[0, 0.12], [0.44, 0.14], [0.5, 0.3], [0.47, 0.5], [0.4, 0.62], [0, 0.66]], (q) => mix(0xe8d2b0, 0xfaecd4, q.y / 0.5), { seg: 24 })
      .lathe(capProf, (q) => mix(0xa8401f, 0xe36a3c, (q.y - 0.72) / 0.5), { seg: 32 })
      .lathe([[0.38, 0.62], [0.6, 0.655], [0.84, 0.72], [0.82, 0.735], [0.6, 0.69], [0.38, 0.65]], (q) => Math.sin(Math.atan2(q.x, q.z) * 30) > 0.3 ? 0xd9bf94 : 0xeedbb6, { seg: 32 });
    // cream spots sitting on the cap (height from the cap profile at that radius)
    const top = capProf.slice(0, 5);     // from the centre of the top out to the rim
    const capY = (r) => { for (let i = 0; i < top.length - 1; i++) { const [r0, y0] = top[i], [r1, y1] = top[i + 1]; if (r <= r1) return y0 + (y1 - y0) * (r - r0) / (r1 - r0); } return 0.8; };
    for (const [r, a, s] of [[0, 0, 0.15], [0.42, 0.4, 0.13], [0.45, 2.3, 0.12], [0.5, 4.1, 0.13], [0.72, 1.2, 0.1], [0.74, 3.1, 0.1], [0.7, 5.2, 0.11], [0.3, 3.6, 0.09], [0.78, 0.0, 0.08]]) {
      const x = Math.sin(a) * r, z = Math.cos(a) * r, y = capY(r);
      const n = new V3(x, (0.95 - y) * -1.2, z).normalize(); if (r < 0.01) n.set(0, 1, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), n);
      const e = new THREE.Euler().setFromQuaternion(q);
      p.ball(0xfff6e4, { at: [x + n.x * 0.03, y + n.y * 0.03, z + n.z * 0.03], rot: [e.x, e.y, e.z], size: [s, s * 0.35, s], seg: [8, 4] });
    }
    p.ball(0x4a2a18, { at: [-0.17, 0.655, 0.47], size: [0.11, 0.035, 0.035], rot: [0, -0.3, -0.38] })
      .ball(0x4a2a18, { at: [0.17, 0.655, 0.47], size: [0.11, 0.035, 0.035], rot: [0, 0.3, 0.38] })
      .torus(0x5a2a1a, { at: [0, 0.28, 0.47], rot: [-0.35, 0, 0], size: 0.07, tube: 0.28, arc: Math.PI })
      .ball(0xffffff, { at: [0.035, 0.285, 0.475], size: [0.022, 0.03, 0.015] })
      .ball(0xf2a07a, { at: [-0.3, 0.33, 0.36], size: [0.07, 0.04, 0.03], rot: [0, -0.7, 0] })
      .ball(0xf2a07a, { at: [0.3, 0.33, 0.36], size: [0.07, 0.04, 0.03], rot: [0, 0.7, 0] })
      .build(squash);
    const eyeG = eyes(squash, { y: 0.45, z: 0.42, gap: 0.17, rx: 0.12, ry: 0.15, rz: 0.085, iris: 0xe89a20, yaw: 0.35, look: 0 });
    // the sprout on top: a thin stem and two leaves with a pale midrib
    const sprout = group(squash, 0, 1.3, 0);
    part()
      .limb([0, 0, 0], [0.02, 0.14, 0], 0.025, 0.02, 0x4f9a3a)
      .ball((q, l) => Math.abs(l.z) < 0.25 ? 0x9ad870 : 0x5cb84a, { at: [-0.1, 0.17, 0], size: [0.12, 0.025, 0.06], rot: [0, 0, 0.45] })
      .ball((q, l) => Math.abs(l.z) < 0.25 ? 0x9ad870 : 0x5cb84a, { at: [0.11, 0.18, 0], size: [0.11, 0.025, 0.055], rot: [0, 0.4, -0.5] })
      .build(sprout);
    // feet
    const feet = [];
    for (const sx of [-1, 1]) {
      const f = group(body, sx * 0.27, 0.13, 0.06);
      part().ball(0x5a3a22, { at: [0, -0.06, 0.05], size: [0.17, 0.11, 0.22] }).ball(0x3e2716, { at: [0, -0.13, 0.05], size: [0.16, 0.03, 0.2] }).build(f);
      feet.push(f);
    }
    // the "!" that pops up when it spots the hero
    const bang = group(g, 0, 2.2, 0);
    part().box(0xff3a2a, { at: [0, 0.12, 0], size: [0.16, 0.42, 0.16] }).ball(0xff3a2a, { at: [0, -0.22, 0], size: 0.09 }).build(bang, { noShadow: true });
    bang.mesh = bang.children[0]; bang.visible = false;
    const c = rig(g, squash);
    addBlink(c, eyeG);
    c.breathe = squash; c.breatheAmt = 0.025;
    c.tick = (t, dt) => {
      const k = clamp(c.speed / 3, 0, 1);
      c.phase += dt * (2 + c.speed * 2.2);
      feet.forEach((f, i) => {
        const s = Math.sin(c.phase + i * Math.PI);
        f.position.y = 0.13 + Math.max(0, s) * 0.09 * k;
        f.rotation.x = -s * 0.35 * k;
      });
      squash.rotation.z = Math.sin(c.phase) * 0.06 * k;
      sprout.rotation.z = Math.sin(t * 3 + c.seed) * 0.18 + Math.sin(c.phase) * 0.2 * k;
    };
    return { g, body, bang, feet };
  }

  // ============================================================
  // the winged turtle: a glossy green shell with raised plates and a cream rim, a round head
  // with a short beak and aviator goggles, four stubby legs and two feathered wings
  // ============================================================
  function wingedTurtle() {
    const g = new THREE.Group();
    const body = group(g);
    const inner = group(body);
    const skin = 0x8cc46a, amber = 0xe8b048;
    const sp = part().ball(0x3f8a4a, { at: [0, 0.95, -0.12], size: [0.64, 0.56, 0.7], seg: [20, 12] });
    // raised plates: one on top and a ring of six around it, following the shell surface
    const plates = [[0, 1]].concat([0, 1, 2, 3, 4, 5].map(i => [i / 6 * Math.PI * 2 + 0.3, 0.62]));
    for (const [a, r] of plates) {
      const ny = Math.sqrt(1 - r * r * 0.55), nx = Math.sin(a) * r * (a === 0 && r === 1 ? 0 : 1), nz = Math.cos(a) * r * (a === 0 && r === 1 ? 0 : 1);
      const n = new V3(nx, a === 0 && r === 1 ? 1 : ny, nz).normalize();
      const at = [n.x * 0.62, 0.95 + n.y * 0.55, -0.12 + n.z * 0.68];
      const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), n), e = new THREE.Euler().setFromQuaternion(q);
      sp.ball(0x5aaa5e, { at, rot: [e.x, e.y, e.z], size: [0.2, 0.06, 0.2], seg: [6, 5] });
    }
    sp.build(inner).material = mats().gloss;
    part()
      .torus(0xf0e0b4, { at: [0, 0.8, -0.1], rot: [Math.PI / 2, 0, 0], size: [0.64, 0.72, 0.64], tube: 0.11 })
      .ball((q) => Math.sin(q.y * 42) > 0.75 ? 0xe2cc94 : 0xf3e2b0, { at: [0, 0.8, 0.16], size: [0.44, 0.37, 0.34] })
      .limb([0, 1.0, 0.3], [0, 1.25, 0.46], 0.13, 0.12, skin)
      .cone(skin, { at: [0, 0.6, -0.75], rot: [-2.0, 0, 0], size: [0.08, 0.3, 0.08] })
      .build(inner);
    const legP = part();
    for (const [x, z] of [[-0.36, 0.3], [0.36, 0.3], [-0.36, -0.36], [0.36, -0.36]]) {
      legP.limb([x, 0.5, z], [x * 1.05, 0.24, z + 0.02], 0.12, 0.11, skin)
        .ball(amber, { at: [x * 1.05, 0.16, z + 0.08], size: [0.13, 0.08, 0.17] });
    }
    legP.build(inner);
    // head: round, a short two-part beak, goggles pushed up on the forehead
    const head = group(inner, 0, 1.38, 0.52);
    part()
      .ball(skin, { size: [0.3, 0.285, 0.33], seg: [20, 14] })
      .ball(amber, { at: [0, -0.06, 0.3], size: [0.11, 0.065, 0.13], kind: "gloss" })
      .ball(0xd09a38, { at: [0, -0.11, 0.26], size: [0.08, 0.04, 0.09] })
      .ball(0xf2a8a0, { at: [-0.17, -0.05, 0.22], size: [0.05, 0.03, 0.02], rot: [0, -0.7, 0] })
      .ball(0xf2a8a0, { at: [0.17, -0.05, 0.22], size: [0.05, 0.03, 0.02], rot: [0, 0.7, 0] })
      .torus(0x6b4423, { at: [0, 0.13, -0.02], rot: [Math.PI / 2 - 0.45, 0, 0], size: [0.3, 0.33, 0.3], tube: 0.1 })
      .within({ at: [0, 0.2, 0.22], rot: [-0.55, 0, 0] }, (q) => {
        for (const sx of [-1, 1]) {
          q.torus(0xd8a640, { at: [sx * 0.1, 0, 0], size: 0.07, tube: 0.3, kind: "gloss" });
          q.ball(0xa8e0ff, { at: [sx * 0.1, 0, 0], size: [0.065, 0.065, 0.025], kind: "gloss" });
        }
        q.box(0x6b4423, { size: [0.06, 0.025, 0.03] });
      })
      .build(head);
    const eyeG = eyes(head, { y: 0.05, z: 0.265, gap: 0.115, rx: 0.085, ry: 0.105, rz: 0.06, iris: 0x4a3018, yaw: 0.4 });
    const dazed = dazedStars(body, 1.9, 0.36); dazed.position.z = 0.52;
    // wings: five fanned feathers each, white with pale blue tips
    const wings = [];
    for (const sx of [-1, 1]) {
      const w = group(body, sx * 0.55, 1.1, -0.1);
      const fan = group(w); fan.rotation.y = -sx * 0.85;       // the fan opens out to the side, so it reads from the front
      const wp = part();
      for (let k = 0; k < 5; k++) {
        const len = 0.98 - k * 0.12;
        wp.ball((q) => mix(0xfdfaf2, 0xbcd8ee, (q.length() - 0.5) / 0.6), { at: [sx * 0.06, 0.3 + len * 0.35 - k * 0.05, -0.12 - k * 0.12], rot: [-0.3 - k * 0.24, 0, 0], size: [0.035, len * 0.27, 0.16], seg: [8, 6] });
      }
      wp.build(fan);
      wings.push({ w, sx });
    }
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.5, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
    shadow.scale.set(1, 0.7, 1);
    // a faint warm ring around the shadow, so the dive mark still reads on dark ground at night
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.32, 1.6, 28),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.z = 0.01;
    shadow.add(ring);
    const c = rig(g, inner);
    c.head = head;                     // it turns to look at the hero (look())
    addBlink(c, eyeG);
    c.breathe = inner; c.breatheAmt = 0.015;
    c.tick = (t, dt) => {
      head.rotation.x = Math.sin(t * 2.4 + c.seed) * 0.08;
      if (dazed.visible) { dazed.rotation.y += dt * 5; head.rotation.z = Math.sin(t * 6) * 0.12; } else head.rotation.z = 0;
    };
    return { g, body, wings, shadow, ring, dazed, head };
  }

  // ============================================================
  // the basalt beetle: a dome of dark basalt columns, a broad front shield with a short horn,
  // glowing amber eyes under it, six legs in two tripods; the glowing cracks on its back
  // (the weak spot) use the level's own material
  // ============================================================
  function hexCell(x, z, size) {           // distance to the edge of the hexagon around (x, z)
    const q = (2 / 3 * x) / size, r = (-1 / 3 * x + Math.sqrt(3) / 3 * z) / size;
    let cx = Math.round(q), cz = Math.round(r), cy = Math.round(-q - r);
    const dx = Math.abs(cx - q), dz = Math.abs(cz - r), dy = Math.abs(cy + q + r);
    if (dx > dy && dx > dz) cx = -cy - cz; else if (dy > dz) cy = -cx - cz; else cz = -cx - cy;
    const px = size * 1.5 * cx, pz = size * Math.sqrt(3) * (cz + cx / 2);
    return { d: Math.hypot(x - px, z - pz) / size, id: cx * 31 + cz * 17 };
  }
  function basaltBeetle(o) {
    o = o || {};
    const g = new THREE.Group();
    const body = group(g);
    const inner = group(body);
    const basalt = (q) => { const h = hexCell(q.x, q.z, 0.2); const v = hash(h.id, 1, 2); return h.d > 0.8 ? 0x1c1922 : mix(0x37333f, 0x4c4858, v); };
    const sp = part().dome(basalt, { at: [0, 0.32, -0.08], size: [0.92, 0.95, 1.02], seg: [28, 10] });
    for (const [x, z, hgt] of [[0, -0.1, 0.22], [0.3, 0.1, 0.16], [-0.28, -0.3, 0.18], [0.2, -0.45, 0.14], [-0.3, 0.15, 0.13], [0.42, -0.2, 0.12]]) {
      const y = 0.32 + 0.95 * Math.sqrt(Math.max(0, 1 - (x / 0.92) ** 2 - ((z + 0.08) / 1.02) ** 2));
      sp.cyl(mix(0x4a4656, 0x5d5a6c, hash(x, z, 1)), { at: [x, y + hgt * 0.2, z], size: [0.15, hgt, 0.15], sides: 6, rot: [x * 0.5, 0, -z * 0.5] });
    }
    sp.build(inner).material = mats().gloss;
    part()
      .torus(0x15131a, { at: [0, 0.33, -0.08], rot: [Math.PI / 2, 0, 0], size: [0.92, 1.02, 0.9], tube: 0.08 })
      .ball((q) => { const h = hexCell(q.x, q.y, 0.16); return h.d > 0.8 ? 0x24212c : mix(0x47435a, 0x5a5670, hash(h.id, 3, 1)); }, { at: [0, 0.68, 0.94], rot: [-0.28, 0, 0], size: [0.7, 0.36, 0.13] })
      .torus(0x7a7490, { at: [0, 0.69, 0.98], rot: [-0.28, 0, 0], size: [0.68, 0.35, 0.6], tube: 0.04 })
      .cone(0xc0b4a0, { at: [0, 1.02, 1.04], rot: [0.55, 0, 0], size: [0.1, 0.38, 0.1], kind: "gloss" })
      .ball(0x2b2733, { at: [0, 0.38, 0.98], size: [0.36, 0.24, 0.22] })
      .cone(0x8a7e6a, { at: [-0.12, 0.24, 1.18], rot: [1.5, 0.3, 0], size: [0.05, 0.18, 0.05] })
      .cone(0x8a7e6a, { at: [0.12, 0.24, 1.18], rot: [1.5, -0.3, 0], size: [0.05, 0.18, 0.05] })
      .build(inner);
    const eyeG = group(inner, 0, 0.48, 1.14);
    part().ball(0xffb030, { at: [-0.16, 0, 0], size: [0.085, 0.07, 0.05], kind: "lit" }).ball(0xffb030, { at: [0.16, 0, 0], size: [0.085, 0.07, 0.05], kind: "lit" })
      .ball(0x3a1a00, { at: [-0.16, 0, 0.04], size: [0.03, 0.045, 0.02], kind: "lit" }).ball(0x3a1a00, { at: [0.16, 0, 0.04], size: [0.03, 0.045, 0.02], kind: "lit" })
      .build(eyeG, { noShadow: true });
    const legsA = group(inner), legsB = group(inner);
    const lp = [part(), part()];
    [[-1, 0.45, 0], [1, 0.05, 1], [-1, -0.4, 0], [1, 0.45, 1], [-1, 0.05, 1], [1, -0.4, 0]].forEach(([sx, z, set]) => {
      lp[set].limb([sx * 0.72, 0.36, z], [sx * 0.98, 0.12, z + 0.06], 0.075, 0.06, 0x1c1a22)
        .ball(0x2b2733, { at: [sx * 1.0, 0.06, z + 0.1], size: [0.08, 0.06, 0.12] });
    });
    lp[0].build(legsA); lp[1].build(legsB);
    // the back: glowing zigzag cracks (scaled by the level when the beetle is stuck)
    const back = group(body, 0, 0.55, -0.6);
    if (o.crackMat) {
      const cp = part();
      [[-0.5, 0.75], [-0.15, 1], [0.2, 0.9], [0.55, 0.7]].forEach(([a, len]) => {
        let x = 0, y = 0.35, z = -0.2;
        for (let k = 0; k < 4; k++) {
          const nx = x + Math.sin(a) * 0.16 + (k % 2 ? 0.05 : -0.05), ny = y - 0.12 * len, nz = z - 0.07;
          cp.limb([x, y, z], [nx, ny, nz], 0.03, 0.025, 0xffffff, { mat: o.crackMat, sides: 5, noEnds: true });
          x = nx; y = ny; z = nz;
        }
      });
      cp.build(back, { noShadow: true });
    }
    const dazed = dazedStars(body, 1.55, 0.45);
    const c = rig(g, inner);
    addBlink(c, eyeG);
    c.breathe = inner; c.breatheAmt = 0.012;
    c.tick = (t, dt) => {
      const k = clamp(c.speed / 2, 0, 1);
      c.phase += dt * (1 + c.speed * 5);
      const s = Math.sin(c.phase);
      legsA.rotation.y = s * 0.28 * k; legsB.rotation.y = -s * 0.28 * k;
      legsA.position.y = Math.max(0, s) * 0.06 * k; legsB.position.y = Math.max(0, -s) * 0.06 * k;
      if (dazed.visible) dazed.rotation.y += dt * 5;
    };
    return { g, body, back, dazed };
  }

  // ============================================================
  // a mine monkey: round and brown with a pale face and belly, big ears, a yellow miner's helmet
  // with a lamp, a curled tail, holding a stone over its head
  // ============================================================
  function mineMonkey() {
    const g = new THREE.Group();
    const body = group(g);
    const inner = group(body);
    const fur = 0x8a5a30, tan = 0xe8c090;
    part()
      .ball(fur, { at: [0, 0.45, 0], size: [0.32, 0.35, 0.29] })
      .ball(tan, { at: [0, 0.42, 0.16], size: [0.21, 0.24, 0.15] })
      .build(inner);
    // legs and arms on their own joints: the legs tuck when it hops or flees, the arms hold the
    // stone overhead only while the stone is there, and come down in front when it is not
    const legs = [], arms = [];
    for (const sx of [-1, 1]) {
      legs.push(joint(inner, [sx * 0.15, 0.24, 0.04], (p) => p
        .limb([sx * 0.15, 0.24, 0.04], [sx * 0.2, 0.08, 0.12], 0.09, 0.08, fur)
        .ball(tan, { at: [sx * 0.21, 0.04, 0.16], size: [0.09, 0.05, 0.12] })));
      arms.push(joint(inner, [sx * 0.25, 0.62, 0], (p) => p
        .limb([sx * 0.25, 0.62, 0], [sx * 0.42, 1.02, 0.08], 0.075, 0.065, fur).limb([sx * 0.42, 1.02, 0.08], [sx * 0.36, 1.42, 0.2], 0.065, 0.06, fur)
        .ball(tan, { at: [sx * 0.37, 1.47, 0.2], size: [0.08, 0.09, 0.08] })));
    }
    const head = group(inner, 0, 0.98, 0.05);
    part()
      .ball(fur, { size: [0.33, 0.3, 0.3], seg: [18, 12] })
      .ball(tan, { at: [-0.09, 0.0, 0.2], size: [0.13, 0.14, 0.1] }).ball(tan, { at: [0.09, 0.0, 0.2], size: [0.13, 0.14, 0.1] })
      .ball(tan, { at: [0, -0.12, 0.22], size: [0.16, 0.1, 0.1] })
      .ball(0x5a3018, { at: [0, -0.07, 0.315], size: [0.035, 0.022, 0.015] })
      .torus(0x5a2a1a, { at: [0, -0.13, 0.31], rot: [-0.3, 0, Math.PI], size: 0.055, tube: 0.25, arc: Math.PI })
      .ball(fur, { at: [-0.33, 0.02, 0], size: [0.12, 0.13, 0.045], rot: [0, -0.4, 0] }).ball(fur, { at: [0.33, 0.02, 0], size: [0.12, 0.13, 0.045], rot: [0, 0.4, 0] })
      .ball(0xf0a0a0, { at: [-0.335, 0.02, 0.03], size: [0.075, 0.085, 0.02], rot: [0, -0.4, 0] }).ball(0xf0a0a0, { at: [0.335, 0.02, 0.03], size: [0.075, 0.085, 0.02], rot: [0, 0.4, 0] })
      .dome(0xf2c230, { at: [0, 0.15, -0.03], size: [0.3, 0.2, 0.29], kind: "gloss" })
      .cyl(0xe0aa20, { at: [0, 0.15, 0.0], size: [0.33, 0.025, 0.33] })
      .box(0xe0aa20, { at: [0, 0.31, -0.03], size: [0.05, 0.07, 0.38] })
      .cyl(0x55555f, { at: [0, 0.26, 0.24], rot: [Math.PI / 2 - 0.3, 0, 0], size: [0.05, 0.05, 0.05] })
      .ball(0xfff2b0, { at: [0, 0.27, 0.27], rot: [-0.3, 0, 0], size: [0.04, 0.04, 0.02], kind: "lit" })
      .build(head);
    const eyeG = eyes(head, { y: 0.02, z: 0.28, gap: 0.09, rx: 0.062, ry: 0.075, rz: 0.042, iris: 0x4a2a10, yaw: 0.3 });
    const tail = group(inner, 0, 0.32, -0.26);
    part().tube([[0, 0, 0], [0, -0.05, -0.25], [0, 0.15, -0.45], [0, 0.42, -0.42], [0, 0.48, -0.25], [0, 0.36, -0.2]], 0.05, 0.035, fur).build(tail);
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), new THREE.MeshStandardMaterial({ color: 0x5a5466, roughness: 0.95, flatShading: true }));
    stone.position.set(0, 1.62, 0.2); stone.castShadow = true; g.add(stone);
    const c = rig(g, inner);
    c.head = head;                     // it turns to look at the hero (look())
    addBlink(c, eyeG);
    c.breathe = inner; c.breatheAmt = 0.02;
    c.tick = (t, dt) => {
      tail.rotation.z = Math.sin(t * 2.6 + c.seed) * 0.35; head.rotation.z = Math.sin(t * 1.3 + c.seed) * 0.08;
      const ease = Math.min(1, dt * 10);
      // the level bounces body.position.y (0 to 0.12) while it waits; fleeing is fast and upward
      const tuck = Math.max(clamp(body.position.y / 0.12, 0, 1), clamp((c.vUp - 1) / 3, 0, 1));
      legs.forEach((L, i) => {
        L.sw.rotation.x += (-0.75 * tuck - L.sw.rotation.x) * ease;
        L.sw.rotation.z += ((i ? 1 : -1) * 0.25 * tuck - L.sw.rotation.z) * ease;
      });
      const down = stone.visible ? 0 : 1;            // no stone: knuckles down in front of the feet
      // waiting with no stone: now and then it scratches its head with the right hand
      const sc = down ? idle(c, dt, 2.4) : 0;
      arms.forEach((A, i) => {
        const wave = down * Math.sin(t * 5 + c.seed + i * Math.PI) * 0.12;
        let x = down * 1.9 + wave, z = (i ? -1 : 1) * down * 0.25;
        if (i === 1 && sc > 0) { x += (0.25 + Math.sin(t * 22) * 0.12 - x) * sc; z += (0.55 - z) * sc; }
        A.sw.rotation.x += (x - A.sw.rotation.x) * ease;
        A.sw.rotation.z += (z - A.sw.rotation.z) * ease;
      });
      head.rotation.z += 0.22 * sc;
    };
    return { g, body, stone, head };
  }

  // ============================================================
  // the young villain: a small blue-violet imp in an orange beret and a paint-splashed smock,
  // two little horns, a toothy grin, a tail dipped in paint, and the magic brush
  // ============================================================
  function youngVillain() {
    const g = new THREE.Group();
    const inner = group(g);
    const skin = 0x5d52c4, belly = 0xc9b8f0;
    const splash = (q) => {
      const h = hash(Math.floor(q.x * 11), Math.floor(q.y * 11), 1);
      return h < 0.09 ? 0xe84a5f : h < 0.17 ? 0x3fb3e0 : h < 0.24 ? 0xf2c230 : h < 0.3 ? 0xb050ff : 0xf6efe0;
    };
    // legs (with the claws) on hip joints, for the walk cycle
    const legs = [];
    for (const sx of [-1, 1]) {
      const L = joint(inner, [sx * 0.14, 0.36, 0], (p) => p
        .limb([sx * 0.14, 0.36, 0], [sx * 0.15, 0.1, 0.02], 0.1, 0.09, skin)
        .ball(skin, { at: [sx * 0.15, 0.06, 0.07], size: [0.11, 0.07, 0.16] })
        .cone(0xf3e6c8, { at: [sx * 0.2, 0.05, 0.21], rot: [1.57, 0, 0], size: [0.025, 0.06, 0.025] })
        .cone(0xf3e6c8, { at: [sx * 0.12, 0.05, 0.22], rot: [1.57, 0, 0], size: [0.025, 0.06, 0.025] }));
      legs.push({ hip: L.sw });
    }
    // the body under a painter's apron: a flat front with paint splashes, straps over the
    // shoulders to the back, a pocket with a spare brush; a ridge of little spikes down the back
    const cream = 0xf3e6c8, apron = 0xf4ecd8;
    const body = part()
      .ball(skin, { at: [0, 0.64, 0], size: [0.34, 0.37, 0.3] })
      .ball(splash, { at: [0, 0.58, 0.16], size: [0.3, 0.32, 0.165], seg: [18, 12] })
      .ball(0xe3d6b8, { at: [0.1, 0.47, 0.285], rot: [-0.45, 0.3, 0], size: [0.085, 0.065, 0.03], seg: [10, 6] })
      .cyl(0x8a5a30, { at: [0.12, 0.54, 0.305], rot: [-0.35, 0, -0.25], size: [0.012, 0.15, 0.012] })
      .ball(0x3fb3e0, { at: [0.14, 0.62, 0.33], size: [0.022, 0.035, 0.022] })
      .ball(0xe84a5f, { at: [0, 0.96, 0.2], size: [0.06, 0.04, 0.04] })
      .cone(0xe84a5f, { at: [-0.04, 0.9, 0.22], rot: [0.2, 0, 0.5], size: [0.03, 0.1, 0.02] })
      .cone(0xe84a5f, { at: [0.04, 0.9, 0.22], rot: [0.2, 0, -0.5], size: [0.03, 0.1, 0.02] });
    for (const sx of [-1, 1]) body.tube([[sx * 0.12, 0.8, 0.27], [sx * 0.17, 0.97, 0.14], [sx * 0.18, 1.0, -0.06], [sx * 0.14, 0.82, -0.26], [sx * 0.08, 0.6, -0.3]], 0.024, 0.024, apron, { noEnds: true, sides: 6 });
    for (const [y, z, k] of [[0.9, -0.22, 0.9], [0.76, -0.285, 1], [0.6, -0.305, 1], [0.44, -0.27, 0.8]])
      body.cone(cream, { at: [0, y, z], rot: [-1.25, 0, 0], size: [0.065 * k, 0.15 * k, 0.065 * k], sides: 6 });
    body.build(inner);
    // the left arm swings with the walk; the right arm holds the brush and rises with it
    const armL = joint(inner, [-0.3, 0.86, 0], (p) => p
      .limb([-0.3, 0.86, 0], [-0.42, 0.58, 0.08], 0.075, 0.065, skin).ball(skin, { at: [-0.44, 0.52, 0.1], size: 0.075 })
      .ball(skin, { at: [-0.49, 0.46, 0.13], size: 0.034 }).ball(skin, { at: [-0.45, 0.45, 0.16], size: 0.034 }).ball(skin, { at: [-0.41, 0.46, 0.15], size: 0.032 }));
    const armR = joint(inner, [0.3, 0.86, 0], (p) => p
      .limb([0.3, 0.86, 0], [0.5, 0.98, 0.1], 0.075, 0.065, skin).ball(skin, { at: [0.54, 1.0, 0.1], size: 0.08 })
      .ball(skin, { at: [0.56, 1.05, 0.165], size: 0.032 }).ball(skin, { at: [0.565, 1.0, 0.175], size: 0.034 }).ball(skin, { at: [0.56, 0.95, 0.165], size: 0.032 }));
    const grip = new V3(0.25, 0.14, 0.1);         // the brush's place in the right hand, in the arm's space
    const head = group(inner, 0, 1.12, 0.03);
    part()
      .ball(skin, { size: [0.31, 0.29, 0.29], seg: [20, 14] })
      .ball(belly, { at: [0, -0.08, 0.2], size: [0.2, 0.13, 0.16] })
      .ball(0x2a2050, { at: [-0.045, -0.01, 0.35], size: [0.018, 0.012, 0.012] })
      .ball(0x2a2050, { at: [0.045, -0.01, 0.35], size: [0.018, 0.012, 0.012] })
      .cone(0xf3e6c8, { at: [0, 0.1, -0.27], rot: [-1.2, 0, 0], size: [0.045, 0.11, 0.045], sides: 6 })
      .cone(0xf3e6c8, { at: [0, -0.07, -0.28], rot: [-1.35, 0, 0], size: [0.04, 0.09, 0.04], sides: 6 })
      .cone(0xf3e6c8, { at: [-0.17, 0.26, -0.03], rot: [0.2, 0, 0.5], size: [0.05, 0.16, 0.05] })
      .cone(0xf3e6c8, { at: [0.17, 0.26, -0.03], rot: [0.2, 0, -0.5], size: [0.05, 0.16, 0.05] })
      .cone(skin, { at: [-0.32, 0.06, -0.02], rot: [0, 0, 1.15], size: [0.08, 0.21, 0.04] })
      .cone(skin, { at: [0.32, 0.06, -0.02], rot: [0, 0, -1.15], size: [0.08, 0.21, 0.04] })
      .ball(0xf07a2a, { at: [0.05, 0.25, -0.02], rot: [0, 0, -0.22], size: [0.33, 0.09, 0.32] })
      .cyl(0xd0601a, { at: [0.08, 0.34, -0.02], rot: [0, 0, -0.22], size: [0.025, 0.06, 0.025] })
      .ball(0xb87ad8, { at: [-0.2, -0.04, 0.2], size: [0.05, 0.03, 0.02], rot: [0, -0.7, 0] })
      .ball(0xb87ad8, { at: [0.2, -0.04, 0.2], size: [0.05, 0.03, 0.02], rot: [0, 0.7, 0] })
      .build(head);
    const eyeG = eyes(head, { y: 0.08, z: 0.22, gap: 0.11, rx: 0.08, ry: 0.095, rz: 0.06, iris: 0xf2c230, yaw: 0.35, pupil: [0.26, 0.72] });
    const tail = group(inner, 0, 0.45, -0.26);
    part().tube([[0, 0, 0], [0, -0.1, -0.25], [0, 0.0, -0.5], [0, 0.25, -0.62]], 0.08, 0.035, skin, { noEnds: true })
      .ball(skin, { at: [0, 0, 0], size: 0.08 })
      .cone(0xf3e6c8, { at: [0, -0.01, -0.24], rot: [-0.4, 0, 0], size: [0.035, 0.09, 0.035], sides: 6 })
      .cone(0xf3e6c8, { at: [0, 0.06, -0.46], rot: [-0.6, 0, 0], size: [0.03, 0.08, 0.03], sides: 6 })
      .ball(0xb050ff, { at: [0, 0.3, -0.64], size: [0.07, 0.1, 0.07] })
      .build(tail);
    // the brush: the level raises it (rotation.x) and lights the tip (emissiveIntensity)
    const brush = group(g, 0.55, 1.0, 0.1);
    part()
      .cyl(0x8a5a30, { at: [0, 0.55, 0], size: [0.045, 1.5, 0.045] })
      .cyl(0xd8a640, { at: [0, 1.3, 0], size: [0.06, 0.14, 0.06], kind: "gloss" })
      .ball(0x5a3a20, { at: [0, -0.2, 0], size: 0.06 })
      .build(brush);
    const tipGeo = new THREE.SphereGeometry(1, 14, 10); tipGeo.scale(0.12, 0.24, 0.12);
    const tip = new THREE.Mesh(tipGeo, new THREE.MeshStandardMaterial({ color: 0xb050ff, emissive: 0x8020ff, emissiveIntensity: 0.6, roughness: 0.4 }));
    tip.position.y = 1.5; brush.add(tip);
    const drip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), tip.material); drip.position.set(0.02, -0.25, 0.02); drip.scale.set(1, 1.5, 1); tip.add(drip);
    const c = rig(g, inner);
    c.head = head;                     // it turns to look at the hero (look())
    addBlink(c, eyeG);
    // built scowling and grinning: rest is that face, and the worried brows turn right over
    features(c, head, eyeG, { brow: [0.11, 0.2], skin: { c: [0, -0.08, 0.2], r: [0.2, 0.13, 0.16] }, mouth: [0.01, -0.115, 0.13], lift: [0.012, 0.045], turn: [0.95, 0.22], drop: 0.085,
      brows: (p, s) => p.ball(0x2a2050, { at: [s * 0.11, 0.2, 0.25], size: [0.08, 0.024, 0.024], rot: [0, s * 0.3, s * 0.5], seg: [10, 6] }),
      lips: p => p.torus(0x2a1a40, { at: [0.01, -0.09, 0.335], rot: [-0.25, 0, Math.PI + 0.12], size: [0.12, 0.075, 0.1], tube: 0.2, arc: Math.PI })
        .ball(0x3a1a3a, { at: [0.01, -0.135, 0.33], rot: [0, 0, 0.12], size: [0.085, 0.035, 0.03] })
        .cone(0xffffff, { at: [-0.04, -0.125, 0.355], rot: [Math.PI, 0, 0], size: [0.02, 0.045, 0.02] })
        .cone(0xffffff, { at: [0.055, -0.12, 0.35], rot: [Math.PI, 0, 0], size: [0.022, 0.05, 0.022] }),
      hole: p => p.ball(0x3a1a3a, { at: [0.01, -0.125, 0.326], size: [0.09, 0.06, 0.03], seg: [10, 6] }) });
    c.breathe = inner; c.breatheAmt = 0.02;
    c.walk = { legs, arms: [armL.sw, null], stride: 0.7, full: 3, amp: 0.6, bob: inner, bobBase: 0, bobAmt: 0.04 };
    const _h = new V3();
    c.tick = (t, dt) => {
      tail.rotation.y = Math.sin(t * 2.2 + c.seed) * 0.4; head.rotation.z = Math.sin(t * 1.7 + c.seed) * 0.07;
      // the level turns brush.rotation.x (0 at rest, down to -2.2 when he winds up): the arm
      // goes up and back with it, and the brush moves to stay in the hand
      // waiting: now and then he twirls the brush in his fingers (the level only ever turns its x)
      const tw = idle(c, dt, 2.2);
      brush.rotation.y += dt * 14 * tw;
      brush.rotation.z = Math.sin(t * 7) * 0.3 * tw;
      head.rotation.x = 0.15 * tw;
      const up = clamp(-brush.rotation.x / 2.2, 0, 1), ease = Math.min(1, dt * 18);
      armR.sw.rotation.z += (up * 0.95 - armR.sw.rotation.z) * ease;
      armR.sw.rotation.x += (-up * 0.45 - armR.sw.rotation.x) * ease;
      armR.sw.updateWorldMatrix(true, false); g.updateWorldMatrix(true, false);
      brush.position.copy(g.worldToLocal(armR.sw.localToWorld(_h.copy(grip))));
    };
    return { g, brush, tip, head };
  }

  // ============================================================
  // the ink squid: an indigo bullet-shaped mantle fading to lavender, two fins, glowing lilac
  // spots, big sleepy purple eyes, eight tentacles that pulse as it hovers
  // ============================================================
  function inkSquid() {
    const g = new THREE.Group();          // the level scales this one (the puff before it spits)
    const inner = group(g);
    part()
      .lathe([[0, 2.25], [0.2, 2.18], [0.36, 2.0], [0.48, 1.75], [0.52, 1.45], [0.5, 1.15], [0.42, 0.9], [0.3, 0.76], [0, 0.72]], (q) => mix(0xbfb0ec, 0x40328a, (q.y - 0.8) / 1.1), { seg: 28 })
      .ball(0x4a3a98, { at: [-0.42, 1.98, -0.02], rot: [0, 0, 0.7], size: [0.32, 0.16, 0.04] })
      .ball(0x4a3a98, { at: [0.42, 1.98, -0.02], rot: [0, 0, -0.7], size: [0.32, 0.16, 0.04] })
      .torus(0x2a1a50, { at: [0, 0.9, 0.36], rot: [-0.4, 0, 0], size: 0.045, tube: 0.35 })
      .ball(0xd890c0, { at: [-0.25, 1.02, 0.39], size: [0.06, 0.035, 0.02], rot: [0, -0.6, 0] })
      .ball(0xd890c0, { at: [0.25, 1.02, 0.39], size: [0.06, 0.035, 0.02], rot: [0, 0.6, 0] })
      .build(inner);
    const spots = part();
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2 + 0.3, y = 1.45 + (i % 3) * 0.22, r = 0.52 - (i % 3) * 0.07;
      if (Math.cos(a) > 0.6) continue;         // keep the face clear
      spots.ball(0xe0b0ff, { at: [Math.sin(a) * r, y, Math.cos(a) * r], size: 0.05, kind: "lit", seg: [8, 6] });
    }
    spots.build(inner, { noShadow: true });
    const eyeG = eyes(inner, { y: 1.15, z: 0.38, gap: 0.17, rx: 0.12, ry: 0.14, rz: 0.08, iris: 0x8a50d8, yaw: 0.45, tilt: 0.1 });
    const tent = group(inner, 0, 0.8, 0);
    const tp = part();
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + 0.2, cs = Math.cos(a), sn = Math.sin(a), curl = i % 2 ? 1 : -1;
      tp.tube([[0.24 * sn, 0, 0.24 * cs], [0.32 * sn, -0.35, 0.32 * cs], [0.36 * sn, -0.7, 0.36 * cs],
        [0.46 * sn + 0.08 * curl * cs, -0.92, 0.46 * cs - 0.08 * curl * sn], [0.58 * sn, -0.98, 0.58 * cs]], 0.075, 0.022, (q) => mix(0xc8b8f0, 0x7a64c8, -q.y), { segs: 12, sides: 7 });
    }
    tp.build(tent);
    const c = rig(g, inner);
    addBlink(c, eyeG);
    c.tick = (t) => {
      const s = Math.sin(t * 2.4 + c.seed);
      tent.scale.set(1 + 0.16 * s, 1 - 0.1 * s, 1 + 0.16 * s);
      tent.rotation.y = Math.sin(t * 0.8 + c.seed) * 0.25;
      inner.rotation.z = Math.sin(t * 1.3 + c.seed) * 0.05;
    };
    return { g, inner };
  }

  // ============================================================
  // the big ape: dark brown fur, a tan face and chest, a yellow hard hat with a lamp, a red
  // neckerchief, huge hands; arms pivot at the shoulders and point up (holding the beam)
  // ============================================================
  function bigApe() {
    const g = new THREE.Group();
    const inner = group(g);
    const fur = 0x5a3a22, face = 0xd9a873, muzzle = 0xe8c090;
    const furC = (q) => mix(fur, 0x6e4a2c, hash(Math.floor(q.x * 12), Math.floor(q.y * 12), Math.floor(q.z * 12)) * 0.8);
    // short heavy legs on hip joints, for the walk cycle
    const legs = [-1, 1].map(sx => ({ hip: joint(inner, [sx * 0.5, 0.75, 0], (p) => p
      .limb([sx * 0.5, 0.75, 0], [sx * 0.56, 0.2, 0.05], 0.32, 0.27, furC)
      .ball(0x8a6a4a, { at: [sx * 0.56, 0.1, 0.18], size: [0.3, 0.14, 0.4] })).sw }));
    part()
      .ball(furC, { at: [0, 1.45, 0], size: [0.98, 0.95, 0.78] })
      .ball(face, { at: [0, 1.5, 0.44], size: [0.62, 0.62, 0.38], seg: [20, 14] })
      .torus(0xc8946a, { at: [0, 1.78, 0.66], rot: [-0.5, 0, Math.PI], size: [0.3, 0.12, 0.3], tube: 0.12, arc: Math.PI })
      .ball(furC, { at: [-0.85, 2.0, 0], size: 0.45 }).ball(furC, { at: [0.85, 2.0, 0], size: 0.45 })
      .torus(0xd8382c, { at: [0, 2.28, 0.05], rot: [Math.PI / 2 - 0.15, 0, 0], size: [0.46, 0.42, 0.46], tube: 0.22 })
      .ball(0xd8382c, { at: [0.32, 2.2, 0.38], size: 0.12 })
      .ball((q, l) => l.y > 0.4 ? 0xf0f0e0 : 0xd8382c, { at: [0.4, 2.02, 0.42], rot: [0.2, 0, 0.5], size: [0.08, 0.2, 0.04] })
      .ball(0xd8382c, { at: [0.26, 2.03, 0.45], rot: [0.2, 0, 0.1], size: [0.07, 0.17, 0.04] })
      .build(inner);
    const head = group(inner, 0, 2.45, 0.15);
    part()
      .ball(furC, { at: [0, 0.15, 0], size: [0.58, 0.55, 0.52] })
      .ball(face, { at: [0, 0.05, 0.3], size: [0.45, 0.4, 0.28] })
      .ball(fur, { at: [0, 0.33, 0.5], size: [0.4, 0.07, 0.1] })
      .ball(muzzle, { at: [0, -0.13, 0.45], size: [0.34, 0.22, 0.2] })
      .ball(0x3a2414, { at: [-0.08, -0.06, 0.63], size: [0.05, 0.035, 0.03] }).ball(0x3a2414, { at: [0.08, -0.06, 0.63], size: [0.05, 0.035, 0.03] })
      .torus(0x5a2a1a, { at: [0, -0.2, 0.6], rot: [-0.4, 0, Math.PI], size: [0.13, 0.08, 0.13], tube: 0.18, arc: Math.PI })
      .ball(face, { at: [-0.55, 0.1, 0.05], size: [0.12, 0.15, 0.08] }).ball(face, { at: [0.55, 0.1, 0.05], size: [0.12, 0.15, 0.08] })
      .dome(0xf2c230, { at: [0, 0.4, -0.02], size: [0.6, 0.4, 0.58], kind: "gloss" })
      .cyl(0xe0aa20, { at: [0, 0.4, 0.04], size: [0.66, 0.04, 0.68], kind: "gloss" })
      .box(0xe0aa20, { at: [0, 0.73, -0.02], size: [0.08, 0.12, 0.8], kind: "gloss" })
      .cyl(0x55555f, { at: [0, 0.56, 0.56], rot: [Math.PI / 2 - 0.4, 0, 0], size: [0.1, 0.1, 0.1] })
      .ball(0xfff2b0, { at: [0, 0.58, 0.61], rot: [-0.4, 0, 0], size: [0.08, 0.08, 0.03], kind: "lit" })
      .build(head);
    const eyeG = eyes(head, { y: 0.17, z: 0.56, gap: 0.16, rx: 0.095, ry: 0.11, rz: 0.06, iris: 0x5a3010, yaw: 0.3 });
    const arms = [], swings = [], elbows = [];
    for (const sx of [-1, 1]) {
      // the level turns the shoulder (a: holding the beam, lowering the arms); the walk cycle
      // swings the inner group (sw) with the steps, so the two never fight
      const a = group(g, sx * 0.95, 2.1, 0), sw = group(a);
      part().limb([0, 0, 0], [0, 0.78, 0], 0.34, 0.28, furC)
        .ball(furC, { at: [0, 0.78, 0], size: 0.28 }).build(sw);
      const elbow = group(sw, 0, 0.78, 0);
      elbow.userData.drives = sx < 0 ? "elbowL" : "elbowR";
      part().limb([0, 0, 0], [0, 0.49, 0], 0.28, 0.26, furC)
        .ball(face, { at: [0, 0.72, 0.02], size: [0.36, 0.33, 0.33] })
        .ball(0xc8946a, { at: [0, 0.97, 0.05], size: [0.3, 0.1, 0.26] }).build(elbow);
      elbows.push(elbow);
      a.rotation.z = sx * -0.35;
      a.userData.drives = sx < 0 ? "armL" : "armR";       // an installed model's arm bones follow it
      arms.push(a); swings.push(sw);
    }
    const c = rig(g, inner);
    c.friend = true;                   // cheers with the hero (cheer())
    c.lookFar = 1.6;                   // twice as tall as the others: notices the hero from farther
    c.head = head;                     // it turns to look at the hero (look())
    c.fists = swings.map((sw, i) => ({ A: sw, E: elbows[i], up: new V3(0, 0.78, 0), fore: new V3(0, 0.72, 0.02) }));      // pose()
    addBlink(c, eyeG);
    c.breathe = inner; c.breatheAmt = 0.012;
    // the arms hang down from the shoulder (the level turned it by about pi) when he walks, so the
    // swing is about the arm's own x: forward and back against the legs, never the air pose
    c.walk = { legs, arms: [], stride: 1.7, full: 5, amp: 0.4, bob: inner, bobBase: 0, bobAmt: 0.07, sway: 0.07 };
    c.tick = (t, dt) => {
      head.rotation.y = Math.sin(t * 0.6 + c.seed) * 0.1;
      const k = clamp(c.speed / 5, 0, 1), s = Math.sin(c.phase) * 0.35 * k;
      swings.forEach((sw, i) => {
        const recoil = Math.abs(arms[i].rotation.z) > 1.3 ? -0.85 * c.startleE : 0;
        sw.rotation.x += ((i ? s : -s) + recoil - sw.rotation.x) * Math.min(1, dt * 12);
      });
    };
    return { g, arms, elbows, head };
  }

  // ============================================================
  // the dinosaur: teal with a cream belly, rounded orange plates along the neck and tail, a
  // round snout with freckles, big eyes, a leather saddle; legs walk with the distance covered
  // ============================================================
  function dinosaur() {
    const g = new THREE.Group();
    const inner = group(g);
    const teal = 0x36b5a0, light = 0x5cc9b0, cream = 0xf6ecd0, plate = 0xf0904a;
    part()
      .ball(teal, { at: [0, 0.68, -0.08], size: [0.44, 0.4, 0.6] })
      .ball(cream, { at: [0, 0.62, 0.12], size: [0.34, 0.32, 0.45] })
      .limb([0, 0.95, 0.22], [0, 1.32, 0.48], 0.21, 0.18, teal)
      .ball(cream, { at: [0, 1.05, 0.38], size: [0.14, 0.2, 0.1], rot: [-0.6, 0, 0] })
      .ball(0x9a4a2a, { at: [0, 1.0, -0.33], size: [0.33, 0.07, 0.3] })
      .ball(0xc06a3a, { at: [0, 1.04, -0.33], size: [0.27, 0.05, 0.24] })
      .box(0x6a3a20, { at: [-0.36, 0.82, -0.3], size: [0.03, 0.32, 0.06], rot: [0, 0, 0.35] })
      .box(0x6a3a20, { at: [0.36, 0.82, -0.3], size: [0.03, 0.32, 0.06], rot: [0, 0, -0.35] })
      .build(inner);
    // the little arms on shoulder joints: they swing with the steps
    const arms = [-1, 1].map(sx => joint(inner, [sx * 0.3, 0.9, 0.3], (p) => p
      .limb([sx * 0.3, 0.9, 0.3], [sx * 0.36, 0.72, 0.5], 0.07, 0.06, teal)
      .ball(light, { at: [sx * 0.37, 0.68, 0.54], size: 0.07 })).sw);
    const plates = part();
    [[1.18, 0.4, 0.6], [1.0, 0.17, 0.55], [0.86, -0.75, 0.5], [0.76, -0.98, 0.42], [0.66, -1.2, 0.34]].forEach(([y, z, s]) =>
      plates.ball(plate, { at: [0, y + 0.05, z - 0.06], rot: [0.5, 0, 0], size: [0.04, 0.16 * s / 0.6, 0.12 * s / 0.6] }));
    plates.build(inner);
    const tail = group(inner, 0, 0.7, -0.6);
    part().tube([[0, 0, 0], [0, -0.08, -0.35], [0, -0.12, -0.7], [0.06, -0.04, -0.95]], 0.24, 0.05, teal, { noEnds: true }).build(tail);
    const legs = [];
    for (const sx of [-1, 1]) {
      // thigh on the hip, shin and foot on the knee
      const hip = group(inner, sx * 0.27, 0.58, -0.12);
      part()
        .ball(teal, { at: [0, -0.02, 0], size: [0.2, 0.26, 0.26] })
        .limb([0, -0.1, 0], [0, -0.27, 0.03], 0.13, 0.12, teal)
        .build(hip);
      const knee = joint(hip, [0, -0.27, 0.03], (p) => p
        .limb([0, -0.27, 0.03], [0, -0.42, 0.06], 0.12, 0.11, teal)
        .ball(0xd86a30, { at: [0, -0.5, 0.12], size: [0.17, 0.11, 0.24] })
        .ball(0xf6ecd0, { at: [0, -0.56, 0.12], size: [0.17, 0.035, 0.24] })).sw;
      legs.push({ hip, knee });
    }
    const head = group(inner, 0, 1.45, 0.55);
    part()
      .ball((q) => hash(Math.floor(q.x * 22), Math.floor(q.y * 22), 3) < 0.06 ? 0x2a8a78 : teal, { at: [0, 0.1, 0], size: [0.36, 0.34, 0.36], seg: [22, 16] })
      .ball(light, { at: [0, -0.02, 0.36], size: [0.3, 0.22, 0.3], seg: [22, 14] })
      .ball(0x1f6a5c, { at: [-0.08, 0.09, 0.62], size: [0.03, 0.02, 0.02] }).ball(0x1f6a5c, { at: [0.08, 0.09, 0.62], size: [0.03, 0.02, 0.02] })
      .torus(0x1f5a4c, { at: [0, -0.06, 0.38], rot: [Math.PI / 2 + 0.25, 0, Math.PI], size: [0.27, 0.28, 0.2], tube: 0.04, arc: Math.PI })
      .ball(0xf29a8a, { at: [-0.25, -0.02, 0.4], size: [0.05, 0.03, 0.02], rot: [0, -0.8, 0] })
      .ball(0xf29a8a, { at: [0.25, -0.02, 0.4], size: [0.05, 0.03, 0.02], rot: [0, 0.8, 0] })
      .ball(plate, { at: [0, 0.38, -0.12], rot: [0.4, 0, 0], size: [0.04, 0.12, 0.1] })
      .ball(plate, { at: [0, 0.3, -0.3], rot: [0.8, 0, 0], size: [0.035, 0.1, 0.09] })
      .build(head);
    const eyeG = eyes(head, { y: 0.27, z: 0.17, gap: 0.135, rx: 0.11, ry: 0.14, rz: 0.08, iris: 0x3a2a1a, yaw: 0.35 });
    const c = rig(g, inner);
    c.friend = true;                   // cheers with the hero (cheer())
    c.head = head;                     // it turns to look at the hero (look())
    addBlink(c, eyeG);
    c.breathe = inner; c.breatheAmt = 0.012;
    c.walk = { legs, arms, stride: 1.2, full: 5, amp: 0.55, bob: inner, bobBase: 0, bobAmt: 0.04, noPunch: true, flutter: true, dip: 0.05 };
    c.tick = (t, dt) => {
      // the tail sways slowly at rest, and swings with the steps when it walks; the head nods with them
      const k = clamp(c.speed / 5, 0, 1);
      const want = Math.sin(t * 2 + c.seed) * 0.25 * (1 - k) - Math.sin(c.phase) * 0.32 * k;
      tail.rotation.y += (want - tail.rotation.y) * Math.min(1, dt * 10);
      head.rotation.x = Math.sin(t * 1.1 + c.seed) * 0.05 * (1 - k) + Math.sin(c.phase * 2) * 0.06 * k;
    };
    return { g, head, tail };
  }

  // ============================================================
  // the mushroom friend: a small person under a wide deep-blue cap with glowing cyan spots
  // (a swamp glow mushroom), a moss-green poncho, holding a little glowing mushroom
  // ============================================================
  function mushroomFriend() {
    const g = new THREE.Group();
    const inner = group(g);
    const skin = 0xffe2c4;
    // legs and the free left arm on joints, for the walk cycle; the right hand keeps the mushroom
    const legs = [];
    for (const sx of [-1, 1]) {
      const L = joint(inner, [sx * 0.08, 0.2, 0], (p) => p
        .ball(0x6b4423, { at: [sx * 0.09, 0.05, 0.03], size: [0.08, 0.055, 0.12] })
        .limb([sx * 0.08, 0.2, 0], [sx * 0.09, 0.08, 0.01], 0.05, 0.045, 0xf4ecd8));
      legs.push({ hip: L.sw });
    }
    const armL = joint(inner, [-0.18, 0.4, 0.02], (p) => p
      .limb([-0.18, 0.4, 0.02], [-0.26, 0.24, 0.1], 0.045, 0.04, 0x7aaa52).ball(skin, { at: [-0.27, 0.22, 0.12], size: 0.045 }));
    part()
      .lathe([[0.0, 0.48], [0.15, 0.47], [0.24, 0.36], [0.26, 0.24], [0.2, 0.18], [0, 0.18]], (q) => mix(0x5a8a3a, 0x7aaa52, (q.y - 0.18) / 0.3), { seg: 20 })
      .torus(0x4a7a30, { at: [0, 0.46, 0], rot: [Math.PI / 2, 0, 0], size: 0.13, tube: 0.3 })
      .ball(0x8a5a33, { at: [-0.2, 0.26, 0.05], size: [0.07, 0.07, 0.04], rot: [0, -0.4, 0] })
      .limb([0.18, 0.4, 0.02], [0.22, 0.32, 0.2], 0.045, 0.04, 0x7aaa52).ball(skin, { at: [0.22, 0.31, 0.23], size: 0.045 })
      .ball(skin, { at: [0, 0.62, 0.03], size: [0.23, 0.21, 0.2] })
      .torus(0x8a3a2a, { at: [0, 0.55, 0.215], rot: [-0.3, 0, Math.PI], size: 0.04, tube: 0.28, arc: Math.PI })
      .ball(0xf6a090, { at: [-0.13, 0.57, 0.17], size: [0.04, 0.025, 0.02], rot: [0, -0.6, 0] })
      .ball(0xf6a090, { at: [0.13, 0.57, 0.17], size: [0.04, 0.025, 0.02], rot: [0, 0.6, 0] })
      .lathe([[0, 1.2], [0.12, 1.19], [0.24, 1.15], [0.34, 1.09], [0.43, 1.0], [0.5, 0.9], [0.54, 0.81], [0.53, 0.76], [0.46, 0.74], [0.3, 0.76], [0, 0.78]], (q) => mix(0x1f4f8a, 0x3a86c8, (q.y - 0.74) / 0.4), { seg: 30 })
      .build(inner);
    // glowing spots on the cap and the little mushroom in his hand
    const glow = part();
    for (const [r, a, s] of [[0, 0, 0.1], [0.3, 0.5, 0.08], [0.32, 2.4, 0.08], [0.33, 4.3, 0.08], [0.45, 1.5, 0.06], [0.46, 3.4, 0.06], [0.45, 5.3, 0.06]]) {
      const y = 1.2 - (r / 0.55) ** 2 * 0.36 + 0.01, n = new V3(Math.sin(a) * r, 0.6, Math.cos(a) * r).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), n), e = new THREE.Euler().setFromQuaternion(q);
      glow.ball(0x8ff4ff, { at: [Math.sin(a) * r, y, Math.cos(a) * r], rot: [e.x, e.y, e.z], size: [s, s * 0.3, s], kind: "lit", seg: [10, 6] });
    }
    glow.dome(0x8ff4ff, { at: [0.22, 0.4, 0.24], size: [0.07, 0.05, 0.07], kind: "lit" }).limb([0.22, 0.32, 0.24], [0.22, 0.4, 0.24], 0.02, 0.018, 0xf4ffff, { kind: "lit" });
    glow.build(inner, { noShadow: true });
    const eyeG = eyes(inner, { y: 0.65, z: 0.18, gap: 0.08, rx: 0.055, ry: 0.075, rz: 0.04, iris: 0x2a3a6a, yaw: 0.3 });
    const c = rig(g, inner);
    c.friend = true;                   // cheers with the hero (cheer())
    addBlink(c, eyeG);
    c.breathe = inner; c.breatheAmt = 0.02;
    c.walk = { legs, arms: [armL.sw, null], stride: 0.45, full: 2, amp: 0.6, bob: inner, bobBase: 0, bobAmt: 0.02 };
    return { g };
  }

  // ============================================================
  // the swamp snapper: a flytrap pod (two jaws with cream teeth, plum outside, pink inside) on a
  // curved stem, two little eyes on stalks, broad leaves at its foot
  // ============================================================
  function swampSnapper() {
    const g = new THREE.Group();
    const leaf = (q, l) => Math.abs(l.z) < 0.12 ? 0x7ac860 : mix(0x2f7a35, 0x4a9a42, l.x * 0.5 + 0.5);
    const stem = group(g);
    // the leaves sit inside the stem group (so a model hides them too) and turn back against it,
    // so they stay flat on the ground while the stem bends
    const leaves = group(stem);
    const lp = part();
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + 0.4;
      lp.ball(leaf, { at: [Math.cos(a) * 0.42, 0.08, -Math.sin(a) * 0.42], rot: [0, a, -0.15], order: "YXZ", size: [0.48, 0.04, 0.2] });
    }
    lp.build(leaves);
    part()
      .tube([[0, 0, 0], [0.04, 0.45, 0.02], [-0.04, 0.95, 0.06], [0, 1.4, 0.1]], 0.12, 0.09, 0x2f7a35)
      .ball(leaf, { at: [0.18, 0.62, 0.03], rot: [0, 0, 0.5], size: [0.2, 0.025, 0.09] })
      .ball(leaf, { at: [-0.17, 0.9, 0.05], rot: [0, Math.PI, 0.45], size: [0.18, 0.025, 0.08] })
      .build(stem);
    const head = group(stem, 0, 1.5, 0.1);
    const plum = (q) => hash(Math.floor(q.x * 14), Math.floor(q.y * 14), Math.floor(q.z * 14)) < 0.12 ? 0xd070c0 : 0x8a3a8a;
    const teeth = (p, sy) => { for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.6; p.cone(0xfff6dc, { at: [Math.sin(a) * 0.44, sy * 0.02, 0.2 + Math.cos(a) * 0.48], rot: [sy > 0 ? 0 : Math.PI, 0, 0], size: [0.035, 0.1, 0.035], sides: 6 }); } };
    const lower = group(head, 0, 0, -0.2), upper = group(head, 0, 0, -0.2);
    const lo = part().bowl(plum, { at: [0, 0, 0.2], size: [0.5, 0.3, 0.55] }).ball(0xff5a6a, { at: [0, 0.01, 0.2], size: [0.43, 0.05, 0.47] });
    teeth(lo, 1); lo.build(lower);
    const up = part().dome(plum, { at: [0, 0, 0.2], size: [0.5, 0.36, 0.55] }).ball(0xe84a60, { at: [0, -0.01, 0.2], size: [0.43, 0.04, 0.47] })
      .limb([-0.13, 0.28, 0.1], [-0.15, 0.46, 0.12], 0.035, 0.03, 0x5a9a42).limb([0.13, 0.28, 0.1], [0.15, 0.46, 0.12], 0.035, 0.03, 0x5a9a42);
    teeth(up, -1); up.build(upper);
    const eyeG = eyes(upper, { y: 0.5, z: 0.13, gap: 0.15, rx: 0.07, ry: 0.08, rz: 0.065, iris: 0xd8c020, yaw: 0.25 });
    const dazed = dazedStars(stem, 2.2, 0.4);
    const c = rig(g, stem);
    c.head = head;                     // it turns to look at the hero (look())
    addBlink(c, eyeG);
    c.tick = (t, dt) => {
      const bend = clamp(-stem.rotation.x / 0.75, 0, 1);          // the level bends the stem back before a bite
      const chomp = 0.12 + 0.1 * Math.sin(t * 2.2 + c.seed);
      const open = stem.rotation.x > 0.6 ? 0.05 : Math.max(chomp, bend * 0.8);
      upper.rotation.x += (-open - upper.rotation.x) * Math.min(1, dt * 12);
      lower.rotation.x += (open * 0.35 - lower.rotation.x) * Math.min(1, dt * 12);
      leaves.rotation.x = -stem.rotation.x;
      if (dazed.visible) { dazed.rotation.set(-stem.rotation.x, dazed.rotation.y + dt * 5, 0, "XYZ"); }
    };
    return { g, stem, head, dazed };
  }

  // ============================================================
  // the dinosaur's tongue: comes out from under the round nose, a flat pink band that
  // narrows toward a round sticky tip. The tip is its own mesh, so it stays round however
  // far the band stretches. set(len) places it; reach(k) is the shape of one lick in time.
  // Add g to the dinosaur's root, facing +z: set() puts it in the mouth of whichever body
  // shows, the installed model or the stand-in built here (dinosaur()); the two mouths
  // differ. Two meshes, one material.
  // ============================================================
  let TONGUE = null;
  const MOUTH = { model: [0, 1.15, 0.3], code: [0, 1.24, 0.85] };   // between the nose and the chin
  function tongue(host) {
    if (!TONGUE) {
      const band = new THREE.CylinderGeometry(0.06, 0.1, 1, 12, 1, true);
      band.translate(0, 0.5, 0); band.rotateX(Math.PI / 2); band.scale(1.3, 0.6, 1);
      const tip = new THREE.SphereGeometry(1, 14, 10); tip.scale(0.2, 0.15, 0.21);
      TONGUE = { band, tip, mat: new THREE.MeshStandardMaterial({ color: 0xff5f8f, roughness: 0.35, emissive: 0x401020 }) };
    }
    const g = new THREE.Group(); g.visible = false;
    const band = new THREE.Mesh(TONGUE.band, TONGUE.mat), tip = new THREE.Mesh(TONGUE.tip, TONGUE.mat);
    g.add(band, tip);
    const stand = host && host.children.find(c => c.name === "stand-in");
    function set(len) {
      g.visible = len > 0.12;
      if (!g.visible) return;
      g.position.fromArray(stand && !stand.visible ? MOUTH.model : MOUTH.code);
      band.scale.z = len; tip.position.z = len;
    }
    return { g, band, tip, set };
  }
  // the length of one lick, 0..1 over its time k (0..1): it shoots out, holds a moment
  // at full reach, then snaps back into the mouth, fastest at the very end
  function tongueReach(k) {
    if (k <= 0 || k >= 1) return 0;
    if (k < 0.3) { const u = k / 0.3; return 1 - (1 - u) * (1 - u) * (1 - u); }
    if (k < 0.45) return 1;
    const u = (k - 0.45) / 0.55; return 1 - u * u;
  }

  return {
    update, speaker, FACES, faceOf: obj => { for (const c of live) if (c.face) for (let p = c.root; p; p = p.parent) if (p === obj) return c.face; return null; },
    drive, part, eyes, attach, mount, look, cheer, startle, tongue, tongueReach, gesture, act, hold, pose, fistAt, takeHammer, hammerDown, touch, palm, headAt,
    gestures: Object.keys(GESTURES).concat("cower"),
    brother, mushroomWalker, wingedTurtle, basaltBeetle, mineMonkey, youngVillain, inkSquid, bigApe, dinosaur, mushroomFriend, swampSnapper,
    get count() { return live.length; },
    rigs: () => live            // QA: the animation state of every character
  };
})();
