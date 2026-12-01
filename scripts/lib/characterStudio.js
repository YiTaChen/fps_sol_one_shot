import * as THREE from 'three';
import { CHARACTER_IDS, characterDefinition } from '../../src/characters/Characters.js';
import { createSafariModel, preloadSafariCoat } from '../../src/characters/SafariModels.js';
import { preloadLionCoat } from '../../src/characters/LionCoat.js';
import { createDuckModel } from '../../src/characters/DuckModel.js';
import { createEnemySharedAssets, createEnemySoldier } from '../../src/enemies/EnemySoldier.js';
import { createArmoryEnvironment } from '../../src/ui/ArmoryPreview.js';

const operatorHeight = characterDefinition('human').modelHeight;
const tallestHeight = Math.max(...CHARACTER_IDS.map(id => characterDefinition(id).modelHeight));
const width = 360, height = 418;
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(width, height);
renderer.setClearColor(0, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.environment = createArmoryEnvironment(renderer).texture;
scene.environmentIntensity = 0.53;
scene.add(new THREE.HemisphereLight(0xe8f4ff, 0x94816f, 0.95));

function light(color, strength, x, y, z) {
  const source = new THREE.DirectionalLight(color, strength);
  source.position.set(x, y, z);
  scene.add(source);
  return source;
}
const key = light(0xffead1, 2.5, -3, 5, -4);
key.castShadow = true;
Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: tallestHeight, bottom: -1.1, near: 0.1, far: 14 });
key.shadow.mapSize.set(1024, 1024);
key.shadow.normalBias = 0.025;
light(0xc4e1ff, 1.65, 2, 3, 3);
light(0xf6ebdf, 0.50, 3, 1, -3);

const shadowImage = document.createElement('canvas');
shadowImage.width = shadowImage.height = 128;
const brush = shadowImage.getContext('2d');
const feather = brush.createRadialGradient(64, 64, 2, 64, 64, 64);
feather.addColorStop(0, '#070b0ee0');
feather.addColorStop(0.42, '#090e1090');
feather.addColorStop(1, '#090d1000');
brush.fillStyle = feather;
brush.fillRect(0, 0, 128, 128);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.93), new THREE.MeshBasicMaterial({
  map: new THREE.CanvasTexture(shadowImage), transparent: true, depthWrite: false,
}));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
const halfHeight = 1.045;
const halfWidth = halfHeight * width / height;
const camera = new THREE.OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, 0.1, 20);
const assets = createEnemySharedAssets();

const portraits = {
  human: {
    create() {
      const model = createEnemySoldier(-1, 0, assets);
      model.contactShadow.visible = false;
      model.setRenderDetail(true, true);
      return model;
    },
    x: 2.55, z: -4.9,
  },
  // A shallower turn keeps the far eye and both ends of the bill in frame.
  duck: { create: createDuckModel, x: 2.72, z: -4.86 },
  giraffe: { create: createSafariModel, x: 4.2, z: -3.6 },
  lion: { create: createSafariModel, x: 3.8, z: -4.2 },
};

// One camera scale and ground line let the cards serve as a size comparison.
camera.zoom = operatorHeight / tallestHeight;
camera.updateProjectionMatrix();
const centerY = 0.91 / camera.zoom;

await Promise.all([preloadSafariCoat(), preloadLionCoat()]);

window.renderCharacterPortrait = function (id) {
  const character = characterDefinition(id);
  const portrait = portraits[character.rig];
  const model = portrait.create(character.id);
  camera.position.set(portrait.x, centerY + 1.14, portrait.z);
  camera.lookAt(0, centerY, 0);
  floor.scale.setScalar(character.modelHeight / operatorHeight);
  scene.add(model.root);
  try {
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/webp', 0.94);
  } finally {
    model.dispose();
  }
};
