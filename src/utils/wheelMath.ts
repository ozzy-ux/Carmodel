export type TreadPattern = 'slick' | 'semi-slick' | 'rain' | 'rally';
export type RimStyle = '5-spoke' | 'split-6' | 'turbo' | 'aero-disc';
export type CompoundColor = 'red' | 'yellow' | 'white' | 'green' | 'blue' | 'none';
export type RimFinish = 'graphite' | 'silver' | 'bronze' | 'gold' | 'black' | 'crimson';
export type CaliperColor = 'red' | 'yellow' | 'orange' | 'blue' | 'titanium';
export type CameraPresetId = 'hero' | 'tread' | 'sidewall' | 'rear' | 'top' | 'exploded';

export interface WheelConfig {
  tread: TreadPattern;
  compound: CompoundColor;
  rimStyle: RimStyle;
  rimFinish: RimFinish;
  caliperColor: CaliperColor;
  /** Tire section width in millimeters (225 - 355) */
  widthMm: number;
  /** Sidewall aspect ratio percentage (30 - 60) */
  aspectRatio: number;
  /** Wheel rim diameter in inches (16 - 21) */
  rimInches: number;
  /** Camber tilt angle in degrees (-8 to +4) */
  camberDeg: number;
  /** Tire wear / heat cycling (0 - 1) */
  wear: number;
  /** Dust / curb scuff intensity (0 - 1) */
  dirt: number;
  /** Vertical compression / load squash factor (0 - 1) */
  load: number;
  /** Simulated wheel speed in km/h (0 - 280) */
  speedKmh: number;
  /** Exploded view separation factor (0 - 1) */
  exploded: number;
  /** Whether rotation animation is active */
  spinning: boolean;
}

export interface WheelDimensions {
  /** Bead / outer rim seat radius (meters) */
  rimRadius: number;
  /** Total tire section width (meters) */
  width: number;
  /** Half width (meters) */
  halfWidth: number;
  /** Unloaded sidewall height (meters) */
  sidewallHeight: number;
  /** Unloaded outer tire radius (meters) */
  outerRadius: number;
  /** Contact tread flat-ish half-width (meters) */
  treadHalfWidth: number;
  /** Maximum radial bulge on sidewall (meters) */
  sidewallBulge: number;
  /** Squash scale Y (vertical compression under load) */
  scaleY: number;
  /** Stretch scale Z (compensating lateral/fore-aft bulge under load) */
  scaleZ: number;
  /** Effective outer vertical radius after load squash */
  loadedRadius: number;
  /** Axle Y position so the bottom of the tire sits flush on ground y=0 */
  axleY: number;
  /** Formatted tire spec string e.g. 295/40 R18 */
  specLabel: string;
}

export interface ExplodedOffsets {
  innerKnuckle: number;
  rotor: number;
  caliper: number;
  rimBarrel: number;
  tire: number;
  spokes: number;
  hubAndLugs: number;
  valveStem: number;
}

export interface WheelPreset {
  id: string;
  label: string;
  subtitle: string;
  config: Partial<WheelConfig>;
}

export const COMPOUND_HEX: Record<CompoundColor, string | null> = {
  red: '#ef4444',
  yellow: '#f59e0b',
  white: '#f1f5f9',
  green: '#22c55e',
  blue: '#38bdf8',
  none: null,
};

export const COMPOUND_LABELS: Record<CompoundColor, string> = {
  red: 'نرم (قرمز)',
  yellow: 'متوسط (زرد)',
  white: 'سخت (سفید)',
  green: 'میانی (سبز)',
  blue: 'بارانی (آبی)',
  none: 'بدون خط',
};

export const RIM_FINISH_SPECS: Record<
  RimFinish,
  { label: string; color: string; metalness: number; roughness: number; lipColor: string }
> = {
  graphite: {
    label: 'گرافیت مات',
    color: '#323942',
    metalness: 0.78,
    roughness: 0.36,
    lipColor: '#d7dde5',
  },
  silver: {
    label: 'نقره‌ای آلیاژ',
    color: '#c8d0da',
    metalness: 0.92,
    roughness: 0.2,
    lipColor: '#eef2f6',
  },
  bronze: {
    label: 'برنز مسابقه‌ای',
    color: '#8c6b43',
    metalness: 0.84,
    roughness: 0.3,
    lipColor: '#c7aa7c',
  },
  gold: {
    label: 'طلایی کلاسیک',
    color: '#c89b3c',
    metalness: 0.88,
    roughness: 0.26,
    lipColor: '#e5d4a6',
  },
  black: {
    label: 'مشکی پیانو',
    color: '#181c22',
    metalness: 0.65,
    roughness: 0.24,
    lipColor: '#cbd5e1',
  },
  crimson: {
    label: 'قرمز آنودایز',
    color: '#b91c1c',
    metalness: 0.76,
    roughness: 0.28,
    lipColor: '#e2e8f0',
  },
};

export const CALIPER_SPECS: Record<CaliperColor, { label: string; color: string }> = {
  red: { label: 'قرمز مسابقه‌ای', color: '#dc2626' },
  yellow: { label: 'زرد کربن', color: '#eab308' },
  orange: { label: 'نارنجی GT', color: '#ea580c' },
  blue: { label: 'آبی اسپرت', color: '#2563eb' },
  titanium: { label: 'تیتانیوم', color: '#64748b' },
};

export const DEFAULT_WHEEL_CONFIG: WheelConfig = {
  tread: 'semi-slick',
  compound: 'red',
  rimStyle: 'split-6',
  rimFinish: 'bronze',
  caliperColor: 'orange',
  widthMm: 295,
  aspectRatio: 40,
  rimInches: 18,
  camberDeg: -1.5,
  wear: 0.15,
  dirt: 0.08,
  load: 0.18,
  speedKmh: 0,
  exploded: 0,
  spinning: true,
};

export const WHEEL_PRESETS: WheelPreset[] = [
  {
    id: 'gt-street',
    label: 'GT خیابانی',
    subtitle: '295/40 R18',
    config: {
      tread: 'semi-slick',
      compound: 'red',
      rimStyle: 'split-6',
      rimFinish: 'bronze',
      caliperColor: 'orange',
      widthMm: 295,
      aspectRatio: 40,
      rimInches: 18,
      camberDeg: -1.5,
      wear: 0.15,
      dirt: 0.08,
      load: 0.18,
    },
  },
  {
    id: 'track-slick',
    label: 'اسلیک پیست',
    subtitle: '335/35 R19',
    config: {
      tread: 'slick',
      compound: 'yellow',
      rimStyle: '5-spoke',
      rimFinish: 'graphite',
      caliperColor: 'red',
      widthMm: 335,
      aspectRatio: 35,
      rimInches: 19,
      camberDeg: -3.2,
      wear: 0.42,
      dirt: 0.05,
      load: 0.28,
    },
  },
  {
    id: 'rally-gravel',
    label: 'رالی خاکی',
    subtitle: '245/55 R16',
    config: {
      tread: 'rally',
      compound: 'white',
      rimStyle: 'aero-disc',
      rimFinish: 'silver',
      caliperColor: 'blue',
      widthMm: 245,
      aspectRatio: 55,
      rimInches: 16,
      camberDeg: -0.5,
      wear: 0.22,
      dirt: 0.58,
      load: 0.32,
    },
  },
  {
    id: 'wet-cup',
    label: 'بارانی کاپ',
    subtitle: '275/40 R18',
    config: {
      tread: 'rain',
      compound: 'blue',
      rimStyle: 'turbo',
      rimFinish: 'black',
      caliperColor: 'yellow',
      widthMm: 275,
      aspectRatio: 40,
      rimInches: 18,
      camberDeg: -2.0,
      wear: 0.08,
      dirt: 0.12,
      load: 0.2,
    },
  },
];

export const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; position: [number, number, number]; target: [number, number, number] }
> = {
  hero: { label: 'سه‌رخ', position: [1.34, 0.62, 1.44], target: [0.02, 0.25, 0] },
  tread: { label: 'آج لاستیک', position: [0.24, 0.52, 1.62], target: [0, 0.25, 0] },
  sidewall: { label: 'دیواره و رینگ', position: [1.82, 0.36, 0.04], target: [0.02, 0.25, 0] },
  rear: { label: 'پشت و ترمز', position: [-1.36, 0.6, 1.18], target: [-0.04, 0.25, 0] },
  top: { label: 'نمای بالا', position: [0.2, 1.75, 0.72], target: [0, 0.22, 0] },
  exploded: { label: 'انفجاری', position: [1.56, 0.78, 2.08], target: [0.08, 0.26, 0] },
};

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function normalizeWheelConfig(partial: Partial<WheelConfig>): WheelConfig {
  const merged = { ...DEFAULT_WHEEL_CONFIG, ...partial };
  return {
    ...merged,
    widthMm: Math.round(clamp(merged.widthMm, 225, 355)),
    aspectRatio: Math.round(clamp(merged.aspectRatio, 30, 60)),
    rimInches: Math.round(clamp(merged.rimInches, 16, 21)),
    camberDeg: Math.round(clamp(merged.camberDeg, -8, 4) * 10) / 10,
    wear: clamp(merged.wear, 0, 1),
    dirt: clamp(merged.dirt, 0, 1),
    load: clamp(merged.load, 0, 1),
    speedKmh: Math.round(clamp(merged.speedKmh, 0, 280)),
    exploded: clamp(merged.exploded, 0, 1),
    spinning: Boolean(merged.spinning),
  };
}

export function computeWheelDimensions(config: WheelConfig): WheelDimensions {
  const safe = normalizeWheelConfig(config);
  // Real-world meter scale
  const rimDiameterMeters = safe.rimInches * 0.0254;
  const rimRadius = rimDiameterMeters * 0.5;
  const width = safe.widthMm / 1000;
  const halfWidth = width * 0.5;
  // Slightly stylized casual GT fullness on sidewall height so wheel reads chunky & heroic
  const sidewallHeight = width * (safe.aspectRatio / 100) * 1.06;
  const outerRadius = rimRadius + sidewallHeight;
  const treadHalfWidth = halfWidth * 0.82;
  const sidewallBulge = Math.min(0.026, sidewallHeight * 0.16);

  // Squash & stretch physics feel under vertical load
  const squashFraction = safe.load * 0.11;
  const scaleY = 1 - squashFraction;
  // Preserve visual volume with subtle fore-aft / horizontal expansion
  const scaleZ = 1 + squashFraction * 0.42;
  const loadedRadius = outerRadius * scaleY;

  // Keep grounded flush on y = 0 taking camber corner drop gently into account
  const camberRad = Math.abs((safe.camberDeg * Math.PI) / 180);
  const camberDrop = Math.sin(camberRad) * treadHalfWidth * 0.55;
  const axleY = Math.max(rimRadius * 0.9, loadedRadius - camberDrop * 0.35);

  return {
    rimRadius,
    width,
    halfWidth,
    sidewallHeight,
    outerRadius,
    treadHalfWidth,
    sidewallBulge,
    scaleY,
    scaleZ,
    loadedRadius,
    axleY,
    specLabel: `${safe.widthMm}/${safe.aspectRatio} R${safe.rimInches}`,
  };
}

export function computeAngularVelocityRadPerSec(speedKmh: number, loadedRadius: number): number {
  const safeRadius = Math.max(0.15, loadedRadius);
  const speedMs = Math.max(0, speedKmh) / 3.6;
  return speedMs / safeRadius;
}

export function computeBlurFactor(speedKmh: number): number {
  // Starts subtly around 45 km/h and hits full arcade blur near 220 km/h
  return clamp((speedKmh - 45) / 175, 0, 1);
}

export function computeExplodedOffsets(exploded: number): ExplodedOffsets {
  const t = clamp(exploded, 0, 1);
  // Smooth ease-out curve for architectural separation feel
  const e = t * t * (3 - 2 * t);
  const scale = (k: number) => (e === 0 ? 0 : k * e);
  return {
    innerKnuckle: scale(-0.68),
    rotor: scale(-0.44),
    caliper: scale(-0.26),
    rimBarrel: scale(-0.05),
    tire: 0,
    spokes: scale(0.34),
    hubAndLugs: scale(0.62),
    valveStem: scale(0.48),
  };
}

/**
 * Generates radial (r, y_axial) profile points for the outer tire tread band.
 * Ordered from -treadHalfWidth (inner shoulder) to +treadHalfWidth (outer shoulder)
 * so Three.js LatheGeometry produces outward-facing normals.
 */
export function buildTreadProfile(dims: WheelDimensions, segments = 14): Array<{ r: number; y: number }> {
  const pts: Array<{ r: number; y: number }> = [];
  const shoulderStartR = dims.outerRadius - Math.min(0.024, dims.sidewallHeight * 0.22);
  const edgeY = dims.treadHalfWidth * 1.07;
  const crown = 0.008;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments; // 0 .. 1
    const s = t * 2 - 1; // -1 .. +1
    const absS = Math.abs(s);

    // Smooth crowned tread + rounded chunky shoulder
    let r: number;
    if (absS <= 0.78) {
      const k = absS / 0.78;
      r = dims.outerRadius - crown * (k * k);
    } else {
      const k = (absS - 0.78) / 0.22;
      const eased = k * k;
      r = dims.outerRadius - crown - (dims.outerRadius - crown - shoulderStartR) * eased;
    }

    const y = s * edgeY;
    pts.push({ r, y });
  }
  return pts;
}

/**
 * Generates radial (r, y_axial) profile points for one tire sidewall (inner or outer).
 * For side = +1 (outer face facing +X), goes from bead seat upward toward shoulder so
 * outward normal points toward +X. For side = -1 (inner face facing -X), reverses order.
 */
export function buildSidewallProfile(
  dims: WheelDimensions,
  side: 1 | -1,
  segments = 12
): Array<{ r: number; y: number }> {
  const shoulderR = dims.outerRadius - Math.min(0.024, dims.sidewallHeight * 0.22);
  const shoulderY = dims.treadHalfWidth * 1.07;
  const beadR = dims.rimRadius - 0.004;
  const beadY = dims.halfWidth * 0.92;

  const raw: Array<{ r: number; y: number }> = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments; // 0 = bead, 1 = shoulder
    const r = beadR + (shoulderR - beadR) * t;
    // Bulge peaks around mid-sidewall for chunky casual racing silhouette
    const bulge = Math.sin(Math.PI * t) * dims.sidewallBulge;
    const baseEdge = beadY + (shoulderY - beadY) * (t * t * 0.35 + t * 0.65);
    const y = side * (baseEdge + bulge);
    raw.push({ r, y });
  }

  // Outer (+1): shoulder -> bead gives outward +X normal in LatheGeometry
  // Inner (-1): bead -> shoulder gives outward -X normal in LatheGeometry
  return side === 1 ? raw.reverse() : raw;
}
