import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WHEEL_CONFIG,
  normalizeWheelConfig,
  computeWheelDimensions,
  computeAngularVelocityRadPerSec,
  computeBlurFactor,
  computeExplodedOffsets,
  buildTreadProfile,
  buildSidewallProfile,
  WHEEL_PRESETS,
} from './wheelMath';

test('normalizeWheelConfig clamps extreme numeric values safely', () => {
  const normalized = normalizeWheelConfig({
    widthMm: 999,
    aspectRatio: 5,
    rimInches: 40,
    camberDeg: -30,
    wear: 4,
    dirt: -2,
    load: 1.5,
    speedKmh: 900,
    exploded: -0.4,
  });

  assert.equal(normalized.widthMm, 355);
  assert.equal(normalized.aspectRatio, 30);
  assert.equal(normalized.rimInches, 21);
  assert.equal(normalized.camberDeg, -8);
  assert.equal(normalized.wear, 1);
  assert.equal(normalized.dirt, 0);
  assert.equal(normalized.load, 1);
  assert.equal(normalized.speedKmh, 280);
  assert.equal(normalized.exploded, 0);
});

test('computeWheelDimensions keeps tire larger than rim and grounded with load squash', () => {
  const unloaded = computeWheelDimensions({ ...DEFAULT_WHEEL_CONFIG, load: 0, camberDeg: 0 });
  const loaded = computeWheelDimensions({ ...DEFAULT_WHEEL_CONFIG, load: 1, camberDeg: 0 });

  assert.ok(unloaded.outerRadius > unloaded.rimRadius);
  assert.ok(unloaded.axleY > 0.25 && unloaded.axleY < 0.45);
  assert.equal(unloaded.axleY, unloaded.outerRadius);
  assert.ok(loaded.loadedRadius < unloaded.loadedRadius);
  assert.ok(loaded.scaleZ > unloaded.scaleZ);
  assert.equal(unloaded.specLabel, '295/40 R18');
});

test('computeAngularVelocityRadPerSec increases linearly with speed', () => {
  const dims = computeWheelDimensions(DEFAULT_WHEEL_CONFIG);
  assert.equal(computeAngularVelocityRadPerSec(0, dims.loadedRadius), 0);
  const w60 = computeAngularVelocityRadPerSec(60, dims.loadedRadius);
  const w120 = computeAngularVelocityRadPerSec(120, dims.loadedRadius);
  assert.ok(Math.abs(w120 - w60 * 2) < 1e-9);
});

test('computeBlurFactor stays bounded and ramps after threshold', () => {
  assert.equal(computeBlurFactor(0), 0);
  assert.equal(computeBlurFactor(40), 0);
  assert.ok(computeBlurFactor(130) > 0 && computeBlurFactor(130) < 1);
  assert.equal(computeBlurFactor(280), 1);
});

test('computeExplodedOffsets separates layers strictly in axial order', () => {
  const closed = computeExplodedOffsets(0);
  assert.equal(closed.innerKnuckle, 0);
  assert.equal(closed.hubAndLugs, 0);

  const open = computeExplodedOffsets(1);
  assert.ok(open.innerKnuckle < open.rotor);
  assert.ok(open.rotor < open.caliper);
  assert.ok(open.caliper < open.rimBarrel);
  assert.ok(open.rimBarrel < open.spokes);
  assert.ok(open.spokes < open.hubAndLugs);
});

test('buildTreadProfile and buildSidewallProfile generate valid continuous rings', () => {
  const dims = computeWheelDimensions(DEFAULT_WHEEL_CONFIG);
  const tread = buildTreadProfile(dims, 12);
  assert.equal(tread.length, 13);
  assert.ok(tread[0].y < 0);
  assert.ok(tread[tread.length - 1].y > 0);
  assert.ok(tread[6].r >= tread[0].r);

  const outerWall = buildSidewallProfile(dims, 1, 10);
  const innerWall = buildSidewallProfile(dims, -1, 10);
  assert.equal(outerWall.length, 11);
  assert.equal(innerWall.length, 11);
  assert.ok(outerWall.every((p) => p.y > 0));
  assert.ok(innerWall.every((p) => p.y < 0));
});

test('all wheel presets normalize without changing key values', () => {
  for (const preset of WHEEL_PRESETS) {
    const cfg = normalizeWheelConfig(preset.config);
    assert.ok(cfg.widthMm >= 225 && cfg.widthMm <= 355);
    assert.ok(cfg.rimInches >= 16 && cfg.rimInches <= 21);
  }
});
