import { CHARACTER_IDS } from '../characters/Characters.js';

const PORTRAITS = {
  human: ['Operator', new URL('./character-art/human.webp', import.meta.url).href],
  'yellow-duck': ['Yellow Duck', new URL('./character-art/yellow-duck.webp', import.meta.url).href],
  'white-duck': ['White Duck', new URL('./character-art/white-duck.webp', import.meta.url).href],
};

export function characterSelect(selected) {
  const cards = CHARACTER_IDS.map((id) => {
    const [name, portrait] = PORTRAITS[id];
    return `<label class="cl-character-card">
      <input type="radio" name="character" value="${id}" ${id === selected ? 'checked' : ''}>
      <span class="cl-character-art"><img src="${portrait}" alt="" width="300" height="348"></span>
      <span class="cl-character-name">${name}</span>
    </label>`;
  });
  return `<fieldset class="cl-character-select">
    <legend>Choose your character</legend>
    <div class="cl-character-cards">${cards.join('')}</div>
  </fieldset>`;
}
