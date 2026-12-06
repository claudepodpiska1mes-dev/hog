-- 006_minigame_symbols.sql
-- Реализация kind='symbols' в диспетчере мини-игр. Поддерживает cipher: 'caesar', 'atbash'
-- (rune_map — произвольная замена букв символами — пока не реализован, кидает
-- minigame_misconfigured явно, а не тихо ломается).
--
-- Анти-чит: клиенту уходит только зашифрованный текст и тип шифра; оригинальное сообщение —
-- секрет на сервере до самой проверки ответа.

create or replace function public.fn_cyrillic_caesar(p_text text, p_shift int)
returns text
language plpgsql
immutable
as $$
declare
  v_alpha text := 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя';
  v_len int := length(v_alpha);
  v_result text := '';
  v_char text;
  v_lower text;
  v_pos int;
  v_new_pos int;
begin
  for i in 1..length(p_text) loop
    v_char := substr(p_text, i, 1);
    v_lower := lower(v_char);
    v_pos := position(v_lower in v_alpha);
    if v_pos = 0 then
      v_result := v_result || v_char;
    else
      v_new_pos := ((v_pos - 1 + p_shift) % v_len + v_len) % v_len + 1;
      v_char := substr(v_alpha, v_new_pos, 1);
      if v_lower <> substr(p_text, i, 1) then
        v_char := upper(v_char);
      end if;
      v_result := v_result || v_char;
    end if;
  end loop;
  return v_result;
end;
$$;
revoke all on function public.fn_cyrillic_caesar(text, int) from public, anon;
grant execute on function public.fn_cyrillic_caesar(text, int) to authenticated;

create or replace function public.fn_cyrillic_atbash(p_text text)
returns text
language plpgsql
immutable
as $$
declare
  v_alpha text := 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя';
  v_len int := length(v_alpha);
  v_result text := '';
  v_char text;
  v_lower text;
  v_pos int;
begin
  for i in 1..length(p_text) loop
    v_char := substr(p_text, i, 1);
    v_lower := lower(v_char);
    v_pos := position(v_lower in v_alpha);
    if v_pos = 0 then
      v_result := v_result || v_char;
    else
      v_char := substr(v_alpha, v_len - v_pos + 1, 1);
      if v_lower <> substr(p_text, i, 1) then
        v_char := upper(v_char);
      end if;
      v_result := v_result || v_char;
    end if;
  end loop;
  return v_result;
end;
$$;
revoke all on function public.fn_cyrillic_atbash(text) from public, anon;
grant execute on function public.fn_cyrillic_atbash(text) to authenticated;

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
        return query select
          jsonb_build_object('encoded', v_encoded, 'cipher', v_cipher),
          jsonb_build_object('plaintext', v_message);
      elsif v_cipher = 'atbash' then
        v_encoded := public.fn_cyrillic_atbash(v_message);
        return query select
          jsonb_build_object('encoded', v_encoded, 'cipher', v_cipher),
          jsonb_build_object('plaintext', v_message);
      else
        raise exception 'minigame_misconfigured' using detail = 'unsupported cipher: ' || v_cipher;
      end if;

    when 'artifacts', 'spells', 'chess' then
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
      return (p_solution -> 'recipe') = (p_submitted -> 'order');

    when 'symbols' then
      return public.normalize_answer(p_solution ->> 'plaintext', false)
           = public.normalize_answer(coalesce(p_submitted ->> 'answer', ''), false);

    when 'artifacts', 'spells', 'chess' then
      raise exception 'minigame_kind_not_implemented_yet' using detail = p_kind;
    else
      raise exception 'unknown_minigame_kind';
  end case;
end;
$$;
revoke all on function public.fn_verify_minigame_solution(text, jsonb, jsonb) from public, anon, authenticated;
