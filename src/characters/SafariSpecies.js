import { giraffeTorso, giraffeTail, giraffeLeg } from './GiraffeBody.js';
import { giraffeHead } from './GiraffeHead.js';
import { lionHead } from './LionHead.js';
import { lionTorso, lionTail, lionLeg } from './LionBody.js';

export function sculptSpecies(id) {
  if (id === 'lion') {
    return { torso: lionTorso(), head: lionHead(), tail: lionTail(),
      front: lionLeg(true), hind: lionLeg(false) };
  }
  return { torso: giraffeTorso(), head: giraffeHead(), tail: giraffeTail(),
    front: giraffeLeg(true), hind: giraffeLeg(false) };
}
