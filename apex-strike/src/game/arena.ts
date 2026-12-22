import * as THREE from 'three';
import type { BoxCollider, RampCollider, SpawnPoint } from './types';
import type { ProceduralTextureSet } from './textures';

export interface BuiltArena {
  group: THREE.Group;
  boxColliders: BoxCollider[];
  ramps: RampCollider[];
  coverMeshes: THREE.Object3D[];
  halfSize: number;
  alphaSpawns: SpawnPoint[];
  bravoSpawns: SpawnPoint[];
  ffaSpawns: SpawnPoint[];
  dispose: () => void;
}

export const ARENA_HALF_SIZE = 32;

export const ALPHA_SPAWNS: SpawnPoint[] = [
  { x: -24, y: 0, z: -8, yaw: -Math.PI / 2 },
  { x: -24, y: 0, z: 8, yaw: -Math.PI / 2 },
  { x: -20, y: 0, z: -18, yaw: -Math.PI * 0.65 },
  { x: -20, y: 0, z: 18, yaw: -Math.PI * 0.35 },
];

export const BRAVO_SPAWNS: SpawnPoint[] = [
  { x: 24, y: 0, z: 8, yaw: Math.PI / 2 },
  { x: 24, y: 0, z: -8, yaw: Math.PI / 2 },
  { x: 20, y: 0, z: 18, yaw: Math.PI * 0.35 },
  { x: 20, y: 0, z: -18, yaw: Math.PI * 0.65 },
];

export const FFA_SPAWNS: SpawnPoint[] = [
  { x: -23, y: 0, z: -22, yaw: -Math.PI * 0.75 },
  { x: 23, y: 0, z: 22, yaw: Math.PI * 0.25 },
  { x: 23, y: 0, z: -22, yaw: Math.PI * 0.75 },
  { x: -23, y: 0, z: 22, yaw: -Math.PI * 0.25 },
  { x: 0, y: 0, z: -24, yaw: Math.PI },
  { x: 0, y: 0, z: 24, yaw: 0 },
];

export function getGroundHeightAt(
  x: number,
  z: number,
  currentFeetY: number,
  ramps: RampCollider[],
  boxes: BoxCollider[]
): number {
  let height = 0;

  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    if (x >= r.minX - 0.15 && x <= r.maxX + 0.15 && z >= r.minZ - 0.15 && z <= r.maxZ + 0.15) {
      let t = 0;
      if (r.axis === 'x') {
        t = (x - r.minX) / (r.maxX - r.minX);
      } else {
        t = (z - r.minZ) / (r.maxZ - r.minZ);
      }
      if (r.direction === -1) t = 1 - t;
      t = THREE.MathUtils.clamp(t, 0, 1);
      const ry = r.yStart + (r.yEnd - r.yStart) * t;
      if (ry <= currentFeetY + 0.85 && ry > height) {
        height = ry;
      }
    }
  }

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (x >= b.minX - 0.1 && x <= b.maxX + 0.1 && z >= b.minZ - 0.1 && z <= b.maxZ + 0.1) {
      if (b.maxY <= currentFeetY + 0.55 && b.maxY > height) {
        height = b.maxY;
      }
    }
  }

  return height;
}

export function buildTacticalArena(textures: ProceduralTextureSet): BuiltArena {
  const group = new THREE.Group();
  const boxColliders: BoxCollider[] = [];
  const ramps: RampCollider[] = [];
  const coverMeshes: THREE.Object3D[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Materials
  const concreteFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.concreteMap,
      bumpMap: textures.concreteBump,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.04,
    })
  );

  const outerGroundMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.outerGroundMap,
      roughness: 0.96,
      metalness: 0.0,
    })
  );

  const steelDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a313a,
      roughness: 0.42,
      metalness: 0.78,
    })
  );

  const steelGalvMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7b8590,
      roughness: 0.36,
      metalness: 0.82,
    })
  );

  const deckMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.deckMap,
      roughness: 0.48,
      metalness: 0.72,
    })
  );

  const hazardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.hazardMap,
      roughness: 0.6,
      metalness: 0.25,
    })
  );

  const crateMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.crateMap,
      bumpMap: textures.crateBump,
      bumpScale: 0.05,
      roughness: 0.84,
      metalness: 0.06,
    })
  );

  const barrierMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.barrierMap,
      roughness: 0.86,
      metalness: 0.05,
    })
  );

  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x62676b,
      roughness: 0.9,
      metalness: 0.05,
    })
  );

  const drumRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9e3428,
      roughness: 0.44,
      metalness: 0.52,
    })
  );

  const drumBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a5778,
      roughness: 0.44,
      metalness: 0.52,
    })
  );

  const containerMaterials = {
    olive: trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.containerMaps.olive,
        bumpMap: textures.containerBump,
        bumpScale: 0.08,
        roughness: 0.58,
        metalness: 0.45,
      })
    ),
    rust: trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.containerMaps.rust,
        bumpMap: textures.containerBump,
        bumpScale: 0.08,
        roughness: 0.64,
        metalness: 0.38,
      })
    ),
    navy: trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.containerMaps.navy,
        bumpMap: textures.containerBump,
        bumpScale: 0.08,
        roughness: 0.54,
        metalness: 0.48,
      })
    ),
    amber: trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.containerMaps.amber,
        bumpMap: textures.containerBump,
        bumpScale: 0.08,
        roughness: 0.58,
        metalness: 0.42,
      })
    ),
  };

  // --- GROUND & OUTDOOR HORIZON ---
  const outerGround = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(340, 340)),
    outerGroundMat
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.05;
  outerGround.receiveShadow = true;
  group.add(outerGround);

  const arenaFloor = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(ARENA_HALF_SIZE * 2, ARENA_HALF_SIZE * 2)),
    concreteFloorMat
  );
  arenaFloor.rotation.x = -Math.PI / 2;
  arenaFloor.position.y = 0;
  arenaFloor.receiveShadow = true;
  group.add(arenaFloor);
  coverMeshes.push(arenaFloor);

  // Subtle team base lane stripes (offset +0.02 Y to avoid Z-fighting)
  const stripeGeo = trackGeo(new THREE.PlaneGeometry(2.4, 24));
  const alphaStripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1ea3bd,
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const bravoStripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc94257,
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const alphaStripe = new THREE.Mesh(stripeGeo, alphaStripMat);
  alphaStripe.rotation.x = -Math.PI / 2;
  alphaStripe.position.set(-22, 0.02, 0);
  alphaStripe.receiveShadow = true;
  group.add(alphaStripe);

  const bravoStripe = new THREE.Mesh(stripeGeo, bravoStripMat);
  bravoStripe.rotation.x = -Math.PI / 2;
  bravoStripe.position.set(22, 0.02, 0);
  bravoStripe.receiveShadow = true;
  group.add(bravoStripe);

  // Helpers
  const addBoxCollider = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number
  ) => {
    boxColliders.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minY: cy - h / 2,
      maxY: cy + h / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
    });
  };

  // Composite Shipping Container (body + 4 corner steel posts + locking bars + roof ribs)
  const addContainer = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    variant: keyof typeof containerMaterials
  ) => {
    const g = new THREE.Group();
    g.position.set(x, y + h / 2, z);

    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w, h, d)),
      containerMaterials[variant]
    );
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    coverMeshes.push(body);

    // Corner vertical steel posts
    const postGeo = trackGeo(new THREE.BoxGeometry(0.24, h + 0.08, 0.24));
    const sx = w / 2 - 0.08;
    const sz = d / 2 - 0.08;
    [
      [-sx, -sz],
      [sx, -sz],
      [-sx, sz],
      [sx, sz],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(postGeo, steelDarkMat);
      post.position.set(px, 0, pz);
      post.castShadow = true;
      g.add(post);
    });

    // Top steel perimeter rail
    const roofTrim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w + 0.06, 0.14, d + 0.06)),
      steelDarkMat
    );
    roofTrim.position.y = h / 2 - 0.04;
    g.add(roofTrim);

    // End locking bars on the shorter face
    const longAlongX = w >= d;
    const barGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.04, h - 0.4, 6));
    if (longAlongX) {
      [-d * 0.18, d * 0.18].forEach((offset) => {
        const bar = new THREE.Mesh(barGeo, steelGalvMat);
        bar.position.set(w / 2 + 0.05, 0, offset);
        g.add(bar);
        const bar2 = new THREE.Mesh(barGeo, steelGalvMat);
        bar2.position.set(-w / 2 - 0.05, 0, offset);
        g.add(bar2);
      });
    } else {
      [-w * 0.18, w * 0.18].forEach((offset) => {
        const bar = new THREE.Mesh(barGeo, steelGalvMat);
        bar.position.set(offset, 0, d / 2 + 0.05);
        g.add(bar);
        const bar2 = new THREE.Mesh(barGeo, steelGalvMat);
        bar2.position.set(offset, 0, -d / 2 - 0.05);
        g.add(bar2);
      });
    }

    group.add(g);
    addBoxCollider(x, y + h / 2, z, w, h, d);
  };

  // Wooden Supply Crate
  const addCrate = (x: number, y: number, z: number, size: number, rotY = 0) => {
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(size, size, size)),
      crateMat
    );
    mesh.position.set(x, y + size / 2, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    coverMeshes.push(mesh);
    addBoxCollider(x, y + size / 2, z, size, size, size);
  };

  // Concrete Tactical Barrier
  const addBarrier = (x: number, z: number, w: number, h: number, d: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const base = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w, h * 0.35, d)),
      barrierMat
    );
    base.position.y = h * 0.175;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);
    coverMeshes.push(base);

    const upper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w - 0.08, h * 0.65, d * 0.72)),
      barrierMat
    );
    upper.position.y = h * 0.35 + h * 0.325;
    upper.castShadow = true;
    upper.receiveShadow = true;
    g.add(upper);
    coverMeshes.push(upper);

    group.add(g);
    addBoxCollider(x, h / 2, z, w, h, d);
  };

  // Steel Oil Drum Cluster
  const addDrum = (x: number, z: number, red = true) => {
    const mat = red ? drumRedMat : drumBlueMat;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const body = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 12)),
      mat
    );
    body.position.y = 0.575;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    coverMeshes.push(body);

    const ringGeo = trackGeo(new THREE.TorusGeometry(0.425, 0.028, 6, 12));
    [0.24, 0.58, 0.92].forEach((ry) => {
      const r = new THREE.Mesh(ringGeo, steelDarkMat);
      r.rotation.x = Math.PI / 2;
      r.position.y = ry;
      g.add(r);
    });

    group.add(g);
    addBoxCollider(x, 0.575, z, 0.84, 1.15, 0.84);
  };

  // --- ARENA PERIMETER WALLS & CHAIN-LINK FENCE TOPPING ---
  const p = ARENA_HALF_SIZE;
  const wallThick = 1.6;
  const wallH = 3.2;
  const wallConfigs = [
    { x: 0, z: -p - wallThick / 2, w: p * 2 + wallThick * 2, d: wallThick },
    { x: 0, z: p + wallThick / 2, w: p * 2 + wallThick * 2, d: wallThick },
    { x: -p - wallThick / 2, z: 0, w: wallThick, d: p * 2 },
    { x: p + wallThick / 2, z: 0, w: wallThick, d: p * 2 },
  ];
  wallConfigs.forEach((wc) => {
    const wall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(wc.w, wallH, wc.d)),
      wallMat
    );
    wall.position.set(wc.x, wallH / 2, wc.z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    coverMeshes.push(wall);

    const cap = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(wc.w + 0.1, 0.25, wc.d + 0.1)),
      hazardMat
    );
    cap.position.set(wc.x, wallH + 0.125, wc.z);
    group.add(cap);

    addBoxCollider(wc.x, wallH / 2, wc.z, wc.w, wallH + 3, wc.d);
  });

  // Perimeter fence posts (InstancedMesh for low draw calls)
  const fencePostGeo = trackGeo(new THREE.BoxGeometry(0.16, 2.2, 0.16));
  const postPositions: THREE.Vector3[] = [];
  for (let i = -28; i <= 28; i += 8) {
    postPositions.push(new THREE.Vector3(i, wallH + 1.2, -p - 0.8));
    postPositions.push(new THREE.Vector3(i, wallH + 1.2, p + 0.8));
    postPositions.push(new THREE.Vector3(-p - 0.8, wallH + 1.2, i));
    postPositions.push(new THREE.Vector3(p + 0.8, wallH + 1.2, i));
  }
  const postsInst = new THREE.InstancedMesh(fencePostGeo, steelDarkMat, postPositions.length);
  const dummyObj = new THREE.Object3D();
  postPositions.forEach((pos, idx) => {
    dummyObj.position.copy(pos);
    dummyObj.updateMatrix();
    postsInst.setMatrixAt(idx, dummyObj.matrix);
  });
  postsInst.computeBoundingSphere();
  group.add(postsInst);

  // --- CENTRAL ELEVATED TACTICAL PLATFORM + 2 WALKABLE RAMPS ---
  const deckW = 8.4;
  const deckD = 8.4;
  const deckH = 2.6;
  const deckTopThick = 0.35;

  const deckTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(deckW, deckTopThick, deckD)),
    deckMat
  );
  deckTop.position.set(0, deckH - deckTopThick / 2, 0);
  deckTop.castShadow = true;
  deckTop.receiveShadow = true;
  group.add(deckTop);
  coverMeshes.push(deckTop);
  addBoxCollider(0, deckH - deckTopThick / 2, 0, deckW, deckTopThick, deckD);

  // 4 steel support pillars
  const pillarGeo = trackGeo(new THREE.BoxGeometry(0.45, deckH - deckTopThick, 0.45));
  [
    [-3.7, -3.7],
    [3.7, -3.7],
    [-3.7, 3.7],
    [3.7, 3.7],
  ].forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(pillarGeo, steelDarkMat);
    pillar.position.set(px, (deckH - deckTopThick) / 2, pz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);
    coverMeshes.push(pillar);
    addBoxCollider(px, (deckH - deckTopThick) / 2, pz, 0.45, deckH - deckTopThick, 0.45);
  });

  // Low tactical cover walls on the East/West edges of the central deck
  const deckCoverGeo = trackGeo(new THREE.BoxGeometry(0.32, 1.05, 5.2));
  [-deckW / 2 + 0.16, deckW / 2 - 0.16].forEach((dx) => {
    const cover = new THREE.Mesh(deckCoverGeo, hazardMat);
    cover.position.set(dx, deckH + 0.525, 0);
    cover.castShadow = true;
    cover.receiveShadow = true;
    group.add(cover);
    coverMeshes.push(cover);
    addBoxCollider(dx, deckH + 0.525, 0, 0.32, 1.05, 5.2);
  });

  // Ramps (North: z = -11.4 -> -4.2, South: z = 11.4 -> 4.2)
  const buildRamp = (zStart: number, zEnd: number, direction: 1 | -1) => {
    const rampW = 3.8;
    const minZ = Math.min(zStart, zEnd);
    const maxZ = Math.max(zStart, zEnd);
    const run = maxZ - minZ;
    const rise = deckH;
    const length = Math.hypot(run, rise);
    const slopeAngle = Math.atan2(rise, run);

    const mesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(rampW, 0.24, length)),
      deckMat
    );
    mesh.position.set(0, rise / 2 - 0.08, (minZ + maxZ) / 2);
    mesh.rotation.x = direction === 1 ? -slopeAngle : slopeAngle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    coverMeshes.push(mesh);

    // Side safety curbs
    const curbGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.48, length));
    [-rampW / 2, rampW / 2].forEach((ox) => {
      const curb = new THREE.Mesh(curbGeo, hazardMat);
      curb.position.set(ox, rise / 2 + 0.12, (minZ + maxZ) / 2);
      curb.rotation.x = direction === 1 ? -slopeAngle : slopeAngle;
      curb.castShadow = true;
      group.add(curb);
    });

    ramps.push({
      minX: -rampW / 2,
      maxX: rampW / 2,
      minZ,
      maxZ,
      yStart: 0,
      yEnd: deckH,
      axis: 'z',
      direction,
    });
  };
  buildRamp(-11.4, -4.2, 1);
  buildRamp(4.2, 11.4, -1);

  // --- SYMMETRICAL SHIPPING CONTAINERS (High-Craft Free Fire / BGMI Yard Feel) ---
  // Alpha West side containers
  addContainer(-13.5, 0, -13.5, 7.6, 3.0, 3.0, 'navy');
  addContainer(-13.5, 0, 13.5, 7.6, 3.0, 3.0, 'olive');
  addContainer(-13.5, 3.0, 13.5, 6.2, 2.7, 2.8, 'amber'); // double-stacked visual landmark!

  // Bravo East side containers
  addContainer(13.5, 0, 13.5, 7.6, 3.0, 3.0, 'rust');
  addContainer(13.5, 0, -13.5, 7.6, 3.0, 3.0, 'olive');
  addContainer(13.5, 3.0, -13.5, 6.2, 2.7, 2.8, 'rust'); // double-stacked landmark!

  // Side lane flank containers (north & south)
  addContainer(-4.5, 0, -21.5, 3.0, 3.0, 7.2, 'amber');
  addContainer(4.5, 0, 21.5, 3.0, 3.0, 7.2, 'navy');

  // --- CONCRETE BARRIERS, CRATES & OIL DRUMS ---
  addBarrier(-17.5, 0, 1.0, 1.35, 6.5);
  addBarrier(17.5, 0, 1.0, 1.35, 6.5);
  addBarrier(-8.5, -5.5, 4.4, 1.25, 0.9);
  addBarrier(8.5, 5.5, 4.4, 1.25, 0.9);
  addBarrier(-8.5, 5.5, 4.4, 1.25, 0.9);
  addBarrier(8.5, -5.5, 4.4, 1.25, 0.9);

  // Supply crate stacks (climbable step heights!)
  addCrate(-10.2, 0, -16.8, 1.4, 0.12);
  addCrate(-21.5, 0, -12.5, 1.6, 0.0);
  addCrate(-21.5, 0, -10.8, 1.2, 0.28);
  addCrate(-19.5, 0, 12.2, 1.5, -0.15);

  addCrate(10.2, 0, 16.8, 1.4, -0.1);
  addCrate(21.5, 0, 12.5, 1.6, 0.0);
  addCrate(21.5, 0, 10.8, 1.2, -0.25);
  addCrate(19.5, 0, -12.2, 1.5, 0.18);

  // Center deck crate for extra cover
  addCrate(0, deckH, 0, 1.15, Math.PI / 4);

  // Oil drum clusters
  addDrum(-16.5, -18.5, true);
  addDrum(-15.5, -19.2, false);
  addDrum(16.5, 18.5, true);
  addDrum(15.5, 19.2, false);
  addDrum(-6.5, 16.5, false);
  addDrum(6.5, -16.5, true);

  // --- DISTANT ENVIRONMENT SILHOUETTES (Gantry crane, towers, desert mesas) ---
  // Overhead industrial crane gantry framing the north skyline
  const craneGroup = new THREE.Group();
  craneGroup.position.set(0, 0, -44);
  const legGeo = trackGeo(new THREE.BoxGeometry(1.4, 22, 1.4));
  [-22, 22].forEach((lx) => {
    const leg = new THREE.Mesh(legGeo, steelDarkMat);
    leg.position.set(lx, 11, 0);
    craneGroup.add(leg);
  });
  const beam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(58, 1.8, 2.2)),
    containerMaterials.amber
  );
  beam.position.set(0, 22, 0);
  craneGroup.add(beam);
  const trolley = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.8, 2.4, 3.2)),
    steelDarkMat
  );
  trolley.position.set(-7, 20.6, 0);
  craneGroup.add(trolley);
  group.add(craneGroup);

  // 4 Floodlight towers outside perimeter corners
  const towerPoleGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 15, 8));
  const lampHeadGeo = trackGeo(new THREE.BoxGeometry(2.8, 1.1, 0.7));
  const lampLensMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xfff3d1 })
  );
  [
    [-38, -38, Math.PI / 4],
    [38, -38, -Math.PI / 4],
    [-38, 38, (3 * Math.PI) / 4],
    [38, 38, (-3 * Math.PI) / 4],
  ].forEach(([tx, tz, rot]) => {
    const tg = new THREE.Group();
    tg.position.set(tx, 0, tz);
    tg.rotation.y = rot;
    const pole = new THREE.Mesh(towerPoleGeo, steelDarkMat);
    pole.position.y = 7.5;
    tg.add(pole);
    const head = new THREE.Mesh(lampHeadGeo, steelDarkMat);
    head.position.set(0, 15.2, 0.2);
    head.rotation.x = 0.35;
    tg.add(head);
    const lens = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.4, 0.75)),
      lampLensMat
    );
    lens.position.set(0, 15.1, 0.58);
    lens.rotation.x = 0.35;
    tg.add(lens);
    group.add(tg);
  });

  // Distant desert mesas / hills for natural horizon depth
  const mesaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa4896c,
      roughness: 0.98,
      metalness: 0.0,
    })
  );
  const mesaSpecs = [
    { x: -95, z: -85, rTop: 22, rBot: 40, h: 24 },
    { x: 92, z: -78, rTop: 18, rBot: 36, h: 28 },
    { x: -102, z: 75, rTop: 25, rBot: 44, h: 20 },
    { x: 88, z: 95, rTop: 20, rBot: 38, h: 22 },
    { x: 0, z: -118, rTop: 32, rBot: 58, h: 30 },
    { x: 118, z: 5, rTop: 22, rBot: 40, h: 19 },
  ];
  mesaSpecs.forEach((m) => {
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(m.rTop, m.rBot, m.h, 7)),
      mesaMat
    );
    mesh.position.set(m.x, m.h / 2 - 1, m.z);
    mesh.rotation.y = m.x * 0.1;
    group.add(mesh);
  });

  return {
    group,
    boxColliders,
    ramps,
    coverMeshes,
    halfSize: ARENA_HALF_SIZE,
    alphaSpawns: ALPHA_SPAWNS,
    bravoSpawns: BRAVO_SPAWNS,
    ffaSpawns: FFA_SPAWNS,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
