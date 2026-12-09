"use strict";
// Star 1 cloud rendering and the airborne puff, using the menu and real Space input.
// CHROME_PATH=/usr/bin/chromium node tools/cloud-jump-check.js [--shots]
const H = require("./harness");
const root = process.env.SJ_BASELINE;
const c = H.checker("cloud-and-double-jump");
const shots = process.argv.includes("--shots");
const ev = (h, fn, arg) => h.page.evaluate(fn, arg);
async function run(query, tag, baseline) {
  const harness = baseline ? require(root + "/tools/harness") : H;
  const h = await harness.open({ play: false, query, viewport: { width: 960, height: 540 } });
  try {
    const hiddenInMenu = await ev(h, () => !window.__dbg.planets[0].clouds?.visible);
    await h.page.locator("#starPick button").first().dispatchEvent("click");
    await ev(h, () => {
      const d = window.__dbg;
      d.pause = true;
      if (d.grant) d.grant();   // the double jump, earned with the ability coins on star 1 (issue #114)
      d.place(92, 0, 0.8); d.step(70);
      d.DayCycle.setMoment("morning"); DayCycle.apply(camera, d.P.pos, d.active.center);
      hintOff();
    });
    const cloud = await ev(h, () => {
      const p = window.__dbg.planets[0], o = p.clouds;
      renderer.render(scene, camera);
      const render = { ...renderer.info.render };
      let geometry = [], total = 0;
      if (o) o.traverse(m => { if (m.isMesh) {
        total++;
        if (m.geometry.isInstancedBufferGeometry) geometry = Array.from(m.geometry.attributes.cloudShape.array);
      } });
      return { hidden: !o?.visible, total, instances: o?.geometry?.instanceCount || 0, geometry, render };
    });
    if (shots) await h.shot(tag + "-clouds");
    await ev(h, () => {
      const d = window.__dbg;
      d.place(10, 0, 0.3); d.step(30); Dust.clear();
    });
    await h.page.keyboard.press("Space");
    const first = await ev(h, () => {
      const d = window.__dbg;
      d.step(15);
      return { count: Dust.count, jumps: d.P.airJumps, grounded: d.P.grounded, height: d.P.pos.distanceTo(d.active.center) };
    });
    await h.page.keyboard.press("Space");
    const second = await ev(h, () => {
      const d = window.__dbg;
      d.step(7);
      const dust = scene.getObjectByName("Footstep dust"), color = dust?.geometry.getAttribute("tint");
      const whites = color ? Array.from(color.array.slice(0, Dust.count * 3)).every(v => v >= 0.91) : false;
      return { count: Dust.count, visible: Dust.visible, jumps: d.P.airJumps, whites, height: d.P.pos.distanceTo(d.active.center) };
    });
    if (shots) await h.shot(tag + "-second-jump");
    const after = await ev(h, () => {
      window.__dbg.step(43);
      return { visible: Dust.visible, grounded: window.__dbg.P.grounded };
    });
    return { hiddenInMenu, cloud, first, second, after, errors: h.errors };
  } finally { await h.close(); }
}

(async () => {
  const on = await run("?q=medium&fx=-drama", "after", false);
  const off = await run("?q=medium&fx=-drama,-clouds,-dust", "off", false);
  c.ok("clouds are one batch of broad puffs, hidden in the orbital menu",
    on.hiddenInMenu && !on.cloud.hidden && on.cloud.total === 1 && on.cloud.instances === 26 &&
    on.cloud.geometry.every((v, i) => i % 3 === 2 || v >= (i % 3 ? 8 : 20)),
    { objects: on.cloud.total, puffs: on.cloud.instances });
  c.ok("only the second Space press releases nine white puffs beneath the airborne hero",
    !on.first.grounded && on.first.jumps === 1 && on.first.count === 0 &&
    on.second.whites && on.second.count === 9 && on.second.visible && on.second.jumps === 0 &&
    on.second.height > on.first.height, { first: on.first, second: on.second });
  c.ok("the airborne dust goes away", !on.after.visible && !on.after.grounded, on.after);
  c.ok("cloud and dust switches hide the visual effects, not the double jump",
    off.cloud.hidden && off.cloud.total === 0 && off.second.count === 0 && off.second.jumps === 0 &&
    Math.abs(on.second.height - off.second.height) < 1e-6);
  c.ok("no page or shader errors", on.errors.length === 0 && off.errors.length === 0, [...on.errors, ...off.errors]);
  if (root) {
    const before = await run("?q=medium&fx=-drama", "before", true);
    c.ok("new clouds cost fewer draw calls and triangles in the bridge view",
      on.cloud.render.calls < before.cloud.render.calls && on.cloud.render.triangles < before.cloud.render.triangles,
      { before: before.cloud.render, after: on.cloud.render });
  }
  process.exitCode = c.report() ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
