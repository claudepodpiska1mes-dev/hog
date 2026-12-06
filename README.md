# Hogwarts: The Magical Challenge 🪄

Онлайн-квест по вселенной Гарри Поттера для университетского мероприятия.

## Как продолжать работу
1. Открой эту папку в VS Code (Файл → Открыть папку → `hogwarts-challenge`).
2. Открой Claude Code (расширение Claude Code в VS Code).
3. Напиши: **«продолжаем»**. Claude сам прочитает `CLAUDE.md` и `docs/PROGRESS.md`
   и продолжит с того места, где остановились.
4. Перед тем как закончить, скажи: **«сохрани прогресс»** — он обновит `docs/PROGRESS.md`.

## Установка внешних скилов (один раз)
В VS Code открой терминал (Ctrl+`) в папке проекта и выполни:
```
powershell -ExecutionPolicy Bypass -File scripts\install-skills.ps1
```
Скрипт скачает 6 скилов с GitHub в `.claude/skills/`. Потом поставь поиск скилов (в том же терминале, в папке проекта):
```
npx skills add https://github.com/vercel-labs/skills --skill find-skills
```
На вопросы установщика: агент — **Claude Code**, область — **Project** (в этот проект).
Потом в Claude Code напиши: «проверь новые скилы».

## Что где лежит
| Файл | Что внутри |
|---|---|
| `CLAUDE.md` | правила проекта для Claude (читается автоматически) |
| `docs/SPEC.md` | полное ТЗ |
| `docs/DECISIONS.md` | принятые решения и открытые вопросы |
| `docs/ARCHITECTURE.md` | стек, база данных, серверные функции |
| `docs/PROGRESS.md` | план по этапам, где остановились, журнал |
| `.claude/skills/` | скилы Claude для этого проекта |
| `public/crests/` | сюда положить гербы факультетов |

## Что нужно от тебя для Этапа 1
1. Аккаунт на https://github.com и новый репозиторий (например, `hogwarts-challenge`).
2. Проект на https://supabase.com (бесплатный тариф, регион поближе — например, Frankfurt).
3. Из Supabase: Project Settings → API → **Project URL** и **anon public key**.
   Скопируй `.env.example` в `.env` и вставь их туда.
   ⚠️ Ключ `service_role` никуда не вставляй и никому не отправляй в чат.
4. Установи Node.js LTS на компьютер (https://nodejs.org), если ещё нет.
