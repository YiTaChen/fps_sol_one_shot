import * as THREE from 'three';
import { giraffeMuzzle, giraffeBitePoint, acquireGiraffeFaceMaterial, releaseGiraffeFaceMaterial } from '../characters/GiraffeHead.js';
import { loft as sculptLoft } from '../characters/SafariSculpt.js';
import { acquireLionCoatMaterial, releaseLionCoatMaterial, lionSurface } from '../characters/LionCoat.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function paint(geometry, hex) {
  geometry.deleteAttribute('uv');
  const color = new THREE.Color(hex);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function oval(hex, x, y, z, rx, ry, rz, tilt = 0, roll = 0) {
  const geo = new THREE.SphereGeometry(1, 20, 14);
  geo.scale(rx, ry, rz);
  geo.rotateX(tilt);
  geo.rotateZ(roll);
  geo.translate(x, y, z);
  return paint(geo, hex);
}

// Cross sections follow the wrist back from the paw towards the camera.
// The near end reaches below the frame when seen over the sights.
function loft(rows, hex) {
  const sides = 32;
  const vertices = [], indices = [];
  const path = new THREE.CatmullRomCurve3(rows.map(([x,y,z]) => new THREE.Vector3(x,y,z)));
  const sections = new THREE.CatmullRomCurve3(rows.map(([, , ,w,h], i) => new THREE.Vector3(w,h,i)), false, 'catmullrom', .35);
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const center = path.getPoint(t);
    const radius = sections.getPoint(t);
    for (let j = 0; j < sides; j++) {
      const angle = Math.PI * 2 * j / sides;
      vertices.push(center.x + Math.cos(angle) * radius.x, center.y + Math.sin(angle) * radius.y, center.z);
      if (i === 24) continue;
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return paint(geo, hex);
}

function join(parts) {
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

function paw(side) {
  const fur = 0xb89366, buff = 0xd3bb94;
  // In the drawn stance the folded wrist rises to the metacarpal pad.
  // Four compact digits curl over the item, with the outer two set back.
  const wrist = loft([
    [.020,-.005,-.056,.012,.011], [.022,-.006,-.036,.041,.040],
    [.024,-.018,-.003,.066,.057], [.024,-.033,.029,.062,.055],
    [.029,-.050,.061,.047,.041], [.050,-.074,.102,.048,.052],
    [.085,-.112,.164,.054,.063], [.125,-.155,.226,.058,.067],
    [.160,-.207,.296,.065,.070], [.178,-.259,.354,.051,.053],
    [.186,-.289,.390,.002,.003],
  ], fur);
  const colors = wrist.attributes.color, normals = wrist.attributes.normal;
  const upper = new THREE.Color(0xad895f), underside = new THREE.Color(buff), tint = new THREE.Color();
  for (let i = 0; i < colors.count; i++) {
    const inner = THREE.MathUtils.smoothstep(-normals.getX(i) - .35 * normals.getY(i), -.35, 1);
    tint.copy(upper).lerp(underside, .62 * inner);
    colors.setXYZ(i, tint.r, tint.g, tint.b);
  }
  const hair = {flow:[-.38,.49,-1]};
  const parts = [lionSurface(wrist,'coat',hair)];
  for (const [i,z] of [-.046,-.016,.015,.044].entries()) {
    const outer = i === 0 || i === 3;
    const y = (outer ? .022 : .032) - .002 * i;
    const x = .004 + (outer ? .006 : -.004);
    // In dorsal view each toe grows out of the same metacarpus. The
    // metacarpophalangeal joints stay buried under the continuous coat.
    const digit = sculptLoft([
      [x+.041,y-.030,z+.001,.009,.012],[x+.036,y-.019,z,.016,.017],
      [x+.022,y-.007,z-.001,.019,.018],[x+.004,y+.001,z-.003,.018,.017],
      [x-.011,y-.001,z-.008,.017,.016],[x-.022,y-.008,z-.014,.013,.013],
      [x-.025,y-.014,z-.019,.007,.008],[x-.026,y-.017,z-.019,.003,.003],
    ], i===3 ? 0xb99770 : 0xc0a079, {axis:[0,0,1],sides:18,steps:2});
    parts.push(lionSurface(digit,'muzzle',{flow:[-1,.22,-.30]}));
    const pad = oval(0x68594a,x-.017,y-.012,z-.008,.013,.008,.010,0,-.2);
    parts.push(lionSurface(pad,'skin'));
  }
  const heel = oval(0x655448,-.025,-.024,.001,.016,.027,.031,-.10,-.17);
  parts.push(lionSurface(heel,'skin'));
  // Small carpal pad on the inside of each foreleg, behind the wrist.
  parts.push(lionSurface(oval(0x756754,.013,-.081,.096,.010,.016,.017,-.3,-.15),'skin'));
  const geo = join(parts);
  if (side < 0) {
    geo.scale(-1, 1, 1);
    // Mirroring a grip also reverses its front faces.
    const index = geo.index.array;
    for (let i = 0; i < index.length; i += 3) [index[i], index[i+1]] = [index[i+1], index[i]];
  }
  return geo;
}

// A soft section sits between the lips; its stiff outer tab ends at the
// equipment socket. Both views share this piece and the same point of contact.
function padShape() {
  function strip(rows, color) {
    const part = sculptLoft(rows.map(([x, y, h, w]) => [x, y, 0, h, w]), color,
      { sides: 14, steps: 2, axis: [0,1,0], tangent: [1,0,0] });
    part.deleteAttribute('uv');
    return part;
  }
  const core = strip([
    [-.018,0,.006,.010], [-.009,0,.009,.016], [.009,0,.009,.017], [.037,0,.011,.017],
    [.067,-.001,.012,.014], [.103,-.004,.009,.012], [.132,-.005,.011,.015], [.148,-.005,.010,.014],
  ], 0x614a36);
  const keeper = strip([[.084,-.003,.011,.014],[.088,-.003,.014,.016],[.095,-.003,.014,.016],
    [.098,-.003,.011,.014]],0x937454);
  const clasp = strip([[.130,-.005,.011,.014],[.133,-.005,.013,.017],[.145,-.005,.013,.017],
    [.149,-.005,.010,.014]],0x887754);
  return join([core,keeper,clasp]);
}

let padData, padUsers = 0;
export function createBiteGrip() {
  if (!padData) padData = {
    geometry: padShape(), material: new THREE.MeshStandardMaterial({vertexColors: true, roughness: .76}),
  };
  padUsers++;
  const root = new THREE.Mesh(padData.geometry, padData.material);
  root.name = 'giraffe-bite-pad';
  return { root, dispose() {
    root.removeFromParent();
    if (--padUsers) return;
    padData.geometry.dispose(); padData.material.dispose(); padData = null;
  } };
}

let muzzleGeometry, muzzleUsers = 0;
function createViewMouth() {
  muzzleGeometry ??= giraffeMuzzle();
  muzzleUsers++;
  const lip = new THREE.Mesh(muzzleGeometry, acquireGiraffeFaceMaterial());
  // Rotate about the same side of the upper lip as the world model. This
  // keeps the pad clamped between the jaws while the player looks down a sight.
  const hinge = new THREE.Group();
  lip.position.fromArray(giraffeBitePoint).negate();
  hinge.add(lip);
  hinge.scale.setScalar(1.62);
  const root = new THREE.Group(), bite = createBiteGrip();
  root.name = 'giraffe-first-person-muzzle';
  root.position.set(-.14,.019,.036);
  root.add(hinge, bite.root);
  function pose(ads) {
    hinge.rotation.set(1.17 + .18 * ads, -.15 - .10 * ads, -.065, 'YXZ');
  }
  pose(0);
  return { root, pose, dispose() {
    root.removeFromParent();
    bite.dispose();
    releaseGiraffeFaceMaterial();
    if (--muzzleUsers) return;
    muzzleGeometry.dispose(); muzzleGeometry = null;
  } };
}

let pawGeometry, pawUsers = 0;

export function bindSafariGrips(weapon, arms) {
  let paws, mouth;
  // Keep the original hand nodes in their rig so reload/inspection still
  // animates a paw attached to the same physical grip on each weapon.
  const humanParts = arms.flatMap(({glove, sleeve, cuff}) => [glove, sleeve, cuff]);
  const layerMasks = humanParts.map(part => part.layers.mask);
  function set(id) {
    if (id === 'giraffe' && !mouth) {
      mouth = createViewMouth();
      weapon.add(mouth.root);
    }
    if (id === 'lion' && !paws) {
      pawGeometry ??= [paw(1), paw(-1)];
      pawUsers++;
      const pelt = acquireLionCoatMaterial();
      paws = arms.map((arm, i) => {
        const mesh = new THREE.Mesh(pawGeometry[i], pelt);
        mesh.name = i === 0 ? 'right-lion-paw' : 'left-lion-paw';
        if (i === 1) mesh.position.set(-.027, .008, .002);
        arm.glove.parent.add(mesh);
        return mesh;
      });
    }
    if (paws) for (const mesh of paws) mesh.visible = id === 'lion';
    if (mouth) mouth.root.visible = id === 'giraffe';
    const safari = id === 'lion' || id === 'giraffe';
    humanParts.forEach((part, i) => { part.layers.mask = safari ? 0 : layerMasks[i]; });
  }
  return {
    set,
    pose(ads) { if (mouth?.root.visible) mouth.pose(ads); },
    throwGrip(id) {
      if (id === 'lion' && paws) {
        const grip = paws[0].clone();
        grip.visible = true;
        grip.position.set(.055,-.035,.033);
        grip.rotation.set(-.52,.12,-.53);
        return grip;
      }
      if (id === 'giraffe' && mouth) {
        const grip = mouth.root.clone(true);
        grip.visible = true;
        grip.position.set(-.155,-.007,.014);
        return grip;
      }
      return null;
    },
    dispose() {
      set(null);
      mouth?.dispose();
      if (!paws) return;
      for (const node of paws) node.removeFromParent();
      releaseLionCoatMaterial();
      if (--pawUsers) return;
      for (const geometry of pawGeometry) geometry.dispose();
      pawGeometry = null;
    },
  };
}
