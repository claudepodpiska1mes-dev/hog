-- 009_minigame_chess.sql
-- Реализация kind='chess'. В отличие от остальных 5 игр, здесь ничего не генерируется —
-- админ заранее вносит задачи ("мат в N") в minigame_puzzles (FEN + решение), start_minigame
-- просто выбирает случайную активную задачу этой мини-игры. Решение (список ходов) — секрет,
-- как и везде, в minigame_session_solutions.
--
-- Упрощение (честно, не завышено): проверяется точное совпадение списка ходов с тем, что
-- ввёл админ — это не полноценный шахматный движок с проверкой правил и альтернативных матов,
-- а точное совпадение с одним каноничным решением. Для учебного мини-ивента этого достаточно.

create or replace function public.fn_generate_minigame_puzzle(p_kind text, p_config jsonb, p_seed bigint)
returns table (puzzle jsonb, solution jsonb)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pairs int;
  v_symbols jsonb;
  v_symbol text;
  v_layout jsonb := '[]'::jsonb;
  v_pool text[] := '{}';
  v_recipe_length int;
  v_ingredients jsonb;
  v_recipe jsonb;
  v_shuffled_pool jsonb;
  v_cipher text;
  v_messages jsonb;
  v_message text;
  v_shift int;
  v_encoded text;
  v_zones jsonb;
  v_items_to_find int;
  v_hidden_zones jsonb;
  v_shuffled_zones jsonb;
  v_spells jsonb;
  v_rounds int;
  v_picked jsonb;
  v_prompts jsonb := '[]'::jsonb;
  v_incantations jsonb := '[]'::jsonb;
  v_item jsonb;
  v_minigame_id uuid;
  v_puzzle_row record;
begin
  case p_kind
    when 'memory' then
      v_pairs := coalesce((p_config ->> 'pairs')::int, 8);
      v_symbols := coalesce(p_config -> 'symbols_set', '["🦉","🐍","🦁","🦅","⚡","🔮","🗝️","🕯️","📜","🧪","🪄","🐸"]'::jsonb);
      if jsonb_array_length(v_symbols) < v_pairs then
        raise exception 'minigame_misconfigured' using detail = 'symbols_set shorter than pairs';
      end if;
      for v_symbol in
        select * from jsonb_array_elements_text(v_symbols) order by random() limit v_pairs
      loop
        v_pool := v_pool || v_symbol || v_symbol;
      end loop;
      select coalesce(jsonb_agg(s order by r), '[]'::jsonb) into v_layout
      from (select s, random() as r from unnest(v_pool) as s) shuffled;
      return query select jsonb_build_object('layout', v_layout), jsonb_build_object('pairs', v_pairs);

    when 'potions' then
      v_recipe_length := coalesce((p_config ->> 'recipe_length')::int, 4);
      v_ingredients := coalesce(
        p_config -> 'ingredients',
        '["Хвост саламандры","Сушёная поганка","Змеиная кожа","Лунный камень","Паучья лапка","Полынь","Перец огня","Толчёный кварц"]'::jsonb
      );
      if jsonb_array_length(v_ingredients) < v_recipe_length then
        raise exception 'minigame_misconfigured' using detail = 'ingredients shorter than recipe_length';
      end if;
      select coalesce(jsonb_agg(v), '[]'::jsonb) into v_recipe
      from (select value as v from jsonb_array_elements_text(v_ingredients) order by random() limit v_recipe_length) t;
      select coalesce(jsonb_agg(v), '[]'::jsonb) into v_shuffled_pool
      from (select value as v from jsonb_array_elements_text(v_ingredients) order by random()) t;
      return query select
        jsonb_build_object('ingredients', v_shuffled_pool, 'recipe_length', v_recipe_length),
        jsonb_build_object('recipe', v_recipe);

    when 'symbols' then
      v_cipher := coalesce(p_config ->> 'cipher', 'caesar');
      v_messages := coalesce(p_config -> 'messages', '["Тайная комната откроется только достойным"]'::jsonb);
      select * into v_message from jsonb_array_elements_text(v_messages) order by random() limit 1;
      if v_cipher = 'caesar' then
        v_shift := coalesce((p_config ->> 'shift')::int, 1 + floor(random() * 25)::int);
        v_encoded := public.fn_cyrillic_caesar(v_message, v_shift);
        return query select jsonb_build_object('encoded', v_encoded, 'cipher', v_cipher), jsonb_build_object('plaintext', v_message);
      elsif v_cipher = 'atbash' then
        v_encoded := public.fn_cyrillic_atbash(v_message);
        return query select jsonb_build_object('encoded', v_encoded, 'cipher', v_cipher), jsonb_build_object('plaintext', v_message);
      else
        raise exception 'minigame_misconfigured' using detail = 'unsupported cipher: ' || v_cipher;
      end if;

    when 'artifacts' then
      v_zones := coalesce(
        p_config -> 'zones',
        '["Библиотека","Подземелья","Астрономическая башня","Теплицы","Большой зал","Запретный лес","Квиддичное поле","Совятня"]'::jsonb
      );
      v_items_to_find := coalesce((p_config ->> 'items_to_find')::int, 3);
      if jsonb_array_length(v_zones) < v_items_to_find then
        raise exception 'minigame_misconfigured' using detail = 'zones shorter than items_to_find';
      end if;
      select coalesce(jsonb_agg(v), '[]'::jsonb) into v_hidden_zones
      from (select value as v from jsonb_array_elements_text(v_zones) order by random() limit v_items_to_find) t;
      select coalesce(jsonb_agg(v), '[]'::jsonb) into v_shuffled_zones
      from (select value as v from jsonb_array_elements_text(v_zones) order by random()) t;
      return query select
        jsonb_build_object('zones', v_shuffled_zones, 'items_to_find', v_items_to_find),
        jsonb_build_object('hidden_zones', v_hidden_zones);

    when 'spells' then
      v_spells := coalesce(p_config -> 'spells', '[
        {"name": "Обезоруживающее заклятие", "incantation": "Экспеллиармус", "description": "Выбивает оружие или палочку из рук противника."},
        {"name": "Заклинание свечения", "incantation": "Люмос", "description": "Зажигает яркий свет на конце волшебной палочки."},
        {"name": "Манящее заклинание", "incantation": "Акцио", "description": "Притягивает названный предмет к произносящему."},
        {"name": "Заклинание щита", "incantation": "Протего", "description": "Создаёт магический щит, отражающий большинство заклятий."}
      ]'::jsonb);
      v_rounds := least(coalesce((p_config ->> 'rounds')::int, 3), jsonb_array_length(v_spells));
      select coalesce(jsonb_agg(v), '[]'::jsonb) into v_picked
      from (select value as v from jsonb_array_elements(v_spells) order by random() limit v_rounds) t;
      for v_item in select * from jsonb_array_elements(v_picked)
      loop
        v_prompts := v_prompts || jsonb_build_array(jsonb_build_object('description', v_item ->> 'description', 'name', v_item ->> 'name'));
        v_incantations := v_incantations || jsonb_build_array(v_item ->> 'incantation');
      end loop;
      return query select jsonb_build_object('prompts', v_prompts), jsonb_build_object('incantations', v_incantations);

    when 'chess' then
      -- Задачи приходят из minigame_puzzles, а не из config. Нужен сам minigame_id — его
      -- подкладывает start_minigame (см. обновлённую версию ниже) как config._minigame_id,
      -- не меняя сигнатуру этой функции для остальных 5 игр.
      v_minigame_id := (p_config ->> '_minigame_id')::uuid;
      select id, data into v_puzzle_row from public.minigame_puzzles
        where minigame_id = v_minigame_id and is_active
        order by random() limit 1;

      if v_puzzle_row is null then
        raise exception 'minigame_misconfigured' using detail = 'no active chess puzzles for this minigame';
      end if;

      return query select
        jsonb_build_object('fen', v_puzzle_row.data ->> 'fen', 'mate_in', (v_puzzle_row.data ->> 'mate_in')::int),
        jsonb_build_object('moves', v_puzzle_row.data -> 'solution_moves');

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
declare
  v_pairs int;
  v_moves int;
  v_matched boolean;
  v_correct_incantations jsonb;
  v_submitted_answers jsonb;
  v_i int;
begin
  case p_kind
    when 'memory' then
      v_pairs := (p_solution ->> 'pairs')::int;
      v_matched := coalesce((p_submitted ->> 'matched')::boolean, false);
      v_moves := coalesce((p_submitted ->> 'move_count')::int, 0);
      return v_matched and v_moves >= v_pairs;

    when 'potions' then
      return (p_solution -> 'recipe') = (p_submitted -> 'order');

    when 'symbols' then
      return public.normalize_answer(p_solution ->> 'plaintext', false)
           = public.normalize_answer(coalesce(p_submitted ->> 'answer', ''), false);

    when 'artifacts' then
      return (
        select coalesce(jsonb_agg(v order by v), '[]'::jsonb) from jsonb_array_elements_text(p_solution -> 'hidden_zones') v
      ) = (
        select coalesce(jsonb_agg(v order by v), '[]'::jsonb) from jsonb_array_elements_text(coalesce(p_submitted -> 'found_zones', '[]'::jsonb)) v
      );

    when 'spells' then
      v_correct_incantations := p_solution -> 'incantations';
      v_submitted_answers := coalesce(p_submitted -> 'answers', '[]'::jsonb);
      if jsonb_array_length(v_correct_incantations) <> jsonb_array_length(v_submitted_answers) then
        return false;
      end if;
      for v_i in 0 .. jsonb_array_length(v_correct_incantations) - 1
      loop
        if public.normalize_answer(v_correct_incantations ->> v_i, false)
         <> public.normalize_answer(coalesce(v_submitted_answers ->> v_i, ''), false) then
          return false;
        end if;
      end loop;
      return true;

    when 'chess' then
      -- точное совпадение списка ходов (формат "e2e4") с каноничным решением админа
      return (p_solution -> 'moves') = (coalesce(p_submitted -> 'moves', '[]'::jsonb));

    else
      raise exception 'unknown_minigame_kind';
  end case;
end;
$$;
revoke all on function public.fn_verify_minigame_solution(text, jsonb, jsonb) from public, anon, authenticated;

-- start_minigame: добавляем _minigame_id в config, который видит генератор — только для
-- того, чтобы kind='chess' мог найти свой банк задач в minigame_puzzles. Остальные 5 игр
-- получают тот же config что и раньше плюс одно лишнее (безвредное) поле.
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
  from public.fn_generate_minigame_puzzle(v_game.kind, v_game.config || jsonb_build_object('_minigame_id', v_game.id), v_seed) g;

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
