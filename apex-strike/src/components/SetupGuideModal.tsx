import { useState } from 'react';
import { Check, Copy, Database, Smartphone, X } from 'lucide-react';
import { CAPACITOR_ANDROID_STEPS, SUPABASE_SQL_SCHEMA } from '../data/setupGuide';

interface SetupGuideModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: 'sql' | 'android';
  schemaMissing?: boolean;
}

export function SetupGuideModal({
  open,
  onClose,
  defaultTab = 'sql',
  schemaMissing = false,
}: SetupGuideModalProps) {
  const [tab, setTab] = useState<'sql' | 'android'>(defaultTab);
  const [copiedSql, setCopiedSql] = useState(false);

  if (!open) return null;

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SQL_SCHEMA);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="hud-panel-strong flex max-h-[88vh] w-full max-w-3xl flex-col rounded-xl shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold tracking-wide text-white">
              Database & Android Setup
            </h2>
            <p className="text-xs text-slate-400">
              {schemaMissing
                ? 'Run the SQL schema once in your Supabase SQL Editor to enable profiles, friends, and rooms.'
                : 'Supabase schema, local dev steps, and Capacitor Android APK packaging.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup guide"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 border-b border-white/10 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab('sql')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === 'sql'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-white/8 hover:text-white'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            SQL Schema & RLS
          </button>
          <button
            type="button"
            onClick={() => setTab('android')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === 'android'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-white/8 hover:text-white'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            Local Run & Android APK
          </button>
        </div>

        <div className="safe-scroll flex-1 p-5">
          {tab === 'sql' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-slate-400">
                  Tables: profiles · friendships · rooms · RLS enabled
                </span>
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-300 whitespace-nowrap shrink-0 transition-colors hover:bg-amber-500/25"
                >
                  {copiedSql ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedSql ? 'Copied SQL' : 'Copy SQL'}
                </button>
              </div>
              <pre className="max-h-[52vh] overflow-auto rounded-lg border border-white/10 bg-[#07090e] p-4 font-mono text-[11px] leading-relaxed text-slate-300">
                {SUPABASE_SQL_SCHEMA}
              </pre>
            </div>
          ) : (
            <div className="space-y-4">
              {CAPACITOR_ANDROID_STEPS.map((step) => (
                <div
                  key={step.title}
                  className="rounded-lg border border-white/10 bg-white/[0.03] p-4"
                >
                  <h3 className="font-display text-sm font-semibold text-amber-300">
                    {step.title}
                  </h3>
                  <pre className="mt-2 overflow-x-auto rounded-md bg-[#07090e] p-3 font-mono text-xs leading-relaxed text-slate-200">
                    {step.commands}
                  </pre>
                  <p className="mt-2 text-xs text-slate-400">{step.note}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
