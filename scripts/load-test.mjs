// Нагрузочный тест: N параллельных входов + один RPC-вызов на каждого.
// Нужен реальный Supabase-проект и N тестовых аккаунтов (не настоящих студентов!).
// Запуск:
//   node scripts/load-test.mjs --url=https://xxx.supabase.co --anon=... \
//     --count=50 --login-prefix=loadtest --password=TestPassword123
//
// Ожидает, что аккаунты loadtest1..loadtestN (или другой префикс) уже созданы — для этого
// проще всего сгенерировать их через админку (CSV-список) с одинаковым паролем и удалить
// после теста (через раздел «Игроки» — пока нет кнопки массового удаления, удалять по одному
// или прямо в Supabase Studio).

import { createClient } from '@supabase/supabase-js';

function arg(name, fallback) {
  const found = process.argv.find((a) => a.startsWith(`--${name}=`));
  return found ? found.split('=').slice(1).join('=') : fallback;
}

const url = arg('url');
const anon = arg('anon');
const count = Number(arg('count', '50'));
const loginPrefix = arg('login-prefix', 'loadtest');
const password = arg('password');

if (!url || !anon || !password) {
  console.error('Нужны --url, --anon, --password (и опционально --count, --login-prefix).');
  process.exit(1);
}

async function runOne(i) {
  const client = createClient(url, anon, { auth: { persistSession: false } });
  const login = `${loginPrefix}${i}`;
  const email = `${login}@hogwarts.local`;
  const t0 = performance.now();

  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  const tLogin = performance.now();
  if (signInError) {
    return { i, ok: false, stage: 'login', error: signInError.message, loginMs: tLogin - t0 };
  }

  const { error: rpcError } = await client.rpc('get_sorting_questions');
  const tRpc = performance.now();
  if (rpcError) {
    return { i, ok: false, stage: 'rpc', error: rpcError.message, loginMs: tLogin - t0, rpcMs: tRpc - tLogin };
  }

  return { i, ok: true, loginMs: tLogin - t0, rpcMs: tRpc - tLogin };
}

const started = performance.now();
const results = await Promise.all(Array.from({ length: count }, (_, i) => runOne(i + 1)));
const totalMs = performance.now() - started;

const ok = results.filter((r) => r.ok);
const failed = results.filter((r) => !r.ok);
const loginTimes = ok.map((r) => r.loginMs).sort((a, b) => a - b);
const rpcTimes = ok.map((r) => r.rpcMs).sort((a, b) => a - b);

function percentile(arr, p) {
  if (arr.length === 0) return 'нет данных';
  return `${arr[Math.floor((arr.length - 1) * p)].toFixed(0)} мс`;
}

console.log(`\n=== Нагрузочный тест: ${count} параллельных входов ===`);
console.log(`Успешно: ${ok.length}/${count} (${((ok.length / count) * 100).toFixed(1)}%)`);
console.log(`Всего времени (все параллельно): ${totalMs.toFixed(0)} мс`);
console.log(`Вход — p50/p95/max: ${percentile(loginTimes, 0.5)} / ${percentile(loginTimes, 0.95)} / ${percentile(loginTimes, 1)}`);
console.log(`RPC — p50/p95/max: ${percentile(rpcTimes, 0.5)} / ${percentile(rpcTimes, 0.95)} / ${percentile(rpcTimes, 1)}`);

if (failed.length > 0) {
  console.log(`\nОшибки (первые 10):`);
  for (const f of failed.slice(0, 10)) {
    console.log(`  #${f.i} на этапе ${f.stage}: ${f.error}`);
  }
}

process.exit(failed.length > 0 ? 1 : 0);
