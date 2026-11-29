import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

function shaded(geometry, value = 1) {
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  colors.fill(value);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function seam(points, radius = 0.0008) {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  return new THREE.TubeGeometry(curve, 16, radius, 4, false);
}

function patch(parent, size, position, material, shade, radius = 0.003) {
  const geometry = new RoundedBoxGeometry(...size, 1, radius);
  const surface = new THREE.Mesh(shaded(geometry, shade), material);
  surface.position.set(...position);
  parent.add(surface);
  return surface;
}

function stitched(parent, points, material, shade = 1.2) {
  const line = new THREE.Mesh(shaded(seam(points), shade), material);
  parent.add(line);
}

function sculptPalm(palm, depth, material) {
  // A curved back and palm heel replace the parallel faces of the extrusion.
  const positions = palm.geometry.getAttribute('position');
  const bulge = new Float32Array(positions.count * 3);
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const y = positions.getY(index);
    const z = positions.getZ(index);
    const face = Math.abs(z) / (depth * 0.5 + 0.009);
    const crown = Math.max(0, 1 - (x / 0.067) ** 2)
      * Math.max(0, 1 - ((y + 0.015) / 0.087) ** 2);
    positions.setZ(index, z + Math.sign(z) * crown * face * 0.005);
    const shade = z < 0 ? 0.66 : 0.95;
    bulge.set([shade, shade, shade], index * 3);
  }
  palm.geometry.setAttribute('color', new THREE.BufferAttribute(bulge, 3));
  palm.geometry.computeVertexNormals();

  const back = depth * 0.5 + 0.009;
  const panel = patch(palm, [0.066, 0.066, 0.006], [-0.002, -0.013, back], material, 0.81);
  panel.rotation.z = -0.07;
  const heel = patch(palm, [0.043, 0.027, 0.006], [0.005, -0.056, back - 0.001], material, 0.59);
  heel.rotation.z = 0.08;
  // Three low pads and open flex gaps follow the curled grip knuckles.
  for (let index = 0; index < 3; index += 1) {
    const pad = patch(palm, [0.022, 0.014, 0.006], [-0.025, 0.012 - index * 0.022, back + 0.003], material, 0.60);
    pad.rotation.z = -0.12;
  }
  stitched(palm, [
    [-0.034, 0.015, back + 0.003], [-0.039, -0.015, back + 0.004],
    [-0.033, -0.045, back + 0.003], [-0.020, -0.061, back + 0.002],
  ], material);
  stitched(palm, [
    [0.027, 0.015, back + 0.003], [0.031, -0.012, back + 0.004],
    [0.025, -0.038, back + 0.004], [0.016, -0.049, back + 0.003],
  ], material);
}

function sleeveGeometry(source) {
  source.computeBoundingBox();
  const { min, max } = source.boundingBox;
  const length = max.z - min.z;
  const ringCount = 17;
  const radial = 20;
  const positions = [];
  const uv = [];
  const colors = [];
  const indices = [];
  for (let ring = 0; ring <= ringCount; ring += 1) {
    const t = ring / ringCount;
    const z = THREE.MathUtils.lerp(min.z, max.z, t);
    const radius = THREE.MathUtils.lerp(max.x, max.x * 0.79, t);
    for (let segment = 0; segment <= radial; segment += 1) {
      const u = segment / radial;
      const angle = u * Math.PI * 2;
      const envelope = Math.sin(t * Math.PI) ** 0.75;
      const fold = (Math.sin(t * Math.PI * 9.5 + Math.cos(angle) * 1.5)
        + Math.cos(t * Math.PI * 18 + Math.sin(angle) * 0.7) * 0.36) * envelope * 0.0018;
      const cuff = Math.exp(-(((t - 0.88) / 0.033) ** 2)) * 0.002;
      const contour = radius - 0.001 + fold - cuff;
      positions.push(Math.cos(angle) * contour, Math.sin(angle) * contour * 0.94, z);
      uv.push(u, t * length / 0.105);
      const outerSeam = Math.exp(-(((u - 0.24) / 0.012) ** 2));
      const shade = 1 - outerSeam * 0.22 - cuff * 45 + fold * 14;
      colors.push(shade, shade, shade);
      if (ring < ringCount && segment < radial) {
        const a = ring * (radial + 1) + segment;
        const b = a + radial + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  for (const end of [0, ringCount]) {
    const sourceRing = end * (radial + 1);
    const rim = positions.length / 3;
    for (let segment = 0; segment <= radial; segment += 1) {
      const offset = (sourceRing + segment) * 3;
      positions.push(...positions.slice(offset, offset + 3));
      uv.push(0.5 + positions[offset] / (max.x * 2), 0.5 + positions[offset + 1] / (max.x * 2));
      colors.push(0.77, 0.77, 0.77);
    }
    const center = positions.length / 3;
    positions.push(0, 0, end ? max.z : min.z);
    uv.push(0.5, 0.5);
    colors.push(0.77, 0.77, 0.77);
    for (let segment = 0; segment < radial; segment += 1) {
      if (end) indices.push(center, rim + segment, rim + segment + 1);
      else indices.push(center, rim + segment + 1, rim + segment);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function detailCuff(cuff, material) {
  const closure = patch(cuff, [0.038, 0.017, 0.006], [0, 0.035, 0.001], material, 0.52);
  closure.rotation.x = -0.1;
  patch(closure, [0.019, 0.007, 0.0015], [0.003, 0, 0.004], material, 1.13, 0.0007);
}

function mergeGlove(parent, material, dispose) {
  parent.updateWorldMatrix(true, true);
  const inverse = parent.matrixWorld.clone().invert();
  const meshes = [];
  parent.traverse((part) => {
    if (part.isMesh && part.material === material) meshes.push(part);
  });
  const pieces = meshes.map((part) => {
    let geometry = part.geometry.clone();
    if (geometry.index) {
      const indexed = geometry;
      geometry = indexed.toNonIndexed();
      indexed.dispose();
    }
    if (!geometry.hasAttribute('color')) shaded(geometry, 0.92);
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, part.matrixWorld));
    dispose.add(part.geometry);
    return geometry;
  });
  const merged = mergeGeometries(pieces, false);
  const geometry = mergeVertices(merged, 0.00001);
  merged.dispose();
  pieces.forEach((piece) => piece.dispose());
  for (const part of meshes) part.removeFromParent();
  const glove = new THREE.Mesh(geometry, material);
  glove.name = parent.name === 'right-arm' ? 'tailored-right-glove' : 'tailored-left-glove';
  parent.add(glove);
}

export function finishFirstPersonHands({ rightArm, leftHand, rightPalm, leftPalm, rightCuff, leftCuff, rightSleeve, leftSleeve }, glove) {
  sculptPalm(rightPalm, 0.07, glove);
  sculptPalm(leftPalm, 0.102, glove);
  detailCuff(rightCuff, glove);
  detailCuff(leftCuff, glove);
  for (const sleeve of [rightSleeve, leftSleeve]) {
    const original = sleeve.geometry;
    sleeve.geometry = sleeveGeometry(original);
    original.dispose();
  }
  const disposed = new Set();
  mergeGlove(rightArm, glove, disposed);
  mergeGlove(leftHand, glove, disposed);
  for (const geometry of disposed) geometry.dispose();
}
