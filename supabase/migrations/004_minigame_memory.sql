-- 004_minigame_memory.sql
-- Первая реальная реализация диспетчера мини-игр (см. 002_functions.sql) — для kind='memory'.
-- Остальные 5 видов (potions/symbols/artifacts/spells/chess) пока остаются
-- 'minigame_kind_not_implemented_yet' и добавятся такими же миграциями по мере готовности.
--
-- Модель анти-чита для "Магической памяти" — честно, без преувеличений:
-- раскладка карт целиком уходит клиенту в puzzle (иначе невозможно реализовать сам
-- флип карты как клиентскую анимацию без постоянных round-trip на каждый клик).
-- Реальная защита здесь — через time_limit_sec (серверные таймстемпы, уже общая логика
-- в finish_minigame) и минимальную проверку, что количество ходов не меньше теоретического
-- минимума. Это НЕ replay-защита уровня шахмат — для учебного мини-ивента этого достаточно;
-- если понадобится усилить, см. вариант с отдельной RPC flip_card в комментарии ниже.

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
begin
  case p_kind
    when 'memory' then
      v_pairs := coalesce((p_config ->> 'pairs')::int, 8);
      v_symbols := coalesce(p_config -> 'symbols_set', '["🦉","🐍","🦁","🦅","⚡","🔮","🗝️","🕯️","📜","🧪","🪄","🐸"]'::jsonb);

      if jsonb_array_length(v_symbols) < v_pairs then
        raise exception 'minigame_misconfigured' using detail = 'symbols_set shorter than pairs';
      end if;

      -- берём v_pairs случайных символов без повторов, каждый кладём в пул дважды
      for v_symbol in
        select * from jsonb_array_elements_text(v_symbols) order by random() limit v_pairs
      loop
        v_pool := v_pool || v_symbol || v_symbol;
      end loop;

      -- перемешиваем пул и складываем в итоговую раскладку
      select coalesce(jsonb_agg(s order by r), '[]'::jsonb) into v_layout
      from (select s, random() as r from unnest(v_pool) as s) shuffled;

      return query select jsonb_build_object('layout', v_layout), jsonb_build_object('pairs', v_pairs);
    when 'potions', 'symbols', 'artifacts', 'spells', 'chess' then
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
declare
  v_pairs int;
  v_moves int;
  v_matched boolean;
begin
  case p_kind
    when 'memory' then
      v_pairs := (p_solution ->> 'pairs')::int;
      v_matched := coalesce((p_submitted ->> 'matched')::boolean, false);
      v_moves := coalesce((p_submitted ->> 'move_count')::int, 0);
      -- минимум ходов для честной игры в "память" — ровно pairs успешных пар за pairs попыток
      -- в лучшем случае; меньше v_pairs ходов физически не бывает.
      return v_matched and v_moves >= v_pairs;
    when 'potions', 'symbols', 'artifacts', 'spells', 'chess' then
      raise exception 'minigame_kind_not_implemented_yet' using detail = p_kind;
    else
      raise exception 'unknown_minigame_kind';
  end case;
end;
$$;
revoke all on function public.fn_verify_minigame_solution(text, jsonb, jsonb) from public, anon, authenticated;
