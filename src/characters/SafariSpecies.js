import * as THREE from 'three';
import { egg, loft, join } from './SafariSculpt.js';
import { lionHead } from './LionHead.js';
import { lionTorso, lionTail, lionLeg } from './LionBody.js';

const giraffe = 0xf0bf66, russet = 0xaa6339;
const iris = 0x271e23;


function giraffeEyes(parts) {
  for (const s of [-1,1]) {
    const x=s*.119, y=.080;
    const z=-.118;
    const yaw = -s*.68;
    const tilt = -s*.10;
    // The soft facial rim recesses the small dark eye into the cheek.
    parts.push(egg([x,y,z], [.053,.062,.044],
      0xdca75c, [.02,yaw,tilt]));
    parts.push(egg([x+s*.008,y+.002,z-.023], [.044,.054,.030],
      iris, [.02,yaw,tilt]));
    const hx = -.010*Math.cos(yaw)-.030*Math.sin(yaw);
    const hz = .010*Math.sin(yaw)-.030*Math.cos(yaw);
    parts.push(egg([x+s*.008+hx,y+.018,z-.023+hz], [.0085,.009,.0045],
      0xffeedb, [0,yaw,0], 12));
    const browY = y+.075;
    parts.push(loft([
      [s*.063,browY-.002,z-.004,.003,.004],
      [s*.089,browY+.009,z+.001,.012,.013],
      [s*.115,browY+.008,z+.015,.013,.014],
      [s*.145,browY-.001,z+.032,.007,.008],
      [s*.151,browY-.006,z+.039,.002,.002],
    ], russet, {axis:[0,1,0], sides:10}));
  }
}

function giraffeHead() {
  const parts = [
    loft([[0,.034,.119,.018,.036],[0,.046,.080,.114,.127],[0,.048,.004,.165,.155],
      [0,.04,-.075,.158,.145],[0,.015,-.141,.134,.12],[0,-.015,-.190,.113,.095],
      [0,-.042,-.240,.092,.064],[0,-.047,-.260,.011,.016]], giraffe,{tangent:[0,0,-1]}),
    // The broad kidney-shaped nose and lower lip sit on a tapered nasal bridge.
    loft([[0,-.063,-.128,.094,.056],[0,-.063,-.172,.130,.083],
      [0,-.073,-.231,.142,.082],[0,-.062,-.277,.128,.068],[0,-.060,-.308,.083,.043],
      [0,-.064,-.317,.030,.012]], 0xf5d5a5,{tangent:[0,0,-1]}),
    egg([0,-.113,-.240],[.109,.041,.075], 0xe6be8e),
  ];
  for (const s of [-1,1]) {
    parts.push(egg([s*.065,-.032,-.296],[.030,.014,.010],0x80544d,[-.17,-s*.46,-s*.35],14));
    parts.push(loft([[s*.126,-.080,-.216,.002,.003],[s*.132,-.087,-.231,.004,.004],
      [s*.119,-.094,-.262,.004,.004],[s*.094,-.094,-.282,.002,.003]],
      0xbc8a69,{axis:[0,1,0],sides:8}));
    // Broad leaf-shaped ears. The inset fur follows the same tapered axes.
    parts.push(loft([[s*.10,.082,.021,.018,.019],[s*.142,.101,.015,.045,.040],
      [s*.190,.130,.014,.055,.048],[s*.235,.148,.019,.048,.044],
      [s*.281,.160,.028,.032,.028],[s*.306,.169,.031,.009,.008]],giraffe,
      {axis:[0,1,0],sides:16}));
    parts.push(loft([[s*.153,.112,-.013,.006,.008],[s*.192,.133,-.024,.031,.014],
      [s*.230,.149,-.018,.030,.012],[s*.270,.158,.003,.016,.008],
      [s*.283,.160,.010,.002,.002]],0xca8663,{axis:[0,1,0],sides:14}));
    parts.push(loft([[s*.075,.141,.034,.026,.028],[s*.082,.185,.030,.027,.026],
      [s*.092,.235,.025,.022,.023],[s*.099,.277,.018,.021,.022],
      [s*.104,.298,.014,.028,.027]],giraffe,{sides:14}));
    parts.push(egg([s*.105,.317,.014],[.042,.043,.042],0x815035,[.05,0,-s*.17],16));
    for (const [dx,dy,dz,w,h] of [[.145,.015,.025,.023,.032],[.154,.049,-.024,.015,.020],
      [.134,-.015,.040,.014,.020]]) {
      parts.push(egg([s*dx,dy,dz],[.009,h,w],0xca8947,[.20,0,0],12));
    }
  }
  giraffeEyes(parts);
  for (const [x,z,size] of [[-.035,.014,1],[.003,.021,1.15],[.043,.035,.85]]) {
    parts.push(loft([[x,.157,z,.024,.021],[x+.002,.183,z-.003,.029,.022],
      [x-.002,.208+size*.010,z+.006,.019,.016],
      [x-.009,.224+size*.01,z+.025,.003,.003]],russet,{sides:12}));
  }
  return join(parts);
}

function giraffeTorso() {
  // Centered around the pelvis, the shoulder withers sit higher than the croup.
  const parts = [loft([[0,.018,.302,.016,.041],[0,.020,.257,.116,.148],
    [0,.014,.170,.190,.194],[0,.015,.030,.220,.212],[0,.017,-.136,.227,.218],
    [0,.037,-.293,.224,.226],[0,.068,-.436,.211,.239],[0,.090,-.521,.166,.199],
    [0,.085,-.589,.093,.118],[0,.081,-.615,.038,.050],[0,.078,-.624,.003,.005]],giraffe,{pattern:'body',sides:30,tangent:[0,0,-1]})];
  return join(parts);
}

function giraffeNeck() {
  const parts = [loft([[0,-.132,.045,.151,.153],[0,-.042,.002,.164,.168],
    [0,.105,-.046,.147,.145],[0,.254,-.084,.125,.129],[0,.427,-.122,.106,.110],
    [0,.622,-.150,.092,.091],[0,.796,-.168,.085,.087],
    [0,.900,-.177,.090,.087]],giraffe,{pattern:'neck',sides:26})];
  // Short broken dorsal mane rising from the withers, linked into one dark sweep.
  parts.push(loft([[0,-.076,.118,.046,.033],[0,.065,.104,.052,.048],[0,.238,.047,.043,.043],
    [0,.428,-.011,.036,.036],[0,.615,-.055,.031,.029],[0,.783,-.085,.023,.028],
    [0,.889,-.096,.017,.018]],russet,{sides:14}));
  for(let i=0;i<9;i++) {
    const t=i/9, y=.063+.79*t, z=.117-.217*t;
    parts.push(loft([[0,y-.046,z-.015,.037-.012*t,.035],
      [0,y+.004,z+.006,.037-.014*t,.037],[0,y+.034,z+.024,.026-.011*t,.025],
      [0,y+.050,z+.026,.003,.003]],i%3===0 ? 0xa05c36 : russet,{sides:10,steps:1}));
  }
  // A little petrol kerchief ties the character to the field-kit palette.
  parts.push(loft([[0,.040,-.022,.162,.163],[0,.066,-.028,.164,.165],
    [0,.099,-.038,.155,.155],[0,.112,-.041,.148,.148]],0x3d7672,{sides:26}));
  parts.push(loft([[.102,.079,-.135,.052,.018],[.113,.039,-.141,.058,.016],
    [.123,-.010,-.143,.042,.016],[.135,-.062,-.132,.011,.008]],0x417d77,
    {axis:[1,0,0],sides:14}));
  return join(parts);
}

function giraffeTail() {
  const rows = [[0,0,0,.036,.034],[0,-.035,.085,.028,.029],[.013,-.105,.138,.022,.023],
    [.035,-.205,.177,.017,.019],[.064,-.309,.216,.015,.016],[.092,-.382,.259,.014,.016]];
  const tuft = [[.080,-.350,.242,.015,.017],[.094,-.391,.266,.035,.035],[.101,-.426,.275,.043,.040],
    [.103,-.461,.275,.031,.028],[.098,-.491,.264,.009,.008]];
  return join([loft(rows,giraffe,{sides:14}),loft(tuft,0x795039,{sides:16})]);
}

function giraffeLeg(front) {
  const upperLength = front ? .435 : .405;
  const lowerLength = front ? .427 : .440;
  const upperR=front ? .095 : .116;
  const shinR=.044;
  // One uninterrupted skin from shoulder to ankle. Blend along the
  // articulated knee so its silhouette bends without a ring or socket.
  const end=upperLength+lowerLength, k=upperLength, shin=lowerLength;
  const rows=[
    [-.15*k,.018,.023],[-.07*k,upperR*.72,upperR*.77],[.05*k,upperR*.99,upperR*1.13],
    [.26*k,upperR,upperR*1.16],[.49*k,upperR*.86,upperR*.97],
    [.72*k,upperR*.70,upperR*.72],[.89*k,shinR*1.10,shinR*1.18],
    [k,shinR*1.05,shinR*1.12],[k+.10*shin,shinR*1.02,shinR*1.06],
    [k+.26*shin,shinR*.99,shinR],[k+.46*shin,shinR*.91,shinR*.88],
    [k+.72*shin,shinR*.76,shinR*.78],[k+.92*shin,shinR*.68,shinR*.75],
    [end+.013,shinR*.70,shinR*.76],
  ].map(([y,w,d])=>[0,-y,0,w,d]);
  const skin=loft(rows,giraffe,{sides:16,pattern:'limb'});
  const pos=skin.attributes.position;
  const joints=new Uint16Array(pos.count*4), weights=new Float32Array(pos.count*4);
  for(let i=0;i<pos.count;++i) {
    const w=THREE.MathUtils.smoothstep(-pos.getY(i),k-.10,k+.10);
    joints[i*4+1]=1;
    weights[i*4]=1-w;
    weights[i*4+1]=w;
  }
  skin.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));
  skin.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  const foot=[];
  for(const s of [-1,1]) foot.push(loft([[s*.019,-.051,-.016,.026,.059],
      [s*.020,-.045,-.015,.028,.066],[s*.020,-.019,-.009,.028,.056],
      [s*.014,.009,.001,.024,.042],[s*.011,.035,.004,.019,.031]],
    0x61453c,{sides:12,tangent:[0,1,0]}));
  return {skin, foot:join(foot), upperLength, lowerLength};
}

export function sculptSpecies(id) {
  if (id === 'lion') {
    return { torso: lionTorso(), neck: null, head: lionHead(), tail: lionTail(),
      front: lionLeg(true), hind: lionLeg(false) };
  }
  return { torso: giraffeTorso(), neck: giraffeNeck(), head: giraffeHead(), tail: giraffeTail(),
    front: giraffeLeg(true), hind: giraffeLeg(false) };
}
