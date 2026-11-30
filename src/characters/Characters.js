export const CHARACTER_IDS = Object.freeze(['human', 'yellow-duck', 'white-duck']);

const yellowBody = Object.freeze({
  standingHeight: 0.89, standingEye: 0.724, crouchingHeight: 0.70, crouchingEye: 0.55, radius: 0.285,
});
const whiteBody = Object.freeze({ ...yellowBody, standingHeight: 0.93, standingEye: 0.733, crouchingHeight: 0.72, crouchingEye: 0.557 });

export function characterBody(id) {
  if (id === 'yellow-duck') return yellowBody;
  if (id === 'white-duck') return whiteBody;
  return null;
}

export function normalizeCharacter(id) {
  return CHARACTER_IDS.includes(id) ? id : 'human';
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
