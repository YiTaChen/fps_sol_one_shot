import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import * as THREE from "three";
import { EventBus, RngService } from "../src/core/index.js";
import {
  ENEMY_REACTION_MAX,
  ENEMY_REACTION_MIN,
  ENEMY_VISION_HALF_ANGLE_DEGREES,
  EnemyDirector,
  EnemyState,
} from "../src/enemies/EnemyDirector.js";
import { PhysicsWorld } from "../src/physics/PhysicsWorld.js";
import { CHARACTER_IDS, characterDefinition, characterBody } from "../src/characters/Characters.js";
import { createCharacterRig } from "../src/enemies/CharacterRig.js";

const STEP = 1 / 60;
const UP = new THREE.Vector3(0, 1, 0);

function createHarness(seed = 0x51a17e) {
  const scene = new THREE.Scene();
  const events = new EventBus();
  const physics = new PhysicsWorld();
  physics.addStatic({
    id: "contract-ground",
    min: new THREE.Vector3(-50, -1, -50),
    max: new THREE.Vector3(50, 0, 50),
    material: "concrete",
  });
  const player = {
    position: new THREE.Vector3(-44, 0.02, 1.2),
    eyePosition: new THREE.Vector3(-44, 1.68, 1.2),
    velocity: new THREE.Vector3(),
    damageEvents: 0,
    damageTotal: 0,
    applyDamage(amount) {
      this.damageEvents += 1;
      this.damageTotal += Number(amount) || 0;
      return true;
    },
  };
  player.snapshot = {
    position: player.position,
    eyePosition: player.eyePosition,
    velocity: player.velocity,
    health: 100,
    alive: true,
    crouched: false,
    eyeHeight: 1.66,
  };
  const state = {
    phase: "playing",
    seed,
    player: player.snapshot,
    playerSnapshot: player.snapshot,
  };
  const director = new EnemyDirector({
    player,
    count: 1,
    activeLimit: 1,
  });
  director.init({
    scene,
    events,
    physics,
    rng: new RngService(seed),
    state,
  });
  return { director, events, physics, player, scene, state };
}

function placePlayer(player, angleDegrees, distance = 14, from = new THREE.Vector3()) {
  const angle = THREE.MathUtils.degToRad(angleDegrees);
  player.position.set(
    from.x + Math.sin(angle) * distance,
    0.02,
    from.z - Math.cos(angle) * distance,
  );
  player.eyePosition.copy(player.position).addScaledVector(UP, 1.66);
}

function resetEnemy(enemy) {
  enemy.rig.root.position.set(0, 0.015, 0);
  enemy.rig.root.rotation.set(0, 0, 0);
  enemy.rig.setGround(0.015);
  enemy.groundY = 0.015;
  enemy.alive = true;
  enemy.despawned = false;
  enemy.rig.root.visible = true;
  enemy.health = 100;
  enemy.state = EnemyState.IDLE;
  enemy.previousState = EnemyState.IDLE;
  enemy.stateTime = 0;
  enemy.alerted = false;
  enemy.canSeePlayer = false;
  enemy.detection = 0;
  enemy.lastSeenTime = -100;
  enemy.lastHeardTime = -100;
  enemy.reactionTimer = 0;
  enemy.reactionDuration = 0;
  enemy.aimSettleTimer = 0.2;
  enemy.aimPoint.set(0, 1.55, -14);
  enemy.aimVelocity.set(0, 0, 0);
  enemy.aimAlignment = 1;
  enemy.shotsFired = 0;
  enemy.burstShotIndex = 0;
  enemy.burstRemaining = 0;
  enemy.shotTimer = 0;
  enemy.magazine = 30;
  enemy.deathTime = 0;
}

function stepDirector(director, frames, present = false) {
  for (let frame = 0; frame < frames; frame += 1) {
    director.fixedUpdate(STEP);
    if (present) director.update(STEP);
  }
}

function checkCharacterCast(director, physics) {
  const seed = 957;
  const cast = (appearanceSeed) => {
    director.reset(seed, { totalCount: CHARACTER_IDS.length * 2, activeLimit: CHARACTER_IDS.length, appearanceSeed });
    return director.enemies.map((enemy) => ({
      skin: enemy.characterId,
      spawn: enemy.spawnPosition.toArray(),
      speed: enemy.moveSpeed,
      weapon: enemy.weapon.id,
    }));
  };
  const first = cast(11);
  assert.deepEqual(new Set(first.map((e) => e.skin)), new Set(CHARACTER_IDS));
  assert.deepEqual(cast(11), first, "same replay seed should reproduce the cast");
  const next = cast(132);
  assert.notDeepEqual(next.map((e) => e.skin), first.map((e) => e.skin));
  const gameplay = (roster) => roster.map(({ spawn, speed, weapon }) => [spawn, speed, weapon]);
  assert.deepEqual(gameplay(first), gameplay(next), "cosmetics changed game RNG");

  const direction = new THREE.Vector3(0, 0, 1);
  const origin = new THREE.Vector3();
  for (const [index, enemy] of director.enemies.entries()) {
    enemy.rig.root.position.set(index * 5, 0, 0);
    enemy.rig.root.rotation.set(0, 0, 0);
    enemy.rig.setGround(0);
    const definition = characterDefinition(enemy.characterId);
    if (definition.rig !== "duck") continue;
    const { body, modelScale } = definition;
    // Probe anatomical landmarks in the mesh's authoring units from the front.
    const ray = (x, y, z = -4, limit = 6) => physics.raycast(
      origin.set(index * 5 + x * modelScale, y * modelScale, z * modelScale), direction, limit * modelScale,
    );
    assert.equal(enemy.collider.height, body.standingHeight);
    const face = enemy.rig.bodyRoot.getObjectByName("duck-crown");
    const checkPose = (height, eye) => {
      enemy.rig.root.updateMatrixWorld(true);
      const crown = new THREE.Box3().setFromObject(face, true).max.y;
      assert.ok(Math.abs(enemy.rig.eyeWorld(new THREE.Vector3()).y - eye) < 0.006, "rig eye differs from camera");
      assert.ok(Math.abs(crown - height) < 0.012, "rig crown differs from capsule");
    };
    checkPose(body.standingHeight, body.standingEye);
    const forehead = ray(0, 1.54);
    // The short and long bills have different lip heights. Probe the visible
    // tip itself so a head-zone hit on the throat cannot pass as a bill hit.
    const billMesh = enemy.rig.bodyRoot.getObjectByName("bill-and-lids");
    const positions = billMesh.geometry.attributes.position;
    let tipIndex = 0;
    for (let i = 1; i < positions.count; i++) {
      if (positions.getZ(i) < positions.getZ(tipIndex)) tipIndex = i;
    }
    const tip = billMesh.localToWorld(new THREE.Vector3().fromBufferAttribute(positions, tipIndex));
    assert.equal(forehead?.hitZone, "head", "duck head");
    // Cover the closed end and the curved upper surface beside it.
    for (const height of [tip.y, tip.y + 0.002]) {
      const bill = ray(0, height / modelScale);
      assert.equal(bill?.hitZone, "head", "projecting bill");
      assert.ok(bill.point.z < forehead.point.z && Math.abs(bill.point.z - tip.z) < 0.005,
        "bill collision does not match its projecting tip");
    }
    assert.equal(ray(0, 0.62)?.hitZone, "torso", "duck breast");
    assert.equal(ray(-0.224, 0.05)?.hitZone, "leg", "webbed foot");
    assert.equal(ray(0, 0.04), null, "empty floor between feet");
    assert.equal(ray(0.57, 1.68), null, "empty corner beside the crown");
    assert.equal(ray(0, (body.standingHeight + 0.04) / modelScale), null, "ray over the shorter duck");
    assert.equal(ray(0, 1.54, -1.20, 1.02)?.hitZone, "head", "short ray inside broad phase");
    for (let i = 0; i < 60; i++) enemy.rig.animate(STEP, 0, 0, false, 0, false, { crouch: 1 });
    checkPose(body.crouchingHeight, body.crouchingEye);
    for (let i = 0; i < 60; i++) enemy.rig.animate(STEP);
    for (const weapon of ["precision", "sidearm", "melee", "pulse", "vesper"]) {
      assert.ok(enemy.rig.setWeapon(weapon));
      assert.equal(enemy.rig.rifle.children.length, 1);
      assert.equal(enemy.rig.rifle.children[0].userData.weaponId, weapon);
      enemy.rig.animate(STEP, 0.6, 0.7, true, 0, false, { airborne: true });
      const held = enemy.rig.heldPosition(new THREE.Vector3());
      assert.ok(held.toArray().every(Number.isFinite));
      const muzzle = enemy.rig.muzzleWorld(new THREE.Vector3());
      if (weapon === "precision") {
        const barrel = muzzle.distanceTo(held) / modelScale;
        assert.ok(barrel > 0.56 && barrel < 0.76, "duck's held equipment uses its scale");
      }
    }
  }
  const giraffe = director.enemies.find((enemy) => enemy.characterId === "giraffe");
  director.physics.addStatic({ id: "market-lintel", min: [-30, 2.48, -10.7], max: [-26, 4.2, -9.15] });
  const farSide = new THREE.Vector3(-28, .015, -15);
  giraffe.rig.root.position.set(-28, .015, -5);
  giraffe.rig.root.rotation.y = 0;
  let passedUnderneath = false;
  for (let i = 0; i < 360; i++) {
    director.time += STEP;
    director.updateGiraffeClearance(giraffe, STEP);
    director._moveToward(giraffe, farSide, giraffe.moveSpeed, STEP);
    const z = giraffe.rig.root.position.z;
    if (z < -9.7 && z > -10.2) {
      assert(giraffe.collider.height < 2.46 && giraffe.eyeHeight < 2.10);
      passedUnderneath = true;
    }
  }
  assert(passedUnderneath && giraffe.rig.root.position.z < -14, "giraffe patrol stuck at a market doorway");
  assert.equal(giraffe.collider.height, giraffe.character.body.standingHeight, "patrol kept its neck folded outside");

  const lion = director.enemies.find((enemy) => enemy.characterId === "lion");
  const start = lion.rig.root.position.clone();
  const destination = start.clone().add(new THREE.Vector3(0, 0, -8));
  director._moveToward(lion, destination, lion.moveSpeed, STEP);
  const runDistance = lion.rig.root.position.distanceTo(start);
  lion.rig.root.position.copy(start);
  lion.state = EnemyState.AIM;
  lion.canSeePlayer = true;
  lion.aimPoint.copy(destination).y += 1;
  const initialAmmo = lion.magazine;
  for (let i = 0; i < 27; i++) director.updateLionStance(lion, STEP, true);
  assert(lion.lionStance.ready > 0 && lion.lionStance.ready < 1);
  director._fire(lion);
  assert.equal(lion.magazine, initialAmmo, "a patrol lion fired before its paws reached the grip");
  director.updateLionStance(lion, STEP, true);
  assert.equal(lion.collider.height, lion.character.readyBody.standingHeight);
  director._fire(lion);
  assert.equal(lion.magazine, initialAmmo - 1, "the upright patrol lion did not fire");
  director._moveToward(lion, destination, lion.moveSpeed, STEP);
  assert(lion.rig.root.position.distanceTo(start) / runDistance < .6, "armed lion moved at its running speed");
  lion.rig.root.position.copy(start);
  lion.state = EnemyState.PATROL;
  lion.canSeePlayer = false;
  for (let i = 0; i < 54; i++) director.updateLionStance(lion, STEP, true);
  assert(lion.lionStance.ready > 0 && lion.lionStance.ready < 1, "lion snapped back to running");
  for (let i = 0; i < 16; i++) director.updateLionStance(lion, STEP, true);
  assert.equal(lion.collider.height, lion.character.body.standingHeight);
  const shooter = director.enemies.find((e) => e.characterId === 'human');
  const player = director.player;
  const build = characterBody("yellow-duck");
  director.state.characterId = "yellow-duck";
  player.position.set(shooter.rig.root.position.x, 0, -4);
  player.eyePosition.copy(player.position).addScaledVector(UP, build.standingEye);
  Object.assign(player.snapshot, { stanceHeight: build.standingHeight, capsuleRadius: build.radius });
  director._resolvePlayer();
  const clear = [];
  const unsubscribe = director.events.on("projectile:spawn", (shot) => clear.push(shot.clearShot));
  for (const targetHeight of [build.standingHeight + 0.40, build.standingHeight * 0.48]) {
    shooter.aimPoint.copy(player.position).addScaledVector(UP, targetHeight);
    director._fire(shooter);
  }
  unsubscribe();
  assert.deepEqual(clear, [false, true], "enemy fire should pass above a duck player and hit its breast");
  physics.addStatic({ id: "low-counter", min: [-2, 0, -2.2], max: [CHARACTER_IDS.length * 5, 1.10, -1.9] });
  for (const enemy of director.enemies) {
    director._playerPosition.copy(enemy.rig.root.position).add(new THREE.Vector3(0, 1.65, -12));
    director._updatePerception(enemy, 0.2);
    assert.equal(enemy.canSeePlayer, enemy.eyeHeight > 1.1, "perception should follow the character's eyes over cover");
  }
  for (const enemy of director.enemies) director.applyDamage(enemy.id, 1000, "torso");
  stepDirector(director, CHARACTER_IDS.length * 100);
  assert.equal(director.spawnedCount, CHARACTER_IDS.length * 2);
  assert.deepEqual(new Set(director.enemies.slice(CHARACTER_IDS.length).map((enemy) => enemy.characterId)), new Set(CHARACTER_IDS),
    "reinforcements should draw from the same shuffled cast");
}

function checkGiraffeExposure() {
  const { director, player, physics, state, events } = createHarness();
  const rig = createCharacterRig(-1, 0, director.sharedAssets, "vesper", "giraffe");
  try {
    director.reset(31, { totalCount: 5, activeLimit: 5, appearanceSeed: 71 });
    for (const enemy of director.enemies) enemy.rig.root.position.set(35 + enemy.id, 0, 30);
    const shooter = director.enemies.find(enemy => enemy.characterId === "human");
    shooter.rig.root.position.set(-8, .015, 0);
    shooter.rig.root.rotation.y = -Math.PI / 2;
    shooter.rig.animate(STEP);
    shooter.rng = { next: () => 0 };
    state.characterId = "giraffe";
    director.playerTargetRig = rig;
    rig.setGround(.015);
    rig.root.visible = false; // First-person rendering hides only the mesh.
    player.position.copy(rig.root.position);
    const points = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    function pose(fold) {
      rig.animate(STEP, 0, 0, false, 0, false, { crouchBlend: fold });
      rig.sampleBodyTargets(points);
      player.eyePosition.copy(points[2]);
      director._resolvePlayer();
      const trunk = rig.bodyRoot.getObjectByName("giraffe-coat");
      rig.root.updateWorldMatrix(true, true);
      const ray = new THREE.Raycaster(points[1].clone().add(new THREE.Vector3(-5, 0, 0)), new THREE.Vector3(1, 0, 0));
      const canonical = [];
      THREE.SkinnedMesh.prototype.raycast.call(trunk, ray, canonical);
      const actual = ray.intersectObject(trunk, false)[0];
      assert(canonical.length && actual && Math.abs(actual.distance - Math.min(...canonical.map(h => h.distance))) < 1e-5,
        "the fast neck picker must follow the current rendered skin");
    }
    pose(0);
    assert(points[0].y < points[1].y && points[1].y < points[2].y);
    const observer = shooter.rig.root.position.clone();
    observer.y += shooter.eyeHeight;
    // Place the wall between the observer's rays to the neck and head.
    const wallX = -2;
    const sightHeight = point => THREE.MathUtils.lerp(observer.y, point.y, (wallX - observer.x) / (point.x - observer.x));
    const top = (sightHeight(points[1]) + sightHeight(points[2])) / 2;
    const wall = physics.addStatic({ id: "giraffe-cover", min: [wallX, 0, -5], max: [wallX + .04, top, 5] });
    director._updatePerception(shooter, .2);
    assert(shooter.canSeePlayer && shooter.visibleLandmark === 2, "the head visible over cover went undetected");
    const shots = [];
    const off = events.on("projectile:spawn", shot => shots.push(shot.clearShot));
    const fireAt = p => { shooter.aimPoint.copy(p); director._fire(shooter); };
    fireAt(points[0]);
    fireAt(points[2]);
    assert.deepEqual(shots, [false, true], "cover must stop chest hits while the exposed head remains vulnerable");
    pose(1);
    director._updatePerception(shooter, .2);
    assert(!shooter.canSeePlayer, "folded giraffe remained visible through a wall");
    physics.staticColliders.splice(physics.staticColliders.indexOf(wall), 1);
    pose(0);
    for (const p of points) fireAt(p);
    fireAt(rig.root.position.clone().add(new THREE.Vector3(0, .23, 0)));
    assert.deepEqual(shots.slice(2), [true, true, true, false], "shots must follow the chest, neck, head and gap between legs");
    off();
  } finally {
    rig.dispose();
    director.dispose();
  }
}

export function runEnemyAiContract() {
  checkGiraffeExposure();
  const harness = createHarness();
  const { director, events, player } = harness;
  const enemy = director.enemies[0];

  resetEnemy(enemy);
  for (const angle of [-34, 34]) {
    placePlayer(player, angle, 14, enemy.rig.eyeWorld?.(new THREE.Vector3()) ?? enemy.rig.root.position);
    director._resolvePlayer();
    director._updatePerception(enemy, enemy.perceptionInterval);
    assert.equal(
      enemy.canSeePlayer,
      true,
      `player at ${angle}° should be inside the vision cone`,
    );
    enemy.detection = 0;
  }
  for (const angle of [-36, 36, 180]) {
    placePlayer(player, angle, 14, enemy.rig.eyeWorld?.(new THREE.Vector3()) ?? enemy.rig.root.position);
    director._resolvePlayer();
    director._updatePerception(enemy, enemy.perceptionInterval);
    assert.equal(
      enemy.canSeePlayer,
      false,
      `player at ${angle}° should be outside the vision cone`,
    );
    enemy.detection = 0;
  }
  assert.equal(ENEMY_VISION_HALF_ANGLE_DEGREES, 35);

  resetEnemy(enemy);
  placePlayer(player, 0, 16);
  let alertGuard = 0;
  while (!enemy.alerted && alertGuard < 90) {
    stepDirector(director, 1);
    alertGuard += 1;
  }
  assert.equal(enemy.alerted, true, "front-facing player was never detected");
  assert.ok(
    enemy.reactionDuration >= ENEMY_REACTION_MIN
      && enemy.reactionDuration <= ENEMY_REACTION_MAX,
    `reaction ${enemy.reactionDuration}s was outside the 2–4s contract`,
  );
  const measuredReaction = enemy.reactionDuration;
  const shotsAtAlert = enemy.shotsFired;
  stepDirector(
    director,
    Math.max(1, Math.floor((enemy.reactionDuration - 0.08) / STEP)),
  );
  assert.equal(
    enemy.shotsFired,
    shotsAtAlert,
    "enemy fired before its reaction window elapsed",
  );
  stepDirector(director, Math.ceil(1.2 / STEP));
  assert.ok(enemy.shotsFired > shotsAtAlert, "enemy never attacked after reacting");

  resetEnemy(enemy);
  placePlayer(player, 0, 14);
  director._resolvePlayer();
  enemy.alerted = true;
  enemy.canSeePlayer = true;
  enemy.aimPoint.copy(player.eyePosition);
  const oldAimX = enemy.aimPoint.x;
  player.position.x += 8;
  player.eyePosition.x += 8;
  director._resolvePlayer();
  director._updateAimTracking(enemy, STEP);
  assert.ok(
    enemy.aimPoint.x > oldAimX && enemy.aimPoint.x < player.eyePosition.x - 1,
    "aim point snapped directly to a strafing player",
  );
  const firstLag = enemy.aimPoint.distanceTo(player.eyePosition);
  for (let frame = 0; frame < 120; frame += 1) {
    director._updateAimTracking(enemy, STEP);
  }
  assert.ok(
    enemy.aimPoint.distanceTo(player.eyePosition) < firstLag * 0.25,
    "aim tracking did not converge gradually",
  );

  resetEnemy(enemy);
  placePlayer(player, 0, 18);
  director._resolvePlayer();
  enemy.alerted = true;
  enemy.canSeePlayer = true;
  enemy.accuracy = 0.58;
  enemy.aimPoint.copy(player.eyePosition);
  enemy.rig.root.updateMatrixWorld(true);
  let hits = 0;
  let shots = 0;
  const stopListening = events.on("projectile:spawn", (event) => {
    if (event?.kind !== "enemy") return;
    shots += 1;
    if (event.clearShot) hits += 1;
  });
  for (let shot = 0; shot < 240; shot += 1) {
    enemy.burstShotIndex = shot % 4;
    director._fire(enemy);
  }
  stopListening();
  assert.equal(shots, 240);
  assert.ok(
    hits > 15 && hits < shots - 15,
    `enemy spread must produce both hits and misses (hits=${hits}/${shots})`,
  );

  director.applyDamage(enemy.id, 1000, "torso", new THREE.Vector3(0, 0, -1));
  stepDirector(director, Math.ceil(1.35 / STEP), true);
  const fallenUp = UP.clone().applyQuaternion(enemy.rig.bodyRoot.quaternion);
  assert.ok(
    Math.abs(fallenUp.y) < 0.15,
    `corpse remained upright after the fall animation (up.y=${fallenUp.y})`,
  );
  assert.equal(enemy.rig.root.visible, true, "corpse disappeared before its linger time");
  stepDirector(director, Math.ceil(7 / STEP), true);
  assert.equal(enemy.despawned, true, "corpse did not despawn after its linger time");
  assert.equal(enemy.rig.root.visible, false, "despawned corpse remained visible");

  checkCharacterCast(director, harness.physics);
  director.dispose();
  return {
    coneDegrees: ENEMY_VISION_HALF_ANGLE_DEGREES,
    reactionSeconds: measuredReaction,
    spreadHits: hits,
    spreadShots: shots,
    corpseDespawned: enemy.despawned,
  };
}

const invokedDirectly =
  process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (invokedDirectly) {
  const result = runEnemyAiContract();
  console.log(`enemy AI contract passed: ${JSON.stringify(result)}`);
}
