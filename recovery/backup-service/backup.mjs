// theGoodPapaya daily backup: Supabase database + Storage files -> Railway bucket (S3-compatible).
// Runs once and exits (Railway cron service). Reads only from Supabase; writes only to the backup bucket.
import { AwsClient } from 'aws4fetch';
import { spawn } from 'node:child_process';
import { readFile, stat, unlink } from 'node:fs/promises';

const env = (k, d) => process.env[k] ?? d;
const must = (k) => { const v = process.env[k]; if (!v) throw new Error(`Missing env ${k}`); return v; };

const DB_URL = must('SUPABASE_DB_URL');                 // Supabase session-pooler connection string (set in Railway, never in code)
const SB_URL = must('SUPABASE_URL').replace(/\/$/, '');
const SB_KEY = must('SUPABASE_SERVICE_ROLE_KEY');       // reference ${{WListener.SUPABASE_SERVICE_ROLE_KEY}}
const S3_ENDPOINT = must('BACKUP_S3_ENDPOINT').replace(/\/$/, '');
const S3_BUCKET = must('BACKUP_S3_BUCKET');
const PATH_STYLE = env('BACKUP_S3_PATH_STYLE', 'false') === 'true';
const RETAIN_DAILY = Number(env('RETAIN_DAILY', '30'));
const RETAIN_MONTHLY = Number(env('RETAIN_MONTHLY', '12'));
const PG_DUMP = env('PG_DUMP', 'pg_dump');
const CONCURRENCY = Number(env('FILE_CONCURRENCY', '6'));
const SKIP_DB = env('SKIP_DB', 'false') === 'true';
const SKIP_FILES = env('SKIP_FILES', 'false') === 'true';
// The restore guide is copied next to the backups each night, so the instructions sit with the data.
const GUIDE_URL = env('RESTORE_GUIDE_URL', 'https://raw.githubusercontent.com/mossandmolly/thegoodpapaya/claude/disaster-recovery/recovery/RESTORE.md');

const s3 = new AwsClient({
  accessKeyId: must('BACKUP_S3_ACCESS_KEY_ID'),
  secretAccessKey: must('BACKUP_S3_SECRET_ACCESS_KEY'),
  region: env('BACKUP_S3_REGION', 'auto'),
  service: 's3',
});

const enc = (key) => key.split('/').map(encodeURIComponent).join('/');
const s3url = (key = '', qs = '') => {
  const base = PATH_STYLE
    ? `${S3_ENDPOINT}/${S3_BUCKET}`
    : S3_ENDPOINT.replace('://', `://${S3_BUCKET}.`);
  return `${base}/${enc(key)}${qs ? '?' + qs : ''}`;
};
async function s3put(key, body, type = 'application/octet-stream') {
  const r = await s3.fetch(s3url(key), { method: 'PUT', body, headers: { 'content-type': type } });
  if (!r.ok) throw new Error(`S3 PUT ${key}: ${r.status} ${await r.text()}`);
}
async function s3del(key) {
  const r = await s3.fetch(s3url(key), { method: 'DELETE' });
  if (!r.ok && r.status !== 404) throw new Error(`S3 DELETE ${key}: ${r.status}`);
}
const xmlDecode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
async function s3list(prefix) {
  const out = new Map(); let token = '';
  for (;;) {
    const qs = new URLSearchParams({ 'list-type': '2', prefix, 'max-keys': '1000' });
    if (token) qs.set('continuation-token', token);
    const r = await s3.fetch(s3url('', qs.toString()));
    if (!r.ok) throw new Error(`S3 LIST ${prefix}: ${r.status} ${await r.text()}`);
    const xml = await r.text();
    for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const key = xmlDecode((m[1].match(/<Key>([\s\S]*?)<\/Key>/) || [])[1] || '');
      const size = Number((m[1].match(/<Size>(\d+)<\/Size>/) || [])[1] || 0);
      out.set(key, size);
    }
    if (!/<IsTruncated>true<\/IsTruncated>/.test(xml)) break;
    token = xmlDecode((xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/) || [])[1] || '');
    if (!token) break;
  }
  return out;
}

const run = (cmd, args) => new Promise((res, rej) => {
  const p = spawn(cmd, args, { stdio: ['ignore', 'inherit', 'pipe'] });
  let err = ''; p.stderr.on('data', (d) => { err += d; process.stderr.write(d); });
  p.on('close', (code) => code === 0 ? res() : rej(new Error(`${cmd} exited ${code}: ${err.slice(-500)}`)));
});

// Day in India time, so a run just after midnight UTC is filed under the right date.
const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const status = { date: today, started_at: new Date().toISOString(), db: null, files: null, errors: [] };

async function backupDatabase() {
  const file = `/tmp/goodpapaya-${today}.dump`;
  // Everything the business needs. Log tables (cron run history, pg_net responses) keep their structure but not their rows.
  const common = ['--format=custom', '--compress=9', '--no-owner',
    '--exclude-table-data=cron.job_run_details', '--exclude-table-data=net._http_response', '-f', file, DB_URL];
  let scope = 'public, private, auth, storage, cron, supabase_migrations';
  try {
    await run(PG_DUMP, ['-n', 'public', '-n', 'private', '-n', 'auth', '-n', 'storage', '-n', 'cron', '-n', 'supabase_migrations', ...common]);
  } catch (e) {
    status.errors.push(`Full dump failed, retried with public and private only: ${e.message.slice(0, 300)}`);
    scope = 'public, private';
    await run(PG_DUMP, ['-n', 'public', '-n', 'private', ...common]);
  }
  const body = await readFile(file);
  await s3put(`db/daily/${today}.dump`, body);
  if (today.endsWith('-01')) await s3put(`db/monthly/${today.slice(0, 7)}.dump`, body);
  await unlink(file).catch(() => {});
  // Retention
  const pruned = [];
  const daily = [...(await s3list('db/daily/')).keys()].sort();
  for (const k of daily.slice(0, Math.max(0, daily.length - RETAIN_DAILY))) { await s3del(k); pruned.push(k); }
  const monthly = [...(await s3list('db/monthly/')).keys()].sort();
  for (const k of monthly.slice(0, Math.max(0, monthly.length - RETAIN_MONTHLY))) { await s3del(k); pruned.push(k); }
  status.db = { key: `db/daily/${today}.dump`, bytes: body.length, scope, pruned };
}

async function sb(path, init = {}) {
  const r = await fetch(`${SB_URL}${path}`, { ...init, headers: { apikey: SB_KEY, authorization: `Bearer ${SB_KEY}`, ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`Supabase ${path}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r;
}
async function listBucket(bucket, prefix = '') {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await sb(`/storage/v1/object/list/${encodeURIComponent(bucket)}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }),
    });
    const items = await r.json();
    for (const it of items) {
      const path = prefix ? `${prefix}/${it.name}` : it.name;
      if (it.id === null) files.push(...await listBucket(bucket, path));       // folder
      else files.push({ path, size: Number(it.metadata?.size ?? -1), mimetype: it.metadata?.mimetype, updated_at: it.updated_at });
    }
    if (items.length < 1000) break;
  }
  return files;
}

async function backupFiles() {
  const buckets = await (await sb('/storage/v1/bucket')).json();
  const manifest = {}; let copied = 0, copiedBytes = 0, total = 0, failed = 0;
  for (const b of buckets) {
    const files = await listBucket(b.id);
    manifest[b.id] = { public: b.public, files };
    total += files.length;
    const have = await s3list(`files/${b.id}/`);
    const todo = files.filter((f) => have.get(`files/${b.id}/${f.path}`) !== f.size);
    let i = 0;
    const worker = async () => {
      while (i < todo.length) {
        const f = todo[i++];
        try {
          const r = await sb(`/storage/v1/object/${encodeURIComponent(b.id)}/${enc(f.path)}`);
          const buf = Buffer.from(await r.arrayBuffer());
          await s3put(`files/${b.id}/${f.path}`, buf, f.mimetype || 'application/octet-stream');
          copied++; copiedBytes += buf.length;
        } catch (e) { failed++; if (status.errors.length < 50) status.errors.push(`file ${b.id}/${f.path}: ${e.message.slice(0, 200)}`); }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  }
  // Files deleted from Supabase are kept in the backup on purpose. The daily manifest records what existed each day.
  await s3put(`files/_manifests/${today}.json`, JSON.stringify(manifest), 'application/json');
  status.files = { total, copied, copied_bytes: copiedBytes, failed };
}

async function copyGuide() {
  const r = await fetch(GUIDE_URL);
  if (!r.ok) throw new Error(`guide ${r.status}`);
  const text = await r.text();
  await s3put('RESTORE.md', text, 'text/markdown; charset=utf-8');
  status.guide = { bytes: text.length, from: GUIDE_URL };
}

try {
  // A missing guide is a warning, not a failed backup: the data is what matters.
  await copyGuide().catch((e) => { status.warnings = [`guide not copied: ${e.message.slice(0, 200)}`]; });
  if (!SKIP_DB) await backupDatabase().catch((e) => { status.errors.push(`database: ${e.message.slice(0, 500)}`); });
  if (!SKIP_FILES) await backupFiles().catch((e) => { status.errors.push(`files: ${e.message.slice(0, 500)}`); });
} finally {
  status.finished_at = new Date().toISOString();
  status.ok = status.errors.length === 0 && (SKIP_DB || !!status.db) && (SKIP_FILES || (!!status.files && status.files.failed === 0));
  try { await s3put(`status/${today}.json`, JSON.stringify(status, null, 2), 'application/json');
        await s3put('status/latest.json', JSON.stringify(status, null, 2), 'application/json'); } catch (e) { console.error(e); }
  console.log(JSON.stringify(status));
  process.exit(status.ok ? 0 : 1);
}
