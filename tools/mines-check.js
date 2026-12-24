"use strict";
// Route regression for Basalt Mines, star 2 (issues #13, #14, #17). Drives the game through
// window.__dbg.step, so it checks game logic, not feel.
//   node tools/mines-check.js            -> checks only
//   node tools/mines-check.js --shots    -> also writes tools/out/mines-*.png
const H = require("./harness");

(async () => {
  const shots = process.argv.includes("--shots");
  const h = await H.open();
  const { page } = h;
  const c = H.checker("mines");
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const frame = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const shot = async (name) => { if (shots) { await frame(); await h.shot("mines-" + name); } };

  // start on star 2
  let r = await ev(() => {
    const d = window.__dbg; d.goTo(1); d.step(20);
    return { planet: d.active.name, hasPower: d.P.hasPower, h: d.P.pos.distanceTo(d.active.center) - d.active.radius };
  });
  c.ok("lands on Basalt Mines without the power punch", r.planet === "Basalt Mines" && r.hasPower === false && Math.abs(r.h) < 0.1, r);

  // ---------- the story told in talks (issue #155) ----------
  // every line said in a bubble is recorded; the checks read each line at once (__dbg.autoTalk)
  await ev(() => {
    window.__said = [];
    const say = Dialogue.say;
    Dialogue.say = function (who, text) { window.__said.push({ who, text, scene: Drama.id }); return say.apply(this, arguments); };
  });
  const lines = id => ev(id => window.__said.filter(x => x.scene === id).map(x => x.who), id);
  // every frame of a scene on this star: how far down the camera looks (degrees under the local
  // horizon). A blend from the follow camera, or a shot pulled in by a pile in the way, looked
  // straight down on the hero's cap or the ape's head (Moshe, 14.12.2026)
  await ev(() => {
    const d = window.__dbg, step = d.step.bind(d), dir = new THREE.Vector3();
    window.__steep = {};
    d.step = (n, dt) => {
      for (let i = 0; i < (n || 1); i++) {
        step(1, dt);
        if (!Drama.locked || !String(Drama.id).startsWith("mine-")) continue;
        const cam = d.camera, up = cam.position.clone().sub(d.active.center).normalize();
        cam.getWorldDirection(dir);
        const p = -Math.asin(dir.dot(up)) * 180 / Math.PI;
        if (!(window.__steep[Drama.id] >= p)) window.__steep[Drama.id] = +p.toFixed(1);
      }
    };
  });
  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    d.BasaltMines.reset(); d.place(0, 0, 0.05);
    const before = [];
    for (let i = 0; i < 60 * 6 && !bm.talked.landing; i++) { d.step(1); before.push(bm.luigiState); }
    for (let i = 0; i < 60 * 3 && Drama.locked; i++) d.step(1);
    d.step(30);
    return { talked: bm.talked.landing, waited: before.every(x => x === "landing"), after: bm.luigiState };
  });
  let who = await lines("mine-landing");
  c.ok("landing: the brother and the hero talk about the knocks before he runs ahead",
    r.talked && r.waited && r.after === "run" && who.length === 6 && who.includes("brother") && who.includes("hero"), { r, who });
  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    d.P.hasPower = true;
    d.place(bm.layout.spur.wallS - 7, 0, 0.05);
    for (let i = 0; i < 60 * 2 && !bm.talked.wall; i++) d.step(1);
    for (let i = 0; i < 60 * 3 && Drama.locked; i++) d.step(1);
    return { talked: bm.talked.wall, luigi: bm.luigiState };
  });
  who = await lines("mine-wall");
  c.ok("spur wall: the brother waits there and says why it must be broken", r.talked && r.luigi === "wall" && who.length === 6, { r, who });
  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    bm.luigiReady();
    d.place(103, 0, 9.05, true);
    for (let i = 0; i < 60 * 2 && !bm.talked.junction; i++) d.step(1);
    for (let i = 0; i < 60 * 3 && Drama.locked; i++) d.step(1);
    return { talked: bm.talked.junction };
  });
  who = await lines("mine-junction");
  c.ok("junction: the big ape answers from the tunnel and says what he needs",
    r.talked && who.length === 10 && who.filter(w => w === "ape").length === 3, { r, who });
  // at the lever: the first time the brother explains the arrow, then throws the switch in a short scene
  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug, L = bm.layout;
    const pin = Object.assign(bm.boulder, { rocks: bm.pile.filter(k => k.state === "pin").length });
    d.place(L.luigi.s - 0.8, L.luigi.l + 0.6, 9.05);
    for (let i = 0; i < 60 * 2 && !bm.talked.switch; i++) d.step(1);
    const turning = [];
    for (let i = 0; i < 60 * 6 && Drama.locked; i++) {
      d.step(1);
      const p = bm.switchParts;
      if (Drama.id === "mine-switch") turning.push([+p.pullT.toFixed(2), p.arrow, p.tongue]);
    }
    return { talked: bm.talked.switch, straight: bm.switchStraight, parts: bm.switchParts, turning, pin };
  });
  who = await lines("mine-switch-talk");
  const pull = await lines("mine-switch");
  const begin = r.turning.find(x => x[1] > -Math.PI / 2 + 0.05), reach = r.turning.find(x => x[1] > -0.05);
  const turnTime = begin && reach ? +(reach[0] - begin[0]).toFixed(2) : 0;
  const peak = Math.max(...r.turning.map(x => x[1]));
  c.ok("lever: the brother says what the arrow means, then pulls it and says where the cart goes",
    r.talked && who.length === 4 && who.includes("hero") && pull.join() === "brother" && r.straight, { r: { talked: r.talked, straight: r.straight }, who, pull });
  c.ok("switch: the arrow turns slowly, a little past straight and back, and the tongue moves onto the straight line",
    turnTime >= 0.4 && peak > 0.05 && Math.abs(r.parts.arrow) < 0.01 && Math.abs(r.parts.tongue) < 0.7,
    { turnTime, peak, parts: r.parts });
  c.ok("before the cart: the giant boulder leans on the buried ape and reaches over the track",
    r.pin.state === "pinning" && r.pin.dk < 0.7 && r.pin.track > -1, r.pin);
  // the other checks below test the route itself: the four talks count as heard
  await ev(() => { const bm = window.__dbg.BasaltMines.debug; bm.heard = true; window.__dbg.BasaltMines.reset(); });

  // ---------- power glove and cracked rock ----------
  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    d.BasaltMines.reset(); d.place(16.6, -3.6, 0.05); d.step(20);
    d.punch(); d.step(40);
    const quick = bm.breakables.find(b => b.kind === "boulder" && b.l < -3).gone;
    d.powerPunch(); d.step(40);                       // no glove yet: a long press is just a punch
    const noGlove = bm.breakables.find(b => b.kind === "boulder" && b.l < -3).gone;
    return { quick, noGlove };
  });
  c.ok("quick punch and no glove: cracked boulder stays", !r.quick && !r.noGlove, r);

  r = await ev(() => {
    const d = window.__dbg;
    d.place(8, 0, 0.05); d.keys.KeyW = true; d.step(40); d.keys.KeyW = false;
    for (let i = 0; i < 110 && Drama.locked; i++) d.step(1);
    return d.P.hasPower;
  });
  c.ok("walking over the shrine gives the power punch", r === true);

  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    d.place(16.6, -3.6, 0.05); d.step(20); d.powerPunch(); d.step(40);
    const a = bm.breakables.find(b => b.kind === "boulder" && b.l < -3).gone;
    const before = bm.coins;
    d.place(20.6, 3.8, 0.05); d.step(20); d.powerPunch(); d.step(40);
    const gold = bm.breakables.find(b => b.kind === "boulder" && b.l > 3).gone;
    d.place(23, 3.8, 0.05); d.step(5);
    for (let k = 0; k < 5; k++) { const a2 = k * 1.26; d.place(23 + Math.cos(a2) * 1.6, 3.8 + Math.sin(a2) * 1.6, 0.05); d.step(4); }
    return { a, gold, coins: bm.coins - before };
  });
  c.ok("power punch breaks a cracked boulder", r.a, r);
  c.ok("the gold-vein boulder drops 5 coins", r.gold && r.coins === 5, r);

  // Three slabs: each complete Power Punch removes one slab and moves the blocked face back.
  if (shots) {
    await ev(() => {
      const d = window.__dbg, bm = d.BasaltMines.debug;
      const s = bm.layout.spur.wallS;
      d.place(s - 4, 0, 0.05); d.step(30);
      hintOff();
      d.camera.position.copy(bm.worldPos(s - 13, -2.5, 4));
      d.camera.up.copy(d.camera.position).sub(d.active.center).normalize();
      d.camera.lookAt(bm.worldPos(s, 0, 3.5));
    });
    await shot("wall");
  }
  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    const routeS = () => bm.coordsOf(d.P.pos).s;
    const walk = () => {
      d.keys.KeyW = true; d.step(70); d.keys.KeyW = false;
      return routeS();
    };
    const jumpAt = l => {
      d.place(bm.spurWall.front - 0.45, l, 0.05); d.step(10);
      d.keys.KeyW = true; d.jump(); d.step(28); d.jump(); d.step(75); d.keys.KeyW = false;
      return routeS();
    };
    d.place(29.3, 0, 0.05);
    const original = bm.spurWall, blocked = walk();
    const hint = ui.hintText.textContent;
    d.punch(); d.step(30);
    const quick = bm.spurWall;
    const jumpsBefore = [0, -3.4, 3.4].map(jumpAt);
    const hits = [];
    for (let i = 0; i < 3; i++) {
      if (i === 0) { d.place(original.front - 1.4, 0, 0.05); d.step(10); walk(); }
      // Drive the same key down/hold/up events a player uses, not a debug damage shortcut.
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyJ", key: "j" }));
      d.step(40);
      const held = bm.spurWall.broken;
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyJ", key: "j" }));
      d.step(40);
      const wall = bm.spurWall, feedback = ui.toast.textContent;
      const reached = walk(), jumps = [];
      if (i < 2) {
        jumps.push(jumpAt(0));
        // Walk from this location to the next face for the following hit.
        walk();
      }
      hits.push({ held, wall, feedback, reached, jumps });
    }
    d.BasaltMines.reset();
    d.place(original.front - 1.4, 0, 0.05); d.step(10);
    const resetBlocked = walk();
    return { original, blocked, hint, quick, jumpsBefore, hits, reset: bm.spurWall, resetBlocked };
  });
  c.ok("the wall starts with three visible slabs, triple thickness, and a three-punch hint",
    r.original.visibleLayers.join() === "true,true,true" && Math.abs(r.original.back - r.original.front - 3.6) < 0.001 && r.hint.includes("שלוש שכבות"), r);
  c.ok("walking and a quick punch leave every layer intact", r.blocked <= r.original.front && r.quick.broken === 0, r);
  c.ok("a double jump cannot bypass the intact or partly broken wall",
    r.jumpsBefore.every(s => s <= r.original.front) && r.hits.slice(0, 2).every(h => h.jumps.every(s => s <= h.wall.front)), r);
  c.ok("each charged punch on release peels one visible slab and reports the progress", r.hits.every((h, i) =>
    h.held === i && h.wall.broken === i + 1 && h.wall.visibleLayers.every((visible, j) => visible === (j > i)) &&
    (i === 2 ? h.feedback === "נפתח מעבר בקיר!" : h.feedback.includes(`${i + 1} מתוך 3`))), r);
  c.ok("the first two hits leave a solid barrier and only the third opens the passage",
    r.hits.slice(0, 2).every((h, i) => !h.wall.gone && h.reached <= h.wall.front &&
      Math.abs(h.wall.front - r.original.front - (i + 1) * 1.2) < 0.001) &&
    r.hits[2].wall.gone && r.hits[2].reached > r.original.back + 1, r);
  c.ok("reset restores all three slabs and the original collision face",
    r.reset.broken === 0 && !r.reset.gone && r.reset.visibleLayers.every(Boolean) &&
    r.reset.front === r.original.front && r.resetBlocked <= r.original.front, r);

  // steep flanks cannot be walked up
  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    d.place(37, 0, 0.05); d.keys.KeyD = true; d.step(240); d.keys.KeyD = false;
    const spurSide = { s: bm.coordsOf(d.P.pos).s, l: bm.coordsOf(d.P.pos).l, h: d.P.pos.distanceTo(d.active.center) - d.active.radius };
    d.place(70, 0, bm.floorH(70) + 0.05); d.keys.KeyD = true; d.step(180); d.keys.KeyD = false; d.step(60);
    const cc = bm.coordsOf(d.P.pos);
    return { spurSide, mineL: cc.l, mineH: d.P.pos.distanceTo(d.active.center) - d.active.radius - bm.floorH(cc.s) };
  });
  c.ok("the mine walls cannot be climbed", r.mineL < 5.3 && r.mineH < 1, r);

  // ---------- basalt beetle ----------
  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    d.BasaltMines.reset(); d.P.hasPower = true; d.health = 3; d.setInvuln(0);
    const e = bm.beetle; e.s = 43.6; e.l = 0; e.state = "recover"; e.t = -99;
    d.place(41.4, 0, 0.05); d.step(5);
    d.punch(); d.step(30);
    const quick = e.dead;
    e.s = 43.6; e.state = "recover"; e.t = -99; d.place(41.4, 0, 0.05); d.step(5);
    d.powerPunch(); d.step(30);
    const powerFront = e.dead;
    e.s = 43.6; e.l = 0; e.state = "stuck"; e.t = 0; d.place(41.4, 0, 0.05); d.step(5);
    d.powerPunch(); d.step(30);
    return { quick, powerFront, stuck: e.dead };
  });
  c.ok("punches on the beetle's armour do not defeat it", !r.quick && !r.powerFront, r);
  c.ok("power punch defeats the stuck beetle", r.stuck, r);

  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    d.BasaltMines.reset(); d.health = 3; d.setInvuln(0);
    d.place(38.5, 0, 0.05); let seen = false;
    for (let i = 0; i < 300; i++) { d.step(1); if (bm.beetle.state === "charge") { seen = true; break; } }
    d.step(120);
    const still = { health: d.health };
    d.BasaltMines.reset(); d.health = 3; d.setInvuln(0);
    d.place(38.5, 0, 0.05);
    for (let i = 0; i < 300 && bm.beetle.state !== "charge"; i++) d.step(1);
    d.keys.KeyD = true; d.step(45); d.keys.KeyD = false;
    let stuck = false; for (let i = 0; i < 120; i++) { d.step(1); if (bm.beetle.state === "stuck") stuck = true; }
    return { seen, stillHealth: still.health, dodgeHealth: d.health, stuck };
  });
  c.ok("standing in the beetle's path costs a heart", r.seen && r.stillHealth === 2, r);
  c.ok("sidestepping makes it miss and get stuck", r.dodgeHealth === 3 && r.stuck, r);

  // ---------- monkeys and rolling stones ----------
  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    d.BasaltMines.reset(); d.health = 3; d.setInvuln(0);
    d.place(70, 0, bm.floorH(70) + 0.05); d.step(1);
    let maxStones = 0; for (let i = 0; i < 60 * 5; i++) { d.step(1); maxStones = Math.max(maxStones, bm.stones.length); if (d.health < 3) break; }
    const track = d.health;
    d.BasaltMines.reset(); d.health = 3; d.setInvuln(0);
    d.place(75, -6.8, bm.floorH(75) + 0.05); d.step(1);
    let passed = 0;
    for (let i = 0; i < 60 * 7; i++) { d.step(1); passed = Math.max(passed, bm.stones.filter(s => s.s < 74).length); }
    return { maxStones, track, alcove: d.health, passed };
  });
  c.ok("stones on the track hurt", r.maxStones > 0 && r.track < 3, r);
  c.ok("an alcove keeps the hero safe while stones pass", r.alcove === 3 && r.passed > 0, r);

  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    d.BasaltMines.reset(); d.place(80, 0, bm.floorH(80) + 0.05); d.step(30);
    return bm.state.monkeys[0].fled;
  });
  c.ok("the monkey runs off when the hero reaches its beam", r === true);

  // ---------- the junction: block, switch, cart ----------
  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    d.BasaltMines.reset(); d.P.hasPower = true; d.health = 3; d.setInvuln(0);
    bm.luigiReady(); bm.setSwitch(false);
    d.place(109.9, 0, 9.05, true); d.step(10); d.powerPunch(); d.step(24);
    const blockGone = bm.breakables.find(b => b.kind === "block").gone;
    d.place(104, 7, 9.05); d.step(1);
    const states = new Set();
    for (let i = 0; i < 60 * 9; i++) { d.step(1); states.add(bm.cart.state); }
    return { blockGone, states: [...states], final: bm.cart.state, blockBack: !bm.breakables.find(b => b.kind === "block").gone, rescued: bm.rescued };
  });
  c.ok("power punch on the block frees the cart", r.blockGone, r);
  c.ok("wrong switch: the cart crashes in the dead end and comes back", r.states.includes("crashed") && r.final === "parked" && r.blockBack && !r.rescued, r);

  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug, L = bm.layout;
    d.place(110, -1, 9.05); d.step(20);
    d.place(L.luigi.s - 0.8, L.luigi.l + 0.6, 9.05); d.step(20);
    const first = bm.switchStraight;
    for (let i = 0; i < 60 * 4 && Drama.locked; i++) d.step(1);       // the short scene of the pull
    d.place(110, 2, 9.05); d.step(20);
    return { first };
  });
  c.ok("walking up to Luigi throws the switch", r.first === true, r);

  // the pile: a punch shakes what is left of the roof and he warns; nothing moves
  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    d.health = 3; d.setInvuln(0);
    const D = bm.layout.dk;                           // in front of him, by the track
    d.place(D.s - 1.6, D.l + 2.2, bm.floorH(D.s - 1.6) + 0.05); d.step(10); d.powerPunch(); d.step(30);
    return { warns: bm.beamWarns, rescued: bm.rescued, health: d.health, boulder: bm.boulder.state, rocks: bm.pile.filter(k => k.state === "pin").length };
  });
  c.ok("punching the pile shakes the roof and warns, nothing moves", r.warns >= 1 && !r.rescued && r.health === 3 && r.boulder === "pinning" && r.rocks === 13, r);

  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    d.health = 3; d.setInvuln(0);
    d.place(109.9, 0, 9.05, true); d.step(10); d.powerPunch(); d.step(24);
    d.place(104, 7, 9.05); d.step(1);
    let arrived = false;
    const scenes = new Set(), cartAtHit = [];
    for (let i = 0; i < 60 * 12; i++) {
      d.step(1); if (Drama.id) scenes.add(Drama.id);
      if (bm.rescued) { arrived = true; cartAtHit.push(bm.cart.s, bm.cart.state); break; }
    }
    const shot = d.BasaltMines.cameraShot(d.P);
    const run = bm.cartRun;
    for (let i = 0; i < 60 * 6 && bm.boulder.state !== "rest"; i++) { d.step(1); if (Drama.id) scenes.add(Drama.id); }
    d.step(40);
    const hero = bm.coordsOf(d.P.pos);
    return { arrived, count: bm.rescueCount, shot: shot && shot.kind, scenes: [...scenes], run, cartAtHit, boulder: bm.boulder, cart: bm.cart.state,
      hero: [+hero.s.toFixed(1), +hero.l.toFixed(1)] };
  });
  await shot("rescue");
  r = Object.assign(r, await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    return { strikes: [bm.rubble] };
  }));
  // Measure actual posed GLB triangles, not only the stand-in driver angles.
  const skinSamples = [];
  const bm_cartStop = 127.2;
  const skinProbe = async () => ev(() => {
    const dk = window.__dbg.BasaltMines.debug.models().dk;
    dk.updateMatrixWorld(true);
    let meshes=0, maxRatio=1, stretched=0, edges=0, invalid=0;
    dk.traverse(m => {
      if (!m.isSkinnedMesh) return;
      meshes++;
      const g=m.geometry, p=g.attributes.position, idx=g.index;
      const rest=[], posed=[];
      for(let i=0;i<p.count;i++){
        const v=new THREE.Vector3().fromBufferAttribute(p,i);
        rest.push(v.clone()); posed.push(m.boneTransform(i,v));
      }
      const n=idx?idx.count:p.count;
      for(let i=0;i<n;i+=3) for(let j=0;j<3;j++){
        const a=idx?idx.getX(i+j):i+j,b=idx?idx.getX(i+(j+1)%3):i+(j+1)%3;
        const len=rest[a].distanceTo(rest[b]);
        if(len<0.025)continue;
        const ratio=posed[a].distanceTo(posed[b])/len;
        if(!Number.isFinite(ratio)){invalid++;continue;}
        edges++; maxRatio=Math.max(maxRatio,ratio); if(ratio>2.5)stretched++;
      }
    });
    return {meshes,edges,maxRatio,stretched,invalid};
  });
  for (let hit = 1; hit <= 3; hit++) {
    await ev(target => {
      const d=window.__dbg, bm=d.BasaltMines.debug;
      const T=bm.times, wind=T.strike+(target-1+0.34)*T.strikePeriod;
      for(let i=0;i<1500 && bm.state.rescueT<wind;i++) d.step(1);
    },hit);
    skinSamples.push(await skinProbe());
    await shot("dk-windup-" + hit);
    r.strikes.push(await ev(target => {
      const d = window.__dbg, bm = d.BasaltMines.debug;
      for (let i = 0; i < 60 * 12 && bm.rubble.hits < target; i++) d.step(1);
      return bm.rubble;
    }, hit));
    skinSamples.push(await skinProbe());
    await shot("dk-hit-" + hit);
  }
  r = Object.assign(r, await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    for (let i = 0; i < 60 * 5 && (bm.state.dk.state === "holding" || Drama.locked); i++) d.step(1);
    return { rubbleGone: !bm.rubble.blocked && bm.rubble.rocks === 0, dk: bm.state.dk.state, beams: bm.beams, pile: bm.pile };
  }));
  c.ok("right switch: the cart reaches DK and the rescue starts", r.arrived && r.count === 1, r);
  c.ok("the cart's run: the camera rides with it, cuts to the chamber, the hero is there, the crash is slowed",
    ["mine-cart-run", "mine-boulder"].every(x => r.scenes.includes(x)) && r.run.cut && r.run.heroIn && r.hero[0] > 123 && r.hero[0] < 126, { scenes: r.scenes, run: r.run, hero: r.hero });
  c.ok("the cart hits the boulder before its stop and knocks it to the wall, clear of the frame and of his way out",
    r.cartAtHit[0] < bm_cartStop && r.cartAtHit[1] === "rolling" && r.boulder.state === "rest" && r.boulder.frame > 0.8 && r.boulder.l < -4.5 && r.boulder.wall > 2 && r.cart === "arrived",
    { cartAtHit: r.cartAtHit, boulder: r.boulder, cart: r.cart });
  c.ok("rescue uses the chamber framing", r.shot === "rescue", r);
  c.ok("DK clears exactly three rock columns on separate hits",
    r.strikes.map(x => x.hits).join() === "0,1,2,3" &&
    r.strikes.map(x => x.rocks).join() === "9,6,3,0" &&
    r.strikes.map(x => x.blocked).join() === "true,true,true,false", r.strikes);
  c.ok("DK alternates arms, then strikes with both",
    r.strikes.length === 4 && r.strikes[1].arms[0] < -1.2 && r.strikes[1].arms[1] > -0.5 &&
    r.strikes[2].arms[1] < -1.2 && r.strikes[2].arms[0] > -0.5 &&
    r.strikes[3].arms.every(a => a < -1.2), r.strikes);
  c.ok("Detached rocks remain moving at impact and elbows extend", r.strikes.slice(1).every(x => x.moving >= 3 && x.elbows.some(a => a < 0.25)), r.strikes);
  if (!process.argv.includes("--code-models")) c.ok("DK GLB has finite posed geometry and no extreme triangle stretching", skinSamples.every(x => x.meshes > 0 && x.edges > 0 && x.invalid === 0 && x.maxRatio < 5), skinSamples);
  c.ok("DK clears the rubble and walks out", r.rubbleGone && (r.dk === "walk" || r.dk === "waiting"), r);
  who = await lines("mine-freed");
  c.ok("after the release the three of them talk", who.length === 6 && ["ape", "hero", "brother"].every(w => who.includes(w)), who);
  who = await lines("mine-dig");
  c.ok("the dig: the brother, the hero and the ape take the rocks off his elbow together",
    who.length === 6 && ["ape", "hero", "brother"].every(w => who.includes(w)), who);
  const moved = r.pile.filter(k => k.kind !== "stay");
  const overlaps = [];
  moved.forEach((a, i) => r.pile.forEach((b, j) => {
    if (j <= r.pile.indexOf(a) || Math.abs(a.bottom - b.bottom) > 0.6) return;
    const d = Math.hypot(a.s - b.s, a.l - b.l);
    if (d < 0.8 * (a.r + b.r)) overlaps.push([i, j, +d.toFixed(2)]);
  }));
  c.ok("the pile: every rock that moved lies on the floor (or on the pile), none on another, none in the way under the frame",
    moved.every(k => k.state === "rest" && (k.to[2] !== undefined || Math.abs(k.bottom) < 0.05)) && !overlaps.length &&
    !moved.some(k => k.s > 125.5 && k.s < 131 && k.l > -2.4), { moved: moved.map(k => [k.kind, k.state, k.s, k.l, k.bottom]), overlaps });
  const B = r.beams, post = e => e && Math.abs(e[0].overFloor) < 0.05 && Math.abs(e[1].underCap) < 0.05;
  c.ok("the frame: both posts stand from floor to cap, the cap lies on them against the roof, the cart is empty",
    post(B.a) && post(B.b) && B.cap && Math.abs(B.cap.underRoof) < 0.06 && B.cargo.every(v => !v) && B.posts.every(Boolean), B);
  c.ok("under the frame the way is open, and the posts are in the way", B.passage.join() === "false,true,true", B.passage);
  const under = await page.evaluate(() => {                     // and he really walks in, past the end of the cart
    const d = window.__dbg, bm = d.BasaltMines.debug, me = () => bm.coordsOf(P.pos);
    for (let i = 0; i < 1200 && Drama.locked; i++) d.step(1);
    d.place(129.9, 1.6, bm.floorH(129.9) + 0.1); d.step(10);
    const way = bm.worldPos(129.4, -2.1, bm.floorH(129.4)).sub(bm.worldPos(129.9, 1.6, bm.floorH(129.9))).normalize(); let l = 9;
    for (let f = 0; f < 90; f++) { camDir.copy(way).addScaledVector(P.up, -way.dot(P.up)).normalize(); keys.KeyW = true; d.step(1); l = Math.min(l, me().l); }
    keys.KeyW = false; return { l, locked: Drama.locked };
  });
  c.ok("he walks in under it with the real input", under.l < -1.6, under);

  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug;
    d.place(140, 0, bm.floorH(140) + 0.05); d.keys.KeyW = true; d.step(60 * 3); d.keys.KeyW = false;
    const passed = bm.coordsOf(d.P.pos).s;
    d.place(154, 0, bm.terrainH(154, 0) + 0.05);
    const seen = new Set();
    for (let i = 0; i < 60 * 6; i++) { d.step(1); seen.add(bm.jr); }
    return { passed, jr: [...seen], gate: bm.gateOpen, count: bm.rescueCount };
  });
  c.ok("the exit tunnel is open after the rescue", r.passed > 145, r);
  c.ok("the young villain appears at the pad, aims and flies off", r.jr.includes("aim") && r.jr.includes("leave"), r);
  c.ok("the gate opens after the villain leaves", r.gate === true && r.count === 1, r);
  await shot("gate");
  await ev(() => {
    for (let i = 0; i < 240 && Drama.locked; i++) window.__dbg.step(1);
  });

  // ---------- camera in the mine ----------
  const spots = [[66, 0], [75, -6.5], [90, 0], [104, 0], [112, -4], [129, 0], [53, -14], [45, 0]];
  const camFails = [];
  for (const [s, l] of spots) for (const [pitch, zoom] of [[0.1, 16], [0.1, 4.5], [1.15, 16], [0.38, 9.15]]) {
    const q = await ev(([s, l, pitch, zoom]) => {
      const d = window.__dbg, bm = d.BasaltMines.debug;
      // Keep the test at the chosen camera spot even inside the beetle's arena.
      d.setInvuln(2);
      d.place(s, l, bm.terrainH(s, l) + 0.05); d.setCam(pitch, zoom);
      d.step(90);
      const cam = d.cam, f = d.camFloor;
      return { cam, f, above: f.h - f.floor, ok: f.h - f.floor > 0.15 && cam.dist <= zoom + 1.3 + 0.05 };
    }, [s, l, pitch, zoom]);
    if (!q.ok) camFails.push({ s, l, pitch, zoom, above: +q.above.toFixed(2), dist: +q.cam.dist.toFixed(2) });
  }
  await ev(() => window.__dbg.setCam(0.38, 9.15));
  c.ok("camera stays above the ground and within zoom in the mine (32 spots)", camFails.length === 0, camFails);

  r = await ev(() => {
    const d = window.__dbg, bm = d.BasaltMines.debug, L = bm.layout;
    d.place(L.gate.s - 3, 0, 0.05); d.keys.KeyW = true;
    for (let i = 0; i < 300 && d.state === "PLAYING"; i++) d.step(1);
    d.keys.KeyW = false;
    return d.state;
  });
  c.ok("the gate launches to the next planet", r === "PLANET_TRANSITION", r);

  // on the way out the young villain strikes: the hero lands painted (the opening of star 3)
  // The flight is stepped here at 60 per second, as in drama-check: waiting in real time
  // left a slow CI runner still mid-flight after 30 s (the check failed with every stage seen).
  r = await ev(() => {
    const d = window.__dbg, stages = new Set();
    for (let i = 0; i < 60 * 120 && d.state === "PLANET_TRANSITION"; i++) {
      updateTransition(1 / 60); Drama.tick(1 / 60);
      if (d.transition) stages.add(d.transition.ambush);
    }
    return { state: d.state, planet: d.active.name, painted: d.painted, stages: [...stages] };
  });
  c.ok("the villain's paint hits the hero during the flight", r.state === "PLAYING" && r.painted === true && r.stages.includes(3), r);

  r = await ev(() => window.__steep);
  c.ok("scenes on star 2: the camera never looks down more than 35 degrees", Object.keys(r).length > 5 && Object.values(r).every(p => p < 35), r);

  c.ok("no page errors", h.errors.length === 0, h.errors);
  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})();
