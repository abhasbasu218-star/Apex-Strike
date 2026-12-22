import * as THREE from 'three';
import {
  getOutfitById,
  getWeaponSkinById,
  type OutfitId,
  type WeaponSkinId,
} from './outfits';
import type { TeamId } from './types';

export interface WeaponViewmodelRig {
  root: THREE.Group;
  gunGroup: THREE.Group;
  magazine: THREE.Mesh;
  muzzleFlash: THREE.Group;
  muzzleLight: THREE.PointLight;
  muzzlePoint: THREE.Object3D;
  bolt: THREE.Mesh;
  setSkin: (skinId?: WeaponSkinId | string) => void;
  dispose: () => void;
}

export function createAssaultRifleViewmodel(
  initialSkin: WeaponSkinId = 'steel'
): WeaponViewmodelRig {
  const root = new THREE.Group();
  const gunGroup = new THREE.Group();
  root.add(gunGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const tm = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const skinCfg = getWeaponSkinById(initialSkin);

  const receiverMat = tm(
    new THREE.MeshStandardMaterial({
      color: skinCfg.receiverColor,
      roughness: skinCfg.roughness,
      metalness: skinCfg.metalness,
    })
  );
  const polymerMat = tm(
    new THREE.MeshStandardMaterial({
      color: skinCfg.polymerColor,
      roughness: 0.72,
      metalness: 0.12,
    })
  );
  const tanAccentMat = tm(
    new THREE.MeshStandardMaterial({
      color: skinCfg.accentColor,
      roughness: skinCfg.roughness + 0.14,
      metalness: Math.min(0.95, skinCfg.metalness * 0.65),
    })
  );
  const barrelMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x16191f,
      roughness: 0.26,
      metalness: 0.92,
    })
  );
  const glowDotMat = tm(new THREE.MeshBasicMaterial({ color: 0xff3b3b }));
  const lensMat = tm(
    new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
    })
  );

  // 1. Upper & Lower receiver
  const receiver = new THREE.Mesh(tg(new THREE.BoxGeometry(0.068, 0.088, 0.34)), receiverMat);
  receiver.position.set(0, 0, -0.02);
  gunGroup.add(receiver);

  // 2. Tactical top shroud & cheek accent
  const shroud = new THREE.Mesh(tg(new THREE.BoxGeometry(0.072, 0.022, 0.28)), tanAccentMat);
  shroud.position.set(0, 0.036, -0.06);
  gunGroup.add(shroud);

  // 3. Handguard rail
  const handguard = new THREE.Mesh(tg(new THREE.BoxGeometry(0.06, 0.066, 0.28)), polymerMat);
  handguard.position.set(0, -0.002, -0.32);
  gunGroup.add(handguard);

  // 4. Side rail accent strips
  const rail = new THREE.Mesh(tg(new THREE.BoxGeometry(0.07, 0.014, 0.22)), receiverMat);
  rail.position.set(0, -0.002, -0.32);
  gunGroup.add(rail);

  // 5. Fluted Barrel
  const barrel = new THREE.Mesh(
    tg(new THREE.CylinderGeometry(0.012, 0.014, 0.32, 10)),
    barrelMat
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.008, -0.52);
  gunGroup.add(barrel);

  // 6. Suppressor / Muzzle Brake
  const brake = new THREE.Mesh(
    tg(new THREE.CylinderGeometry(0.02, 0.018, 0.085, 10)),
    receiverMat
  );
  brake.rotation.x = Math.PI / 2;
  brake.position.set(0, 0.008, -0.66);
  gunGroup.add(brake);

  // 7. Holographic Red-Dot Sight Housing
  const opticBase = new THREE.Mesh(tg(new THREE.BoxGeometry(0.052, 0.018, 0.11)), receiverMat);
  opticBase.position.set(0, 0.052, 0.01);
  gunGroup.add(opticBase);

  const opticFrameLeft = new THREE.Mesh(tg(new THREE.BoxGeometry(0.007, 0.044, 0.07)), receiverMat);
  opticFrameLeft.position.set(-0.022, 0.08, 0.01);
  gunGroup.add(opticFrameLeft);
  const opticFrameRight = new THREE.Mesh(tg(new THREE.BoxGeometry(0.007, 0.044, 0.07)), receiverMat);
  opticFrameRight.position.set(0.022, 0.08, 0.01);
  gunGroup.add(opticFrameRight);
  const opticFrameTop = new THREE.Mesh(tg(new THREE.BoxGeometry(0.052, 0.007, 0.07)), tanAccentMat);
  opticFrameTop.position.set(0, 0.102, 0.01);
  gunGroup.add(opticFrameTop);

  const opticLens = new THREE.Mesh(tg(new THREE.PlaneGeometry(0.036, 0.034)), lensMat);
  opticLens.position.set(0, 0.08, 0.01);
  gunGroup.add(opticLens);

  const redDot = new THREE.Mesh(tg(new THREE.SphereGeometry(0.0032, 6, 6)), glowDotMat);
  redDot.position.set(0, 0.08, 0.008);
  gunGroup.add(redDot);

  // 8. Angled foregrip
  const foregrip = new THREE.Mesh(tg(new THREE.BoxGeometry(0.032, 0.075, 0.042)), polymerMat);
  foregrip.position.set(0, -0.068, -0.32);
  foregrip.rotation.x = 0.25;
  gunGroup.add(foregrip);

  // 9. Detachable Curved Magazine
  const magazine = new THREE.Mesh(tg(new THREE.BoxGeometry(0.036, 0.16, 0.062)), tanAccentMat);
  magazine.position.set(0, -0.105, -0.12);
  magazine.rotation.x = 0.18;
  gunGroup.add(magazine);

  // 10. Pistol Grip
  const grip = new THREE.Mesh(tg(new THREE.BoxGeometry(0.036, 0.11, 0.052)), polymerMat);
  grip.position.set(0, -0.088, 0.07);
  grip.rotation.x = -0.3;
  gunGroup.add(grip);

  // 11. Buttstock
  const stock = new THREE.Mesh(tg(new THREE.BoxGeometry(0.048, 0.082, 0.22)), tanAccentMat);
  stock.position.set(0, -0.008, 0.25);
  gunGroup.add(stock);

  // 12. Charging Bolt Handle
  const bolt = new THREE.Mesh(tg(new THREE.BoxGeometry(0.022, 0.016, 0.045)), barrelMat);
  bolt.position.set(0.042, 0.014, -0.04);
  gunGroup.add(bolt);

  // First-person gloved hands
  const gloveMat = tm(
    new THREE.MeshStandardMaterial({ color: 0x2c333d, roughness: 0.85, metalness: 0.08 })
  );
  const sleeveMat = tm(
    new THREE.MeshStandardMaterial({ color: 0x3b4852, roughness: 0.9, metalness: 0.05 })
  );

  const rightHand = new THREE.Mesh(tg(new THREE.BoxGeometry(0.06, 0.065, 0.09)), gloveMat);
  rightHand.position.set(0.015, -0.085, 0.095);
  gunGroup.add(rightHand);

  const leftArm = new THREE.Mesh(tg(new THREE.BoxGeometry(0.065, 0.062, 0.26)), sleeveMat);
  leftArm.position.set(-0.085, -0.088, -0.2);
  leftArm.rotation.y = -0.45;
  gunGroup.add(leftArm);

  const leftHand = new THREE.Mesh(tg(new THREE.BoxGeometry(0.058, 0.052, 0.068)), gloveMat);
  leftHand.position.set(-0.015, -0.062, -0.31);
  gunGroup.add(leftHand);

  // Muzzle point & flash burst
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.008, -0.72);
  gunGroup.add(muzzlePoint);

  const muzzleFlash = new THREE.Group();
  muzzleFlash.position.copy(muzzlePoint.position);
  muzzleFlash.visible = false;
  const flashMat = tm(
    new THREE.MeshBasicMaterial({
      color: 0xffd275,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const flashCoreMat = tm(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const f1 = new THREE.Mesh(tg(new THREE.PlaneGeometry(0.24, 0.24)), flashMat);
  const f2 = new THREE.Mesh(tg(new THREE.PlaneGeometry(0.24, 0.24)), flashMat);
  f2.rotation.z = Math.PI / 4;
  const f3 = new THREE.Mesh(tg(new THREE.PlaneGeometry(0.11, 0.11)), flashCoreMat);
  f3.position.z = -0.01;
  muzzleFlash.add(f1, f2, f3);
  gunGroup.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight(0xffb84d, 0, 7, 2);
  muzzleLight.position.set(0, 0.05, -0.76);
  gunGroup.add(muzzleLight);

  return {
    root,
    gunGroup,
    magazine,
    muzzleFlash,
    muzzleLight,
    muzzlePoint,
    bolt,
    setSkin: (skinId?: WeaponSkinId | string) => {
      const cfg = getWeaponSkinById(skinId);
      receiverMat.color.setHex(cfg.receiverColor);
      receiverMat.roughness = cfg.roughness;
      receiverMat.metalness = cfg.metalness;
      tanAccentMat.color.setHex(cfg.accentColor);
      tanAccentMat.roughness = Math.min(0.9, cfg.roughness + 0.14);
      tanAccentMat.metalness = Math.min(0.95, cfg.metalness * 0.65);
      polymerMat.color.setHex(cfg.polymerColor);
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

export interface OperatorRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  armsGroup: THREE.Group;
  muzzleFlash: THREE.Mesh;
  hitboxes: THREE.Mesh[];
  teamColor: number;
  setTeam: (team: TeamId) => void;
  setOutfit: (outfitId?: OutfitId | string, useTeamTint?: boolean) => void;
  setWeaponSkin: (skinId?: WeaponSkinId | string) => void;
  setFlash: (on: boolean) => void;
  dispose: () => void;
}

function getTeamHex(team: TeamId): number {
  if (team === 'alpha') return 0x22d3ee;
  if (team === 'bravo') return 0xf43f5e;
  return 0xf59e0b;
}

export function createOperatorRig(
  playerId: string,
  team: TeamId,
  contactShadowMap: THREE.Texture,
  isTarget = false,
  outfitId: OutfitId = 'vanguard',
  weaponSkin: WeaponSkinId = 'steel',
  useTeamTint = true
): OperatorRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const tm = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const outfit = getOutfitById(outfitId);
  const wSkin = getWeaponSkinById(weaponSkin);
  let teamColor = getTeamHex(team);
  const accentHex = useTeamTint ? teamColor : outfit.accentColor;
  const visorHex = useTeamTint ? teamColor : outfit.visorColor;

  const uniformMat = tm(
    new THREE.MeshStandardMaterial({
      color: isTarget ? 0x4b5563 : outfit.uniformColor,
      roughness: 0.85,
      metalness: 0.08,
    })
  );
  const armorMat = tm(
    new THREE.MeshStandardMaterial({
      color: outfit.armorColor,
      roughness: 0.5,
      metalness: 0.38,
    })
  );
  const teamMat = tm(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.42,
    })
  );
  const visorMat = tm(
    new THREE.MeshStandardMaterial({
      color: visorHex,
      emissive: visorHex,
      emissiveIntensity: 0.42,
      roughness: 0.14,
      metalness: 0.9,
    })
  );
  const gunMat = tm(
    new THREE.MeshStandardMaterial({
      color: wSkin.receiverColor,
      roughness: wSkin.roughness,
      metalness: wSkin.metalness,
    })
  );
  const gunAccentMat = tm(
    new THREE.MeshStandardMaterial({
      color: wSkin.accentColor,
      roughness: Math.min(0.9, wSkin.roughness + 0.15),
      metalness: wSkin.metalness * 0.7,
    })
  );

  // Grounded contact shadow disc
  const shadowDisc = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(1.15, 1.15)),
    tm(
      new THREE.MeshBasicMaterial({
        map: contactShadowMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      })
    )
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  // Legs
  const legGeo = tg(new THREE.BoxGeometry(0.22, 0.82, 0.24));
  legGeo.translate(0, -0.41, 0);
  const leftLeg = new THREE.Mesh(legGeo, uniformMat);
  leftLeg.position.set(-0.14, 0.82, 0);
  leftLeg.castShadow = true;
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, uniformMat);
  rightLeg.position.set(0.14, 0.82, 0);
  rightLeg.castShadow = true;
  bodyGroup.add(rightLeg);

  // Tactical Boots
  const bootGeo = tg(new THREE.BoxGeometry(0.24, 0.16, 0.31));
  const leftBoot = new THREE.Mesh(bootGeo, armorMat);
  leftBoot.position.set(0, -0.74, -0.03);
  leftLeg.add(leftBoot);
  const rightBoot = new THREE.Mesh(bootGeo, armorMat);
  rightBoot.position.set(0, -0.74, -0.03);
  rightLeg.add(rightBoot);

  // Torso
  const torso = new THREE.Mesh(tg(new THREE.BoxGeometry(0.52, 0.62, 0.28)), armorMat);
  torso.position.set(0, 1.13, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Chest accent plate & tactical belt
  const chestPlate = new THREE.Mesh(tg(new THREE.BoxGeometry(0.42, 0.22, 0.31)), teamMat);
  chestPlate.position.set(0, 1.24, -0.01);
  bodyGroup.add(chestPlate);

  const belt = new THREE.Mesh(tg(new THREE.BoxGeometry(0.54, 0.09, 0.31)), uniformMat);
  belt.position.set(0, 0.85, 0);
  bodyGroup.add(belt);

  const backpack = new THREE.Mesh(tg(new THREE.BoxGeometry(0.36, 0.42, 0.16)), uniformMat);
  backpack.position.set(0, 1.16, 0.21);
  backpack.castShadow = true;
  bodyGroup.add(backpack);

  // Shoulder pads
  const padGeo = tg(new THREE.BoxGeometry(0.18, 0.18, 0.26));
  const leftPad = new THREE.Mesh(padGeo, teamMat);
  leftPad.position.set(-0.34, 1.35, 0);
  bodyGroup.add(leftPad);
  const rightPad = new THREE.Mesh(padGeo, teamMat);
  rightPad.position.set(0.34, 1.35, 0);
  bodyGroup.add(rightPad);

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.48, 0);
  bodyGroup.add(headGroup);

  const helmet = new THREE.Mesh(tg(new THREE.BoxGeometry(0.3, 0.3, 0.32)), armorMat);
  helmet.position.set(0, 0.16, 0);
  helmet.castShadow = true;
  headGroup.add(helmet);

  const visor = new THREE.Mesh(tg(new THREE.BoxGeometry(0.28, 0.1, 0.08)), visorMat);
  visor.position.set(0, 0.17, -0.145);
  headGroup.add(visor);

  const helmetBand = new THREE.Mesh(tg(new THREE.BoxGeometry(0.32, 0.06, 0.34)), teamMat);
  helmetBand.position.set(0, 0.26, 0);
  headGroup.add(helmetBand);

  // Arms & 3rd-person skinned rifle
  const armsGroup = new THREE.Group();
  armsGroup.position.set(0, 1.32, 0);
  bodyGroup.add(armsGroup);

  const rightArm = new THREE.Mesh(tg(new THREE.BoxGeometry(0.14, 0.15, 0.44)), uniformMat);
  rightArm.position.set(0.31, -0.05, -0.18);
  rightArm.castShadow = true;
  armsGroup.add(rightArm);

  const leftArm = new THREE.Mesh(tg(new THREE.BoxGeometry(0.14, 0.15, 0.44)), uniformMat);
  leftArm.position.set(-0.24, -0.06, -0.24);
  leftArm.rotation.y = -0.35;
  leftArm.castShadow = true;
  armsGroup.add(leftArm);

  const rifle = new THREE.Mesh(tg(new THREE.BoxGeometry(0.08, 0.11, 0.68)), gunMat);
  rifle.position.set(0.22, -0.03, -0.44);
  rifle.castShadow = true;
  armsGroup.add(rifle);

  const rifleMag = new THREE.Mesh(tg(new THREE.BoxGeometry(0.04, 0.15, 0.08)), gunAccentMat);
  rifleMag.position.set(0.22, -0.12, -0.42);
  armsGroup.add(rifleMag);

  const muzzleFlash = new THREE.Mesh(
    tg(new THREE.SphereGeometry(0.14, 6, 6)),
    tm(new THREE.MeshBasicMaterial({ color: 0xffd275, transparent: true, opacity: 0.9 }))
  );
  muzzleFlash.position.set(0.22, -0.02, -0.84);
  muzzleFlash.visible = false;
  armsGroup.add(muzzleFlash);

  // Hitboxes
  const hitMat = tm(new THREE.MeshBasicMaterial({ visible: false }));
  const bodyHitbox = new THREE.Mesh(tg(new THREE.BoxGeometry(0.68, 1.38, 0.46)), hitMat);
  bodyHitbox.position.set(0, 0.72, 0);
  bodyHitbox.userData = { targetId: playerId, headshot: false, isTarget };
  bodyGroup.add(bodyHitbox);

  const headHitbox = new THREE.Mesh(tg(new THREE.BoxGeometry(0.38, 0.38, 0.38)), hitMat);
  headHitbox.position.set(0, 0.17, 0);
  headHitbox.userData = { targetId: playerId, headshot: true, isTarget };
  headGroup.add(headHitbox);

  return {
    root,
    bodyGroup,
    headGroup,
    leftLeg,
    rightLeg,
    armsGroup,
    muzzleFlash,
    hitboxes: [bodyHitbox, headHitbox],
    teamColor,
    setTeam: (nextTeam: TeamId) => {
      teamColor = getTeamHex(nextTeam);
      teamMat.color.setHex(teamColor);
      teamMat.emissive.setHex(teamColor);
      visorMat.color.setHex(teamColor);
      visorMat.emissive.setHex(teamColor);
    },
    setOutfit: (nextOutfitId?: OutfitId | string, nextUseTeamTint = false) => {
      const cfg = getOutfitById(nextOutfitId);
      uniformMat.color.setHex(cfg.uniformColor);
      armorMat.color.setHex(cfg.armorColor);
      const aCol = nextUseTeamTint ? teamColor : cfg.accentColor;
      const vCol = nextUseTeamTint ? teamColor : cfg.visorColor;
      teamMat.color.setHex(aCol);
      teamMat.emissive.setHex(aCol);
      visorMat.color.setHex(vCol);
      visorMat.emissive.setHex(vCol);
    },
    setWeaponSkin: (nextSkinId?: WeaponSkinId | string) => {
      const cfg = getWeaponSkinById(nextSkinId);
      gunMat.color.setHex(cfg.receiverColor);
      gunMat.roughness = cfg.roughness;
      gunMat.metalness = cfg.metalness;
      gunAccentMat.color.setHex(cfg.accentColor);
    },
    setFlash: (on: boolean) => {
      muzzleFlash.visible = on;
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
