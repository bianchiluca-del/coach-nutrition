// Active les rappels push côté serveur, en une commande (depuis la racine du projet) :
//   node scripts/setup-rappels.mjs
// 1. génère une paire de clés VAPID (jamais affichée, jamais écrite sur disque)
// 2. pose les 3 secrets dans le Worker Cloudflare
// 3. redéploie le Worker (ce qui active la tâche planifiée toutes les 15 min)
// Prérequis : être connecté à Cloudflare (npx wrangler login).
import { webcrypto as crypto } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const b64url = buffer => Buffer.from(buffer).toString('base64url');
const cwd = new URL('../proxy-cloudflare-worker/', import.meta.url).pathname;

function wrangler(args, input) {
  const result = spawnSync('npx', ['--yes', 'wrangler', ...args], { cwd, input, stdio: [input ? 'pipe' : 'inherit', 'inherit', 'inherit'] });
  if (result.status !== 0) { console.error(`\n✗ Échec : wrangler ${args.join(' ')}`); process.exit(1); }
}

const force = process.argv.includes('--nouvelles-cles');
const list = spawnSync('npx', ['--yes', 'wrangler', 'secret', 'list'], { cwd, encoding: 'utf8' });
if (list.status !== 0) { console.error('✗ Pas connecté à Cloudflare. Lance d’abord : npx wrangler login'); process.exit(1); }
if (/VAPID_PRIVATE_JWK/.test(list.stdout) && !force) {
  console.log('Les clés VAPID existent déjà : je ne les remplace pas (sinon tous les abonnements seraient perdus).');
} else {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const publicKey = b64url(await crypto.subtle.exportKey('raw', pair.publicKey));
  const privateJwk = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey));
  wrangler(['secret', 'put', 'VAPID_PUBLIC_KEY'], publicKey);
  wrangler(['secret', 'put', 'VAPID_PRIVATE_JWK'], privateJwk);
  wrangler(['secret', 'put', 'VAPID_SUBJECT'], 'mailto:bianchi.luca@outlook.com');
  console.log('✓ Clés VAPID posées dans le Worker.');
}
wrangler(['deploy']);
console.log('\n✓ Worker déployé avec la tâche planifiée des rappels (toutes les 15 min).');
console.log('Reste à appliquer la migration Supabase : supabase/migrations/20261205120000_push_reminders.sql');
