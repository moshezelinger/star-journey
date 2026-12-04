"use strict";
const H = require("./harness");
const { frame } = require("./sky-frames");
(async () => {
  const c = H.checker("Furnace Moon boss sky");
  for (const disabled of [false, true]) {
    const h = await H.open({query: disabled ? "?fx=-bossSky,-drama" : "?fx=-drama"});
    try {
      const sample = async (setup) => {
        if (setup) await h.page.evaluate(setup);
        const draws = await frame(h.page);
        const state = await h.page.evaluate(() => {
          const hole = scene.getObjectByName("cosmos-black-hole");
          return {name: DayCycle.state.name, red: scene.background.getHex() === 0x39091d,
            close: hole.material.uniforms.bossView.value === 1, strength: hole.material.uniforms.strength.value,
            sun: sunDisc.visible, depth: hole.material.depthTest};
        });
        return {...state, calls: draws.calls, triangles: draws.triangles};
      };
      const normal = await sample(() => { __dbg.goTo(3); DayCycle.setMoment("noon"); __dbg.step(1); });
      c.ok("landing stays normal", !normal.red && !normal.close, normal);
      const waiting = await sample(() => { const f=FurnaceMoon.debug; f.skipToJrFight(); __dbg.place(56,0,f.terrainH(56,0)+.1); __dbg.step(1); });
      c.ok("waiting is not combat", !waiting.red && !waiting.close, waiting);
      const jr = await sample(() => { const f=FurnaceMoon.debug; f.giveDeflect(); __dbg.place(60,0,f.terrainH(60,0)+.1); __dbg.step(2); });
      c.ok("pillar fight uses selected sky", disabled ? !jr.red && !jr.close : jr.red && jr.close && jr.strength===1 && !jr.sun && jr.depth, jr);
      await h.shot("boss-sky-jr-"+(disabled?"off":"on"));
      const bowser = await sample(() => { const f=FurnaceMoon.debug; f.skipToBowser(); __dbg.place(86,0,f.terrainH(86,0)+.2); __dbg.setInvuln(99); __dbg.step(180); });
      c.ok("Bowser uses selected sky", disabled ? !bowser.red && !bowser.close : bowser.red && bowser.close, bowser);
      await h.shot("boss-sky-bowser-"+(disabled?"off":"on"));
      const night = await sample(() => DayCycle.setMoment("night"));
      c.ok("boss sky independent of clock", disabled ? !night.red && !night.close : night.red && night.close, night);
      const win = await sample(() => { FurnaceMoon.debug.state.beaten=true; });
      c.ok("defeat restores sky", !win.red && !win.close, win);
      const other = await sample(() => { __dbg.goTo(2); __dbg.step(1); });
      c.ok("other star unaffected", !other.red && !other.close, other);
      c.ok("no browser errors", !h.errors.length, h.errors);
    } finally { await h.close(); }
  }
  process.exitCode = c.report() ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode=1; });
