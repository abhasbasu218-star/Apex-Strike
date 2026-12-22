import * as THREE from 'three';

export interface ProceduralTextureSet {
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  outerGroundMap: THREE.CanvasTexture;
  containerBump: THREE.CanvasTexture;
  containerMaps: {
    olive: THREE.CanvasTexture;
    rust: THREE.CanvasTexture;
    navy: THREE.CanvasTexture;
    amber: THREE.CanvasTexture;
  };
  crateMap: THREE.CanvasTexture;
  crateBump: THREE.CanvasTexture;
  barrierMap: THREE.CanvasTexture;
  deckMap: THREE.CanvasTexture;
  hazardMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  skyMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function pseudoRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildConcreteTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rand = pseudoRandom(101);

  ctx.fillStyle = '#737673';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle aggregate speckles
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3.5;
    const v = 95 + Math.floor(rand() * 52);
    ctx.fillStyle = `rgba(${v}, ${v + 1}, ${v - 2}, ${0.14 + rand() * 0.16})`;
    ctx.fillRect(x, y, r, r);

    const bv = 90 + Math.floor(rand() * 75);
    bctx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.25)`;
    bctx.fillRect(x, y, r, r);
  }

  // Expansion joint grid
  ctx.strokeStyle = 'rgba(42, 45, 42, 0.55)';
  ctx.lineWidth = 3;
  bctx.strokeStyle = '#303030';
  bctx.lineWidth = 4;
  for (let step = 0; step <= size; step += 128) {
    ctx.beginPath();
    ctx.moveTo(step, 0);
    ctx.lineTo(step, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, step);
    ctx.lineTo(size, step);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(step, 0);
    bctx.lineTo(step, size);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, step);
    bctx.lineTo(size, step);
    bctx.stroke();
  }

  // Warm dust streaks
  for (let i = 0; i < 16; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const gr = ctx.createRadialGradient(gx, gy, 4, gx, gy, 36 + rand() * 64);
    gr.addColorStop(0, 'rgba(155, 140, 114, 0.18)');
    gr.addColorStop(1, 'rgba(155, 140, 114, 0)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, size, size);
  }

  return {
    map: configureTexture(c, true, anisotropy, 9, 9),
    bump: configureTexture(bc, false, anisotropy, 9, 9),
  };
}

function buildOuterGround(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const rand = pseudoRandom(202);
  ctx.fillStyle = '#9c8a6e';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 2 + rand() * 7;
    const h = 2 + rand() * 4;
    const shade = 128 + Math.floor(rand() * 48);
    ctx.fillStyle = `rgba(${shade + 12}, ${shade - 4}, ${shade - 26}, 0.2)`;
    ctx.fillRect(x, y, w, h);
  }
  return configureTexture(c, true, anisotropy, 22, 22);
}

function buildContainerBump(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, w, h);
  const ribs = 24;
  const ribW = w / ribs;
  for (let i = 0; i < ribs; i++) {
    const g = ctx.createLinearGradient(i * ribW, 0, (i + 1) * ribW, 0);
    g.addColorStop(0, '#383838');
    g.addColorStop(0.2, '#d8d8d8');
    g.addColorStop(0.55, '#dcdcdc');
    g.addColorStop(0.82, '#343434');
    g.addColorStop(1, '#585858');
    ctx.fillStyle = g;
    ctx.fillRect(i * ribW, 18, ribW, h - 36);
  }
  ctx.fillStyle = '#f0f0f0';
  ctx.fillRect(0, 0, w, 16);
  ctx.fillRect(0, h - 16, w, 16);
  ctx.fillRect(0, 0, 14, h);
  ctx.fillRect(w - 14, 0, 14, h);
  return configureTexture(c, false, anisotropy, 1, 1);
}

function buildContainerMap(
  baseHex: string,
  darkHex: string,
  stripeHex: string,
  label: string,
  seed: number,
  anisotropy: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const rand = pseudoRandom(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  // Corrugation ambient shading
  const ribs = 24;
  const ribW = w / ribs;
  for (let i = 0; i < ribs; i++) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(i * ribW, 16, 4, h - 32);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(i * ribW + 5, 16, ribW * 0.45, h - 32);
  }

  // Top & bottom frame rails
  ctx.fillStyle = darkHex;
  ctx.fillRect(0, 0, w, 16);
  ctx.fillRect(0, h - 16, w, 16);
  ctx.fillRect(0, 0, 12, h);
  ctx.fillRect(w - 12, 0, 12, h);

  // Subtle accent stripe
  ctx.fillStyle = stripeHex;
  ctx.fillRect(18, h - 48, w - 36, 9);

  // Weathering / dust on bottom
  const dust = ctx.createLinearGradient(0, h * 0.55, 0, h);
  dust.addColorStop(0, 'rgba(92,76,56,0)');
  dust.addColorStop(1, 'rgba(72,58,40,0.38)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, h * 0.55, w, h * 0.45);

  // Scratches
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(25,18,14,0.12)';
    ctx.fillRect(rand() * w, rand() * h, 6 + rand() * 24, 2);
  }

  // Stencil code
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(label, 34, 62);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('TARE 2240 KG  ·  MAX 30480 KG', 34, 86);

  return configureTexture(c, true, anisotropy, 1, 1);
}

function buildCrateTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const s = 256;
  const [c, ctx] = makeCanvas(s, s);
  const [bc, bctx] = makeCanvas(s, s);
  const rand = pseudoRandom(404);

  ctx.fillStyle = '#9c784c';
  ctx.fillRect(0, 0, s, s);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, s, s);

  // Wooden planks
  for (let y = 0; y < s; y += 32) {
    const tone = (rand() - 0.5) * 18;
    ctx.fillStyle = `rgb(${156 + tone}, ${120 + tone * 0.8}, ${76 + tone * 0.5})`;
    ctx.fillRect(0, y, s, 30);
    ctx.fillStyle = '#4a351e';
    ctx.fillRect(0, y + 30, s, 2);
    bctx.fillStyle = '#303030';
    bctx.fillRect(0, y + 30, s, 2);
  }

  // Diagonal bracing frame
  ctx.strokeStyle = '#735634';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, s - 22, s - 22);
  ctx.beginPath();
  ctx.moveTo(16, 16);
  ctx.lineTo(s - 16, s - 16);
  ctx.stroke();

  bctx.strokeStyle = '#cfcfcf';
  bctx.lineWidth = 22;
  bctx.strokeRect(11, 11, s - 22, s - 22);
  bctx.beginPath();
  bctx.moveTo(16, 16);
  bctx.lineTo(s - 16, s - 16);
  bctx.stroke();

  // Steel corner brackets
  ctx.fillStyle = '#3b424c';
  const b = 18;
  ctx.fillRect(0, 0, b, b);
  ctx.fillRect(s - b, 0, b, b);
  ctx.fillRect(0, s - b, b, b);
  ctx.fillRect(s - b, s - b, b, b);

  // Small stencil
  ctx.fillStyle = 'rgba(28, 22, 16, 0.55)';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('SUP-04', 86, 134);

  return {
    map: configureTexture(c, true, anisotropy, 1, 1),
    bump: configureTexture(bc, false, anisotropy, 1, 1),
  };
}

function buildBarrierMap(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  const rand = pseudoRandom(505);
  ctx.fillStyle = '#8b8e8a';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 1600; i++) {
    const v = 115 + Math.floor(rand() * 45);
    ctx.fillStyle = `rgba(${v},${v},${v - 2},0.22)`;
    ctx.fillRect(rand() * 256, rand() * 128, 2 + rand() * 3, 2 + rand() * 3);
  }
  // Yellow/black top hazard strip
  for (let x = -32; x < 288; x += 28) {
    ctx.fillStyle = '#d49a24';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 14, 0);
    ctx.lineTo(x + 4, 22);
    ctx.lineTo(x - 10, 22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#1e2228';
    ctx.beginPath();
    ctx.moveTo(x + 14, 0);
    ctx.lineTo(x + 28, 0);
    ctx.lineTo(x + 18, 22);
    ctx.lineTo(x + 4, 22);
    ctx.closePath();
    ctx.fill();
  }
  return configureTexture(c, true, anisotropy, 2, 1);
}

function buildDeckMap(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#3a4049';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x + 3, y + 3);
      ctx.lineTo(x + 10, y + 10);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(18, 22, 28, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);
  return configureTexture(c, true, anisotropy, 4, 4);
}

function buildHazardMap(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#1e232b';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#e5a11a';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 24, 64);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x + 24, 0);
    ctx.closePath();
    ctx.fill();
  }
  return configureTexture(c, true, anisotropy, 4, 1);
}

function buildContactShadow(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  g.addColorStop(0.6, 'rgba(0, 0, 0, 0.22)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildSkyMap(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#2c537e');
  g.addColorStop(0.32, '#5a8ab5');
  g.addColorStop(0.56, '#b8cad4');
  g.addColorStop(0.68, '#e3ccb0');
  g.addColorStop(1, '#c8a982');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Soft warm sun glow near horizon
  const sg = ctx.createRadialGradient(340, 225, 8, 340, 225, 130);
  sg.addColorStop(0, 'rgba(255, 246, 214, 0.9)');
  sg.addColorStop(0.25, 'rgba(255, 215, 150, 0.4)');
  sg.addColorStop(1, 'rgba(255, 200, 130, 0)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(anisotropy: number): ProceduralTextureSet {
  const concrete = buildConcreteTextures(anisotropy);
  const outerGroundMap = buildOuterGround(anisotropy);
  const containerBump = buildContainerBump(anisotropy);
  const crate = buildCrateTextures(anisotropy);
  const barrierMap = buildBarrierMap(anisotropy);
  const deckMap = buildDeckMap(anisotropy);
  const hazardMap = buildHazardMap(anisotropy);
  const contactShadowMap = buildContactShadow();
  const skyMap = buildSkyMap();

  const containerMaps = {
    olive: buildContainerMap('#4d5d44', '#2e3828', '#d9a441', 'APEX-01', 11, anisotropy),
    rust: buildContainerMap('#7d392e', '#461e18', '#e5b869', 'BRV-07', 22, anisotropy),
    navy: buildContainerMap('#2e4c6b', '#1b2d40', '#22d3ee', 'ALP-03', 33, anisotropy),
    amber: buildContainerMap('#a66e26', '#5e3d13', '#f8fafc', 'YD-12', 44, anisotropy),
  };

  const all: THREE.Texture[] = [
    concrete.map,
    concrete.bump,
    outerGroundMap,
    containerBump,
    containerMaps.olive,
    containerMaps.rust,
    containerMaps.navy,
    containerMaps.amber,
    crate.map,
    crate.bump,
    barrierMap,
    deckMap,
    hazardMap,
    contactShadowMap,
    skyMap,
  ];

  return {
    concreteMap: concrete.map,
    concreteBump: concrete.bump,
    outerGroundMap,
    containerBump,
    containerMaps,
    crateMap: crate.map,
    crateBump: crate.bump,
    barrierMap,
    deckMap,
    hazardMap,
    contactShadowMap,
    skyMap,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
