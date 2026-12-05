"use strict";

// Three.js r128 supplies the scene's fog uniforms to both stock and custom materials.
// A negative near distance selects Ink Swamp's height fog instead of the usual depth fog.
const SwampFog = (() => {
  const metre = 1.55; // Mario's standing height in world units
  const distance = 20 * metre;
  const dayColor = new THREE.Color(0x899f9e), nightColor = new THREE.Color(0x3d485f);
  const cameraFromCenter = new THREE.Vector3();
  let shader = "";

  function install(planet) {
    if (!FX.swampMist) return;
    const trunkHeight = 9; // Typical trunk: 5 units scaled by tree size and vertical variation.
    const center = planet.center.toArray().map(n => n.toFixed(5)).join(", ");
    // Two concentric surfaces feather the top of the fog around the curved terrain.
    const inner = (planet.radius + trunkHeight - 1.5).toFixed(5);
    const outer = (planet.radius + trunkHeight + 1.5).toFixed(5);
    shader = `
      const float swampFogRange = ${distance.toFixed(5)};
      float swampFogPath(vec3 origin, vec3 direction, float distanceToObject, float radius) {
        float along = dot(origin, direction);
        float discriminant = along * along + radius * radius - dot(origin, origin);
        if (discriminant <= 0.0) return 0.0;
        float halfChord = sqrt(discriminant);
        float entry = max(0.0, -along - halfChord);
        float exit = min(distanceToObject, -along + halfChord);
        return max(0.0, exit - entry);
      }
      float swampFogAmount(vec3 origin, vec3 ray, float nearDistance) {
        float rayLength = length(ray);
        vec3 direction = ray / max(0.0001, rayLength);
        float innerPath = swampFogPath(origin, direction, rayLength, ${inner});
        float outerPath = swampFogPath(origin, direction, rayLength, ${outer});
        return smoothstep(nearDistance, swampFogRange, (innerPath + outerPath) * 0.5);
      }
    `;
    const chunks = THREE.ShaderChunk;
    const varyings = "varying vec3 vSwampRay, vSwampCamera;";
    chunks.fog_pars_vertex += "\n#ifdef USE_FOG\n" + varyings + "\n#endif\n";
    chunks.fog_vertex += `
      #ifdef USE_FOG
        vSwampRay = mvPosition.xyz;
        vSwampCamera = -(viewMatrix * vec4(${center}, 1.0)).xyz;
      #endif
    `;
    chunks.fog_pars_fragment += "\n#ifdef USE_FOG\n" + varyings + shader + "\n#endif\n";
    chunks.fog_fragment = chunks.fog_fragment.replace(
      "smoothstep( fogNear, fogFar, fogDepth )",
      "fogNear < 0.0 ? swampFogAmount(vSwampCamera, vSwampRay, -fogNear) * (fogFar / swampFogRange) : smoothstep(fogNear, fogFar, fogDepth)"
    );
  }

  function apply(camera, focus, center, clock, night, fog, density) {
    cameraFromCenter.copy(camera.position).sub(center);
    const x = focus.x - center.x, z = focus.z - center.z;
    fog.near = -(5.8 + 1.6 * Math.sin(x * 0.055 + clock * 0.13) + Math.sin(z * 0.08 - clock * 0.09));
    // In height-fog mode the range is fixed. Reuse the stock far uniform for the fade.
    fog.far = distance * density;
    fog.color.copy(dayColor).lerp(nightColor, night);
  }

  function shadeSky(material, fog, density) {
    if (!shader) return;
    if (!material.uniforms.swampFogNear) {
      material.uniforms.swampFogNear = { value: 0 };
      material.uniforms.swampFogDensity = { value: 0 };
      material.uniforms.swampFogCamera = { value: cameraFromCenter };
      material.uniforms.swampFogColor = { value: fog.color };
      material.fragmentShader = `
        uniform float swampFogNear, swampFogDensity;
        uniform vec3 swampFogCamera, swampFogColor;
        ${shader}
        ${material.fragmentShader}
      `.replace("gl_FragColor = vec4(c, 1.0);", `
        if (swampFogDensity > 0.0) {
          float mist = swampFogAmount(swampFogCamera, d * 2000.0, swampFogNear);
          c = mix(c, swampFogColor, mist * swampFogDensity);
        }
        gl_FragColor = vec4(c, 1.0);
      `);
      material.needsUpdate = true;
    }
    material.uniforms.swampFogNear.value = -fog.near;
    material.uniforms.swampFogDensity.value = density;
  }

  return { install, apply, shadeSky };
})();
