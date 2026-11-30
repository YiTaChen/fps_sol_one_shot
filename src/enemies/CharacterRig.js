import * as THREE from 'three';
import { characterDefinition } from '../characters/Characters.js';
import { createDuckModel } from '../characters/DuckModel.js';
import { createEnemySoldier } from './EnemySoldier.js';

const aimVector = new THREE.Vector3();
const grip = new THREE.Vector3();
const inverse = new THREE.Quaternion();
const normalMatrix = new THREE.Matrix3();
const raycaster = new THREE.Raycaster();
const intersections = [];
const fallAxis = new THREE.Vector3();
const supportCache = new WeakMap();

// Samples on the convex hull suffice to ground a rigid mesh as it rolls.
// Each geometry is shared by its cast, so find these points once per asset.
function supportPoints(geometry) {
  const cached = supportCache.get(geometry);
  if (cached) return cached;
  const vertices = geometry.attributes.position.array;
  const indices = new Set();
  for (let i = 0; i < 66; i++) {
    const y = 1 - 2 * i / 65;
    const radius = Math.sqrt(1 - y * y);
    const angle = i * Math.PI * (3 - Math.sqrt(5));
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    let best = -Infinity;
    let index = 0;
    for (let j = 0; j < vertices.length; j += 3) {
      const dot = vertices[j] * x + vertices[j + 1] * y + vertices[j + 2] * z;
      if (dot > best) { best = dot; index = j; }
    }
    indices.add(index);
  }
  const points = new Float32Array(indices.size * 3);
  let next = 0;
  for (const index of indices) {
    points.set(vertices.subarray(index, index + 3), next);
    next += 3;
  }
  supportCache.set(geometry, points);
  return points;
}

function createDuckRig(id, assets, weaponId, definition) {
  const duck = createDuckModel(definition.id, assets.ducks);
  const body = definition.body;
  // A duck tucks its head as it crouches. Match both the crown and the eye
  // line, including the taller crest on the white plumage.
  const crouchedRatio = (body.crouchingHeight - body.crouchingEye)
    / (definition.modelHeight - body.standingEye);
  const root = new THREE.Group();
  root.name = id < 0 ? 'player-avatar' : `enemy-${definition.id}-${id}`;
  if (id >= 0) Object.assign(root.userData, { enemyId: id, enemyRoot: true });
  const bodyRoot = duck.root;
  root.add(bodyRoot);
  const surfaces = [];
  bodyRoot.traverse((part) => {
    if (!part.isMesh) return;
    surfaces.push(part);
    if (id >= 0) Object.assign(part.userData, { enemyId: id, enemyHitbox: true });
  });

  const fallSurfaces = surfaces.map((mesh) => ({ mesh, vertices: supportPoints(mesh.geometry) }));

  const rifle = new THREE.Group();
  rifle.name = 'equipped-weapon-mount';
  duck.body.add(rifle);
  let weapon;
  let weaponDetail = true;
  let weaponShadow = false;
  let detailTier = '';
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.84 * definition.modelScale, 22),
    new THREE.MeshBasicMaterial({ color: 0x070908, map: assets.contactMap, transparent: true, opacity: 0.34, depthWrite: false }),
  );
  shadow.name = 'duck-contact-shadow';
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.009;
  shadow.renderOrder = 1;
  root.add(shadow);
  const feet = [duck.leftFoot, duck.rightFoot];
  const footHome = feet.map((foot) => foot.position.clone());
  const headHome = duck.headAnchor.position.clone();
  let stride = id * 1.371;
  let aim = 0;
  let motion = 0;
  let recoil = 0;
  let crouch = 0;
  let elapsedFall = 0;

  function updateWeaponDetail() {
    if (!weapon) return;
    weapon.setDetail(weaponDetail);
    for (const part of weapon.root.children) {
      if (part.isMesh) part.castShadow = weaponShadow && !part.material.transparent;
    }
  }

  function poseWeapon(stance) {
    if (!weapon) return;
    const reload = Math.sin(Math.PI * (stance.reload ?? 0));
    const swing = Math.sin(Math.PI * (stance.swing ?? 0));
    const throwing = stance.throwProgress ?? 0;
    const oneWing = !weapon.supportGrip;
    // Aim from the shoulder, so lifting sights leaves space beside the bill.
    rifle.position.set(
      oneWing ? 0.44 : 0.13 + aim * 0.25,
      0.78 + aim * 0.16 - reload * 0.08 - (stance.draw ?? 0) * 0.08 + throwing * 0.22 + swing * 0.13,
      -0.61 - aim * 0.15 + recoil * 0.034 + Math.sin(throwing * Math.PI) * 0.14 - swing * 0.12,
    );
    rifle.rotation.set(
      -0.12 + aim * 0.16 + recoil * 0.08 + reload * 0.28 + throwing * 0.58,
      oneWing ? swing * 1.2 - 0.28 : 0.72 * (1 - aim),
      -0.06 - 0.10 * (1 - aim) - reload * 0.50, 'YXZ',
    );
    if (aim > 0.01 && (stance.aimPoint || stance.aimDirection)) {
      if (stance.aimPoint) {
        aimVector.copy(stance.aimPoint);
        duck.body.worldToLocal(aimVector).sub(rifle.position);
      } else {
        aimVector.copy(stance.aimDirection).applyQuaternion(duck.body.getWorldQuaternion(inverse).invert());
      }
      const weight = Math.min(1, aim * 1.8) * (1 - reload);
      const yaw = Math.atan2(-aimVector.x, -aimVector.z);
      const pitch = Math.atan2(aimVector.y, Math.hypot(aimVector.x, aimVector.z));
      rifle.rotation.y = THREE.MathUtils.lerp(rifle.rotation.y, THREE.MathUtils.clamp(yaw, -0.65, 0.65), weight);
      rifle.rotation.x = THREE.MathUtils.lerp(rifle.rotation.x, THREE.MathUtils.clamp(pitch, -1, 1) + recoil * 0.08, weight);
    }
    // Lower the receiver with a downward tilt so a long stock stays below the bill.
    if (weapon.pose === 'long') {
      rifle.position.y += 0.31 * Math.min(0, Math.sin(rifle.rotation.x));
    }
    rifle.updateMatrix();
    grip.copy(weapon.rightGrip).applyMatrix4(weapon.root.matrix).applyMatrix4(rifle.matrix);
    duck.setWingTarget(1, grip);
    if (weapon.supportGrip) {
      grip.copy(weapon.supportGrip).applyMatrix4(weapon.root.matrix).applyMatrix4(rifle.matrix);
      grip.y -= reload * 0.09;
      duck.setWingTarget(-1, grip);
    } else {
      duck.setWingTarget(-1, null);
    }
  }

  const rig = {
    root, bodyRoot, rifle,
    // The local envelope includes a bobbing bill, tail and extended wing at every yaw.
    hitRadius: 1.44 * definition.modelScale,
    deathSide: 0, lastGroundY: 0,
    get weaponId() { return weapon?.root.userData.weaponId; },
    setWeapon(item) {
      if (item === this.weaponId) return true;
      const next = assets.weapons.create(item);
      if (!next) return false;
      rifle.clear();
      weapon = next;
      rifle.add(next.root);
      next.root.updateMatrix();
      updateWeaponDetail();
      poseWeapon({});
      return true;
    },
    setGround(y) {
      root.position.y = y;
      this.lastGroundY = y;
    },
    setRenderDetail(near, high, detailedWeapon = near) {
      const tier = `${near}:${high}:${detailedWeapon}`;
      if (tier === detailTier) return;
      detailTier = tier;
      for (const mesh of surfaces) {
        mesh.castShadow = near && mesh.userData.smallShadowCaster !== false;
      }
      weaponDetail = detailedWeapon;
      weaponShadow = near && high && detailedWeapon;
      updateWeaponDetail();
    },
    setCorpseVisibility(visible) {
      bodyRoot.visible = Boolean(visible);
      shadow.visible = bodyRoot.visible;
    },
    faceDirection(direction, rate, dt) {
      const yaw = Math.atan2(-direction.x, -direction.z) - root.rotation.y;
      root.rotation.y += THREE.MathUtils.clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)), -rate * dt, rate * dt);
    },
    animate(dt, targetMotion = 0, targetAim = 0, firing = false, hit = 0, dead = false, stance = {}) {
      if (dead) {
        if (elapsedFall >= 1.05) return;
        elapsedFall += dt;
        const fall = THREE.MathUtils.smoothstep(elapsedFall, 0.08, 1.05);
        const side = this.deathSide < 0 ? -1 : 1;
        fallAxis.set(-0.87, 0, -0.49 * side).normalize();
        bodyRoot.quaternion.setFromAxisAngle(fallAxis, Math.PI * 0.49 * fall);
        // Settle the rounded hull using the small support set of each rigid part.
        bodyRoot.position.y = 0;
        root.updateWorldMatrix(true, true);
        let low = Infinity;
        for (const { mesh, vertices } of fallSurfaces) {
          const m = mesh.matrixWorld.elements;
          for (let i = 0; i < vertices.length; i += 3) {
            low = Math.min(low, vertices[i] * m[1] + vertices[i + 1] * m[5] + vertices[i + 2] * m[9] + m[13]);
          }
        }
        bodyRoot.position.y = root.position.y - low + 0.003;
        shadow.scale.set(1 + fall * 0.8, 1 + fall * 0.24, 1);
        return;
      }
      elapsedFall = 0;
      motion = THREE.MathUtils.damp(motion, targetMotion, 14, dt);
      aim = THREE.MathUtils.damp(aim, targetAim, 9, dt);
      recoil = THREE.MathUtils.damp(recoil, firing ? 1 : 0, 23, dt);
      crouch = THREE.MathUtils.damp(crouch, stance.crouch ?? 0, 16, dt);
      const speed = stance.speed ?? motion * 2.7;
      stride += dt * (1.45 + Math.min(16.8, speed * 5.1));
      const waddle = Math.sin(stride) * motion;
      const bob = Math.abs(Math.cos(stride)) * motion * 0.033;
      bodyRoot.position.y = 0;
      bodyRoot.quaternion.identity();
      duck.body.position.set(waddle * 0.026, bob + Math.sin(stride * 0.6) * 0.004, 0);
      duck.body.scale.y = THREE.MathUtils.lerp(1, crouchedRatio, crouch);
      duck.body.rotation.set(-motion * 0.055 + hit * 0.11 + (stance.sliding ? 0.17 : 0), waddle * 0.035, -waddle * 0.065 + hit * 0.04);
      // Counter the body's waddle with a small nod so the face stays readable.
      duck.headAnchor.position.copy(headHome);
      const eyeHeight = THREE.MathUtils.lerp(body.standingEye, body.crouchingEye, crouch);
      duck.headAnchor.position.y += (eyeHeight / duck.body.scale.y - body.standingEye) / definition.modelScale;
      duck.headAnchor.position.z -= Math.cos(2 * stride) * motion * 0.011;
      duck.headAnchor.rotation.set(motion * 0.017 - recoil * 0.033, -waddle * 0.012, waddle * 0.026);
      for (let i = 0; i < feet.length; i++) {
        const foot = feet[i];
        const step = Math.sin(stride + i * Math.PI) * motion;
        foot.position.copy(footHome[i]);
        foot.position.x -= step * 0.10 * (stance.strafe ?? 0);
        foot.position.y += Math.max(0, Math.cos(stride + i * Math.PI)) * motion * 0.105 + (stance.airborne ? 0.045 : 0);
        foot.position.z += step * 0.16 * (stance.forward ?? 1);
        foot.rotation.x = step * 0.24;
      }
      poseWeapon(stance);
      shadow.scale.set(1, 1, 1);
    },
    muzzleWorld(out = new THREE.Vector3()) { return (weapon?.muzzle ?? rifle).getWorldPosition(out); },
    eyeWorld(out) { return duck.eyeAnchor.getWorldPosition(out); },
    heldPosition(out = new THREE.Vector3()) { return (weapon?.root ?? rifle).getWorldPosition(out); },
    forward(out = new THREE.Vector3()) { return rifle.getWorldDirection(out).negate(); },
    raycastBody(origin, direction, distance) {
      root.updateWorldMatrix(true, true);
      raycaster.set(origin, direction);
      raycaster.far = distance;
      intersections.length = 0;
      const hit = raycaster.intersectObjects(surfaces, false, intersections)[0];
      intersections.length = 0;
      if (!hit) return null;
      hit.normal = hit.face.normal.clone().applyNormalMatrix(normalMatrix.getNormalMatrix(hit.object.matrixWorld));
      hit.hitZone = hit.object.userData.hitZone ?? 'torso';
      return hit;
    },
    dispose() {
      root.removeFromParent();
      rifle.clear();
      duck.dispose();
      shadow.geometry.dispose();
      shadow.material.dispose();
    },
  };
  rig.setWeapon(weaponId);
  rig.animate(0);
  return rig;
}

export function createCharacterRig(id, visualVariant, assets, weaponId = 'vesper', characterId = 'human') {
  const definition = characterDefinition(characterId);
  let rig;
  switch (definition.rig) {
    case 'human': rig = createEnemySoldier(id, visualVariant, assets, weaponId); break;
    case 'duck': rig = createDuckRig(id, assets, weaponId, definition); break;
    default: throw new RangeError(`Missing character rig for ${definition.rig}`);
  }
  rig.characterId = definition.id;
  rig.root.userData.characterId = definition.id;
  return rig;
}
