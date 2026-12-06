-- 010_realtime.sql
-- Включает Postgres Changes для таблиц, на которые подписывается фронтенд (см.
-- ARCHITECTURE.md "Realtime" и src/lib/useRealtimeRefresh.js). Без этого supabase.channel()
-- подключится без ошибок, но никогда не получит ни одного события — RLS на SELECT уже
-- есть у всех этих таблиц, поэтому Realtime просто уважает те же политики.
--
-- event_settings и leaderboard_* сюда не входят: мероприятие — редкое изменение (можно и
-- обновить страницу вручную), а рейтинг по архитектуре — поллинг, не realtime (чтобы не
-- грузить 200 одновременных подключений через per-row realtime).

alter publication supabase_realtime add table public.challenges;
alter publication supabase_realtime add table public.challenge_categories;
alter publication supabase_realtime add table public.minigames;
alter publication supabase_realtime add table public.shop_packages;
alter publication supabase_realtime add table public.star_transactions;
alter publication supabase_realtime add table public.purchase_requests;
