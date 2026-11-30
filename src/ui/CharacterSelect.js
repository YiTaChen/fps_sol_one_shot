import { CHARACTER_IDS, characterDefinition } from '../characters/Characters.js';

export function characterSelect(selected) {
  const cards = CHARACTER_IDS.map((id) => {
    const { name, modelHeight } = characterDefinition(id);
    const portrait = new URL(`./character-art/${id}.webp`, import.meta.url).href;
    return `<label class="cl-character-card">
      <input type="radio" name="character" value="${id}" aria-label="${name}" aria-describedby="cl-height-${id}" ${id === selected ? 'checked' : ''}>
      <span class="cl-character-art"><img src="${portrait}" alt="" width="300" height="348"></span>
      <span class="cl-character-name"><span>${name}<small id="cl-height-${id}">${modelHeight.toFixed(2)} m</small></span></span>
    </label>`;
  });
  return `<fieldset class="cl-character-select">
    <legend>Choose your character</legend>
    <div class="cl-character-cards">${cards.join('')}</div>
  </fieldset>`;
}
