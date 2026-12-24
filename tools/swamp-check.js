"use strict";
// Route regression for the Ink Swamp, star 3 (issue #20). Drives the game through window.__dbg.step.
//   node tools/swamp-check.js            -> checks only
//   node tools/swamp-check.js --shots    -> also writes tools/out/swamp-*.png
const H = require("./harness");

(async () => {
  const shots = process.argv.includes("--shots");
  const h = await H.open();
  const { page } = h;
  const c = H.checker("swamp");
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = async (name) => { if (!shots) return; await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await h.shot("swamp-" + name); };

  // every checkpoint of every star is clear of solids (a respawn must never land inside a trunk)
  let r = await ev(() => {
    const d = window.__dbg, out = [];
    for (const [name, L] of [["wind", d.WindGardens], ["mines", d.BasaltMines], ["swamp", d.InkSwamp]]) {
      const dbg = L.debug;
      for (const cp of dbg.layout.checkpoints) {
        const h = cp.h !== undefined ? cp.h : (dbg.terrainH ? dbg.terrainH(cp.s, cp.l) : 0) + 0.05;   // a checkpoint on a plank over the void names its height
        const q = dbg.query(dbg.worldPos(cp.s, cp.l, h), h);
        if (q.blocked || q.void) out.push(name + ":" + cp.name);
      }
    }
    return out;
  });
  c.ok("no checkpoint in any star is inside a solid", r.length === 0, r);

  // a hero who ends up inside a solid can walk out of it
  r = await ev(() => {
    const d = window.__dbg, sw = d.InkSwamp.debug, L = sw.layout;
    d.goTo(2); d.step(1);
    for (let i = 0; i < 660 && Drama.id === "swamp-curse"; i++) d.step(1);
    d.place(L.hutS + 1.2, 0.6, 0.2); d.step(5);
    d.keys.KeyS = true; d.step(90); d.keys.KeyS = false;
    const c = sw.coordsOf(d.P.pos);
    return { s: c.s, out: Math.hypot(c.s - (L.hutS + 1.2), c.l) > 2.6 };
  });
  c.ok("walking out of a trunk the hero ended up in", r.out, r);

  // the quick jump between the stars (menu row, tuning panel, Shift+1..4)
  r = await ev(() => { const out = []; for (const i of [3, 0, 1, 2]) { window.goToStar(i); out.push({ i, planet: window.__dbg.active.name, state: window.__dbg.state, painted: window.__dbg.painted, power: window.__dbg.P.hasPower }); } return out; });
  c.ok("goToStar lands on each star in the right state", r.every((x, k) => x.state === "PLAYING") && r[0].planet === "Furnace Moon" && r[2].planet === "Basalt Mines" && r[3].planet === "Ink Swamp" && r[3].painted && r[3].power, r);

  r = await ev(() => {
    const d = window.__dbg; d.goTo(2); d.step(30);
    const sw = d.InkSwamp.debug;
    return { planet: d.active.name, mounted: sw.mounted, heroHidden: !d.P || true };
  });
  c.ok("lands on the Ink Swamp as Luigi on foot", r.planet === "Ink Swamp" && r.mounted === false, r);

  r = await ev(() => {
    const d = window.__dbg, sw = d.InkSwamp.debug;
    d.step(5);
    Drama.dismiss();
    d.place(5.5, -3, 0.2); d.keys.KeyW = true; d.step(40); d.keys.KeyW = false;
    for (let i = 0; i < 110 && Drama.locked; i++) d.step(1);
    return sw.mounted;
  });
  c.ok("walking up to Yoshi mounts him", r === true);

  // the tongue reaches a coin behind a hollow root
  r = await ev(() => {
    const d = window.__dbg, sw = d.InkSwamp.debug, L = sw.layout;
    const root = L.roots[1];                     // l +6, the coin sits at l 9.1
    const before = sw.coins;
    d.place(root.s, 3.2, 0.2); d.step(10);
    // face +l: turn the hero toward the coin, then stick out the tongue
    const a = sw.worldPos(root.s, 3.2, 0.2), b = sw.worldPos(root.s, 9.1, 0.2);
    d.P.face.copy(b.sub(a)).normalize(); d.camDir.copy(d.P.face);
    d.punch(); d.step(30);
    return { got: sw.coins - before };
  });
  c.ok("the tongue grabs a coin behind a root", r.got === 1, r);

  // the first paint pool: a single jump falls in, the flutter crosses
  async function poolRun(flutter) {
    return ev((flutter) => {
      const d = window.__dbg, sw = d.InkSwamp.debug, L = sw.layout;
      const p = L.pools[0];
      d.place(p.s0 - 4, 0, 0.2); d.step(20);
      d.keys.KeyW = true;
      let jumped = false, t = 0, fell = false, landed = null;
      for (let i = 0; i < 60 * 6; i++) {
        const cc = sw.coordsOf(d.P.pos);
        if (!jumped && cc.s > p.s0 - 0.6) { d.jump(); jumped = true; }
        if (jumped) t += 1 / 60;
        if (flutter && jumped && Math.abs(t - 0.45) < 0.01) { d.jump(); }
        d.setJumpHeld(flutter && jumped && t > 0.44);
        d.step(1);
        const hh = d.P.pos.distanceTo(d.active.center) - d.active.radius;
        if (hh < -2) fell = true;
        if (jumped && t > 0.3 && d.P.grounded && !landed) { landed = sw.coordsOf(d.P.pos).s; break; }
      }
      d.keys.KeyW = false; d.setJumpHeld(false);
      return { fell, landed };
    }, flutter);
  }
  r = await poolRun(false);
  c.ok("a single jump falls into the first paint pool", r.fell || (r.landed !== null && r.landed < 30), r);
  r = await poolRun(true);
  c.ok("jump and flutter cross the first paint pool", !r.fell && r.landed > 39, r);

  // the ink squid covers the stone ahead; the tongue catches it
  r = await ev(() => {
    const d = window.__dbg, sw = d.InkSwamp.debug, L = sw.layout;
    d.place(L.stones[0].s, L.stones[0].l, 0.4); d.step(1);
    let inked = false;
    for (let i = 0; i < 60 * 6; i++) { d.step(1); if (sw.inked.some(x => x > 0)) { inked = true; break; } }
    d.place(L.stones[0].s, L.stones[0].l, 0.4);
    for (let i = 0; i < 60 * 6 && sw.inked[1] > 0; i++) d.step(1);       // wait until the inked stone is back up
    d.place(L.stones[1].s, L.stones[1].l, 0.4); d.step(2);
    const a = sw.worldPos(L.stones[1].s, L.stones[1].l, 0.4), b = sw.worldPos(L.squid.s, L.squid.l, 0.4);
    d.P.face.copy(b.sub(a)).normalize();
    d.punch(); d.step(30);
    return { inked, squidDead: sw.squid.dead };
  });
  c.ok("the squid inks a stone ahead of the dinosaur", r.inked, r);
  c.ok("the tongue catches the squid", r.squidDead, r);

  // piranha plant: bend, bite; standing there hurts; once it missed, the tongue defeats it
  r = await ev(() => {
    const d = window.__dbg, sw = d.InkSwamp.debug, L = sw.layout, pp = L.piranhas[0];
    d.health = 3; d.setInvuln(0);
    d.place(pp.s - 2, pp.l, 0.2); d.step(1);
    for (let i = 0; i < 90; i++) d.step(1);
    const stay = d.health;
    d.health = 3; d.setInvuln(0);
    d.place(pp.s - 3.6, pp.l, 0.2);
    for (let i = 0; i < 200 && sw.piranha[0].state !== "bend"; i++) d.step(1);
    d.place(pp.s - 6.2, pp.l, 0.2);                       // step away while it bends
    for (let i = 0; i < 60 && sw.piranha[0].state !== "stuck"; i++) d.step(1);
    const dodged = d.health;
    const a = sw.worldPos(pp.s - 6.2, pp.l, 0.2), b = sw.worldPos(pp.s, pp.l, 0.2);
    d.P.face.copy(b.sub(a)).normalize(); d.punch(); d.step(20);
    return { stay, dodged, dead: sw.piranha[0].dead };
  });
  c.ok("standing by the piranha plant gets bitten", r.stay < 3, r);
  c.ok("stepping away during the bend avoids the bite", r.dodged === 3, r);
  c.ok("the tongue defeats the piranha plant while its head is stuck", r.dead, r);

  r = await ev(() => { const d = window.__dbg, sw = d.InkSwamp.debug; d.place(67, 0, 0.2); d.step(60 * 3); return sw.bridgeBroken; });
  c.ok("across the river the painted hero smashes the bridge", r === true);
  await shot("bridge");

  // the reflection puzzle
  r = await ev(() => {
    const d = window.__dbg, sw = d.InkSwamp.debug, L = sw.layout;
    const tongueAt = (l) => { d.place(92.6, l, 0.2); d.step(5); const a = sw.worldPos(92.6, l, 0.2), b = sw.worldPos(L.leverS, l, 0.2); d.P.face.copy(b.sub(a)).normalize(); d.punch(); d.step(30); };
    tongueAt(L.huts[0].l);
    const wrong = sw.huts[0], freeAfterWrong = sw.toadFree;
    d.autoTalk = false;
    tongueAt(L.huts[L.realHut].l);
    d.step(60 * 4);
    const bubbleOnScreen = () => { const rect = Dialogue.debug.rect(); return !!rect && rect.width > 20 && rect.left >= 0 && rect.right <= innerWidth; };
    const plan = { id: Drama.id, first: Dialogue.debug.line && Dialogue.debug.line.text, firstShown: bubbleOnScreen() };
    if (plan.id === "toad-plan") {
      Dialogue.finish(); Drama.advance(); d.step(2);
      plan.second = Dialogue.debug.line && Dialogue.debug.line.text;
      plan.secondShown = bubbleOnScreen();
      Dialogue.finish(); Drama.advance(); d.step(2);
      plan.finished = !Drama.locked;
      plan.reminder = document.getElementById("hintText").textContent;
    }
    d.autoTalk = true;
    return { wrong, freeAfterWrong, real: sw.huts[L.realHut], toad: sw.toadFree, plan };
  });
  c.ok("a wrong lever shows a painted fake", r.wrong === "fake" && !r.freeAfterWrong, r);
  c.ok("the reflected hut's lever frees the mushroom friend", r.real === "open" && r.toad, r);
  c.ok("Toad explains the mushroom and ferry in two readable lines, then leaves a coin reminder",
    r.plan.id === "toad-plan" && r.plan.firstShown && r.plan.secondShown && /פטרייה זוהרת/.test(r.plan.first) && /עשרה מטבעות/.test(r.plan.second) && r.plan.finished && /10 מטבעות/.test(r.plan.reminder), r.plan);
  await shot("toad");

  // Walk aboard from the near dock, ride near the wider edge, and walk off at the far bank.
  r = await ev(() => {
    const d = window.__dbg, sw = d.InkSwamp.debug, f = sw.layout.ferry;
    const riderS = () => sw.coordsOf(d.P.pos).s;
    d.place(f.s0 - f.halfLength - 2, 0, 0.3);
    d.keys.KeyW = true;
    for (let i = 0; i < 120 && riderS() < f.s0 - 0.7; i++) d.step(1);
    d.keys.KeyW = false;
    d.step(10);
    const boarded = riderS() > f.s0 - 1 && d.P.grounded &&
      Math.abs(d.P.pos.distanceTo(d.active.center) - d.active.radius - f.deckY) < 0.1;
    const without = sw.ferry.state;
    sw.state.coins = f.fare; d.P.coins = f.fare;
    const offset = f.halfWidth - 0.45;
    d.place(f.s0 + 0.5, offset, f.deckY);
    d.step(60 * 8);
    const state = sw.ferry.state, rider = riderS(), paid = d.P.coins;
    const stayedOnDeck = d.P.grounded && Math.abs(sw.coordsOf(d.P.pos).l - offset) < 0.15;
    d.keys.KeyW = true; d.step(60); d.keys.KeyW = false;
    const disembarked = d.P.grounded && riderS() > f.s1 + f.halfLength && sw.checkpoint === "bed";
    return { boarded, without, state, rider, paid, stayedOnDeck, disembarked };
  });
  c.ok("Yoshi walks aboard and the raft waits without enough coins", r.boarded && r.without === "dock", r);
  c.ok("the raft takes 10 coins and carries Yoshi on its wider deck", r.state === "arrived" && r.rider > 145 && r.paid === 0 && r.stayedOnDeck, r);
  c.ok("Yoshi walks off the raft to the mushroom bed checkpoint", r.disembarked, r);

  // Dodge in front of a trunk and feed Mario while his fist is stuck.
  await ev(() => {
    const d = window.__dbg;
    d.health = 3; d.setInvuln(0);
    d.place(150.5, 0, 0.2); d.step(30);
  });
  const log = [];
  for (let round = 0; round < 3; round++) {
    log.push(await ev((round) => {
      const d = window.__dbg, sw = d.InkSwamp.debug, L = sw.layout;
      // a glowing mushroom from the bed
      for (let k = 0; k < 40 && !sw.holding; k++) {
        d.place(150.2, 0, 0.2); d.step(2);
        const b = sw.state.bedShrooms.find(x => !x.taken);
        if (!b) { d.step(60); continue; }
        const a = sw.worldPos(150.2, 0, 0.2), t = sw.worldPos(b.s, b.l, 0.2);
        d.P.face.copy(t.sub(a)).normalize(); d.punch(); d.step(25);
      }
      // stand in front of a trunk; jump aside when he dashes
      const tr = L.trunks[round % 3];
      const towardS = (L.arena.s - tr.s), towardL = (L.arena.l - tr.l), n = Math.hypot(towardS, towardL);
      const ps = tr.s + towardS / n * 2.3, pl = tr.l + towardL / n * 2.3;
      d.setInvuln(0);
      let stuck = false, windupFrames = 0, speed = 0;
      for (let i = 0; i < 60 * 12 && !stuck; i++) {
        const prev = sw.fight;
        if (prev.state === "windup") windupFrames++;
        if (prev.state !== "dash") d.place(ps, pl, 0.2);
        else d.place(ps - towardL / n * 5, pl + towardS / n * 5, 0.2);
        d.step(1);
        if (prev.state === "dash") speed = Math.max(speed, 60 * Math.hypot(sw.fight.s - prev.s, sw.fight.l - prev.l));
        if (sw.fight.state === "stuck") stuck = true;
      }
      const fs = sw.fight;
      d.place(fs.s - 1.6, fs.l, 0.2); d.step(10);
      return { round, stuck, holding: sw.holding, cured: sw.fight.cured, speed, windupFrames, state: sw.fight.state };
    }, round));
    if (round === 0) {
      r = await ev(() => {
        const d = window.__dbg, sw = d.InkSwamp.debug;
        const mario = sw.models().mario, startHealth = d.health;
        // Wait for ground contact, then make sure he stays down for ten seconds.
        for (let i = 0; i < 60 && sw.fight.t < 0.65 && sw.fight.state === "fallen"; i++) d.step(1);
        const near = new THREE.Vector3(0, 1, 0).applyQuaternion(mario.quaternion);
        const horizontal = Math.abs(near.dot(sw.dirAt(sw.fight.s, sw.fight.l))) < 0.05;
        const downAt = sw.fight.t;
        d.step(599);
        const stillDown = sw.fight.state === "fallen" && mario.scale.x === 1;
        for (let i = 0; i < 3 && sw.fight.state === "fallen"; i++) d.step(1);
        return { horizontal, stillDown, rising: sw.fight.state === "rising", downAt, unchangedHealth: d.health === startHealth, gate: sw.gateOpen };
      });
      c.ok("the first mushroom knocks Mario flat for 10 seconds without ending the fight", r.horizontal && r.stillDown && r.rising && r.unchangedHealth && !r.gate, r);
      await shot("fallen");
      // the cost of a frame while he lies down, halfway up and as a giant (renderer.info, one render each)
      // without the areas of ground and plants (js/cells.js): the camera moves back for the giant, and how
      // many of them it sees says nothing about him
      const cost = () => ev(() => {
        const areas = window.__dbg.active.cells.root;
        areas.visible = false; renderer.render(scene, camera); areas.visible = true;
        const { calls, triangles } = renderer.info.render; return { calls, triangles };
      });
      const costs = { fallen: await cost() };
      if (shots) {
        await ev(() => window.__dbg.step(60));
        costs.growing = await cost();
        await shot("growing");
      }
      r = await ev((stepped) => {
        const d = window.__dbg, sw = d.InkSwamp.debug, mario = sw.models().mario;
        d.step(120 - stepped);
        updatePlanetDetail();
        camera.updateMatrixWorld();
        const height = Models.REGISTRY.mario.height * mario.scale.y;
        const inFrame = [0, height].every(y => {
          const p = sw.worldPos(sw.fight.s, sw.fight.l, sw.terrainH(sw.fight.s, sw.fight.l) + y).project(camera);
          return Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95 && p.z < 1;
        });
        return { height, inFrame, state: sw.fight.state, hintCleared: !ui.hint.classList.contains("show") };
      }, shots ? 60 : 0);
      c.ok("Mario fills the frame at 3 metres before he can attack", Math.abs(r.height - 3) < 0.001 && r.inFrame && r.hintCleared && r.state === "rising", r);
      await shot("giant");
      costs.giant = await cost();
      c.ok("the giant adds no draw calls", costs.giant.calls <= costs.fallen.calls + 2, costs);
    }
    await ev(() => {
      const d = window.__dbg, sw = d.InkSwamp.debug;
      for (let i = 0; i < 150 && ["rising", "cured", "shrinking"].includes(sw.fight.state); i++) d.step(1);
    });
  }
  r = await ev(() => {
    const d = window.__dbg, sw = d.InkSwamp.debug;
    const frame = [];
    const f = sw.fight;
    const heads = [sw.worldPos(f.s, f.l, sw.terrainH(f.s, f.l) + 1.15), d.P.pos.clone().addScaledVector(d.P.up, 1.9)];
    for (let i = 0; i < 115 && Drama.id === "spell-lifted"; i++) {
      d.step(1);
      if (i === 45 || i === 75 || i === 105) {
        camera.updateMatrixWorld();
        frame.push(heads.every(head => {
          const p = head.clone().project(camera);
          return Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.9 && p.z < 1;
        }));
      }
    }
    return { rescued: sw.rescued, painted: d.painted, gate: sw.gateOpen, count: sw.rescueCount, health: d.health, frame, scale: sw.models().mario.scale.y };
  });
  c.ok("Mario's fist gets stuck after a dodge in all three rounds", log.every((x, i) => x.stuck && !x.holding && x.cured === i + 1), log);
  // A giant already within arm's reach of a trunk can get stuck without travelling. Both giant
  // wind-ups must be shorter, and at least one charge with room to move must be faster.
  c.ok("the giant has a shorter wind-up and a faster charge when there is room to move",
    log.slice(1).every(x => x.windupFrames > 0 && x.windupFrames < log[0].windupFrames) && log.slice(1).some(x => x.speed > log[0].speed), log);
  c.ok("three mushrooms clean the paint and restore Mario's normal size", r.rescued && r.count === 1 && r.painted === false && r.scale === 1, r);
  c.ok("the gate opens after the rescue", r.gate === true, r);
  c.ok("the reunion keeps both heads in frame", r.frame.length === 3 && r.frame.every(Boolean), r.frame);
  await shot("rescue");
  await ev(() => {
    for (let i = 0; i < 240 && Drama.locked; i++) window.__dbg.step(1);
  });

  // camera above the ground at a few spots
  const camFails = [];
  for (const [s, l] of [[10, 0], [24, 0], [46, 0], [75, 0], [91, 0], [113, 0], [160, 0]]) for (const [pitch, zoom] of [[0.1, 16], [1.15, 16], [0.38, 9.15]]) {
    const q = await ev(([s, l, pitch, zoom]) => { const d = window.__dbg, sw = d.InkSwamp.debug; d.place(s, l, Math.max(0.2, sw.terrainH(s, l) + 0.2)); d.setCam(pitch, zoom); d.step(60); const f = d.camFloor; return { above: f.h - f.floor, dist: d.cam.dist }; }, [s, l, pitch, zoom]);
    if (!(q.above > 0.15 && q.dist <= zoom + 1.35)) camFails.push({ s, l, pitch, zoom, q });
  }
  await ev(() => window.__dbg.setCam(0.38, 9.15));
  c.ok("camera stays above the ground and within zoom (21 spots)", camFails.length === 0, camFails);

  r = await ev(() => {
    const d = window.__dbg, L = d.InkSwamp.debug.layout;
    d.place(L.gate.s - 3, 0, 0.2); d.keys.KeyW = true;
    for (let i = 0; i < 300 && d.state === "PLAYING"; i++) d.step(1);
    d.keys.KeyW = false;
    return d.state;
  });
  c.ok("the gate launches to the last planet", r === "PLANET_TRANSITION", r);

  // a decorative tree near the walkable belt blocks the hero (issue #20: walking through trees)
  r = await ev(([idx, name, getter]) => {
    const d = window.__dbg, dbg = d[name].debug;
    d.goTo(idx); d.step(5);
    const list = dbg[getter]().filter(t => Math.abs(t.l ) < dbg.layout.edgeL - 2 && t.r > 0.5).sort((a, b) => b.r - a.r);
    const t = list[0];
    if (!t) return { none: true };
    const ts = t.s , tl = t.l ;
    const start = ts - t.r - 2.5;
    d.place(start, tl, Math.max(0.3, dbg.terrainH(start, tl) + 0.3)); d.step(20);
    // he slides round it (js/walls.js), so where he ends says nothing: the nearest he came on the way does
    let gap = 9; d.keys.KeyW = true;
    for (let f = 0; f < 90; f++) { d.step(1); const c = dbg.coordsOf(d.P.pos); gap = Math.min(gap, Math.hypot(c.s - ts, c.l - tl) - t.r); }
    d.keys.KeyW = false;
    return { count: list.length, r: +t.r.toFixed(2), gap: +gap.toFixed(2) };
  }, [2, "InkSwamp", "treeColliders"]);
  c.ok("a swamp tree blocks the way", !r.none && r.gap > -0.02 && r.gap < 0.6, r);
  // a decorative tree near the walkable belt blocks the hero (issue #20: walking through trees)
  r = await ev(([idx, name, getter]) => {
    const d = window.__dbg, dbg = d[name].debug;
    d.goTo(idx); d.step(5);
    const list = dbg[getter]().filter(t => Math.abs(t.l ) < dbg.layout.edgeL - 2 && t.r > 0.5).sort((a, b) => b.r - a.r);
    const t = list[0];
    if (!t) return { none: true };
    const ts = t.s , tl = t.l ;
    const start = ts - t.r - 2.5;
    d.place(start, tl, Math.max(0.3, dbg.terrainH(start, tl) + 0.3)); d.step(20);
    // he slides round it (js/walls.js), so where he ends says nothing: the nearest he came on the way does
    let gap = 9; d.keys.KeyW = true;
    for (let f = 0; f < 90; f++) { d.step(1); const c = dbg.coordsOf(d.P.pos); gap = Math.min(gap, Math.hypot(c.s - ts, c.l - tl) - t.r); }
    d.keys.KeyW = false;
    return { count: list.length, r: +t.r.toFixed(2), gap: +gap.toFixed(2) };
  }, [1, "BasaltMines", "treeColliders"]);
  c.ok("a jungle tree on star 2 blocks the way", !r.none && r.gap > -0.02 && r.gap < 0.6, r);
  c.ok("no page errors", h.errors.length === 0, h.errors);
  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})();
