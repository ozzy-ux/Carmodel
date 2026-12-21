import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_WHEEL_CONFIG, computeWheelDimensions } from './wheelMath';
import {
  DEFAULT_CAR_CONFIG,
  normalizeCarConfig,
  computeCarDimensions,
  BODY_STYLE_SPECS,
  type BodyStyle,
} from './carMath';
import { evaluateBodyStation, getGreenhouseLayout } from './carBodyProfile';

test('normalizeCarConfig clamps extreme stance and steering values', () => {
  const safe = normalizeCarConfig({
    wheelbaseM: 9.0,
    trackWidthM: 0.4,
    rideHeightM: -2,
    fenderFlare: 5,
    steerDeg: 180,
  });

  assert.equal(safe.wheelbaseM, 2.95);
  assert.equal(safe.trackWidthM, 1.48);
  assert.equal(safe.rideHeightM, 0.08);
  assert.equal(safe.fenderFlare, 1);
  assert.equal(safe.steerDeg, 30);
});

test('computeCarDimensions places 4 symmetric wheels with mirrored outward faces', () => {
  const wheelDims = computeWheelDimensions(DEFAULT_WHEEL_CONFIG);
  const dims = computeCarDimensions(DEFAULT_CAR_CONFIG, wheelDims);

  assert.equal(dims.wheelPlacements.length, 4);
  const fl = dims.wheelPlacements.find((w) => w.id === 'FL')!;
  const fr = dims.wheelPlacements.find((w) => w.id === 'FR')!;
  const rl = dims.wheelPlacements.find((w) => w.id === 'RL')!;
  const rr = dims.wheelPlacements.find((w) => w.id === 'RR')!;

  assert.equal(fr.x, -fl.x);
  assert.equal(rr.x, -rl.x);
  assert.equal(fr.z, -rr.z);
  assert.equal(fr.flipYRad, 0);
  assert.equal(fl.flipYRad, Math.PI);
  assert.equal(rr.steerRad, 0);
  assert.equal(rl.steerRad, 0);
  assert.ok(fr.y === wheelDims.axleY && rl.y === wheelDims.axleY);
});

test('computeCarDimensions keeps fender arch larger than loaded tire radius', () => {
  const wheelDims = computeWheelDimensions({ ...DEFAULT_WHEEL_CONFIG, rimInches: 20, aspectRatio: 45 });
  for (const style of Object.keys(BODY_STYLE_SPECS) as BodyStyle[]) {
    const dims = computeCarDimensions({ ...DEFAULT_CAR_CONFIG, bodyStyle: style }, wheelDims);
    assert.ok(dims.archRadius > wheelDims.loadedRadius + 0.03);
    assert.ok(dims.roofY > dims.beltlineY);
    assert.ok(dims.beltlineY > dims.rockerY);
    assert.ok(dims.cabinWidth < dims.lowerBodyWidth);
  }
});

test('body envelope keeps fender mass above the arches and a usable nose height', () => {
  const wheelDims = computeWheelDimensions(DEFAULT_WHEEL_CONFIG);
  for (const style of Object.keys(BODY_STYLE_SPECS) as BodyStyle[]) {
    const carCfg = { ...DEFAULT_CAR_CONFIG, bodyStyle: style };
    const dims = computeCarDimensions(carCfg, wheelDims);
    const archTopY = dims.archCenterY + dims.archRadius;
    assert.ok(dims.beltlineY >= archTopY + 0.13);
    assert.ok(dims.noseY < dims.beltlineY - 0.08);
    assert.ok(dims.noseY > dims.rockerY + 0.3);
    assert.ok(dims.tailY <= dims.beltlineY + 0.02);
    assert.ok(dims.totalLength / dims.lowerBodyWidth > 2.05);
    assert.ok(dims.lowerBodyWidth > wheelDims.width + DEFAULT_CAR_CONFIG.trackWidthM);

    const frontArch = evaluateBodyStation(dims.frontAxleZ, dims, carCfg);
    const rearArch = evaluateBodyStation(dims.rearAxleZ, dims, carCfg);
    assert.ok(frontArch.shoulderTopY >= frontArch.archFloorY + 0.12);
    assert.ok(rearArch.shoulderTopY >= rearArch.archFloorY + 0.12);

    const nose = evaluateBodyStation(dims.frontAxleZ + dims.spec.frontOverhang, dims, carCfg);
    assert.ok(Math.abs(nose.centerTopY - dims.noseY) < 0.05);

    const cabin = getGreenhouseLayout(dims, carCfg, dims.beltlineY);
    const cowl = evaluateBodyStation(cabin.frontBaseZ, dims, carCfg);
    assert.ok(cabin.waistHalfW > cowl.halfW * 0.9);
    assert.ok(cabin.waistHalfW < cowl.halfW);
  }
});

test('Ackerman steering turns inner wheel sharper than outer wheel', () => {
  const wheelDims = computeWheelDimensions(DEFAULT_WHEEL_CONFIG);
  const rightTurn = computeCarDimensions({ ...DEFAULT_CAR_CONFIG, steerDeg: 20 }, wheelDims);
  const fr = rightTurn.wheelPlacements.find((w) => w.id === 'FR')!;
  const fl = rightTurn.wheelPlacements.find((w) => w.id === 'FL')!;
  assert.ok(Math.abs(fr.steerRad) > Math.abs(fl.steerRad));

  const zero = computeCarDimensions({ ...DEFAULT_CAR_CONFIG, steerDeg: 0 }, wheelDims);
  assert.equal(zero.wheelPlacements[0].steerRad, 0);
  assert.equal(zero.wheelPlacements[1].steerRad, 0);
});
