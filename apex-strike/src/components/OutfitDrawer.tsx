import { Check, Shirt, X } from 'lucide-react';
import {
  OUTFITS,
  WEAPON_SKINS,
  type OutfitId,
  type WeaponSkinId,
} from '../game/outfits';

interface OutfitDrawerProps {
  open: boolean;
  outfitId: OutfitId;
  weaponSkin: WeaponSkinId;
  onSelectOutfit: (id: OutfitId) => void;
  onSelectWeaponSkin: (id: WeaponSkinId) => void;
  onClose: () => void;
}

export function OutfitDrawer({
  open,
  outfitId,
  weaponSkin,
  onSelectOutfit,
  onSelectWeaponSkin,
  onClose,
}: OutfitDrawerProps) {
  if (!open) return null;

  return (
    <div className="animate-modal-rise hud-panel-strong fixed right-4 bottom-4 left-4 z-30 mx-auto max-w-4xl rounded-2xl border-amber-500/35 p-4 shadow-2xl sm:p-5">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <Shirt className="h-4 w-4 text-amber-400" />
          <h3 className="font-display text-base font-semibold text-white">
            Outfits & Weapon Skins
          </h3>
          <span className="hidden text-xs text-slate-400 sm:inline">
            · Drag the 3D operator to rotate
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 whitespace-nowrap shrink-0 hover:bg-amber-400"
        >
          <X className="h-3.5 w-3.5" />
          Done
        </button>
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-4 md:grid-cols-12">
        {/* Operator Outfits */}
        <div className="md:col-span-7">
          <div className="mb-2 text-[11px] font-medium text-slate-400">Operator Outfit</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {OUTFITS.map((o) => {
              const active = o.id === outfitId;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onSelectOutfit(o.id)}
                  className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                    active
                      ? 'border-amber-400 bg-amber-500/15'
                      : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.08]'
                  }`}
                >
                  <div
                    className="h-9 w-9 shrink-0 rounded-lg border-2"
                    style={{
                      backgroundColor: o.swatchHex,
                      borderColor: o.accentHex,
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-xs font-semibold text-white">
                      {o.name}
                    </div>
                    <div className="truncate text-[10px] text-slate-400">{o.tag}</div>
                  </div>
                  {active && <Check className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Weapon Skins */}
        <div className="md:col-span-5">
          <div className="mb-2 text-[11px] font-medium text-slate-400">M4A1 Rifle Finish</div>
          <div className="grid grid-cols-2 gap-2">
            {WEAPON_SKINS.map((s) => {
              const active = s.id === weaponSkin;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectWeaponSkin(s.id)}
                  className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                    active
                      ? 'border-amber-400 bg-amber-500/15'
                      : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.08]'
                  }`}
                >
                  <div
                    className="h-7 w-7 shrink-0 rounded-md border border-white/25"
                    style={{ backgroundColor: s.swatchHex }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-xs font-semibold text-white">
                      {s.name}
                    </div>
                  </div>
                  {active && <Check className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
