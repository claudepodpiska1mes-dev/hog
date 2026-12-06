// Edge Function admin-users.
// Единственное место в проекте, где используется service_role key — он живёт
// только тут (переменные SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY подставляет
// сама платформа Supabase, их не нужно указывать руками).
//
// Каждый вызов сначала проверяет права звонящего через RPC has_perm(...),
// используя его СОБСТВЕННЫЙ JWT — так право «ты админ с доступом players»
// проверяется той же функцией has_perm, что и в обычных RLS-политиках,
// а не повторяется здесь отдельной (и потенциально расходящейся) копией логики.
//
// action: 'create_user' | 'create_batch' | 'reset_password' | 'block' | 'unblock' | 'create_admin'
// CSV разбирает фронтенд (Этап 4) и шлёт сюда готовый массив — эта функция не парсит файлы.

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function randomPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

function loginToEmail(login: string): string {
  return `${login.trim().toLowerCase()}@hogwarts.local`;
}

type CreateUserInput = { login: string; display_name: string; password?: string };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ error: 'not_authenticated' }, 401);

  // Клиент "от имени звонящего" — только для проверки его прав через has_perm.
  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });

  // Клиент с service_role — единственный, кто реально создаёт/блокирует пользователей.
  const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const action = body.action as string;
  const requiredPerm = action === 'create_admin' ? 'admins' : 'players';

  const { data: allowed, error: permError } = await userClient.rpc('has_perm', { p_perm: requiredPerm });
  if (permError) return json({ error: 'perm_check_failed', detail: permError.message }, 500);
  if (!allowed) return json({ error: 'forbidden' }, 403);

  try {
    switch (action) {
      case 'create_user': {
        const input = body.user as CreateUserInput;
        const result = await createOneUser(adminClient, input, 'student');
        return json(result, result.ok ? 200 : 400);
      }

      case 'create_batch': {
        const users = (body.users as CreateUserInput[]) ?? [];
        const results = [];
        for (const u of users) {
          results.push(await createOneUser(adminClient, u, 'student'));
        }
        return json({ results });
      }

      case 'create_admin': {
        const input = body.user as CreateUserInput & { admin_permissions?: string[] };
        const result = await createOneUser(adminClient, input, 'admin');
        if (result.ok && input.admin_permissions) {
          await adminClient
            .from('profiles')
            .update({ admin_permissions: input.admin_permissions })
            .eq('id', result.user_id);
        }
        return json(result, result.ok ? 200 : 400);
      }

      case 'reset_password': {
        const userId = body.user_id as string;
        const newPassword = (body.new_password as string) || randomPassword();
        const { error } = await adminClient.auth.admin.updateUserById(userId, { password: newPassword });
        if (error) return json({ ok: false, error: error.message }, 400);
        return json({ ok: true, new_password: newPassword });
      }

      case 'block':
      case 'unblock': {
        const userId = body.user_id as string;
        const blocked = action === 'block';
        const { error: authError } = await adminClient.auth.admin.updateUserById(userId, {
          ban_duration: blocked ? '876000h' : 'none',
        });
        if (authError) return json({ ok: false, error: authError.message }, 400);

        const { error: profileError } = await adminClient
          .from('profiles')
          .update({ is_blocked: blocked })
          .eq('id', userId);
        if (profileError) return json({ ok: false, error: profileError.message }, 400);

        return json({ ok: true });
      }

      default:
        return json({ error: 'unknown_action' }, 400);
    }
  } catch (e) {
    return json({ error: 'internal_error', detail: String(e) }, 500);
  }
});

async function createOneUser(
  adminClient: ReturnType<typeof createClient>,
  input: CreateUserInput,
  role: 'student' | 'admin',
) {
  if (!input?.login || !input?.display_name) {
    return { ok: false, login: input?.login, error: 'missing_login_or_display_name' };
  }

  const password = input.password || randomPassword();
  const email = loginToEmail(input.login);

  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { login: input.login, display_name: input.display_name, role },
  });

  if (error) {
    return { ok: false, login: input.login, error: error.message };
  }

  return { ok: true, login: input.login, user_id: data.user?.id, password };
}
