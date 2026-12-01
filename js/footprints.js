"use strict";

/* ============================================================
   Footprints (issue #34). The hero leaves prints on soft ground (grass, dirt, mud,
   ash) that fade after a few seconds; a landing leaves both feet at once, deeper
   the harder it was. Bowser's steps leave big scorched prints on star 4.

   Cost (docs/performance-rules.md): one InstancedMesh for every print, one draw
   call, 64 quads. The fade is an instance attribute, so a frame only rewrites 64
   floats. Off with index.html?fx=-prints.
   ============================================================ */
const Footprints = (() => {
  const V3 = THREE.Vector3;
  const N = 64;
  // per surface: colour, how dark, how long it stays (s), how big; hard ground keeps no print
  const LOOK = {
    grass:  { color: 0x2f4a22, alpha: 0.4, life: 6, k: 1 },
    dirt:   { color: 0x5a3c1e, alpha: 0.55, life: 7, k: 1 },
    mud:    { color: 0x1e1a14, alpha: 0.6,  life: 10, k: 1.1 },
    ash:    { color: 0x141012, alpha: 0.55, life: 9, k: 1 },
    scorch: { color: 0x2a0c06, alpha: 0.7,  life: 9, k: 1 }
  };
  let mesh = null, fade = null, col = null, scene = null, clock = 0, head = 0;
  const prints = [];                     // { born, life, alpha }
  const _m = new THREE.Matrix4(), _r = new V3(), _b = new V3(), _p = new V3(), _s = new V3(), _q = new THREE.Quaternion(), _c = new THREE.Color();

  function soleTexture() {
    const cv = document.createElement("canvas"); cv.width = 32; cv.height = 64;
    const c = cv.getContext("2d");
    c.fillStyle = "#fff"; c.shadowColor = "#fff"; c.shadowBlur = 3;
    c.beginPath(); c.ellipse(16, 21, 10.5, 15, 0, 0, Math.PI * 2); c.fill();     // the front of the sole, toes up
    c.beginPath(); c.ellipse(16, 50, 7.5, 9, 0, 0, Math.PI * 2); c.fill();       // the heel
    const t = new THREE.CanvasTexture(cv); t.minFilter = THREE.LinearFilter;
    return t;
  }
  function init(sc) {
    if (mesh) return;
    scene = sc;
    const geo = new THREE.PlaneGeometry(0.27, 0.46);
    geo.rotateX(-Math.PI / 2);                                // flat; the toes (top of the texture) toward -z
    fade = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); fade.setUsage(THREE.DynamicDrawUsage);
    col = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    geo.setAttribute("aFade", fade); geo.setAttribute("aCol", col);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: soleTexture() } },
      vertexShader: [
        "attribute float aFade; attribute vec3 aCol;",
        "varying vec2 vUv; varying float vFade; varying vec3 vCol;",
        "void main() {",
        "  vUv = uv; vFade = aFade; vCol = aCol;",
        "  vec4 p = vec4(position, 1.0);",
        "  #ifdef USE_INSTANCING",
        "  p = instanceMatrix * p;",
        "  #endif",
        "  gl_Position = projectionMatrix * modelViewMatrix * p;",
        "}"].join("\n"),
      fragmentShader: [
        "uniform sampler2D map;",
        "varying vec2 vUv; varying float vFade; varying vec3 vCol;",
        "void main() {",
        "  float a = texture2D(map, vUv).a * vFade;",
        "  if (a < 0.01) discard;",
        "  gl_FragColor = vec4(vCol, a);",
        "}"].join("\n"),
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    });
    mesh = new THREE.InstancedMesh(geo, mat, N);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.userData.noCast = true; mesh.visible = false;
    for (let i = 0; i < N; i++) { _m.makeScale(0, 0, 0); mesh.setMatrixAt(i, _m); prints.push({ born: -99, life: 1, alpha: 0 }); }
    scene.add(mesh);
  }
  const on = () => !(typeof FX !== "undefined" && FX.prints === false);

  // one print: pos on the ground, up, fwd (where the toes point), side -1 left / +1 right
  function place(pos, up, fwd, side, surface, size, depth) {
    const L = LOOK[surface];
    if (!mesh || !L || !on()) return false;
    const k = Math.pow(Math.max(0.5, size || 1), 0.85) * L.k;
    _b.copy(fwd).addScaledVector(up, -fwd.dot(up));
    if (_b.lengthSq() < 1e-6) return false;
    _b.normalize().negate();                                 // local +z points back
    _r.crossVectors(up, _b).normalize();
    _p.copy(pos).addScaledVector(up, 0.035).addScaledVector(_r, side * 0.12 * k);
    _m.makeBasis(_r, up, _b);
    _q.setFromRotationMatrix(_m);
    _s.set(side < 0 ? -k : k, 1, k);                         // the left foot is the mirror of the right
    _m.compose(_p, _q, _s);
    const i = head; head = (head + 1) % N;
    mesh.setMatrixAt(i, _m); mesh.instanceMatrix.needsUpdate = true;
    _c.setHex(L.color); col.setXYZ(i, _c.r, _c.g, _c.b); col.needsUpdate = true;
    const pr = prints[i]; pr.born = clock; pr.life = L.life; pr.alpha = Math.min(0.85, L.alpha * (depth || 1));
    mesh.visible = true;
    return true;
  }
  function step(pos, up, fwd, side, surface, size) { return place(pos, up, fwd, side, surface, size, 1); }
  // a landing: both feet side by side, darker the harder it was
  function land(pos, up, fwd, surface, size, speed) {
    if ((speed || 0) < 4) return false;
    const d = 1 + Math.min(0.6, ((speed || 0) - 4) / 20);
    place(pos, up, fwd, -1, surface, size, d);
    return place(pos, up, fwd, 1, surface, size, d);
  }
  function update(dt) {
    clock += dt;
    if (!mesh || !mesh.visible) return;
    let any = false;
    for (let i = 0; i < N; i++) {
      const p = prints[i], age = clock - p.born;
      const a = age > p.life ? 0 : p.alpha * Math.min(1, (p.life - age) / 2.5) * Math.min(1, age / 0.08 + 0.4);
      fade.array[i] = a;
      if (a > 0) any = true;
    }
    fade.needsUpdate = true;
    if (!any) mesh.visible = false;
  }
  function clear() {
    if (!mesh) return;
    for (const p of prints) p.born = -99;
    fade.array.fill(0); fade.needsUpdate = true;
    mesh.visible = false;
  }
  function count() { let n = 0; for (const p of prints) if (clock - p.born < p.life) n++; return n; }

  return { init, step, land, update, clear, count, get mesh() { return mesh; }, LOOK };
})();
