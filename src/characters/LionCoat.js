import * as THREE from 'three';

const width = 1024;
const height = 512;
const furURL = new URL('./art/lion-fur.webp', import.meta.url).href;
// The pad around each patch keeps bilinear filtering away from its neighbour.
// The short coat is packed sideways so it can run the full length of a flank.
const patches = {
  coat: { x: 4, y: 4, w: 504, h: 248, sideways: true, density: 580 },
  face: { x: 4, y: 260, w: 248, h: 248, density: 760 },
  muzzle: { x: 260, y: 260, w: 248, h: 248, density: 880 },
  mane: { x: 516, y: 4, w: 440, h: 504, density: 720 },
  skin: { x: 963, y: 3, w: 58, h: 122, density: 1000 },
};
const neutral = [.99, .5];
const eye = [.98, .81];
const flow = new THREE.Vector3();
const across = new THREE.Vector3();
const p = new THREE.Vector3();

function fraction(value) {
  return value - Math.floor(value);
}

// Project in the growth direction before binding the skin. UVs stay on the
// animal as a leg bends, and neighbouring tufts do not all repeat one patch.
export function lionSurface(geometry, kind = 'coat', { flow: direction = [0, -.17, 1], useLoftUV = false } = {}) {
  const positions = geometry.attributes.position;
  let uv = geometry.attributes.uv;
  if (!uv) {
    uv = new THREE.Float32BufferAttribute(new Float32Array(positions.count * 2), 2);
    geometry.setAttribute('uv', uv);
  }
  const patch = patches[kind];
  if (!patch) {
    const [u, v] = kind === 'eye' ? eye : neutral;
    for (let i = 0; i < positions.count; i++) uv.setXY(i, u, v);
    return geometry;
  }
  flow.fromArray(direction).normalize();
  across.set(.80, .56, .22).addScaledVector(flow, -across.dot(flow));
  if (across.lengthSq() < .025) across.set(0, 1, 0).addScaledVector(flow, -flow.y);
  across.normalize();

  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (let i = 0; i < positions.count; i++) {
    p.fromBufferAttribute(positions, i);
    const u = p.dot(across), v = p.dot(flow);
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  const w = patch.sideways ? patch.h : patch.w;
  const h = patch.sideways ? patch.w : patch.h;
  const scaleU = Math.min(patch.density, w / Math.max(.0001, maxU - minU));
  const scaleV = Math.min(patch.density, h / Math.max(.0001, maxV - minV));
  const seed = minU * 4.1 + minV * 17.9 + maxU * 1.3;
  const left = fraction(Math.sin(seed) * 459.1) * (w - (maxU - minU) * scaleU);
  const top = fraction(Math.sin(seed + 9.2) * 773.6) * (h - (maxV - minV) * scaleV);
  const colors = geometry.attributes.color;
  const gain = kind === 'mane' ? 1.31 : 1.19;
  for (let i = 0; i < positions.count; i++) {
    p.fromBufferAttribute(positions, i);
    const u = useLoftUV ? uv.getX(i) * w : left + (p.dot(across) - minU) * scaleU;
    const v = useLoftUV ? uv.getY(i) * h : top + (p.dot(flow) - minV) * scaleV;
    uv.setXY(i, (patch.x + (patch.sideways ? v : u)) / width,
      (patch.y + (patch.sideways ? w - u : v)) / height);
    // The fibre relief contains shadow between hairs. Keep the authored
    // average coat colour after the neutral swatch modulates it.
    if (colors) colors.setXYZ(i, colors.getX(i) * gain, colors.getY(i) * gain, colors.getZ(i) * gain);
  }
  return geometry;
}

const fur = { url: furURL };
const face = { url: new URL('./art/lion-face.webp', import.meta.url).href };
const fringe = { url: new URL('./art/lion-mane-fringe.webp', import.meta.url).href };

function loadPatch(asset) {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  if (!asset.pending) {
    const image = new Image();
    image.decoding = 'async';
    image.src = asset.url;
    asset.pending = image.decode().then(() => (asset.image = image)).catch(() => {
      asset.pending = null;
      return null;
    });
  }
  return asset.pending;
}

export function preloadLionCoat() {
  return Promise.all([loadPatch(fur), loadPatch(fringe), loadPatch(face)]);
}

function colorTexture(image, name) {
  const map = new THREE.Texture(image);
  map.name = name;
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 2;
  map.needsUpdate = true;
  return map;
}

// The mapped facial markings wrap the skull from the nasal bridge to the cheeks.
export function createLionFaceMaterial(owner) {
  const surface = new THREE.MeshStandardMaterial({ name: 'lion-facial-fur', color: 0xb89366, roughness: .91 });
  const install = image => {
    if (!image || owner.released) return;
    surface.map = colorTexture(image, 'lion-face-albedo');
    surface.map.wrapS = THREE.RepeatWrapping;
    surface.color.set(0xffffff);
    surface.needsUpdate = true;
  };
  if (face.image) install(face.image);
  else loadPatch(face).then(install);
  return surface;
}

function roughnessAtlas() {
  const w = 32, h = 16, values = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const right = x >= 30;
      const value = right && y >= 11 ? .24 : right && y < 4 ? .65 : x >= 16 && !right ? .85 : .94;
      values[y * w + x] = Math.round(value * 255);
    }
  }
  // roughnessMap reads green, so use RGBA even for this tiny scalar table.
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < values.length; i++) rgba.set([values[i], values[i], values[i], 255], i * 4);
  const texture = new THREE.DataTexture(rgba, w, h);
  texture.name = 'lion-fur-roughness';
  texture.needsUpdate = true;
  return texture;
}

let shared;
export function acquireLionCoatMaterial() {
  if (!shared) {
    const surface = new THREE.MeshStandardMaterial({
      name: 'lion-fur-and-hide', vertexColors: true, roughness: 1, roughnessMap: roughnessAtlas(),
    });
    shared = { surface, owners: 0 };
    const install = image => {
      if (!image || shared?.surface !== surface) return;
      const map = colorTexture(image, 'lion-guard-hair');
      surface.map = map;
      surface.bumpMap = map;
      surface.bumpScale = .00033;
      surface.needsUpdate = true;
    };
    if (fur.image) install(fur.image);
    else loadPatch(fur).then(install);
  }
  shared.owners++;
  return shared.surface;
}

export function releaseLionCoatMaterial() {
  if (--shared.owners) return;
  shared.surface.map?.dispose();
  shared.surface.roughnessMap.dispose();
  shared.surface.dispose();
  shared = null;
}

// All wisps share one alpha-tested draw per animal. Fine roots emerge near
// v=0 and the outer tips separate into individual hairs towards v=1.
let fringeMaterial;
let fringeOwners = 0;
export function acquireLionFringeMaterial() {
  if (!fringeMaterial) {
    const material = new THREE.MeshStandardMaterial({
      name: 'lion-mane-guard-hairs', vertexColors: true, roughness: .97,
      side: THREE.DoubleSide, alphaTest: .39, alphaToCoverage: true,
    });
    material.userData.cosmeticFur = true;
    fringeMaterial = material;
    material.visible = false;
    const install = image => {
      if (!image || fringeMaterial !== material) return;
      material.map = colorTexture(image, 'lion-tapered-mane');
      material.visible = true;
      material.needsUpdate = true;
    };
    if (fringe.image) install(fringe.image);
    else loadPatch(fringe).then(install);
  }
  fringeOwners++;
  return fringeMaterial;
}

export function releaseLionFringeMaterial() {
  if (--fringeOwners) return;
  fringeMaterial.map?.dispose();
  fringeMaterial.dispose();
  fringeMaterial = null;
}
