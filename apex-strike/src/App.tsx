import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Check, Loader2, X } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { GameHud, ResultsOverlay } from './components/GameHud';
import { LobbyScreen } from './components/LobbyScreen';
import { MatchmakingOverlay } from './components/MatchmakingOverlay';
import { OutfitDrawer } from './components/OutfitDrawer';
import { ProfileModal } from './components/ProfileModal';
import { SetupGuideModal } from './components/SetupGuideModal';
import { TouchControls } from './components/TouchControls';
import { supabase } from './config/supabase';
import { FpsGameEngine } from './game/engine';
import type { OutfitId, WeaponSkinId } from './game/outfits';
import type {
  AppScreen,
  FriendEntry,
  GameMode,
  HudSnapshot,
  MatchEndPayload,
  MatchStartPayload,
  MatchmakingTicket,
  MobileInputState,
  PlayerProfile,
  RoomInvite,
  SquadMember,
  TeamId,
} from './game/types';
import {
  MatchmakingClient,
  RealtimeRoomClient,
  fetchFriends,
  fetchMyProfile,
  generateRoomCode,
  getModeScoreLimit,
  recordMatchStats,
  respondFriendRequest,
  searchProfiles,
  sendFriendRequest,
  sendSquadInvite,
  subscribeGlobalPresence,
  subscribeInvites,
  updatePlayerLoadout,
  upsertRoomRecord,
} from './lib/multiplayer';
import { SquadVoiceChat, type VoiceStateSnapshot } from './lib/voiceChat';

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  maxHp: 100,
  ammo: 30,
  reserveAmmo: 120,
  maxMag: 30,
  isReloading: false,
  reloadProgress: 0,
  isAds: false,
  isCrouching: false,
  isSprinting: false,
  alive: true,
  respawnTimer: 0,
  pointerLocked: false,
  kills: 0,
  deaths: 0,
  timeRemaining: 180,
  alphaScore: 0,
  bravoScore: 0,
  scoreLimit: 10,
  mode: '2v2',
  isPractice: false,
  hitMarkerSeq: 0,
  hitMarkerHeadshot: false,
  hitMarkerKill: false,
  damageFlashSeq: 0,
  damageAngle: 0,
  killFeed: [],
  scoreboard: [],
  nameplates: [],
  spreadFactor: 0,
};

const INITIAL_VOICE: VoiceStateSnapshot = {
  joined: false,
  muted: false,
  deafened: false,
  error: null,
  speakingIds: [],
  connectedPeers: [],
};

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FpsGameEngine | null>(null);
  const roomRef = useRef<RealtimeRoomClient | null>(null);
  const voiceRef = useRef<SquadVoiceChat | null>(null);
  const mmRef = useRef<MatchmakingClient | null>(null);
  const presenceCtrlRef = useRef<{
    updateRoom: (roomCode: string | null) => void;
    unsubscribe: () => void;
  } | null>(null);
  const onlineMapRef = useRef<Map<string, { username: string; roomCode?: string | null }>>(
    new Map()
  );

  const [booting, setBooting] = useState(true);
  const [screen, setScreen] = useState<AppScreen>('auth');
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [schemaMissing, setSchemaMissing] = useState(false);

  // Loadout State
  const [outfitId, setOutfitId] = useState<OutfitId>(
    () => (localStorage.getItem('apex_outfit') as OutfitId) || 'vanguard'
  );
  const [weaponSkin, setWeaponSkin] = useState<WeaponSkinId>(
    () => (localStorage.getItem('apex_skin') as WeaponSkinId) || 'steel'
  );
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [outfitDrawerOpen, setOutfitDrawerOpen] = useState(false);

  // Lobby & Social State
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomConnected, setRoomConnected] = useState(false);
  const [mode, setMode] = useState<GameMode>('2v2');
  const [squad, setSquad] = useState<SquadMember[]>([]);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [searchResults, setSearchResults] = useState<PlayerProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [incomingInvite, setIncomingInvite] = useState<RoomInvite | null>(null);

  // Voice Chat State
  const [voiceState, setVoiceState] = useState<VoiceStateSnapshot>(INITIAL_VOICE);

  // Matchmaking State
  const [mmActive, setMmActive] = useState(false);
  const [mmElapsed, setMmElapsed] = useState(0);
  const [mmQueue, setMmQueue] = useState<MatchmakingTicket[]>([]);

  // Match & HUD State
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [matchResult, setMatchResult] = useState<MatchEndPayload | null>(null);
  const [muted, setMuted] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => detectTouchDevice());
  const [setupOpen, setSetupOpen] = useState(false);

  const profileRef = useRef<PlayerProfile | null>(null);
  const screenRef = useRef<AppScreen>('auth');
  const modeRef = useRef<GameMode>('2v2');
  const roomCodeRef = useRef<string | null>(null);
  const squadRef = useRef<SquadMember[]>([]);
  const outfitRef = useRef<OutfitId>(outfitId);
  const skinRef = useRef<WeaponSkinId>(weaponSkin);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);
  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    roomCodeRef.current = roomCode;
  }, [roomCode]);
  useEffect(() => {
    squadRef.current = squad;
  }, [squad]);
  useEffect(() => {
    outfitRef.current = outfitId;
  }, [outfitId]);
  useEffect(() => {
    skinRef.current = weaponSkin;
  }, [weaponSkin]);

  // Mount Three.js FPS Engine ONCE
  useEffect(() => {
    if (!mountRef.current) return;

    const engine = new FpsGameEngine(mountRef.current, {
      onHudUpdate: (snap) => setHud(snap),
      onBroadcastState: (st) => roomRef.current?.broadcastStateThrottled(st),
      onBroadcastShoot: (ev) => roomRef.current?.broadcastShoot(ev),
      onBroadcastHit: (ev) => roomRef.current?.broadcastHit(ev),
      onBroadcastKill: (ev) => roomRef.current?.broadcastKill(ev),
      onBroadcastRespawn: (ev) => roomRef.current?.broadcastRespawn(ev),
      onMatchEnd: (payload) => {
        roomRef.current?.broadcastMatchEnd(payload);
        handleFinishMatch(payload);
      },
    });
    engineRef.current = engine;
    engine.setTouchMode(detectTouchDevice());

    const voice = new SquadVoiceChat((snap) => setVoiceState(snap));
    voiceRef.current = voice;

    mmRef.current = new MatchmakingClient();

    return () => {
      voice.leave();
      mmRef.current?.leave();
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep 3D Lobby Showcase synchronized with screen, outfit, weapon skin & squad lineup
  useEffect(() => {
    engineRef.current?.setLobbyShowcase(
      screen === 'lobby',
      profile?.id || 'local',
      outfitId,
      weaponSkin,
      squad
    );
  }, [screen, profile?.id, outfitId, weaponSkin, squad]);

  useEffect(() => {
    engineRef.current?.setTouchMode(touchEnabled);
  }, [touchEnabled]);

  useEffect(() => {
    engineRef.current?.setMuted(muted);
  }, [muted]);

  // Matchmaking elapsed seconds timer
  useEffect(() => {
    if (!mmActive) {
      setMmElapsed(0);
      return;
    }
    const id = window.setInterval(() => setMmElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [mmActive]);

  const handleFinishMatch = useCallback(async (payload: MatchEndPayload) => {
    engineRef.current?.stopMatch();
    setMatchResult(payload);
    setScreen('results');

    const p = profileRef.current;
    if (p && !payload.reason.includes('practice')) {
      const myScore = payload.scores.find((s) => s.id === p.id);
      const won =
        payload.mode !== 'ffa'
          ? Boolean(myScore && payload.winnerTeam === myScore.team)
          : payload.winnerId === p.id;
      const updated = await recordMatchStats(myScore?.kills ?? 0, won);
      if (updated) {
        setProfile((prev) => ({
          ...updated,
          outfit_id: prev?.outfit_id || outfitRef.current,
          weapon_skin: prev?.weapon_skin || skinRef.current,
        }));
      }
      if (roomCodeRef.current && squadRef.current[0]?.id === p.id) {
        upsertRoomRecord(roomCodeRef.current, p.id, payload.mode, 'waiting');
      }
    }
  }, []);

  const startLocalEngineMatch = useCallback(async (payload: MatchStartPayload) => {
    const p = profileRef.current;
    const localId = p?.id || 'guest-range';
    const localName = p?.username || 'Operator';
    const myEntry = payload.roster.find((r) => r.id === localId);
    const localTeam: TeamId = myEntry?.team || (payload.mode !== 'ffa' ? 'alpha' : 'solo');
    const isHost =
      Boolean(payload.isPractice) ||
      Boolean(p && payload.roster.length > 0 && payload.roster[0].id === p.id) ||
      Boolean(p && squadRef.current.length > 0 && squadRef.current[0].id === p.id);

    // If matchmaking placed players into a fresh roomCode, join it for real-time combat sync
    if (!payload.isPractice && payload.roomCode && p && roomCodeRef.current !== payload.roomCode) {
      setRoomCode(payload.roomCode);
      await roomRef.current?.join(payload.roomCode, {
        id: p.id,
        username: p.username,
        friendCode: p.friend_code,
        outfitId: outfitRef.current,
        weaponSkin: skinRef.current,
        team: localTeam,
        ready: true,
        isHost,
        joinedAt: Date.now(),
      });
    }

    setMmActive(false);
    mmRef.current?.leave();
    setProfileModalOpen(false);
    setOutfitDrawerOpen(false);
    setMatchResult(null);
    setScreen('playing');
    engineRef.current?.startMatch(payload, localId, localName, localTeam, isHost);
  }, []);

  // Initialize Realtime Room Client ONCE
  useEffect(() => {
    const client = new RealtimeRoomClient({
      onSquadChange: (members) => setSquad(members),
      onModeChange: (nextMode) => setMode(nextMode),
      onMatchStart: (payload) => startLocalEngineMatch(payload),
      onPlayerState: (st) => engineRef.current?.applyRemoteState(st),
      onShoot: (ev) => engineRef.current?.applyRemoteShoot(ev),
      onHit: (ev) => engineRef.current?.applyRemoteHit(ev),
      onKill: (ev) => engineRef.current?.applyKillEvent(ev),
      onRespawn: (ev) => engineRef.current?.applyRemoteRespawn(ev),
      onMatchEnd: (payload) => handleFinishMatch(payload),
      onConnectionChange: (connected) => setRoomConnected(connected),
    });
    roomRef.current = client;

    return () => {
      client.leave();
      roomRef.current = null;
    };
  }, [handleFinishMatch, startLocalEngineMatch]);

  const refreshFriends = useCallback(async (uid: string) => {
    const res = await fetchFriends(uid, onlineMapRef.current);
    if (res.schemaMissing) setSchemaMissing(true);
    setFriends(res.friends);
  }, []);

  const loadAuthenticatedUser = useCallback(
    async (uid: string) => {
      setUserId(uid);
      const res = await fetchMyProfile(uid);
      setSchemaMissing(res.schemaMissing);
      if (res.profile) {
        setProfile(res.profile);
        if (res.profile.outfit_id) setOutfitId(res.profile.outfit_id as OutfitId);
        if (res.profile.weapon_skin) setWeaponSkin(res.profile.weapon_skin as WeaponSkinId);
        setScreen((prev) => (prev === 'playing' || prev === 'results' ? prev : 'lobby'));
        refreshFriends(uid);
      } else {
        setProfile(null);
        setScreen((prev) => (prev === 'playing' ? prev : 'profile-setup'));
      }
    },
    [refreshFriends]
  );

  // Supabase Auth session bootstrap
  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session?.user?.id) {
        loadAuthenticatedUser(data.session.user.id).finally(() => setBooting(false));
      } else {
        setBooting(false);
        setScreen('auth');
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (session?.user?.id) {
        loadAuthenticatedUser(session.user.id);
      } else {
        setUserId(null);
        setProfile(null);
        setFriends([]);
        setRoomCode(null);
        setSquad([]);
        roomRef.current?.leave();
        voiceRef.current?.leave();
        setScreen((prev) => (prev === 'playing' ? prev : 'auth'));
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadAuthenticatedUser]);

  // Global Presence + Direct Invites subscription
  useEffect(() => {
    if (!profile) return;

    const pres = subscribeGlobalPresence(profile.id, profile.username, (map) => {
      onlineMapRef.current = map;
      refreshFriends(profile.id);
    });
    presenceCtrlRef.current = pres;

    const unsubInvites = subscribeInvites(profile.id, (invite) => {
      if (screenRef.current === 'playing') return;
      setIncomingInvite(invite);
    });

    return () => {
      pres.unsubscribe();
      presenceCtrlRef.current = null;
      unsubInvites();
    };
  }, [profile, refreshFriends]);

  useEffect(() => {
    if (!profile || screen !== 'lobby') return;
    const id = window.setInterval(() => {
      refreshFriends(profile.id);
    }, 12000);
    return () => window.clearInterval(id);
  }, [profile, screen, refreshFriends]);

  const handleSelectOutfit = useCallback(
    (nextId: OutfitId) => {
      setOutfitId(nextId);
      roomRef.current?.updateMember({ outfitId: nextId });
      if (profile) {
        updatePlayerLoadout(profile.id, nextId, skinRef.current);
      }
    },
    [profile]
  );

  const handleSelectWeaponSkin = useCallback(
    (nextSkin: WeaponSkinId) => {
      setWeaponSkin(nextSkin);
      roomRef.current?.updateMember({ weaponSkin: nextSkin });
      if (profile) {
        updatePlayerLoadout(profile.id, outfitRef.current, nextSkin);
      }
    },
    [profile]
  );

  const handleJoinRoom = useCallback(
    async (codeRaw: string, isHost = false) => {
      if (!profile) return;
      const code = codeRaw.trim().toUpperCase();
      setRoomCode(code);
      presenceCtrlRef.current?.updateRoom(code);

      const member: SquadMember = {
        id: profile.id,
        username: profile.username,
        friendCode: profile.friend_code,
        outfitId: outfitRef.current,
        weaponSkin: skinRef.current,
        team: isHost ? 'alpha' : squadRef.current.length % 2 === 1 ? 'bravo' : 'alpha',
        ready: isHost,
        isHost,
        joinedAt: Date.now(),
      };

      await roomRef.current?.join(code, member);
      if (isHost) {
        upsertRoomRecord(code, profile.id, modeRef.current, 'waiting');
      }
    },
    [profile]
  );

  const handleCreateRoom = useCallback(() => {
    const code = generateRoomCode();
    handleJoinRoom(code, true);
  }, [handleJoinRoom]);

  const handleLeaveRoom = useCallback(() => {
    voiceRef.current?.leave();
    roomRef.current?.leave();
    setRoomCode(null);
    setRoomConnected(false);
    setSquad([]);
    presenceCtrlRef.current?.updateRoom(null);
  }, []);

  const handleChangeMode = useCallback(
    (nextMode: GameMode) => {
      setMode(nextMode);
      roomRef.current?.broadcastMode(nextMode);
      if (profile && roomCode) {
        upsertRoomRecord(roomCode, profile.id, nextMode, 'waiting');
      }
    },
    [profile, roomCode]
  );

  const handleChangeTeam = useCallback((team: TeamId) => {
    roomRef.current?.updateMember({ team });
  }, []);

  const handleToggleReady = useCallback(() => {
    if (!profile) return;
    const me = squadRef.current.find((m) => m.id === profile.id);
    roomRef.current?.updateMember({ ready: !me?.ready });
  }, [profile]);

  const buildCurrentTickets = useCallback((): MatchmakingTicket[] => {
    const p = profileRef.current;
    if (!p) return [];
    const groupId = roomCodeRef.current || p.id;
    const list =
      squadRef.current.length > 0
        ? squadRef.current
        : [
            {
              id: p.id,
              username: p.username,
              friendCode: p.friend_code,
              outfitId: outfitRef.current,
              weaponSkin: skinRef.current,
              team: 'alpha' as TeamId,
              ready: true,
              isHost: true,
              joinedAt: Date.now(),
            },
          ];

    return list.map((m) => ({
      id: m.id,
      username: m.username,
      friendCode: m.friendCode,
      outfitId: m.outfitId,
      weaponSkin: m.weaponSkin,
      groupId,
      queuedAt: Date.now(),
    }));
  }, []);

  const handleStartMatchmaking = useCallback(() => {
    const tickets = buildCurrentTickets();
    if (tickets.length === 0) return;
    setMmQueue(tickets);
    setMmActive(true);
    mmRef.current?.join(
      modeRef.current,
      tickets,
      (all) => setMmQueue(all),
      (payload) => {
        roomRef.current?.broadcastMatchStart(payload);
        startLocalEngineMatch(payload);
      }
    );
  }, [buildCurrentTickets, startLocalEngineMatch]);

  const handleCancelMatchmaking = useCallback(() => {
    mmRef.current?.leave();
    setMmActive(false);
    setMmQueue([]);
  }, []);

  const handleLaunchMatchmakingNow = useCallback(() => {
    const tickets = mmQueue.length > 0 ? mmQueue : buildCurrentTickets();
    if (tickets.length === 0) return;
    const payload = mmRef.current?.launchNow(tickets);
    if (payload) {
      roomRef.current?.broadcastMatchStart(payload);
      startLocalEngineMatch(payload);
    }
  }, [mmQueue, buildCurrentTickets, startLocalEngineMatch]);

  const handleStartPrivateMatch = useCallback(() => {
    if (!profile) return;
    const currentSquad =
      squadRef.current.length > 0
        ? squadRef.current
        : [
            {
              id: profile.id,
              username: profile.username,
              friendCode: profile.friend_code,
              outfitId: outfitRef.current,
              weaponSkin: skinRef.current,
              team: 'alpha' as TeamId,
              ready: true,
              isHost: true,
              joinedAt: Date.now(),
            },
          ];

    const payload: MatchStartPayload = {
      matchId: `m_${Date.now().toString(36)}`,
      roomCode: roomCode || undefined,
      mode: modeRef.current,
      durationSec: modeRef.current === '4v4' ? 240 : 180,
      scoreLimit: getModeScoreLimit(modeRef.current),
      startedAt: Date.now(),
      isPractice: false,
      roster: currentSquad.map((m, idx) => ({
        id: m.id,
        username: m.username,
        team: modeRef.current === 'ffa' ? 'solo' : m.team,
        outfitId: m.outfitId,
        weaponSkin: m.weaponSkin,
        spawnIndex: idx,
      })),
    };

    roomRef.current?.broadcastMatchStart(payload);
    if (roomCode) {
      upsertRoomRecord(roomCode, profile.id, modeRef.current, 'playing');
    }
    startLocalEngineMatch(payload);
  }, [profile, roomCode, startLocalEngineMatch]);

  const handleStartPractice = useCallback(() => {
    const p = profileRef.current;
    const payload: MatchStartPayload = {
      matchId: `prac_${Date.now()}`,
      mode: 'ffa',
      durationSec: 999,
      scoreLimit: 99,
      startedAt: Date.now(),
      isPractice: true,
      roster: [
        {
          id: p?.id || 'guest-range',
          username: p?.username || 'Operator',
          team: 'alpha',
          outfitId: outfitRef.current,
          weaponSkin: skinRef.current,
          spawnIndex: 0,
        },
      ],
    };
    startLocalEngineMatch(payload);
  }, [startLocalEngineMatch]);

  const handleLeaveMatch = useCallback(() => {
    engineRef.current?.stopMatch();
    setMatchResult(null);
    setScreen(profile ? 'lobby' : 'auth');
  }, [profile]);

  const handleToggleVoiceJoin = useCallback(async () => {
    if (!profile || !roomCode) return;
    if (voiceState.joined) {
      voiceRef.current?.leave();
    } else {
      await voiceRef.current?.join(roomCode, profile.id);
    }
  }, [profile, roomCode, voiceState.joined]);

  const handleToggleInGameMic = useCallback(async () => {
    if (!profile || !roomCode) return;
    if (!voiceState.joined) {
      await voiceRef.current?.join(roomCode, profile.id);
    } else {
      voiceRef.current?.toggleMute();
    }
  }, [profile, roomCode, voiceState.joined]);

  const handleSearch = useCallback(
    async (q: string) => {
      if (!profile) return;
      setSearching(true);
      try {
        const res = await searchProfiles(q, profile.id);
        setSearchResults(res.results);
      } finally {
        setSearching(false);
      }
    },
    [profile]
  );

  const handleSendFriendRequest = useCallback(
    async (targetId: string) => {
      if (!profile) return { ok: false, error: 'Sign in first.' };
      const res = await sendFriendRequest(profile.id, targetId);
      if (res.ok) refreshFriends(profile.id);
      return res;
    },
    [profile, refreshFriends]
  );

  const handleRespondFriend = useCallback(
    async (friendshipId: string, accept: boolean) => {
      if (!profile) return;
      await respondFriendRequest(friendshipId, accept);
      refreshFriends(profile.id);
    },
    [profile, refreshFriends]
  );

  const handleInviteFriend = useCallback(
    async (friendId: string): Promise<boolean> => {
      if (!profile || !roomCode) return false;
      return sendSquadInvite(friendId, {
        id: `inv_${Date.now()}`,
        roomCode,
        fromId: profile.id,
        fromUsername: profile.username,
        mode: modeRef.current,
        sentAt: Date.now(),
      });
    },
    [profile, roomCode]
  );

  const handleSignOut = useCallback(async () => {
    handleLeaveRoom();
    handleCancelMatchmaking();
    await supabase.auth.signOut();
    setProfile(null);
    setUserId(null);
    setScreen('auth');
  }, [handleLeaveRoom, handleCancelMatchmaking]);

  const handleMobileInput = useCallback((patch: Partial<MobileInputState>) => {
    engineRef.current?.setMobileInput(patch);
  }, []);

  const handleLookDelta = useCallback((dx: number, dy: number) => {
    engineRef.current?.applyTouchLook(dx, dy);
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0b0e14]">
      {/* Isolated Fullscreen WebGL Arena & Live 3D Showcase Canvas */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {booting && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b0e14]/85">
          <div className="flex items-center gap-2.5 text-sm text-slate-300">
            <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
            Loading Apex Strike...
          </div>
        </div>
      )}

      {!booting && (screen === 'auth' || screen === 'profile-setup') && (
        <AuthScreen
          mode={screen}
          userId={userId || undefined}
          schemaMissing={schemaMissing}
          onAuthenticated={() => {
            supabase.auth.getUser().then(({ data }) => {
              if (data.user?.id) loadAuthenticatedUser(data.user.id);
            });
          }}
          onProfileCreated={(p) => {
            setProfile(p);
            setSchemaMissing(false);
            setScreen('lobby');
            refreshFriends(p.id);
          }}
          onOpenSetup={() => setSetupOpen(true)}
          onStartPractice={handleStartPractice}
          onSignOut={handleSignOut}
        />
      )}

      {!booting && screen === 'lobby' && profile && (
        <>
          <LobbyScreen
            profile={profile}
            outfitId={outfitId}
            schemaMissing={schemaMissing}
            roomCode={roomCode}
            roomConnected={roomConnected}
            mode={mode}
            squad={squad}
            friends={friends}
            searchResults={searchResults}
            searching={searching}
            voiceState={voiceState}
            outfitDrawerOpen={outfitDrawerOpen}
            onRotateHero={(dx) => engineRef.current?.rotateLobbyHero(dx)}
            onOpenProfile={() => setProfileModalOpen(true)}
            onToggleOutfits={() => setOutfitDrawerOpen((v) => !v)}
            onSearch={handleSearch}
            onSendFriendRequest={handleSendFriendRequest}
            onRespondFriend={handleRespondFriend}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={(code) => handleJoinRoom(code, false)}
            onLeaveRoom={handleLeaveRoom}
            onChangeMode={handleChangeMode}
            onChangeTeam={handleChangeTeam}
            onToggleReady={handleToggleReady}
            onStartMatchmaking={handleStartMatchmaking}
            onStartPrivateMatch={handleStartPrivateMatch}
            onInviteFriend={handleInviteFriend}
            onToggleVoiceJoin={handleToggleVoiceJoin}
            onToggleMicMute={() => voiceRef.current?.toggleMute()}
            onToggleDeafen={() => voiceRef.current?.toggleDeafen()}
            onStartPractice={handleStartPractice}
            onOpenSetup={() => setSetupOpen(true)}
            onSignOut={handleSignOut}
          />

          <OutfitDrawer
            open={outfitDrawerOpen}
            outfitId={outfitId}
            weaponSkin={weaponSkin}
            onSelectOutfit={handleSelectOutfit}
            onSelectWeaponSkin={handleSelectWeaponSkin}
            onClose={() => setOutfitDrawerOpen(false)}
          />

          <ProfileModal
            open={profileModalOpen}
            profile={profile}
            outfitId={outfitId}
            weaponSkin={weaponSkin}
            onClose={() => setProfileModalOpen(false)}
            onOpenOutfits={() => setOutfitDrawerOpen(true)}
          />

          <MatchmakingOverlay
            active={mmActive}
            mode={mode}
            elapsedSec={mmElapsed}
            queuedPlayers={mmQueue}
            onCancel={handleCancelMatchmaking}
            onStartNow={handleLaunchMatchmakingNow}
          />
        </>
      )}

      {screen === 'playing' && (
        <>
          <GameHud
            hud={hud}
            muted={muted}
            touchEnabled={touchEnabled}
            voiceJoined={voiceState.joined}
            voiceMuted={voiceState.muted}
            onToggleVoiceMic={handleToggleInGameMic}
            onToggleMute={() => setMuted((m) => !m)}
            onToggleTouch={() => setTouchEnabled((t) => !t)}
            onRequestLock={() => engineRef.current?.requestPointerLock()}
            onLeaveMatch={handleLeaveMatch}
          />
          {touchEnabled && hud.alive && (
            <TouchControls
              onMoveInput={handleMobileInput}
              onLookDelta={handleLookDelta}
              onJump={() => engineRef.current?.triggerJump()}
              onReload={() => engineRef.current?.triggerReload()}
              onToggleCrouch={() => engineRef.current?.toggleCrouch()}
              isAds={hud.isAds}
              isCrouching={hud.isCrouching}
            />
          )}
        </>
      )}

      {screen === 'results' && matchResult && (
        <ResultsOverlay
          result={matchResult}
          onReturnLobby={() => {
            setMatchResult(null);
            setScreen(profile ? 'lobby' : 'auth');
          }}
        />
      )}

      {/* Incoming Friend Group Invite Banner */}
      {incomingInvite && screen !== 'playing' && (
        <div className="animate-modal-rise fixed top-16 right-4 z-40 hud-panel-strong flex w-80 items-center justify-between gap-3 rounded-xl border-amber-500/50 p-3.5 shadow-2xl">
          <div className="flex min-w-0 items-center gap-2.5">
            <Bell className="h-4 w-4 shrink-0 text-amber-400" />
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-white">
                {incomingInvite.fromUsername} invited you
              </div>
              <div className="text-[11px] text-slate-400">
                Group {incomingInvite.roomCode} ·{' '}
                {incomingInvite.mode === 'ffa' ? 'FFA' : incomingInvite.mode.toUpperCase()}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const code = incomingInvite.roomCode;
                setIncomingInvite(null);
                setMode(incomingInvite.mode);
                handleJoinRoom(code, false);
              }}
              aria-label="Accept invite"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400"
            >
              <Check className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setIncomingInvite(null)}
              aria-label="Decline invite"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-slate-300 hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <SetupGuideModal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        schemaMissing={schemaMissing}
      />
    </div>
  );
}
