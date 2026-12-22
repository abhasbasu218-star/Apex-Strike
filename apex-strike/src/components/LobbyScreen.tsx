import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crosshair,
  Database,
  Headphones,
  LogOut,
  Mic,
  MicOff,
  Play,
  Plus,
  Search,
  Send,
  Shield,
  Shirt,
  UserCheck,
  UserPlus,
  Users,
  VolumeX,
  X,
} from 'lucide-react';
import { getOutfitById, type OutfitId } from '../game/outfits';
import type {
  FriendEntry,
  GameMode,
  PlayerProfile,
  SquadMember,
  TeamId,
} from '../game/types';
import type { VoiceStateSnapshot } from '../lib/voiceChat';

interface LobbyScreenProps {
  profile: PlayerProfile;
  outfitId: OutfitId;
  schemaMissing: boolean;
  roomCode: string | null;
  roomConnected: boolean;
  mode: GameMode;
  squad: SquadMember[];
  friends: FriendEntry[];
  searchResults: PlayerProfile[];
  searching: boolean;
  voiceState: VoiceStateSnapshot;
  outfitDrawerOpen: boolean;
  onRotateHero: (dx: number) => void;
  onOpenProfile: () => void;
  onToggleOutfits: () => void;
  onSearch: (q: string) => void;
  onSendFriendRequest: (userId: string) => Promise<{ ok: boolean; error?: string }>;
  onRespondFriend: (friendshipId: string, accept: boolean) => Promise<void>;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onChangeMode: (mode: GameMode) => void;
  onChangeTeam: (team: TeamId) => void;
  onToggleReady: () => void;
  onStartMatchmaking: () => void;
  onStartPrivateMatch: () => void;
  onInviteFriend: (friendId: string) => Promise<boolean>;
  onToggleVoiceJoin: () => void;
  onToggleMicMute: () => void;
  onToggleDeafen: () => void;
  onStartPractice: () => void;
  onOpenSetup: () => void;
  onSignOut: () => void;
}

export function LobbyScreen({
  profile,
  outfitId,
  schemaMissing,
  roomCode,
  roomConnected,
  mode,
  squad,
  friends,
  searchResults,
  searching,
  voiceState,
  outfitDrawerOpen,
  onRotateHero,
  onOpenProfile,
  onToggleOutfits,
  onSearch,
  onSendFriendRequest,
  onRespondFriend,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onChangeMode,
  onChangeTeam,
  onToggleReady,
  onStartMatchmaking,
  onStartPrivateMatch,
  onInviteFriend,
  onToggleVoiceJoin,
  onToggleMicMute,
  onToggleDeafen,
  onStartPractice,
  onOpenSetup,
  onSignOut,
}: LobbyScreenProps) {
  const [joinCode, setJoinCode] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedRoom, setCopiedRoom] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());
  const [friendsOpen, setFriendsOpen] = useState(true);
  const dragActiveRef = useRef(false);
  const dragXRef = useRef(0);

  const outfit = getOutfitById(outfitId);
  const meInSquad = squad.find((m) => m.id === profile.id);
  const isHost = !roomCode || Boolean(meInSquad?.isHost || (squad.length > 0 && squad[0].id === profile.id));
  const friendIds = new Set(friends.map((f) => f.profile.id));

  const incomingFriends = friends.filter((f) => f.status === 'incoming');
  const activeFriends = friends.filter((f) => f.status === 'accepted');
  const outgoingFriends = friends.filter((f) => f.status === 'outgoing');

  const handleCopyRoomCode = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedRoom(true);
      window.setTimeout(() => setCopiedRoom(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleAddFriend = async (id: string) => {
    const res = await onSendFriendRequest(id);
    setFeedback(res.ok ? 'Friend request sent.' : res.error || 'Could not send request.');
    window.setTimeout(() => setFeedback(null), 2600);
  };

  const handleInvite = async (friendId: string) => {
    const ok = await onInviteFriend(friendId);
    if (ok) {
      setInvitedIds((prev) => new Set(prev).add(friendId));
      window.setTimeout(() => {
        setInvitedIds((prev) => {
          const next = new Set(prev);
          next.delete(friendId);
          return next;
        });
      }, 3000);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    dragActiveRef.current = true;
    dragXRef.current = e.clientX;
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragActiveRef.current) return;
    const dx = e.clientX - dragXRef.current;
    dragXRef.current = e.clientX;
    onRotateHero(dx);
  };
  const handlePointerUp = () => {
    dragActiveRef.current = false;
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* TOP BAR: Animated Profile Button + Brand + Utility Controls */}
      <header className="pointer-events-auto flex items-center justify-between gap-4 border-b border-white/10 bg-[#0b0e14]/82 px-4 py-2.5 sm:px-5">
        {/* Animated Profile Trigger */}
        <button
          type="button"
          onClick={onOpenProfile}
          className="profile-btn-animated flex items-center gap-2.5 rounded-xl border border-white/15 bg-white/[0.05] px-2.5 py-1.5 text-left whitespace-nowrap shrink-0"
        >
          <div
            className="flex h-9 w-9 items-center justify-center rounded-lg border-2 shadow"
            style={{
              backgroundColor: outfit.swatchHex,
              borderColor: outfit.accentHex,
            }}
          >
            <Shield className="h-4 w-4 text-white" />
          </div>
          <div className="leading-tight">
            <div className="font-display text-sm font-bold text-white">
              {profile.username}
            </div>
            <div className="font-mono text-[10px] text-amber-300">
              ID: {profile.friend_code}
            </div>
          </div>
        </button>

        {/* Center Wordmark */}
        <div className="hidden items-center gap-2 md:flex">
          <Crosshair className="h-5 w-5 text-amber-400" />
          <span className="font-display text-lg font-bold tracking-widest text-white">
            APEX STRIKE
          </span>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setFriendsOpen((v) => !v)}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              friendsOpen
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                : 'border-white/12 text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Friends</span>
            {incomingFriends.length > 0 && (
              <span className="font-mono text-[10px] font-bold text-amber-300">
                ({incomingFriends.length})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenSetup}
            className="flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-1.5 text-xs font-medium text-slate-300 whitespace-nowrap shrink-0 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Database className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Setup</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            className="flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-1.5 text-xs font-medium text-slate-300 whitespace-nowrap shrink-0 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Schema warning banner (compact) */}
      {schemaMissing && (
        <div className="pointer-events-auto mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-[#0b0e14]/90 px-4 py-2 text-xs text-amber-100">
          <span>
            Run the updated SQL schema in Supabase to save outfits, friends, and stats. Live lobby & matchmaking still work.
          </span>
          <button
            type="button"
            onClick={onOpenSetup}
            className="rounded-md bg-amber-500 px-3 py-1 text-[11px] font-semibold text-slate-950 whitespace-nowrap shrink-0"
          >
            Copy SQL
          </button>
        </div>
      )}

      {/* MIDDLE: Open 3D Hero Showcase flanked by compact Group + Friends panels */}
      <div className="pointer-events-none flex flex-1 items-start justify-between gap-4 overflow-hidden p-4">
        {/* LEFT FLANK: Group & Voice Chat Panel */}
        <section className="pointer-events-auto hud-panel-strong flex max-h-full w-64 flex-col gap-3 rounded-xl p-3.5 sm:w-72">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <div>
              <h2 className="font-display text-sm font-bold text-white">
                {roomCode ? `Group · ${roomCode}` : 'Solo / Group'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {roomCode
                  ? `${roomConnected ? 'Connected' : 'Connecting'} · ${squad.length}/${mode === '4v4' ? 8 : 4}`
                  : 'Create or join a group to play together'}
              </p>
            </div>
            {roomCode && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopyRoomCode}
                  aria-label="Copy room code"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-white/12 text-slate-300 hover:bg-white/10"
                >
                  {copiedRoom ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  aria-label="Leave group"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-white/12 text-slate-300 hover:bg-rose-500/20 hover:text-rose-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {!roomCode ? (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onCreateRoom}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/15 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Friend Group
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (joinCode.trim().length >= 4) {
                    onJoinRoom(joinCode.trim().toUpperCase());
                    setJoinCode('');
                  }
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Room code"
                  maxLength={8}
                  className="hud-input min-w-0 flex-1 rounded-lg px-2.5 py-1.5 font-mono text-xs uppercase text-white placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-white/12 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 hover:bg-white/20"
                >
                  Join
                </button>
              </form>
            </div>
          ) : (
            <div className="safe-scroll flex max-h-48 flex-col gap-1.5">
              {squad.map((m) => {
                const isMe = m.id === profile.id;
                const speaking = voiceState.speakingIds.includes(m.id);
                const mOutfit = getOutfitById(m.outfitId);
                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                      speaking
                        ? 'border-emerald-400 bg-emerald-500/12'
                        : 'border-white/8 bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <div
                        className="h-6 w-6 shrink-0 rounded border"
                        style={{
                          backgroundColor: mOutfit.swatchHex,
                          borderColor: mOutfit.accentHex,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">
                          {m.username}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {m.isHost ? 'Leader' : m.ready ? 'Ready' : 'Waiting'}
                          {mode !== 'ffa' && (
                            <span
                              className={`ml-1.5 ${
                                m.team === 'bravo' ? 'text-rose-300' : 'text-cyan-300'
                              }`}
                            >
                              · {m.team === 'bravo' ? 'Bravo' : 'Alpha'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {speaking && <Mic className="h-3.5 w-3.5 text-emerald-400" />}
                      {isMe && mode !== 'ffa' && (
                        <button
                          type="button"
                          onClick={() => onChangeTeam(m.team === 'alpha' ? 'bravo' : 'alpha')}
                          title="Switch Team"
                          className="rounded border border-white/12 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-white/10"
                        >
                          Swap
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Voice Chat Mic Controls */}
          <div className="border-t border-white/10 pt-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onToggleVoiceJoin}
                disabled={!roomCode}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-45 ${
                  voiceState.joined
                    ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'bg-white/10 text-slate-200 hover:bg-white/18'
                }`}
              >
                <Mic className="h-3.5 w-3.5" />
                {voiceState.joined ? 'Voice On' : 'Join Voice'}
              </button>
              {voiceState.joined && (
                <>
                  <button
                    type="button"
                    onClick={onToggleMicMute}
                    aria-label={voiceState.muted ? 'Unmute mic' : 'Mute mic'}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                      voiceState.muted
                        ? 'border-rose-500/50 bg-rose-500/20 text-rose-200'
                        : 'border-white/15 bg-white/10 text-white'
                    }`}
                  >
                    {voiceState.muted ? (
                      <MicOff className="h-3.5 w-3.5" />
                    ) : (
                      <Mic className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleDeafen}
                    aria-label={voiceState.deafened ? 'Undeafen' : 'Deafen'}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                      voiceState.deafened
                        ? 'border-rose-500/50 bg-rose-500/20 text-rose-200'
                        : 'border-white/15 bg-white/10 text-white'
                    }`}
                  >
                    {voiceState.deafened ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Headphones className="h-3.5 w-3.5" />
                    )}
                  </button>
                </>
              )}
            </div>
            {voiceState.error && (
              <p className="mt-1.5 text-[10px] text-rose-300">{voiceState.error}</p>
            )}
            {voiceState.joined && (
              <p className="mt-1 text-[10px] text-slate-400">
                {voiceState.connectedPeers.length} peer
                {voiceState.connectedPeers.length === 1 ? '' : 's'} connected in mic channel
              </p>
            )}
            {!roomCode && (
              <p className="mt-1 text-[10px] text-slate-500">
                Create or join a group to talk with friends via mic.
              </p>
            )}
          </div>
        </section>

        {/* CENTER: Unobstructed 3D Operator Stage Hint */}
        <div className="hidden flex-1 flex-col items-center justify-end pb-1 lg:flex">
          {!outfitDrawerOpen && (
            <span className="rounded-md bg-black/45 px-3 py-1 text-[11px] text-slate-300">
              Drag background to rotate 3D operator · {outfit.name}
            </span>
          )}
        </div>

        {/* RIGHT FLANK: Add Friends by ID Code */}
        {friendsOpen && (
          <aside className="pointer-events-auto hud-panel-strong flex max-h-full w-64 flex-col gap-3 rounded-xl p-3.5 sm:w-72">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                <Users className="h-4 w-4 text-amber-400" />
                Friends
              </h2>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {activeFriends.filter((f) => f.online).length} online
              </span>
            </div>

            {/* Search by ID Code or Username */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSearch(searchQuery);
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type ID (FFX-482) or name"
                className="hud-input min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
              />
              <button
                type="submit"
                aria-label="Search by ID"
                className="flex items-center justify-center rounded-lg bg-amber-500 px-2.5 py-1.5 text-slate-950 hover:bg-amber-400"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
            </form>

            {feedback && (
              <p className="rounded-md border border-amber-500/35 bg-amber-500/12 px-2.5 py-1 text-[11px] text-amber-200">
                {feedback}
              </p>
            )}

            <div className="safe-scroll flex max-h-72 flex-col gap-2">
              {searching && <p className="text-[11px] text-slate-400">Searching...</p>}

              {searchResults.length > 0 && (
                <div className="space-y-1.5 border-b border-white/10 pb-2">
                  <div className="text-[10px] font-medium text-amber-300">Found Players</div>
                  {searchResults.map((res) => (
                    <div
                      key={res.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.05] px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">
                          {res.username}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {res.friend_code}
                        </div>
                      </div>
                      {friendIds.has(res.id) ? (
                        <span className="flex items-center gap-1 text-[10px] text-slate-400">
                          <UserCheck className="h-3 w-3" />
                          Added
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAddFriend(res.id)}
                          className="flex items-center gap-1 rounded bg-amber-500/20 px-2 py-1 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/35"
                        >
                          <UserPlus className="h-3 w-3" />
                          Add
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {incomingFriends.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-medium text-amber-300">
                    Requests ({incomingFriends.length})
                  </div>
                  {incomingFriends.map((f) => (
                    <div
                      key={f.friendshipId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">
                          {f.profile.username}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {f.profile.friend_code}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRespondFriend(f.friendshipId, true)}
                          aria-label="Accept request"
                          className="flex h-6 w-6 items-center justify-center rounded bg-emerald-500/25 text-emerald-300 hover:bg-emerald-500/40"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondFriend(f.friendshipId, false)}
                          aria-label="Decline request"
                          className="flex h-6 w-6 items-center justify-center rounded bg-white/10 text-slate-300 hover:bg-rose-500/30"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeFriends.length === 0 && outgoingFriends.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-slate-500">
                  Enter a friend&apos;s ID code above to send them a request.
                </p>
              ) : (
                <div className="space-y-1">
                  {activeFriends.map((f) => (
                    <div
                      key={f.friendshipId}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">
                          {f.profile.username}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          <span className={f.online ? 'text-emerald-400' : 'text-slate-500'}>
                            {f.online ? 'Online' : 'Offline'}
                          </span>
                          <span className="mx-1 text-slate-600">·</span>
                          <span className="font-mono">{f.profile.friend_code}</span>
                        </div>
                      </div>
                      {roomCode && f.online && (
                        <button
                          type="button"
                          onClick={() => handleInvite(f.profile.id)}
                          disabled={invitedIds.has(f.profile.id)}
                          className="flex items-center gap-1 rounded border border-amber-500/35 bg-amber-500/15 px-2 py-1 text-[10px] font-semibold text-amber-300 whitespace-nowrap shrink-0 hover:bg-amber-500/25 disabled:opacity-55"
                        >
                          <Send className="h-2.5 w-2.5" />
                          {invitedIds.has(f.profile.id) ? 'Sent' : 'Invite'}
                        </button>
                      )}
                    </div>
                  ))}
                  {outgoingFriends.map((f) => (
                    <div
                      key={f.friendshipId}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.02] px-2.5 py-1.5 opacity-70"
                    >
                      <span className="truncate text-[11px] text-slate-300">
                        {f.profile.username} · Pending
                      </span>
                      <button
                        type="button"
                        onClick={() => onRespondFriend(f.friendshipId, false)}
                        className="text-[10px] text-slate-400 hover:text-rose-300"
                      >
                        Cancel
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* BOTTOM ACTION DOCK: Mode (2v2 / 4v4 / FFA) + Outfits + Matchmaking CTA */}
      {!outfitDrawerOpen && (
        <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0b0e14]/88 px-4 py-3 sm:px-5">
          {/* Mode Selector + Utility */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-white/8 p-0.5">
              {(['2v2', '4v4', 'ffa'] as GameMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChangeMode(m)}
                  disabled={Boolean(roomCode && !isHost)}
                  className={`rounded-md px-3 py-1.5 font-display text-xs font-bold uppercase whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                    mode === m
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m === 'ffa' ? 'FFA' : m}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleOutfits}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-white/12"
            >
              <Shirt className="h-3.5 w-3.5 text-amber-400" />
              Outfits
            </button>

            <button
              type="button"
              onClick={onStartPractice}
              className="rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-slate-300 whitespace-nowrap shrink-0 transition-colors hover:bg-white/10 hover:text-white"
            >
              Firing Range
            </button>
          </div>

          {/* Primary Play / Matchmaking Buttons */}
          <div className="flex items-center gap-2.5">
            {roomCode && !isHost ? (
              <button
                type="button"
                onClick={onToggleReady}
                className={`rounded-xl px-6 py-2.5 font-display text-sm font-bold tracking-wide whitespace-nowrap shrink-0 transition-colors ${
                  meInSquad?.ready
                    ? 'border border-emerald-400/50 bg-emerald-500/25 text-emerald-200'
                    : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                }`}
              >
                {meInSquad?.ready ? 'Cancel Ready' : 'Ready Up'}
              </button>
            ) : (
              <>
                {roomCode && squad.length >= 2 && (
                  <button
                    type="button"
                    onClick={onStartPrivateMatch}
                    className="rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-4 py-2.5 font-display text-xs font-bold tracking-wide text-cyan-200 whitespace-nowrap shrink-0 transition-colors hover:bg-cyan-500/25"
                  >
                    Private Match ({squad.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={onStartMatchmaking}
                  className="flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 font-display text-sm font-bold tracking-wide text-slate-950 shadow-lg whitespace-nowrap shrink-0 transition-colors hover:bg-amber-400"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Start Matchmaking ({mode === 'ffa' ? 'FFA' : mode.toUpperCase()})
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
