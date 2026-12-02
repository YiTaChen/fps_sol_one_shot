import * as THREE from 'three';
import { attachSkinnedSurfacePicker } from './SkinnedSurfacePicker.js';

const normalMatrix = new THREE.Matrix3();
const raycaster = new THREE.Raycaster();
const intersections = [];
const vertex = new THREE.Vector3();
const supportCache = new WeakMap();

// Samples on the convex hull suffice to ground a rigid mesh as it rolls.
// Each geometry is shared by its cast, so find these points once per asset.
function sampleHull(vertices) {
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
  return points;
}

function fallSupport(mesh) {
  const geo = mesh.geometry;
  if (mesh.isSkinnedMesh || mesh.morphTargetInfluences?.some(weight => weight > 0)) {
    // Animation freezes at impact. Capture the posed surface once, before
    // rolling the body, so a planted hoof or bent knee can stop the fall.
    const count = geo.attributes.position.count;
    const posed = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) mesh.getVertexPosition(i, vertex).toArray(posed, i * 3);
    return sampleHull(posed);
  }
  if (!supportCache.has(geo)) supportCache.set(geo, sampleHull(geo.attributes.position.array));
  return supportCache.get(geo);
}

// All animal avatars share picking, world weapon LOD, grounding and ownership.
export function createAnimalRigBase({ id, assets, definition, model, mount, hitRadius, shadowRadius, poseEquipment }) {
  const root = new THREE.Group();
  root.name = id < 0 ? 'player-avatar' : `enemy-${definition.id}-${id}`;
  if (id >= 0) Object.assign(root.userData, { enemyId: id, enemyRoot: true });
  const bodyRoot = model.root;
  root.add(bodyRoot);
  const surfaces = [];
  bodyRoot.traverse((part) => {
    if (!part.isMesh) return;
    if (definition.id === 'giraffe' && part.isSkinnedMesh) attachSkinnedSurfacePicker(part);
    surfaces.push(part);
    if (id >= 0) Object.assign(part.userData, { enemyId: id, enemyHitbox: true });
  });

  let fallSurfaces;

  const rifle = new THREE.Group();
  rifle.name = 'equipped-weapon-mount';
  mount.add(rifle);
  let weapon;
  let weaponDetail = true;
  let weaponShadow = false;
  let detailTier = '';
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(shadowRadius, 22),
    new THREE.MeshBasicMaterial({ color: 0x070908, map: assets.contactMap, transparent: true, opacity: 0.34, depthWrite: false }),
  );
  shadow.name = definition.rig + '-contact-shadow';
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.009;
  shadow.renderOrder = 1;
  root.add(shadow);
  function updateWeaponDetail() {
    if (!weapon) return;
    weapon.setDetail(weaponDetail);
    for (const part of weapon.root.children) {
      if (part.isMesh) part.castShadow = weaponShadow && !part.material.transparent;
    }
  }

  function settle(fall, axis) {
    if (!fallSurfaces) {
      root.updateWorldMatrix(true, true);
      fallSurfaces = surfaces.map(mesh => ({ mesh, vertices: fallSupport(mesh) }));
    }
    bodyRoot.quaternion.setFromAxisAngle(axis, Math.PI * .49 * fall);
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
  }
  const rig = {
    root, bodyRoot, rifle, hitRadius,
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
      poseEquipment(next);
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
      model.setRenderDetail?.(near);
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
    muzzleWorld(out = new THREE.Vector3()) { return (weapon?.muzzle ?? rifle).getWorldPosition(out); },
    eyeWorld(out) { return model.eyeAnchor.getWorldPosition(out); },
    sampleBodyTargets(points) {
      model.torsoAnchor.getWorldPosition(points[0]);
      model.neckAnchor.getWorldPosition(points[1]);
      model.eyeAnchor.getWorldPosition(points[2]);
    },
    heldPosition(out = new THREE.Vector3()) { return (weapon?.root ?? rifle).getWorldPosition(out); },
    forward(out = new THREE.Vector3()) { return rifle.getWorldDirection(out).negate(); },
    raycastBody(origin, direction, distance) {
      root.updateWorldMatrix(true, true);
      raycaster.set(origin, direction);
      raycaster.far = distance;
      intersections.length = 0;
      raycaster.intersectObjects(surfaces, false, intersections);
      // Air between the mane hairs is visible through the cutout material.
      const hit = intersections.find(({ object, face }) =>
        !Array.isArray(object.material) || !object.material[face.materialIndex].userData.cosmeticFur);
      intersections.length = 0;
      if (!hit) return null;
      hit.normal = hit.face.normal.clone().applyNormalMatrix(normalMatrix.getNormalMatrix(hit.object.matrixWorld));
      hit.hitZone = hit.object.userData.hitZone ?? 'torso';
      return hit;
    },
    dispose() {
      root.removeFromParent();
      rifle.clear();
      model.dispose();
      shadow.geometry.dispose();
      shadow.material.dispose();
    },
  };
  return {
    rig, shadow, settle,
    resetFall() { fallSurfaces = null; },
    get weapon() { return weapon; },
  };
}
