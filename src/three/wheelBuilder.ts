import * as THREE from 'three';
import {
  CALIPER_SPECS,
  RIM_FINISH_SPECS,
  buildSidewallProfile,
  buildTreadProfile,
  computeWheelDimensions,
  type RimStyle,
  type WheelConfig,
  type WheelDimensions,
} from '../utils/wheelMath';
import { createRotorTexture, createWheelTextures, type TextureBundle } from './tireTextures';

export interface WheelAssemblyRefs {
  root: THREE.Group; // Positioned at axle height y = axleY
  camberGroup: THREE.Group; // Tilts whole wheel + brake assembly by camber angle
  tireSquashGroup: THREE.Group; // Subtle vertical compression applied to rubber only
  tireSpinGroup: THREE.Group;
  rimBarrelGroup: THREE.Group;
  spokesGroup: THREE.Group;
  hubGroup: THREE.Group;
  valveStemGroup: THREE.Group;
  rotorGroup: THREE.Group;
  caliperGroup: THREE.Group; // Stationary (does NOT rotate)
  knuckleGroup: THREE.Group; // Stationary (does NOT rotate)
  blurDiscMaterial: THREE.MeshBasicMaterial;
  dispose: () => void;
}

function applyPlanarRadialUVs(
  geometry: THREE.BufferGeometry,
  outerRadius: number,
  side: 1 | -1
) {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    // After rotateZ(-PI/2): local -x is world +Y (UP), local -z is world -Z (RIGHT when viewed from +X)
    const u =
      side === 1
        ? 0.5 - (z / outerRadius) * 0.49
        : 0.5 + (z / outerRadius) * 0.49;
    const v = 0.5 - (x / outerRadius) * 0.49;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

function orientConcaveSpokeGeometry(
  geo: THREE.BufferGeometry,
  innerR: number,
  concavityRad: number
) {
  // Translate so root sits at origin, face +X, then tilt tip outward (+X) cleanly
  geo.translate(0, -innerR, 0);
  geo.rotateY(Math.PI / 2);
  geo.rotateZ(-concavityRad);
  geo.translate(0, innerR, 0);
}

function createExtrudedSpokes(
  style: RimStyle,
  rimRadius: number,
  hubX: number,
  spokeMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const barrelInnerR = rimRadius * 0.875;
  const innerR = rimRadius * 0.21;
  // Terminate spoke tips flush inside the outer collar ring so exploded view looks machined & crisp
  const outerR = style === '5-spoke' ? barrelInnerR + 0.008 : barrelInnerR - 0.002;
  const concavityRad = style === 'aero-disc' ? 0.0 : 0.17;
  const span = (outerR - innerR) / Math.cos(concavityRad);

  if (style === '5-spoke') {
    const count = 5;
    for (let i = 0; i < count; i++) {
      const shape = new THREE.Shape();
      const baseW = rimRadius * 0.19;
      const tipW = rimRadius * 0.125;
      shape.moveTo(-baseW * 0.5, innerR);
      shape.lineTo(baseW * 0.5, innerR);
      shape.lineTo(tipW * 0.5, innerR + span);
      shape.lineTo(-tipW * 0.5, innerR + span);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.028,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.005,
        bevelSegments: 2,
      });
      geo.translate(0, 0, -0.014);
      orientConcaveSpokeGeometry(geo, innerR, concavityRad);

      const spoke = new THREE.Mesh(geo, spokeMat);
      spoke.castShadow = true;
      spoke.receiveShadow = true;

      const holder = new THREE.Group();
      holder.position.x = hubX;
      holder.rotation.x = (i / count) * Math.PI * 2;
      holder.add(spoke);
      group.add(holder);
    }
    return group;
  }

  if (style === 'split-6') {
    // Bold modern GT Y-split 6-spoke design: solid hub base splitting into twin sculpted arms
    const count = 6;
    for (let i = 0; i < count; i++) {
      const holder = new THREE.Group();
      for (const side of [-1, 1]) {
        const shape = new THREE.Shape();
        const rootOffset = side * rimRadius * 0.042;
        const tipOffset = side * rimRadius * 0.145;
        const w0 = rimRadius * 0.068;
        const w1 = rimRadius * 0.056;

        shape.moveTo(rootOffset - w0 * 0.5, innerR);
        shape.lineTo(rootOffset + w0 * 0.5, innerR);
        shape.lineTo(tipOffset + w1 * 0.5, innerR + span);
        shape.lineTo(tipOffset - w1 * 0.5, innerR + span);
        shape.closePath();

        const geo = new THREE.ExtrudeGeometry(shape, {
          depth: 0.024,
          bevelEnabled: true,
          bevelThickness: 0.006,
          bevelSize: 0.004,
          bevelSegments: 2,
        });
        geo.translate(0, 0, -0.012);
        orientConcaveSpokeGeometry(geo, innerR, concavityRad);

        const mesh = new THREE.Mesh(geo, spokeMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        holder.add(mesh);
      }

      // Machined base bridge joining each Y-pair at the hub
      const bridgeShape = new THREE.Shape();
      bridgeShape.moveTo(-rimRadius * 0.085, innerR * 0.85);
      bridgeShape.lineTo(rimRadius * 0.085, innerR * 0.85);
      bridgeShape.lineTo(rimRadius * 0.095, innerR * 1.55);
      bridgeShape.lineTo(-rimRadius * 0.095, innerR * 1.55);
      bridgeShape.closePath();
      const bridgeGeo = new THREE.ExtrudeGeometry(bridgeShape, {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.004,
        bevelSegments: 2,
      });
      bridgeGeo.translate(0, 0, -0.012);
      orientConcaveSpokeGeometry(bridgeGeo, innerR, concavityRad);
      const bridgeMesh = new THREE.Mesh(bridgeGeo, spokeMat);
      holder.add(bridgeMesh);

      holder.position.x = hubX;
      holder.rotation.x = (i / count) * Math.PI * 2;
      group.add(holder);
    }

    // Solid 3D outer stepped spoke collar ring seating all spoke tips cleanly inside the barrel
    const collarGeo = new THREE.TorusGeometry(barrelInnerR - 0.004, 0.013, 12, 56);
    collarGeo.rotateY(Math.PI / 2);
    const collar = new THREE.Mesh(collarGeo, spokeMat);
    collar.position.x = hubX + span * Math.sin(concavityRad) + 0.006;
    group.add(collar);
    return group;
  }

  if (style === 'turbo') {
    // Directional aero turbofan blades seated cleanly inside barrel collar
    const count = 10;
    for (let i = 0; i < count; i++) {
      const shape = new THREE.Shape();
      shape.moveTo(-rimRadius * 0.048, innerR);
      shape.quadraticCurveTo(
        rimRadius * 0.135,
        innerR + span * 0.48,
        rimRadius * 0.125,
        innerR + span
      );
      shape.lineTo(rimRadius * 0.01, innerR + span);
      shape.quadraticCurveTo(
        rimRadius * 0.035,
        innerR + span * 0.5,
        -rimRadius * 0.105,
        innerR
      );
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.003,
        bevelSegments: 2,
      });
      geo.translate(0, 0, -0.009);
      orientConcaveSpokeGeometry(geo, innerR, concavityRad * 0.7);

      const blade = new THREE.Mesh(geo, spokeMat);
      blade.castShadow = true;
      blade.receiveShadow = true;
      const holder = new THREE.Group();
      holder.position.x = hubX + 0.014;
      holder.rotation.x = (i / count) * Math.PI * 2;
      holder.add(blade);
      group.add(holder);
    }
    const ringGeo = new THREE.TorusGeometry(barrelInnerR - 0.012, 0.018, 12, 56);
    ringGeo.rotateY(Math.PI / 2);
    const ringMesh = new THREE.Mesh(ringGeo, spokeMat);
    ringMesh.position.x = hubX + 0.014 + span * Math.sin(concavityRad * 0.7) + 0.008;
    group.add(ringMesh);
    return group;
  }

  // 'aero-disc': Rally / Touring closed aero disc seated solidly into the rim barrel
  const discShape = new THREE.Shape();
  discShape.absarc(0, 0, barrelInnerR + 0.014, 0, Math.PI * 2, false);

  const holeCount = 8;
  for (let i = 0; i < holeCount; i++) {
    const a = (i / holeCount) * Math.PI * 2;
    const hr = barrelInnerR * 0.68;
    const hole = new THREE.Path();
    hole.absellipse(
      Math.cos(a) * hr,
      Math.sin(a) * hr,
      rimRadius * 0.065,
      rimRadius * 0.115,
      0,
      Math.PI * 2,
      true,
      a + Math.PI * 0.5
    );
    discShape.holes.push(hole);
  }

  const centerHole = new THREE.Path();
  centerHole.absarc(0, 0, innerR * 0.62, 0, Math.PI * 2, true);
  discShape.holes.push(centerHole);

  const geo = new THREE.ExtrudeGeometry(discShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 40,
  });
  geo.translate(0, 0, -0.011);

  const disc = new THREE.Mesh(geo, spokeMat);
  disc.rotation.y = Math.PI / 2;
  disc.position.x = hubX + 0.024;
  disc.castShadow = true;
  disc.receiveShadow = true;
  group.add(disc);
  return group;
}

function createBrakeCaliperMesh(
  dims: WheelDimensions,
  caliperMat: THREE.Material,
  metalDarkMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const rotorR = Math.min(dims.rimRadius * 0.78, dims.rimRadius - 0.048);

  const shape = new THREE.Shape();
  const rIn = rotorR * 0.62;
  const rOut = rotorR * 1.12;
  const halfAng = 0.44;
  shape.absarc(0, 0, rOut, -halfAng, halfAng, false);
  shape.absarc(0, 0, rIn, halfAng, -halfAng, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.068,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.007,
    bevelSegments: 3,
    curveSegments: 24,
  });
  geo.translate(0, 0, -0.034);

  const body = new THREE.Mesh(geo, caliperMat);
  body.rotation.y = Math.PI / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Machined caliper bridge bolts on outer face (+X)
  const boltGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.012, 6);
  boltGeo.rotateZ(Math.PI / 2);
  for (const ang of [-0.24, 0, 0.24]) {
    const br = (rIn + rOut) * 0.51;
    const bolt = new THREE.Mesh(boltGeo, metalDarkMat);
    bolt.position.set(0.044, Math.sin(ang) * br, Math.cos(ang) * br);
    g.add(bolt);
  }

  // Rotate caliper into classic rear-upper racing mounting quadrant
  g.rotation.x = -0.35;
  return g;
}

export function buildWheelAssembly(
  config: WheelConfig,
  anisotropy: number,
  detail: 'showroom' | 'car' = 'showroom'
): WheelAssemblyRefs {
  const isCar = detail === 'car';
  const radialSegs = isCar ? 36 : 64;
  const profileSegs = isCar ? 10 : 14;
  const dims = computeWheelDimensions(config);
  const rimSpec = RIM_FINISH_SPECS[config.rimFinish];
  const caliperSpec = CALIPER_SPECS[config.caliperColor];

  const textures: TextureBundle = createWheelTextures(config, dims, anisotropy);
  const rotorTex = createRotorTexture(anisotropy);

  const root = new THREE.Group();
  root.position.y = dims.axleY;

  const camberGroup = new THREE.Group();
  camberGroup.rotation.z = THREE.MathUtils.degToRad(config.camberDeg);
  root.add(camberGroup);

  // -------------------------
  // MATERIALS (distinct roughness & metalness contrast between adjacent parts)
  // -------------------------
  const treadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.treadColor,
    bumpMap: textures.treadBump,
    bumpScale: config.tread === 'rally' ? 0.018 : config.tread === 'slick' ? 0.004 : 0.012,
    roughnessMap: textures.treadRoughness,
    roughness: 1.0,
    metalness: 0.04,
  });

  const sidewallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sidewallColor,
    bumpMap: textures.sidewallBump,
    bumpScale: 0.006,
    roughnessMap: textures.sidewallRoughness,
    roughness: 1.0,
    metalness: 0.03,
  });

  const innerRubberMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const rimBarrelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimSpec.lipColor),
    metalness: 0.92,
    roughness: 0.16,
  });

  const innerBarrelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x262b33,
    metalness: 0.72,
    roughness: 0.42,
  });

  const spokeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(rimSpec.color),
    metalness: rimSpec.metalness,
    roughness: rimSpec.roughness,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(caliperSpec.color),
    metalness: 0.42,
    roughness: 0.34,
  });

  const lugMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    metalness: 0.94,
    roughness: 0.2,
  });

  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: rotorTex.map,
    bumpMap: rotorTex.bumpMap,
    bumpScale: 0.008,
    metalness: 0.86,
    roughness: 0.3,
  });

  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(caliperSpec.color),
    metalness: 0.28,
    roughness: 0.28,
    clearcoat: 0.75,
    clearcoatRoughness: 0.18,
  });

  const knuckleMat = new THREE.MeshStandardMaterial({
    color: 0x333a45,
    metalness: 0.74,
    roughness: 0.5,
  });

  const blurDiscMaterial = new THREE.MeshBasicMaterial({
    map: textures.spokeBlur,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // -------------------------
  // 1. TIRE (squash + spin)
  // -------------------------
  const tireSquashGroup = new THREE.Group();
  camberGroup.add(tireSquashGroup);

  const tireSpinGroup = new THREE.Group();
  tireSquashGroup.add(tireSpinGroup);

  // Tread band
  const treadPts = buildTreadProfile(dims, isCar ? 10 : 16).map((p) => new THREE.Vector2(p.r, p.y));
  const treadGeo = new THREE.LatheGeometry(treadPts, radialSegs);
  treadGeo.rotateZ(-Math.PI / 2);
  const treadMesh = new THREE.Mesh(treadGeo, treadMat);
  treadMesh.castShadow = true;
  treadMesh.receiveShadow = true;
  tireSpinGroup.add(treadMesh);

  // Outer sidewall (+X) with planar radial UVs
  const outerSwPts = buildSidewallProfile(dims, 1, profileSegs).map((p) => new THREE.Vector2(p.r, p.y));
  const outerSwGeo = new THREE.LatheGeometry(outerSwPts, radialSegs);
  applyPlanarRadialUVs(outerSwGeo, dims.outerRadius, 1);
  outerSwGeo.rotateZ(-Math.PI / 2);
  const outerSwMesh = new THREE.Mesh(outerSwGeo, sidewallMat);
  outerSwMesh.castShadow = true;
  outerSwMesh.receiveShadow = true;
  tireSpinGroup.add(outerSwMesh);

  // Inner sidewall (-X) with planar radial UVs
  const innerSwPts = buildSidewallProfile(dims, -1, profileSegs).map((p) => new THREE.Vector2(p.r, p.y));
  const innerSwGeo = new THREE.LatheGeometry(innerSwPts, radialSegs);
  applyPlanarRadialUVs(innerSwGeo, dims.outerRadius, -1);
  innerSwGeo.rotateZ(-Math.PI / 2);
  const innerSwMesh = new THREE.Mesh(innerSwGeo, sidewallMat);
  innerSwMesh.castShadow = true;
  innerSwMesh.receiveShadow = true;
  tireSpinGroup.add(innerSwMesh);

  // Inner rubber bead liner sealing the cavity
  const beadW = dims.halfWidth * 1.84;
  const linerGeo = new THREE.CylinderGeometry(
    dims.rimRadius - 0.005,
    dims.rimRadius - 0.005,
    beadW,
    48,
    1,
    true
  );
  linerGeo.rotateZ(Math.PI / 2);
  const linerMesh = new THREE.Mesh(linerGeo, innerRubberMat);
  tireSpinGroup.add(linerMesh);

  // -------------------------
  // 2. RIM BARREL & STEPPED LIP
  // -------------------------
  const rimBarrelGroup = new THREE.Group();
  camberGroup.add(rimBarrelGroup);

  const rimHalfW = dims.halfWidth * 0.94;
  const lipOuterR = dims.rimRadius + 0.008;
  const barrelInnerR = dims.rimRadius * 0.875;

  // Stepped polished outer flange & barrel profile
  const barrelPts = [
    new THREE.Vector2(lipOuterR, -rimHalfW),
    new THREE.Vector2(lipOuterR + 0.004, -rimHalfW + 0.012),
    new THREE.Vector2(dims.rimRadius * 0.955, -rimHalfW + 0.018),
    new THREE.Vector2(barrelInnerR, -rimHalfW + 0.045),
    new THREE.Vector2(barrelInnerR, rimHalfW - 0.048),
    new THREE.Vector2(dims.rimRadius * 0.94, rimHalfW - 0.022),
    new THREE.Vector2(lipOuterR + 0.006, rimHalfW - 0.012),
    new THREE.Vector2(lipOuterR + 0.004, rimHalfW),
    new THREE.Vector2(dims.rimRadius * 0.89, rimHalfW),
    new THREE.Vector2(barrelInnerR - 0.014, rimHalfW - 0.042),
    new THREE.Vector2(barrelInnerR - 0.014, -rimHalfW + 0.042),
    new THREE.Vector2(dims.rimRadius * 0.91, -rimHalfW),
    new THREE.Vector2(lipOuterR, -rimHalfW),
  ];
  const barrelGeo = new THREE.LatheGeometry(barrelPts, radialSegs);
  barrelGeo.rotateZ(-Math.PI / 2);
  const barrelMesh = new THREE.Mesh(barrelGeo, rimBarrelMat);
  barrelMesh.castShadow = true;
  barrelMesh.receiveShadow = true;
  rimBarrelGroup.add(barrelMesh);

  // Subtle dark interior barrel shade ring for depth behind spokes
  const drumGeo = new THREE.CylinderGeometry(
    barrelInnerR - 0.015,
    barrelInnerR - 0.015,
    rimHalfW * 1.4,
    48,
    1,
    true
  );
  drumGeo.rotateZ(Math.PI / 2);
  const drumMesh = new THREE.Mesh(drumGeo, innerBarrelDarkMat);
  rimBarrelGroup.add(drumMesh);

  // -------------------------
  // 3. SPOKES & BLUR DISC
  // -------------------------
  const spokesGroup = new THREE.Group();
  camberGroup.add(spokesGroup);

  const hubX = rimHalfW * 0.28;
  const spokeMeshes = createExtrudedSpokes(config.rimStyle, dims.rimRadius, hubX, spokeMat);
  spokesGroup.add(spokeMeshes);

  // High-speed radial motion blur disc
  const blurGeo = new THREE.CircleGeometry(dims.rimRadius * 0.9, 48);
  const blurDisc = new THREE.Mesh(blurGeo, blurDiscMaterial);
  blurDisc.rotation.y = Math.PI / 2;
  blurDisc.position.x = hubX + 0.042;
  spokesGroup.add(blurDisc);

  // -------------------------
  // 4. CENTER HUB & LUG NUTS
  // -------------------------
  const hubGroup = new THREE.Group();
  camberGroup.add(hubGroup);
  const hubGeo = new THREE.CylinderGeometry(
    dims.rimRadius * 0.24,
    dims.rimRadius * 0.27,
    0.045,
    32
  );
  hubGeo.rotateZ(Math.PI / 2);
  const hubMesh = new THREE.Mesh(hubGeo, spokeMat);
  hubMesh.position.x = hubX;
  hubMesh.castShadow = true;
  hubGroup.add(hubMesh);

  // Center cap colored racing ring
  const capRingGeo = new THREE.TorusGeometry(dims.rimRadius * 0.125, 0.007, 12, 32);
  capRingGeo.rotateY(Math.PI / 2);
  const capRing = new THREE.Mesh(capRingGeo, accentMat);
  capRing.position.x = hubX + 0.024;
  hubGroup.add(capRing);

  // Center cap glossy dark emblem
  const capGeo = new THREE.CylinderGeometry(
    dims.rimRadius * 0.115,
    dims.rimRadius * 0.115,
    0.012,
    24
  );
  capGeo.rotateZ(Math.PI / 2);
  const capMesh = new THREE.Mesh(capGeo, innerBarrelDarkMat);
  capMesh.position.x = hubX + 0.022;
  hubGroup.add(capMesh);

  if (config.rimStyle === 'aero-disc' || config.rimStyle === 'turbo') {
    // Motorsport center-lock hex nut
    const lockGeo = new THREE.CylinderGeometry(
      dims.rimRadius * 0.095,
      dims.rimRadius * 0.105,
      0.032,
      6
    );
    lockGeo.rotateZ(Math.PI / 2);
    const lockNut = new THREE.Mesh(lockGeo, accentMat);
    lockNut.position.x = hubX + 0.034;
    lockNut.castShadow = true;
    hubGroup.add(lockNut);
  } else {
    // 5 beveled lug nuts via InstancedMesh
    const lugCount = 5;
    const lugGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.026, 6);
    lugGeo.rotateZ(Math.PI / 2);
    const lugs = new THREE.InstancedMesh(lugGeo, lugMat, lugCount);
    const dummy = new THREE.Object3D();
    const boltCircleR = dims.rimRadius * 0.18;
    for (let i = 0; i < lugCount; i++) {
      const a = (i / lugCount) * Math.PI * 2;
      dummy.position.set(hubX + 0.026, Math.sin(a) * boltCircleR, Math.cos(a) * boltCircleR);
      dummy.rotation.set(a, 0, 0);
      dummy.updateMatrix();
      lugs.setMatrixAt(i, dummy.matrix);
    }
    lugs.instanceMatrix.needsUpdate = true;
    lugs.computeBoundingSphere();
    hubGroup.add(lugs);
  }

  // -------------------------
  // 5. VALVE STEM
  // -------------------------
  const valveStemGroup = new THREE.Group();
  camberGroup.add(valveStemGroup);
  const valveStemGeo = new THREE.CylinderGeometry(0.0055, 0.007, 0.032, 12);
  const valveMesh = new THREE.Mesh(valveStemGeo, innerBarrelDarkMat);
  valveMesh.position.set(rimHalfW - 0.026, dims.rimRadius * 0.885, 0);
  valveMesh.rotation.z = -0.3;
  valveStemGroup.add(valveMesh);

  const valveCapGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.012, 12);
  const valveCap = new THREE.Mesh(valveCapGeo, accentMat);
  valveCap.position.set(rimHalfW - 0.021, dims.rimRadius * 0.868, 0);
  valveCap.rotation.z = -0.3;
  valveStemGroup.add(valveCap);

  // -------------------------
  // 6. BRAKE ROTOR
  // -------------------------
  const rotorGroup = new THREE.Group();
  camberGroup.add(rotorGroup);
  const rotorX = -0.036;
  const rotorR = Math.min(dims.rimRadius * 0.78, dims.rimRadius - 0.048);

  const rotorGeo = new THREE.CylinderGeometry(rotorR, rotorR, 0.028, 48);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotorMesh = new THREE.Mesh(rotorGeo, rotorMat);
  rotorMesh.position.x = rotorX;
  rotorMesh.castShadow = true;
  rotorMesh.receiveShadow = true;
  rotorGroup.add(rotorMesh);

  // Dark anodized inner brake hat
  const hatGeo = new THREE.CylinderGeometry(rotorR * 0.48, rotorR * 0.48, 0.052, 32);
  hatGeo.rotateZ(Math.PI / 2);
  const hatMesh = new THREE.Mesh(hatGeo, innerBarrelDarkMat);
  hatMesh.position.x = rotorX + 0.01;
  rotorGroup.add(hatMesh);

  // -------------------------
  // 7. BRAKE CALIPER (Stationary)
  // -------------------------
  const caliperGroup = new THREE.Group();
  camberGroup.add(caliperGroup);
  const caliperMesh = createBrakeCaliperMesh(dims, caliperMat, lugMat);
  caliperMesh.position.x = rotorX;
  caliperGroup.add(caliperMesh);

  // -------------------------
  // 8. HUB UPRIGHT / KNUCKLE (Stationary, visible in rear & exploded views)
  // -------------------------
  const knuckleGroup = new THREE.Group();
  camberGroup.add(knuckleGroup);

  const spindleGeo = new THREE.CylinderGeometry(
    rotorR * 0.25,
    rotorR * 0.3,
    0.09,
    24
  );
  spindleGeo.rotateZ(Math.PI / 2);
  const spindle = new THREE.Mesh(spindleGeo, knuckleMat);
  spindle.position.x = rotorX - 0.068;
  spindle.castShadow = true;
  knuckleGroup.add(spindle);

  const armGeo = new THREE.BoxGeometry(0.055, dims.rimRadius * 0.72, 0.085);
  const upperArm = new THREE.Mesh(armGeo, knuckleMat);
  upperArm.position.set(rotorX - 0.095, 0.06, -0.02);
  upperArm.castShadow = true;
  knuckleGroup.add(upperArm);

  // Dispose helper cleans up every allocated geometry, material, and texture
  const dispose = () => {
    textures.dispose();
    rotorTex.dispose();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  };

  return {
    root,
    camberGroup,
    tireSquashGroup,
    tireSpinGroup,
    rimBarrelGroup,
    spokesGroup,
    hubGroup,
    valveStemGroup,
    rotorGroup,
    caliperGroup,
    knuckleGroup,
    blurDiscMaterial,
    dispose,
  };
}
