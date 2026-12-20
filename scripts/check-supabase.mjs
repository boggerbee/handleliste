// Sjekker tilkobling til Supabase-prosjektet i .env uten å skrive ut nøkkelen.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const require = createRequire(root + '/package.json');
const { createClient } = require('@supabase/supabase-js');

const env = Object.fromEntries(
  readFileSync(root + '/.env', 'utf8')
    .split('\n')
    .filter((l) => /^\s*EXPO_PUBLIC_/.test(l))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')];
    })
);
const url = env.EXPO_PUBLIC_SUPABASE_URL;
const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
console.log('URL:', url);
console.log('Nøkkeltype:', key?.startsWith('sb_publishable_') ? 'publishable (riktig)' : key?.startsWith('sb_secret_') ? 'SECRET – skal IKKE brukes i appen!' : key?.startsWith('eyJ') ? 'legacy anon/service JWT' : 'ukjent/mangler');

const health = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key } });
console.log('Auth health: HTTP', health.status);

const settings = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
if (settings.ok) {
  const s = await settings.json();
  console.log('E-postinnlogging aktivert:', s.external?.email, '| registrering stengt:', s.disable_signup);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
for (const table of ['profiles', 'lists', 'list_members', 'items', 'meal_plans', 'meal_plan_members', 'meals', 'meal_ingredients', 'invites']) {
  const { error, data, status } = await supabase.from(table).select('*').limit(1);
  console.log(`Tabell ${table}:`, error ? `HTTP ${status} ${error.code} ${error.message}` : `ok (synlige rader for anonym: ${data.length})`);
}
const rpc = await supabase.rpc('join_by_code', { p_code: 'TEST' });
console.log('RPC join_by_code (anonym, skal avvises):', rpc.error ? `${rpc.error.code} ${rpc.error.message}` : 'IKKE AVVIST');
