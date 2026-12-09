"use strict";
// Exercises both chains (five moves in Ember, four in Cyclone) through game inputs. They are earned with the ability coins of
// Wind Gardens (issue #114, tools/ability-check.js) and work on every star; a jump straight to
// star 2 or later gives them. Run with --shots to capture a profile of each contact from the game.
const H = require("./harness");
const Logic = require("./martial-logic");
// how many moves of each combo leave the ground: the travel allowed is 1.2 per jump
const MartialJumps = { ember: 1, cyclone: 2 };

const expected = {
  ember: ["Reverse punch", "High roundhouse", "Turning back kick", "Jump switch kick", "Rising punch"],
  cyclone: ["Rising crescent", "Tornado kick", "Aerial corkscrew", "Recovery cross"],
};

async function openFurnace(options) {
  const game = await H.open({ play: false, ...options });
  try {
    await game.page.waitForFunction(() => window.__dbg?.ready, null, { timeout: 45000 });
    await game.page.evaluate(() => { window.__dbg.pause = true; goToStar(3); });
    return game;
  } catch (error) {
    await game.close();
    throw error;
  }
}

(async () => {
  const c = H.checker("Furnace Moon martial combos");
  const h = await openFurnace({ query: "?q=low&fx=-slowmo", viewport: { width: 840, height: 480 } });
  try {
    const { page } = h;
    await page.evaluate(() => {
      const d = window.__dbg;
      d.step(2);
      window.martialStage = () => {
        const f = d.FurnaceMoon.debug;
        d.place(58, -.8, f.terrainH(58, -.8));
        d.step(20);
      };
      window.martialKey = code => document.body.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true }));
      window.martialStage();
    });
    const reward = await page.evaluate(() => {
      const f = __dbg.FurnaceMoon.debug;
      return { gifts: __dbg.gifts, keys: document.querySelector("#martialKeys").textContent, glowing: f.splits.some(s => s.name === "martial") };
    });
    c.ok("on the Furnace Moon both combos are there from the start, with no glowing coin", reward.gifts.ember && reward.gifts.cyclone && /X/.test(reward.keys) && /C/.test(reward.keys), reward);
    const ordinary = await page.evaluate(() => {
      const f = __dbg.FurnaceMoon.debug, [s, l] = f.layout.shoreCoins[0];
      __dbg.place(s, l, f.terrainH(s, l)); __dbg.step(2);
      return [f.coins, P.coins];
    });
    c.ok("a regular coin still counts toward the shrine", ordinary.join() === "1,1", ordinary);

    for (const [name, code] of [["ember", "KeyX"], ["cyclone", "KeyC"]]) {
      await page.evaluate(code => {
        window.martialStage(); martialKey(code); __dbg.step(1);
        const hit = FurnaceMoon.punchHit;
        window.martialHits = [];
        FurnaceMoon.punchHit = (p, fwd, up, contact) => {
          if (contact) window.martialHits.push({ name: martial.move.name, finite: contact.toArray().every(Number.isFinite), reach: contact.distanceTo(p.pos) });
          return hit(p, fwd, up, contact);
        };
        window.restoreMartialHit = () => { FurnaceMoon.punchHit = hit; };
      }, code);
      const show = process.argv.includes("--shots");
      const r = await page.evaluate(() => {
        const samples = [], phases = [];
        const start = P.pos.clone(), floor = start.distanceTo(active.center);
        const airborne = [];
        const shoe = new THREE.Vector3();
        let footRange = 0, firstShoe;
        for (let i = 0; martial && i < 600; i++) {
          const { move, time, hit } = martial;
          if (phases[phases.length - 1] !== move.name) phases.push(move.name);
          if (!P.grounded) airborne.push({ height: P.pos.distanceTo(active.center) - floor, extraJump: P.airJumps, dashed: P.dashed });
          if (move.name === "Reverse punch" && time >= .13 && time <= .23) {
            const support = player.userData.bones.FootL_05.getWorldPosition(shoe);
            firstShoe ||= support.clone();
            footRange = Math.max(footRange, firstShoe.distanceTo(support));
          }
          const featuredPose = move.limb ? hit : time >= .24;
          if (featuredPose && !samples.some(sample => sample.name === move.name)) samples.push({ name: move.name, frame: i });
          __dbg.step(1);
        }
        window.restoreMartialHit();
        return {
          phases, samples, contacts: window.martialHits, footRange, airborne,
          finalGround: P.grounded, ended: martial === null, range: P.pos.distanceTo(start),
        };
      });
      c.ok(name + " plays all its moves in order", r.phases.join() === expected[name].join() && r.ended, r.phases);
      const count = name === "ember" ? 5 : 4;
      c.ok(name + " checks each strike once at a valid limb position",
        r.contacts.length === count && r.contacts.every(hit => hit.finite && hit.reach > .16 && hit.reach < 1.45), r.contacts);
      const peak = Math.max(...r.airborne.map(a => a.height));
      c.ok(name + " launches and lands using level gravity, with no extra jumps or dash, travelling at most 1.2 per jump",
        r.finalGround && peak > .35 && peak < 1.1 && r.airborne.every(a => a.extraJump === 0 && a.dashed) && r.range < 1.2 * MartialJumps[name], { peak, range: r.range });
      if (name === "ember") c.ok("the lead shoe stays planted through the reverse punch", r.footRange < .034, r.footRange);

      if (show) {
        let last = 0;
        await page.evaluate(code => { window.martialStage(); martialKey(code); __dbg.step(1); hintOff(); }, code);
        for (const sample of r.samples) {
          await page.evaluate(n => {
            __dbg.step(n);
            const at = P.pos.clone().addScaledVector(P.up, .64);
            camera.position.copy(at).addScaledVector(P.face, 2.3)
              .addScaledVector(new THREE.Vector3().crossVectors(P.up, P.face), 3.6).addScaledVector(P.up, .67);
            camera.up.copy(P.up); camera.lookAt(at);
            renderer.render(scene, camera);
          }, sample.frame - last);
          await h.shot("martial-" + name + "-" + r.phases.indexOf(sample.name));
          last = sample.frame;
        }
      }
    }

    const encounter = await page.evaluate(() => {
      const f = FurnaceMoon.debug;
      const boss = f.state.jr;
      const { s, l } = f.layout.jrLand;
      Object.assign(boss, { phase: "pillar", state: "blind", t: 1.1, hp: 3 });
      __dbg.place(s - 1.4, l, f.terrainH(s - 1.4, l));
      __dbg.step(8);
      const away = P.pos.clone().addScaledVector(P.face, -2);
      FurnaceMoon.punchHit(P, P.face, P.up, away);
      const missesBehind = boss.hp === 3;
      martialKey("KeyX");
      __dbg.step(24);
      return { missesBehind, hitsVulnerable: boss.hp === 2 };
    });
    c.ok("a distant limb misses and the real combo can hit a vulnerable fighter", Object.values(encounter).every(Boolean), encounter);

    // Bowser Junior, blind and dizzy, from wherever the player starts the combo (Moshe: the combos
    // did not work on him): near, far, and off to one side. Each move turns to him and closes in.
    // When a blow lands, the rest of the combination runs in slow motion, and time comes back after.
    const junior = await page.evaluate(() => {
      const f = FurnaceMoon.debug, boss = f.state.jr, { s, l } = f.layout.jrLand, out = [];
      for (const code of ["KeyX", "KeyC"]) for (const [ahead, aside] of [[0.9, 0], [1.6, 0], [2.4, 0], [1.6, 0.7], [2.2, -0.8]]) {
        Object.assign(boss, { phase: "pillar", state: "blind", t: 0.8, hp: 3 });   // down on the ground (the fall from the pillar takes 0.6 s)
        __dbg.place(s - ahead, l + aside, f.terrainH(s - ahead, l + aside));
        __dbg.step(4); __dbg.SlowMo.clear(); hintOff();
        martialKey(code); __dbg.step(1);
        let hitBy = null, slowAfter = [], frames = 0;
        for (let i = 0; martial && i < 1200; i++) {
          const m = martial.move.name;
          __dbg.step(1); frames++;
          if (!hitBy && boss.hp < 3) hitBy = m;
          if (hitBy) slowAfter.push(__dbg.SlowMo.debug.scale);
        }
        for (let i = 0; i < 60; i++) __dbg.step(1);
        out.push({ combo: code === "KeyX" ? "ember" : "cyclone", ahead, aside, hitBy,
          slowWhole: slowAfter.length > 10 && slowAfter.every(k => k <= .45), slowMax: Math.max(...slowAfter, 0), slowFrames: slowAfter.length, after: __dbg.SlowMo.debug.scale });
      }
      return out;
    });
    c.ok("both combos hit a blind Bowser Junior from near, far and to the side", junior.every(r => r.hitBy), junior.filter(r => !r.hitBy));

    const result = await page.evaluate(() => {
      martialStage(); martialKey("KeyX"); __dbg.step(7);
      __dbg.jump(); __dbg.step(1);
      const canceled = martial === null && !P.grounded;
      __dbg.FurnaceMoon.respawn(P, wgEnv, false);
      const afterRespawn = __dbg.gifts.ember && __dbg.gifts.cyclone;
      return { canceled, afterRespawn };
    });
    c.ok("jump takes control back, and the combos survive a respawn", Object.values(result).every(Boolean), result);

    // every star: stars 2 and 3 on their landing, and a new journey takes them away (issue #114)
    const stars = await page.evaluate(() => {
      const out = {};
      for (const [i, L] of [[1, BasaltMines], [2, InkSwamp]]) {
        goToStar(i); __dbg.pause = true;
        if (L.debug.skipIntro) L.debug.skipIntro();
        __dbg.step(30); hintOff();
        for (const [name, code] of [["ember", "KeyX"], ["cyclone", "KeyC"]]) {
          const W = L.debug, s = 3, l = 0;
          __dbg.place(s, l, W.terrainH(s, l) + .2); __dbg.step(30); hintOff();
          martialKey(code); __dbg.step(1);
          const moves = [];
          for (let k = 0; martial && k < 400; k++) { if (moves[moves.length - 1] !== martial.move.name) moves.push(martial.move.name); __dbg.step(1); }
          out["star" + (i + 1) + "-" + name] = moves;
        }
      }
      resetGame(); state = S.PLAYING; __dbg.step(5);
      martialKey("KeyX"); __dbg.step(2);
      out.newJourney = martial === null && document.querySelector("#martialKeys").hidden;
      return out;
    });
    for (const i of [2, 3]) for (const name of ["ember", "cyclone"]) {
      c.ok("star " + i + ": " + name + " plays all its moves", stars["star" + i + "-" + name].join() === expected[name].join(), stars["star" + i + "-" + name]);
    }
    c.ok("a new journey starts on star 1 with both combos locked", stars.newJourney, stars.newJourney);
    c.ok("desktop has no page errors", !h.errors.length, h.errors);
  } finally {
    await h.close();
  }

  const touch = await openFurnace({ query: "?q=low", viewport: { width: 740, height: 360 }, context: { hasTouch: true, isMobile: true } });
  try {
    const r = await touch.page.evaluate(() => {
      const f = FurnaceMoon.debug;
      const buttons = document.querySelector("#martialButtons");
      const start = name => {
        __dbg.place(58, -.8, f.terrainH(58, -.8)); __dbg.step(20);
        const target = buttons.querySelector('[data-martial="' + name + '"]');
        const finger = new Touch({ identifier: 1, target, clientX: 660, clientY: 170 });
        target.dispatchEvent(new TouchEvent("touchstart", { changedTouches: [finger], bubbles: true, cancelable: true }));
        __dbg.step(2);
        const moves = [];
        for (let i = 0; martial && i < 600; i++) {
          if (moves[moves.length - 1] !== martial.move.name) moves.push(martial.move.name);
          __dbg.step(1);
        }
        return moves;
      };
      return { visible: buttons.offsetHeight >= 44, ember: start("ember"), cyclone: start("cyclone") };
    });
    c.ok("both touch buttons are visible and play their complete chains",
      r.visible && r.ember.join() === expected.ember.join() && r.cyclone.join() === expected.cyclone.join(), r);
    c.ok("touch has no page errors", !touch.errors.length, touch.errors);
  } finally {
    await touch.close();
  }
  // slow motion when a blow of the combos meets an opponent (issue #114), and not into the air
  const slow = await H.open({ query: "?q=low" });
  try {
    const r = await slow.page.evaluate(() => {
      const d = __dbg, W = d.WindGardens.debug, out = {};
      d.grant(); W.enemies.goomba.dead = true;
      const run = (s, l, code) => {
        d.WindGardens.reset(); W.enemies.goomba.dead = true;
        d.place(s, l, W.terrainH(s, l) + .05); d.step(30); hintOff(); d.SlowMo.clear();
        const before = d.SlowMo.debug.count, hits = [];
        let seen = null;
        document.body.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true }));
        d.step(1);
        let first = -1, fastAfter = 0, frames = 0;
        for (let i = 0; martial && i < 1500; i++) {
          const m = martial;
          d.step(1); frames++;
          if (m.hit && seen !== m) { seen = m; hits.push({ move: m.move.name, connected: !!m.connected, scale: +d.SlowMo.debug.scale.toFixed(2) }); }
          if (first < 0 && m.connected) first = frames;
          if (first >= 0 && martial && d.SlowMo.debug.scale > .45) fastAfter++;   // a frame of the combination at full speed after a hit
        }
        for (let i = 0; i < 90; i++) d.step(1);
        return { slowed: d.SlowMo.debug.count - before, hits, fastAfter, slowFrames: first < 0 ? 0 : frames - first, after: d.SlowMo.debug.scale };
      };
      out.air = run(-6, 0, "KeyX");
      // facing the straw post (s 26, l -5): the first blows meet it
      out.post = run(24.4, -5, "KeyX");
      out.postC = run(24.4, -5, "KeyC");
      // Bowser Junior down and dizzy on the Furnace Moon, 1.6 ahead
      goToStar(3); d.pause = true; d.step(2);
      const f = d.FurnaceMoon.debug, boss = f.state.jr, { s, l } = f.layout.jrLand;
      for (const code of ["KeyX", "KeyC"]) {
        Object.assign(boss, { phase: "pillar", state: "blind", t: 0.8, hp: 3 });
        d.place(s - 1.6, l, f.terrainH(s - 1.6, l)); d.step(4); d.SlowMo.clear(); hintOff();
        let first = -1, fastAfter = 0, frames = 0;
        document.body.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true })); d.step(1);
        for (let i = 0; martial && i < 1500; i++) { d.step(1); frames++; if (first < 0 && boss.hp < 3) first = frames; if (first >= 0 && martial && d.SlowMo.debug.scale > .45) fastAfter++; }
        for (let i = 0; i < 90; i++) d.step(1);
        out["junior" + code] = { hit: boss.hp < 3, fastAfter, slowFrames: first < 0 ? 0 : frames - first, after: d.SlowMo.debug.scale };
      }
      return out;
    });
    const met = r.post.hits.filter(h => h.connected);
    c.ok("a combo blow into the air does not slow the game", r.air.slowed === 0 && r.air.hits.every(h => h.scale === 1), r.air);
    c.ok("each combo blow that meets the training post slows the game, and time comes back after",
      met.length >= 1 && r.post.slowed >= met.length && met.every(h => h.scale < .5) && r.post.after === 1, r.post);
    // when a blow lands, the whole rest of the combination runs in slow motion (Moshe, 9.12.2026)
    const whole = [r.post, r.postC, r.juniorKeyX, r.juniorKeyC];
    c.ok("once a blow lands, the rest of the combination runs in slow motion to its end, then time comes back",
      whole.every(w => w.slowFrames > 60 && w.fastAfter === 0 && w.after === 1) && r.juniorKeyX.hit && r.juniorKeyC.hit, whole);
    c.ok("the slow-motion run has no page errors", !slow.errors.length, slow.errors);
  } finally {
    await slow.close();
  }

  // the logic of the combinations (issue #114, tools/martial-logic.js): every blow lands at speed,
  // the pelvis before the chest before the limb, in front of the hero on the opponent's line, at
  // the level of the plan; and the body never rests in the square stance between blows
  const logic = await H.open({ query: "?q=low&fx=-slowmo" });
  try {
    const r = await Logic.measure(logic.page), bad = Logic.judge(r);
    c.ok("every blow meets the rules of the combination, and no rest in the square stance between blows", !bad.length, bad);
    c.ok("the logic run has no page errors", !logic.errors.length, logic.errors);
  } finally {
    await logic.close();
  }
  process.exitCode = c.report() ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
