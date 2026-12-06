/**
 * Простой разбор CSV для списка игроков: login,display_name[,password].
 * Это внутренний инструмент админа (не публичная форма), поэтому не поддерживает
 * экранирование запятых в кавычках — только обычные строки через запятую.
 */
export function parsePlayersCsv(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [login, display_name, password] = line.split(',').map((s) => s.trim());
      return { login, display_name, password: password || undefined };
    })
    .filter((row) => row.login && row.display_name);
}
