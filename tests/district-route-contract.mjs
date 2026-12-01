import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { characterBody } from '../src/characters/Characters.js';
import { RelayMission } from '../src/game/RelayMission.js';
import { RngService } from '../src/core/Rng.js';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';
import { WorldBuilder } from '../src/world/WorldBuilder.js';

const STANDING_CAPSULE = {
  radius: 0.34,
  height: 1.78,
  maxStepHeight: 0.44,
  canStep: true,
};
const STEP_LENGTH = 0.119;

function walkTo(physics, position, x, z, capsule = STANDING_CAPSULE, tolerance = 0.015) {
  const destination = new THREE.Vector3(x, 0, z);
  const movement = new THREE.Vector3();
  const maxSteps = Math.ceil(position.distanceTo(destination) / STEP_LENGTH) + 60;
  for (let step = 0; step < maxSteps; step += 1) {
    movement.subVectors(destination, position).setY(0).clampLength(0, STEP_LENGTH);
    movement.y = -0.09;
    physics.moveCapsule(position, movement, capsule);
    if (Math.hypot(position.x - x, position.z - z) < tolerance) {
      assert.ok(position.y >= -0.01 && position.y < 0.5, 'Route left walkable ground');
      return;
    }
  }
  assert.fail(`Route to (${x}, ${z}) was blocked at (${position.x.toFixed(2)}, ${position.z.toFixed(2)})`);
}

function walkRoute(physics, position, waypoints, capsule) {
  for (const [x, z] of waypoints) walkTo(physics, position, x, z, capsule);
}

function assertVisibleGuide(world, active) {
  world.setRouteStatus(active);
  const visible = new Set();
  world.root.traverse((object) => {
    const match = /^route-paint:([^:]+):/.exec(object.name);
    if (match && object.visible) visible.add(match[1]);
  });
  assert.deepEqual([...visible], active ? [active] : [], 'Inactive route paint remained visible');
}

function checkRoute(seed) {
  const physics = new PhysicsWorld();
  const world = new WorldBuilder({ textureSize: 64 }).build({
    scene: new THREE.Scene(),
    assets: { exchangeAsset: true },
    physics,
    rng: new RngService(seed),
    state: { seed },
  });

  try {
    assert.deepEqual(world.route.map(({ id }) => id), ['arcade', 'service', 'kiln']);
    assert.equal(world.extraction.id, 'extraction');
    const objectives = [...world.route, world.extraction];
    const giraffe = characterBody('giraffe');
    const tucked = { ...STANDING_CAPSULE, height: giraffe.crouchingHeight, radius: giraffe.radius };
    const routes = [
      [[-43.15, -0.5], [-43.15, -11.2], [-41.25, -13.4]],
      [[-41.25, -22.5], [-41.25, -29.1], [9.4, -29.1], [9.4, -30.59], [18, -30.59]],
      [[18, -30.55], [39.4, -30.55], [39.4, -26.3], [38.8, -25.8], [38.8, -14.7], [36, -10.2]],
      [[36, -8.7], [37.52, -8], [37.52, 0.8], [-16, 0.8], [-16, 11], [-20, 11]],
    ];

    assertVisibleGuide(world, null);
    for (const capsule of [STANDING_CAPSULE, tucked]) {
      const mission = new RelayMission(world.route, world.extraction);
      const position = world.relaySpawn.position.clone();
      for (const [index, objective] of objectives.entries()) {
        assertVisibleGuide(world, objective.id);
        walkRoute(physics, position, routes[index], capsule);
        walkTo(physics, position, objective.position.x, objective.position.z, capsule, 0.12);
        assert.equal(mission.update(1.1, position, true), objective === world.extraction ? 'extracted' : 'relay');
      }
    }

    const isClosed = (building) => physics.staticColliders.some(({ id }) => id === `power-shutter:${building}`);
    assert.equal(isClosed('saffron-arcade'), true);
    assert.equal(isClosed('kiln-house'), true);
    const arcadePower = world.setPowerStage(1);
    assert.equal(isClosed('saffron-arcade'), false);
    assert.equal(isClosed('kiln-house'), true);
    const arcade = world.route[0].position.clone();
    walkRoute(physics, arcade, [
      [-38.5, -18.4], [-32.6, -18.4], [-29.45, -18.4], [-29.45, -19.9],
      [-29.45, -29.1], [-26, -29.1],
    ]);
    assert.equal(arcadePower.label, 'Saffron maintenance shutter');
    const kilnPower = world.setPowerStage(2);
    assert.equal(isClosed('kiln-house'), false);
    const kiln = world.route[1].position.clone();
    walkRoute(physics, kiln, [
      [18, -30.55], [21.8, -30.55], [22.15, -27], [22.15, -23.5], [22.4, -12],
      [22.85, -11.25], [25.55, -11.25], [25.55, -9.35], [27.65, -9.35], [31, -10.2],
      [34.5, -10.2],
    ]);
    assert.equal(kilnPower.label, 'Kiln west loading shutter');
    assert.equal(world.setPowerStage(3).label, 'Cross Street extraction beacon');
    world.setPowerStage(0);
    assertVisibleGuide(world, null);
    assert.equal(isClosed('saffron-arcade'), true);
    assert.equal(isClosed('kiln-house'), true);

    return objectives.length;
  } finally {
    world.dispose();
  }
}

export function runDistrictRouteContract() {
  // The shipped URL and browser capture fixtures use different base seeds.
  const seeds = [20364033, 0x0c1de71e];
  return { locations: Math.min(...seeds.map(checkRoute)), seeds: seeds.length, shortcuts: 2 };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const result = runDistrictRouteContract();
  process.stdout.write(`Traversed ${result.locations} route locations and ${result.shortcuts} shortcuts across ${result.seeds} seeds.\n`);
}
