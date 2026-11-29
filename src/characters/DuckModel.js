import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const standaloneResources = new Map();
const down = new THREE.Vector3(0, -1, 0);
const wingLength = 0.565;
const headHeight = 1.57;
const tau = Math.PI * 2;

// Both halves use the same profile and vertex normals at the head hit-zone boundary.
const profile = [
  // height, half-width, half-depth, front/back offset
  [0.135, 0.008, 0.008, 0.034], [0.15, 0.15, 0.135, 0.034],
  [0.185, 0.25, 0.209, 0.030], [0.25, 0.337, 0.282, 0.027],
  [0.34, 0.393, 0.316, 0.023], [0.47, 0.426, 0.349, 0.016],
  [0.65, 0.436, 0.365, 0.008], [0.84, 0.426, 0.355, 0],
  [1.025, 0.411, 0.341, -0.009], [1.16, 0.408, 0.338, -0.014],
  [1.29, 0.407, 0.337, -0.016], [1.42, 0.398, 0.332, -0.012],
  [1.50, 0.382, 0.32, -0.005], [1.575, 0.35, 0.297, 0.002],
  [1.642, 0.300, 0.261, 0.008], [1.699, 0.235, 0.21, 0.010],
  [1.745, 0.153, 0.141, 0.01], [1.765, 0.09, 0.084, 0.010],
  [1.777, 0.034, 0.032, 0.01], [1.779, 0.002, 0.002, 0.01],
];

function surface(rows, sides, point, reverse = false) {
  const vertices = [], indices = [];
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < sides; j++) {
      vertices.push(...point(rows[i], j * tau / sides, i));
      if (i === rows.length - 1) continue;
      const a = i * sides + j;
      const b = i * sides + (j + 1) % sides;
      if (reverse) indices.push(a, b, a + sides, b, b + sides, a + sides);
      else indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function tint(geometry, value, shade) {
  const base = new THREE.Color(value);
  const color = new THREE.Color();
  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    color.copy(base);
    shade?.(color, positions.getX(i), positions.getY(i), positions.getZ(i));
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function place(geometry, position, rotation = [0, 0, 0], scale = [1, 1, 1]) {
  geometry.scale(...scale);
  geometry.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)));
  geometry.translate(...position);
  return geometry;
}

function oval(position, scale, color, rotation, sides = 16) {
  const geometry = new THREE.SphereGeometry(1, sides, 10);
  return tint(place(geometry, position, rotation, scale), color);
}

function pad(position, size, radius, color, rotation) {
  return tint(place(new RoundedBoxGeometry(...size, 2, radius), position, rotation), color);
}

function batch(geometries) {
  // Keep the model indexed, including the rounded boxes emitted as triangle soup by Three.
  const indexed = geometries.map(geometry => {
    geometry.deleteAttribute('uv');
    if (geometry.index) return geometry;
    const welded = mergeVertices(geometry);
    geometry.dispose();
    return welded;
  });
  const result = mergeGeometries(indexed);
  indexed.forEach(geometry => geometry.dispose());
  result.computeBoundingSphere();
  return result;
}

function plumage(white) {
  const rows = profile;
  const sides = 40;
  const shell = surface(rows, sides, ([y, rx, rz, z], angle) =>
    [Math.sin(angle) * rx, y, z - Math.cos(angle) * rz]);
  const warm = new THREE.Color(white ? 0xdfe6e6 : 0xf6b636);
  tint(shell, white ? 0xf2f4ee : 0xffcc45, (c, x, y, z) => {
    const underside = (1 - THREE.MathUtils.smoothstep(y, 0.13, 0.94)) * 0.54;
    c.lerp(warm, underside + Math.max(0, z) * 0.24);
  });
  const neckRow = rows.findIndex(([y]) => y === 1.025);
  function section(firstRow, lastRow) {
    const result = new THREE.BufferGeometry();
    const first = firstRow * sides;
    const end = (lastRow + 1) * sides;
    for (const name of ['position', 'normal', 'color']) {
      const attribute = shell.attributes[name];
      result.setAttribute(name, new THREE.BufferAttribute(attribute.array.slice(first * 3, end * 3), 3));
    }
    result.setIndex(Array.from(shell.index.array.subarray(firstRow * sides * 6, lastRow * sides * 6), i => i - first));
    return result;
  }
  const torso = section(0, neckRow), head = section(neckRow, rows.length - 1);
  shell.dispose();
  return { torso, head };
}

// Sections cut across the entire bill. The upper ridge, lip crease and lower lobe
// are one continuous surface, so the mouth stays closed at every viewing angle.
function beak(white) {
  const width = white ? 0.183 : 0.138;
  const upper = new THREE.Color(white ? 0xe67d26 : 0xdc775d);
  const lower = new THREE.Color(white ? 0xc56324 : 0xc6674f);
  const mouth = new THREE.Color(white ? 0x995020 : 0xab5843);
  // Extension from face, height above lip, colour.
  const contour = [
    [-0.12, -0.04, lower], [-0.09, 0.43, upper], [0, 0.74, upper],
    [0.15, 0.96, upper], [0.30, 1.00, upper], [0.47, 0.85, upper],
    [0.65, 0.62, upper], [0.84, 0.39, upper], [0.96, 0.24, upper],
    [1.00, 0.14, upper], [1.00, 0.07, upper], [0.97, 0.025, mouth],
    [0.95, -0.008, mouth], [0.965, -0.065, lower], [0.96, -0.14, lower],
    [0.90, -0.24, lower], [0.75, -0.34, lower], [0.52, -0.41, lower],
    [0.27, -0.40, lower], [0.06, -0.30, lower], [-0.10, -0.18, lower],
  ];
  function vertex(u, extension, height) {
    const round = Math.sqrt(Math.max(0.0001, 1 - u * u));
    const span = (white ? 0.196 : 0.146) * round ** 0.77;
    const depth = (white ? 0.117 : 0.069) * round ** 1.35;
    // The middle of the lip dips slightly in front, with narrow, upturned corners.
    const smile = (white ? 0.041 : 0.023) * u * u * round;
    return [u * width, 1.087 + smile + height * depth,
      -0.332 + 0.04 * u * u - extension * span];
  }
  const sections = Array.from({ length: 29 }, (_, i) => Math.sin((i / 28 - 0.5) * Math.PI));
  const shell = surface(sections, contour.length, (u, a) => {
    const [extension, height] = contour[Math.round(a / tau * contour.length) % contour.length];
    return vertex(u, extension, height);
  });
  const colors = new Float32Array(shell.attributes.position.count * 3);
  for (let i = 0; i < shell.attributes.position.count; i++) {
    contour[i % contour.length][2].toArray(colors, i * 3);
  }
  shell.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const parts = [shell];
  if (white) for (const side of [-1, 1]) {
    const top = vertex(side * 0.37, 0.35, 0.968);
    top[1] += 0.0012;
    parts.push(oval(top, [0.012, 0.0042, 0.008], 0x9f5529,
      [0.19, 0, -side * 0.31], 12));
  }
  return parts;
}

function eyes(white) {
  const parts = [];
  for (const s of [-1, 1]) {
    const y = white ? 1.283 : 1.224;
    const yaw = -s * 0.55;
    const eyeX = s * (white ? 0.227 : 0.244);
    const eyeZ = white ? -0.301 : -0.291;
    const r = white ? 0.059 : 0.047;
    parts.push(oval([eyeX, y, eyeZ], [r, r * 1.13, 0.033], 0x18131b, [0, yaw, 0], 20));
    parts.push(oval([eyeX + s * 0.008 - 0.009, y + 0.022, eyeZ - 0.024],
      [0.009, 0.009, 0.0045], 0xded9c5, [0, yaw, 0], 10));
  }
  return parts;
}

function whiteExpression() {
  const detail = [];
  for (const s of [-1, 1]) {
    const brow = pad([s * 0.235, 1.352, -0.303], [0.209, 0.089, 0.092],
      0.043, 0xf5f6ed, [0.015, -s * 0.52, s * 0.14]);
    detail.push(brow);
  }
  const tuftRows = [
    [1.665, 0.043, -0.02, -0.137], [1.691, 0.080, -0.042, -0.140],
    [1.727, 0.077, -0.066, -0.132], [1.756, 0.065, -0.096, -0.12],
    [1.781, 0.050, -0.131, -0.106], [1.809, 0.035, -0.163, -0.09],
    [1.839, 0.019, -0.183, -0.072], [1.867, 0.002, -0.190, -0.054],
  ];
  detail.push(tint(surface(tuftRows, 20, ([y, width, x, z], a) =>
    [x + width * Math.sin(a), y, z - width * 0.83 * Math.cos(a)]), 0xf5f6f0));
  return detail;
}

// Wrap the shoulder webbing against the plumage, including the side where the
// strap turns toward the back. Its wide axis always lies tangent to the body.
function strap(path, side, width, color) {
  const route = new THREE.SplineCurve(path.map(([angle, y]) => new THREE.Vector2(angle, y)));
  function onBody(t) {
    const { x: angle, y } = route.getPoint(t);
    const i = profile.findIndex(row => row[0] >= y);
    const [a, b] = [profile[i - 1], profile[i]];
    const f = (y - a[0]) / (b[0] - a[0]);
    const rx = THREE.MathUtils.lerp(a[1], b[1], f), rz = THREE.MathUtils.lerp(a[2], b[2], f);
    const z = THREE.MathUtils.lerp(a[3], b[3], f);
    return new THREE.Vector3(side * rx * Math.sin(angle), y, z - rz * Math.cos(angle));
  }
  const rows = Array.from({ length: 26 }, (_, i) => {
    const t = i / 25, p = onBody(t), { x: azimuth } = route.getPoint(t);
    const tangent = onBody(Math.min(1, t + 0.008)).sub(onBody(Math.max(0, t - 0.008))).normalize();
    const normal = new THREE.Vector3(side * Math.sin(azimuth), 0, -Math.cos(azimuth)).normalize();
    const across = new THREE.Vector3().crossVectors(normal, tangent).normalize();
    normal.crossVectors(tangent, across).normalize();
    return { p, across, normal };
  });
  return tint(surface(rows, 12, ({ p, across, normal }, a) => {
    const w = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.46;
    const h = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.65;
    return p.clone().addScaledVector(across, w * width)
      .addScaledVector(normal, 0.011 + h * 0.012).toArray();
  }), color);
}

function pack() {
  const parts = [
    pad([0, 0.963, 0.355], [0.65, 0.94, 0.33], 0.132, 0x222535, [-0.055, 0, 0]),
    pad([0, 1.125, 0.485], [0.565, 0.515, 0.155], 0.074, 0x313244, [-0.09, 0, 0]),
    pad([0, 0.758, 0.49], [0.53, 0.27, 0.151], 0.065, 0x343748),
    pad([0, 1.03, 0.564], [0.494, 0.021, 0.017], 0.007, 0x171b27, [-0.09, 0, 0]),
    pad([0.194, 1.002, 0.576], [0.018, 0.059, 0.013], 0.006, 0x9d8c6b, [-0.09, 0, -0.19]),
  ];
  for (const s of [-1, 1]) {
    parts.push(strap([[2.53, 1.16], [1.98, 1.21], [1.47, 1.14], [1.19, 0.99],
      [1.24, 0.817], [1.64, 0.715], [2.52, 0.676]], s, 0.034, 0x343749));
  }
  return parts;
}

function fieldBelt() {
  const levels = [[0.467, 0.427, 0.353], [0.476, 0.449, 0.373],
    [0.49, 0.456, 0.38], [0.62, 0.46, 0.385], [0.639, 0.452, 0.377],
    [0.644, 0.435, 0.362]];
  const parts = [tint(surface(levels, 40, ([y, rx, rz], a) =>
    [rx * Math.sin(a), y, 0.012 - rz * Math.cos(a)]), 0x254773)];
  for (const s of [-1, 1]) {
    parts.push(strap([[0.57, 0.55], [0.75, 0.741], [1.11, 0.953], [1.57, 1.024],
      [1.97, 0.952], [2.375, 0.736], [2.59, 0.55]], s, 0.049, 0x365b88));
  }
  for (const angle of [-1.05, -0.48, 0.05, 0.58, 1.12]) {
    const x = 0.446 * Math.sin(angle), z = 0.012 - 0.378 * Math.cos(angle);
    const rot = [0.018, -angle, 0];
    parts.push(pad([x, 0.542, z], [0.164, 0.225, 0.108], 0.020, 0x294c79, rot));
    parts.push(pad([x + 0.041 * Math.sin(angle), 0.602, z - 0.041 * Math.cos(angle)],
      [0.169, 0.088, 0.05], 0.012, 0x355883, rot));
    parts.push(oval([x + 0.065 * Math.sin(angle), 0.581, z - 0.065 * Math.cos(angle)],
      [0.012, 0.013, 0.006], 0x223b55, rot, 8));
  }
  parts.push(pad([0.42, 0.658, 0.079], [0.055, 0.071, 0.049], 0.014, 0xba7050));
  return parts;
}

function wing(side, white) {
  // The down-axis runs from the shoulder to the tapered wingtip. A small outward camber
  // keeps the silhouette round in profile when the tip swings in towards a weapon.
  const rings = [
    [0, 0.014, 0.0], [0.027, 0.082, 0.018], [0.081, 0.131, 0.049],
    [0.16, 0.15, 0.073], [0.243, 0.145, 0.084], [0.329, 0.122, 0.078],
    [0.41, 0.086, 0.058], [0.473, 0.056, 0.039], [0.528, 0.026, 0.021],
    [wingLength, 0.002, 0],
  ];
  const geometry = surface(rings, 22, ([d, radius, offset], a) =>
    [side * offset + Math.sin(a) * radius * 0.83, -d,
      -Math.cos(a) * radius], true);
  const edge = new THREE.Color(white ? 0xdee5e4 : 0xefb235);
  return tint(geometry, white ? 0xf4f6f0 : 0xffd157,
    (color, x, y) => color.lerp(edge, Math.pow(-y / wingLength, 1.2) * 0.66));
}

function foot(white) {
  const outline = [
    [0, 0.121], [0.053, 0.108], [0.075, 0.067], [0.085, 0.025],
    [0.123, -0.046], [0.150, -0.11], [0.146, -0.128],
    [0.127, -0.133], [0.074, -0.112], [0.047, -0.111],
    [0.023, -0.154], [0.007, -0.178], [-0.009, -0.178],
    [-0.028, -0.15], [-0.047, -0.115], [-0.07, -0.114],
    [-0.121, -0.135], [-0.14, -0.13], [-0.144, -0.11],
    [-0.12, -0.046], [-0.083, 0.025], [-0.074, 0.07], [-0.051, 0.107],
  ];
  const rings = [[-0.158, 0.003], [-0.154, 0.75], [-0.145, 0.95], [-0.133, 1],
    [-0.122, 0.97], [-0.108, 0.83], [-0.088, 0.52], [-0.070, 0.11]];
  const web = surface(rings, outline.length, ([h, scale], a) => {
    const [x, z] = outline[Math.round(a * outline.length / tau) % outline.length];
    return [x * scale, h + Math.max(0, z) * 0.032, z * scale - 0.035];
  }, true);
  const toeColor = white ? 0xb66732 : 0xb05843;
  return batch([tint(web, toeColor),
    oval([0, -0.045, 0.001], [0.054, 0.103, 0.057], white ? 0xcb7936 : 0xc76c4c)]);
}

function buildResources(id) {
  const white = id === 'white-duck';
  const { torso, head } = plumage(white);
  const headParts = [head, ...beak(white), ...(white ? whiteExpression() : [])];
  const headGeometry = batch(headParts);
  headGeometry.translate(0, -headHeight, 0.03);
  const eyeGeometry = batch(eyes(white));
  eyeGeometry.translate(0, -headHeight, 0.03);
  const geometries = {
    body: batch([torso, ...(white ? fieldBelt() : pack())]),
    head: headGeometry, eyes: eyeGeometry, leftWing: wing(-1, white),
    rightWing: wing(1, white), foot: foot(white),
  };
  return {
    count: 0, geometries,
    satin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 }),
    gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.21 }),
  };
}

function resourceFor(cache, id, ownerReferences) {
  let shared = cache.get(id);
  if (!shared) {
    shared = buildResources(id);
    shared.count = ownerReferences;
    cache.set(id, shared);
  }
  return shared;
}

function releaseResources(shared) {
  if (--shared.count > 0) return;
  for (const geometry of Object.values(shared.geometries)) geometry.dispose();
  shared.satin.dispose();
  shared.gloss.dispose();
}

export function createDuckSharedAssets() {
  // A match holds one reference to each species it has actually spawned.
  // Replacing the entire patrol can drop every rig without rebuilding the meshes.
  const cache = new Map();
  let closed = false;
  return {
    get(id) {
      if (closed) throw new Error('Duck assets have been released');
      return resourceFor(cache, id, 1);
    },
    dispose() {
      closed = true;
      for (const shared of cache.values()) releaseResources(shared);
      cache.clear();
    },
  };
}

export function createDuckModel(id, assets) {
  if (id !== 'yellow-duck' && id !== 'white-duck') throw new RangeError('Unknown duck model: ' + id);
  const shared = assets ? assets.get(id) : resourceFor(standaloneResources, id, 0);
  shared.count++;
  const root = new THREE.Group(), body = new THREE.Group(), headAnchor = new THREE.Group();
  root.name = id;
  body.name = 'duck-body-pivot';
  headAnchor.name = 'duck-head';
  headAnchor.position.set(0, headHeight, -0.03);
  root.add(body);
  body.add(headAnchor);
  function part(parent, name, geometry, zone, material = shared.satin) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.hitZone = zone;
    parent.add(mesh);
    return mesh;
  }
  const geo = shared.geometries;
  part(body, 'plumage-and-field-kit', geo.body, 'torso');
  part(headAnchor, 'duck-face-and-bill', geo.head, 'head');
  part(headAnchor, 'polished-button-eyes', geo.eyes, 'head', shared.gloss);
  const leftWing = part(body, 'left-wing', geo.leftWing, 'arm');
  const rightWing = part(body, 'right-wing', geo.rightWing, 'arm');
  const leftFoot = part(root, 'left-webbed-foot', geo.foot, 'leg');
  const rightFoot = part(root, 'right-webbed-foot', geo.foot, 'leg');
  leftWing.position.set(-0.36, 0.91, -0.025);
  rightWing.position.set(0.36, 0.91, -0.025);
  leftFoot.position.set(-0.178, 0.16, 0);
  rightFoot.position.set(0.178, 0.16, 0);
  leftFoot.rotation.y = 0.12;
  rightFoot.rotation.y = -0.12;
  const delta = new THREE.Vector3();
  function setWingTarget(side, target) {
    const wingMesh = side < 0 ? leftWing : rightWing;
    if (target) delta.subVectors(target, wingMesh.position);
    else delta.set(side * 0.072, -0.528, -0.158);
    const length = Math.max(0.001, delta.length());
    wingMesh.scale.y = length / wingLength;
    wingMesh.quaternion.setFromUnitVectors(down, delta.multiplyScalar(1 / length));
  }
  setWingTarget(-1, null);
  setWingTarget(1, null);
  let disposed = false;
  return { root, body, headAnchor, leftWing, rightWing, leftFoot, rightFoot, setWingTarget,
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      releaseResources(shared);
      if (!assets && shared.count === 0) standaloneResources.delete(id);
    },
  };
}
