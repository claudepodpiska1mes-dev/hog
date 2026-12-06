import { useEffect } from 'react';
import { supabase } from './supabase.js';

/**
 * Подписка на изменения в одной или нескольких таблицах через Supabase Realtime: при любом
 * INSERT/UPDATE/DELETE просто вызывает onChange() (обычно — повторный fetch), а не пытается
 * вручную слить дельту в локальный стейт. Для рейтинга НЕ используется — там поллинг
 * (см. ARCHITECTURE.md: "Leaderboard refreshes every 15-30s... to stay light for 200 users").
 */
export function useRealtimeRefresh(channelName, tables, onChange) {
  useEffect(() => {
    const channel = supabase.channel(channelName);
    for (const table of tables) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, onChange);
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelName]);
}
