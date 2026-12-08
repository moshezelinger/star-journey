"use strict";
// The reading pause (issue #105): a text to read in play (a hint, a line that quotes a character)
// stops the world until the player goes on. On each of the four stars: what moved before stands
// still for 5 real seconds (the nearest moving thing, usually an enemy, keeps its place), the hero
// takes no damage and does not fall, the music keeps playing, and Space / Enter / the button go on
// without a jump. A plain cheer does not stop. Then the same with emulated touch (a tap goes on).
// Runs with __dbg.autoRead off (the other checks keep it on and never wait).
//   node tools/read-pause-check.js
const H = require("./harness");

// world positions of everything in the scene, so a frozen world compares equal
const SNAP = () => {
  window.__snap = window.__snap || new Map();
  const m = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse(o => { if (o.isMesh || o.isSkinnedMesh || o.isGroup || o.isPoints || o.isInstancedMesh) m.set(o, new THREE.Vector3().setFromMatrixPosition(o.matrixWorld)); });
  return m;
};
const snapshot = (page, key) => page.evaluate(([src, key]) => { const f = eval(src); (window.__snaps = window.__snaps || {})[key] = f(); }, [SNAP.toString(), key]);
// what moved between two snapshots, nearest to the hero first (the sky dome and far space excluded)
const moved = (page, a, b) => page.evaluate(([a, b]) => {
  const A = window.__snaps[a], B = window.__snaps[b], P = window.__dbg.P.pos, out = [];
  for (const [o, v] of A) { const w = B.get(o); if (!w || w.distanceTo(P) > 400) continue; const d = w.distanceTo(v); if (d > 1e-4) out.push({ name: o.name || o.type, d: +d.toFixed(3), from: +w.distanceTo(P).toFixed(1) }); }
  return out.sort((x, y) => x.from - y.from);
}, [a, b]);
const hero = page => page.evaluate(() => { const d = window.__dbg; return { pos: d.P.pos.clone(), vUp: d.P.vel.dot(d.P.up), health: d.health, reading: d.reading,
  hint: document.getElementById("hint").classList.contains("show"), go: getComputedStyle(document.getElementById("hintGo")).display !== "none",
  h: d.P.pos.distanceTo(d.active.center) - d.active.radius,
  music: typeof Music !== "undefined" && Music.element ? { playing: Music.playing, t: Music.element.currentTime, cur: Music.current } : null }; });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

(async () => {
  let failed = 0;
  // ---------- desktop: the four stars ----------
  {
    const h = await H.open({ autoRead: false });
    const { page } = h;
    const c = H.checker("reading pause (desktop)");
    await page.evaluate(() => { window.__dbg.pause = false; });
    for (let i = 0; i < 4; i++) {
      await page.evaluate(i => { goToStar(i); hintOff(); window.__dbg.health = 3; }, i);
      // a story scene (Drama.locked, star 3 opens with one) has its own Next: a hint waits for its end
      if (await page.evaluate(() => Drama.locked)) {
        await page.evaluate(() => hint("רמז בזמן סצנה."));
        await page.waitForTimeout(300);
        const s = await hero(page);
        await page.waitForFunction(() => { Drama.dismiss(); return !Drama.locked; }, null, { polling: 200, timeout: 30000 });
        await page.waitForTimeout(300);
        const e = await hero(page);
        c.ok("star " + (i + 1) + ": a hint in a story scene waits, the pause starts when the scene ends", !s.reading && s.hint && e.reading, { during: s.reading, after: e.reading });
        await page.waitForTimeout(500);              // the level's own hint after its scene (star 3) pauses too
        await page.evaluate(() => { hintOff(); });
      }
      // the world runs (enemies, water, characters); a hint the level opens itself is closed first
      for (let k = 0; k < 4; k++) { await page.waitForTimeout(1500); if (!(await page.evaluate(() => { const r = window.__dbg.reading; hintOff(); return r; }))) break; }
      await snapshot(page, "r0"); await page.waitForTimeout(1000); await snapshot(page, "r1");
      const before = await moved(page, "r0", "r1");
      c.ok("star " + (i + 1) + ": the world moves before the hint", before.length > 0, before.slice(0, 3));
      await page.evaluate(() => hint("בדיקה: קראו את זה בנחת."));
      await page.waitForTimeout(150);
      const a = await hero(page);
      c.ok("star " + (i + 1) + ": a hint starts the pause with a Go-on button", a.reading && a.go, a);
      await snapshot(page, "p0"); await page.waitForTimeout(5000); await snapshot(page, "p1");
      const b = await hero(page);
      const still = await moved(page, "p0", "p1");
      c.ok("star " + (i + 1) + ": nothing moves for 5 s (the nearest mover was " + (before[0] && before[0].name + " at " + before[0].from + " m") + ")", still.length === 0, still.slice(0, 5));
      c.ok("star " + (i + 1) + ": the hero keeps his place and his hearts", dist(a.pos, b.pos) < 1e-4 && b.health === a.health, { moved: dist(a.pos, b.pos), health: [a.health, b.health] });
      c.ok("star " + (i + 1) + ": the music plays on through the pause", b.music && b.music.playing && b.music.t - a.music.t > 4, { a: a.music, b: b.music });
      await page.keyboard.press("Space");
      await page.waitForTimeout(120);
      const g = await hero(page);
      c.ok("star " + (i + 1) + ": Space goes on, without a jump", !g.reading && !g.hint && g.vUp < 1 && g.h - b.h < 0.05, g);
      await snapshot(page, "q0"); await page.waitForTimeout(1000); await snapshot(page, "q1");
      const after = await moved(page, "q0", "q1");
      if ((await hero(page)).reading) { await page.waitForTimeout(450); await page.keyboard.press("Enter"); }   // the level's own next hint (star 2: the knocks)
      await page.keyboard.down("KeyW"); await page.waitForTimeout(600);
      const run = await page.evaluate(() => { const d = window.__dbg; return d.P.vel.clone().addScaledVector(d.P.up, -d.P.vel.dot(d.P.up)).length(); });
      const why = await page.evaluate(() => ({ locked: Drama.locked, reading: window.__dbg.reading, hint: ui.hintText.textContent, keys: Object.keys(window.__dbg.keys).filter(k => window.__dbg.keys[k]) }));
      await page.waitForTimeout(600); await page.keyboard.up("KeyW");
      const w = await hero(page);
      c.ok("star " + (i + 1) + ": the world moves again and W walks", after.length > 0 && (dist(w.pos, g.pos) > 0.5 || run > 2), { movers: after.length, walked: dist(w.pos, g.pos), speed: run, why });
    }

    // no fall and no damage: in the air above the goomba of star 1
    await page.evaluate(() => { goToStar(0); hintOff(); const d = window.__dbg; d.health = 3; d.setInvuln(0); const gp = d.WindGardens.debug.coordsOf(d.WindGardens.debug.enemies.goomba.pos.clone().add(d.active.center)); d.place(gp.s, gp.l, 4); hint("באמצע הקפיצה."); });
    await page.waitForTimeout(150);
    let a = await hero(page);
    await page.waitForTimeout(3000);
    let b = await hero(page);
    c.ok("in the air above the goomba: no fall, no damage", a.reading && Math.abs(a.h - b.h) < 1e-4 && b.health === 3, { h: [a.h, b.h], health: b.health });
    // the grace: a jump pressed in a hurry does not close it unread; Enter after it does
    await page.evaluate(() => { hintOff(); hint("עוד רמז."); });
    await page.waitForTimeout(30);
    await page.keyboard.press("Space");
    a = await hero(page);
    c.ok("a press in the first moment does not close it", a.reading && a.hint, a);
    await page.waitForTimeout(500);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(100);
    b = await hero(page);
    c.ok("Enter goes on", !b.reading && !b.hint, b);
    await page.evaluate(() => hint("עוד רמז, עם הכפתור."));
    await page.waitForTimeout(100);
    await page.click("#hintGo");
    await page.waitForTimeout(100);
    b = await hero(page);
    c.ok("the Go-on button goes on at once", !b.reading && !b.hint, b);
    await page.evaluate(() => toast('טואד: ״מצאתם אותי!״', 2400));
    await page.waitForTimeout(150);
    c.ok("a line that quotes a character pauses too", (await hero(page)).reading);
    await page.waitForTimeout(450);
    await page.keyboard.press("KeyJ");
    await page.waitForTimeout(100);
    b = await page.evaluate(() => ({ reading: window.__dbg.reading, punchT: window.__dbg.P.punchT }));
    c.ok("Punch goes on, without a punch", !b.reading && b.punchT <= 0, b);
    await page.evaluate(() => toast("יפה!", 900));
    await page.waitForTimeout(150);
    c.ok("a plain cheer does not pause", !(await hero(page)).reading);
    c.ok("no page errors", h.errors.length === 0, h.errors.join(" | "));
    failed += c.report();
    await h.close();
  }

  // ---------- emulated touch (a 740x360 landscape phone, not a real device) ----------
  {
    const h = await H.open({ autoRead: false, viewport: { width: 740, height: 360 }, context: { hasTouch: true, isMobile: true } });
    const { page } = h;
    const c = H.checker("reading pause (emulated touch)");
    const cdp = await h.context.newCDPSession(page);
    const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(p => ({ x: p[0], y: p[1], id: p[2] })) });
    const btn = id => page.evaluate(id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, id);
    await page.evaluate(() => { window.__dbg.pause = false; goToStar(0); hintOff(); window.__dbg.health = 3; });
    await page.waitForTimeout(1000);
    await page.evaluate(() => hint("רמז בטלפון."));
    await page.waitForTimeout(600);
    const a = await hero(page);
    await h.shot("read-pause-phone");
    const gb = await btn("hintGo");
    c.ok("the Go-on button shows on the phone, inside the screen", a.reading && a.go && gb[0] > 0 && gb[0] < 740 && gb[1] > 0 && gb[1] < 360, gb);
    const jb = await btn("jumpBtn");
    await touch("touchStart", [[jb[0], jb[1], 1]]); await touch("touchEnd", []);
    await page.waitForTimeout(120);
    const b = await hero(page);
    c.ok("a tap on Jump goes on, without a jump", !b.reading && !b.hint && b.vUp < 1 && b.h - a.h < 0.05, b);
    await page.evaluate(() => hint("רמז שני."));
    await page.waitForTimeout(600);
    await touch("touchStart", [[gb[0], gb[1], 2]]); await touch("touchEnd", []);
    await page.waitForTimeout(120);
    c.ok("a tap on the Go-on button goes on", !(await hero(page)).reading);
    // the stick works again after the pause
    const p0 = await hero(page);
    await touch("touchStart", [[120, 260, 3]]); await touch("touchMove", [[120, 200, 3]]);
    await page.waitForTimeout(700);
    await touch("touchEnd", []);
    const p1 = await hero(page);
    c.ok("the stick walks after the pause", dist(p0.pos, p1.pos) > 0.5, dist(p0.pos, p1.pos));
    c.ok("no page errors", h.errors.length === 0, h.errors.join(" | "));
    failed += c.report();
    await h.close();
  }
  process.exit(failed ? 1 : 0);
})();
