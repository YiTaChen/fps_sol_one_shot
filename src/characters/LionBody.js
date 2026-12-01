import * as THREE from 'three';
import { egg, join, loft } from './SafariSculpt.js';
import { lionSurface } from './LionCoat.js';

const tawny = 0xb89366;
const buff = 0xd3bb94;
const dorsal = 0x856642;
const leather = 0x53463a;
const downward = [0, -1, .08];
const smooth = THREE.MathUtils.smoothstep;

function pelt(geometry, material = 'coat', flow = downward) {
  return lionSurface(geometry, material, { flow });
}

// The flexed lumbar spine lets the rear paws move under the animal's centre
// of mass. The shoulders, head, and the girth on the ribs remain rigid.
export function flexLionHips(point, weight) {
  if (!weight || point.z <= -.21) return point;
  const bend = -.72 * smooth(point.z, -.21, .23);
  const y = point.y - .078, z = point.z + .20;
  const sine = Math.sin(bend), cosine = Math.cos(bend);
  point.y += weight * (y * cosine - z * sine - y);
  point.z += weight * (y * sine + z * cosine - z);
  return point;
}

// Fit the mantle to the pelt's actual cross-sections, including its scapular
// ridges. The tapered tips sweep back over the withers and down the breast.
function shoulderMantle(body, sides, rings) {
  const positions = body.attributes.position, stride = sides + 1, tau = 2 * Math.PI;
  const point = new THREE.Vector3(), color = new THREE.Color();
  const root = new THREE.Color(0x684e39), warm = new THREE.Color(0x9e7951);
  const low = new THREE.Color(0x513f32), gold = new THREE.Color(0xb38f61);
  function surfaceAt(angle, z) {
    let row = 0;
    while (row+1 < rings && positions.getZ((row+1)*stride) > z) row++;
    const r0=row*stride, r1=r0+stride;
    const mix=THREE.MathUtils.clamp((z-positions.getZ(r0))/(positions.getZ(r1)-positions.getZ(r0)),0,1);
    const ring=THREE.MathUtils.euclideanModulo(angle,tau)*sides/tau;
    const side=Math.floor(ring), fraction=ring-side;
    for(const [axis, getter] of [['x','getX'],['y','getY']]) {
      const a=THREE.MathUtils.lerp(positions[getter](r0+side),positions[getter](r0+side+1),fraction);
      const b=THREE.MathUtils.lerp(positions[getter](r1+side),positions[getter](r1+side+1),fraction);
      point[axis]=THREE.MathUtils.lerp(a,b,mix);
    }
    point.z=z;
  }
  const vertices=[], colors=[], indices=[];
  for(let i=0; i<43; i++) {
    const a=tau*i/43, bottom=Math.max(0,Math.sin(a)), top=Math.max(0,-Math.sin(a));
    const length=.27 + top*.15 + bottom*.047 + .033*Math.sin(i*3.9);
    const first=vertices.length/3, width=(tau/43)*(.78+.23*Math.cos(i*3.23));
    for(let j=0; j<=9; j++) {
      const t=j/9, bow=Math.sin(t*Math.PI);
      for(let k=0; k<=4; k++) {
        const u=(k-2)/2;
        const spread=(.78+.34*bow)*(1-smooth(t,.46,1))+.015;
        const angle=a+u*width*spread + t*(.22*Math.cos(a)+.037*Math.sin(i*2.93));
        const z=-.88+length*t+.015*Math.sin(i*4.17);
        surfaceAt(angle,z);
        const relief=.004+(.011+.012*(1-Math.abs(u)))*bow+(bottom*.024+top*.015)*t;
        point.x+=Math.cos(angle)*relief;
        point.y-=Math.sin(angle)*relief;
        vertices.push(point.x,point.y,point.z);
        color.copy(root).lerp(low,bottom*.78).lerp(warm,.19+.37*t+.071*Math.sin(i*3.2))
          .lerp(gold,.34*t*t*(1-bottom)).multiplyScalar(.90+.10*(1-u*u));
        colors.push(color.r,color.g,color.b);
        if(j<9 && k<4) {
          const n=first+j*5+k;
          indices.push(n,n+5,n+1,n+1,n+5,n+6);
        }
      }
    }
  }
  const mantle = new THREE.BufferGeometry();
  mantle.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  mantle.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  mantle.setIndex(indices);mantle.computeVertexNormals();
  return pelt(mantle,'mane',[0,-.42,1]);
}

export function lionTorso() {
  // Rump, short lumbar arch, deep ribcage, withers and the base of the neck.
  // Cross-sections carry the low breastbone independently of the dorsal line.
  const sections = [
    [.435, .085, .012, .028], [.410, .058, .090, .114], [.350, .047, .163, .189],
    [.235, .044, .204, .219], [.098, .052, .200, .203], [-.045, .075, .167, .161],
    [-.170, .063, .169, .178], [-.292, .026, .204, .218], [-.438, .021, .226, .245],
    [-.546, .051, .220, .253], [-.640, .089, .201, .232], [-.726, .129, .174, .191],
    [-.809, .165, .135, .133], [-.898, .185, .069, .075], [-.928, .183, .010, .018],
  ];
  const sides = 38, steps = 3;
  const torso = loft(sections.map(([z,y,w,h]) => [0,y,z,w,h]), tawny, {
    sides, steps, tangent: [0,0,-1],
    deform(angle, t) {
      const side = Math.abs(Math.cos(angle)), upper = Math.max(0, -Math.sin(angle));
      // The paired shoulder blades and iliac crests sit either side of the spine.
      const blades = Math.exp(-((t-.70)**2)/.012);
      const hip = Math.exp(-((t-.20)**2)/.010);
      const shoulderRidge = Math.exp(-((t-.66-.10*upper)**2)/.0018);
      const triceps = Math.exp(-((t-.72+.09*upper)**2)/.0025);
      const ribEdge = Math.exp(-((t-.39-.06*upper)**2)/.0025);
      return 1 + (blades*.22 + hip*.12)*side*upper
        + side*side*(.048*shoulderRidge+.044*triceps-.035*ribEdge);
    },
  });
  const v = torso.attributes.position, color = torso.attributes.color;
  const coat = new THREE.Color(tawny), back = new THREE.Color(dorsal), belly = new THREE.Color(buff);
  const shade = new THREE.Color(), mantle = new THREE.Color(0x785c41);
  for (let i=0;i<v.count;i++) {
    const x = v.getX(i), y = v.getY(i), z = v.getZ(i);
    const underside = (1-smooth(y, -.17, -.016)) * (1-smooth(Math.abs(x), .08, .19));
    const nape = smooth(-z,.26,.78)*smooth(y,.06,.23);
    const flank = smooth(Math.abs(x),.065,.17);
    const scapula = Math.exp(-((z+.52+y*.48)**2)/.003)*flank;
    const groin = Math.exp(-((z-.02+y*.50)**2)/.008)*flank*(1-smooth(y,0,.19));
    shade.copy(coat).lerp(back,.45*smooth(y,.04,.27)+.28*nape+.14*scapula+.21*groin)
      .lerp(belly,.90*underside).lerp(mantle, .84*smooth(-z,.42,.77));
    color.setXYZ(i,shade.r,shade.g,shade.b);
  }
  // Unwrap each flank from the spine to the belly. A planar projection folds
  // around the rounded haunch and would turn parallel hairs into concentric rings.
  const uv = torso.attributes.uv;
  const backZ = sections[0][0], frontZ = sections.at(-1)[0];
  for (let i = 0; i < v.count; ++i) {
    const angle = (i % (sides + 1)) / sides;
    const flank = 1 - Math.abs(((angle + .25) % 1) * 2 - 1);
    uv.setXY(i, flank, (v.getZ(i) - frontZ) / (backZ - frontZ));
  }
  const parts = [
    lionSurface(torso, 'coat', { useLoftUV: true }),
    shoulderMantle(torso, sides, (sections.length - 1) * steps),
  ];

  // Fine leather girth just behind the ribs. The keeper takes the weight of
  // the weapon on the right side when the forepaws return to the ground.
  const strap = loft([
    [0,.058,-.195,.178,.188],[0,.054,-.208,.185,.195],
    [0,.046,-.236,.194,.205],[0,.043,-.246,.193,.204],
  ],leather,{sides:34,tangent:[0,0,-1]});
  parts.push(strap);
  const keeper = loft([
    [.168,.045,-.268,.012,.025],[.202,.043,-.258,.022,.038],
    [.219,.038,-.234,.023,.042],[.220,.032,-.205,.021,.035],
    [.193,.032,-.185,.011,.025],[.171,.034,-.180,.007,.019],
  ],0x66503a,{sides:14,axis:[0,1,0]});
  parts.push(keeper);
  parts.push(egg([.229,.035,-.228],[.009,.019,.022],0x9a8660,[0,0,-.12],12));
  const geometry = join(parts);
  const flexed = geometry.clone(), vertices = flexed.attributes.position, point = new THREE.Vector3();
  for (let i = 0; i < vertices.count; ++i) {
    flexLionHips(point.fromBufferAttribute(vertices, i), 1);
    vertices.setXYZ(i, point.x, point.y, point.z);
  }
  flexed.computeVertexNormals();
  geometry.morphAttributes.position = [vertices];
  geometry.morphAttributes.normal = [flexed.attributes.normal];
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  flexed.dispose();
  return geometry;
}

export function lionTail() {
  // Down from the sacrum, then back in a loose J; the dark tuft follows the
  // tangent of the last vertebra rather than appearing as a ball on the end.
  const curve=[
    [0,0,0,.058,.055],[.007,-.045,.079,.049,.050],
    [.022,-.122,.150,.041,.043],[.038,-.240,.238,.034,.035],
    [.064,-.357,.345,.030,.031],[.096,-.421,.467,.027,.029],
    [.122,-.416,.585,.025,.025],[.129,-.363,.682,.022,.022],
    [.124,-.299,.725,.019,.018],
  ];
  const tuft=[
    [.132,-.358,.681,.017,.018],[.131,-.328,.713,.025,.026],
    [.123,-.284,.738,.032,.035],[.111,-.244,.743,.031,.034],
    [.096,-.210,.735,.023,.026],[.078,-.178,.719,.010,.014],
    [.060,-.158,.703,.003,.003],
  ];
  const stem = loft(curve,tawny,{sides:16});
  const pos = stem.attributes.position, col = stem.attributes.color;
  const light = new THREE.Color(tawny), dark = new THREE.Color(0x6d5740), tone = new THREE.Color();
  for (let i=0; i<pos.count; ++i) {
    tone.copy(light).lerp(dark, smooth(pos.getZ(i), .61, .72));
    col.setXYZ(i,tone.r,tone.g,tone.b);
  }
  const parts = [pelt(stem, 'coat', [0,-.35,1]),
    pelt(loft(tuft,0x554334,{sides:16,deform:(a,t)=>1+.12*Math.sin(a*5+t*3)*Math.sin(t*Math.PI)}),
      'mane', [-.3,.95,.14])];
  // Long guard hairs fray into separate points around the brush.
  for (let i=0; i<11; ++i) {
    const a=i*2.40, dx=Math.cos(a), dz=Math.sin(a);
    const lift=.012*Math.sin(3.3*i), lean=.010*Math.cos(4.1*i);
    parts.push(pelt(loft([
      [.130+.013*dx,-.356,.700+.012*dz,.010,.010],
      [.124+.023*dx,-.308,.733+.022*dz,.014,.016],
      [.108+.026*dx,-.248+lift,.742+.026*dz,.012,.012],
      [.080+.022*dx,-.196+lift,.729+.024*dz,.008,.009],
      [.063+.022*dx+lean,-.163+2*lift,.710+.025*dz,.001,.001],
    ], i%3 ? 0x584735 : 0x6a553d,{sides:7,steps:1}), 'mane',[-.32,.92,-.19]));
  }
  return join(parts);
}

function sole(front) {
  const width=front?1:.92;
  const pads=[egg([0,-.032,-.027],[.054*width,.014,.043],0x5e5348,[.04,0,0],12)];
  for (const x of [-.047,-.017,.017,.047]) {
    const z=Math.abs(x)>.04?-.077:-.093;
    pads.push(pelt(egg([x*width,-.019,z-.006],[.022*width,.026,.030],
      0xbba17d,[.08,x*3,0],12),'muzzle',[0,-.16,-1]));
    pads.push(egg([x*width,-.037,z],[.016*width,.011,.021],0x6e6051,[.03,x*3,0],10));
  }
  return join(pads);
}

export function lionLeg(front) {
  // Ilium → stifle → hock → toes. Forelimbs have a much shorter pastern
  // below the carpus and carry the weight through a more vertical forearm.
  const upperLength=front?.305:.278, lowerLength=front?.320:.291, pasternLength=front?.095:.169;
  const knee=upperLength, ankle=knee+lowerLength, tip=ankle+pasternLength;
  const rows=front ? [
    [-.109,.032,.041,.003],[-.071,.073,.091,.005],[.003,.094,.117,0],
    [.083,.097,.117,.008],[.167,.080,.095,.020],[knee-.038,.065,.073,.021],
    [knee+.017,.070,.075,.013],[knee+.083,.068,.073,.005],
    [knee+.177,.052,.057,0],[ankle-.029,.043,.043,.002],[ankle,.041,.040,.004],
    [ankle+.041,.041,.040,.004],
  ] : [
    [-.136,.015,.030,-.006],[-.093,.063,.091,-.005],[.004,.105,.130,.005],
    [.084,.125,.146,.014],[.158,.114,.129,.022],[.223,.087,.108,.009],
    [knee-.025,.073,.078,-.004],[knee+.043,.077,.084,-.008],
    [knee+.111,.072,.077,.005],[knee+.195,.047,.062,.018],
    [ankle-.034,.043,.052,.021],[ankle,.041,.056,.025],
    [ankle+.058,.036,.041,.011],[tip-.046,.038,.040,.006],
  ];
  // The instep and toes are the continuation of the pastern's skin. A fourth
  // weighted joint rolls the foot at contact without exposing an ankle seam.
  const pawWidth=front?1:.92;
  for(const [dy,w,h,z] of [
    [-.024,.043,.041,.004],[-.008,.051,.044,-.009],[.002,.064,.040,-.032],
    [.008,.074,.039,-.059],[.011,.071,.036,-.080],[.015,.063,.030,-.095],
    [.018,.049,.022,-.107],[.020,.029,.015,-.118],[.021,.006,.005,-.122],
  ]) rows.push([tip+dy,w*pawWidth,h,z]);
  const skin=loft(rows.map(([y,w,h,z])=>[0,-y,z,w,h]),tawny,{sides:28,steps:2});
  const v=skin.attributes.position, colors=skin.attributes.color;
  const base = new THREE.Color(tawny), lighter = new THREE.Color(0xc7aa83), shade = new THREE.Color();
  const indices=new Uint16Array(v.count*4), weights=new Float32Array(v.count*4);
  for (let i=0;i<v.count;i++) {
    const y=-v.getY(i), blendKnee=smooth(y,knee-.074,knee+.074), blendAnkle=smooth(y,ankle-.042,ankle+.042);
    const z=v.getZ(i), x=v.getX(i), blendToe=y>ankle-.035
      ? Math.max(smooth(y,tip-.060,tip+.008),smooth(-z,.034,.084)) : 0;
    indices[i*4+1]=1;indices[i*4+2]=2;indices[i*4+3]=3;
    weights[i*4]=1-blendKnee;weights[i*4+1]=blendKnee-blendAnkle;
    weights[i*4+2]=blendAnkle*(1-blendToe);weights[i*4+3]=blendAnkle*blendToe;
    const toes = smooth(-z,.055,.111)*smooth(y,tip-.055,tip-.022);
    const ridges = Math.cos(x/(.034*pawWidth)*Math.PI*2);
    if (toes) {
      const crease = smooth(ridges,.15,1)*toes;
      v.setZ(i,z+.009*crease);
      v.setY(i,v.getY(i)-.003*crease+.0015*toes);
    }
    shade.copy(base).lerp(lighter,.38*smooth(y,knee,tip));
    shade.multiplyScalar(1-.09*toes*smooth(ridges,.30,1));
    colors.setXYZ(i,shade.r,shade.g,shade.b);
  }
  skin.computeVertexNormals();
  pelt(skin,'coat',downward);
  skin.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));
  skin.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  return {skin,foot:sole(front),upperLength,lowerLength,pasternLength};
}
