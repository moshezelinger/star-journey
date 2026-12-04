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
      ]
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
      ]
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
      ]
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
    const o = { h: 0, hm: 0, hd: 0, fm: 0, wm: 0, wd: 0, wp: 0, dune: 0, mesa: 0, mask: 0, plain: null, desert: null, mountain: null };
    function evalAt(x, y, z, s, l) {
      o.h = o.hm = o.hd = o.fm = o.wm = o.wd = o.wp = o.dune = o.mesa = 0; o.desert = o.mountain = o.plain = null;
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
      return o;
    }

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
      if (!e.mountain && !e.desert) return out;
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
        height: e.h, rockFrac: e.fm, mask: e.mask, desertLook: e.desert ? e.desert.look : null, mountainLook: e.mountain ? e.mountain.look : null };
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
      if (kind === "rock") return true;
      if (e.desert && e.wd > 0.3) return false;
      if (e.mountain && e.fm > (e.mountain.L.rockLine - 0.06)) return false;
      return true;
    }

    return { theme, map, height, heightDir, tint, normal, allows, surface, sample, beltMask };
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
