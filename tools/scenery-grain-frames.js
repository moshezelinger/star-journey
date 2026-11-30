"use strict";
// Capture natural and built surfaces with and without grain. Run with "before"
// from a baseline checkout, then pass that checkout's tools/out on the new branch.
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const H = require("./harness");

const VIEWS = [
  { name: "wind", level: "WindGardens", route: [4, 2], parts: [
    { name: "bark", color: 0xc9a06a, near: [10, -7], distance: 3.6 },
    { name: "foliage", color: 0x55bf60, near: [10, -7], distance: 5 },
    { name: "masonry", color: 0xf0e2c0, near: [135, 0], focus: [134, 0, 5], distance: 5 }
  ] },
  { name: "basalt", level: "BasaltMines", route: [54, 1], parts: [
    { name: "bark", color: 0x6b4a2e, near: [5, 9], distance: 4 },
    { name: "stone", color: 0xffffff, type: "CylinderGeometry", near: [44, 10], distance: 5 },
    { name: "timber", color: 0x6e4c2c, near: [57, -5], focus: [57.2, -5, 3.5], distance: 4 }
  ] },
  { name: "ink", level: "InkSwamp", route: [66, 7], parts: [
    { name: "bark", color: 0x3a2e26, near: [70, 10], distance: 4.5 },
    { name: "stone", color: 0x6a6470, near: [47, 0], distance: 4 },
    { name: "timber", color: 0xc89a5a, near: [103, 0], distance: 4 }
  ] },
  { name: "furnace", level: "FurnaceMoon", route: [13, 4], parts: [
    { name: "stone", color: 0x2e2a2e, near: [12, 9], distance: 3.5 },
    { name: "masonry", color: 0x3a3236, near: [22, 0], distance: 4.5 }
  ] }
];

async function capture(mode) {
  const h = await H.open({ viewport: { width: 1024, height: 576 }, query: mode === "off" ? "?fx=-sceneryGrain" : "" });
  try {
    const rows = [];
    for (const [index, view] of VIEWS.entries()) {
      const result = await h.page.evaluate(({ index, view }) => {
        const d = window.__dbg;
        d.goTo(index);
        const p = d.active, level = d[view.level].debug;
        const [s, l] = view.route;
        d.place(s, l, level.query(level.worldPos(s, l, 0), 0).radius - p.radius + 0.1);
        d.step(30);
        d.DayCycle.setMoment("morning");
        updatePlanetDetail();
        updateHeroShadow();
        const draw = snapshot => {
          DayCycle.apply(camera, P.pos, p.center);
          renderer.render(scene, camera);
          const { calls, triangles } = renderer.info.render;
          return { calls, triangles, png: snapshot ? renderer.domElement.toDataURL().split(",")[1] : undefined };
        };
        const counts = draw(false);
        const meshes = [];
        scene.traverseVisible(o => { if (o.isMesh || o.isPoints || o.isLine) meshes.push(o); });
        const meshWorld = new THREE.Matrix4();
        const initialCamera = { p: camera.position.clone(), q: camera.quaternion.clone(), up: camera.up.clone() };
        const shots = view.parts.map(part => {
          const anchor = level.worldPos(...part.near, 0);
          let target, sample, best = Infinity;
          p.detail.traverseVisible(o => {
            if (o.material?.color?.getHex() !== part.color || (part.type && o.geometry.type !== part.type)) return;
            if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
            const center = o.geometry.boundingSphere.center;
            const take = point => {
              const distance = point.distanceToSquared(anchor);
              if (distance < best) { sample = o; target = point; best = distance; }
            };
            if (!o.isInstancedMesh) {
              take(center.clone().applyMatrix4(o.matrixWorld));
            } else {
              for (let i = 0; i < o.count; i++) {
                o.getMatrixAt(i, meshWorld);
                take(center.clone().applyMatrix4(meshWorld).applyMatrix4(o.matrixWorld));
              }
            }
          });
          if (!sample) throw new Error(`Missing ${view.name} ${part.name} material`);
          if (part.focus) target = level.worldPos(...part.focus);
          const up = target.clone().sub(p.center).normalize();
          const forward = level.worldPos(part.near[0] + 1, part.near[1], 0).sub(anchor).normalize();
          const side = forward.clone().cross(up).normalize();
          camera.up.copy(up);
          camera.position.copy(target).addScaledVector(forward, -part.distance).addScaledVector(side, part.distance * 0.55).addScaledVector(up, part.distance * 0.32);
          camera.lookAt(target);
          const context = draw(true);
          const hidden = meshes.filter(o => o !== sample && o.visible);
          for (const o of hidden) o.visible = false;
          const near = draw(true);
          camera.position.copy(target).addScaledVector(up, 110).addScaledVector(forward, -40);
          camera.lookAt(target);
          const far = draw(true);
          for (const o of hidden) o.visible = true;
          camera.position.copy(initialCamera.p); camera.quaternion.copy(initialCamera.q); camera.up.copy(initialCamera.up);
          return { materialProfile: sample.material.userData.sceneryGrain, context, near, far };
        });
        const grass = meshes.find(o => o.isInstancedMesh && o.material?.vertexColors && o.material?.side === THREE.DoubleSide);
        const uniforms = grass && renderer.properties.get(grass.material).uniforms;
        return { counts, shots, grass: !!uniforms?.uWind && !!uniforms?.uTime };
      }, { index, view });
      for (const [i, shot] of result.shots.entries()) {
        for (const kind of ["context", "near", "far"]) {
          const filename = path.join(H.OUT, `scenery-${mode}-${view.name}-${view.parts[i].name}-${kind}.png`);
          fs.writeFileSync(filename, Buffer.from(shot[kind].png, "base64"));
          shot[kind] = filename;
        }
      }
      rows.push(result);
    }
    if (h.errors.length) throw new Error(h.errors.map(e => e.split("\n")[0]).join("\n"));
    return rows;
  } finally {
    await h.close();
  }
}

async function difference(a, b) {
  const [first, second] = await Promise.all([sharp(a).raw().toBuffer(), sharp(b).raw().toBuffer()]);
  let changed = 0;
  for (let i = 0; i < first.length; i++) if (first[i] !== second[i]) changed++;
  return changed / first.length;
}

(async () => {
  const baseline = process.argv[2];
  if (baseline === "before") return capture("before");
  const off = await capture("off"), on = await capture("on");
  const check = H.checker("Scenery grain");
  check.ok("Wind Gardens grass keeps its wind shader", on[0].grass);
  for (const [i, view] of VIEWS.entries()) {
    const { calls, triangles } = on[i].counts;
    check.ok(`${view.name}: draw counts match`, off[i].counts.calls === calls && off[i].counts.triangles === triangles, { calls, triangles });
    for (const [j, part] of view.parts.entries()) {
      const a = off[i].shots[j], b = on[i].shots[j];
      const label = `${view.name} ${part.name}`;
      const near = await difference(a.near, b.near);
      check.ok(`${label}: profile visible close up`, b.materialProfile === part.name && near > 0.005, `${(near * 100).toFixed(1)}% of channels changed`);
      check.ok(`${label}: fades out at a distance`, await difference(a.far, b.far) === 0);
      if (baseline) {
        const before = path.join(baseline, `scenery-before-${view.name}-${part.name}-near.png`);
        check.ok(`${label}: matches the original when disabled`, await difference(before, a.near) === 0);
      }
    }
  }
  process.exitCode = check.report() ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
