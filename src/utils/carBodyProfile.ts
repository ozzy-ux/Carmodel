import type { CarConfig, CarDimensions } from './carMath';

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function gauss(x: number, center: number, sigma: number): number {
  const d = (x - center) / sigma;
  return Math.exp(-d * d);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface BodyStation {
  halfW: number;
  shoulderTopY: number;
  ridgeY: number;
  centerTopY: number;
  archFloorY: number;
  inArch: number;
  wrapZ: number;
  frontZ: number;
  rearZ: number;
  cowlZ: number;
  deckStartZ: number;
  beltY: number;
}

export interface GreenhouseLayout {
  rearBaseZ: number;
  frontBaseZ: number;
  roofBackZ: number;
  roofFrontZ: number;
  baseY: number;
  roofY: number;
  waistHalfW: number;
  roofHalfW: number;
}

export function getBodyEnds(dims: CarDimensions): { frontZ: number; rearZ: number } {
  return {
    frontZ: dims.frontAxleZ + dims.spec.frontOverhang,
    rearZ: dims.rearAxleZ - dims.spec.rearOverhang,
  };
}

export function getCabinAnchors(dims: CarDimensions): { cowlZ: number; deckStartZ: number } {
  const span = dims.frontAxleZ - dims.rearAxleZ;
  return {
    cowlZ: dims.rearAxleZ + span * dims.spec.cabinEndRatio + 0.1,
    deckStartZ: dims.rearAxleZ + span * dims.spec.cabinStartRatio - 0.02,
  };
}

export function getArchCutoutY(
  z: number,
  dims: CarDimensions
): { y: number; inArch: number } {
  let maxCut = dims.rockerY;
  let inArch = 0;
  const r = dims.archRadius;

  for (const axleZ of [dims.rearAxleZ, dims.frontAxleZ]) {
    const dz = Math.abs(z - axleZ);
    if (dz < r) {
      const archY = dims.archCenterY + Math.sqrt(Math.max(0, r * r - dz * dz));
      if (archY > maxCut) maxCut = archY;
      const fade = smoothstep(r, r - 0.028, dz);
      if (fade > inArch) inArch = fade;
    }
  }
  return { y: maxCut, inArch };
}

/**
 * Dense Z stations from tail to nose, clustered around bumper corners and
 * circular wheel-arch openings so the fender lips stay round.
 */
export function generateCarStations(
  rearZ: number,
  frontZ: number,
  rearAxleZ: number,
  frontAxleZ: number,
  archRadius: number
): number[] {
  const zSet = new Set<number>();
  const add = (z: number) =>
    zSet.add(Math.round(Math.max(rearZ, Math.min(frontZ, z)) * 1000) / 1000);

  const baseSteps = 40;
  for (let i = 0; i <= baseSteps; i++) {
    add(rearZ + (frontZ - rearZ) * (i / baseSteps));
  }

  for (const offset of [0.03, 0.07, 0.12, 0.2, 0.32]) {
    add(frontZ - offset);
    add(rearZ + offset);
  }

  const archSamples = 22;
  for (const axleZ of [rearAxleZ, frontAxleZ]) {
    for (let i = 0; i <= archSamples; i++) {
      const a = Math.PI * (i / archSamples);
      add(axleZ + Math.cos(a) * (archRadius * 1.02));
    }
  }

  return Array.from(zSet).sort((a, b) => a - b);
}

/**
 * Longitudinal body envelope: plan-view width, fender crowns, hood / deck
 * height, and bumper wrap. Used by the lofted shell and by cabin placement.
 */
export function evaluateBodyStation(
  z: number,
  dims: CarDimensions,
  carConfig: CarConfig
): BodyStation {
  const { frontAxleZ, rearAxleZ, spec, archCenterY, archRadius, rockerY } = dims;
  const { frontZ, rearZ } = getBodyEnds(dims);
  const { cowlZ, deckStartZ } = getCabinAnchors(dims);

  const archTopY = archCenterY + archRadius;
  const beltY = dims.beltlineY;
  const fenderClear = 0.128;
  const noseTipY = dims.noseY;
  const tailTipY = Math.min(beltY + 0.012, dims.tailY);

  const isMuscle = carConfig.bodyStyle === 'muscle';
  const isTouring = carConfig.bodyStyle === 'touring';

  const baseHalfW = dims.lowerBodyWidth * 0.5;
  const frontSwell = gauss(z, frontAxleZ, 0.42) * (0.028 + dims.flareOutM * 0.42);
  const rearSwell = gauss(z, rearAxleZ, 0.46) * (0.038 + dims.flareOutM * 0.55);
  const waistPinch = gauss(z, (rearAxleZ + frontAxleZ) * 0.5, 0.5) * 0.022;

  const frontTaper =
    Math.pow(smoothstep(frontAxleZ + archRadius * 1.02, frontZ, z), 1.4) *
    (isMuscle ? 0.055 : 0.07);
  const rearTaper =
    Math.pow(smoothstep(rearAxleZ - archRadius * 1.0, rearZ, z), 1.35) *
    (isTouring ? 0.045 : 0.06);

  const halfW =
    Math.max(0.56, baseHalfW + frontSwell + rearSwell - waistPinch) *
    (1 - frontTaper - rearTaper);

  const frontCrown = gauss(z, frontAxleZ, 0.4) * (isMuscle ? 0.028 : 0.036);
  const rearCrown = gauss(z, rearAxleZ, 0.44) * 0.04;

  let shoulderTopY: number;
  if (z >= cowlZ) {
    const u = clamp01((z - cowlZ) / Math.max(0.05, frontZ - cowlZ));
    const easeDrop = Math.pow(u, isMuscle ? 1.55 : isTouring ? 1.28 : 1.38);
    shoulderTopY = lerp(beltY + 0.006, noseTipY, easeDrop) + frontCrown * (1 - u * 0.82);
  } else if (z <= deckStartZ) {
    const u = clamp01((deckStartZ - z) / Math.max(0.05, deckStartZ - rearZ));
    const deckY = lerp(beltY - 0.004, tailTipY - (isTouring ? 0.02 : 0.045), Math.pow(u, 1.18));
    const ducktail = smoothstep(0.72, 0.98, u) * (isTouring ? 0.01 : isMuscle ? 0.022 : 0.026);
    shoulderTopY = deckY + rearCrown * (1 - u * 0.35) + ducktail;
  } else {
    const u = clamp01((z - deckStartZ) / Math.max(0.05, cowlZ - deckStartZ));
    shoulderTopY = lerp(beltY + 0.008, beltY, u);
  }

  const archCut = getArchCutoutY(z, dims);
  const minClearTop = archCut.y + fenderClear;
  shoulderTopY = Math.max(shoulderTopY, minClearTop);

  let ridgeOffset = 0.01;
  let centerOffset = 0.02;
  if (z > cowlZ - 0.06) {
    const mask =
      smoothstep(cowlZ - 0.06, cowlZ + 0.16, z) * (1 - smoothstep(frontZ - 0.16, frontZ, z));
    if (isMuscle) {
      ridgeOffset = 0.012 * mask + 0.008;
      centerOffset = 0.038 * mask + 0.014;
    } else {
      ridgeOffset = 0.008 * mask + 0.006;
      centerOffset = 0.016 * mask + 0.012;
    }
  } else if (z < deckStartZ) {
    ridgeOffset = 0.012;
    centerOffset = isTouring ? 0.014 : 0.02;
  }

  const wrapZ =
    smoothstep(frontZ - 0.46, frontZ, z) * 0.2 -
    smoothstep(rearZ + 0.4, rearZ, z) * 0.15;

  return {
    halfW,
    shoulderTopY,
    ridgeY: Math.max(minClearTop - 0.004, shoulderTopY + ridgeOffset),
    centerTopY: Math.max(minClearTop - 0.008, shoulderTopY + centerOffset),
    archFloorY: archCut.y,
    inArch: archCut.inArch,
    wrapZ,
    frontZ,
    rearZ,
    cowlZ,
    deckStartZ,
    beltY,
  };
}

export function getGreenhouseLayout(
  dims: CarDimensions,
  carConfig: CarConfig,
  beltY: number
): GreenhouseLayout {
  const span = dims.frontAxleZ - dims.rearAxleZ;
  const isTouring = carConfig.bodyStyle === 'touring';
  const isMuscle = carConfig.bodyStyle === 'muscle';

  const rearBaseZ = dims.rearAxleZ + span * dims.spec.cabinStartRatio - 0.08;
  const frontBaseZ = dims.rearAxleZ + span * dims.spec.cabinEndRatio + 0.1;
  const cabinLen = Math.max(0.4, frontBaseZ - rearBaseZ);

  const roofBackZ = rearBaseZ + cabinLen * (isTouring ? 0.2 : isMuscle ? 0.3 : 0.36);
  const roofFrontZ = frontBaseZ - cabinLen * (isTouring ? 0.22 : isMuscle ? 0.26 : 0.32);
  const baseY = beltY - 0.012;
  const roofY = Math.max(dims.roofY, baseY + (isTouring ? 0.46 : 0.4));

  const cowlStation = evaluateBodyStation(frontBaseZ, dims, carConfig);
  const waistHalfW = Math.min(dims.cabinWidth * 0.54, cowlStation.halfW * 0.97);
  const roofHalfW = waistHalfW * (isTouring ? 0.88 : isMuscle ? 0.86 : 0.83);

  return {
    rearBaseZ,
    frontBaseZ,
    roofBackZ,
    roofFrontZ,
    baseY,
    roofY,
    waistHalfW,
    roofHalfW,
  };
}
