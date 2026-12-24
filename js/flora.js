"use strict";

/* ============================================================
   Flora (issue #173): trees, bushes, flowers, grass and rocks, several kinds of each, built in
   code from a few shapes and coloured by vertex.

   Each kind has a detailed version for close by (`near`) and a light one for further off (`far`);
   js/cells.js swaps them and draws only the areas in front of the camera. All the kinds share one
   material per star, which sways the leaves in the wind and lights the parts that glow.

     const mat = Flora.material({ time, wind, glow })     uniforms { value }, all optional
     Flora.tree("oak")   -> { near, far, trunk, height }   sizes in the units of the old models
     Flora.rock("grey", 0), Flora.plant("daisy")          -> { near, far }
     const G = Flora.grower(cells, mat, { R, coordsOf, height })
     G.add(["tree oak", "tree birch"], matrix, { color, trunk })   one of the kinds, on the star
     G.wild([{ kinds, per, size, where }], skip)           fills the land far from the route

   A geometry here has position, normal, color and fx = (sway, glow): how far the wind moves the
   point, and how much light of its own it has. js/cells.js writes many of them into one mesh.
   Off with ?fx=-flora: the simple models of before.
   ============================================================ */
const Flora = (() => {
  const TAU = Math.PI * 2;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const C = (h) => new THREE.Color(h);
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const rng = (seed) => { let s = (seed * 7919 + 17) % 2147483647; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

  // ---------- a mesh being written: triangles with their colours ----------
  function sketch(seed) {
    const pos = [], nrm = [], col = [], fx = [], rand = rng(seed);
    const put = (p, n, c, sway, glow) => { pos.push(p.x, p.y, p.z); nrm.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); fx.push(sway || 0, glow || 0); };
    const S = {
      rand, put,
      tri(a, b, c, n, k, sway, glow) { put(a, n, k, sway, glow); put(b, n, k, sway, glow); put(c, n, k, sway, glow); },

      // a trunk, a branch or a stem: rings along a line of points. lobes: ribs at the foot (roots)
      tube(pts, radii, sides, dark, light, o) {
        o = o || {};
        const rings = pts.map((p, i) => {
          const d = V(0, 0, 0).subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
          const e1 = V(0.13, 0, 1).cross(d).normalize(), e2 = V(0, 0, 0).crossVectors(d, e1), ring = [];
          for (let k = 0; k <= sides; k++) {
            const a = (k % sides) / sides * TAU, rib = o.lobes ? 1 + o.lobes * (1 - i / (pts.length - 1)) ** 3 * Math.max(0, Math.cos(a * o.ribs)) : 1;
            const n = V(0, 0, 0).addScaledVector(e1, Math.cos(a)).addScaledVector(e2, Math.sin(a));
            const streak = 0.5 + 0.5 * Math.sin(a * 3 + i * 1.7 + seed);
            ring.push({ p: p.clone().addScaledVector(n, radii[i] * rib), n, c: dark.clone().lerp(light, 0.25 + 0.75 * streak * (0.4 + 0.6 * i / pts.length)) });
          }
          return ring;
        });
        const sway = i => (o.sway || 0) * (i / (pts.length - 1)) ** 2;
        for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) {
          const a = rings[i][k], b = rings[i][k + 1], c = rings[i + 1][k], d = rings[i + 1][k + 1], g = o.glow || 0;
          put(a.p, a.n, a.c, sway(i), g); put(c.p, c.n, c.c, sway(i + 1), g); put(b.p, b.n, b.c, sway(i), g);
          put(b.p, b.n, b.c, sway(i), g); put(c.p, c.n, c.c, sway(i + 1), g); put(d.p, d.n, d.c, sway(i + 1), g);
        }
      },

      // a cushion of leaves: a lumpy ball, dark underneath and inside, light on top. Its normals
      // lean toward those of the whole crown (o.heart), so a crown reads as one soft mass
      cushion(at, r, detail, o) {
        const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = V(0, 0, 0), ph = rand() * 9;
        const heart = o.heart || at, lump = o.lump === undefined ? 0.16 : o.lump;
        for (let t = 0; t < p.count; t += 3) {
          const jit = 0.88 + 0.24 * rand(), pts = [];
          for (let k = 0; k < 3; k++) {
            v.fromBufferAttribute(p, t + k).normalize();
            const bump = 1 + lump * (Math.sin(v.x * 5 + ph) * Math.sin(v.y * 4.3 + ph * 1.7) + 0.7 * Math.sin(v.z * 6.1 - ph) * Math.cos(v.x * 3.7 + ph));
            const q = V(at.x + v.x * r.x * bump, at.y + v.y * r.y * bump, at.z + v.z * r.z * bump);
            const n = v.clone().multiplyScalar(0.55).add(V(q.x - heart.x, (q.y - heart.y) * 1.2, q.z - heart.z).normalize().multiplyScalar(0.6)); n.y += 0.18; n.normalize();
            const up = clamp01(0.5 + 0.55 * v.y), out = clamp01(0.35 + 0.65 * q.distanceTo(heart) / (o.reach || r.x * 2));
            const c = o.dark.clone().lerp(o.light, Math.pow(up, 1.15) * out).multiplyScalar(jit);
            pts.push([q, n, c]);
          }
          for (const [q, n, c] of pts) put(q, n, c, o.sway || 0, o.glow || 0);
        }
      },
      // loose leaves over a cushion, so its outline is not smooth
      leaves(at, r, count, size, o) {
        for (let i = 0; i < count; i++) {
          const y = rand() * 1.7 - 0.7, a = rand() * TAU, w = Math.sqrt(Math.max(0, 1 - y * y));
          const n = V(Math.cos(a) * w, y, Math.sin(a) * w), p = V(at.x + n.x * r.x * 0.97, at.y + n.y * r.y * 0.97, at.z + n.z * r.z * 0.97);
          const d = n.clone().add(V(rand() - 0.5, rand() * 0.9 - 0.65, rand() - 0.5)).normalize(), s = V(0, 1, 0).cross(d).normalize().applyAxisAngle(d, (rand() - 0.5) * 1.6);
          const len = size * (0.7 + 0.7 * rand()), wide = len * (o.wide || 0.34);
          const m1 = p.clone().addScaledVector(d, len * 0.5).addScaledVector(s, wide), m2 = p.clone().addScaledVector(d, len * 0.5).addScaledVector(s, -wide), tip = p.clone().addScaledVector(d, len);
          const soft = n.clone(); soft.y += 0.4; soft.normalize();
          const c1 = o.dark.clone().lerp(o.light, clamp01(0.45 + 0.5 * n.y)), c2 = c1.clone().lerp(o.light, 0.55), sw = (o.sway || 0);
          put(p, soft, c1, sw); put(m1, soft, c1, sw * 1.3); put(tip, soft, c2, sw * 1.7);
          put(p, soft, c1, sw); put(tip, soft, c2, sw * 1.7); put(m2, soft, c1, sw * 1.3);
        }
      },
      // a bent strip: a blade of grass, a frond, a hanging vine. width(t), line(t) -> point, side: across it
      strip(line, side, width, steps, colAt, o) {
        o = o || {};
        const n0 = o.normal || V(0, 1, 0), row = [];
        for (let i = 0; i <= steps; i++) {
          const t = i / steps, p = line(t), w = width(t), k = colAt(t), sw = (o.sway || 0) * Math.pow(t, o.stiff || 1.6);
          row.push([p.clone().addScaledVector(side, -w), p.clone().addScaledVector(side, w), k, sw, w]);
        }
        const g = o.glow || 0;
        for (let i = 0; i < steps; i++) {
          const a = row[i], b = row[i + 1];
          put(a[0], n0, a[2], a[3], g); put(a[1], n0, a[2], a[3], g); put(b[0], n0, b[2], b[3], g);
          if (b[4] > 0.0005) { put(a[1], n0, a[2], a[3], g); put(b[1], n0, b[2], b[3], g); put(b[0], n0, b[2], b[3], g); }
        }
      },
      // a ring of petals round a point
      petals(at, count, len, wide, lift, c1, c2, sway, glow) {
        for (let i = 0; i < count; i++) {
          const a = i / count * TAU + rand() * 0.2, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-Math.sin(a), 0, Math.cos(a));
          const mid = at.clone().addScaledVector(d, len * 0.55); mid.y += lift * 0.7;
          const tip = at.clone().addScaledVector(d, len); tip.y += lift;
          const m1 = mid.clone().addScaledVector(s, wide), m2 = mid.clone().addScaledVector(s, -wide), n = V(d.x * -0.3, 1, d.z * -0.3).normalize();
          put(at, n, c1, sway, glow); put(m1, n, c2, sway, glow); put(tip, n, c2, sway, glow);
          put(at, n, c1, sway, glow); put(tip, n, c2, sway, glow); put(m2, n, c2, sway, glow);
        }
      },
      build() {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
        g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
        g.setAttribute("fx", new THREE.Float32BufferAttribute(fx, 2));
        g.computeBoundingSphere();
        return g;
      }
    };
    return S;
  }

  // ---------- trees ----------
  // A tree with a trunk, a few branches and a crown of cushions. o.crown: [x, y, z, radius, flatness]
  function broad(o, far) {
    const S = sketch(o.seed), dark = C(o.bark[0]), light = C(o.bark[1]), leaf = { dark: C(o.leaf[0]), light: C(o.leaf[1]), sway: o.sway };
    const h = o.trunk, bend = o.bend || 0, at = t => V(bend * t * t * h, t * h, bend * 0.5 * Math.sin(t * 2) * h);
    const heart = V(0, 0, 0); let mass = 0;
    for (const b of o.crown) { heart.addScaledVector(V(b[0], b[1], b[2]), b[3]); mass += b[3]; }
    heart.divideScalar(mass); heart.y -= o.crown[0][3] * 0.3;
    const reach = Math.max(...o.crown.map(b => Math.hypot(b[0] - heart.x, b[1] - heart.y, b[2] - heart.z) + b[3]));
    if (far) S.tube([at(0), at(0.5), at(1)], [o.r * 1.35, o.r * 0.9, o.r * 0.6], 5, dark, light);
    else {
      S.tube([at(0), at(0.1), at(0.35), at(0.7), at(1.02)], [o.r * 1.25, o.r * 1.02, o.r * 0.86, o.r * 0.7, o.r * 0.5], 8, dark, light, { lobes: o.lobes || 0.55, ribs: 4 });
      for (const b of o.crown.slice(0, o.branches === undefined ? 5 : o.branches)) {     // a branch into each big cushion
        const from = at(0.62 + 0.3 * S.rand()), to = V(b[0], b[1] - b[3] * 0.25, b[2]), mid = from.clone().lerp(to, 0.55); mid.y -= h * 0.04;
        S.tube([from, mid, to], [o.r * 0.42, o.r * 0.3, o.r * 0.16], 4, dark, light);
      }
    }
    const list = far ? o.crown.slice().sort((a, b) => b[3] - a[3]).slice(0, o.farCushions || 4) : o.crown;
    for (const b of list) {
      const k = far ? 1.12 : 1, r = V(b[3] * k, b[3] * (b[4] || 0.8) * k, b[3] * k), c = V(b[0], b[1], b[2]);
      S.cushion(c, r, far ? 0 : 1, Object.assign({ heart, reach, lump: far ? 0.06 : 0.17 }, leaf));
      if (!far && o.fringe !== 0) S.leaves(c, r, Math.round((o.fringe || 11) * 1.8 * b[3] / o.crown[0][3]), o.leafSize || b[3] * 0.36, leaf);
    }
    if (!far && o.extra) o.extra(S, at);
    if (far && o.farExtra) o.farExtra(S, at);
    return S.build();
  }
  // cushions in a ring round a point, and one or more on top
  const crownOf = (y, ring, count, r, top, seed, flat) => {
    const rand = rng(seed), out = [];
    for (let i = 0; i < count; i++) { const a = (i + 0.35 * rand()) / count * TAU, d = ring * (0.85 + 0.3 * rand()); out.push([Math.cos(a) * d, y + (rand() - 0.5) * r * 0.5, Math.sin(a) * d, r * (0.85 + 0.3 * rand()), flat]); }
    return top.concat(out);
  };
  // vines or moss that hang from a crown
  const hanging = (S, count, ring, y, len, wide, c1, c2, sway) => {
    for (let i = 0; i < count; i++) {
      const a = (i + S.rand() * 0.7) / count * TAU, d = ring * (0.55 + 0.45 * S.rand()), L = len * (0.5 + 0.7 * S.rand()), from = V(Math.cos(a) * d, y - S.rand() * 0.25 * len, Math.sin(a) * d);
      const w = wide * (0.7 + 0.6 * S.rand()), side = V(-Math.sin(a), 0, Math.cos(a)), drift = (S.rand() - 0.5) * 0.25 * L;
      S.strip(t => V(from.x + drift * t * t * Math.cos(a), from.y - L * t, from.z + drift * t * t * Math.sin(a)), side, t => w * (1 - t * t) + 0.0001, 3, t => c1.clone().lerp(c2, t), { normal: V(Math.cos(a), 0.4, Math.sin(a)).normalize(), sway, stiff: 1 });
    }
  };

  const TREES = {
    // ---- star 1: the gardens. The old tree: trunk 1.1 high, crown to 1.97 ----
    oak: { trunk: 1.0, r: 0.125, bark: [0x6e4a30, 0xb98a5c], leaf: [0x1f6b3c, 0x7fd05a], seed: 3, sway: 0.02,
      crown: crownOf(1.28, 0.4, 5, 0.36, [[0, 1.6, 0, 0.42, 0.85], [0.1, 1.2, 0.05, 0.42, 0.8]], 5, 0.8) },
    poplar: { trunk: 0.8, r: 0.09, bark: [0x7a5a3c, 0xc7a274], leaf: [0x2b7a3a, 0x9bd95c], seed: 11, sway: 0.03, branches: 0, farCushions: 4, fringe: 9,
      crown: [[0, 1.05, 0, 0.36, 1.1], [0.05, 0.72, 0.03, 0.31, 0.95], [-0.04, 1.42, 0.02, 0.31, 1.2], [0.02, 1.78, -0.02, 0.23, 1.35], [0, 2.08, 0, 0.13, 1.7]] },
    birch: { trunk: 1.3, r: 0.065, bark: [0x8c8a84, 0xf6f1e6], leaf: [0x5a9a38, 0xd4ea6e], seed: 23, sway: 0.035, bend: 0.1, lobes: 0.2, fringe: 13,
      crown: [[0.12, 1.62, 0, 0.3, 0.95], [-0.2, 1.35, 0.1, 0.24, 0.8], [0.36, 1.32, -0.12, 0.25, 0.8], [0.1, 1.25, 0.3, 0.22, 0.75], [0.02, 1.9, -0.05, 0.2, 1]],
      extra(S, at) { for (let i = 0; i < 9; i++) { const t = 0.08 + 0.09 * i, a = S.rand() * TAU, p = at(t), n = V(Math.cos(a), 0, Math.sin(a)), s = V(-n.z, 0, n.x), q = p.clone().addScaledVector(n, 0.075 - 0.028 * t), k = C(0x4a4440); S.tri(q.clone().addScaledVector(s, -0.035), q.clone().addScaledVector(s, 0.035), q.clone().add(V(0, 0.022, 0)), n, k); } } },
    blossom: { trunk: 0.85, r: 0.105, bark: [0x5a3a34, 0x9a6a58], leaf: [0xc8648e, 0xffdbe8], seed: 31, sway: 0.03, bend: 0.12, fringe: 14,
      crown: crownOf(1.12, 0.42, 5, 0.3, [[0.08, 1.42, 0, 0.38, 0.75], [0.1, 1.08, 0.05, 0.36, 0.7]], 13, 0.72) },
    pine: { custom: "pine", trunk: 0.6, r: 0.09, seed: 41 },
    // ---- star 2: the jungle. The old tree: trunk 4.2 high and 0.34 wide, crown to 6.4 ----
    kapok: { trunk: 4.6, r: 0.27, bark: [0x4e3a2a, 0xa08562], leaf: [0x154a2a, 0x5fae3c], seed: 5, sway: 0.05, lobes: 2.3, branches: 6, fringe: 12,
      crown: crownOf(4.75, 1.35, 6, 0.95, [[0, 5.35, 0, 1.25, 0.5], [0.4, 4.7, 0.2, 1.1, 0.5]], 7, 0.5),
      extra(S) { hanging(S, 13, 2.0, 4.6, 2.6, 0.05, C(0x3f7a34), C(0x7fb84a), 0.12); } },
    palm: { custom: "palm", trunk: 4.9, r: 0.19, seed: 9 },
    fig: { trunk: 3.6, r: 0.24, bark: [0x5a4632, 0xb0906a], leaf: [0x1d5c30, 0x86c84a], seed: 15, sway: 0.05, bend: 0.07, lobes: 1.2, fringe: 13, leafSize: 0.5,
      crown: [[0.1, 5.5, 0, 0.95, 0.75], [-0.75, 4.55, 0.5, 0.85, 0.65], [0.95, 4.35, 0.35, 0.9, 0.65], [0.1, 4.2, -0.95, 0.9, 0.62], [-0.9, 3.7, -0.5, 0.62, 0.6], [0.65, 3.55, 0.95, 0.6, 0.6], [0.15, 4.75, 0.1, 1.05, 0.7]],
      extra(S) { hanging(S, 7, 1.3, 3.9, 1.7, 0.045, C(0x4a7a34), C(0x9ac050), 0.1); } },
    // ---- star 3: the swamp. The old tree: trunk 5 high and 0.7 wide at the foot, crown to 6.6 ----
    mangrove: { trunk: 4.8, r: 0.34, bark: [0x2e241e, 0x7a6450], leaf: [0x16392a, 0x5d9052], seed: 7, sway: 0.05, lobes: 0.2, branches: 6,
      crown: crownOf(5.05, 1.5, 6, 1.05, [[0, 5.75, 0, 1.4, 0.5], [0.3, 5.0, -0.2, 1.2, 0.5]], 9, 0.48),
      extra(S) {                                             // stilt roots that arch out of the trunk into the mud, and long moss
        for (let i = 0; i < 7; i++) { const a = (i + S.rand() * 0.4) / 7 * TAU, d = V(Math.cos(a), 0, Math.sin(a)), up = 1.1 + 0.9 * S.rand(), out = 0.95 + 0.25 * S.rand();
          S.tube([V(d.x * 0.22, up, d.z * 0.22), V(d.x * out * 0.62, up * 0.86, d.z * out * 0.62), V(d.x * out * 0.93, up * 0.4, d.z * out * 0.93), V(d.x * out, -0.2, d.z * out)], [0.13, 0.12, 0.1, 0.08], 5, C(0x2e241e), C(0x6e5a46)); }
        hanging(S, 18, 2.2, 5.0, 2.9, 0.12, C(0x4e6a44), C(0x9fb088), 0.16);
      } },
    cypress: { trunk: 5.4, r: 0.36, bark: [0x3a2c26, 0x8a7060], leaf: [0x1c4636, 0x6fa078], seed: 19, sway: 0.05, lobes: 1.5, branches: 5, bend: 0.03,
      crown: [[0.1, 6.5, 0, 1.0, 0.62], [-1.0, 5.6, 0.6, 1.0, 0.42], [1.2, 5.3, 0.3, 1.05, 0.42], [0.1, 5.0, -1.25, 1.0, 0.42], [0.2, 5.9, 0.2, 1.2, 0.5], [-0.7, 4.5, -0.7, 0.7, 0.4]],
      extra(S) { hanging(S, 16, 1.9, 5.1, 3.2, 0.1, C(0x5a7450), C(0xb4c2a0), 0.16); } },
    snag: { custom: "snag", trunk: 5, r: 0.42, seed: 27, bark: [0x2a221e, 0x7a6a5c], moss: true },
    // ---- star 4: what the fire left ----
    charred: { custom: "snag", trunk: 3.4, r: 0.26, seed: 33, bark: [0x120e10, 0x3c3234], ember: true }
  };

  // a fir: tiers of drooping needles
  function pine(o, far) {
    const S = sketch(o.seed), dark = C(0x123f30), light = C(0x4f9a5c), tiers = far ? 3 : 5, sides = far ? 6 : 11;
    S.tube([V(0, 0, 0), V(0, 0.4, 0), V(0, 0.9, 0)], [0.1, 0.075, 0.05], far ? 4 : 6, C(0x4e3626), C(0x94704e));
    for (let t = 0; t < tiers; t++) {
      const f = t / tiers, y = 0.38 + 1.35 * f, r = 0.56 * (1 - f * 0.78), h = far ? 0.75 : 0.52, top = V(0, y + h * (1 - f * 0.25), 0);
      for (let k = 0; k < sides; k++) {
        const a0 = (k + t * 0.5) / sides * TAU, a1 = (k + 1 + t * 0.5) / sides * TAU, am = (a0 + a1) / 2, dip = far ? 0 : 0.07 + 0.05 * S.rand(), rr = r * (0.9 + 0.2 * S.rand());
        const p0 = V(Math.cos(a0) * r * 0.86, y + 0.05, Math.sin(a0) * r * 0.86), p1 = V(Math.cos(a1) * r * 0.86, y + 0.05, Math.sin(a1) * r * 0.86), pm = V(Math.cos(am) * rr, y - dip, Math.sin(am) * rr);
        const n = V(Math.cos(am), 0.65, Math.sin(am)).normalize(), c = dark.clone().lerp(light, 0.35 + 0.25 * S.rand() + 0.3 * f), c2 = c.clone().lerp(light, 0.45), up = dark.clone().lerp(light, 0.1);
        S.put(p0, n, c, 0.012); S.put(top, n, up, 0.012); S.put(pm, n, c2, 0.02);
        S.put(pm, n, c2, 0.02); S.put(top, n, up, 0.012); S.put(p1, n, c, 0.012);
      }
    }
    return S.build();
  }
  // a palm: a leaning trunk with rings, arched fronds of leaflets, nuts under them
  function palm(o, far) {
    const S = sketch(o.seed), at = t => V(1.0 * t * t, o.trunk * t, 0.25 * Math.sin(t * 2.5)), top = at(1), n = far ? 7 : 11;
    const pts = far ? [0, 0.5, 1] : [0, 0.06, 0.2, 0.4, 0.6, 0.8, 1];
    S.tube(pts.map(at), pts.map(t => o.r * (1.15 - 0.55 * t) * (t < 0.03 ? 1.45 : 1)), far ? 5 : 7, C(0x6a5238), C(0xb89a70));
    for (let i = 0; i < n; i++) {
      const a = (i + S.rand() * 0.5) / n * TAU, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), rise = i % 2 ? 0.35 : 0.9, len = 2.3 + 0.5 * S.rand(), droop = 2.0 + 0.7 * S.rand();
      const line = t => V(top.x + d.x * len * t * (1 - 0.12 * t), top.y + rise * t * 1.6 - droop * t * t, top.z + d.z * len * t * (1 - 0.12 * t));
      const c1 = C(0x1e6a34), c2 = C(0xa4d45a), nn = V(d.x * 0.35, 1, d.z * 0.35).normalize();
      if (far) { S.strip(line, s, t => 0.34 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)) + 0.01, 3, t => c1.clone().lerp(c2, t * 0.7), { normal: nn, sway: 0.12 }); continue; }
      const seg = 7;
      for (let k = 0; k < seg; k++) for (const side of [-1, 1]) {        // leaflets on both sides of the rib
        const t = (k + 0.6) / seg, p = line(t), q = line(Math.min(1, t + 0.17)), w = 0.62 * Math.sin(Math.PI * (0.18 + 0.78 * t));
        const tip = q.clone().addScaledVector(s, side * w); tip.y -= 0.12 + 0.25 * w;
        const c = c1.clone().lerp(c2, 0.25 + 0.5 * t + 0.2 * S.rand()), sw = 0.05 + 0.12 * t, m = nn.clone().addScaledVector(s, side * 0.35).normalize();
        S.put(line(Math.max(0, t - 0.1)), m, c1, sw); S.put(tip, m, c, sw * 1.25); S.put(q, m, c, sw);
      }
    }
    if (!far) for (let i = 0; i < 4; i++) { const a = i * 1.7; S.cushion(V(top.x + Math.cos(a) * 0.24, top.y - 0.2, top.z + Math.sin(a) * 0.24), V(0.15, 0.17, 0.15), 0, { dark: C(0x4a321e), light: C(0x9a7040), lump: 0 }); }
    return S.build();
  }
  // a bare dead tree: moss in the swamp, embers in its cracks on the Furnace Moon
  function snag(o, far) {
    const S = sketch(o.seed), dark = C(o.bark[0]), light = C(o.bark[1]), h = o.trunk, at = t => V(0.28 * Math.sin(t * 3.4) * h * 0.16, t * h, 0.2 * Math.sin(t * 4.3 + 1) * h * 0.16);
    const T = far ? [0, 0.5, 1] : [0, 0.07, 0.22, 0.45, 0.7, 1];
    S.tube(T.map(at), T.map(t => o.r * (1.05 - 0.85 * t) * (t === 0 ? 1.35 : 1)), far ? 5 : 8, dark, light, { lobes: far ? 0 : 0.9, ribs: 5 });
    const arms = far ? 3 : 6;
    for (let i = 0; i < arms; i++) {
      const t = 0.42 + 0.5 * i / arms, a = i * 2.4 + 0.5, from = at(t), L = h * (0.42 - 0.2 * t), d = V(Math.cos(a), 0.75, Math.sin(a)).normalize();
      const mid = from.clone().addScaledVector(d, L * 0.55); mid.y -= 0.1 * L; const end = from.clone().addScaledVector(d, L); end.y += 0.22 * L;
      S.tube([from, mid, end], [o.r * 0.36, o.r * 0.24, 0.015], far ? 3 : 5, dark, light);
      if (!far) { const tw = mid.clone().add(V(Math.cos(a + 1.1) * L * 0.45, L * 0.3, Math.sin(a + 1.1) * L * 0.45)); S.tube([mid, tw], [o.r * 0.16, 0.008], 4, dark, light);
        if (o.moss) for (let k = 0; k < 3; k++) { const p = from.clone().lerp(k < 2 ? end : tw, 0.45 + 0.25 * k), len = 0.7 + S.rand() * 1.1, side = V(Math.cos(a), 0, Math.sin(a));
          S.strip(q => V(p.x, p.y - len * q, p.z), side, q => 0.13 * (1 - q * q) + 0.0001, 3, q => C(0x566c48).lerp(C(0xa8b690), q), { normal: V(-Math.sin(a), 0.4, Math.cos(a)).normalize(), sway: 0.12, stiff: 1 }); } }
    }
    if (o.ember) for (let i = 0; i < (far ? 3 : 9); i++) {        // cracks that still burn
      const t = 0.05 + 0.6 * S.rand(), a = S.rand() * TAU, n = V(Math.cos(a), 0, Math.sin(a)), s = V(-n.z, 0, n.x), p = at(t).addScaledVector(n, o.r * (1.1 - 0.85 * t) + 0.012), L = 0.16 + 0.25 * S.rand(), w = 0.022, c = C(0xff7a24);
      S.tri(p.clone().add(V(0, -L, 0)), p.clone().addScaledVector(s, w), p.clone().addScaledVector(s, -w), n, c, 0, 1); S.tri(p.clone().addScaledVector(s, -w), p.clone().addScaledVector(s, w), p.clone().add(V(0.02, L, 0)), n, c, 0, 1);
    }
    return S.build();
  }

  const made = new Map();
  const once = (key, fn) => { if (!made.has(key)) made.set(key, fn()); return made.get(key); };
  function tree(name) {
    const o = TREES[name];
    return once("tree " + name, () => {
      const make = o.custom === "pine" ? pine : o.custom === "palm" ? palm : o.custom === "snag" ? snag : broad;
      return { name, near: make(o, false), far: make(o, true), trunk: o.r * 1.25, height: o.trunk };
    });
  }

  // ---------- rocks ----------
  // A ball cut by planes, so it has broad worn faces and edges between them; moss, sand or ash on top.
  const ROCKS = {
    grey: { dark: 0x6a6872, light: 0xc9c5ba, top: 0x86a868, cover: 0.24 },
    sand: { dark: 0x9a6b42, light: 0xe6c084, top: 0xf2d9a4, cover: 0.2 },
    basalt: { dark: 0x2f2b38, light: 0x7a7488, top: 0x4f7a44, cover: 0.3 },
    swamp: { dark: 0x3c3a44, light: 0x8d8a92, top: 0x5f7a4a, cover: 0.38 },
    lava: { dark: 0x171316, light: 0x5a4e50, top: 0x7a6a62, cover: 0.3, cracks: 0xff6a1c }
  };
  function rock(look, variant) {
    return once("rock " + look + variant, () => {
      const K = ROCKS[look], shape = (far) => {
        const S = sketch(100 + variant * 17), g = new THREE.IcosahedronGeometry(1, far ? 0 : 2), p = g.attributes.position, cuts = [], v = V(0, 0, 0), r = rng(500 + variant * 31);
        for (let i = 0; i < 9; i++) { const y = r() * 1.6 - 0.6, a = r() * TAU, w = Math.sqrt(Math.max(0, 1 - y * y)); cuts.push([V(Math.cos(a) * w, y, Math.sin(a) * w).normalize(), 0.62 + 0.26 * r()]); }
        const size = [V(0.56, 0.42, 0.5), V(0.46, 0.56, 0.44), V(0.64, 0.3, 0.52), V(0.5, 0.46, 0.6)][variant % 4], dark = C(K.dark), light = C(K.light), top = C(K.top), glow = K.cracks && C(K.cracks);
        const P = [], a = V(0, 0, 0), b = V(0, 0, 0);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).normalize();
          let q = 1; for (const [n, d] of cuts) { const k = v.dot(n); if (k > d) q = Math.min(q, d / k); }
          P.push(V(v.x * size.x * q, v.y * size.y * q, v.z * size.z * q));
        }
        for (let t = 0; t < P.length; t += 3) {
          const n = V(0, 0, 0).crossVectors(a.subVectors(P[t + 1], P[t]), b.subVectors(P[t + 2], P[t])).normalize(), mid = P[t].clone().add(P[t + 1]).add(P[t + 2]).divideScalar(3);
          if (n.dot(mid) < 0) n.negate();
          const c = dark.clone().lerp(light, clamp01(0.45 + 0.42 * n.y + 0.16 * n.x) * (0.86 + 0.14 * S.rand()));
          c.multiplyScalar(0.72 + 0.28 * clamp01((mid.y + size.y) / size.y));                      // earth and shade at the foot
          if (n.y > 1 - K.cover && mid.y > size.y * 0.25) c.lerp(top, 0.55 + 0.3 * S.rand());
          S.tri(P[t], P[t + 1], P[t + 2], n, c);
        }
        if (glow) for (let i = 0; i < (far ? 2 : 7); i++) {                                          // cracks with the heat showing through
          let a0 = i * 2.4 + S.rand(), y = size.y * (0.55 - 0.9 * S.rand()), prev = null;
          for (let k = 0; k < 4; k++) {
            const w = Math.sqrt(Math.max(0.05, 1 - (y / size.y) ** 2)), d = V(Math.cos(a0) * w, y / size.y, Math.sin(a0) * w).normalize();
            let q = 1; for (const [n, dd] of cuts) { const kk = d.dot(n); if (kk > dd) q = Math.min(q, dd / kk); }
            const pt = V(d.x * size.x * q, d.y * size.y * q, d.z * size.z * q).multiplyScalar(1.012);
            if (prev) { const s = V(0, 0, 0).crossVectors(d, pt.clone().sub(prev)).normalize().multiplyScalar(0.013); S.tri(prev.clone().add(s), pt, prev.clone().sub(s), d, glow, 0, 1); }
            prev = pt; a0 += 0.35 * (S.rand() - 0.3); y -= 0.12 + 0.06 * S.rand();
          }
        }
        return S.build();
      };
      return { near: shape(false), far: shape(true) };
    });
  }
  // six-sided basalt columns, broken off at different heights
  function columns(variant) {
    return once("columns" + variant, () => {
      const shape = (far) => {
        const S = sketch(300 + variant * 13), r = rng(700 + variant * 29), dark = C(0x5c5868), light = C(0xe0dcea), list = [[0, 0, 2.0]];
        for (let i = 0; i < 6; i++) if (r() > 0.18) list.push([Math.cos(i * TAU / 6) * 0.72, Math.sin(i * TAU / 6) * 0.72, 0.55 + 1.35 * r()]);
        for (const [x, z, h] of far ? list.slice(0, 4) : list) {
          const R0 = 0.42, tilt = far ? 0 : 0.06 * (S.rand() - 0.5), ring = (y, rr) => { const o = []; for (let k = 0; k <= 6; k++) { const a = (k % 6 + 0.5) / 6 * TAU; o.push(V(x + tilt * y + Math.cos(a) * rr, y, z + Math.sin(a) * rr)); } return o; };
          const rows = far ? [ring(-0.4, R0), ring(h, R0 * 0.96)] : [ring(-0.4, R0), ring(h * 0.5, R0 * 0.97), ring(h * 0.93, R0 * 0.95), ring(h, R0 * 0.8)];
          for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < 6; k++) {
            const a = (k + 1) / 6 * TAU, n = V(Math.cos(a), i === 2 ? 0.8 : 0, Math.sin(a)).normalize(), c = dark.clone().lerp(light, 0.2 + 0.4 * S.rand() + (i === 2 ? 0.35 : 0) + 0.12 * i);
            S.tri(rows[i][k], rows[i + 1][k], rows[i][k + 1], n, c); S.tri(rows[i][k + 1], rows[i + 1][k], rows[i + 1][k + 1], n, c);
          }
          const last = rows[rows.length - 1], mid = V(x + tilt * h, h + 0.02, z), c = light.clone().multiplyScalar(0.82 + 0.14 * S.rand());
          for (let k = 0; k < 6; k++) S.tri(last[k], mid, last[k + 1], V(0, 1, 0), c);
        }
        return S.build();
      };
      return { near: shape(false), far: shape(true) };
    });
  }
  // a cluster of thin basalt spikes with hot tips of light in the cracks (star 4)
  function spikes(variant) {
    return once("spikes" + variant, () => {
      const shape = (far) => {
        const S = sketch(800 + variant * 11), dark = C(0x120f12), light = C(0x6a5c5e), n = far ? 3 : 7;
        for (let i = 0; i < n; i++) {
          const a = i * 2.4 + variant, d = i ? 0.28 + 0.1 * i / n : 0, h = i ? 0.7 + 1.0 * S.rand() : 2.3, r = i ? 0.17 : 0.27, base = V(Math.cos(a) * d, -0.2, Math.sin(a) * d), lean = V(Math.cos(a) * (0.12 + 0.35 * d) * h, h, Math.sin(a) * (0.12 + 0.35 * d) * h), sides = far ? 4 : 5;
          for (let k = 0; k < sides; k++) {
            const a0 = k / sides * TAU, a1 = (k + 1) / sides * TAU, am = (a0 + a1) / 2, p0 = base.clone().add(V(Math.cos(a0) * r, 0, Math.sin(a0) * r)), p1 = base.clone().add(V(Math.cos(a1) * r, 0, Math.sin(a1) * r)), tip = base.clone().add(lean);
            const c = dark.clone().lerp(light, 0.2 + 0.6 * (k % 2) * S.rand() + 0.15), nn = V(Math.cos(am), 0.25, Math.sin(am)).normalize();
            S.put(p0, nn, dark, 0); S.put(tip, nn, c, 0); S.put(p1, nn, dark, 0);
          }
        }
        return S.build();
      };
      return { near: shape(false), far: shape(true) };
    });
  }

  // ---------- small plants ----------
  const PLANTS = {
    // ---- star 1 ----
    grass(S, o) {                    // a tuft of thin blades, dark at the root
      const n = o.blades || 6;
      for (let i = 0; i < n; i++) {
        const a = (i + 0.5 * S.rand()) / n * TAU, h = (o.h || 0.46) * (0.7 + 0.6 * S.rand()), out = 0.09 + 0.15 * S.rand(), d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), r0 = 0.05 + 0.05 * S.rand();
        const root = C(0x3a8a44), mid = C(0x68bc55), tip = C(0xbcec8e);
        S.strip(t => V(d.x * (r0 + out * t * t), h * t * (1 - 0.12 * t * t), d.z * (r0 + out * t * t)), s, t => (o.w || 0.05) * (1 - t) * (0.75 + 0.8 * t) + 0.0001, 2, t => t < 0.5 ? root.clone().lerp(mid, t * 2) : mid.clone().lerp(tip, t * 2 - 1), { sway: 0.16 });
      }
    },
    meadow(S) {                      // taller grass with heads of seed, and clover at its foot
      PLANTS.grass(S, { blades: 5, h: 0.56, w: 0.036 });
      for (let i = 0; i < 3; i++) {
        const a = i * 2.2 + S.rand(), d = V(Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13), h = 0.62 + 0.16 * S.rand(), s = V(-Math.sin(a), 0, Math.cos(a)), stem = C(0x8cbf5c), seed = C(0xead79a);
        S.strip(t => V(d.x * (0.4 + t), h * t, d.z * (0.4 + t)), s, () => 0.007, 1, () => stem, { sway: 0.17 });
        S.strip(t => V(d.x * (1.4 + 0.35 * t), h * (0.97 + 0.24 * t), d.z * (1.4 + 0.35 * t)), s, t => 0.028 * Math.sin(Math.PI * (0.2 + 0.8 * t)) + 0.0001, 2, () => seed, { sway: 0.2 });
      }
      for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.4; S.petals(V(Math.cos(a) * 0.17, 0.07, Math.sin(a) * 0.17), 3, 0.055, 0.026, 0.01, C(0x3c9a48), C(0x74c860), 0.02); }
    },
    daisy(S) { bunch(S, 3, 0.36, (p, k) => { S.petals(p, 8, 0.115, 0.036, 0.016, C(0xffe9a8), C(0xffffff), 0.05); knob(S, p, 0.036, C(0xffb524), C(0xffe06a)); }); },
    poppy(S) { bunch(S, 3, 0.4, p => { S.petals(p, 5, 0.105, 0.07, 0.075, C(0x8a1420), C(0xff6a4a), 0.05); S.petals(p, 4, 0.07, 0.05, 0.085, C(0x6a0c1c), C(0xf04434), 0.05); knob(S, p, 0.024, C(0x2a2028), C(0x5a5a3a)); }); },
    tulip(S) { bunch(S, 3, 0.38, p => { S.petals(p, 5, 0.052, 0.046, 0.15, C(0xf8d24a), C(0xffa2c0), 0.05); S.petals(p, 3, 0.036, 0.034, 0.14, C(0xffe58a), C(0xff7aa8), 0.05); }, true); },
    lavender(S) {
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * TAU + S.rand() * 0.6, d = V(Math.cos(a), 0, Math.sin(a)), h = 0.42 + 0.16 * S.rand(), s = V(-d.z, 0, d.x), at = t => V(d.x * (0.03 + 0.11 * t), h * t, d.z * (0.03 + 0.11 * t));
        S.strip(at, s, () => 0.008, 1, () => C(0x6a9a5a), { sway: 0.08 });
        for (let k = 0; k < 5; k++) S.petals(at(0.55 + 0.11 * k), 3, 0.042 - 0.004 * k, 0.018, 0.02, C(0x6a4ab8), C(0xc0a0ff).lerp(C(0x8a62e0), S.rand()), 0.07);
      }
      for (let i = 0; i < 5; i++) { const a = i * 1.26, d = V(Math.cos(a), 0, Math.sin(a)); S.strip(t => V(d.x * 0.2 * t, 0.2 * t - 0.07 * t * t, d.z * 0.2 * t), V(-d.z, 0, d.x), t => 0.018 * (1 - t) + 0.0001, 2, () => C(0x7aa884), { sway: 0.03 }); }
    },
    bush(S, o) {
      const leaf = { dark: C(o.dark || 0x1f6a3a), light: C(o.light || 0x74c858), sway: 0.012 }, h = V(0, 0.26, 0);
      for (const b of [[0, 0.36, 0, 0.34], [0.3, 0.24, 0.1, 0.26], [-0.26, 0.26, 0.16, 0.27], [0.02, 0.22, -0.3, 0.26]]) {
        const r = V(b[3], b[3] * 0.85, b[3]), c = V(b[0], b[1], b[2]);
        S.cushion(c, r, o.far ? 0 : 1, Object.assign({ heart: h, reach: 0.66 }, leaf)); if (!o.far) S.leaves(c, r, 9, 0.15, leaf);
      }
      if (!o.far) for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 0.24 + 0.36 * S.rand(), w = 0.5 * Math.sqrt(1 - (y / 0.75) ** 2); knob(S, V(Math.cos(a) * w, y, Math.sin(a) * w), 0.035, C(o.berry || 0xd8325a), C(0xffa0b0)); }
    },
    cactus(S, o) {
      const d = C(0x2f7a4c), l = C(0x8cc878), n = o.far ? 5 : 8;
      S.tube([V(0, -0.1, 0), V(0, 0.5, 0), V(0, 1.15, 0), V(0, 1.35, 0)], [0.17, 0.19, 0.17, 0.02], n, d, l);
      S.tube([V(0.12, 0.5, 0), V(0.42, 0.52, 0), V(0.46, 0.85, 0), V(0.46, 0.98, 0)], [0.1, 0.11, 0.1, 0.02], n - 2, d, l);
      S.tube([V(-0.1, 0.72, 0.03), V(-0.36, 0.74, 0.06), V(-0.4, 1.02, 0.06), V(-0.4, 1.14, 0.06)], [0.09, 0.095, 0.09, 0.02], n - 2, d, l);
      if (!o.far) { S.petals(V(0, 1.35, 0), 6, 0.1, 0.035, 0.07, C(0xffe070), C(0xff7ab0), 0); S.petals(V(0.46, 0.98, 0), 5, 0.07, 0.025, 0.05, C(0xffe070), C(0xff7ab0), 0); }
    },
    drybush(S) {
      for (let i = 0; i < 12; i++) { const a = i * 2.4, d = V(Math.cos(a), 0, Math.sin(a)), h = 0.35 + 0.4 * S.rand(), out = 0.25 + 0.25 * S.rand(); S.strip(t => V(d.x * out * t, h * t * (1.2 - 0.35 * t), d.z * out * t), V(-d.z, 0, d.x), t => 0.022 * (1 - t) + 0.0001, 3, t => C(0x8a6a3e).lerp(C(0xdcc07c), t), { sway: 0.08 }); }
    },
    // ---- star 2 ----
    fern(S, o) {                     // a rosette of arched fronds with leaflets
      const n = o.far ? 5 : 8;
      for (let i = 0; i < n; i++) {
        const a = (i + 0.4 * S.rand()) / n * TAU, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), len = 0.75 + 0.35 * S.rand(), rise = 0.95 + 0.35 * S.rand();
        const line = t => V(d.x * len * t, rise * t - 0.95 * t * t, d.z * len * t), root = C(0x5a7a5a), tip = C(0xffffff);
        if (o.far) { S.strip(line, s, t => 0.13 * Math.sin(Math.PI * (0.1 + 0.88 * t)), 2, t => root.clone().lerp(tip, t), { sway: 0.05 }); continue; }
        S.strip(line, s, () => 0.012, 2, t => root.clone().lerp(tip, t * 0.5), { sway: 0.06 });
        for (let k = 0; k < 6; k++) for (const side of [-1, 1]) {
          const t = 0.14 + 0.14 * k, p = line(t), q = line(Math.min(1, t + 0.1)), w = 0.27 * Math.sin(Math.PI * (0.16 + 0.8 * t)), end = q.clone().addScaledVector(s, side * w); end.y -= 0.04;
          const c = root.clone().lerp(tip, 0.4 + 0.5 * t), nn = V(d.x * 0.2 + s.x * side * 0.3, 1, d.z * 0.2 + s.z * side * 0.3).normalize();
          S.put(p, nn, root, 0.06 * t); S.put(end, nn, c, 0.09 * t); S.put(q, nn, c, 0.07 * t);
        }
      }
    },
    bigleaf(S, o) {                  // broad leaves on stalks
      const n = o.far ? 4 : 7;
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + S.rand() * 0.4, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), h = 0.55 + 0.6 * S.rand(), out = 0.4 + 0.25 * S.rand();
        if (!o.far) S.strip(t => V(d.x * out * 0.45 * t, h * t, d.z * out * 0.45 * t), s, () => 0.016, 1, () => C(0x6a8a5a), { sway: 0.03 });
        for (const side of [-1, 1]) {
          const p0 = V(d.x * out * 0.45, h, d.z * out * 0.45), p1 = V(d.x * out, h + 0.05, d.z * out), p2 = V(d.x * out * 1.75, h - 0.28, d.z * out * 1.75), e1 = V(d.x * out * 0.95, h + 0.13, d.z * out * 0.95).addScaledVector(s, side * 0.25), nn = V(d.x * 0.25 - s.x * side * 0.25, 1, d.z * 0.25 - s.z * side * 0.25).normalize();
          S.put(p0, nn, C(0x5a805a), 0.03); S.put(e1, nn, C(0xe8ffd8), 0.05); S.put(p1, nn, C(0x8ab07a), 0.04);
          S.put(p1, nn, C(0x8ab07a), 0.04); S.put(e1, nn, C(0xe8ffd8), 0.05); S.put(p2, nn, C(0xffffff), 0.07);
        }
      }
    },
    orchid(S) { PLANTS.bigleaf(S, {}); bunch(S, 3, 0.95, p => { S.petals(p, 5, 0.13, 0.055, 0.03, C(0xffe27a), C(0xff6ac8), 0.05, 0.25); knob(S, p, 0.03, C(0xffd23a), C(0xfff0a0)); }); },
    // ---- star 3 ----
    cattail(S) {
      for (let i = 0; i < 5; i++) {
        const a = i * 2.4 + S.rand(), d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), h = 1.15 + 0.5 * S.rand(), out = 0.1 + 0.2 * S.rand();
        S.strip(t => V(d.x * (0.05 + out * t * t), h * t * (1 - 0.1 * t), d.z * (0.05 + out * t * t)), s, t => 0.035 * (1 - 0.9 * t), 3, t => C(0x3a5a34).lerp(C(0xa8b860), t), { sway: 0.12 });
      }
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + 0.6, x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12, h = 1.25 + 0.45 * S.rand();
        S.tube([V(x * 0.4, 0, z * 0.4), V(x, h, z)], [0.014, 0.011], 3, C(0x5a6a3a), C(0x9aa85a), { sway: 0.1 });
        S.tube([V(x, h * 0.99, z), V(x, h + 0.03, z), V(x, h + 0.27, z), V(x, h + 0.31, z)], [0.012, 0.05, 0.048, 0.008], 6, C(0x4a2c1a), C(0x9a6236), { sway: 0.012 });
      }
    },
    shroom(S, o) {                   // glowing mushrooms: gills, a ring on the stem and spots on the cap (tinted by instance)
      const caps = o.far ? [[0, 0, 1]] : [[0, 0, 1], [0.42, 0.16, 0.56], [-0.3, 0.3, 0.42]];
      for (const [x, z, k] of caps) {
        const at = V(x, 0, z), n = o.far ? 6 : 10, stem = C(0xd8d0c4), h = 0.58 * k, r = 0.42 * k, P = (a, rr, y) => V(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr);
        S.tube([at.clone(), at.clone().add(V(0.02, h * 0.5, 0)), at.clone().add(V(0, h, 0))], [0.12 * k, 0.085 * k, 0.1 * k], o.far ? 4 : 6, C(0x9a9088), stem);
        for (let i = 0; i < n; i++) {
          const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, am = (a0 + a1) / 2, side = V(Math.cos(am), 0.55, Math.sin(am)).normalize(), high = V(Math.cos(am) * 0.4, 1, Math.sin(am) * 0.4).normalize(), rim = C(0xffffff), crown = C(0xbdbdd0);
          const e0 = P(a0, r, h - 0.04 * k), e1 = P(a1, r, h - 0.04 * k), m0 = P(a0, r * 0.72, h + 0.17 * k), m1 = P(a1, r * 0.72, h + 0.17 * k), t = V(x, h + 0.27 * k, z);
          S.put(e0, side, rim, 0, 0.9); S.put(m0, side, crown, 0, 0.7); S.put(e1, side, rim, 0, 0.9); S.put(e1, side, rim, 0, 0.9); S.put(m0, side, crown, 0, 0.7); S.put(m1, side, crown, 0, 0.7);
          S.put(m0, high, crown, 0, 0.7); S.put(t, high, crown, 0, 0.6); S.put(m1, high, crown, 0, 0.7);
          const c0 = V(x, h - 0.01 * k, z), g = i % 2 ? C(0x8a7a90) : C(0xf4e8ff);
          S.put(e0, V(0, -1, 0), g, 0, 0.5); S.put(e1, V(0, -1, 0), g, 0, 0.5); S.put(c0, V(0, -1, 0), g, 0, 0.25);
          if (!o.far && i % 3 === 0) { const p = P(am, r * 0.56, h + 0.225 * k), s = 0.055 * k; S.tri(p.clone().add(V(s, 0, 0)), p.clone().add(V(0, 0.02 * k, s)), p.clone().add(V(-s, 0.01 * k, 0)), high, C(0xffffff), 0, 1.4); S.tri(p.clone().add(V(s, 0, 0)), p.clone().add(V(-s, 0.01 * k, 0)), p.clone().add(V(0, 0, -s)), high, C(0xffffff), 0, 1.4); }
        }
      }
    },
    lily(S) {                        // pads with a notch, and a flower on one of them
      for (const [x, z, r, a0] of [[0, 0, 0.5, 0.4], [0.75, 0.3, 0.36, 2.2], [0.2, -0.72, 0.3, 4.2]]) {
        const n = 9, c = V(x, 0.03, z);
        for (let i = 0; i < n; i++) { const a = a0 + 0.35 + i / n * (TAU - 0.7), b = a0 + 0.35 + (i + 1) / n * (TAU - 0.7), k = C(0x2f6a44).lerp(C(0x7ab45a), 0.3 + 0.5 * S.rand()); S.put(c, V(0, 1, 0), C(0x24563a), 0.004); S.put(V(x + Math.cos(b) * r, 0.045, z + Math.sin(b) * r), V(0, 1, 0), k, 0.004); S.put(V(x + Math.cos(a) * r, 0.045, z + Math.sin(a) * r), V(0, 1, 0), k, 0.004); }
      }
      const f = V(0.06, 0.07, 0.05); S.petals(f, 8, 0.24, 0.06, 0.1, C(0xffd0e8), C(0xffffff), 0.004, 0.3); S.petals(f, 6, 0.15, 0.05, 0.17, C(0xff9ad0), C(0xffe4f4), 0.004, 0.3); knob(S, V(0.06, 0.12, 0.05), 0.045, C(0xffc02a), C(0xfff0a0));
    },
    sedge(S) { PLANTS.grass(S, { blades: 7, h: 0.7, w: 0.04 }); },
    // ---- star 4 ----
    ashgrass(S) {
      for (let i = 0; i < 7; i++) { const a = i * 2.4, d = V(Math.cos(a), 0, Math.sin(a)), h = 0.3 + 0.35 * S.rand(); S.strip(t => V(d.x * 0.24 * t * t, h * t, d.z * 0.24 * t * t), V(-d.z, 0, d.x), t => 0.03 * (1 - t) + 0.0001, 2, t => C(0x2a2224).lerp(C(0x8a7468), t), { sway: 0.07 }); }
      for (let i = 0; i < 3; i++) { const a = i * 2 + 0.7; knob(S, V(Math.cos(a) * 0.12, 0.34 + 0.12 * i, Math.sin(a) * 0.12), 0.028, C(0xff6a1c), C(0xffc060), 1); }
    }
  };
  function knob(S, p, r, dark, light, glow) {
    const n = 5, top = V(p.x, p.y + r * 1.1, p.z);
    for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, m = (a + b) / 2; S.put(V(p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r), V(Math.cos(a), 0.4, Math.sin(a)).normalize(), dark, 0.05, glow); S.put(top, V(Math.cos(m) * 0.3, 1, Math.sin(m) * 0.3).normalize(), light, 0.05, glow); S.put(V(p.x + Math.cos(b) * r, p.y, p.z + Math.sin(b) * r), V(Math.cos(b), 0.4, Math.sin(b)).normalize(), dark, 0.05, glow); }
  }
  // stems with a flower on each, and leaves at the foot
  function bunch(S, n, h, head, wideLeaves) {
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + S.rand(), out = i ? 0.1 + 0.07 * S.rand() : 0.02, hh = h * (i ? 0.72 + 0.25 * S.rand() : 1), d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), at = t => V(d.x * out * (0.3 + 0.7 * t), hh * t, d.z * out * (0.3 + 0.7 * t));
      S.strip(at, s, () => 0.011, 2, t => C(0x2f7a3c).lerp(C(0x7ac45a), t), { sway: 0.05 });
      for (const side of [-1, 1]) S.strip(t => V(d.x * out * 0.4 + (d.x * 0.3 + s.x * side) * 0.15 * t, hh * (0.12 + (wideLeaves ? 0.62 : 0.34) * t - 0.16 * t * t), d.z * out * 0.4 + (d.z * 0.3 + s.z * side) * 0.15 * t), d, t => (wideLeaves ? 0.034 : 0.026) * Math.sin(Math.PI * (0.15 + 0.85 * t)) + 0.0001, 2, t => C(0x2f7a3c).lerp(C(0x86cc62), t), { sway: 0.02 });
      head(at(1), i);
    }
  }
  function plant(name, o) {
    return once("plant " + name + JSON.stringify(o || {}), () => {
      const make = far => { const S = sketch(name.length * 37 + (o && o.seed || 1) * 101); PLANTS[name](S, Object.assign({}, o, { far })); return S.build(); };
      const small = ["bush", "cactus", "fern", "bigleaf", "shroom"].includes(name);
      return { name, near: make(false), far: small ? make(true) : null };
    });
  }

  // ---------- the material ----------
  // Colours by vertex, both faces lit from the same side (a leaf is not black from behind), wind in
  // the vertex shader, and light of its own where tint.a says so. It draws the meshes js/cells.js
  // writes: y is up, and the attributes tint and fx are packed there (pack, merge).
  // The light is worked out at the corners and not at every pixel (Lambert): flat leaves and stones
  // look the same, and a forest that fills the screen costs a phone much less.
  // Four programs of one family, and cells.js picks for each mesh: `open` for the areas between the
  // camera and the hero, where leaves can part (a discard makes hidden pixels dear, so the rest do
  // without it); `light` for the small plants and for what is far, with no grain.
  function material(u) {
    u = Object.assign({ time: { value: 0 }, wind: { value: 1 }, glow: { value: 1 } }, u);
    const m = program(u, true, false);
    m.userData.uniforms = u;
    m.userData.open = program(u, true, true); m.userData.light = program(u, false, false); m.userData.lightOpen = program(u, false, true);
    return m;
  }
  function program(u, grain, opens) {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.floraHero = hero;
      sh.uniforms.floraTime = u.time; sh.uniforms.floraWind = u.wind; sh.uniforms.floraGlow = u.glow;
      sh.vertexShader = "attribute vec4 tint; attribute vec4 fx; varying vec4 vTint; varying vec3 vViewPosition; uniform float floraTime; uniform float floraWind;\n" + sh.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        vTint = tint;
        float floraPhase = fx.y * 6.2832, floraSway = fx.x * ${Cells.SWAY.toFixed(2)} * (0.45 + 0.6 * floraWind);
        transformed.x += floraSway * (sin(floraTime * 1.9 + floraPhase) + 0.35 * sin(floraTime * 4.3 + floraPhase * 2.1 + position.y * 3.0));
        transformed.z += floraSway * 0.7 * sin(floraTime * 1.5 + floraPhase * 1.3 + position.x * 2.0);`)
        .replace("#include <fog_vertex>", "#include <fog_vertex>\n        vViewPosition = -mvPosition.xyz;");
      sh.fragmentShader = "varying vec4 vTint; varying vec3 vViewPosition; uniform float floraGlow; uniform vec4 floraHero;\n" + sh.fragmentShader
        .replace("#include <clipping_planes_fragment>", !opens ? "" : `#include <clipping_planes_fragment>
          // Between the camera and the hero, and right at the lens, the leaves open in a fine sieve.
          float floraDepth = vViewPosition.z;
          if (floraDepth < floraHero.z) {
            vec2 floraOff = (vViewPosition.xy / floraDepth + floraHero.xy) * vec2(1.0, 0.8);
            float floraOpen = 0.9 * (1.0 - smoothstep(floraHero.w * 0.55, floraHero.w, length(floraOff))) * smoothstep(0.0, 1.2, floraHero.z - floraDepth);
            floraOpen = max(floraOpen, 1.02 * (1.0 - smoothstep(2.2, 3.4, floraDepth)));      // what touches the lens goes altogether
            if (floraOpen > fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))) discard;
          }`)
        .replace("#include <map_fragment>", "#include <map_fragment>\n        diffuseColor.rgb *= vTint.rgb;")
        .replace("( gl_FrontFacing ) ? vLightFront : vLightBack", "vLightFront")
        .replace("( gl_FrontFacing ) ? vIndirectFront : vIndirectBack", "vIndirectFront")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n        totalEmissiveRadiance += vTint.rgb * vTint.a * ${Cells.GLOW.toFixed(2)} * floraGlow;`);
    };
    m.customProgramCacheKey = () => opens ? "flora open" : "flora";
    return grain ? Grain.surface(m, "foliage") : m;
  }

  // where the hero stands in the camera's own space: x / depth, y / depth, the depth in front of which
  // leaves open, and how wide (0 closes them). index.html sets it each frame
  const hero = { value: new THREE.Vector4(0, 0, 0, 0) }, _h = V(0, 0, 0);
  function lookThrough(camera, at) {
    if (!at) { hero.value.set(0, 0, 3.4, 0.0001); return; }
    camera.updateMatrixWorld(); _h.copy(at).applyMatrix4(camera.matrixWorldInverse.copy(camera.matrixWorld).invert());
    const depth = -_h.z;
    if (depth < 1) return hero.value.set(0, 0, 3.4, 0.0001);
    hero.value.set(_h.x / depth, _h.y / depth, depth - 1.1, Math.min(0.42, 2.1 / depth));
  }

  // ---------- on the star ----------
  // small: a plant drawn only close by, with no shadow of its own
  const SMALL = name => { const [a, b] = name.split(" "); return a === "plant" && b !== "bush" && b !== "cactus"; };
  function kindOf(name) {
    const [a, b, v] = name.split(" ");
    return a === "tree" ? tree(b) : a === "rock" ? rock(b, +v || 0) : a === "columns" ? columns(+b || 0) : a === "spikes" ? spikes(+b || 0) : plant(b, v ? JSON.parse(v) : undefined);
  }
  function grower(F, mat, o) {
    const layers = new Map(), up = V(0, 1, 0), q = new THREE.Quaternion(), spin = new THREE.Quaternion(), sc = V(0, 0, 0), M = new THREE.Matrix4(), away = [];
    F.mat = mat;
    function layer(name) {
      if (!layers.has(name)) { const k = kindOf(name); layers.set(name, F.layer({ near: k.near, far: k.far, name, small: SMALL(name) })); }
      return layers.get(name);
    }
    // which of the kinds that fit stands here: a hash of the place
    const pick = (kinds, dir) => kinds[Math.floor(Math.abs(Math.sin(dir.x * 913.7 + dir.y * 477.1 + dir.z * 691.3) * 43758.5) % 1 * kinds.length)];
    function compose(dir, h, k, ky, rot) {
      q.setFromUnitVectors(up, dir); spin.setFromAxisAngle(up, rot); q.multiply(spin); sc.set(k, k * ky, k);
      return M.compose(dir.clone().multiplyScalar(o.R + h), q, sc);
    }
    const G = {
      layer, compose,
      add(kinds, dir, h, k, ky, rot, x) {
        x = x || {};
        const m = compose(dir, h, k, ky || 1, rot || 0);
        (x.put || ((L, a, c) => L.add(a, c)))(layer(pick(kinds, dir)), m, x.color);
        if (x.trunk) F.trunk(dir, x.trunk * k, o.R ? h + (x.tall || 3) * k * (ky || 1) : 0);
        if (x.space) away.push({ matrix: m.clone(), color: x.color });
      },
      // the trees of the route as they are seen from another star
      fromSpace(name) { if (away.length) F.space(kindOf(name).far, away); },
      // sets: { kinds, per (how many on 1000 square units), size: [least, most], tall, where(s, l, dir),
      // trunk (its radius at size 1), sink, tint(s, l, color) }. skip(s, l): the land the level planted itself
      wild(sets, skip) {
        F.wild((cell, put) => {
          const rand = rng(cell.id + 5000), [a, b, c] = cell.corners, dir = V(0, 0, 0);
          for (const e of sets) {
            const n = Math.round(e.per * F.area / 1000 * (0.6 + 0.8 * rand()));
            for (let i = 0; i < n; i++) {
              let u = rand(), v = rand(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
              const k = e.size[0] + Math.pow(rand(), 2) * (e.size[1] - e.size[0]), rot = rand() * TAU, ky = 1 + (e.tall || 0.25) * (rand() - 0.5);
              dir.copy(a).multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v).normalize();
              const at = o.coordsOf(dir);
              if (skip(at.s, at.l) || (e.where && !e.where(at.s, at.l, dir))) continue;
              const h = o.height(dir, at.s, at.l);
              if (e.flat && Math.abs(o.height(sc.copy(dir).addScaledVector(a, 1.5 / o.R).normalize(), 0, 0, true) - h) > e.flat) continue;
              const color = e.tint ? e.tint(at.s, at.l, new THREE.Color(), rand) : null;
              G.add(e.kinds, dir, h - (e.sink || 0) * k, k, ky, rot, { put, color, trunk: k > (e.solidFrom || 0) ? e.trunk : 0, tall: e.top || 3 });
            }
          }
        });
      }
    };
    return G;
  }

  return { tree, rock, columns, spikes, plant, material, grower, lookThrough, sketch, rng, TREES, ROCKS };
})();
