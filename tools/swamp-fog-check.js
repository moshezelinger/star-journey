"use strict";
// Checks the 20 m cut-off and height falloff using pixels from real WebGL materials.
const H = require("./harness");

(async () => {
  const c = H.checker("Ink Swamp height fog");
  for (const disabled of [false, true]) {
    const h = await H.open({
      play: false,
      viewport: { width: 640, height: 360 },
      query: disabled ? "?fx=-drama,-swampMist" : "?fx=-drama",
      init: () => {
        const raf = window.requestAnimationFrame;
        window.requestAnimationFrame = callback => callback.name === "animate" ? 0 : raf(callback);
      }
    });
    try {
      const result = await h.page.evaluate(() => {
        const d = window.__dbg;
        d.pause = true;
        d.goTo(2);
        animate();
        const fog = scene.fog;
        const probeScene = new THREE.Scene();
        probeScene.fog = fog;
        const probeCamera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
        const target = new THREE.WebGLRenderTarget(1, 1);
        const marker = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial());
        probeScene.add(marker);
        const forward = new THREE.Vector3();
        const pixel = new Uint8Array(4);
        function contrast(distance, height) {
          const { worldPos } = d.InkSwamp.debug;
          probeCamera.position.copy(worldPos(40, 0, height));
          forward.copy(worldPos(41, 0, height)).sub(probeCamera.position).normalize();
          marker.position.copy(probeCamera.position).addScaledVector(forward, distance);
          probeCamera.lookAt(marker.position);
          marker.quaternion.copy(probeCamera.quaternion);
          const colors = [0xff00ff, 0x00ff00].map(color => {
            marker.material.color.setHex(color);
            renderer.setRenderTarget(target);
            renderer.render(probeScene, probeCamera);
            renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
            return [...pixel];
          });
          renderer.setRenderTarget(null);
          return Math.abs(colors[0][1] - colors[1][1]);
        }
        const close = contrast(6, 2), mid = contrast(17, 2), far = contrast(31, 2), above = contrast(31, 13);
        const cutoff = fog.far;
        const mist = d.active.detail.getObjectByName("Ink Swamp low mist");
        const sw = d.InkSwamp.debug;
        sw.state.marioScene = "waiting";
        sw.state.ferry.state = "arrived";
        d.place(151.5, 0, 0.2);
        for (let i = 0; i < 45 && sw.state.marioScene !== "fight"; i++) d.step(1);
        const entered = sw.state.marioScene === "fight";
        const fadeSample = () => {
          animate();
          return { density: mist?.material.uniforms.density.value, visible: mist?.visible, contrast: contrast(31, 2) };
        };
        const start = fadeSample();
        d.setInvuln(8);
        d.step(150);
        const halfway = fadeSample();
        d.step(152);
        const cleared = fadeSample();
        window.goToStar(2);
        const restarted = fadeSample();
        target.dispose();
        marker.geometry.dispose();
        marker.material.dispose();

        const otherStars = [0, 1, 3].map(index => {
          d.goTo(index);
          animate();
          return scene.fog.near;
        });
        return { close, mid, far, above, cutoff, otherStars, entered, start, halfway, cleared, restarted };
      });
      if (disabled) {
        c.ok("FX switch restores distance visibility", result.far > 100 && result.cutoff > 31, result);
      } else {
        c.ok("near objects stay clear and soften into the fog", result.close > 200 && result.mid < result.close && result.mid > 80, result);
        c.ok("ground-level objects blend fully into fog at 20 m", result.cutoff === 31 && result.far <= 1, result);
        c.ok("the same distance stays visible above the tree trunks", result.above > 200, result);
        c.ok("other stars keep their original fog range", result.otherStars.every(near => near > 31), result.otherStars);
        const { entered, start, halfway, cleared, restarted } = result;
        c.ok("the fight gradually clears both fog layers", entered && start.contrast <= 1 && start.density === 1
          && halfway.contrast > 110 && halfway.contrast < 145 && Math.abs(halfway.density - 0.5) < 0.01
          && cleared.contrast > 200 && !cleared.visible, { entered, start, halfway, cleared });
        c.ok("restarting the swamp restores both layers", restarted.visible && restarted.density === 1 && restarted.contrast <= 1, restarted);
      }
      c.ok("no WebGL or browser errors", !h.errors.length, h.errors.map(error => error.split("\n")[0]));
    } finally {
      await h.close();
    }
  }
  process.exitCode = c.report() ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
