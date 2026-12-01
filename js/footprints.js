"use strict";
const Footprints = (() => {
  const TTL = 5, colors = { dirt: 0x513922, grass: 0x3c5632, mud: 0x35243a, ash: 0x291e22 };
  const capacity = 36;
  let mesh, stamps, serial = 0, time = 0, last = -TTL;
  const elapsed = { value: 0 };
  function init(scene) {
    if (!FX.footprints || mesh) return;
    const sole = new THREE.Shape();
    sole.moveTo(-0.095, -0.2);
    sole.bezierCurveTo(-0.15, -0.09, -0.16, 0.03, -0.14, 0.14);
    sole.bezierCurveTo(-0.12, 0.26, 0.13, 0.28, 0.14, 0.12);
    sole.bezierCurveTo(0.13, 0.01, 0.07, -0.06, 0.095, -0.18);
    sole.bezierCurveTo(0.11, -0.28, -0.1, -0.28, -0.095, -0.2);
    const geometry = new THREE.ShapeGeometry(sole, 4);
    geometry.rotateX(Math.PI / 2);
    stamps = new THREE.InstancedBufferAttribute(new Float32Array(capacity).fill(-TTL), 1);
    stamps.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("birth", stamps);
    const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.54, depthWrite: false,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    material.onBeforeCompile = shader => {
      shader.uniforms.markTime = elapsed;
      shader.vertexShader = "attribute float birth; varying float born;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nborn = birth;");
      shader.fragmentShader = "uniform float markTime; varying float born;\n" + shader.fragmentShader.replace("#include <alphatest_fragment>",
        "diffuseColor.a *= 1.0 - smoothstep(1.75, 5.0, markTime - born); if (diffuseColor.a < 0.008) discard;\n#include <alphatest_fragment>");
    };
    mesh = new THREE.InstancedMesh(geometry, material, capacity);
    // the colour buffer made by hand: three r128 sizes it from .count (0 here) when setColorAt first runs,
    // which left it empty and every print black
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    mesh.name = "Player footprints";
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
  }
  const normal = new THREE.Vector3(), across = new THREE.Vector3(), at = new THREE.Vector3(),
    side = new THREE.Vector3(), ahead = new THREE.Vector3(), forward = new THREE.Vector3(),
    slope = new THREE.Vector3(), matrix = new THREE.Matrix4(), color = new THREE.Color();
  function stamp(planet, level, pos, face, foot, surface, mass) {
    if (!mesh || !colors[surface]) return;
    const center = planet.center, h = pos.distanceTo(center) - planet.radius;
    normal.copy(pos).sub(center).normalize();
    across.crossVectors(normal, face).normalize();
    at.copy(pos).addScaledVector(across, foot * 0.23 * mass);
    function ground(p) {
      const hit = level.query(p, h + 0.4);
      if (hit.blocked || !Number.isFinite(hit.radius) || Math.abs(hit.radius - planet.radius - h) > 0.45) return false;
      p.sub(center).normalize().multiplyScalar(hit.radius).add(center);
      return true;
    }
    if (!ground(at)) return;
    side.copy(at).addScaledVector(across, 0.24);
    ahead.copy(at).addScaledVector(face, 0.24);
    if (!ground(side) || !ground(ahead)) return;
    forward.copy(ahead).sub(at).normalize();
    slope.crossVectors(forward, side.sub(at)).normalize();
    across.crossVectors(slope, forward).normalize();
    matrix.makeBasis(across, slope, forward).scale(new THREE.Vector3(mass, 1, mass));
    matrix.setPosition(at.addScaledVector(slope, 0.041));
    const i = serial++ % capacity;
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color.setHex(colors[surface]));
    stamps.setX(i, time);
    mesh.count = Math.min(serial, capacity);
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = stamps.needsUpdate = true;
    last = time;
    mesh.visible = true;
  }
  function update(dt) {
    if (!mesh) return;
    elapsed.value = time += dt;
    mesh.visible = time - last < TTL;
  }
  function clear() {
    if (!mesh) return;
    serial = mesh.count = 0;
    last = -TTL;
    mesh.visible = false;
  }
  return { init, stamp, update, clear, get count() { return mesh?.count || 0; }, get visible() { return !!mesh?.visible; } };
})();
