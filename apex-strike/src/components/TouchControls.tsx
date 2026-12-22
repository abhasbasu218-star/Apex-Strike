import { useRef, useState } from 'react';
import { ArrowUp, Crosshair, Eye, RotateCw, Shield } from 'lucide-react';
import type { MobileInputState } from '../game/types';

interface TouchControlsProps {
  onMoveInput: (patch: Partial<MobileInputState>) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onJump: () => void;
  onReload: () => void;
  onToggleCrouch: () => void;
  isAds: boolean;
  isCrouching: boolean;
}

export function TouchControls({
  onMoveInput,
  onLookDelta,
  onJump,
  onReload,
  onToggleCrouch,
  isAds,
  isCrouching,
}: TouchControlsProps) {
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyTouchId = useRef<number | null>(null);
  const lookTouchId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobOffset({ x: dx, y: dy });
    const nx = dx / maxR;
    const ny = -dy / maxR;
    onMoveInput({
      moveX: nx,
      moveY: ny,
      sprinting: ny > 0.85,
    });
  };

  const handleJoyStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (joyTouchId.current !== null) return;
    const t = e.changedTouches[0];
    joyTouchId.current = t.identifier;
    updateJoystick(t.clientX, t.clientY);
  };

  const handleJoyMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchId.current) {
        updateJoystick(t.clientX, t.clientY);
      }
    }
  };

  const handleJoyEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId.current) {
        joyTouchId.current = null;
        setKnobOffset({ x: 0, y: 0 });
        onMoveInput({ moveX: 0, moveY: 0, sprinting: false });
      }
    }
  };

  const handleLookStart = (e: React.TouchEvent) => {
    if (lookTouchId.current !== null) return;
    const t = e.changedTouches[0];
    lookTouchId.current = t.identifier;
    lastLookPos.current = { x: t.clientX, y: t.clientY };
  };

  const handleLookMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId.current) {
        const dx = t.clientX - lastLookPos.current.x;
        const dy = t.clientY - lastLookPos.current.y;
        lastLookPos.current = { x: t.clientX, y: t.clientY };
        onLookDelta(dx, dy);
      }
    }
  };

  const handleLookEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId.current) {
        lookTouchId.current = null;
      }
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Right half touch-look area */}
      <div
        className="pointer-events-auto absolute top-0 right-0 h-full w-1/2"
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        onTouchEnd={handleLookEnd}
        onTouchCancel={handleLookEnd}
      />

      {/* Left Virtual Movement Joystick */}
      <div
        ref={joyRef}
        onTouchStart={handleJoyStart}
        onTouchMove={handleJoyMove}
        onTouchEnd={handleJoyEnd}
        onTouchCancel={handleJoyEnd}
        className="pointer-events-auto absolute bottom-6 left-6 flex h-32 w-32 items-center justify-center rounded-full border-2 border-white/20 bg-black/35"
      >
        <div
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
          className="h-12 w-12 rounded-full border border-amber-400/70 bg-amber-500/35"
        />
      </div>

      {/* Right Action Buttons */}
      <div className="pointer-events-auto absolute right-6 bottom-6 flex items-end gap-3">
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
              onToggleCrouch();
            }}
            onClick={onToggleCrouch}
            aria-label="Crouch"
            className={`flex h-12 w-12 items-center justify-center rounded-full border ${
              isCrouching
                ? 'border-amber-400 bg-amber-500/40 text-amber-100'
                : 'border-white/25 bg-black/45 text-white'
            }`}
          >
            <Shield className="h-5 w-5" />
          </button>
          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
              onReload();
            }}
            onClick={onReload}
            aria-label="Reload"
            className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/45 text-white active:bg-white/20"
          >
            <RotateCw className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
              onJump();
            }}
            onClick={onJump}
            aria-label="Jump"
            className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/45 text-white active:bg-white/20"
          >
            <ArrowUp className="h-5 w-5" />
          </button>
          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
              onMoveInput({ ads: !isAds });
            }}
            onClick={() => onMoveInput({ ads: !isAds })}
            aria-label="Aim"
            className={`flex h-12 w-12 items-center justify-center rounded-full border ${
              isAds
                ? 'border-cyan-400 bg-cyan-500/40 text-cyan-100'
                : 'border-white/25 bg-black/45 text-white'
            }`}
          >
            <Eye className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onTouchStart={(e) => {
            e.stopPropagation();
            onMoveInput({ firing: true });
          }}
          onTouchEnd={(e) => {
            e.stopPropagation();
            onMoveInput({ firing: false });
          }}
          onTouchCancel={() => onMoveInput({ firing: false })}
          onMouseDown={() => onMoveInput({ firing: true })}
          onMouseUp={() => onMoveInput({ firing: false })}
          aria-label="Fire"
          className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-amber-400/80 bg-amber-500/45 text-amber-100 active:bg-amber-500/75"
        >
          <Crosshair className="h-8 w-8" />
        </button>
      </div>
    </div>
  );
}
