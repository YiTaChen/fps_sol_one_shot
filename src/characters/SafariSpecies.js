import * as THREE from 'three';
import { egg, loft, join } from './SafariSculpt.js';

const fur = 0xe6a849, gold = 0xf4be60, cream = 0xffdfad;
const giraffe = 0xf0bf66, russet = 0xaa6339;
const mane = 0xa65637, maneLight = 0xc77444;
const iris = 0x271e23, strap = 0x355552, brass = 0xd9ac69;


function eyes(parts, lion) {
  for (const s of [-1,1]) {
    const x=s*(lion ? .107 : .119), y=lion ? .060 : .080;
    const z=lion ? -.163 : -.118;
    const yaw = -s*(lion ? .41 : .68);
    const tilt = s*(lion ? .09 : -.10);
    // The soft facial rim recesses the small dark eye into the cheek.
    parts.push(egg([x,y,z], lion ? [.058,.062,.039] : [.053,.062,.044],
      lion ? 0xe1a351 : 0xdca75c, [.02,yaw,tilt]));
    parts.push(egg([x+s*.008,y+.002,z-.023], lion ? [.047,.054,.028] : [.044,.054,.030],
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
    ], lion ? 0xc58a48 : russet, {axis:[0,1,0], sides:10}));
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
  eyes(parts,false);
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

function lionHead() {
  const parts=[];
  // Broad layered mane: an outer ruff at the neck, a smaller amber ring
  // around the face and swept locks. Scallops stay joined at the root.
  const scallop=(a,s)=>1+(.047*Math.cos(9*a+.3)+.030*Math.cos(6*a-.6)+
    .018*Math.sin(13*a))*Math.sin(Math.PI*s);
  const ruff=loft([[0,-.006,.194,.035,.056],[0,-.018,.156,.157,.164],
    [0,-.014,.097,.244,.243],[0,-.006,.042,.281,.267],[0,-.014,-.008,.289,.286],
    [0,-.021,-.054,.274,.279],[0,-.023,-.093,.247,.251],[0,-.022,-.125,.211,.217],
    [0,-.018,-.144,.157,.151],[0,-.018,-.151,.077,.065],[0,-.018,-.153,.003,.003]],mane,
    {sides:54,deform:scallop,tangent:[0,0,-1]});
  const base=new THREE.Color(0x9a5139), rim=new THREE.Color(0xc47946), c=new THREE.Color();
  const pos=ruff.attributes.position;
  for (let i=0;i<pos.count;++i) {
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
    const locks=.5+.5*Math.cos(9*Math.atan2(y,x)+5*z);
    const light=.21+.28*THREE.MathUtils.smoothstep(y,-.18,.18)+
      .21*THREE.MathUtils.smoothstep(-z,-.02,.14)+.12*locks;
    c.copy(base).lerp(rim,light);
    ruff.attributes.color.setXYZ(i,c.r,c.g,c.b);
  }
  parts.push(ruff);
  for(const s of [-1,1]){
    // Overlapping locks sweep away from the whisker pads and down around
    // the jaw. Each has a wide root tucked into the neighboring section.
    parts.push(loft([[s*.128,.081,-.104,.030,.031],[s*.161,.062,-.132,.048,.033],
      [s*.196,.037,-.144,.052,.033],[s*.228,.014,-.138,.042,.030],
      [s*.255,-.007,-.123,.027,.023],[s*.276,-.019,-.105,.006,.008]],
      0xce8550,{sides:14,axis:[0,1,0]}));
    parts.push(loft([[s*.124,.019,-.107,.033,.032],[s*.158,-.012,-.135,.054,.040],
      [s*.185,-.045,-.149,.055,.040],[s*.210,-.072,-.150,.047,.035],
      [s*.231,-.094,-.143,.032,.028],[s*.249,-.112,-.126,.008,.008]],
      0xc37a49,{sides:14,axis:[0,0,1]}));
    parts.push(loft([[s*.107,-.047,-.096,.035,.042],[s*.133,-.082,-.125,.052,.047],
      [s*.156,-.122,-.142,.050,.044],[s*.174,-.153,-.139,.037,.033],
      [s*.183,-.181,-.130,.022,.024],[s*.192,-.199,-.113,.006,.007]],
      0xb96d45,{sides:14,axis:[0,0,1]}));
    parts.push(egg([s*.167,.170,.003],[.074,.093,.050],0xb26b40,[.03,0,-s*.43]));
    parts.push(egg([s*.171,.177,-.024],[.055,.069,.029],0xeab264,[.05,0,-s*.43]));
    parts.push(egg([s*.174,.178,-.043],[.036,.047,.014],0xbe8064,[.02,0,-s*.43],15));
  }
  parts.push(loft([[0,.045,.021,.084,.095],[0,.045,-.033,.167,.160],
    [0,.046,-.091,.179,.166],[0,.038,-.135,.167,.144],[0,.025,-.161,.150,.131],[0,.007,-.185,.129,.109],
    [0,-.009,-.206,.103,.085],[0,-.022,-.224,.082,.065],[0,-.030,-.240,.049,.036],
    [0,-.033,-.247,.009,.009]],gold,{sides:28,tangent:[0,0,-1]}));
  // A single swept forelock breaks the symmetry above the golden brow.
  parts.push(loft([[-.094,.164,-.073,.053,.032],[-.052,.189,-.093,.061,.041],
    [-.003,.210,-.100,.052,.042],[.036,.225,-.095,.034,.031],
    [.057,.246,-.081,.013,.014],[.062,.262,-.071,.002,.003]],maneLight,
    {axis:[0,0,1],sides:14}));
  parts.push(egg([0,-.078,-.211],[.092,.050,.063],0xe2b481));
  for (const s of [-1,1]) {
    parts.push(egg([s*.055,-.042,-.218],[.076,.061,.068],cream,[-.07,-s*.14,s*.12]));
    for (const [x,y,z] of [[.062,-.039,-.284],[.085,-.047,-.277],[.069,-.056,-.281]]) {
      parts.push(egg([s*x,y,z],[.0042,.0036,.0025],0xbf9070,[0,-s*.2,0],8));
    }
  }
  parts.push(loft([[0,-.036,-.263,.006,.013],[0,-.028,-.265,.024,.019],
    [0,-.014,-.267,.046,.023],[0,.000,-.261,.047,.020],
    [0,.007,-.252,.032,.015],[0,.010,-.248,.011,.009]],0x593a37,{sides:18}));
  eyes(parts,true);
  return join(parts);
}

function lionTorso() {
  const body=loft([[0,.004,.260,.010,.017],[0,.019,.242,.095,.098],[0,.022,.201,.157,.151],
    [0,.022,.115,.208,.195],[0,.018,-.016,.220,.202],[0,.016,-.145,.197,.178],
    [0,.038,-.289,.201,.203],[0,.059,-.415,.210,.213],[0,.076,-.497,.188,.185],
    [0,.082,-.553,.116,.151],[0,.090,-.589,.044,.072],[0,.090,-.596,.004,.009]],fur,{sides:34,tangent:[0,0,-1]});
  // The cream bib follows the body surface through the transition to standing.
  const belly=new THREE.Color(0xf3cd8a), base=new THREE.Color(fur), tint=new THREE.Color();
  const pos=body.attributes.position, colors=body.attributes.color;
  for (let i=0;i<pos.count;++i) {
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
    const width=.113+.038*THREE.MathUtils.smoothstep(-z,.08,.4);
    const extent=(x/width)**2+((z+.28)/.36)**2;
    const mix=(1-THREE.MathUtils.smoothstep(extent,.70,1.23))*(1-THREE.MathUtils.smoothstep(y,-.075,-.010));
    tint.copy(base).lerp(belly,mix*.94);
    colors.setXYZ(i,tint.r,tint.g,tint.b);
  }
  const parts=[body];
  parts.push(loft([[0,.017,-.059,.218,.202],[0,.017,-.066,.225,.209],[0,.017,-.092,.222,.205],
    [0,.017,-.112,.216,.198],[0,.017,-.120,.205,.186]],strap,{sides:24,tangent:[0,0,-1]}));
  parts.push(egg([.204,.051,-.094],[.033,.048,.076],0x71523f,[0,0,-.1],14));
  parts.push(egg([.228,.064,-.104],[.014,.024,.039],brass,[0,0,-.1],12));
  return join(parts);
}

function tail(lion) {
  const rows=lion ? [[0,0,0,.053,.051],[0,.018,.108,.046,.044],[.012,.040,.223,.035,.036],
    [.032,.088,.345,.029,.031],[.061,.164,.420,.026,.027],[.092,.228,.464,.022,.024],
    [.112,.278,.485,.020,.020]] :
    [[0,0,0,.036,.034],[0,-.035,.085,.028,.029],[.013,-.105,.138,.022,.023],
    [.035,-.205,.177,.017,.019],[.064,-.309,.216,.015,.016],[.092,-.382,.259,.014,.016]];
  const tuft = lion ? [[.088,.216,.456,.021,.022],[.105,.260,.485,.043,.047],
    [.115,.288,.490,.050,.045],[.117,.311,.494,.054,.049],[.116,.335,.496,.050,.046],
    [.110,.356,.495,.039,.038],[.103,.374,.491,.024,.025],[.099,.385,.484,.012,.014],
    [.096,.392,.477,.003,.004]] :
    [[.080,-.350,.242,.015,.017],[.094,-.391,.266,.035,.035],[.101,-.426,.275,.043,.040],
      [.103,-.461,.275,.031,.028],[.098,-.491,.264,.009,.008]];
  return join([loft(rows,lion?fur:giraffe,{sides:14}),loft(tuft,lion?mane:0x795039,{sides:16})]);
}

function leg(lion, front) {
  const upperLength = lion ? (front ? .305 : .316) : (front ? .435 : .405);
  const lowerLength = lion ? (front ? .27 : .296) : (front ? .427 : .440);
  const upperR=lion ? (front ? .094 : .122) : (front ? .095 : .116);
  const shinR=lion ? .063 : .044;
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
  const skin=loft(rows,lion?fur:giraffe,{sides:16,pattern:lion?null:'limb'});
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
  if (lion) {
    foot.push(egg([0,.003,-.021],[.069,.052,.088],gold,[.07,0,0],16));
    for(const s of [-1,0,1]) foot.push(egg([s*.039,-.008,-.073-Math.max(0,1-Math.abs(s))*.008],
      [.036,.032,.049],0xf4c176,[.01,s*.18,0],14));
  } else {
    for(const s of [-1,1]) foot.push(loft([[s*.019,-.051,-.016,.026,.059],
      [s*.020,-.045,-.015,.028,.066],[s*.020,-.019,-.009,.028,.056],
      [s*.014,.009,.001,.024,.042],[s*.011,.035,.004,.019,.031]],
    0x61453c,{sides:12,tangent:[0,1,0]}));
  }
  return {skin, foot:join(foot), upperLength, lowerLength};
}

export function sculptSpecies(id) {
  const lion=id==='lion';
  return {
    torso:lion?lionTorso():giraffeTorso(), neck:lion?null:giraffeNeck(),
    head:lion?lionHead():giraffeHead(), tail:tail(lion),
    front:leg(lion,true), hind:leg(lion,false),
  };
}
