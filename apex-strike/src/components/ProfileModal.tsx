import { useState } from 'react';
import { Check, Copy, Crosshair, Shield, Trophy, X } from 'lucide-react';
import { getOutfitById, getWeaponSkinById, type OutfitId, type WeaponSkinId } from '../game/outfits';
import type { PlayerProfile } from '../game/types';

interface ProfileModalProps {
  open: boolean;
  profile: PlayerProfile;
  outfitId: OutfitId;
  weaponSkin: WeaponSkinId;
  onClose: () => void;
  onOpenOutfits: () => void;
}

export function ProfileModal({
  open,
  profile,
  outfitId,
  weaponSkin,
  onClose,
  onOpenOutfits,
}: ProfileModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const outfit = getOutfitById(outfitId);
  const skin = getWeaponSkinById(weaponSkin);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(profile.friend_code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-rise hud-panel-strong w-full max-w-md rounded-2xl border-amber-500/35 p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-xl border-2 shadow-lg"
              style={{
                backgroundColor: outfit.swatchHex,
                borderColor: outfit.accentHex,
              }}
            >
              <Shield className="h-8 w-8 text-white" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold tracking-wide text-white">
                {profile.username}
              </h2>
              <p className="text-xs text-slate-400">
                {outfit.name} · {skin.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Special Player ID Code Card */}
        <div className="mt-5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4">
          <div className="text-[11px] font-medium text-amber-200/80">
            Special Player ID Code
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-3">
            <span className="font-mono text-2xl font-bold tracking-[0.18em] text-amber-300">
              {profile.friend_code}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 whitespace-nowrap shrink-0 transition-colors hover:bg-amber-400"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied ID' : 'Copy ID'}
            </button>
          </div>
          <p className="mt-2 text-[11px] text-amber-100/70">
            Share this ID so friends can search you and send a friend request.
          </p>
        </div>

        {/* Career Stats */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Crosshair className="h-3.5 w-3.5 text-amber-400" />
              Total Eliminations
            </div>
            <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
              {profile.kills}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Trophy className="h-3.5 w-3.5 text-cyan-400" />
              Matches Won
            </div>
            <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
              {profile.wins}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenOutfits();
            }}
            className="rounded-lg border border-white/15 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
          >
            Change Outfit
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-amber-500 px-5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
