"use strict";
// Deserts, mountains and plains on the three green stars, the volcano on the Furnace Moon
// (issue #93, docs/biomes.md). Opens the game twice, with ?fx=-biomes,-volcano and without,
// and compares: the play belt must not change by a hair, the new land must be where the
// plan puts it and must be seen.
//   node tools/biome-check.js
const H = require("./harness");

const LV = ["WindGardens", "BasaltMines", "InkSwamp"], THEMES = ["wind", "mines", "swamp"];

// every instance of every instanced mesh of a star, in world space (they sit in sub-groups)
function instancesOf(group, fn) {
  const M = new THREE.Matrix4(), p = new THREE.Vector3();
  group.updateMatrixWorld(true);
  let k = 0;
  group.traverse(o => {
    if (!o.isInstancedMesh) return;
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); p.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld); fn(o, k, p); }
    k++;
  });
  return k;
}

// terrain inside each green star's play belt, and the star 1 scatter near the route
function sampleRoute([LV, THEMES]) {
  const d = window.__dbg, out = { belt: [], scatter: [], meshes: 0, near: 0 };
  LV.forEach((name, i) => {
    const L = d[name].debug, b = Biomes.MAPS[THEMES[i]].belt, vals = [];
    for (let s = b.s0; s <= b.s1; s += 1.7) for (let l = -b.l; l <= b.l; l += 0.9) vals.push(L.terrainH(s, l));
    out.belt.push(vals);
  });
  // every instanced decoration of Wind Gardens that stands inside the play belt
  const W = d.WindGardens.debug, g = d.planets[0].group, b = Biomes.MAPS.wind.belt, lists = [];
  out.meshes = instancesOf(g, (m, k, p) => {
    const c = W.coordsOf(p);
    if (c.s < b.s0 || c.s > b.s1 || Math.abs(c.l) > b.l) return;
    (lists[k] = lists[k] || []).push([c.s.toFixed(3), c.l.toFixed(3), p.distanceTo(d.planets[0].center).toFixed(3)].join(","));
    out.near++;
  });
  for (let k = 0; k < out.meshes; k++) out.scatter.push(k + ":" + (lists[k] || []).sort().join(";"));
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
      out.push({ star: i + 1, look: dl ? (dl < 0 ? "left" : "right") : "ahead", calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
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
    const d = window.__dbg, W = d.WindGardens.debug, bio = W.biome(), g = d.planets[0].group;
    let plants = 0, out = 0, bad = [];
    instancesOf(g, (m, k, p) => {
      if (m.geometry.type === "DodecahedronGeometry" || m.geometry.type === "BoxGeometry") return;   // stones and path blocks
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
    const find = (s0, s1, l0, l1, lo, hi) => {
      for (let s = s0; s <= s1; s += 2) for (let l = l0; l <= l1; l += 3) {
        let a = Infinity, b = -Infinity;
        for (let k = 0; k <= 20; k++) { const h = W.terrainH(s + k, l); a = Math.min(a, h); b = Math.max(b, h); }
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
    const out = { built: true, lava: !!lava, smoke: !!smoke, summit };
    out.landing = view(0, 0, 1, 0);
    out.slope = view(10, -12, 1, 0);
    out.fight1Side = view(70, 0, 0, -1);
    out.fight2Side = view(103, 0, 0, -1, true);
    out.fight2Ahead = view(88, 0, 1, 0, true);
    out.fight2Back = view(103, 0, -1, 0, true);
    return out;
  });
  c.ok("Furnace Moon: the volcano is built (rock, lava, smoke) and stands over 40 units", r.built && r.lava && r.smoke && r.summit > 40, r);
  c.ok("Furnace Moon: the volcano is in view, over the horizon, from the landing and from the slope",
    r.built && r.landing.inFrame && r.landing.clear && r.slope.inFrame && r.slope.clear, r.built && { landing: r.landing, slope: r.slope });
  c.ok("Furnace Moon: the volcano is in view beside the hero in the first and the second fight",
    r.built && r.fight1Side.inFrame && r.fight1Side.clear && r.fight2Side.inFrame && r.fight2Side.clear, r.built && { fight1: r.fight1Side, fight2: r.fight2Side });
  c.ok("Furnace Moon: the volcano never covers the black hole of the battle sky (ahead, aside, behind)",
    r.built && r.fight2Ahead.overHole === 0 && r.fight2Side.overHole === 0 && r.fight2Back.overHole === 0,
    r.built && { ahead: r.fight2Ahead, aside: r.fight2Side.overHole, back: r.fight2Back });

  // 8. budget: no draw call added on the green stars, at most three on the Furnace Moon, and no view over the ceiling
  const rows = Bcounts.map((b, k) => ({ star: b.star, look: b.look, calls: [Acounts[k].calls, b.calls], tris: [Acounts[k].tris, b.tris] }));
  c.ok("draw calls from the landings: none added on stars 1 to 3, at most 3 on star 4",
    rows.every(x => x.calls[1] <= x.calls[0] + (x.star === 4 ? 3 : 0)), rows.map(x => `${x.star} ${x.look}: ${x.calls[0]} -> ${x.calls[1]}`).join(", "));
  c.ok("no landing view over 350 draw calls or 350k triangles (unless it already was)",
    rows.every(x => (x.calls[1] <= 350 || x.calls[0] > 350) && (x.tris[1] <= 350000 || x.tris[0] > 350000)),
    rows.map(x => `${x.star} ${x.look}: ${x.tris[0]} -> ${x.tris[1]}`).join(", "));

  c.ok("no page errors", h.errors.length === 0 && Aerrors.length === 0, h.errors.concat(Aerrors));
  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})();
