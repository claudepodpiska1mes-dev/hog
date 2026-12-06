-- 001_schema.sql
-- Таблицы, индексы, RLS. Серверные функции — в 002_functions.sql.
-- Правило проекта: студент имеет только anon key и может вызвать что угодно из DevTools,
-- поэтому каждая таблица со звёздами/ответами/решениями наглухо закрыта RLS,
-- а пишут в неё только SECURITY DEFINER функции из 002.

create extension if not exists pgcrypto;

grant usage on schema public to anon, authenticated;

-- =========================================================================
-- ПРОФИЛИ И ФАКУЛЬТЕТЫ
-- =========================================================================

create table public.houses (
  id text primary key check (id in ('gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff')),
  name_ru text not null,
  colors jsonb not null default '{}'::jsonb,
  crest_url text
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  login text not null unique,
  display_name text not null,
  role text not null default 'student' check (role in ('student', 'admin', 'superadmin')),
  admin_permissions text[] not null default '{}'::text[]
    check (admin_permissions <@ array['players','stars','sorting','challenges','minigames','shop','event','stats','admins']::text[]),
  house text references public.houses (id),
  sorting_allowed boolean not null default true,
  is_blocked boolean not null default false,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create index profiles_house_idx on public.profiles (house);
create index profiles_role_idx on public.profiles (role);

-- =========================================================================
-- ЗВЁЗДЫ
-- =========================================================================

create table public.star_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount integer not null,
  kind text not null check (kind in ('earned', 'purchased', 'spent', 'admin')),
  counts_for_rating boolean not null default true,
  source_type text not null check (source_type in ('sorting', 'challenge', 'minigame', 'purchase', 'admin')),
  source_id uuid,
  reason text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create index star_tx_user_idx on public.star_transactions (user_id);

-- Идемпотентность начислений: одно и то же (пользователь, источник, id источника)
-- не может начислить звёзды дважды. На списания (kind='spent') и ручные правки
-- админа (kind='admin') это ограничение не действует — они не одноразовые.
create unique index star_tx_idempotent_credit on public.star_transactions (user_id, source_type, source_id)
  where kind in ('earned', 'purchased');

-- =========================================================================
-- РАСПРЕДЕЛЕНИЕ
-- =========================================================================

create table public.sorting_questions (
  id uuid primary key default gen_random_uuid(),
  position integer not null default 0,
  text text not null,
  is_active boolean not null default true
);

create table public.sorting_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.sorting_questions (id) on delete cascade,
  text text not null,
  points jsonb not null default '{}'::jsonb,
  position integer not null default 0
);

create index sorting_options_question_idx on public.sorting_options (question_id);

create table public.sorting_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  answers jsonb not null,
  scores jsonb not null,
  house text not null references public.houses (id),
  created_at timestamptz not null default now()
);

create index sorting_results_user_idx on public.sorting_results (user_id);

-- =========================================================================
-- ИСПЫТАНИЯ
-- =========================================================================

create table public.challenge_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  position integer not null default 0,
  is_open boolean not null default false
);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.challenge_categories (id) on delete cascade,
  title text not null,
  body text not null,
  type text not null check (type in ('text', 'single', 'multi', 'number', 'codeword', 'decode')),
  options jsonb,
  base_reward integer not null default 10,
  hint_cost integer not null default 3,
  hint_penalty integer not null default 2,
  max_hints integer not null default 3,
  is_open boolean not null default false,
  position integer not null default 0
);

create index challenges_category_idx on public.challenges (category_id);

-- Правильные ответы и подсказки — единственная таблица без SELECT ни для кого,
-- кроме админов с правом 'challenges'. Студент не должен увидеть её даже в Network-таб.
create table public.challenge_secrets (
  challenge_id uuid primary key references public.challenges (id) on delete cascade,
  answers jsonb not null default '[]'::jsonb,
  hints text[] not null default '{}'::text[],
  case_sensitive boolean not null default false
);

create table public.challenge_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  hints_used integer not null default 0,
  attempts integer not null default 0,
  solved_at timestamptz,
  reward integer,
  unique (user_id, challenge_id)
);

create index challenge_progress_user_idx on public.challenge_progress (user_id);

-- Купленные подсказки сохраняются отдельно от challenge_secrets: это уже
-- оплаченная студентом копия текста, её можно безопасно читать своей строкой.
create table public.challenge_hint_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  hint_no integer not null check (hint_no between 1 and 3),
  hint_text text not null,
  purchased_at timestamptz not null default now(),
  unique (user_id, challenge_id, hint_no)
);

create index challenge_hint_purchases_user_idx on public.challenge_hint_purchases (user_id);

-- =========================================================================
-- МИНИ-ИГРЫ
-- =========================================================================

create table public.minigames (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('memory', 'potions', 'symbols', 'artifacts', 'spells', 'chess')),
  title text not null,
  description text,
  rules text,
  config jsonb not null default '{}'::jsonb,
  time_limit_sec integer,
  max_attempts integer not null default 3,
  reward integer not null default 15,
  allow_repeat_reward boolean not null default false,
  is_enabled boolean not null default false,
  position integer not null default 0
);

-- Банк авторских головоломок (нужен шахматам: FEN + решение задаёт админ).
-- Для процедурных игр (память, зелья, символы, артефакты, заклинания) не используется —
-- их головоломка генерируется на лету в start_minigame из minigames.config и seed.
create table public.minigame_puzzles (
  id uuid primary key default gen_random_uuid(),
  minigame_id uuid not null references public.minigames (id) on delete cascade,
  data jsonb not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index minigame_puzzles_minigame_idx on public.minigame_puzzles (minigame_id);

create table public.minigame_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  minigame_id uuid not null references public.minigames (id) on delete cascade,
  seed bigint not null,
  puzzle jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  success boolean,
  reward integer
);

create index minigame_sessions_user_idx on public.minigame_sessions (user_id, minigame_id);

-- Решение живёт в отдельной таблице без единой policy — к ней нет доступа
-- даже у админа через API, только изнутри SECURITY DEFINER функций.
create table public.minigame_session_solutions (
  session_id uuid primary key references public.minigame_sessions (id) on delete cascade,
  solution jsonb not null
);

-- =========================================================================
-- МАГАЗИН ЗВЁЗД
-- =========================================================================

create table public.shop_packages (
  id uuid primary key default gen_random_uuid(),
  stars integer not null check (stars > 0),
  price numeric(10, 2) not null default 0,
  currency text,
  is_active boolean not null default false,
  position integer not null default 0
);

create table public.purchase_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  package_id uuid not null references public.shop_packages (id),
  stars integer not null,
  price numeric(10, 2) not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  payment_provider text,
  note text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index purchase_requests_user_idx on public.purchase_requests (user_id);
create index purchase_requests_status_idx on public.purchase_requests (status);

-- =========================================================================
-- МЕРОПРИЯТИЕ И АУДИТ
-- =========================================================================

-- Таблица-одиночка: id boolean + check(id) гарантирует ровно одну строку.
create table public.event_settings (
  id boolean primary key default true check (id),
  is_running boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  current_stage text,
  leaderboard_visible boolean not null default true,
  leaderboard_frozen_at timestamptz
);

create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles (id),
  action text not null,
  target jsonb,
  payload jsonb,
  created_at timestamptz not null default now()
);

create index admin_audit_log_admin_idx on public.admin_audit_log (admin_id);

-- =========================================================================
-- ТРИГГЕР: auth.users -> profiles
-- =========================================================================
-- Edge Function admin-users создаёt auth-пользователя с user_metadata
-- {login, display_name, role?}; эта функция переносит их в profiles.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, login, display_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'login', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'role', 'student')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =========================================================================
-- ВКЛЮЧАЕМ RLS ВЕЗДЕ
-- =========================================================================

alter table public.houses enable row level security;
alter table public.profiles enable row level security;
alter table public.star_transactions enable row level security;
alter table public.sorting_questions enable row level security;
alter table public.sorting_options enable row level security;
alter table public.sorting_results enable row level security;
alter table public.challenge_categories enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_secrets enable row level security;
alter table public.challenge_progress enable row level security;
alter table public.challenge_hint_purchases enable row level security;
alter table public.minigames enable row level security;
alter table public.minigame_puzzles enable row level security;
alter table public.minigame_sessions enable row level security;
alter table public.minigame_session_solutions enable row level security;
alter table public.shop_packages enable row level security;
alter table public.purchase_requests enable row level security;
alter table public.event_settings enable row level security;
alter table public.admin_audit_log enable row level security;

-- minigame_session_solutions и challenge_secrets не получают НИ ОДНОЙ policy ниже —
-- значит ни anon, ни authenticated, ни даже GRANT-наделённый admin-API-вызов не
-- прочитает их напрямую. Доступ — только из функций 002 (владелец функций их видит).

-- =========================================================================
-- ПОМОЩНИКИ ДЛЯ ПОЛИТИК (полные версии — в 002_functions.sql)
-- =========================================================================
-- has_perm/is_superadmin нужны уже здесь, в самих CREATE POLICY, поэтому
-- создаём их в этой же миграции, а не в 002.

create or replace function public.has_perm(p_perm text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and is_blocked = false
      and (role = 'superadmin' or (role = 'admin' and p_perm = any (admin_permissions)))
  );
$$;

revoke all on function public.has_perm(text) from public, anon;
grant execute on function public.has_perm(text) to authenticated;

create or replace function public.is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'superadmin' and is_blocked = false
  );
$$;

revoke all on function public.is_superadmin() from public, anon;
grant execute on function public.is_superadmin() to authenticated;

-- Любой админ (вне зависимости от конкретных admin_permissions) может ЧИТАТЬ профили —
-- это обычный список игроков, не секрет. А вот ПИСАТЬ в profiles всё ещё разрешено только
-- тем, у кого есть конкретное право ('players'/'admins', см. policy ниже).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role in ('admin', 'superadmin') and is_blocked = false
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- =========================================================================
-- GRANTS + ПОЛИТИКИ ПО ТАБЛИЦАМ
-- =========================================================================

-- houses: читают все вошедшие; правит только суперадмин (их всего 4, это редкая правка).
grant select, update on public.houses to authenticated;
create policy houses_select on public.houses for select to authenticated using (true);
create policy houses_update on public.houses for update to authenticated
  using (public.is_superadmin()) with check (public.is_superadmin());

-- profiles: свою строку видит каждый; админы с правом 'players' видят и правят все.
-- INSERT делает только триггер (работает от имени владельца, GRANT не нужен).
grant select, update on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
-- 'players' правит обычных игроков; 'admins' отдельно — потому что управление другими
-- админами (их admin_permissions) — более чувствительная операция на той же таблице.
create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.has_perm('players') or public.has_perm('admins'))
  with check (public.has_perm('players') or public.has_perm('admins'));

-- star_transactions: только читать свои; пишут исключительно функции из 002.
grant select on public.star_transactions to authenticated;
create policy star_tx_select on public.star_transactions for select to authenticated
  using (user_id = auth.uid() or public.has_perm('stars'));

-- sorting_questions/options: студенты идут через RPC get_sorting_questions()
-- (там баллы не отдаются), прямого SELECT у них нет вообще. Админы — полный CRUD.
grant select, insert, update, delete on public.sorting_questions to authenticated;
create policy sorting_questions_admin on public.sorting_questions for all to authenticated
  using (public.has_perm('sorting')) with check (public.has_perm('sorting'));

grant select, insert, update, delete on public.sorting_options to authenticated;
create policy sorting_options_admin on public.sorting_options for all to authenticated
  using (public.has_perm('sorting')) with check (public.has_perm('sorting'));

grant select on public.sorting_results to authenticated;
create policy sorting_results_select on public.sorting_results for select to authenticated
  using (user_id = auth.uid() or public.has_perm('players'));

-- challenge_categories/challenges: открытые видят все, закрытые — только админы 'challenges'.
grant select, insert, update, delete on public.challenge_categories to authenticated;
create policy challenge_categories_select on public.challenge_categories for select to authenticated
  using (is_open or public.has_perm('challenges'));
create policy challenge_categories_admin on public.challenge_categories for insert to authenticated
  with check (public.has_perm('challenges'));
create policy challenge_categories_admin_upd on public.challenge_categories for update to authenticated
  using (public.has_perm('challenges')) with check (public.has_perm('challenges'));
create policy challenge_categories_admin_del on public.challenge_categories for delete to authenticated
  using (public.has_perm('challenges'));

grant select, insert, update, delete on public.challenges to authenticated;
create policy challenges_select on public.challenges for select to authenticated
  using (
    public.has_perm('challenges')
    or (is_open and exists (
      select 1 from public.challenge_categories c where c.id = category_id and c.is_open
    ))
  );
create policy challenges_admin on public.challenges for insert to authenticated
  with check (public.has_perm('challenges'));
create policy challenges_admin_upd on public.challenges for update to authenticated
  using (public.has_perm('challenges')) with check (public.has_perm('challenges'));
create policy challenges_admin_del on public.challenges for delete to authenticated
  using (public.has_perm('challenges'));

-- challenge_secrets: единственные, кто видит ответы и подсказки до покупки, — админы 'challenges'.
grant select, insert, update, delete on public.challenge_secrets to authenticated;
create policy challenge_secrets_admin on public.challenge_secrets for all to authenticated
  using (public.has_perm('challenges')) with check (public.has_perm('challenges'));

grant select on public.challenge_progress to authenticated;
create policy challenge_progress_select on public.challenge_progress for select to authenticated
  using (user_id = auth.uid() or public.has_perm('challenges'));

grant select on public.challenge_hint_purchases to authenticated;
create policy challenge_hint_purchases_select on public.challenge_hint_purchases for select to authenticated
  using (user_id = auth.uid() or public.has_perm('challenges'));

-- minigames: включённые видят все, выключенные — только админы 'minigames'.
grant select, insert, update, delete on public.minigames to authenticated;
create policy minigames_select on public.minigames for select to authenticated
  using (is_enabled or public.has_perm('minigames'));
create policy minigames_admin on public.minigames for insert to authenticated
  with check (public.has_perm('minigames'));
create policy minigames_admin_upd on public.minigames for update to authenticated
  using (public.has_perm('minigames')) with check (public.has_perm('minigames'));
create policy minigames_admin_del on public.minigames for delete to authenticated
  using (public.has_perm('minigames'));

-- minigame_puzzles: банк авторских головоломок (решение шахмат и т.п.) — никогда не виден студенту.
grant select, insert, update, delete on public.minigame_puzzles to authenticated;
create policy minigame_puzzles_admin on public.minigame_puzzles for all to authenticated
  using (public.has_perm('minigames')) with check (public.has_perm('minigames'));

grant select on public.minigame_sessions to authenticated;
create policy minigame_sessions_select on public.minigame_sessions for select to authenticated
  using (user_id = auth.uid() or public.has_perm('minigames'));

-- shop_packages: активные видят все, остальные — только админы 'shop'.
grant select, insert, update, delete on public.shop_packages to authenticated;
create policy shop_packages_select on public.shop_packages for select to authenticated
  using (is_active or public.has_perm('shop'));
create policy shop_packages_admin on public.shop_packages for insert to authenticated
  with check (public.has_perm('shop'));
create policy shop_packages_admin_upd on public.shop_packages for update to authenticated
  using (public.has_perm('shop')) with check (public.has_perm('shop'));
create policy shop_packages_admin_del on public.shop_packages for delete to authenticated
  using (public.has_perm('shop'));

grant select on public.purchase_requests to authenticated;
create policy purchase_requests_select on public.purchase_requests for select to authenticated
  using (user_id = auth.uid() or public.has_perm('shop'));

-- event_settings: статус читают все вошедшие; меняет только 'event'.
grant select, update on public.event_settings to authenticated;
create policy event_settings_select on public.event_settings for select to authenticated using (true);
create policy event_settings_update on public.event_settings for update to authenticated
  using (public.has_perm('event')) with check (public.has_perm('event'));

-- admin_audit_log: виден только админам с правом 'admins' (управление админами) и суперадмину.
grant select on public.admin_audit_log to authenticated;
create policy admin_audit_log_select on public.admin_audit_log for select to authenticated
  using (public.has_perm('admins') or public.is_superadmin());

-- =========================================================================
-- VIEWS: рейтинг
-- =========================================================================
-- player_balances не выдаётся наружу (нет grant) — иначе любой студент увидит
-- баланс всех через `select * from player_balances`. Используется только отсюда же,
-- как часть leaderboard_players/leaderboard_houses (view исполняется от имени
-- владельца-postgres, который не ограничен RLS star_transactions).

create view public.player_balances as
select
  user_id,
  sum(amount) filter (where counts_for_rating) as earned_stars,
  sum(amount) as balance
from public.star_transactions
group by user_id;

-- Для рейтинга отдельно: "заморозка" (event_settings.leaderboard_frozen_at) должна реально
-- останавливать подсчёт очков на снимке времени, а не просто быть галочкой в админке без
-- эффекта. На живой баланс/магазин (player_balances выше) заморозка не влияет — это только
-- про отображение соревновательного рейтинга.
create view public.leaderboard_earned_stars as
select
  st.user_id,
  sum(st.amount) filter (where st.counts_for_rating) as earned_stars
from public.star_transactions st
where st.created_at <= coalesce((select leaderboard_frozen_at from public.event_settings where id = true), now())
group by st.user_id;

create view public.leaderboard_players as
select
  p.id,
  p.display_name,
  p.house,
  coalesce(b.earned_stars, 0)::integer as earned_stars,
  rank() over (order by coalesce(b.earned_stars, 0) desc) as rank
from public.profiles p
left join public.leaderboard_earned_stars b on b.user_id = p.id
where p.role = 'student';

create view public.leaderboard_houses as
select
  h.id,
  h.name_ru,
  h.crest_url,
  coalesce(sum(b.earned_stars), 0)::integer as earned_stars,
  rank() over (order by coalesce(sum(b.earned_stars), 0) desc) as rank
from public.houses h
left join public.profiles p on p.house = h.id and p.role = 'student'
left join public.leaderboard_earned_stars b on b.user_id = p.id
group by h.id, h.name_ru, h.crest_url;

grant select on public.leaderboard_players to authenticated;
grant select on public.leaderboard_houses to authenticated;
