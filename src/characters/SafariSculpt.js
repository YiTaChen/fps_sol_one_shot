// Shared sculpting primitives for the joint-local, indexed animal meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tau = Math.PI * 2;
const whiteUV = [0.99, 0.5];
const charts = {
  body: { start: 0.002, width: 0.408 },
  neck: { start: 0.415, width: 0.32 },
  limb: { start: 0.741, width: 0.226 },
};

function vector(p) {
  return new THREE.Vector3(...p);
}

export function egg(p, radii, color, rotation = [0, 0, 0], sides = 18) {
  const geo = new THREE.SphereGeometry(1, sides, Math.max(8, Math.round(sides * 0.64)));
  geo.scale(...radii);
  geo.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)));
  geo.translate(...p);
  return paint(geo, color);
}

function paint(geo, color, patterned = false) {
  const count = geo.attributes.position.count;
  const data = new Float32Array(count * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < count; ++i) {
    c.toArray(data, i * 3);
    if (!patterned) geo.attributes.uv.setXY(i, ...whiteUV);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return geo;
}

// Each station is [x,y,z, half-width, half-depth]. Elliptical stations
// follow the curved centreline, including asymmetric cheek and ankle profiles.
export function loft(rows, color, { sides = 22, steps = 2, axis = [1, 0, 0], pattern, deform, tangent } = {}) {
  const centers = new THREE.CatmullRomCurve3(
    rows.map((r) => vector(r.slice(0, 3))),
    false,
    'centripetal',
  );
  const radii = new THREE.SplineCurve(rows.map((r) => new THREE.Vector2(r[3], r[4])));
  const geo = new THREE.BufferGeometry(),
    pos = [],
    uv = [],
    indices = [];
  const v = new THREE.Vector3(),
    t = new THREE.Vector3(),
    u = new THREE.Vector3(),
    b = new THREE.Vector3();
  const p = new THREE.Vector3(),
    preferred = vector(axis),
    r = new THREE.Vector2();
  const n = (rows.length - 1) * steps;
  for (let i = 0; i <= n; ++i) {
    const s = i / n;
    centers.getPoint(s, p);
    if (tangent) t.fromArray(tangent);
    else centers.getTangent(s, t);
    u.copy(preferred).addScaledVector(t, -preferred.dot(t)).normalize();
    b.crossVectors(t, u).normalize();
    radii.getPoint(s, r);
    for (let j = 0; j <= sides; ++j) {
      const a = (j / sides) * tau;
      const shape = deform ? deform(a, s) : 1;
      v.copy(p)
        .addScaledVector(u, Math.cos(a) * Math.max(0.0001, r.x) * shape)
        .addScaledVector(b, Math.sin(a) * Math.max(0.0001, r.y) * shape);
      pos.push(v.x, v.y, v.z);
      if (pattern) uv.push(charts[pattern].start + charts[pattern].width * (j / sides), s);
      else uv.push(...whiteUV);
      if (i < n && j < sides) {
        const k = i * (sides + 1) + j;
        indices.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1);
      }
    }
  }
  // Close the end rings, including flat hoof soles.
  for (const ring of [0, n]) {
    centers.getPoint(ring / n, p);
    const center = pos.length / 3;
    pos.push(p.x, p.y, p.z);
    uv.push(...uv.slice(ring * (sides + 1) * 2, ring * (sides + 1) * 2 + 2));
    for (let j = 0; j < sides; ++j) {
      const k = ring * (sides + 1) + j;
      if (ring === 0) indices.push(center, k + 1, k);
      else indices.push(center, k, k + 1);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  // Identical angular endpoints have different UV coordinates but share a normal.
  const ns = geo.attributes.normal;
  for (let i = 0; i <= n; ++i) {
    const lo = i * (sides + 1),
      hi = lo + sides;
    v.fromBufferAttribute(ns, lo).add(u.fromBufferAttribute(ns, hi)).normalize();
    ns.setXYZ(lo, v.x, v.y, v.z);
    ns.setXYZ(hi, v.x, v.y, v.z);
  }
  return paint(geo, color, Boolean(pattern));
}

export function join(parts) {
  const result = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  result.computeBoundingSphere();
  return result;
}
