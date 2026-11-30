import * as THREE from 'three';
import { characterDefinition } from './Characters.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const standaloneResources = new Map();
const down = new THREE.Vector3(0, -1, 0);
const wingLength = 0.66;
const headJoint = [0, 1.037, -0.035];
const tau = Math.PI * 2;

// From soles to crown, with flatter sides through the cheek and a modest
// lower breast. The small shift of the crown toward the back reads in profile.
const torsoJoin = .91;
const faceJoin = 1.205;
const bodySections = [
  [.101, .007, .012, .035], [.112, .163, .143, .041], [.139, .286, .245, .039],
  [.192, .366, .320, .031], [.272, .424, .365, .024], [.374, .468, .401, .020],
  [.478, .503, .422, .016], [.596, .530, .442, .010], [.734, .548, .465, .003],
  [.835, .559, .473, -.001], [torsoJoin, .561, .476, -.004],
  [.986, .558, .477, -.011], [1.06, .552, .474, -.017], [1.13, .546, .470, -.025],
  [faceJoin, .544, .468, -.031], [1.28, .543, .466, -.035], [1.359, .540, .459, -.036],
  [1.444, .527, .443, -.031], [1.525, .502, .415, -.021], [1.605, .454, .371, -.006],
  [1.669, .392, .308, .008], [1.719, .312, .243, .020], [1.752, .216, .172, .029],
  [1.773, .114, .089, .031], [1.782, .003, .003, .031],
];

// Interpolate the hand-authored profile without introducing a ring line at
// the two skin boundaries. The authored endpoints are included verbatim.
const bodyProfile = bodySections.flatMap((section, index) => {
  const next = bodySections[index + 1];
  if (!next) return [section];
  const previous = bodySections[index - 1] ?? section;
  const after = bodySections[index + 2] ?? next;
  const middle = section.map((value, column) => {
    if (column === 0) return (value + next[column]) * .5;
    const left = (next[column] - previous[column]) / (next[0] - previous[0]);
    const right = (after[column] - value) / (after[0] - section[0]);
    return (value + next[column]) * .5 + (left - right) * (next[0] - section[0]) * .125;
  });
  return [section, middle];
});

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
  const turn = Math.cos(angle);
  const flank = Math.sin(angle);
  const x = Math.sign(flank) * Math.abs(flank) ** .91 * rx;
  const front = Math.sign(turn) * Math.abs(turn) ** .86;
  return [x, y, z - rz * front];
}

function profileAt(y) {
  const index = bodyProfile.findIndex(row => row[0] >= y);
  const low = bodyProfile[index - 1], high = bodyProfile[index];
  const progress = (y - low[0]) / (high[0] - low[0]);
  return low.map((value, column) => THREE.MathUtils.lerp(value, high[column], progress));
}

function plumage(white) {
  const vanilla = white ? 0xf4f1e9 : 0xf3bb35;
  const underside = new THREE.Color(white ? 0xdce8e9 : 0xe89a20);
  const cheek = new THREE.Color(white ? 0xfff5e4 : 0xffd54e);
  const rows = bodyProfile;
  const sides = 40;
  const skin = tint(surface(rows, sides, bodyPoint), vanilla, (c, x, y, z) => {
    const belly = 1 - THREE.MathUtils.smoothstep(y, .19, .75);
    const front = THREE.MathUtils.smoothstep(-z, .13, .46);
    const face = THREE.MathUtils.smoothstep(y, .91, 1.47);
    c.lerp(underside, .59 * belly + .12 * Math.max(0, z));
    c.lerp(cheek, .31 * front * face);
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
  const seam = rows.findIndex(([y]) => y === torsoJoin);
  const top = rows.findIndex(([y]) => y === faceJoin);
  const torso = section(0, seam), neck = section(seam, top), head = section(top, rows.length - 1);
  skin.dispose();
  return { torso, neck, head };
}

// A small curled feather peeks below the field kit. The body stays upright.
function tail(white) {
  return [-1, 1].map(side => {
    const rings = [[0, .02], [.17, .84], [.36, 1], [.57, .85], [.75, .65], [.91, .41], [1, .003]];
    return tint(surface(rings, 14, ([t, r], a) =>
      [side * (.07 + .021 * t) + Math.cos(a) * r * .114,
        (white ? .286 + .13 * t : .425 + .146 * t) + Math.sin(a) * r * .074,
        .28 + (white ? .245 : .27) * t], true),
    white ? 0xecefe8 : 0xf3b83b);
  });
}

// Sections cut across the entire bill. The upper ridge, lip crease and lower lobe
// are one continuous surface, so the mouth stays closed at every viewing angle.
function beak(white) {
  const width = white ? .357 : .268;
  const upper = new THREE.Color(white ? 0xf19135 : 0xe57a4f);
  const lower = new THREE.Color(white ? 0xd5752f : 0xc85d3b);
  const mouth = new THREE.Color(white ? 0xa34b24 : 0xa24536);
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
    const span = (white ? .277 : .236) * round ** (white ? .70 : .95);
    const depth = (white ? .161 : .114) * round ** 1.29;
    // The middle of the lip dips slightly in front, with narrow, upturned corners.
    const smile = (white ? .065 : .068) * u * u * round;
    const flare = .88 + .12 * Math.sin(Math.PI * Math.max(0, extension));
    return [u * width * flare, (white ? 1.089 : 1.115) + smile + height * depth + .008 * extension ** 2,
      -.496 + (white ? .043 : .068) * u * u - extension * span];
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
  if (!white) return parts;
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
  for (const side of [-1, 1]) {
    const yaw = -side * .57;
    const x = side * (white ? .297 : .309);
    const y = white ? 1.34 : 1.32;
    const z = white ? -.444 : -.443;
    const lens = white ? [.083, .078, .029] : [.077, .086, .027];
    parts.push(oval([x, y, z], lens, 0x100e15, [0, yaw, 0], 20));
    if (!white) {
      parts.push(oval([x + side * .009 - .010, y + .023, z - .022],
        [.009, .009, .005], 0xffedd6, [0, yaw, 0], 12));
    }
  }
  return parts;
}

function whiteLids() {
  return [-1, 1].map(side => oval([side * .297, 1.407, -.426], [.126, .057, .070],
    0xf8f6eb, [.04, -side * .55, side * .13], 20));
}

function whiteForelock() {
  const parts = [];
  // Two little swept crown feathers follow the same curl, with the longer one
  // ending above the right brow. The smaller one falls into the crown.
  for (const [offset, scale] of [[.064, .73], [0, 1]]) {
    const rows = [[0, .01], [.15, .75], [.32, 1], [.55, .92], [.75, .65],
      [.89, .42], [.97, .22], [1, .013]];
    const curl = surface(rows, 16, ([length, radius], angle) => [
      .119 + offset + .195 * length - .04 * length * length + Math.sin(angle) * radius * .075 * scale,
      1.707 + .158 * scale * length,
      -.112 + .075 * length - Math.cos(angle) * radius * .1 * scale,
    ]);
    parts.push(tint(curl, 0xf7f4eb));
  }
  return parts;
}

// Wrap the shoulder webbing against the plumage, including the side where the
// strap turns toward the back. Its wide axis always lies tangent to the body.
function strap(path, side, width, color) {
  const route = new THREE.SplineCurve(path.map(([angle, y]) => new THREE.Vector2(angle, y)));
  function onBody(t) {
    const { x: angle, y } = route.getPoint(t);
    return new THREE.Vector3(...bodyPoint(profileAt(y), angle * side));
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
    pad([0, 0, 0], [.692, .805, .29], .115, 0x272d39),
    pad([0, .117, .142], [.581, .458, .15], .074, 0x343d4c),
    pad([0, -.217, .149], [.560, .177, .13], .051, 0x313644),
    pad([0, -.077, .216], [.493, .016, .016], .006, 0x191e2a),
    pad([.174, -.102, .225], [.015, .061, .013], .005, 0xc8a97a, [0, 0,-.19]),
    pad([-.150, .146, .222], [.081, .043, .012], .007, 0x87917d),
    pad([-.04, .404, .034], [.21, .064, .104], .027, 0x292c37),
  ];
  for (const piece of parts) {
    piece.rotateX(-.08);
    piece.translate(0, .933, .448);
  }
  for (const side of [-1, 1]) {
    parts.push(strap([[2.64,1.212],[2.1,1.148],[1.58,1.095],[1.17,1.006],
      [1.1,.817],[1.52,.646],[2.56,.661]], side, .043, 0x3e4149));
  }
  return parts;
}

function fieldBelt() {
  const color = 0x284e79;
  const y = .484;
  const levels = [[.410,.003], [.424,.020], [.448,.036], [.535,.039], [.562,.019], [.574,.003]]
    .map(([height, outset]) => {
      const [, width, depth, center] = profileAt(height);
      return [height, width + outset, depth + outset, center];
    });
  const parts = [tint(surface(levels, 40, bodyPoint), color)];
  for (const s of [-1, 1]) {
    parts.push(strap([[.64,.50],[.89,.691],[1.11,.898],[1.5,1.082],
      [1.87,1.105],[2.31,.941],[2.58,.536]], s, .039, 0x436c90));
  }
  for (const [index, angle] of [-1.11, -.60, -.06, .48, 1.01].entries()) {
    const outward = [Math.sin(angle), 0, -Math.cos(angle)];
    const [x,,z] = bodyPoint(profileAt(y), angle);
    const rotation = [-.075, -angle, 0];
    parts.push(pad([x + .054 * outward[0], y, z + .054 * outward[2]],
      [index === 2 ? .208 : .157, .230, .107], .026, color, rotation));
    parts.push(pad([x + .092 * outward[0], y + .064, z + .092 * outward[2]],
      [index === 2 ? .199 : .15, .077, .046], .018, 0x3c6588, rotation));
    parts.push(oval([x + .118 * outward[0], y + .039, z + .118 * outward[2]],
      [.012, .010, .006], 0x263f59, rotation, 8));
  }
  return parts;
}

function wing(side, white) {
  const profile = [
    [0,.008,0], [.037,.099,.011], [.110,.169,.039], [.211,.192,.055],
    [.320,.177,.060], [.423,.144,.052], [.505,.110,.039], [.567,.081,.027],
    [.615,.057,.016], [.644,.029,.006], [wingLength,.002,0],
  ];
  const rings = profile.flatMap((row, index) => {
    const next = profile[index + 1];
    return next ? [row, row.map((v, column) => (v + next[column]) * .5)] : [row];
  });
  const highlight = new THREE.Color(white ? 0xe0eaec : 0xe7a92f);
  const geometry = surface(rings, 32, ([distance, radius, offset], angle) => {
    const front = -Math.cos(angle);
    // Round coverts shape the trailing edge of the wing without adding a seam.
    const coverts = Math.sin(25 * distance) * .036 * Math.sin(Math.PI * distance / wingLength);
    const span = radius * (1 + front * .17) + coverts * Math.max(0, front) ** 2;
    return [side * offset + Math.sin(angle) * radius * .68, -distance, front * span];
  }, true);
  return tint(geometry, white ? 0xf6f3eb : 0xf5bf3c, (color, x, y, z) => {
    color.lerp(highlight, .48 * THREE.MathUtils.smoothstep(-y, .19, .66) + .20 * THREE.MathUtils.smoothstep(z, -.02, .12));
  });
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
    return [x * scale * 1.24, (h + Math.max(0, z) * .032) * .75, z * scale * 1.42 - .055];
  }, true);
  const toeColor = white ? 0xdb8338 : 0xd76839;
  return batch([tint(web, toeColor),
    oval([0, .006, -.020], [.069, .113, .075], white ? 0xc97333 : 0xc76b43)]);
}

function buildResources(id) {
  const white = characterDefinition(id).plumage === 'white';
  const { torso, neck, head } = plumage(white);
  const headGeometry = batch([head, ...(white ? whiteForelock() : [])]);
  const billGeometry = batch([...beak(white), ...(white ? whiteLids() : [])]);
  const eyeGeometry = batch(eyes(white));
  for (const geometry of [headGeometry, billGeometry, eyeGeometry]) {
    geometry.translate(-headJoint[0], -headJoint[1], -headJoint[2]);
  }
  const positions = neck.attributes.position;
  const jointIndices = new Uint16Array(positions.count * 4);
  const weights = new Float32Array(positions.count * 4);
  for (let i = 0; i < positions.count; ++i) {
    const headWeight = THREE.MathUtils.smoothstep(positions.getY(i), torsoJoin, faceJoin);
    jointIndices[i * 4 + 1] = 1;
    weights[i * 4] = 1 - headWeight;
    weights[i * 4 + 1] = headWeight;
  }
  neck.setAttribute('skinIndex', new THREE.BufferAttribute(jointIndices, 4));
  neck.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  const geometries = {
    body: batch([torso, ...tail(white), ...(white ? fieldBelt() : pack())]),
    neck, head: headGeometry, bill: billGeometry, eyes: eyeGeometry, leftWing: wing(-1, white),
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
  eyeAnchor.position.set(0, (character.body.standingEye / character.modelScale) - headJoint[1], -.469 - headJoint[2]);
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
  part(headAnchor, 'duck-crown', geo.head, 'head');
  root.scale.setScalar(character.modelScale);
  const facialDetails = [
    part(headAnchor, 'bill-and-lids', geo.bill, 'head'),
    part(headAnchor, 'polished-button-eyes', geo.eyes, 'head', shared.gloss),
  ];
  // Small contact silhouettes alias at map resolution in the district. The
  // head shell casts the silhouette while the features receive world shadows.
  for (const detail of facialDetails) {
    detail.castShadow = false;
    detail.userData.smallShadowCaster = false;
  }
  const leftWing = part(body, 'left-wing', geo.leftWing, 'arm');
  const rightWing = part(body, 'right-wing', geo.rightWing, 'arm');
  const leftFoot = part(root, 'left-webbed-foot', geo.foot, 'leg');
  const rightFoot = part(root, 'right-webbed-foot', geo.foot, 'leg');
  leftWing.position.set(-.47, 1.045, -.082);
  rightWing.position.set(.47, 1.045, -.082);
  leftFoot.position.set(-.224, .120, -.013);
  rightFoot.position.set(.224, .120, -.013);
  leftFoot.rotation.y = 0.12;
  rightFoot.rotation.y = -0.12;
  const delta = new THREE.Vector3();
  function setWingTarget(side, target) {
    const wingMesh = side < 0 ? leftWing : rightWing;
    if (target) delta.subVectors(target, wingMesh.position);
    else delta.set(side * .145, -.562, .300);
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
