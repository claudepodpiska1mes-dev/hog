-- 003_seed.sql
-- Стартовые данные. Никаких вопросов/заданий-заглушек — их тексты пишет владелец
-- на Этапе 6 (docs/DECISIONS.md, открытый вопрос). Здесь только структура,
-- которая обязана существовать, чтобы остальной код не падал на пустых таблицах.

insert into public.houses (id, name_ru, colors, crest_url) values
  ('gryffindor', 'Гриффиндор', '{"primary": "#7F0909", "secondary": "#FFC500"}'::jsonb, null),
  ('slytherin', 'Слизерин', '{"primary": "#1A472A", "secondary": "#AAAAAA"}'::jsonb, null),
  ('ravenclaw', 'Когтевран', '{"primary": "#0E1A40", "secondary": "#946B2D"}'::jsonb, null),
  ('hufflepuff', 'Пуффендуй', '{"primary": "#ECB939", "secondary": "#372E29"}'::jsonb, null);

-- Одиночная строка настроек мероприятия. is_running=false — ничего не доступно
-- игрокам, пока админ не нажмёт «Старт» (Этап 4).
insert into public.event_settings (id, is_running, leaderboard_visible) values (true, false, true);

-- Категории из ТЗ (п.6). is_open=false — открывает админ по мере хода мероприятия.
insert into public.challenge_categories (slug, title, position, is_open) values
  ('first_year', 'Первый год обучения', 1, false),
  ('second_year', 'Второй год обучения', 2, false),
  ('chamber_of_secrets', 'Тайная комната', 3, false),
  ('forbidden_forest', 'Запретный лес', 4, false),
  ('triwizard_tournament', 'Турнир трёх волшебников', 5, false),
  ('final_challenge', 'Финальное испытание', 6, false);

-- Пакеты звёзд из ТЗ (п.8). price=0, is_active=false — админ сам задаёт цену
-- и валюту (открытый вопрос в DECISIONS.md) и включает продажу.
insert into public.shop_packages (stars, price, currency, is_active, position) values
  (50, 0, null, false, 1),
  (100, 0, null, false, 2),
  (250, 0, null, false, 3),
  (500, 0, null, false, 4);
