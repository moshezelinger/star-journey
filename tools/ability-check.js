"use strict";
// Ability coins on Wind Gardens (issue #114): five coins in a zone show a big coin, the big coin
// gives an ability. The oasis gives Ember, the falls Cyclone, and the hills, which open only
// after both combos, the double jump that crosses the bridge.
//   node tools/ability-check.js
// The bot walks like a player (tools/ability-bot.js): camera direction and W, no flags set.
const H = require("./harness");
const Bot = require("./ability-bot");

(async () => {
  const c = H.checker("ability coins");
  const h = await H.open({ query: "?q=low" });
  const { page } = h;
  try {
    await Bot.install(page);

    // ---- the layout: how far each coin is from the route, and from the one before ----
    const lay = await page.evaluate(() => {
      const L = __dbg.WindGardens.debug.layout;
      // the route is the path, l = 0 from s -16 to 162
      const fromRoute = (s, l) => Math.hypot(Math.max(-16 - s, s - 162, 0), l);
      return L.zones.map(z => {
        const pts = z.coins.concat([z.big]);
        return {
          zone: z.id,
          route: pts.map(p => +fromRoute(p[0], p[1]).toFixed(1)),
          steps: pts.slice(1).map((p, i) => +Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]).toFixed(1)),
          heights: pts.map(p => +__dbg.WindGardens.debug.terrainH(p[0], p[1]).toFixed(1))
        };
      });
    });
    for (const z of lay) console.log("  " + z.zone + ": from the route " + z.route.join(", ") + "; coin to coin " + z.steps.join(", ") + "; ground " + z.heights.join(", "));
    c.ok("every coin is 15 to 70 units from the route", lay.every(z => z.route.every(d => d >= 15 && d <= 70)), lay.map(z => z.route));
    c.ok("each coin is at most 25 units from the one before it", lay.every(z => z.steps.every(d => d <= 25)), lay.map(z => z.steps));

    // no tree or stone stands on a coin
    const blocked = await page.evaluate(() => {
      const W = __dbg.WindGardens.debug, L = W.layout, grp = __dbg.active.group, M = new THREE.Matrix4(), p = new THREE.Vector3(), solid = [];
      grp.updateMatrixWorld(true);
      grp.traverse(o => {
        if (!o.isInstancedMesh || o.userData.pickup) return;
        const g = o.geometry, big = (g.type === "IcosahedronGeometry" && g.parameters.radius > 0.5) || g.type === "DodecahedronGeometry";
        if (!big) return;
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); p.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld); const c = W.coordsOf(p); solid.push([c.s, c.l]); }
      });
      const out = [];
      L.zones.forEach(z => z.coins.concat([z.big]).forEach(q => {
        const t = solid.find(t => Math.hypot(t[0] - q[0], t[1] - q[1]) < 2);
        if (t) out.push({ zone: z.id, coin: q, tree: t.map(v => +v.toFixed(1)) });
      }));
      return { trees: solid.length, out };
    });
    c.ok("no tree or stone stands within 2 units of a coin", blocked.trees > 100 && !blocked.out.length, blocked.out);

    // ---- a new journey: nothing earned ----
    const fresh = await page.evaluate(() => {
      const d = __dbg;
      d.WindGardens.reset(); d.place(10, 0, 0.3); d.step(30); hintOff();
      document.body.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyX", bubbles: true })); d.step(3);
      return { gifts: d.gifts, air: d.P.airJumps, combo: martial !== null, buttons: document.querySelector("#martialButtons").hidden,
        open: d.WindGardens.debug.zones.map(z => z.open), double: document.querySelector("#doubleKeys").hidden };
    });
    c.ok("a new journey starts with no combo and no double jump on star 1",
      !fresh.gifts.ember && !fresh.gifts.cyclone && !fresh.gifts.doubleJump && fresh.air === 0 && !fresh.combo && fresh.buttons && fresh.double, fresh);
    c.ok("the oasis and the falls are open, the hills are not", fresh.open.join() === "true,true,false", fresh.open);

    // ---- without the double jump: the trench can be walked both ways, the bridge cannot be crossed ----
    const trench = await page.evaluate(() => {
      const d = __dbg;
      d.place(50, 0, 0.3); d.step(20);
      const there = __ab.walkTo(68, 0, 1);
      const back = __ab.walkTo(50, 0, 1);
      return { there: there.ok, back: back.ok };
    });
    c.ok("without the double jump the hero still crosses the training trench both ways", trench.there && trench.back, trench);

    const bridge = await page.evaluate(() => {
      const d = __dbg, W = d.WindGardens.debug, L = W.layout, edge = L.gaps[0].s0, tries = [];
      // the best moment of passage 1 (the calm begins), as a player who read the flag; then any moment
      for (const T0 of [null, 0, 1.3, 2.6, 3.9]) {
        d.WindGardens.reset(); d.place(edge - 3, 0, 0.8); d.step(20);
        if (T0 === null) { for (let k = 0; k < 60 * 20; k++) { const p = W.gustPhase(0); if (p.calm && p.ph - p.on < 0.2) break; d.step(1); } }
        else W.gustT = T0;
        d.keys.KeyW = true;
        let jumped = false, t = 0, result = "air";
        for (let k = 0; k < 60 * 6; k++) {
          const s = W.coordsOf(d.P.pos).s;
          if (!jumped && s >= edge - 0.25) { d.jump(); jumped = true; }
          if (jumped) t += 1 / 60;
          if (jumped && Math.abs(t - 0.42) < 0.009) d.jump();
          d.step(1);
          if (d.P.pos.distanceTo(d.active.center) - d.active.radius < -5) { result = "fell"; break; }
          if (jumped && t > 0.2 && d.P.grounded) { const cc = W.coordsOf(d.P.pos); result = cc.s >= L.planks[1].s0 ? "landed" : "missed"; break; }
        }
        d.keys.KeyW = false; d.step(30);
        tries.push(result);
      }
      return tries;
    });
    c.ok("a bot with no coins does not cross the bridge: the second jump does nothing and it falls", bridge.every(r => r !== "landed"), bridge);

    // ---- the tour: oasis, falls, hills, back to the route ----
    const before = await page.evaluate(() => __dbg.P.coins);
    const hillsShut = await page.evaluate(() => {
      const d = __dbg;
      d.WindGardens.reset(); d.place(0, 0, 0.3); d.step(20);
      const one = __ab.zone(0);
      return { one: one.gift, hills: d.WindGardens.debug.zones[2].open };
    });
    c.ok("after Ember alone the hills are still shut", hillsShut.one && !hillsShut.hills, hillsShut);

    await page.evaluate(() => __dbg.grant(false));   // the tour starts from nothing again
    const tour = await Bot.tour(page);
    const names = { ember: "Ember", cyclone: "Cyclone", doubleJump: "the double jump" };
    tour.zones.forEach((z, i) => {
      const gift = ["ember", "cyclone", "doubleJump"][i];
      console.log("  " + z.zone + ": walked " + z.walked + " units (" + z.log.map(x => x.walked).join(" + ") + " + big " + z.big.walked + ")");
      c.ok(z.zone + ": the bot walks to all five coins and each one counts",
        z.log.every((x, k) => x.ok && x.got === k + 1), z.log);
      c.ok(z.zone + ": the fifth coin shows the big coin, and taking it gives " + names[gift], z.shown && z.big.ok && z.gift, { shown: z.shown, big: z.big, gift: z.gift });
    });
    c.ok("the bot walks back to the route", tour.back.ok, tour.back);
    const after = await page.evaluate(() => ({ coins: __dbg.P.coins, air: __dbg.P.airJumps, hud: document.querySelector("#martialKeys").textContent }));
    c.ok("the ability coins leave the shrine coins alone", after.coins === before, { before, after: after.coins });
    c.ok("the double jump and both combo keys are on", after.air === 1 && /X/.test(after.hud) && /C/.test(after.hud), after);

    const cross = await page.evaluate(() => {
      const d = __dbg, W = d.WindGardens.debug, L = W.layout, edge = L.gaps[0].s0;
      const walk = __ab.walkTo(edge - 3, 0, 0.6);
      const up = d.P.pos.clone().sub(d.active.center).normalize(), ahead = W.worldPos(edge + 5, 0, 0).sub(d.P.pos);
      d.camDir.copy(ahead.addScaledVector(up, -ahead.dot(up)).normalize());   // a player turns to face the bridge
      for (let k = 0; k < 60 * 20; k++) { const p = W.gustPhase(0); if (p.calm && p.ph - p.on < 0.2) break; d.step(1); }
      d.keys.KeyW = true;
      let jumped = false, t = 0, result = "air";
      for (let k = 0; k < 60 * 6; k++) {
        const s = W.coordsOf(d.P.pos).s;
        if (!jumped && s >= edge - 0.25) { d.jump(); jumped = true; }
        if (jumped) t += 1 / 60;
        if (jumped && Math.abs(t - 0.42) < 0.009) d.jump();
        d.step(1);
        if (d.P.pos.distanceTo(d.active.center) - d.active.radius < -5) { result = "fell"; break; }
        if (jumped && t > 0.2 && d.P.grounded) { const cc = W.coordsOf(d.P.pos); result = cc.s >= L.planks[1].s0 ? "landed" : "missed"; break; }
      }
      d.keys.KeyW = false;
      return result === "landed" ? result : { result, walk, at: W.coordsOf(d.P.pos) };
    });
    c.ok("with the double jump the same bot crosses the first passage of the bridge", cross === "landed", cross);

    // ---- the gifts stay: a reset of the level, a fall, the next stars; a new journey clears them ----
    const keep = await page.evaluate(() => {
      const d = __dbg;
      d.WindGardens.reset();
      const afterReset = d.gifts.doubleJump && d.WindGardens.debug.zones.every(z => !z.open && z.big === "taken");
      d.WindGardens.respawn(d.P, wgEnv, false); d.step(10);
      const afterFall = d.gifts.ember && d.P.airJumps === 1;
      return { afterReset, afterFall };
    });
    c.ok("the abilities survive a reset of the level and a fall, and the zones stay done", keep.afterReset && keep.afterFall, keep);

    const combos = await page.evaluate(() => {
      const d = __dbg, out = {};
      d.place(10, 0, 0.3); d.step(30);
      for (const [name, code] of [["ember", "KeyX"], ["cyclone", "KeyC"]]) {
        d.place(10, 0, 0.3); d.step(30); hintOff();
        document.body.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true }));
        d.step(2);
        const moves = [];
        for (let k = 0; martial && k < 400; k++) { if (moves[moves.length - 1] !== martial.move.name) moves.push(martial.move.name); d.step(1); }
        out[name] = moves.length;
      }
      return out;
    });
    c.ok("both combos play all their moves on Wind Gardens (Ember five, Cyclone four)", combos.ember === 5 && combos.cyclone === 4, combos);

    const journey = await page.evaluate(() => {
      resetGame(); state = S.PLAYING; __dbg.step(5);
      const cleared = !__dbg.gifts.ember && !__dbg.gifts.doubleJump && __dbg.P.airJumps === 0;
      goToStar(1); __dbg.step(5);
      const granted = __dbg.gifts.ember && __dbg.gifts.cyclone && __dbg.gifts.doubleJump && __dbg.P.airJumps === 1;
      return { cleared, granted };
    });
    c.ok("a new journey takes the abilities away; a jump straight to star 2 gives them all", journey.cleared && journey.granted, journey);

    // ---- the counter in the HUD ----
    const hud = await page.evaluate(() => {
      __dbg.goTo(0); resetGame(); state = S.PLAYING;
      const d = __dbg, z = d.WindGardens.debug.layout.zones[0];
      d.place(z.coins[0][0], z.coins[0][1], d.WindGardens.debug.terrainH(z.coins[0][0], z.coins[0][1]) + 0.3); d.step(10);
      return document.querySelector("#shards").textContent;
    });
    c.ok("near a zone the HUD counts its coins", /1\/5/.test(hud) && hud.includes("נווה המדבר"), hud);
    const hidden = await page.evaluate(() => { const b = document.querySelector("#tuneGifts"); return !b || b.offsetParent === null; });
    c.ok("in a normal game the test button for all abilities is not shown", hidden, hidden);
    c.ok("no page errors", !h.errors.length, h.errors);
  } finally {
    await h.close();
  }

  // the test button in the tuning panel (?tune) and ?abilities=all (Moshe, 9.12.2026): all of star 1's
  // abilities at once, without the coins; the same bot then crosses the first passage
  const crossFirst = () => {
    const d = __dbg, W = d.WindGardens.debug, L = W.layout, edge = L.gaps[0].s0;
    d.place(edge - 3, 0, 0.8); d.step(20);
    for (let k = 0; k < 60 * 20; k++) { const p = W.gustPhase(0); if (p.calm && p.ph - p.on < 0.2) break; d.step(1); }
    d.keys.KeyW = true;
    let jumped = false, t = 0, result = "air";
    for (let k = 0; k < 60 * 6; k++) {
      const s = W.coordsOf(d.P.pos).s;
      if (!jumped && s >= edge - 0.25) { d.jump(); jumped = true; }
      if (jumped) t += 1 / 60;
      if (jumped && Math.abs(t - 0.42) < 0.009) d.jump();
      d.step(1);
      if (d.P.pos.distanceTo(d.active.center) - d.active.radius < -5) { result = "fell"; break; }
      if (jumped && t > 0.2 && d.P.grounded) { result = W.coordsOf(d.P.pos).s >= L.planks[1].s0 ? "landed" : "missed"; break; }
    }
    d.keys.KeyW = false;
    return result;
  };
  // (the open panel covers the menu's Play button: the game is started from the page)
  const t = await H.open({ query: "?q=low&tune", play: false });
  try {
    await t.page.waitForFunction(() => window.__dbg?.ready, null, { timeout: 45000 });
    await t.page.evaluate(() => { startGame(false); __dbg.pause = true; __dbg.step(5); });
    const before = await t.page.evaluate(() => ({ gifts: __dbg.gifts, shown: document.querySelector("#tuneGifts").offsetParent !== null }));
    await t.page.click("#tuneGifts");
    const after = await t.page.evaluate(() => {
      __dbg.step(2);
      return { gifts: __dbg.gifts, jumpQueued, punch: P.punchT > 0 || punchPressed, keys: document.querySelector("#martialKeys").textContent,
        zones: __dbg.WindGardens.debug.zones.map(z => z.open), coins: P.coins };
    });
    c.ok("with ?tune the test button shows, and one click opens Ember, Cyclone and the double jump",
      before.shown && !before.gifts.ember && after.gifts.ember && after.gifts.cyclone && after.gifts.doubleJump && /X/.test(after.keys) && /C/.test(after.keys), { before, after });
    c.ok("the click neither jumps nor punches, and closes the zones without touching the shrine coins",
      !after.jumpQueued && !after.punch && after.zones.every(o => !o) && after.coins === 0, after);
    const r = await t.page.evaluate(crossFirst);
    c.ok("after the button, with no coin taken, the bot crosses the first passage", r === "landed", r);
    c.ok("no page errors with ?tune", !t.errors.length, t.errors);
  } finally {
    await t.close();
  }
  const a = await H.open({ query: "?q=low&abilities=all" });
  try {
    const r = await a.page.evaluate(() => ({ gifts: __dbg.gifts, air: __dbg.P.airJumps, shown: !!document.querySelector("#tuneGifts")?.offsetParent }));
    const cross = await a.page.evaluate(crossFirst);
    const again = await a.page.evaluate(() => { resetGame(); state = S.PLAYING; __dbg.step(3); return __dbg.gifts.doubleJump; });
    c.ok("?abilities=all opens all three on load and after a new journey, and the bot crosses the first passage",
      r.gifts.ember && r.gifts.cyclone && r.gifts.doubleJump && r.air === 1 && cross === "landed" && again, { ...r, cross, again });
    c.ok("no page errors with ?abilities=all", !a.errors.length, a.errors);
  } finally {
    await a.close();
  }
  process.exitCode = c.report() ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
