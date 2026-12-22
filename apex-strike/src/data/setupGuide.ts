export const SUPABASE_SQL_SCHEMA = `-- =====================================================================
-- APEX STRIKE — Supabase Database Schema & Row Level Security (RLS)
-- Paste & run in Supabase Dashboard -> SQL Editor
-- =====================================================================

create extension if not exists pgcrypto;

-- 1. PROFILES TABLE (Special ID Friend Code + equipped outfit & weapon skin)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (char_length(username) between 3 and 18 and username ~ '^[A-Za-z0-9_]+$'),
  friend_code text not null unique check (friend_code ~ '^[A-Z0-9]{3}-[A-Z0-9]{3}$'),
  outfit_id text not null default 'vanguard',
  weapon_skin text not null default 'steel',
  kills integer not null default 0 check (kills >= 0),
  wins integer not null default 0 check (wins >= 0),
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists outfit_id text not null default 'vanguard';
alter table public.profiles add column if not exists weapon_skin text not null default 'steel';

create index if not exists idx_profiles_username_lower on public.profiles (lower(username));
create index if not exists idx_profiles_friend_code on public.profiles (friend_code);

alter table public.profiles enable row level security;

drop policy if exists "Profiles readable by authenticated users" on public.profiles;
create policy "Profiles readable by authenticated users"
  on public.profiles for select to authenticated using (true);

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile"
  on public.profiles for insert to authenticated with check (auth.uid() = id);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- 2. FRIENDSHIPS TABLE
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  constraint friendships_no_self check (requester_id <> addressee_id),
  constraint friendships_unique_pair unique (requester_id, addressee_id)
);

alter table public.friendships enable row level security;

drop policy if exists "Users view own friendships" on public.friendships;
create policy "Users view own friendships"
  on public.friendships for select to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "Users send friend requests" on public.friendships;
create policy "Users send friend requests"
  on public.friendships for insert to authenticated
  with check (auth.uid() = requester_id and status = 'pending');

drop policy if exists "Addressee updates friendship status" on public.friendships;
create policy "Addressee updates friendship status"
  on public.friendships for update to authenticated
  using (auth.uid() = addressee_id or auth.uid() = requester_id)
  with check (auth.uid() = addressee_id or auth.uid() = requester_id);

drop policy if exists "Users delete own friendships" on public.friendships;
create policy "Users delete own friendships"
  on public.friendships for delete to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

-- 3. ROOMS TABLE (2v2 and 4v4, up to 8 players)
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique check (room_code ~ '^[A-Z0-9]{4,8}$'),
  host_id uuid not null references public.profiles (id) on delete cascade,
  mode text not null default '2v2' check (mode in ('2v2', '4v4', 'tdm', 'ffa')),
  status text not null default 'waiting' check (status in ('waiting', 'matchmaking', 'playing', 'finished')),
  max_players integer not null default 8 check (max_players between 2 and 8),
  created_at timestamptz not null default now()
);

alter table public.rooms drop constraint if exists rooms_mode_check;
alter table public.rooms add constraint rooms_mode_check check (mode in ('2v2', '4v4', 'tdm', 'ffa'));
alter table public.rooms drop constraint if exists rooms_max_players_check;
alter table public.rooms add constraint rooms_max_players_check check (max_players between 2 and 8);
alter table public.rooms drop constraint if exists rooms_status_check;
alter table public.rooms add constraint rooms_status_check check (status in ('waiting', 'matchmaking', 'playing', 'finished'));

alter table public.rooms enable row level security;

drop policy if exists "Rooms readable by authenticated users" on public.rooms;
create policy "Rooms readable by authenticated users"
  on public.rooms for select to authenticated using (true);

drop policy if exists "Users create rooms as host" on public.rooms;
create policy "Users create rooms as host"
  on public.rooms for insert to authenticated with check (auth.uid() = host_id);

drop policy if exists "Hosts update own rooms" on public.rooms;
create policy "Hosts update own rooms"
  on public.rooms for update to authenticated using (auth.uid() = host_id) with check (auth.uid() = host_id);

drop policy if exists "Hosts delete own rooms" on public.rooms;
create policy "Hosts delete own rooms"
  on public.rooms for delete to authenticated using (auth.uid() = host_id);

-- 4. SAFE MATCH STAT INCREMENT RPC
create or replace function public.record_match_stats(p_kills integer, p_won boolean)
returns public.profiles language plpgsql security definer set search_path = public as $$
declare
  v_profile public.profiles;
begin
  update public.profiles
  set
    kills = kills + greatest(0, least(p_kills, 50)),
    wins = wins + case when p_won then 1 else 0 end
  where id = auth.uid()
  returning * into v_profile;
  return v_profile;
end;
$$;

grant execute on function public.record_match_stats(integer, boolean) to authenticated;`;

export const CAPACITOR_ANDROID_STEPS = [
  {
    title: '1. Run Locally',
    commands: `npm install\n# Create .env with VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY\nnpm run dev`,
    note: 'Open http://localhost:5173 (or port 3000) in two browser tabs to test real-time multiplayer.',
  },
  {
    title: '2. Connect Supabase',
    commands: `1. Open Supabase Dashboard -> SQL Editor\n2. Paste the SQL schema from the SQL Schema tab and click Run\n3. Go to Authentication -> Providers -> Email (turn off "Confirm email" for quick friend testing)`,
    note: 'Supabase Realtime Broadcast & Presence work out of the box with no extra extensions.',
  },
  {
    title: '3. Build Web Bundle for Capacitor',
    commands: `npm run build\nnpm install @capacitor/core @capacitor/cli @capacitor/android\nnpx cap init "Apex Strike" "com.apexstrike.fps" --web-dir dist`,
    note: 'This wraps the production Vite bundle inside a native Android WebView with hardware WebGL.',
  },
  {
    title: '4. Add Android Project & Lock Landscape',
    commands: `npx cap add android\nnpx cap sync android\nnpx cap open android`,
    note: 'In AndroidManifest.xml set android:screenOrientation="sensorLandscape" on MainActivity, then run Build -> Build APK(s) in Android Studio.',
  },
];
