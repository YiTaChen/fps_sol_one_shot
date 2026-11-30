import * as THREE from 'three';

const RIGHT = new THREE.Vector3(1, 0, 0);
let sharedWings = null;
let owners = 0;

// The whole wing bends smoothly from the shoulder into its grip. Its sleeve
// anchor can move during inspection while the overlapping coverts and tip
// stay against the equipped item. The same two meshes serve every weapon.
function wingPose(arm, side, pose) {
  const origin = new THREE.Vector3(0, 0, -0.92 * arm.length)
    .applyQuaternion(arm.orientation).add(arm.position);
  // These are shoulder positions in the equipment grip's local space. Each
  // pose is lofted around its own curved centreline, including the normals.
  if (pose === 'inspection') {
    if (side < 0) origin.set(-0.79, -0.57, 0.065);
    else origin.set(-0.35, -0.48, 0.63);
  } else if (pose === 'aim') {
    origin.x += side * 0.09;
    origin.y -= 0.12;
  }
  const wrist = arm.cuff.position;
  const tipX = side < 0 ? -0.042 : 0.036;
  const bend = origin.clone().lerp(wrist, 0.53);
  bend.x += side * 0.021;
  const approach = wrist.clone().lerp(bend, 0.30);
  approach.y -= 0.020;
  const curve = new THREE.CatmullRomCurve3([origin, bend, approach, wrist,
    new THREE.Vector3(tipX, -0.050, 0.013), new THREE.Vector3(tipX, 0.002, -0.072)]);
  const positions = [], colors = [], indices = [];
  const across = new THREE.Vector3(), normal = new THREE.Vector3(), p = new THREE.Vector3();

  const addRing = (t, center, tangent, width, thickness, shade, sides, primaries) => {
    across.crossVectors(tangent, RIGHT).normalize();
    normal.crossVectors(across, tangent).normalize();
    for (let i = 0; i < sides; i++) {
      const angle = i * 2 * Math.PI / sides;
      // Two feather edges fan out along the folded wing. Shape and colour
      // share the same contours through hip, inspection and aiming poses.
      const span = Math.sin(angle);
      const fan = 0.13 + 0.58 * t;
      const edge = primaries ? (1 - THREE.MathUtils.smoothstep(Math.abs(Math.abs(span) - fan), 0.01, 0.22))
        * THREE.MathUtils.smoothstep(t, 0.13, 0.34) * (1 - THREE.MathUtils.smoothstep(t, 0.72, 0.94)) : 0;
      p.copy(center).addScaledVector(normal, thickness * Math.cos(angle) * (1 - 0.14 * edge))
        .addScaledVector(across, width * Math.sin(angle));
      positions.push(p.x, p.y, p.z);
      const tone = shade + 0.050 * t + 0.047 * Math.cos(angle) * side - 0.16 * edge;
      colors.push(tone, tone, tone);
    }
  };
  const loft = (track, rings, sides, sample, primaries = false) => {
    const base = positions.length / 3;
    const center = new THREE.Vector3(), tangent = new THREE.Vector3();
    for (let row = 0; row <= rings; row++) {
      const t = row / rings;
      const [width, thickness, shade] = sample(t);
      track.getPointAt(t, center);
      track.getTangentAt(t, tangent);
      addRing(t, center, tangent, width, thickness, shade, row === 0 || row === rings ? 1 : sides, primaries);
    }
    const end = positions.length / 3 - 1;
    for (let i = 0; i < sides; i++) {
      const a = base + 1 + i, b = base + 1 + (i + 1) % sides;
      indices.push(base, b, a);
      for (let j = 0; j < rings - 2; j++) {
        const n = j * sides;
        indices.push(a + n, b + n, a + n + sides, b + n, b + n + sides, a + n + sides);
      }
      indices.push(a + (rings - 2) * sides, b + (rings - 2) * sides, end);
    }
  };

  loft(curve, 32, 22, (t) => {
    const envelope = Math.pow(Math.sin(Math.PI * t), 0.50);
    const shoulderWidth = 1 - THREE.MathUtils.smoothstep(t, 0.30, 0.88);
    return [envelope * (0.073 + 0.032 * shoulderWidth),
      envelope * (0.038 + 0.027 * shoulderWidth),
      0.92];
  }, true);

  // The two small coverts taper towards the leading plume, giving the folded
  // wing its asymmetrical scallop without a thumb or individual fingers.
  for (const [inset, width, thickness, shade] of [[0, 0.029, 0.018, 0.93], [0.024, 0.024, 0.014, 0.91]]) {
    const covert = new THREE.CatmullRomCurve3([
      new THREE.Vector3(tipX * 0.83, -0.097, 0.042 + inset * 0.3),
      new THREE.Vector3(tipX + side * 0.005, -0.047, 0.019 + inset * 0.62),
      new THREE.Vector3(tipX - side * 0.002, 0.005 - inset * 0.27, -0.048 + inset),
    ]);
    loft(covert, 14, 16, (t) => {
      const profile = Math.pow(Math.sin(t * Math.PI), 0.51);
      return [width * profile, thickness * profile, shade];
    });
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function wingGeometry(arm, side) {
  const shape = wingPose(arm, side, 'hip');
  const targets = ['inspection', 'aim'].map((pose) => wingPose(arm, side, pose));
  shape.morphAttributes.position = targets.map((target) => target.attributes.position);
  shape.morphAttributes.normal = targets.map((target) => target.attributes.normal);
  return shape;
}

function plumeMaterial(name, color) {
  return new THREE.MeshStandardMaterial({ name, color, roughness: 0.58, metalness: 0, vertexColors: true });
}

export function bindFirstPersonWings(forearms) {
  if (!sharedWings) {
    sharedWings = {
      shapes: forearms.map((arm, i) => wingGeometry(arm, i === 0 ? 1 : -1)),
      yellow: plumeMaterial('Buttercup plumage', 0xffcc45),
      white: plumeMaterial('Ivory plumage', 0xf2f4ee),
    };
  }
  owners++;
  const original = forearms.map(({ glove, sleeve }) => ({
    geometry: glove.geometry, material: glove.material, layers: sleeve.layers.mask,
  }));
  let visible = false;
  const set = (character) => {
    const material = character === 'yellow-duck' ? sharedWings.yellow
      : character === 'white-duck' ? sharedWings.white : null;
    visible = Boolean(material);
    forearms.forEach(({ glove, sleeve, cuff }, i) => {
      const geometry = visible ? sharedWings.shapes[i] : original[i].geometry;
      if (glove.geometry !== geometry) {
        glove.geometry = geometry;
        if (visible) glove.updateMorphTargets();
        else {
          glove.morphTargetInfluences = undefined;
          glove.morphTargetDictionary = undefined;
        }
      }
      glove.material = material || original[i].material;
      sleeve.layers.mask = visible ? 0 : original[i].layers;
      cuff.visible = !visible;
    });
  };
  return {
    set,
    pose(inspection, ads) {
      if (!visible) return;
      for (const { glove } of forearms) {
        glove.morphTargetInfluences[0] = inspection;
        glove.morphTargetInfluences[1] = ads * (1 - inspection);
      }
    },
    dispose() {
      set('human');
      if (--owners !== 0) return;
      sharedWings.shapes.forEach((shape) => shape.dispose());
      sharedWings.yellow.dispose();
      sharedWings.white.dispose();
      sharedWings = null;
    },
  };
}
