import type { OutfitId, WeaponSkinId } from './outfits';

export type GameMode = '2v2' | '4v4' | 'ffa';
export type TeamId = 'alpha' | 'bravo' | 'solo';
export type AppScreen = 'auth' | 'profile-setup' | 'lobby' | 'playing' | 'results';

export interface PlayerProfile {
  id: string;
  username: string;
  friend_code: string;
  outfit_id?: OutfitId | string;
  weapon_skin?: WeaponSkinId | string;
  kills: number;
  wins: number;
  created_at?: string;
}

export interface FriendshipRecord {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'blocked';
  created_at: string;
  requester?: PlayerProfile;
  addressee?: PlayerProfile;
}

export interface FriendEntry {
  friendshipId: string;
  profile: PlayerProfile;
  status: 'accepted' | 'incoming' | 'outgoing';
  online: boolean;
  roomCode?: string | null;
}

export interface SquadMember {
  id: string;
  username: string;
  friendCode: string;
  outfitId: OutfitId;
  weaponSkin: WeaponSkinId;
  team: TeamId;
  ready: boolean;
  isHost: boolean;
  joinedAt: number;
}

export interface RoomInvite {
  id: string;
  roomCode: string;
  fromId: string;
  fromUsername: string;
  mode: GameMode;
  sentAt: number;
}

export interface PlayerNetState {
  id: string;
  username: string;
  team: TeamId;
  outfitId: OutfitId;
  weaponSkin: WeaponSkinId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  isMoving: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  hp: number;
  alive: boolean;
  seq: number;
}

export interface ShootEvent {
  id: string;
  eventId: string;
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  hx: number;
  hy: number;
  hz: number;
}

export interface HitEvent {
  eventId: string;
  targetId: string;
  attackerId: string;
  attackerName: string;
  attackerTeam: TeamId;
  damage: number;
  headshot: boolean;
}

export interface KillEvent {
  eventId: string;
  victimId: string;
  victimName: string;
  victimTeam: TeamId;
  killerId: string;
  killerName: string;
  killerTeam: TeamId;
  headshot: boolean;
  timestamp: number;
}

export interface RespawnEvent {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface MatchStartPayload {
  matchId: string;
  roomCode?: string;
  mode: GameMode;
  durationSec: number;
  scoreLimit: number;
  startedAt: number;
  isPractice?: boolean;
  roster: Array<{
    id: string;
    username: string;
    team: TeamId;
    outfitId: OutfitId;
    weaponSkin: WeaponSkinId;
    spawnIndex: number;
  }>;
}

export interface MatchPlayerScore {
  id: string;
  username: string;
  team: TeamId;
  kills: number;
  deaths: number;
  headshots: number;
}

export interface MatchEndPayload {
  matchId: string;
  mode: GameMode;
  winnerLabel: string;
  winnerTeam: TeamId | null;
  winnerId: string | null;
  alphaScore: number;
  bravoScore: number;
  scores: MatchPlayerScore[];
  reason: 'score' | 'time' | 'practice';
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface RampCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number;
  yEnd: number;
  axis: 'x' | 'z';
  direction: 1 | -1;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface NameplateProjection {
  id: string;
  username: string;
  team: TeamId;
  hp: number;
  screenX: number;
  screenY: number;
  distance: number;
  visible: boolean;
  isAlly: boolean;
  isTarget?: boolean;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  ammo: number;
  reserveAmmo: number;
  maxMag: number;
  isReloading: boolean;
  reloadProgress: number;
  isAds: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  alive: boolean;
  respawnTimer: number;
  pointerLocked: boolean;
  kills: number;
  deaths: number;
  timeRemaining: number;
  alphaScore: number;
  bravoScore: number;
  scoreLimit: number;
  mode: GameMode;
  isPractice: boolean;
  hitMarkerSeq: number;
  hitMarkerHeadshot: boolean;
  hitMarkerKill: boolean;
  damageFlashSeq: number;
  damageAngle: number;
  killFeed: KillEvent[];
  scoreboard: MatchPlayerScore[];
  nameplates: NameplateProjection[];
  spreadFactor: number;
}

export interface MobileInputState {
  moveX: number;
  moveY: number;
  firing: boolean;
  ads: boolean;
  sprinting: boolean;
}

export interface MatchmakingTicket {
  id: string;
  username: string;
  friendCode: string;
  outfitId: OutfitId;
  weaponSkin: WeaponSkinId;
  groupId: string;
  queuedAt: number;
}
