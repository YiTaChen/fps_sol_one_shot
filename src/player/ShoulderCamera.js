import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const MIN_CLEARANCE = 0.92;
const BOOM = new THREE.Vector3(1.25, 0.22, 2.85);
const BOOM_LENGTH = BOOM.length();
const FOOTPRINT = [[0, 0], [-0.10, 0.13], [0.10, 0.13], [-0.10, -0.13], [0.10, -0.13]];

/** Calculates a presentation camera while the eye camera still drives aiming. */
export class ShoulderCamera {
  constructor(camera, physics) {
    this.camera = camera;
    this.physics = physics;
    this.eye = new THREE.Vector3();
    this.pivot = new THREE.Vector3();
    this.eyeRotation = new THREE.Quaternion();
    this.aim = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.offset = new THREE.Vector3();
    this.alternate = new THREE.Vector3();
    this.across = new THREE.Vector3();
    this.rayOrigin = new THREE.Vector3();
    this.side = 1;
    this.active = false;
  }

  clearance(direction, yaw, side, length, lift) {
    direction.set(side * BOOM.x, lift, BOOM.z).applyAxisAngle(UP, yaw).normalize();
    this.across.crossVectors(UP, direction).normalize();
    let clearance = length;
    for (const [across, height] of FOOTPRINT) {
      this.rayOrigin.copy(this.pivot).addScaledVector(this.across, across);
      this.rayOrigin.y += height;
      const hit = this.physics.raycast(this.rayOrigin, direction, length + 0.15);
      if (hit) clearance = Math.min(clearance, hit.distance - 0.18);
    }
    return clearance;
  }

  prepare(player) {
    const { camera } = this;
    this.eye.copy(camera.position);
    this.eyeRotation.copy(camera.quaternion);
    camera.getWorldDirection(this.aim);
    const aimHit = this.physics.raycast(this.eye, this.aim, 100);
    this.target.copy(this.eye).addScaledVector(this.aim, Math.max(0.65, aimHit?.distance ?? 100));

    const bodyScale = player.bodyScale ?? 1;
    const scale = Math.sqrt(bodyScale);
    // A long neck raises the eye almost two metres above an operator's.
    // Give the giraffe room down to its hind hooves at level aim.
    const giraffe = player.character?.id === 'giraffe';
    this.pivot.copy(this.eye);
    if (giraffe) {
      this.pivot.sub(player.headOffset);
      this.pivot.y -= player.eyeHeight * .14;
    }
    const length = BOOM_LENGTH * (giraffe ? bodyScale : scale);
    const lift = giraffe ? 0 : BOOM.y;
    const minimum = MIN_CLEARANCE * scale;
    let clearance = this.clearance(this.offset, player.yaw, this.side, length, lift);
    if (clearance < length * 0.70) {
      const other = this.clearance(this.alternate, player.yaw, -this.side, length, lift);
      // Keep a usable shoulder until changing sides gives noticeably more room.
      if (other >= minimum && (clearance < minimum || other > clearance + 0.35 * scale)) {
        this.side *= -1;
        this.offset.copy(this.alternate);
        clearance = other;
      }
    }
    this.active = clearance >= minimum;
    if (!this.active) return false;
    camera.position.copy(this.pivot).addScaledVector(this.offset, clearance);
    camera.lookAt(this.target);
    camera.updateMatrixWorld();
    return true;
  }

  restore() {
    this.camera.position.copy(this.eye);
    this.camera.quaternion.copy(this.eyeRotation);
    this.camera.updateMatrixWorld();
  }
}
