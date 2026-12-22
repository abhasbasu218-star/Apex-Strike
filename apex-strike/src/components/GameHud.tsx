import {
  LogOut,
  Mic,
  MicOff,
  MousePointerClick,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { HudSnapshot, MatchEndPayload } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  touchEnabled: boolean;
  voiceJoined: boolean;
  voiceMuted: boolean;
  onToggleVoiceMic: () => void;
  onToggleMute: () => void;
  onToggleTouch: () => void;
  onRequestLock: () => void;
  onLeaveMatch: () => void;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function GameHud({
  hud,
  muted,
  touchEnabled,
  voiceJoined,
  voiceMuted,
  onToggleVoiceMic,
  onToggleMute,
  onToggleTouch,
  onRequestLock,
  onLeaveMatch,
}: GameHudProps) {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const gapPx = 6 + hud.spreadFactor * 14;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none overflow-hidden">
      {/* Damage Vignette Flash */}
      {hud.damageFlashSeq > 0 && (
        <div
          key={hud.damageFlashSeq}
          className="animate-damage pointer-events-none fixed inset-0"
          style={{
            background:
              'radial-gradient(circle, rgba(239,68,68,0) 48%, rgba(220,38,38,0.68) 100%)',
          }}
        />
      )}

      {/* Projected 3D Remote Player Nameplates & HP Bars */}
      {hud.nameplates.map((np) => {
        if (!np.visible) return null;
        const barColor = np.isAlly
          ? 'bg-cyan-400'
          : np.isTarget
          ? 'bg-amber-400'
          : 'bg-rose-500';
        return (
          <div
            key={np.id}
            style={{
              transform: `translate(${np.screenX}px, ${np.screenY}px) translate(-50%, -100%)`,
            }}
            className="pointer-events-none absolute top-0 left-0 flex flex-col items-center gap-0.5"
          >
            <span className="rounded bg-black/65 px-1.5 py-0.5 font-display text-[10px] font-semibold tracking-wide text-white whitespace-nowrap">
              {np.username}
            </span>
            <div className="h-1 w-12 overflow-hidden rounded-full bg-black/70">
              <div
                style={{ width: `${Math.max(0, Math.min(100, np.hp))}%` }}
                className={`h-full ${barColor}`}
              />
            </div>
          </div>
        );
      })}

      {/* Top Left Utility Controls */}
      <div className="pointer-events-auto absolute top-3 left-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onLeaveMatch}
          className="hud-panel flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 transition-colors hover:bg-white/15"
        >
          <LogOut className="h-3.5 w-3.5" />
          Exit
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label="Toggle audio"
          className="hud-panel flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-white/15"
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onToggleVoiceMic}
          aria-label="Toggle squad microphone"
          title={voiceJoined ? (voiceMuted ? 'Unmute Mic' : 'Mute Mic') : 'Join Voice Mic'}
          className={`hud-panel flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-white/15 ${
            voiceJoined
              ? voiceMuted
                ? 'text-rose-400'
                : 'text-emerald-400'
              : 'text-slate-300'
          }`}
        >
          {voiceJoined && voiceMuted ? (
            <MicOff className="h-3.5 w-3.5" />
          ) : (
            <Mic className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={onToggleTouch}
          aria-label="Toggle touch controls"
          title="Toggle Mobile Touch Controls"
          className={`hud-panel flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-white/15 ${
            touchEnabled ? 'text-amber-400' : 'text-slate-300'
          }`}
        >
          <Smartphone className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Top Center Match Score & Timer */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2">
        <div className="hud-panel flex items-center gap-4 rounded-xl px-4 py-1.5">
          {hud.isPractice ? (
            <>
              <div className="text-center">
                <div className="font-display text-[10px] text-amber-300">RANGE</div>
                <div className="font-display text-sm font-bold text-white tabular-nums">
                  {hud.kills} Hits
                </div>
              </div>
              <div className="h-6 w-px bg-white/15" />
              <div className="text-xs font-medium text-slate-300">
                Firing Range · Practice Targets
              </div>
            </>
          ) : hud.mode !== 'ffa' ? (
            <>
              <div className="text-center">
                <div className="font-display text-[10px] font-semibold text-cyan-400">ALPHA</div>
                <div className="font-display text-xl font-bold leading-none text-white tabular-nums">
                  {hud.alphaScore}
                </div>
              </div>
              <div className="text-center">
                <div className="font-display text-base font-bold text-amber-300 tabular-nums">
                  {formatTimer(hud.timeRemaining)}
                </div>
                <div className="text-[9px] text-slate-400">First to {hud.scoreLimit}</div>
              </div>
              <div className="text-center">
                <div className="font-display text-[10px] font-semibold text-rose-400">BRAVO</div>
                <div className="font-display text-xl font-bold leading-none text-white tabular-nums">
                  {hud.bravoScore}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="text-center">
                <div className="font-display text-[10px] text-amber-300">KILLS</div>
                <div className="font-display text-xl font-bold leading-none text-white tabular-nums">
                  {hud.kills}
                </div>
              </div>
              <div className="text-center">
                <div className="font-display text-base font-bold text-white tabular-nums">
                  {formatTimer(hud.timeRemaining)}
                </div>
                <div className="text-[9px] text-slate-400">FFA · Target {hud.scoreLimit}</div>
              </div>
              <div className="text-center">
                <div className="font-display text-[10px] text-slate-400">DEATHS</div>
                <div className="font-display text-xl font-bold leading-none text-slate-200 tabular-nums">
                  {hud.deaths}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Top Right Kill Feed */}
      <div className="absolute top-3 right-3 flex w-60 flex-col items-end gap-1.5">
        {hud.killFeed.map((ev) => (
          <div
            key={ev.eventId}
            className="hud-panel flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px]"
          >
            <span
              className={`font-semibold ${
                ev.killerTeam === 'alpha'
                  ? 'text-cyan-300'
                  : ev.killerTeam === 'bravo'
                  ? 'text-rose-300'
                  : 'text-amber-300'
              }`}
            >
              {ev.killerName}
            </span>
            <span className="text-slate-400">{ev.headshot ? 'HS' : '→'}</span>
            <span
              className={`font-medium ${
                ev.victimTeam === 'alpha' ? 'text-cyan-200' : 'text-rose-200'
              }`}
            >
              {ev.victimName}
            </span>
          </div>
        ))}
      </div>

      {/* Dynamic Center Crosshair */}
      {hud.alive && !hud.isAds && (
        <div className="pointer-events-none fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="h-1 w-1 rounded-full bg-amber-300 shadow" />
          <div
            style={{ top: `-${gapPx + 8}px` }}
            className="absolute left-1/2 h-2.5 w-[2px] -translate-x-1/2 bg-white/90"
          />
          <div
            style={{ top: `${gapPx}px` }}
            className="absolute left-1/2 h-2.5 w-[2px] -translate-x-1/2 bg-white/90"
          />
          <div
            style={{ left: `-${gapPx + 8}px` }}
            className="absolute top-1/2 h-[2px] w-2.5 -translate-y-1/2 bg-white/90"
          />
          <div
            style={{ left: `${gapPx}px` }}
            className="absolute top-1/2 h-[2px] w-2.5 -translate-y-1/2 bg-white/90"
          />
        </div>
      )}

      {/* Hit Marker Feedback */}
      {hud.hitMarkerSeq > 0 && (
        <div
          key={hud.hitMarkerSeq}
          className="animate-hitmarker pointer-events-none fixed top-1/2 left-1/2 h-7 w-7"
        >
          <svg viewBox="0 0 28 28" className="h-full w-full">
            <g
              stroke={hud.hitMarkerKill ? '#ef4444' : hud.hitMarkerHeadshot ? '#fbbf24' : '#ffffff'}
              strokeWidth="2.4"
              strokeLinecap="round"
            >
              <line x1="3" y1="3" x2="10" y2="10" />
              <line x1="25" y1="3" x2="18" y2="10" />
              <line x1="3" y1="25" x2="10" y2="18" />
              <line x1="25" y1="25" x2="18" y2="18" />
            </g>
          </svg>
        </div>
      )}

      {/* Bottom Left Health Bar (hidden when touch joystick sits there on small screens) */}
      <div
        className={`hud-panel absolute rounded-xl px-4 py-2.5 ${
          touchEnabled ? 'top-14 left-3 w-44' : 'bottom-5 left-5 w-64'
        }`}
      >
        <div className="mb-1 flex items-baseline justify-between">
          <span className="font-display text-[11px] font-semibold text-slate-300">HP</span>
          <span
            className={`font-display text-xl font-bold leading-none tabular-nums ${
              hud.hp <= 30 ? 'text-rose-400' : 'text-white'
            }`}
          >
            {Math.ceil(hud.hp)}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/12">
          <div
            style={{ width: `${hpPct}%` }}
            className={`h-full transition-[width] duration-100 ${
              hud.hp <= 30 ? 'bg-rose-500' : hud.hp <= 60 ? 'bg-amber-400' : 'bg-emerald-400'
            }`}
          />
        </div>
      </div>

      {/* Bottom Right Ammo & Reload */}
      <div
        className={`hud-panel absolute rounded-xl px-4 py-2.5 text-right ${
          touchEnabled ? 'top-14 right-3 w-36' : 'bottom-5 right-5 w-52'
        }`}
      >
        <div className="flex items-baseline justify-end gap-1.5">
          <span
            className={`font-display text-3xl font-bold leading-none tabular-nums ${
              hud.ammo <= 6 ? 'text-rose-400' : 'text-white'
            }`}
          >
            {hud.ammo}
          </span>
          <span className="font-display text-sm text-slate-400 tabular-nums">
            / {hud.reserveAmmo}
          </span>
        </div>
        {hud.isReloading ? (
          <div className="mt-2">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/12">
              <div
                style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
                className="h-full bg-amber-400"
              />
            </div>
            <div className="mt-1 text-[10px] font-medium text-amber-300">Reloading...</div>
          </div>
        ) : (
          <div className="mt-1 text-[10px] text-slate-400">
            M4A1 Tactical · R to reload
          </div>
        )}
      </div>

      {/* Respawn Overlay */}
      {!hud.alive && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center bg-black/55">
          <div className="hud-panel-strong rounded-xl px-8 py-6 text-center">
            <div className="font-display text-sm font-semibold text-rose-400">Eliminated</div>
            <div className="mt-2 font-display text-4xl font-bold text-white tabular-nums">
              {hud.respawnTimer.toFixed(1)}s
            </div>
            <div className="mt-1 text-xs text-slate-400">Respawning in arena</div>
          </div>
        </div>
      )}

      {/* Desktop Pointer-Lock Prompt */}
      {hud.alive && !hud.pointerLocked && !touchEnabled && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2">
          <button
            type="button"
            onClick={onRequestLock}
            className="pointer-events-auto hud-panel-strong flex items-center gap-2.5 rounded-xl border-amber-500/45 px-5 py-2.5 text-xs font-semibold text-amber-200 shadow-lg transition-colors hover:bg-amber-500/20"
          >
            <MousePointerClick className="h-4 w-4 text-amber-400" />
            Click to Aim · WASD Move · Shift Sprint · C Crouch · Space Jump · RMB ADS
          </button>
        </div>
      )}
    </div>
  );
}

interface ResultsOverlayProps {
  result: MatchEndPayload;
  onReturnLobby: () => void;
}

export function ResultsOverlay({ result, onReturnLobby }: ResultsOverlayProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4">
      <div className="hud-panel-strong w-full max-w-2xl rounded-xl p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <Trophy className="h-7 w-7 text-amber-400" />
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                {result.winnerLabel}
              </h2>
              <p className="text-xs text-slate-400">
                {result.mode !== 'ffa'
                  ? `${result.mode.toUpperCase()} · Alpha ${result.alphaScore} — ${result.bravoScore} Bravo`
                  : 'Free-For-All Match Complete'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onReturnLobby}
            className="rounded-lg bg-amber-500 px-5 py-2.5 font-display text-sm font-semibold text-slate-950 whitespace-nowrap shrink-0 transition-colors hover:bg-amber-400"
          >
            Back to Lobby
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-2 pr-3 font-medium">Player</th>
                <th className="py-2 pr-3 font-medium">Team</th>
                <th className="py-2 pr-3 text-right font-medium">Kills</th>
                <th className="py-2 pr-3 text-right font-medium">Deaths</th>
                <th className="py-2 text-right font-medium">Headshots</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {result.scores.map((s) => (
                <tr key={s.id} className="text-slate-200">
                  <td className="py-2.5 pr-3 font-semibold text-white">{s.username}</td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={
                        s.team === 'alpha'
                          ? 'text-cyan-300'
                          : s.team === 'bravo'
                          ? 'text-rose-300'
                          : 'text-amber-300'
                      }
                    >
                      {s.team === 'alpha' ? 'Alpha' : s.team === 'bravo' ? 'Bravo' : 'Solo'}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-right font-display font-bold tabular-nums">
                    {s.kills}
                  </td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-slate-400">
                    {s.deaths}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-amber-300">
                    {s.headshots}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
