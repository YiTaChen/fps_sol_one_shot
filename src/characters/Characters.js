// In-game yellow duck standing height in metres divided by its authored height.
// The white forelock adds height at the same scale.
const duckScale = 1.13 / 1.78;

// Measured boots to the top of the standard patrol's helmet equipment at rest.
const operatorHeight = 1.8921;
const giraffeHeight = 2 * operatorHeight;
const sculptedGiraffeHeight = 2.35953; // From planted hooves to the tips of the ossicones.
const giraffeScale = giraffeHeight / sculptedGiraffeHeight;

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
    modelHeight: operatorHeight, modelScale: 1, body: null,
  }),
  'yellow-duck': duck('yellow', 'Yellow Duck', {
    crown: 1.782, standingHeight: 1.78, eye: 1.352, crouchingHeight: 1.40, crouchingEye: 1.050,
  }),
  'white-duck': duck('white', 'White Duck', {
    crown: 1.865, standingHeight: 1.86, eye: 1.358, crouchingHeight: 1.44, crouchingEye: 1.051,
  }),
  giraffe: Object.freeze({
    id: 'giraffe', name: 'Giraffe', rig: 'giraffe', modelScale: giraffeScale, modelHeight: giraffeHeight,
    body: Object.freeze({
      standingHeight: giraffeHeight,
      // The eye socket lies below the adult's short ossicones.
      standingEye: giraffeHeight - (.2585 - .080) * giraffeScale,
      // Knees flex and the neck folds under the market arcade lintel.
      crouchingHeight: 2.39,
      crouchingEye: 2.02,
      radius: 0.39 * giraffeScale,
    }),
  }),
  lion: Object.freeze({
    id: 'lion', name: 'Lion', rig: 'lion', modelScale: 1, modelHeight: 1.11,
    body: Object.freeze({ standingHeight: 1.11, standingEye: .90, crouchingHeight: .94, crouchingEye: .74, radius: .39 }),
    readyBody: Object.freeze({ standingHeight: 1.70, standingEye: 1.47, crouchingHeight: 1.22, crouchingEye: 1.03, radius: .39 }),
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
