import { Crosshair, Play, Users, X } from 'lucide-react';
import { getModeTargetCount } from '../lib/multiplayer';
import type { GameMode, MatchmakingTicket } from '../game/types';

interface MatchmakingOverlayProps {
  active: boolean;
  mode: GameMode;
  elapsedSec: number;
  queuedPlayers: MatchmakingTicket[];
  onCancel: () => void;
  onStartNow: () => void;
}

function fmt(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function MatchmakingOverlay({
  active,
  mode,
  elapsedSec,
  queuedPlayers,
  onCancel,
  onStartNow,
}: MatchmakingOverlayProps) {
  if (!active) return null;

  const target = getModeTargetCount(mode);
  const modeLabel = mode === '4v4' ? '4v4 Squad War' : mode === '2v2' ? '2v2 Tactical' : 'Free-For-All';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="animate-modal-rise hud-panel-strong w-full max-w-md rounded-2xl border-amber-500/45 p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-2 border-amber-500/35 border-t-amber-400 animate-mm-spin">
          <Crosshair className="h-5 w-5 text-amber-300" />
        </div>

        <h2 className="mt-4 font-display text-xl font-bold text-white">
          Finding Match · {modeLabel}
        </h2>
        <p className="mt-1 font-display text-2xl font-bold text-amber-300 tabular-nums">
          {fmt(elapsedSec)}
        </p>

        <div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-300">
          <Users className="h-4 w-4 text-cyan-400" />
          <span className="tabular-nums">
            {queuedPlayers.length} / {target} Players Ready in Queue
          </span>
        </div>

        {/* Queued player list */}
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {queuedPlayers.slice(0, 8).map((p) => (
            <span
              key={p.id}
              className="rounded-md bg-white/8 px-2.5 py-1 text-[11px] font-medium text-slate-200"
            >
              {p.username}
            </span>
          ))}
        </div>

        <div className="mt-6 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onStartNow}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2.5 font-display text-xs font-semibold text-slate-950 whitespace-nowrap shrink-0 transition-colors hover:bg-amber-400"
          >
            <Play className="h-3.5 w-3.5" />
            Launch Now ({queuedPlayers.length})
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 transition-colors hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
            Cancel
          </button>
        </div>
        <p className="mt-3 text-[11px] text-slate-500">
          Wait for {target} players automatically or launch right away with your current group.
        </p>
      </div>
    </div>
  );
}
