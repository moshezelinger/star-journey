"use strict";
// Sounds, footprints and Bowser's two new attacks (issue #34).
//   node tools/sound-check.js
// Part 1 renders every recipe of js/sfx.js without a speaker (OfflineAudioContext) and measures
// it: not silent, no clipping, bigger bodies louder and lower, harder landings louder.
// Part 2 plays the stars and reads Sfx.log: the right sound, on the right ground, at the right
// moment. Part 3 runs the fire rain and the fissure stomp against a hero who stays and one who
// steps aside. Nothing here says how it sounds to a person: that needs ears (tools/soundboard.html).
const H = require("./harness");

(async () => {
  const c = H.checker("sound-check");
  const h = await H.open();
  const ev = (fn, arg) => h.page.evaluate(fn, arg);

  // ---------- 1. every recipe, rendered ----------
  const R = await ev(async () => {
    const opts = {
      step: { surface: "rock" }, jump: { surface: "grass" }, land: { speed: 10, surface: "dirt" }, hurt: {}, bump: {}, punch: {}, powerPunch: {},
      hit: {}, rockBreak: {}, rockClink: {}, clang: {}, lever: {}, brake: {}, creak: {}, coin: {}, spring: {}, launch: {}, click: {}, gate: {},
      chime: {}, roar: { size: 3.5 }, fire: {}, boom: {}, bossHit: {}, whistle: { dur: 0.9 }, geyser: {}, crack: {}, chirp: {}, alert: {},
      tongue: {}, flutter: {}, dash: {}, splash: { surface: "lava" }, woodBreak: {}, swoosh: { size: 3 }, thud: {}, windup: {}, spit: {}, chomp: {},
      snort: { size: 3.5 }, inhale: {}, rail: {}, pebble: {}, drip: {}, croak: {}, pop: {}
    };
    const out = {};
    for (const name of Object.keys(Sfx.recipes)) {
      const r = await Sfx.render(name, opts[name] || {}, 2.5);
      out[name] = r ? { peak: r.peak, rms: r.rms, len: r.len } : null;
    }
    // size: the same step on rock for the mushroom friend, the hero, the big ape and Bowser
    const lowShare = (r) => {           // share of the energy below ~200 Hz (one-pole low-pass)
      let y = 0, lo = 0, all = 0; const a = 1 - Math.exp(-2 * Math.PI * 200 / r.rate);
      for (const x of r.data) { y += a * (x - y); lo += y * y; all += x * x; }
      return all ? lo / all : 0;
    };
    const sizes = {};
    for (const s of [0.7, 1, 2.2, 3.5]) { const r = await Sfx.render("step", { surface: "rock", size: s }, 2.5); sizes[s] = { rms: r.rms, peak: r.peak, low: +lowShare(r).toFixed(3) }; }
    const land = {};
    for (const v of [5, 12, 20]) { const r = await Sfx.render("land", { surface: "dirt", speed: v }, 2); land[v] = r.rms; }
    // each ground: the step's spectrum in six octave bands (100 Hz to 8 kHz, dB of the total), and the
    // smallest average gap between two grounds
    const cuts = [100, 250, 500, 1000, 2000, 4000, 8000];
    const bands = (r) => {
      const lps = cuts.map(f => ({ a: 1 - Math.exp(-2 * Math.PI * f / r.rate), y: 0 })), e = new Array(cuts.length - 1).fill(0);
      for (const x of r.data) { for (const l of lps) l.y += l.a * (x - l.y); for (let i = 0; i < e.length; i++) { const b = lps[i + 1].y - lps[i].y; e[i] += b * b; } }
      const tot = e.reduce((a, b) => a + b, 0);
      return e.map(v => 10 * Math.log10(v / tot + 1e-9));
    };
    const ks = ["grass", "dirt", "rock", "mud", "wood", "ash", "water"], spec = {};
    for (const k of ks) spec[k] = bands(await Sfx.render("step", { surface: k }, 1));
    let closest = null;
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
      const d = spec[ks[i]].reduce((a, x, n) => a + Math.abs(x - spec[ks[j]][n]), 0) / spec[ks[i]].length;
      if (!closest || d < closest.d) closest = { pair: ks[i] + "/" + ks[j], d: +d.toFixed(2) };
    }
    const surf = { closest, high: Object.fromEntries(ks.map(k => [k, +(spec[k][4] + spec[k][5]).toFixed(1)])) };
    return { out, sizes, land, surf, missing: Object.keys(Sfx.recipes).filter(k => !(k in opts)) };
  });
  const bad = Object.entries(R.out).filter(([k, r]) => !r || r.peak < 0.02 || r.peak > 0.99);
  c.ok("every recipe sounds (peak above 0.02) and never clips (below 0.99), " + Object.keys(R.out).length + " recipes", bad.length === 0, bad.length ? bad : { quietest: Object.entries(R.out).sort((a, b) => a[1].peak - b[1].peak)[0], loudest: Object.entries(R.out).sort((a, b) => b[1].peak - a[1].peak)[0] });
  c.ok("the test covers every recipe", R.missing.length === 0, R.missing);
  const sz = [0.7, 1, 2.2, 3.5].map(s => R.sizes[s]);
  c.ok("a bigger body's step is louder (mushroom friend < hero < big ape < Bowser)", sz[0].rms < sz[1].rms && sz[1].rms < sz[2].rms && sz[2].rms < sz[3].rms, R.sizes);
  c.ok("a bigger body's step is lower (more of it below 200 Hz)", sz[0].low < sz[1].low && sz[1].low < sz[2].low && sz[2].low <= sz[3].low + 0.02, R.sizes);
  c.ok("a harder landing is louder (5, 12, 20 units/s)", R.land[5] < R.land[12] && R.land[12] < R.land[20], R.land);
  c.ok("each ground has a step of its own (every two grounds 1.2 dB apart on average over six octave bands)", R.surf.closest.d >= 1.2, R.surf.closest);
  const dull = Object.entries(R.surf.high).sort((a, b) => a[1] - b[1]).slice(0, 2).map(x => x[0]).sort().join(",");
  c.ok("grass is the brightest step (2 to 8 kHz), mud and the wooden planks the two dullest", Object.values(R.surf.high).every(x => x <= R.surf.high.grass) && dull === "mud,wood", R.surf.high);

  // ---------- 2. in the game ----------
  // star 1: grass and dirt in the meadow, wood on the bridge; jump, landings by height, a wall, a hit
  let r = await ev(() => {
    const d = window.__dbg, mark = () => Sfx.seq, since = (m) => Sfx.log.filter(e => e.n > m);
    const walk = (s, l, h, frames) => { d.place(s, l, h); d.step(30); const m = mark(); d.keys.KeyW = true; d.step(frames); d.keys.KeyW = false; d.step(5); return since(m); };
    const meadow = walk(2, 0, 0.4, 90), side = walk(2, 8, 0.4, 60), bridge = walk(86, 0, 0.8, 50);
    const fall = (h) => { d.place(6, 0, h); const m = mark(); for (let i = 0; i < 200 && !(since(m).some(e => e.name === "land")); i++) d.step(1); return since(m).find(e => e.name === "land"); };
    const low = fall(1.2), high = fall(9);
    let m = mark(); d.place(4, 0, 0.3); d.step(20); d.jump(); d.step(80); const jumped = since(m).map(e => e.name);
    // run into the crate at s 22
    d.place(17, 0, 0.3); d.step(20); m = mark(); d.keys.KeyW = true; d.step(60); d.keys.KeyW = false; const bumped = since(m).filter(e => e.name === "bump");
    // a hit on the hero
    d.health = 3; d.setInvuln(0); m = mark();
    hurtWind(new THREE.Vector3(1, 0, 0)); const flash = document.getElementById("hitFlash").classList.contains("on");
    const hurt = since(m).filter(e => e.name === "hurt");
    d.health = 3; d.setInvuln(0);
    const prints = Footprints.count();
    // wait at the landing, out of the walker's sight, so nothing knocks him down and leaves new prints
    d.place(-8, 0, 0.2); for (let i = 0; i < 60 * 14; i++) { d.setInvuln(1); d.step(1); }
    const printsLater = Footprints.count();
    return {
      meadow: [...new Set(meadow.filter(e => e.name === "step").map(e => e.surface))], meadowSteps: meadow.filter(e => e.name === "step").length,
      side: [...new Set(side.filter(e => e.name === "step").map(e => e.surface))],
      bridge: [...new Set(bridge.filter(e => e.name === "step").map(e => e.surface))],
      low: low && low.speed, high: high && high.speed, jumped, bumped: bumped.length, hurt: hurt.length, flash, prints, printsLater, wind: Sfx.loops().amb || 0
    };
  });
  c.ok("star 1: steps on the dirt path, about 6 a second at a run", r.meadow.includes("dirt") && r.meadowSteps >= 7 && r.meadowSteps <= 13, r);
  c.ok("star 1: steps on the grass beside the path", r.side.includes("grass"), r.side);
  c.ok("star 1: steps on the bridge are wood", r.bridge.includes("wood"), r.bridge);
  c.ok("a jump sounds, then its landing", r.jumped.indexOf("jump") >= 0 && r.jumped.lastIndexOf("land") > r.jumped.indexOf("jump"), r.jumped);
  c.ok("a landing from higher up hits harder (impact speed in the log)", r.low && r.high && r.high > r.low * 1.8, { low: r.low, high: r.high });
  c.ok("running into the crate makes one bump", r.bumped === 1, r.bumped);
  c.ok("a hit on the hero sounds and flashes the screen edges red", r.hurt === 1 && r.flash, r);
  c.ok("walking leaves footprints, and they fade", r.prints > 4 && r.printsLater === 0, { prints: r.prints, later: r.printsLater });
  c.ok("star 1: the wind blows over the meadow", r.wind > 0.05, r.wind);

  // star 2: rock in the mine, stones rumbling where they are, the cart on its rails, the switch lever
  r = await ev(() => {
    const d = window.__dbg, f = d.BasaltMines.debug, mark = () => Sfx.seq, since = (m) => Sfx.log.filter(e => e.n > m);
    window.goToStar(1); d.step(200); updatePlanetDetail();
    d.place(70, 0, f.floorH(70) + 0.3); d.step(20);
    let m = mark(); d.keys.KeyW = true; d.step(40); d.keys.KeyW = false;
    const surf = [...new Set(since(m).filter(e => e.name === "step").map(e => e.surface))];
    // stones: stand in an alcove-free spot under the first monkey and watch a wave come
    let loudest = 0, withStones = 0;
    for (let i = 0; i < 60 * 5; i++) {
      d.setInvuln(2); d.place(70, -5.5, f.floorH(70) + 0.3); d.step(1);
      const L = Sfx.loops(); if (f.stones.length) { withStones++; loudest = Math.max(loudest, L.stone0 || 0); }
    }
    const pebbles = since(m).filter(e => e.name === "pebble").length, drips = since(m).filter(e => e.name === "drip").length, caveHum = Sfx.loops()["amb-cave"] || 0;
    d.place(20, 0, 0.3); for (let i = 0; i < 60 * 3; i++) d.step(1);
    const quiet = Object.keys(Sfx.loops()).filter(k => k.startsWith("stone")).length;
    // the switch: walk up to Luigi
    f.luigiReady(); d.place(f.layout.luigi.s - 4, f.layout.luigi.l, f.floorH(110) + 0.3); d.step(10);
    m = mark(); d.place(f.layout.luigi.s - 1.5, f.layout.luigi.l, f.layout.floorTop + 0.3); d.step(30);
    const lever = since(m).filter(e => e.name === "lever").length;
    // the cart: let it roll down the straight track
    f.setSwitch(true); f.state.cart.state = "rolling"; f.state.cart.v = 3; m = mark();
    let cartLoud = 0;
    for (let i = 0; i < 60 * 3; i++) { d.setInvuln(2); d.place(108, 4, f.floorH(108) + 0.3); d.step(1); cartLoud = Math.max(cartLoud, Sfx.loops().cart || 0); }
    const rails = since(m).filter(e => e.name === "rail").length;
    return { surf, loudest, withStones, pebbles, quiet, lever, cartLoud, rails, cartState: f.cart.state, drips, caveHum };
  });
  c.ok("star 2: steps in the mine are rock", r.surf.includes("rock"), r.surf);
  c.ok("star 2: the mine hums and drops of water fall around the hero", r.caveHum > 0 && r.drips >= 1, r);
  c.ok("star 2: rolling stones rumble while they are on the track, with grit", r.withStones > 30 && r.loudest > 0.1 && r.pebbles > 3, r);
  c.ok("star 2: the rumble stops when no stone is near", r.quiet === 0, r.quiet);
  c.ok("star 2: the switch lever clunks", r.lever === 1, r.lever);
  c.ok("star 2: the rolling cart rumbles and clicks over the rail joints", r.cartLoud > 0.1 && r.rails > 4, r);

  // star 3 and 4: mud, ash; the characters step by their size; Bowser's steps
  r = await ev(() => {
    const d = window.__dbg, mark = () => Sfx.seq, since = (m) => Sfx.log.filter(e => e.n > m);
    const walk = (frames) => { const m = mark(); d.keys.KeyW = true; for (let i = 0; i < frames; i++) { d.step(1); Characters.update(1 / 60); } d.keys.KeyW = false; return since(m).filter(e => e.name === "step"); };
    window.goToStar(2); d.step(200); updatePlanetDetail(); d.place(4, 0, 0.4); d.step(20);
    const swamp = [...new Set(walk(40).map(e => e.surface))];
    let am = mark(); d.step(60 * 10);
    const frogs = since(am).filter(e => e.name === "croak").length;
    window.goToStar(3); d.step(200); updatePlanetDetail(); d.place(2, 0, 1); d.step(20);
    const rim = [...new Set(walk(30).map(e => e.surface))];
    am = mark(); d.step(60 * 8);
    const pops = since(am).filter(e => e.name === "pop").length, lava = Sfx.loops().amb || 0;
    // into the lava between two bridges: a splash, then back to the flag
    am = mark(); d.place(30, 4.5, 0.6); for (let i = 0; i < 120; i++) d.step(1);
    const intoLava = since(am).filter(e => e.name === "splash").map(e => e.surface);
    // the friends walk down to the crater with the hero: their steps, by size
    const f = d.FurnaceMoon.debug;
    f.skipToBowser(); d.place(86, 0, 0.2);
    // a longer walk for every friend, so each of them takes a few steps before the villain lands
    for (const k in f.state.friendAt) { const l = (k === "dk" || k === "yoshi") ? 4 : -4; f.state.friendAt[k] = { s: 62, l, path: [[95, l]] }; }
    let m = mark();
    for (let i = 0; i < 60 * 3; i++) { d.setInvuln(2); d.step(1); Characters.update(1 / 60); }
    const friendSteps = since(m).filter(e => e.name === "step" && e.d > 0);
    for (let i = 0; i < 60 * 10 && f.cages.some(x => x === "none"); i++) { d.setInvuln(2); d.step(1); }
    d.step(120);
    // Bowser charges: heavy steps
    for (let i = 0; i < 600 && f.bowser.state !== "idle"; i++) { d.setInvuln(2); d.step(1); }
    m = mark(); f.setBowser("snort");
    for (let i = 0; i < 60 * 3; i++) { d.setInvuln(2); d.place(96, -6, 0.3); d.step(1); }
    const bw = since(m);
    return {
      swamp, rim, frogs, pops, lava, intoLava, sizes: [...new Set(friendSteps.map(e => +e.size.toFixed(2)))].sort((a, b) => a - b),
      bowserSteps: bw.filter(e => e.name === "step" && e.size >= 3.5).length, snort: bw.some(e => e.name === "snort"), roar: bw.some(e => e.name === "roar")
    };
  });
  c.ok("star 3: steps in the swamp are mud", r.swamp.includes("mud"), r.swamp);
  c.ok("star 4: steps on the rim are ash", r.rim.includes("ash"), r.rim);
  c.ok("star 4: falling into the lava splashes and hisses", r.intoLava.includes("lava"), r.intoLava);
  c.ok("star 3: frogs croak in the swamp; star 4: the lava rumbles and bursts", r.frogs >= 1 && r.pops >= 1 && r.lava > 0.05, { frogs: r.frogs, pops: r.pops, lava: r.lava });
  c.ok("the friends step with sizes of their own (at least three)", r.sizes.length >= 3, r.sizes);
  c.ok("Bowser snorts, roars and charges with heavy steps", r.snort && r.roar && r.bowserSteps >= 3, r);

  // ---------- 3. Bowser's two new attacks ----------
  r = await ev(() => {
    const d = window.__dbg, f = d.FurnaceMoon.debug, A = f.layout.arena;
    const run = (state, at, dodge) => {
      for (let i = 0; i < 900 && f.bowser.state !== "idle"; i++) { d.setInvuln(1); d.step(1); }
      d.health = 3; d.setInvuln(0); f.state.shieldT = 0; d.keys.KeyW = false;
      d.place(at[0], at[1], f.terrainH(at[0], at[1]) + 0.05); d.step(2);
      f.setBowser(state);
      const m = Sfx.seq;
      let hurt = false, frames = 0;
      for (let i = 0; i < 60 * 9; i++) {
        f.state.shieldT = 0;
        if (dodge) dodge(i);
        d.step(1); frames++;
        if (d.health < 3) { hurt = true; break; }
        if (f.bowser.state === "idle" && i > 30) break;
      }
      d.keys.KeyW = false;
      const names = Sfx.log.filter(e => e.n > m).map(e => e.name);
      const power = Sfx.log.filter(e => e.n > m && e.name === "hurt").map(e => e.power);
      return { hurt, frames, end: f.bowser.state, sounds: [...new Set(names)], power };
    };
    const awayFromMarks = () => {
      const marks = (f.state.rain || []).filter(o => !o.fell), P = f.coordsOf(d.P.pos);
      let near = null, nd = 99;
      for (const o of marks) { const dd = Math.hypot(o.s - P.s, o.l - P.l); if (dd < nd) { nd = dd; near = o; } }
      if (near && nd < 3.2) { const ds = P.s - near.s, dl = P.l - near.l, n = Math.hypot(ds, dl) || 1; d.camDir.copy(f.worldPos(P.s + ds / n * 3, P.l + dl / n * 3, 0).sub(d.P.pos).normalize()); d.keys.KeyW = true; }
      else d.keys.KeyW = false;
    };
    let seen = 0, stepT = 0;
    const sidestep = () => {
      const st = f.bowser.stamps || 0;
      if (st > seen) { seen = st; stepT = 22; }
      if (stepT > 0) {
        stepT--;
        const P = f.coordsOf(d.P.pos), B = f.bowser, ds = P.s - B.s, dl = P.l - B.l, n = Math.hypot(ds, dl) || 1;
        d.camDir.copy(f.worldPos(P.s + dl / n * 3, P.l - ds / n * 3, 0).sub(d.P.pos).normalize()); d.keys.KeyW = true;
      } else d.keys.KeyW = false;
    };
    const rainStay = run("rear", [A.s - 7, 0]);
    const rainDodge = run("rear", [A.s - 7, 0], awayFromMarks);
    const quakeStay = run("stomp", [A.s - 12, 0]);
    seen = 0; stepT = 0;
    const quakeDodge = run("stomp", [A.s - 12, 0], sidestep);
    return { rainStay, rainDodge, quakeStay, quakeDodge, prints: Footprints.count() };
  });
  c.ok("fire rain: marks first, then fireballs that whistle and burst; it hits a hero who stays", r.rainStay.hurt && ["whistle", "fire"].every(x => r.rainStay.sounds.includes(x)), r.rainStay);
  c.ok("fire rain: a hero who leaves the glowing circles is not hit, and the attack ends", !r.rainDodge.hurt && r.rainDodge.end === "idle", r.rainDodge);
  c.ok("fissure stomp: stamps, a crack and lava jets; it hits a hero who stays", r.quakeStay.hurt && ["crack", "geyser"].every(x => r.quakeStay.sounds.includes(x)), r.quakeStay);
  c.ok("fissure stomp: a step aside after each stamp is safe, and the attack ends", !r.quakeDodge.hurt && r.quakeDodge.end === "idle", r.quakeDodge);
  c.ok("Bowser's blows are heavy hits (hurt with power 1)", r.rainStay.power[0] === 1 && r.quakeStay.power[0] === 1, [r.rainStay.power, r.quakeStay.power]);
  c.ok("Bowser leaves scorched prints", r.prints > 0, r.prints);

  c.ok("no page errors", h.errors.length === 0, h.errors);
  const failed = c.report();
  await h.close();
  process.exit(failed ? 1 : 0);
})();
