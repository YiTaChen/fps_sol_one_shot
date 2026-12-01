import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';
import { ShoulderCamera } from '../src/player/ShoulderCamera.js';
import { CHARACTER_IDS, characterDefinition, normalizeCharacter } from '../src/characters/Characters.js';
import { createSafariModel } from '../src/characters/SafariModels.js';

function checkLionDistanceDetail() {
  const model = createSafariModel('lion');
  try {
    const head = model.head.getObjectByName('face-and-mane');
    const from = head.localToWorld(new THREE.Vector3(0, .02, -2));
    const aim = head.localToWorld(new THREE.Vector3(0, .02, 0)).sub(from).normalize();
    const ray = new THREE.Raycaster(from, aim);
    const fine = head.geometry;
    const closeHit = ray.intersectObject(head, false)[0];
    model.setRenderDetail(false);
    const distant = head.geometry;
    assert(distant.index.count < fine.index.count / 2, 'distant lion retained close-up geometry');
    const farHit = ray.intersectObject(head, false)[0];
    assert(closeHit && farHit && closeHit.point.distanceTo(farHit.point) < 1e-6,
      'changing drawing detail shifted the lion hit surface');
    assert.equal(head.geometry, distant, 'picking changed drawing detail');
    model.setRenderDetail(true);
    assert.equal(head.geometry, fine);
  } finally {
    model.dispose();
  }
}

function checkShoulderClearance() {
  const physics = new PhysicsWorld();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1, 0);
  const shoulder = new ShoulderCamera(camera, physics);
  const player = { yaw: 0, bodyScale: 0.65 };
  physics.addStatic({ id: 'right-crate', min: [0, 0, 0.40], max: [1.2, 2, 1.7] });
  assert(shoulder.prepare(player));
  assert(camera.position.x < 0 && camera.position.z > 1.5, 'blocked right shoulder hid the avatar');
  shoulder.restore();
  physics.staticColliders.length = 0;
  assert(shoulder.prepare(player));
  assert(camera.position.x < 0, 'camera oscillated back across a clear shoulder');
  shoulder.restore();
  physics.addStatic({ id: 'rear-wall', min: [-3, 0, 0.35], max: [3, 2, 1.1] });
  assert.equal(shoulder.prepare(player), false, 'camera crossed the wall behind both shoulders');
  assert.deepEqual(camera.position.toArray(), [0, 1, 0]);
}

async function checkGiraffeHeight(page) {
  const heights = await page.evaluate(async () => {
    const game = window.__CINDERLINE__;
    // Measure normal standing height after the previous crouch and restart.
    await window.__FPS_TEST__.step(45);
    function bodyHeight(rig) {
      const point = rig.root.position.clone();
      let top = -Infinity;
      let bottom = Infinity;
      rig.root.updateWorldMatrix(true, true);
      rig.root.traverse(mesh => {
        const zone = mesh.userData.hitZone;
        if (!mesh.isMesh || !zone || zone === 'weapon') return;
        for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
          mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
          top = Math.max(top, point.y);
          bottom = Math.min(bottom, point.y);
        }
      });
      return top - bottom;
    }
    const patrolHeight = id => {
      const rig = game.enemies.enemies.find(enemy => enemy.characterId === id).rig;
      for (let i = 0; i < 45; i++) rig.animate(1 / 60, 0, 0, false, 0, false);
      return bodyHeight(rig);
    };
    const player = bodyHeight(game.playerAvatar);
    const npc = patrolHeight('giraffe');
    const human = patrolHeight('human');

    const api = window.__FPS_TEST__;
    if (game.state.shoulderView) {
      api.setInput({ KeyV: true });
      await api.step(1);
    }
    api.setInput({ crouch: true });
    await api.step(45);
    const point = game.player.position.clone();
    game.context.animalMuzzle(point);
    const eye = game.playerAvatar.eyeWorld(point).y - game.player.position.y;
    return { player, npc, human, hidden: !game.playerAvatar.root.visible,
      firstPersonEyeError: eye - game.player.eyeHeight };
  });
  assert(heights.hidden && Math.abs(heights.firstPersonEyeError) < .01,
    'First-person crouched shots must sample the lowered mouth pose');
  const expected = 2 * characterDefinition('human').modelHeight;
  assert.equal(characterDefinition('giraffe').modelHeight, expected);
  for (const height of [heights.player, heights.npc]) {
    assert(Math.abs(height - expected) < .01, `Giraffe mesh measures ${height} m (${JSON.stringify(heights)})`);
    // Patrol helmets and idle poses vary slightly between characters.
    assert(Math.abs(height - 2 * heights.human) < .05, 'Giraffe should stand twice as tall as a human NPC');
  }
}

async function checkLionFireTransition(page) {
  const poses = await page.evaluate(async () => {
    const game = window.__CINDERLINE__;
    const api = window.__FPS_TEST__;
    const pose = () => ({ ready: game.player.snapshot.lionReady, ammo: game.rifle.magazine,
      height: game.player.capsule.height, eye: game.player.eyeHeight });
    api.setInput({ ads: true });
    await api.step(40);
    const resting = pose();
    api.setInput({ fire: true });
    await api.step(1);
    api.setInput({});
    await api.step(12);
    const rising = pose();
    await api.step(18);
    const standing = pose();
    await api.step(120);
    return { resting, rising, standing, stowed: pose() };
  });
  const { resting, rising, standing, stowed } = poses;
  assert.equal(resting.ready, 0, 'aim alone raised the lion');
  assert(rising.ready > 0 && rising.ready < 1 && rising.height > resting.height);
  assert.equal(rising.ammo, resting.ammo, 'shot left before the paws reached the weapon');
  assert.equal(standing.ready, 1);
  assert.equal(standing.ammo, resting.ammo - 1, 'a released tap must fire exactly once');
  assert(Math.abs(standing.eye - characterDefinition('lion').readyBody.standingEye) < .01);
  assert.deepEqual(stowed, { ...resting, ammo: standing.ammo });
}

export async function runCharacterContract(page) {
  checkShoulderClearance();
  checkLionDistanceDetail();
  assert.equal(normalizeCharacter('retired-operator'), 'human');
  const start = page.locator('[data-screen="start"]');
  const cards = start.locator('.cl-character-card');
  assert.equal(await cards.count(), CHARACTER_IDS.length);
  assert(await start.getByRole('radio', { name: 'Operator', exact: true }).isChecked());
  assert(await cards.locator('img').evaluateAll((images) => images.every((image) => image.complete && image.naturalWidth > 0)));

  for (const id of [...CHARACTER_IDS.filter((id) => id !== 'human'), 'human']) {
    const definition = characterDefinition(id);
    const card = cards.filter({ has: page.getByRole('radio', { name: definition.name, exact: true }) });
    const radio = card.getByRole('radio');
    const height = card.locator('small');
    assert(await height.isVisible());
    const heightText = definition.readyBody ? '1.11–1.70 m' : `${definition.modelHeight.toFixed(2)} m`;
    assert.equal(await height.innerText(), heightText);
    assert.equal(await radio.getAttribute('aria-describedby'), await height.getAttribute('id'));
    await card.click();
    assert(await radio.isChecked());
    const style = await start.locator('.cl-character-trait').innerText();
    if (id === 'lion') assert.match(style, /stand and fire/i);
    if (id === 'giraffe') assert.match(style, /jaws/i);
    await start.locator('[data-action="start"]').click();
    const result = await page.evaluate(async () => {
      const game = window.__CINDERLINE__;
      const api = window.__FPS_TEST__;
      const roster = () => game.enemies.enemies.map((enemy) => {
        if (enemy.characterId !== enemy.rig.characterId || enemy.weapon.id !== enemy.rig.weaponId) {
          throw new Error('Patrol appearance or held equipment differs from its game state');
        }
        return enemy.rig.characterId;
      });
      const first = roster();
      api.setInput({ Digit2: true, KeyV: true });
      await api.step(2);
      api.setInput({});
      const equipped = [game.playerAvatar.characterId, game.rifle.character, game.playerAvatar.weaponId];
      const visible = game.shoulderCamera.active && game.playerAvatar.root.visible;
      const measure = () => ({
        eye: game.player.eyePosition.y - game.player.position.y,
        body: game.player.capsule.height,
        enemyTarget: game.enemies._playerHeight,
      });
      const standing = measure();
      api.setInput({ ControlLeft: true });
      await api.step(40);
      const crouched = measure();
      api.setInput({});
      await api.restart();
      return { selected: api.state().characterId, equipped, visible, first, retry: roster(), resetRig: game.rifle.character,
        standing, crouched, restartEye: game.player.eyeHeight };
    });
    assert.equal(result.selected, id);
    assert.deepEqual(result.equipped, [id, id, 'sidearm']);
    assert(result.visible, `${id} shoulder view did not show the equipped avatar at deployment`);
    assert.equal(result.resetRig, id);
    const body = definition.body ?? { standingHeight: 1.78, crouchingHeight: 1.16, standingEye: 1.66, crouchingEye: 1.04 };
    assert(Math.abs(result.standing.eye - body.standingEye) < 0.003);
    assert(Math.abs(result.restartEye - body.standingEye) < 0.003);
    assert(Math.abs(result.crouched.eye - body.crouchingEye) < 0.003);
    for (const [pose, expected] of [[result.standing, body.standingHeight], [result.crouched, body.crouchingHeight]]) {
      assert(Math.abs(pose.body - expected) < 0.004 && Math.abs(pose.enemyTarget - expected) < 0.004);
    }
    assert(result.first.every((id) => CHARACTER_IDS.includes(id)));
    assert.equal(new Set(result.first).size, Math.min(CHARACTER_IDS.length, result.first.length));
    assert.deepEqual(result.retry, result.first);
    if (id === 'giraffe') await checkGiraffeHeight(page);
    if (id === 'lion') await checkLionFireTransition(page);
    await page.evaluate(() => window.__CINDERLINE__.events.emit('game:menu'));
  }
}
