# Architecture

## Overview
```
Browser (GitHub Pages, static React app, anon key only)
   │  supabase-js: auth, SELECT through RLS, RPC calls, realtime subscriptions
   ▼
Supabase
   ├─ Auth            — users = login@hogwarts.local + password
   ├─ Postgres        — tables below, RLS on every table
   │    └─ SECURITY DEFINER functions = the ONLY way to change stars/progress
   ├─ Realtime        — players get admin changes instantly
   ├─ Storage         — bucket `crests` (house crest images uploaded by admin)
   └─ Edge Functions  — actions needing service_role: create users, reset passwords, block users
```

## Folder layout (target)
```
hogwarts-challenge/
  CLAUDE.md                 project rules for Claude (auto-loaded)
  docs/                     SPEC, DECISIONS, ARCHITECTURE, PROGRESS
  .claude/skills/           project skills
  public/crests/            crest images supplied by the owner
  src/
    lib/supabase.js         client
    lib/api.js              thin wrappers around RPCs
    context/AuthContext.jsx session + profile + role
    components/             UI kit: Parchment, GoldButton, StarBadge, HouseCrest, BottomNav...
    pages/                  Landing, Login, Sorting, Dashboard, Challenges, ChallengeView,
                            MiniGames, MiniGamePlay, Shop, Leaderboard, History, Profile
    games/                  one folder per mini-game (memory, potions, symbols, artifacts, spells, chess)
    admin/                  AdminLayout + one page per admin section
    styles/                 theme.css (CSS variables), houses.css, animations.css
  supabase/
    migrations/             numbered SQL files (schema, RLS, functions, seed)
    functions/              Edge Functions (admin-users)
  .github/workflows/deploy.yml
```

## Auth & roles
- Login form takes `login` → signs in as `${login}@hogwarts.local`.
- `profiles.role`: `student` | `admin` | `superadmin`.
- `profiles.admin_permissions text[]` for limited admins, values:
  `players`, `stars`, `sorting`, `challenges`, `minigames`, `shop`, `event`, `stats`, `admins`.
  superadmin has all. Helper SQL function `has_perm(text)`.
- Blocked users: `profiles.is_blocked = true` → every RPC rejects; Edge Function also bans in Auth.

## Database schema (draft — finalize in migration 001)
| Table | Key columns | Students can read |
|---|---|---|
| `profiles` | id (= auth.users.id), login unique, display_name, role, admin_permissions, house, sorting_allowed bool, is_blocked, last_seen_at | own row + public fields of others via view `leaderboard_players` |
| `houses` | id (`gryffindor`,`slytherin`,`ravenclaw`,`hufflepuff`), name_ru, colors jsonb, crest_url | yes |
| `star_transactions` | id, user_id, amount (+/−), kind (`earned`,`purchased`,`spent`,`admin`), counts_for_rating bool, source_type, source_id, reason, created_by, created_at | own rows |
| `sorting_questions` | id, position, text, is_active | yes |
| `sorting_options` | id, question_id, text, points jsonb `{gryffindor:2,...}` | text only (points hidden via view) |
| `sorting_results` | user_id, answers jsonb, scores jsonb, house, created_at | own |
| `challenge_categories` | id, slug, title, position, is_open | yes |
| `challenges` | id, category_id, title, body, type, options jsonb (choices only), base_reward, hint_cost, hint_penalty, max_hints, is_open, position | yes (open ones) |
| `challenge_secrets` | challenge_id, answers jsonb, hints text[3], case_sensitive bool | **never** |
| `challenge_progress` | user_id, challenge_id, hints_used int, attempts, solved_at, reward | own |
| `minigames` | id, kind, title, description, rules, config jsonb, time_limit_sec, max_attempts, reward, allow_repeat_reward, is_enabled, position | yes (enabled) |
| `minigame_sessions` | id, user_id, minigame_id, seed, puzzle jsonb (public part), solution jsonb (server-only column via view), started_at, finished_at, success, reward | own, without solution |
| `shop_packages` | id, stars, price numeric, currency, is_active, position | yes (active) |
| `purchase_requests` | id, user_id, package_id, stars, price, status (`pending`,`approved`,`rejected`), payment_provider, note, reviewed_by, reviewed_at | own |
| `event_settings` | singleton: is_running, starts_at, ends_at, current_stage, leaderboard_visible, leaderboard_frozen_at | yes |
| `admin_audit_log` | id, admin_id, action, target, payload, created_at | no |

Derived:
- `balance` = SUM(amount) over all transactions.
- `earned_stars` (rating) = SUM(amount) WHERE counts_for_rating. Hints spend from balance and do not reduce rating.
- Unique index `(user_id, source_type, source_id)` on reward transactions → idempotency.

## Server functions (Postgres RPC, SECURITY DEFINER)
Player:
- `complete_sorting(answers jsonb)` → house; +10 earned; sets sorting_allowed=false.
- `buy_hint(challenge_id, hint_no)` → hint text; checks balance ≥ cost, hint_no = hints_used+1, ≤ max; −cost spent.
- `get_my_hints(challenge_id)` → already bought hints.
- `submit_answer(challenge_id, answer jsonb)` → {correct, reward}; reward = max(0, base − penalty×hints_used); once only.
- `start_minigame(minigame_id)` → session with public puzzle; enforces attempts & enabled & event running.
- `finish_minigame(session_id, solution jsonb)` → server verifies solution & time limit → reward (respecting allow_repeat_reward).
- `request_purchase(package_id)` → pending request.
Admin (check `has_perm`):
- `admin_adjust_stars(user_id, amount, reason, counts_for_rating)`
- `admin_review_purchase(request_id, approve bool)` → on approve: +stars `purchased`, counts_for_rating=false.
- `admin_allow_resort(user_id)`, CRUD is done through RLS policies for admins on content tables.
- `admin_stats()` → counters for the dashboard.
Edge Function `admin-users` (service_role): create user(s) from list/CSV, reset password, block/unblock, create admin.

## Mini-game anti-cheat principle
Server generates the puzzle from a seed in `start_minigame` and keeps the solution; the client sends
moves/answer to `finish_minigame`; the server replays/verifies. Time limit checked from server timestamps.
- Memory: server shuffles card layout; client sends the flip sequence; server replays it.
- Potions: server picks recipe; client sends ingredient order.
- Symbols: server picks cipher + message; client sends decoded text.
- Artifacts: server picks which artifacts are hidden in which zones; client sends found zone ids.
- Spells: server picks spell prompts; client sends typed incantations/gesture codes.
- Chess: admin-entered "mate in N" puzzles (FEN + solution moves); client sends moves.

## Realtime
Players subscribe to: `event_settings`, `challenges`, `challenge_categories`, `minigames`,
`shop_packages`, own `star_transactions`, own `purchase_requests`. Leaderboard refreshes every 15–30 s
(view), not per-row realtime, to stay light for 200 users.

## Deployment
- `.env` (not in git): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- GitHub Actions builds with Vite (`base: './'`) and publishes `dist/` to GitHub Pages; keys come from repo secrets.
- Supabase migrations applied via Supabase CLI (`supabase db push`) or pasted into the SQL editor.
