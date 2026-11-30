import * as THREE from 'three';
import { characterDefinition } from './Characters.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const standaloneResources = new Map();
const down = new THREE.Vector3(0, -1, 0);
const wingLength = 0.71;
const headJoint = [0, 1.075, -0.25];
const tau = Math.PI * 2;

// Horizontal slices of the breast and rump. The highest part of the back sits
// behind the neck, and each section tapers toward the tail.
const bodyProfile = [
  [0.165, .012, .018, .10], [.18, .155, .23, .12], [.224, .29, .37, .12],
  [.30, .394, .49, .13], [.395, .47, .585, .14], [.51, .504, .642, .15],
  [.63, .507, .652, .15], [.745, .474, .608, .148], [.825, .424, .572, .126],
  [.88, .360, .527, .097], [.925, .30, .471, .049], [.958, .250, .398, -.028],
  [.982, .219, .328, -.109], [1.005, .204, .256, -.190], [1.033, .195, .222, -.232],
  [1.063, .197, .217, -.26], [1.095, .214, .237, -.29], [1.13, .26, .277, -.315],
  [1.17, .31, .327, -.34], [1.225, .354, .355, -.35], [1.307, .398, .389, -.356],
  [1.405, .419, .409, -.357], [1.496, .412, .402, -.35], [1.579, .385, .377, -.339],
  [1.655, .334, .336, -.326], [1.716, .258, .265, -.319], [1.754, .18, .181, -.312],
  [1.777, .085, .092, -.308], [1.784, .003, .003, -.307],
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

function bodyPoint([y, rx, rz, z], angle) {
  const front = Math.cos(angle);
  return [Math.sin(angle) * rx * (1 + front * .08 * (1 - THREE.MathUtils.smoothstep(y, .75, 1.18))), y, z - rz * front];
}

function plumage(white) {
  const vanilla = white ? 0xf3f3e9 : 0xffcf41;
  const underside = new THREE.Color(white ? 0xd6dcd4 : 0xedab29);
  const rows = bodyProfile;
  const sides = 36;
  const skin = tint(surface(rows, sides, bodyPoint), vanilla, (c, x, y, z) => {
    const belly = 1 - THREE.MathUtils.smoothstep(y, .19, .75);
    c.lerp(underside, .56 * belly + .08 * Math.max(0, z));
  });
  // Keep the same vertices and normals on the two sides of the hit-zone split.
  // The upper section flexes through its throat as the head bobs and turns.
  function section(start, finish) {
    const part = new THREE.BufferGeometry();
    const first = start * sides, after = (finish + 1) * sides;
    for (const name of ['position', 'normal', 'color']) {
      part.setAttribute(name, new THREE.BufferAttribute(skin.attributes[name].array.slice(first * 3, after * 3), 3));
    }
    part.setIndex(Array.from(skin.index.array.subarray(start * sides * 6, finish * sides * 6), i => i - first));
    return part;
  }
  const seam = rows.findIndex(([y]) => y === .825);
  const top = rows.findIndex(([y]) => y === 1.225);
  const torso = section(0, seam), neck = section(seam, top), head = section(top, rows.length - 1);
  skin.dispose();
  return { torso, neck, head };
}

// The tail emerges from the rump with two outer coverts and a raised centre tip.
function tail(white) {
  const pieces = [];
  for (const side of [-1, 1, 0]) {
    const center = side === 0;
    const rings = [[0,.015],[.14,.70],[.34,1],[.53,.98],[.72,.83],
      [.84,.64],[.93,.47],[.978,.31],[.996,.135],[1,.003]];
    pieces.push(tint(surface(rings, 18, ([t, r], a) => {
      const x = side * (.108 + .041 * t);
      const y = (center ? .632 : .58) + .115 * t + (center ? .151 : .105) * t * t;
      const z = .40 + (center ? .65 : .553) * t;
      return [x + Math.cos(a) * r * (center ? .171 : .143), y + Math.sin(a) * r * .094, z];
    }, true), white ? (center ? 0xf1f3eb : 0xe5e9e1) : (center ? 0xffcf46 : 0xf3bb36)));
  }
  return pieces;
}

// Sections cut across the entire bill. The upper ridge, lip crease and lower lobe
// are one continuous surface, so the mouth stays closed at every viewing angle.
function beak(white) {
  const width = white ? 0.278 : 0.253;
  const upper = new THREE.Color(white ? 0xe67d26 : 0xe78143);
  const lower = new THREE.Color(white ? 0xc56324 : 0xcf6636);
  const mouth = new THREE.Color(white ? 0x995020 : 0x9b4830);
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
    const span = (white ? 0.373 : 0.356) * round ** 0.77;
    const depth = (white ? 0.112 : 0.094) * round ** 1.35;
    // The middle of the lip dips slightly in front, with narrow, upturned corners.
    const smile = (white ? 0.041 : 0.023) * u * u * round;
    const flare = 0.78 + 0.22 * Math.sin(Math.PI * Math.max(0, extension));
    return [u * width * flare, 1.257 + smile + height * depth + 0.014 * extension * extension,
      -0.692 + 0.09 * u * u - extension * span];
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
  for (const side of [-1, 1]) {
    const top = vertex(side * 0.37, 0.35, 0.968);
    top[1] += 0.0012;
    parts.push(oval(top, [0.012, 0.0042, 0.008], white ? 0x985222 : 0x9b542b,
      [0.19, 0, -side * 0.31], 12));
  }
  return parts;
}

function eyes(white) {
  const parts = [];
  for (const s of [-1, 1]) {
    const y = white ? 1.466 : 1.447;
    const yaw = -s * 0.73;
    const eyeX = s * (white ? 0.269 : 0.28);
    const eyeZ = white ? -0.663 : -0.656;
    const r = white ? 0.078 : 0.069;
    parts.push(oval([eyeX, y, eyeZ], [r, r * 1.12, 0.040], 0x1a151a, [0, yaw, 0], 20));
    parts.push(oval([eyeX + s * 0.016 - 0.012, y + 0.029, eyeZ - 0.029],
      [0.012, 0.011, 0.006], 0xffeed7, [0, yaw, 0], 12));
  }
  return parts;
}

function whiteExpression() {
  const detail = [];
  for (const s of [-1, 1]) {
    const brow = pad([s * 0.275, 1.535, -0.658], [0.196, 0.077, 0.095],
      0.038, 0xf5f6ed, [0.05, -s * 0.66, s * 0.20]);
    detail.push(brow);
  }
  const tuftRows = [
    [1.665, 0.043, -0.02, -0.137], [1.691, 0.080, -0.042, -0.140],
    [1.727, 0.077, -0.066, -0.132], [1.756, 0.065, -0.096, -0.12],
    [1.781, 0.050, -0.131, -0.106], [1.809, 0.035, -0.163, -0.09],
    [1.839, 0.019, -0.183, -0.072], [1.867, 0.002, -0.190, -0.054],
  ];
  detail.push(tint(surface(tuftRows, 20, ([y, width, x, z], a) =>
    [x + width * Math.sin(a), y, z - .291 - width * 0.83 * Math.cos(a)]), 0xf5f6f0));
  return detail;
}

// Wrap the shoulder webbing against the plumage, including the side where the
// strap turns toward the back. Its wide axis always lies tangent to the body.
function strap(path, side, width, color) {
  const route = new THREE.SplineCurve(path.map(([angle, y]) => new THREE.Vector2(angle, y)));
  function onBody(t) {
    const { x: angle, y } = route.getPoint(t);
    const i = bodyProfile.findIndex(row => row[0] >= y);
    const a = bodyProfile[i - 1], b = bodyProfile[i];
    const f = (y - a[0]) / (b[0] - a[0]);
    const row = a.map((v, j) => THREE.MathUtils.lerp(v, b[j], f));
    return new THREE.Vector3(...bodyPoint(row, angle * side));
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
  const shell = pad([0, 0, 0], [.64, .56, .33], .093, 0x282a39);
  const parts = [
    shell,
    pad([0,.058,.147], [.54,.325,.14], .056, 0x373b4d),
    pad([0,-.139,.153], [.535,.155,.133], .045, 0x303546),
    pad([0,.012,.217], [.464,.017,.012], .005, 0x191e2b),
    pad([.177,-.008,.225], [.017,.054,.012], .005, 0xb2a17d, [0,0,-.18]),
  ];
  for (const piece of parts) {
    piece.rotateX(-.83);
    piece.translate(0,.910,.385);
  }
  for (const s of [-1, 1]) {
    parts.push(strap([[2.60,.854],[2.10,.915],[1.55,.913],[1.13,.813],
      [1.21,.678],[1.78,.555],[2.5,.602]], s, .038, 0x343749));
  }
  return parts;
}

function fieldBelt() {
  const levels = [[.438,.463,.62,.142], [.451,.493,.648,.145],
    [.467,.502,.655,.146], [.564,.528,.677,.151], [.579,.527,.675,.151], [.586,.506,.651,.151]];
  const parts = [tint(surface(levels, 40, bodyPoint), 0x254773)];
  for (const s of [-1, 1]) {
    parts.push(strap([[.62,.535],[.79,.718],[1.15,.871],[1.6,.93],
      [1.99,.872],[2.35,.714],[2.57,.54]], s, .043, 0x365b88));
  }
  for (const angle of [-1.04,-.50,.045,.59,1.13]) {
    const [x,,z] = bodyPoint([.52,.507,.665,.148],angle);
    const rot = [-.09,-angle,0];
    parts.push(pad([x,.495,z], [.178,.203,.096], .021, 0x294c79, rot));
    parts.push(pad([x+.035*Math.sin(angle),.548,z-.035*Math.cos(angle)],
      [.180,.076,.049], .012, 0x365986,rot));
    parts.push(oval([x+.061*Math.sin(angle),.525,z-.061*Math.cos(angle)],
      [.012,.012,.006], 0x233a55,rot,8));
  }
  return parts;
}

function wing(side, white) {
  // The down-axis runs from the shoulder to the tapered wingtip. A small outward camber
  // keeps the silhouette round in profile when the tip swings in towards a weapon.
  const rings = [[0,.012,0],[.045,.084,.02],[.13,.156,.053],[.24,.185,.067],
    [.36,.167,.071],[.49,.123,.061],[.59,.075,.047],[.661,.047,.026],[.695,.022,.011],[wingLength,.002,0]];
  const outer = white ? 0xe5eae5 : 0xf3be37;
  const upper = white ? 0xf4f5ef : 0xffcf48;
  const pieces = [tint(surface(rings, 24, ([d,r,offset],a) =>
    [side*offset + Math.sin(a)*r*.76, -d, -Math.cos(a)*r], true), upper)];
  // Three swept flight-feather tips follow the outer flank on a folded wing;
  // the same articulated surface opens and cradles the equipped item.
  for (const [i, span] of [.393,.457,.487].entries()) {
    const rows = [[0,.02],[.12,.56],[.28,.94],[.45,1],[.67,.86],[.84,.58],[.95,.31],[1,.009]];
    const vane = surface(rows, 14, ([t,r],a) => {
      const d = .152 + span*t;
      const back = (i-1)*.083*(1-.56*t) + .015*t;
      const next = rings.findIndex(row => row[0] > d);
      const lo = rings[next-1], hi = rings[next];
      const f = (d-lo[0])/(hi[0]-lo[0]);
      const radius = THREE.MathUtils.lerp(lo[1],hi[1],f);
      const camber = THREE.MathUtils.lerp(lo[2],hi[2],f);
      const z = back + .054*r*Math.sin(a);
      const ridge = camber + .76 * radius * Math.sqrt(Math.max(0,1-(z/radius)**2));
      return [side*(ridge - .008 + .024*r*Math.cos(a)), -d, z];
    }, side > 0);
    pieces.push(tint(vane, i===0 ? outer : upper));
  }
  return batch(pieces);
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
    return [x * scale * 1.24, h + Math.max(0, z) * 0.032, z * scale * 1.48 - 0.035];
  }, true);
  const toeColor = white ? 0xde8539 : 0xde7637;
  return batch([tint(web, toeColor),
    oval([0, 0.025, 0.001], [0.053, 0.145, 0.058], white ? 0xcb7936 : 0xc76c4c)]);
}

function buildResources(id) {
  const white = characterDefinition(id).plumage === 'white';
  const { torso, neck, head } = plumage(white);
  const headParts = [head, ...beak(white), ...(white ? whiteExpression() : [])];
  const headGeometry = batch(headParts);
  headGeometry.translate(...headJoint.map(x => -x));
  const positions = neck.attributes.position;
  const jointIndices = new Uint16Array(positions.count * 4);
  const weights = new Float32Array(positions.count * 4);
  for (let i = 0; i < positions.count; ++i) {
    const headWeight = THREE.MathUtils.smoothstep(positions.getY(i), .825, 1.202);
    jointIndices[i * 4 + 1] = 1;
    weights[i * 4] = 1 - headWeight;
    weights[i * 4 + 1] = headWeight;
  }
  neck.setAttribute('skinIndex', new THREE.BufferAttribute(jointIndices, 4));
  neck.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  const eyeGeometry = batch(eyes(white));
  eyeGeometry.translate(...headJoint.map(x => -x));
  const geometries = {
    body: batch([torso, ...tail(white), ...(white ? fieldBelt() : pack())]),
    neck, head: headGeometry, eyes: eyeGeometry, leftWing: wing(-1, white),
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

// The physics simulation updates transforms between renders with updateWorldMatrix.
// Keep the small throat skin in the same local space for both CPU picking and drawing.
class DuckThroat extends THREE.SkinnedMesh {
  updateWorldMatrix(parents, children) {
    super.updateWorldMatrix(parents, children);
    this.bindMatrixInverse.copy(this.matrixWorld).invert();
  }
}

export function createDuckModel(id, assets) {
  const character = characterDefinition(id);
  if (character.rig !== 'duck') throw new RangeError('Unknown duck model: ' + id);
  const shared = assets ? assets.get(id) : resourceFor(standaloneResources, id, 0);
  shared.count++;
  const root = new THREE.Group(), body = new THREE.Group(), headAnchor = new THREE.Bone();
  root.name = id;

  body.name = 'duck-body-pivot';
  headAnchor.name = 'duck-head';
  headAnchor.position.set(...headJoint);
  const eyeAnchor = new THREE.Group();
  eyeAnchor.name = 'duck-eye-line';
  eyeAnchor.position.set(0, (character.body.standingEye / character.modelScale) - headJoint[1], -.53 - headJoint[2]);
  headAnchor.add(eyeAnchor);
  root.add(body);
  const trunkBone = new THREE.Bone();
  body.add(trunkBone);
  trunkBone.add(headAnchor);
  trunkBone.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([trunkBone, headAnchor]);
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
  const throat = new DuckThroat(geo.neck, shared.satin);
  throat.name = 'flexible-throat';
  throat.castShadow = throat.receiveShadow = true;
  throat.userData.hitZone = 'head';
  throat.bind(skeleton, new THREE.Matrix4());
  if (!geo.neck.boundingSphere) geo.neck.computeBoundingSphere();
  throat.boundingSphere = geo.neck.boundingSphere.clone();
  throat.boundingSphere.radius += .12;
  body.add(throat);
  part(headAnchor, 'duck-face-and-bill', geo.head, 'head');
  root.scale.setScalar(character.modelScale);
  part(headAnchor, 'polished-button-eyes', geo.eyes, 'head', shared.gloss);
  const leftWing = part(body, 'left-wing', geo.leftWing, 'arm');
  const rightWing = part(body, 'right-wing', geo.rightWing, 'arm');
  const leftFoot = part(root, 'left-webbed-foot', geo.foot, 'leg');
  const rightFoot = part(root, 'right-webbed-foot', geo.foot, 'leg');
  leftWing.position.set(-.376, .774, -.068);
  rightWing.position.set(.376, .774, -.068);
  leftFoot.position.set(-.226, .16, .005);
  rightFoot.position.set(.226, .16, .005);
  leftFoot.rotation.y = 0.12;
  rightFoot.rotation.y = -0.12;
  const delta = new THREE.Vector3();
  function setWingTarget(side, target) {
    const wingMesh = side < 0 ? leftWing : rightWing;
    if (target) delta.subVectors(target, wingMesh.position);
    else delta.set(side * 0.026, -0.125, 0.705);
    const length = Math.max(0.001, delta.length());
    wingMesh.scale.y = length / wingLength;
    wingMesh.quaternion.setFromUnitVectors(down, delta.multiplyScalar(1 / length));
  }
  setWingTarget(-1, null);
  setWingTarget(1, null);
  let disposed = false;
  return { root, body, headAnchor, eyeAnchor, leftWing, rightWing, leftFoot, rightFoot, setWingTarget,
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      skeleton.dispose();
      releaseResources(shared);
      if (!assets && shared.count === 0) standaloneResources.delete(id);
    },
  };
}
