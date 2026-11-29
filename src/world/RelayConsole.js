import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const GRAPHITE = 0x313b40;
const ENAMEL = 0x607572;
const STEEL = 0x92958b;
const RECESS = 0x222b2d;
const FACE_TILT = -0.14;

// All four stations share this chassis, including the controls and fasteners.
// Colours follow individual castings, but submit together as one opaque mesh.
function buildHousing() {
  const parts = [];
  const rotation = new THREE.Euler();
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const color = new THREE.Color();

  function part(source, hex, x, y, z, rx = 0, rz = 0) {
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    quaternion.setFromEuler(rotation.set(rx, 0, rz));
    matrix.makeRotationFromQuaternion(quaternion).setPosition(x, y, z);
    geometry.applyMatrix4(matrix);
    color.setHex(hex);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    const normals = geometry.attributes.normal;
    for (let i = 0; i < normals.count; i++) {
      const finish = 0.83 + 0.17 * Math.max(0, normals.getY(i));
      colors[i * 3] = color.r * finish;
      colors[i * 3 + 1] = color.g * finish;
      colors[i * 3 + 2] = color.b * finish;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  }

  function box(hex, w, h, d, x, y, z, radius = 0, rx = 0, rz = 0) {
    const geometry = radius ? new RoundedBoxGeometry(w, h, d, 1, radius) : new THREE.BoxGeometry(w, h, d);
    part(geometry, hex, x, y, z, rx, rz);
  }

  function knob(hex, top, bottom, length, sides, x, y, z, rx = 0) {
    part(new THREE.CylinderGeometry(top, bottom, length, sides), hex, x, y, z, rx);
  }

  box(GRAPHITE, 0.85, 0.095, 0.63, 0, 0.048, 0, 0.023);
  box(STEEL, 0.73, 0.055, 0.53, 0, 0.119, 0, 0.012);
  box(GRAPHITE, 0.56, 0.76, 0.44, 0, 0.50, -0.025, 0.039);
  box(ENAMEL, 0.459, 0.57, 0.028, 0, 0.48, 0.203, 0.012);
  box(RECESS, 0.353, 0.202, 0.019, 0, 0.44, 0.221, 0.009);
  for (let row = 0; row < 7; row++) {
    box(0x747c72, 0.32, 0.012, 0.022, 0, 0.36 + row * 0.026, 0.232, 0, -0.34);
  }

  box(GRAPHITE, 0.81, 0.56, 0.49, 0, 1.065, 0.027, 0.046);
  box(ENAMEL, 0.76, 0.488, 0.085, 0, 1.07, 0.281, 0.02, FACE_TILT);
  box(RECESS, 0.676, 0.313, 0.061, 0, 1.115, 0.326, 0.014, FACE_TILT);
  box(GRAPHITE, 0.743, 0.051, 0.16, 0, 1.301, 0.331, 0.011, FACE_TILT);
  for (const side of [-1, 1]) {
    box(0x77817b, 0.029, 0.416, 0.105, side * 0.366, 1.067, 0.294, 0.009, FACE_TILT);
    for (let i = 0; i < 6; i++) {
      box(0x434e50, 0.025, 0.025, 0.265, side * 0.406, 0.954 + i * 0.052, -0.012);
    }
    for (const y of [0.883, 1.267]) {
      knob(STEEL, 0.011, 0.011, 0.011, 6, side * 0.349, y, y > 1 ? 0.313 : 0.366, Math.PI / 2);
    }
    knob(STEEL, 0.018, 0.02, 0.021, 6, side * 0.327, 0.106, 0.228);
  }

  // Physical selector, pill keys and a recessed inspection seal below the glass.
  knob(RECESS, 0.046, 0.05, 0.021, 16, 0.257, 0.889, 0.36, Math.PI / 2);
  knob(0xd29a57, 0.033, 0.037, 0.034, 12, 0.257, 0.889, 0.385, Math.PI / 2);
  box(0xf3d5a3, 0.011, 0.030, 0.007, 0.265, 0.897, 0.402, 0, 0, -0.53);
  for (let i = 0; i < 3; i++) {
    box(RECESS, 0.076, 0.033, 0.018, -0.257 + i * 0.093, 0.896, 0.356, 0.005, FACE_TILT);
    box(0x98a49b, 0.059, 0.021, 0.017, -0.257 + i * 0.093, 0.899, 0.368, 0.005, FACE_TILT);
  }
  box(0xc3a76d, 0.163, 0.037, 0.009, 0, 0.617, 0.22);
  for (let i = -2; i <= 2; i++) {
    box(0x393c38, 0.012, 0.035, 0.003, i * 0.029, 0.617, 0.226, 0, 0, -0.4);
  }
  knob(GRAPHITE, 0.063, 0.073, 0.084, 12, 0.266, 1.375, -0.11);
  knob(STEEL, 0.022, 0.027, 0.303, 10, 0.266, 1.56, -0.11);
  knob(GRAPHITE, 0.057, 0.043, 0.045, 12, 0.266, 1.716, -0.11);

  const merged = mergeGeometries(parts);
  const housing = mergeVertices(merged);
  merged.dispose();
  for (const geometry of parts) geometry.dispose();
  return housing;
}

const MODES = ['idle', 'ready', 'online'];

// Bake each station and status tile once. Only four UVs change when power
// advances. The field can then be read in shadow, up close, or from the side.
function screenAtlas(locations) {
  const canvas = globalThis.document?.createElement('canvas');
  if (!canvas) return null;
  const w = 320, h = 128;
  canvas.width = w * locations.length;
  canvas.height = h * MODES.length;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  locations.forEach((location, column) => {
    MODES.forEach((mode, row) => {
      const idle = mode === 'idle';
      const ink = idle ? '#90aaa6' : mode === 'online' ? '#98e2b8' : location.accent;
      ctx.save();
      ctx.translate(column * w, row * h);
      ctx.fillStyle = idle ? '#172324' : '#152d2f';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = ink;
      ctx.fillRect(14, 13, 4, 17);
      ctx.font = 'bold 14px monospace';
      ctx.fillText('ASH EXCHANGE  /  ' + location.code, 26, 26);
      ctx.fillRect(14, 36, 291, 1);
      const extraction = location.id === 'extraction';
      const text = idle ? 'STANDBY' : mode === 'online'
        ? (extraction ? 'EVAC CLEAR' : 'LINK ONLINE')
        : (extraction ? 'EVAC READY' : 'LINK READY');
      ctx.font = 'bold 29px monospace';
      ctx.fillText(text, 13, 73);
      ctx.strokeStyle = idle ? '#4a6767' : ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 94; i++) {
        const step = i % 25;
        const wave = mode === 'ready' && step > 8 && step < 16 ? Math.sin((step - 9) * 0.88) * 10 : 0;
        const y = 100 - wave;
        if (i === 0) ctx.moveTo(15, y);
        else ctx.lineTo(15 + i * 2, y);
      }
      ctx.stroke();
      for (let bar = 0; bar < 7; bar++) {
        ctx.fillStyle = bar < (idle ? 1 : mode === 'online' ? 7 : 4) ? ink : '#405a59';
        ctx.fillRect(224 + bar * 11, 104 - bar * 2, 7, 5 + bar * 2);
      }
      ctx.restore();
    });
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export class RelayConsole {
  constructor(locations) {
    this.columns = locations.length;
    this.housing = buildHousing();
    this.finish = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.40, roughness: 0.60 });
    this.atlas = screenAtlas(locations);
    this.glass = new THREE.MeshBasicMaterial({ map: this.atlas, color: this.atlas ? 0xffffff : 0x749e94, toneMapped: false });
    this.screens = [];
  }

  install(station, column) {
    const chassis = new THREE.Mesh(this.housing, this.finish);
    chassis.receiveShadow = true;
    const screen = new THREE.PlaneGeometry(0.604, 0.243);
    this.screens[column] = screen;
    const display = new THREE.Mesh(screen, this.glass);
    display.rotation.x = FACE_TILT;
    display.position.set(0, 1.115, 0.36);
    station.add(chassis, display);
  }

  setMode(column, mode) {
    const row = MODES.indexOf(mode);
    const uv = this.screens[column].attributes.uv;
    // Inset the quad into the tile so mip filtering cannot pick up a neighbour.
    const u0 = (column + 0.012) / this.columns;
    const u1 = (column + 0.988) / this.columns;
    const v0 = 1 - (row + 0.976) / MODES.length;
    const v1 = 1 - (row + 0.024) / MODES.length;
    uv.setXY(0, u0, v1);
    uv.setXY(1, u1, v1);
    uv.setXY(2, u0, v0);
    uv.setXY(3, u1, v0);
    uv.needsUpdate = true;
  }

  dispose() {
    this.housing.dispose();
    this.finish.dispose();
    this.glass.dispose();
    this.atlas?.dispose();
    this.screens.forEach(screen => screen.dispose());
  }
}
