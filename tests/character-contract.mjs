import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';
import { ShoulderCamera } from '../src/player/ShoulderCamera.js';
import { CHARACTER_IDS, characterDefinition, normalizeCharacter } from '../src/characters/Characters.js';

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

export async function runCharacterContract(page) {
  checkShoulderClearance();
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
    assert.equal(await height.innerText(), `${definition.modelHeight.toFixed(2)} m`);
    assert.equal(await radio.getAttribute('aria-describedby'), await height.getAttribute('id'));
    await card.click();
    assert(await radio.isChecked());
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
    await page.evaluate(() => window.__CINDERLINE__.events.emit('game:menu'));
  }
}
