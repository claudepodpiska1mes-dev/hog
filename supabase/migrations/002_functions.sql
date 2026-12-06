-- 002_functions.sql
-- Все серверные функции (SECURITY DEFINER). has_perm/is_superadmin — в 001 (нужны там для policy).
-- Шаблон и правила — в скилле supabase-secure-rpc.

-- =========================================================================
-- ОБЩИЕ ПОМОЩНИКИ
-- =========================================================================

create or replace function public.assert_perm(p_perm text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_perm(p_perm) then
    raise exception 'forbidden';
  end if;
end;
$$;
revoke all on function public.assert_perm(text) from public, anon;
grant execute on function public.assert_perm(text) to authenticated;

-- Блокирует действие, если пользователь не найден/заблокирован или мероприятие не запущено.
create or replace function public.assert_active_player()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_blocked boolean;
  v_running boolean;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  select is_blocked into v_blocked from public.profiles where id = auth.uid();
  if v_blocked is null then
    raise exception 'profile_not_found';
  end if;
  if v_blocked then
    raise exception 'blocked';
  end if;

  select is_running into v_running from public.event_settings where id = true;
  if not coalesce(v_running, false) then
    raise exception 'event_not_running';
  end if;
end;
$$;
revoke all on function public.assert_active_player() from public, anon;
grant execute on function public.assert_active_player() to authenticated;

create or replace function public.normalize_answer(p_text text, p_case_sensitive boolean)
returns text
language sql
immutable
as $$
  select case
    when p_case_sensitive then btrim(regexp_replace(p_text, '\s+', ' ', 'g'))
    else lower(replace(btrim(regexp_replace(p_text, '\s+', ' ', 'g')), 'ё', 'е'))
  end;
$$;
revoke all on function public.normalize_answer(text, boolean) from public, anon;
grant execute on function public.normalize_answer(text, boolean) to authenticated;

create or replace function public.touch_last_seen()
returns void
language sql
security definer
set search_path = public
as $$
  update public.profiles set last_seen_at = now() where id = auth.uid();
$$;
revoke all on function public.touch_last_seen() from public, anon;
grant execute on function public.touch_last_seen() to authenticated;

-- =========================================================================
-- РАСПРЕДЕЛЕНИЕ
-- =========================================================================

-- Вопросы + варианты без points — безопасная замена прямого SELECT, у которого нет RLS-доступа.
create or replace function public.get_sorting_questions()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'questions', coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', q.id,
          'text', q.text,
          'position', q.position,
          'options', (
            select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text) order by o.position), '[]'::jsonb)
            from public.sorting_options o
            where o.question_id = q.id
          )
        )
        order by q.position
      ),
      '[]'::jsonb
    )
  )
  from public.sorting_questions q
  where q.is_active;
$$;
revoke all on function public.get_sorting_questions() from public, anon;
grant execute on function public.get_sorting_questions() to authenticated;

-- p_answers: [{"question_id": "...", "option_id": "..."}, ...]
-- Баллы берутся из sorting_options.points на сервере — клиентским scores не доверяем.
create or replace function public.complete_sorting(p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sorting_allowed boolean;
  v_scores jsonb := '{}'::jsonb;
  v_house text;
  v_result_id uuid;
  v_item jsonb;
  v_question_id uuid;
  v_option_id uuid;
  v_points jsonb;
  v_house_key text;
  v_add numeric;
begin
  perform public.assert_active_player();

  select sorting_allowed into v_sorting_allowed from public.profiles where id = v_uid;
  if not coalesce(v_sorting_allowed, false) then
    raise exception 'sorting_not_allowed';
  end if;

  if jsonb_typeof(p_answers) is distinct from 'array' or jsonb_array_length(p_answers) = 0 then
    raise exception 'invalid_answers';
  end if;

  for v_item in select * from jsonb_array_elements(p_answers)
  loop
    v_question_id := (v_item ->> 'question_id')::uuid;
    v_option_id := (v_item ->> 'option_id')::uuid;

    select points into v_points
    from public.sorting_options
    where id = v_option_id and question_id = v_question_id;

    if v_points is null then
      raise exception 'invalid_option';
    end if;

    for v_house_key, v_add in select key, value::numeric from jsonb_each_text(v_points)
    loop
      v_scores := jsonb_set(
        v_scores,
        array[v_house_key],
        to_jsonb(coalesce((v_scores ->> v_house_key)::numeric, 0) + v_add)
      );
    end loop;
  end loop;

  select key into v_house
  from jsonb_each_text(v_scores)
  order by value::numeric desc, random()
  limit 1;

  if v_house is null then
    raise exception 'no_scores';
  end if;

  insert into public.sorting_results (user_id, answers, scores, house)
  values (v_uid, p_answers, v_scores, v_house)
  returning id into v_result_id;

  update public.profiles set house = v_house, sorting_allowed = false where id = v_uid;

  insert into public.star_transactions (user_id, amount, kind, counts_for_rating, source_type, source_id, reason, created_by)
  values (v_uid, 10, 'earned', true, 'sorting', v_result_id, 'Распределение', v_uid)
  on conflict do nothing;

  return jsonb_build_object('house', v_house, 'scores', v_scores);
end;
$$;
revoke all on function public.complete_sorting(jsonb) from public, anon;
grant execute on function public.complete_sorting(jsonb) to authenticated;

-- =========================================================================
-- ИСПЫТАНИЯ
-- =========================================================================

-- p_answer: {"value": "..."} для text/codeword/decode/number,
--           {"option_id": "..."} для single, {"option_ids": [...]} для multi.
create or replace function public.submit_answer(p_challenge_id uuid, p_answer jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_challenge record;
  v_secret record;
  v_progress record;
  v_correct boolean := false;
  v_reward integer := 0;
begin
  perform public.assert_active_player();

  select c.*, cat.is_open as category_open into v_challenge
  from public.challenges c
  join public.challenge_categories cat on cat.id = c.category_id
  where c.id = p_challenge_id;

  if v_challenge is null then
    raise exception 'challenge_not_found';
  end if;
  if not (v_challenge.is_open and v_challenge.category_open) then
    raise exception 'challenge_closed';
  end if;

  select * into v_secret from public.challenge_secrets where challenge_id = p_challenge_id;
  if v_secret is null then
    raise exception 'challenge_misconfigured';
  end if;

  insert into public.challenge_progress (user_id, challenge_id)
  values (v_uid, p_challenge_id)
  on conflict (user_id, challenge_id) do nothing;

  select * into v_progress
  from public.challenge_progress
  where user_id = v_uid and challenge_id = p_challenge_id
  for update;

  if v_progress.solved_at is not null then
    return jsonb_build_object('correct', true, 'reward', 0, 'already_solved', true);
  end if;

  -- Важно: это CASE-выражение (searched CASE), а не управляющий CASE...END CASE —
  -- поэтому несколько значений в одном WHEN через запятую тут недопустимы,
  -- и "text"/"codeword"/"decode" объединены через IN().
  v_correct := case
    when v_challenge.type in ('text', 'codeword', 'decode') then
      exists (
        select 1 from jsonb_array_elements_text(v_secret.answers) a
        where public.normalize_answer(a, v_secret.case_sensitive)
            = public.normalize_answer(p_answer ->> 'value', v_secret.case_sensitive)
      )
    when v_challenge.type = 'number' then
      exists (
        select 1 from jsonb_array_elements_text(v_secret.answers) a
        where replace(a, ',', '.')::numeric = replace(p_answer ->> 'value', ',', '.')::numeric
      )
    when v_challenge.type = 'single' then
      jsonb_array_length(v_secret.answers) = 1
      and v_secret.answers @> jsonb_build_array(p_answer ->> 'option_id')
    when v_challenge.type = 'multi' then
      (select coalesce(jsonb_agg(x order by x), '[]'::jsonb) from jsonb_array_elements_text(p_answer -> 'option_ids') x)
        = (select coalesce(jsonb_agg(x order by x), '[]'::jsonb) from jsonb_array_elements_text(v_secret.answers) x)
    else false
  end;

  update public.challenge_progress
  set
    attempts = attempts + 1,
    solved_at = case when v_correct then now() else solved_at end,
    reward = case when v_correct then greatest(0, v_challenge.base_reward - v_challenge.hint_penalty * hints_used) else reward end
  where user_id = v_uid and challenge_id = p_challenge_id
  returning reward into v_reward;

  if v_correct then
    insert into public.star_transactions (user_id, amount, kind, counts_for_rating, source_type, source_id, reason, created_by)
    values (v_uid, v_reward, 'earned', true, 'challenge', p_challenge_id, v_challenge.title, v_uid)
    on conflict do nothing;
  else
    v_reward := 0;
  end if;

  return jsonb_build_object('correct', v_correct, 'reward', v_reward);
end;
$$;
revoke all on function public.submit_answer(uuid, jsonb) from public, anon;
grant execute on function public.submit_answer(uuid, jsonb) to authenticated;

create or replace function public.buy_hint(p_challenge_id uuid, p_hint_no integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_challenge record;
  v_secret record;
  v_progress record;
  v_balance numeric;
  v_hint_text text;
begin
  perform public.assert_active_player();

  if p_hint_no < 1 or p_hint_no > 3 then
    raise exception 'invalid_hint_no';
  end if;

  select c.*, cat.is_open as category_open into v_challenge
  from public.challenges c
  join public.challenge_categories cat on cat.id = c.category_id
  where c.id = p_challenge_id;

  if v_challenge is null or not (v_challenge.is_open and v_challenge.category_open) then
    raise exception 'challenge_closed';
  end if;
  if p_hint_no > v_challenge.max_hints then
    raise exception 'hint_not_available';
  end if;

  select * into v_secret from public.challenge_secrets where challenge_id = p_challenge_id;
  if v_secret is null or v_secret.hints[p_hint_no] is null then
    raise exception 'hint_not_configured';
  end if;
  v_hint_text := v_secret.hints[p_hint_no];

  insert into public.challenge_progress (user_id, challenge_id)
  values (v_uid, p_challenge_id)
  on conflict (user_id, challenge_id) do nothing;

  select * into v_progress
  from public.challenge_progress
  where user_id = v_uid and challenge_id = p_challenge_id
  for update;

  if v_progress.solved_at is not null then
    raise exception 'already_solved';
  end if;
  if p_hint_no <> v_progress.hints_used + 1 then
    raise exception 'wrong_hint_order';
  end if;

  -- Блокируем сами звёзды пользователя на время проверки баланса — защита от двойной
  -- траты при одновременных вызовах из двух вкладок.
  perform 1 from public.profiles where id = v_uid for update;

  select coalesce(sum(amount), 0) into v_balance from public.star_transactions where user_id = v_uid;
  if v_balance < v_challenge.hint_cost then
    raise exception 'not_enough_stars';
  end if;

  insert into public.challenge_hint_purchases (user_id, challenge_id, hint_no, hint_text)
  values (v_uid, p_challenge_id, p_hint_no, v_hint_text);

  update public.challenge_progress set hints_used = p_hint_no
  where user_id = v_uid and challenge_id = p_challenge_id;

  insert into public.star_transactions (user_id, amount, kind, counts_for_rating, source_type, source_id, reason, created_by)
  values (v_uid, -v_challenge.hint_cost, 'spent', false, 'challenge', p_challenge_id, 'Подсказка ' || p_hint_no, v_uid);

  return jsonb_build_object('hint_text', v_hint_text, 'balance', v_balance - v_challenge.hint_cost);
end;
$$;
revoke all on function public.buy_hint(uuid, integer) from public, anon;
grant execute on function public.buy_hint(uuid, integer) to authenticated;

create or replace function public.get_my_hints(p_challenge_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('hint_no', hint_no, 'hint_text', hint_text) order by hint_no), '[]'::jsonb)
  from public.challenge_hint_purchases
  where user_id = auth.uid() and challenge_id = p_challenge_id;
$$;
revoke all on function public.get_my_hints(uuid) from public, anon;
grant execute on function public.get_my_hints(uuid) to authenticated;

-- =========================================================================
-- МИНИ-ИГРЫ
-- =========================================================================
-- fn_generate_minigame_puzzle/fn_verify_minigame_solution — диспетчер по kind.
-- Сейчас оба всегда бросают ошибку: сама генерация и проверка для каждой игры
-- появятся на Этапе 5 вместе с её фронтендом (minigame-builder). Это не "заглушка
-- в проде" — minigames.is_enabled по умолчанию false, пока админ не включит игру,
-- а включать её раньше своего фронтенда никто не будет.

create or replace function public.fn_generate_minigame_puzzle(p_kind text, p_config jsonb, p_seed bigint)
returns table (puzzle jsonb, solution jsonb)
language plpgsql
security definer
set search_path = public
as $$
begin
  case p_kind
    when 'memory', 'potions', 'symbols', 'artifacts', 'spells', 'chess' then
      raise exception 'minigame_kind_not_implemented_yet' using detail = p_kind;
    else
      raise exception 'unknown_minigame_kind';
  end case;
end;
$$;
revoke all on function public.fn_generate_minigame_puzzle(text, jsonb, bigint) from public, anon, authenticated;

create or replace function public.fn_verify_minigame_solution(p_kind text, p_solution jsonb, p_submitted jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  case p_kind
    when 'memory', 'potions', 'symbols', 'artifacts', 'spells', 'chess' then
      raise exception 'minigame_kind_not_implemented_yet' using detail = p_kind;
    else
      raise exception 'unknown_minigame_kind';
  end case;
end;
$$;
revoke all on function public.fn_verify_minigame_solution(text, jsonb, jsonb) from public, anon, authenticated;

create or replace function public.start_minigame(p_minigame_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_game record;
  v_attempts integer;
  v_seed bigint;
  v_puzzle jsonb;
  v_solution jsonb;
  v_session_id uuid;
begin
  perform public.assert_active_player();

  select * into v_game from public.minigames where id = p_minigame_id and is_enabled;
  if v_game is null then
    raise exception 'minigame_not_available';
  end if;

  select count(*) into v_attempts
  from public.minigame_sessions
  where user_id = v_uid and minigame_id = p_minigame_id;

  if v_attempts >= v_game.max_attempts then
    raise exception 'no_attempts_left';
  end if;

  v_seed := (floor(random() * 9000000000))::bigint + 1;

  select g.puzzle, g.solution into v_puzzle, v_solution
  from public.fn_generate_minigame_puzzle(v_game.kind, v_game.config, v_seed) g;

  insert into public.minigame_sessions (user_id, minigame_id, seed, puzzle)
  values (v_uid, p_minigame_id, v_seed, v_puzzle)
  returning id into v_session_id;

  insert into public.minigame_session_solutions (session_id, solution)
  values (v_session_id, v_solution);

  return jsonb_build_object('session_id', v_session_id, 'puzzle', v_puzzle, 'time_limit_sec', v_game.time_limit_sec);
end;
$$;
revoke all on function public.start_minigame(uuid) from public, anon;
grant execute on function public.start_minigame(uuid) to authenticated;

create or replace function public.finish_minigame(p_session_id uuid, p_solution jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_session record;
  v_game record;
  v_secret record;
  v_correct boolean;
  v_elapsed numeric;
  v_reward integer := 0;
  v_already_rewarded boolean;
begin
  perform public.assert_active_player();

  select * into v_session
  from public.minigame_sessions
  where id = p_session_id and user_id = v_uid
  for update;

  if v_session is null then
    raise exception 'session_not_found';
  end if;
  if v_session.finished_at is not null then
    return jsonb_build_object('success', v_session.success, 'reward', coalesce(v_session.reward, 0), 'already_finished', true);
  end if;

  select * into v_game from public.minigames where id = v_session.minigame_id;
  select * into v_secret from public.minigame_session_solutions where session_id = p_session_id;

  v_elapsed := extract(epoch from (now() - v_session.started_at));
  if v_game.time_limit_sec is not null and v_elapsed > v_game.time_limit_sec then
    v_correct := false;
  else
    v_correct := public.fn_verify_minigame_solution(v_game.kind, v_secret.solution, p_solution);
  end if;

  if v_correct and not v_game.allow_repeat_reward then
    select exists (
      select 1
      from public.star_transactions st
      join public.minigame_sessions ms on ms.id = st.source_id
      where st.user_id = v_uid and st.source_type = 'minigame' and ms.minigame_id = v_game.id
    ) into v_already_rewarded;
  else
    v_already_rewarded := false;
  end if;

  if v_correct and not v_already_rewarded then
    v_reward := v_game.reward;
  end if;

  update public.minigame_sessions
  set finished_at = now(), success = v_correct, reward = v_reward
  where id = p_session_id;

  if v_reward > 0 then
    insert into public.star_transactions (user_id, amount, kind, counts_for_rating, source_type, source_id, reason, created_by)
    values (v_uid, v_reward, 'earned', true, 'minigame', p_session_id, v_game.title, v_uid)
    on conflict do nothing;
  end if;

  return jsonb_build_object('success', v_correct, 'reward', v_reward);
end;
$$;
revoke all on function public.finish_minigame(uuid, jsonb) from public, anon;
grant execute on function public.finish_minigame(uuid, jsonb) to authenticated;

-- =========================================================================
-- МАГАЗИН ЗВЁЗД
-- =========================================================================

create or replace function public.request_purchase(p_package_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_pkg record;
  v_request_id uuid;
begin
  perform public.assert_active_player();

  select * into v_pkg from public.shop_packages where id = p_package_id and is_active;
  if v_pkg is null then
    raise exception 'package_not_available';
  end if;

  insert into public.purchase_requests (user_id, package_id, stars, price, status)
  values (v_uid, p_package_id, v_pkg.stars, v_pkg.price, 'pending')
  returning id into v_request_id;

  return jsonb_build_object('request_id', v_request_id);
end;
$$;
revoke all on function public.request_purchase(uuid) from public, anon;
grant execute on function public.request_purchase(uuid) to authenticated;

-- =========================================================================
-- АДМИН
-- =========================================================================

create or replace function public.admin_adjust_stars(p_user_id uuid, p_amount integer, p_reason text, p_counts_for_rating boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
begin
  perform public.assert_perm('stars');

  if p_amount = 0 then
    raise exception 'zero_amount';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  insert into public.star_transactions (user_id, amount, kind, counts_for_rating, source_type, source_id, reason, created_by)
  values (p_user_id, p_amount, 'admin', coalesce(p_counts_for_rating, false), 'admin', null, p_reason, v_admin);

  insert into public.admin_audit_log (admin_id, action, target, payload)
  values (v_admin, 'admin_adjust_stars', jsonb_build_object('user_id', p_user_id),
    jsonb_build_object('amount', p_amount, 'reason', p_reason, 'counts_for_rating', p_counts_for_rating));

  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_adjust_stars(uuid, integer, text, boolean) from public, anon;
grant execute on function public.admin_adjust_stars(uuid, integer, text, boolean) to authenticated;

create or replace function public.admin_review_purchase(p_request_id uuid, p_approve boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_req record;
begin
  perform public.assert_perm('shop');

  select * into v_req from public.purchase_requests where id = p_request_id for update;
  if v_req is null then
    raise exception 'request_not_found';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'already_reviewed';
  end if;

  update public.purchase_requests
  set status = case when p_approve then 'approved' else 'rejected' end,
      reviewed_by = v_admin,
      reviewed_at = now()
  where id = p_request_id;

  if p_approve then
    insert into public.star_transactions (user_id, amount, kind, counts_for_rating, source_type, source_id, reason, created_by)
    values (v_req.user_id, v_req.stars, 'purchased', false, 'purchase', p_request_id, 'Покупка звёзд', v_admin)
    on conflict do nothing;
  end if;

  insert into public.admin_audit_log (admin_id, action, target, payload)
  values (v_admin, 'admin_review_purchase', jsonb_build_object('request_id', p_request_id), jsonb_build_object('approve', p_approve));

  return jsonb_build_object('ok', true, 'status', case when p_approve then 'approved' else 'rejected' end);
end;
$$;
revoke all on function public.admin_review_purchase(uuid, boolean) from public, anon;
grant execute on function public.admin_review_purchase(uuid, boolean) to authenticated;

create or replace function public.admin_allow_resort(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
begin
  perform public.assert_perm('players');

  update public.profiles set sorting_allowed = true where id = p_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;

  insert into public.admin_audit_log (admin_id, action, target, payload)
  values (v_admin, 'admin_allow_resort', jsonb_build_object('user_id', p_user_id), '{}'::jsonb);

  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_allow_resort(uuid) from public, anon;
grant execute on function public.admin_allow_resort(uuid) to authenticated;

create or replace function public.admin_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  perform public.assert_perm('stats');

  select jsonb_build_object(
    'total_players', (select count(*) from public.profiles where role = 'student'),
    'blocked_players', (select count(*) from public.profiles where role = 'student' and is_blocked),
    'active_last_24h', (
      select count(*) from public.profiles
      where role = 'student' and last_seen_at > now() - interval '24 hours'
    ),
    'by_house', (
      select coalesce(jsonb_object_agg(house, cnt), '{}'::jsonb)
      from (
        select house, count(*) as cnt
        from public.profiles
        where role = 'student' and house is not null
        group by house
      ) t
    ),
    'solved_challenges', (select count(*) from public.challenge_progress where solved_at is not null),
    'successful_minigames', (select count(*) from public.minigame_sessions where success = true),
    'pending_purchases', (select count(*) from public.purchase_requests where status = 'pending')
  ) into v_result;

  return v_result;
end;
$$;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
