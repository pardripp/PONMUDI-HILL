// A throwaway Postgres with setup.sql in it, for the tests and the stand-in service. Needs Postgres 15 or newer on this machine.
import { execFileSync, spawn } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path';
const HERE = import.meta.dirname, BIN = [process.env.PGBIN, ...(fs.existsSync('/usr/lib/postgresql') ? fs.readdirSync('/usr/lib/postgresql').sort((a, b) => b - a).map((v) => `/usr/lib/postgresql/${v}/bin`) : [])].find((d) => d && fs.existsSync(path.join(d, 'initdb')));
export const HAVE_PG = !!BIN;
const lit = (v) => (v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v) : `'${(typeof v === 'object' ? JSON.stringify(v) : String(v)).replaceAll("'", "''")}'`);

export async function openDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ponmudi-pg-')), root = process.getuid?.() === 0, as = root ? { uid: +execFileSync('id', ['-u', 'postgres']), gid: +execFileSync('id', ['-g', 'postgres']) } : {};
  if (root) fs.chownSync(dir, as.uid, as.gid); const data = path.join(dir, 'd'), opt = { ...as, cwd: dir, env: { ...process.env, LC_ALL: 'C.UTF-8' } };
  execFileSync(path.join(BIN, 'initdb'), ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--no-sync'], { ...opt, stdio: 'ignore' });
  const server = spawn(path.join(BIN, 'postgres'), ['-D', data, '-k', dir, '-h', '', '-F'], { ...opt, stdio: 'ignore' });
  const psql = (sql) => new Promise((ok, no) => {
    const p = spawn(path.join(BIN, 'psql'), ['-h', dir, '-U', 'postgres', '-d', 'postgres', '-XqAt', '-v', 'ON_ERROR_STOP=1'], { env: opt.env }); let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; }); p.on('close', (c) => (c ? no(new Error(/ERROR:\s+(.*)/.exec(err)?.[1] || err)) : ok(out.trim()))); p.stdin.on('error', () => {}); p.stdin.end(sql); // while Postgres starts, psql can leave before it has read this; its exit code says so
  });
  for (let i = 0; ; i++) try { await psql('select 1'); break; } catch (e) { if (i > 60) throw e; await new Promise((r) => setTimeout(r, 100)); }
  await psql(fs.readFileSync(path.join(HERE, 'stand-in.sql'), 'utf8')); const setup = fs.readFileSync(path.join(HERE, '..', 'setup.sql'), 'utf8'); await psql(setup); await psql(setup); // twice: it must be safe to run again
  const head = (user) => `set role ${user ? 'authenticated' : 'anon'}; set request.jwt.claims = ${lit(user ? { sub: user } : {})};`;
  return {
    sql: psql,
    async user(email) { return psql(`insert into auth.users (email) values (${lit(email)}) on conflict (email) do update set email = excluded.email returning id`); },
    /** Call a function the way the game does: as a signed-in player, or as nobody */
    async call(user, fn, args = {}) { if (!/^pm_\w+$/.test(fn) || !Object.keys(args).every((k) => /^\w+$/.test(k))) throw new Error('bad call'); const t = await psql(`${head(user)} select to_json(public.${fn}(${Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(', ')}));`); return t ? JSON.parse(t) : null; },
    as: (user, sql) => psql(head(user) + sql),
    kill() { server.kill('SIGQUIT'); },
    close() { server.kill('SIGINT'); return new Promise((r) => server.on('exit', () => { fs.rmSync(dir, { recursive: true, force: true }); r(); })); },
  };
}
