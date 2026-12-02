import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';
import { characterBody } from '../src/characters/Characters.js';
import { PlayerController } from '../src/player/PlayerController.js';

const CAPSULE = Object.freeze({
  radius: 0.34,
  height: 1.78,
  maxStepHeight: 0.44,
  canStep: true,
});

function addBox(world, id, min, max) {
  world.addStatic({
    id,
    min: new THREE.Vector3(...min),
    max: new THREE.Vector3(...max),
  });
}

function createWorld() {
  const world = new PhysicsWorld();
  addBox(world, 'ground', [-10, -1, -10], [10, 0, 10]);
  return world;
}

function move(world, start, delta, capsule = CAPSULE) {
  const position = new THREE.Vector3(...start);
  const result = world.moveCapsule(position, new THREE.Vector3(...delta), capsule);
  return { position, result };
}

function near(actual, expected, epsilon = 1e-6) {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `expected ${actual} to be within ${epsilon} of ${expected}`,
  );
}

function controllerMove(world, start, delta, canStep = true) {
  const controller = new PlayerController({
    physics: world,
    input: null,
    events: null,
    camera: null,
  });
  controller.teleport(new THREE.Vector3(...start), 0);
  controller.capsule.canStep = canStep;
  const movement = new THREE.Vector3(...delta);
  const result = controller._moveCapsule(movement);
  return { controller, movement, result };
}

export function runPhysicsStepContract() {
{
  const world = createWorld();
  addBox(world, 'tall-wall', [1, 0, -2], [2, 5, 2]);
  const { position, result } = move(world, [0.6, 0.0025, 0], [0.1, -0.01, 0]);

  near(position.y, 0);
  near(position.z, 0);
  assert.ok(position.x < 0.66, `tall wall did not block x movement (${position.x})`);
  assert.equal(result.grounded, true);
}

{
  const world = createWorld();
  addBox(world, 'tall-corner', [1, 0, 1], [2, 5, 2]);
  const { position, result } = move(
    world,
    [0.6, 0.0025, 0.6],
    [0.1, -0.01, 0.1],
  );

  near(position.y, 0);
  assert.ok(position.z < 0.66, `diagonal corner did not block z movement (${position.z})`);
  assert.ok(position.y < 0.01, `diagonal corner lifted player to ${position.y}`);
  assert.equal(result.grounded, true);
}

{
  const world = createWorld();
  addBox(world, 'low-step', [1, 0, -1], [2, 0.42, 1]);
  const { position, result } = move(world, [0.6, 0.0025, 0], [0.1, -0.01, 0]);

  near(position.y, 0.42);
  near(position.x, 0.7);
  assert.equal(result.grounded, true);
  assert.ok(
    result.collisions.some((collision) => collision.axis === 'step'),
    '0.42m obstacle did not use the safe step-up path',
  );
}

{
  const world = createWorld();
  addBox(world, 'high-step', [1, 0, -1], [2, 0.46, 1]);
  const { position, result } = move(world, [0.6, 0.0025, 0], [0.1, -0.01, 0]);

  near(position.y, 0);
  assert.ok(position.x < 0.66, `0.46m obstacle did not block movement (${position.x})`);
  assert.equal(
    result.collisions.some((collision) => collision.axis === 'step'),
    false,
  );
}

{
  const world = createWorld();
  addBox(world, 'low-step', [1, 0, -1], [2, 0.42, 1]);
  addBox(world, 'low-ceiling', [0.5, 1.6, -1.5], [2.5, 1.8, 1.5]);
  const { position } = move(world, [0.6, 0.0025, 0], [0.1, -0.01, 0]);

  near(position.y, 0);
  assert.ok(position.x < 0.66, 'step-up ignored blocked capsule clearance');
}

{
  const world = createWorld();
  addBox(world, 'controller-low-step', [1, 0, -1], [2, 0.42, 1]);
  const { controller, result } = controllerMove(
    world,
    [0.6, 0.0025, 0],
    [0.1, -0.01, 0],
  );

  near(controller.position.y, 0.4225);
  near(controller.position.x, 0.7);
  assert.equal(result.grounded, true);
}

{
  const world = createWorld();
  addBox(world, 'controller-high-step', [1, 0, -1], [2, 0.46, 1]);
  const { controller, result } = controllerMove(
    world,
    [0.6, 0.0025, 0],
    [0.1, -0.01, 0],
  );

  near(controller.position.y, 0.0025);
  assert.ok(controller.position.x < 0.66);
  assert.equal(
    result.collisions.some((collision) => collision.axis === 'step'),
    false,
  );
}

{
  const world = createWorld();
  addBox(world, 'airborne-low-step', [1, 0, -1], [2, 0.42, 1]);
  const airborneCapsule = { ...CAPSULE, canStep: false };
  const { position, result } = move(
    world,
    [0.6, 0.0025, 0],
    [0.1, 0.1, 0],
    airborneCapsule,
  );

  near(position.y, 0.1025);
  assert.ok(position.x < 0.66, 'airborne capsule incorrectly used step-up');
  assert.equal(
    result.collisions.some((collision) => collision.axis === 'step'),
    false,
  );
}

{
  const world = createWorld();
  addBox(world, 'landing-platform', [1, 0, -1], [2, 0.42, 1]);
  const { position, result } = move(world, [1.5, 0.5, 0], [0, -0.1, 0]);

  near(position.y, 0.42);
  assert.equal(result.grounded, true);
}

{
  const world = createWorld();
  addBox(world, 'ceiling', [-1, 2, -1], [1, 2.2, 1]);
  const { position, result } = move(world, [0, 0.1, 0], [0, 0.2, 0]);

  near(position.y, 0.22);
  assert.ok(
    result.collisions.some((collision) =>
      collision.axis === 'y' && collision.normal.y === -1),
    'upward movement did not resolve against the crossed ceiling plane',
  );
}

  {
    const world = createWorld();
    addBox(world, 'low-shelf', [1, 1.0, -1], [2.5, 1.12, 1]);
    const input = { right: false, crouch: false };
    const controller = new PlayerController({ physics: world, input });
    const tick = (frames) => {
      for (let i = 0; i < frames; i++) controller.fixedUpdate(1 / 60);
    };
    for (const character of ['yellow-duck', 'white-duck', 'human']) {
      controller.setCharacter(character);
      controller.reset();
      controller.teleport(new THREE.Vector3(0.3, 0, 0), 0);
      input.right = true;
      input.crouch = false;
      tick(30);
      assert(controller.position.x < 0.68, `${character} walked through the one-metre shelf standing`);
      input.crouch = true;
      tick(32);
      if (character === 'human') {
        assert(controller.position.x < 0.68, 'crouched operator fit below a one-metre shelf');
      } else {
        assert(controller.position.x > 1.25 && controller.position.x < 2.5, 'crouched duck did not enter');
        input.crouch = false;
        input.right = false;
        tick(30);
        assert(controller.crouched && controller.stanceHeight < 1, 'duck stood up inside the shelf');
        input.right = true;
        tick(100);
        assert(controller.position.x > 3 && !controller.crouched && controller.stanceHeight > 1,
          'duck did not stand once clear of the shelf');
      }
    }
    controller.dispose();
  }
  {
    const world = createWorld();
    world.addStatic({ id: 'overhead-ramp', kind: 'ramp', rampAxis: 'x', rampDirection: 1,
      min: [-1, 1.0, -1], max: [1, 1.1, 1] });
    const input = { crouch: true };
    const controller = new PlayerController({ physics: world, input });
    controller.setCharacter('yellow-duck');
    controller.teleport(new THREE.Vector3(0, 0, 0), 0);
    for (let i = 0; i < 45; i++) controller.fixedUpdate(1 / 60);
    input.crouch = false;
    for (let i = 0; i < 45; i++) controller.fixedUpdate(1 / 60);
    assert(controller.crouched && controller.stanceHeight < 1, 'duck stood through the underside of a ramp');
    controller.dispose();
  }
  {
    const world = createWorld();
    addBox(world, 'market-lintel', [0, 2.48, -2], [1, 3.9, 2]);
    const input = { right: true, crouch: false };
    const controller = new PlayerController({ physics: world, input });
    const body = characterBody('giraffe');
    controller.setCharacter('giraffe');
    controller.teleport(new THREE.Vector3(-2, .003, 0));
    const eye = new THREE.Vector3(.5, body.standingEye, 0);
    controller.placeHeadEye(eye);
    assert(controller.eyePosition.x < -.05 && controller.eyePosition.x > -.16,
      'the projecting eye must stay on the near side of the market lintel');
    controller.placeHeadEye(eye.set(-1, body.standingEye, 0));
    assert(Math.abs(controller.eyePosition.x + 1) < .001, 'the unobstructed camera must reach the skull');
    const tick = (count) => {
      for (let i = 0; i < count; i++) controller.fixedUpdate(1 / 60);
    };
    tick(60);
    assert(controller.position.x < -body.radius, 'standing giraffe walked through the market lintel');
    input.crouch = true;
    tick(40);
    input.right = false;
    input.crouch = false;
    tick(60);
    assert(controller.position.x > 0 && controller.position.x < 1, 'giraffe did not enter the doorway');
    assert(controller.crouched, 'giraffe rose while still under the lintel');
    near(controller.eyeHeight, body.crouchingEye);
    input.right = true;
    tick(120);
    assert(controller.position.x > 1 + body.radius && !controller.crouched);
    near(controller.eyeHeight, body.standingEye);
    controller.dispose();
  }
  {
    const world = createWorld();
    addBox(world, 'lion-runway', [-10, -1, -100], [10, 0, -9]);
    addBox(world, 'lion-low-den', [-2, 1.17, -2], [2, 1.4, 2]);
    const input = { forward: true, sprint: true };
    const controller = new PlayerController({ physics: world, input });
    controller.setCharacter('lion');
    controller.teleport(new THREE.Vector3(0, .002, 0));
    assert.equal(controller.canRaiseLion(), false, 'lion can draw into a ceiling lower than its crouched armed body');
    controller.teleport(new THREE.Vector3(0, .002, -5));
    assert.equal(controller.canRaiseLion(), true);
    const advance = (frames, engage) => {
      for (let i = 0; i < frames; i++) {
        controller.updateLionStance(1/60, engage, true);
        controller.fixedUpdate(1/60);
      }
    };
    advance(60, false);
    const runSpeed = controller.snapshot.speed;
    assert(runSpeed > 8, 'four-foot lion has no running advantage');
    advance(12, true);
    assert(controller.eyeHeight > .9 && controller.eyeHeight < 1.47);
    assert.equal(controller.snapshot.lionAction, 'raise');
    advance(48, true);
    near(controller.eyeHeight, 1.47);
    near(controller.stanceHeight, 1.70);
    assert(controller.snapshot.speed < 3 && !controller.snapshot.sprinting, 'upright lion can still sprint');
    advance(54, false);
    assert(controller.snapshot.lionReady > 0 && controller.snapshot.lionReady < 1);
    assert.equal(controller.snapshot.lionAction, 'stow');
    advance(45, false);
    near(controller.eyeHeight, .90);
    near(controller.snapshot.speed, runSpeed);
    controller.dispose();
  }
  {
    const world = new PhysicsWorld();
    for (let i = 0; i < 32; i++) addBox(world, `remote-${i}`, [10 + i, 0, 0], [11 + i, 2, 1]);
    addBox(world, 'far-wall', [1, 0, 7], [3, 4, 8]);
    addBox(world, 'shutter', [1, 0, 3], [3, 4, 4]);
    addBox(world, 'second-face', [1, 0, 3], [3, 4, 4]);
    const direction = new THREE.Vector3(0, 0, 1);
    const cast = (x, y, z, limit = 12) => world.raycast(new THREE.Vector3(x, y, z), direction, limit);
    // Walk a ray along the maximum X face and the top edge, then start inside.
    for (const [x, y] of [[1, 2], [3, 2], [3, 4]]) {
      const hit = cast(x, y, 0, 3);
      assert.equal(hit?.collider.id, 'shutter');
      near(hit.distance, 3);
      assert.deepEqual(hit.normal.toArray(), [0, 0, -1]);
      assert.equal(cast(x, y, 0, 2.99), null);
      near(cast(x, y, 3.5).distance, .5);
    }
    assert.equal(cast(3.0001, 2, 0), null);
    const shutterIndex = world.staticColliders.findIndex(record => record.id === 'shutter');
    const [shutter] = world.staticColliders.splice(shutterIndex, 1);
    // Remove and append before the next query. Length is unchanged; tie order moved.
    world.staticColliders.push(shutter);
    assert.equal(cast(2, 2, 0).collider.id, 'second-face');
    const bounds = new THREE.Box3(new THREE.Vector3(1, 0, 1), new THREE.Vector3(3, 4, 2));
    world.registerDynamic('closer', { box: bounds });
    assert.equal(cast(2, 2, 0).id, 'closer');
    const obscured = world.raycast(new THREE.Vector3(2, 2, 0), direction, 12, 0xffffffff, 'closer');
    assert.equal(obscured.collider.id, 'second-face');
    world.clear();
    assert.equal(cast(2, 2, 0), null);
  }
  return { checks: 15, maxStepHeight: CAPSULE.maxStepHeight };
}

const invokedDirectly =
  process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (invokedDirectly) {
  const result = runPhysicsStepContract();
  console.log(`physics step contract passed: ${JSON.stringify(result)}`);
}
