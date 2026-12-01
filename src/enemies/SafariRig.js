import * as THREE from 'three';
import { createSafariModel } from '../characters/SafariModels.js';
import { createAnimalRigBase } from './AnimalRigBase.js';
import { createBiteGrip } from '../weapons/SafariGrips.js';

const aim = new THREE.Vector3();
const eye = new THREE.Vector3();
const rightPaw = new THREE.Vector3();
const leftPaw = new THREE.Vector3();
const drawn = new THREE.Vector3();
const stowed = new THREE.Vector3();
const turn = new THREE.Quaternion();
const carried = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, 'YXZ');
const carryAngle = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.10, -Math.PI + .08, -.17, 'YXZ'));
const stockedCarryAngle = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.10, -Math.PI - .13, -.17, 'YXZ'));
const outsideShoulder = new THREE.Quaternion().setFromEuler(new THREE.Euler(.12, -Math.PI/2, -.26, 'YXZ'));
const fromFlank = new THREE.Quaternion();
const fallAxis = new THREE.Vector3();
const alongPad = new THREE.Vector3(1, 0, 0);
const biteEnd = new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;

// Work in the model's coordinates so that the grip can travel between a point
// on the moving trunk and the forepaws without reparenting or snapping.
export function createSafariRig(id, assets, weaponId, definition) {
  const model = createSafariModel(definition.id, assets.safari);
  const giraffe = definition.id === 'giraffe';
  const modelScale = definition.modelScale;
  const bite = giraffe ? createBiteGrip() : null;
  let stand = 0, stride = id * 1.37, motion = 0, recoil = 0, crouch = 0, elapsedFall = 0;
  let aimWeight = 0;
  let lastStance = {};
  const base = createAnimalRigBase({id, assets, definition, model, mount: model.root,
    // Include the forward reach of the face when the neck folds to crouch.
    hitRadius: 1.47 * modelScale,
    shadowRadius: (giraffe ? .69 : .64) * modelScale,
    poseEquipment(next) {
      if (bite) {
        // Cancel the equipment's individual display scale for the bite pad.
        bite.root.scale.setScalar(1 / next.scale);
        next.root.add(bite.root);
      }
      poseWeapon(lastStance);
    },
  });
  const { rig } = base;
  const { bodyRoot, rifle } = rig;
  // The jaw socket follows the animal's proportions. The issued equipment
  // keeps its world dimensions, including its receiver and muzzle offsets.
  rifle.scale.setScalar(1 / modelScale);

  function poseWeapon(stance) {
    const weapon = base.weapon;
    if (!weapon) return;
    const reload = Math.sin(Math.PI * (stance.reload ?? 0));
    const swing = Math.sin(Math.PI * (stance.swing ?? 0));
    const throwing = Math.sin(Math.PI * (stance.throwProgress ?? 0));
    const compact = weapon.pose === 'throwable' || weapon.pose === 'melee';
    const point = giraffe ? model.jawSocket : model.eyeAnchor;
    bodyRoot.worldToLocal(point.getWorldPosition(eye));
    let yaw = 0, pitch = stance.pitch ?? 0;
    if (stance.aimPoint || stance.aimDirection) {
      if (stance.aimPoint) bodyRoot.worldToLocal(aim.copy(stance.aimPoint)).sub(eye);
      else aim.copy(stance.aimDirection).applyQuaternion(bodyRoot.getWorldQuaternion(turn).invert());
      yaw = clamp(Math.atan2(-aim.x, -aim.z), -.48, .48);
      pitch = Math.atan2(aim.y, Math.hypot(aim.x, aim.z));
    }
    pitch = clamp(pitch, -.90, .93);
    if (giraffe) {
      rifle.position.copy(eye);
      rifle.rotation.set(pitch * aimWeight - .10 * (1 - aimWeight) + .06 * recoil
        + .22 * reload + .5 * throwing, yaw * aimWeight + .30 * swing,
      -.11 - .19 * reload - .32 * swing, 'YXZ');
      // A small transverse leather pad fits between the lips. The renderer
      // rotates the equipment about this contact while the four hooves walk.
      const offset = weapon.pose === 'throwable' ? .185 : weapon.pose === 'melee' ? .115
        : weapon.pose === 'long' ? .166 : .140;
      weapon.root.position.set(offset, compact ? -.062 : -.098, compact ? -.025 : -.058);
      bite.root.position.copy(weapon.root.position).multiplyScalar(-1 / weapon.scale);
      biteEnd.copy(weapon.root.position);
      biteEnd.y += .023;
      bite.root.scale.x = biteEnd.length() / (.145 * weapon.scale);
      bite.root.quaternion.setFromUnitVectors(alongPad, biteEnd.normalize());
      weapon.root.updateMatrix();
      return;
    }

    const longStock = weapon.pose === 'long';
    stowed.set(.263, .036, longStock ? -.145 : -.175);
    model.chest.localToWorld(stowed);
    bodyRoot.worldToLocal(stowed);
    model.chest.getWorldQuaternion(carried);
    carried.premultiply(bodyRoot.getWorldQuaternion(turn).invert()).multiply(longStock ? stockedCarryAngle : carryAngle);

    // The rifle clears the outside of the mane and shoulder on its way to
    // the chest; the reverse path returns it to the same keeper on the flank.
    const transfer = THREE.MathUtils.smoothstep(stand, .40, .95);
    const reach = Math.sin(Math.PI * transfer);
    const tilt = pitch * aimWeight;
    const raisedMuzzle = Math.max(0, Math.sin(tilt));
    const shoulderOffset = compact ? .232 : longStock ? .193 : .157;
    const chestDrop = longStock ? .550 : weapon.supportGrip ? .510 : .425;
    drawn.set(shoulderOffset + raisedMuzzle * .060,
      eye.y - chestDrop - .11 * reload + Math.min(0, Math.sin(tilt)) * .26 + .07 * swing,
      eye.z + (compact ? .012 : -.022) - .045 * aimWeight - raisedMuzzle * .14 + .04 * recoil);
    rifle.position.lerpVectors(stowed, drawn, transfer);
    rifle.position.x += reach * (longStock ? .345 : .21);
    rifle.position.y -= reach * (longStock ? .175 : .088);
    euler.set(-.09 + tilt + .08 * recoil + .26 * reload + .4 * throwing,
      yaw * aimWeight + .31 * (1 - aimWeight) + .85 * swing, -.05 - .35 * reload - .28 * swing, 'YXZ');
    // Swing around the outside shoulder even when looking steeply down. A
    // direct 180-degree turn can take its shortest arc through the haunch.
    fromFlank.copy(carried).slerp(outsideShoulder, transfer);
    turn.setFromEuler(euler).slerp(outsideShoulder, 1 - transfer);
    rifle.quaternion.copy(fromFlank).slerp(turn, transfer);
    rifle.updateMatrix();
    rightPaw.copy(weapon.rightGrip).applyMatrix4(weapon.root.matrix).applyMatrix4(rifle.matrix);
    if (weapon.supportGrip) {
      leftPaw.copy(weapon.supportGrip).applyMatrix4(weapon.root.matrix).applyMatrix4(rifle.matrix);
      leftPaw.y -= reload * .05;
    }
    model.setForepaws(rightPaw, weapon.supportGrip ? leftPaw : null);
  }

  rig.animate = function (dt, targetMotion = 0, targetAim = 0, firing = false, hit = 0, dead = false, stance = {}) {
    if (dead) {
      if (elapsedFall >= .96) return;
      elapsedFall += dt;
      const fall = THREE.MathUtils.smoothstep(elapsedFall, .02, .96);
      fallAxis.set(-.16, 0, this.deathSide < 0 ? -1 : 1).normalize();
      base.settle(fall, fallAxis);
      return;
    }
    lastStance = stance;
    if (elapsedFall) base.resetFall();
    elapsedFall = 0;
    stand = giraffe ? 0 : clamp(stance.lionReady ?? 0, 0, 1);
    motion = THREE.MathUtils.damp(motion, targetMotion, 16, dt);
    aimWeight = THREE.MathUtils.damp(aimWeight, targetAim, 15, dt);
    recoil = THREE.MathUtils.damp(recoil, firing ? 1 : 0, 25, dt);
    // Physics already blends a giraffe through the doorway. Use that exact
    // position even when the mouth is sampled between rendered frames.
    crouch = stance.crouchBlend ?? THREE.MathUtils.damp(crouch, stance.crouch ?? 0, 18, dt);
    stride += dt * (1.2 + Math.min(19, (stance.speed ?? 3 * motion) * (giraffe ? 3.8 : 3.3))) / modelScale;
    bodyRoot.position.y = 0;
    bodyRoot.quaternion.identity();
    model.setPose({phase: stride, speed: motion, gaitSpeed: stance.speed ?? 0, stand, crouch, pitch: stance.pitch ?? 0,
      recoil, forward: stance.forward ?? 1, strafe: stance.strafe ?? 0, airborne: stance.airborne, hit});
    poseWeapon(stance);
    base.shadow.scale.set(.81, 1.22 - .27 * stand, 1);
  };
  if (bite) {
    const release = rig.dispose;
    rig.dispose = () => { bite.dispose(); release(); };
  }
  rig.setWeapon(weaponId);
  rig.animate(0);
  return rig;
}
