"use strict";

/* ============================================================
   Biomes (issue #93): deserts, mountains and plains on the parts of the three green
   stars where nobody plays, laid out differently on each star.

   A map is a few areas on the sphere. Each area is a union of round blobs with a ragged
   edge; everything outside the areas stays plain, the star's own ground. The route sits in
   a play belt (a box in route coordinates s, l): inside it the height is zero and the colour
   is left alone, so the route, its puzzles, its physics and its look do not change.

   A level makes its world in configure():  bio = Biomes.make(theme, { R, dirAt, coordsOf })
     bio.height(s, l)      added to the level's terrainH, so the ground mesh, the physics and
                           the camera agree
     bio.tint(v, c)        paints the biome over the ground colour c at the unit direction v;
                           index.html wraps the star's ground tint with it, so the sphere and
                           the fine strips around the route are painted alike
     bio.normal(v, out)    the ground normal, so a mountain has a lit side and a shaded side
     bio.allows(s, l, k)   may a plant ("plant", "tree") or a stone ("rock") stand here?
     bio.sample(s, l)      the weights and the height at a spot (for the checks)
   ?fx=-biomes turns it all off: make() returns null and every star is as it was.

   Streams and lakes (the second step of issue #93): each green star has a few streams that run
   down from its mountains into lakes. The ground is dug out under them (bio.height), the shores
   are painted (bio.tint), and bio.buildWater(ground) makes one mesh of water for the whole star
   (ground: the star's own shaped geometry, so the water fits the ground as it is drawn).
   frame.base(s, l) is the level's own ground there, so the water lies level on the real ground.
   ?fx=-water leaves the land as it was without them.
   ============================================================ */
const Biomes = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

  // ---- improved Perlin noise in 3D, one permutation per star ----
  function perlin(seed) {
    const perm = new Uint8Array(256), p = new Uint8Array(512);
    for (let i = 0; i < 256; i++) perm[i] = i;
    let sd = (seed * 7919) % 2147483647 || 1;
    const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const grad = (h, x, y, z) => {
      h &= 15;
      const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z);
      return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
    };
    return (x, y, z) => {
      let X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
      x -= X; y -= Y; z -= Z; X &= 255; Y &= 255; Z &= 255;
      const u = fade(x), v = fade(y), w = fade(z);
      const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z, Bq = p[X + 1] + Y, BA = p[Bq] + Z, BB = p[Bq + 1] + Z;
      const l1 = grad(p[AA], x, y, z), l2 = grad(p[BA], x - 1, y, z), l3 = grad(p[AB], x, y - 1, z), l4 = grad(p[BB], x - 1, y - 1, z);
      const l5 = grad(p[AA + 1], x, y, z - 1), l6 = grad(p[BA + 1], x - 1, y, z - 1), l7 = grad(p[AB + 1], x, y - 1, z - 1), l8 = grad(p[BB + 1], x - 1, y - 1, z - 1);
      const a = l1 + u * (l2 - l1), b = l3 + u * (l4 - l3), c = l5 + u * (l6 - l5), d = l7 + u * (l8 - l7);
      const e = a + v * (b - a), f = c + v * (d - c);
      return e + w * (f - e);
    };
  }

  // ---- the maps: a different layout on each green star ----
  // belt: the route box (s0..s1, |l| < l); the land changes only `edge` units and more outside it.
  // valleys: bands of s, all the way round, where the land keeps its old height (star 1's
  //   trench and canyon are rings: the canyon must stay a ring that only the bridge crosses, and
  //   their fine ground strips reach |l| 165, so the band covers the strips and one coarse
  //   triangle more). Sand fades out over `edge` units, mountains sink over `wide`, so the
  //   rings run through a pass.
  // areas: kind desert | mountain | plain; look picks the shape and the colours; height is
  //   the tallest peak, mesa top or dune crest. blobs [s, l, radius, size] in arc units: an area
  //   is the union of its round blobs with a ragged edge; size (0..1, default 1) scales a
  //   mountain blob, so low foothills can stand near the route and the high peaks further out.
  // Seen from the route, ground shows only out to 35..45 units (the star curves away), so the
  // sand starts close to the walkable edge and the mountains rise within about 120 units.
  // water: look (deep and shallow water; shore, bed and the green round desert water), lakes
  //   [{ s, l, r, depth }] (r the radius of the open water, depth at the middle) and streams
  //   [{ pts: [[s, l], ...], w: [source, mouth] half widths, depth, lake }]: a stream runs from
  //   its first point down to the lake `lake`, its last point inside that lake; `from` names a lake it leaves. Water stays out
  //   of the play belt, star 1's rings, star 2's ridge (s 30 to 35, all round) and star 3's
  //   pools (bands of s all round the star). On star 1, where the hero walks up to 100 units off
  //   the route all round the star, all of it is 0.5 deep (to his knee); a stream in a lake lies no
  //   deeper than the lake.
  const MAPS = {
    // Wind Gardens: snowy mountains on the right, golden dunes on the left, green plains behind
    wind: {
      seed: 7,
      belt: { s0: -40, s1: 175, l: 18, edge: 12 },
      valleys: [{ s0: 47, s1: 135, edge: 8, wide: 24 }],
      areas: [
        { kind: "mountain", look: "alpine", height: 50,
          blobs: [[-150, 125, 70], [-60, 118, 55, 0.8], [10, 112, 50, 0.85], [165, 118, 55, 0.85], [240, 125, 70],
                  [330, 150, 90, 0.9], [-250, 160, 95, 0.9], [-90, 210, 90, 0.75], [210, 215, 95, 0.75], [0, 330, 120, 0.6], [480, 170, 100, 0.8]] },
        { kind: "desert", look: "dunes", height: 3.2,
          blobs: [[0, -60, 44], [-85, -95, 65], [170, -95, 65], [90, -110, 70], [260, -115, 80], [-200, -120, 90],
                  [60, -200, 100], [-120, -220, 100], [330, -210, 110], [0, -330, 130], [480, -160, 100]] }
      ],
      water: {
        look: { shallow: 0x7fd4dc, deep: 0x2a74c0, shore: 0xd8c690, bed: 0x8c7d5e, lush: 0x67b24e },
        lakes: [
          { s: 20, l: 52, r: 8, depth: 0.5 },          // at the foot of the foothills, right of the route
          { s: -22, l: -55, r: 7, depth: 0.5 },        // an oasis in the dunes, left of the landing
          { s: -530, l: 35, r: 20, depth: 0.5 },       // the big lake on the far plain
          { s: -18, l: 152, r: 10, depth: 0.5 }        // in a valley among the peaks
        ],
        rivers: [
          { pts: [[10, 93], [17, 83], [27, 74], [26, 62], [20, 52]], w: [4, 4.6], depth: 0.5, lake: 0 },
          { pts: [[-312, 125], [-320, 121], [-345, 112], [-390, 95], [-440, 75], [-485, 55], [-530, 35]], w: [4, 5.5], depth: 0.5, lake: 2 },
          { pts: [[0, 105], [-10, 111], [-10, 121], [-11, 132], [-15, 143], [-18, 152]], w: [4, 4.6], depth: 0.5, lake: 3 }
        ]
      }
    },
    // Basalt Mines: a red desert with mesas behind the landing and on to the far side, dark
    // basalt peaks on the left, a golden savanna on the right, the jungle all round the route
    mines: {
      seed: 23,
      belt: { s0: -22, s1: 178, l: 64, edge: 12 },
      areas: [
        { kind: "desert", look: "mesas", height: 15,
          blobs: [[-62, 0, 45], [-140, 10, 75], [-250, -20, 90], [-370, 30, 100], [440, -10, 90], [-150, -95, 55], [-150, 100, 55]] },
        { kind: "mountain", look: "basalt", height: 40,
          blobs: [[25, -92, 44, 0.9], [105, -100, 50], [185, -98, 50, 0.9], [270, -130, 75], [-60, -140, 70, 0.8], [100, -200, 80, 0.7], [300, -215, 70, 0.6]] },
        { kind: "plain", look: "savanna",
          blobs: [[40, 105, 55], [125, 110, 60], [215, 110, 65], [300, 140, 80], [-60, 140, 70], [100, 200, 80], [300, 215, 70]] }
      ],
      water: {
        look: { shallow: 0x62c9c4, deep: 0x1f6f9a, shore: 0xd6bd86, bed: 0x7a5a40, lush: 0x4f9a3c },
        lakes: [
          { s: -330, l: 15, r: 12, depth: 1.8 },        // an oasis among the mesas
          { s: 85, l: 135, r: 12, depth: 1.6 },         // a watering hole in the savanna
          { s: 110, l: -150, r: 10, depth: 1.4 },       // in the valley behind the basalt peaks
          { s: 300, l: 190, r: 6, depth: 1 }            // the spring the savanna river leaves
        ],
        rivers: [
          { pts: [[150, -100], [148, -112], [147, -124], [138, -136], [124, -145], [110, -150]], w: [4, 4.6], depth: 1.2, lake: 2 },
          { pts: [[80, -201], [76, -189], [74, -178], [84, -166], [98, -156], [110, -150]], w: [4, 4.6], depth: 1.2, lake: 2 },
          { pts: [[300, 190], [260, 175], [210, 165], [160, 150], [120, 140], [85, 135]], w: [4, 5], depth: 1.3, lake: 1, from: 3 }
        ]
      }
    },
    // Ink Swamp: pale salt flats on the left, a misty ridge on the right and beyond the gate,
    // the swamp plains behind
    swamp: {
      seed: 41,
      belt: { s0: -24, s1: 190, l: 50, edge: 12 },
      areas: [
        { kind: "desert", look: "salt", height: 0,
          blobs: [[30, -95, 50], [110, -100, 55], [190, -95, 55], [270, -130, 75], [-60, -130, 70], [100, -190, 75]] },
        { kind: "mountain", look: "misty", height: 36,
          blobs: [[10, 82, 40, 0.9], [90, 88, 46], [165, 85, 46, 0.9], [250, 20, 55], [270, 90, 65, 0.9], [330, 0, 80, 0.8],
                  [-60, 130, 70, 0.7], [100, 190, 80, 0.6]] }
      ],
      water: {
        look: { shallow: 0x4f9a90, deep: 0x1d4652, shore: 0x9a9470, bed: 0x4a4434, lush: 0x55784a },
        lakes: [
          { s: -330, l: 10, r: 18, depth: 2 },        // the dark lake on the swamp plain behind
          { s: -20, l: -140, r: 11, depth: 1.2, look: { shallow: 0x8fe0d8, deep: 0x3aa6ac, shore: 0xf2efe4, lush: null } },   // a salt lake
          { s: 246, l: -18, r: 9, depth: 1.4 }         // under the ridge beyond the gate
        ],
        rivers: [
          { pts: [[-78, 127], [-84, 114], [-94, 108], [-112, 100], [-150, 80], [-200, 60], [-260, 35], [-330, 10]], w: [4, 5.5], depth: 1.4, lake: 0 },
          { pts: [[266, 12], [259, 0], [253, -11], [246, -18]], w: [4, 4.6], depth: 1.2, lake: 2 }
        ]
      }
    }
  };

  // colours and shapes per look
  const LOOKS = {
    dunes:   { sand: 0xe7c682, crest: 0xf5dea6, trough: 0xc79858, dry: 0xc6bf6c, waveLen: 44 },
    mesas:   { sand: 0xd98d52, crest: 0xe9ab6c, trough: 0xb86a3c, dry: 0xb7a652, top: 0x9a5632,
               strata: [0xb4552e, 0xd27a44, 0xe9b07a, 0xa84a2a, 0xc86a3a, 0xdc9a60] },
    salt:    { sand: 0xdcd5c2, crest: 0xeae5d6, trough: 0xbcb4a0, dry: 0x9a9c70 },
    alpine:  { grass: 0x6aa952, rock: 0x8e857a, rock2: 0x6c645c, snow: 0xf3f6fb, rockLine: 0.2, snowLine: 0.68 },
    basalt:  { grass: 0x447e38, rock: 0x4c4858, rock2: 0x37333f, snow: 0xa9a6b4, rockLine: 0.16, snowLine: 0.8 },
    misty:   { grass: 0x48663f, rock: 0x5f5a74, rock2: 0x47425c, snow: 0xc9cde2, rockLine: 0.18, snowLine: 0.78 },
    savanna: { plain: 0xb9b257, plain2: 0x9ea446 }
  };
  const C = {};
  function col(hex) { let c = C[hex]; if (!c) c = C[hex] = new THREE.Color(hex); return c; }

  function make(theme, frame) {
    const map = MAPS[theme];
    if (!map || (typeof FX !== "undefined" && FX.biomes === false)) return null;
    const { R, dirAt, coordsOf } = frame;
    const base = frame.base || (() => 0);          // the level's own ground (its route height)
    const noise = perlin(map.seed);
    const belt = map.belt, valleys = map.valleys || [];
    const areas = map.areas.map(a => {
      const blobs = a.blobs.map(([s, l, r, size]) => { const d = dirAt(s, l); return { x: d.x, y: d.y, z: d.z, r: r / R, reach: 1.45 * r / R, size: size || 1 }; });
      return Object.assign({}, a, { blobs, L: LOOKS[a.look] });
    });
    areas.forEach((a, i) => { a.seed = 17.3 * (i + 1); });
    // dunes run across one wind direction (the route's +s at the landing, tilted a little)
    const wind = dirAt(0, 0).cross(dirAt(R * Math.PI / 2, 0)).normalize().lerp(dirAt(R * Math.PI / 2, 0), 0.45).normalize();

    // 0 inside the route box, 1 from `edge` units outside it
    function beltMask(s, l) {
      const ds = Math.max(belt.s0 - s, s - belt.s1, 0), dl = Math.max(Math.abs(l) - belt.l, 0);
      return smooth(0, belt.edge, Math.hypot(ds, dl));
    }
    // 1 away from the valleys; 0 in them. `wide` sets how far the mountains sink toward them.
    function valleyMask(s, wide) {
      let m = 1;
      for (const v of valleys) {
        const d = Math.max(v.s0 - s, s - v.s1, 0);
        m = Math.min(m, smooth(0, wide ? v.wide : v.edge, d));
      }
      return m;
    }
    // weight of an area at a unit direction (the strongest blob, with a ragged edge), and in
    // env the same weight scaled by each blob's size (the mountain's envelope)
    // The edge wanders by up to about 40% of a blob's radius (two scales of noise), so an area
    // reads as a coast and not as a row of circles.
    let env = 0;
    const k1 = R / 64, k2 = R / 25;
    function weight(a, x, y, z) {
      let best = 0, top = 0, jag = null;
      for (const b of a.blobs) {
        const dx = x - b.x, dy = y - b.y, dz = z - b.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > b.reach * b.reach) continue;
        if (jag === null) jag = 0.62 * noise(x * k1 + a.seed, y * k1 - 4.1, z * k1 + 7.7) + 0.3 * noise(x * k2 - 3.7, y * k2 + a.seed, z * k2 + 1.9);
        const w = 1 - smooth(0.4, 1.0, Math.sqrt(d2) / b.r + jag);
        if (w > best) best = w;
        if (w * b.size > top) top = w * b.size;
      }
      env = top;
      return best;
    }
    function ridged(x, y, z) {
      let sum = 0, amp = 0.55, f = 1, w = 1;
      for (let i = 0; i < 2; i++) {               // two octaves: the coarse sphere cannot show finer ones
        let r = 1 - Math.abs(noise(x * f, y * f, z * f));
        r *= r * w;
        w = clamp(r * 1.7, 0, 1);
        sum += r * amp; f *= 2.07; amp *= 0.5;
      }
      return sum;                                  // about 0 .. 1
    }

    // everything at one spot: o.h (the masked height) and what the colour needs
    // wet: how far past the nearest shore (negative under the water, 99 far from any), wf: that
    // stream or lake, wl: its water level there
    const o = { h: 0, hm: 0, hd: 0, fm: 0, wm: 0, wd: 0, wp: 0, dune: 0, mesa: 0, mask: 0, plain: null, desert: null, mountain: null, wet: 99, wf: null, wl: 0 };
    function evalAt(x, y, z, s, l) {
      o.h = o.hm = o.hd = o.fm = o.wm = o.wd = o.wp = o.dune = o.mesa = 0; o.desert = o.mountain = o.plain = null;
      o.wet = 99; o.wf = null;
      const mask = o.mask = beltMask(s, l);
      if (mask <= 0) return o;
      const px = x * R, py = y * R, pz = z * R;
      for (const a of areas) {
        const w = weight(a, x, y, z);
        if (w <= 0) continue;
        if (a.kind === "mountain" && w > o.wm) {
          o.wm = w; o.mountain = a;
          const b = smooth(0, 1, env), r = ridged(px / 36, py / 36, pz / 36);
          const f = b * (0.22 + 0.78 * r) * (0.4 + 0.6 * b) * mask * valleyMask(s, true);
          o.fm = f; o.hm = a.height * f;          // fm: the share of the full height, where rock and snow begin
        } else if (a.kind === "desert" && w > o.wd) {
          o.wd = w; o.desert = a;
          let h = 0;
          if (a.look === "dunes") {
            const u = (px * wind.x + py * wind.y + pz * wind.z) / a.L.waveLen + 0.5 * noise(px / 70, py / 70, pz / 70);
            const fr = u - Math.floor(u);
            // a long windward back and a shorter lee face (the coarse sphere rounds the crest)
            const prof = 0.5 - 0.5 * Math.cos(Math.PI * (fr < 0.65 ? fr / 0.65 : 1 + (fr - 0.65) / 0.35));
            o.dune = prof;
            h = a.height * smooth(0.15, 1, w) * prof * (0.65 + 0.35 * noise(px / 61 + 3.1, py / 61, pz / 61));
          } else if (a.look === "mesas") {
            const n = noise(px / 31, py / 31, pz / 31) + 0.5 * noise(px / 13 + 5, py / 13, pz / 13);
            const top = smooth(0.2, 0.3, n), step = smooth(0.46, 0.54, n);
            o.mesa = top + step;
            h = a.height * smooth(0.3, 0.7, w) * (0.62 * top + 0.38 * step);
          } else if (a.look === "salt") {
            h = -0.35 * smooth(0.2, 0.8, w);
          }
          o.hd = h;
        } else if (a.kind === "plain" && w > o.wp) {
          o.wp = w; o.plain = a;
        }
      }
      // the sand stays out of the valleys and gives way where a mountain rises
      if (o.desert) o.hd *= mask * valleyMask(s, false) * (1 - smooth(0.15, 0.6, o.wm));
      o.h = o.hm + o.hd;
      if (wat) dig(x, y, z, s, l);
      return o;
    }

    // ---- streams and lakes ----
    // A stream is at least 4 units wide on each side of its line: the nearest corner of a coarse
    // triangle is up to 2.2 units away, and a narrower bed slips between corners, so the drawn
    // ground would cover the water here and there and a stream would read as a row of beads.
    // A lake's water level is the lowest ground round it, FREE lower; a stream's is the lowest ground
    // across its bed and the first 2 units of its banks (with the lakes already dug), FREE lower
    // again, and never rises downstream, and a lake is no higher than a stream entering it. Under the
    // water the ground is a bowl `depth` deep; past the shore it climbs back over BANK units. The
    // sheet of water reaches SHEET units under the banks, more than one coarse triangle (about 4
    // units), and past the shore it keeps at least a unit under the ground as drawn (it bends down
    // where the land falls away), so its edge never shows.
    const BANK = 6, FREE = 0.45, SHEET = 4.5, CELL = 16;
    let wat = null;
    function bowl(d, hw, lv, depth, h0) {
      if (d < hw) { const k = d / hw, k2 = k * k; return Math.min(h0, lv - depth * (1 - k2 * k2)); }   // a flat bed, a short shore
      const x = (d - hw) / BANK;
      if (x >= 1 || h0 <= lv) return h0;
      return lv + (h0 - lv) * x * (2 - x);
    }
    const cellKey = (x, y, z) => ((Math.floor(x / CELL) + 512) * 1024 + (Math.floor(y / CELL) + 512)) * 1024 + (Math.floor(z / CELL) + 512);
    // a lake's shore wanders by about a fifth of its radius
    const shoreAt = (k, x, y, z) => k.r * (1 + 0.16 * noise(x / 9 + k.seed, y / 9, z / 9) + 0.08 * noise(x / 4, y / 4 + k.seed, z / 4));
    function dig(x, y, z, s, l) {
      const qx = x * R, qy = y * R, qz = z * R;
      let h0 = NaN, h = 0;
      for (const k of wat.lakes) {
        const dx = qx - k.x, dy = qy - k.y, dz = qz - k.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > k.reach2) continue;
        if (h0 !== h0) h = h0 = base(s, l) + o.h;
        const d = Math.sqrt(d2), hw = shoreAt(k, qx, qy, qz);
        h = Math.min(h, bowl(d, hw, k.lv, k.depth, h0));
        if (d - hw < o.wet) { o.wet = d - hw; o.wf = k; o.wl = k.lv; }
      }
      // each stream digs by its nearest stretch alone: the round end of a lower stretch reaches back
      // up the stream, and on a steep run its lower level cut a hole under the water above
      const list = wat.grid.get(cellKey(qx, qy, qz)), best = wat.best;
      if (list) {
        best.fill(-1);
        for (let j = 0; j < list.length; j++) {
          const g = wat.segs[list[j]];
          const ex = g.bx - g.ax, ey = g.by - g.ay, ez = g.bz - g.az;
          let t = ((qx - g.ax) * ex + (qy - g.ay) * ey + (qz - g.az) * ez) / g.len2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const dx = qx - g.ax - ex * t, dy = qy - g.ay - ey * t, dz = qz - g.az - ez * t, d2 = dx * dx + dy * dy + dz * dz;
          const r = 3 * g.river.index;
          if (d2 > g.reach2 || (best[r] >= 0 && d2 >= best[r + 1])) continue;
          best[r] = list[j]; best[r + 1] = d2; best[r + 2] = t;
        }
        for (let r = 0; r < best.length; r += 3) {
          if (best[r] < 0) continue;
          const g = wat.segs[best[r]], t = best[r + 2];
          if (h0 !== h0) h = h0 = base(s, l) + o.h;
          const d = Math.sqrt(best[r + 1]), hw = g.hwA + (g.hwB - g.hwA) * t, lv = g.lvA + (g.lvB - g.lvA) * t;
          h = Math.min(h, bowl(d, hw, lv, g.dA + (g.dB - g.dA) * t, h0));
          if (d - hw < o.wet) { o.wet = d - hw; o.wf = g.river; o.wl = lv; }
        }
      }
      if (h0 === h0) o.h += h - h0;
    }
    // the ground as it is without the water, base included, at a unit direction
    function landAt(v) { const c = coordsOf(v); return base(c.s, c.l) + evalAt(v.x, v.y, v.z, c.s, c.l).h; }
    // the same with the lakes dug, their water FREE under the ground: a stream that reaches a lake
    // down a steep bank comes down the bank, instead of hanging over the lake's cut at its old height
    function landBy(lakes, v) {
      let h = landAt(v);
      const qx = v.x * R, qy = v.y * R, qz = v.z * R;
      for (const k of lakes) {
        const dx = qx - k.x, dy = qy - k.y, dz = qz - k.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 <= k.reach2) h = bowl(Math.sqrt(d2), shoreAt(k, qx, qy, qz), k.lv + FREE, 0, h);
      }
      return h;
    }
    function makeWater(wm) {
      const W = { look: wm.look, lakes: [], rivers: [], segs: [], grid: new Map() };
      const v = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
      const tangents = (n) => { e1.set(0.31, 0.77, 0.56).cross(n).normalize(); e2.crossVectors(n, e1); };
      // lakes: the level is the lowest ground over the water and its banks
      wm.lakes.forEach((k, i) => {
        const c = dirAt(k.s, k.l, new THREE.Vector3());
        const lake = { kind: "lake", index: i, s: k.s, l: k.l, r: k.r, depth: k.depth, look: Object.assign({}, wm.look, k.look || {}),
          dir: c, x: c.x * R, y: c.y * R, z: c.z * R, seed: 31.7 * (i + 1), lv: Infinity };
        lake.outer = k.r * 1.3 + SHEET;                       // the sheet's radius
        lake.reach2 = Math.pow(k.r * 1.3 + BANK, 2);
        tangents(c);
        for (let j = 0; j <= 8; j++) {
          const rr = (k.r * 1.25 + 2) * j / 8, n = j === 0 ? 1 : 24;
          for (let a = 0; a < n; a++) {
            const th = a / n * Math.PI * 2;
            v.copy(c).addScaledVector(e1, Math.cos(th) * rr / R).addScaledVector(e2, Math.sin(th) * rr / R).normalize();
            lake.lv = Math.min(lake.lv, landAt(v) - FREE);
          }
        }
        W.lakes.push(lake);
      });
      // streams: a smooth line through the points, a gentle wander, every 2 units
      wm.rivers.forEach((rv, i) => {
        const curve = new THREE.CatmullRomCurve3(rv.pts.map(([s, l]) => new THREE.Vector3(s, l, 0)), false, "centripetal");
        const lake = W.lakes[rv.lake], len0 = curve.getLength(), n = Math.max(8, Math.round(len0 / 2));
        const P = [];
        for (let j = 0; j <= n; j++) { const p = curve.getPointAt(j / n); P.push(dirAt(p.x, p.y, new THREE.Vector3())); }
        const river = { kind: "river", index: i, look: W.look, depth: rv.depth, lake, from: rv.from === undefined ? null : W.lakes[rv.from],
          pts: [], u: [0], hw: [], lv: [], side: [] };
        // the wander: sideways by up to 3 units on level ground, none at the two ends and none down a
        // slope (there the points follow the gully, and a stream pushed out of it cuts a ravine)
        let u = 0;
        const U = [0], H = P.map(p => landAt(p));
        for (let j = 1; j <= n; j++) { u += P[j].distanceTo(P[j - 1]) * R; U.push(u); }
        const tan = new THREE.Vector3(), side = new THREE.Vector3();
        const sideAt = (j, out) => {
          tan.copy(P[Math.min(n, j + 1)]).sub(P[Math.max(0, j - 1)]);
          return out.crossVectors(P[j], tan).normalize();
        };
        const Q = P.map((p, j) => {
          const a = Math.max(0, j - 2), b = Math.min(n, j + 2), slope = Math.abs(H[b] - H[a]) / Math.max(0.1, U[b] - U[a]);
          const amp = 3 * smooth(0, 18, U[j]) * smooth(0, 18, u - U[j]) * (1 - smooth(0.04, 0.15, slope));
          return p.clone().addScaledVector(sideAt(j, side), amp * noise(U[j] / 23 + 4.3 * i, 1.7, 2.9) / R).normalize();
        });
        let len = 0;
        Q.forEach((q, j) => {
          if (j) len += q.distanceTo(Q[j - 1]) * R;
          river.pts.push(q); river.u[j] = len;
          tan.copy(Q[Math.min(n, j + 1)]).sub(Q[Math.max(0, j - 1)]);
          river.side.push(new THREE.Vector3().crossVectors(q, tan).normalize());   // across the wandering line
        });
        river.len = len;
        // levels: the lowest ground across the bed and the banks (and just above the source)
        let lv = Infinity, enter = n + 1;
        for (let j = 0; j <= n; j++) {
          const hw = rv.w[0] + (rv.w[1] - rv.w[0]) * river.u[j] / len;
          river.hw.push(hw);
          let low = Infinity;
          for (const off of [0, 0.5 * hw, hw, hw + 2]) for (const sg of off ? [-1, 1] : [1]) {
            v.copy(Q[j]).addScaledVector(river.side[j], sg * off / R).normalize();
            low = Math.min(low, landBy(W.lakes, v));
          }
          if (j === 0) {                                       // the ground just above the source
            tan.copy(Q[0]).sub(Q[1]).normalize();
            for (const back of [hw, hw + 2]) { v.copy(Q[0]).addScaledVector(tan, back / R).normalize(); low = Math.min(low, landBy(W.lakes, v)); }
          }
          lv = Math.min(lv, low - FREE);
          if (enter > n && Q[j].distanceTo(lake.dir) * R < lake.r * 0.85) enter = j;
          river.lv.push(lv);
        }
        river.enter = enter;
        if (enter <= n) lake.lv = Math.min(lake.lv, river.lv[enter]);
        W.rivers.push(river);
      });
      // in its lake a stream lies just under the lake's water and no deeper than the lake, and a
      // stream that leaves a lake lies under that lake's water
      for (const river of W.rivers) {
        river.dep = river.pts.map(q => W.lakes.reduce((dp, k) => q.distanceTo(k.dir) * R < k.r * 0.85 ? Math.min(dp, k.depth - 0.03) : dp, river.depth));
        for (let j = river.enter; j < river.pts.length; j++) river.lv[j] = river.lake.lv - 0.03;
        if (river.from) for (let j = 0; j < river.pts.length; j++) river.lv[j] = Math.min(river.lv[j], river.from.lv - 0.03);
      }
      // the stretches, filed in a grid of 16 unit cells
      for (const river of W.rivers) {
        const Q = river.pts;
        for (let j = 0; j < Q.length - 1; j++) {
          const a = Q[j], b = Q[j + 1];
          const g = { river, ax: a.x * R, ay: a.y * R, az: a.z * R, bx: b.x * R, by: b.y * R, bz: b.z * R,
            hwA: river.hw[j], hwB: river.hw[j + 1], lvA: river.lv[j], lvB: river.lv[j + 1], dA: river.dep[j], dB: river.dep[j + 1] };
          g.len2 = Math.max(1e-9, (g.bx - g.ax) ** 2 + (g.by - g.ay) ** 2 + (g.bz - g.az) ** 2);
          const reach = Math.max(g.hwA, g.hwB) + BANK;
          g.reach2 = reach * reach;
          const id = W.segs.push(g) - 1;
          const lo = (p, q) => Math.floor((Math.min(p, q) - reach) / CELL), hi = (p, q) => Math.floor((Math.max(p, q) + reach) / CELL);
          for (let cx = lo(g.ax, g.bx); cx <= hi(g.ax, g.bx); cx++)
            for (let cy = lo(g.ay, g.by); cy <= hi(g.ay, g.by); cy++)
              for (let cz = lo(g.az, g.bz); cz <= hi(g.az, g.bz); cz++) {
                const key = ((cx + 512) * 1024 + (cy + 512)) * 1024 + (cz + 512);
                let list = W.grid.get(key);
                if (!list) W.grid.set(key, list = []);
                list.push(id);
              }
        }
      }
      W.best = new Float64Array(3 * W.rivers.length);        // per stream: its nearest stretch, d², t
      return W;
    }
    const wmap = (typeof FX === "undefined" || FX.water !== false) ? map.water : null;
    if (wmap) wat = makeWater(wmap);

    const _v = new THREE.Vector3();
    function height(s, l) {
      if (beltMask(s, l) <= 0) return 0;
      const d = dirAt(s, l, _v);
      return evalAt(d.x, d.y, d.z, s, l).h;
    }
    function heightDir(v) {
      const c = coordsOf(v);
      return evalAt(v.x, v.y, v.z, c.s, c.l).h;
    }

    const _c = new THREE.Color(), _d = new THREE.Color();
    function tint(v, c) {
      const k = coordsOf(v);
      const e = evalAt(v.x, v.y, v.z, k.s, k.l);
      if (e.mask <= 0) return c;
      const m = e.mask, px = v.x * R, py = v.y * R, pz = v.z * R;
      if (e.plain) {                                           // savanna: golden grass in big patches
        const L = e.plain.L, n = 0.5 + 0.5 * noise(px / 23 + 9, py / 23, pz / 23);
        _c.copy(col(L.plain)).lerp(col(L.plain2), n);
        c.lerp(_c, smooth(0.1, 0.7, e.wp) * m);
      }
      if (e.desert) {
        const L = e.desert.L, w = e.wd;
        c.lerp(col(L.dry), smooth(0.03, 0.32, w) * m);         // dry grass first, then sand
        if (e.desert.look === "mesas") {
          if (e.mesa > 0.02) {                                   // banded cliffs, a dark crust on the tops
            const hh = e.h + 1.2 * noise(px / 9, py / 9, pz / 9);
            const band = L.strata[((Math.floor(hh / 2.6) % L.strata.length) + L.strata.length) % L.strata.length];
            _c.copy(col(band));
            const flatTop = smooth(0.85, 1, e.mesa) * (1 - smooth(1.02, 1.15, e.mesa)) + smooth(1.85, 2, e.mesa);
            _c.lerp(col(L.top), flatTop * 0.7);
          } else _c.copy(col(L.sand)).lerp(col(L.trough), 0.3 + 0.3 * noise(px / 17, py / 17, pz / 17));
        } else {
          const crest = e.desert.look === "dunes" ? e.dune : 0.5 + 0.5 * noise(px / 19, py / 19, pz / 19);
          _c.copy(col(L.sand));
          if (crest > 0.55) _c.lerp(col(L.crest), (crest - 0.55) / 0.45 * 0.8);
          else _c.lerp(col(L.trough), (0.55 - crest) / 0.55 * 0.55);
          if (e.desert.look === "salt") _c.lerp(col(L.trough), 0.35 * smooth(0.25, 0.6, Math.abs(noise(px / 11, py / 11, pz / 11))));
        }
        c.lerp(_c, smooth(0.28, 0.62, w) * m);
      }
      if (e.mountain) {
        const L = e.mountain.L, f = e.fm, n = noise(px / 14, py / 14, pz / 14);
        _c.copy(col(L.grass));
        const rock = smooth(L.rockLine - 0.06, L.rockLine + 0.08, f + 0.08 * n);
        _d.copy(col(L.rock)).lerp(col(L.rock2), 0.5 + 0.5 * noise(px / 8, py / 8, pz / 8));
        _c.lerp(_d, rock);
        const snow = smooth(L.snowLine - 0.04, L.snowLine + 0.05, f + 0.1 * n);
        _c.lerp(col(L.snow), snow);
        c.lerp(_c, smooth(0.02, 0.3, e.wm) * m);
      }
      if (e.wf) {                                              // the water's edge
        const L = e.wf.look, d = e.wet;
        if (L.lush && (e.desert || e.plain)) c.lerp(col(L.lush), 0.75 * smooth(BANK + 10, BANK * 0.5, d) * m);   // green round water in the dry land
        c.lerp(col(L.shore), 0.9 * smooth(BANK * 0.75, 0.6, d) * m);                    // a beach of sand or pebbles
        if (d < 0) c.lerp(col(L.bed), smooth(0, -2, d) * m);                             // the bed under the water
      }
      return c;
    }

    // ground normal at a unit direction: radial where the biome adds nothing, else from the slope
    const _t1 = new THREE.Vector3(), _t2 = new THREE.Vector3(), _q = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
    const E = 2 / R;                               // about half a coarse triangle
    function at(v, du, dv, out) {
      _q.copy(v).addScaledVector(_t1, du).addScaledVector(_t2, dv).normalize();
      return out.copy(_q).multiplyScalar(R + heightDir(_q));
    }
    function normal(v, out) {
      out.copy(v);
      const k = coordsOf(v);
      if (beltMask(k.s, k.l) <= 0) return out;
      const e = evalAt(v.x, v.y, v.z, k.s, k.l);
      if (!e.mountain && !e.desert && e.wet > BANK + 1) return out;
      _t1.set(0.31, 0.77, 0.56).cross(v).normalize(); _t2.crossVectors(v, _t1);
      const p1 = at(v, E, 0, new THREE.Vector3()), p2 = at(v, -E, 0, new THREE.Vector3());
      at(v, 0, E, _a); at(v, 0, -E, _b);
      _a.sub(_b); p1.sub(p2);
      out.crossVectors(p1, _a).normalize();
      if (out.dot(v) < 0) out.negate();
      return out;
    }

    function sample(s, l) {
      const d = dirAt(s, l, new THREE.Vector3());
      const e = evalAt(d.x, d.y, d.z, s, l);
      return { desert: e.desert ? e.wd : 0, mountain: e.mountain ? e.wm : 0, plain: e.plain ? e.wp : 0,
        height: e.h, rockFrac: e.fm, mask: e.mask, desertLook: e.desert ? e.desert.look : null, mountainLook: e.mountain ? e.mountain.look : null,
        wet: e.wet };                                  // how far past the nearest shore (negative in the water, 99 far from any)
    }
    // what the hero's feet hit: sand ("dirt" for the sound and the dust), rock and snow ("rock")
    function surface(s, l) {
      if (beltMask(s, l) <= 0) return null;
      const d = dirAt(s, l, _v);
      const e = evalAt(d.x, d.y, d.z, s, l);
      if (e.mountain && e.fm > e.mountain.L.rockLine - 0.02) return "rock";
      if (e.desert && e.wd * e.mask > 0.4) return e.desert.look === "mesas" && e.mesa > 0.5 ? "rock" : "dirt";
      return null;
    }
    // plants grow on the plains and the grassy foot of a mountain, not on sand, rock or snow
    function allows(s, l, kind) {
      if (beltMask(s, l) <= 0) return true;
      const d = dirAt(s, l, _v);
      const e = evalAt(d.x, d.y, d.z, s, l);
      if (e.wet < 1.5) return false;                           // nothing stands in the water
      if (kind === "rock") return true;
      if (e.desert && e.wd > 0.3) return false;
      if (e.mountain && e.fm > (e.mountain.L.rockLine - 0.06)) return false;
      return true;
    }

    // the water over (s, l): its level and the dug ground under it, or null on dry land
    function waterAt(s, l) {
      if (!wat || beltMask(s, l) <= 0) return null;
      const d = dirAt(s, l, _v);
      const e = evalAt(d.x, d.y, d.z, s, l);
      return e.wet < 0 ? { level: e.wl, ground: base(s, l) + e.h, kind: e.wf.kind, index: e.wf.index } : null;
    }

    // One mesh for all the water of the star, in the planet's own frame (its centre at the origin):
    // a ribbon along each stream, five vertices across, and a round sheet for each lake. Each
    // vertex is coloured by the depth of the water over the dug ground, light at the shore.
    // The ground as the star draws it, along a unit direction: the height over the base sphere where
    // the ray from the centre meets the star's own triangle. Only the triangles near the vertices
    // listed in `ids` (their directions in N) are filed, by 8 unit cells.
    function drawnGround(geo, N, ids) {
      const pos = geo.attributes.position.array, idx = geo.index ? geo.index.array : null;
      const tris = idx ? idx.length / 3 : pos.length / 9, CL = 8;
      const cell = (x, y, z) => ((Math.floor(x * R / CL) + 64) * 128 + (Math.floor(y * R / CL) + 64)) * 128 + (Math.floor(z * R / CL) + 64);
      const near = (k, f) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) f(k + (a * 128 + b) * 128 + c); };
      const wanted = new Set();
      for (const i of ids) near(cell(N[3 * i], N[3 * i + 1], N[3 * i + 2]), k => wanted.add(k));
      const at = (t, c) => 3 * (idx ? idx[3 * t + c] : 3 * t + c);
      const cells = new Map();
      for (let t = 0; t < tris; t++) {                         // a triangle is filed by its first corner
        const a = at(t, 0), x = pos[a], y = pos[a + 1], z = pos[a + 2], f = 1 / Math.sqrt(x * x + y * y + z * z);
        const k = cell(x * f, y * f, z * f);
        if (!wanted.has(k)) continue;
        const list = cells.get(k);
        if (list) list.push(t); else cells.set(k, [t]);
      }
      const A = new THREE.Vector3(), B = new THREE.Vector3(), Cc = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
      const turn = (u, p, q) => u.x * (p.y * q.z - p.z * q.y) + u.y * (p.z * q.x - p.x * q.z) + u.z * (p.x * q.y - p.y * q.x);
      return (u) => {
        let out = null;
        near(cell(u.x, u.y, u.z), k => {
          const list = out === null && cells.get(k);
          if (list) for (const t of list) {
            A.fromArray(pos, at(t, 0)); B.fromArray(pos, at(t, 1)); Cc.fromArray(pos, at(t, 2));
            const s1 = turn(u, A, B), s2 = turn(u, B, Cc), s3 = turn(u, Cc, A);
            if ((s1 < 0 || s2 < 0 || s3 < 0) && (s1 > 0 || s2 > 0 || s3 > 0)) continue;   // u outside the corners
            n.subVectors(B, A).cross(e.subVectors(Cc, A));
            out = n.dot(A) / n.dot(u) - R;
            return;
          }
        });
        return out;
      };
    }

    // ground: the star's own geometry, shaped (its triangles in the planet's frame), so that the
    // sheet's edge goes under the ground as it is drawn
    function buildWater(ground) {
      if (!wat) return null;
      const P = [], N = [], C = [], F = [], I = [], dry = [], hug = [];
      const lakeOver = (x) => wat.lakes.find(k => Math.hypot(x.x * R - k.x, x.y * R - k.y, x.z * R - k.z) < shoreAt(k, x.x * R, x.y * R, x.z * R) + 1);
      const cc = new THREE.Color(), v = new THREE.Vector3(), w = new THREE.Vector3();
      const vert = (dir, lv, look, u, across, flowing, full, past) => {
        const k = coordsOf(dir), g = base(k.s, k.l) + heightDir(dir), depth = lv - g;
        cc.copy(col(look.shallow)).lerp(col(look.deep), smooth(0.05, 0.85 * full, depth));
        if (past) dry.push(P.length / 3, lv, g);
        P.push(dir.x * (R + lv), dir.y * (R + lv), dir.z * (R + lv)); N.push(dir.x, dir.y, dir.z);
        C.push(cc.r, cc.g, cc.b); F.push(u, across, flowing);
        return P.length / 3 - 1;
      };
      const quad = (a, b, c, d) => I.push(a, c, b, b, c, d);
      const ACROSS = [-1, -0.65, -0.4, 0, 0.4, 0.65, 1];
      for (const rv of wat.rivers) {
        const n = rv.pts.length, sections = [];
        // the sheet starts a little above the source, under the rising ground
        const back = new THREE.Vector3().copy(rv.pts[0]).sub(rv.pts[1]).normalize();
        for (const k of [1, 0.66, 0.33]) {
          const reach = (rv.hw[0] + SHEET) * k;
          sections.push({ dir: rv.pts[0].clone().addScaledVector(back, reach / R).normalize(), side: rv.side[0], hw: rv.hw[0], lv: rv.lv[0], u: -reach });
        }
        for (let j = 0; j < n; j++) sections.push({ dir: rv.pts[j], side: rv.side[j], hw: rv.hw[j], lv: rv.lv[j], u: rv.u[j], dep: rv.dep[j] });
        let prev = -1;
        for (const sc of sections) {
          const first = P.length / 3;
          for (const a of ACROSS) {
            const off = a * (sc.hw + SHEET), past = Math.abs(off) > sc.hw || sc.u < 0;
            v.copy(sc.dir).addScaledVector(sc.side, off / R).normalize();
            const i = vert(v, sc.lv, rv.look, sc.u, a, 1, rv.depth, past);
            if (!past) { const k = lakeOver(v); hug.push(i, a === 0 ? 1 : 0, sc.dep, k ? k.lv : NaN); }
          }
          if (prev >= 0) for (let k = 0; k < ACROSS.length - 1; k++) quad(prev + k, prev + k + 1, first + k, first + k + 1);
          prev = first;
        }
      }
      const RINGS = 7, AROUND = 40;
      for (const k of wat.lakes) {
        const c = k.dir, e1 = new THREE.Vector3(0.31, 0.77, 0.56).cross(c).normalize(), e2 = new THREE.Vector3().crossVectors(c, e1);
        const mid = vert(c, k.lv, k.look, 0, 0, 0, k.depth), ring0 = P.length / 3;
        for (let j = 1; j <= RINGS; j++) for (let a = 0; a < AROUND; a++) {
          const th = a / AROUND * Math.PI * 2, rr = k.outer * j / RINGS;
          w.copy(c).addScaledVector(e1, Math.cos(th) * rr / R).addScaledVector(e2, Math.sin(th) * rr / R).normalize();
          vert(w, k.lv, k.look, 0, 0, 0, k.depth, rr > shoreAt(k, w.x * R, w.y * R, w.z * R));
        }
        const at = (j, a) => ring0 + (j - 1) * AROUND + (a % AROUND);
        for (let a = 0; a < AROUND; a++) I.push(mid, at(1, a), at(1, a + 1));
        for (let j = 1; j < RINGS; j++) for (let a = 0; a < AROUND; a++) quad(at(j, a), at(j, a + 1), at(j + 1, a), at(j + 1, a + 1));
      }
      // past the shore a vertex goes a unit under the ground, as drawn or as the height function has
      // it, whichever is lower: where the land falls away beside a stream the sheet bends down under
      // it, and where the coarse mesh cuts the corner at the top of a steep bank (by up to 3 units)
      // the sheet does not stand out over the drawn bank
      const ids = [];
      for (let j = 0; j < dry.length; j += 3) ids.push(dry[j]);
      for (let j = 0; j < hug.length; j += 4) ids.push(hug[j]);
      const drawnAt = ground ? drawnGround(ground, N, ids) : null;
      // a stream's water hugs the bed as drawn: the coarse mesh cannot follow a cascade down a steep
      // face, and there its bed lies up to 2 units under the level or pokes up through the water. So
      // at each vertex the water is 0.1 shallower than the stream's depth over the drawn bed (between
      // vertices the two meshes part by about that much), and in the middle it stays at least 0.15
      // over the bed, so the stream never breaks. In a lake it lies under the lake's water, and rises
      // only where the drawn bank stands over that water (where the lake itself cannot show)
      if (drawnAt) for (let j = 0; j < hug.length; j += 4) {
        const o = 3 * hug[j], gd = drawnAt(v.fromArray(N, o)), mid = hug[j + 1], lake = hug[j + 3];
        if (gd === null) continue;
        const lv = Math.hypot(P[o], P[o + 1], P[o + 2]) - R;
        let h = lv;
        if (lake === lake) { if (mid && gd > lake + 0.05) h = gd + 0.15; }
        else h = mid ? Math.min(Math.max(lv, gd + 0.15), gd + hug[j + 2] - 0.1) : Math.min(lv, gd + hug[j + 2] - 0.1);
        P[o] = N[o] * (R + h); P[o + 1] = N[o + 1] * (R + h); P[o + 2] = N[o + 2] * (R + h);
      }
      for (let j = 0; j < dry.length; j += 3) {
        const o = 3 * dry[j], gd = drawnAt ? drawnAt(v.fromArray(N, o)) : null;
        const h = Math.min(dry[j + 1], (gd === null ? dry[j + 2] : Math.min(dry[j + 2], gd)) - 1);
        P[o] = N[o] * (R + h); P[o + 1] = N[o + 1] * (R + h); P[o + 2] = N[o + 2] * (R + h);
      }
      // every triangle faces out of the star
      const A = new THREE.Vector3(), B2 = new THREE.Vector3(), C2 = new THREE.Vector3();
      for (let t = 0; t < I.length; t += 3) {
        A.fromArray(P, I[t] * 3); B2.fromArray(P, I[t + 1] * 3); C2.fromArray(P, I[t + 2] * 3);
        const nx = B2.sub(A).cross(C2.sub(A));
        if (nx.dot(A) < 0) { const tmp = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = tmp; }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
      geo.setAttribute("aFlow", new THREE.Float32BufferAttribute(F, 3));
      geo.setIndex(I);
      const mesh = new THREE.Mesh(geo, waterMaterial());
      mesh.name = theme + " water";
      mesh.userData.noCast = true;
      const u = mesh.material.userData.uniforms;
      mesh.onBeforeRender = (renderer, scene) => {
        u.uTime.value = performance.now() / 1000;
        if (scene.fog) u.uSky.value.copy(scene.fog.color);
      };
      return mesh;
    }

    const info = wat && {
      lakes: wat.lakes.map(k => ({ s: k.s, l: k.l, r: k.r, level: k.lv, depth: k.depth, outer: k.outer })),
      rivers: wat.rivers.map(rv => ({ lake: rv.lake.index, len: rv.len, depth: rv.depth, enter: rv.enter,
        pts: rv.pts.map((q, j) => { const c = coordsOf(q); return { s: c.s, l: c.l, level: rv.lv[j], hw: rv.hw[j], u: rv.u[j], depth: rv.dep[j] }; }) }))
    };
    return { theme, map, height, heightDir, tint, normal, allows, surface, sample, beltMask, waterAt, buildWater, water: info,
      sheet: SHEET, bank: BANK };
  }

  // The water's look: the colour of each vertex (deep in the middle, light at the shore), bands
  // that run with a stream's current, a slow shimmer on the lakes, and the sky's colour at a low
  // angle (the scene fog's colour, so it follows the time of day).
  function waterMaterial() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.05 });
    const uni = { uTime: { value: 0 }, uSky: { value: new THREE.Color(0xbfe3ff) } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 aFlow;\nvarying vec3 vFlow;\nvarying vec3 vWp;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFlow = aFlow;\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform vec3 uSky;\nvarying vec3 vFlow;\nvarying vec3 vWp;")
        .replace("#include <color_fragment>", [
          "#include <color_fragment>",
          "float run = sin((vFlow.x - uTime * 2.4) * 0.8 + 1.7 * sin(vFlow.x * 0.13 + vFlow.y * 2.1)) * sin(vFlow.y * 3.0 + vFlow.x * 0.31);",
          "float still = sin(dot(vWp, vec3(0.53, 0.31, 0.41)) + uTime * 0.9) * sin(dot(vWp, vec3(-0.29, 0.47, 0.37)) - uTime * 0.7);",
          "diffuseColor.rgb *= 1.0 + 0.14 * mix(still, run, vFlow.z);"].join("\n"))
        .replace("#include <emissivemap_fragment>", [
          "#include <emissivemap_fragment>",
          "float fres = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);",
          "totalEmissiveRadiance += uSky * fres * 0.3;"].join("\n"));
    };
    m.userData.uniforms = uni;
    return m;
  }

  // The ground as the coarse sphere draws it, for land the hero can reach (star 1 lets him walk
  // 100 units off the route, into the dunes and up the foothills). The sphere is about 4 units
  // per triangle, too coarse for a dune or a ridge, so the hero stands on the drawn triangles and
  // not on the exact height. The triangle under (s, l) is found in route coordinates; the height
  // is where the straight line from the star's centre through (s, l) meets that triangle's plane,
  // as a ray cast on the mesh would find it (on a steep foothill a mix of the corner heights
  // misses the plane by 0.16 units).
  // pos: the shaped positions; S, L: each vertex's route coordinates; keep(i): does the triangle
  // whose first corner is vertex i count; dirAt(s, l, out): the unit direction of a spot. Returns
  // (s, l) => height above the base sphere, or null where no kept triangle lies (there the level
  // uses its exact height).
  function meshGround(pos, R, S, L, keep, dirAt) {
    const CELL = 4, cells = new Map(), tris = [];
    const key = (a, b) => (a + 2048) * 4096 + (b + 2048);
    const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), nrm = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      if (!keep(i)) continue;
      const s0 = S[i], s1 = S[i + 1], s2 = S[i + 2], l0 = L[i], l1 = L[i + 1], l2 = L[i + 2];
      if (Math.max(s0, s1, s2) - Math.min(s0, s1, s2) > 50) continue;      // across the seam at s = ±πR
      const n = tris.length;
      v0.fromBufferAttribute(pos, i); v1.fromBufferAttribute(pos, i + 1); v2.fromBufferAttribute(pos, i + 2);
      nrm.subVectors(v1, v0).cross(v2.sub(v0));                            // the plane: nrm . p = nrm . v0
      tris.push(s0, l0, s1, l1, s2, l2, nrm.x, nrm.y, nrm.z, nrm.dot(v0));
      const a0 = Math.floor(Math.min(s0, s1, s2) / CELL), a1 = Math.floor(Math.max(s0, s1, s2) / CELL);
      const b0 = Math.floor(Math.min(l0, l1, l2) / CELL), b1 = Math.floor(Math.max(l0, l1, l2) / CELL);
      for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) {
        const k = key(a, b); let list = cells.get(k);
        if (!list) cells.set(k, list = []);
        list.push(n);
      }
    }
    const T = new Float64Array(tris), dir = new THREE.Vector3();
    const at = (s, l) => {
      const list = cells.get(key(Math.floor(s / CELL), Math.floor(l / CELL)));
      if (!list) return null;
      for (const o of list) {
        const x0 = T[o], y0 = T[o + 1], x1 = T[o + 2], y1 = T[o + 3], x2 = T[o + 4], y2 = T[o + 5];
        const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
        const a = ((y1 - y2) * (s - x2) + (x2 - x1) * (l - y2)) / d;
        const b = ((y2 - y0) * (s - x2) + (x0 - x2) * (l - y2)) / d;
        if (a >= -1e-6 && b >= -1e-6 && a + b <= 1 + 1e-6) {
          dirAt(s, l, dir);
          return T[o + 9] / (T[o + 6] * dir.x + T[o + 7] * dir.y + T[o + 8] * dir.z) - R;
        }
      }
      return null;
    };
    at.triangles = T.length / 10;
    return at;
  }

  return { make, meshGround, MAPS, LOOKS };
})();
