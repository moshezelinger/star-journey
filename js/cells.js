"use strict";

/* ============================================================
   Cells (issues #173 and #175): a star cut into areas, so only what stands in front of the
   camera is drawn.

   One InstancedMesh for all the trees of a star is one draw call, but it is always drawn whole,
   also behind the camera and on the far side of the star. Here every star is cut into small
   triangles (the faces of an icosahedron, each cut again), and each area holds its own plants,
   rocks and piece of ground. Each frame update() keeps in the scene only the areas that stand
   above the horizon and near enough, three.js drops the ones outside the picture, and what is
   saved pays for detailed trees close by.

   All that grows in an area is written into one mesh, whatever its kinds: one for close by (the
   detailed trees, bushes and rocks), one for the small plants, and a light one for further off.
   An area costs one or two draw calls, however many kinds it has. A mesh is written when the
   hero comes near (about a millisecond) and thrown away when he is far again.

     const F = Cells.field(group, R, { top(dir), edge, near })  one per star, made in buildPlanet
     F.mat = material                                    the material of all that grows (js/flora.js)
     const L = F.layer({ near, far, name, small, noCast, nearDist, maxDist })   one kind of thing
     L.add(matrix, color)                                put one on the star (planet frame)
     F.wild(fn)                                          fn(cell, put): fills an area far
                                                         from the route the first time it is seen
     F.ground(mesh)                                      cuts a mesh of ground into areas
     F.sky(mesh, detail)                                 a light globe for while the star is far off in the sky
     F.space(geometry, list)                             what stands for the plants seen from space
     F.update(cameraPosition, near)                      each frame
     F.things(fn)                                        for the checks: fn(name, position, matrix)

   Cells.groundOf(geometry, R, detail) answers how high the ground is as it is drawn, at any
   direction on the star: the hero stands on it wherever he walks (issue #175).
   ============================================================ */
const Cells = (() => {
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // The 20 faces as PolyhedronGeometry (r128) cuts them: corners a, b, c, and the rows of the
  // inverse matrix, which turn a direction into its shares of a, b and c.
  const FACES = (() => {
    const p = new THREE.IcosahedronGeometry(1, 0).attributes.position, out = [];
    for (let f = 0; f < 20; f++) {
      const at = k => new V3().fromBufferAttribute(p, 3 * f + k).normalize();
      const b = at(0), c = at(1), a = at(2);                      // one undivided face is written b, c, a
      const m = new THREE.Matrix3().set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z).invert().elements;
      out.push({ a, b, c, m });
    }
    return out;
  })();
  // face, and the shares of b and c, of a unit direction
  const _loc = { f: 0, b: 0, c: 0 };
  function locate(x, y, z) {
    let best = -Infinity;
    for (let n = 0; n < 20; n++) {
      const f = (_loc.f + n) % 20, m = FACES[f].m;
      const a = m[0] * x + m[3] * y + m[6] * z, b = m[1] * x + m[4] * y + m[7] * z, c = m[2] * x + m[5] * y + m[8] * z;
      const low = Math.min(a, b, c);
      if (low >= 0) { const k = 1 / (a + b + c); _loc.f = f; _loc.b = b * k; _loc.c = c * k; return _loc; }
      if (low > best) { best = low; _loc.bf = f; _loc.bb = b; _loc.bc = c; _loc.ba = a; }
    }
    const a = Math.max(0, _loc.ba), b = Math.max(0, _loc.bb), c = Math.max(0, _loc.bc), k = 1 / (a + b + c);   // on an edge, to the last bit
    _loc.f = _loc.bf; _loc.b = b * k; _loc.c = c * k;
    return _loc;
  }
  // the triangle a direction falls in when each face is cut into n rows, numbered as three.js writes them
  function triangleAt(x, y, z, n) {
    const p = locate(x, y, z);
    const row = clamp(Math.floor(p.c * n), 0, n - 1), along = p.b * n;
    const k = clamp(Math.floor(along), 0, n - row - 1);
    let j = 2 * k + (p.c * n - row + along - k > 1 ? 1 : 0);
    j = Math.min(j, 2 * (n - row) - 2);
    return p.f * n * n + 2 * n * row - row * row + j;
  }

  // ---- the ground as it is drawn ----
  // geometry: an IcosahedronGeometry(R, detail) whose vertices were moved in or out along their own
  // direction. The height over the base sphere where the ray from the centre meets its triangle:
  // found by arithmetic, with no table to build and none to search.
  function groundOf(geometry, R, detail) {
    const pos = geometry.attributes.position.array, n = detail + 1;
    return (u) => {
      const o = triangleAt(u.x, u.y, u.z, n) * 9;
      const ax = pos[o], ay = pos[o + 1], az = pos[o + 2];
      const bx = pos[o + 3] - ax, by = pos[o + 4] - ay, bz = pos[o + 5] - az, cx = pos[o + 6] - ax, cy = pos[o + 7] - ay, cz = pos[o + 8] - az;
      const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx;
      return (nx * ax + ny * ay + nz * az) / (nx * u.x + ny * u.y + nz * u.z) - R;
    };
  }

  // The same globe with far fewer triangles, for a star that hangs far off in the sky: corners about
  // `edge` units apart, each at the height, colour and normal of the ground there.
  function lightGlobe(geometry, R, detail, edge) {
    const n = detail + 1, k = Math.max(6, Math.round(R * 1.107 / edge));
    if (k * 2 > n) return null;                                   // it is light already
    const out = new THREE.IcosahedronGeometry(R, k - 1), pos = out.attributes.position, height = groundOf(geometry, R, detail), u = new V3(), v = new V3();
    const rest = ["color", "normal"].filter(a => geometry.attributes[a] && geometry.attributes[a].count === geometry.attributes.position.count);
    const took = rest.map(() => new Float32Array(pos.count * 3)), from = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      u.fromBufferAttribute(pos, i).normalize();
      const t = 3 * triangleAt(u.x, u.y, u.z, n);
      let best = t, dot = -Infinity;
      for (let j = t; j < t + 3; j++) { const d = v.fromBufferAttribute(from, j).normalize().dot(u); if (d > dot) { dot = d; best = j; } }
      rest.forEach((a, q) => { const s = geometry.attributes[a]; took[q][3 * i] = s.getX(best); took[q][3 * i + 1] = s.getY(best); took[q][3 * i + 2] = s.getZ(best); });
      u.multiplyScalar(R + height(u));
      pos.setXYZ(i, u.x, u.y, u.z);
    }
    rest.forEach((a, q) => out.setAttribute(a, new THREE.BufferAttribute(took[q], 3)));
    out.deleteAttribute("uv");
    out.computeBoundingSphere();
    return out;
  }

  // ---- the areas ----
  // centre direction and angular reach of each triangle, in the same numbering
  function areas(n) {
    const out = [], v = new V3();
    for (const f of FACES) {
      const at = (row, k) => new V3().addScaledVector(f.a, (n - row - k) / n).addScaledVector(f.b, k / n).addScaledVector(f.c, row / n).normalize();
      for (let row = 0; row < n; row++) for (let j = 0; j < 2 * (n - row) - 1; j++) {
        const k = j >> 1;
        const T = j % 2 ? [at(row, k + 1), at(row + 1, k + 1), at(row + 1, k)] : [at(row, k), at(row, k + 1), at(row + 1, k)];
        const dir = v.copy(T[0]).add(T[1]).add(T[2]).normalize().clone();
        out.push({ dir, corners: T, reach: Math.max(...T.map(t => t.angleTo(dir))) });
      }
    }
    return out;
  }

  const EDGE = 38, GROUND_EDGE = 110;         // the side of an area of plants and of an area of ground, in units
  const HIGH = 95;                            // above this height the star is seen from space
  const AWAY = 2.8, LIGHT_EDGE = 8;          // this many radii off, a star in the sky is drawn as a light globe
  const TALL = 12;                            // room over the ground for the tallest thing in an area
  // from the camera to the edge of an area: detailed trees, small plants, anything at all; where the
  // detailed meshes are thrown away; for how many frames out of sight the light ones are
  // kept; and how near an area may stand between the camera and the hero (js/flora.js, lookThrough)
  const NEAR = 26, SMALL = 46, SEEN = 230, DROP = 75, KEEP = 1200, OPENS = 16;

  const fields = [];
  function field(group, R, opts) {
    opts = opts || {};
    const top = opts.top || (() => 0);
    const near = opts.near || NEAR, n = Math.max(2, Math.round(R * 1.107 / (opts.edge || EDGE))), gn = Math.max(2, Math.round(R * 1.107 / GROUND_EDGE));
    const root = new THREE.Group(), far = new THREE.Group();
    root.name = "cells"; far.name = "from space";
    group.add(root); group.add(far);
    root.matrixAutoUpdate = far.matrixAutoUpdate = false;
    const highest = a => Math.max(top(a.dir), ...a.corners.map(top)) + TALL;

    // plants: the things of each area, and up to three meshes written from them
    const cells = areas(n).map((a, id) => Object.assign(a, { id, items: [], grown: false, on: false, idle: 0, high: null, sets: {} }));
    const layers = [];
    let wild = null;

    // near, far: geometries for close by and further off (far may be missing); nearDist: where one
    // gives way to the other; maxDist: where the thing stops being drawn; small: a plant that casts
    // no shadow and is drawn only close by
    function layer(o) {
      const L = Object.assign({ far: null, name: "", small: false, noCast: false }, o);
      L.near = pack(L.near); L.far = L.far && pack(L.far);
      L.count = 0;
      L.add = (matrix, color) => {
        const e = matrix.elements, len = Math.hypot(e[12], e[13], e[14]);
        put(cells[triangleAt(e[12] / len, e[13] / len, e[14] / len, n)], L, matrix, color);
      };
      layers.push(L);
      return L;
    }
    function put(cell, L, matrix, color) { cell.items.push({ L, m: matrix.clone(), c: color ? color.clone() : null }); L.count++; }
    function grow(cell) {
      if (cell.grown) return;
      cell.grown = true;
      if (wild) wild(cell, (L, matrix, color) => put(cell, L, matrix, color));
      cell.q = new THREE.Quaternion().setFromUnitVectors(UP, cell.dir);
      cell.at = cell.dir.clone().multiplyScalar(R);
      cell.has = { near: cell.items.some(i => !i.L.small), small: cell.items.some(i => i.L.small), far: cell.items.some(i => i.L.far) };
    }
    function write(cell, set) {
      const list = cell.items.filter(i => set === "far" ? i.L.far : i.L.small === (set === "small"));
      const m = new THREE.Mesh(merge(list, set, cell.at, cell.q), F.mat);
      m.position.copy(cell.at); m.quaternion.copy(cell.q); m.updateMatrix(); m.matrixAutoUpdate = false;
      m.name = "growing " + set; m.userData.growing = true;
      m.receiveShadow = FX.shadows; m.castShadow = FX.shadows && set !== "small"; if (set === "small") m.userData.noCast = true;
      if (set === "small") m.userData.full = m.geometry.attributes.position.count;
      return m;
    }
    function drop(cell, set) { const m = cell.sets[set]; if (m) { root.remove(m); m.geometry.dispose(); cell.sets[set] = null; } }

    // trunks and big rocks the hero cannot walk through: { d, cos } by area, also in the areas next
    // to it that a wide one reaches
    function trunk(dir, r, height) {
      const t = { d: dir.clone(), cos: Math.cos(r / R), r, top: height };
      const e1 = new V3(0.31, 0.77, 0.56).cross(dir).normalize(), e2 = new V3().crossVectors(dir, e1), v = new V3(), hit = new Set();
      for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        v.copy(dir).addScaledVector(e1, a * r / R).addScaledVector(e2, b * r / R).normalize();
        hit.add(cells[triangleAt(v.x, v.y, v.z, n)]);
      }
      for (const c of hit) (c.trunks = c.trunks || []).push(t);
    }
    // the trunk that stands at a direction, or null. h: his height over the base sphere
    function trunkAt(u, h) {
      const c = cells[triangleAt(u.x, u.y, u.z, n)];
      grow(c);                                                  // what grows there is decided when it is first asked for
      if (c.trunks) for (const t of c.trunks) if (h < t.top && u.x * t.d.x + u.y * t.d.y + u.z * t.d.z > t.cos) return t;
      return null;
    }

    // ground: pieces of a big mesh that share its vertices, each with its own list of triangles
    const plots = areas(gn).map(a => Object.assign(a, { list: [], on: false, high: null }));
    const wholes = [];
    // The ground is the dearest thing on the screen, so it is drawn after what stands on it, and the sphere
    // after the finer ground of the route: what is hidden is never lit. (three.js sorts by material first.)
    function ground(mesh, last) {
      const geo = mesh.geometry, pos = geo.attributes.position, idx = geo.index ? geo.index.array : null;
      const tris = (idx ? idx.length : pos.count) / 3, lists = new Map(), m = new V3(), p = new V3();
      for (let t = 0; t < tris; t++) {
        m.set(0, 0, 0);
        for (let k = 0; k < 3; k++) m.add(p.fromBufferAttribute(pos, idx ? idx[3 * t + k] : 3 * t + k));
        m.normalize();
        const a = triangleAt(m.x, m.y, m.z, gn);
        let list = lists.get(a);
        if (!list) lists.set(a, list = []);
        for (let k = 0; k < 3; k++) list.push(idx ? idx[3 * t + k] : 3 * t + k);
      }
      for (const [a, list] of lists) {
        const g = new THREE.BufferGeometry();
        for (const name in geo.attributes) g.setAttribute(name, geo.attributes[name]);
        g.setIndex(new THREE.BufferAttribute(pos.count > 65535 ? new Uint32Array(list) : new Uint16Array(list), 1));
        const box = new THREE.Box3();
        for (const i of list) box.expandByPoint(p.fromBufferAttribute(pos, i));
        g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        const piece = new THREE.Mesh(g, mesh.material);
        piece.name = (mesh.name || "ground") + " piece"; piece.renderOrder = mesh.renderOrder || (mesh.material.transparent ? 0 : last ? 2 : 1);
        piece.receiveShadow = FX.shadows && !mesh.userData.noReceive; piece.castShadow = false; piece.userData.noCast = true;
        piece.userData.piece = true;
        piece.matrixAutoUpdate = false;
        plots[a].list.push(piece);
      }
      wholes.push(mesh);
      return mesh;
    }
    // the light globe that stands for the ground while the star is far off in the sky
    let globe = null, body = null;
    function sky(mesh, detail) {
      const geo = lightGlobe(mesh.geometry, R, detail, LIGHT_EDGE);
      if (!geo) return;
      body = mesh; globe = new THREE.Mesh(geo, mesh.material);
      globe.name = "light globe"; globe.visible = false; globe.userData.noCast = true; globe.receiveShadow = false; globe.matrixAutoUpdate = false;
      group.add(globe);
    }

    function space(geo, list) {
      const L = { near: pack(geo) }, m = new THREE.Mesh(merge(list.map(i => ({ L, m: i.matrix, c: i.color })), "near", new V3(), new THREE.Quaternion()), F.mat);
      m.name = "plants from space"; m.userData.noCast = true; m.receiveShadow = false; m.matrixAutoUpdate = false;
      far.add(m);
      return m;
    }

    const cam = new V3();
    let high = null;
    // is an area above the horizon, and how far is its near edge
    function look(a, d, reachOfSight) {
      if (a.high === null) a.high = highest(a);
      const cos = clamp((a.dir.x * cam.x + a.dir.y * cam.y + a.dir.z * cam.z) / d, -1, 1);
      if (Math.acos(cos) - a.reach > reachOfSight + Math.acos(clamp(low / (R + a.high), -1, 1))) return -1;
      const r = R + Math.max(0, a.high - TALL) * 0.5;
      return Math.max(0, Math.sqrt(d * d + r * r - 2 * d * r * cos) - a.reach * R);
    }
    const low = R * 0.985;                      // a hollow in the ground does not hide what is behind it
    function update(position, isNear) {
      cam.copy(position).sub(group.position);
      const d = Math.max(R + 0.1, cam.length()), up = !isNear || d - R > HIGH;
      if (up !== high) {
        high = up; root.visible = !up; far.visible = up;
        for (const w of wholes) w.visible = up;
      }
      if (globe) { const small = up && d > R * AWAY; if (globe.visible !== small) globe.visible = small; if (body.visible !== (up && !small)) body.visible = up && !small; }
      if (up) return;
      const sight = Math.acos(clamp(low / d, -1, 1));
      let written = 0;
      for (const c of cells) {
        const away = look(c, d, sight), on = away >= 0 && away < SEEN;
        if (!on) {
          if (c.on) { c.on = false; for (const k in c.sets) if (c.sets[k]) root.remove(c.sets[k]); }
          if (c.sets.near || c.sets.small) { if (away < 0 || away > DROP) { drop(c, "near"); drop(c, "small"); } }
          if (c.sets.far && ++c.idle > KEEP) drop(c, "far");
          continue;
        }
        c.on = true; c.idle = 0;
        if (!c.grown) { if (written > 2 && away > 40) continue; grow(c); written++; }
        // the detailed mesh a little sooner than it is needed, and one or two a frame, so nothing stops for it
        const want = { near: c.has.near && (away < near * F.reach || (!c.has.far && away < SEEN)), small: c.has.small && away < SMALL * F.reach, far: false };
        if (want.near && !c.sets.near && written > 1 && away > 8) want.near = false;
        want.far = c.has.far && !want.near;
        for (const k in want) {
          let m = c.sets[k];
          if (want[k]) {
            if (!m) { if (k === "small" && written > 1 && away > 8) continue; m = c.sets[k] = write(c, k); written++; }
            if (!m.parent) root.add(m);
            const kinds = F.mat.userData;
            m.material = (k === "near" && away < OPENS ? kinds.open : away < OPENS ? kinds.lightOpen : kinds.light) || F.mat;
            if (k === "small") m.geometry.setDrawRange(0, F.density < 1 ? Math.floor(m.userData.full * F.density / 3) * 3 : Infinity);
          } else if (m && m.parent) root.remove(m);
          if (!want[k] && k !== "far" && m && away > DROP) drop(c, k);
        }
      }
      for (const a of plots) {
        if (!a.list.length) continue;
        const on = look(a, d, sight) >= 0;
        if (on !== a.on) { a.on = on; for (const m of a.list) if (on) root.add(m); else root.remove(m); }
      }
    }
    // for the checks: everything that stands on the star, with the areas far away grown too
    function things(fn) {
      const p = new V3();
      for (const c of cells) { grow(c); for (const i of c.items) fn(i.L.name, p.setFromMatrixPosition(i.m), i.m, c); }
    }
    const F = { layer, ground, sky, space, update, things, trunk, trunkAt, wild: fn => { wild = fn; }, cells, layers, root, far, R, n, mat: null,
      density: 1,                              // of the small plants (a landing scene shows fewer of them)
      reach: QUALITY.grass < 0.8 ? 0.75 : 1,   // a weaker device draws them less far
      cellAt: d => cells[triangleAt(d.x, d.y, d.z, n)], area: 4 * Math.PI * R * R / cells.length };
    fields.push(F);
    return F;
  }
  const UP = new V3(0, 1, 0);

  // ---- one mesh out of many things ----
  // A vertex is 24 bytes: position (3 floats), normal, tint (colour and light of its own) and fx
  // (sway and the phase of the wind), a byte for each number.
  const GLOW = 1.6, SWAY = 1.2;               // the largest glow and sway a byte holds; js/flora.js reads them too
  function pack(g) {                          // the arrays of a geometry, read once
    if (!g.userData.pack) {
      const a = g.attributes;
      g.userData.pack = { count: a.position.count, pos: a.position.array, nrm: a.normal.array, col: a.color.array, fx: a.fx ? a.fx.array : new Float32Array(a.position.count * 2) };
    }
    return g.userData.pack;
  }
  function merge(list, set, origin, turn) {
    let count = 0;
    for (const i of list) count += (set === "far" ? i.L.far : i.L.near).count;
    const pos = new Float32Array(count * 3), nrm = new Int8Array(count * 4), tint = new Uint8Array(count * 4), fx = new Uint8Array(count * 4);
    const back = new THREE.Matrix4().compose(origin, turn, new V3(1, 1, 1)).invert(), M = new THREE.Matrix4();
    let o = 0, far = 0;
    // near the camera's side first: the small plants are cut from the end when a scene wants fewer
    for (const i of list) {
      const g = set === "far" ? i.L.far : i.L.near, e = M.multiplyMatrices(back, i.m).elements, c = i.c;
      const sx = 1 / Math.hypot(e[0], e[1], e[2]) ** 2, sy = 1 / Math.hypot(e[4], e[5], e[6]) ** 2, sz = 1 / Math.hypot(e[8], e[9], e[10]) ** 2, scale = Math.sqrt(1 / sx);
      const cr = c ? c.r : 1, cg = c ? c.g : 1, cb = c ? c.b : 1, phase = Math.floor(Math.abs(Math.sin(e[12] * 12.9 + e[14] * 78.2) * 43758.5) % 1 * 255);
      const P = g.pos, N = g.nrm, K = g.col, X = g.fx;
      for (let v = 0, a = 0, b = 0; v < g.count; v++, a += 3, b += 2, o++) {
        const x = P[a], y = P[a + 1], z = P[a + 2], p = o * 3, q = o * 4;
        const px = e[0] * x + e[4] * y + e[8] * z + e[12], py = e[1] * x + e[5] * y + e[9] * z + e[13], pz = e[2] * x + e[6] * y + e[10] * z + e[14];
        pos[p] = px; pos[p + 1] = py; pos[p + 2] = pz;
        const r = px * px + py * py + pz * pz; if (r > far) far = r;
        const nx = N[a] * sx, ny = N[a + 1] * sy, nz = N[a + 2] * sz;                    // a squashed thing turns its normals the other way
        const ax = e[0] * nx + e[4] * ny + e[8] * nz, ay = e[1] * nx + e[5] * ny + e[9] * nz, az = e[2] * nx + e[6] * ny + e[10] * nz, len = 127 / (Math.sqrt(ax * ax + ay * ay + az * az) || 1);
        nrm[q] = ax * len; nrm[q + 1] = ay * len; nrm[q + 2] = az * len;
        tint[q] = Math.min(255, K[a] * cr * 255); tint[q + 1] = Math.min(255, K[a + 1] * cg * 255); tint[q + 2] = Math.min(255, K[a + 2] * cb * 255);
        tint[q + 3] = Math.min(255, X[b + 1] / GLOW * 255);
        fx[q] = Math.min(255, X[b] * scale / SWAY * 255); fx[q + 1] = phase;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nrm, 4, true));
    g.setAttribute("tint", new THREE.BufferAttribute(tint, 4, true));
    g.setAttribute("fx", new THREE.BufferAttribute(fx, 4, true));
    g.computeBoundingSphere();
    return g;
  }

  return { field, groundOf, triangleAt, merge, pack, fields, GLOW, SWAY };
})();
