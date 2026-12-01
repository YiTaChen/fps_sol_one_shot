import * as THREE from 'three';
import { characterDefinition } from './Characters.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const standaloneResources = new Map();
const down = new THREE.Vector3(0, -1, 0);
const wingLength = 0.66;
const headJoint = [0, 1.037, -0.035];
const tau = Math.PI * 2;

// The widest part of the duck sits above its feet. Long, nearly parallel
// cheeks run into a rounded brow; the breast projects below the bill in profile.
const torsoJoin = .91;
const faceJoin = 1.205;
const bodySections = [
  [.101, .007, .012, .045], [.111, .171, .140, .044], [.138, .298, .242, .042],
  [.185, .365, .300, .038], [.264, .413, .347, .035], [.361, .425, .371, .031],
  [.463, .419, .378, .020], [.585, .403, .375, .006], [.725, .392, .368, -.005],
  [.835, .386, .360, -.014], [torsoJoin, .383, .352, -.019],
  [.986, .383, .347, -.023], [1.06, .385, .346, -.031], [1.13, .388, .350, -.043],
  [faceJoin, .392, .354, -.052], [1.28, .393, .356, -.058], [1.359, .391, .355, -.062],
  [1.444, .386, .350, -.059], [1.525, .374, .337, -.052], [1.605, .345, .312, -.042],
  [1.669, .299, .267, -.033], [1.719, .239, .216, -.025], [1.752, .165, .151, -.020],
  [1.773, .090, .083, -.017], [1.782, .002, .002, -.016],
];

// Interpolate the hand-authored profile without introducing a ring line at
// the two skin boundaries. The authored endpoints are included verbatim.
function smoothSections(sections) {
  return sections.flatMap((section, index) => {
    const next = sections[index + 1];
    if (!next) return [section];
    const previous = sections[index - 1] ?? section;
    const after = sections[index + 2] ?? next;
    const middle = section.map((value, column) => {
      if (column === 0) return (value + next[column]) * .5;
      const left = (next[column] - previous[column]) / (next[0] - previous[0]);
      const right = (after[column] - value) / (after[0] - section[0]);
      return (value + next[column]) * .5 + (left - right) * (next[0] - section[0]) * .125;
    });
    return [section, middle];
  });
}
const bodyProfile = smoothSections(bodySections);

function surface(rows, sides, point, reverse = false) {
  const vertices = [], indices = [];
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < sides; j++) {
      vertices.push(...point(rows[i], j * tau / sides, i));
      if (i === rows.length - 1) continue;
      const a = i * sides + j;
      const b = i * sides + (j + 1) % sides;
      if (reverse) indices.push(a, b, a + sides, b, b + sides, a + sides);
      else indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function tint(geometry, value, shade) {
  const base = new THREE.Color(value);
  const color = new THREE.Color();
  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    color.copy(base);
    shade?.(color, positions.getX(i), positions.getY(i), positions.getZ(i));
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function place(geometry, position, rotation = [0, 0, 0], scale = [1, 1, 1]) {
  geometry.scale(...scale);
  geometry.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)));
  geometry.translate(...position);
  return geometry;
}

function oval(position, scale, color, rotation, sides = 16) {
  const geometry = new THREE.SphereGeometry(1, sides, 10);
  return tint(place(geometry, position, rotation, scale), color);
}

function pad(position, size, radius, color, rotation) {
  return tint(place(new RoundedBoxGeometry(...size, 2, radius), position, rotation), color);
}

function batch(geometries) {
  // Keep the model indexed, including the rounded boxes emitted as triangle soup by Three.
  const indexed = geometries.map(geometry => {
    geometry.deleteAttribute('uv');
    if (geometry.index) return geometry;
    const welded = mergeVertices(geometry);
    geometry.dispose();
    return welded;
  });
  const result = mergeGeometries(indexed);
  indexed.forEach(geometry => geometry.dispose());
  result.computeBoundingSphere();
  return result;
}

function bodyPoint([y, rx, rz, z], angle) {
  const turn = Math.cos(angle);
  const flank = Math.sin(angle);
  const x = Math.sign(flank) * Math.abs(flank) ** .97 * rx;
  const front = Math.sign(turn) * Math.abs(turn) ** .94;
  // The shallow hollow between the haunches gives each foot a seat.
  const lift = .035 * (1 - THREE.MathUtils.smoothstep(y, .12, .33))
    * (1 - THREE.MathUtils.smoothstep(Math.abs(x), .025, .22));
  return [x, y + lift, z - rz * front];
}

function profileAt(y) {
  const index = bodyProfile.findIndex(row => row[0] >= y);
  const low = bodyProfile[index - 1], high = bodyProfile[index];
  const progress = (y - low[0]) / (high[0] - low[0]);
  return low.map((value, column) => THREE.MathUtils.lerp(value, high[column], progress));
}

function plumage(white) {
  const vanilla = white ? 0xf8f5ed : 0xf7bb39;
  const underside = new THREE.Color(white ? 0xc8d9e3 : 0xda8c2b);
  const cheek = new THREE.Color(white ? 0xfff2df : 0xffcf5a);
  const rows = bodyProfile;
  const sides = 40;
  const skin = tint(surface(rows, sides, bodyPoint), vanilla, (c, x, y, z) => {
    const belly = 1 - THREE.MathUtils.smoothstep(y, .19, .75);
    const front = THREE.MathUtils.smoothstep(-z, .13, .46);
    const face = THREE.MathUtils.smoothstep(y, .91, 1.47);
    c.lerp(underside, .59 * belly + .12 * Math.max(0, z));
    const flank = THREE.MathUtils.smoothstep(Math.abs(x), .22, .41);
    c.lerp(underside, flank * .085 + .08 * THREE.MathUtils.smoothstep(z, .03, .35));
    c.lerp(cheek, .42 * front * face);
  });
  // Keep the same vertices and normals on the two sides of the hit-zone split.
  // The upper section flexes through its throat as the head bobs and turns.
  function section(start, finish) {
    const part = new THREE.BufferGeometry();
    const first = start * sides, after = (finish + 1) * sides;
    for (const name of ['position', 'normal', 'color']) {
      part.setAttribute(name, new THREE.BufferAttribute(skin.attributes[name].array.slice(first * 3, after * 3), 3));
    }
    part.setIndex(Array.from(skin.index.array.subarray(start * sides * 6, finish * sides * 6), i => i - first));
    return part;
  }
  const seam = rows.findIndex(([y]) => y === torsoJoin);
  const top = rows.findIndex(([y]) => y === faceJoin);
  const torso = section(0, seam), neck = section(seam, top), head = section(top, rows.length - 1);
  skin.dispose();
  return { torso, neck, head };
}

// A small curled feather peeks below the field kit. The body stays upright.
function tail(white) {
  return [-1, 1].map(side => {
    const rings = [[0, .02], [.17, .84], [.36, 1], [.57, .85], [.75, .65], [.91, .41], [1, .003]];
    return tint(surface(rings, 14, ([t, r], a) =>
      [side * (.07 + .021 * t) + Math.cos(a) * r * .114,
        (white ? .286 + .13 * t : .425 + .146 * t) + Math.sin(a) * r * .074,
        .28 + (white ? .245 : .27) * t], true),
    white ? 0xecefe8 : 0xf3b83b);
  });
}

// Longitudinal sections run from the buried bridge to the soft nail at the
// tip. Each section describes width, top, underside and rise of the lip.
function beak(white) {
  const rootY = white ? 1.197 : 1.223;
  const rows = [
    [0, .27, .62, .41, .16], [.08, .64, .91, .69, .12],
    [.19, .89, 1, .86, .06], [.32, .985, .91, .96, 0],
    [.46, 1, .74, 1, -.07], [.60, .95, .56, .96, -.12],
    [.72, .83, .42, .83, -.13], [.83, .70, .33, .68, -.12],
    [.91, .53, .26, .52, -.09], [.965, .35, .20, .39, -.06],
    [.991, .18, .12, .21, -.04], [1, 0, 0, 0, -.02],
  ];
  const width = white ? .244 : .154;
  const bridge = white ? .150 : .084;
  const depth = white ? .260 : .196;
  const under = white ? .051 : .036;
  const top = new THREE.Color(white ? 0xdf7d2b : 0xda7156);
  const lower = new THREE.Color(white ? 0xc16b2a : 0xc4664e);
  const line = new THREE.Color(white ? 0x9f5428 : 0xac5745);
  // Closely spaced rings around the lip give it a shallow crease that curves
  // continuously from the cheek around the bill, even in a profile view.
  const halfSection = [
    [0, 1], [.10, .994], [.18, .969], [.26, .932], [.48, .78], [.69, .54], [.85, .34], [.96, .19],
    [1, .09], [.989, .04], [.959, 0], [.977, -.06], [.974, -.18],
    [.91, -.49], [.74, -.76], [.50, -.92], [.25, -.985], [0, -1],
  ];
  const cross = [...halfSection, ...halfSection.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  function vertex([t, w, h, d, rise], x, y) {
    // Nest the outer corners into the rounded cheek and cup the lip gently.
    const arch = Math.sin(Math.PI * t);
    const cup = x * x * arch * (white ? .023 : .013);
    // The bill turns up just before its nail. The trough behind it makes the
    // line of the mouth undulate when seen from the side or looking down.
    const scoop = (white ? .018 : .007) * (THREE.MathUtils.smoothstep(t, .43, .82)
      - .50 * THREE.MathUtils.smoothstep(t, .84, 1) - .44 * arch);
    const ridge = y > 0 && white ? 1 - .36 * x * x : 1;
    const bridgeZ = -.342 + x * x * (1 - t) * (white ? .048 : .026);
    return [x * width * w, rootY + cup + scoop + rise * .08 + y * (y > 0 ? bridge * h * ridge : under * d),
      bridgeZ - t * depth];
  }
  const sections = smoothSections(rows);
  const shell = surface(sections, cross.length, (row, a) => {
    const [x, y] = cross[Math.round(a / tau * cross.length) % cross.length];
    return vertex(row, x, y);
  }, true);
  const colors = new Float32Array(shell.attributes.position.count * 3);
  const shaded = new THREE.Color();
  for (let i = 0; i < shell.attributes.position.count; i++) {
    const y = cross[i % cross.length][1];
    const t = sections[Math.floor(i / cross.length)][0];
    const color = y > .04 ? top : y >= -.06 ? line : lower;
    shaded.copy(color).lerp(lower, .23 * (1 - t)).toArray(colors, i * 3);
  }
  shell.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const parts = [shell];
  if (white) {
    for (const side of [-1, 1]) {
      const point = vertex(rows[3], side * .39, .852);
      parts.push(oval(point, [.012, .005, .008], 0xaa632b, [.27, 0, -side * .18], 12));
    }
  }
  return parts;
}

function facePoint(side, angle, y, outset) {
  const [x, , z] = bodyPoint(profileAt(y), angle);
  return [side * (x + Math.sin(angle) * outset), y, z - Math.cos(angle) * outset];
}

function eyes(white, eyeHeight) {
  const parts = [];
  for (const side of [-1, 1]) {
    const angle = white ? .632 : .696;
    const y = eyeHeight + side * .004;
    const [x, , z] = facePoint(side, angle, y, .005);
    const lens = white ? [.067, .063, .015] : [.061, .057, .014];
    parts.push(oval([x, y, z], lens, 0x201a20, [.09, -side * angle, side * .125], 20));
    if (!white) {
      parts.push(oval([x + side * .006, y + .014, z - .014],
        [.0045, .004, .003], 0xe0ceb6, [0, -side * angle, 0], 12));
    }
  }
  return parts;
}

function whiteLids() {
  return [-1, 1].map(side => {
    const rows = [[0,.04],[.07,.52],[.17,.86],[.31,1],[.55,1],[.75,.94],[.89,.74],[.97,.40],[1,.02]];
    return tint(surface(rows, 16, ([t, r], a) => {
      const angle = .318 + .64 * t;
      const y = 1.411 + side * .007 + .018 * Math.sin(Math.PI * t) + .004 * t;
      const lift = Math.cos(a) * r * .049;
      const outset = .015 + Math.sin(a) * r * .050;
      return facePoint(side, angle, y + lift, outset);
    }, side < 0), 0xf8f5ee);
  });
}

function whiteForelock() {
  // A single swept feather lifts clear of the forehead. Its broad, embedded
  // root rolls into the plumage before the tip turns up.
  const rows = [
    [-.055, 1.682, -.130, .088, .059], [-.048, 1.695, -.167, .104, .061],
    [-.029, 1.706, -.197, .105, .059], [-.006, 1.721, -.225, .100, .054],
    [.021, 1.741, -.267, .089, .048], [.048, 1.758, -.282, .075, .041],
    [.070, 1.779, -.290, .059, .033], [.087, 1.805, -.290, .040, .026],
    [.099, 1.829, -.283, .026, .018], [.106, 1.849, -.273, .016, .012],
    [.108, 1.862, -.261, .007, .006], [.107, 1.865, -.256, .002, .002],
  ];
  const points = rows.map(([x, y, z]) => new THREE.Vector3(-x, y, z));
  const frames = rows.map(([, , , w, d], i) => {
    const tangent = points[Math.min(i + 1, rows.length - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize();
    const across = new THREE.Vector3(1, 0, .3);
    across.addScaledVector(tangent, -across.dot(tangent)).normalize();
    return { p: points[i], across, normal: tangent.cross(across), w, d };
  });
  return [tint(surface(frames, 24, ({p, across, normal, w, d}, a) =>
    p.clone().addScaledVector(across, Math.cos(a) * w)
      .addScaledVector(normal, Math.sin(a) * d).toArray(), true), 0xf7f4eb)];
}

// Wrap the shoulder webbing against the plumage, including the side where the
// strap turns toward the back. Its wide axis always lies tangent to the body.
function strap(path, side, width, color) {
  const route = new THREE.SplineCurve(path.map(([angle, y]) => new THREE.Vector2(angle, y)));
  function onBody(t) {
    const { x: angle, y } = route.getPoint(t);
    return new THREE.Vector3(...bodyPoint(profileAt(y), angle * side));
  }
  const rows = Array.from({ length: 26 }, (_, i) => {
    const t = i / 25, p = onBody(t), { x: azimuth } = route.getPoint(t);
    const tangent = onBody(Math.min(1, t + 0.008)).sub(onBody(Math.max(0, t - 0.008))).normalize();
    const normal = new THREE.Vector3(side * Math.sin(azimuth), 0, -Math.cos(azimuth)).normalize();
    const across = new THREE.Vector3().crossVectors(normal, tangent).normalize();
    normal.crossVectors(tangent, across).normalize();
    return { p, across, normal };
  });
  return tint(surface(rows, 12, ({ p, across, normal }, a) => {
    const w = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.46;
    const h = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.65;
    return p.clone().addScaledVector(across, w * width)
      .addScaledVector(normal, 0.011 + h * 0.012).toArray();
  }), color);
}

function pack() {
  const parts = [
    pad([0, 0, 0], [.692, .805, .29], .115, 0x272d39),
    pad([0, .117, .142], [.581, .458, .15], .074, 0x343d4c),
    pad([0, -.217, .149], [.560, .177, .13], .051, 0x313644),
    pad([0, -.077, .216], [.493, .016, .016], .006, 0x191e2a),
    pad([.174, -.102, .225], [.015, .061, .013], .005, 0xc8a97a, [0, 0,-.19]),
    pad([-.150, .146, .222], [.081, .043, .012], .007, 0x87917d),
    pad([-.04, .404, .034], [.21, .064, .104], .027, 0x292c37),
  ];
  for (const piece of parts) {
    piece.scale(.85, .94, .92);
    piece.rotateX(-.08);
    piece.translate(0, .922, .344);
  }
  for (const side of [-1, 1]) {
    parts.push(strap([[2.70,1.184],[2.25,1.105],[1.69,1.039],[1.35,.946],
      [1.29,.775],[1.61,.656],[2.56,.661]], side, .037, 0x343641));
  }
  return parts;
}

function fieldBelt() {
  const color = 0x234971;
  const y = .484;
  const levels = [[.410,.003], [.424,.020], [.448,.036], [.535,.039], [.562,.019], [.574,.003]]
    .map(([height, outset]) => {
      const [, width, depth, center] = profileAt(height);
      return [height, width + outset, depth + outset, center];
    });
  const parts = [tint(surface(levels, 40, bodyPoint), color)];
  for (const s of [-1, 1]) {
    parts.push(strap([[.58,.50],[.86,.684],[1.0,.862],[1.31,.988],
      [1.71,1.008],[2.21,.886],[2.58,.536]], s, .044, 0x375e84));
  }
  for (const [index, angle] of [-1.11, -.60, -.06, .48, 1.01].entries()) {
    const outward = [Math.sin(angle), 0, -Math.cos(angle)];
    const [x,,z] = bodyPoint(profileAt(y), angle);
    const rotation = [-.075, -angle, 0];
    parts.push(pad([x + .054 * outward[0], y, z + .054 * outward[2]],
      [index === 2 ? .193 : .143, .230, .107], .026, color, rotation));
    parts.push(pad([x + .092 * outward[0], y + .064, z + .092 * outward[2]],
      [index === 2 ? .181 : .137, .077, .046], .018, 0x3c6588, rotation));
    parts.push(oval([x + .118 * outward[0], y + .039, z + .118 * outward[2]],
      [.012, .010, .006], 0x263f59, rotation, 8));
  }
  return parts;
}

function wing(side, white) {
  // The last rings close along a soft three-lobed edge. The same feather tips
  // curl around the grip in an armed pose and fold against the flank at rest.
  const profile = [
    [0,.008,.008,.0], [.022,.079,.059,.008], [.065,.133,.095,.022],
    [.125,.162,.116,.035], [.192,.177,.128,.042], [.260,.176,.128,.047],
    [.345,.161,.118,.052], [.422,.147,.099,.052], [.486,.134,.083,.049],
    [.540,.121,.071,.040], [.580,.111,.060,.032], [.609,.105,.050,.024],
    [.631,.101,.042,.018], [.648,.099,.032,.012], [.657,.095,.017,.006], [wingLength,.092,0,0],
  ];
  const sides = 40;
  const highlight = new THREE.Color(white ? 0xd8e5e8 : 0xe4a333);
  const geometry = surface(profile, sides, ([distance, span, thick, bow], a) => {
    const u = Math.cos(a);
    const tip = THREE.MathUtils.smoothstep(distance, .44, wingLength);
    const lobes = .008 * (1 - Math.cos(3.0 * Math.PI * u)) * (1 - u * u);
    const tipRise = tip * (.056 * u * u + .013 * u + lobes);
    const curl = tip * .017 * (1 - u * u);
    return [side * (bow - curl) + Math.sin(a) * thick, -distance + tipRise,
      u * span + .052 * Math.sin(Math.PI * distance / wingLength)];
  });
  // The two sides of the rounded tips meet along their final row.
  geometry.deleteAttribute('normal');
  const welded = mergeVertices(geometry);
  geometry.dispose();
  welded.computeVertexNormals();
  return tint(welded, white ? 0xf7f3ea : 0xf8c34a, (color, x, y, z) => {
    color.lerp(highlight, .43 * THREE.MathUtils.smoothstep(-y, .22, .65)
      + .14 * THREE.MathUtils.smoothstep(z, -.02, .12));
  });
}

function foot(white) {
  const outline = [
    [0, 0.121], [0.053, 0.108], [0.075, 0.067], [0.085, 0.025],
    [0.123, -0.046], [0.150, -0.11], [0.146, -0.128],
    [0.127, -0.133], [0.074, -0.112], [0.047, -0.111],
    [0.023, -0.154], [0.007, -0.178], [-0.009, -0.178],
    [-0.028, -0.15], [-0.047, -0.115], [-0.07, -0.114],
    [-0.121, -0.135], [-0.14, -0.13], [-0.144, -0.11],
    [-0.12, -0.046], [-0.083, 0.025], [-0.074, 0.07], [-0.051, 0.107],
  ];
  const contour = new THREE.CatmullRomCurve3(outline.map(([x,z]) => new THREE.Vector3(x,0,z)), true);
  const perimeter = contour.getSpacedPoints(40);
  const rings = [[-0.158, 0.003], [-0.154, 0.75], [-0.145, 0.95], [-0.133, 1],
    [-0.122, 0.97], [-0.108, 0.83], [-0.088, 0.52], [-0.070, 0.11]];
  const web = surface(rings, 40, ([h, scale], a) => {
    const {x, z} = perimeter[Math.round(a * 40 / tau) % 40];
    return [x * scale * 1.13, (h + Math.max(0, z) * .054) * .75, z * scale * 1.26 - .038];
  }, true);
  const toeColor = white ? 0xc57a35 : 0xb35035;
  return batch([tint(web, toeColor),
    oval([0, .006, -.020], [.064, .108, .070], white ? 0xbb7134 : 0xae5135)]);
}

function buildResources(id) {
  const character = characterDefinition(id);
  const white = character.plumage === 'white';
  const { torso, neck, head } = plumage(white);
  const headGeometry = batch([head, ...(white ? whiteForelock() : [])]);
  const billGeometry = batch([...beak(white), ...(white ? whiteLids() : [])]);
  const eyeGeometry = batch(eyes(white, character.body.standingEye / character.modelScale));
  for (const geometry of [headGeometry, billGeometry, eyeGeometry]) {
    geometry.translate(-headJoint[0], -headJoint[1], -headJoint[2]);
  }
  const positions = neck.attributes.position;
  const jointIndices = new Uint16Array(positions.count * 4);
  const weights = new Float32Array(positions.count * 4);
  for (let i = 0; i < positions.count; ++i) {
    const headWeight = THREE.MathUtils.smoothstep(positions.getY(i), torsoJoin, faceJoin);
    jointIndices[i * 4 + 1] = 1;
    weights[i * 4] = 1 - headWeight;
    weights[i * 4 + 1] = headWeight;
  }
  neck.setAttribute('skinIndex', new THREE.BufferAttribute(jointIndices, 4));
  neck.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  const geometries = {
    body: batch([torso, ...tail(white), ...(white ? fieldBelt() : pack())]),
    neck, head: headGeometry, bill: billGeometry, eyes: eyeGeometry, leftWing: wing(-1, white),
    rightWing: wing(1, white), foot: foot(white),
  };
  return {
    count: 0, geometries,
    satin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }),
    gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.40 }),
  };
}

function resourceFor(cache, id, ownerReferences) {
  let shared = cache.get(id);
  if (!shared) {
    shared = buildResources(id);
    shared.count = ownerReferences;
    cache.set(id, shared);
  }
  return shared;
}

function releaseResources(shared) {
  if (--shared.count > 0) return;
  for (const geometry of Object.values(shared.geometries)) geometry.dispose();
  shared.satin.dispose();
  shared.gloss.dispose();
}

export function createDuckSharedAssets() {
  // A match holds one reference to each species it has actually spawned.
  // Replacing the entire patrol can drop every rig without rebuilding the meshes.
  const cache = new Map();
  let closed = false;
  return {
    get(id) {
      if (closed) throw new Error('Duck assets have been released');
      return resourceFor(cache, id, 1);
    },
    dispose() {
      closed = true;
      for (const shared of cache.values()) releaseResources(shared);
      cache.clear();
    },
  };
}

// The physics simulation updates transforms between renders with updateWorldMatrix.
// Keep the small throat skin in the same local space for both CPU picking and drawing.
class DuckThroat extends THREE.SkinnedMesh {
  updateWorldMatrix(parents, children) {
    super.updateWorldMatrix(parents, children);
    this.bindMatrixInverse.copy(this.matrixWorld).invert();
  }
}

export function createDuckModel(id, assets) {
  const character = characterDefinition(id);
  if (character.rig !== 'duck') throw new RangeError('Unknown duck model: ' + id);
  const shared = assets ? assets.get(id) : resourceFor(standaloneResources, id, 0);
  shared.count++;
  const root = new THREE.Group(), body = new THREE.Group(), headAnchor = new THREE.Bone();
  root.name = id;

  body.name = 'duck-body-pivot';
  headAnchor.name = 'duck-head';
  headAnchor.position.set(...headJoint);
  const eyeAnchor = new THREE.Group();
  eyeAnchor.name = 'duck-eye-line';
  eyeAnchor.position.set(0, (character.body.standingEye / character.modelScale) - headJoint[1], -.454 - headJoint[2]);
  headAnchor.add(eyeAnchor);
  root.add(body);
  const trunkBone = new THREE.Bone();
  body.add(trunkBone);
  trunkBone.add(headAnchor);
  trunkBone.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([trunkBone, headAnchor]);
  function part(parent, name, geometry, zone, material = shared.satin) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.hitZone = zone;
    parent.add(mesh);
    return mesh;
  }
  const geo = shared.geometries;
  part(body, 'plumage-and-field-kit', geo.body, 'torso');
  const throat = new DuckThroat(geo.neck, shared.satin);
  throat.name = 'flexible-throat';
  throat.castShadow = throat.receiveShadow = true;
  throat.userData.hitZone = 'head';
  throat.bind(skeleton, new THREE.Matrix4());
  if (!geo.neck.boundingSphere) geo.neck.computeBoundingSphere();
  throat.boundingSphere = geo.neck.boundingSphere.clone();
  throat.boundingSphere.radius += .12;
  body.add(throat);
  part(headAnchor, 'duck-crown', geo.head, 'head');
  root.scale.setScalar(character.modelScale);
  const facialDetails = [
    part(headAnchor, 'bill-and-lids', geo.bill, 'head'),
    part(headAnchor, 'polished-button-eyes', geo.eyes, 'head', shared.gloss),
  ];
  // Small contact silhouettes alias at map resolution in the district. The
  // head shell casts the silhouette while the features receive world shadows.
  for (const detail of facialDetails) {
    detail.castShadow = false;
    detail.userData.smallShadowCaster = false;
  }
  const leftWing = part(body, 'left-wing', geo.leftWing, 'arm');
  const rightWing = part(body, 'right-wing', geo.rightWing, 'arm');
  const leftFoot = part(root, 'left-webbed-foot', geo.foot, 'leg');
  const rightFoot = part(root, 'right-webbed-foot', geo.foot, 'leg');
  leftWing.position.set(-.333, .937, -.059);
  rightWing.position.set(.333, .937, -.059);
  leftFoot.position.set(-.194, .120, -.007);
  rightFoot.position.set(.194, .120, -.007);
  leftFoot.rotation.y = 0.12;
  rightFoot.rotation.y = -0.12;
  const delta = new THREE.Vector3();
  function setWingTarget(side, target) {
    const wingMesh = side < 0 ? leftWing : rightWing;
    if (target) delta.subVectors(target, wingMesh.position);
    else delta.set(side * .074, -.554, .171);
    const length = Math.max(0.001, delta.length());
    wingMesh.scale.y = length / wingLength;
    wingMesh.quaternion.setFromUnitVectors(down, delta.multiplyScalar(1 / length));
  }
  setWingTarget(-1, null);
  setWingTarget(1, null);
  let disposed = false;
  return { root, body, headAnchor, eyeAnchor, leftWing, rightWing, leftFoot, rightFoot, setWingTarget,
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      skeleton.dispose();
      releaseResources(shared);
      if (!assets && shared.count === 0) standaloneResources.delete(id);
    },
  };
}
