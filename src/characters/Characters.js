export const CHARACTER_IDS = Object.freeze(['human', 'yellow-duck', 'white-duck']);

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
