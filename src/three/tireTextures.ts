import * as THREE from 'three';
import {
  COMPOUND_HEX,
  RIM_FINISH_SPECS,
  type TreadPattern,
  type WheelConfig,
  type WheelDimensions,
} from '../utils/wheelMath';

export interface TextureBundle {
  treadColor: THREE.CanvasTexture;
  treadBump: THREE.CanvasTexture;
  treadRoughness: THREE.CanvasTexture;
  sidewallColor: THREE.CanvasTexture;
  sidewallBump: THREE.CanvasTexture;
  sidewallRoughness: THREE.CanvasTexture;
  spokeBlur: THREE.CanvasTexture;
  dispose: () => void;
}

// Deterministic pseudo-random helper so procedural textures never flicker on sliders
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function configureDataTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function drawTreadGrooves(
  ctx: CanvasRenderingContext2D,
  pattern: TreadPattern,
  w: number,
  h: number,
  grooveColor: string,
  ribColor: string,
  lineScale = 1
) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (pattern === 'slick') {
    // Minimal racing wear indicator dimples & super subtle mold parting line
    ctx.strokeStyle = grooveColor;
    ctx.lineWidth = 2 * lineScale;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    ctx.fillStyle = grooveColor;
    const rows = [0.22, 0.36, 0.64, 0.78];
    for (let i = 0; i < 6; i++) {
      const cx = (i + 0.5) * (w / 6);
      for (const ry of rows) {
        ctx.beginPath();
        ctx.arc(cx, h * ry, 7 * lineScale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  if (pattern === 'semi-slick') {
    // Iconic casual GT motorsport semi-slick: twin main circumferential grooves + sweeping diagonal sipes
    ctx.fillStyle = grooveColor;
    const mainGrooves = [0.33, 0.67];
    for (const gy of mainGrooves) {
      ctx.fillRect(0, h * gy - 12 * lineScale, w, 24 * lineScale);
    }

    ctx.strokeStyle = grooveColor;
    ctx.lineWidth = 17 * lineScale;
    const tiles = 4;
    const tileW = w / tiles;
    for (let i = -1; i <= tiles + 1; i++) {
      const x0 = i * tileW;
      // Outer angled shoulder channels
      ctx.beginPath();
      ctx.moveTo(x0, h * 0.02);
      ctx.quadraticCurveTo(x0 + tileW * 0.25, h * 0.14, x0 + tileW * 0.62, h * 0.26);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x0 + tileW * 0.28, h * 0.98);
      ctx.quadraticCurveTo(x0 + tileW * 0.52, h * 0.86, x0 + tileW * 0.88, h * 0.74);
      ctx.stroke();

      // Inner center rib chevron cuts
      ctx.lineWidth = 10 * lineScale;
      ctx.beginPath();
      ctx.moveTo(x0 + tileW * 0.18, h * 0.37);
      ctx.lineTo(x0 + tileW * 0.44, h * 0.5);
      ctx.lineTo(x0 + tileW * 0.18, h * 0.63);
      ctx.stroke();
      ctx.lineWidth = 17 * lineScale;
    }

    // Crisp outer shoulder notches
    ctx.strokeStyle = ribColor;
    ctx.lineWidth = 3 * lineScale;
    for (const gy of mainGrooves) {
      ctx.beginPath();
      ctx.moveTo(0, h * gy - 13 * lineScale);
      ctx.lineTo(w, h * gy - 13 * lineScale);
      ctx.moveTo(0, h * gy + 13 * lineScale);
      ctx.lineTo(w, h * gy + 13 * lineScale);
      ctx.stroke();
    }
    return;
  }

  if (pattern === 'rain') {
    // High-drama directional wet-racing chevron channels
    ctx.fillStyle = grooveColor;
    ctx.fillRect(0, h * 0.5 - 15 * lineScale, w, 30 * lineScale);
    ctx.fillRect(0, h * 0.22 - 8 * lineScale, w, 16 * lineScale);
    ctx.fillRect(0, h * 0.78 - 8 * lineScale, w, 16 * lineScale);

    ctx.strokeStyle = grooveColor;
    ctx.lineWidth = 18 * lineScale;
    const count = 6;
    const step = w / count;
    for (let i = -2; i <= count + 2; i++) {
      const bx = i * step;
      ctx.beginPath();
      ctx.moveTo(bx + step * 0.9, h * 0.02);
      ctx.quadraticCurveTo(bx + step * 0.38, h * 0.25, bx, h * 0.49);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(bx + step * 0.9, h * 0.98);
      ctx.quadraticCurveTo(bx + step * 0.38, h * 0.75, bx, h * 0.51);
      ctx.stroke();
    }
    return;
  }

  // Rally: chunky alternating gravel/tarmac blocks
  ctx.fillStyle = grooveColor;
  ctx.fillRect(0, 0, w, h);

  const cols = 6;
  const colW = w / cols;
  const rows = [
    { y: 0.03, bh: 0.18, offset: 0 },
    { y: 0.25, bh: 0.2, offset: 0.5 },
    { y: 0.5, bh: 0.2, offset: 0.12 },
    { y: 0.74, bh: 0.22, offset: 0.55 },
  ];

  ctx.fillStyle = ribColor;
  for (const row of rows) {
    for (let i = -1; i <= cols + 1; i++) {
      const bx = (i + row.offset) * colW + 10;
      const bw = colW - 22;
      const by = row.y * h;
      const bh = row.bh * h;
      const r = 12 * lineScale;

      ctx.beginPath();
      ctx.moveTo(bx + r, by);
      ctx.lineTo(bx + bw - r, by);
      ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + r);
      ctx.lineTo(bx + bw - 6, by + bh - r);
      ctx.quadraticCurveTo(bx + bw - 8, by + bh, bx + bw - r - 8, by + bh);
      ctx.lineTo(bx + r, by + bh);
      ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - r);
      ctx.lineTo(bx + 6, by + r);
      ctx.quadraticCurveTo(bx + 8, by, bx + r, by);
      ctx.closePath();
      ctx.fill();
    }
  }
}

export function createWheelTextures(
  config: WheelConfig,
  dims: WheelDimensions,
  anisotropy: number
): TextureBundle {
  const rand = mulberry32(4207 + config.tread.length * 131);

  // -------------------------
  // 1. TREAD (1024 x 512)
  // -------------------------
  const tw = 1024;
  const th = 512;
  const [tColorC, tColorCtx] = makeCanvas(tw, th);
  const [tBumpC, tBumpCtx] = makeCanvas(tw, th);
  const [tRoughC, tRoughCtx] = makeCanvas(tw, th);

  // Base dark motorsport rubber (never pure #000 so ACES tone mapping reads bevels nicely)
  tColorCtx.fillStyle = '#25292f';
  tColorCtx.fillRect(0, 0, tw, th);

  tBumpCtx.fillStyle = '#d4d4d4';
  tBumpCtx.fillRect(0, 0, tw, th);

  tRoughCtx.fillStyle = '#c8c8c8'; // ~0.78 base rubber roughness
  tRoughCtx.fillRect(0, 0, tw, th);

  // Micro-grain rubber texture noise
  for (let i = 0; i < 6500; i++) {
    const x = rand() * tw;
    const y = rand() * th;
    const s = 1 + rand() * 2.4;
    const shade = 28 + Math.floor(rand() * 20);
    tColorCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    tColorCtx.fillRect(x, y, s, s);

    const b = 175 + Math.floor(rand() * 55);
    tBumpCtx.fillStyle = `rgb(${b},${b},${b})`;
    tBumpCtx.fillRect(x, y, s, s);
  }

  // Subtle shoulder ambient darkening
  const shGrad = tColorCtx.createLinearGradient(0, 0, 0, th);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.34)');
  shGrad.addColorStop(0.14, 'rgba(0,0,0,0.0)');
  shGrad.addColorStop(0.86, 'rgba(0,0,0,0.0)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0.34)');
  tColorCtx.fillStyle = shGrad;
  tColorCtx.fillRect(0, 0, tw, th);

  // Draw grooves on color, bump, and roughness simultaneously
  drawTreadGrooves(tColorCtx, config.tread, tw, th, '#0d1014', '#2b3038', 1.0);
  drawTreadGrooves(tBumpCtx, config.tread, tw, th, '#101010', '#ebebeb', 1.0);
  drawTreadGrooves(tRoughCtx, config.tread, tw, th, '#f4f4f4', '#b8b8b8', 1.0);

  // Wear / heat-cycle scrubbing band along contact center
  if (config.wear > 0.01) {
    const wearGrad = tColorCtx.createLinearGradient(0, th * 0.1, 0, th * 0.9);
    wearGrad.addColorStop(0, 'rgba(130, 126, 120, 0)');
    wearGrad.addColorStop(0.3, `rgba(115, 112, 108, ${config.wear * 0.28})`);
    wearGrad.addColorStop(0.5, `rgba(138, 134, 128, ${config.wear * 0.36})`);
    wearGrad.addColorStop(0.7, `rgba(115, 112, 108, ${config.wear * 0.28})`);
    wearGrad.addColorStop(1, 'rgba(130, 126, 120, 0)');
    tColorCtx.fillStyle = wearGrad;
    tColorCtx.fillRect(0, 0, tw, th);

    // Subtle circumferential scrub striations
    tColorCtx.strokeStyle = `rgba(165, 160, 152, ${config.wear * 0.18})`;
    tColorCtx.lineWidth = 2;
    for (let i = 0; i < 38; i++) {
      const y = th * 0.12 + rand() * th * 0.76;
      tColorCtx.beginPath();
      tColorCtx.moveTo(0, y);
      tColorCtx.lineTo(tw, y);
      tColorCtx.stroke();
    }

    // Worn rubber gets slightly smoother (lower roughness) in contact crown
    tRoughCtx.fillStyle = `rgba(92, 92, 92, ${config.wear * 0.55})`;
    tRoughCtx.fillRect(0, th * 0.15, tw, th * 0.7);
  }

  // Dirt / gravel dust collecting primarily inside tread grooves & shoulders
  if (config.dirt > 0.01) {
    for (let i = 0; i < 2400 * config.dirt; i++) {
      const x = rand() * tw;
      const y = rand() * th;
      const edgeBias = Math.abs(y / th - 0.5) * 2;
      const alpha = (0.14 + edgeBias * 0.35) * config.dirt * (0.4 + rand() * 0.6);
      const r = 1.5 + rand() * 8;
      tColorCtx.fillStyle = `rgba(156, 132, 102, ${alpha})`;
      tColorCtx.beginPath();
      tColorCtx.arc(x, y, r, 0, Math.PI * 2);
      tColorCtx.fill();
    }
    tRoughCtx.fillStyle = `rgba(245, 245, 245, ${config.dirt * 0.5})`;
    tRoughCtx.fillRect(0, 0, tw, th);
  }

  // Speed circumferential repeat tuned per tread style so blocks look proportional
  const treadRepeatX = config.tread === 'rally' ? 4 : config.tread === 'rain' ? 5 : 4;
  const treadColor = configureColorTexture(tColorC, anisotropy, treadRepeatX, 1);
  const treadBump = configureDataTexture(tBumpC, anisotropy, treadRepeatX, 1);
  const treadRoughness = configureDataTexture(tRoughC, anisotropy, treadRepeatX, 1);

  // -------------------------
  // 2. SIDEWALL (1024 x 1024)
  // -------------------------
  const sw = 1024;
  const cx = sw * 0.5;
  const cy = sw * 0.5;
  const maxR = sw * 0.49;

  const [sColorC, sColorCtx] = makeCanvas(sw, sw);
  const [sBumpC, sBumpCtx] = makeCanvas(sw, sw);
  const [sRoughC, sRoughCtx] = makeCanvas(sw, sw);

  const beadRatio = Math.min(0.84, Math.max(0.45, dims.rimRadius / dims.outerRadius));
  const shoulderRatio = Math.min(
    0.98,
    (dims.outerRadius - Math.min(0.024, dims.sidewallHeight * 0.22)) / dims.outerRadius
  );
  const midRatio = (beadRatio + shoulderRatio) * 0.5;
  const bandSpan = shoulderRatio - beadRatio;

  // Base sidewall fill
  sColorCtx.fillStyle = '#20242a';
  sColorCtx.fillRect(0, 0, sw, sw);

  sBumpCtx.fillStyle = '#808080';
  sBumpCtx.fillRect(0, 0, sw, sw);

  sRoughCtx.fillStyle = '#c4c4c4';
  sRoughCtx.fillRect(0, 0, sw, sw);

  // Radial sidewall shading for realistic rubber molding depth
  const swGrad = sColorCtx.createRadialGradient(
    cx,
    cy,
    maxR * beadRatio * 0.9,
    cx,
    cy,
    maxR * 1.02
  );
  swGrad.addColorStop(0, '#14171c');
  swGrad.addColorStop(0.28, '#232830');
  swGrad.addColorStop(0.65, '#292e36');
  swGrad.addColorStop(1, '#1a1e24');
  sColorCtx.fillStyle = swGrad;
  sColorCtx.fillRect(0, 0, sw, sw);

  // Concentric molded sidewall ridges
  const ridgeRatios = [
    beadRatio + bandSpan * 0.12,
    beadRatio + bandSpan * 0.16,
    shoulderRatio - bandSpan * 0.12,
    shoulderRatio - bandSpan * 0.08,
  ];
  for (const rr of ridgeRatios) {
    sColorCtx.strokeStyle = 'rgba(255,255,255,0.06)';
    sColorCtx.lineWidth = 3;
    sColorCtx.beginPath();
    sColorCtx.arc(cx, cy, maxR * rr, 0, Math.PI * 2);
    sColorCtx.stroke();

    sBumpCtx.strokeStyle = '#cfcfcf';
    sBumpCtx.lineWidth = 5;
    sBumpCtx.beginPath();
    sBumpCtx.arc(cx, cy, maxR * rr, 0, Math.PI * 2);
    sBumpCtx.stroke();
  }

  // Stylized motorsport compound color stripe ring
  const compoundHex = COMPOUND_HEX[config.compound];
  if (compoundHex) {
    const ringRadius = maxR * (beadRatio + bandSpan * 0.3);
    const ringThickness = Math.max(8, Math.min(20, maxR * bandSpan * 0.1));

    // Slightly broken motorsport graphic stripe (two sweeping arcs + small gap)
    const drawCompoundArcs = (
      ctx: CanvasRenderingContext2D,
      stroke: string,
      width: number
    ) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, 0.16, Math.PI - 0.16);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, Math.PI + 0.16, Math.PI * 2 - 0.16);
      ctx.stroke();
    };

    drawCompoundArcs(sColorCtx, compoundHex, ringThickness);
    drawCompoundArcs(sBumpCtx, '#b5b5b5', ringThickness);
    drawCompoundArcs(sRoughCtx, '#989898', ringThickness);
  }

  // Curved crisp sidewall lettering (brand + spec size)
  const textRadius = maxR * (midRatio + bandSpan * 0.14);
  const fontSize = Math.max(18, Math.min(34, Math.round(maxR * bandSpan * 0.24)));

  const drawCurvedText = (
    ctx: CanvasRenderingContext2D,
    text: string,
    radius: number,
    startAngle: number,
    fill: string,
    letterSpacing: number
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = fill;
    ctx.font = `700 ${fontSize}px "JetBrains Mono", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const chars = text.split('');
    const totalAngle = (chars.length - 1) * letterSpacing;
    let angle = startAngle - totalAngle / 2;
    for (const ch of chars) {
      ctx.save();
      ctx.rotate(angle);
      ctx.fillText(ch, 0, -radius);
      ctx.restore();
      angle += letterSpacing;
    }
    ctx.restore();
  };

  const spacing = (fontSize * 0.72) / textRadius;
  const labelMain = 'APEX  GT';
  const labelSpec = dims.specLabel;

  // Color pass: bright crisp sidewall print
  drawCurvedText(sColorCtx, labelMain, textRadius, 0, 'rgba(241, 245, 249, 0.9)', spacing * 1.15);
  drawCurvedText(
    sColorCtx,
    labelSpec,
    textRadius,
    Math.PI,
    'rgba(226, 232, 240, 0.72)',
    spacing * 1.0
  );
  // Subtle bump pass so text feels molded into rubber
  drawCurvedText(sBumpCtx, labelMain, textRadius, 0, '#efefef', spacing * 1.15);
  drawCurvedText(sBumpCtx, labelSpec, textRadius, Math.PI, '#dcdcdc', spacing * 1.0);

  // Small directional arrows on the gaps
  const arrowR = textRadius;
  for (const ang of [Math.PI * 0.5, Math.PI * 1.5]) {
    sColorCtx.save();
    sColorCtx.translate(cx, cy);
    sColorCtx.rotate(ang);
    sColorCtx.fillStyle = compoundHex || 'rgba(226,232,240,0.6)';
    sColorCtx.beginPath();
    sColorCtx.moveTo(-fontSize * 0.3, -arrowR - fontSize * 0.25);
    sColorCtx.lineTo(fontSize * 0.45, -arrowR);
    sColorCtx.lineTo(-fontSize * 0.3, -arrowR + fontSize * 0.25);
    sColorCtx.closePath();
    sColorCtx.fill();
    sColorCtx.restore();
  }

  // Rubber grain noise on sidewall
  for (let i = 0; i < 4000; i++) {
    const a = rand() * Math.PI * 2;
    const rr = maxR * (beadRatio + rand() * (1 - beadRatio));
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    const v = 22 + Math.floor(rand() * 20);
    sColorCtx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.35)`;
    sColorCtx.fillRect(x, y, 2, 2);
  }

  // Dirt & dust splatter around outer sidewall & rim bead
  if (config.dirt > 0.01) {
    for (let i = 0; i < 1800 * config.dirt; i++) {
      const a = rand() * Math.PI * 2;
      const rr = maxR * (beadRatio + rand() * (1 - beadRatio) * 1.02);
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      const rad = 2 + rand() * 14;
      sColorCtx.fillStyle = `rgba(154, 130, 99, ${config.dirt * (0.06 + rand() * 0.16)})`;
      sColorCtx.beginPath();
      sColorCtx.arc(x, y, rad, 0, Math.PI * 2);
      sColorCtx.fill();
    }
    sRoughCtx.fillStyle = `rgba(244, 244, 244, ${config.dirt * 0.45})`;
    sRoughCtx.fillRect(0, 0, sw, sw);
  }

  // Curb scuff marks gently fading with wear
  if (config.wear > 0.15) {
    sColorCtx.strokeStyle = `rgba(160, 155, 148, ${(config.wear - 0.15) * 0.25})`;
    sColorCtx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a = rand() * Math.PI * 2;
      const len = 0.18 + rand() * 0.35;
      sColorCtx.beginPath();
      sColorCtx.arc(cx, cy, maxR * (shoulderRatio - 0.015), a, a + len);
      sColorCtx.stroke();
    }
  }

  const sidewallColor = configureColorTexture(sColorC, anisotropy, 1, 1);
  sidewallColor.wrapS = THREE.ClampToEdgeWrapping;
  sidewallColor.wrapT = THREE.ClampToEdgeWrapping;
  const sidewallBump = configureDataTexture(sBumpC, anisotropy, 1, 1);
  sidewallBump.wrapS = THREE.ClampToEdgeWrapping;
  sidewallBump.wrapT = THREE.ClampToEdgeWrapping;
  const sidewallRoughness = configureDataTexture(sRoughC, anisotropy, 1, 1);
  sidewallRoughness.wrapS = THREE.ClampToEdgeWrapping;
  sidewallRoughness.wrapT = THREE.ClampToEdgeWrapping;

  // -------------------------
  // 3. SPOKE MOTION BLUR DISC
  // -------------------------
  const [bC, bCtx] = makeCanvas(512, 512);
  const bc = 256;
  const rimSpec = RIM_FINISH_SPECS[config.rimFinish];
  const baseCol = new THREE.Color(rimSpec.color);
  const rgb = `${Math.round(baseCol.r * 255)}, ${Math.round(baseCol.g * 255)}, ${Math.round(baseCol.b * 255)}`;

  bCtx.clearRect(0, 0, 512, 512);
  const grad = bCtx.createRadialGradient(bc, bc, 38, bc, bc, 240);
  grad.addColorStop(0, `rgba(${rgb}, 0.0)`);
  grad.addColorStop(0.25, `rgba(${rgb}, 0.52)`);
  grad.addColorStop(0.78, `rgba(${rgb}, 0.42)`);
  grad.addColorStop(0.95, `rgba(255, 255, 255, 0.25)`);
  grad.addColorStop(1, `rgba(${rgb}, 0.0)`);
  bCtx.fillStyle = grad;
  bCtx.beginPath();
  bCtx.arc(bc, bc, 240, 0, Math.PI * 2);
  bCtx.fill();

  // Concentric bright reflection arcs simulating spinning alloy spokes
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    bCtx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : `rgba(${rgb}, 0.36)`;
    bCtx.lineWidth = 6 + (i % 3) * 4;
    bCtx.beginPath();
    bCtx.arc(bc, bc, 100 + (i % 5) * 28, a, a + 0.55);
    bCtx.stroke();
  }

  const spokeBlur = new THREE.CanvasTexture(bC);
  spokeBlur.colorSpace = THREE.SRGBColorSpace;
  spokeBlur.anisotropy = anisotropy;
  spokeBlur.needsUpdate = true;

  return {
    treadColor,
    treadBump,
    treadRoughness,
    sidewallColor,
    sidewallBump,
    sidewallRoughness,
    spokeBlur,
    dispose: () => {
      treadColor.dispose();
      treadBump.dispose();
      treadRoughness.dispose();
      sidewallColor.dispose();
      sidewallBump.dispose();
      sidewallRoughness.dispose();
      spokeBlur.dispose();
    },
  };
}

export function createRotorTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 512;
  const c = size * 0.5;
  const [colC, colCtx] = makeCanvas(size, size);
  const [bmpC, bmpCtx] = makeCanvas(size, size);

  colCtx.fillStyle = '#aeb6c0';
  colCtx.fillRect(0, 0, size, size);
  bmpCtx.fillStyle = '#909090';
  bmpCtx.fillRect(0, 0, size, size);

  // Brushed concentric lathe turnings
  for (let r = 80; r < 248; r += 2) {
    const l = 152 + ((r * 17) % 36);
    colCtx.strokeStyle = `rgb(${l},${l + 2},${l + 5})`;
    colCtx.lineWidth = 1.6;
    colCtx.beginPath();
    colCtx.arc(c, c, r, 0, Math.PI * 2);
    colCtx.stroke();

    const b = 120 + ((r * 13) % 40);
    bmpCtx.strokeStyle = `rgb(${b},${b},${b})`;
    bmpCtx.lineWidth = 1.2;
    bmpCtx.beginPath();
    bmpCtx.arc(c, c, r, 0, Math.PI * 2);
    bmpCtx.stroke();
  }

  // Dark anodized inner hat band
  colCtx.fillStyle = '#2d333c';
  colCtx.beginPath();
  colCtx.arc(c, c, 122, 0, Math.PI * 2);
  colCtx.fill();

  // Cross-drilled motorsport cooling holes & diagonal slots
  const groups = 8;
  for (let g = 0; g < groups; g++) {
    const baseAngle = (g / groups) * Math.PI * 2;
    for (let h = 0; h < 3; h++) {
      const ang = baseAngle + h * 0.095;
      const rad = 148 + h * 34;
      const x = c + Math.cos(ang) * rad;
      const y = c + Math.sin(ang) * rad;

      colCtx.fillStyle = '#1b1f25';
      colCtx.beginPath();
      colCtx.arc(x, y, 7.5, 0, Math.PI * 2);
      colCtx.fill();

      bmpCtx.fillStyle = '#101010';
      bmpCtx.beginPath();
      bmpCtx.arc(x, y, 8, 0, Math.PI * 2);
      bmpCtx.fill();
    }

    // Slotted channel between hole lines
    const sa = baseAngle + Math.PI / groups;
    colCtx.save();
    colCtx.translate(c, c);
    colCtx.rotate(sa);
    colCtx.strokeStyle = '#333b46';
    colCtx.lineWidth = 6;
    colCtx.lineCap = 'round';
    colCtx.beginPath();
    colCtx.moveTo(138, 0);
    colCtx.lineTo(232, 34);
    colCtx.stroke();
    colCtx.restore();

    bmpCtx.save();
    bmpCtx.translate(c, c);
    bmpCtx.rotate(sa);
    bmpCtx.strokeStyle = '#151515';
    bmpCtx.lineWidth = 6;
    bmpCtx.lineCap = 'round';
    bmpCtx.beginPath();
    bmpCtx.moveTo(138, 0);
    bmpCtx.lineTo(232, 34);
    bmpCtx.stroke();
    bmpCtx.restore();
  }

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  const bumpMap = new THREE.CanvasTexture(bmpC);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = anisotropy;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

export function createStudioFloorTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
} {
  // Architectural bright turntable floor with radial alignment marks
  const size = 1024;
  const c = size * 0.5;
  const [floorC, ctx] = makeCanvas(size, size);

  const bg = ctx.createRadialGradient(c, c, 40, c, c, c);
  bg.addColorStop(0, '#eef1f5');
  bg.addColorStop(0.55, '#e3e8ee');
  bg.addColorStop(1, '#d3dae3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric turntable rings
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.24)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, 340, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(30, 41, 59, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c, c, 430, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp precision tick marks around outer turntable ring
  for (let i = 0; i < 72; i++) {
    const ang = (i / 72) * Math.PI * 2;
    const major = i % 9 === 0;
    const r0 = major ? 314 : 326;
    const r1 = 340;
    ctx.strokeStyle = major ? 'rgba(234, 88, 12, 0.72)' : 'rgba(30, 41, 59, 0.24)';
    ctx.lineWidth = major ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(ang) * r0, c + Math.sin(ang) * r0);
    ctx.lineTo(c + Math.cos(ang) * r1, c + Math.sin(ang) * r1);
    ctx.stroke();
  }

  // Subtle center crosshair axes
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 10]);
  ctx.beginPath();
  ctx.moveTo(c - 300, c);
  ctx.lineTo(c + 300, c);
  ctx.moveTo(c, c - 300);
  ctx.lineTo(c, c + 300);
  ctx.stroke();
  ctx.setLineDash([]);

  // Soft contact shadow disc directly beneath the tire footprint
  const [shC, shCtx] = makeCanvas(256, 256);
  const shGrad = shCtx.createRadialGradient(128, 128, 10, 128, 128, 124);
  shGrad.addColorStop(0, 'rgba(15, 23, 42, 0.78)');
  shGrad.addColorStop(0.4, 'rgba(15, 23, 42, 0.42)');
  shGrad.addColorStop(0.75, 'rgba(15, 23, 42, 0.12)');
  shGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 256, 256);

  const map = new THREE.CanvasTexture(floorC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const contactShadow = new THREE.CanvasTexture(shC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return {
    map,
    contactShadow,
    dispose: () => {
      map.dispose();
      contactShadow.dispose();
    },
  };
}
