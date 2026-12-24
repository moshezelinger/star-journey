"use strict";
// Deserts, mountains and plains on the three green stars, their streams and lakes, the volcano
// on the Furnace Moon (issue #93, docs/biomes.md). Opens the game with ?fx=-biomes,-volcano, then
// as it is, then with ?fx=-water, and compares: the play belt must not change by a hair, the new
// land and water must be where the plan puts them and must be seen.
//   node tools/biome-check.js
const H = require("./harness");

const LV = ["WindGardens", "BasaltMines", "InkSwamp"], THEMES = ["wind", "mines", "swamp"];

// everything that stands on a star, in world space: fn(kind, position, plant). The trees, plants and
// rocks of js/flora.js (kept by area, js/cells.js), and every instance of every instanced mesh
function instancesOf(planet, fn) {
  const group = planet.group, M = new THREE.Matrix4(), p = new THREE.Vector3();
  group.updateMatrixWorld(true);
  if (planet.cells) planet.cells.things((name, at) => fn(name, p.copy(at).add(planet.center), !/^(rock|columns|spikes)|cactus|drybush/.test(name)));
  let k = 0;
  group.traverse(o => {
    if (!o.isInstancedMesh) return;
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); p.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld);
      fn("mesh " + k, p, o.geometry.type !== "DodecahedronGeometry" && o.geometry.type !== "BoxGeometry"); }   // stones and path blocks
    k++;
  });
}

// terrain inside each green star's play belt, and the star 1 scatter near the route
function sampleRoute([LV, THEMES]) {
  const d = window.__dbg, out = { belt: [], scatter: [], meshes: 0, near: 0 };
  LV.forEach((name, i) => {
    const L = d[name].debug, b = Biomes.MAPS[THEMES[i]].belt, vals = [];
    for (let s = b.s0; s <= b.s1; s += 1.7) for (let l = -b.l; l <= b.l; l += 0.9) vals.push(L.terrainH(s, l));
    out.belt.push(vals);
  });
  // everything that stands inside the play belt of Wind Gardens, by kind
  const W = d.WindGardens.debug, b = Biomes.MAPS.wind.belt, lists = {};
  instancesOf(d.planets[0], (kind, p) => {
    const c = W.coordsOf(p);
    if (c.s < b.s0 || c.s > b.s1 || Math.abs(c.l) > b.l) return;
    if (p.distanceTo(d.planets[0].center) > d.planets[0].radius + 14) return;      // the rungs on the windmill's turning blade
    (lists[kind] = lists[kind] || []).push([c.s.toFixed(3), c.l.toFixed(3), p.distanceTo(d.planets[0].center).toFixed(3)].join(","));
    out.near++;
  });
  const kinds = Object.keys(lists).sort(); out.meshes = kinds.length;
  for (const k of kinds) out.scatter.push(k + ":" + lists[k].sort().join(";"));
  return out;
}

// draw calls and triangles from the landing of each star, looking ahead, left and right
function landingCounts() {
  const d = window.__dbg, out = [];
  ["WindGardens", "BasaltMines", "InkSwamp", "FurnaceMoon"].forEach((name, i) => {
    window.goToStar(i); d.step(60);
    const L = d[name].debug;
    for (const [ds, dl] of [[1, 0], [0, -1], [0, 1]]) {
      d.place(0, 0, Math.max(0, L.terrainH(0, 0)) + 0.2);
      d.DayCycle.setMoment("noon");                      // the same light (and no night extras) in both runs
      const p0 = L.worldPos(0, 0, 0), dir = L.worldPos(ds, dl, 0).sub(p0).normalize();
      for (let k = 0; k < 30; k++) { camDir.copy(dir); d.step(1); }
      d.DayCycle.setMoment("noon");
      updatePlanetDetail(); renderer.render(scene, camera);
      const row = { star: i + 1, look: dl ? (dl < 0 ? "left" : "right") : "ahead", calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
      // without the areas of ground and plants: how many of them show depends on the shape of the horizon
      const areas = d.planets[i].cells.root; areas.visible = false; renderer.render(scene, camera); areas.visible = true;
      row.rest = renderer.info.render.calls;
      out.push(row);
    }
  });
  return out;
}

(async () => {
  const c = H.checker("biomes");

  // ---------- A: the old look ----------
  const inject = (page) => page.evaluate(src => { window.instancesOf = eval("(" + src + ")"); }, instancesOf.toString());
  const off = await H.open({ query: "?fx=-biomes,-volcano" });
  await inject(off.page);
  const A = await off.page.evaluate(sampleRoute, [LV, THEMES]);
  const Acounts = await off.page.evaluate(landingCounts);
  const Aerrors = off.errors.slice();
  const Avolcano = await off.page.evaluate(() => { window.goToStar(3); window.__dbg.step(30); let v = 0; window.__dbg.planets[3].group.traverse(o => { if (/volcano/.test(o.name)) v++; }); return { v, bio: !!window.__dbg.WindGardens.biome() }; });
  await off.close();
  c.ok("?fx=-biomes,-volcano: no biome world and no volcano", Avolcano.v === 0 && !Avolcano.bio, Avolcano);

  // ---------- B: with the biomes and the volcano ----------
  const h = await H.open();
  await inject(h.page);
  const ev = (fn, arg) => h.page.evaluate(fn, arg);
  const B = await ev(sampleRoute, [LV, THEMES]);
  const Bcounts = await ev(landingCounts);              // first, in the same state as run A (the fights below change it)

  // 1. the play belt does not change by a hair (terrain, physics, camera all read terrainH)
  LV.forEach((name, i) => {
    let worst = 0, n = A.belt[i].length;
    for (let k = 0; k < n; k++) worst = Math.max(worst, Math.abs(A.belt[i][k] - B.belt[i][k]));
    c.ok(`${name}: terrainH inside the play belt is identical with and without the biomes (${n} points)`, worst === 0 && n === B.belt[i].length, { worst });
  });
  const sameScatter = A.meshes > 4 && A.near > 1000 && A.scatter.length === B.scatter.length && A.scatter.every((x, k) => x === B.scatter[k]);
  c.ok("Wind Gardens: every tree, flower, tuft and stone in the play belt stands where it stood", sameScatter,
    { meshes: [A.meshes, B.meshes], inBelt: [A.near, B.near], differs: A.scatter.map((x, k) => x === B.scatter[k] ? null : k).filter(k => k !== null) });

  // 2. the layout: what each star has, and where
  let r = await ev(([LV, THEMES]) => {
    const d = window.__dbg, out = {};
    LV.forEach((name, i) => {
      const L = d[name].debug, bio = L.biome(), R = d.planets[i].radius, cnt = { desert: 0, mountain: 0, plain: 0, none: 0 }, M = 3000;
      for (let k = 0; k < M; k++) {             // even points over the sphere (Fibonacci)
        const z = 1 - 2 * (k + 0.5) / M, rr = Math.sqrt(1 - z * z), a = k * 2.399963;
        const v = new THREE.Vector3(rr * Math.cos(a), z, rr * Math.sin(a));
        const cc = L.coordsOf(v.multiplyScalar(R).add(d.planets[i].center)), m = bio.sample(cc.s, cc.l);
        cnt[m.mountain > 0.5 ? "mountain" : m.desert > 0.5 ? "desert" : m.plain > 0.5 ? "plain" : "none"]++;
      }
      for (const k in cnt) cnt[k] = Math.round(cnt[k] / M * 100);
      const at = (s, l) => { const m = bio.sample(s, l); return m.mountain > 0.5 ? m.mountainLook : m.desert > 0.5 ? m.desertLook : m.plain > 0.5 ? "savanna" : "none"; };
      out[THEMES[i]] = { cnt, at: {
        right: at(-20, 125), left: at(0, i === 0 ? -70 : -125), behind: at(-120, 0), beyondGate: at(260, 10) } };
    });
    return out;
  }, [LV, THEMES]);
  for (const t of THEMES) {
    const k = r[t].cnt;
    c.ok(`${t}: desert, mountains and open plain all cover a real share of the star`, k.desert >= 10 && k.mountain >= 10 && (k.none + k.plain) >= 30, k);
  }
  c.ok("Wind Gardens: snowy mountains on the right, dunes on the left, green plain behind",
    r.wind.at.right === "alpine" && r.wind.at.left === "dunes" && r.wind.at.behind === "none", r.wind.at);
  c.ok("Basalt Mines: mesas behind the landing, basalt peaks on the left, savanna on the right",
    r.mines.at.behind === "mesas" && r.mines.at.left === "basalt" && r.mines.at.right === "savanna", r.mines.at);
  c.ok("Ink Swamp: salt flats on the left, a misty ridge on the right and beyond the gate, swamp plain behind",
    r.swamp.at.left === "salt" && r.swamp.at.right === "misty" && r.swamp.at.beyondGate === "misty" && r.swamp.at.behind === "none", r.swamp.at);

  // 3. seen from the landing: something new on the side looked at (a straight line from the
  // camera to the spot clears the star's ground sphere)
  r = await ev(([LV, THEMES]) => {
    const d = window.__dbg, out = {};
    const seen = (i, L, bio, side, want) => {
      const R = d.planets[i].radius, ctr = d.planets[i].center;
      const cam = L.worldPos(0, -side[0] * 8.5, 3.4 + Math.max(0, L.terrainH(0, 0))).sub(ctr);   // behind the hero, looking along side
      const look = (s, l) => L.worldPos(s, l, 0).sub(ctr).normalize();
      let best = null;
      for (let s = -160; s <= 200; s += 3) for (let l = -160; l <= 160; l += 3) {
        const m = bio.sample(s, l), k = m.mask;     // what the biome really paints: its weight times the belt mask
        const kind = m.mountain * k > 0.5 && m.height > 2 ? "mountain" : m.desert * k > 0.5 ? "desert" : m.plain * k > 0.5 ? "plain" : null;
        if (kind !== want) continue;
        const p = look(s, l).multiplyScalar(R + Math.max(L.terrainH(s, l), 0) + 0.05);
        const to = p.clone().sub(cam), dist = to.length(); to.divideScalar(dist);
        const ahead = to.x * 0 + to.dot(look(side[1], side[0]).sub(look(0, 0)).normalize());
        if (ahead < Math.cos(0.8)) continue;                                // within the view (about 46 degrees aside)
        const t = Math.max(0, Math.min(dist, -cam.dot(to)));               // the closest approach to the centre
        if (cam.clone().addScaledVector(to, t).length() < R - 0.02) continue;   // the star is in the way
        if (!best || dist < best.dist) best = { s, l, dist: +dist.toFixed(1), h: +m.height.toFixed(1) };
      }
      return best;
    };
    const W = d.WindGardens.debug, M = d.BasaltMines.debug, S = d.InkSwamp.debug;
    out.windLeft = seen(0, W, W.biome(), [-1, 0], "desert");
    out.windRight = seen(0, W, W.biome(), [1, 0], "mountain");
    out.minesBack = seen(1, M, M.biome(), [0, -1], "desert");
    out.minesLeft = seen(1, M, M.biome(), [-1, 0], "mountain");
    out.swampRight = seen(2, S, S.biome(), [1, 0], "mountain");
    return out;
  }, [LV, THEMES]);
  c.ok("Wind Gardens: from the landing, the dunes show on the left and the mountains on the right", !!r.windLeft && !!r.windRight, r);
  c.ok("Basalt Mines: from the landing, the mesas show behind and the basalt peaks on the left", !!r.minesBack && !!r.minesLeft, r);
  c.ok("Ink Swamp: from the landing, the misty ridge shows on the right", !!r.swampRight, r);

  // 4. star 1: the rings of the trench and the canyon stay rings (only the bridge crosses the canyon)
  r = await ev(() => {
    const W = window.__dbg.WindGardens.debug, bio = W.biome();
    let worst = 0;
    for (let s = 47; s <= 135; s += 1) for (let l = -340; l <= 340; l += 2) worst = Math.max(worst, Math.abs(bio.height(s, l)));
    let shallowest = -99;
    for (let l = -100; l <= 100; l += 0.5) shallowest = Math.max(shallowest, W.terrainH(100, l));
    return { worst, shallowest };
  });
  c.ok("Wind Gardens: no new height in the trench and canyon rings, the canyon stays deep all the way across", r.worst === 0 && r.shallowest < -20, r);

  // 5. star 1: no plants on sand, rock or snow
  r = await ev(() => {
    const d = window.__dbg, W = d.WindGardens.debug, bio = W.biome();
    let plants = 0, out = 0, bad = [];
    instancesOf(d.planets[0], (kind, p, plant) => {
      if (!plant) return;
      const c = W.coordsOf(p); plants++;
      if (bio.beltMask(c.s, c.l) > 0) out++;
      if (!bio.allows(c.s, c.l, "plant")) bad.push([+c.s.toFixed(1), +c.l.toFixed(1)]);
    });
    return { plants, outsideBelt: out, bad: bad.length, first: bad.slice(0, 4) };
  });
  c.ok("Wind Gardens: no tree, flower or tuft on sand, rock or snow", r.bad === 0 && r.plants > 1000 && r.outsideBelt > 500, r);

  // 6. star 1: the hero walks on the dunes and up a foothill. The physics must stand him on the
  // ground as drawn (terrainH against a ray cast on the planet mesh, within 0.05 units), and his feet
  // must neither sink below it nor float above the game's own grounding margin (0.12, index.html).
  r = await ev(() => {
    const d = window.__dbg, W = d.WindGardens.debug, p = d.planets[0];
    window.goToStar(0); d.step(30); d.setInvuln(99);
    const body = p.group.children[0], ray = new THREE.Raycaster(), up = new THREE.Vector3();
    const drawn = (pos) => {                       // radius of the drawn ground under a world position
      up.copy(pos).sub(p.center).normalize();
      ray.set(p.center.clone().addScaledVector(up, p.radius + 80), up.clone().negate());
      const hit = ray.intersectObject(body)[0];
      return hit ? hit.point.distanceTo(p.center) : null;
    };
    // a start from which the ground along +s rises and falls by lo..hi within 20 units
    const bio = W.biome(), dry = (s, l) => bio.sample(s, l).wet > 8;          // away from streams and lakes
    const find = (s0, s1, l0, l1, lo, hi) => {
      for (let s = s0; s <= s1; s += 2) for (let l = l0; l <= l1; l += 3) {
        let a = Infinity, b = -Infinity, ok = true;
        for (let k = 0; k <= 20; k++) { const h = W.terrainH(s + k, l); a = Math.min(a, h); b = Math.max(b, h); ok = ok && dry(s + k, l); }
        if (!ok) continue;
        if (b - a >= lo && b - a <= hi) return [s, l];
      }
      return null;
    };
    const walk = (s, l) => {
      d.place(s, l, W.terrainH(s, l) + 0.3); d.step(20);
      let physics = 0, sink = 0, float = 0, n = 0, lo = Infinity, hi = -Infinity;
      d.keys.KeyW = true;
      for (let i = 0; i < 150; i++) {
        d.step(1);
        const g = drawn(d.P.pos);
        if (g === null) continue;
        const c = W.coordsOf(d.P.pos), feet = d.P.pos.distanceTo(p.center);
        physics = Math.max(physics, Math.abs(p.radius + W.terrainH(c.s, c.l) - g));
        sink = Math.max(sink, g - feet);
        if (d.P.grounded) { float = Math.max(float, feet - g); n++; }
        lo = Math.min(lo, g); hi = Math.max(hi, g);
      }
      d.keys.KeyW = false;
      const c = W.coordsOf(d.P.pos);
      return { from: [s, l], to: [+c.s.toFixed(1), +c.l.toFixed(1)], grounded: n, physics: +physics.toFixed(3),
        sink: +sink.toFixed(3), float: +float.toFixed(3), rise: +(hi - lo).toFixed(2) };
    };
    const dunesAt = find(-30, 40, -95, -40, 1.2, 3.5), footAt = find(-220, 30, 80, 97, 3, 9);
    return { dunes: dunesAt && walk(dunesAt[0], dunesAt[1]), foothill: footAt && walk(footAt[0], footAt[1]) };
  });
  const walked = (w, rise) => !!w && w.grounded > 40 && w.physics < 0.05 && w.sink < 0.05 && w.float < 0.13 && w.rise > rise;
  c.ok("Wind Gardens: over the dunes the hero stands on the ground as drawn, without sinking or floating", walked(r.dunes, 0.8), r.dunes);
  c.ok("Wind Gardens: up a foothill the hero stands on the ground as drawn, without sinking or floating", walked(r.foothill, 2), r.foothill);

  // 7. the volcano: built, seen from the landing and the slope, beside the fights, clear of the black hole
  r = await ev(() => {
    const d = window.__dbg, F = d.FurnaceMoon.debug, p = d.planets[3];
    window.goToStar(3); d.step(60);
    let rock = null, lava = null, smoke = null, cones = 0;
    p.group.traverse(o => { if (o.name === "Furnace Moon volcano") rock = o; if (o.name === "Furnace Moon volcano lava") lava = o; if (o.name === "Furnace Moon volcano smoke") smoke = o; });
    if (!rock) return { built: false };
    rock.geometry.computeBoundingBox();
    const pos = rock.geometry.attributes.position, top = new THREE.Vector3(), v = new THREE.Vector3();
    let best = -1;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); const r = v.length(); if (r > best) { best = r; top.copy(v); } }
    top.add(p.center);
    const R = p.radius, summit = +(best - R).toFixed(1);
    // from a spot, looking along a direction: is the summit in the frame and over the horizon?
    const view = (s, l, ds, dl, fight) => {
      if (fight) { F.skipToBowser(); d.setInvuln(99); }
      d.place(s, l, Math.max(0, F.terrainH(s, l)) + 0.2);
      const p0 = F.worldPos(s, l, 0), dir = F.worldPos(s + ds, l + dl, 0).sub(p0).normalize();
      for (let k = 0; k < (fight ? 150 : 40); k++) { camDir.copy(dir); d.step(1); }
      camDir.copy(dir); d.step(1);
      camera.updateMatrixWorld(); const ndc = top.clone().project(camera);
      const cam = camera.position.clone().sub(p.center), to = top.clone().sub(p.center).sub(cam), dist = to.length(); to.divideScalar(dist);
      const t = Math.max(0, Math.min(dist, -cam.dot(to))), clear = cam.clone().addScaledVector(to, t).length() > R + 1;
      // the black hole of the battle sky sits at (0.32, 0.64) on screen: no volcano vertex there
      let overHole = 0;
      if (fight) for (let i = 0; i < pos.count; i += 7) {
        v.fromBufferAttribute(pos, i).add(p.center).project(camera);
        if (v.z < 1 && Math.abs(v.x - 0.32) < 0.2 && Math.abs(v.y - 0.64) < 0.24) overHole++;
      }
      return { inFrame: Math.abs(ndc.x) < 1 && Math.abs(ndc.y) < 1 && ndc.z < 1, clear, ndc: [+ndc.x.toFixed(2), +ndc.y.toFixed(2)], overHole };
    };
    // the second, taller volcano (6.12.2026) and the eruptions of both
    let east = null, burst = null;
    p.group.traverse(o => { if (o.name === "Furnace Moon east volcano") east = o; if (o.name === "Furnace Moon volcano eruptions") burst = o; });
    let eastTop = -1;
    if (east) { const ep = east.geometry.attributes.position; for (let i = 0; i < ep.count; i++) eastTop = Math.max(eastTop, v.fromBufferAttribute(ep, i).length()); }
    const ages = [0, 1].map(i => F.eruptAge(i, 0));
    const out = { built: true, lava: !!lava, smoke: !!smoke, summit, eastSummit: +(eastTop - R).toFixed(1), eruptions: burst ? burst.geometry.instanceCount : 0, ages };
    out.landing = view(0, 0, 1, 0);
    out.slope = view(10, -12, 1, 0);
    out.fight1Side = view(70, 0, 0, -1);
    out.fight2Side = view(103, 0, 0, -1, true);
    out.fight2Ahead = view(88, 0, 1, 0, true);
    out.fight2Back = view(103, 0, -1, 0, true);
    return out;
  });
  c.ok("Furnace Moon: the volcano is built (rock, lava, smoke) and stands over 40 units", r.built && r.lava && r.smoke && r.summit > 40, r);
  c.ok("Furnace Moon: a second volcano, taller than the first, and both erupt (flash and bombs, on their own clocks)",
    r.built && r.eastSummit > r.summit + 5 && r.eruptions === 114 && r.ages[0] !== r.ages[1], r.built && { east: r.eastSummit, first: r.summit, eruptions: r.eruptions, ages: r.ages });
  c.ok("Furnace Moon: the volcano is in view, over the horizon, from the landing and from the slope",
    r.built && r.landing.inFrame && r.landing.clear && r.slope.inFrame && r.slope.clear, r.built && { landing: r.landing, slope: r.slope });
  c.ok("Furnace Moon: the volcano is in view beside the hero in the first and the second fight",
    r.built && r.fight1Side.inFrame && r.fight1Side.clear && r.fight2Side.inFrame && r.fight2Side.clear, r.built && { fight1: r.fight1Side, fight2: r.fight2Side });
  c.ok("Furnace Moon: the volcano never covers the black hole of the battle sky (ahead, aside, behind)",
    r.built && r.fight2Ahead.overHole === 0 && r.fight2Side.overHole === 0 && r.fight2Back.overHole === 0,
    r.built && { ahead: r.fight2Ahead, aside: r.fight2Side.overHole, back: r.fight2Back });

  // 8. budget: at most one draw call added on a green star (its water), at most three on the Furnace
  // Moon, and no view over the ceiling
  const rows = Bcounts.map((b, k) => ({ star: b.star, look: b.look, calls: [Acounts[k].calls, b.calls], rest: [Acounts[k].rest, b.rest], tris: [Acounts[k].tris, b.tris] }));
  c.ok("draw calls from the landings: at most 1 added on stars 1 to 3 (the water), at most 3 on star 4",
    rows.every(x => x.rest[1] <= x.rest[0] + (x.star === 4 ? 3 : 1)), rows.map(x => `${x.star} ${x.look}: ${x.rest[0]} -> ${x.rest[1]}`).join(", "));
  c.ok("and with the areas of ground and plants that a hill or a peak shows over the horizon, at most 300 (the budget is 350)",
    rows.every(x => x.calls[1] <= 300), rows.map(x => `${x.star} ${x.look}: ${x.calls[0]} -> ${x.calls[1]}`).join(", "));
  c.ok("no landing view over 350 draw calls or 350k triangles (unless it already was)",
    rows.every(x => (x.calls[1] <= 350 || x.calls[0] > 350) && (x.tris[1] <= 350000 || x.tris[0] > 350000)),
    rows.map(x => `${x.star} ${x.look}: ${x.tris[0]} -> ${x.tris[1]}`).join(", "));

  // 9. streams and lakes (the second step of issue #93)
  r = await ev(([LV]) => {
    const d = window.__dbg, out = [];
    LV.forEach((name, i) => {
      window.goToStar(i); d.step(20);
      const L = d[name].debug, bio = L.biome(), p = d.planets[i], W = bio && bio.water, R = p.radius;
      if (!W || !p.water) { out.push(null); return; }
      const body = p.group.children[0], ray = new THREE.Raycaster(), v = new THREE.Vector3();
      const unit = (s, l) => L.worldPos(s, l, 0).sub(p.center).normalize();
      const coords = (u) => L.coordsOf(p.center.clone().addScaledVector(u, R));
      const drawnAt = (u, o) => {                  // the drawn ground (or the water: o) over the base sphere at a unit direction
        ray.set(p.center.clone().addScaledVector(u, R + 80), u.clone().negate());
        const hit = ray.intersectObject(o || body)[0];
        return hit ? hit.point.distanceTo(p.center) - R : null;
      };
      // looking down at a point: is the water's surface what shows, and how deep is it over the drawn ground
      const look = (u) => { const g = drawnAt(u), w = drawnAt(u, p.water); return g === null ? null : { g, w, shows: w !== null && w > g + 0.02 }; };
      // a. each stream: its level never rises, it ends in its lake, and all along it the drawn
      // ground lies under the water (no bead, no break)
      // deepest: over the hero's reach on star 1 (|l| up to 100, the world edge); hang: the most the
      // water stands over the drawn ground beyond its own depth (water hanging over a hole)
      let deepest = 0, hang = -Infinity, hangAt = null;
      const deep = (x, q, allow) => {
        if (!x || x.w === null) return;
        if (Math.abs(q.l) < 104) deepest = Math.max(deepest, x.w - x.g);
        if (x.w - x.g - allow > hang) { hang = x.w - x.g - allow; hangAt = [+q.s.toFixed(1), +q.l.toFixed(1)]; }
      };
      const streams = W.rivers.map(rv => {
        let rise = 0, n = 0, dryAt = [], thin = Infinity;
        rv.pts.forEach((q, j) => {
          if (j) rise = Math.max(rise, q.level - rv.pts[j - 1].level);
          const x = look(unit(q.s, q.l));
          if (!x) return;
          // in a lake the water is the lake's, as deep as the lake
          n++; deep(x, q, W.lakes.reduce((a, k) => unit(k.s, k.l).distanceTo(unit(q.s, q.l)) * R < k.r * 1.25 ? Math.max(a, k.depth) : a, q.depth));
          if (x.w !== null) thin = Math.min(thin, x.w - x.g);
          if (!x.shows) dryAt.push([+q.s.toFixed(1), +q.l.toFixed(1), x.w === null ? null : +(x.w - x.g).toFixed(2)]);
        });
        return { len: Math.round(rv.len), drop: +(rv.pts[0].level - rv.pts[rv.pts.length - 1].level).toFixed(1), rise: +rise.toFixed(4),
          inLake: rv.enter < rv.pts.length, n, dry: dryAt.length, first: dryAt.slice(0, 3), thinnest: +thin.toFixed(2) };
      });
      // b. each lake: the drawn ground lies under the water over its middle (out to 0.6 of its radius)
      const lakes = W.lakes.map(k => {
        const c = unit(k.s, k.l), e1 = new THREE.Vector3(0.31, 0.77, 0.56).cross(c).normalize(), e2 = new THREE.Vector3().crossVectors(c, e1);
        let n = 0, dry = 0;
        for (const f of [0, 0.3, 0.6]) for (let a = 0; a < (f ? 12 : 1); a++) {
          v.copy(c).addScaledVector(e1, Math.cos(a * 0.5236) * k.r * f / R).addScaledVector(e2, Math.sin(a * 0.5236) * k.r * f / R).normalize();
          const x = look(v); if (!x) continue;
          n++; if (!x.shows) dry++;
          deep(x, { s: k.s, l: k.l }, k.depth);
        }
        return { r: k.r, level: +k.level.toFixed(2), n, dry };
      });
      // c. no sheet in the air: every vertex of the water that stands over the drawn ground is over water
      const pos = p.water.geometry.attributes.position;
      let above = 0, stray = 0, firstStray = null;
      for (let j = 0; j < pos.count; j++) {
        v.fromBufferAttribute(pos, j);
        const h = v.length() - R; v.normalize();
        const g = drawnAt(v); if (g === null) continue;
        if (h > g + 0.02) {
          above++;
          const cc = coords(v), wet = bio.sample(cc.s, cc.l).wet;
          if (wet > 1) { stray++; if (!firstStray) firstStray = { s: +cc.s.toFixed(1), l: +cc.l.toFixed(1), over: +(h - g).toFixed(2), wet: +wet.toFixed(2) }; }
        }
      }
      // d. nothing stands in the water: every instanced plant, tuft and stone of the star
      let inst = 0, wetInst = 0, firstWet = null;
      instancesOf(p, (kind, pt) => {
        if (/lily/.test(kind)) return;
        const cc = L.coordsOf(pt); inst++;
        if (bio.sample(cc.s, cc.l).wet < 1) { wetInst++; if (!firstWet) firstWet = [+cc.s.toFixed(1), +cc.l.toFixed(1), kind]; }
      });
      // e. from space (as tools/biome-frames.js looks: landing, left, right, back at 2.7 radii) a
      // stream and a lake are seen: a ray from the camera reaches their water first
      const up0 = unit(0, 0), ahead = unit(R * Math.PI / 2, 0), right = unit(0, R * Math.PI / 2 * 0.999);
      const cams = [up0.clone().multiplyScalar(0.8).addScaledVector(ahead, 0.6), right.clone().multiplyScalar(-0.85).addScaledVector(up0, 0.5),
        right.clone().multiplyScalar(0.85).addScaledVector(up0, 0.5), up0.clone().multiplyScalar(-0.8).addScaledVector(ahead, -0.6)].map(x => x.normalize());
      const seenFrom = (target, level) => {
        const t = p.center.clone().addScaledVector(target, R + level);
        return cams.some(cd => {
          const eye = p.center.clone().addScaledVector(cd, R * 2.7), dir = t.clone().sub(eye), dist = dir.length();
          ray.set(eye, dir.normalize()); ray.far = dist + 1;
          const hit = ray.intersectObjects([body, p.water])[0];
          ray.far = Infinity;
          return !!hit && hit.object === p.water && hit.point.distanceTo(t) < 2;
        });
      };
      const seenLakes = W.lakes.filter(k => seenFrom(unit(k.s, k.l), k.level)).length;
      const seenStreams = W.rivers.filter(rv => [0.3, 0.5, 0.7].some(f => { const q = rv.pts[Math.floor(f * rv.enter)]; return seenFrom(unit(q.s, q.l), q.level); })).length;
      out.push({ name, streams, lakes, sheet: { verts: pos.count, above, stray, firstStray }, inst, wetInst, firstWet, seenLakes, seenStreams,
        tris: p.water.geometry.index.count / 3, deepest: +deepest.toFixed(3), hang: +hang.toFixed(3), hangAt });
    });
    return out;
  }, [LV]);
  r.forEach((x, i) => {
    if (!x) { c.ok(`${LV[i]}: streams and lakes are built`, false, x); return; }
    c.ok(`${x.name}: at least two streams and two lakes`, x.streams.length >= 2 && x.lakes.length >= 2, { streams: x.streams.length, lakes: x.lakes.length, tris: x.tris });
    c.ok(`${x.name}: every stream runs downhill all the way (its level never rises) and ends in its lake`,
      x.streams.every(s => s.rise <= 1e-9 && s.inLake && s.drop >= 0), x.streams.map(s => `${s.len} long, drop ${s.drop}, rise ${s.rise}, in lake ${s.inLake}`).join("; "));
    c.ok(`${x.name}: looking down, water shows along every stream, the drawn ground stays under it`, x.streams.every(s => s.dry === 0 && s.n > 10),
      x.streams.map(s => `${s.n} points, ${s.dry} covered${s.dry ? " " + JSON.stringify(s.first) : ""} (thinnest ${s.thinnest})`).join("; "));
    c.ok(`${x.name}: water shows over the middle of every lake`, x.lakes.every(k => k.dry === 0 && k.n >= 25), x.lakes.map(k => `r ${k.r}: ${k.dry}/${k.n} covered`).join("; "));
    c.ok(`${x.name}: no sheet of water in the air (every vertex over the drawn ground is over water)`, x.sheet.stray === 0 && x.sheet.above > 100, x.sheet);
    c.ok(`${x.name}: no water hangs over a hole (over the drawn ground it is at most its own depth, + 0.2)`, x.hang <= 0.2, { hang: x.hang, at: x.hangAt });
    c.ok(`${x.name}: no plant, tuft or stone stands in the water`, x.wetInst === 0 && x.inst > 100, { instances: x.inst, wet: x.wetInst, first: x.firstWet });
    c.ok(`${x.name}: from space a stream and a lake are seen`, x.seenLakes >= 1 && x.seenStreams >= 1, { lakes: `${x.seenLakes}/${x.lakes.length}`, streams: `${x.seenStreams}/${x.streams.length}` });
    // (+ 0.02: the planet's flat triangles sag under the true sphere by up to 2 cm, index.html)
    if (i === 0) c.ok(`${x.name}: within the hero's reach (|l| up to 100) no water is deeper than 0.5 over the drawn ground`, x.deepest <= 0.52, { deepest: x.deepest });
  });

  // 10. star 1: from the route the stream down the foothills is seen (s 36 looking right, as in the
  // frames: from there a line of sight to the stream meets its water first, not a tree, the ground or
  // grass), and the hero wades into its lake and across the stream: he stands on the drawn bed, the
  // water no deeper than 0.5 at his feet
  r = await ev(() => {
    const d = window.__dbg, W = d.WindGardens.debug, p = d.planets[0], bio = W.biome(), R = p.radius;
    window.goToStar(0); d.step(30); d.setInvuln(99);
    const body = p.group.children[0], ray = new THREE.Raycaster(), up = new THREE.Vector3();
    const drawn = (pos, o) => {
      up.copy(pos).sub(p.center).normalize();
      ray.set(p.center.clone().addScaledVector(up, R + 80), up.clone().negate());
      const hit = ray.intersectObject(o || body)[0];
      return hit ? hit.point.distanceTo(p.center) : null;
    };
    const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const rv = bio.water.rivers[0], lake = bio.water.lakes[rv.lake];
    d.place(36, 0, W.terrainH(36, 0) + 0.2);
    // no story scene or cue card over the view (as tools/biome-frames.js)
    for (let k = 0; k < 40 && (d.story.playing || Drama.locked); k++) { d.step(20); if (d.story.playing) d.skipStory(); Drama.dismiss(); }
    d.place(36, 0, W.terrainH(36, 0) + 0.2); d.DayCycle.setMoment("noon");
    const dir = W.worldPos(36, 1, 0).sub(W.worldPos(36, 0, 0)).normalize();
    for (let k = 0; k < 45; k++) { camDir.copy(dir); d.step(1); }
    updatePlanetDetail(); camera.updateMatrixWorld();         // the star's detail (its water among it) shown, as in play
    // every vertex of the water in the frame: does a line of sight reach it (the star's faint glow
    // shell is see-through, and hidden things are not seen)?
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const pos = p.water.geometry.attributes.position, vv = new THREE.Vector3();
    let seen = 0, tried = 0;
    for (let j = 0; j < pos.count; j++) {
      vv.fromBufferAttribute(pos, j).add(p.center);
      if (!frustum.containsPoint(vv)) continue;
      const v = vv.clone().sub(camera.position), dist = v.length();
      ray.set(camera.position, v.normalize()); ray.far = dist + 0.5;
      const hit = ray.intersectObject(p.group, true).find(x => x.object !== p.glow && shown(x.object));
      ray.far = Infinity; tried++;
      if (hit && hit.object === p.water) seen++;
    }
    // walk from (s, l) toward (s2, l2) for a number of frames, and measure
    const wade = (s, l, s2, l2, frames) => {
      d.place(s, l, W.terrainH(s, l) + 0.3); d.step(20);
      const to = W.worldPos(s2, l2, 0);
      let physics = 0, wet = 0, deepest = 0, sink = 0, n = 0;
      d.keys.KeyW = true;
      for (let i = 0; i < frames; i++) {
        camDir.copy(to).sub(d.P.pos).projectOnPlane(d.P.up).normalize(); d.step(1);
        const g = drawn(d.P.pos); if (g === null) continue;
        const c = W.coordsOf(d.P.pos), feet = d.P.pos.distanceTo(p.center);
        physics = Math.max(physics, Math.abs(R + W.terrainH(c.s, c.l) - g));
        sink = Math.max(sink, g - feet);
        const w = drawn(d.P.pos, p.water);                // the water's surface over his feet
        if (w !== null && w > feet + 0.02 && d.P.grounded) { wet++; deepest = Math.max(deepest, w - feet); }
        n++;
      }
      d.keys.KeyW = false;
      return { steps: n, inWater: wet, physics: +physics.toFixed(3), sink: +sink.toFixed(3), deepest: +deepest.toFixed(3) };
    };
    const lakeWade = wade(lake.s, lake.l - lake.r - 6, lake.s, lake.l + lake.r + 6, 160);
    // across the stream where it runs out over the foot of the foothills (the first point below the
    // cascade that falls 0.1 to 0.4 per unit), from 11 units on one side to 11 on the other. In the
    // cascade itself (60 degrees and more) the sheet leans, and straight up from the feet the water
    // reads deeper than it is across (docs/biomes.md)
    const fall = (j) => (rv.pts[j - 1].level - rv.pts[j + 1].level) / (rv.pts[j + 1].u - rv.pts[j - 1].u);
    let m = 1;
    while (m < rv.enter - 2 && !(fall(m) > 0.1 && fall(m) < 0.4 && rv.pts[m].u > rv.len * 0.4)) m++;
    const a = rv.pts[m - 1], b = rv.pts[m + 1], q = rv.pts[m];
    let ts = b.s - a.s, tl = b.l - a.l; const tn = Math.hypot(ts, tl); ts /= tn; tl /= tn;
    const off = q.hw + 7;
    const streamWade = wade(q.s - tl * off, q.l + ts * off, q.s + tl * off, q.l - ts * off, 140);
    streamWade.at = [+q.s.toFixed(1), +q.l.toFixed(1), +q.level.toFixed(1)]; streamWade.fall = +fall(m).toFixed(2);
    return { seen, tried, lakeWade, streamWade };
  });
  c.ok("Wind Gardens: from the route (s 36, looking right) the stream down the foothills is seen", r.seen >= 8, { seen: r.seen, inFrame: r.tried });
  for (const [what, x] of [["the lake at the foot of the foothills", r.lakeWade], ["the stream where it runs out over the foot of the foothills", r.streamWade]])
    c.ok(`Wind Gardens: the hero wades into ${what} on the drawn bed, the water at most 0.5 deep at his feet`,
      x.inWater > 15 && x.physics < 0.05 && x.sink < 0.05 && x.deepest <= 0.52 && x.deepest > 0.2, x);

  // ---------- C: ?fx=-water: the land exactly as it was without the water ----------
  // each point with how far it lies past the reach of the nearest water (its banks, plus one
  // triangle of the coarse mesh, which on star 1 the hero stands on where the ground was dug)
  const grid = ([LV]) => LV.map((name, i) => {
    const d = window.__dbg, L = d[name].debug, bio = L.biome(), p = d.planets[i], R = p.radius, out = [], M = 2500;
    const unit = (s, l) => L.worldPos(s, l, 0).sub(p.center).normalize(), feats = [];
    if (bio.water) {
      for (const k of bio.water.lakes) feats.push([unit(k.s, k.l), k.r * 1.3 + bio.bank + 5]);
      for (const rv of bio.water.rivers) for (const q of rv.pts) feats.push([unit(q.s, q.l), q.hw + bio.bank + 6]);
    }
    const past = (u) => feats.reduce((m, [f, reach]) => Math.min(m, f.distanceTo(u) * R - reach), 99);
    for (let k = 0; k < M; k++) {
      const z = 1 - 2 * (k + 0.5) / M, rr = Math.sqrt(1 - z * z), a = k * 2.399963, u = new THREE.Vector3(rr * Math.cos(a), z, rr * Math.sin(a));
      const c = L.coordsOf(p.center.clone().addScaledVector(u, R));
      out.push([L.terrainH(c.s, c.l), past(u)]);
    }
    if (bio.water) for (const rv of bio.water.rivers) for (const q of rv.pts) out.push([L.terrainH(q.s, q.l), -1]);
    return { pts: out, water: !!p.water };
  });
  const Bgrid = await ev(grid, [LV]);
  const wo = await H.open({ query: "?fx=-water" });
  const Cgrid = await wo.page.evaluate(grid, [LV]);
  const Cerrors = wo.errors.slice();
  await wo.close();
  LV.forEach((name, i) => {
    let far = 0, same = 0, raised = 0, n = Math.min(Bgrid[i].pts.length, Cgrid[i].pts.length);
    for (let k = 0; k < Cgrid[i].pts.length && k < 2500; k++) {
      const [hb, past] = Bgrid[i].pts[k], hc = Cgrid[i].pts[k][0];
      if (past > 0) { far++; if (hb === hc) same++; }
    }
    for (let k = 0; k < n; k++) if (Bgrid[i].pts[k][0] > Cgrid[i].pts[k][0] + 1e-9) raised++;
    c.ok(`${name}: ?fx=-water gives the land as it was: identical away from the water, never higher by it`,
      !Cgrid[i].water && Bgrid[i].water && far > 1500 && same === far && raised === 0, { far, same, raised, points: n });
  });

  c.ok("no page errors", h.errors.length === 0 && Aerrors.length === 0 && Cerrors.length === 0, h.errors.concat(Aerrors, Cerrors));
  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})();
