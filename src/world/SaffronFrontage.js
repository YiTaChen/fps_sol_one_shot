import * as THREE from 'three';

function makeExchangeSeal() {
  const canvas = globalThis.document?.createElement('canvas');
  const context = canvas?.getContext('2d');
  if (!context) return null;
  canvas.width = canvas.height = 512;
  context.translate(256, 256);

  context.fillStyle = '#aa9e7c';
  context.beginPath();
  context.arc(0, 0, 250, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#2c4b4c';
  context.beginPath();
  context.arc(0, 0, 240, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#c6b884';
  context.lineWidth = 5;
  context.beginPath();
  context.arc(0, 0, 224, 0, Math.PI * 2);
  context.stroke();
  context.lineWidth = 2;
  context.beginPath();
  context.arc(0, 0, 214, 0, Math.PI * 2);
  context.stroke();

  context.fillStyle = '#d5c896';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = 'bold 55px Georgia, serif';
  context.fillText('SAFFRON', 0, -145, 360);
  context.font = 'bold 27px Georgia, serif';
  context.fillText('POWER EXCHANGE', 0, 160, 370);

  // The interrupted coil and diagonal conductor are the exchange's crest.
  context.strokeStyle = '#d5c896';
  context.lineCap = 'butt';
  context.lineJoin = 'round';
  context.lineWidth = 13;
  for (const radius of [72, 102, 132]) {
    context.beginPath();
    context.arc(0, 5, radius, -Math.PI * 0.81, Math.PI * 0.21);
    context.stroke();
    context.beginPath();
    context.arc(0, 5, radius, Math.PI * 0.19, Math.PI * 1.21);
    context.stroke();
  }
  context.fillStyle = '#2c4b4c';
  context.beginPath();
  context.moveTo(31, -136);
  context.lineTo(83, -136);
  context.lineTo(6, -12);
  context.lineTo(48, -12);
  context.lineTo(-63, 145);
  context.lineTo(-15, 22);
  context.lineTo(-64, 22);
  context.closePath();
  context.lineWidth = 21;
  context.strokeStyle = '#2c4b4c';
  context.stroke();
  context.fill();
  context.fillStyle = '#d5c896';
  context.fill();

  let state = 0x5aff02;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  // Pinholes, oxide freckles and thin vertical scratches remain in the
  // ceramic finish. They do not turn the crest into luminous signage.
  for (let index = 0; index < 560; index += 1) {
    const x = random() * 500 - 250;
    const y = random() * 500 - 250;
    if (Math.hypot(x, y) > 240) continue;
    context.fillStyle = index % 3 ? '#142d2e' : '#8e6f4b';
    context.globalAlpha = 0.16 + random() * 0.26;
    const size = 0.7 + random() * 2.4;
    context.fillRect(x, y, size, index % 9 ? size : 9 + random() * 12);
  }
  context.globalAlpha = 1;
  context.globalCompositeOperation = 'destination-out';
  for (let index = 0; index < 21; index += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 238 + random() * 12;
    context.beginPath();
    context.arc(Math.cos(angle) * radius, Math.sin(angle) * radius, 1 + random() * 5, 0, Math.PI * 2);
    context.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = 'Saffron ceramic exchange crest';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function buildSaffronFrontage(world, building) {
  const { spec, group } = building;
  const front = spec.depth * 0.5;
  const centerX = -1.72;
  const centerY = 1.71;
  const crestWidth = 1.87;
  const point = new THREE.Vector3();
  const size = new THREE.Vector3();
  const doorX = spec.doorX ?? -spec.width * 0.26;

  // Fitted tesserae follow the existing personnel opening. The stock ceramic
  // and steel batches already exist throughout Ash Market.
  for (const side of [-1, 1]) {
    for (let tile = 0; tile < 9; tile += 1) {
      world.architecture.addInstance(spec, 'ceramic',
        size.set(0.115, 0.25, 0.055), point.set(doorX + side * 0.93, 0.23 + tile * 0.272, front + 0.168),
        { module: 'door-frame' });
    }
  }
  for (let tile = -3; tile <= 3; tile += 1) {
    world.architecture.addInstance(spec, 'ceramic',
      size.set(0.265, 0.115, 0.055), point.set(doorX + tile * 0.278, 2.62, front + 0.168),
      { module: 'door-frame' });
  }
  world.architecture.addCylinder(spec, 'bareMetal',
    size.set(crestWidth, 0.028, crestWidth), point.set(centerX, centerY, front + 0.153),
    { module: 'fascia-sign', radialSegments: 16, localEuler: new THREE.Euler(Math.PI / 2, 0, 0) });

  const map = makeExchangeSeal();
  if (!map) return null;
  const geometry = new THREE.PlaneGeometry(crestWidth, crestWidth);
  const material = new THREE.MeshStandardMaterial({
    name: 'Weathered Saffron enamel',
    map,
    roughness: 0.77,
    metalness: 0.13,
    alphaTest: 0.45,
  });
  const crest = new THREE.Mesh(geometry, material);
  crest.name = 'Saffron wall-mounted power exchange seal';
  crest.position.set(centerX, centerY, front + 0.171);
  crest.receiveShadow = true;
  group.add(crest);
  return {
    dispose() {
      crest.removeFromParent();
      geometry.dispose();
      material.dispose();
      map.dispose();
    },
  };
}
