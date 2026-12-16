"use strict";
// Exercises the story director through actual game events with the render clock paused.
const H = require("./harness");
const shots = process.argv.includes("--shots");

async function openPaused(query) {
  const h = await H.open({ query, viewport: { width: 800, height: 450 }, play: false });
  await h.page.evaluate(() => { startGame(false); window.__dbg.pause = true; });   // without the opening scene (issue #31)
  return h;
}

(async () => {
  const c = H.checker("story cues");
  const h = await openPaused("?q=high");
  try {
    const r = await h.page.evaluate(() => {
      const d = window.__dbg;
      const { shards, total } = active;
      active.shards = [{ taken: false, holder: new THREE.Group(), dir: d.P.up.clone() }];
      active.total = 1;
      collectShard(active.shards[0]);
      d.step(58);
      const gate = active.gate;
      const shot = Drama.shot;
      const view = camera.getWorldDirection(new THREE.Vector3());
      const angle = view.angleTo(shot.look.clone().sub(camera.position)) * 180 / Math.PI;
      const p = d.P.pos.clone();
      const hx = d.health;
      d.keys.KeyW = true;
      d.jump();
      hurtWind(new THREE.Vector3(1, 0, 0));
      d.step(10);
      d.keys.KeyW = false;
      const guarded = p.distanceTo(d.P.pos) < .01 && d.health === hx;
      const gateCue = Drama.id === "gate" && Drama.lastCue === "gate" && gate.holder.visible;
      const toward = projectTangent(shot.look.clone().sub(p), d.P.up);
      document.getElementById("storyCueSkip").click();
      const handoff = toward.angleTo(d.camDir) * 180 / Math.PI;
      const scale = gate.ring.scale.x;
      const cleared = !Drama.locked && !document.body.classList.contains("story-playing");
      d.jump();
      d.step(4);
      const jumpWorks = d.P.pos.distanceTo(p) > .1;
      active.shards = shards; active.total = total;
      return { gateCue, guarded, cleared, jumpWorks, angle, handoff, scale };
    });
    c.ok("final collectible opens and frames the gate; cue protects the player", r.gateCue && r.guarded && r.angle < 20, r);
    c.ok("skip leaves the route in view and gives input back", r.cleared && r.jumpWorks && r.handoff < 45 && r.scale === 1, r);

    const guidance = await h.page.evaluate(() => {
      const d = window.__dbg;
      d.goTo(0);
      active.gate.holder.visible = false;
      revealGate();
      d.step(32); Drama.dismiss();
      const spawn = Particles.spawn;
      const clouds = [], meshes = [];
      Particles.spawn = function (pos, color, count, speed) {
        spawn.call(this, pos, color, count, speed);
        if (count === 4 && speed === 0.65) {
          clouds.push(pos.clone());
          meshes.push(this.pool[this.pool.length - 1].pts);
        }
      };
      try {
        d.step(300);
        const target = active.gate.holder.getWorldPosition(new THREE.Vector3());
        const progress = clouds.map(p => p.distanceTo(target));
        const toward = progress.length > 8 && progress.every((r, i) => i === 0 || r <= progress[i - 1] + 0.25);
        const n = clouds.length, live = meshes.filter(mesh => mesh.parent);
        renderer.render(scene, camera);
        const withTrail = renderer.info.render.calls;
        live.forEach(mesh => { mesh.visible = false; });
        renderer.render(scene, camera);
        const addedCalls = withTrail - renderer.info.render.calls;
        live.forEach(mesh => { mesh.visible = true; });
        P.pos.copy(target);
        updateGateTrail(1);
        return { toward, stopsNearGate: clouds.length === n && !gateTrail, count: n, addedCalls };
      } finally {
        Particles.spawn = spawn;
        d.goTo(0);
      }
    });
    c.ok("gate sparks advance toward the gate and stop close to it", guidance.toward && guidance.stopsNearGate, guidance);
    c.ok("gate sparks add at most eight draw calls", guidance.addedCalls > 0 && guidance.addedCalls <= 8, guidance);
    if (shots) {
      await h.page.evaluate(() => {
        const d = window.__dbg;
        d.place(123, 0, .2);
        active.gate.holder.visible = false;
        revealGate();
        d.step(98);
        d.step(38);
      });
      await h.shot("drama-gate-trail");
    }
    const pop = await h.page.evaluate(() => {
      const d = window.__dbg;
      d.goTo(0);
      d.WindGardens.reset();
      d.place(19.2, 0, .3); d.step(30); d.punch(); d.step(40);
      return { broken: d.WindGardens.debug.crateGone, score: Drama.lastCue, ducks: Drama.ducking };
    });
    c.ok("the crate plays a pop without ducking the music", pop.broken && pop.score === "pop" && !pop.ducks, pop);

    const powers = await h.page.evaluate(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug, L = f.layout;
      const aimError = point => camera.getWorldDirection(new THREE.Vector3())
        .angleTo(point.clone().sub(camera.position)) * 180 / Math.PI;
      const records = [];
      const inspect = (name, hasAbility) => {
        const title = document.getElementById("storyCueTitle").textContent;
        const granted = hasAbility && Drama.id === "power" && Drama.lastCue === "power";
        const p = P.pos.clone();
        const angleBefore = Drama.shot?.pos.clone().sub(Drama.shot.look);
        d.step(58);
        const aim = aimError(p.clone().addScaledVector(P.up, 1.2));
        const shot = Drama.shot;
        const orbit = shot && angleBefore && angleBefore.angleTo(shot.pos.clone().sub(shot.look)) > 0.5;
        const held = p.distanceTo(P.pos) < 0.01;
        let frames = 58;
        while (Drama.locked && frames < 120) { d.step(1); frames++; }
        records.push({ name, title, granted, aim, orbit, held, frames });
      };
      d.goTo(1);
      d.place(9, 0, .08); d.step(1);
      inspect("אגרוף עוצמה", P.hasPower);

      d.goTo(2);
      const sw = d.InkSwamp.debug;
      sw.skipIntro();
      d.place(sw.layout.yoshi.s, sw.layout.yoshi.l, .2); d.step(1);
      inspect("רכיבה על יושי", sw.mounted);
      d.InkSwamp.reset();

      d.goTo(3);
      d.place(L.slope.s1 + 2, 0, .5); d.step(1);
      f.state.coins = L.shrine.cost;
      d.place(L.shrine.s, L.shrine.l - 1.6, .3); d.step(1);
      inspect("אגרוף הדיפה", f.hasDeflect);

      f.state.slabCoins = L.dashCost - 1;
      const slab = L.slabs[0];
      f.state.caged = true;
      f.state.freed.dk = true;
      f.state.friendAt.dk = { s: slab.s - 2, l: slab.l };
      f.state.friendT.dk = 0;
      f.state.dkT = .9;
      d.step(1);
      d.place(slab.s, slab.l + .6, .3); d.step(1);
      inspect("זינוק", f.hasDash);

      f.state.delivered = true;
      d.place(L.bank.s, L.bank.l, .3); d.step(1);
      return { records, onlyScore: f.shield > 19 && !Drama.locked && Drama.lastCue === "power" };
    });
    for (const power of powers.records) {
      c.ok(power.name + " grants the ability, orbits the hero and hands back after 1.8 s",
        power.granted && power.title === power.name && power.aim < 20 && power.orbit && power.held &&
        Math.abs(power.frames - 108) <= 1, power);
    }
    c.ok("fire mushroom plays the power cue without locking input", powers.onlyScore);
    await h.page.evaluate(() => window.__dbg.goTo(0));

    const reaction = await h.page.evaluate(() => {
      const friend = Characters.brother({ lantern: false });
      scene.add(friend.g);
      const before = friend.inner.position.clone();
      Characters.startle();
      for (let i = 0; i < 12; i++) Characters.update(1 / 60);
      const raised = friend.inner.position.y > before.y + 0.1;
      const back = friend.inner.position.z < before.z - 0.1;
      const guard = friend.armR.children.some(part => part.rotation.x < -0.8);
      for (let i = 0; i < 60; i++) Characters.update(1 / 60);
      const settled = friend.inner.position.distanceTo(before) < 0.01;
      scene.remove(friend.g);
      return { raised, back, guard, settled };
    });
    c.ok("a friend recoils, raises an arm and settles", reaction.raised && reaction.back && reaction.guard && reaction.settled, reaction);

    const death = await h.page.evaluate(() => {
      const d = window.__dbg;
      d.health = 1;
      d.setInvuln(0);
      hurtWind(new THREE.Vector3(1, 0, 0));
      const before = Drama.id === "fall" && Drama.lastCue === "fall" && d.health === 0;
      d.step(100);
      const stillPlaying = Drama.id === "fall";
      d.step(45);
      const restored = d.health === 3 && !Drama.locked;
      d.health = 1;
      d.setInvuln(0);
      hurtWind(new THREE.Vector3(1, 0, 0));
      const shorterScore = Drama.lastCue === "fallShort";
      d.step(79);
      return { before, stillPlaying, restored, shorterScore, repeatRestored: d.health === 3 && !Drama.locked };
    });
    c.ok("first fall lasts 2.4 s; a repeat lasts 1.3 s with a shorter cue and still respawns",
      Object.values(death).every(Boolean), death);

    const skips = await h.page.evaluate(() => {
      const d = window.__dbg, button = document.getElementById("storyCueSkip");
      const press = (code, repeat = false) => window.dispatchEvent(new KeyboardEvent("keydown", { code, repeat }));
      Drama.clear();
      let finished = 0;
      playScene("first", { duration: 1.4, pauseWorld: true, finish: () => finished++ });
      playScene("second", { duration: 1.4, pauseWorld: true, finish: () => finished++ });
      press("Space");
      const waitsBeforeHint = button.hidden && Drama.id === "first";
      d.step(31);
      press("KeyJ", true);
      const waitsForNewPress = !button.hidden && Drama.id === "first";
      press("Space");
      const queued = Drama.id === "second" && button.hidden && finished === 1;
      d.step(31);
      renderer.domElement.dispatchEvent(new MouseEvent("mousedown", { button: 0 }));
      const secondFinished = !Drama.locked && button.hidden && finished === 2;
      playScene("touch", { duration: 1.4, pauseWorld: true });
      d.step(31);
      const touch = new TouchEvent("touchstart", { bubbles: true, cancelable: true });
      renderer.domElement.dispatchEvent(touch);
      return { waitsBeforeHint, waitsForNewPress, queued, secondFinished, touch: !Drama.locked && touch.defaultPrevented };
    });
    c.ok("skip waits half a second, consumes a fresh input and keeps queued scenes",
      Object.values(skips).every(Boolean), skips);

    const trip = await h.page.evaluate(() => {
      const d = window.__dbg;
      goToStar(1);
      startTransition(2);
      const launch = Drama.lastCue;
      const seen = new Set();
      let brush = false, blob = false;
      while (d.state === "PLANET_TRANSITION") {
        updateTransition(1 / 60);
        seen.add(Drama.lastCue);
        brush ||= villain.g.visible && villain.tip.material.emissiveIntensity > 1.5;
        blob ||= villainPaint.visible;
      }
      const arrival = Drama.id;
      const spawn = P.pos.clone();
      const captions = [];
      const held = Drama.pauseWorld;
      const title = document.getElementById("storyCueTitle");
      for (const frames of [25, 170, 160, 150]) { d.step(frames); captions.push(title.textContent); }
      const stayed = P.pos.distanceTo(spawn) < 0.01;
      d.step(130);
      const returned = !Drama.locked && InkSwamp.debug.state.marioScene === "away" && !InkSwamp.debug.mounted;
      goToStar(2);
      d.step(34);
      Drama.dismiss();
      const skipped = !Drama.locked && InkSwamp.debug.state.marioScene === "away";
      goToStar(2);
      d.step(2);
      goToStar(3);
      const reset = !Drama.locked && !document.body.classList.contains("story-playing");
      return { launch, seen: [...seen], brush, blob, arrival, held, stayed, captions, returned, skipped, reset, planet: d.active.name };
    });
    c.ok("the raised brush and paint throw lead straight into the transformation",
      trip.launch === "launch" && trip.seen.includes("danger") && trip.seen.includes("curse") && trip.brush && trip.blob && trip.arrival === "swamp-curse", trip);
    c.ok("four story beats play with Luigi held still, then hand control back",
      trip.held && trip.stayed && trip.returned && ["אתה בסדר? תגיד משהו", "היד שלי לא שומעת בקולי", "אני לא מכיר אותך", "אני אמצא דרך לעזור לך"].every((line, i) => trip.captions[i].includes(line)), trip);
    c.ok("the transformation can be skipped or cleared by selecting another star",
      trip.skipped && trip.reset && trip.planet === "Furnace Moon", trip);

    const boss = await h.page.evaluate(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug;
      f.giveDeflect();
      f.skipToJrFight();
      d.place(61, 0, f.terrainH(61, 0) + .2);
      d.autoTalk = false;                      // the pillar is a talking scene (issue #117): hold it on its first line to frame it
      d.step(65);
      const angle = camera.getWorldDirection(new THREE.Vector3()).angleTo(Drama.shot.look.clone().sub(camera.position)) * 180 / Math.PI;
      const pillar = Drama.id;
      d.autoTalk = true;
      d.step(50);
      f.skipToBowser();
      d.place(86, 0, .3);
      const seen = new Set();
      for (let i = 0; i < 900; i++) { d.step(1); seen.add(Drama.id); }
      return { pillar, angle, seen: [...seen], cages: f.cages };
    });
    c.ok("pillar confrontation is framed before play resumes; boss landing leads to cages",
      boss.pillar === "pillar" && boss.angle < 20 && boss.seen.includes("boss-landing") && boss.cages.every(x => x === "locked"), boss);

    const timing = await h.page.evaluate(async () => {
      const d = window.__dbg, f = d.FurnaceMoon.debug;
      d.goTo(3);
      const idle = Drama.timeScale();
      const worldStart = f.state.t;
      let sceneProgress = 0;
      playScene("slow-test", { duration: 2, slow: [0.7, 0.25], progress: k => { sceneProgress = 2 * k; } });
      d.step(10);
      const deterministic = Math.abs(f.state.t - worldStart - sceneProgress) < 0.001;
      const until = target => new Promise(resolve => {
        function frame() {
          if (sceneProgress >= target) resolve({ scene: sceneProgress, world: f.state.t });
          else requestAnimationFrame(frame);
        }
        frame();
      });
      d.pause = false;
      const a = await until(0.22), b = await until(0.6);
      const x = await until(1.05), y = await until(1.45);
      d.pause = true;
      const rate = (first, last) => (last.world - first.world) / (last.scene - first.scene);
      return { idle, deterministic, slowed: +rate(a, b).toFixed(2), backToNormal: +rate(x, y).toFixed(2) };
    });
    c.ok("the live game slows to one quarter and returns to normal while the scene runs in real time",
      timing.idle === 1 && timing.deterministic && timing.slowed >= 0.22 && timing.slowed <= 0.28 &&
      Math.abs(timing.backToNormal - 1) < 0.1, timing);
    const finale = await h.page.evaluateHandle(() => {
      const d = window.__dbg, f = d.FurnaceMoon.debug, E = f.layout.edge;
      const models = f.models(), dt = 1 / 60;
      const cost = { calls: 0, triangles: 0 };
      function measure() {
        renderer.render(scene, camera);
        const { calls, triangles } = renderer.info.render;
        cost.calls = Math.max(cost.calls, calls);
        cost.triangles = Math.max(cost.triangles, triangles);
      }
      function angle(point) {
        return camera.getWorldDirection(new THREE.Vector3())
          .angleTo(point.sub(camera.position)) * 180 / Math.PI;
      }
      let frame = 0;
      function step(frames) {
        for (let i = 0; i < frames; i++) {
          updatePlayFrame(dt, dt * Drama.timeScale());
          Particles.update(dt);
          if (frame++ % 4 === 0) measure();
        }
      }
      return { d, f, E, models, cost, angle, step };
    });
    const ledge = await finale.evaluate(({ d, f, angle, step }) => {
      startGame(false);
      goToStar(3);
      d.step(239);
      const afterCrater = !Drama.locked && f.state.t < 4;
      d.step(3);
      const start = Drama.id === "jr-ledge" && Drama.lastCue === "villain" && f.state.t >= 4;
      step(52);
      const aim = angle(f.worldPos(f.jr.s, f.jr.l, f.jr.h + 1.6));
      return { afterCrater, start, aim };
    });
    c.ok("crater landing leads into a close-up of the young villain", ledge.afterCrater && ledge.start && ledge.aim < 20, ledge);
    if (shots) await h.shot("drama-jr-ledge");

    const over = await finale.evaluate(({ d, f, angle, step }) => {
      step(51);
      const target = f.worldPos(f.jr.s, f.jr.l, f.jr.h + 1.6);
      const behind = camera.position.clone().sub(d.P.pos).dot(target.clone().sub(d.P.pos)) < 0;
      return { behind, aim: angle(target) };
    });
    c.ok("the next shot shows where the ledge is from behind the hero", over.behind && over.aim < 20, over);
    if (shots) await h.shot("drama-jr-over");

    const impact = await finale.evaluate(({ d, f, models, step }) => {
      goToStar(0);
      goToStar(3);
      d.step(375);
      const once = !Drama.locked && !Drama.lastCue;
      f.skipToJrFight();
      f.state.jr.phase = "gone";
      models.jr.visible = false;
      models.bowser.visible = true;
      f.state.caged = true;
      f.state.final = true;
      f.state.shieldT = 15;
      f.state.bowser.s = f.layout.arena.s;
      f.setBowser("recover");
      d.place(f.state.bowser.s - 2, 0, 1);
      d.P.dashT = .3;
      d.step(1);
      const hit = f.beaten && Drama.id === "boss-falls" && Drama.lastCue === "win";
      step(26);
      const slow = Drama.timeScale();
      return { once, hit, slow };
    });
    c.ok("returning to the star in the same journey skips the ledge scene", impact.once, impact);
    c.ok("the final dash starts the 720 kick with the world at a seventh of its speed", impact.hit && Math.abs(impact.slow - .14) < .01, impact);
    if (shots) await h.shot("drama-boss-impact");

    const spin = await finale.evaluate(({ d, f, models, angle, step }) => {
      step(126);                                         // about 2.5 s in: the slow turns in the air
      const hero = d.P.pos.clone(), up = d.P.up.clone();
      const camH = camera.position.distanceTo(active.center) - active.radius;
      const heroH = hero.distanceTo(active.center) - active.radius;
      const side = Math.abs(f.coordsOf(camera.position).l - f.coordsOf(hero).l);
      return { cine: !!d.P.cine, spin: +(d.P.cine && d.P.cine.spin || 0).toFixed(2), below: +(heroH - camH).toFixed(2), side: +side.toFixed(2),
        aim: +angle(hero.addScaledVector(up, 0.8)).toFixed(1), slow: +Drama.timeScale().toFixed(2) };
    });
    c.ok("the slow turns are seen from low and from the side", spin.cine && spin.spin > 3 && spin.spin < 4 * Math.PI && spin.below > 1.2 && spin.side > 3 && spin.aim < 25 && spin.slow < .2, spin);
    if (shots) await h.shot("drama-boss-spin");

    const drop = await finale.evaluate(({ f, E, models, angle, step }) => {
      let n = 0;
      while (Drama.lastCue !== "bossFall" && n < 400) { step(1); n++; }
      step(20);
      const feet = models.bowser.getWorldPosition(new THREE.Vector3());
      const { s, l } = f.coordsOf(feet);
      const depth = f.terrainH(E.s - .5, E.l) - (feet.distanceTo(active.center) - active.radius);
      const aim = angle(feet.addScaledVector(f.dirAt(s, l), 2));
      return { frames: n, depth, aim, falling: Drama.id === "boss-falls" && Drama.lastCue === "bossFall", cameraS: f.coordsOf(camera.position).s, s, edge: E.s };
    });
    c.ok("he lands in the lava of the chasm, seen from low in the chasm",
      drop.falling && drop.depth > 3 && drop.s > drop.edge + 1 && drop.aim < 30 && drop.cameraS > drop.edge, drop);
    if (shots) await h.shot("drama-boss-drop");

    const end = await finale.evaluate(({ d, f, E, cost, step }) => {
      let frames = 0, firstAfter = null;
      const seen = [];
      while (Drama.locked && frames < 1500) {
        step(1); frames++;
        if (firstAfter === null && Drama.id !== "boss-falls") firstAfter = Drama.id || "unlocked";
        if (Drama.id && seen[seen.length - 1] !== Drama.id) seen.push(Drama.id);
      }
      d.place(E.s - 4, 0, f.terrainH(E.s - 4, 0) + .05);
      const feet = d.P.pos.clone();
      d.keys.KeyW = true; d.step(12); d.keys.KeyW = false;
      return { frames, firstAfter, seen, hanging: f.hanging, canMove: d.P.pos.distanceTo(feet) > .15, cost };
    });
    // issue #149: he comes up small, says his two words, his cage takes him; then his son hangs at the edge
    c.ok("he shrinks, talks, is caged, then the hanging scene, and control comes back by 15 s",
      end.firstAfter === "bowser-shrinks" && end.seen.join() === "boss-falls,bowser-shrinks,bowser-small,bowser-caged,at-the-edge" &&
      end.hanging && end.canMove && end.frames < 900, end);
    c.ok("the cinematic frames stay within 350 calls and 350k triangles",
      end.cost.calls <= 350 && end.cost.triangles <= 350000, end.cost);
    await finale.dispose();

    c.ok("no page errors", h.errors.length === 0, h.errors);
  } finally {
    await h.close();
  }

  const off = await openPaused("?q=low&fx=-drama");
  try {
    const legacy = await off.page.evaluate(() => {
      window.__dbg.health = 1;
      window.__dbg.setInvuln(0);
      hurtWind(new THREE.Vector3(1, 0, 0));
      return !Drama.locked && !Drama.lastCue && window.__dbg.health === 3;
    });
    c.ok("fx=-drama keeps immediate respawn and legacy sounds", legacy);
  } finally {
    await off.close();
  }
  process.exitCode = c.report() ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
