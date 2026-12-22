import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildTacticalArena, getGroundHeightAt, type BuiltArena } from './arena';
import { SoundEngine } from './audio';
import { createAssaultRifleViewmodel, createOperatorRig, type OperatorRig, type WeaponViewmodelRig } from './models';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import type { OutfitId, WeaponSkinId } from './outfits';
import type {
  GameMode,
  HitEvent,
  HudSnapshot,
  KillEvent,
  MatchEndPayload,
  MatchPlayerScore,
  MatchStartPayload,
  MobileInputState,
  NameplateProjection,
  PlayerNetState,
  RespawnEvent,
  ShootEvent,
  SpawnPoint,
  SquadMember,
  TeamId,
} from './types';

// Reusable scratch math helpers (zero per-frame allocations)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

const PLAYER_RADIUS = 0.44;
const STAND_EYE = 1.62;
const CROUCH_EYE = 1.08;
const WALK_SPEED = 7.4;
const SPRINT_SPEED = 10.6;
const CROUCH_SPEED = 4.2;
const JUMP_SPEED = 8.4;
const GRAVITY = 22.0;

const MAG_SIZE = 30;
const RESERVE_START = 120;
const FIRE_INTERVAL = 0.105;
const RELOAD_DURATION = 1.5;
const RESPAWN_DELAY = 3.0;
const BODY_DAMAGE = 28;
const HEAD_DAMAGE = 56;

interface RemotePlayerEntity {
  id: string;
  username: string;
  team: TeamId;
  rig: OperatorRig;
  targetPos: THREE.Vector3;
  curPos: THREE.Vector3;
  targetYaw: number;
  curYaw: number;
  targetPitch: number;
  curPitch: number;
  isMoving: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  hp: number;
  alive: boolean;
  stridePhase: number;
  flashTimer: number;
  isTarget?: boolean;
  patrolBaseX?: number;
  patrolBaseZ?: number;
  patrolAxis?: 'x' | 'z';
  patrolAmp?: number;
  patrolSpeed?: number;
  patrolPhase?: number;
  respawnTimer?: number;
}

interface TracerEffect {
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  geo: THREE.BufferGeometry;
  life: number;
  maxLife: number;
}

interface SparkBurst {
  points: THREE.Points;
  velocities: Float32Array;
  mat: THREE.PointsMaterial;
  geo: THREE.BufferGeometry;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onBroadcastState: (state: PlayerNetState) => void;
  onBroadcastShoot: (ev: ShootEvent) => void;
  onBroadcastHit: (ev: HitEvent) => void;
  onBroadcastKill: (ev: KillEvent) => void;
  onBroadcastRespawn: (ev: RespawnEvent) => void;
  onMatchEnd: (payload: MatchEndPayload) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return true;
    const ext = probe.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param) || '');
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export class FpsGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private arena: BuiltArena;
  private weaponRig: WeaponViewmodelRig;
  public sound = new SoundEngine();

  private frameId = 0;
  private lastTime = 0;
  private disposed = false;
  private orbitAngle = 0.6;

  // Match state
  private inMatch = false;
  private isPractice = false;
  private isHost = true;
  private matchId = '';
  private mode: GameMode = '2v2';
  private durationSec = 180;
  private timeRemaining = 180;
  private scoreLimit = 10;
  private alphaScore = 0;
  private bravoScore = 0;
  private matchEnded = false;
  private localId = 'local';
  private localUsername = 'Operator';
  private localTeam: TeamId = 'alpha';
  private localOutfitId: OutfitId = 'vanguard';
  private localWeaponSkin: WeaponSkinId = 'steel';
  private scores = new Map<string, MatchPlayerScore>();
  private killFeed: KillEvent[] = [];
  private processedEvents = new Set<string>();

  // 3D Lobby Showcase Stage
  private lobbyShowcaseActive = false;
  private showcaseGroup: THREE.Group;
  private showcaseHeroRig: OperatorRig;
  private showcaseSquadRigs: OperatorRig[] = [];
  private showcaseSpin = 0.28;

  // Local player physics & weapon state
  private pos = new THREE.Vector3(-24, 0, -8);
  private vel = new THREE.Vector3();
  private yaw = -Math.PI / 2;
  private pitch = 0;
  private eyeHeight = STAND_EYE;
  private onGround = true;
  private coyoteTimer = 0;
  private hp = 100;
  private alive = true;
  private respawnTimer = 0;
  private ammo = MAG_SIZE;
  private reserveAmmo = RESERVE_START;
  private isReloading = false;
  private reloadTimer = 0;
  private reloadStage = 0;
  private fireCooldown = 0;
  private muzzleFlashTimer = 0;
  private recoilKick = 0;
  private recoilPitch = 0;
  private walkBobPhase = 0;
  private stepTimer = 0;
  private hitMarkerSeq = 0;
  private hitMarkerHeadshot = false;
  private hitMarkerKill = false;
  private damageFlashSeq = 0;
  private damageAngle = 0;
  private spreadFactor = 0;
  private stateSeq = 0;
  private hudEmitAccum = 0;

  // Input state
  private keys = new Set<string>();
  private mouseDown = false;
  private rightMouseDown = false;
  private pointerLocked = false;
  private mobileInput: MobileInputState = {
    moveX: 0,
    moveY: 0,
    firing: false,
    ads: false,
    sprinting: false,
  };
  private touchActive = false;

  // Entities & VFX
  private remotes = new Map<string, RemotePlayerEntity>();
  private tracers: TracerEffect[] = [];
  private sparks: SparkBurst[] = [];
  private raycaster = new THREE.Raycaster();
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & atmosphere
    this.scene = new THREE.Scene();
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.scene.background = this.textures.skyMap;
    this.scene.fog = new THREE.FogExp2(0xcabca6, 0.0068);

    // Mandatory studio environment reflection (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(74, w / h, 0.08, 280);
    this.scene.add(this.camera);

    // Warm sunlit outdoor lighting rig
    const hemi = new THREE.HemisphereLight(0x8ec1f0, 0x9b7e5c, 0.85);
    hemi.position.set(0, 60, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe7c2, 2.1);
    sun.position.set(36, 52, 28);
    sun.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 140;
      const d = 42;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun);

    const rimLight = new THREE.DirectionalLight(0x9bd2ff, 0.45);
    rimLight.position.set(-40, 22, -32);
    this.scene.add(rimLight);

    // Arena
    this.arena = buildTacticalArena(this.textures);
    this.scene.add(this.arena.group);

    // First-person weapon viewmodel attached to camera
    this.weaponRig = createAssaultRifleViewmodel(this.localWeaponSkin);
    this.weaponRig.root.position.set(0.24, -0.22, -0.34);
    this.weaponRig.root.visible = false;
    this.camera.add(this.weaponRig.root);

    // 3D Lobby Showcase Stage (positioned in open west courtyard looking toward yard center)
    this.showcaseGroup = new THREE.Group();
    this.showcaseGroup.position.set(-25.2, 0, 0);
    this.showcaseGroup.visible = false;
    const pedBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.62, 0.14, 32),
      new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.48, metalness: 0.68 })
    );
    pedBase.position.y = 0.07;
    pedBase.receiveShadow = true;
    this.showcaseGroup.add(pedBase);
    const pedRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.032, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.y = 0.15;
    this.showcaseGroup.add(pedRing);

    this.showcaseHeroRig = createOperatorRig(
      'showcase-hero',
      'alpha',
      this.textures.contactShadowMap,
      false,
      this.localOutfitId,
      this.localWeaponSkin,
      false
    );
    this.showcaseHeroRig.root.position.set(0, 0.14, 0);
    this.showcaseGroup.add(this.showcaseHeroRig.root);
    this.scene.add(this.showcaseGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Events
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Start loop
    this.lastTime = performance.now();
    this.tick();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.inMatch && this.pointerLocked) {
      e.preventDefault();
    }
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked) {
      this.mouseDown = false;
      this.rightMouseDown = false;
    }
    this.emitHud();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.inMatch) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);
    if (e.code === 'KeyR') {
      this.triggerReload();
    }
    if (e.code === 'Space') {
      this.triggerJump();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.inMatch || !this.pointerLocked || !this.alive) return;
    const sens = this.rightMouseDown ? 0.0014 : 0.0022;
    this.yaw -= e.movementX * sens;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - e.movementY * sens,
      -Math.PI / 2 + 0.08,
      Math.PI / 2 - 0.08
    );
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.inMatch) return;
    if (e.target !== this.renderer.domElement && !this.pointerLocked) return;
    this.sound.unlock();
    if (!this.pointerLocked && !this.touchActive) {
      this.requestPointerLock();
      return;
    }
    if (e.button === 0) this.mouseDown = true;
    if (e.button === 2) this.rightMouseDown = true;
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseDown = false;
    if (e.button === 2) this.rightMouseDown = false;
  };

  public requestPointerLock(): void {
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Ignore pointer lock rejection in sandboxed iframes
    }
  }

  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement) document.exitPointerLock?.();
    } catch {
      // Ignore
    }
  }

  public setTouchMode(active: boolean): void {
    this.touchActive = active;
  }

  public setMobileInput(patch: Partial<MobileInputState>): void {
    this.mobileInput = { ...this.mobileInput, ...patch };
  }

  public applyTouchLook(deltaX: number, deltaY: number): void {
    if (!this.inMatch || !this.alive) return;
    const sens = this.mobileInput.ads ? 0.0026 : 0.0042;
    this.yaw -= deltaX * sens;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - deltaY * sens,
      -Math.PI / 2 + 0.08,
      Math.PI / 2 - 0.08
    );
  }

  public triggerJump(): void {
    if (!this.inMatch || !this.alive) return;
    if (this.onGround || this.coyoteTimer > 0) {
      this.vel.y = JUMP_SPEED;
      this.onGround = false;
      this.coyoteTimer = 0;
    }
  }

  public triggerReload(): void {
    if (!this.inMatch || !this.alive || this.isReloading) return;
    if (this.ammo >= MAG_SIZE || this.reserveAmmo <= 0) return;
    this.isReloading = true;
    this.reloadTimer = 0;
    this.reloadStage = 1;
    this.sound.playReloadStep('out');
    this.emitHud();
  }

  public toggleCrouch(): void {
    if (this.keys.has('KeyC')) this.keys.delete('KeyC');
    else this.keys.add('KeyC');
  }

  public setMuted(muted: boolean): void {
    this.sound.muted = muted;
  }

  public handleResize(): void {
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public setLobbyShowcase(
    active: boolean,
    selfId: string,
    selfOutfit: OutfitId,
    selfSkin: WeaponSkinId,
    squadMembers: SquadMember[]
  ): void {
    this.lobbyShowcaseActive = active;
    this.localOutfitId = selfOutfit;
    this.localWeaponSkin = selfSkin;
    this.weaponRig.setSkin(selfSkin);
    this.showcaseGroup.visible = active && !this.inMatch;

    this.showcaseHeroRig.setOutfit(selfOutfit, false);
    this.showcaseHeroRig.setWeaponSkin(selfSkin);

    // Clear old squad preview rigs and rebuild up to 3 flanking friends
    this.showcaseSquadRigs.forEach((rig) => {
      this.showcaseGroup.remove(rig.root);
      rig.dispose();
    });
    this.showcaseSquadRigs = [];

    const others = squadMembers.filter((m) => m.id !== selfId).slice(0, 3);
    const offsets: Array<[number, number, number]> = [
      [-1.55, 0, -1.25],
      [1.55, 0, -1.25],
      [-2.8, 0, -2.3],
    ];
    others.forEach((member, idx) => {
      const rig = createOperatorRig(
        `showcase-${member.id}`,
        member.team,
        this.textures.contactShadowMap,
        false,
        member.outfitId,
        member.weaponSkin,
        false
      );
      const [ox, oy, oz] = offsets[idx] || [0, 0, -2];
      rig.root.position.set(ox, oy, oz);
      rig.root.rotation.y = Math.PI + (idx === 0 ? 0.2 : idx === 1 ? -0.2 : 0.32);
      this.showcaseGroup.add(rig.root);
      this.showcaseSquadRigs.push(rig);
    });
  }

  public rotateLobbyHero(deltaX: number): void {
    if (!this.lobbyShowcaseActive || this.inMatch) return;
    this.showcaseSpin += deltaX * 0.012;
  }

  public startMatch(
    payload: MatchStartPayload,
    localId: string,
    localUsername: string,
    localTeam: TeamId,
    isHost: boolean
  ): void {
    this.clearRemotes();
    this.processedEvents.clear();
    this.killFeed = [];
    this.scores.clear();

    this.inMatch = true;
    this.matchEnded = false;
    this.isPractice = Boolean(payload.isPractice);
    this.isHost = isHost;
    this.matchId = payload.matchId;
    this.mode = payload.mode;
    this.durationSec = payload.durationSec;
    this.timeRemaining = payload.durationSec;
    this.scoreLimit = payload.scoreLimit;
    this.alphaScore = 0;
    this.bravoScore = 0;

    this.localId = localId;
    this.localUsername = localUsername;
    this.localTeam = localTeam;
    this.showcaseGroup.visible = false;

    // Reset scores for roster
    payload.roster.forEach((p) => {
      this.scores.set(p.id, {
        id: p.id,
        username: p.username,
        team: p.team,
        kills: 0,
        deaths: 0,
        headshots: 0,
      });
    });

    if (!this.scores.has(localId)) {
      this.scores.set(localId, {
        id: localId,
        username: localUsername,
        team: localTeam,
        kills: 0,
        deaths: 0,
        headshots: 0,
      });
    }

    // Spawn local player & apply weapon skin
    const localEntry = payload.roster.find((r) => r.id === localId);
    if (localEntry) {
      this.localOutfitId = localEntry.outfitId;
      this.localWeaponSkin = localEntry.weaponSkin;
    }
    this.weaponRig.setSkin(this.localWeaponSkin);
    const spawn = this.getSpawnFor(localTeam, localEntry?.spawnIndex ?? 0);
    this.spawnLocalAt(spawn);

    // Build remote player rigs for multiplayer roster
    payload.roster.forEach((p) => {
      if (p.id === localId) return;
      const rSpawn = this.getSpawnFor(p.team, p.spawnIndex);
      this.ensureRemote(
        p.id,
        p.username,
        p.team,
        rSpawn.x,
        rSpawn.y,
        rSpawn.z,
        rSpawn.yaw,
        p.outfitId,
        p.weaponSkin
      );
    });

    // If solo practice range, add 4 clearly labeled tactical moving target dummies
    if (this.isPractice) {
      this.spawnPracticeTargets();
    }

    this.weaponRig.root.visible = true;
    this.emitHud();
  }

  public stopMatch(): void {
    this.inMatch = false;
    this.weaponRig.root.visible = false;
    this.keys.clear();
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.mobileInput = { moveX: 0, moveY: 0, firing: false, ads: false, sprinting: false };
    this.exitPointerLock();
    this.clearRemotes();
  }

  private spawnPracticeTargets(): void {
    const specs: Array<{
      id: string;
      name: string;
      x: number;
      z: number;
      axis: 'x' | 'z';
      amp: number;
      speed: number;
      phase: number;
    }> = [
      { id: 'target-1', name: 'Range Target A', x: -6, z: -10, axis: 'x', amp: 4.5, speed: 1.1, phase: 0 },
      { id: 'target-2', name: 'Range Target B', x: 8, z: -2, axis: 'z', amp: 5.5, speed: 1.35, phase: 1.4 },
      { id: 'target-3', name: 'Range Target C', x: 4, z: 12, axis: 'x', amp: 5, speed: 0.9, phase: 2.5 },
      { id: 'target-4', name: 'Range Target D', x: 18, z: 0, axis: 'z', amp: 6, speed: 1.25, phase: 0.7 },
    ];
    specs.forEach((s) => {
      const rig = createOperatorRig(s.id, 'bravo', this.textures.contactShadowMap, true);
      rig.root.position.set(s.x, 0, s.z);
      this.scene.add(rig.root);
      this.remotes.set(s.id, {
        id: s.id,
        username: s.name,
        team: 'bravo',
        rig,
        targetPos: new THREE.Vector3(s.x, 0, s.z),
        curPos: new THREE.Vector3(s.x, 0, s.z),
        targetYaw: Math.PI / 2,
        curYaw: Math.PI / 2,
        targetPitch: 0,
        curPitch: 0,
        isMoving: true,
        isCrouching: false,
        isSprinting: false,
        hp: 100,
        alive: true,
        stridePhase: 0,
        flashTimer: 0,
        isTarget: true,
        patrolBaseX: s.x,
        patrolBaseZ: s.z,
        patrolAxis: s.axis,
        patrolAmp: s.amp,
        patrolSpeed: s.speed,
        patrolPhase: s.phase,
        respawnTimer: 0,
      });
    });
  }

  private getSpawnFor(team: TeamId, index: number): SpawnPoint {
    if (this.mode !== 'ffa') {
      const list = team === 'bravo' ? this.arena.bravoSpawns : this.arena.alphaSpawns;
      return list[Math.abs(index) % list.length];
    }
    return this.arena.ffaSpawns[Math.abs(index) % this.arena.ffaSpawns.length];
  }

  private spawnLocalAt(sp: SpawnPoint): void {
    this.pos.set(sp.x, sp.y, sp.z);
    this.vel.set(0, 0, 0);
    this.yaw = sp.yaw;
    this.pitch = 0;
    this.eyeHeight = STAND_EYE;
    this.hp = 100;
    this.alive = true;
    this.respawnTimer = 0;
    this.ammo = MAG_SIZE;
    this.reserveAmmo = RESERVE_START;
    this.isReloading = false;
    this.reloadTimer = 0;
  }

  private ensureRemote(
    id: string,
    username: string,
    team: TeamId,
    x = 0,
    y = 0,
    z = 0,
    yaw = 0,
    outfitId: OutfitId = 'vanguard',
    weaponSkin: WeaponSkinId = 'steel'
  ): RemotePlayerEntity {
    const existing = this.remotes.get(id);
    if (existing) {
      if (existing.team !== team) {
        existing.team = team;
        existing.rig.setTeam(team);
      }
      existing.rig.setOutfit(outfitId, true);
      existing.rig.setWeaponSkin(weaponSkin);
      existing.username = username;
      return existing;
    }

    const rig = createOperatorRig(
      id,
      team,
      this.textures.contactShadowMap,
      false,
      outfitId,
      weaponSkin,
      true
    );
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = yaw;
    this.scene.add(rig.root);

    const ent: RemotePlayerEntity = {
      id,
      username,
      team,
      rig,
      targetPos: new THREE.Vector3(x, y, z),
      curPos: new THREE.Vector3(x, y, z),
      targetYaw: yaw,
      curYaw: yaw,
      targetPitch: 0,
      curPitch: 0,
      isMoving: false,
      isCrouching: false,
      isSprinting: false,
      hp: 100,
      alive: true,
      stridePhase: 0,
      flashTimer: 0,
    };
    this.remotes.set(id, ent);
    return ent;
  }

  private clearRemotes(): void {
    this.remotes.forEach((r) => {
      this.scene.remove(r.rig.root);
      r.rig.dispose();
    });
    this.remotes.clear();
  }

  // --- INCOMING REALTIME NETWORK HANDLERS ---
  public applyRemoteState(s: PlayerNetState): void {
    if (!this.inMatch || s.id === this.localId) return;
    const ent = this.ensureRemote(
      s.id,
      s.username,
      s.team,
      s.x,
      s.y,
      s.z,
      s.yaw,
      s.outfitId,
      s.weaponSkin
    );
    ent.targetPos.set(s.x, s.y, s.z);
    ent.targetYaw = s.yaw;
    ent.targetPitch = s.pitch;
    ent.isMoving = s.isMoving;
    ent.isCrouching = s.isCrouching;
    ent.isSprinting = s.isSprinting;
    ent.hp = s.hp;
    ent.alive = s.alive;
    ent.rig.root.visible = s.alive;

    if (!this.scores.has(s.id)) {
      this.scores.set(s.id, {
        id: s.id,
        username: s.username,
        team: s.team,
        kills: 0,
        deaths: 0,
        headshots: 0,
      });
    }
  }

  public applyRemoteShoot(ev: ShootEvent): void {
    if (!this.inMatch || ev.id === this.localId) return;
    if (this.processedEvents.has(ev.eventId)) return;
    this.processedEvents.add(ev.eventId);

    const ent = this.remotes.get(ev.id);
    if (ent) {
      ent.flashTimer = 0.06;
      ent.rig.setFlash(true);
      const dist = ent.curPos.distanceTo(this.pos);
      const vol = THREE.MathUtils.clamp(1 - dist / 65, 0.08, 0.65);
      this.sound.playGunshot(vol);
    }

    this.spawnTracer(
      _v1.set(ev.ox, ev.oy, ev.oz),
      _v2.set(ev.hx, ev.hy, ev.hz),
      0xffd07a
    );
    this.spawnSparks(_v2.set(ev.hx, ev.hy, ev.hz), 0xffe4b5, 6);
  }

  public applyRemoteHit(ev: HitEvent): void {
    if (!this.inMatch || ev.targetId !== this.localId || !this.alive) return;
    if (this.processedEvents.has(ev.eventId)) return;
    this.processedEvents.add(ev.eventId);

    // Ignore friendly fire in 2v2 / 4v4 team modes
    if (this.mode !== 'ffa' && ev.attackerTeam === this.localTeam) return;

    this.hp = Math.max(0, this.hp - ev.damage);
    this.damageFlashSeq += 1;
    this.sound.playDamageTaken();

    const attacker = this.remotes.get(ev.attackerId);
    if (attacker) {
      const dx = attacker.curPos.x - this.pos.x;
      const dz = attacker.curPos.z - this.pos.z;
      const angleToAttacker = Math.atan2(dx, dz);
      this.damageAngle = angleToAttacker - this.yaw;
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.respawnTimer = RESPAWN_DELAY;
      this.mouseDown = false;
      const killEv: KillEvent = {
        eventId: 'kill_' + uid(),
        victimId: this.localId,
        victimName: this.localUsername,
        victimTeam: this.localTeam,
        killerId: ev.attackerId,
        killerName: ev.attackerName,
        killerTeam: ev.attackerTeam,
        headshot: ev.headshot,
        timestamp: Date.now(),
      };
      this.applyKillEvent(killEv);
      this.callbacks.onBroadcastKill(killEv);
    }
    this.emitHud();
  }

  public applyKillEvent(ev: KillEvent): void {
    if (this.processedEvents.has(ev.eventId)) return;
    this.processedEvents.add(ev.eventId);

    // Feed
    this.killFeed = [ev, ...this.killFeed].slice(0, 5);

    // Scores
    if (!this.scores.has(ev.killerId)) {
      this.scores.set(ev.killerId, {
        id: ev.killerId,
        username: ev.killerName,
        team: ev.killerTeam,
        kills: 0,
        deaths: 0,
        headshots: 0,
      });
    }
    if (!this.scores.has(ev.victimId)) {
      this.scores.set(ev.victimId, {
        id: ev.victimId,
        username: ev.victimName,
        team: ev.victimTeam,
        kills: 0,
        deaths: 0,
        headshots: 0,
      });
    }

    const ks = this.scores.get(ev.killerId)!;
    ks.kills += 1;
    if (ev.headshot) ks.headshots += 1;
    const vs = this.scores.get(ev.victimId)!;
    vs.deaths += 1;

    if (this.mode !== 'ffa') {
      if (ev.killerTeam === 'alpha') this.alphaScore += 1;
      if (ev.killerTeam === 'bravo') this.bravoScore += 1;
    }

    if (ev.killerId === this.localId) {
      this.hitMarkerSeq += 1;
      this.hitMarkerKill = true;
      this.hitMarkerHeadshot = ev.headshot;
      this.sound.playKillConfirm();
    }

    const victimRemote = this.remotes.get(ev.victimId);
    if (victimRemote) {
      victimRemote.alive = false;
      victimRemote.hp = 0;
      victimRemote.rig.root.visible = false;
    }

    this.checkMatchEnd();
    this.emitHud();
  }

  public applyRemoteRespawn(ev: RespawnEvent): void {
    const ent = this.remotes.get(ev.id);
    if (!ent) return;
    ent.alive = true;
    ent.hp = 100;
    ent.curPos.set(ev.x, ev.y, ev.z);
    ent.targetPos.set(ev.x, ev.y, ev.z);
    ent.curYaw = ev.yaw;
    ent.targetYaw = ev.yaw;
    ent.rig.root.visible = true;
  }

  private checkMatchEnd(): void {
    if (this.matchEnded || this.isPractice || !this.isHost) return;

    let shouldEnd = false;
    let reason: 'score' | 'time' = 'score';

    if (this.mode !== 'ffa') {
      if (this.alphaScore >= this.scoreLimit || this.bravoScore >= this.scoreLimit) {
        shouldEnd = true;
      }
    } else {
      for (const s of this.scores.values()) {
        if (s.kills >= this.scoreLimit) {
          shouldEnd = true;
          break;
        }
      }
    }

    if (!shouldEnd && this.timeRemaining <= 0) {
      shouldEnd = true;
      reason = 'time';
    }

    if (!shouldEnd) return;
    this.matchEnded = true;
    this.exitPointerLock();

    const sorted = this.getSortedScoreboard();
    let winnerLabel = 'Draw';
    let winnerTeam: TeamId | null = null;
    let winnerId: string | null = null;

    if (this.mode !== 'ffa') {
      if (this.alphaScore > this.bravoScore) {
        winnerLabel = 'Team Alpha Wins';
        winnerTeam = 'alpha';
      } else if (this.bravoScore > this.alphaScore) {
        winnerLabel = 'Team Bravo Wins';
        winnerTeam = 'bravo';
      } else {
        winnerLabel = 'Match Draw';
      }
    } else if (sorted.length > 0) {
      winnerId = sorted[0].id;
      winnerLabel = `${sorted[0].username} Wins`;
    }

    const payload: MatchEndPayload = {
      matchId: this.matchId,
      mode: this.mode,
      winnerLabel,
      winnerTeam,
      winnerId,
      alphaScore: this.alphaScore,
      bravoScore: this.bravoScore,
      scores: sorted,
      reason,
    };

    this.callbacks.onMatchEnd(payload);
  }

  private getSortedScoreboard(): MatchPlayerScore[] {
    return Array.from(this.scores.values()).sort((a, b) => {
      if (b.kills !== a.kills) return b.kills - a.kills;
      if (a.deaths !== b.deaths) return a.deaths - b.deaths;
      return b.headshots - a.headshots;
    });
  }

  // --- VISUAL EFFECTS ---
  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: number): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, mat, geo, life: 0.085, maxLife: 0.085 });
  }

  private spawnSparks(origin: THREE.Vector3, colorHex: number, count: number): void {
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = origin.x;
      positions[i * 3 + 1] = origin.y;
      positions[i * 3 + 2] = origin.z;
      velocities[i * 3] = (Math.random() - 0.5) * 6;
      velocities[i * 3 + 1] = 1.5 + Math.random() * 4;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: colorHex,
      size: 0.14,
      transparent: true,
      opacity: 0.95,
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.sparks.push({ points, velocities, mat, geo, life: 0.28, maxLife: 0.28 });
  }

  private performShot(): void {
    if (this.isReloading || this.fireCooldown > 0 || !this.alive) return;
    if (this.ammo <= 0) {
      this.sound.playEmptyClick();
      this.triggerReload();
      return;
    }

    this.ammo -= 1;
    this.fireCooldown = FIRE_INTERVAL;
    this.muzzleFlashTimer = 0.048;
    this.weaponRig.muzzleFlash.visible = true;
    this.weaponRig.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    this.weaponRig.muzzleLight.intensity = 4.2;
    this.recoilKick = Math.min(0.08, this.recoilKick + 0.048);
    this.recoilPitch += this.rightMouseDown || this.mobileInput.ads ? 0.011 : 0.018;
    this.spreadFactor = Math.min(1, this.spreadFactor + 0.28);
    this.sound.playGunshot(0.9);

    // Raycast from center camera with subtle dynamic recoil spread
    const isAds = this.rightMouseDown || this.mobileInput.ads;
    const spread = (isAds ? 0.0025 : 0.01) * (0.5 + this.spreadFactor);
    _rayOrigin.copy(this.camera.position);
    this.camera.getWorldDirection(_rayDir);
    _rayDir.x += (Math.random() - 0.5) * spread;
    _rayDir.y += (Math.random() - 0.5) * spread;
    _rayDir.z += (Math.random() - 0.5) * spread;
    _rayDir.normalize();

    this.raycaster.set(_rayOrigin, _rayDir);
    this.raycaster.near = 0.1;
    this.raycaster.far = 140;

    // Collect arena cover & alive enemy hitboxes
    const coverHits = this.raycaster.intersectObjects(this.arena.coverMeshes, false);
    const maxDist = coverHits.length > 0 ? coverHits[0].distance : 120;
    const hitPoint = coverHits.length > 0
      ? coverHits[0].point.clone()
      : _rayOrigin.clone().addScaledVector(_rayDir, maxDist);

    const enemyHitboxes: THREE.Mesh[] = [];
    this.remotes.forEach((r) => {
      if (!r.alive) return;
      if (this.mode !== 'ffa' && !r.isTarget && r.team === this.localTeam) return;
      enemyHitboxes.push(...r.rig.hitboxes);
    });

    const entityHits = this.raycaster.intersectObjects(enemyHitboxes, false);
    const closestEntity = entityHits.find((h) => h.distance < maxDist);

    if (closestEntity) {
      const targetId = closestEntity.object.userData.targetId as string;
      const headshot = Boolean(closestEntity.object.userData.headshot);
      const isTarget = Boolean(closestEntity.object.userData.isTarget);
      const dmg = headshot ? HEAD_DAMAGE : BODY_DAMAGE;
      const ent = this.remotes.get(targetId);
      hitPoint.copy(closestEntity.point);

      this.hitMarkerSeq += 1;
      this.hitMarkerHeadshot = headshot;
      this.hitMarkerKill = false;
      this.sound.playHitMarker(headshot);
      this.spawnSparks(hitPoint, headshot ? 0xfbbf24 : 0xf43f5e, headshot ? 10 : 7);

      if (ent && isTarget) {
        ent.hp = Math.max(0, ent.hp - dmg);
        if (ent.hp <= 0) {
          ent.alive = false;
          ent.rig.root.visible = false;
          ent.respawnTimer = 2.6;
          this.hitMarkerKill = true;
          this.sound.playKillConfirm();
          const ls = this.scores.get(this.localId);
          if (ls) {
            ls.kills += 1;
            if (headshot) ls.headshots += 1;
          }
          this.killFeed = [
            {
              eventId: 'prac_' + uid(),
              victimId: ent.id,
              victimName: ent.username,
              victimTeam: 'bravo' as TeamId,
              killerId: this.localId,
              killerName: this.localUsername,
              killerTeam: this.localTeam,
              headshot,
              timestamp: Date.now(),
            },
            ...this.killFeed,
          ].slice(0, 5);
        }
      } else if (ent) {
        this.callbacks.onBroadcastHit({
          eventId: 'hit_' + uid(),
          targetId,
          attackerId: this.localId,
          attackerName: this.localUsername,
          attackerTeam: this.localTeam,
          damage: dmg,
          headshot,
        });
      }
    } else if (coverHits.length > 0) {
      this.spawnSparks(hitPoint, 0xe5d3b3, 6);
    }

    // Muzzle tracer from rifle world muzzle tip
    this.weaponRig.muzzlePoint.getWorldPosition(_v3);
    this.spawnTracer(_v3, hitPoint, 0xffe099);

    if (!this.isPractice) {
      this.callbacks.onBroadcastShoot({
        id: this.localId,
        eventId: 'shot_' + uid(),
        ox: _v3.x,
        oy: _v3.y,
        oz: _v3.z,
        dx: _rayDir.x,
        dy: _rayDir.y,
        dz: _rayDir.z,
        hx: hitPoint.x,
        hy: hitPoint.y,
        hz: hitPoint.z,
      });
    }

    if (this.ammo === 0 && this.reserveAmmo > 0) {
      this.triggerReload();
    }
    this.emitHud();
  }

  // --- COLLISION PHYSICS (Single Source of Truth) ---
  private resolveHorizontalCollisions(nx: number, nz: number, feetY: number): [number, number] {
    let x = nx;
    let z = nz;
    const boxes = this.arena.boxColliders;

    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      // Ignore boxes wholly below feet + step height or above head
      if (b.maxY <= feetY + 0.5 || b.minY >= feetY + 1.75) continue;

      const closestX = THREE.MathUtils.clamp(x, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = PLAYER_RADIUS - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        } else {
          // Inside box fallback: push toward nearest edge
          const left = Math.abs(x - b.minX);
          const right = Math.abs(b.maxX - x);
          const front = Math.abs(z - b.minZ);
          const back = Math.abs(b.maxZ - z);
          const min = Math.min(left, right, front, back);
          if (min === left) x = b.minX - PLAYER_RADIUS;
          else if (min === right) x = b.maxX + PLAYER_RADIUS;
          else if (min === front) z = b.minZ - PLAYER_RADIUS;
          else z = b.maxZ + PLAYER_RADIUS;
        }
      }
    }

    const lim = this.arena.halfSize - PLAYER_RADIUS - 0.1;
    x = THREE.MathUtils.clamp(x, -lim, lim);
    z = THREE.MathUtils.clamp(z, -lim, lim);
    return [x, z];
  }

  private updateLocalPlayer(dt: number, elapsedSec: number): void {
    // Respawn countdown
    if (!this.alive) {
      this.respawnTimer = Math.max(0, this.respawnTimer - dt);
      if (this.respawnTimer <= 0) {
        const sp = this.getSpawnFor(this.localTeam, Math.floor(Math.random() * 4));
        this.spawnLocalAt(sp);
        if (!this.isPractice) {
          this.callbacks.onBroadcastRespawn({
            id: this.localId,
            x: sp.x,
            y: sp.y,
            z: sp.z,
            yaw: sp.yaw,
          });
        }
      }
      return;
    }

    // Input axes
    let moveFwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    let moveStrafe = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    moveFwd += this.mobileInput.moveY;
    moveStrafe += this.mobileInput.moveX;

    const inputLen = Math.hypot(moveFwd, moveStrafe);
    if (inputLen > 1) {
      moveFwd /= inputLen;
      moveStrafe /= inputLen;
    }

    const isCrouching = this.keys.has('KeyC') || this.keys.has('ControlLeft');
    const wantsSprint =
      (this.keys.has('ShiftLeft') || this.mobileInput.sprinting) &&
      moveFwd > 0.3 &&
      !isCrouching &&
      !this.rightMouseDown &&
      !this.mobileInput.ads;
    const isMoving = inputLen > 0.08;
    const speed = isCrouching ? CROUCH_SPEED : wantsSprint ? SPRINT_SPEED : WALK_SPEED;

    // Movement vector in camera horizontal space
    _fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const targetVx = (_fwd.x * moveFwd + _right.x * moveStrafe) * speed;
    const targetVz = (_fwd.z * moveFwd + _right.z * moveStrafe) * speed;

    const accel = this.onGround ? 14 : 6;
    this.vel.x = THREE.MathUtils.damp(this.vel.x, targetVx, accel, dt);
    this.vel.z = THREE.MathUtils.damp(this.vel.z, targetVz, accel, dt);

    // Axis-separated horizontal collision for silky wall sliding
    const [rx] = this.resolveHorizontalCollisions(this.pos.x + this.vel.x * dt, this.pos.z, this.pos.y);
    const [, rz] = this.resolveHorizontalCollisions(rx, this.pos.z + this.vel.z * dt, this.pos.y);
    this.pos.x = rx;
    this.pos.z = rz;

    // Vertical physics + ramp height
    const groundY = getGroundHeightAt(this.pos.x, this.pos.z, this.pos.y, this.arena.ramps, this.arena.boxColliders);
    this.vel.y -= GRAVITY * dt;
    this.pos.y += this.vel.y * dt;

    if (this.pos.y <= groundY) {
      this.pos.y = groundY;
      this.vel.y = 0;
      this.onGround = true;
      this.coyoteTimer = 0.1;
    } else {
      this.onGround = false;
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    // Smooth eye height crouch transition
    const targetEye = isCrouching ? CROUCH_EYE : STAND_EYE;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 12, dt);

    // Footsteps & head bob
    if (isMoving && this.onGround) {
      const bobRate = wantsSprint ? 13 : isCrouching ? 6.5 : 9.5;
      this.walkBobPhase += dt * bobRate;
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = wantsSprint ? 0.28 : isCrouching ? 0.5 : 0.39;
        this.sound.playFootstep(wantsSprint);
      }
    }

    // Reload timer & animation stages
    if (this.isReloading) {
      this.reloadTimer += dt;
      if (this.reloadStage === 1 && this.reloadTimer > 0.55) {
        this.reloadStage = 2;
        this.sound.playReloadStep('in');
      }
      if (this.reloadStage === 2 && this.reloadTimer > 1.15) {
        this.reloadStage = 3;
        this.sound.playReloadStep('rack');
      }
      if (this.reloadTimer >= RELOAD_DURATION) {
        const needed = MAG_SIZE - this.ammo;
        const take = Math.min(needed, this.reserveAmmo);
        this.ammo += take;
        this.reserveAmmo -= take;
        this.isReloading = false;
        this.reloadTimer = 0;
        this.reloadStage = 0;
      }
    }

    // Firing cooldown & auto-fire
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.mouseDown || this.mobileInput.firing) {
      this.performShot();
    }

    // Recoil recovery & spread recovery
    this.recoilKick = THREE.MathUtils.damp(this.recoilKick, 0, 14, dt);
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 10, dt);
    this.spreadFactor = THREE.MathUtils.damp(this.spreadFactor, 0, 7, dt);

    // Muzzle flash timer
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.weaponRig.muzzleFlash.visible = false;
        this.weaponRig.muzzleLight.intensity = 0;
      }
    }

    // Camera position & orientation
    const bobOffsetY = isMoving && this.onGround ? Math.sin(this.walkBobPhase) * (wantsSprint ? 0.055 : 0.03) : 0;
    this.camera.position.set(this.pos.x, this.pos.y + this.eyeHeight + bobOffsetY, this.pos.z);
    _euler.set(THREE.MathUtils.clamp(this.pitch + this.recoilPitch, -1.48, 1.48), this.yaw, 0);
    this.camera.quaternion.setFromEuler(_euler);

    // Smooth ADS FOV transition
    const isAds = this.rightMouseDown || this.mobileInput.ads;
    const targetFov = isAds ? 50 : wantsSprint ? 80 : 74;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 13, dt);
      this.camera.updateProjectionMatrix();
    }

    // Weapon viewmodel positioning (hipfire vs ADS vs reload tilt)
    const targetX = isAds ? 0.0 : 0.24;
    const targetY = isAds ? -0.08 : -0.22;
    const targetZ = isAds ? -0.23 : -0.34;
    const swayX = isMoving ? Math.cos(this.walkBobPhase * 0.5) * (isAds ? 0.004 : 0.015) : Math.sin(elapsedSec * 1.4) * 0.002;
    const swayY = isMoving ? Math.abs(Math.sin(this.walkBobPhase)) * (isAds ? 0.004 : 0.012) : Math.cos(elapsedSec * 1.4) * 0.002;

    this.weaponRig.root.position.x = THREE.MathUtils.damp(this.weaponRig.root.position.x, targetX + swayX, 14, dt);
    this.weaponRig.root.position.y = THREE.MathUtils.damp(this.weaponRig.root.position.y, targetY + swayY, 14, dt);
    this.weaponRig.root.position.z = THREE.MathUtils.damp(this.weaponRig.root.position.z, targetZ + this.recoilKick, 18, dt);

    const reloadProg = this.isReloading ? this.reloadTimer / RELOAD_DURATION : 0;
    const reloadTiltX = this.isReloading ? Math.sin(reloadProg * Math.PI) * 0.42 : 0;
    const reloadTiltZ = this.isReloading ? Math.sin(reloadProg * Math.PI) * 0.52 : 0;
    this.weaponRig.gunGroup.rotation.x = THREE.MathUtils.damp(
      this.weaponRig.gunGroup.rotation.x,
      this.recoilKick * 2.2 - reloadTiltX,
      16,
      dt
    );
    this.weaponRig.gunGroup.rotation.z = THREE.MathUtils.damp(
      this.weaponRig.gunGroup.rotation.z,
      reloadTiltZ,
      14,
      dt
    );

    // Detachable magazine drop animation during reload
    const magDrop = this.isReloading ? Math.sin(Math.min(1, reloadProg * 1.15) * Math.PI) * 0.24 : 0;
    this.weaponRig.magazine.position.y = -0.105 - magDrop;
    this.weaponRig.bolt.position.z = -0.04 + this.recoilKick * 0.9;

    // Broadcast local state at ~18 Hz
    if (!this.isPractice) {
      this.stateSeq += 1;
      this.callbacks.onBroadcastState({
        id: this.localId,
        username: this.localUsername,
        team: this.localTeam,
        outfitId: this.localOutfitId,
        weaponSkin: this.localWeaponSkin,
        x: Math.round(this.pos.x * 100) / 100,
        y: Math.round(this.pos.y * 100) / 100,
        z: Math.round(this.pos.z * 100) / 100,
        yaw: Math.round(this.yaw * 1000) / 1000,
        pitch: Math.round(this.pitch * 1000) / 1000,
        isMoving,
        isCrouching,
        isSprinting: wantsSprint,
        hp: this.hp,
        alive: this.alive,
        seq: this.stateSeq,
      });
    }
  }

  private updateRemotes(dt: number, elapsedSec: number): void {
    this.remotes.forEach((r) => {
      if (r.isTarget) {
        if (!r.alive) {
          r.respawnTimer = (r.respawnTimer ?? 0) - dt;
          if (r.respawnTimer <= 0) {
            r.alive = true;
            r.hp = 100;
            r.rig.root.visible = true;
          }
          return;
        }
        const offset = Math.sin(elapsedSec * (r.patrolSpeed ?? 1) + (r.patrolPhase ?? 0)) * (r.patrolAmp ?? 4);
        const nx = (r.patrolBaseX ?? 0) + (r.patrolAxis === 'x' ? offset : 0);
        const nz = (r.patrolBaseZ ?? 0) + (r.patrolAxis === 'z' ? offset : 0);
        r.targetPos.set(nx, 0, nz);
        r.targetYaw = Math.atan2(this.pos.x - nx, this.pos.z - nz) + Math.PI;
      }

      if (!r.alive) return;

      // Smooth interpolation
      r.curPos.x = THREE.MathUtils.damp(r.curPos.x, r.targetPos.x, 12, dt);
      r.curPos.y = THREE.MathUtils.damp(r.curPos.y, r.targetPos.y, 12, dt);
      r.curPos.z = THREE.MathUtils.damp(r.curPos.z, r.targetPos.z, 12, dt);

      // Shortest angle yaw interpolation
      let dyaw = r.targetYaw - r.curYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      r.curYaw += dyaw * (1 - Math.exp(-12 * dt));
      r.curPitch = THREE.MathUtils.damp(r.curPitch, r.targetPitch, 10, dt);

      r.rig.root.position.copy(r.curPos);
      r.rig.root.rotation.y = r.curYaw;
      r.rig.headGroup.rotation.x = r.curPitch * 0.65;
      r.rig.bodyGroup.scale.y = THREE.MathUtils.damp(
        r.rig.bodyGroup.scale.y,
        r.isCrouching ? 0.72 : 1.0,
        12,
        dt
      );

      // Leg stride animation
      if (r.isMoving) {
        r.stridePhase += dt * (r.isSprinting ? 14 : 9.5);
        const swing = Math.sin(r.stridePhase) * 0.55;
        r.rig.leftLeg.rotation.x = swing;
        r.rig.rightLeg.rotation.x = -swing;
      } else {
        r.rig.leftLeg.rotation.x = THREE.MathUtils.damp(r.rig.leftLeg.rotation.x, 0, 10, dt);
        r.rig.rightLeg.rotation.x = THREE.MathUtils.damp(r.rig.rightLeg.rotation.x, 0, 10, dt);
      }

      if (r.flashTimer > 0) {
        r.flashTimer -= dt;
        if (r.flashTimer <= 0) r.rig.setFlash(false);
      }
    });
  }

  private updateEffects(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.geo.dispose();
        t.mat.dispose();
        this.tracers.splice(i, 1);
      } else {
        t.mat.opacity = t.life / t.maxLife;
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.points);
        s.geo.dispose();
        s.mat.dispose();
        this.sparks.splice(i, 1);
      } else {
        const attr = s.geo.getAttribute('position') as THREE.BufferAttribute;
        for (let j = 0; j < attr.count; j++) {
          s.velocities[j * 3 + 1] -= 12 * dt;
          attr.setXYZ(
            j,
            attr.getX(j) + s.velocities[j * 3] * dt,
            attr.getY(j) + s.velocities[j * 3 + 1] * dt,
            attr.getZ(j) + s.velocities[j * 3 + 2] * dt
          );
        }
        attr.needsUpdate = true;
        s.mat.opacity = s.life / s.maxLife;
      }
    }
  }

  private computeNameplates(): NameplateProjection[] {
    const out: NameplateProjection[] = [];
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 720;

    this.remotes.forEach((r) => {
      if (!r.alive) return;
      _v1.set(r.curPos.x, r.curPos.y + (r.isCrouching ? 1.55 : 2.15), r.curPos.z);
      const dist = _v1.distanceTo(this.camera.position);
      if (dist > 55) return;
      _v1.project(this.camera);
      const visible = _v1.z < 1 && _v1.x >= -1.05 && _v1.x <= 1.05 && _v1.y >= -1.05 && _v1.y <= 1.05;
      out.push({
        id: r.id,
        username: r.username,
        team: r.team,
        hp: r.hp,
        screenX: ((_v1.x + 1) / 2) * w,
        screenY: ((-_v1.y + 1) / 2) * h,
        distance: Math.round(dist),
        visible,
        isAlly: this.mode !== 'ffa' && !r.isTarget && r.team === this.localTeam,
        isTarget: r.isTarget,
      });
    });

    return out;
  }

  private emitHud(): void {
    const localScore = this.scores.get(this.localId);
    this.callbacks.onHudUpdate({
      hp: this.hp,
      maxHp: 100,
      ammo: this.ammo,
      reserveAmmo: this.reserveAmmo,
      maxMag: MAG_SIZE,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading ? Math.min(1, this.reloadTimer / RELOAD_DURATION) : 0,
      isAds: this.rightMouseDown || this.mobileInput.ads,
      isCrouching: this.keys.has('KeyC') || this.keys.has('ControlLeft'),
      isSprinting: this.keys.has('ShiftLeft') || this.mobileInput.sprinting,
      alive: this.alive,
      respawnTimer: this.respawnTimer,
      pointerLocked: this.pointerLocked,
      kills: localScore?.kills ?? 0,
      deaths: localScore?.deaths ?? 0,
      timeRemaining: Math.max(0, Math.ceil(this.timeRemaining)),
      alphaScore: this.alphaScore,
      bravoScore: this.bravoScore,
      scoreLimit: this.scoreLimit,
      mode: this.mode,
      isPractice: this.isPractice,
      hitMarkerSeq: this.hitMarkerSeq,
      hitMarkerHeadshot: this.hitMarkerHeadshot,
      hitMarkerKill: this.hitMarkerKill,
      damageFlashSeq: this.damageFlashSeq,
      damageAngle: this.damageAngle,
      killFeed: this.killFeed,
      scoreboard: this.getSortedScoreboard(),
      nameplates: this.computeNameplates(),
      spreadFactor: this.spreadFactor,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    const elapsedSec = now / 1000;

    if (this.inMatch) {
      if (!this.isPractice && !this.matchEnded) {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
        if (this.timeRemaining <= 0 && this.isHost) {
          this.checkMatchEnd();
        }
      }
      this.updateLocalPlayer(dt, elapsedSec);
      this.updateRemotes(dt, elapsedSec);
      this.updateEffects(dt);

      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.055) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
    } else if (this.lobbyShowcaseActive) {
      // Live 3D Operator & Squad Showcase Camera in Lobby
      this.showcaseGroup.visible = true;
      this.showcaseHeroRig.root.rotation.y =
        Math.PI + this.showcaseSpin + Math.sin(elapsedSec * 0.55) * 0.14;
      this.showcaseHeroRig.bodyGroup.position.y = Math.sin(elapsedSec * 1.9) * 0.015;
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 44, 8, dt);
      this.camera.updateProjectionMatrix();
      this.camera.position.set(-25.1, 1.85, 5.2);
      this.camera.lookAt(-25.1, 1.12, -0.3);
    } else {
      // Cinematic sweeping arena camera behind Auth / Results screens
      this.showcaseGroup.visible = false;
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 72, 8, dt);
      this.camera.updateProjectionMatrix();
      this.orbitAngle += dt * 0.095;
      const rad = 28;
      this.camera.position.set(
        Math.cos(this.orbitAngle) * rad,
        12.5 + Math.sin(this.orbitAngle * 1.3) * 1.4,
        Math.sin(this.orbitAngle) * rad
      );
      this.camera.lookAt(0, 2.2, 0);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.clearRemotes();
    this.showcaseSquadRigs.forEach((rig) => {
      this.showcaseGroup.remove(rig.root);
      rig.dispose();
    });
    this.showcaseSquadRigs = [];
    this.showcaseGroup.remove(this.showcaseHeroRig.root);
    this.showcaseHeroRig.dispose();
    this.showcaseGroup.children.forEach((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });
    this.scene.remove(this.showcaseGroup);
    this.weaponRig.dispose();
    this.arena.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
