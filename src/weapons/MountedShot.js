import * as THREE from 'three';

const toMuzzle = new THREE.Vector3();
const target = new THREE.Vector3();

// An outstretched jaw or paw can move its muzzle past the near face of cover.
// Trace from the body first and keep the shot on the shooter's side of the hit.
export function muzzleObstruction(physics, body, muzzle, ignore) {
  const length = toMuzzle.subVectors(muzzle, body).length();
  if (length < .001 || !physics?.raycast) return null;
  toMuzzle.divideScalar(length);
  const hit = physics.raycast(body, toMuzzle, length, 0xffffffff, ignore);
  if (hit) muzzle.copy(body).addScaledVector(toMuzzle, Math.max(0, hit.distance - .012));
  return hit;
}

export function aimMountedShot(physics, eye, sight, muzzle) {
  const block = muzzleObstruction(physics, eye, muzzle);
  if (block) {
    sight.copy(toMuzzle);
  } else {
    const aimHit = physics?.raycast?.(eye, sight, 100);
    target.copy(eye).addScaledVector(sight, aimHit?.distance ?? 100);
    target.sub(muzzle);
    // Keep the bore facing forward when the crosshair grazes a nearer edge.
    if (target.dot(sight) > .08) sight.copy(target).normalize();
  }
  eye.copy(muzzle);
}
