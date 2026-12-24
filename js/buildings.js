"use strict";

/* ============================================================
   Buildings (issue #173): what a builder would have added to the plain boxes and cylinders.

   The levels build the bodies: the tower of the windmill, the portal of the mine, the huts, the
   citadel. Their sizes are the ones the physics knows, so they stay. Here each of them gets its
   shingles, beams, stones, shutters, ropes and nails, drawn in code and written into one mesh with
   colours by vertex: a building costs one more draw call, whatever is on it.

     const B = Buildings.maker(seed)          collects pieces, then
     B.box(color, at, size, rot, o)           a block; at is its middle
     B.beam(color, a, b, w, h, o)             a beam from a to b
     B.log(color, a, b, r0, r1, sides, o)     a round beam, a post, a root, an open tube
     B.rope(color, a, b, sag, r)              a rope that hangs between two points
     B.quad(color, a, b, c, d)                a flat piece, corners counter-clockwise from outside
     B.into(matrix, fn)                       the pieces fn adds stand in this frame
     B.mesh(surface)                          one mesh; surface: a grain of js/grain.js

   Every piece gets a shade of its own and is a little darker at its foot, so a row of planks is not
   one flat stain. Nothing here can be walked into: a piece keeps to the body it sits on, or hangs
   over the hero's head. `?fx=-buildings` shows the bodies alone.
   ============================================================ */
const Buildings = (() => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, C = h => new THREE.Color(h);
  const clamp01 = x => Math.max(0, Math.min(1, x));
  const v3 = a => a.isVector3 ? a : V(a[0], a[1], a[2]);

  // ---------- the maker ----------
  const FACES = [[1, 5, 7, 3], [4, 0, 2, 6], [2, 3, 7, 6], [0, 4, 5, 1], [4, 6, 7, 5], [0, 1, 3, 2]];      // of a box: +x, -x, +y, -y, +z, -z
  function maker(seed) {
    const pos = [], nrm = [], col = [], rand = Flora.rng(seed || 7);
    let frame = null;
    const _n = V(0, 0, 0), _a = V(0, 0, 0), _b = V(0, 0, 0), _c = C(0);
    const color = h => h && h.isColor ? h : _c.set(h);
    // one triangle, with a shade for each corner
    function tri(a, b, c, k, ka, kb, kc) {
      _n.crossVectors(_a.subVectors(b, a), _b.subVectors(c, a)).normalize();
      for (const [p, s] of [[a, ka], [b, kb], [c, kc]]) { pos.push(p.x, p.y, p.z); nrm.push(_n.x, _n.y, _n.z); col.push(Math.min(1, k.r * s), Math.min(1, k.g * s), Math.min(1, k.b * s)); }
    }
    const place = p => frame ? p.applyMatrix4(frame) : p;
    const shadeOf = o => (o && o.shade || 1) * (1 - (o && o.jit === undefined || !o ? 0.1 : o.jit) + 2 * (o && o.jit === undefined || !o ? 0.1 : o.jit) * rand());
    const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();

    const B = {
      rand,
      get triangles() { return pos.length / 9; },
      into(m, fn) { const was = frame; frame = was ? was.clone().multiply(m) : m; fn(B); frame = was; return B; },
      // eight corners (z, then y, then x), as a block
      block(k, P, o) {
        const c = color(k).clone(), s = shadeOf(o), foot = o && o.foot !== undefined ? o.foot : 0.8;
        P = P.map(place);
        for (const f of FACES) {
          if (o && o.skip && o.skip.includes(FACES.indexOf(f))) continue;
          const [a, b, d, e] = f, S = i => s * (i & 2 ? 1 : foot);
          tri(P[a], P[d], P[b], c, S(a), S(d), S(b)); tri(P[a], P[e], P[d], c, S(a), S(e), S(d));
        }
        return B;
      },
      // o.taper: how much smaller its top is
      box(k, at, size, rot, o) {
        _q.setFromEuler(_e.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0)); _m.compose(v3(at), _q, V(1, 1, 1));
        const P = [], t = o && o.taper !== undefined ? o.taper : 1;
        for (const z of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const x of [-0.5, 0.5]) { const w = y > 0 ? t : 1; P.push(V(x * size[0] * w, y * size[1], z * size[2] * w).applyMatrix4(_m)); }
        // corners in the order z, y, x: index = z * 4 + y * 2 + x
        return B.block(k, P, o);
      },
      beam(k, a, b, w, h, o) {
        a = v3(a); b = v3(b);
        const d = b.clone().sub(a), len = d.length(); d.normalize();
        const up = o && o.up ? o.up.clone() : V(0, 1, 0); if (Math.abs(up.dot(d)) > 0.95) up.set(0, 0, 1);
        const x = V(0, 0, 0).crossVectors(up, d).normalize(), y = V(0, 0, 0).crossVectors(d, x), P = [];
        for (const t of [0, 1]) for (const j of [-0.5, 0.5]) for (const i of [-0.5, 0.5]) P.push(a.clone().addScaledVector(d, len * t).addScaledVector(y, h * j).addScaledVector(x, w * i));
        return B.block(k, P, o);
      },
      // points: a line of points with a radius each; ends closed with a flat cap unless o.open
      tube(k, pts, radii, sides, o) {
        const c = color(k).clone(), light = o && o.light ? C(o.light) : c.clone().multiplyScalar(1.18), s0 = shadeOf(o), rings = [];
        pts = pts.map(v3);
        pts.forEach((p, i) => {
          const d = V(0, 0, 0).subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
          const e1 = V(0.13, 0, 1).cross(d).normalize(), e2 = V(0, 0, 0).crossVectors(d, e1), ring = [];
          for (let j = 0; j < sides; j++) {
            const a = j / sides * TAU, w = radii[i] * (o && o.rough ? 1 + o.rough * (Math.sin(j * 2.4 + i * 1.3 + s0 * 40) * 0.6 + rand() * 0.4) : 1);
            ring.push(place(p.clone().addScaledVector(e1, Math.cos(a) * w).addScaledVector(e2, Math.sin(a) * w)));
          }
          rings.push(ring);
        });
        for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < sides; j++) {
          const j2 = (j + 1) % sides, a = rings[i][j], b = rings[i][j2], e = rings[i + 1][j], f = rings[i + 1][j2], streak = s0 * (0.88 + 0.24 * ((j * 7) % 5) / 4), kk = (j % 3 === 0) ? light : c;
          tri(a, b, e, kk, streak, streak, streak); tri(b, f, e, kk, streak, streak, streak);
        }
        if (!(o && o.open)) for (const [ring, flip] of [[rings[0], true], [rings[rings.length - 1], false]]) for (let j = 1; j + 1 < sides; j++) {
          const kk = o && o.cap ? C(o.cap) : light;
          if (flip) tri(ring[0], ring[j + 1], ring[j], kk, s0, s0, s0); else tri(ring[0], ring[j], ring[j + 1], kk, s0, s0, s0);
        }
        return B;
      },
      log(k, a, b, r0, r1, sides, o) { return B.tube(k, [a, b], [r0, r1], sides || 6, o); },
      rope(k, a, b, sag, r) {
        a = v3(a); b = v3(b);
        const n = 5, pts = [];
        for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t); p.y -= sag * 4 * t * (1 - t); pts.push(p); }
        return B.tube(k, pts, pts.map(() => r || 0.035), 4, { open: true, jit: 0.04 });
      },
      quad(k, a, b, c, d, o) {
        const kk = color(k).clone(), s = shadeOf(o), top = o && o.top || 1, P = [a, b, c, d].map(p => place(v3(p).clone()));
        tri(P[0], P[1], P[2], kk, s, s, s * top); tri(P[0], P[2], P[3], kk, s, s * top, s * top);
        return B;
      },
      // a block rough as a chipped stone: the corners pushed about
      stone(k, at, size, rot, o) {
        _q.setFromEuler(_e.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0)); _m.compose(v3(at), _q, V(1, 1, 1));
        const P = [], j = o && o.chip !== undefined ? o.chip : 0.1;
        for (const z of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const x of [-0.5, 0.5]) P.push(V(x * size[0] * (1 - j * rand()), y * size[1] * (1 - j * rand()), z * size[2] * (1 - j * rand())).applyMatrix4(_m));
        return B.block(k, P, o);
      },
      // a leaf lying on a wall: two triangles about its middle rib
      leaf(k, at, out, size) {
        const n = v3(out).normalize(), up = V(rand() - 0.5, -0.6 - rand(), rand() - 0.5), x = V(0, 0, 0).crossVectors(n, up).normalize(), y = V(0, 0, 0).crossVectors(x, n).normalize(), p = v3(at);
        const tip = p.clone().addScaledVector(y, -size), l = p.clone().addScaledVector(x, size * 0.5).addScaledVector(y, -size * 0.35).addScaledVector(n, size * 0.18), r = p.clone().addScaledVector(x, -size * 0.5).addScaledVector(y, -size * 0.35).addScaledVector(n, size * 0.18);
        const kk = color(k).clone(), s = shadeOf(o3);
        const A = [p.clone(), tip, l, r].map(place);
        tri(A[0], A[2], A[1], kk, s * 0.9, s, s * 1.1); tri(A[0], A[1], A[3], kk, s * 0.9, s * 1.1, s);
        return B;
      },
      // another geometry with colours (a tree of js/flora.js), standing where the matrix says
      put(geo, m) {
        const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, q = g.attributes.normal, c = g.attributes.color, nm = new THREE.Matrix3().getNormalMatrix(m), v = V(0, 0, 0);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
          v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); nrm.push(v.x, v.y, v.z);
          col.push(c.getX(i), c.getY(i), c.getZ(i));
        }
        return B;
      },
      geometry() {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
        g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
        g.computeBoundingSphere();
        return g;
      },
      mesh(surface, name) {
        const m = new THREE.Mesh(B.geometry(), material(surface || "timber"));
        m.name = name || "building detail"; m.userData.noMerge = true;
        return m;
      }
    };
    return B;
  }
  const o3 = { jit: 0.18 };
  const mats = new Map();
  function material(surface) {
    if (!mats.has(surface)) mats.set(surface, Grain.surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, side: THREE.DoubleSide }), surface));
    return mats.get(surface);
  }

  // ---------- things many buildings share ----------
  // Shingles on a cone of n flat sides (a roof): courses of tiles, each a little over the one below.
  // o: { r, y0, h, n, turn, rows, tile (width), colors, x, z }
  function shingles(B, o) {
    const step = TAU / o.n, X = o.x || 0, Z = o.z || 0;
    const at = (a, u, lift) => { const r = o.r * (1 - u) + lift; return V(X + Math.sin(a) * r, o.y0 + o.h * u + lift * 0.5, Z + Math.cos(a) * r); };
    for (let f = 0; f < o.n; f++) {
      const a0 = o.turn + f * step, a1 = a0 + step;
      for (let r = 0; r < o.rows; r++) {
        const u0 = r / o.rows * 0.97, u1 = (r + 1.25) / o.rows * 0.97, wide = 2 * o.r * (1 - u0) * Math.sin(step / 2), count = Math.max(1, Math.round(wide / o.tile));
        for (let i = 0; i < count; i++) {
          const t0 = clamp01((i - (r % 2) * 0.35 + 0.03) / count), t1 = clamp01((i + 1 - (r % 2) * 0.35 - 0.03) / count + (i === count - 1 ? 1 : 0)), lift = 0.1 + 0.05 * B.rand(), top = Math.min(1, u1);
          // the side is flat: a tile lies between the two edges of the side, not on the circle
          const p = (t, u, k) => at(a0, u, k).lerp(at(a1, u, k), t);
          const k = o.colors[Math.floor(B.rand() * o.colors.length)], A = p(t0, u0, lift), D = p(t1, u0, lift), E = p(t1, top, 0.02), F = p(t0, top, 0.02);
          B.quad(k, A, D, E, F, { jit: 0.12, top: 0.9 });
          B.quad(k, p(t0, u0, 0), p(t1, u0, 0), D, A, { shade: 0.62, jit: 0.05 });
        }
      }
      const e0 = at(a0, 0, 0.14), e1 = at(a0, 0.985, 0.08);                       // the ridge over each edge
      B.beam(o.ridge || o.colors[0], e0, e1, 0.26 * (o.scale || 1), 0.16 * (o.scale || 1), { shade: 0.8, up: V(Math.sin(a0), 0.4, Math.cos(a0)) });
    }
  }
  // courses of stones on the flat sides of a body that leans in: r0 at y0, r1 at y1
  function courses(B, o) {
    const step = TAU / o.n;
    for (let f = 0; f < o.n; f++) {
      if (o.skip && o.skip.includes(f)) continue;
      const a0 = o.turn + f * step, a1 = a0 + step, am = (a0 + a1) / 2, out = V(Math.sin(am), 0, Math.cos(am));
      for (let r = 0; r < o.rows; r++) {
        const u = (r + 0.5) / o.rows, y = o.y0 + (o.y1 - o.y0) * u, rad = o.r0 + (o.r1 - o.r0) * u, half = rad * Math.sin(step / 2), apo = rad * Math.cos(step / 2), hh = (o.y1 - o.y0) / o.rows;
        let x = -half + (r % 2 ? -0.3 : 0);
        while (x < half - 0.1) {
          const w = o.wide * (0.7 + 0.7 * B.rand()), xa = Math.max(-half, x), xb = Math.min(half, x + w); x += w;
          if (xb - xa < 0.15 || (o.sparse && B.rand() > o.sparse)) continue;
          const p = V(out.x * apo + out.z * (xa + xb) / 2, y, out.z * apo - out.x * (xa + xb) / 2);
          B.stone(o.colors[Math.floor(B.rand() * o.colors.length)], p, [xb - xa - 0.05, hh - 0.05, o.thick || 0.24], [0, am, 0], { skip: [5], jit: 0.12, chip: o.chip === undefined ? 0.08 : o.chip });
        }
      }
    }
  }
  // ivy climbing a wall: at(x, y) gives { p, n } on it; it grows up from (x, y0)
  function ivy(B, at, o) {
    for (let s = 0; s < o.stems; s++) {
      let x = o.x + (B.rand() - 0.5) * o.spread, y = o.y0, prev = at(x, y);
      const tall = o.tall * (0.5 + 0.5 * B.rand());
      while (y < o.y0 + tall) {
        x += (B.rand() - 0.5) * 0.7; y += 0.45 + 0.3 * B.rand();
        const q = at(x, y), t = (y - o.y0) / tall;
        B.log(0x5a4630, prev.p, q.p, 0.05, 0.035, 3, { open: true });
        for (let i = 0; i < 4 - Math.floor(t * 2); i++) {
          const side = (B.rand() - 0.5) * (1.5 - t), w = at(x + side, y + (B.rand() - 0.5) * 0.7);
          B.leaf([0x3f8a3a, 0x57a545, 0x74b84e, 0x2f7436][Math.floor(B.rand() * 4)], w.p.clone().addScaledVector(w.n, 0.06 + 0.1 * B.rand()), w.n, 0.34 + 0.22 * B.rand());
        }
        prev = q;
      }
    }
  }
  function lantern(B, at, s, glow) {
    const p = v3(at);
    B.box(0x2c2a30, [p.x, p.y + 0.34 * s, p.z], [0.34 * s, 0.1 * s, 0.34 * s], null, { taper: 0.4 });
    B.box(0x2c2a30, [p.x, p.y - 0.24 * s, p.z], [0.32 * s, 0.07 * s, 0.32 * s]);
    B.box(glow || 0xffd98a, p, [0.2 * s, 0.42 * s, 0.2 * s], null, { foot: 1, jit: 0 });
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.box(0x2c2a30, [p.x + x * 0.13 * s, p.y + 0.03 * s, p.z + z * 0.13 * s], [0.035 * s, 0.52 * s, 0.035 * s]);
  }
  function barrel(B, at, r, h, turn) {
    const p = v3(at), n = 9, ring = (y, k) => V(p.x, p.y + y, p.z);
    B.tube(0x8a5f38, [ring(0), ring(h * 0.28), ring(h * 0.72), ring(h)], [r * 0.82, r, r, r * 0.82], n, { cap: 0xa87a4a });
    for (const y of [0.16, 0.84]) B.tube(0x4a4650, [ring(h * y - 0.05), ring(h * y + 0.05)], [r * 0.95, r * 0.95], n, { open: true, jit: 0.02 });
  }
  function crate(B, at, w, h, turn) {
    B.into(new THREE.Matrix4().compose(v3(at), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn || 0), V(1, 1, 1)), () => {
      B.box(0x8a6a40, [0, h / 2, 0], [w * 0.94, h * 0.96, w * 0.94]);
      for (const sz of [-1, 1]) {
        for (const y of [0.08, 0.92]) { B.box(0x6e4c2c, [0, h * y, sz * w * 0.48], [w, h * 0.13, w * 0.07]); B.box(0x6e4c2c, [sz * w * 0.48, h * y, 0], [w * 0.07, h * 0.13, w]); }
        for (const sx of [-1, 1]) B.box(0x6e4c2c, [sx * w * 0.47, h / 2, sz * w * 0.47], [w * 0.13, h, w * 0.13]);
        B.beam(0x7a5633, [-w * 0.4, h * 0.14, sz * w * 0.49], [w * 0.4, h * 0.86, sz * w * 0.49], w * 0.12, w * 0.05);
      }
    });
  }

  // ---------- star 1: the windmill ----------
  // o: { TR, TH (radius at the foot, height), rAt(y), OCT, ROT }. +z faces the route.
  function windmill(o) {
    const B = maker(31), step = TAU / 8, COS = Math.cos(step / 2), WOOD = 0x8a5a3b, DARK = 0x5a3a22;
    const rad = y => o.rAt(y) * o.OCT, lean = Math.atan(1.4 * o.OCT * COS / o.TH);
    // a point on the flat side f (0 faces the route), x to the right along it
    const on = (f, x, y, out) => { const a = f * step, d = rad(y) * COS + (out || 0); return V(Math.sin(a) * d + Math.cos(a) * x, y, Math.cos(a) * d - Math.sin(a) * x); };
    const roofR = o.TR + 1.2, y0 = o.TH + 0.9;
    shingles(B, { r: roofR, y0, h: 6.8, n: 8, turn: o.ROT, rows: 11, tile: 0.82, colors: [0xb94c3a, 0xc7583f, 0xa23f33, 0xcf6a49, 0xae4636], ridge: 0x8e3429 });
    for (let k = 0; k < 8; k++) { const a = k * step; B.beam(DARK, V(Math.sin(a) * rad(o.TH) * COS, o.TH + 0.2, Math.cos(a) * rad(o.TH) * COS), V(Math.sin(a) * (roofR * COS - 0.15), y0 - 0.02, Math.cos(a) * (roofR * COS - 0.15)), 0.24, 0.3); }   // brackets that carry the eaves
    // the stone foot, in courses, and stones that show where the plaster fell
    courses(B, { n: 8, turn: o.ROT, y0: 0, y1: 2.55, r0: o.TR * o.OCT + 0.9, r1: o.TR * o.OCT + 0.54, rows: 4, wide: 1.15, thick: 0.22, colors: [0x9a948a, 0xaba596, 0x8a857c, 0xb7b0a0, 0x7f7a74] });
    for (const [f, x, y, n] of [[1, -0.9, 5.2, 9], [1, 1.2, 12.6, 6], [7, 0.8, 7.4, 8], [7, -1, 15.6, 6], [2, 0.4, 4.4, 8], [6, 0, 5, 9], [3, 0.6, 13, 7], [5, -0.7, 9.8, 8], [4, 0.3, 6, 9], [0, 1.7, 7.6, 5], [0, -1.9, 13.2, 5]])
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / 3), p = on(f, x + (i % 3 - 1) * 0.72 + (row % 2) * 0.34, y + row * 0.36, 0.0);
        B.stone([0xb99a78, 0xa98a6a, 0xc7a985, 0x9c8168][i % 4], p, [0.64 + 0.08 * B.rand(), 0.3, 0.12], [-lean, f * step, 0], { skip: [5], jit: 0.12 });
      }
    // half timber: braces between the corner battens and the bands
    const brace = (f, x0, ya, x1, yb) => B.beam(WOOD, on(f, x0, ya, 0.04), on(f, x1, yb, 0.04), 0.26, 0.14, { up: V(Math.sin(f * step), 0, Math.cos(f * step)) });
    for (let f = 0; f < 8; f++) for (const [ya, yb] of [[2.8, 9.2], [9.8, 17.7], [18.3, o.TH - 0.2]]) {
      if (f === 0) continue;                                              // the side of the door and the windows stays open
      const w0 = rad(ya) * Math.sin(step / 2) - 0.25, w1 = rad(yb) * Math.sin(step / 2) - 0.25;
      if ((f + Math.round(ya)) % 3 === 0) { brace(f, -w0, ya, w1, yb); brace(f, w0, ya, -w1, yb); }
      else if (f % 2) brace(f, -w0, ya, w1, yb); else { brace(f, 0, yb, -w0, ya + 1); brace(f, 0, yb, w0, ya + 1); }
    }
    // small windows on the sides
    for (const [f, y] of [[1, 9.0 + 5], [7, 11.6], [2, 20.4], [6, 21], [3, 6.8], [5, 14]]) {
      const p = on(f, 0, y, 0.05), r = [-lean, f * step, 0];
      B.box(WOOD, p, [1.3, 1.6, 0.2], r); B.box(0x3a3448, on(f, 0, y, 0.13), [0.95, 1.25, 0.12], r); B.box(WOOD, on(f, 0, y, 0.2), [0.1, 1.3, 0.08], r); B.box(WOOD, on(f, 0, y, 0.2), [0.95, 0.1, 0.08], r); B.box(WOOD, on(f, 0, y - 0.9, 0.2), [1.6, 0.15, 0.4], r);
    }
    // the windows of the front: a cross, shutters and a box of flowers under each
    for (const [y, x] of [[10.8, -1.4], [15.5, 1.3], [21, -0.6]]) {
      const r = [-lean, 0, 0];
      B.box(WOOD, on(0, x, y, 0.24), [0.09, 1.5, 0.06], r); B.box(WOOD, on(0, x, y + 0.1, 0.24), [1.1, 0.09, 0.06], r);
      for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) B.box(0x4f7f63, on(0, x + sx * 1.18, y - 0.74 + i * 0.37, 0.14), [0.72, 0.33, 0.1], [-lean - 0.22, 0, 0]);
      B.box(DARK, on(0, x, y - 1.18, 0.5), [1.7, 0.34, 0.42], r);
      for (let i = 0; i < 9; i++) {
        const q = on(0, x - 0.74 + i * 0.185, y - 0.86 + 0.12 * B.rand(), 0.5 + 0.18 * (B.rand() - 0.5));
        B.box([0xff6f91, 0xffd45e, 0xf6f0ff, 0xff8a4a][i % 4], q, [0.17, 0.15, 0.17], [0, B.rand() * 3, 0.3], { taper: 0.6 });
        B.leaf(0x4f9a44, on(0, x - 0.74 + i * 0.185, y - 0.95, 0.72), V(0, 0.2, 1), 0.3);
      }
    }
    // the door: planks, iron bands, a ring, an arch of stones, and a lantern on a bracket
    const zd = rad(4.4) * COS;
    for (let i = 0; i < 5; i++) B.box([0x6a4528, 0x5f3d23, 0x74502f][i % 3], [-0.84 + i * 0.42, 2.6 + 1.75, zd + 0.27], [0.39, 3.45, 0.07]);
    for (const y of [3.5, 5.2]) { B.box(0x35323a, [0, y, zd + 0.33], [1.95, 0.16, 0.05]); for (let i = 0; i < 4; i++) B.box(0x55525c, [-0.8 + i * 0.53, y, zd + 0.37], [0.09, 0.09, 0.05]); }
    B.box(0xc8a24a, [0.7, 4.3, zd + 0.36], [0.13, 0.3, 0.08]);
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.3; B.stone([0xb7b0a0, 0x9a948a, 0xa7a192][i % 3], [Math.sin(a) * 1.95, 6.35 + Math.cos(a) * 0.95, zd + 0.2 - 0.02 * i % 3], [0.52, 0.62, 0.34], [0, 0, -a], { jit: 0.1 }); }
    B.beam(0x35323a, [1.75, 6.3, zd - 0.1], [1.75, 6.3, zd + 0.85], 0.08, 0.08); lantern(B, [1.75, 5.85, zd + 0.8], 1.1);
    // ivy on the two sides next to the front, and a weather vane over the ball
    for (const f of [1, 7]) ivy(B, (x, y) => ({ p: on(f, x, y, 0.05), n: V(Math.sin(f * step), 0.1, Math.cos(f * step)) }), { x: f === 1 ? 1.5 : -1.4, spread: 2.2, y0: 2.4, tall: 8, stems: 5 });
    const top = o.TH + 0.9 + 6.8 + 2.5;
    B.log(0x4a3a2a, [0, top - 0.2, 0], [0, top + 1.5, 0], 0.07, 0.05, 5);
    B.beam(0xd8b04a, [-1.3, top + 1.1, 0], [1.2, top + 1.1, 0], 0.08, 0.1); B.box(0xd8b04a, [1.35, top + 1.1, 0], [0.42, 0.42, 0.07], [0, 0, Math.PI / 4]);
    B.quad(0xb94c3a, V(-1.6, top + 0.8, 0.03), V(-0.9, top + 1.02, 0.03), V(-0.9, top + 1.18, 0.03), V(-1.6, top + 1.5, 0.03));
    for (const [x, z] of [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]) B.beam(0x4a3a2a, [0, top + 0.5, 0], [x, top + 0.5, z], 0.05, 0.05);
    return B.mesh("masonry", "windmill detail");
  }

  // the bridge of star 1: beams under the planks, caps on the posts, and ropes between them.
  // o: { planks, half, top, pos(s, l, h) }: pos gives a point in the planet's frame
  function windBridge(o) {
    const B = maker(47), P = o.pos;
    for (const p of o.planks) {
      const a = p.s0 + 0.02, b = p.s1 - 0.12, up = P((a + b) / 2, p.l, 1).normalize();
      for (const x of [-1, 0, 1]) B.beam(0x7a5233, P(a, p.l + x * (o.half - 0.35), o.top - 0.4), P(b, p.l + x * (o.half - 0.35), o.top - 0.4), 0.28, 0.34, { up });
      for (let s = a + 0.6; s < b; s += 2.2) {
        B.log(0x5f4128, P(s, p.l - o.half - 0.35, o.top - 0.7), P(s, p.l + o.half + 0.35, o.top - 0.7), 0.15, 0.13, 6, { cap: 0xb58a58 });
        for (const x of [-1, 1]) B.beam(0x6b4b30, P(s, p.l + x * (o.half - 0.35), o.top - 0.7), P(s, p.l, o.top - 1.7), 0.14, 0.14, { up });
        B.beam(0x6b4b30, P(s, p.l, o.top - 0.6), P(s, p.l, o.top - 1.95), 0.18, 0.18, { up: P(s, p.l + 1, 1).sub(P(s, p.l, 1)) });
      }
      for (const side of [-1, 1]) {
        const posts = []; for (let s = p.s0; s <= p.s1 + 0.01; s += 4) posts.push(Math.min(s, p.s1)); if ((p.s1 - p.s0) % 4 > 0.5) posts.push(p.s1);
        const l = p.l + side * (o.half + 0.05);
        posts.forEach((s, i) => {
          B.log(0x5a3a22, P(s, l, o.top + 1.46), P(s, l, o.top + 1.62), 0.17, 0.1, 6);
          for (const h of [0.55, 0.98]) B.log(0xd7b982, P(s, l, o.top + h - 0.06), P(s, l, o.top + h + 0.06), 0.165, 0.165, 6, { open: true });
          if (i) for (const h of [0.55, 0.98]) {
            const q0 = P(posts[i - 1], l, o.top + h), q1 = P(s, l, o.top + h), pts = [];
            for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push(P(posts[i - 1] + (s - posts[i - 1]) * t, l, o.top + h - 0.16 * 4 * t * (1 - t) * q0.distanceTo(q1) / 4)); }
            B.tube(0xd7b982, pts, pts.map(() => 0.035), 4, { open: true, jit: 0.04 });
          }
        });
      }
    }
    return B.mesh("timber", "bridge detail");
  }

  // ---------- star 2: the mine ----------
  // frames: [{ s, hw (half the width inside), f (height of the floor), lamp }]; o.at(s, l, h) a point,
  // o.frame(s, f) the matrix that stands at the middle of the way there (x: right, z: back to the landing)
  function mineFrames(frames, o) {
    const B = maker(59), DARK = 0x6e4c2c, WOOD = 0x9a7046, IRON = 0x3a3840;
    frames.forEach((q, i) => B.into(o.frame(q.s, q.f), () => {
      const w = q.hw;
      for (const x of [-1, 1]) {
        B.beam(WOOD, [x * (w - 0.1), 5.3, 0], [x * (w - 1.75), 7.1, 0], 0.32, 0.3);                       // knee brace
        B.box(IRON, [x * w, 6.75, 0], [0.62, 0.5, 0.64]); for (const y of [6.62, 6.88]) B.box(0x6a6670, [x * (w - 0.31), y, 0.16], [0.08, 0.1, 0.1]);
        B.stone(0x5a5560, [x * w, 0.24, 0], [0.95, 0.5, 0.95], [0, 0.2 * x, 0], { jit: 0.12 });
        if ((i + (x > 0 ? 1 : 0)) % 3 === 0) B.box(WOOD, [x * (w - 0.04), 2.2 + (i % 2), 0.02], [0.56, 0.3, 0.56], [0, 0, 0.12 * x]);    // a patch nailed on
      }
      for (const x of [-0.5, 0.32]) B.box(DARK, [x * w, 7.72, 0], [0.5, 0.3, 1.1 + 0.4 * B.rand()], [0, 0.1, 0]);       // wedges against the roof
      if (i % 3 === 1) { B.rope(0xb99a62, [-w * 0.55, 7.0, 0.3], [w * 0.2, 7.0, 0.3], 0.55, 0.045); }
      if (i % 4 === 2) for (let k = 0; k < 6; k++) B.box(IRON, [-w + 0.75, 6.75 - k * 0.24, 0.32], [k % 2 ? 0.05 : 0.17, 0.24, k % 2 ? 0.17 : 0.05]);   // a chain
      if (q.lamp) { for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.8; B.beam(IRON, [w - 0.6 + Math.cos(a) * 0.26, 6.7, 0.35 + Math.sin(a) * 0.26], [w - 0.6 + Math.cos(a) * 0.26, 6.2, 0.35 + Math.sin(a) * 0.26], 0.04, 0.04); } B.box(IRON, [w - 0.6, 6.74, 0.35], [0.66, 0.08, 0.66], null, { taper: 0.4 }); B.box(IRON, [w - 0.6, 6.17, 0.35], [0.56, 0.06, 0.56]); }
      if (q.side) {                                                           // things leaning on the wall, clear of the way
        const x = q.side * (w - 0.55), kind = i % 3;
        if (kind === 0) { barrel(B, [x, 0, 1.3], 0.42, 1.0); barrel(B, [x + 0.05 * q.side, 0, 2.2], 0.36, 0.86); }
        else if (kind === 1) { crate(B, [x, 0, 1.5], 0.8, 0.75, 0.3); crate(B, [x + 0.05, 0.75, 1.45], 0.6, 0.55, -0.2); }
        else { B.log(0x8a6a40, [x - 0.35 * q.side, 0.02, 1.3], [x + 0.35 * q.side, 1.7, 1.55], 0.05, 0.045, 5); B.beam(0x7a7680, [x - 0.1 * q.side, 1.62, 1.1], [x + 0.6 * q.side, 1.5, 2.0], 0.1, 0.12); for (let k = 0; k < 5; k++) B.stone([0x4f4a5a, 0x5d5768, 0xd89a3a][k % 3], [x + (B.rand() - 0.5) * 0.7, 0.14, 2.1 + B.rand() * 0.7], [0.34, 0.3, 0.34], [B.rand(), B.rand() * 3, 0]); }
      }
    }));
    return B.mesh("timber", "mine frames detail");
  }
  function minePortal() {
    const B = maker(61), DARK = 0x6e4c2c, WOOD = 0x9a7046, IRON = 0x3a3840, STONE = [0x5a5560, 0x67616e, 0x4d4855];
    for (const x of [-1, 1]) {
      for (let r = 0; r < 4; r++) B.stone(STONE[r % 3], [x * 5.05, 0.3 + r * 0.62, 0.05], [1.5 - r * 0.1, 0.6, 1.5 - r * 0.1], [0, 0.12 * (r % 2 ? 1 : -1), 0]);
      for (const y of [3.4, 5.4]) { B.box(IRON, [x * 5, y, 0], [0.8, 0.26, 0.8]); for (const z of [-0.2, 0.2]) B.box(0x6a6670, [x * 5 + z, y, 0.42], [0.1, 0.1, 0.06]); }
      B.beam(WOOD, [x * 4.75, 4.2, 0], [x * 2.9, 6.0, 0], 0.4, 0.38);
      B.box(DARK, [x * 6.0, 6.3, 0], [0.5, 0.9, 1.05]); B.box(0xc09a62, [x * 6.27, 6.3, 0], [0.05, 0.62, 0.74]);         // the ends of the lintel, sawn
      B.beam(IRON, [x * 4.6, 5.5, 0.3], [x * 4.6, 5.5, 1.0], 0.09, 0.09); lantern(B, [x * 4.6, 5.0, 0.95], 1.35, 0xffc86a);
    }
    // a small roof of planks over the lintel, and the sign: a pick and a hammer, crossed
    for (let i = 0; i < 13; i++) { const x = -6 + i; B.box([WOOD, 0x8a6238, 0xa87d50][i % 3], [x, 8.35 + 0.05 * B.rand(), 0.75], [0.94, 0.12, 2.3 + 0.3 * B.rand()], [0.35, 0, 0]); }
    B.beam(DARK, [-6.4, 8.0, 0.2], [6.4, 8.0, 0.2], 0.3, 0.36); for (const x of [-5.4, 0, 5.4]) B.beam(DARK, [x, 6.8, 0.1], [x, 8.0, 1.2], 0.2, 0.24);
    for (let i = 0; i < 4; i++) B.box([0x4a3424, 0x553d2a][i % 2], [0, 6.86 + i * 0.29, 0.34], [3.5 + 0.12 * (i % 2), 0.27, 0.08]);
    for (const k of [-1, 1]) { B.beam(0xc8a06a, [-0.75 * k, 6.9, 0.44], [0.6 * k, 7.75, 0.44], 0.1, 0.06, { up: V(0, 0, 1) }); }
    B.beam(0xb8b4c0, [0.22, 7.95, 0.48], [0.95, 7.42, 0.48], 0.13, 0.06, { up: V(0, 0, 1) }); B.box(0xb8b4c0, [-0.6, 7.74, 0.48], [0.52, 0.3, 0.1], [0, 0, 0.6]);
    barrel(B, [6.2, 0, 1.5], 0.55, 1.3); barrel(B, [7.3, 0, 1.2], 0.5, 1.15); crate(B, [-6.4, 0, 1.4], 1.15, 1.05, 0.25); crate(B, [-6.3, 1.05, 1.35], 0.8, 0.75, -0.2);
    return B.mesh("timber", "mine portal detail");
  }
  // A crack that runs like a crack: a crooked line with short branches, thick where it starts.
  // Returns a geometry in the frame of the wall (x across, y up, z out), for the glowing material.
  const thin = t => Math.min(1, 0.12 + 3 * t) * (1 - t) * 1.25;       // how wide a crack is along its way
  function cracks(w, h, n, seed, two) {
    const rand = Flora.rng(seed), pos = [], nrm = [];
    const strip = (pts, w0, z) => {
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], t = V(b.x - a.x, b.y - a.y, 0).normalize(), k0 = w0 * thin(i / (pts.length - 1)), k1 = w0 * thin((i + 1) / (pts.length - 1)), nx = -t.y, ny = t.x;
        const q = [[a.x - nx * k0, a.y - ny * k0], [a.x + nx * k0, a.y + ny * k0], [b.x + nx * k1, b.y + ny * k1], [b.x - nx * k1, b.y - ny * k1]];
        for (const j of z > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { pos.push(q[j][0], q[j][1], z); nrm.push(0, 0, Math.sign(z)); }
      }
    };
    const run = (x, y, a, len, w0, z, depth) => {
      const pts = [V(x, y, 0)], m = 5 + Math.floor(rand() * 3);
      for (let i = 0; i < m; i++) {
        a += (rand() - 0.5) * 1.3; x += Math.cos(a) * len / m; y += Math.sin(a) * len / m;
        x = Math.max(-w * 0.47, Math.min(w * 0.47, x)); y = Math.max(h * 0.04, Math.min(h * 0.96, y));
        pts.push(V(x, y, 0));
        if (depth && rand() < 0.45) run(x, y, a + (rand() < 0.5 ? 1 : -1) * (0.7 + 0.5 * rand()), len * 0.4, w0 * 0.55 * (1 - i / m), z, depth - 1);
      }
      strip(pts, w0, z);
    };
    for (let i = 0; i < n; i++) for (const z of two === undefined ? [0.02] : [two, -two]) run((rand() - 0.5) * w * 0.75, h * (0.25 + 0.5 * rand()), (rand() < 0.5 ? 1 : -1) * (0.6 + rand() * 1.4), Math.min(w, h) * (0.45 + 0.35 * rand()), 0.075 + 0.05 * rand(), z, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    return g;
  }
  // a boulder with flat broken faces, radius about r, in place of a plain dodecahedron
  function boulder(r, seed) {
    const rand = Flora.rng(seed), g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, cuts = [], v = V(0, 0, 0);
    for (let i = 0; i < 12; i++) { const y = 0.95 - 1.7 * (i + 0.5) / 12, a = i * 2.4 + rand() * 0.8, w = Math.sqrt(1 - y * y); cuts.push([V(Math.cos(a) * w, y, Math.sin(a) * w), 0.66 + 0.2 * rand()]); }
    cuts.push([V(0, -1, 0), 0.88]);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let q = 1; for (const [n, d] of cuts) { const k = v.dot(n); if (k > d) q = Math.min(q, d / k); } p.setXYZ(i, v.x * q * r * 1.07, v.y * q * r * 1.07, v.z * q * r * 1.07); }
    g.computeVertexNormals();
    return g;
  }
  // cracks that run over a boulder, on its broken faces. They glow, so they need no normals of their own
  function boulderCracks(geo, n, seed) {
    const rand = Flora.rng(seed), p = geo.attributes.position, pos = [], nrm = [], dirs = [], d = V(0, 0, 0);
    for (let i = 0; i < p.count; i += 3) { const a = V(0, 0, 0).fromBufferAttribute(p, i), b = V(0, 0, 0).fromBufferAttribute(p, i + 1), c = V(0, 0, 0).fromBufferAttribute(p, i + 2); const m = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); dirs.push([m, m.dot(a), a.add(b).add(c).divideScalar(3).normalize()]); }
    const out = u => { let best = null, k = -2; for (const f of dirs) { const q = f[2].dot(u); if (q > k) { k = q; best = f; } } return u.clone().multiplyScalar(best[1] / Math.max(0.3, best[0].dot(u)) + 0.02); };
    const run = (u, a, len, w0, depth) => {
      const e1 = V(0.3, 1, 0.2).cross(u).normalize(), e2 = V(0, 0, 0).crossVectors(u, e1), steps = 6; let prev = null;
      for (let i = 0; i <= steps; i++) {
        const w = w0 * thin(i / steps), t = V(0, 0, 0).addScaledVector(e1, Math.cos(a)).addScaledVector(e2, Math.sin(a)), side = V(0, 0, 0).crossVectors(u, t).normalize(), c = out(u);
        const row = [c.clone().addScaledVector(side, w), c.clone().addScaledVector(side, -w)];
        if (prev) for (const q of [prev[0], prev[1], row[0], prev[1], row[1], row[0]]) { pos.push(q.x, q.y, q.z); d.copy(q).normalize(); nrm.push(d.x, d.y, d.z); }
        prev = row; a += (rand() - 0.5) * 1.2;
        if (depth && i > 0 && rand() < 0.4) run(u.clone(), a + (rand() < 0.5 ? 1 : -1), len * 0.45, w0 * 0.6, depth - 1);
        u = u.clone().addScaledVector(t, len / steps).normalize();
      }
    };
    for (let i = 0; i < n; i++) { const y = 0.8 - 1.2 * (i + 0.5) / n, a = i * 2.4 + rand(), w = Math.sqrt(1 - y * y); run(V(Math.cos(a) * w, y, Math.sin(a) * w), rand() * TAU, 0.9 + 0.5 * rand(), 0.06, 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    return g;
  }
  // the launch pad: stones around it, studs on the rim, and arrows of light pointing up the way
  function pad(r, colors) {
    const B = maker(67), k = colors || [0x5a5f78, 0x6a6f8a, 0x4d5268];
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; B.stone(k[i % 3], [Math.sin(a) * (r + 0.22), 0.2, Math.cos(a) * (r + 0.22)], [r * 0.37, 0.52, 0.6], [0, a, 0], { jit: 0.1 }); }
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; B.box(0xc8a24a, [Math.sin(a) * (r - 0.38), 0.54, Math.cos(a) * (r - 0.38)], [0.3, 0.1, 0.3], [0, a, 0], { taper: 0.6 }); }
    return B.mesh("masonry", "pad detail");
  }

  // ---------- star 1: a floating island far off the route ----------
  // Broken rock in layers under a cap of turf, with a few trees, stones and roots that hang from its rim.
  // r: its radius; every seed gives another outline, depth, slope and wood
  function island(r, seed) {
    const B = maker(seed), R = B.rand, n = 14, f = [R() * TAU, R() * TAU, R() * TAU], deep = r * (0.9 + 1.1 * R()), lean = V((R() - 0.5) * r * 0.7, 0, (R() - 0.5) * r * 0.7), hill = r * (0.06 + 0.2 * R());
    const wide = a => 1 + 0.15 * Math.sin(2 * a + f[0]) + 0.09 * Math.sin(3 * a + f[1]) + 0.05 * Math.sin(5 * a + f[2]);
    const ringOf = (k, y, off, chip) => { const out = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, w = r * k * wide(a) * (1 - (chip || 0) * R()); out.push(V(Math.cos(a) * w + lean.x * off, y - (chip || 0) * r * 0.25 * R(), Math.sin(a) * w + lean.z * off)); } return out; };
    const skin = (a, b, k, o) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; B.quad(k[i % k.length], a[j], a[i], b[i], b[j], o); } };
    // the rock: ledges stand out between the layers
    const rock = [ringOf(0.97, -0.3, 0), ringOf(0.9, -deep * 0.14, 0.05, 0.12), ringOf(0.95, -deep * 0.2, 0.08, 0.1), ringOf(0.7, -deep * 0.4, 0.25, 0.18), ringOf(0.62, -deep * 0.52, 0.4, 0.2), ringOf(0.32, -deep * 0.76, 0.7, 0.25), ringOf(0.05, -deep, 1, 0)];
    const LAYERS = [[0xcfc8c4, 0xc4bdc0], [0xbab4c6, 0xb0aabd], [0xd2c8bc, 0xc8beb6], [0xb4aec2, 0xaaa4b8], [0xc6bdbb, 0xbab3bc], [0xa9a3b8, 0xa09ab0]];
    for (let i = 0; i + 1 < rock.length; i++) skin(rock[i + 1], rock[i], LAYERS[(i + seed) % LAYERS.length], { shade: 1 - 0.05 * i, jit: 0.09 });
    // the turf: a lip that hangs over the rock, and a rise in the middle
    const GREEN = [0x8fc070, 0x82b566, 0x9cc97a, 0x88b872];
    const turf = [ringOf(1.02, -r * 0.09, 0, 0.05), ringOf(1.05, r * 0.02, 0), ringOf(0.72, hill * 0.62, 0), ringOf(0.34, hill * 0.95, 0), ringOf(0.01, hill, 0)];
    for (let i = 0; i + 1 < turf.length; i++) skin(turf[i], turf[i + 1], GREEN, { shade: i ? 1 : 0.72, jit: 0.06 });
    const body = B.triangles * 3;
    // roots under the rim
    for (let i = 0; i < 9; i++) { const a = (i + R()) / 9 * TAU, w = r * wide(a) * 0.99, len = r * (0.16 + 0.3 * R()), x = Math.cos(a), z = Math.sin(a), t = r * 0.025; B.quad([0x7a9a5c, 0x6e6250, 0x64885a][i % 3], V(x * w - z * t, -r * 0.04, z * w + x * t), V(x * w + z * t, -r * 0.04, z * w - x * t), V(x * w * 0.95 + z * t * 0.3, -r * 0.04 - len, z * w * 0.95), V(x * w * 0.95 - z * t * 0.3, -r * 0.04 - len, z * w * 0.95)); }
    const at = (a, k) => V(Math.cos(a) * r * k * wide(a), hill * (1 - k * k) - 0.05 * r * k, Math.sin(a) * r * k * wide(a));
    // its wood: one kind or two, close together on one side
    const woods = [["oak", "birch"], ["pine"], ["blossom", "oak"], ["poplar", "oak"], ["birch"], ["pine", "birch"]][seed % 6], side = R() * TAU, m = new THREE.Matrix4();
    for (let i = 0, count = 2 + Math.floor(R() * 3.4); i < count; i++) {
      const t = Flora.tree(woods[i % woods.length]), p = at(side + (R() - 0.5) * 2.6, 0.12 + 0.55 * R()), k = r * (0.13 + 0.09 * R()) * (t.height > 3 ? 0.8 : 1);
      B.put(i === 0 ? t.near : t.far, m.compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), R() * TAU), V(k, k, k)));
    }
    for (let i = 0; i < 4; i++) { const p = at(side + 2 + R() * 2.4, 0.3 + 0.5 * R()), w = r * (0.07 + 0.1 * R()); B.stone([0xa8a2a8, 0x948e9c][i % 2], p, [w * 1.4, w, w], [R(), R() * TAU, 0.2], { chip: 0.35 }); }
    // chips of rock that float beside it
    for (let i = 0; i < 3; i++) { const a = R() * TAU, w = r * (0.08 + 0.09 * R()); B.stone([0x8f8a9a, 0x7d788c][i % 2], V(Math.cos(a) * r * (1.25 + 0.3 * R()), -deep * (0.15 + 0.5 * R()), Math.sin(a) * r * (1.25 + 0.3 * R())), [w, w * 1.5, w], [R(), R() * TAU, R()], { chip: 0.4 }); }
    // seen from below it would be one dark shape: the light the ground throws back is laid into the normals
    const mesh = B.mesh("islandRock", "floating island"), q = mesh.geometry.attributes.normal, v = V(0, 0, 0);
    for (let i = 0; i < body; i++) { v.fromBufferAttribute(q, i); if (v.y < 0.2) { v.y = 0.2 * v.y + 0.5; v.normalize(); q.setXYZ(i, v.x, v.y, v.z); } }
    return mesh;
  }

  // ---------- star 3: the swamp ----------
  // A hollow stump of roots: x to ±1.2, z (the way he walks) to ±1.6 and a flat top at 2.6, the block the physics knows
  function hollowRoot(seed) {
    const B = maker(seed), BARK = 0x5d4632, LIGHT = 0x7a6044;
    B.box(0x120c0a, [0, 1.15, 0], [1.45, 2.2, 2.2], null, { jit: 0 });
    const n = 13;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + (B.rand() - 0.5) * 0.25, cx = Math.cos(a), cz = Math.sin(a), door = Math.abs(cz) > 0.86;
      const foot = V(cx * (1.4 + 0.35 * B.rand()), -0.15, cz * (1.75 + 0.35 * B.rand())), knee = V(cx * 1.02, 0.9 + 0.5 * B.rand(), cz * 1.42), top = V(cx * 0.82, 2.42, cz * 1.15), r = 0.24 + 0.12 * B.rand();
      if (door) { knee.x += Math.sign(cx || 1) * 0.5; foot.x += Math.sign(cx || 1) * 0.6; }       // the roots part and leave a dark doorway, front and back
      B.tube(BARK, [foot, knee, top], [r * 0.75, r, r * 1.1], 6, { light: LIGHT, rough: 0.16 });
      if (i % 3 === 0) B.tube(BARK, [knee, knee.clone().multiplyScalar(1.32).setY(0.55), V(foot.x * 1.45, -0.15, foot.z * 1.4)], [r * 0.6, r * 0.45, r * 0.2], 5, { light: LIGHT, open: true });
    }
    B.tube(BARK, [V(0, 2.2, 0), V(0, 2.45, 0), V(0, 2.6, 0)], [1.35, 1.42, 1.28], 12, { light: LIGHT, cap: 0xa58862, rough: 0.05 });
    for (const r of [0.95, 0.6, 0.28]) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, b = a + TAU / 10 * 0.9; B.quad(0x7d6242, V(Math.cos(a) * r, 2.615, Math.sin(a) * r), V(Math.cos(b) * r, 2.615, Math.sin(b) * r), V(Math.cos(b) * (r - 0.07), 2.615, Math.sin(b) * (r - 0.07)), V(Math.cos(a) * (r - 0.07), 2.615, Math.sin(a) * (r - 0.07))); }
    for (let i = 0; i < 26; i++) { const a = B.rand() * TAU, y = 1.7 + 0.8 * B.rand(); B.leaf([0x6f9a4a, 0x587f3e, 0x88ab55][i % 3], V(Math.cos(a) * 1.12, y, Math.sin(a) * 1.45), V(Math.cos(a), 0.3, Math.sin(a)), 0.32 + 0.2 * B.rand()); }
    for (let i = 0; i < 5; i++) shelf(B, V(Math.cos(i * 1.3 + seed) * 1.12, 0.8 + 0.3 * i, Math.sin(i * 1.3 + seed) * 1.45), i * 1.3 + seed, 0.3 + 0.1 * B.rand());
    return B.mesh("bark", "hollow root");
  }
  // a shelf of fungus on a trunk
  function shelf(B, at, a, r) {
    const n = 5, k = B.rand() < 0.5 ? 0xe0a85c : 0xd98d6a;
    for (let i = 0; i < n; i++) {
      const b0 = a - 1.3 + 2.6 * i / n, b1 = a - 1.3 + 2.6 * (i + 1) / n, p = b => V(at.x + Math.cos(b) * r, at.y, at.z + Math.sin(b) * r), up = V(at.x, at.y + r * 0.35, at.z), low = V(at.x, at.y - r * 0.1, at.z);
      B.quad(k, p(b0), p(b1), up, up, { jit: 0.06 }); B.quad(0xf2e2c4, p(b1), p(b0), low, low, { jit: 0.04 });
    }
  }
  // the bark of a big round trunk: ribs, roots at the foot, moss, shelves of fungus, and boughs with
  // hanging moss at the top. r0, r1: its radius at the foot and at the height h. front: the side to
  // leave clear (an angle from +x toward +z), wide: how much of it
  function trunk(o) {
    const B = o.B || maker(o.seed || 5), BARK = 0x54402e, LIGHT = 0x735a40, rAt = y => o.r0 + (o.r1 - o.r0) * y / o.h;
    const open = a => o.front === undefined || Math.abs(Math.atan2(Math.sin(a - o.front), Math.cos(a - o.front))) > o.wide;
    const n = o.ribs || 15;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + (B.rand() - 0.5) * 0.2; if (!open(a)) continue;
      const pts = [], radii = [], r = 0.2 + 0.18 * B.rand();
      for (let k = 0; k <= 5; k++) { const y = o.h * k / 5, b = a + 0.12 * Math.sin(k * 1.3 + i); pts.push(V(Math.cos(b) * (rAt(y) - 0.06), y, Math.sin(b) * (rAt(y) - 0.06))); radii.push(r * (1.2 - 0.5 * k / 5)); }
      B.tube(BARK, pts, radii, 5, { light: LIGHT, open: true, rough: 0.12 });
      if (i % 2 === 0) {                                                       // a root that runs out along the ground
        const len = o.root === undefined ? 1.6 : o.root, c = Math.cos(a), s = Math.sin(a);
        B.tube(BARK, [V(c * (o.r0 - 0.2), 1.5, s * (o.r0 - 0.2)), V(c * (o.r0 + 0.25), 0.55, s * (o.r0 + 0.25)), V(c * (o.r0 + 0.35 + len * 0.6), 0.1, s * (o.r0 + 0.35 + len * 0.6)), V(c * (o.r0 + 0.3 + len), -0.2, s * (o.r0 + 0.3 + len))], [0.42, 0.36, 0.22, 0.08], 6, { light: LIGHT, open: true });
      }
    }
    for (let i = 0; i < 60; i++) {
      const a = B.rand() * TAU, y = 0.3 + Math.pow(B.rand(), 1.6) * Math.min(o.h * 0.6, 7); if (!open(a)) continue;
      B.leaf([0x6f8f4a, 0x587a3e, 0x86a257][i % 3], V(Math.cos(a) * (rAt(y) + 0.16), y, Math.sin(a) * (rAt(y) + 0.16)), V(Math.cos(a), 0.2, Math.sin(a)), 0.34 + 0.26 * B.rand());
    }
    for (let i = 0; i < 7; i++) { const a = i * 2.4 + 0.5, y = 1.6 + i * 0.8; if (open(a)) shelf(B, V(Math.cos(a) * rAt(y), y, Math.sin(a) * rAt(y)), a, 0.42 + 0.22 * B.rand()); }
    for (let i = 0; i < 6; i++) {                                               // boughs, and a crown of flat cushions over them
      const a = i / 6 * TAU + 0.4, c = Math.cos(a), s = Math.sin(a), y = o.h * (0.82 + 0.1 * (i % 2)), reach = 3.2 + 1.4 * B.rand();
      const tip = V(c * reach, y + 1.6, s * reach);
      B.tube(BARK, [V(c * o.r1 * 0.7, y - 0.9, s * o.r1 * 0.7), V(c * reach * 0.6, y + 0.5, s * reach * 0.6), tip], [0.55, 0.36, 0.16], 6, { light: LIGHT, open: true });
      crown(B, tip.clone().add(V(0, 0.5, 0)), 2.1 + 0.7 * B.rand(), 0.36);
      for (let k = 0; k < 4; k++) { const p = tip.clone().add(V((B.rand() - 0.5) * 2.6, 0.2, (B.rand() - 0.5) * 2.6)), len = 1.6 + 2.2 * B.rand(), w = 0.13; B.quad(0x7f8f5c, V(p.x - w, p.y, p.z), V(p.x + w, p.y, p.z), V(p.x + 0.02, p.y - len, p.z + 0.1), V(p.x - 0.02, p.y - len, p.z + 0.1), { jit: 0.2, top: 0.8 }); }
    }
    crown(B, V(0, o.h + 1.4, 0), 3.0, 0.45);
    return o.B ? B : B.mesh("bark", "trunk detail");
  }
  function crown(B, at, r, flat) {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, dark = C(0x33502f), light = C(0x6f9350), ph = B.rand() * 9;
    const q = i => { const v = V(p.getX(i), p.getY(i), p.getZ(i)), b = 1 + 0.16 * Math.sin(v.x * 5 + ph) * Math.sin(v.z * 4.6 + ph * 1.4); return V(at.x + v.x * r * b, at.y + v.y * r * b * flat, at.z + v.z * r * b); };
    for (let i = 0; i < p.count; i += 3) { const a = q(i), b = q(i + 1), c = q(i + 2), u = clamp01(0.5 + 0.6 * ((a.y + b.y + c.y) / 3 - at.y) / (r * flat)); B.quad(dark.clone().lerp(light, u), a, b, c, c, { jit: 0.1 }); }
  }
  // the front of a hut in a trunk (its panel, door, window and roof are the level's): z is out of the trunk
  function hutFront(B) {
    const WOOD = 0x7a5532, DARK = 0x4a3020;
    for (let i = 0; i < 8; i++) B.box([0xc89a5a, 0xb98b4e, 0xd6aa6b][i % 3], [-1.4 + i * 0.4, 2.3, 0.07], [0.37, 2.55, 0.08], null, { skip: [5] });
    for (const x of [-1.62, 1.62]) B.log(WOOD, [x, 0.6, 0.1], [x, 3.7, 0.1], 0.14, 0.12, 6, { cap: 0xb58a58 });
    B.beam(WOOD, [-1.9, 3.6, 0.14], [1.9, 3.6, 0.14], 0.22, 0.24); B.beam(WOOD, [-1.75, 0.98, 0.14], [1.75, 0.98, 0.14], 0.26, 0.2);
    for (let i = 0; i < 4; i++) B.box([0x5a3a22, 0x67452a][i % 2], [-0.36 + i * 0.24, 1.72, 0.14], [0.22, 1.5, 0.06]);
    for (const x of [-0.6, 0.6]) B.box(DARK, [x, 1.75, 0.15], [0.14, 1.75, 0.12]); B.box(DARK, [0, 2.62, 0.15], [1.4, 0.16, 0.14]);
    B.box(0xd8b04a, [0.34, 1.7, 0.2], [0.09, 0.14, 0.07]);
    for (const [x, y, w, h] of [[1.0, 2.96, 0.95, 0.1], [1.0, 2.24, 0.95, 0.12], [0.58, 2.6, 0.1, 0.72], [1.42, 2.6, 0.1, 0.72], [1.0, 2.6, 0.05, 0.62], [1.0, 2.6, 0.7, 0.05]]) B.box(DARK, [x, y, 0.16], [w, h, 0.1]);
    for (let i = 0; i < 3; i++) B.box([WOOD, 0x8a6240][i % 2], [0, 0.72 - i * 0.24, 0.45 + i * 0.32], [1.5 + i * 0.2, 0.16, 0.36]);           // steps
    // the shingles of the roof, on its two front slopes
    const apex = V(0, 4.95, -0.6), c0 = V(-1.75, 3.45, 1.12), c1 = V(1.75, 3.45, 1.12), k = [0xa04030, 0xb14c38, 0x8e362a, 0xbd5a42];
    for (let r = 0; r < 5; r++) for (let i = 0; i < 7 - r; i++) {
      const u0 = r / 5, u1 = (r + 1.2) / 5, n = 7 - r, p = (t, u, z) => { const q = c0.clone().lerp(c1, t).lerp(apex, Math.min(1, u)); q.z += z; q.y += z * 0.6; return q; };
      B.quad(k[Math.floor(B.rand() * 4)], p((i + 0.04) / n, u0, 0.12), p((i + 0.96) / n, u0, 0.12), p((i + 0.96) / n, u1, 0.04), p((i + 0.04) / n, u1, 0.04), { jit: 0.1 });
    }
    B.beam(0x35323a, [-1.62, 3.3, 0.1], [-1.62, 3.3, 0.75], 0.06, 0.06);
  }
  // a stepping stone: chipped rim, cracks and moss; its top stays flat at 0.3 (radius 1.7)
  function steppingStone(seed) {
    const B = maker(seed), n = 9, k = [0x6a6470, 0x76707c, 0x5d5864];
    const ring = (y, r, j) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, w = r * (1 - j * B.rand()); return V(Math.cos(a) * w, y, Math.sin(a) * w); });
    const R0 = ring(-1.1, 2.0, 0.1), R1 = ring(-0.15, 1.95, 0.08), R2 = ring(0.18, 1.86, 0.06), R3 = ring(0.302, 1.64, 0.05);
    for (const [a, b] of [[R0, R1], [R1, R2], [R2, R3]]) for (let i = 0; i < n; i++) { const j = (i + 1) % n; B.quad(k[i % 3], a[j], a[i], b[i], b[j], { jit: 0.12 }); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; B.quad(k[(i + 1) % 3], R3[j], R3[i], V(0, 0.302, 0), V(0, 0.302, 0), { jit: 0.08, shade: 1.1 }); }
    for (let i = 0; i < 12; i++) { const a = B.rand() * TAU; B.leaf([0x6f8f4a, 0x86a257][i % 2], V(Math.cos(a) * 1.9, 0.12, Math.sin(a) * 1.9), V(Math.cos(a), 0.5, Math.sin(a)), 0.3 + 0.2 * B.rand()); }
    return B.mesh("stone", "stepping stone");
  }
  // a plank bridge along x or a dock: posts, ropes and nails. len along z, half its width in x
  function plankWay(o) {
    const B = maker(o.seed || 71), n = Math.max(2, Math.round(o.len / 2.4));
    for (const x of [-1, 1]) {
      const pts = Array.from({ length: n + 1 }, (_, i) => V(x * (o.half + 0.12), 0, -o.len / 2 + o.len * i / n));
      pts.forEach((p, i) => { B.log(0x5a3a22, [p.x, o.y - 1.1, p.z], [p.x, o.y + 0.95, p.z], 0.13, 0.11, 6, { cap: 0xb58a58 }); B.log(0xd7b982, [p.x, o.y + 0.7, p.z], [p.x, o.y + 0.84, p.z], 0.15, 0.15, 6, { open: true }); if (i) B.rope(0xd7b982, [p.x, o.y + 0.78, p.z], [p.x, o.y + 0.78, pts[i - 1].z], 0.2, 0.035); });
      B.beam(0x5a3a22, [x * (o.half - 0.25), o.y - 0.38, -o.len / 2], [x * (o.half - 0.25), o.y - 0.38, o.len / 2], 0.24, 0.26);
    }
    return B.mesh("timber", "plank way detail");
  }

  // ---------- star 4: the citadel, the bridges, the pillar ----------
  // The body is the level's: a hall 18 x 6 x 10, a tower at each side (x = ±9) and a keep (z = -2)
  function citadel() {
    const B = maker(83), K = [0x342b32, 0x3e343b, 0x2b2329, 0x473c42], RED = [0x8a1a14, 0x9c2418, 0x741410, 0xa8301e], IRON = 0x17141a, HOT = 0xff9a3a;
    const row = (x0, x1, z, y0, y1, turn, skip) => {                             // courses of big blocks on a flat wall that looks to +z (turned)
      const rows = Math.round((y1 - y0) / 0.75);
      for (let r = 0; r < rows; r++) { let x = x0 - (r % 2) * 0.6; while (x < x1 - 0.1) { const w = 1.1 + 0.9 * B.rand(), a = Math.max(x0, x), b = Math.min(x1, x + w); x += w; if (b - a < 0.2 || (skip && skip((a + b) / 2, y0 + (r + 0.5) * 0.75))) continue; B.stone(K[Math.floor(B.rand() * 4)], [(a + b) / 2, y0 + (r + 0.5) * 0.75, z], [b - a - 0.05, 0.7, 0.3], null, { skip: [5], jit: 0.14 }); } }
    };
    row(-7.2, 7.2, 5.02, 0, 6, 0, (x, y) => (Math.abs(x) < 1.75 && y < 4.4) || [-5, -2, 2, 5].some(w => Math.abs(x - w) < 0.95 && Math.abs(y - 3.5) < 1.1));
    // battlements, with a walk of darker stone under them
    B.box(0x2b2329, [0, 6.1, 5.1], [15.4, 0.35, 0.9]); for (let i = 0; i < 9; i++) { const x = -6.8 + i * 1.7; B.stone(K[i % 4], [x, 6.8, 5.15], [1.0, 1.1, 0.7]); B.box(0x5a4b50, [x, 7.4, 5.15], [1.1, 0.14, 0.8]); }
    for (let i = 0; i < 9; i++) B.box(K[(i + 1) % 4], [-6.8 + i * 1.7 + 0.85, 5.75, 5.35], [0.35, 0.5, 0.5]);
    for (const x of [-6.6, -3.5, 3.5, 6.6]) { B.box(K[2], [x, 2.3, 5.5], [0.9, 4.6, 0.9], null, { taper: 0.7 }); B.box(0x5a4b50, [x, 4.7, 5.4], [0.8, 0.2, 0.8]); }     // buttresses
    // the gate: an arch, doors of iron, spikes, and the mouth of a dragon over it
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.36; B.stone(K[3 - i % 2], [Math.sin(a) * 1.75, 2.7 + Math.cos(a) * 1.75, 5.25], [0.72, 0.8, 0.7], [0, 0, -a]); }
    for (const x of [-1.6, 1.6]) for (let r = 0; r < 3; r++) B.stone(K[(r + 1) % 4], [x, 0.45 + r * 0.88, 5.25], [0.75, 0.84, 0.7]);
    B.box(0x1a0d0c, [0, 2.0, 5.06], [2.6, 4.0, 0.16], null, { jit: 0 });
    for (let i = 0; i < 6; i++) { const x = -1.05 + i * 0.42; B.box(IRON, [x, 2.1, 5.3], [0.13, 3.9, 0.13]); B.box(0x5a4b50, [x, 0.2, 5.3], [0.18, 0.34, 0.18], [Math.PI, 0, 0], { taper: 0.1 }); }
    for (const y of [1.1, 2.1, 3.1]) B.box(IRON, [0, y, 5.36], [2.5, 0.12, 0.1]);
    for (const x of [-0.42, 0.42]) B.box(HOT, [x, 5.2, 5.4], [0.42, 0.2, 0.16], [0, 0, x > 0 ? 0.35 : -0.35], { jit: 0, foot: 1 });
    for (let i = 0; i < 7; i++) B.box(0xe8dcc8, [-0.75 + i * 0.25, 4.62, 5.6], [0.17, 0.34, 0.16], [Math.PI, 0, 0], { taper: 0.05 });
    // windows: a frame and bars before the light
    for (const x of [-5, -2, 2, 5]) { for (const sx of [-0.62, 0.62]) B.box(K[3], [x + sx, 3.5, 5.25], [0.24, 1.9, 0.4]); B.box(K[3], [x, 4.5, 5.25], [1.5, 0.28, 0.45]); B.box(0x5a4b50, [x, 2.55, 5.3], [1.5, 0.2, 0.55]); for (const b of [-0.22, 0.22]) B.box(IRON, [x + b, 3.5, 5.28], [0.07, 1.7, 0.07]); }
    // banners between them
    for (const x of [-3.5, 3.5]) { B.beam(IRON, [x - 0.7, 5.5, 5.75], [x + 0.7, 5.5, 5.75], 0.09, 0.09); B.quad(RED[1], V(x - 0.55, 3.0, 5.98), V(x + 0.55, 3.0, 5.98), V(x + 0.55, 5.5, 5.78), V(x - 0.55, 5.5, 5.78), { jit: 0.02 }); B.quad(RED[1], V(x, 2.4, 6.0), V(x, 2.4, 6.0), V(x + 0.55, 3.0, 5.98), V(x - 0.55, 3.0, 5.98), { jit: 0.02 }); B.box(0xf2c24a, [x, 4.3, 5.92], [0.5, 0.5, 0.05], [-0.08, 0, Math.PI / 4]); }
    // the towers and the keep: rings of blocks, slits, a crown of merlons, shingles, spikes and flags
    const tower = (x, z, r0, r1, h, roofR, roofH, rows, y0) => {
      const n = 8, turn = 0;
      B.into(new THREE.Matrix4().makeTranslation(x, 0, z), () => {
        courses(B, { n, turn, y0, y1: h - 0.6, r0: r0 + (r1 - r0) * y0 / h, r1: r1 + 0.02, rows, wide: 1.25, thick: 0.24, colors: K, sparse: 0.62, chip: 0.12 });
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; B.stone(K[i % 4], [Math.sin(a) * (r1 + 0.35), h - 0.1, Math.cos(a) * (r1 + 0.35)], [0.7, 0.9, 0.5], [0, a, 0]); B.box(K[2], [Math.sin(a + 0.26) * (r1 + 0.22), h - 0.75, Math.cos(a + 0.26) * (r1 + 0.22)], [0.4, 0.5, 0.5], [0, a + 0.26, 0]); }
        shingles(B, { r: roofR, y0: h, h: roofH, n: 8, turn: 0, rows: Math.round(roofH * 1.6), tile: 0.75, colors: RED, ridge: 0x5a100c });
        for (const [a, y] of [[0, h * 0.72], [0.785 * 2, h * 0.5], [-0.785 * 2, h * 0.5], [0, h * 0.42]]) { const r = (r0 + (r1 - r0) * y / h) * Math.cos(Math.PI / 8); if (y < y0) continue; B.box(K[3], [Math.sin(a) * r, y, Math.cos(a) * r], [0.85, 1.7, 0.36], [0, a, 0]); B.box(HOT, [Math.sin(a) * (r + 0.16), y, Math.cos(a) * (r + 0.16)], [0.34, 1.2, 0.1], [0, a, 0], { jit: 0, foot: 0.7 }); }
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; B.log(0x5a4b50, [Math.sin(a) * roofR * 0.97, h + 0.12, Math.cos(a) * roofR * 0.97], [Math.sin(a) * (roofR + 0.7), h + 0.75, Math.cos(a) * (roofR + 0.7)], 0.14, 0.01, 5, { open: true }); }
        B.log(IRON, [0, h + roofH - 0.3, 0], [0, h + roofH + 1.6, 0], 0.07, 0.04, 5); B.quad(RED[3], V(0.05, h + roofH + 0.75, 0), V(1.5, h + roofH + 1.1, 0.2), V(1.5, h + roofH + 1.15, 0.2), V(0.05, h + roofH + 1.5, 0), { jit: 0.04 });
      });
    };
    tower(-9, 0, 2.4, 2.0, 12, 2.7, 3.1, 14, 0); tower(9, 0, 2.4, 2.0, 12, 2.7, 3.1, 14, 0); tower(0, -2, 3.6, 3.0, 16, 4.1, 4.1, 9, 7);
    for (const x of [-1, 1]) for (let i = 0; i < 9; i++) { const t = i / 8, p = V(x * (7.3 - 5.0 * t), 9.6 - 1.5 * 4 * t * (1 - t), 1.6 - 1.2 * t); B.box(0x4a4650, p, [i % 2 ? 0.1 : 0.34, 0.3, i % 2 ? 0.34 : 0.1], [0, 0, 0.3]); }   // chains to the keep
    return B.mesh("masonry", "citadel detail");
  }
  // a basalt bridge along z, 3 wide: beams, caps with embers on the posts, chains between them. The
  // real one and the painted ones get exactly the same
  function basaltBridge(len) {
    const B = maker(89);
    for (const x of [-1, 1]) {
      B.beam(0x2a2428, [x * 1.1, -0.14, -len / 2], [x * 1.1, -0.14, len / 2], 0.34, 0.3);
      for (let k = 0; k <= 4; k++) {
        const z = -len / 2 + k * len / 4;
        B.stone(0x463c42, [x * 1.4, 0.42, z], [0.62, 0.3, 0.62], [0, k, 0]); B.box(0x5a4d54, [x * 1.4, 1.14, z], [0.5, 0.16, 0.5], null, { taper: 0.8 }); B.box(0x3a3236, [x * 1.4, 1.36, z], [0.32, 0.32, 0.32], [0, 0.78, 0], { taper: 0.1 });
        if (k) { const n = 9, z0 = -len / 2 + (k - 1) * len / 4; for (let i = 1; i < n; i++) { const t = i / n; B.box(0x5a5258, [x * 1.4, 0.98 - 0.34 * 4 * t * (1 - t), z0 + (z - z0) * t], [i % 2 ? 0.06 : 0.17, 0.12, 0.26], [(0.5 - t) * -1.1, 0, 0]); } }
      }
    }
    for (let k = 0; k < 14; k++) B.stone([0x463c42, 0x544850][k % 2], [(k % 2 ? 1 : -1) * 1.5, 0.2, -len / 2 + (k + 0.5) * len / 14], [0.24, 0.42, 0.5], [0, B.rand(), 0]);
    return B.mesh("stone", "bridge detail");
  }
  // the pillar: broken columns bound with iron, and glowing signs. r1 at the top, r0 at y = -1, height h
  function pillar(r0, r1, h) {
    const B = maker(97), K = [0x3a3238, 0x453b42, 0x2f282d];
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, r = (r0 + r1) / 2 * 0.95, t = h * (0.35 + 0.6 * B.rand()); B.log(K[i % 3], [Math.sin(a) * (r0 + 0.02), -0.6, Math.cos(a) * (r0 + 0.02)], [Math.sin(a) * (r0 + (r1 - r0) * t / h + 0.02), t, Math.cos(a) * (r0 + (r1 - r0) * t / h + 0.02)], 0.5, 0.42, 6, { cap: 0x5a4d54 }); }
    for (const y of [h * 0.3, h * 0.72]) B.tube(0x5a5258, [V(0, y - 0.13, 0), V(0, y + 0.13, 0)], [r0 + (r1 - r0) * y / h + 0.42, r0 + (r1 - r0) * y / h + 0.42], 11, { open: true });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, y = h * 0.5, r = r0 + (r1 - r0) * 0.5 + 0.43; B.box(0xb050ff, [Math.sin(a) * r, y, Math.cos(a) * r], [0.14, 0.7, 0.08], [0, a, 0.5 * (i % 2 ? 1 : -1)], { jit: 0, foot: 1 }); }
    return B.mesh("stone", "pillar detail");
  }
  // the stand of a shrine: steps of stone, four small posts and a ring of signs. r: the radius of the stand
  function shrine(r, k, glow) {
    const B = maker(101);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; B.stone(k[i % k.length], [Math.sin(a) * (r + 0.35), 0.1, Math.cos(a) * (r + 0.35)], [0.75, 0.24, 0.6], [0, a, 0]); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; B.stone(k[(i + 1) % k.length], [Math.sin(a) * r * 0.97, 0.36, Math.cos(a) * r * 0.97], [r * 0.7, 0.26, 0.24], [0, a, 0], { skip: [5] }); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + TAU / 8, x = Math.sin(a) * (r + 0.35), z = Math.cos(a) * (r + 0.35); B.box(k[0], [x, 0.55, z], [0.26, 0.9, 0.26], [0, a, 0], { taper: 0.7 }); B.box(glow, [x, 1.08, z], [0.16, 0.2, 0.16], [0, a + 0.78, 0], { jit: 0, foot: 1, taper: 0.4 }); }
    return B.mesh("stone", "shrine detail");
  }

  // ---------- the Home Star: the hero's house ----------
  // The body is 4.4 x 2.9 x 3.6 with a pyramid roof; the door faces +z
  function home() {
    const B = maker(103), WOOD = 0x8a5a3b, ROOF = [0xd8483a, 0xe2584a, 0xc23c30, 0xea6a55];
    // shingles on the four slopes
    const r = 3.6, turn = Math.PI / 4;
    shingles(B, { r, y0: 2.9, h: 2.3, n: 4, turn, rows: 7, tile: 0.52, colors: ROOF, ridge: 0xa83228, scale: 0.7 });
    for (const [x, z] of [[-2.2, 1.8], [2.2, 1.8], [-2.2, -1.8], [2.2, -1.8]]) B.box(WOOD, [x, 1.5, z], [0.26, 2.9, 0.26]);
    for (const z of [-1.84, 1.84]) {
      B.box(WOOD, [0, 2.75, z], [4.4, 0.22, 0.16]); B.box(WOOD, [0, 0.34, z], [4.4, 0.16, 0.16]);
      for (const x of [-1, 1]) { B.box(WOOD, [x * 0.72, 1.5, z], [0.15, 2.5, 0.14]); for (const [a, b] of [[2.08, 0.8], [0.8, 2.08]]) B.beam(WOOD, [x * a, 0.42, z], [x * b, 1.08, z], 0.11, 0.12, { up: V(0, 0, 1) }); }
    }
    for (const x of [-2.22, 2.22]) { B.box(WOOD, [x, 2.75, 0], [0.14, 0.2, 3.6]); B.box(WOOD, [x, 1.5, 0], [0.12, 2.6, 0.18]); B.beam(WOOD, [x, 0.4, -1.6], [x, 2.6, -0.1], 0.14, 0.08, { up: V(1, 0, 0) }); B.beam(WOOD, [x, 0.4, 1.6], [x, 2.6, 0.1], 0.14, 0.08, { up: V(1, 0, 0) }); }
    for (let i = 0; i < 30; i++) { const front = i % 2 === 0, u = (i >> 1) / 15 * 4.4 - 2.05, x = front ? u : (i % 4 === 1 ? -2.26 : 2.26), z = front ? 1.9 : u * 0.8; if (front && Math.abs(x) < 0.7) continue; B.stone([0x9a8c76, 0x867a68, 0xaa9c84][(i >> 1) % 3], [x * (front ? 1 : 1.03), 0.16, z * (front ? 1.03 : 1)], front ? [0.31, 0.3, 0.2] : [0.2, 0.3, 0.26], null, { jit: 0.14, chip: 0.16 }); }
    // windows and door
    for (const x of [-1.4, 1.4]) {
      for (const [dx, dy, w, h] of [[0, 0.42, 1.0, 0.1], [0, -0.42, 1.1, 0.12], [-0.45, 0, 0.1, 0.85], [0.45, 0, 0.1, 0.85], [0, 0, 0.06, 0.75], [0, 0, 0.8, 0.06]]) B.box(0xfff4de, [x + dx, 1.75 + dy, 1.9], [w, h, 0.1]);
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) B.box(0x3f8a5a, [x + sx * 0.68, 1.46 + i * 0.2, 1.9], [0.34, 0.17, 0.07], [-0.25, 0, 0]);
      B.box(WOOD, [x, 1.16, 2.04], [1.0, 0.2, 0.26]); for (let i = 0; i < 6; i++) { B.box([0xff7ab0, 0xffe060, 0xffffff][i % 3], [x - 0.4 + i * 0.16, 1.34, 2.05], [0.12, 0.12, 0.12], [0, i, 0.4], { taper: 0.6 }); B.leaf(0x4f9a44, [x - 0.4 + i * 0.16, 1.28, 2.16], V(0, 0.2, 1), 0.2); }
    }
    for (let i = 0; i < 4; i++) B.box([0x7a4a2a, 0x8a5632][i % 2], [-0.35 + i * 0.235, 0.83, 1.9], [0.22, 1.6, 0.05]);
    B.box(0xffd24a, [0.32, 0.85, 1.95], [0.08, 0.1, 0.08]); for (const x of [-0.56, 0.56]) B.box(WOOD, [x, 0.9, 1.92], [0.14, 1.8, 0.14]); B.box(WOOD, [0, 1.8, 1.92], [1.3, 0.16, 0.16]);
    // a porch roof, its two posts and a step
    for (const x of [-0.95, 0.95]) B.log(WOOD, [x, 0, 2.75], [x, 2.05, 2.75], 0.07, 0.06, 6);
    for (let i = 0; i < 6; i++) { const a = -1.15 + i * 0.385, b = a + 0.37, y = 0.03 * (i % 2); B.block(ROOF[i % 4], [V(a, 2.39 + y, 1.85), V(b, 2.39 + y, 1.85), V(a, 2.45 + y, 1.85), V(b, 2.45 + y, 1.85), V(a, 1.94 + y, 2.95), V(b, 1.94 + y, 2.95), V(a, 2.0 + y, 2.95), V(b, 2.0 + y, 2.95)], { jit: 0.06 }); }
    B.stone(0xc8b89a, [0, 0.06, 2.3], [1.7, 0.16, 0.9]);
    // bricks on the chimney (it stands at 1.2, 4.2, -0.6), and a cap
    for (let r2 = 0; r2 < 6; r2++) for (let k = 0; k < 4; k++) { const a = k * TAU / 4; for (const o of [-0.14, 0.14]) B.box([0xa0523d, 0xb4604a, 0x8e4634][(r2 + k + (o > 0 ? 1 : 0)) % 3], [1.2 + Math.sin(a) * 0.28 + Math.cos(a) * o, 3.72 + r2 * 0.2, -0.6 + Math.cos(a) * 0.28 - Math.sin(a) * o], [0.25, 0.17, 0.07], [0, a, 0]); }
    B.box(0xc8b89a, [1.2, 4.98, -0.6], [0.78, 0.14, 0.78]);
    return B;
  }

  return { maker, island, windmill, windBridge, mineFrames, minePortal, cracks, boulder, boulderCracks, pad, hollowRoot, trunk, hutFront, steppingStone, plankWay, citadel, basaltBridge, pillar, shrine, home, lantern, barrel, crate, shingles, courses, ivy, material };
})();
