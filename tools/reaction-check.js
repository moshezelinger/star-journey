"use strict";
const H = require("./harness");
(async () => {
  const c = H.checker("scenario injuries");
  const h = await H.open({ viewport: { width: 800, height: 450 } });
  try {
    for (const kind of ["impact", "sting", "water", "fire"]) {
      const r = await h.page.evaluate(kind => {
        const d = __dbg;
        goToStar(kind === "water" ? 2 : kind === "fire" ? 3 : 0);
        if (kind === "water") { d.InkSwamp.debug.skipIntro(); d.place(96, 10, .2); }
        else d.place(kind === "fire" ? 30 : 4, kind === "fire" ? 18 : 0, .3);
        d.step(2);
        renderer.render(scene, camera);
        const idle = { ...renderer.info.render };
        const q = player.quaternion.clone(), scale = player.scale.clone();
        P.health = kind === "water" || kind === "fire" ? 3 : 1; P.invuln = 0;
        if (kind === "water" || kind === "fire") hazardDeath(kind, -.7);
        else hurtWind(new THREE.Vector3(1, 0, 0), kind);
        const anchor = P.pos.clone();
        const hp = P.health;
        d.keys.KeyW = true; d.jump(); d.step(kind === "water" ? 85 : kind === "sting" ? 58 : 40);
        d.keys.KeyW = false;
        const held = anchor.distanceTo(P.pos) < .001 && P.health === hp;
        const pose = { angle: q.angleTo(player.quaternion), scale: player.scale.x,
          depth: player.position.clone().sub(anchor).dot(P.up), visible: player.visible };
        renderer.render(scene, camera);
        const withFx = { ...renderer.info.render };
        const effect = scene.getObjectByName("hero reaction particles");
        effect.visible = false; renderer.render(scene, camera);
        const cost = { calls: withFx.calls - renderer.info.render.calls, triangles: withFx.triangles - renderer.info.render.triangles,
          totalCalls: withFx.calls, totalTriangles: withFx.triangles };
        effect.visible = kind !== "impact";
        return { held, pose, cost, active: HeroReaction.kind === kind, health: hp };
      }, kind);
      c.ok(kind + " holds physics/input during the reaction", r.held && r.active, r);
      c.ok(kind + " uses at most one extra draw call / 1152 triangles", r.cost.calls <= 1 && r.cost.triangles <= 1152, r.cost);
      c.ok(kind + " shows its own pose", kind === "impact" ? r.pose.angle > 1.4 : kind === "sting" ? r.pose.scale > 2 : kind === "water" ? r.pose.depth < -.8 : r.pose.visible, r.pose);
      await h.shot("reaction-" + kind);
      if (kind === "sting") {
        const popped = await h.page.evaluate(() => { __dbg.step(15); return !player.visible; });
        c.ok("sting pops after swelling", popped);
        await h.shot("reaction-sting-pop");
      }
      const done = await h.page.evaluate(() => {
        __dbg.step(190);
        return { normal: !HeroReaction.kind && !Drama.locked && player.visible && player.scale.distanceTo(new THREE.Vector3(1, 1, 1)) < .001,
          health: P.health, invuln: P.invuln };
      });
      c.ok(kind + " restores avatar and respawns", done.normal && done.health > 0, done);
    }
    const nonfatal = await h.page.evaluate(() => {
      const result = [];
      for (const kind of ["impact", "sting", "fire"]) {
        goToStar(0); P.invuln = 0;
        hurtWind(new THREE.Vector3(1, 0, 0), kind);
        __dbg.step(35); Drama.dismiss();
        const clean = !HeroReaction.kind && !Drama.locked && P.health === 2 && player.visible && player.scale.x === 1;
        const p = P.pos.clone(); __dbg.keys.KeyW = true; __dbg.step(15); __dbg.keys.KeyW = false;
        result.push({ kind, clean, moves: p.distanceTo(P.pos) > .1 });
      }
      return result;
    });
    for (const r of nonfatal) c.ok(r.kind + " nonfatal skip restores control and keeps health cost", r.clean && r.moves, r);
    const environmental = await h.page.evaluate(() => {
      const result = [];
      goToStar(2); __dbg.InkSwamp.debug.skipIntro();
      const pool = __dbg.InkSwamp.debug.layout.pools.find(p => p.water);
      __dbg.place((pool.s0 + pool.s1) / 2, 10, -.85); __dbg.step(1);
      result.push({ kind: "water", actual: HeroReaction.kind, hp: P.health });
      __dbg.step(35); Drama.dismiss();
      goToStar(3); __dbg.place(30, 10, -.85); __dbg.step(1);
      result.push({ kind: "fire", actual: HeroReaction.kind, hp: P.health });
      __dbg.goTo(0);
      return { result, clean: !HeroReaction.kind && player.visible && player.scale.x === 1 && !Drama.locked };
    });
    for (const r of environmental.result) c.ok("actual " + r.kind + " surface triggers death without health penalty", r.actual === r.kind && r.hp === 3, r);
    c.ok("star change clears a running reaction", environmental.clean);
    const river = await h.page.evaluate(() => {
      goToStar(2); __dbg.InkSwamp.debug.skipIntro();
      const r = __dbg.InkSwamp.debug.layout.river;
      __dbg.place((r.s0 + r.s1) / 2, (r.l0 + r.l1) / 2, -.85); __dbg.step(1);
      const wet = HeroReaction.kind === "water";
      goToStar(0);
      return wet;
    });
    c.ok("river entry starts drowning at the surface", river);
    await h.page.emulateMedia({ reducedMotion: "reduce" });
    const reduced = await h.page.evaluate(() => {
      goToStar(0); P.invuln = 0; hurtWind(new THREE.Vector3(1, 0, 0), "fire");
      const q = player.quaternion.clone(); __dbg.step(35);
      const lowMotion = q.angleTo(player.quaternion) < .001;
      const count = scene.getObjectByName("hero reaction particles").count;
      Drama.dismiss();
      return { lowMotion, count, clean: !HeroReaction.kind && player.scale.x === 1 };
    });
    c.ok("reduced motion removes fire shaking and halves particles", reduced.lowMotion && reduced.count === 12 && reduced.clean, reduced);
    await h.page.emulateMedia({ reducedMotion: "no-preference" });
    const off = await h.page.evaluate(() => {
      goToStar(0); FX.reactions = false; P.invuln = 0;
      hurtWind(new THREE.Vector3(1, 0, 0), "sting"); __dbg.step(60);
      const hidden = !scene.getObjectByName("hero reaction particles").visible;
      const swollen = player.scale.x > 2;
      __dbg.step(60); FX.reactions = true;
      return hidden && swollen && !HeroReaction.kind && player.scale.x === 1;
    });
    c.ok("fx=-reactions removes particles and preserves the injury and cleanup", off);
    c.ok("no page errors", !h.errors.length, h.errors);
  } finally { await h.close(); }
  process.exitCode = c.report() ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
