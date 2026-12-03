"use strict";

// Scenario poses use the whole avatar, so imported Mario and the swamp's avatars
// share the same reaction. One reusable instanced mesh, no added lights/textures.
const HeroReaction = (() => {
  let actor, effect, current = null;
  const base = new THREE.Vector3(), scale = new THREE.Vector3();
  const facing = new THREE.Quaternion(), tilt = new THREE.Quaternion();
  const axis = new THREE.Vector3(1, 0, 0), dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const smooth = (a, b, t) => THREE.MathUtils.smoothstep(t, a, b);

  function init(hero, scene) {
    actor = hero;
    effect = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: .72, depthWrite: false }), 24);
    effect.name = "hero reaction particles";
    effect.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    effect.frustumCulled = false;
    effect.visible = false;
    scene.add(effect);
  }
  function clear() {
    if (current) {
      actor.position.copy(base); actor.quaternion.copy(facing); actor.scale.copy(scale);
      actor.visible = true;
    }
    current = null;
    if (effect) effect.visible = false;
  }
  function begin(kind, fatal) {
    clear();
    base.copy(actor.position); facing.copy(actor.quaternion); scale.copy(actor.scale);
    current = { kind, fatal };
    pose(0);
  }
  function pose(k) {
    if (!current) return;
    const { kind, fatal } = current;
    actor.position.copy(base); actor.quaternion.copy(facing); actor.scale.copy(scale); actor.visible = true;
    const recover = fatal ? 1 : 1 - smooth(.70, 1, k);
    if (kind === "impact") {
      // Rotate around the feet, then lift the back just off the local ground.
      const fall = smooth(0, .25, k) * recover;
      actor.translateY(.32 * fall);
      actor.quaternion.multiply(tilt.setFromAxisAngle(axis, -Math.PI / 2 * fall));
    } else if (kind === "sting") {
      const swell = 1 + 1.15 * smooth(0, .58, k);
      actor.scale.set(scale.x * swell, scale.y * (1 + .35 * (swell - 1)), scale.z * swell);
      // A short cartoon pop, then reform if this was only one health point.
      actor.visible = k < .62 || (!fatal && k > .86);
      if (k > .86 && !fatal) actor.scale.copy(scale).multiplyScalar(smooth(.86, 1, k));
    } else if (kind === "water") {
      actor.translateY(-2.5 * smooth(0, 1, k));
      actor.quaternion.multiply(tilt.setFromAxisAngle(axis, -.35 * smooth(0, 1, k)));
    } else if (kind === "fire") {
      const sway = reduced.matches ? 0 : Math.sin(k * 24) * .12;
      actor.quaternion.multiply(tilt.setFromAxisAngle(axis, sway * recover));
      if (fatal) actor.scale.copy(scale).multiplyScalar(1 - .65 * smooth(.7, 1, k));
    }
    effect.visible = FX.reactions && kind !== "impact";
    if (!effect.visible) return;
    effect.position.copy(base); effect.quaternion.copy(facing);
    effect.material.opacity = kind === "water" ? .48 : .82;
    const count = QUALITY.name === "low" || reduced.matches ? 12 : 24;
    effect.count = count;
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996, phase = (k * 3 + i / count) % 1;
      let size = .08;
      if (kind === "water") {
        dummy.position.set(Math.cos(a) * .55, .3 + phase * 2.8 - k * 1.5, Math.sin(a) * .55);
        size = .045 + .08 * phase; color.setHex(0xadefff);
      } else if (kind === "fire") {
        dummy.position.set(Math.cos(a) * .5 * (1 - phase), .15 + phase * 2.7, Math.sin(a) * .5 * (1 - phase));
        size = (.16 + .18 * (1 - phase)) * (fatal ? 1 : recover);
        color.setHex(i % 3 ? 0xff701d : 0xffdc55);
      } else {
        const pop = Math.max(0, (k - .62) / .38);
        dummy.position.set(Math.cos(a) * pop * 3, 1 + Math.sin(i * 1.7) * pop * 2, Math.sin(a) * pop * 3);
        size = k >= .62 ? .19 * (1 - pop) : 0;
        color.setHex(i % 2 ? 0xffe087 : 0xffffff);
      }
      dummy.rotation.set(0, 0, 0); dummy.scale.set(size, kind === "fire" ? size * 2.5 : size, size);
      dummy.updateMatrix(); effect.setMatrixAt(i, dummy.matrix); effect.setColorAt(i, color);
    }
    effect.instanceMatrix.needsUpdate = true;
    effect.instanceColor.needsUpdate = true;
  }
  return { init, begin, pose, clear, get kind() { return current && current.kind; } };
})();
