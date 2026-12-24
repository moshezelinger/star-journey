"use strict";

// World-space grain for the planet bodies and terrain ribbons. The same
// position gives the same pattern on either side of a mesh or triangle edge.
//
// Relief (FX.relief, issue #35): the grain value also serves as a height, and the
// normal tilts with its slope on screen, like a three.js bump map but without a
// texture. Each grain of soil, stone and bark then catches the sun on one side and
// falls into shade on the other. It shares the grain's fade, so it costs nothing
// to the far ground, and it adds no draw call and no triangle.
const Grain = (() => {
  // live scales for every grain material, read from the tuning panel (TUNE.grain, 1 = as designed)
  const relief = { get value() { return TUNE.grain.relief; } };
  const strength = { get value() { return TUNE.grain.strength; } };
  // how far from the camera the grain lasts: the computer tier reaches further than a phone
  const reach = { get value() { return TUNE.grain.reach * (QUALITY.grainReach || 1); } };
  const grainNoise = `
    varying vec3 vGrainPosition;

    // the noise, and in yzw its slope. The slope used to be measured between neighbouring pixels,
    // which come in blocks of two by two, so close up the relief looked like coarse pixels
    vec4 grainNoise4(vec3 p) {
      vec3 cell = floor(p);
      vec3 w = fract(p);
      vec3 f = w * w * (3.0 - 2.0 * w), df = 6.0 * w * (1.0 - w);
      // the eight corners at once, from six numbers (Brian Sharpe's FAST32 hash): the ground covers most of
      // the screen, and hashing corner by corner cost a fifth of a frame. The pattern repeats every 69 cells
      cell -= floor(cell / 69.0 + 0.001) * 69.0;
      vec3 next = step(cell, vec3(67.5)) * (cell + 1.0);
      vec4 xy = vec4(cell.xy, next.xy) + vec4(50.0, 161.0, 50.0, 161.0);
      xy *= xy; xy = xy.xzxz * xy.yyww;
      vec2 z = 1.0 / (635.298681 + vec2(cell.z, next.z) * 48.500388);
      vec4 lo = fract(xy * z.x), hi = fract(xy * z.y);
      vec4 x0 = vec4(lo.xz, hi.xz), x1 = vec4(lo.yw, hi.yw);
      vec4 x = mix(x0, x1, f.x), dx = x1 - x0;                     // along x, on the four edges
      vec2 y = mix(x.xz, x.yw, f.y);
      return vec4(mix(y.x, y.y, f.z) - 0.5,
        df.x * mix(mix(dx.x, dx.y, f.y), mix(dx.z, dx.w, f.y), f.z),
        df.y * mix(x.y - x.x, x.w - x.z, f.z),
        df.z * (y.y - y.x));
    }
    // The noise lies in cells, and on a flat wall that runs along them it shows as a grid of squares:
    // turned out of the way, and with a finer layer over it, it reads as broken stone
    const mat3 GRAIN_TURN = mat3(0.612, 0.707, -0.354, -0.354, 0.655, 0.667, 0.707, -0.267, 0.655);
    vec4 grainTurned(vec3 p, float fine) {
      vec3 q = GRAIN_TURN * p;
      vec4 n = grainNoise4(q);
      if (fine > 0.0) { vec4 m = grainNoise4(q.zxy * 2.17 + 5.3) * fine; n = n * 0.8 + vec4(m.x, m.zwy * 2.17) * 0.45; }
      return vec4(n.x, n.yzw * GRAIN_TURN);                        // the slope turned back
    }

    uniform float grainRelief;
    uniform float grainStrength;
    uniform float grainReach;

    // Tilt the normal by the slope of a height, given in the space the grain is sampled in
    // (Mikkelsen's surface gradient, as in three.js perturbNormalArb). The facing comes from
    // gl_FrontFacing because the grass shader drops three.js faceDirection.
    vec3 grainTilt(vec3 surfPos, vec3 surfNorm, vec3 slope, vec3 samplePos) {
      vec3 sx = vec3(dFdx(surfPos.x), dFdx(surfPos.y), dFdx(surfPos.z));
      vec3 sy = vec3(dFdy(surfPos.x), dFdy(surfPos.y), dFdy(surfPos.z));
      vec2 dh = vec2(dot(slope, dFdx(samplePos)), dot(slope, dFdy(samplePos))) * grainRelief;
      if (dh.x == 0.0 && dh.y == 0.0) return surfNorm;   // no grain here: leave the normal bit for bit
      vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
      float det = dot(sx, r1) * (gl_FrontFacing ? 1.0 : -1.0);
      vec3 tilted = abs(det) * surfNorm - sign(det) * (dh.x * r1 + dh.y * r2);
      return dot(tilted, tilted) > 0.0 ? normalize(tilted) : surfNorm;
    }
  `;

  function inject(shader, grainPosition, grainColor) {
    shader.uniforms.grainRelief = relief;
    shader.uniforms.grainStrength = strength;
    shader.uniforms.grainReach = reach;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGrainPosition;")
      .replace("#include <project_vertex>", `
        ${grainPosition}
        #include <project_vertex>
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + grainNoise)
      .replace("#include <color_fragment>", "#include <color_fragment>\nvec3 grainSlope = vec3(0.0);\n" + grainColor)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" +
        (FX.relief ? "normal = grainTilt(-vViewPosition, normal, grainSlope, vGrainPosition);" : ""));
  }

  function compile(shader) {
    inject(shader, "vGrainPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;", `
        // Fade each band before a pixel covers enough world space to alias.
        // Evaluate derivatives before branching so they are defined at the fade edge.
        float grainFootprint = max(length(dFdx(vGrainPosition)), length(dFdy(vGrainPosition)));
        float grainDepth = vViewPosition.z;
        float gritFade = (1.0 - smoothstep(12.0 * grainReach, 32.0 * grainReach, grainDepth))
                       * (1.0 - smoothstep(0.25, 0.65, grainFootprint * 9.0));
        float patchFade = (1.0 - smoothstep(22.0 * grainReach, 58.0 * grainReach, grainDepth))
                        * (1.0 - smoothstep(0.25, 0.65, grainFootprint * 0.85));
        // A middle band, three times coarser than the grit, on the computer tier only
        // (grainReach > 1): the same pixel-size fade lets it last about three times further,
        // so the ground beyond the hero keeps a grain where the grit has already gone.
        float midFade = step(1.001, grainReach)
                      * (1.0 - smoothstep(16.0 * grainReach, 40.0 * grainReach, grainDepth))
                      * (1.0 - smoothstep(0.25, 0.65, grainFootprint * 3.0));
        if (patchFade > 0.0 || gritFade > 0.0 || midFade > 0.0) {
          vec3 turned = GRAIN_TURN * vGrainPosition;            // out of line with walls and floors
          vec4 grit4 = vec4(0.0), mid4 = vec4(0.0);
          if (gritFade > 0.0) grit4 = grainNoise4(turned * 9.0) * gritFade;
          if (midFade > 0.0) mid4 = grainNoise4(turned * 3.0 + 17.0) * midFade;
          vec4 shade4 = grainNoise4(turned * 0.85) * patchFade;
          float grit = grit4.x, mid = mid4.x, shadeVariation = shade4.x;
          vec3 base = diffuseColor.rgb;
          float green = smoothstep(0.03, 0.16, base.g - max(base.r, base.b));
          // Soil and rock get light and dark grains. Grass also shifts from
          // cool greens to warmer yellow greens as the broader patches change.
          vec3 tint = mix(vec3(0.20, 0.25, 0.28), vec3(0.62, 0.05, -0.55), green);
          diffuseColor.rgb = base * (1.0 + grainStrength * (0.44 * grit + 0.34 * mid + (0.22 + tint) * shadeVariation));
          // height in world units: pebbles of a few centimetres on a gentle swell.
          // Its fade is squared, so the relief is gone before the colour at the far edge.
          grainSlope = (0.72 * grit4.yzw * gritFade + 0.3 * mid4.yzw * midFade + 0.102 * shade4.yzw * patchFade) * GRAIN_TURN;
        }
      `);
  }

  const profiles = {
    // height: the relief in object units (0 keeps the surface smooth)
    bark:    { scale: [8, 0.95, 8], tint: [0.82, 0.94, 1.04], height: 0.05 },
    foliage: { scale: [5.1, 4.4, 5.1], tint: [0.54, 0.36, 0.40], height: 0.025 },
    petals:  { scale: [8, 5, 8], tint: [0.26, 0.25, 0.27], height: 0 },
    stone:   { scale: [5.3, 5.3, 5.3], tint: [0.73, 0.69, 0.64], height: 0.06 },
    timber:  { scale: [4.2, 2.4, 4.2], tint: [0.34, 0.31, 0.28], height: 0.02 },
    masonry: { scale: [2.6, 2.6, 2.6], tint: [0.27, 0.25, 0.24], height: 0.04 },
    // Distant islands need metre-sized grains rather than the nearby pebble scale.
    // The footprint fade still removes detail smaller than a screen pixel.
    islandRock: { scale: [0.85, 1.8, 0.85], tint: [0.95, 0.86, 0.78], height: 0.18, reach: 5 },
    islandTurf: { scale: [1.1, 1.1, 1.1], tint: [0.65, 0.48, 0.42], height: 0.09, reach: 5 }
  };

  // dFdx/dFdy need the derivatives extension on WebGL1 (older phones); three.js
  // adds it only when the material asks. WebGL2 ignores the flag.
  function derivatives(material) {
    material.extensions = Object.assign({}, material.extensions, { derivatives: true });
  }

  function surface(material, name, worldSpace = false) {
    if (!name) return material;
    material.userData.sceneryGrain = name;
    if (!FX.sceneryGrain) return material;
    derivatives(material);

    const { scale, tint, height, reach: distanceScale = 1 } = profiles[name];
    const scaleUniform = { value: new THREE.Vector3(...scale) };
    const tintUniform = { value: new THREE.Vector3(...tint) };
    const heightUniform = { value: height };
    const distanceUniform = { value: distanceScale };
    const previousCompile = material.onBeforeCompile;
    const previousKey = material.customProgramCacheKey();
    // Profiles differ only by uniforms so Three.js can share compiled programs.
    material.customProgramCacheKey = () => previousKey + "|scenery-grain" + (worldSpace ? "|world" : "");
    material.onBeforeCompile = function (shader, renderer) {
      previousCompile.call(this, shader, renderer);
      shader.uniforms.sceneryGrainScale = scaleUniform;
      shader.uniforms.sceneryGrainTint = tintUniform;
      shader.uniforms.sceneryGrainHeight = heightUniform;
      shader.uniforms.sceneryGrainReach = distanceUniform;
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `
        #include <common>
        uniform vec3 sceneryGrainScale;
        uniform vec3 sceneryGrainTint;
        uniform float sceneryGrainHeight;
        uniform float sceneryGrainReach;
      `);
      inject(shader, worldSpace ? `
        // Imported scenery has arbitrary source units. Sample in metres after
        // fitting and instancing, so the castle and all houses get the same grit.
        vec4 grainWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          grainWorld = instanceMatrix * grainWorld;
        #endif
        vGrainPosition = (modelMatrix * grainWorld).xyz;
      ` : `
        // Rest coordinates let the grain move with a rolling stone or a
        // wind-blown blade. Scatter instances get a different sample offset.
        vGrainPosition = position;
        #ifdef USE_INSTANCING
          vGrainPosition += fract(instanceMatrix[3].xyz * 0.37) * 4.0;
        #endif
      `, `
        vec3 samplePosition = vGrainPosition * sceneryGrainScale;
        float sceneryFootprint = max(length(dFdx(samplePosition)), length(dFdy(samplePosition)));
        float sceneryFade = (1.0 - smoothstep(14.0 * grainReach * sceneryGrainReach, 36.0 * grainReach * sceneryGrainReach, vViewPosition.z))
                          * (1.0 - smoothstep(0.24, 0.66, sceneryFootprint));
        if (sceneryFade > 0.0) {
          vec4 sceneryGrain4 = grainTurned(samplePosition, 1.0 - smoothstep(0.12, 0.33, sceneryFootprint)) * sceneryFade;
          float sceneryGrain = sceneryGrain4.x;
          diffuseColor.rgb *= 1.0 + sceneryGrainTint * sceneryGrain * grainStrength;
          grainSlope = sceneryGrain4.yzw * sceneryGrainScale * sceneryFade * sceneryGrainHeight;   // squared fade, as above
        }
      `);
    };
    return material;
  }

  function apply(material) {
    if (FX.grain) { material.onBeforeCompile = compile; derivatives(material); }
    return material;
  }

  return { apply, surface, relief, strength, reach };
})();
