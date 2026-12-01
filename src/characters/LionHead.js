import * as THREE from 'three';
import { egg, join } from './SafariSculpt.js';
import { lionSurface } from './LionCoat.js';

const tau = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
const smooth = THREE.MathUtils.smoothstep;
const tawny = new THREE.Color(0xba976c);
const ochre = new THREE.Color(0xaa8253);
const soot = new THREE.Color(0x615040);
const cream = new THREE.Color(0xddccb0);
const seed = (n) => {
  const k = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return k - Math.floor(k);
};
const bell = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2));

// Indexed surfaces permit the muzzle, lids and follicles to follow the actual
// skull rather than float on the faces of overlapping spheres.
function patch(columns, rows, sample, reverse = false) {
  const positions = [],
    colors = [],
    uvs = [],
    faces = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const u = i / columns,
        v = j / rows;
      const [x, y, z, color] = sample(u, v);
      positions.push(x, y, z);
      colors.push(color.r, color.g, color.b);
      uvs.push(u, v);
      if (i === columns || j === rows) continue;
      const a = j * (columns + 1) + i,
        b = a + 1,
        c = a + columns + 1,
        d = c + 1;
      if (reverse) faces.push(a, b, c, b, d, c);
      else faces.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(faces);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Each horizontal section records half-width, depth at the side of the cheek,
// forward depth and depth behind it. The face vertices retain a long planar
// nasal bridge, a hollow below the eyes and prominent zygomatic arches.
const sections = [
  [-0.151, 0.018, -0.185, 0.019, 0.008],
  [-0.14, 0.068, -0.17, 0.06, 0.029],
  [-0.11, 0.102, -0.144, 0.096, 0.058],
  [-0.076, 0.126, -0.114, 0.111, 0.084],
  [-0.038, 0.137, -0.087, 0.104, 0.099],
  [0, 0.157, -0.07, 0.104, 0.117],
  [0.04, 0.162, -0.054, 0.112, 0.127],
  [0.081, 0.159, -0.04, 0.121, 0.13],
  [0.115, 0.147, -0.034, 0.121, 0.122],
  [0.153, 0.127, -0.02, 0.108, 0.101],
  [0.183, 0.092, -0.003, 0.087, 0.081],
  [0.203, 0.035, 0.005, 0.038, 0.034],
  [0.207, 0.002, 0.007, 0.002, 0.002],
];
function section(y) {
  let i = 1;
  while (i < sections.length - 1 && sections[i][0] < y) i++;
  const a = sections[i - 1],
    b = sections[i];
  const t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  return [mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t), mix(a[4], b[4], t)];
}
function faceZ(x, y, row = section(y)) {
  const [w, side, depth] = row,
    a = Math.abs(x);
  const plane = Math.max(0, 1 - (x / w) ** 2) ** 0.45;
  const bridge = 0.108 * bell(a, y, 0, -0.037, 0.065, 0.113) * smooth(y, -0.081, -0.037);
  const pads = 0.068 * Math.exp(-(Math.abs((a - 0.054) / 0.058) ** 3.3 + Math.abs((y + 0.077) / 0.043) ** 3.0));
  const chin = 0.031 * bell(a, y, 0, -0.123, 0.089, 0.028) + 0.023 * bell(a, y, 0, -0.077, 0.029, 0.03);
  const brow = 0.03 * bell(a, y, 0.076, 0.087, 0.058, 0.024);
  const orbit = 0.02 * bell(a, y, 0.084, 0.06, 0.036, 0.021);
  const cheek = 0.025 * bell(a, y, 0.124, 0.004, 0.039, 0.049);
  const face = side - plane * (depth + bridge + pads + chin + brow + cheek - orbit);
  // The nasal cartilage spans the whisker pads. Across this short band the
  // nose is blunt in profile: its outer wings nearly share the central plane.
  const muzzleWeight =
    (1 - smooth(a, 0.051, 0.113)) * smooth(y, -0.104, -0.075) * (1 - smooth(y, -0.02, 0.026));
  const nasalPlane =
    -0.306 + 0.4 * Math.max(y + 0.045, 0) + 0.25 * Math.max(-0.054 - y, 0) + 0.008 * (a / 0.06) ** 2;
  return mix(face, nasalPlane, muzzleWeight);
}
function facialTone(x, y) {
  const a = Math.abs(x),
    c = tawny.clone();
  c.lerp(ochre, 0.37 + 0.24 * bell(a, y, 0.098, 0.109, 0.095, 0.09));
  c.lerp(soot, 0.4 * bell(a, y, 0.093, 0.043, 0.033, 0.036));
  c.lerp(soot, 0.65 * bell(a, y, 0.06 + 0.18 * y, 0.008, 0.015, 0.062));
  c.lerp(soot, 0.23 * bell(a, y, 0.096, -0.018, 0.034, 0.048));
  c.lerp(ochre, 0.6 * bell(a, y, 0.01, -0.014, 0.054, 0.07));
  const lip = Math.exp(-(Math.abs((a - 0.046) / 0.07) ** 3.4 + Math.abs((y + 0.074) / 0.045) ** 4.0));
  c.lerp(new THREE.Color(0xcdbea6), lip * 0.97);
  c.lerp(new THREE.Color(0xcbbba4), 0.92 * bell(a, y, 0.009, -0.122, 0.081, 0.032));
  c.lerp(soot, 0.36 * bell(a, y, 0.112, -0.101, 0.014, 0.022));
  c.lerp(cream, 0.53 * bell(a, y, 0.087, 0.047, 0.042, 0.012));
  c.lerp(cream, 0.28 * bell(a, y, 0.045, 0.09, 0.016, 0.049));
  c.lerp(soot, 0.23 * bell(a, y, 0.001, 0.13, 0.01, 0.065));
  c.multiplyScalar(1 + 0.024 * Math.cos(64 * x + 23 * y) + 0.023 * Math.sin(204 * x + 75 * y));
  return c;
}
function skull(distant) {
  return patch(distant ? 40 : 64, distant ? 22 : 38, (u, v) => {
    const y = mix(sections[0][0], sections.at(-1)[0], v);
    const row = section(y),
      a = u * tau,
      x = Math.sin(a) * row[0],
      front = Math.cos(a);
    const z = front >= 0 ? faceZ(x, y, row) : row[1] - front * row[3];
    return [x, y, z, new THREE.Color(0xffffff)];
  });
}

function line(points, radius, color, sides = 5) {
  // Elliptic cross sections face outward along each whisker or lip contour.
  const p = points.map((v) => new THREE.Vector3(...v));
  const curve = new THREE.CatmullRomCurve3(p);
  const frames = curve.computeFrenetFrames(7, false);
  const c = new THREE.Color(color);
  return lionSurface(
    patch(
      sides,
      7,
      (u, v) => {
        const k = Math.round(v * 7),
          a = u * tau,
          width = radius * (0.035 + 0.965 * Math.sin(Math.PI * (0.07 + 0.93 * v)) ** 0.52) * (1 - 0.6 * v);
        const point = curve
          .getPointAt(v)
          .addScaledVector(frames.normals[k], width * Math.cos(a))
          .addScaledVector(frames.binormals[k], width * Math.sin(a));
        return [point.x, point.y, point.z, c];
      },
      true,
    ),
    'plain',
  );
}

function noseShape(u, v) {
  // The lateral alae are broad and the midline falls into the philtrum.
  const width = mix(0.009, 0.059, Math.sin(v * Math.PI * 0.58));
  const x = u * width,
    y = -0.077 + 0.052 * v + (0.003 + 0.005 * v) * Math.abs(u) ** 1.5 - 0.003 * u * u * v;
  const z = faceZ(x, y) - 0.0045 - 0.01 * Math.sin(Math.PI * v) * (1 - 0.23 * u * u);
  return [x, y, z];
}
function nose(distant) {
  const front = lionSurface(
    patch(distant ? 16 : 30, distant ? 7 : 13, (u, v) => {
      const [x, y, z] = noseShape(2 * u - 1, v);
      const tone = new THREE.Color(0x493b35).lerp(
        new THREE.Color(0x211e1c),
        0.62 * Math.abs(2 * u - 1) + 0.3 * (1 - v),
      );
      tone.multiplyScalar(1 + 0.13 * Math.sin(620 * x) * Math.cos(530 * y));
      return [x, y, z, tone];
    }),
    'skin',
    { flow: [1, 0, 0] },
  );
  const wall = patch(
    distant ? 20 : 36,
    distant ? 1 : 2,
    (u, v) => {
      const perimeter = u * 4;
      const [a, b] =
        perimeter < 1
          ? [1 - 2 * perimeter, 1]
          : perimeter < 2
            ? [-1, 2 - perimeter]
            : perimeter < 3
              ? [2 * (perimeter - 2) - 1, 0]
              : [1, perimeter - 3];
      const [x, y, z] = noseShape(a, b);
      return [x * (1 - 0.14 * v), y + 0.003 * v, mix(z, faceZ(x, y) + 0.012, v), new THREE.Color(0x463b35)];
    },
    true,
  );
  return join([front, lionSurface(wall, 'skin')]);
}

function eye(parts, side, distant) {
  const cx = 0.078,
    cy = 0.064,
    rx = 0.03,
    dark = new THREE.Color(0x28231d);
  // Both lids taper at the lacrimal and temporal corners. The iris is clipped
  // by the upper lid instead of sitting as a round button on the face.
  function aperture(u, v, margin) {
    const x = cx + u * (rx + margin);
    const edge = Math.sqrt(Math.max(0, 1 - u * u));
    const half = (v > 0 ? 0.011 : 0.0102) + margin * 0.6;
    const y = cy + 0.009 * u + half * edge * v;
    const z = faceZ(x, y) - 0.0035 - 0.005 * (1 - u * u) * (1 - v * v);
    return [side * x, y, z];
  }
  parts.push(
    lionSurface(
      patch(
        distant ? 10 : 16,
        distant ? 3 : 5,
        (u, v) => {
          const [x, y, z] = aperture(2 * u - 1, 2 * v - 1, 0.0035);
          return [x, y, z, dark];
        },
        side < 0,
      ),
      'eye',
    ),
  );
  parts.push(
    lionSurface(
      patch(
        distant ? 16 : 26,
        distant ? 6 : 12,
        (u, v) => {
          const [x, y, z] = aperture(2 * u - 1, 2 * v - 1, 0);
          const dx = Math.abs(x) - cx,
            dy = y - cy - 0.003;
          const radius = Math.hypot(dx, dy);
          const angle = Math.atan2(dy, dx);
          const c = new THREE.Color(0x685336);
          if (radius < 0.0185) {
            const filament =
              0.48 + 0.2 * Math.sin(angle * 22 + 165 * radius) + 0.13 * Math.sin(angle * 39 - 190 * radius);
            c.setHex(0x785b36).lerp(new THREE.Color(0xaa874c), filament);
            c.multiplyScalar(1 - 0.32 * smooth(v, 0.52, 0.95));
            c.lerp(dark, 0.84 * smooth(radius, 0.015, 0.0185));
            c.lerp(new THREE.Color(0x151917), 1 - smooth(radius, 0.0089, 0.0105));
          }
          return [x, y, z - 0.002, c];
        },
        side < 0,
      ),
      'eye',
    ),
  );
  const glint = aperture(-0.14, 0.38, 0);
  parts.push(
    lionSurface(
      egg([glint[0], glint[1], glint[2] - 0.003], [0.0026, 0.0017, 0.0014], 0xe0ceb3, [0, 0, 0], 8),
      'eye',
    ),
  );
  for (const top of [false, true]) {
    const width = top ? 0.014 : 0.008;
    parts.push(
      lionSurface(
        patch(
          distant ? 12 : 20,
          distant ? 2 : 4,
          (u, v) => {
            const t = 2 * u - 1,
              [x, y, z] = aperture(t, top ? 1 : -1, 0.0035);
            const lift = Math.sin(u * Math.PI) ** 0.6;
            const yy = y + (top ? 1 : -1) * width * lift * v;
            const tint = dark.clone().lerp(top ? ochre : cream, smooth(v, 0.06, 0.76));
            return [
              x,
              yy,
              mix(z - 0.002, faceZ(x, yy) - 0.0004, v) - 0.0055 * lift * Math.sin(v * Math.PI),
              tint,
            ];
          },
          side < 0 !== !top,
        ),
        'face',
        { flow: [side * 0.9, 0.25, 0.3] },
      ),
    );
  }
}

// Mane narrows at the throat and continues rearward over the shoulders.
// Both the envelope and the individual overlapping locks use the same field.
function manePoint(a, t) {
  const ca = Math.cos(a),
    sa = Math.sin(a);
  const puff = Math.sin(Math.PI * (0.055 + 0.88 * t)) ** 0.52;
  const width = (0.139 + 0.143 * puff) * (1 - 0.16 * Math.max(0, -sa) ** 2);
  const top = 0.125 + 0.116 * puff;
  const bottom = 0.13 + 0.164 * puff;
  const uneven =
    1 + 0.023 * Math.cos(7 * a + 3 * t) + 0.016 * Math.sin(11 * a - 4 * t) + 0.012 * Math.cos(17 * a + 5 * t);
  const x = ca * width * uneven;
  // The bib falls between the forelimbs; the nape flows along the withers.
  const bib = Math.max(0, -sa) ** 3 * (0.036 + 0.046 * (1 - t)) * (1 + 0.13 * Math.sin(9 * a + 0.8));
  const nape = smooth(t, 0.38, 1);
  const y = -0.006 + sa * (sa > 0 ? top : bottom) * uneven - 0.039 * puff * (1 - t) - bib - 0.047 * nape;
  const z =
    -0.116 +
    0.355 * t -
    0.028 * Math.max(0, -sa) -
    0.043 * (1 - puff) * Math.max(0, sa) +
    nape * (0.04 + 0.093 * Math.max(0, sa));
  return [x, y, z];
}
function maneTone(a, t, variation) {
  const sa = Math.sin(a);
  const light = clamp(0.46 + 0.22 * sa - 0.31 * t + variation + 0.09 * Math.cos(4 * a + 3 * t), 0, 1);
  return new THREE.Color(0x44352d).lerp(new THREE.Color(0xa88457), light);
}
function frontMane(a, v) {
  const [x, y, z] = manePoint(a, 0.14);
  return [
    mix(Math.cos(a) * 0.075, x, v),
    mix(-0.011 + Math.sin(a) * 0.091, y, v),
    mix(-0.066 - 0.01 * Math.sin(a), z, v) - 0.025 * Math.sin(Math.PI * v),
  ];
}

function mantle(distant) {
  const outer = lionSurface(
    patch(
      distant ? 32 : 60,
      distant ? 7 : 14,
      (u, t) => {
        const a = u * tau,
          v = 0.14 + 0.86 * t;
        return [...manePoint(a, v), maneTone(a, v, 0.03 * Math.sin(41 * a))];
      },
      true,
    ),
    'mane',
    { flow: [0, -0.6, 1] },
  );
  const front = lionSurface(
    patch(
      distant ? 32 : 60,
      distant ? 5 : 9,
      (u, t) => {
        const a = u * tau;
        const c = maneTone(a, 0.14, 0.05 * t + 0.04 * Math.sin(32 * a + 4 * t));
        c.multiplyScalar(0.71 + 0.29 * smooth(Math.sin(a), -0.9, 0.28));
        return [...frontMane(a, t), c];
      },
      true,
    ),
    'mane',
    { flow: [0, -1, 0.2] },
  );
  const caps = [0, 1].map((back) =>
    lionSurface(
      patch(
        distant ? 16 : 24,
        distant ? 1 : 2,
        (u, t) => {
          const a = u * tau,
            [x, y, z] = back ? manePoint(a, 1) : frontMane(a, 0);
          return [x * t, y * t, z + (back ? 0.035 : -0.025) * (1 - t), maneTone(a, back * 0.8, 0.02)];
        },
        !back,
      ),
      'mane',
      { flow: [0, -1, 0.2] },
    ),
  );
  return join([outer, front, ...caps]);
}

// Opaque underfur gives the mantle mass. Textured, individually curved guard
// hair layers change direction from the forelock to the whisker ruff, then
// cascade toward the sternum and across the animal's shoulders.
function fringe(distant) {
  const cards = [];
  const bands = distant ? [22, 25, 32, 28, 22, 18] : [50, 56, 61, 59, 51, 38];
  for (let band = 0; band < 6; band++) {
    const frontal = band < 2,
      count = bands[band];
    for (let i = 0; i < count; i++) {
      const n = band * 73 + i + 3,
        a0 = ((i + 0.31 * band + 0.71 * seed(n)) / count) * tau;
      const c = Math.cos(a0),
        sn = Math.sin(a0);
      const start = frontal
        ? 0.3 + 0.21 * band + 0.15 * seed(n + 5)
        : 0.13 + 0.167 * (band - 2) + 0.128 * seed(n + 5);
      const span = frontal ? 0.42 + 0.23 * seed(n + 8) : 0.17 + 0.18 * seed(n + 8);
      const width = (tau / count) * (0.85 + 0.72 * seed(n + 1));
      const curl = (c > 0 ? -1 : 1) * (0.07 + 0.18 * seed(n + 4)) * Math.abs(c);
      const outward = 0.012 + 0.022 * seed(n + 7),
        tint = (seed(n + 13) - 0.5) * 0.1;
      const directions = [];
      const card = patch(
        distant ? 2 : 3,
        distant ? 3 : 4,
        (u, t) => {
          const across = u * 2 - 1;
          const a = a0 + width * across * (1 - 0.23 * t * t) + curl * t * t + 0.012 * Math.sin(8 * t + n);
          const travel = start + t * span + 0.018 * across * Math.sin(n + 3 * t);
          const stem = frontal ? frontMane(a, Math.min(1, travel)) : manePoint(a, Math.min(1, travel));
          // Add swept length beyond the downy surface. A shallow crosswise bow
          // breaks up glassy coplanar highlights without ballooning each lock.
          const rise =
            -0.015 * (1 - smooth(t, 0, 0.52)) + 0.004 * Math.cos(across * Math.PI * 0.65) + t * t * outward;
          // Lighting follows the whole mantle rather than revealing each flat
          // rectangular root as a separate strip of card.
          const radial = frontal ? 0.21 : 1;
          const norm = new THREE.Vector3(
            radial * Math.cos(a),
            radial * Math.sin(a) * 0.88,
            frontal ? -1 : 1.7 * (travel - 0.51),
          ).normalize();
          directions.push(norm.x, norm.y, norm.z);
          stem[0] += Math.cos(a) * rise;
          stem[1] += Math.sin(a) * rise - (0.047 + 0.041 * seed(n + 9)) * t * t * (0.42 + 0.58 * Math.abs(c));
          stem[2] += frontal
            ? 0.019 * (1 - smooth(t, 0, 0.45)) - 0.012 * smooth(t, 0.16, 0.72) + 0.004 * across * across
            : 0.05 * t * t - 0.005 * across * across;
          const light = maneTone(a, frontal ? 0.12 : travel, tint + 0.13 * t);
          if (sn < -0.72 && frontal) light.multiplyScalar(0.87);
          return [...stem, light];
        },
        true,
      );
      card.setAttribute('normal', new THREE.Float32BufferAttribute(directions, 3));
      cards.push(card);
    }
  }
  return join(cards);
}

function pinna(side, a, r) {
  const c = Math.cos(a),
    h = Math.sin(a);
  // Lower half and inner edge recede into the temporal ruff. Turning the
  // convex back outward exposes the dark fur of the lateral ear in profile.
  const x = side * (0.169 + r * (0.047 * c + 0.013 * h));
  const y = 0.158 + 0.052 * r * h;
  const z = -0.083 + r * 0.043 * c - 0.014 * Math.sin((Math.PI * r) / 2) ** 3 + 0.023 * r * (1 - h);
  return [x, y, z];
}
function ear(side, distant) {
  const fur = new THREE.Color(0x93816a),
    rim = new THREE.Color(0xab916e);
  const shell = patch(
    distant ? 16 : 24,
    distant ? 4 : 8,
    (u, v) => {
      const a = u * tau,
        [x, y, z] = pinna(side, a, v);
      const shadow = 0.7 * bell(Math.cos(a) * v, Math.sin(a) * v, 0, 0.12, 0.77, 0.59);
      const c = fur
        .clone()
        .lerp(new THREE.Color(0x594d40), shadow)
        .lerp(rim, smooth(v, 0.73, 1));
      return [x, y, z, c];
    },
    side > 0,
  );
  const back = patch(
    distant ? 16 : 24,
    distant ? 4 : 7,
    (u, v) => {
      const a = u * tau,
        [x, y, z] = pinna(side, a, v);
      return [x, y, z + 0.042 * (1 - v * v), new THREE.Color(0x494238).lerp(rim, smooth(v, 0.72, 1))];
    },
    side < 0,
  );
  return lionSurface(join([shell, back]), 'face', { flow: [side * 0.3, 1, 0.2] });
}
function earTufts(side) {
  const strands = [];
  for (let k = 0; k < 7; k++) {
    const a = (0.83 + (1.42 * k) / 7) * Math.PI;
    const [x, y, z] = pinna(side, a, 0.86);
    const dy = 0.015 + 0.013 * seed(k + 18),
      angle = Math.cos(a);
    const c = new THREE.Color(0xb4a083).multiplyScalar(0.82 + 0.2 * seed(k + 14));
    const card = patch(
      2,
      3,
      (u, v) => {
        const center = (u - 0.5) * 0.016;
        return [x + side * (center - 0.017 * angle * v), y + dy * v, z - 0.006 - 0.017 * v, c];
      },
      side < 0,
    );
    strands.push(card);
  }
  return join(strands);
}

// Fine buff cheek hairs bridge the shorter facial coat and the longer ruff.
function facialRuff(distant) {
  const cards = [];
  const cheekCount = distant ? 12 : 32;
  const chinCount = distant ? 6 : 18;
  for (const side of [-1, 1]) {
    for (let i = 0; i < cheekCount; i++) {
      const n = i + 34 * (side + 1);
      const y0 = mix(-0.112, 0.164, (i + 0.75 * seed(n + 11)) / cheekCount);
      const width = (0.006 + 0.008 * seed(n + 2)) * (32 / cheekCount),
        length = 0.032 + 0.041 * seed(n + 7);
      const rootAngle = Math.asin(0.84 + 0.09 * seed(n + 12));
      const sweep = 0.32 + 0.22 * seed(n + 21);
      const card = patch(
        2,
        distant ? 2 : 4,
        (u, v) => {
          const y = y0 + (u - 0.5) * 2 * width - v * length * 0.66;
          const row = section(y);
          const angle = rootAngle + sweep * v;
          const radius = Math.sin(angle) * row[0];
          const surface = angle <= Math.PI / 2 ? faceZ(radius, y, row) : row[1] - Math.cos(angle) * row[3];
          // Follow the changing cheek section into the mane instead of
          // letting a horizontal plane slice through the rounded jowl.
          const lift = mix(-0.002, 0.006, smooth(v, 0, 0.72));
          const x = radius + Math.sin(angle) * lift;
          const z = surface - Math.cos(angle) * lift + 0.008 * v * v;
          const c = new THREE.Color(0x9a805f).lerp(new THREE.Color(0xb39a73), 0.27 + 0.43 * seed(n + 1));
          c.multiplyScalar(0.85 + 0.12 * v);
          return [side * x, y, z, c];
        },
        side > 0,
      );
      const normals = card.attributes.normal;
      for (let j = 0; j < normals.count; j++) normals.setXYZ(j, side * 0.42, 0.05, -0.91);
      cards.push(card);
    }
  }
  for (let i = 0; i < chinCount; i++) {
    const x0 = mix(-0.059, 0.059, i / (chinCount - 1)),
      y0 = -0.132 + (0.01 * Math.abs(x0)) / 0.06;
    cards.push(
      patch(
        2,
        distant ? 2 : 4,
        (u, v) => {
          const x = x0 + (u - 0.5) * 0.016 * (18 / chinCount),
            y = y0 - v * (0.017 + 0.012 * seed(i + 4));
          const z = faceZ(x, y0) + 0.003 * (1 - v) + 0.024 * v * v;
          const color = new THREE.Color(0xc3b098).multiplyScalar(0.8 + 0.18 * seed(i + 7));
          return [x, y, z, color];
        },
        true,
      ),
    );
  }
  return join(cards);
}

function follicle(x, y, r) {
  return lionSurface(
    patch(
      7,
      2,
      (u, v) => {
        const a = u * tau;
        const xx = x + r * v * Math.cos(a),
          yy = y + r * 0.64 * v * Math.sin(a);
        const c = new THREE.Color(0x685a4b).lerp(facialTone(xx, yy), smooth(v, 0.4, 1));
        return [xx, yy, faceZ(xx, yy) - 0.0012, c];
      },
      true,
    ),
    'muzzle',
    { flow: [1, -0.6, 0] },
  );
}

export function lionHead(distant = false) {
  const parts = [mantle(distant)];
  for (const s of [-1, 1]) {
    parts.push(ear(s, distant));
    eye(parts, s, distant);
    if (distant) continue;

    // Stagger the whisker sockets along swept rows of the upper lip.
    for (let row = 0; row < 4; row++)
      for (let j = 0; j < 5; j++) {
        const x = s * (0.037 + j * 0.0118 + row * 0.003 + seed(8 * j + row + s) * 0.002);
        const y = -0.058 - row * 0.0075 - j * 0.0028;
        parts.push(follicle(x, y, 0.002 + 0.0009 * seed(j + 17 * row)));
      }
    for (let i = 0; i < 8; i++) {
      const x = s * (0.066 + 0.007 * (i % 5)),
        y = -0.063 - 0.007 * (i % 3),
        z = faceZ(x, y) - 0.001;
      const reach = 0.075 + 0.077 * seed(i + 15 * s),
        dy = (i - 3) * 0.01,
        dz = 0.005 + 0.012 * i;
      parts.push(
        line(
          [
            [x, y, z],
            [x + s * reach * 0.31, y + 0.007 + dy * 0.18, z - 0.008],
            [x + s * reach * 0.68, y + 0.006 + dy * 0.61, z - 0.008 + dz * 0.46],
            [x + s * reach, y - 0.014 + dy, z + dz],
          ],
          0.00078,
          0xd5c7af,
          4,
        ),
      );
    }
  }
  parts.push(nose(distant));
  for (const s of [-1, 1]) {
    const [x, y, z] = noseShape(s * 0.79, 0.72);
    parts.push(
      lionSurface(
        egg([x, y, z - 0.0015], [0.011, 0.0032, 0.003], 0x211e1b, [0, -s * 0.84, s * 0.28], distant ? 8 : 14),
        'plain',
      ),
    );
    const lip = [
      [0.001, -0.08],
      [0.009, -0.099],
      [0.038, -0.11],
      [0.078, -0.107],
      [0.098, -0.092],
    ];
    parts.push(
      line(
        lip.map(([x, y]) => [s * x, y, faceZ(x, y) - 0.0015]),
        0.0033,
        0x46392e,
        5,
      ),
    );
  }
  const hairParts = [fringe(distant), facialRuff(distant)];
  if (!distant) hairParts.push(earTufts(-1), earTufts(1));
  const opaque = join(parts),
    hair = join(hairParts),
    face = skull(distant);
  const opaqueCount = opaque.index.count,
    hairCount = hair.index.count,
    faceCount = face.index.count;
  const head = join([opaque, hair, face]);
  head.addGroup(0, opaqueCount, 0);
  head.addGroup(opaqueCount, hairCount, 1);
  head.addGroup(opaqueCount + hairCount, faceCount, 2);
  return head;
}
