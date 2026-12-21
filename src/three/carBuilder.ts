import * as THREE from 'three';
import {
  CAR_PAINTS,
  computeCarDimensions,
  type CarConfig,
  type CarDimensions,
  type ShellMode,
  type WheelPlacement,
} from '../utils/carMath';
import {
  computeWheelDimensions,
  type WheelConfig,
} from '../utils/wheelMath';
import { buildWheelAssembly, type WheelAssemblyRefs } from './wheelBuilder';

export interface CarWheelSlot {
  placement: WheelPlacement;
  steerPivot: THREE.Group;
  assembly: WheelAssemblyRefs;
}

export interface CarAssemblyRefs {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  bodyGroup: THREE.Group;
  paintMaterial: THREE.MeshPhysicalMaterial;
  glassMaterial: THREE.MeshPhysicalMaterial;
  wheelSlots: CarWheelSlot[];
  applyShellMode: (mode: ShellMode) => void;
  applySteerDeg: (steerDeg: number, wheelConfig: WheelConfig, carConfig: CarConfig) => void;
  setSpinAngle: (spinAngle: number) => void;
  dispose: () => void;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function gauss(x: number, center: number, sigma: number): number {
  const d = (x - center) / sigma;
  return Math.exp(-d * d);
}

/**
 * Splits smooth normals along intentional hard creases (> creaseAngleDeg) while
 * keeping gentle body curves (< creaseAngleDeg) silky smooth. Eliminates the
 * "melted pillow" shading caused by averaging normals across 90-degree car panels.
 */
function applyCreasedNormals(
  source: THREE.BufferGeometry,
  creaseAngleDeg = 32
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  if (geo !== source) source.dispose();

  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const vertCount = posAttr.count;
  const triCount = Math.floor(vertCount / 3);
  const cosThreshold = Math.cos(THREE.MathUtils.degToRad(creaseAngleDeg));

  const faceWeighted = new Float32Array(triCount * 3);
  const faceUnit = new Float32Array(triCount * 3);
  const posToFaces = new Map<string, number[]>();

  const ax = new THREE.Vector3();
  const bx = new THREE.Vector3();
  const cx = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const fn = new THREE.Vector3();

  const keyAt = (idx: number) =>
    `${Math.round(posAttr.getX(idx) * 2000)},${Math.round(posAttr.getY(idx) * 2000)},${Math.round(posAttr.getZ(idx) * 2000)}`;

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const i1 = i0 + 1;
    const i2 = i0 + 2;

    ax.fromBufferAttribute(posAttr, i0);
    bx.fromBufferAttribute(posAttr, i1);
    cx.fromBufferAttribute(posAttr, i2);
    ab.subVectors(bx, ax);
    ac.subVectors(cx, ax);
    fn.crossVectors(ab, ac);

    const len = fn.length();
    faceWeighted[t * 3] = fn.x;
    faceWeighted[t * 3 + 1] = fn.y;
    faceWeighted[t * 3 + 2] = fn.z;

    if (len > 1e-8) {
      faceUnit[t * 3] = fn.x / len;
      faceUnit[t * 3 + 1] = fn.y / len;
      faceUnit[t * 3 + 2] = fn.z / len;
    } else {
      faceUnit[t * 3 + 1] = 1;
    }

    for (const vi of [i0, i1, i2]) {
      const key = keyAt(vi);
      let list = posToFaces.get(key);
      if (!list) {
        list = [];
        posToFaces.set(key, list);
      }
      list.push(t);
    }
  }

  const normals = new Float32Array(vertCount * 3);
  for (let t = 0; t < triCount; t++) {
    const fx = faceUnit[t * 3];
    const fy = faceUnit[t * 3 + 1];
    const fz = faceUnit[t * 3 + 2];

    for (let v = 0; v < 3; v++) {
      const vi = t * 3 + v;
      const neighbors = posToFaces.get(keyAt(vi))!;
      let sx = 0;
      let sy = 0;
      let sz = 0;
      for (let k = 0; k < neighbors.length; k++) {
        const nt = neighbors[k];
        const dot =
          fx * faceUnit[nt * 3] +
          fy * faceUnit[nt * 3 + 1] +
          fz * faceUnit[nt * 3 + 2];
        if (dot >= cosThreshold) {
          sx += faceWeighted[nt * 3];
          sy += faceWeighted[nt * 3 + 1];
          sz += faceWeighted[nt * 3 + 2];
        }
      }
      const sl = Math.hypot(sx, sy, sz);
      if (sl > 1e-8) {
        normals[vi * 3] = sx / sl;
        normals[vi * 3 + 1] = sy / sl;
        normals[vi * 3 + 2] = sz / sl;
      } else {
        normals[vi * 3] = fx;
        normals[vi * 3 + 1] = fy;
        normals[vi * 3 + 2] = fz;
      }
    }
  }

  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

/**
 * Helper: appends a quad (a,b,c,d) with outward winding.
 */
function pushQuad(
  positions: number[],
  indices: number[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  d: THREE.Vector3
) {
  const base = positions.length / 3;
  positions.push(
    a.x, a.y, a.z,
    b.x, b.y, b.z,
    c.x, c.y, c.z,
    d.x, d.y, d.z
  );
  indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

/**
 * Builds a clean symmetric lofted BufferGeometry with quad-strip front & rear bumper
 * closures (NO pinched center triangle fans!) and crisp crease-split normals.
 *
 * Each ring goes strictly: left bottom -> up left flank -> center top -> down right flank -> right bottom.
 * Rings go strictly: rear (-Z) -> front (+Z).
 */
function buildLoftWithQuadCaps(
  rings: THREE.Vector3[][],
  capFront: boolean,
  capRear: boolean,
  frontBulgeZ = 0.032,
  rearBulgeZ = -0.02,
  creaseAngleDeg = 32
): THREE.BufferGeometry {
  const ringCount = rings.length;
  const cols = rings[0].length;
  const half = (cols - 1) / 2; // requires odd cols
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < ringCount; i++) {
    const ring = rings[i];
    for (let j = 0; j < cols; j++) {
      const p = ring[j];
      positions.push(p.x, p.y, p.z);
    }
  }

  for (let i = 0; i < ringCount - 1; i++) {
    const rowA = i * cols;
    const rowB = (i + 1) * cols;
    for (let j = 0; j < cols - 1; j++) {
      const a = rowA + j;
      const b = rowB + j;
      const c = rowB + j + 1;
      const d = rowA + j + 1;
      // Verified outward winding: (+Z)x(+X)=+Y top, (+Z)x(-Y)=+X right, (+Z)x(+Y)=-X left
      indices.push(a, b, c, a, c, d);
    }
  }

  // Smooth horizontal quad-strip end caps (NO single-vertex diamond pinch!)
  const addQuadCap = (ring: THREE.Vector3[], isFront: boolean, bulgeZ: number) => {
    const pairs: [THREE.Vector3, THREE.Vector3][] = [];
    // Pair from center (half) outward to left/right sill (0, cols-1)
    pairs.push([ring[half].clone(), ring[half].clone()]);
    for (let k = 1; k <= half; k++) {
      pairs.push([ring[half - k].clone(), ring[half + k].clone()]);
    }

    // Build 5-column horizontal rows across the bumper width curving convexly from center nose to corners!
    const rows: THREE.Vector3[][] = [];
    const totalRows = pairs.length;
    const centerBaseZ = ring[half].z;
    for (let r = 0; r < totalRows; r++) {
      const [pL, pR] = pairs[r];
      const vFrac = r / Math.max(1, totalRows - 1);
      const bow = Math.sin(vFrac * Math.PI) * bulgeZ;
      const sideBaseZ = (pL.z + pR.z) * 0.5;
      const zC = centerBaseZ + bow;
      const zMid = THREE.MathUtils.lerp(centerBaseZ, sideBaseZ, 0.26) + bow * 0.88;
      const yRow = (pL.y + pR.y) * 0.5;
      const pCL = new THREE.Vector3(pL.x * 0.44, yRow, zMid);
      const pC = new THREE.Vector3(0, yRow, zC);
      const pCR = new THREE.Vector3(pR.x * 0.44, yRow, zMid);
      rows.push([pL, pCL, pC, pCR, pR]);
    }

    for (let r = 0; r < totalRows - 1; r++) {
      for (let c = 0; c < 4; c++) {
        const lt = rows[r][c];
        const rt = rows[r][c + 1];
        const lb = rows[r + 1][c];
        const rb = rows[r + 1][c + 1];
        if (isFront) {
          // Verified: (lb - lt) x (rb - lt) = (0,0,+Z) outward!
          pushQuad(positions, indices, lt, lb, rb, rt);
        } else {
          // Verified: -Z outward!
          pushQuad(positions, indices, lt, rt, rb, lb);
        }
      }
    }
  };

  if (capFront) addQuadCap(rings[ringCount - 1], true, frontBulgeZ);
  if (capRear) addQuadCap(rings[0], false, rearBulgeZ);

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  raw.setIndex(indices);
  return applyCreasedNormals(raw, creaseAngleDeg);
}

/**
 * Generates a swept curved thick ribbon (e.g. A/B/C pillars) cleanly following
 * two 3D guide rails with real panel thickness and creased edges — ZERO z-fighting
 * and ZERO poking corners.
 */
function buildSweptRibbon(
  outerPath: THREE.Vector3[],
  innerPath: THREE.Vector3[],
  thicknessVecs: THREE.Vector3[],
  creaseAngleDeg = 34
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const n = outerPath.length;

  const pushOrientedQuad = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    desiredOutDir: THREE.Vector3
  ) => {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    const n = new THREE.Vector3().crossVectors(ab, ac);
    if (n.dot(desiredOutDir) >= 0) {
      pushQuad(positions, indices, a, b, c, d);
    } else {
      pushQuad(positions, indices, a, d, c, b);
    }
  };

  for (let i = 0; i < n - 1; i++) {
    const o0 = outerPath[i];
    const i0 = innerPath[i];
    const o1 = outerPath[i + 1];
    const i1 = innerPath[i + 1];

    const t0 = thicknessVecs[i];
    const t1 = thicknessVecs[i + 1];
    const ob0 = o0.clone().add(t0);
    const ib0 = i0.clone().add(t0);
    const ob1 = o1.clone().add(t1);
    const ib1 = i1.clone().add(t1);

    const outN = t0.clone().negate();
    const sideOut = new THREE.Vector3().subVectors(o0, i0);
    const sideIn = sideOut.clone().negate();

    // Outer face points away from thickness direction
    pushOrientedQuad(o0, i0, i1, o1, outN);
    // Inner face points along thickness direction
    pushOrientedQuad(ob0, ob1, ib1, ib0, t0);
    // Outer & inner side edge caps
    pushOrientedQuad(o0, o1, ob1, ob0, sideOut);
    pushOrientedQuad(i0, ib0, ib1, i1, sideIn);
  }

  // Close bottom & top ends
  const tStart = thicknessVecs[0];
  const downDir = new THREE.Vector3().subVectors(outerPath[0], outerPath[1]);
  pushOrientedQuad(
    outerPath[0],
    outerPath[0].clone().add(tStart),
    innerPath[0].clone().add(tStart),
    innerPath[0],
    downDir
  );
  const last = n - 1;
  const tEnd = thicknessVecs[last];
  const upDir = new THREE.Vector3().subVectors(outerPath[last], outerPath[last - 1]);
  pushOrientedQuad(
    outerPath[last],
    innerPath[last],
    innerPath[last].clone().add(tEnd),
    outerPath[last].clone().add(tEnd),
    upDir
  );

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  raw.setIndex(indices);
  return applyCreasedNormals(raw, creaseAngleDeg);
}

/**
 * Generates dense Z stations from rearZ to frontZ, clustering cleanly around
 * the circular wheel arches and bumper corners.
 */
function generateCarStations(
  rearZ: number,
  frontZ: number,
  rearAxleZ: number,
  frontAxleZ: number,
  archRadius: number
): number[] {
  const zSet = new Set<number>();
  const add = (z: number) => zSet.add(Math.round(Math.max(rearZ, Math.min(frontZ, z)) * 1000) / 1000);

  const baseSteps = 26;
  for (let i = 0; i <= baseSteps; i++) {
    add(rearZ + (frontZ - rearZ) * (i / baseSteps));
  }

  // Crisp bumper shoulder & tail transitions
  for (const offset of [0.035, 0.08, 0.16, 0.28]) {
    add(frontZ - offset);
    add(rearZ + offset);
  }

  // Circular wheel arch clusters
  const archSamples = 18;
  for (const axleZ of [rearAxleZ, frontAxleZ]) {
    for (let i = 0; i <= archSamples; i++) {
      const a = Math.PI * (i / archSamples);
      add(axleZ + Math.cos(a) * (archRadius * 1.01));
    }
  }

  return Array.from(zSet).sort((a, b) => a - b);
}

function getArchCutoutY(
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
      const fade = smoothstep(r, r - 0.03, dz);
      if (fade > inArch) inArch = fade;
    }
  }
  return { y: maxCut, inArch };
}

function evaluateBodyStation(
  z: number,
  dims: CarDimensions,
  carConfig: CarConfig
) {
  const { frontAxleZ, rearAxleZ, spec, archCenterY, archRadius, rockerY } = dims;
  const frontZ = frontAxleZ + spec.frontOverhang;
  const rearZ = rearAxleZ - spec.rearOverhang;
  const span = frontAxleZ - rearAxleZ;

  const archTopY = archCenterY + archRadius;
  const cowlZ = rearAxleZ + span * spec.cabinEndRatio + 0.16;
  const deckStartZ = rearAxleZ + span * spec.cabinStartRatio - 0.04;

  const beltY = Math.max(dims.beltlineY, archTopY + 0.055);
  const rearCrownY = Math.max(dims.tailY, archTopY + 0.088);
  const frontNoseTipY = Math.max(rockerY + 0.34, spec.noseHeight * 0.80 + rockerY * 0.42);
  const rearTailTipY = rearCrownY - 0.015;

  const isMuscle = carConfig.bodyStyle === 'muscle';
  const isTouring = carConfig.bodyStyle === 'touring';

  // Plan-view body width: starts tapering cleanly IN FRONT of / BEHIND the wheel arches!
  const baseHalfW = dims.lowerBodyWidth * 0.5 + dims.flareOutM * 0.08;
  const frontSwell = gauss(z, frontAxleZ, 0.46) * (0.044 + dims.flareOutM * 0.62);
  const rearSwell = gauss(z, rearAxleZ, 0.50) * (0.062 + dims.flareOutM * 0.85);
  const waistPinch = gauss(z, (rearAxleZ + frontAxleZ) * 0.5 + 0.04, 0.46) * 0.036;

  // Keep full width across BOTH wheel arches so flares merge 100% seamlessly into the body!
  const frontTaper =
    Math.pow(smoothstep(frontAxleZ + archRadius * 0.90, frontZ, z), 1.35) *
    (isMuscle ? 0.075 : 0.105);
  const rearTaper =
    Math.pow(smoothstep(rearAxleZ - archRadius * 0.88, rearZ, z), 1.35) *
    (isTouring ? 0.065 : 0.09);

  const halfW = Math.max(0.54, baseHalfW + frontSwell + rearSwell - waistPinch) * (1 - frontTaper - rearTaper);

  // Longitudinal top shoulder line — smooth sporty GT curve without steep front plunge
  let shoulderTopY: number;
  if (z >= cowlZ) {
    const u = clamp01((z - cowlZ) / Math.max(0.05, frontZ - cowlZ));
    const easeDrop = Math.pow(u, isMuscle ? 2.2 : 1.55);
    const fenderBump = gauss(z, frontAxleZ, 0.44) * (isMuscle ? 0.02 : 0.032);
    shoulderTopY = THREE.MathUtils.lerp(beltY, frontNoseTipY, easeDrop) + fenderBump * (1 - u * 0.78);
  } else if (z <= deckStartZ) {
    const u = clamp01((deckStartZ - z) / Math.max(0.05, deckStartZ - rearZ));
    const haunch = gauss(z, rearAxleZ, 0.46) * 0.034;
    const ducktail = smoothstep(0.62, 0.96, u) * (isTouring ? 0.022 : 0.05);
    shoulderTopY = THREE.MathUtils.lerp(beltY + 0.02, rearTailTipY, u * 0.4) + haunch + ducktail;
  } else {
    const u = clamp01((z - deckStartZ) / Math.max(0.05, cowlZ - deckStartZ));
    shoulderTopY = THREE.MathUtils.lerp(beltY + 0.022, beltY, u);
  }

  const archCut = getArchCutoutY(z, dims);
  const minClearTop = archCut.y + 0.056;
  shoulderTopY = Math.max(shoulderTopY, minClearTop);

  // Sculpted hood ridge (clean subtle recessed center on GT/touring, proud power dome on muscle)
  let ridgeOffset = 0.012;
  let centerOffset = 0.018;
  if (z > cowlZ - 0.08) {
    const mask = smoothstep(cowlZ - 0.08, cowlZ + 0.22, z) * (1 - smoothstep(frontZ - 0.14, frontZ, z));
    if (isMuscle) {
      ridgeOffset = 0.015 * mask + 0.008;
      centerOffset = 0.044 * mask + 0.012;
    } else {
      ridgeOffset = -0.010 * mask + 0.006;
      centerOffset = -0.024 * mask + 0.006;
    }
  } else if (z < deckStartZ) {
    ridgeOffset = 0.016;
    centerOffset = 0.018;
  }

  const wrapZ =
    smoothstep(frontZ - 0.30, frontZ, z) * 0.068 -
    smoothstep(rearZ + 0.26, rearZ, z) * 0.044;

  return {
    halfW,
    shoulderTopY,
    ridgeY: Math.max(minClearTop - 0.005, shoulderTopY + ridgeOffset),
    centerTopY: Math.max(minClearTop - 0.01, shoulderTopY + centerOffset),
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

/**
 * Builds crisp hard-surface sculpted fender arch flare lips hugging each wheel opening.
 * Separate creased geometry keeps the side doors smooth and completely eliminates pinches!
 */
function createSculptedArchFlare(
  radius: number,
  lipThickness: number,
  flareWidth: number,
  paintMaterial: THREE.Material
): THREE.Mesh {
  const shape = new THREE.Shape();
  const rIn = radius - 0.006;
  const rOut = radius + lipThickness;
  const startA = -0.08;
  const endA = Math.PI + 0.08;
  const segs = 24;

  for (let i = 0; i <= segs; i++) {
    const a = startA + (endA - startA) * (i / segs);
    const x = Math.cos(a) * rOut;
    const y = Math.sin(a) * rOut;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const a = startA + (endA - startA) * (i / segs);
    shape.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
  }
  shape.closePath();

  const depth = Math.max(0.028, flareWidth);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 24,
  });
  // Orient so local +X -> world +Z, extruded outward along local +Z -> world -X
  geo.rotateY(-Math.PI / 2);
  const creased = applyCreasedNormals(geo, 36);

  const mesh = new THREE.Mesh(creased, paintMaterial);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the crisp multi-panel lower body shell with crease-split normals and
 * clean horizontal quad front/rear bumper closures.
 */
function createCrispLowerBody(
  dims: CarDimensions,
  carConfig: CarConfig,
  paintMaterial: THREE.Material
): {
  mesh: THREE.Mesh;
  beltY: number;
  noseFrontZ: number;
  tailBackZ: number;
  noseTipY: number;
  rearTipY: number;
} {
  const { frontAxleZ, rearAxleZ, spec, rockerY } = dims;
  const frontZ = frontAxleZ + spec.frontOverhang;
  const rearZ = rearAxleZ - spec.rearOverhang;
  const stations = generateCarStations(rearZ, frontZ, rearAxleZ, frontAxleZ, dims.archRadius);

  const rings: THREE.Vector3[][] = [];
  let refBeltY = dims.beltlineY;
  let noseFrontZ = frontZ;
  let tailBackZ = rearZ;
  let noseTipY = dims.noseY;
  let rearTipY = dims.tailY;

  for (const z of stations) {
    const st = evaluateBodyStation(z, dims, carConfig);
    refBeltY = st.beltY;

    const w = st.halfW;
    const isNose = smoothstep(frontZ - 0.14, frontZ, z);
    const isTail = smoothstep(rearZ + 0.14, rearZ, z);

    const bottomEdgeY = Math.max(
      st.archFloorY,
      rockerY + isNose * 0.042 + isTail * 0.055
    );
    const topY = st.shoulderTopY;
    // Reference character-line heights stay independent of wheel arch cutouts!
    const refH = Math.max(0.24, topY - rockerY);

    const yUpperCrease = Math.max(bottomEdgeY + 0.02, topY - refH * 0.18);
    const yMidPanel = Math.max(bottomEdgeY + 0.015, topY - refH * 0.56);
    const yLowerRocker = Math.max(bottomEdgeY + 0.008, topY - refH * 0.84);

    // Distinct crisp automotive width steps creating defined specular character lines!
    const lipTuck = 0.048 + st.inArch * 0.036;
    const wBottom = Math.max(0.32, w * 0.88);
    const wRocker = Math.max(0.36, w * 0.96);
    const wFlank = w;
    const wCrease = w * 0.985;
    const wShoulder = w * 0.875;
    const wRidge = w * 0.44;

    const zAt = (xf: number) => z - st.wrapZ * (xf * xf);

    if (z === frontZ) {
      noseFrontZ = zAt(0) + 0.03;
      noseTipY = st.centerTopY;
    }
    if (z === rearZ) {
      tailBackZ = zAt(0) - 0.022;
      rearTipY = st.centerTopY;
    }

    // 15-point symmetric hard-surface cross-section (odd count for clean quad caps!)
    const ring: THREE.Vector3[] = [
      new THREE.Vector3(-(wBottom - lipTuck), bottomEdgeY + 0.008, zAt(0.84)),
      new THREE.Vector3(-wBottom, bottomEdgeY, zAt(0.92)),
      new THREE.Vector3(-wRocker, yLowerRocker, zAt(0.96)),
      new THREE.Vector3(-wFlank, yMidPanel, zAt(1.0)),
      new THREE.Vector3(-wCrease, yUpperCrease, zAt(0.95)),
      new THREE.Vector3(-wShoulder, topY, zAt(0.78)),
      new THREE.Vector3(-wRidge, st.ridgeY, zAt(0.38)),
      new THREE.Vector3(0, st.centerTopY, zAt(0)),
      new THREE.Vector3(wRidge, st.ridgeY, zAt(0.38)),
      new THREE.Vector3(wShoulder, topY, zAt(0.78)),
      new THREE.Vector3(wCrease, yUpperCrease, zAt(0.95)),
      new THREE.Vector3(wFlank, yMidPanel, zAt(1.0)),
      new THREE.Vector3(wRocker, yLowerRocker, zAt(0.96)),
      new THREE.Vector3(wBottom, bottomEdgeY, zAt(0.92)),
      new THREE.Vector3(wBottom - lipTuck, bottomEdgeY + 0.008, zAt(0.84)),
    ];
    rings.push(ring);
  }

  // Crease angle 30 deg splits hood/bumper/shoulder/door crisp character lines!
  const geo = buildLoftWithQuadCaps(rings, true, true, 0.03, -0.02, 30);
  const mesh = new THREE.Mesh(geo, paintMaterial);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return { mesh, beltY: refBeltY, noseFrontZ, tailBackZ, noseTipY, rearTipY };
}

/**
 * Builds a TRUE framed multi-piece automotive greenhouse:
 * - Recessed wraparound dark glass core (18mm inside pillars -> ZERO z-fighting!)
 * - Crisp creased body-color roof shell with overhanging drip rails
 * - Swept quad A-pillars & C-pillars meeting roof & beltline seamlessly (NO poking corners!)
 * - Flush dark B-pillars using trimMaterial (fades properly in ghost mode!)
 */
function createFramedGreenhouse(
  dims: CarDimensions,
  carConfig: CarConfig,
  beltY: number,
  paintMaterial: THREE.Material,
  glassMaterial: THREE.Material,
  trimMaterial: THREE.Material,
  cageMaterial: THREE.Material
): {
  glassGroup: THREE.Group;
  cabinPaintGroup: THREE.Group;
  cageGroup: THREE.Group;
} {
  const glassGroup = new THREE.Group();
  const cabinPaintGroup = new THREE.Group();
  const cageGroup = new THREE.Group();

  const { frontAxleZ, rearAxleZ, spec } = dims;
  const span = frontAxleZ - rearAxleZ;
  const isTouring = carConfig.bodyStyle === 'touring';
  const isMuscle = carConfig.bodyStyle === 'muscle';

  const rearBaseZ = rearAxleZ + span * spec.cabinStartRatio - 0.14;
  const frontBaseZ = rearAxleZ + span * spec.cabinEndRatio + 0.16;
  const cabinLen = frontBaseZ - rearBaseZ;

  const roofBackZ = rearBaseZ + cabinLen * (isTouring ? 0.25 : isMuscle ? 0.31 : 0.35);
  const roofFrontZ = frontBaseZ - cabinLen * (isTouring ? 0.27 : isMuscle ? 0.28 : 0.34);
  const baseY = beltY - 0.024;
  const roofY = Math.max(dims.roofY, baseY + (isTouring ? 0.44 : 0.38));

  const waistHalfW = dims.lowerBodyWidth * 0.425;
  const roofHalfW = waistHalfW * (isTouring ? 0.81 : isMuscle ? 0.79 : 0.74);

  // Sample exact shared greenhouse curve so glass, roof & pillars align mathematically
  const sampleCabin = (z: number) => {
    let y: number;
    let hw: number;
    let wrap: number;

    if (z < roofBackZ) {
      const u = clamp01((z - rearBaseZ) / Math.max(0.05, roofBackZ - rearBaseZ));
      const arch = Math.pow(u, isTouring ? 0.65 : 0.84);
      y = THREE.MathUtils.lerp(baseY, roofY, arch);
      hw = THREE.MathUtils.lerp(waistHalfW * 0.94, roofHalfW, Math.pow(u, 0.9));
      wrap = -0.095 * (1 - u);
    } else if (z > roofFrontZ) {
      const u = clamp01((frontBaseZ - z) / Math.max(0.05, frontBaseZ - roofFrontZ));
      const rake = Math.pow(u, 0.88);
      y = THREE.MathUtils.lerp(baseY, roofY, rake);
      hw = THREE.MathUtils.lerp(waistHalfW, roofHalfW, Math.pow(u, 0.92));
      wrap = 0.135 * (1 - u * 0.68);
    } else {
      const u = clamp01((z - roofBackZ) / Math.max(0.05, roofFrontZ - roofBackZ));
      const crown = Math.sin(u * Math.PI) * 0.026;
      y = roofY + crown;
      hw = roofHalfW + Math.sin(u * Math.PI) * 0.015;
      wrap = THREE.MathUtils.lerp(-0.02, 0.044, u);
    }

    return { z, y, hw, wrap };
  };

  // 1. RECESSED DARK TINTED GLASS CORE (shrunk inward ~22mm from pillar outer face!)
  const glassInsetX = 0.022;
  const glassInsetY = 0.016;
  const glassRings: THREE.Vector3[][] = [];
  const totalSteps = 16;

  for (let i = 0; i <= totalSteps; i++) {
    const z = THREE.MathUtils.lerp(rearBaseZ + 0.02, frontBaseZ - 0.02, i / totalSteps);
    const s = sampleCabin(z);
    const baseAtZ = THREE.MathUtils.lerp(waistHalfW, s.hw, 0.14) - glassInsetX;
    const topHW = s.hw - glassInsetX;
    const topY = s.y - glassInsetY;
    const yMid = THREE.MathUtils.lerp(baseY, topY, 0.56);
    const hwMid = THREE.MathUtils.lerp(baseAtZ, topHW, 0.52);
    const zAt = (xf: number) => s.z - s.wrap * (xf * xf);

    glassRings.push([
      new THREE.Vector3(-baseAtZ, baseY - 0.018, zAt(0.95)),
      new THREE.Vector3(-hwMid, yMid, zAt(0.84)),
      new THREE.Vector3(-topHW, topY, zAt(0.74)),
      new THREE.Vector3(0, topY + 0.01, zAt(0)),
      new THREE.Vector3(topHW, topY, zAt(0.74)),
      new THREE.Vector3(hwMid, yMid, zAt(0.84)),
      new THREE.Vector3(baseAtZ, baseY - 0.018, zAt(0.95)),
    ]);
  }
  const glassGeo = buildLoftWithQuadCaps(glassRings, true, true, 0.012, -0.008, 28);
  const glassMesh = new THREE.Mesh(glassGeo, glassMaterial);
  glassMesh.castShadow = true;
  glassMesh.receiveShadow = true;
  glassGroup.add(glassMesh);

  // 2. CRISP PAINTED ROOF PANEL (caps cleanly above glass core with overhanging side rails!)
  const roofRings: THREE.Vector3[][] = [];
  const roofSteps = 8;
  for (let i = 0; i <= roofSteps; i++) {
    const u = i / roofSteps;
    const z = THREE.MathUtils.lerp(roofBackZ - 0.04, roofFrontZ + 0.04, u);
    const s = sampleCabin(z);
    const hw = s.hw + 0.02;
    const yTop = s.y + 0.018;
    const zAt = (xf: number) => z - s.wrap * (xf * xf);

    roofRings.push([
      new THREE.Vector3(-hw, yTop - 0.036, zAt(1.0)),
      new THREE.Vector3(-hw * 0.96, yTop + 0.002, zAt(0.92)),
      new THREE.Vector3(-hw * 0.45, yTop + 0.02, zAt(0.28)),
      new THREE.Vector3(0, yTop + 0.025, zAt(0)),
      new THREE.Vector3(hw * 0.45, yTop + 0.02, zAt(0.28)),
      new THREE.Vector3(hw * 0.96, yTop + 0.002, zAt(0.92)),
      new THREE.Vector3(hw, yTop - 0.036, zAt(1.0)),
    ]);
  }
  const roofGeo = buildLoftWithQuadCaps(roofRings, true, true, 0.01, -0.01, 32);
  const roofMesh = new THREE.Mesh(roofGeo, paintMaterial);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  cabinPaintGroup.add(roofMesh);

  // 3. SWEPT QUAD A-PILLARS & MUSCULAR C-PILLARS (proud outside glass -> ZERO z-fighting!)
  const sampleEdgeOuter = (z: number, side: number, wrapFrac: number, xExtra = 0.012) => {
    const s = sampleCabin(z);
    return new THREE.Vector3(
      side * (s.hw + xExtra),
      s.y + 0.006,
      s.z - s.wrap * wrapFrac
    );
  };

  for (const side of [-1, 1]) {
    // Swept A-pillar ribbon (follows windshield corner seamlessly from cowl -> roof rail!)
    const aOuter: THREE.Vector3[] = [];
    const aInner: THREE.Vector3[] = [];
    const aThick: THREE.Vector3[] = [];
    for (let k = 0; k <= 5; k++) {
      const z = THREE.MathUtils.lerp(frontBaseZ - 0.01, roofFrontZ + 0.02, k / 5);
      const outP = sampleEdgeOuter(z, side, 0.94, 0.014);
      const inP = outP.clone();
      inP.x -= side * 0.052;
      inP.z += 0.038;
      aOuter.push(outP);
      aInner.push(inP);
      aThick.push(new THREE.Vector3(-side * 0.026, -0.012, -0.026));
    }
    const aMesh = new THREE.Mesh(buildSweptRibbon(aOuter, aInner, aThick, 32), paintMaterial);
    aMesh.castShadow = true;
    aMesh.receiveShadow = true;
    cabinPaintGroup.add(aMesh);

    // Swept muscular C-pillar ribbon (flares slightly wider at base into rear haunch!)
    const cOuter: THREE.Vector3[] = [];
    const cInner: THREE.Vector3[] = [];
    const cThick: THREE.Vector3[] = [];
    for (let k = 0; k <= 5; k++) {
      const u = k / 5;
      const z = THREE.MathUtils.lerp(rearBaseZ + 0.02, roofBackZ - 0.01, u);
      const outP = sampleEdgeOuter(z, side, 0.88, 0.016);
      const widthAt = THREE.MathUtils.lerp(isTouring ? 0.16 : 0.21, 0.10, u);
      const inP = outP.clone();
      inP.z += widthAt;
      inP.x += side * 0.004;
      cOuter.push(outP);
      cInner.push(inP);
      cThick.push(new THREE.Vector3(-side * 0.032, -0.012, 0.018));
    }
    const cMesh = new THREE.Mesh(buildSweptRibbon(cOuter, cInner, cThick, 32), paintMaterial);
    cMesh.castShadow = true;
    cMesh.receiveShadow = true;
    cabinPaintGroup.add(cMesh);

    // Flush dark matte B-pillar dividing front door window & rear quarter glass
    const midRoofZ = THREE.MathUtils.lerp(roofBackZ, roofFrontZ, 0.44);
    const bBot = new THREE.Vector3(side * (waistHalfW * 0.978), baseY - 0.005, midRoofZ - 0.028);
    const bTop = new THREE.Vector3(side * (roofHalfW + 0.004), roofY + 0.002, midRoofZ);
    const bDir = new THREE.Vector3().subVectors(bTop, bBot);
    const bMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, bDir.length(), 0.048),
      trimMaterial
    );
    bMesh.position.copy(bBot).addScaledVector(bDir, 0.5);
    bMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bDir.normalize());
    cabinPaintGroup.add(bMesh);

    // Crisp dark matte window beltline sill molding separating paint & side glass
    const sillLen = frontBaseZ - rearBaseZ - 0.08;
    const sillMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.02, sillLen),
      trimMaterial
    );
    sillMesh.position.set(
      side * (waistHalfW * 0.985),
      baseY + 0.002,
      (frontBaseZ + rearBaseZ) * 0.5
    );
    cabinPaintGroup.add(sillMesh);

    // Clean interior tubular rollcage bars (visible inside ghost & chassis modes)
    const addTube = (p0: THREE.Vector3, p1: THREE.Vector3, r = 0.014) => {
      const d = new THREE.Vector3().subVectors(p1, p0);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), cageMaterial);
      mesh.position.copy(p0).addScaledVector(d, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      cageGroup.add(mesh);
    };
    addTube(
      new THREE.Vector3(side * (waistHalfW * 0.72), baseY + 0.01, frontBaseZ - 0.28),
      new THREE.Vector3(side * (roofHalfW * 0.76), roofY - 0.06, roofFrontZ - 0.08)
    );
    addTube(
      new THREE.Vector3(side * (waistHalfW * 0.72), baseY + 0.01, rearBaseZ + 0.28),
      new THREE.Vector3(side * (roofHalfW * 0.76), roofY - 0.06, roofBackZ + 0.08)
    );
    addTube(
      new THREE.Vector3(side * (roofHalfW * 0.76), roofY - 0.06, roofBackZ + 0.08),
      new THREE.Vector3(side * (roofHalfW * 0.76), roofY - 0.06, roofFrontZ - 0.08)
    );
    // Vertical main B-hoop post
    addTube(
      new THREE.Vector3(side * (waistHalfW * 0.74), dims.rockerY + 0.06, midRoofZ - 0.02),
      new THREE.Vector3(side * (roofHalfW * 0.76), roofY - 0.06, midRoofZ - 0.02),
      0.016
    );
  }

  // Rear & main hoop rollcage crossbars
  const addBar = (p0: THREE.Vector3, p1: THREE.Vector3, r = 0.014) => {
    const d = new THREE.Vector3().subVectors(p1, p0);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), cageMaterial);
    mesh.position.copy(p0).addScaledVector(d, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    cageGroup.add(mesh);
  };
  addBar(
    new THREE.Vector3(-roofHalfW * 0.76, roofY - 0.06, roofBackZ + 0.08),
    new THREE.Vector3(roofHalfW * 0.76, roofY - 0.06, roofBackZ + 0.08)
  );
  addBar(
    new THREE.Vector3(-waistHalfW * 0.72, baseY + 0.04, rearBaseZ + 0.34),
    new THREE.Vector3(waistHalfW * 0.72, baseY + 0.04, rearBaseZ + 0.34)
  );

  return { glassGroup, cabinPaintGroup, cageGroup };
}

export function buildCarAssembly(
  carConfig: CarConfig,
  wheelConfig: WheelConfig,
  anisotropy: number
): CarAssemblyRefs {
  const wheelDims = computeWheelDimensions(wheelConfig);
  const dims = computeCarDimensions(carConfig, wheelDims);
  const paintSpec = CAR_PAINTS[carConfig.paint];

  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(chassisGroup);
  root.add(bodyGroup);

  // -------------------------
  // PBR MATERIALS (all ghost-aware so NOTHING floats opaque!)
  // -------------------------
  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintSpec.color),
    metalness: paintSpec.metalness,
    roughness: paintSpec.roughness,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: false,
    opacity: 1,
  });

  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    metalness: 0.14,
    roughness: 0.07,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 0.85,
    transparent: false,
    opacity: 1,
  });

  // Shared ghost-faded exterior trim (B-pillars, beltline molding, skirts, bumper recesses)
  const trimMaterial = new THREE.MeshStandardMaterial({
    color: 0x181c23,
    roughness: 0.78,
    metalness: 0.18,
    transparent: false,
    opacity: 1,
  });

  // Pure chassis structural material (stays crisp in ghost & chassis modes)
  const underbodyMat = new THREE.MeshStandardMaterial({
    color: 0x1b2029,
    roughness: 0.82,
    metalness: 0.16,
  });

  // Wheel-well inner liner fades gently in ghost mode so coilovers & arms shine through!
  const linerMat = new THREE.MeshStandardMaterial({
    color: 0x0f131a,
    roughness: 0.94,
    metalness: 0.03,
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1,
  });

  const frameAlloyMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.32,
    metalness: 0.86,
  });

  const armMat = new THREE.MeshStandardMaterial({
    color: 0x3f4958,
    roughness: 0.4,
    metalness: 0.74,
  });

  const coilAccentMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.28,
    metalness: 0.32,
  });

  // -------------------------
  // 1. CHASSIS, STEERING RACK & DOUBLE-WISHBONE COILOVER SUSPENSION
  // -------------------------
  const panWidth = Math.max(0.88, dims.lowerBodyWidth * 0.66);
  const panLen = dims.totalLength * 0.74;
  const floorPan = new THREE.Mesh(
    new THREE.BoxGeometry(panWidth, 0.044, panLen),
    underbodyMat
  );
  floorPan.position.set(
    0,
    dims.rockerY + 0.028,
    (dims.spec.frontOverhang - dims.spec.rearOverhang) * 0.28
  );
  floorPan.castShadow = true;
  floorPan.receiveShadow = true;
  chassisGroup.add(floorPan);

  const spine = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.145, carConfig.wheelbaseM * 0.78),
    underbodyMat
  );
  spine.position.set(0, dims.rockerY + 0.10, 0);
  chassisGroup.add(spine);

  const railGeo = new THREE.BoxGeometry(0.08, 0.064, carConfig.wheelbaseM * 0.54);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, underbodyMat);
    rail.position.set(side * (panWidth * 0.5 + 0.025), dims.rockerY + 0.04, 0);
    chassisGroup.add(rail);
  }

  // Front & rear aluminum subframes + axles + front steering rack
  const subGeo = new THREE.BoxGeometry(panWidth * 0.86, 0.072, 0.20);
  const shaftGeo = new THREE.CylinderGeometry(0.021, 0.021, carConfig.trackWidthM * 0.9, 12);
  shaftGeo.rotateZ(Math.PI / 2);

  for (const axleZ of [dims.frontAxleZ, dims.rearAxleZ]) {
    const sub = new THREE.Mesh(subGeo, frameAlloyMat);
    sub.position.set(0, wheelDims.axleY - 0.02, axleZ);
    chassisGroup.add(sub);

    const shaft = new THREE.Mesh(shaftGeo, frameAlloyMat);
    shaft.position.set(0, wheelDims.axleY, axleZ);
    chassisGroup.add(shaft);
  }

  const rackGeo = new THREE.CylinderGeometry(0.014, 0.014, carConfig.trackWidthM * 0.86, 10);
  rackGeo.rotateZ(Math.PI / 2);
  const steeringRack = new THREE.Mesh(rackGeo, armMat);
  steeringRack.position.set(0, wheelDims.axleY + 0.025, dims.frontAxleZ - 0.09);
  chassisGroup.add(steeringRack);

  // Tubular double-wishbones & orange coilovers with stacked spring rings
  const armSpan = Math.max(0.18, (carConfig.trackWidthM - panWidth * 0.72) * 0.5);
  const armGeo = new THREE.CylinderGeometry(0.012, 0.012, armSpan, 8);
  armGeo.rotateZ(Math.PI / 2);
  const shockCoreGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.24, 10);
  const springRingGeo = new THREE.TorusGeometry(0.03, 0.007, 6, 14);
  springRingGeo.rotateX(Math.PI / 2);

  for (const wp of dims.wheelPlacements) {
    const sign = wp.isRight ? 1 : -1;
    const midX = sign * (panWidth * 0.36 + armSpan * 0.5);

    for (const zOff of [-0.045, 0.045]) {
      const lowerArm = new THREE.Mesh(armGeo, armMat);
      lowerArm.position.set(midX, wheelDims.axleY - 0.06, wp.z + zOff);
      chassisGroup.add(lowerArm);

      const upperArm = new THREE.Mesh(armGeo, armMat);
      upperArm.position.set(midX, wheelDims.axleY + 0.075, wp.z + zOff * 0.75);
      upperArm.rotation.z = sign * -0.14;
      chassisGroup.add(upperArm);
    }

    const coilGroup = new THREE.Group();
    coilGroup.position.set(sign * (panWidth * 0.42), wheelDims.axleY + 0.16, wp.z);
    coilGroup.rotation.z = sign * 0.22;
    coilGroup.add(new THREE.Mesh(shockCoreGeo, frameAlloyMat));
    for (let s = -2; s <= 2; s++) {
      const ring = new THREE.Mesh(springRingGeo, coilAccentMat);
      ring.position.y = s * 0.028;
      coilGroup.add(ring);
    }
    chassisGroup.add(coilGroup);
  }

  // -------------------------
  // 2. CRISP MULTI-PANEL LOWER BODY + DEDICATED ARCH FLARES
  // -------------------------
  const lower = createCrispLowerBody(dims, carConfig, paintMaterial);
  bodyGroup.add(lower.mesh);

  // Dedicated crisp sculpted fender arch flares deeply embedded into the actual side width
  for (const wp of dims.wheelPlacements) {
    const sign = wp.isRight ? 1 : -1;
    const station = evaluateBodyStation(wp.z, dims, carConfig);
    const embedIn = 0.12;
    const protrudeOut = Math.max(0.022, dims.flareOutM * 0.40);
    const flareDepth = embedIn + protrudeOut;
    const archLipThick = 0.024 + carConfig.fenderFlare * 0.01;
    const flareMesh = createSculptedArchFlare(
      dims.archRadius,
      archLipThick,
      flareDepth,
      paintMaterial
    );
    // ExtrudeGeometry rotated Y=-PI/2 spans local X in [-flareDepth, 0]
    const innerAnchorX = station.halfW * 0.96 - embedIn;
    flareMesh.position.set(
      sign > 0 ? innerAnchorX + flareDepth : -innerAnchorX,
      wp.y,
      wp.z
    );
    bodyGroup.add(flareMesh);
  }

  // Flush matte side skirts tucked cleanly beneath doors between arches
  const skirtGeo = new THREE.BoxGeometry(0.05, 0.032, carConfig.wheelbaseM * 0.46);
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, trimMaterial);
    skirt.position.set(side * (dims.lowerBodyWidth * 0.44), dims.rockerY + 0.016, 0);
    bodyGroup.add(skirt);
  }

  // Subtle tucked lower front bumper chin edge (detailed grille & headlights come in Step 3)
  const frontFaceZ = dims.frontAxleZ + dims.spec.frontOverhang;
  const frontChin = new THREE.Mesh(
    new THREE.BoxGeometry(dims.lowerBodyWidth * 0.64, 0.026, 0.08),
    trimMaterial
  );
  frontChin.position.set(0, dims.rockerY + 0.028, frontFaceZ - 0.11);
  bodyGroup.add(frontChin);

  // Subtle tucked lower rear bumper valance edge (detailed diffuser & exhaust come in Step 4)
  const rearFaceZ = dims.rearAxleZ - dims.spec.rearOverhang;
  const rearValance = new THREE.Mesh(
    new THREE.BoxGeometry(dims.lowerBodyWidth * 0.64, 0.028, 0.08),
    trimMaterial
  );
  rearValance.position.set(0, dims.rockerY + 0.036, rearFaceZ + 0.09);
  bodyGroup.add(rearValance);

  // -------------------------
  // 3. FRAMED MULTI-PIECE GREENHOUSE (ZERO z-fighting, ghost-aware!)
  // -------------------------
  const greenhouse = createFramedGreenhouse(
    dims,
    carConfig,
    lower.beltY,
    paintMaterial,
    glassMaterial,
    trimMaterial,
    frameAlloyMat
  );
  bodyGroup.add(greenhouse.glassGroup);
  bodyGroup.add(greenhouse.cabinPaintGroup);
  chassisGroup.add(greenhouse.cageGroup);

  // -------------------------
  // 4. RECESSED WHEEL-WELL LINERS (fade nicely in ghost mode!)
  // -------------------------
  const linerDepth = wheelDims.width * 0.96;
  const linerBackGeo = new THREE.CircleGeometry(dims.archRadius - 0.012, 20, 0, Math.PI);
  for (const wp of dims.wheelPlacements) {
    const sign = wp.isRight ? 1 : -1;
    const linerGeo = new THREE.CylinderGeometry(
      dims.archRadius - 0.008,
      dims.archRadius - 0.008,
      linerDepth,
      20,
      1,
      true,
      0.04,
      Math.PI - 0.08
    );
    linerGeo.rotateZ(Math.PI / 2);
    const liner = new THREE.Mesh(linerGeo, linerMat);
    liner.position.set(sign * (dims.lowerBodyWidth * 0.49 - linerDepth * 0.34), wp.y, wp.z);
    chassisGroup.add(liner);

    const backCap = new THREE.Mesh(linerBackGeo, linerMat);
    backCap.rotation.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
    backCap.position.set(sign * (dims.lowerBodyWidth * 0.49 - linerDepth * 0.8), wp.y, wp.z);
    chassisGroup.add(backCap);
  }

  // -------------------------
  // 5. FOUR MIRRORED & STEERED PROCEDURAL WHEELS
  // -------------------------
  const wheelSlots: CarWheelSlot[] = dims.wheelPlacements.map((wp) => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wp.x, wp.y, wp.z);
    steerPivot.rotation.y = wp.steerRad;
    root.add(steerPivot);

    const assembly = buildWheelAssembly(wheelConfig, anisotropy, 'car');
    assembly.root.position.y = 0;
    assembly.root.rotation.y = wp.flipYRad;
    assembly.camberGroup.rotation.z = THREE.MathUtils.degToRad(wheelConfig.camberDeg);
    steerPivot.add(assembly.root);

    return {
      placement: wp,
      steerPivot,
      assembly,
    };
  });

  // -------------------------
  // SHELL MODE & LIVE HELPERS
  // -------------------------
  let lastIsGhost = false;
  const applyShellMode = (mode: ShellMode) => {
    if (mode === 'chassis') {
      bodyGroup.visible = false;
      linerMat.transparent = false;
      linerMat.opacity = 1;
      linerMat.depthWrite = true;
      linerMat.needsUpdate = true;
      return;
    }

    bodyGroup.visible = true;
    const isGhost = mode === 'ghost';
    if (isGhost !== lastIsGhost) {
      lastIsGhost = isGhost;

      paintMaterial.transparent = isGhost;
      paintMaterial.opacity = isGhost ? 0.25 : 1;
      paintMaterial.depthWrite = !isGhost;
      paintMaterial.needsUpdate = true;

      glassMaterial.transparent = isGhost;
      glassMaterial.opacity = isGhost ? 0.16 : 1;
      glassMaterial.depthWrite = !isGhost;
      glassMaterial.needsUpdate = true;

      trimMaterial.transparent = isGhost;
      trimMaterial.opacity = isGhost ? 0.18 : 1;
      trimMaterial.depthWrite = !isGhost;
      trimMaterial.needsUpdate = true;

      linerMat.transparent = isGhost;
      linerMat.opacity = isGhost ? 0.22 : 1;
      linerMat.depthWrite = !isGhost;
      linerMat.needsUpdate = true;
    }
  };

  applyShellMode(carConfig.shellMode);

  const applySteerDeg = (steerDeg: number, wCfg: WheelConfig, cCfg: CarConfig) => {
    const updated = computeCarDimensions(
      { ...cCfg, steerDeg },
      computeWheelDimensions(wCfg)
    );
    for (const slot of wheelSlots) {
      const match = updated.wheelPlacements.find((w) => w.id === slot.placement.id);
      if (match) {
        slot.steerPivot.rotation.y = match.steerRad;
      }
    }
  };

  const setSpinAngle = (spinAngle: number) => {
    for (const slot of wheelSlots) {
      const dir = slot.placement.isRight ? 1 : -1;
      const a = spinAngle * dir;
      slot.assembly.tireSpinGroup.rotation.x = a;
      slot.assembly.rimBarrelGroup.rotation.x = a;
      slot.assembly.spokesGroup.rotation.x = a;
      slot.assembly.hubGroup.rotation.x = a;
      slot.assembly.valveStemGroup.rotation.x = a;
      slot.assembly.rotorGroup.rotation.x = a;
    }
  };

  const dispose = () => {
    for (const slot of wheelSlots) {
      slot.assembly.dispose();
    }
    const disposeGroup = (grp: THREE.Group) => {
      grp.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    };
    disposeGroup(chassisGroup);
    disposeGroup(bodyGroup);
  };

  return {
    root,
    chassisGroup,
    bodyGroup,
    paintMaterial,
    glassMaterial,
    wheelSlots,
    applyShellMode,
    applySteerDeg,
    setSpinAngle,
    dispose,
  };
}
