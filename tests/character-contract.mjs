import assert from 'node:assert/strict';
import { CHARACTER_IDS, normalizeCharacter } from '../src/characters/Characters.js';

export async function runCharacterContract(page) {
  assert.equal(normalizeCharacter('retired-operator'), 'human');
  const start = page.locator('[data-screen="start"]');
  const cards = start.locator('.cl-character-card');
  assert.equal(await cards.count(), 3);
  assert(await start.getByRole('radio', { name: 'Operator', exact: true }).isChecked());
  assert(await cards.locator('img').evaluateAll((images) => images.every((image) => image.complete && image.naturalWidth > 0)));

  for (const [id, label] of [['yellow-duck', 'Yellow Duck'], ['white-duck', 'White Duck'], ['human', 'Operator']]) {
    await cards.filter({ hasText: label }).click();
    assert(await start.getByRole('radio', { name: label, exact: true }).isChecked());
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
      await api.restart();
      return { selected: api.state().characterId, equipped, visible, first, retry: roster(), resetRig: game.rifle.character };
    });
    assert.equal(result.selected, id);
    assert.deepEqual(result.equipped, [id, id, 'sidearm']);
    assert(result.visible);
    assert.equal(result.resetRig, id);
    assert.deepEqual(new Set(result.first), new Set(CHARACTER_IDS));
    assert.deepEqual(result.retry, result.first);
    await page.evaluate(() => window.__CINDERLINE__.events.emit('game:menu'));
  }
}
