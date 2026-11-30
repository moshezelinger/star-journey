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

  function compile(shader) {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGrainPosition;")
      .replace("#include <project_vertex>", `
        vGrainPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #include <project_vertex>
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + grainNoise)
      .replace("#include <color_fragment>", `
        #include <color_fragment>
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

  function apply(material) {
    if (FX.grain) material.onBeforeCompile = compile;
    return material;
  }

  return { apply };
})();
