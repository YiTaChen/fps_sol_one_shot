import * as THREE from 'three';

const WORLD_SIZE = 100;
const REPAIRS = [
  [-40.2, -3.10, 6.1, 2.4], [-30.8, 2.85, 4.3, 3.1], [-10.6, -2.10, 5.5, 2.9],
  [3.1, 3.45, 8.6, 2.1], [18.1, -3.72, 3.9, 2.0], [36.5, 2.15, 7.7, 3.0],
  [-20.5, -14.3, 2.6, 5.7], [-17.2, 19.1, 2.4, 4.2],
  [-31.8, -28.5, 5.4, 2.3], [29.2, -29.9, 6.1, 2.5], [8.2, 29.5, 7.3, 2.4],
];

function smoothRange(low, high, value) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

function hash(x, y) {
  let value = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801) ^ 0x71db5347;
  value = Math.imul(value ^ (value >>> 15), 2246822519);
  return ((value ^ (value >>> 13)) >>> 0) / 0xffffffff;
}

function noise(x, y, period = 0, verticalPeriod = period) {
  const left = Math.floor(x);
  const bottom = Math.floor(y);
  const sx = smoothRange(0, 1, x - left);
  const sy = smoothRange(0, 1, y - bottom);
  const at = (u, v) => hash(period ? (u + period) % period : u,
    verticalPeriod ? (v + verticalPeriod) % verticalPeriod : v);
  const low = THREE.MathUtils.lerp(at(left, bottom), at(left + 1, bottom), sx);
  const high = THREE.MathUtils.lerp(at(left, bottom + 1), at(left + 1, bottom + 1), sx);
  return THREE.MathUtils.lerp(low, high, sy);
}

function texture(data, size, repeat) {
  const result = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  result.name = repeat ? 'Mineral surface runoff and deposits' : 'Ash Market road use and repairs';
  result.wrapS = result.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  result.magFilter = THREE.LinearFilter;
  result.minFilter = THREE.LinearMipmapLinearFilter;
  result.generateMipmaps = true;
  result.needsUpdate = true;
  return result;
}

function toByte(value) {
  return Math.round(THREE.MathUtils.clamp(value, 0, 1) * 255);
}

function makeRoadControl(size) {
  const data = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    const z = (row + 0.5) / size * WORLD_SIZE - WORLD_SIZE / 2;
    for (let column = 0; column < size; column += 1) {
      const x = (column + 0.5) / size * WORLD_SIZE - WORLD_SIZE / 2;
      const distances = [Math.abs(z) / 6.4, Math.abs(x + 19) / 5, Math.abs(z + 29) / 4, Math.abs(z - 29) / 4];
      let road = 0;
      for (let candidate = 1; candidate < distances.length; candidate += 1) {
        if (distances[candidate] < distances[road]) road = candidate;
      }
      const across = road === 1 ? x + 19 : road === 0 ? z : road === 2 ? z + 29 : z - 29;
      const along = road === 1 ? z : x;
      const width = road === 0 ? 6.4 : road === 1 ? 5 : 4;
      const wear = noise(x * 0.43, z * 0.43);
      const brokenEdge = noise(x * 1.13 + 8.4, z * 1.13 + 19.1);
      const gutter = smoothRange(width * 0.61, width * 0.96, Math.abs(across));
      const crown = 1 - smoothRange(0.35, 1.6, Math.abs(across));
      const lane = Math.abs(across) - width * 0.49;
      const trackDistance = Math.abs(Math.abs(lane) - 0.68);
      const wheels = Math.exp(-trackDistance * trackDistance * 8.3);
      const water = 0.19 + wear * 0.30 + gutter * brokenEdge * 0.38 + wheels * 0.15 - crown * 0.10;
      const sediment = gutter * (0.25 + 0.75 * brokenEdge) + crown * wear * 0.095;
      let repair = 0;
      for (const [repairX, repairZ, repairWidth, repairDepth] of REPAIRS) {
        const dx = Math.abs(x - repairX) - repairWidth * 0.5;
        const dz = Math.abs(z - repairZ) - repairDepth * 0.5;
        const distance = Math.max(dx, dz);
        repair = Math.max(repair, 1 - smoothRange(-0.05, 0.14, distance));
      }
      const index = (row * size + column) * 4;
      data[index] = toByte(water);
      data[index + 1] = toByte(sediment);
      data[index + 2] = toByte(repair * (0.72 + noise(along * 0.71, across * 2.9) * 0.28));
      data[index + 3] = 255;
    }
  }
  return texture(data, size, false);
}

function makeMineralControl(size) {
  const data = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const u = column / size;
      const v = row / size;
      const broad = noise(u * 5, v * 5, 5);
      const fine = noise(u * 29, v * 29, 29);
      const runoff = noise(u * 47, v * 4, 47, 4);
      const streak = smoothRange(0.53, 0.83, runoff) * (0.37 + fine * 0.63);
      const index = (row * size + column) * 4;
      data[index] = toByte(broad * 0.7 + fine * 0.3);
      data[index + 1] = toByte(streak);
      data[index + 2] = toByte(smoothRange(0.28, 0.72, fine));
      data[index + 3] = 255;
    }
  }
  return texture(data, size, true);
}

function imageControl(image, repeat) {
  const result = new THREE.Texture(image);
  result.name = repeat ? 'Mineral surface runoff and deposits' : 'Ash Market road use and repairs';
  result.wrapS = result.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  result.minFilter = THREE.LinearMipmapLinearFilter;
  result.needsUpdate = true;
  return result;
}

export function createSurfaceWeathering(images, { roadSize = 64, mineralSize = 32 } = {}) {
  const roadImage = images?.get('roadWear')?.[0];
  const mineralImage = images?.get('mineralWear')?.[0];
  const road = roadImage ? imageControl(roadImage, false) : makeRoadControl(roadSize);
  const mineral = mineralImage ? imageControl(mineralImage, true) : makeMineralControl(mineralSize);
  return {
    road: { value: road },
    mineral: { value: mineral },
    install(id, image) {
      const uniform = id === 'roadWear' ? this.road : this.mineral;
      uniform.value.dispose();
      uniform.value = imageControl(image, id === 'mineralWear');
    },
    dispose() {
      this.road.value.dispose();
      this.mineral.value.dispose();
    },
  };
}

export function applySurfaceWeathering(material, { metersPerTile, road, controls }) {
  material.customProgramCacheKey = () => road ? 'cinderline-road-wear-2' : 'cinderline-mineral-wear-2';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.materialTileMeters = { value: metersPerTile };
    shader.uniforms.surfaceWear = road ? controls.road : controls.mineral;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      uniform float materialTileMeters;
      varying vec3 vWeatherPosition;
      varying vec3 vWeatherProjection;
    `).replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vec4 surfacePoint = vec4(position, 1.0);
      vec3 surfaceDirection = normal;
      #ifdef USE_INSTANCING
        surfacePoint = instanceMatrix * surfacePoint;
        surfaceDirection = mat3(instanceMatrix) * surfaceDirection;
      #endif
      vWeatherPosition = (modelMatrix * surfacePoint).xyz;
      vec3 axis = abs(mat3(modelMatrix) * surfaceDirection);
      float horizontal = step(max(axis.x, axis.z), axis.y);
      vec2 realUv = horizontal > 0.5 ? vWeatherPosition.xz
        : (axis.x > axis.z ? vWeatherPosition.zy : vWeatherPosition.xy);
      vWeatherProjection = vec3(realUv, horizontal);
      realUv /= materialTileMeters;
      #ifdef USE_MAP
        vMapUv = realUv;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv = realUv;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv = realUv;
      #endif
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      uniform sampler2D surfaceWear;
      varying vec3 vWeatherPosition;
      varying vec3 vWeatherProjection;
    `);
    if (road) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec4 roadWear = texture2D(surfaceWear, (vWeatherPosition.xz + 50.0) * 0.01);
        float sediment = roadWear.g;
        float resurfaced = roadWear.b;
        float sawCut = smoothstep(0.08, 0.27, resurfaced) * (1.0 - smoothstep(0.36, 0.66, resurfaced));
        diffuseColor.rgb *= mix(vec3(1.06, 1.07, 1.08), vec3(0.67, 0.73, 0.79), roadWear.r);
        diffuseColor.rgb *= 1.0 - resurfaced * 0.30 - sawCut * 0.19;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.092, 0.074), sediment * 0.45);
      `).replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + 0.12 - roadWear.r * 0.26
          + sediment * 0.20 - resurfaced * 0.075, 0.40, 0.98);
      `);
    } else {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 mineralWear = texture2D(surfaceWear, vWeatherProjection.xy * vec2(0.083, 0.092)).rgb;
        float vertical = 1.0 - vWeatherProjection.z;
        float lowWall = 1.0 - smoothstep(0.18, 1.6, vWeatherPosition.y + mineralWear.r * 0.68);
        float damp = vertical * (lowWall * 0.46 + mineralWear.g * 0.17);
        float bleaching = smoothstep(0.37, 0.83, mineralWear.r) * 0.11;
        diffuseColor.rgb *= mix(vec3(0.87, 0.90, 0.92), vec3(1.15, 1.12, 1.07), mineralWear.r);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.43, 0.48, 0.48), damp);
        diffuseColor.rgb += vec3(0.031, 0.028, 0.021) * bleaching * vertical;
      `).replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + bleaching - damp * 0.14, 0.38, 0.99);
      `);
    }
  };
}
