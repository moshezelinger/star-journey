"use strict";
// The game on a browser without WebGL2 (older phones and tablets). three.js r128
// then falls back to WebGL1, where shaders that use dFdx/dFdy (the grain and its
// relief, js/grain.js) compile only if the material asks for the derivatives
// extension. This check hides WebGL2, lands on each star, compiles every
// material and fails on any shader error. Chromium (ANGLE) is lenient and
// compiles dFdx without the extension, so the last test reads the flag itself:
// stricter WebGL1 browsers (Safari before WebGL2) reject such a shader.
const H = require("./harness");

const STARS = ["Wind Gardens", "Basalt Mines", "Ink Swamp", "Furnace Moon"];

(async () => {
  const c = H.checker("WebGL1 fallback");
  const h = await H.open({
    init: () => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, attrs) {
        return type === "webgl2" ? null : get.call(this, type, attrs);
      };
    }
  });
  try {
    const isWebGL2 = await h.page.evaluate(() => renderer.capabilities.isWebGL2);
    c.ok("the renderer runs on WebGL1", !isWebGL2);
    for (const [i, name] of STARS.entries()) {
      const before = h.errors.length;
      const r = await h.page.evaluate(i => {
        const d = window.__dbg;
        d.goTo(i);
        d.step(30);
        renderer.compile(scene, camera);   // every material, seen or not
        renderer.render(scene, camera);
        const gl = renderer.getContext();
        const px = new Uint8Array(4);
        gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return { calls: renderer.info.render.calls, programs: renderer.info.programs.length, px: Array.from(px) };
      }, i);
      const errs = h.errors.slice(before).filter(e => /shader|WebGLProgram|program/i.test(e));
      c.ok(name + ": every shader compiles", errs.length === 0, errs.length ? errs[0].slice(0, 160) : r.programs + " programs");
    }
    const grain = await h.page.evaluate(() => {
      let n = 0, derivatives = 0;
      scene.traverse(o => {
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of ms) if (m.onBeforeCompile && m.onBeforeCompile.toString().includes("inject")) {
          n++; if (m.extensions && m.extensions.derivatives) derivatives++;
        }
      });
      return { n, derivatives };
    });
    c.ok("grain materials ask for the derivatives extension", grain.n === 0 || grain.derivatives === grain.n, grain);
  } finally {
    const failed = c.report();
    await h.close();
    process.exit(failed ? 1 : 0);
  }
})();
