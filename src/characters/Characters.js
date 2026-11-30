// In-game yellow duck standing height in metres divided by its authored height.
// The white forelock adds height at the same scale.
const duckScale = 1.13 / 1.78;

function duck(plumage, name, { crown, standingHeight, eye, crouchingHeight, crouchingEye }) {
  return Object.freeze({
    id: `${plumage}-duck`, name, rig: 'duck', plumage,
    modelScale: duckScale, modelHeight: crown * duckScale,
    body: Object.freeze({
      standingHeight: standingHeight * duckScale,
      standingEye: eye * duckScale,
      crouchingHeight: crouchingHeight * duckScale,
      crouchingEye: crouchingEye * duckScale,
      radius: 0.57 * duckScale,
    }),
  });
}

const characters = Object.freeze({
  human: Object.freeze({
    id: 'human', name: 'Operator', rig: 'human', plumage: null,
    modelHeight: 1.865, modelScale: 1, body: null,
  }),
  'yellow-duck': duck('yellow', 'Yellow Duck', {
    crown: 1.782, standingHeight: 1.78, eye: 1.352, crouchingHeight: 1.40, crouchingEye: 1.050,
  }),
  'white-duck': duck('white', 'White Duck', {
    crown: 1.865, standingHeight: 1.86, eye: 1.358, crouchingHeight: 1.44, crouchingEye: 1.051,
  }),
});

export const CHARACTER_IDS = Object.freeze(Object.keys(characters));

export function normalizeCharacter(id) {
  return typeof id === 'string' && Object.hasOwn(characters, id) ? id : 'human';
}

export function characterDefinition(id) {
  return characters[normalizeCharacter(id)];
}

export function characterBody(id) {
  return characterDefinition(id).body;
}

const STORAGE_KEY = 'cinderline.character.v1';

export function readCharacter() {
  try {
    return normalizeCharacter(localStorage.getItem(STORAGE_KEY));
  } catch {
    return 'human';
  }
}

export function saveCharacter(id) {
  try {
    localStorage.setItem(STORAGE_KEY, normalizeCharacter(id));
  } catch {
    // The current session keeps the selection when storage is unavailable.
  }
}
