import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../config/supabase';
import type { OutfitId, WeaponSkinId } from '../game/outfits';
import type {
  FriendEntry,
  FriendshipRecord,
  GameMode,
  HitEvent,
  KillEvent,
  MatchEndPayload,
  MatchStartPayload,
  MatchmakingTicket,
  PlayerNetState,
  PlayerProfile,
  RespawnEvent,
  RoomInvite,
  ShootEvent,
  SquadMember,
  TeamId,
} from '../game/types';

export function isSchemaMissingError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string };
  return (
    e.code === 'PGRST205' ||
    e.code === '42P01' ||
    Boolean(e.message && e.message.toLowerCase().includes('could not find the table')) ||
    Boolean(e.message && e.message.toLowerCase().includes('does not exist'))
  );
}

export function generateFriendCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '0123456789';
  let prefix = '';
  let suffix = '';
  for (let i = 0; i < 3; i++) {
    prefix += letters[Math.floor(Math.random() * letters.length)];
    suffix += digits[Math.floor(Math.random() * digits.length)];
  }
  return `${prefix}-${suffix}`;
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function getModeTargetCount(mode: GameMode): number {
  if (mode === '4v4') return 8;
  return 4; // 2v2 and ffa both target 4
}

export function getModeScoreLimit(mode: GameMode): number {
  if (mode === '4v4') return 20;
  return 10;
}

export async function fetchMyProfile(userId: string): Promise<{
  profile: PlayerProfile | null;
  schemaMissing: boolean;
  error?: string;
}> {
  // Try selecting with outfit columns first; gracefully fall back if user hasn't re-run migration SQL yet
  const full = await supabase
    .from('profiles')
    .select('id, username, friend_code, outfit_id, weapon_skin, kills, wins, created_at')
    .eq('id', userId)
    .maybeSingle();

  if (!full.error) {
    return {
      profile: full.data
        ? {
            ...(full.data as PlayerProfile),
            outfit_id: (full.data.outfit_id as OutfitId) || 'vanguard',
            weapon_skin: (full.data.weapon_skin as WeaponSkinId) || 'steel',
          }
        : null,
      schemaMissing: false,
    };
  }

  if (full.error.message?.toLowerCase().includes('outfit_id')) {
    const basic = await supabase
      .from('profiles')
      .select('id, username, friend_code, kills, wins, created_at')
      .eq('id', userId)
      .maybeSingle();
    if (basic.error) {
      return {
        profile: null,
        schemaMissing: isSchemaMissingError(basic.error),
        error: basic.error.message,
      };
    }
    return {
      profile: basic.data
        ? {
            ...(basic.data as PlayerProfile),
            outfit_id: (localStorage.getItem('apex_outfit') as OutfitId) || 'vanguard',
            weapon_skin: (localStorage.getItem('apex_skin') as WeaponSkinId) || 'steel',
          }
        : null,
      schemaMissing: false,
    };
  }

  return {
    profile: null,
    schemaMissing: isSchemaMissingError(full.error),
    error: full.error.message,
  };
}

export async function createPlayerProfile(
  userId: string,
  usernameRaw: string
): Promise<{ profile?: PlayerProfile; error?: string; schemaMissing?: boolean }> {
  const username = usernameRaw.trim();
  if (!/^[A-Za-z0-9_]{3,18}$/.test(username)) {
    return {
      error: 'Username must be 3-18 characters (letters, numbers, underscore only).',
    };
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const friend_code = generateFriendCode();
    const { data, error } = await supabase
      .from('profiles')
      .insert({ id: userId, username, friend_code, kills: 0, wins: 0 })
      .select('id, username, friend_code, kills, wins, created_at')
      .single();

    if (!error && data) {
      return {
        profile: {
          ...(data as PlayerProfile),
          outfit_id: 'vanguard',
          weapon_skin: 'steel',
        },
      };
    }
    if (isSchemaMissingError(error)) {
      return {
        schemaMissing: true,
        error:
          'Database tables are not set up yet. Open the Setup Guide and run the SQL schema in Supabase.',
      };
    }
    if (error?.code === '23505') {
      if (error.message.toLowerCase().includes('username')) {
        return { error: 'That username is already taken. Try another.' };
      }
      continue;
    }
    return { error: error?.message || 'Failed to create profile.' };
  }

  return { error: 'Could not generate a unique ID code. Please retry.' };
}

export async function updatePlayerLoadout(
  userId: string,
  outfitId: OutfitId,
  weaponSkin: WeaponSkinId
): Promise<boolean> {
  // Always persist locally for instant load and schema-migration fallback
  try {
    localStorage.setItem('apex_outfit', outfitId);
    localStorage.setItem('apex_skin', weaponSkin);
  } catch {
    // ignore storage limits
  }
  const { error } = await supabase
    .from('profiles')
    .update({ outfit_id: outfitId, weapon_skin: weaponSkin })
    .eq('id', userId);
  return !error;
}

export async function searchProfiles(
  queryRaw: string,
  myUserId: string
): Promise<{ results: PlayerProfile[]; error?: string }> {
  const cleaned = queryRaw.trim().replace(/[%_,()]/g, '');
  if (cleaned.length < 2) return { results: [] };

  // Normalize friend code (accept both "FFX482" and "FFX-482")
  const upperRaw = cleaned.toUpperCase();
  const normalizedCode =
    /^[A-Z0-9]{6}$/.test(upperRaw)
      ? `${upperRaw.slice(0, 3)}-${upperRaw.slice(3)}`
      : upperRaw;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, friend_code, kills, wins, created_at')
    .neq('id', myUserId)
    .or(
      `friend_code.eq.${normalizedCode},friend_code.ilike.%${upperRaw}%,username.ilike.%${cleaned}%`
    )
    .limit(10);

  if (error) {
    return { results: [], error: error.message };
  }
  const list = (data || []) as PlayerProfile[];
  // Rank exact ID match first
  list.sort((a, b) => {
    const aExact = a.friend_code.toUpperCase() === normalizedCode ? 0 : 1;
    const bExact = b.friend_code.toUpperCase() === normalizedCode ? 0 : 1;
    return aExact - bExact;
  });
  return { results: list };
}

export async function fetchFriends(
  myUserId: string,
  onlineMap: Map<string, { roomCode?: string | null }>
): Promise<{ friends: FriendEntry[]; schemaMissing: boolean; error?: string }> {
  const { data, error } = await supabase
    .from('friendships')
    .select(
      `id, requester_id, addressee_id, status, created_at,
       requester:profiles!friendships_requester_id_fkey(id, username, friend_code, kills, wins),
       addressee:profiles!friendships_addressee_id_fkey(id, username, friend_code, kills, wins)`
    )
    .or(`requester_id.eq.${myUserId},addressee_id.eq.${myUserId}`)
    .neq('status', 'blocked');

  if (error) {
    return {
      friends: [],
      schemaMissing: isSchemaMissingError(error),
      error: error.message,
    };
  }

  const entries: FriendEntry[] = [];
  for (const row of (data || []) as unknown as FriendshipRecord[]) {
    const isRequester = row.requester_id === myUserId;
    const otherProfile = isRequester ? row.addressee : row.requester;
    if (!otherProfile) continue;
    const presence = onlineMap.get(otherProfile.id);
    entries.push({
      friendshipId: row.id,
      profile: otherProfile,
      status:
        row.status === 'accepted'
          ? 'accepted'
          : isRequester
          ? 'outgoing'
          : 'incoming',
      online: Boolean(presence),
      roomCode: presence?.roomCode || null,
    });
  }

  entries.sort((a, b) => {
    const order = { incoming: 0, accepted: 1, outgoing: 2 };
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    if (a.online !== b.online) return a.online ? -1 : 1;
    return a.profile.username.localeCompare(b.profile.username);
  });

  return { friends: entries, schemaMissing: false };
}

export async function sendFriendRequest(
  myUserId: string,
  targetUserId: string
): Promise<{ ok: boolean; error?: string }> {
  const { data: existing } = await supabase
    .from('friendships')
    .select('id, status')
    .or(
      `and(requester_id.eq.${myUserId},addressee_id.eq.${targetUserId}),and(requester_id.eq.${targetUserId},addressee_id.eq.${myUserId})`
    )
    .maybeSingle();

  if (existing) {
    return {
      ok: false,
      error:
        existing.status === 'accepted'
          ? 'Already on your friends list.'
          : 'Friend request already pending.',
    };
  }

  const { error } = await supabase.from('friendships').insert({
    requester_id: myUserId,
    addressee_id: targetUserId,
    status: 'pending',
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function respondFriendRequest(
  friendshipId: string,
  accept: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (accept) {
    const { error } = await supabase
      .from('friendships')
      .update({ status: 'accepted' })
      .eq('id', friendshipId);
    return error ? { ok: false, error: error.message } : { ok: true };
  }
  const { error } = await supabase
    .from('friendships')
    .delete()
    .eq('id', friendshipId);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function upsertRoomRecord(
  roomCode: string,
  hostId: string,
  mode: GameMode,
  status: 'waiting' | 'matchmaking' | 'playing' | 'finished'
): Promise<void> {
  try {
    await supabase.from('rooms').upsert(
      {
        room_code: roomCode.toUpperCase(),
        host_id: hostId,
        mode,
        status,
        max_players: mode === '4v4' ? 8 : 4,
      },
      { onConflict: 'room_code' }
    );
  } catch {
    // Non-fatal if schema update not yet applied; Realtime room still works
  }
}

export async function recordMatchStats(
  kills: number,
  won: boolean
): Promise<PlayerProfile | null> {
  try {
    const { data, error } = await supabase.rpc('record_match_stats', {
      p_kills: kills,
      p_won: won,
    });
    if (!error && data) return data as PlayerProfile;
  } catch {
    // Ignore if RPC not yet deployed
  }
  return null;
}

export async function sendSquadInvite(
  targetUserId: string,
  invite: RoomInvite
): Promise<boolean> {
  const ch = supabase.channel(`invites:${targetUserId}`);
  return new Promise((resolve) => {
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        supabase.removeChannel(ch);
        resolve(false);
      }
    }, 3500);

    ch.subscribe(async (status) => {
      if (status === 'SUBSCRIBED' && !settled) {
        settled = true;
        window.clearTimeout(timeout);
        await ch.send({
          type: 'broadcast',
          event: 'room:invite',
          payload: invite,
        });
        window.setTimeout(() => supabase.removeChannel(ch), 300);
        resolve(true);
      }
    });
  });
}

export interface RoomCallbacks {
  onSquadChange: (members: SquadMember[]) => void;
  onModeChange: (mode: GameMode) => void;
  onMatchStart: (payload: MatchStartPayload) => void;
  onPlayerState: (state: PlayerNetState) => void;
  onShoot: (ev: ShootEvent) => void;
  onHit: (ev: HitEvent) => void;
  onKill: (ev: KillEvent) => void;
  onRespawn: (ev: RespawnEvent) => void;
  onMatchEnd: (payload: MatchEndPayload) => void;
  onConnectionChange: (connected: boolean) => void;
}

export class RealtimeRoomClient {
  private channel: RealtimeChannel | null = null;
  private localMeta: SquadMember | null = null;
  private roomCode = '';
  private callbacks: RoomCallbacks;
  private lastStateSentAt = 0;

  constructor(callbacks: RoomCallbacks) {
    this.callbacks = callbacks;
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public async join(roomCodeRaw: string, member: SquadMember): Promise<void> {
    this.leave();
    const roomCode = roomCodeRaw.trim().toUpperCase();
    this.roomCode = roomCode;
    this.localMeta = member;

    const channel = supabase.channel(`room:${roomCode}`, {
      config: {
        broadcast: { self: false },
        presence: { key: member.id },
      },
    });

    this.channel = channel;

    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState<SquadMember>();
      const list: SquadMember[] = [];
      for (const key of Object.keys(state)) {
        const entries = state[key];
        if (entries && entries.length > 0) {
          list.push(entries[entries.length - 1]);
        }
      }
      list.sort((a, b) => a.joinedAt - b.joinedAt);
      this.callbacks.onSquadChange(list.slice(0, 8));
    });

    channel.on('broadcast', { event: 'match:config' }, ({ payload }) => {
      if (payload?.mode === '2v2' || payload?.mode === '4v4' || payload?.mode === 'ffa') {
        this.callbacks.onModeChange(payload.mode);
      }
    });

    channel.on('broadcast', { event: 'match:start' }, ({ payload }) => {
      if (payload) this.callbacks.onMatchStart(payload as MatchStartPayload);
    });

    channel.on('broadcast', { event: 'player:state' }, ({ payload }) => {
      if (payload) this.callbacks.onPlayerState(payload as PlayerNetState);
    });

    channel.on('broadcast', { event: 'player:shoot' }, ({ payload }) => {
      if (payload) this.callbacks.onShoot(payload as ShootEvent);
    });

    channel.on('broadcast', { event: 'player:hit' }, ({ payload }) => {
      if (payload) this.callbacks.onHit(payload as HitEvent);
    });

    channel.on('broadcast', { event: 'player:kill' }, ({ payload }) => {
      if (payload) this.callbacks.onKill(payload as KillEvent);
    });

    channel.on('broadcast', { event: 'player:respawn' }, ({ payload }) => {
      if (payload) this.callbacks.onRespawn(payload as RespawnEvent);
    });

    channel.on('broadcast', { event: 'match:end' }, ({ payload }) => {
      if (payload) this.callbacks.onMatchEnd(payload as MatchEndPayload);
    });

    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        this.callbacks.onConnectionChange(true);
        if (this.localMeta) {
          await channel.track(this.localMeta);
        }
      } else if (
        status === 'CHANNEL_ERROR' ||
        status === 'CLOSED' ||
        status === 'TIMED_OUT'
      ) {
        this.callbacks.onConnectionChange(false);
      }
    });
  }

  public async updateMember(patch: Partial<SquadMember>): Promise<void> {
    if (!this.channel || !this.localMeta) return;
    this.localMeta = { ...this.localMeta, ...patch };
    await this.channel.track(this.localMeta);
  }

  public broadcastMode(mode: GameMode): void {
    this.channel?.send({
      type: 'broadcast',
      event: 'match:config',
      payload: { mode },
    });
  }

  public broadcastMatchStart(payload: MatchStartPayload): void {
    this.channel?.send({
      type: 'broadcast',
      event: 'match:start',
      payload,
    });
  }

  public broadcastStateThrottled(state: PlayerNetState): void {
    if (!this.channel) return;
    const now = performance.now();
    if (now - this.lastStateSentAt < 55) return;
    this.lastStateSentAt = now;
    this.channel.send({
      type: 'broadcast',
      event: 'player:state',
      payload: state,
    });
  }

  public broadcastShoot(ev: ShootEvent): void {
    this.channel?.send({
      type: 'broadcast',
      event: 'player:shoot',
      payload: ev,
    });
  }

  public broadcastHit(ev: HitEvent): void {
    this.channel?.send({
      type: 'broadcast',
      event: 'player:hit',
      payload: ev,
    });
  }

  public broadcastKill(ev: KillEvent): void {
    this.channel?.send({
      type: 'broadcast',
      event: 'player:kill',
      payload: ev,
    });
  }

  public broadcastRespawn(ev: RespawnEvent): void {
    this.channel?.send({
      type: 'broadcast',
      event: 'player:respawn',
      payload: ev,
    });
  }

  public broadcastMatchEnd(payload: MatchEndPayload): void {
    this.channel?.send({
      type: 'broadcast',
      event: 'match:end',
      payload,
    });
  }

  public leave(): void {
    if (this.channel) {
      supabase.removeChannel(this.channel);
      this.channel = null;
    }
    this.roomCode = '';
    this.localMeta = null;
    this.callbacks.onConnectionChange(false);
  }
}

/**
 * Real-time global matchmaking queue over Supabase Realtime Presence & Broadcast.
 * Groups stay together on the same team whenever possible.
 */
export class MatchmakingClient {
  private channel: RealtimeChannel | null = null;
  private mode: GameMode = '2v2';
  private launched = false;

  public join(
    mode: GameMode,
    tickets: MatchmakingTicket[],
    onQueueUpdate: (players: MatchmakingTicket[]) => void,
    onMatchFound: (payload: MatchStartPayload) => void
  ): void {
    this.leave();
    this.mode = mode;
    this.launched = false;

    const channel = supabase.channel(`matchmaking:${mode}`, {
      config: {
        broadcast: { self: true },
        presence: { key: tickets[0]?.id || 'anon' },
      },
    });
    this.channel = channel;

    const target = getModeTargetCount(mode);

    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState<{ tickets: MatchmakingTicket[] }>();
      const all: MatchmakingTicket[] = [];
      const seen = new Set<string>();
      for (const key of Object.keys(state)) {
        const entries = state[key];
        if (!entries || entries.length === 0) continue;
        const latest = entries[entries.length - 1];
        for (const t of latest.tickets || []) {
          if (!seen.has(t.id)) {
            seen.add(t.id);
            all.push(t);
          }
        }
      }
      all.sort((a, b) => a.queuedAt - b.queuedAt);
      onQueueUpdate(all);

      // Earliest player coordinates the match launch when queue fills
      if (
        !this.launched &&
        all.length >= target &&
        tickets.some((t) => t.id === all[0].id)
      ) {
        this.launched = true;
        const selected = all.slice(0, target);
        const payload = buildMatchPayloadFromTickets(mode, selected);
        channel.send({
          type: 'broadcast',
          event: 'match:found',
          payload,
        });
      }
    });

    channel.on('broadcast', { event: 'match:found' }, ({ payload }) => {
      if (!payload) return;
      const p = payload as MatchStartPayload;
      const isInMatch = p.roster.some((r) => tickets.some((t) => t.id === r.id));
      if (isInMatch && !this.launched) {
        this.launched = true;
        onMatchFound(p);
      } else if (isInMatch) {
        onMatchFound(p);
      }
    });

    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({ tickets });
      }
    });
  }

  public launchNow(tickets: MatchmakingTicket[]): MatchStartPayload {
    const payload = buildMatchPayloadFromTickets(this.mode, tickets);
    this.launched = true;
    this.channel?.send({
      type: 'broadcast',
      event: 'match:found',
      payload,
    });
    return payload;
  }

  public leave(): void {
    if (this.channel) {
      supabase.removeChannel(this.channel);
      this.channel = null;
    }
    this.launched = false;
  }
}

export function buildMatchPayloadFromTickets(
  mode: GameMode,
  tickets: MatchmakingTicket[]
): MatchStartPayload {
  // Keep players sharing the same groupId together on the same team
  const groupTeams = new Map<string, TeamId>();
  let alphaCount = 0;
  let bravoCount = 0;

  const roster = tickets.map((t, idx) => {
    let team: TeamId = 'solo';
    if (mode !== 'ffa') {
      const existing = groupTeams.get(t.groupId);
      if (existing) {
        team = existing;
      } else {
        team = alphaCount <= bravoCount ? 'alpha' : 'bravo';
        groupTeams.set(t.groupId, team);
      }
      if (team === 'alpha') alphaCount += 1;
      else bravoCount += 1;
    }
    return {
      id: t.id,
      username: t.username,
      team,
      outfitId: t.outfitId,
      weaponSkin: t.weaponSkin,
      spawnIndex: idx,
    };
  });

  const roomCode = `MM${generateRoomCode().slice(0, 4)}`;
  return {
    matchId: `mm_${Date.now().toString(36)}`,
    roomCode,
    mode,
    durationSec: mode === '4v4' ? 240 : 180,
    scoreLimit: getModeScoreLimit(mode),
    startedAt: Date.now(),
    isPractice: false,
    roster,
  };
}

export function subscribeGlobalPresence(
  userId: string,
  username: string,
  onSync: (onlineMap: Map<string, { username: string; roomCode?: string | null }>) => void
): {
  updateRoom: (roomCode: string | null) => void;
  unsubscribe: () => void;
} {
  const channel = supabase.channel('lobby:presence', {
    config: { presence: { key: userId } },
  });

  let currentRoom: string | null = null;

  channel.on('presence', { event: 'sync' }, () => {
    const state = channel.presenceState<{ username: string; roomCode?: string | null }>();
    const map = new Map<string, { username: string; roomCode?: string | null }>();
    for (const key of Object.keys(state)) {
      const entries = state[key];
      if (entries && entries.length > 0) {
        map.set(key, entries[entries.length - 1]);
      }
    }
    onSync(map);
  });

  channel.subscribe(async (status) => {
    if (status === 'SUBSCRIBED') {
      await channel.track({ username, roomCode: currentRoom });
    }
  });

  return {
    updateRoom: (roomCode: string | null) => {
      currentRoom = roomCode;
      channel.track({ username, roomCode: currentRoom });
    },
    unsubscribe: () => {
      supabase.removeChannel(channel);
    },
  };
}

export function subscribeInvites(
  userId: string,
  onInvite: (invite: RoomInvite) => void
): () => void {
  const channel = supabase.channel(`invites:${userId}`);
  channel.on('broadcast', { event: 'room:invite' }, ({ payload }) => {
    if (payload?.roomCode) {
      onInvite(payload as RoomInvite);
    }
  });
  channel.subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

export function teamDisplayName(team: TeamId): string {
  if (team === 'alpha') return 'Alpha';
  if (team === 'bravo') return 'Bravo';
  return 'Solo';
}
