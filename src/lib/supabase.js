import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);

if (!isSupabaseConfigured) {
  console.error('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY не заданы — проверь .env');
}

// createClient бросает синхронно на пустом/неверном URL — это обрушило бы всё приложение
// (включая лендинг, которому Supabase не нужен) ещё до рендера. Плейсхолдер держит клиент
// живым; реальные вызовы просто упадут сетевой ошибкой, которую можно поймать и показать
// понятное сообщение — это и делает isSupabaseConfigured на экранах входа/кабинета.
export const supabase = createClient(url || 'https://placeholder.supabase.co', anonKey || 'placeholder-anon-key', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

// Логин игрока — это просто `login`, которому Supabase Auth требует e-mail-подобный адрес (решение 9).
export function loginToEmail(login) {
  return `${login.trim().toLowerCase()}@hogwarts.local`;
}
