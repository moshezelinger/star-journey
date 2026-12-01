"use strict";

// World-space grain for the planet bodies and terrain ribbons. The same
// position gives the same pattern on either side of a mesh or triangle edge.
const Grain = (() => {
  const grainNoise = `
    varying vec3 vGrainPosition;

    float grainHash(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }

    float grainNoise(vec3 p) {
      vec3 cell = floor(p);
      vec3 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = mix(grainHash(cell), grainHash(cell + vec3(1.0, 0.0, 0.0)), f.x);
      float b = mix(grainHash(cell + vec3(0.0, 1.0, 0.0)), grainHash(cell + vec3(1.0, 1.0, 0.0)), f.x);
      float c = mix(grainHash(cell + vec3(0.0, 0.0, 1.0)), grainHash(cell + vec3(1.0, 0.0, 1.0)), f.x);
      float d = mix(grainHash(cell + vec3(0.0, 1.0, 1.0)), grainHash(cell + vec3(1.0, 1.0, 1.0)), f.x);
      return mix(mix(a, b, f.y), mix(c, d, f.y), f.z) - 0.5;
    }
  `;

  function inject(shader, grainPosition, grainColor) {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGrainPosition;")
      .replace("#include <project_vertex>", `
        ${grainPosition}
        #include <project_vertex>
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + grainNoise)
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + grainColor);
  }

  function compile(shader) {
    inject(shader, "vGrainPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;", `
        // Fade each band before a pixel covers enough world space to alias.
        // Evaluate derivatives before branching so they are defined at the fade edge.
        float grainFootprint = max(length(dFdx(vGrainPosition)), length(dFdy(vGrainPosition)));
        float grainDepth = vViewPosition.z;
        float gritFade = (1.0 - smoothstep(12.0, 32.0, grainDepth))
                       * (1.0 - smoothstep(0.25, 0.65, grainFootprint * 9.0));
        float patchFade = (1.0 - smoothstep(22.0, 58.0, grainDepth))
                        * (1.0 - smoothstep(0.25, 0.65, grainFootprint * 0.85));
        if (patchFade > 0.0 || gritFade > 0.0) {
          float grit = 0.0;
          if (gritFade > 0.0) grit = grainNoise(vGrainPosition * 9.0) * gritFade;
          float shadeVariation = grainNoise(vGrainPosition * 0.85) * patchFade;
          vec3 base = diffuseColor.rgb;
          float green = smoothstep(0.03, 0.16, base.g - max(base.r, base.b));
          // Soil and rock get light and dark grains. Grass also shifts from
          // cool greens to warmer yellow greens as the broader patches change.
          vec3 tint = mix(vec3(0.20, 0.25, 0.28), vec3(0.62, 0.05, -0.55), green);
          diffuseColor.rgb = base * (1.0 + 0.44 * grit + (0.22 + tint) * shadeVariation);
        }
      `);
  }

  const profiles = {
    bark:    { scale: [8, 0.95, 8], tint: [0.82, 0.94, 1.04] },
    foliage: { scale: [5.1, 4.4, 5.1], tint: [0.54, 0.36, 0.40] },
    petals:  { scale: [8, 5, 8], tint: [0.26, 0.25, 0.27] },
    stone:   { scale: [5.3, 5.3, 5.3], tint: [0.73, 0.69, 0.64] },
    timber:  { scale: [4.2, 2.4, 4.2], tint: [0.34, 0.31, 0.28] },
    masonry: { scale: [2.6, 2.6, 2.6], tint: [0.27, 0.25, 0.24] }
  };

  function surface(material, name) {
    if (!name) return material;
    material.userData.sceneryGrain = name;
    if (!FX.sceneryGrain) return material;

    const { scale, tint } = profiles[name];
    const scaleUniform = { value: new THREE.Vector3(...scale) };
    const tintUniform = { value: new THREE.Vector3(...tint) };
    const previousCompile = material.onBeforeCompile;
    const previousKey = material.customProgramCacheKey();
    // Profiles differ only by uniforms so Three.js can share compiled programs.
    material.customProgramCacheKey = () => previousKey + "|scenery-grain";
    material.onBeforeCompile = function (shader, renderer) {
      previousCompile.call(this, shader, renderer);
      shader.uniforms.sceneryGrainScale = scaleUniform;
      shader.uniforms.sceneryGrainTint = tintUniform;
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `
        #include <common>
        uniform vec3 sceneryGrainScale;
        uniform vec3 sceneryGrainTint;
      `);
      inject(shader, `
        // Rest coordinates let the grain move with a rolling stone or a
        // wind-blown blade. Scatter instances get a different sample offset.
        vGrainPosition = position;
        #ifdef USE_INSTANCING
          vGrainPosition += fract(instanceMatrix[3].xyz * 0.37) * 4.0;
        #endif
      `, `
        vec3 samplePosition = vGrainPosition * sceneryGrainScale;
        float sceneryFootprint = max(length(dFdx(samplePosition)), length(dFdy(samplePosition)));
        float sceneryFade = (1.0 - smoothstep(14.0, 36.0, vViewPosition.z))
                          * (1.0 - smoothstep(0.24, 0.66, sceneryFootprint));
        if (sceneryFade > 0.0) {
          diffuseColor.rgb *= 1.0 + sceneryGrainTint * (grainNoise(samplePosition) * sceneryFade);
        }
      `);
    };
    return material;
  }

  function apply(material) {
    if (FX.grain) material.onBeforeCompile = compile;
    return material;
  }

  return { apply, surface };
})();
