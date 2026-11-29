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

function pad(parent, material, center, radii, shade, tilt = 0) {
  const shape = new THREE.SphereGeometry(1, 12, 8);
  shape.scale(...radii);
  const mesh = new THREE.Mesh(shaded(shape, shade), material);
  mesh.position.set(...center);
  mesh.rotation.x = tilt;
  parent.add(mesh);
}

export function createGlovedPalm(support, material) {
  // The fingers wrap around the equipment, so the normal inspection view
  // sees the radial side of the hand. Carry the padding around that side.
  const shape = new THREE.SphereGeometry(1, 18, 12);
  const positions = shape.attributes.position;
  const colors = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const taper = 0.87 + 0.13 * y;
    positions.setXYZ(i,
      x * 0.048 * taper - (support ? 0.005 : 0),
      y * 0.056 - 0.017,
      z * (support ? 0.065 : 0.049) * taper + 0.008 * y);
    const shade = 0.72 + 0.20 * Math.max(0, y) + 0.12 * Math.abs(x);
    colors.push(shade, shade, shade);
  }
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  shape.computeVertexNormals();
  const palm = new THREE.Mesh(shape, material);
  const side = support ? -1 : 1;
  pad(palm, material, [side * 0.035, -0.018, 0.003], [0.016, 0.039, 0.042], 0.90, -0.18);
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * (support ? 0.024 : 0.018);
    const y = 0.008 + 0.007 * Math.sin(i * Math.PI / 3);
    pad(palm, material, [side * 0.037, y, z], [0.015, 0.018, 0.0105], 0.53 + i * 0.026, -0.21);
  }
  stitched(palm, [
    [side * 0.029, -0.045, 0.030], [side * 0.048, -0.021, 0.032],
    [side * 0.044, -0.007, 0.042], [side * 0.030, 0.012, 0.033],
  ], material, 1.38);
  return palm;
}

function sleeveGeometry(source) {
  source.computeBoundingBox();
  const { min, max } = source.boundingBox;
  const length = max.z - min.z;
  const ringCount = 26;
  const radial = 20;
  const positions = [];
  const uv = [];
  const colors = [];
  const indices = [];
  for (let ring = 0; ring <= ringCount; ring += 1) {
    const t = ring / ringCount;
    const z = THREE.MathUtils.lerp(min.z, max.z, t);
    // Loose cloth gathers over the gauntlet. The elbow fills the lower
    // frame with a wider elliptical section than the wrist.
    const radius = max.x * (0.80 + 0.72 * (1 - t) + 0.24 * Math.sin(Math.PI * t));
    for (let segment = 0; segment <= radial; segment += 1) {
      const u = segment / radial;
      const angle = u * Math.PI * 2;
      const envelope = Math.sin(t * Math.PI) ** 0.66;
      const pleat = Math.cos(t * 27 + Math.cos(angle - 0.5) * 2.3);
      const fold = (0.006 * pleat - 0.0035 * Math.max(0, -pleat) ** 2) * envelope;
      const wrist = Math.exp(-(((t - 0.90) / 0.058) ** 2));
      const contour = radius + fold + wrist * 0.006;
      positions.push(Math.cos(angle) * contour, Math.sin(angle) * contour * 0.87, z);
      uv.push(u, t * length / 0.105);
      const seamDistance = Math.abs(Math.cos(angle + 0.61 + 0.28 * t));
      const seam = Math.max(0, 1 - seamDistance * 7);
      const shade = 0.89 - 0.32 * seam - 0.25 * wrist + 0.18 * pleat * envelope;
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

// The wrist enters the cuff at an angle. A tapered fabric gusset overlaps
// both openings so looking across the palm cannot expose the street behind it.
function fitWrist(parent, cuff, end, material) {
  const axis = end.clone().sub(cuff.position);
  const geometry = new THREE.CylinderGeometry(0.032, 0.035, axis.length(), 14);
  const wrist = new THREE.Mesh(shaded(geometry, 0.68), material);
  wrist.position.lerpVectors(cuff.position, end, 0.5);
  wrist.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  parent.add(wrist);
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
  return glove;
}

export function finishFirstPersonHands({ rightArm, leftHand, rightCuff, leftCuff, rightSleeve, leftSleeve }, glove) {
  fitWrist(rightArm, rightCuff, new THREE.Vector3(0.007, -0.043, 0.021), glove);
  fitWrist(leftHand, leftCuff, new THREE.Vector3(-0.023, -0.044, 0.018), glove);
  detailCuff(rightCuff, glove);
  detailCuff(leftCuff, glove);
  for (const sleeve of [rightSleeve, leftSleeve]) {
    const original = sleeve.geometry;
    sleeve.geometry = sleeveGeometry(original);
    original.dispose();
  }
  const disposed = new Set();
  const rightGlove = mergeGlove(rightArm, glove, disposed);
  const leftGlove = mergeGlove(leftHand, glove, disposed);
  for (const geometry of disposed) geometry.dispose();
  return [rightGlove, leftGlove];
}
