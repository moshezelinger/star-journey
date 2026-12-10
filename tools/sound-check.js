"use strict";
// node tools/sound-check.js [--shots]
const fs = require("node:fs");
const path = require("node:path");
const H = require("./harness");
const shots = process.argv.includes("--shots");

(async () => {
  const h = await H.open({ viewport: { width: 1000, height: 640 } });
  const c = H.checker("game feel");
  async function capture(name) {
    const png = await h.page.evaluate(() => {
      (renderer.sjRenderForQA || renderer.render.bind(renderer))(scene, camera);
      return renderer.domElement.toDataURL().split(",")[1];
    });
    fs.writeFileSync(path.join(H.OUT, "sound-" + name + ".png"), Buffer.from(png, "base64"));
  }
  try {
    const levels = await h.page.evaluate(() => {
      const d = window.__dbg;
      const targets = [
        [d.WindGardens, [[2, 0, 0, "dirt"], [2, 7, 0, "grass"], [88, 0, 0.35, "wood"]]],
        [d.BasaltMines, [[8, 0, 0, "dirt"], [72, 0, 5, "rock"]]],
        [d.InkSwamp, [[3, 0, 0, "mud"], [46, 0, 0, "rock"], [72, 26, 0, "wood"]]],
        [d.FurnaceMoon, [[4, 0, 0, "ash"], [25, -9, 0.45, "rock"]]]
      ];
      return targets.flatMap(([level, cases]) => cases.map(([s, l, y, expected]) => {
        return { expected, actual: level.surfaceAt(level.debug.worldPos(s, l, y)) };
      }));
    });
    c.ok("six materials picked from real level coordinates", levels.every(x => x.expected === x.actual), levels);
    const samples = await h.page.evaluate(async () => {
      const names = ["step", "land", "jump", "swish", "wall", "shatter", "hurt", "lever",
        "rail", "creak", "metalCrash", "fireWindup", "fire", "roar", "stomp", "stoneCrack", "rockRoll", "cartRoll", "mill", "gust",
        "punchCharge", "punchReady", "punchRelease", "punchSnap", "slowHit"];
      async function render(name, options, rolls) {
        const ctx = new OfflineAudioContext(2, 64000, 32000);
        const fx = GameSfx.create(ctx, GameSfx.output(ctx));
        for (let i = 0; i < (rolls || 1); i++) {
          if (["rockRoll", "cartRoll", "mill", "gust"].includes(name)) fx.moveLoop(name, 1);
          else fx.play(name, options);
        }
        const signal = (await ctx.startRendering()).getChannelData(0);
        let peak = 0, square = 0;
        for (let i = 0; i < signal.length; i++) {
          peak = Math.max(peak, Math.abs(signal[i]));
          square += signal[i] ** 2;
        }
        return { peak, rms: Math.sqrt(square / signal.length) };
      }
      const effects = {};
      for (const name of names) effects[name] = (await render(name)).peak;
      return { effects, soft: await render("land", { surface: "dirt", force: 0.4 }),
        heavy: await render("land", { surface: "dirt", force: 1.3 }),
        hero: await render("step", { surface: "ash", mass: 1 }),
        giant: await render("step", { surface: "ash", mass: 3.1 }),
        stack: await render("stomp", { force: 1.4 }, 16) };
    });
    c.ok("every original sound renders finitely below clipping", Object.values(samples.effects).every(p => p > 0.008 && p < 0.99), samples.effects);
    c.ok("higher landing increases energy", samples.heavy.rms > samples.soft.rms * 1.25);
    c.ok("a giant step has more energy than a hero step", samples.giant.rms > samples.hero.rms * 1.2);
    c.ok("stack of 16 stomps stays below clipping", samples.stack.peak < 0.99, samples.stack.peak);
    const events = await h.page.evaluate(() => {
      const d = window.__dbg, calls = [], rolls = [];
      const play = Audio.effects.play, move = Audio.effects.moveLoop;
      Audio.effects.play = (name, opts) => { calls.push({ name, ...opts }); play(name, opts); };
      Audio.effects.moveLoop = (name, speed, pos) => { rolls.push({ name, speed }); move(name, speed, pos); };
      d.place(2, 0, 0);
      d.keys.KeyW = true; d.step(45); d.keys.KeyW = false;
      const trail = Footprints.count;
      const mesh = scene.getObjectByName("Player footprints");
      const render = renderer.sjRenderForQA || renderer.render.bind(renderer);
      render(scene, camera);
      const visible = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
      mesh.visible = false;
      render(scene, camera);
      const baseline = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
      mesh.visible = true;
      d.place(3, 4, 2); d.step(55);
      const low = calls.findLast(e => e.name === "land")?.force;
      d.place(3, 4, 7); d.step(85);
      const high = calls.findLast(e => e.name === "land")?.force;
      d.step(310);
      const faded = !Footprints.visible;
      d.goTo(1);
      const m = d.BasaltMines.debug;
      m.state.stones.push({ s: 73, l: 0, r: 1.5, rot: 0 });
      d.place(71, 2, 6); d.step(1);
      m.state.stones.length = 0;
      d.place(105, 2, 9); d.step(1);
      const coord = m.layout.luigi;
      m.state.luigi.state = "switch"; m.state.talked.switch = true;   // the talk at the lever is tested in mines-check
      d.place(coord.s - 1.8, coord.l, 9.1); d.step(30);   // he steps to the lever, then pulls it
      m.state.cart.state = "rolling"; m.state.cart.v = 2;
      d.place(103.5, 2.3, 9.2); d.step(5);
      return { trail, low, high, faded, visible, baseline, cleared: Footprints.count === 0,
        steps: calls.filter(e => e.name === "step").map(e => e.surface),
        levers: calls.filter(e => e.name === "lever").length,
        rocksOn: rolls.some(e => e.name === "rockRoll" && e.speed > 0),
        rocksOff: rolls.some(e => e.name === "rockRoll" && e.speed === 0),
        cartOn: rolls.some(e => e.name === "cartRoll" && e.speed > 0) };
    });
    c.ok("actual hero movement stamps alternating dirt steps, then fades", events.trail > 1 && events.steps.includes("dirt") && events.faded && events.cleared, events);
    c.ok("footprints cost one draw call", events.visible.calls - events.baseline.calls === 1, [events.baseline, events.visible]);
    c.ok("in-game impact derives from the fall speed", events.high > events.low * 1.3, [events.low, events.high]);
    c.ok("mine emits rolling stone and cart layers and a switch click", events.rocksOn && events.rocksOff && events.cartOn && events.levers > 0);
    if (shots) {
      await h.page.evaluate(() => {
        const d = window.__dbg;
        d.goTo(0); d.place(3, 0, 0); d.setCam(0.65, 6);
        d.keys.KeyW = true; d.step(37); d.keys.KeyW = false;
      });
      await capture("footprints");
    }
    for (const [attack, turn] of [["rain", 3], ["fissure", 5]]) {
      const outcome = await h.page.evaluate(([attack, turn]) => {
        const d = window.__dbg, f = d.FurnaceMoon.debug;
        function run(dodge) {
          window.goToStar(3); f.skipToBowser();
          d.place(103, 5, f.terrainH(103, 5) + 0.1); for (let i = 0; i < 1200 && !f.state.caged; i++) d.step(1); d.step(64);
          d.place(103, 5, f.terrainH(103, 5) + 0.1);
          d.health = 3; d.setInvuln(0);
          Object.assign(f.state.bowser, { state: "idle", attack: turn, t: 1.4, s: 103, l: 0 });
          d.step(1);
          const armed = f.state.hazard?.kind === attack;
          if (dodge) d.place(97.5, 10.2, f.terrainH(97.5, 10.2) + 0.1);
          d.step(137);
          const cleared = f.state.hazard === null;
          d.step(81);
          return { armed, health: d.health, cleared, next: f.bowser.state };
        }
        return { stand: run(false), dodge: run(true) };
      }, [attack, turn]);
      c.ok(attack + " hits an idle player, can be dodged and leads into another charge",
        outcome.stand.armed && outcome.stand.health < 3 && outcome.dodge.health === 3 &&
        outcome.dodge.cleared && ["snort", "charge"].includes(outcome.dodge.next), outcome);
      if (shots) {
        await h.page.evaluate(([turn]) => {
          const d = window.__dbg, f = d.FurnaceMoon.debug;
          window.goToStar(3); f.skipToBowser(); d.place(101, 8, 0.1); for (let i = 0; i < 1200 && !f.state.caged; i++) d.step(1); d.step(64); d.place(101, 8, 0.1);
          Object.assign(f.state.bowser, { state: "idle", attack: turn, t: 1.4, s: 103, l: 0 });
          d.step(60);
        }, [turn]);
        await capture(attack);
      }
    }
    c.ok("no Chromium page errors", h.errors.length === 0, h.errors);
  } finally { await h.close(); }
  process.exitCode = c.report() ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
