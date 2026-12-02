import * as THREE from 'three';
import { join } from './SafariSculpt.js';

const TAU = 2 * Math.PI;
const mix = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;
const white = new THREE.Color(0xffffff);
const faceUrl = new URL('./art/giraffe-face.webp', import.meta.url).href;

// Stations along the rostrum and braincase. Height is measured on the lateral
// plate; width is independent so the jaw, orbit and broad nasal pad have depth.
const stations = [
  [14, 477, 493, 0.003],
  [20, 461, 504, 0.023],
  [32, 433, 511, 0.043],
  [52, 406, 516, 0.056],
  [84, 383, 516, 0.066],
  [116, 365, 510, 0.067],
  [155, 351, 487, 0.061],
  [204, 324, 472, 0.053],
  [265, 286, 466, 0.055],
  [326, 240, 459, 0.066],
  [370, 184, 454, 0.078],
  [407, 155, 454, 0.091],
  [443, 149, 451, 0.1],
  [482, 144, 446, 0.101],
  [530, 139, 451, 0.095],
  [575, 143, 454, 0.09],
  [621, 155, 443, 0.078],
  [660, 180, 417, 0.057],
  [680, 219, 389, 0.032],
  [690, 268, 356, 0.003],
];
const PY_EYE = 253;
const headZ = (px) => (px - 505) * 0.000603;
const headY = (py) => 0.08 + (PY_EYE - py) * 0.00068;
const bell = (n, mid, span) => Math.exp(-(((n - mid) / span) ** 2));
const atlasUv = (x, y) => [clamp(x, 0.5, 1023.5) / 1024, clamp(y, 0.5, 1023.5) / 1024];
const plateUv = (plate, x, y) =>
  atlasUv((plate === 'front' ? 512 : 0) + (clamp(x, 2, 818) / 820) * 512, 659 + (clamp(y, 2, 544) / 546) * 341);
const pure = atlasUv(10, 1015);

function station(px) {
  let k = 0;
  while (k + 2 < stations.length && px > stations[k + 1][0]) k++;
  const a = stations[k],
    b = stations[k + 1];
  const prev = stations[Math.max(0, k - 1)],
    next = stations[Math.min(stations.length - 1, k + 2)];
  const h = b[0] - a[0],
    t = clamp((px - a[0]) / h, 0, 1);
  return [1, 2, 3].map((i) => {
    const secant = (b[i] - a[i]) / h;
    const start = (b[i] - prev[i]) / (b[0] - prev[0]);
    const end = (next[i] - a[i]) / (next[0] - a[0]);
    const slope = (n) => secant * clamp(n / secant || 0, 0, 2);
    return mix(a[i], b[i], t * t * (3 - 2 * t)) + h * t * (1 - t) * ((1 - t) * slope(start) - t * slope(end));
  });
}

const mouthStations = [
  [14, 488],
  [39, 498],
  [79, 491],
  [125, 480],
  [175, 470],
  [213, 455],
  [235, 452],
];
function mouthLine(px) {
  let k = 0;
  while (k + 2 < mouthStations.length && mouthStations[k + 1][0] < px) k++;
  const [x, y] = mouthStations[k],
    [end, z] = mouthStations[k + 1];
  return mix(y, z, clamp((px - x) / (end - x), 0, 1));
}

function onSkull(px, angle, ring = station(px)) {
  const [top, bottom, width] = ring;
  const side = Math.cos(angle),
    vertical = Math.sin(angle);
  const py = mix(bottom, top, (vertical + 1) / 2);
  const z = headZ(px),
    y = headY(py);
  // Mandibular arch, brow and zygomatic shelf, and the narrowing in front of
  // the orbit. The lip crease is recessed for the lateral bite attachment.
  const orbit = bell(px, 438, 49) * bell(py, 251, 22);
  const brow = bell(px, 445, 60) * bell(py, 223, 24);
  const cheek = bell(px, 491, 119) * bell(py, 322, 48);
  const bridge = bell(px, 293, 73) * bell(py, 368, 47);
  const pad = bell(px, 85, 49) * bell(py, 425, 47);
  const crease = bell(py, mouthLine(px), 9) * (1 - smooth(px, 154, 238));
  const orbitalAngle = 0.00031 * (px - 438) * bell(px, 438, 52) * bell(py, 250, 37);
  const x =
    side * orbitalAngle +
    side * width * (1 - 0.083 * orbit + 0.11 * brow + 0.07 * cheek - 0.05 * bridge + 0.09 * pad - 0.17 * crease);
  return [x, y, z];
}

function lateral(px, py, side, lift = 0) {
  const ring = station(px);
  const v = clamp(1 - (2 * (py - ring[0])) / (ring[1] - ring[0]), -0.995, 0.995);
  const point = onSkull(px, side > 0 ? Math.asin(v) : Math.PI - Math.asin(v), ring);
  point[0] += side * lift;
  return point;
}

// Inset into the right oral cleft so both lips surround the keeper pad.
export const giraffeBitePoint = Object.freeze(lateral(131, mouthLine(131), 1, -0.002));

function patch(cols, rows, sample, reverse = false) {
  const pos = [],
    colors = [],
    uv = [],
    idx = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const [point, tex, col = white] = sample(i / cols, j / rows);
      pos.push(...point);
      uv.push(...tex);
      colors.push(col.r, col.g, col.b);
      if (i < cols && j < rows) {
        const a = j * (cols + 1) + i,
          b = a + 1,
          c = a + cols + 1,
          d = c + 1;
        idx.push(...(reverse ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
      }
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function hide(maxPx, distant) {
  // Avoid pinching the near muzzle silhouette into a single texture pixel.
  const rows = Math.ceil((maxPx - 14) / (distant ? 17 : 8));
  const cols = distant ? 32 : 64;
  const integument = patch(cols, rows, (u, v) => {
    const px = mix(14, maxPx, v),
      tex = atlasUv(1 + 1022 * u, 1 + (644 * (px - 14)) / 676);
    return [onSkull(px, u * TAU), tex];
  });
  const caps = [14, maxPx].map((px, side) =>
    patch(
      cols,
      2,
      (u, v) => {
        const rim = onSkull(px, u * TAU),
          mid = headY((station(px)[0] + station(px)[1]) / 2);
        return [[rim[0] * v, mix(mid, rim[1], v), rim[2]], atlasUv(1 + 1022 * u, 1 + (644 * (px - 14)) / 676)];
      },
      side === 1,
    ),
  );
  return join([integument, ...caps]);
}

function cord(points, width, tone, sides = 5) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const n = Math.max(4, points.length + 2),
    f = path.computeFrenetFrames(n, false);
  return patch(
    sides,
    n,
    (u, v) => {
      const i = Math.round(v * n),
        a = TAU * u,
        r = width * (0.035 + 0.965 * Math.sin(Math.PI * (0.06 + 0.94 * v)) ** 0.64) * (1 - 0.48 * v);
      const p = path
        .getPointAt(v)
        .addScaledVector(f.normals[i], r * Math.cos(a))
        .addScaledVector(f.binormals[i], r * Math.sin(a));
      return [p.toArray(), pure, tone];
    },
    true,
  );
}

function eye(side, distant) {
  const parts = [];
  // Each almond-shaped cornea sits inside a peaked lid. Plate coordinates let
  // the actual iris, lashes, and pale orbital hair flow across the relief.
  function lid(t, b, f) {
    const shape = Math.sin(Math.PI * t) ** 0.72,
      px = 402 + 70 * t;
    const center = 244 + 8 * t + 10 * shape;
    const py = center + (b > 0 ? 15 : 13) * b * shape;
    const p = lateral(px, py, side, 0.0018 + (0.001 + 0.005 * (1 - b * b)) * shape + f);
    return [p, plateUv('side', px, py)];
  }
  parts.push(patch(distant ? 12 : 25, distant ? 5 : 10, (u, v) => lid(u, 2 * v - 1, 0), side < 0));
  for (const upper of [true, false]) {
    parts.push(
      patch(
        distant ? 14 : 25,
        distant ? 3 : 6,
        (u, v) => {
          const shape = Math.sin(Math.PI * u) ** 0.7;
          const px = 402 + 70 * u,
            b = upper ? -1 : 1;
          const py = 244 + 8 * u + 10 * shape + b * (upper ? 13 : 15) * shape + b * (upper ? 16 : 10) * v * shape;
          return [
            lateral(px, py, side, 0.001 + (0.0024 + 0.004 * Math.sin(v * Math.PI)) * shape * (1 - v)),
            plateUv('side', px, py),
          ];
        },
        side > 0 === upper,
      ),
    );
  }
  if (!distant) {
    const dark = new THREE.Color(0x382c22);
    for (let k = 0; k < 15; k++) {
      const t = 0.035 + (0.92 * k) / 14,
        span = Math.sin(Math.PI * t),
        px = 402 + 70 * t;
      const py = 244 + 8 * t + 10 * span - 13 * span;
      const root = lateral(px, py, side, 0.0026);
      const len = 0.005 + 0.009 * span * (0.6 + 0.4 * Math.abs(Math.sin(k * 7.1)));
      parts.push(
        cord(
          [
            root,
            [root[0] + side * len * 0.65, root[1] + 0.002, root[2] - 0.002],
            [root[0] + side * len, root[1] + len * 0.34, root[2] - 0.0025 - 0.002 * t],
          ],
          0.00062,
          dark,
          3,
        ),
      );
    }
  }
  return parts;
}

function nostril(side, distant) {
  // The lifted alar fold curls around the long oblique aperture in the nose.
  return patch(
    distant ? 20 : 32,
    distant ? 5 : 10,
    (u, v) => {
      const a = u * TAU,
        dx = Math.cos(a) * 26 * v;
      const px = 88 + dx,
        py = 400 - 0.46 * dx + 8.4 * Math.sin(a) * v;
      const lift = 0.0009 + 0.0037 * Math.exp(-(((v - 0.78) / 0.16) ** 2));
      return [lateral(px - 11, py - 1, side, lift), plateUv('side', px, py)];
    },
    side > 0,
  );
}

const earOutline = [
  [0, 566, 191, 264],
  [0.2, 604, 169, 267],
  [0.47, 666, 142, 247],
  [0.7, 716, 127, 211],
  [0.89, 757, 118, 172],
  [1, 780, 120, 124],
];
function earProfile(t) {
  let i = 0;
  while (i + 2 < earOutline.length && t > earOutline[i + 1][0]) i++;
  const p = earOutline[i],
    q = earOutline[i + 1],
    h = (t - p[0]) / (q[0] - p[0]);
  return p.slice(1).map((n, k) => mix(n, q[k + 1], h));
}
function ear(side, distant) {
  function point(t, v, back) {
    const [sx, top, bottom] = earProfile(t),
      sy = mix(top, bottom, 0.5 + 0.495 * v);
    const width = Math.sin(Math.PI * t) ** 0.64;
    const x = side * (0.071 + 0.158 * t),
      y = 0.095 + (227.5 - sy) * 0.00068;
    const lip = Math.abs(v) ** 1.6,
      z = 0.058 + 0.027 * t + 0.014 * Math.sin(Math.PI * t) - 0.018 * lip * width;
    const shell = back ? 0.019 * width * (1 - v * v) + 0.001 : 0.018 * (1 - lip) * width;
    const crease = 0.0045 * width * bell(v, -0.32 + 0.58 * t, 0.18);
    const tex = back ? atlasUv(323 + 180 * t, 678 + (132 * (v + 1)) / 2) : plateUv('front', sx, sy);
    return [[x, y, z + shell - (back ? 0 : crease)], tex];
  }
  return [
    patch(distant ? 16 : 28, distant ? 8 : 16, (u, v) => point(u, v * 2 - 1, false), side < 0),
    patch(distant ? 12 : 24, distant ? 6 : 12, (u, v) => point(u, v * 2 - 1, true), side > 0),
  ];
}

const hornRings = [
  [0, 0.035],
  [0.13, 0.034],
  [0.27, 0.026],
  [0.48, 0.02],
  [0.66, 0.0195],
  [0.81, 0.0224],
  [0.91, 0.022],
  [0.955, 0.02],
  [0.983, 0.013],
  [1, 0.0004],
];
function horn(side, distant) {
  return patch(
    distant ? 18 : 30,
    distant ? 18 : 32,
    (u, t) => {
      let i = 0;
      while (i + 2 < hornRings.length && t > hornRings[i + 1][0]) i++;
      const p = hornRings[i],
        q = hornRings[i + 1];
      const r = mix(p[1], q[1], (t - p[0]) / (q[0] - p[0]));
      const a = TAU * u,
        fur = 1 + 0.028 * Math.cos(5 * a + 3 * t) + 0.014 * Math.sin(11 * a - 2 * t);
      const x = side * (0.043 + 0.014 * t) + r * fur * Math.cos(a),
        z = 0.012 + 0.026 * t + r * fur * Math.sin(a);
      const y = mix(0.097, 0.2585, t);
      return [[x, y, z], atlasUv(8 + 178 * u, 674 + 146 * (1 - t))];
    },
    true,
  );
}

function lips(side, distant) {
  const pts = mouthStations.slice(1, -1).map(([px, py]) => lateral(px, py, side, 0.0006));
  const parts = [cord(pts, 0.00092, new THREE.Color(0x514338), distant ? 3 : 5)];
  if (!distant) {
    const cream = new THREE.Color(0xd4c09e);
    for (let i = 0; i < 10; i++) {
      const px = 45 + 8 * i + 0.9 * Math.sin(i * 3.7),
        py = 443 + 12 * Math.sin(i * 2.3);
      const p = lateral(px, py, side, 0.0008),
        length = 0.008 + 0.012 * (0.5 + 0.5 * Math.sin(i * 4.5));
      parts.push(
        cord(
          [
            p,
            [p[0] + side * length * 0.6, p[1] - 0.001, p[2] - 0.004],
            [p[0] + side * length, p[1] - 0.004 - 0.003 * Math.sin(i), p[2] - 0.009],
          ],
          0.00032,
          cream,
          3,
        ),
      );
    }
  }
  return parts;
}

function snout(parts, distant) {
  for (const side of [-1, 1]) parts.push(nostril(side, distant), ...lips(side, distant));
}
export function giraffeHead(distant = false) {
  const parts = [hide(690, distant)];
  for (const side of [-1, 1]) parts.push(...eye(side, distant), ...ear(side, distant), horn(side, distant));
  snout(parts, distant);
  return join(parts);
}
export function giraffeMuzzle() {
  const parts = [hide(397, false)];
  snout(parts, false);
  return join(parts);
}

function surfaceRoughness() {
  const size = 128,
    data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const px = (((i + 0.5) * 1024) / size / 512) * 820;
      const py = ((((j + 0.5) * 1024) / size - 659) / 341) * 546;
      const iris = bell(px, 437, 27) * bell(py, 256, 12);
      const cartilage = bell(px, 88, 25) * bell(py, 400, 10);
      const value = Math.round(255 * (0.99 - 0.74 * iris - 0.27 * cartilage));
      data.set([value, value, value, 255], 4 * (j * size + i));
    }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.name = 'giraffe-eye-and-nose-gloss';
  texture.needsUpdate = true;
  return texture;
}

let image,
  loading,
  material,
  owners = 0;
export function preloadGiraffeFace() {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  if (!loading) {
    const source = new Image();
    source.decoding = 'async';
    source.src = faceUrl;
    loading = source
      .decode()
      .then(() => (image = source))
      .catch(() => {
        loading = null;
        return null;
      });
  }
  return loading;
}
function setMap(surface, source) {
  if (!source || surface !== material) return;
  const tex = new THREE.Texture(source);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  tex.name = 'giraffe-face-albedo';
  tex.needsUpdate = true;
  surface.map = tex;
  surface.color.setHex(0xffffff);
  surface.needsUpdate = true;
}
export function acquireGiraffeFaceMaterial() {
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      name: 'giraffe-head-and-muzzle',
      vertexColors: true,
      color: 0xba9464,
      roughness: 0.94,
      roughnessMap: surfaceRoughness(),
    });
    const owner = material;
    if (image) setMap(owner, image);
    else preloadGiraffeFace().then((source) => setMap(owner, source));
  }
  owners++;
  return material;
}
export function releaseGiraffeFaceMaterial() {
  if (--owners) return;
  material.map?.dispose();
  material.roughnessMap.dispose();
  material.dispose();
  material = null;
}
