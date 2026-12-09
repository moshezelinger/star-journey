"use strict";

// The atlas is generated once. The sky and the two billboard batches only sample it at render time.
const Cosmos = (() => {
  const V3 = THREE.Vector3;
  const TAU = Math.PI * 2;
  const TILE = 256, ATLAS = 1024;
  const GALACTIC_POLE = new V3(0.44, 0.82, -0.36).normalize();
  const SUN = new V3(-1069, 147, -1684);
  const SECTORS = [
    { name: "מעבר השביט", landmark: new V3(209, 320, 219) },
    { name: "חגורת הבזלת", landmark: new V3(575, 515, -150) },
    { name: "ערפילית הדיו", landmark: new V3(200, 825, -875) },
    { name: "מרחב השמש השחורה", landmark: new V3(1070, 465, -1700) }
  ];
  const CORRIDORS = [
    { name: "מעבר השביט · חגורת הבזלת", through: [[277, 443, 272], [508, 590, 55]], seconds: 5.5 },
    { name: "חגורת הבזלת · ערפילית הדיו", through: [[550, 585, -265], [267, 980, -820]], seconds: 7.1 },
    { name: "ערפילית הדיו · מרחב השמש השחורה", through: [[452, 875, -1120], [754, 560, -1470], [941, 510, -1705]], seconds: 6.5 }
  ];

  function flight(index, start, startDir, end, endDir) {
    const corridor = CORRIDORS[index];
    if (!corridor) return null;
    const curve = new THREE.CatmullRomCurve3([
      start,
      start.clone().addScaledVector(startDir, 85),
      ...corridor.through.map(point => new V3(...point)),
      end.clone().addScaledVector(endDir, 95),
      end
    ]);
    curve.arcLengthDivisions = 192;
    return { curve, name: corridor.name, length: curve.getLength(), seconds: corridor.seconds };
  }

  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const bell = x => Math.exp(-x * x);
  const mix = (a, b, k) => a + (b - a) * k;

  function noise(x, y, seed) {
    function hash(a, b) {
      let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + seed;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    }
    const i = Math.floor(x), j = Math.floor(y);
    const u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
    return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
  }

  function dust(x, y, seed) {
    return 0.53 * noise(x, y, seed) + 0.29 * noise(2.15 * x, 2.15 * y, seed + 5) +
      0.13 * noise(5.1 * x, 5.1 * y, seed + 19) + 0.05 * noise(11 * x, 11 * y, seed + 31);
  }

  function milkyWay(x, y) {
    const longitude = Math.PI * x;
    const px = 7 * Math.cos(longitude), py = 7 * Math.sin(longitude);
    const clouds = dust(px + y * 5, py - y * 10, 112);
    const spine = 0.15 * Math.sin(longitude * 3) + 0.08 * Math.cos(longitude * 7);
    const lane = bell((y - spine) * 9) * smooth(0.32, 0.63, clouds);
    const halo = bell(y * 2.55);
    const light = halo * (0.10 + clouds * 0.66) * (1 - lane * 0.77);
    const core = bell((y - spine) * 4.6) * smooth(0.33, 0.77, clouds);
    return [96 + core * 126, 124 + core * 104, 209 + core * 39, light * (0.80 + core * 0.45)];
  }

  function galaxy(x, y) {
    const ry = y * 2.45, r = Math.hypot(x, ry);
    const theta = Math.atan2(ry, x);
    const clouds = dust(x * 10, ry * 10, 248);
    const arm = Math.pow(0.5 + 0.5 * Math.sin(2 * theta - 7.2 * Math.log(r + 0.2) + clouds * 1.8), 4);
    const core = bell(r * 6);
    const arms = arm * bell(r * 1.38) * (0.40 + clouds * 0.80);
    const lane = bell((ry - 0.11 * Math.sin(x * 8)) * 9) * (1 - core);
    return [126 + core * 129, 158 + core * 77, 240 - core * 43,
      (core + arms * 0.79 + bell(r * 2.2) * 0.25) * (1 - lane * 0.42) * (1 - smooth(0.68, 1, r))];
  }

  function nebula(x, y) {
    const clouds = dust(x * 4.4 + y * 1.7, y * 6.1, 451);
    const filament = bell((y + 0.24 * Math.sin(x * 5) + (clouds - 0.5) * 0.65) * 5);
    const fold = bell((y - 0.38 * Math.sin(2.8 * x + 1)) * 3);
    const edge = 1 - smooth(0.32, 1, Math.hypot(x, y * 1.05));
    const intensity = smooth(0.29, 0.79, clouds) * (0.43 + 0.63 * filament + 0.26 * fold) * edge;
    const blue = smooth(-0.5, 0.55, x + y + (clouds - 0.5) * 2);
    return [mix(216, 47, blue), mix(77, 212, blue), mix(235, 246, blue), intensity];
  }

  function comet(x, y) {
    // Nucleus at the left; the slightly bent dust tail and straighter ion tail extend right.
    const head = Math.hypot((x + 0.61) * 1.25, y);
    const along = smooth(-0.68, -0.55, x) * (1 - smooth(-0.39, 1, x));
    const length = Math.max(0, x + 0.60);
    const ion = bell(y / (0.041 + length * 0.066)) * along;
    const dustTail = bell((y - 0.12 * length * length) / (0.075 + length * 0.12)) * along;
    const grain = dust(x * 8, y * 20, 77);
    const core = bell(head * 45), coma = bell(head * 11);
    return [87 + dustTail * 78 + core * 168, 171 + coma * 64 + core * 60, 255,
      core + coma * 0.74 + (ion * 0.74 + dustTail * 0.29) * (0.52 + grain * 0.68)];
  }

  function sun(x, y) {
    const r = Math.hypot(x, y), theta = Math.atan2(y, x);
    const edge = 0.253;
    const disk = 1 - smooth(edge - 0.012, edge + 0.012, r);
    const texture = dust(x * 34, y * 34, 38);
    const rays = 0.65 + 0.2 * Math.sin(theta * 13 + r * 9) + 0.12 * Math.cos(theta * 27 - r * 5);
    const corona = bell(Math.max(0, r - edge) * 5.3) * (0.58 + rays * 0.42);
    const flare = bell((r - edge * 1.10) * 21) * rays;
    return [255, 117 + 137 * disk + 38 * flare, 48 + disk * (133 + texture * 66),
      disk * (0.87 + texture * 0.13) + 0.48 * corona + 0.25 * flare];
  }

  function blackHole(x, y) {
    const r = Math.hypot(x, y), core = 1 - smooth(0.24, 0.27, r);
    const bandR = Math.hypot(x, y * 4.8);
    const upper = 0.36 * Math.sqrt(Math.max(0, 1 - x * x * 2.7));
    const face = Math.max(bell((y + 0.026) * 22), bell((y + 0.056) * 13) * 0.6);
    const halo = bell((r - 0.27) * 36) * 0.65;
    const arch = bell((y + upper) * 26) * (1 - smooth(0.39, 0.65, Math.abs(x))) * 0.65;
    const ring = face * smooth(0.21, 0.37, bandR) * (1 - smooth(0.62, 0.98, bandR));
    const disk = ring * (0.67 + 0.33 * dust(x * 31, y * 62, 4));
    const light = Math.max(disk, arch, halo);
    const dim = 1 - core * (1 - disk);
    return [255 * dim, (105 + 150 * disk) * dim, (60 + 144 * disk) * dim,
      Math.max(light, core, bell(r * 2.8) * 0.34)];
  }

  function makeAtlas() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = ATLAS;
    const ctx = canvas.getContext("2d");
    [milkyWay, galaxy, nebula, comet, sun, blackHole].forEach((paint, index) => {
      const data = ctx.createImageData(TILE, TILE);
      for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
        const pixel = paint(x / (TILE - 1) * 2 - 1, y / (TILE - 1) * 2 - 1);
        const offset = (y * TILE + x) * 4;
        for (let c = 0; c < 3; c++) data.data[offset + c] = pixel[c];
        data.data[offset + 3] = pixel[3] * 255;
      }
      ctx.putImageData(data, index % 4 * TILE, Math.floor(index / 4) * TILE);
    });
    const map = new THREE.CanvasTexture(canvas);
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    return map;
  }

  function makeStars(rand, randomDir) {
    const points = [], shades = [], profiles = [];
    const tint = [0xabc5ff, 0x9fd8ff, 0xfff5e2, 0xffd098, 0xf3ad95, 0xc9b8ff].map(h => new THREE.Color(h));
    const axis = new V3(1, 0, 0).projectOnPlane(GALACTIC_POLE).normalize();
    const other = new V3().crossVectors(GALACTIC_POLE, axis);
    const count = QUALITY.name === "low" ? 2250 : 4200;
    for (let i = 0; i < count; i++) {
      let dir = randomDir(rand);
      if (i >= count * 0.58) {
        const theta = rand() * TAU;
        const latitude = (rand() + rand() - 1) * 0.27;
        dir = axis.clone().multiplyScalar(Math.cos(theta)).addScaledVector(other, Math.sin(theta))
          .addScaledVector(GALACTIC_POLE, latitude).normalize();
      }
      const star = dir.multiplyScalar(11200 + rand() * 1300);
      points.push(star.x, star.y, star.z);
      const color = tint[Math.floor(rand() * tint.length)];
      shades.push(color.r, color.g, color.b);
      const brightness = Math.pow(rand(), 3.5);
      profiles.push(1.5 + brightness * 3.8, 0.38 + brightness * 0.62, rand() * TAU);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute("shade", new THREE.Float32BufferAttribute(shades, 3));
    geometry.setAttribute("profile", new THREE.Float32BufferAttribute(profiles, 3));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, strength: { value: 1 }, pixels: { value: 1 } },
      vertexShader: `
        attribute vec3 shade, profile;
        varying vec3 ink;
        varying float power;
        uniform float time, pixels;
        void main() {
          ink = shade;
          power = profile.y * (0.86 + 0.14 * sin(profile.z + time * (0.75 + profile.y)));
          gl_PointSize = profile.x * pixels;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec3 ink;
        varying float power;
        uniform float strength;
        void main() {
          float d = length(gl_PointCoord - .5) * 2.;
          float glow = exp(-5.5 * d * d) * (1. - smoothstep(.66, 1., d));
          gl_FragColor = vec4(ink, glow * power * strength);
        }`
    });
    const stars = new THREE.Points(geometry, material);
    stars.frustumCulled = false;
    stars.renderOrder = -16;
    return stars;
  }

  function makeBand(map) {
    const tangent = new V3(1, 0, 0).projectOnPlane(GALACTIC_POLE).normalize();
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { map: { value: map }, strength: { value: 0 }, pole: { value: GALACTIC_POLE },
        tangent: { value: tangent }, bitangent: { value: new V3().crossVectors(GALACTIC_POLE, tangent) } },
      vertexShader: `
        varying vec3 ray;
        void main() {
          ray = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec3 ray;
        uniform sampler2D map;
        uniform vec3 pole, tangent, bitangent;
        uniform float strength;
        void main() {
          vec3 d = normalize(ray);
          float y = dot(d, pole) * 2.9;
          if (abs(y) > 1.) discard;
          float x = atan(dot(d, bitangent), dot(d, tangent)) / 6.2831853 + .5;
          vec2 uv = (vec2(x, y * .5 + .5) * 255. + vec2(.5, 768.5)) / 1024.;
          vec4 dust = texture2D(map, uv);
          gl_FragColor = vec4(dust.rgb, dust.a * strength * (1. - smoothstep(.82, 1., abs(y))));
        }`
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(13000, 24, 16), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -18;
    return mesh;
  }

  // A batch of camera-facing quads. The centers remain in world space for parallax.
  // Each row describes a center, size, atlas tile, roll, tint, and a mode for the comet or sun.
  function billboards(entries, map, { additive = true, order }) {
    const centers = [], corners = [], uvs = [], tints = [], modes = [];
    const vertices = [[-1,-1], [1,-1], [1,1], [-1,-1], [1,1], [-1,1]];
    for (const { center, size, tile, roll = 0, tint = 0xffffff, mode = 0 } of entries) {
      const color = new THREE.Color(tint);
      for (const [x, y] of vertices) {
        centers.push(center.x, center.y, center.z);
        corners.push(x * size[0] / 2, y * size[1] / 2, roll);
        uvs.push(((tile % 4 + (x + 1) / 2) * TILE + (x < 0 ? 0.5 : -0.5)) / ATLAS,
          (ATLAS - (Math.floor(tile / 4) + (1 - y) / 2) * TILE + (y < 0 ? 0.5 : -0.5)) / ATLAS);
        tints.push(color.r, color.g, color.b);
        modes.push(mode);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(centers, 3));
    geometry.setAttribute("corner", new THREE.Float32BufferAttribute(corners, 3));
    geometry.setAttribute("tileUv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("tint", new THREE.Float32BufferAttribute(tints, 3));
    geometry.setAttribute("mode", new THREE.Float32BufferAttribute(modes, 1));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { map: { value: map }, strength: { value: 1 }, space: { value: 0 }, sun: { value: SUN },
        sunStrength: { value: 1 }, bossView: { value: 0 } },
      vertexShader: `
        attribute vec3 corner, tint;
        attribute vec2 tileUv;
        attribute float mode;
        uniform vec3 sun;
        uniform float bossView;
        varying vec2 atlasUv;
        varying vec3 ink;
        varying float kind;
        void main() {
          atlasUv = tileUv;
          ink = tint;
          kind = mode;
          vec4 view = modelViewMatrix * vec4(position, 1.);
          float angle = corner.z;
          if (mode == 1.) {
            vec3 antiSun = (viewMatrix * vec4(normalize(position - sun), 0.)).xyz;
            angle = atan(antiSun.y, antiSun.x);
            // Offset the quad so the nucleus, left of the texture center, sits on the landmark.
            view.xy += vec2(cos(angle), sin(angle)) * 0.61 * abs(corner.x);
          }
          float s = sin(angle), c = cos(angle);
          vec2 offset = mat2(c,s,-s,c) * corner.xy;
          if (bossView > 0.5) {
            // Only the existing hole batch uses this view: keep its core in the upper sky
            // through battle camera turns, but behind real terrain (depth test remains on).
            float dist = 1800.;
            vec2 halfView = dist / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
            float scale = .72 * min(halfView.x, halfView.y) / 116.;
            view = vec4(halfView * vec2(.32, .64) + offset * scale, -dist, 1.);
          } else {
            view.xy += offset;
          }
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        uniform sampler2D map;
        uniform float strength, space, sunStrength;
        varying vec2 atlasUv;
        varying vec3 ink;
        varying float kind;
        void main() {
          vec4 color = texture2D(map, atlasUv);
          float alpha = kind == 2. ? sunStrength : mix(strength, 1., space);
          gl_FragColor = vec4(color.rgb * ink, color.a * alpha);
        }`
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    return mesh;
  }


  // Local coordinates keep the texture attached to the spinning rocks. The belt
  // remains one instanced draw, and uses the existing sun instead of another light.
  function asteroidSurface(material) {
    material.extensions = Object.assign({}, material.extensions, { derivatives: true });
    material.customProgramCacheKey = () => "cosmos-asteroid-rock-v1";
    material.onBeforeCompile = shader => {
      shader.uniforms.asteroidSun = { value: SUN };
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `
        #include <common>
        uniform vec3 asteroidSun;
        varying vec3 vAsteroidLocal;
        varying vec3 vAsteroidLight;
        varying float vAsteroidSeed;
      `).replace("#include <project_vertex>", `
        vAsteroidLocal = transformed;
        mat4 asteroidTransform = modelMatrix;
        vAsteroidSeed = 0.0;
        #ifdef USE_INSTANCING
          asteroidTransform = modelMatrix * instanceMatrix;
          vAsteroidSeed = fract(dot(instanceMatrix[3].xyz, vec3(0.137, 0.219, 0.173)));
        #endif
        vec3 asteroidLight = normalize(asteroidSun - asteroidTransform[3].xyz);
        vAsteroidLight = vec3(
          dot(asteroidLight, normalize(asteroidTransform[0].xyz)),
          dot(asteroidLight, normalize(asteroidTransform[1].xyz)),
          dot(asteroidLight, normalize(asteroidTransform[2].xyz)));
        #include <project_vertex>
      `);
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `
        #include <common>
        varying vec3 vAsteroidLocal;
        varying vec3 vAsteroidLight;
        varying float vAsteroidSeed;
        float asteroidHash(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        float asteroidNoise(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(asteroidHash(i), asteroidHash(i+vec3(1,0,0)), f.x),
                mix(asteroidHash(i+vec3(0,1,0)), asteroidHash(i+vec3(1,1,0)), f.x), f.y),
            mix(mix(asteroidHash(i+vec3(0,0,1)), asteroidHash(i+vec3(1,0,1)), f.x),
                mix(asteroidHash(i+vec3(0,1,1)), asteroidHash(i+vec3(1,1,1)), f.x), f.y), f.z);
        }
        // Dark basin, sunlit inner wall and broken raised rim, without extra meshes.
        float asteroidCrater(vec3 p, vec3 center, float radius, vec3 lightDir, float pixel) {
          vec3 delta = p - normalize(center);
          float d = length(delta) / radius;
          float edge = max(0.05, pixel / radius);
          float basin = 1.0 - smoothstep(0.65-edge, 0.90+edge, d);
          float rim = smoothstep(0.73-edge, 0.93, d) * (1.0-smoothstep(1.01, 1.20+edge, d));
          float wall = dot(delta, lightDir) / max(length(delta), 0.001);
          float visible = 1.0 - smoothstep(0.25, 0.75, pixel/radius);
          return visible * (-0.28*basin - 0.22*wall*rim + 0.11*rim);
        }
      `).replace("#include <color_fragment>", `
        #include <color_fragment>
        vec3 rockP = normalize(vAsteroidLocal);
        vec3 rockL = normalize(vAsteroidLight);
        float rockPixel = max(length(dFdx(rockP)), length(dFdy(rockP)));
        vec3 rockSeed = vec3(vAsteroidSeed * 29.0);
        float coarse = asteroidNoise(rockP * 4.5 + rockSeed);
        float mediumFade = 1.0-smoothstep(0.20, 0.65, rockPixel*14.0);
        float fineFade = 1.0-smoothstep(0.20, 0.65, rockPixel*43.0);
        float grit = 0.0;
        if (mediumFade > 0.0) grit += (asteroidNoise(rockP*14.0+rockSeed)-0.5)*0.45*mediumFade;
        if (fineFade > 0.0) grit += (asteroidNoise(rockP*43.0+rockSeed)-0.5)*0.30*fineFade;
        float craters = asteroidCrater(rockP, vec3(0.8,0.5,0.4), 0.36, rockL, rockPixel)
          + asteroidCrater(rockP, vec3(-0.8,0.4,0.3), 0.27, rockL, rockPixel)
          + asteroidCrater(rockP, vec3(0.2,-0.9,0.5), 0.30, rockL, rockPixel)
          + asteroidCrater(rockP, vec3(0.2,0.4,-1.0), 0.40, rockL, rockPixel)
          + asteroidCrater(rockP, vec3(-0.5,-0.6,-0.6), 0.20, rockL, rockPixel);
        float sunlight = 0.34 + 0.85*max(0.0, dot(rockP, rockL));
        float stone = max(0.35, 0.93 + (coarse-0.5)*0.52 + grit + craters);
        diffuseColor.rgb *= sunlight * stone;
        diffuseColor.rgb *= mix(vec3(0.88,0.94,1.03), vec3(1.09,1.02,0.91), coarse);
      `);
    };
    return material;
  }

  function asteroidGeometry() {
    if (!FX.asteroidTexture) return new THREE.IcosahedronGeometry(1, 0);
    const geo = new THREE.IcosahedronGeometry(1, QUALITY.name === "low" ? 0 : 1);
    const pos = geo.attributes.position;
    // Equal source positions get equal displacement, so duplicated face vertices
    // cannot split along a seam. Instance rotations and scaling vary the outline.
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const radius = 0.93 + 0.12*Math.sin(5*x + 3*y - 2*z) + 0.08*Math.cos(4*z - 3*x + y);
      pos.setXYZ(i, x*radius, y*radius, z*radius);
    }
    pos.needsUpdate = true;
    geo.computeBoundingSphere();
    return geo;
  }

  function asteroidBelt(rand) {
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, fog: false });
    const count = QUALITY.name === "low" ? 53 : 112;
    if (FX.asteroidTexture) asteroidSurface(material);
    const mesh = new THREE.InstancedMesh(asteroidGeometry(), material, count);
    mesh.name = "cosmos-asteroid-belt";
    const rock = new THREE.Object3D(), color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const theta = rand() * TAU, r = 45 + Math.pow(rand(), 0.64) * 153;
      rock.position.set(r * Math.cos(theta), (rand() - 0.5) * 57, r * Math.sin(theta) * 0.65);
      rock.rotation.set(rand() * TAU, rand() * TAU, rand() * TAU);
      const size = i < 8 ? 7 + rand() * 8 : 0.9 + Math.pow(rand(), 2.2) * 6;
      rock.scale.set(size * (0.85 + rand() * 0.65), size * (0.6 + rand() * 0.45), size);
      rock.updateMatrix();
      mesh.setMatrixAt(i, rock.matrix);
      color.setHSL(0.06 + rand() * 0.07, 0.13 + rand() * 0.32, 0.29 + rand() * 0.38);
      mesh.setColorAt(i, color);
    }
    mesh.position.copy(SECTORS[1].landmark);
    mesh.rotation.z = 0.64;
    mesh.rotation.x = 0.25;
    mesh.renderOrder = -11;
    return mesh;
  }

  // Space dust (issue #36): short streaks that rush past the camera in a flight, so the speed
  // shows out in space where nothing else is near. A box of grains wraps round the camera (it
  // never runs out); each grain is a line drawn back along the hero's velocity, as long as the
  // way he goes in 0.03 s. One LineSegments, one draw call, hidden outside a flight. ?fx=-spaceDust
  const DUST_VERT = `
    attribute vec3 seed; attribute float tail;
    uniform vec3 cam; uniform vec3 vel; uniform float box; uniform float strength;
    varying float alpha;
    void main() {
      vec3 p = (fract(seed - cam / box) - 0.5) * box + cam;
      float d = length(p - cam);
      alpha = strength * smoothstep(5.0, 14.0, d) * (1.0 - smoothstep(0.3 * box, 0.5 * box, d)) * (1.0 - 0.75 * tail);
      p -= vel * 0.03 * tail;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`;
  const DUST_FRAG = `varying float alpha; void main() { gl_FragColor = vec4(0.78, 0.86, 1.0, alpha); }`;
  function makeSpaceDust(rand) {
    const n = 340, seed = new Float32Array(n * 6), tail = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const a = [rand(), rand(), rand()];
      seed.set(a, i * 6); seed.set(a, i * 6 + 3);
      tail[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3));   // unused: the shader places every grain
    g.setAttribute("seed", new THREE.BufferAttribute(seed, 3));
    g.setAttribute("tail", new THREE.BufferAttribute(tail, 1));
    const dust = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      uniforms: { cam: { value: new V3() }, vel: { value: new V3() }, box: { value: 150 }, strength: { value: 0 } },
      vertexShader: DUST_VERT, fragmentShader: DUST_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    dust.frustumCulled = false; dust.visible = false; dust.renderOrder = -4; dust.name = "cosmos-space-dust";
    return dust;
  }

  function create(scene, rng, randomDir) {
    const rand = rng(3607);
    const map = makeAtlas();
    const stars = makeStars(rand, randomDir);
    const band = makeBand(map);
    const far = billboards([
      { center: new V3(-3819, -70, -3941), size: [2300, 1540], tile: 1, roll: 0.44 },
      { center: new V3(2300, 2400, 6000), size: [2350, 1280], tile: 1, roll: -0.39, tint: 0xffcfb6 },
      { center: new V3(-2641, -757, -6107), size: [4800, 3500], tile: 2, roll: -0.55, tint: 0x9facff },
      { center: new V3(6800, 4100, -1700), size: [5100, 3900], tile: 2, roll: 0.4, tint: 0xffb09d }
    ], map, { order: -17 });
    const nearby = billboards([
      { center: SECTORS[0].landmark, size: [262, 82], tile: 3, mode: 1 },
      { center: SECTORS[2].landmark, size: [740, 490], tile: 2, roll: 0.31 },
      { center: SECTORS[2].landmark.clone().add(new V3(-220, 115, -120)), size: [660, 490], tile: 2, roll: -0.46, tint: 0x9caeff },
      { center: SUN, size: [460, 460], tile: 4, mode: 2 }
    ], map, { order: -14 });
    nearby.name = "cosmos-nearby-landmarks";
    const hole = billboards([
      { center: SECTORS[3].landmark, size: [232, 232], tile: 5, roll: -0.29 }
    ], map, { additive: false, order: -13 });
    hole.name = "cosmos-black-hole";
    const belt = asteroidBelt(rand);
    // Reuse the same batches for a composed title view. World-space landmarks
    // are restored on leaving the menu, so flight routes keep their bearings.
    const positions = nearby.geometry.attributes.position;
    const corners = nearby.geometry.attributes.corner;
    const modes = nearby.geometry.attributes.mode;
    const worldPositions = positions.array.slice(), worldCorners = corners.array.slice();
    const beltPosition = belt.position.clone(), beltRotation = belt.quaternion.clone();
    const menuPoint = new V3(), menuRotation = new THREE.Quaternion();
    const beltTilt = new THREE.Euler();
    let wasMenu = false;
    function layoutMenu(camera, time, inMenu, portrait) {
      if (!inMenu) {
        if (wasMenu) {
          positions.array.set(worldPositions); corners.array.set(worldCorners);
          modes.array.fill(1, 0, 6);
          positions.needsUpdate = corners.needsUpdate = modes.needsUpdate = true;
          belt.position.copy(beltPosition); belt.quaternion.copy(beltRotation); belt.scale.setScalar(1);
        }
        wasMenu = false;
        return;
      }
      const distance = 300;
      const height = 2 * distance * Math.tan(camera.fov * Math.PI / 360);
      const width = height * camera.aspect, unit = Math.min(width, height);
      // x/y are fractions of the screen; the two nebula tiles share one cloud.
      const compact = innerHeight < 720;
      const layout = portrait
        ? [[.63,compact ? .37 : .325,.57,.18,.24], [.21,.34,.57,.38,.31], [.17,.35,.49,.36,-.46], [.10,.64,.23,.23,0]]
        : [[.49,.12,.46,.14,.28], [.13,.17,.52,.35,.31], [.10,.19,.44,.33,-.46], [.095,.49,.25,.25,0]];
      for (let i = 0; i < layout.length; i++) {
        const [x,y,w,h,roll] = layout[i];
        menuPoint.set((x-.5)*width, (.5-y)*height, -distance).applyQuaternion(camera.quaternion).add(camera.position);
        for (let j = 0; j < 6; j++) {
          const vertex = i * 6 + j;
          positions.setXYZ(vertex, menuPoint.x, menuPoint.y, menuPoint.z);
          corners.setXYZ(vertex, Math.sign(worldCorners[vertex*3])*w*unit/2,
            Math.sign(worldCorners[vertex*3+1])*h*unit/2, roll);
        }
      }
      // In the title composition the tail has an intentional screen direction.
      modes.array.fill(0, 0, 6);
      positions.needsUpdate = corners.needsUpdate = modes.needsUpdate = true;
      menuPoint.set(((portrait ? .78 : .54)-.5)*width, (.5-(portrait ? .63 : .46))*height, -distance);
      belt.position.copy(menuPoint.applyQuaternion(camera.quaternion).add(camera.position));
      beltTilt.set(.9, time*.027, -.48);
      menuRotation.setFromEuler(beltTilt);
      belt.quaternion.copy(camera.quaternion).multiply(menuRotation);
      belt.scale.setScalar(unit * (portrait ? .36 : .32) / 400);
      wasMenu = true;
    }
    const spaceDust = FX.spaceDust ? makeSpaceDust(rng(4471)) : null;
    scene.add(band, far, stars, nearby, hole, belt);
    if (spaceDust) scene.add(spaceDust);
    return {
      stars, spaceDust,
      // vel: the hero's velocity in the flight (null outside one); space: 0 near a star, 1 out in space;
      // calm: reduced motion, the streaks show fainter
      flightDust(camera, vel, space, calm) {
        if (!spaceDust) return;
        const speed = vel ? vel.length() : 0;
        const strength = space * THREE.MathUtils.smoothstep(speed, 15, 60) * (calm ? 0.35 : 0.8);
        spaceDust.visible = strength > 0.01;
        if (!spaceDust.visible) return;
        const u = spaceDust.material.uniforms;
        u.cam.value.copy(camera.position); u.vel.value.copy(vel); u.strength.value = strength;
      },
      update(camera, time, pixels, space, sunDiscVisible, bossSky = false, inMenu = false, portrait = false) {
        layoutMenu(camera, time, inMenu, portrait);
        const darkness = stars.material.opacity / 0.9;
        stars.position.copy(camera.position);
        band.position.copy(camera.position);
        stars.material.uniforms.strength.value = darkness;
        stars.material.uniforms.time.value = time;
        stars.material.uniforms.pixels.value = pixels;
        band.visible = far.visible = darkness > 0.01;
        band.material.uniforms.strength.value = 0.82 * darkness;
        far.material.uniforms.strength.value = darkness * (inMenu ? .35 : 1);
        nearby.material.uniforms.strength.value = mix(0.13, 1, darkness);
        nearby.material.uniforms.space.value = space;
        nearby.material.uniforms.sunStrength.value = (sunDiscVisible ? space : darkness) * (inMenu ? .4 : 1);
        hole.material.uniforms.bossView.value = bossSky ? 1 : 0;
        hole.material.uniforms.strength.value = bossSky ? 1 : mix(0.12, 1, darkness);
        hole.material.uniforms.space.value = space;
        belt.material.opacity = mix(0.18, 1, darkness);
        if (!inMenu) belt.rotation.y = time * 0.027;
      }
    };
  }

  return { create, sectors: SECTORS, flight, sun: SUN };
})();
