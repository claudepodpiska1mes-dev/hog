-- 005_minigame_potions.sql
-- Реализация kind='potions' в диспетчере мини-игр (см. 002_functions.sql, 004 — образец для memory).
--
-- Анти-чит здесь честный и полный (в отличие от memory): клиенту уходит только ПУЛ
-- ингредиентов (`ingredients`) — какие `recipe_length` из них входят в рецепт и в каком
-- порядке — секрет на сервере до самой отправки решения. Угадать правильный порядок
-- без игры нельзя: в puzzle его просто нет.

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

      -- recipe_length случайных ингредиентов БЕЗ повторов в случайном порядке — это и есть секрет
      select coalesce(jsonb_agg(v), '[]'::jsonb) into v_recipe
      from (select value as v from jsonb_array_elements_text(v_ingredients) order by random() limit v_recipe_length) t;

      select coalesce(jsonb_agg(v), '[]'::jsonb) into v_shuffled_pool
      from (select value as v from jsonb_array_elements_text(v_ingredients) order by random()) t;

      return query select
        jsonb_build_object('ingredients', v_shuffled_pool, 'recipe_length', v_recipe_length),
        jsonb_build_object('recipe', v_recipe);

    when 'symbols', 'artifacts', 'spells', 'chess' then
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
      return v_matched and v_moves >= v_pairs;

    when 'potions' then
      -- точное совпадение массивов (jsonb = учитывает порядок элементов) — ингредиенты
      -- и их порядок должны совпасть полностью.
      return (p_solution -> 'recipe') = (p_submitted -> 'order');

    when 'symbols', 'artifacts', 'spells', 'chess' then
      raise exception 'minigame_kind_not_implemented_yet' using detail = p_kind;
    else
      raise exception 'unknown_minigame_kind';
  end case;
end;
$$;
revoke all on function public.fn_verify_minigame_solution(text, jsonb, jsonb) from public, anon, authenticated;
