import * as THREE from 'three';

// THREE normally skins three vertices for every triangle in every ray query.
// Keep an indexed CPU copy of the current pose for the giraffe's long neck
// and legs. Hidden first-person models can be picked before their first draw.
export function attachSkinnedSurfacePicker(mesh) {
  const source = mesh.geometry;
  const position = source.getAttribute('position');
  const weights = source.getAttribute('skinWeight');
  const joints = source.getAttribute('skinIndex');
  const posed = new THREE.Float32BufferAttribute(new Float32Array(position.count * 3), 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', posed);
  geometry.setIndex(source.index);
  geometry.boundingSphere = mesh.boundingSphere;
  const surface = new THREE.Mesh(geometry, mesh.material);
  surface.matrixWorld = mesh.matrixWorld;
  const boneMatrices = mesh.skeleton.bones.map(() => new THREE.Matrix4());
  const transform = new THREE.Matrix4();
  const bounds = new THREE.Sphere();
  const toCenter = new THREE.Vector3();
  let initialized = false;

  function refresh() {
    let changed = !initialized;
    for (let i = 0; i < boneMatrices.length; i++) {
      transform.multiplyMatrices(mesh.bindMatrixInverse, mesh.skeleton.bones[i].matrixWorld)
        .multiply(mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix);
      if (!transform.equals(boneMatrices[i])) {
        boneMatrices[i].copy(transform);
        changed = true;
      }
    }
    if (!changed) return;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      let px = 0, py = 0, pz = 0;
      for (let j = 0; j < 4; j++) {
        const weight = weights.getComponent(i, j);
        if (!weight) continue;
        const m = boneMatrices[joints.getComponent(i, j)].elements;
        px += weight * (m[0] * x + m[4] * y + m[8] * z + m[12]);
        py += weight * (m[1] * x + m[5] * y + m[9] * z + m[13]);
        pz += weight * (m[2] * x + m[6] * y + m[10] * z + m[14]);
      }
      posed.setXYZ(i, px, py, pz);
    }
    geometry.computeBoundingBox();
    initialized = true;
  }

  mesh.raycast = (raycaster, hits) => {
    bounds.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld);
    // A nearby wall can end the shot well before the pose's bounding sphere.
    const { ray, near, far } = raycaster;
    toCenter.subVectors(bounds.center, ray.origin);
    const closest = THREE.MathUtils.clamp(toCenter.dot(ray.direction), near, far);
    if (toCenter.addScaledVector(ray.direction, -closest).lengthSq() > bounds.radius ** 2) return;
    refresh();
    const start = hits.length;
    surface.raycast(raycaster, hits);
    for (let i = start; i < hits.length; i++) hits[i].object = mesh;
  };
}
