// scripts/invite.mjs: made-up address, local throwaway database only. Nothing here touches Cloudflare.
import { afterAll, describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeApi, makeEnv, makeIdp } from './helpers';

const script = join(dirname(fileURLToPath(import.meta.url)), '../scripts/invite.mjs');
const run = (...args: string[]) => execFileSync(process.execPath, [script, ...args], { encoding: 'utf8' });

describe('scripts/invite.mjs', () => {
  const t = makeEnv();
  afterAll(async () => (await t).close());

  it('adds the person once, a second run changes nothing, and the new row can sign in (private mode)', async () => {
    const { env, raw } = await t;
    const idp = await makeIdp();
    const api = makeApi(env, idp.deps);
    // before the invite: private mode refuses
    expect((await api.j('POST', '/auth/google', { idToken: await idp.google('test@example.com') })).body.error).toBe('not_invited');

    const sql1 = run('--email', '  Test@Example.com ', '--name', "Test O'Neil");
    await raw.prepare(sql1.trim()).run();
    const row = await raw.prepare('SELECT id, email, name, created_at FROM users').all<any>();
    expect(row.results).toHaveLength(1);
    expect(row.results[0]).toMatchObject({ email: 'test@example.com', name: "Test O'Neil" });
    expect(new Date(row.results[0].created_at).toISOString()).toBe(row.results[0].created_at);

    await raw.prepare(run('--email', 'test@example.com', '--name', 'Someone Else').trim()).run();   // second run: new id and name in the SQL, but nothing is written
    const again = await raw.prepare('SELECT id, name FROM users').all<any>();
    expect(again.results).toHaveLength(1);
    expect(again.results[0]).toEqual({ id: row.results[0].id, name: "Test O'Neil" });

    // the invited address now signs in; an uninvited one still does not
    expect((await api.j('POST', '/auth/google', { idToken: await idp.google('test@example.com') })).status).toBe(200);
    expect((await api.j('POST', '/auth/google', { idToken: await idp.google('stranger@example.com') })).body.error).toBe('not_invited');

    // --out writes the same kind of line to a file; a missing or bad address is refused
    const file = join(mkdtempSync(join(tmpdir(), 'invite-')), 'invite.sql');
    execFileSync(process.execPath, [script, '--email', 'other@example.com', '--out', file], { stdio: 'pipe' });
    expect(readFileSync(file, 'utf8')).toMatch(/^INSERT INTO users \(id, email, name, created_at\) VALUES \('[0-9a-f-]{36}', 'other@example\.com', '', '[^']+'\) ON CONFLICT\(email\) DO NOTHING;\n$/);
    expect(spawnSync(process.execPath, [script], { encoding: 'utf8' }).status).toBe(1);
    expect(spawnSync(process.execPath, [script, '--email', 'not-an-email'], { encoding: 'utf8' }).status).toBe(1);
  });
});
