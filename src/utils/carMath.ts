import { clamp, type WheelDimensions } from './wheelMath';

export type ViewMode = 'car' | 'wheel';
export type BodyStyle = 'gt-coupe' | 'touring' | 'muscle';
export type ShellMode = 'solid' | 'ghost' | 'chassis';
export type CarPaintId =
  | 'orange'
  | 'crimson'
  | 'cobalt'
  | 'yellow'
  | 'emerald'
  | 'pearl'
  | 'graphite'
  | 'plum';

export type CarCameraPresetId = 'car-hero' | 'car-side' | 'car-front' | 'car-rear' | 'car-top';

export interface CarConfig {
  bodyStyle: BodyStyle;
  paint: CarPaintId;
  shellMode: ShellMode;
  /** Center-to-center distance between front and rear axles (meters) */
  wheelbaseM: number;
  /** Center-to-center distance between left and right wheel centers (meters) */
  trackWidthM: number;
  /** Ground clearance under rocker sill / floor pan (meters) */
  rideHeightM: number;
  /** Widebody fender arch flare factor (0 - 1) */
  fenderFlare: number;
  /** Front wheel steering angle in degrees (-30 to +30) */
  steerDeg: number;
}

export interface BodyStyleSpec {
  id: BodyStyle;
  label: string;
  frontOverhang: number;
  rearOverhang: number;
  beltlineHeight: number;
  roofHeight: number;
  cabinStartRatio: number; // fraction of wheelbase forward from rear axle
  cabinEndRatio: number;
  roofFrontRatio: number;
  roofRearRatio: number;
  noseHeight: number;
  tailHeight: number;
  tumblehomeFactor: number; // cabin width ratio vs lower body width
}

export interface WheelPlacement {
  id: 'FL' | 'FR' | 'RL' | 'RR';
  isFront: boolean;
  isRight: boolean;
  x: number;
  y: number;
  z: number;
  steerRad: number;
  /** 0 for right side (+X outward), PI for left side (-X outward) */
  flipYRad: number;
}

export interface CarDimensions {
  frontAxleZ: number;
  rearAxleZ: number;
  totalLength: number;
  lowerBodyWidth: number;
  cabinWidth: number;
  archRadius: number;
  archCenterY: number;
  flareOutM: number;
  rockerY: number;
  beltlineY: number;
  roofY: number;
  noseY: number;
  tailY: number;
  spec: BodyStyleSpec;
  wheelPlacements: WheelPlacement[];
}

export const BODY_STYLE_SPECS: Record<BodyStyle, BodyStyleSpec> = {
  'gt-coupe': {
    id: 'gt-coupe',
    label: 'GT کوپه',
    frontOverhang: 1.02,
    rearOverhang: 0.9,
    beltlineHeight: 0.78,
    roofHeight: 1.2,
    cabinStartRatio: 0.04,
    cabinEndRatio: 0.68,
    roofFrontRatio: 0.36,
    roofRearRatio: 0.24,
    noseHeight: 0.6,
    tailHeight: 0.8,
    tumblehomeFactor: 0.86,
  },
  touring: {
    id: 'touring',
    label: 'تورینگ مسابقه‌ای',
    frontOverhang: 0.96,
    rearOverhang: 0.98,
    beltlineHeight: 0.8,
    roofHeight: 1.28,
    cabinStartRatio: 0.0,
    cabinEndRatio: 0.72,
    roofFrontRatio: 0.26,
    roofRearRatio: 0.52,
    noseHeight: 0.62,
    tailHeight: 0.82,
    tumblehomeFactor: 0.88,
  },
  muscle: {
    id: 'muscle',
    label: 'ماسل کژوال',
    frontOverhang: 1.1,
    rearOverhang: 0.88,
    beltlineHeight: 0.82,
    roofHeight: 1.22,
    cabinStartRatio: 0.06,
    cabinEndRatio: 0.6,
    roofFrontRatio: 0.28,
    roofRearRatio: 0.44,
    noseHeight: 0.68,
    tailHeight: 0.84,
    tumblehomeFactor: 0.88,
  },
};

export const CAR_PAINTS: Record<
  CarPaintId,
  { label: string; color: string; metalness: number; roughness: number }
> = {
  orange: { label: 'نارنجی GT', color: '#ea580c', metalness: 0.42, roughness: 0.22 },
  crimson: { label: 'قرمز کورسا', color: '#c81e1e', metalness: 0.4, roughness: 0.22 },
  cobalt: { label: 'آبی مسابقه‌ای', color: '#1d4ed8', metalness: 0.48, roughness: 0.2 },
  yellow: { label: 'زرد تورینگ', color: '#eab308', metalness: 0.3, roughness: 0.24 },
  emerald: { label: 'سبز بریتانیا', color: '#0f766e', metalness: 0.48, roughness: 0.22 },
  pearl: { label: 'سفید صدفی', color: '#e2e8f0', metalness: 0.2, roughness: 0.2 },
  graphite: { label: 'گرافیت متالیک', color: '#334155', metalness: 0.7, roughness: 0.24 },
  plum: { label: 'آلبالویی تیره', color: '#6b21a8', metalness: 0.55, roughness: 0.22 },
};

export const DEFAULT_CAR_CONFIG: CarConfig = {
  bodyStyle: 'gt-coupe',
  paint: 'cobalt',
  shellMode: 'solid',
  wheelbaseM: 2.54,
  trackWidthM: 1.72,
  rideHeightM: 0.13,
  fenderFlare: 0.55,
  steerDeg: 14,
};

export const CAR_CAMERA_PRESETS: Record<
  CarCameraPresetId,
  { label: string; position: [number, number, number]; target: [number, number, number] }
> = {
  'car-hero': { label: 'سه‌رخ جلو', position: [4.35, 1.66, 4.7], target: [0, 0.3, 0] },
  'car-side': { label: 'نمای کنار', position: [5.95, 1.0, 0.08], target: [0, 0.38, 0] },
  'car-front': { label: 'روبه‌رو', position: [0.22, 0.98, 5.7], target: [0, 0.38, 0] },
  'car-rear': { label: 'سه‌رخ عقب', position: [-4.25, 1.56, -4.55], target: [0, 0.34, 0] },
  'car-top': { label: 'نمای بالا', position: [0.2, 6.35, 2.25], target: [0, 0.18, 0] },
};

export function normalizeCarConfig(partial: Partial<CarConfig>): CarConfig {
  const merged = { ...DEFAULT_CAR_CONFIG, ...partial };
  return {
    ...merged,
    wheelbaseM: Math.round(clamp(merged.wheelbaseM, 2.15, 2.95) * 100) / 100,
    trackWidthM: Math.round(clamp(merged.trackWidthM, 1.48, 1.94) * 100) / 100,
    rideHeightM: Math.round(clamp(merged.rideHeightM, 0.08, 0.26) * 100) / 100,
    fenderFlare: Math.round(clamp(merged.fenderFlare, 0, 1) * 100) / 100,
    steerDeg: Math.round(clamp(merged.steerDeg, -30, 30)),
  };
}

/**
 * Computes consistent 4-wheel stance, fender arch clearance, and body shell envelope
 * derived directly from the active tire dimensions so wheels never clip the body.
 */
export function computeCarDimensions(
  carCfg: CarConfig,
  wheelDims: WheelDimensions
): CarDimensions {
  const cfg = normalizeCarConfig(carCfg);
  const spec = BODY_STYLE_SPECS[cfg.bodyStyle];

  const frontAxleZ = cfg.wheelbaseM * 0.5;
  const rearAxleZ = -cfg.wheelbaseM * 0.5;
  const totalLength = cfg.wheelbaseM + spec.frontOverhang + spec.rearOverhang;

  // Body width covers the tire outer faces, with a little extra from the flare slider.
  const flareOutM = 0.03 + cfg.fenderFlare * 0.095;
  const outerTireX = cfg.trackWidthM * 0.5 + wheelDims.halfWidth;
  const lowerBodyWidth = Math.max(1.36, outerTireX * 2 + 0.03 + cfg.fenderFlare * 0.05);
  const cabinWidth = lowerBodyWidth * spec.tumblehomeFactor;

  const archClearance = 0.042 + cfg.rideHeightM * 0.14;
  const archRadius = wheelDims.loadedRadius + archClearance;
  const archCenterY = wheelDims.axleY;

  const rockerY = cfg.rideHeightM;
  const archTopY = archCenterY + archRadius;
  const beltlineY = Math.max(
    rockerY + wheelDims.loadedRadius * 1.62,
    archTopY + 0.142,
    spec.beltlineHeight + rockerY * 0.9
  );
  const roofY = beltlineY + (spec.roofHeight - spec.beltlineHeight);
  const noseY = Math.min(
    beltlineY - 0.16,
    Math.max(rockerY + 0.36, spec.noseHeight + rockerY * 0.28)
  );
  const tailY = Math.min(
    beltlineY - 0.02,
    Math.max(beltlineY - 0.1, spec.tailHeight + rockerY * 0.12)
  );

  // Mild Ackerman steering so inner front wheel turns slightly sharper than outer wheel
  const baseRad = (cfg.steerDeg * Math.PI) / 180;
  const leftSteer = baseRad < 0 ? baseRad * 1.1 : baseRad * 0.92;
  const rightSteer = baseRad > 0 ? baseRad * 1.1 : baseRad * 0.92;

  const halfTrack = cfg.trackWidthM * 0.5;
  const wheelPlacements: WheelPlacement[] = [
    {
      id: 'FR',
      isFront: true,
      isRight: true,
      x: halfTrack,
      y: wheelDims.axleY,
      z: frontAxleZ,
      steerRad: rightSteer,
      flipYRad: 0,
    },
    {
      id: 'FL',
      isFront: true,
      isRight: false,
      x: -halfTrack,
      y: wheelDims.axleY,
      z: frontAxleZ,
      steerRad: leftSteer,
      flipYRad: Math.PI,
    },
    {
      id: 'RR',
      isFront: false,
      isRight: true,
      x: halfTrack,
      y: wheelDims.axleY,
      z: rearAxleZ,
      steerRad: 0,
      flipYRad: 0,
    },
    {
      id: 'RL',
      isFront: false,
      isRight: false,
      x: -halfTrack,
      y: wheelDims.axleY,
      z: rearAxleZ,
      steerRad: 0,
      flipYRad: Math.PI,
    },
  ];

  return {
    frontAxleZ,
    rearAxleZ,
    totalLength,
    lowerBodyWidth,
    cabinWidth,
    archRadius,
    archCenterY,
    flareOutM,
    rockerY,
    beltlineY,
    roofY,
    noseY,
    tailY,
    spec,
    wheelPlacements,
  };
}
