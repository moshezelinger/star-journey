"use strict";

/* ============================================================
   Day and night for Wind Gardens (issue #5).

   How the rotation is done (option A in docs/next-steps-star1.md):
   the planet does not move. The sun direction turns around the planet's
   axis instead, which looks the same from the ground and leaves physics,
   enemies, camera and every world coordinate untouched. The axis is the
   route's "right" (B), so the sun crosses the sky along the route: it rises
   behind Mario at the landing (lighting what the camera sees), stands over
   the route at noon and sets behind the windmill, which then shows as a
   silhouette at dusk.

   One light source: the directional sun. Sky colour, hemisphere (ambient)
   light, the purple rim fill, fog and stars all follow the sun's elevation
   over the middle of the route, interpolated between the key frames below.
   The length, the speed curve and the night darkness live in js/tuning.js.
   Time only advances in updatePlaying, so a paused game pauses the cycle;
   reset() returns to the start moment (TUNE.day.startAngle: night, for the landing on star 1).
   ============================================================ */
const DayCycle = (() => {
  const V3 = THREE.Vector3;
  const col = (h) => new THREE.Color(h);
  // Light that does not burn (FX.softLight, issue #173): the sun and the sky together light a pale
  // surface up to 1.6 at noon, and the screen shows nothing above 1, so grass and paths turned into a
  // flat bright stain. Lit materials now bend the light above KNEE towards 1 instead of cutting it
  // off, all three channels by the same factor so the hue stays. Below KNEE nothing changes: night,
  // dusk and every darker surface look exactly as before. Unlit glows are left alone.
  const KNEE = 0.62;
  if (FX.softLight) for (const lit of [THREE.ShaderLib.physical, THREE.ShaderLib.lambert]) lit.fragmentShader = lit.fragmentShader.replace("#include <tonemapping_fragment>", `
    float litPeak = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
    if (litPeak > ${KNEE}) gl_FragColor.rgb *= (${KNEE} + ${(1 - KNEE).toFixed(2)} * (1.0 - exp((${KNEE} - litPeak) / ${(1 - KNEE).toFixed(2)}))) / litPeak;
    #include <tonemapping_fragment>`);
  // key frames by sun elevation (degrees) over the middle of the route
  const KEYS = [
    { e: -34, name: "night",   sky: col(0x0b1230), fog: col(0x0d1433), sun: col(0x000000), sunI: 0,    hs: col(0x8a9ce8), hg: col(0x1c2244), hI: 0.72, rimI: 0.46, stars: 1 },
    { e: -15, name: "dusk",    sky: col(0x30305e), fog: col(0x3c3866), sun: col(0x000000), sunI: 0,    hs: col(0xa49ad8), hg: col(0x2a2040), hI: 0.58, rimI: 0.42, stars: 0.6 },
    { e: -2,  name: "sunset",  sky: col(0xe48c6c), fog: col(0xd8907c), sun: col(0xff8650), sunI: 0.42, hs: col(0xdcb2c8), hg: col(0x3a2a3a), hI: 0.66, rimI: 0.45, stars: 0 },
    { e: 9,   name: "golden",  sky: col(0xeec49a), fog: col(0xf0d2ae), sun: col(0xffc890), sunI: 0.9,  hs: col(0xdadcf0), hg: col(0x2e2540), hI: 0.76, rimI: 0.48, stars: 0 },
    { e: 26,  name: "morning", sky: col(0x9fd0ee), fog: col(0xcde4ee), sun: col(0xffe0b4), sunI: 0.9,  hs: col(0xc0daff), hg: col(0x231b3a), hI: 0.72, rimI: 0.45, stars: 0 },
    { e: 62,  name: "noon",    sky: col(0x86c6ee), fog: col(0xc0e0f2), sun: col(0xfff6e8), sunI: 0.88, hs: col(0xbcd8ff), hg: col(0x2a2440), hI: 0.72, rimI: 0.42, stars: 0 }
  ];
  const START_ELEV = 30;           // morning: warm, bright, readable

  let refs = null, t = 0, C = new V3(0, 1, 0), F = new V3(0, 0, 1), on = false;
  const out = { sky: new THREE.Color(), fog: new THREE.Color(), sun: new THREE.Color(), hs: new THREE.Color(), hg: new THREE.Color(), sunI: 0, hI: 0, rimI: 0, stars: 0, name: "" };
  const sunDir = new V3();
  const state = { elev: START_ELEV, daylight: 1, night: 0, phase: 0, name: "morning" };

  // the speed curve: x is the sun angle from noon on a uniform clock, f(x) the shown angle.
  // f'(x) = 1 - k cos x: slow around noon, fast around midnight. k = TUNE.day.morningHold.
  const warp = (x, k) => x - k * Math.sin(x);
  // A journey starts at TUNE.day.startAngle (degrees from noon, -180 to 180): -175, just past midnight, so the hero lands
  // on star 1 in the dark and sees his brother's lantern from far away (the landing talk); the
  // night passes quickly (morningHold) and the sun comes up about a minute into the play.
  function startX(k) {                       // uniform-clock angle that shows the start moment
    const a = TUNE.day.startAngle !== undefined ? TUNE.day.startAngle : -(90 - START_ELEV);
    const target = a * Math.PI / 180;
    let x = target;
    for (let i = 0; i < 20; i++) x -= (warp(x, k) - target) / (1 - k * Math.cos(x));
    return x;
  }

  // A sky dome (issue #5): the zenith takes the key frame's sky colour and the horizon the fog
  // colour, so far terrain melts into the sky instead of stopping at a flat backdrop. A soft
  // glow sits around the sun. It follows the camera and is drawn first, without depth.
  let dome = null;
  function makeDome() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, glow: { value: new THREE.Color() },
        up: { value: new V3(0, 1, 0) }, sunDir: { value: new V3(0, 1, 0) }, glowI: { value: 0 } },
      vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: [
        "uniform vec3 top; uniform vec3 horizon; uniform vec3 glow; uniform vec3 up; uniform vec3 sunDir; uniform float glowI;",
        "varying vec3 vDir;",
        "void main(){",
        "  vec3 d = normalize(vDir); float h = dot(d, up);",
        "  vec3 c = mix(horizon, top, smoothstep(-0.02, 0.55, h));",
        "  float sd = max(dot(d, sunDir), 0.0);",
        "  c += glow * glowI * (0.55 * pow(sd, 6.0) + 0.45 * pow(sd, 48.0));",
        "  gl_FragColor = vec4(c, 1.0);",
        "}"].join("\n"),
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false
    });
    dome = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), mat);
    dome.frustumCulled = false; dome.renderOrder = -10;
    dome.visible = false;
    refs.scene.add(dome);
  }

  // Sun shadows (issue #5): a shadow map that follows the hero, so trees, the bridge, the mill
  // and the hero himself shade the ground. Off on other planets and with ?fx=-shadows.
  function setupShadows() {
    const { sun, renderer } = refs;
    if (!renderer) return;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    sun.shadow.mapSize.set(QUALITY.shadowMap, QUALITY.shadowMap);
    const sc = sun.shadow.camera;
    sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 1; sc.far = 320;
    sc.updateProjectionMatrix();
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
    refs.scene.add(sun.target);
  }

  // refs: { scene, renderer, sun, hemi, rim, stars, sunDisc }
  function attach(r) {
    refs = r;
    GameShared.sky = state;
    if (FX.sky) makeDome();
    if (FX.shadows) setupShadows();
  }
  // up: unit direction of the middle of the route; forward: the route's +s direction there
  // air: what hangs in this star's air, { sky, fog, day, night } (the Furnace Moon's ash): how far the sky
  // and the haze go to those colours by day and by night. The lights stay as they are, so the route reads the same.
  let air = null;
  const airSky = new THREE.Color(), airFog = new THREE.Color();
  function configure(up, forward, a) {
    air = FX.ashSky && a || null;
    if (air) { airSky.setHex(air.sky); airFog.setHex(air.fog); }
    C.copy(up).normalize(); F.copy(forward).projectOnPlane(C).normalize();
  }
  function reset() { t = 0; }
  function update(dt) { t += dt; }
  function setEnabled(v) { on = v && FX.day; }

  function lerpKey(e) {
    let a = KEYS[0], b = KEYS[0], k = 0;
    if (e <= KEYS[0].e) { a = b = KEYS[0]; }
    else if (e >= KEYS[KEYS.length - 1].e) { a = b = KEYS[KEYS.length - 1]; }
    else for (let i = 0; i < KEYS.length - 1; i++) if (e < KEYS[i + 1].e) { a = KEYS[i]; b = KEYS[i + 1]; k = (e - a.e) / (b.e - a.e); break; }
    k = k * k * (3 - 2 * k);
    for (const key of ["sky", "fog", "sun", "hs", "hg"]) out[key].copy(a[key]).lerp(b[key], k);
    for (const key of ["sunI", "hI", "rimI", "stars"]) out[key] = a[key] + (b[key] - a[key]) * k;
    out.name = k < 0.5 ? a.name : b.name;
    return out;
  }

  // Sun angle from noon in radians, for the current time.
  function sunAngle() {
    const k = Math.min(0.9, Math.max(0, TUNE.day.morningHold));
    const p = t / Math.max(10, TUNE.day.length) + TUNE.day.startPhase;
    let x = startX(k) + p * Math.PI * 2;
    x = Math.atan2(Math.sin(x), Math.cos(x));       // keep in (-pi, pi]
    return warp(x, k);
  }

  const _up = new V3(), _glow = new THREE.Color(), _spaceDir = new V3(), _lightDir = new V3();
  const spaceSky = col(0x05060f), spaceSun = col(0xffedc9);
  // focus: the point the shadow map centres on (the hero); center: the planet centre
  function apply(camera, focus, center, space = 0, sunPosition = null, bossSky = false, swampFog = 0, lamps = 0) {
    if (!refs) return;
    const { scene, sun, hemi, rim, stars, sunDisc } = refs;
    const shadows = on && space < 0.75;
    if (FX.shadows && sun.castShadow !== shadows) sun.castShadow = shadows;
    if (dome) dome.visible = (on || bossSky) && space < 0.999;
    if (!on && !bossSky) {
      sun.target.position.set(0, 0, 0);                                       // other planets and the menu: the old night sky
      scene.background.setHex(0x05060f);
      scene.fog.near = 1e6; scene.fog.far = 1e6 + 1;
      if (swampFog) {
        SwampFog.apply(camera, focus, center, t, 0, scene.fog, swampFog);
        scene.background.lerp(scene.fog.color, swampFog);
      }
      sun.color.setHex(0xfff1d0); sun.intensity = 1.05; sun.position.set(60, 90, 40);
      hemi.color.setHex(0xbcd8ff); hemi.groundColor.setHex(0x231b3a); hemi.intensity = 0.85; hemi.position.set(0, 1, 0);
      rim.intensity = 0.5;
      if (sunPosition) {
        sun.position.copy(sunPosition).normalize().multiplyScalar(500);
        sun.intensity = 0.93;
        hemi.color.setHex(0xc1d2fa);
        hemi.intensity = 0.62;
      }
      stars.visible = true; stars.material.opacity = 0.9;
      sunDisc.visible = false;
      state.elev = 90; state.daylight = 1; state.night = 0; state.name = "space";
      return;
    }
    const beta = sunAngle();
    sunDir.copy(C).multiplyScalar(Math.cos(beta)).addScaledVector(F, Math.sin(beta)).normalize();
    const elev = 90 - Math.abs(beta) * 180 / Math.PI;
    const k = lerpKey(elev);
    // night darkness: 0 keeps dusk-like light, 1 the darkest allowed night
    const nd = Math.min(1, Math.max(0, TUNE.day.nightDarkness));
    const nightK = Math.min(1, Math.max(0, (-elev - 2) / 32));
    const dark = nightK * nd;
    const lightDir = _lightDir.copy(sunDir);
    if (sunPosition && focus) lightDir.lerp(_spaceDir.copy(sunPosition).sub(focus).normalize(), space).normalize();
    scene.background.copy(k.sky).lerp(KEYS[1].sky, nightK * (1 - nd));
    scene.fog.color.copy(k.fog).lerp(KEYS[1].fog, nightK * (1 - nd));
    if (air && !swampFog) {
      const w = THREE.MathUtils.lerp(air.day, air.night, nightK), low = 1 - 0.8 * nightK;       // the same ash, unlit at night
      scene.background.lerp(_glow.copy(airSky).multiplyScalar(low), w);
      scene.fog.color.lerp(_glow.copy(airFog).multiplyScalar(low), w);
    }
    // haze: far in daylight, closer at night so the far planet side fades into the dark
    scene.background.lerp(spaceSky, space);
    scene.fog.color.lerp(spaceSky, space);
    scene.fog.near = THREE.MathUtils.lerp(70 - 30 * dark, 1800, space);
    scene.fog.far = THREE.MathUtils.lerp(520 - 260 * dark, 12000, space);
    sun.color.copy(k.sun).lerp(spaceSun, space);
    sun.intensity = THREE.MathUtils.lerp(k.sunI, 1.05, space);
    // Cinematic sky only: keep a readable, warm key light regardless of the day clock.
    if (bossSky) {
      scene.background.setHex(0x39091d);
      scene.fog.color.setHex(0xb33c30);
      scene.fog.near = 85; scene.fog.far = 480;
      sun.color.setHex(0xffc6a0); sun.intensity = 0.9;
      lightDir.copy(C).addScaledVector(F, -0.4).normalize();
    }
    if (focus) {               // same direction as before; centred on the hero for the shadow map
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(lightDir, 150);
    } else { sun.target.position.set(0, 0, 0); sun.position.copy(sunDir).multiplyScalar(500); }
    hemi.color.copy(k.hs); hemi.groundColor.copy(k.hg);
    hemi.intensity = Math.max(TUNE.day.minAmbient, k.hI - 0.3 * dark);
    hemi.position.copy(C);
    rim.intensity = k.rimI;
    // lamps (0..1): a scene in the dark lit by lanterns (star 2, the big ape's rescue): at night the soft
    // light from all around turns warm and bright enough to read faces; by day it changes nothing
    if (lamps > 0) {
      const w = lamps * nightK;
      hemi.color.lerp(_glow.setHex(0xffe2bc), 0.7 * w); hemi.groundColor.lerp(_glow.setHex(0x6a5444), 0.8 * w);
      hemi.intensity += (0.92 - hemi.intensity) * w;
    }
    if (bossSky) {
      hemi.color.setHex(0xffdfd0); hemi.groundColor.setHex(0x372036);
      hemi.intensity = 0.72; rim.intensity = 0.46;
    }
    const starLight = bossSky ? 0.38 : THREE.MathUtils.lerp(k.stars, 1, space);
    stars.material.opacity = 0.9 * starLight;
    stars.visible = starLight > 0.01;
    if (dome) dome.material.uniforms.horizon.value.copy(scene.fog.color);
    if (swampFog) SwampFog.apply(camera, focus, center, t, nightK, scene.fog, swampFog);
    if (dome) {
      const u = dome.material.uniforms;
      SwampFog.shadeSky(dome.material, scene.fog, swampFog);
      dome.position.copy(camera.position);
      u.top.value.copy(scene.background);
      u.horizon.value.lerp(scene.fog.color, swampFog);
      if (center) _up.copy(camera.position).sub(center).normalize(); else _up.copy(C);
      u.up.value.copy(_up);
      u.sunDir.value.copy(sunDir);
      _glow.copy(k.sun).lerp(new THREE.Color(0xffffff), 0.25);
      u.glow.value.copy(_glow);
      u.glowI.value = (1 - space) * 0.55 * Math.max(0, Math.min(1, (elev + 8) / 10)) * (1 - 0.6 * Math.max(0, Math.min(1, (elev - 15) / 40)));
      if (bossSky) {
        u.sunDir.value.copy(lightDir);
        u.glow.value.setHex(0xff6735); u.glowI.value = 0.12;
      }
    }
    // a visible sun disc, following the camera like the starfield
    sunDisc.visible = !bossSky && elev > -6 && space < 0.92;
    if (sunDisc.visible) {
      sunDisc.position.copy(camera.position).addScaledVector(sunDir, 2600);
      sunDisc.material.color.copy(k.sun).lerp(new THREE.Color(0xffffff), Math.max(0, Math.min(1, elev / 40)));
      const s = 1 + 0.6 * Math.max(0, 1 - Math.abs(elev) / 12);   // a touch larger near the horizon
      sunDisc.scale.setScalar(s);
    }
    state.elev = elev;
    state.daylight = Math.min(1, Math.max(0, (elev + 6) / 20));
    state.night = nightK;
    state.phase = (t / Math.max(10, TUNE.day.length) + TUNE.day.startPhase) % 1;
    state.name = bossSky ? "boss" : k.name;
    if (bossSky) { state.daylight = 0.75; state.night = 0.25; }
  }

  // For QA and the debug panel: jump to a moment by its sun angle from noon (degrees).
  // morning -60, noon 0, dusk 92 (the sun on the horizon), twilight 100, midnight 180.
  const MOMENTS = { morning: -60, noon: 0, dusk: 92, twilight: 100, night: 180 };
  function setMoment(name) {
    const target = (typeof name === "number" ? name : MOMENTS[name]) * Math.PI / 180;
    const len = Math.max(10, TUNE.day.length);
    let best = 0, bestErr = 1e9;
    for (let i = 0; i < 3000; i++) {
      t = i / 3000 * len;
      const d = Math.atan2(Math.sin(sunAngle() - target), Math.cos(sunAngle() - target));
      if (Math.abs(d) < bestErr) { bestErr = Math.abs(d); best = t; }
    }
    t = best;
  }

  return {
    attach, configure, reset, update, apply, setEnabled, setMoment, state,
    get time() { return t; }, set time(v) { t = v; }, get sunDir() { return sunDir; }
  };
})();
