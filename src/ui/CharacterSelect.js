import { CHARACTER_IDS, characterDefinition } from '../characters/Characters.js';

export function characterPlaystyle(id) {
  switch (id) {
    case 'lion': return 'Run on all fours. Click to stand and fire. Walk while armed. Stop firing and aiming to stow automatically.';
    case 'giraffe': return 'See over cover and fire from your jaws. Your long neck is exposed above low walls. Crouch to lower it.';
    case 'yellow-duck':
    case 'white-duck': return 'Use low cover and hold your equipment with your wings.';
    default: return 'Use a shoulder-height sightline and crouch behind cover.';
  }
}

export function characterSelect(selected) {
  const cards = CHARACTER_IDS.map((id) => {
    const { name, modelHeight, readyBody } = characterDefinition(id);
    const height = readyBody ? `${modelHeight.toFixed(2)}–${readyBody.standingHeight.toFixed(2)} m` : `${modelHeight.toFixed(2)} m`;
    const portrait = new URL(`./character-art/${id}.webp`, import.meta.url).href;
    return `<label class="cl-character-card">
      <input type="radio" name="character" value="${id}" aria-label="${name}" aria-describedby="cl-height-${id}" ${id === selected ? 'checked' : ''}>
      <span class="cl-character-art"><img src="${portrait}" alt="" width="300" height="348"></span>
      <span class="cl-character-name"><span>${name}<small id="cl-height-${id}">${height}</small></span></span>
    </label>`;
  });
  return `<fieldset class="cl-character-select">
    <legend>Choose your character</legend>
    <div class="cl-character-cards">${cards.join('')}</div>
    <p class="cl-character-trait" aria-live="polite">${characterPlaystyle(selected)}</p>
  </fieldset>`;
}
