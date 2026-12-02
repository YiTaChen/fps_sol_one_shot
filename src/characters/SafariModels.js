import * as THREE from 'three';
import {
  acquireLionCoatMaterial, releaseLionCoatMaterial, acquireLionFringeMaterial,
  releaseLionFringeMaterial, createLionFaceMaterial,
} from './LionCoat.js';
import { giraffeHead, giraffeBitePoint, acquireGiraffeFaceMaterial, releaseGiraffeFaceMaterial, preloadGiraffeFace } from './GiraffeHead.js';
import { characterDefinition } from './Characters.js';
import { giraffeNeckBase, giraffeUpperNeck, giraffePoll } from './GiraffeBody.js';
import { flexLionHips } from './LionBody.js';
import { lionHead } from './LionHead.js';
import { sculptSpecies } from './SafariSpecies.js';

const standalone = new Map();
const down = new THREE.Vector3(0, -1, 0);
const lerp = THREE.MathUtils.lerp;
const coatURL = new URL('./art/giraffe-coat.webp', import.meta.url).href;
let decodedCoat, loadingCoat;

function loadGiraffeCoat() {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  if (!loadingCoat) {
    const image = new Image();
    image.decoding = 'async';
    image.src = coatURL;
    loadingCoat = image
      .decode()
      .then(() => (decodedCoat = image))
      .catch(() => {
        loadingCoat = null;
        return null;
      });
  }
  return loadingCoat;
}

export function preloadSafariCoat() {
  return Promise.all([loadGiraffeCoat(), preloadGiraffeFace()]);
}

// Start the coat textures alongside the main-menu assets.
preloadSafariCoat();

function resourceFor(cache, id, owners) {
  let shared = cache.get(id);
  if (shared) return shared;
  const material = id === 'lion' ? acquireLionCoatMaterial()
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 });
  shared = { id, geometry: sculptSpecies(id), material, instances: owners, released: false };
  if (id === 'lion') {
    shared.headMaterials = [material, acquireLionFringeMaterial(), createLionFaceMaterial(shared)];
    shared.distantHead = lionHead(true);
  }
  cache.set(id, shared);
  if (id === 'giraffe') {
    shared.headMaterials = acquireGiraffeFaceMaterial();
    shared.distantHead = giraffeHead(true);
    const install = (image) => {
      if (!image || shared.released) return;
      const texture = new THREE.Texture(image);
      texture.name = 'giraffe-coat';
      texture.flipY = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
      material.map = texture;
      material.needsUpdate = true;
    };
    if (decodedCoat) install(decodedCoat);
    else loadGiraffeCoat().then(install);
  }
  return shared;
}

function release(shared) {
  if (--shared.instances) return;
  shared.released = true;
  const { torso, tail, head, front, hind } = shared.geometry;
  for (const geo of [torso, tail, head, front.skin, front.opposite, front.foot, hind.skin, hind.opposite, hind.foot]) geo?.dispose();
  shared.distantHead.dispose();
  if (shared.id === 'lion') {
    const face = shared.headMaterials[2];
    face.map?.dispose();
    face.dispose();
    releaseLionFringeMaterial();
    releaseLionCoatMaterial();
  } else {
    releaseGiraffeFaceMaterial();
    shared.material.map?.dispose();
    shared.material.dispose();
  }
}

export function createSafariSharedAssets() {
  const cache = new Map();
  let closed = false;
  return {
    get(id) {
      if (closed) throw new Error('Safari assets have been released');
      return resourceFor(cache, id, 1);
    },
    dispose() {
      if (closed) return;
      closed = true;
      for (const shared of cache.values()) release(shared);
      cache.clear();
    },
  };
}

function joint(parent, name, x = 0, y = 0, z = 0, Node = THREE.Group) {
  const group = new Node();
  group.name = name;
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

// Physics can update transforms and pick a limb between render frames.
class LimbSkin extends THREE.SkinnedMesh {
  updateWorldMatrix(parents, children) {
    super.updateWorldMatrix(parents, children);
    this.bindMatrixInverse.copy(this.matrixWorld).invert();
  }
}

export function createSafariModel(id, assets) {
  if (id !== 'giraffe' && id !== 'lion') throw new RangeError('Unknown quadruped: ' + id);
  const definition = characterDefinition(id);
  const lion = id === 'lion',
    shared = assets ? assets.get(id) : resourceFor(standalone, id, 0),
    geo = shared.geometry;
  shared.instances++;
  const root = new THREE.Group();
  root.name = id;
  const chest = joint(root, id + '-pelvis', 0, 0, 0, lion ? THREE.Group : THREE.Bone);
  function part(parent, name, geometry, hitZone, material = shared.material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.hitZone = hitZone;
    parent.add(mesh);
    return mesh;
  }
  const neck = lion ? chest : joint(chest, 'giraffe-neck-base', ...giraffeNeckBase, THREE.Bone);
  const throat = lion ? chest : joint(neck, 'giraffe-upper-neck', 0,
    giraffeUpperNeck[1] - giraffeNeckBase[1], giraffeUpperNeck[2] - giraffeNeckBase[2], THREE.Bone);
  let trunk;
  if (lion) {
    trunk = part(chest, 'lion-coat', geo.torso, 'torso');
  } else {
    trunk = new LimbSkin(geo.torso, shared.material);
    trunk.name = 'giraffe-coat';
    trunk.userData.hitZone = 'torso';
    trunk.castShadow = trunk.receiveShadow = true;
    root.add(trunk);
    root.updateWorldMatrix(true, true);
    trunk.bind(new THREE.Skeleton([chest, neck, throat]), new THREE.Matrix4());
    // Includes the neck fully extended and folded forward under low cover.
    trunk.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.20, -.42), 1.82);
  }
  const head = lion ? joint(chest, 'lion-head', 0, 0.195, -0.90)
    : joint(throat, 'giraffe-head', 0, giraffePoll[1] - giraffeUpperNeck[1], giraffePoll[2] - giraffeUpperNeck[2]);
  const torsoAnchor = lion ? null : joint(chest, 'giraffe-upper-chest', 0, .092, -.265);
  const neckAnchor = lion ? null : joint(neck, 'giraffe-mid-neck', 0, .296, -.137);
  const face = part(head, lion ? 'face-and-mane' : 'face-ears-and-ossicones', geo.head, 'head', shared.headMaterials);
  // Distance only changes drawing detail. A shot at the same spot always
  // picks the same surface, including when the player uses a scope.
  face.raycast = function (raycaster, hits) {
    const drawn = this.geometry;
    this.geometry = geo.head;
    try {
      THREE.Mesh.prototype.raycast.call(this, raycaster, hits);
    } finally {
      this.geometry = drawn;
    }
  };
  const eyeAnchor = joint(head, 'eye-line', 0, lion ? 0.06 : 0.08, lion ? -0.172 : -0.042);
  const jawSocket = joint(head, 'jaw-socket', ...(lion ? [.087,-.055,-.223] : giraffeBitePoint));
  const tail = joint(chest, 'tail-root', 0, lion ? 0.125 : 0.086, lion ? 0.364 : 0.438);
  const tailHome = tail.position.clone();
  part(tail, 'tail-and-tuft', geo.tail, 'torso');

  const legs = [];
  for (const front of [true, false])
    for (const side of [-1, 1]) {
      const type = front ? geo.front : geo.hind;
      const name = (front ? 'fore' : 'hind') + (side < 0 ? '-left' : '-right');
      const zone = front && lion ? 'arm' : 'leg';
      const anchor = lion
        ? new THREE.Vector3(side * (front ? 0.146 : 0.120), front ? 0.115 : 0.076, front ? -0.625 : 0.209)
        : new THREE.Vector3(side * (front ? 0.127 : 0.122), front ? 0.005 : -0.014, front ? -0.345 : 0.262);
      const limb = new LimbSkin(side > 0 && type.opposite ? type.opposite : type.skin, shared.material);
      limb.name = name + '-leg';
      limb.userData.hitZone = zone;
      limb.castShadow = limb.receiveShadow = true;
      root.add(limb);
      const thigh = new THREE.Bone(),
        shin = new THREE.Bone();
      shin.position.y = -type.upperLength;
      limb.add(thigh);
      thigh.add(shin);
      const bones = [thigh, shin];
      let pastern, toes;
      if (type.pasternLength) {
        pastern = new THREE.Bone();
        pastern.position.y = -type.lowerLength;
        shin.add(pastern);
        toes = new THREE.Bone();
        toes.position.y = -type.pasternLength;
        pastern.add(toes);
        bones.push(pastern, toes);
      }
      limb.updateWorldMatrix(true, true);
      const skeleton = new THREE.Skeleton(bones);
      limb.bind(skeleton, new THREE.Matrix4());
      limb.boundingSphere = new THREE.Sphere(new THREE.Vector3(), type.upperLength + type.lowerLength + (type.pasternLength ?? 0) + 0.13);
      legs.push({
        front,
        side,
        anchor,
        type,
        limb,
        shin,
        pastern, toes,
        skeleton,
        foot: part(root, name + (lion ? '-paw' : '-hoof'), type.foot, zone),
        end: new THREE.Vector3(),
      });
    }

  const shoulder = new THREE.Vector3(),
    end = new THREE.Vector3(),
    knee = new THREE.Vector3(),
    direction = new THREE.Vector3();
  const bend = new THREE.Vector3(),
    delta = new THREE.Vector3(),
    aimPoint = new THREE.Vector3();
  const modelEye = new THREE.Vector3(), hock = new THREE.Vector3();
  const lowerQ = new THREE.Quaternion(), pasternQ = new THREE.Quaternion();
  let upright = 0,
    crouched = 0;
  function solve(leg, target, gripping = false) {
    const { type, anchor, side, front } = leg;
    shoulder.copy(anchor);
    if (lion && !front) flexLionHips(shoulder, upright);
    shoulder.applyQuaternion(chest.quaternion).add(chest.position);
    // Fold the feline wrist/hock independently of the elbow/stifle. A paw
    // resting on equipment has its wrist behind it, off the sightline.
    let endpoint = target;
    if (leg.pastern) {
      const inclination = lion
        ? (front ? lerp(.18, 1.73, gripping ? upright : 0) : lerp(.43, .31, upright))
        : (front ? .11 : .32) + .35 * THREE.MathUtils.smoothstep(target.y, .05, .21);
      hock.set(0, Math.cos(inclination), Math.sin(inclination))
        .multiplyScalar(type.pasternLength).add(target);
      endpoint = hock;
    }
    direction.subVectors(endpoint, shoulder);
    const distance = Math.max(0.001, direction.length());
    direction.multiplyScalar(1 / distance);
    const stretch = Math.max(1, distance / (type.upperLength + type.lowerLength - 0.001));
    const a = type.upperLength * stretch,
      b = type.lowerLength * stretch;
    const along = THREE.MathUtils.clamp((a * a - b * b + distance * distance) / (2 * distance), -a, a);
    const perpendicular = Math.sqrt(Math.max(0, a * a - along * along));
    bend.set(side * (front && lion ? 0.31 : 0.06), 0, front ? 1 : -1);
    if (gripping) bend.y = -0.52;
    bend.addScaledVector(direction, -bend.dot(direction)).normalize();
    knee.copy(shoulder).addScaledVector(direction, along).addScaledVector(bend, perpendicular);
    leg.limb.position.copy(shoulder);
    leg.limb.scale.setScalar(stretch);
    leg.limb.quaternion.setFromUnitVectors(down, delta.subVectors(knee, shoulder).normalize());
    lowerQ.setFromUnitVectors(down, delta.subVectors(endpoint, knee).normalize());
    leg.shin.quaternion.copy(leg.limb.quaternion).invert().multiply(lowerQ);
    if (leg.pastern) {
      pasternQ.setFromUnitVectors(down, delta.subVectors(target, hock).normalize());
      leg.pastern.quaternion.copy(lowerQ).invert().multiply(pasternQ);
      leg.pastern.scale.setScalar(1 / stretch);
    }
    leg.foot.position.copy(target);
    leg.foot.rotation.set(-0.25 * (gripping ? upright : 0), side * 0.07, -side * 0.12 * (gripping ? upright : 0));
    if (leg.toes) leg.toes.quaternion.copy(pasternQ).invert().multiply(leg.foot.quaternion);
  }

  function setPose({
    phase = 0,
    speed = 0,
    gaitSpeed = 0,
    stand = 0,
    crouch = 0,
    pitch = 0,
    yaw = 0,
    recoil = 0,
    forward = 1,
    strafe = 0,
    airborne = false,
    hit = 0,
  } = {}) {
    upright = lion ? THREE.MathUtils.clamp(stand, 0, 1) : 0;
    crouched = THREE.MathUtils.clamp(crouch, 0, 1);
    const motion = THREE.MathUtils.clamp(speed, 0, 1);
    const magnitude = Math.max(1, Math.hypot(forward, strafe));
    const travelForward = forward / magnitude,
      travelSide = strafe / magnitude;
    const step = Math.sin(phase),
      bob = (1 - Math.cos(2 * phase)) * 0.5 * motion;
    const hipZ = lion ? lerp(0.26, 0.126, upright) : .13;
    const torsoPitch = lion
      ? (1.07 - 0.225 * crouched) * upright + 0.050 * step * motion * (1 - upright)
      : 0.010 * step * motion;
    chest.rotation.set(
      torsoPitch + 0.045 * hit,
      0,
      step * motion * (lion ? 0.019 : 0.014) - 0.031 * travelSide * motion + 0.025 * hit,
    );
    chest.position.set(0, 0, hipZ);
    // With the neck folded under a lintel, keep the crown tucked as the
    // mouth-held weapon pivots to aim. The standing neck can nod freely.
    const look = THREE.MathUtils.clamp(pitch, -.75, .7);
    if (lion) {
      head.rotation.set(-torsoPitch - .1 * upright + (.09 + .14 * upright) * crouched + look * .32
        - .037 * recoil + .012 * step * motion, .015 * step * motion, .012 * step * motion);
    } else {
      // Counter-swing the poll during the lateral walk. At aim, turn the
      // neck in two stages; the jaw and equipment share the final head pose.
      const turn = THREE.MathUtils.clamp(yaw, -.57, .57);
      const low = crouched;
      neck.rotation.set(-.80*low + look*(-.052+.017*low) + .020*step*motion, turn*.22, -.012*step*motion, 'YXZ');
      throat.rotation.set(-.50*low + look*(.108-.048*low) - .027*step*motion, turn*.37, .006*step*motion, 'YXZ');
      const pollPitch = .12*low + look*(.80-.42*low) - .033*recoil - .019*step*motion;
      head.rotation.set(pollPitch-torsoPitch-neck.rotation.x-throat.rotation.x, turn*.41, -.008*step*motion, 'YXZ');
    }
    // Match the authored camera eye line while knees compress and neck pivots.
    const eye = lion
      ? lerp(lerp(0.9, 0.74, crouched), lerp(1.47, 1.03, crouched), upright)
      : lerp(definition.body.standingEye, definition.body.crouchingEye, crouched) / definition.modelScale;
    modelEye.copy(eyeAnchor.position).applyQuaternion(head.quaternion).add(head.position);
    if (!lion) modelEye.applyQuaternion(throat.quaternion).add(throat.position)
      .applyQuaternion(neck.quaternion).add(neck.position);
    modelEye.applyQuaternion(chest.quaternion);
    chest.position.y = eye - modelEye.y + bob * (lion ? 0.033 : lerp(0.019, 0.008, crouched));
    if (lion) {
      trunk.morphTargetInfluences[0] = upright;
      flexLionHips(tail.position.copy(tailHome), upright);
    }
    tail.rotation.set(
      lion ? -torsoPitch - 0.62 * upright - 0.28 * motion - 0.15 * crouched : 0.09 * step * motion,
      Math.sin(phase * 0.72 + 0.6) * (0.1 + 0.24 * motion),
      0,
    );

    const smoothGait = THREE.MathUtils.smoothstep(gaitSpeed, 2.8, 5.6);
    for (const leg of legs) {
      const { front, side } = leg;
      // The giraffe walks with lateral pairs, the lion bounds from its
      // hindquarters. Offset the feet within each pair for weight transfer.
      const lateral = side > 0 ? Math.PI : 0;
      const walkOffset = lateral + (front ? 0 : .92);
      const gallopOffset = (front ? 0 : Math.PI + .12) + (side > 0 ? .86 : 0);
      const offset = lion
        ? lerp(walkOffset, gallopOffset, smoothGait)
        : lateral + (front ? .42 : 0);
      const gaitPhase = lion ? phase + lerp(offset, side > 0 ? Math.PI : 0, upright) : phase + offset;
      const swing = Math.sin(gaitPhase),
        advance = Math.cos(gaitPhase);
      const stanceZ = lion ? (front ? -0.404 : 0.452) : front ? -.241 : .460;
      end.set(side * (lion ? (front ? 0.157 : 0.17) : front ? 0.126 : 0.131), 0.051, stanceZ);
      if (lion && !front) end.z = lerp(stanceZ, 0.175, upright);
      if (!lion) {
        // Brace the feet as the long neck folds forward under cover.
        end.x += side * (front ? .046 : .026) * crouched;
        end.z += (front ? -.058 : .027) * crouched;
      }
      const travel = (lion ? lerp(.295 + .11 * smoothGait, .145, upright) : .235) * motion;
      end.z += advance * travel * travelForward;
      // Track the contact opposite the direction of motion while planted.
      // Limit crossover as the inside foot steps sideways under the body.
      const across = -advance * travel * travelSide;
      end.x += side * Math.max(-0.09, side * across);
      if (airborne) {
        end.y += front ? 0.074 : 0.095;
        end.z += front ? 0.043 : -0.026;
      }
      end.y += Math.max(0, swing) * motion * (lion ? lerp(0.133, 0.069, upright) : .102);
      if (lion && front) {
        aimPoint.set(side * 0.142, lerp(0.94, 0.67, crouched), -0.16);
        end.lerp(aimPoint, upright);
      }
      leg.end.copy(end);
      solve(leg, end, lion && front && upright > 0.4);
    }
  }

  function setForepaws(rightTarget, leftTarget) {
    if (!lion || upright <= 0) return;
    for (const leg of legs) {
      if (!leg.front) continue;
      const target = leg.side > 0 ? rightTarget : leftTarget;
      if (!target) continue;
      // The visible pad sits against the grip, with the wrist just behind it.
      end.copy(target);
      end.z += 0.061;
      end.y += 0.01;
      const reach =
        leg.side > 0
          ? THREE.MathUtils.smoothstep(upright, 0.02, 0.4)
          : THREE.MathUtils.smoothstep(upright, 0.28, 0.78);
      aimPoint.copy(leg.end).lerp(end, reach);
      solve(leg, aimPoint, true);
    }
  }

  // Bind the legs in sculpt space, then apply the shared world scale to the
  // whole animal, including its skin, eyes, mouth and planted feet.
  root.scale.setScalar(definition.modelScale);
  setPose();
  let disposed = false;
  return {
    root,
    chest,
    head,
    eyeAnchor,
    jawSocket,
    torsoAnchor,
    neckAnchor,
    setPose,
    setForepaws,
    setRenderDetail(near) {
      face.geometry = near ? geo.head : shared.distantHead;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      legs.forEach((leg) => leg.skeleton.dispose());
      trunk.skeleton?.dispose();
      release(shared);
      if (!assets && shared.released) standalone.delete(id);
    },
  };
}
