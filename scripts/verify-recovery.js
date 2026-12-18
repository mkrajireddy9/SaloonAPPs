const { Client } = require('pg');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = process.env.TEST_DATABASE_URL;
const target = process.env.RESTORE_DATABASE_URL;
for (const value of [source,target]) {
  const url = new URL(value || 'invalid:');
  if (!['127.0.0.1','localhost'].includes(url.hostname) || !/^\/halo_(test|release_)/.test(url.pathname))
    throw new Error('Recovery verification only runs against disposable local halo test databases');
}
assert.notEqual(source, target, 'Source and restore database must differ');
const directory = fs.mkdtempSync('/tmp/halo-recovery-');
function run(script, args, env) {
  const result = spawnSync('bash', [script, ...args], { env: { ...process.env, ...env }, stdio: 'inherit' });
  if (result.status !== 0) throw new Error('Recovery command failed');
}
async function snapshot(connectionString) {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    const {rows:tables} = await client.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename");
    const summary = {};
    for (const {tablename} of tables) {
      const identifier = '"' + tablename.replaceAll('"','""') + '"';
      const {rows:[row]} = await client.query(`SELECT count(*)::integer AS count FROM ${identifier}`);
      summary[tablename] = row.count;
    }
    return summary;
  } finally { await client.end(); }
}
(async () => {
  run('scripts/backup-db.sh', [], { DATABASE_URL: source, BACKUP_DIR: directory });
  const archive = fs.readdirSync(directory).find(name => name.endsWith('.dump'));
  run('scripts/restore-db.sh', [path.join(directory, archive)], { DATABASE_URL: target, CONFIRM_RESTORE: 'YES' });
  const sourceRows = await snapshot(source);
  assert.deepEqual(await snapshot(target), sourceRows);
  console.log(`PASS backup and transactional restore: ${Object.keys(sourceRows).length} tables and row counts match`);
})().catch(error => { console.error(error.message); process.exitCode = 1; });
