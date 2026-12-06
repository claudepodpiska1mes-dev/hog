// Серверные RPC бросают короткие snake_case коды (`raise exception 'code'`).
// supabase-js отдаёт их в error.message — здесь переводим на русский для интерфейса.
const MESSAGES = {
  not_authenticated: 'Нужно войти в систему.',
  profile_not_found: 'Профиль не найден.',
  blocked: 'Твой аккаунт заблокирован администратором.',
  event_not_running: 'Мероприятие пока не началось (или уже закончилось).',
  forbidden: 'Недостаточно прав для этого действия.',

  sorting_not_allowed: 'Распределение уже пройдено. Повторно — только с разрешения администратора.',
  invalid_answers: 'Ответы на распределение заполнены неверно.',
  invalid_option: 'Выбран несуществующий вариант ответа.',
  no_scores: 'Не удалось определить факультет — попробуй пройти тест заново.',

  challenge_not_found: 'Испытание не найдено.',
  challenge_closed: 'Это испытание сейчас закрыто.',
  challenge_misconfigured: 'Испытание не настроено (нет ответа). Сообщи администратору.',
  already_solved: 'Это испытание уже решено.',

  invalid_hint_no: 'Неверный номер подсказки.',
  hint_not_available: 'Для этого испытания столько подсказок не предусмотрено.',
  hint_not_configured: 'Подсказка не настроена. Сообщи администратору.',
  wrong_hint_order: 'Подсказки открываются по порядку: сначала первую, потом вторую.',
  not_enough_stars: 'Не хватает звёзд на эту подсказку.',

  package_not_available: 'Этот пакет звёзд сейчас недоступен.',

  minigame_not_available: 'Эта мини-игра сейчас недоступна.',
  no_attempts_left: 'Попытки на эту мини-игру закончились.',
  session_not_found: 'Игровая сессия не найдена — начни заново.',
  minigame_kind_not_implemented_yet: 'Эта мини-игра ещё не готова.',
  unknown_minigame_kind: 'Неизвестный тип мини-игры.',

  zero_amount: 'Количество звёзд не может быть нулевым.',
  user_not_found: 'Пользователь не найден.',
  request_not_found: 'Заявка не найдена.',
  already_reviewed: 'Эта заявка уже обработана.',

  perm_check_failed: 'Не удалось проверить права доступа.',
  missing_login_or_display_name: 'Укажи логин и имя.',
  unknown_action: 'Неизвестное действие.',
  internal_error: 'Внутренняя ошибка сервера.',
  invalid_json: 'Некорректный запрос.',
};

const DEFAULT_MESSAGE = 'Что-то пошло не так. Попробуй ещё раз.';
const NETWORK_MESSAGE =
  'Нет связи с сервером. Проверь интернет; если включён VPN или блокировщик рекламы — попробуй без них.';

// Браузеры по-разному называют сбой сети: Chrome «Failed to fetch», Safari «Load failed»,
// Firefox «NetworkError…»; supabase-js оборачивает это в AuthRetryableFetchError.
function isNetworkError(error, code) {
  return (
    error?.name === 'AuthRetryableFetchError' ||
    /failed to fetch|load failed|networkerror|network request failed/i.test(code)
  );
}

// error — то, что приходит из supabase-js (RPC) или из fetch-ответа Edge Function.
export function translateError(error) {
  const code = (error?.message || error?.error || '').trim();
  if (MESSAGES[code]) return MESSAGES[code];
  if (isNetworkError(error, code)) return NETWORK_MESSAGE;
  return DEFAULT_MESSAGE;
}
