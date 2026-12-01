import * as THREE from 'three';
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

// Elliptical cross sections running from the nose / paw towards the camera.
// The near end reaches below the frame when seen over the sights.
function loft(rows, hex, decorate) {
  const sides = 32;
  const vertices = [], indices = [];
  const colors = [];
  const path = new THREE.CatmullRomCurve3(rows.map(([x,y,z]) => new THREE.Vector3(x,y,z)));
  const sections = new THREE.CatmullRomCurve3(rows.map(([, , ,w,h], i) => new THREE.Vector3(w,h,i)), false, 'catmullrom', .35);
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const center = path.getPoint(t);
    const radius = sections.getPoint(t);
    for (let j = 0; j < sides; j++) {
      const angle = Math.PI * 2 * j / sides;
      vertices.push(center.x + Math.cos(angle) * radius.x, center.y + Math.sin(angle) * radius.y, center.z);
      if (decorate) decorate.tint(t, angle).toArray(colors, colors.length);
      if (i === 24) continue;
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  if (!decorate) return paint(geo, hex);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return join([geo, ...decorate.marks.map(({t, angle, length, width, slant = 0, color, rim, fur = false}) => {
    // Conform the nostril and its soft rim to the curved upper lip.
    const pos = [], col = [], idx = [];
    const slices = 24;
    const rings = fur ? [[.001,.0012,color],[.48,.0012,color],[.82,.0012,color],[.98,.0012,color],[1,.0011,rim]]
      : [[.001,.001,color],[.63,.0018,color],[.82,.0032,color],[.94,.004,rim],[1,.0018,rim]];
    for (const [r, h, tone] of rings) {
      const first = pos.length / 3;
      for (let j = 0; j < slices; j++) {
        const a = j * 2 * Math.PI / slices;
        const boundary = fur ? 1 + .075 * Math.cos(3*a) + .057 * Math.sin(4*a + 1) : 1;
        const u = t + Math.cos(a) * r * length * boundary;
        const v = angle + (Math.sin(a) * width + slant * Math.cos(a)) * r * boundary;
        const center = path.getPoint(u), radius = sections.getPoint(u);
        pos.push(center.x + (radius.x + h) * Math.cos(v), center.y + (radius.y + h) * Math.sin(v), center.z);
        new THREE.Color(tone).toArray(col,col.length);
        if (!first) continue;
        const i = first + j, k = first + (j+1)%slices;
        idx.push(i-slices,k-slices,i,k-slices,k,i);
      }
    }
    const dot = new THREE.BufferGeometry();
    dot.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
    dot.setAttribute('color', new THREE.Float32BufferAttribute(col,3));
    dot.setIndex(idx); dot.computeVertexNormals();
    return dot;
  })]);
}

function join(parts) {
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

function paw(side) {
  const fur = 0xe6a849, toes = 0xf6c675;
  const parts = [loft([
    [.012, .000,-.053,.005,.007], [.012,-.009,-.034,.038,.039],
    [.014,-.020,.010,.063,.062], [.021,-.036,.046,.051,.048],
    [.046,-.072,.099,.052,.054], [.090,-.122,.176,.055,.058],
    [.131,-.164,.255,.059,.057], [.163,-.226,.325,.066,.061],
    [.174,-.260,.352,.001,.001],
  ], fur)];
  for (const [index, z] of [-.026,-.009,.009,.024].entries()) {
    const height = .015 - Math.abs(index - 1) * .005;
    parts.push(oval(toes, -.008, height - index * .009, z, .046,.024,.021, .03, .39));
  }
  for (const [i, z] of [-.018,.005,.026].entries()) {
    parts.push(oval(0xeeb562, .033, .012 - i*.007, z, .031,.027,.017, -.15, -.3));
  }
  parts.push(oval(0xecb768, .036, -.043, -.020, .020,.025,.023,-.23));
  const geo = join(parts);
  if (side < 0) {
    geo.scale(-1, 1, 1);
    // Mirroring a grip also reverses its front faces.
    const index = geo.index.array;
    for (let i = 0; i < index.length; i += 3) [index[i], index[i+1]] = [index[i+1], index[i]];
  }
  return geo;
}

function snout() {
  const vanilla = new THREE.Color(0xffdfa9), coat = new THREE.Color(0xedb963);
  const shadow = new THREE.Color(0xcb9977), tinted = new THREE.Color();
  return join([
    loft([[-.162,-.039,-.030,.003,.003],[-.158,-.029,-.010,.065,.044],
      [-.165,-.021,.060,.104,.057],[-.180,-.043,.146,.113,.085],
      [-.208,-.081,.229,.126,.107],[-.223,-.118,.300,.133,.116],
      [-.230,-.180,.386,.14,.124],[-.235,-.260,.465,.120,.107],
      [-.238,-.315,.512,.002,.002]], 0xffdfa9, {
        tint(t, angle) {
          tinted.copy(vanilla).lerp(coat, THREE.MathUtils.smoothstep(t,.35,.65));
          return tinted.lerp(shadow, .21 * Math.max(0,-Math.sin(angle)));
        },
        marks: [
          {t:.65,angle:1.35,length:.075,width:.33,slant:-.09,fur:true,color:0xc18849,rim:0xe6b45e},
          {t:.77,angle:2.35,length:.067,width:.30,slant:.12,fur:true,color:0xc18849,rim:0xe6b45e},
          {t:.81,angle:.42,length:.062,width:.34,slant:-.15,fur:true,color:0xc18849,rim:0xe6b45e},
          {t:.32,angle:1.00,length:.061,width:.19,slant:-.075,color:0x5b3c34,rim:0xd6a27c},
          {t:.32,angle:2.14,length:.061,width:.19,slant:.075,color:0x5b3c34,rim:0xd6a27c},
        ],
      }),
    oval(0x9a6550,-.142,-.076,.026,.080,.022,.068,-.075,-.12),
    oval(0xc18e6a,-.151,-.087,.052,.088,.029,.088,-.08,-.1),
  ]);
}

function padShape() {
  const leather = 0x645144, metal = 0xb29c6a;
  return join([
    oval(leather,.055,0,0,.069,.017,.023,0,-.08),
    oval(0x876d51,.071,-.002,0,.010,.018,.025,0,-.08),
    oval(0x80674f,.091,-.004,0,.009,.018,.024,0,-.08),
    oval(0x6c4d3d,.122,-.009,0,.031,.022,.023,0,-.17),
    oval(metal,.140,-.017,0,.013,.016,.023,0,-.17),
  ]);
}

let shared;
let users = 0;
function acquire() {
  if (!shared) {
    shared = {
      bite: padShape(), snout: snout(), paws: [paw(1), paw(-1)],
      material: new THREE.MeshStandardMaterial({vertexColors: true, roughness: .76}),
    };
  }
  users++;
  return shared;
}
function release() {
  if (--users !== 0) return;
  for (const geo of [shared.bite, shared.snout, ...shared.paws]) geo.dispose();
  shared.material.dispose();
  shared = null;
}

export function createBiteGrip() {
  const data = acquire();
  const root = new THREE.Mesh(data.bite, data.material);
  root.name = 'giraffe-bite-pad';
  return { root, dispose() { root.removeFromParent(); release(); } };
}

export function bindSafariGrips(weapon, arms) {
  const data = acquire();
  const paws = arms.map((arm, i) => {
    const mesh = new THREE.Mesh(data.paws[i], data.material);
    mesh.name = i === 0 ? 'right-lion-paw' : 'left-lion-paw';
    if (i === 1) mesh.position.set(-.027, .008, .002);
    arm.glove.parent.add(mesh);
    return mesh;
  });
  const mouth = new THREE.Group();
  mouth.name = 'giraffe-first-person-muzzle';
  const lip = new THREE.Mesh(data.snout, data.material);
  const pad = new THREE.Mesh(data.bite, data.material);
  pad.position.set(-.145,.024,.040);
  mouth.add(lip,pad);
  weapon.add(mouth);
  // Keep the original hand nodes in their rig so reload/inspection still
  // animates a paw attached to the same physical grip on each weapon.
  const humanParts = arms.flatMap(({glove, sleeve, cuff}) => [glove, sleeve, cuff]);
  const layerMasks = humanParts.map(part => part.layers.mask);
  function set(id) {
    const safari = id === 'lion' || id === 'giraffe';
    for (const mesh of paws) mesh.visible = id === 'lion';
    mouth.visible = id === 'giraffe';
    humanParts.forEach((part, i) => { part.layers.mask = safari ? 0 : layerMasks[i]; });
  }
  set(null);
  return {
    set,
    pose(ads) { lip.rotation.x = .17 * ads; },
    throwGrip(id) {
      if (id === 'lion') {
        const grip = paws[0].clone();
        grip.visible = true;
        grip.position.set(.055,-.035,.033);
        grip.rotation.set(-.52,.12,-.53);
        return grip;
      }
      if (id === 'giraffe') {
        const grip = mouth.clone(true);
        grip.visible = true;
        grip.children[0].rotation.x = 0;
        grip.position.set(0,-.012,.015);
        return grip;
      }
      return null;
    },
    dispose() {
      set(null);
      for (const node of [...paws,mouth]) node.removeFromParent();
      release();
    },
  };
}
