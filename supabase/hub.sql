-- Life Hub: Supabase SQL Editor에서 한 번 실행하세요. (여러 번 실행해도 안전해요)
-- 모든 테이블은 본인 데이터만 읽고 쓸 수 있어요 (auth.uid() = user_id).
-- 다른 앱 테이블(transactions, settings, homebar, study_*, living_*, hobby_*)은 읽기만 해요.
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- 하루 기록: 루틴 체크 + 수면·컨디션 (하루 한 줄)
create table if not exists public.hub_daily_logs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day          date not null default current_date,
  routines     jsonb not null default '[]'::jsonb,   -- [{id, name, icon, done}] 그날의 루틴 목록과 완료 여부
  condition    int check (condition between 0 and 100),  -- 기상 컨디션 0~100
  sleep_hours  numeric check (sleep_hours between 0 and 24),
  room_temp    numeric check (room_temp between -10 and 50),   -- 취침 때 방 온도(℃)
  humidity     int check (humidity between 0 and 100),         -- 취침 때 습도(%)
  alcohol      boolean not null default false,  -- 전날 음주
  caffeine     boolean not null default false,  -- 전날 오후 카페인
  memo         text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, day)
);
drop trigger if exists trg_hub_daily_touch on public.hub_daily_logs;
create trigger trg_hub_daily_touch before update on public.hub_daily_logs for each row execute function public.touch_updated_at();

-- 직접 등록 일정 (개인/커플/면접/기타)
create table if not exists public.hub_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null,
  day         date not null,
  start_time  text check (start_time is null or start_time ~ '^\d{2}:\d{2}$'),
  end_time    text check (end_time is null or end_time ~ '^\d{2}:\d{2}$'),
  place       text not null default '',
  category    text not null default '개인' check (category in ('개인','커플','면접','기타')),
  memo        text not null default '',
  source      text not null default 'manual' check (source in ('manual','ai')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists hub_events_user_day on public.hub_events (user_id, day);
drop trigger if exists trg_hub_events_touch on public.hub_events;
create trigger trg_hub_events_touch before update on public.hub_events for each row execute function public.touch_updated_at();

-- 빠른 메모 / 할 일
create table if not exists public.hub_notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null default 'memo' check (kind in ('memo','todo')),
  body        text not null,
  done        boolean not null default false,
  pinned      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists hub_notes_user on public.hub_notes (user_id, kind, done, created_at desc);
drop trigger if exists trg_hub_notes_touch on public.hub_notes;
create trigger trg_hub_notes_touch before update on public.hub_notes for each row execute function public.touch_updated_at();

-- 권한과 RLS
do $$
declare t text;
begin
  foreach t in array array['hub_daily_logs','hub_events','hub_notes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
