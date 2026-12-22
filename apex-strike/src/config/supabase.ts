import { createClient } from '@supabase/supabase-js';

/**
 * Supabase client configuration.
 * Uses Vite env vars when provided, falling back to your configured project.
 * Only use the public anon/publishable key here — never put a service_role key in client code.
 */
export const SUPABASE_CONFIG = {
  url:
    import.meta.env.VITE_SUPABASE_URL ||
    'https://mqpnfcxjhbgmaampuazo.supabase.co',
  anonKey:
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    'sb_publishable_OoKJ4i-sBnHH7tm87fo9bQ_bj-4fnk3',
};

export const isSupabaseConfigured =
  Boolean(SUPABASE_CONFIG.url) &&
  Boolean(SUPABASE_CONFIG.anonKey) &&
  !SUPABASE_CONFIG.url.includes('YOUR_SUPABASE_URL');

export const supabase = createClient(
  SUPABASE_CONFIG.url,
  SUPABASE_CONFIG.anonKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
    realtime: {
      params: {
        eventsPerSecond: 30,
      },
    },
  }
);
