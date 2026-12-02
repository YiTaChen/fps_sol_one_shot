import * as THREE from 'three';
import { join, loft } from './SafariSculpt.js';

const tau = Math.PI * 2;
const smooth = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const ivory = 0xffffff;
const atlasWidth = 1536;
const atlasHeight = 1024;
const shellSides = 38;
const shellRings = 84;

// From croup to atlas joint. Each cross-section records centre height/depth,
// lateral half-width, and a dorsal radius in the sagittal plane. The section
// rotates smoothly from the deep ribcage into the forward-leaning neck.
const profile = [
  [0.01, 0.482, 0.016, 0.05, 0.0],
  [0.015, 0.444, 0.09, 0.141, 0.0],
  [0.018, 0.382, 0.14, 0.19, 0.0],
  [0.014, 0.282, 0.165, 0.199, 0.0],
  [0.006, 0.173, 0.164, 0.189, 0.0],
  [0.012, 0.065, 0.157, 0.18, 0.0],
  [0.002, -0.062, 0.174, 0.212, 0.0],
  [0.003, -0.19, 0.194, 0.242, 0.0],
  [0.019, -0.294, 0.199, 0.259, 0.012],
  [0.042, -0.382, 0.185, 0.262, 0.042],
  [0.082, -0.45, 0.164, 0.242, 0.099],
  [0.144, -0.5, 0.15, 0.178, 0.142],
  [0.216, -0.531, 0.132, 0.137, 0.154],
  [0.306, -0.57, 0.114, 0.102, 0.153],
  [0.403, -0.616, 0.099, 0.082, 0.139],
  [0.516, -0.672, 0.087, 0.062, 0.121],
  [0.631, -0.731, 0.077, 0.05, 0.105],
  [0.747, -0.784, 0.069, 0.041, 0.089],
  [0.853, -0.83, 0.062, 0.034, 0.077],
  [0.935, -0.862, 0.058, 0.028, 0.069],
  [1.0, -0.873, 0.058, 0.027, 0.064],
  [1.029, -0.87, 0.05, 0.021, 0.048],
  [1.042, -0.871, 0.012, 0.007, 0.012],
];

// The two neck bones spread pitch and turn along the continuous skin, so
// lowering the head does not open a seam where the neck enters the shoulder.
export const giraffeNeckBase = [0, 0.196, -0.525];
export const giraffeUpperNeck = [0, 0.615, -0.719];
export const giraffePoll = [0, 1.006, -0.936];

function neckWeights(geometry) {
  const positions = geometry.attributes.position;
  const indices = new Uint16Array(positions.count * 4);
  const weights = new Float32Array(positions.count * 4);
  const rings = shellRings,
    sides = shellSides,
    surfaceCount = (rings + 1) * (sides + 1);
  const centres = Array.from({ length: rings + 1 }, (_, j) => section(j / rings));
  const ridge = centres.map((row, j) => shellPoint(1.5 * Math.PI, j / rings, row));
  for (let i = 0; i < positions.count; i++) {
    let ring;
    if (i < surfaceCount) ring = Math.floor(i / (sides + 1));
    else if (i === surfaceCount || i === surfaceCount + 1) ring = i === surfaceCount ? 0 : rings;
    else {
      // A mane bristle moves with the adjacent dorsal skin.
      let best = Infinity;
      const y = positions.getY(i),
        z = positions.getZ(i);
      for (let j = 0; j <= rings; j++) {
        const d = (ridge[j][1] - y) ** 2 + (ridge[j][2] - z) ** 2;
        if (d < best) {
          best = d;
          ring = j;
        }
      }
    }
    // Influence an entire vertebral cross-section together. If the ventral
    // surface bent a station later than the crest, it would pinch on crouch.
    const [height, depth] = centres[ring];
    const base = smooth(height - 0.28 * (depth + 0.525), 0.004, 0.395);
    const upper = smooth(height - 0.15 * (depth + 0.719), 0.34, 0.83);
    indices[i * 4 + 1] = 1;
    indices[i * 4 + 2] = 2;
    weights[i * 4] = 1 - base;
    weights[i * 4 + 1] = base * (1 - upper);
    weights[i * 4 + 2] = base * upper;
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  return geometry;
}

const lengths = [0];
for (let i = 1; i < profile.length; i++) {
  lengths.push(lengths[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
}
const length = lengths.at(-1);
const curves = profile[0].map(
  (_, col) => new THREE.SplineCurve(profile.map((row, i) => new THREE.Vector2(lengths[i] / length, row[col]))),
);

function section(t) {
  // Profile stations lie closer together around the hip and throat. Interpolate
  // in their original station space, author texture coordinates by arc length.
  let j = 0;
  while (j + 1 < profile.length - 1 && lengths[j + 1] < t * length) j++;
  const f = Math.max(0, Math.min(1, (t * length - lengths[j]) / (lengths[j + 1] - lengths[j])));
  const u = (j + f) / (profile.length - 1);
  return curves.map((curve) => curve.getPoint(u).y);
}

function shellPoint(a, t, row) {
  const [y, z, width, dy, dz] = row;
  const ventral = Math.sin(a),
    side = Math.cos(a);
  const ribs = Math.exp(-((t - 0.31) ** 2) / 0.011);
  const shoulder = Math.exp(-((t - 0.412 + 0.017 * ventral) ** 2) / 0.0009);
  const thigh = Math.exp(-((t - 0.1 + 0.025 * ventral) ** 2) / 0.001);
  const dewlap = smooth(t, 0.4, 0.51) * (1 - smooth(t, 0.63, 0.83)) * Math.max(0, ventral) ** 3;
  const hollow = Math.exp(-((t - 0.216 + 0.016 * ventral) ** 2) / 0.0017);
  const w = width * (1 + (0.06 * ribs + 0.1 * shoulder + 0.065 * thigh - 0.055 * hollow) * side * side);
  return [w * side, y - dy * ventral - 0.018 * dewlap, z - dz * ventral - 0.017 * dewlap];
}

function skinShell() {
  const sides = shellSides,
    rings = shellRings,
    xyz = [],
    uv = [],
    index = [];
  for (let j = 0; j <= rings; j++) {
    const t = j / rings,
      row = section(t);
    for (let i = 0; i <= sides; i++) {
      const u = i / sides;
      xyz.push(...shellPoint(u * tau, t, row));
      uv.push((12 + u * 838) / atlasWidth, (10 + t * 1004) / atlasHeight);
      if (i < sides && j < rings) {
        const v = j * (sides + 1) + i;
        index.push(v, v + 1, v + sides + 1, v + 1, v + sides + 2, v + sides + 1);
      }
    }
  }
  for (const j of [0, rings]) {
    const o = xyz.length / 3,
      t = j / rings,
      [y, z] = section(t);
    xyz.push(0, y, z);
    uv.push(431 / atlasWidth, (10 + t * 1004) / atlasHeight);
    for (let i = 0; i < sides; i++) {
      const v = j * (sides + 1) + i;
      index.push(o, j === 0 ? v + 1 : v, j === 0 ? v : v + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(xyz.length).fill(1), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const n = g.attributes.normal,
    a = new THREE.Vector3(),
    b = new THREE.Vector3();
  for (let j = 0; j <= rings; j++) {
    const first = j * (sides + 1),
      last = first + sides;
    a.fromBufferAttribute(n, first).add(b.fromBufferAttribute(n, last)).normalize();
    n.setXYZ(first, a.x, a.y, a.z);
    n.setXYZ(last, a.x, a.y, a.z);
  }
  return g;
}

function mane() {
  const parts = [];
  const crest = (t) => {
    const point = shellPoint(1.5 * Math.PI, t, section(t));
    return new THREE.Vector3(...point);
  };
  const rows = [];
  for (let i = 0; i <= 36; i++) {
    const t = 0.347 + (0.641 * i) / 36,
      p = crest(t);
    const w = 0.019 * (0.28 + 0.72 * Math.sin((Math.PI * (i + 0.5)) / 37) ** 0.5);
    rows.push([0, p.y + 0.004, p.z + 0.005, w, w * 0.78]);
  }
  parts.push(loft(rows, 0x674632, { sides: 8, steps: 1 }));
  // Short, backwards-directed bristles with alternating tips break up the
  // dorsal edge. All strands are batched with the hide into a single draw.
  for (let i = 0; i < 108; i++) {
    const t = 0.348 + (0.629 * (i + 0.17 * Math.sin(i * 5.1))) / 108,
      p = crest(t);
    const normal = crest(t + 0.002)
      .sub(crest(t - 0.002))
      .normalize();
    const rise = new THREE.Vector3(0, -normal.z, normal.y);
    const height = (0.012 + 0.015 * Math.sin((Math.PI * (t - 0.32)) / 0.7)) * (1 + 0.16 * Math.sin(i * 6.91));
    const offset = 0.009 * Math.sin(2.4 * i),
      w = 0.008 + 0.003 * (0.5 + 0.5 * Math.sin(i));
    const mid = p
      .clone()
      .addScaledVector(rise, height * 0.43)
      .addScaledVector(normal, -0.005);
    const end = p.clone().addScaledVector(rise, height).addScaledVector(normal, -0.013);
    parts.push(
      loft(
        [
          [offset, p.y - 0.002, p.z - 0.003, w, 0.009],
          [offset, mid.y, mid.z, w * 0.82, 0.008],
          [offset + 0.003 * Math.sin(i), end.y, end.z, 0.001, 0.001],
        ],
        i % 3 === 0 ? 0x92633e : 0x674531,
        { sides: 5, steps: 1 },
      ),
    );
  }
  return join(parts);
}

export function giraffeTorso() {
  return neckWeights(join([skinShell(), mane()]));
}

export function giraffeTail() {
  const stem = loft(
    [
      [0, 0, 0, 0.033, 0.032],
      [0.007, -0.056, 0.054, 0.024, 0.025],
      [0.016, -0.166, 0.089, 0.017, 0.017],
      [0.027, -0.313, 0.102, 0.014, 0.014],
      [0.052, -0.449, 0.123, 0.012, 0.011],
      [0.072, -0.551, 0.153, 0.012, 0.012],
    ],
    0x9c7958,
    { sides: 14 },
  );
  const parts = [stem];
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4,
      x = Math.cos(a),
      z = Math.sin(a),
      gap = 0.007 * Math.sin(i * 4.2);
    parts.push(
      loft(
        [
          [0.067 + 0.006 * x, -0.49, 0.134 + 0.007 * z, 0.007, 0.008],
          [0.075 + 0.015 * x, -0.545, 0.149 + 0.015 * z, 0.012, 0.013],
          [0.084 + 0.022 * x, -0.604 + gap, 0.154 + 0.02 * z, 0.012, 0.014],
          [0.088 + 0.021 * x, -0.652 + gap, 0.152 + 0.017 * z, 0.007, 0.009],
          [0.084 + 0.018 * x, -0.69 + gap * 3, 0.14 + 0.019 * z, 0.001, 0.001],
        ],
        i % 4 === 0 ? 0x594530 : 0x3d352e,
        { sides: 6, steps: 1 },
      ),
    );
  }
  return join(parts);
}

export function giraffeLeg(front) {
  // Shoulder–elbow–carpus and hip–stifle–hock terminate in a long cannon
  // bone. The lower cannon is narrow, with separate fetlock and pastern.
  const upperLength = front ? 0.325 : 0.327,
    lowerLength = front ? 0.373 : 0.34,
    pasternLength = front ? 0.385 : 0.401;
  const k = upperLength,
    h = k + lowerLength,
    end = h + pasternLength;
  const rows = front
    ? [
        [-0.115, 0.04, 0.055, 0.007],
        [-0.071, 0.078, 0.094, 0.012],
        [0.016, 0.091, 0.11, 0.011],
        [0.111, 0.084, 0.097, 0.013],
        [0.206, 0.066, 0.074, 0.02],
        [k - 0.047, 0.048, 0.056, 0.023],
        [k, 0.051, 0.058, 0.019],
        [k + 0.067, 0.053, 0.06, 0.007],
        [k + 0.175, 0.041, 0.044, -0.002],
        [h - 0.074, 0.026, 0.031, -0.002],
        [h - 0.015, 0.029, 0.036, 0.003],
        [h + 0.012, 0.032, 0.038, 0.004],
      ]
    : [
        [-0.11, 0.045, 0.064, -0.003],
        [-0.065, 0.078, 0.09, 0.002],
        [0.011, 0.101, 0.122, 0.015],
        [0.088, 0.112, 0.129, 0.013],
        [0.164, 0.103, 0.114, 0.011],
        [0.233, 0.081, 0.09, 0.001],
        [k - 0.029, 0.057, 0.066, -0.009],
        [k + 0.015, 0.058, 0.066, -0.005],
        [k + 0.095, 0.06, 0.075, 0.014],
        [k + 0.187, 0.046, 0.068, 0.023],
        [h - 0.07, 0.031, 0.049, 0.019],
        [h - 0.025, 0.032, 0.047, 0.02],
        [h + 0.01, 0.032, 0.049, 0.023],
      ];
  rows.push(
    [h + 0.046, 0.026, 0.031, 0.011],
    [h + 0.098, 0.021, 0.025, 0.005],
    [end - 0.139, 0.019, 0.021, 0.001],
    [end - 0.075, 0.018, 0.022, 0.002],
    [end - 0.047, 0.025, 0.028, 0.006],
    [end - 0.025, 0.025, 0.028, 0.005],
    [end - 0.009, 0.022, 0.025, -0.003],
    [end + 0.018, 0.023, 0.029, -0.008],
  );
  const sides = 22,
    steps = 2;
  const skin = loft(
    rows.map(([d, w, r, z]) => [0, -d, z, w, r]),
    ivory,
    { sides, steps, tangent: [0, -1, 0] },
  );
  const pos = skin.attributes.position,
    uv = skin.attributes.uv,
    rings = (rows.length - 1) * steps;
  const left = front ? 872 : 1196,
    indices = new Uint16Array(pos.count * 4),
    weights = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const d = -pos.getY(i),
      a = smooth(d, k - 0.067, k + 0.069),
      b = smooth(d, h - 0.032, h + 0.034);
    indices[4 * i + 1] = 1;
    indices[4 * i + 2] = 2;
    weights[i * 4] = 1 - a;
    weights[i * 4 + 1] = a - b;
    weights[i * 4 + 2] = b;
    const j = Math.min(rings, Math.floor(i / (sides + 1))),
      u = (i % (sides + 1)) / sides;
    uv.setXY(i, (left + 144 * u) / atlasWidth, (10 + (1004 * j) / rings) / atlasHeight);
  }
  skin.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  skin.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  // The opposite side has different patches, fitted to its own shoulder.
  const opposite = skin.clone(),
    alt = opposite.attributes.uv;
  for (let i = 0; i < alt.count; i++) alt.setX(i, alt.getX(i) + 162 / atlasWidth);
  const claws = [];
  for (const side of [-1, 1]) {
    const claw = loft(
      [
        [side * 0.017, -0.051, -0.02, 0.017, 0.045],
        [side * 0.019, -0.046, -0.026, 0.0195, 0.057],
        [side * 0.019, -0.033, -0.022, 0.02, 0.054],
        [side * 0.017, -0.015, -0.012, 0.019, 0.042],
        [side * 0.013, 0.003, -0.001, 0.017, 0.036],
        [side * 0.01, 0.018, 0.006, 0.01, 0.024],
      ],
      0x76675a,
      { sides: 16, tangent: [0, 1, 0] },
    );
    const c = claw.attributes.color,
      q = claw.attributes.position,
      base = new THREE.Color(0x74685a),
      heel = new THREE.Color(0x443a33),
      buff = new THREE.Color(0xb09575),
      tone = new THREE.Color();
    for (let i = 0; i < c.count; i++) {
      const y = q.getY(i),
        z = q.getZ(i);
      tone
        .copy(base)
        .lerp(heel, 0.57 * smooth(z, -0.04, 0.04) + 0.22 * (1 - smooth(y, -0.051, -0.025)))
        .lerp(buff, 0.48 * smooth(y, -0.03, 0.02));
      c.setXYZ(i, tone.r, tone.g, tone.b);
    }
    claws.push(claw);
  }
  return { skin, opposite, foot: join(claws), upperLength, lowerLength, pasternLength };
}
