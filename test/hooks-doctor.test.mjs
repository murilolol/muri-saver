import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { run, tempDir, fixtureHome, cleanEnv, FIXTURE_HOME, REPO_ROOT } from './_helpers.mjs';

const TRANSCRIPT = join(FIXTURE_HOME, '.claude', 'projects', '-home-dev-demo-app', '0f1e2d3c-1111-4aaa-8bbb-222222222222.jsonl');

test('Stop hook writes into the vault/timezone from muri-saver.json', () => {
  const home = tempDir();
  const vault = join(home, 'custom-vault');
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude', 'muri-saver.json'), JSON.stringify({ vault, timezone: 'Asia/Tokyo' }));
  const payload = JSON.stringify({ session_id: '0f1e2d3c-1111-4aaa-8bbb-222222222222', transcript_path: TRANSCRIPT, cwd: home });
  const r = run('hooks/obsidian-vault-check.mjs', [], {
    home, input: payload, env: { MURI_SAVER: '1', MURI_SAVER_NOW: '2026-09-20T23:30:00Z' },
  });
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(readdirSync(join(vault, 'claude', 'sessions')), ['Session-2026-09-21_08h30-Claude-0f1e2d3c.md']);
  const note = readFileSync(join(vault, 'claude', 'sessions', 'Session-2026-09-21_08h30-Claude-0f1e2d3c.md'), 'utf8');
  const daily = readFileSync(join(vault, 'dailies', 'Daily-2026-09-21.md'), 'utf8');
  assert.match(daily, /Sessão Claude 0f1e2d3c/);
  assert.doesNotMatch(note + daily, /FAKEKEYFAKEKEY/, 'secrets typed in prompts must be masked in the vault');
  assert.match(note, /REDACTED:ANTHROPIC_KEY/);
  assert.equal(existsSync(join(home, 'Documents', 'Obsidian Vault')), false, 'must not fall back to the default vault');
});

test('OBSIDIAN_VAULT env wins over the config for the Codex hook', () => {
  const home = tempDir();
  const vault = join(home, 'env-vault');
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude', 'muri-saver.json'), JSON.stringify({ vault: join(home, 'cfg-vault'), timezone: 'UTC' }));
  const r = run('hooks/codex/obsidian-codex-session.mjs', [], {
    home, input: JSON.stringify({ session_id: 'abc-123', cwd: home }), env: { OBSIDIAN_VAULT: vault, MURI_SAVER_NOW: '2026-09-20T12:00:00Z' },
  });
  assert.equal(r.status, 0, r.out);
  assert.ok(existsSync(join(vault, 'codex', 'sessions', 'Session-2026-09-20_12h00-Codex-abc-123.md')));
  assert.equal(existsSync(join(home, 'cfg-vault')), false);
});

test('install without a vault keeps Obsidian disabled across hooks and ingestor', () => {
  const home = tempDir();
  assert.equal(run('bin/install.mjs', [], { home }).status, 0);
  const cfg = JSON.parse(readFileSync(join(home, '.claude', 'muri-saver.json'), 'utf8'));
  assert.equal(cfg.vault, null);
  const claude = run('hooks/obsidian-vault-check.mjs', [], { home, input: JSON.stringify({ session_id: 'abc-123', transcript_path: TRANSCRIPT, cwd: home }), env: { MURI_SAVER: '1' } });
  const codex = run('hooks/codex/obsidian-codex-session.mjs', [], { home, input: JSON.stringify({ session_id: 'abc-123', cwd: home }) });
  assert.equal(claude.status, 0, claude.out);
  assert.equal(codex.status, 0, codex.out);
  assert.equal(existsSync(join(home, 'Documents', 'Obsidian Vault')), false);
  const ingest = run('bin/ingest-sessions.mjs', ['--all', '--dry-run'], { home });
  assert.equal(ingest.status, 0, ingest.out);
  assert.doesNotMatch(ingest.out, /vault: \/|vault: [A-Z]:/);
});

test('doctor reports the saved config after an install', () => {
  const home = fixtureHome();
  run('bin/install.mjs', ['--alias', 'mendes-saver', '--timezone', 'UTC'], { home });
  const r = run('bin/doctor.mjs', [], { home });
  assert.match(r.out, /config encontrada/);
  assert.match(r.out, /alias — mendes-saver/);
  for (const dir of ['.agents', '.claude']) assert.match(r.out, new RegExp(`OK +skill muri-saver instalada em ~/${dir}/skills sob alias customizado "mendes-saver"`));
  assert.match(r.out, /arquivos instalados íntegros/);
  assert.match(r.out, /Resumo: \d+ falha/);
});

test('doctor accepts an installation without Obsidian', () => {
  const home = fixtureHome();
  run('bin/install.mjs', [], { home });
  rmSync(join(home, '.claude', 'skills'), { recursive: true });
  const r = run('bin/doctor.mjs', [], { home });
  assert.match(r.out, /FALHA nenhuma skill muri-saver .* em ~\/\.claude\/skills/, 'Claude Code only loads ~/.claude/skills');
  assert.match(r.out, /Obsidian opcional não configurado/);
  assert.doesNotMatch(r.out, /pasta do vault não encontrada/);
});

test('doctor: ai-memory é opcional (AVISO), mostra a versão, confere o schema e cobra o aim-guard do Antigravity', async (t) => {
  const home = fixtureHome();
  run('bin/install.mjs', [], { home });
  const doctor = (env) => run('bin/doctor.mjs', [], { home, env }).out;
  let out = doctor({ MURI_SAVER_AI_MEMORY_BIN: join(home, 'sem-ai-memory') });
  assert.match(out, /AVISO binário ai-memory não encontrado — opcional/);
  assert.doesNotMatch(out, /FALHA.*ai-memory/);

  const data = join(home, 'aim-data');
  const fake = { MURI_SAVER_AI_MEMORY_BIN: join(REPO_ROOT, 'tools', 'test-bin', 'fake-ai-memory.mjs'), FAKE_AIM_DATA: data };
  out = doctor({ ...fake, FAKE_AIM_VERSION: '4.0.1' });
  assert.match(out, /AVISO binário ai-memory — .*\(v4\.0\.1\); acima da faixa testada \(3\.2 a 3\.6\) e o schema não foi conferido/);
  assert.match(out, /AVISO banco do ai-memory ainda não existe/);
  assert.match(doctor({ ...fake, FAKE_AIM_VERSION: '3.6.4' }), /OK +binário ai-memory — .*\(v3\.6\.4\)$/m, '3.6.x está na faixa: sem falso positivo');
  assert.match(doctor({ ...fake, FAKE_AIM_VERSION: '3.10.0' }), /AVISO binário ai-memory — .*acima da faixa testada/, '3.10 > 3.6: compara número, não texto');
  assert.match(doctor({ ...fake, FAKE_AIM_VERSION: '3.1.9' }), /AVISO binário ai-memory — .*\(v3\.1\.9\); o muri-saver foi testado com a 3\.2 a 3\.6/);

  writeFileSync(join(home, '.gemini', 'config', 'hooks.json'), JSON.stringify({ 'ai-memory': { Stop: [{ type: 'command', command: '/bin/ai-memory hook --event stop' }] } }));
  assert.match(doctor(fake), /AVISO hooks do ai-memory no Antigravity sem o aim-guard/);
  run('bin/install.mjs', ['--update'], { home });
  assert.match(doctor(fake), /OK +aim-guard nos hooks do ai-memory \(Antigravity\)/);

  let DatabaseSync;
  try { ({ DatabaseSync } = await import('node:sqlite')); } catch { t.skip('node:sqlite indisponível nesta versão do Node'); return; }
  mkdirSync(join(data, 'db'), { recursive: true });
  const db = new DatabaseSync(join(data, 'db', 'memory.sqlite'));
  db.exec(`CREATE TABLE workspaces (id BLOB, name TEXT); CREATE TABLE projects (id BLOB, name TEXT);
    CREATE TABLE sessions (id BLOB, agent_kind TEXT, workspace_id BLOB, project_id BLOB, started_at INTEGER);
    CREATE TABLE observations (session_id BLOB, created_at INTEGER);`);
  assert.match(doctor(fake), /AVISO schema do ai-memory diferente do esperado/, 'sem sessions.ended_at');
  db.exec('ALTER TABLE sessions ADD COLUMN ended_at INTEGER');
  db.close();
  out = doctor(fake);
  assert.match(out, /OK +binário ai-memory — .*\(v3\.2\.0\)/);
  assert.match(out, /OK +schema do ai-memory/);
  assert.match(doctor({ ...fake, FAKE_AIM_VERSION: '4.0.1' }), /OK +binário ai-memory — .*\(v4\.0\.1\); acima da faixa testada \(3\.2 a 3\.6\), mas o schema que o muri-saver lê confere/);
});

test('notify só chama o notificador do SO fora do Orca e sem MURI_NOTIFY=0, sem aspas na mensagem', { skip: process.platform === 'win32' && 'sem toast no Windows' }, () => {
  const home = tempDir();
  const fakeBin = join(home, 'bin');
  const marker = join(home, 'notificou.txt');
  mkdirSync(fakeBin);
  for (const name of ['osascript', 'notify-send']) {
    writeFileSync(join(fakeBin, name), `#!/bin/sh\nprintf '%s\\n' "$@" > "${marker}"\n`, { mode: 0o755 });
  }
  const notify = (env) => run('hooks/notify.mjs', [], {
    home, input: JSON.stringify({ message: 'Precisa de "você"' }), env: { PATH: `${fakeBin}:${process.env.PATH}`, ORCA_PANE_KEY: '', ...env },
  });
  assert.equal(notify({ MURI_NOTIFY: '0' }).status, 0);
  assert.equal(notify({ ORCA_PANE_KEY: 'pane-1' }).status, 0);
  assert.equal(existsSync(marker), false, 'MURI_NOTIFY=0 e o Orca não notificam');
  assert.equal(notify({}).status, 0);
  const sent = readFileSync(marker, 'utf8');
  assert.match(sent, /Precisa de você/);
  assert.doesNotMatch(sent, /"você"/);
});

test('ensure-server nunca falha a sessão e só avisa quando ela começa na home', () => {
  const home = realpathSync(tempDir()); // o cwd do processo vem resolvido (/var → /private/var no macOS)
  mkdirSync(join(home, 'projeto'));
  const start = (cwd) => spawnSync(process.execPath, [join(REPO_ROOT, 'hooks', 'ai-memory-ensure-server.mjs')], {
    cwd, encoding: 'utf8', timeout: 15000, env: cleanEnv(home, { MURI_SAVER_AI_MEMORY_BIN: join(home, 'sem-ai-memory') }),
  });
  const naHome = start(home);
  assert.equal(naHome.status, 0, naHome.stderr);
  assert.match(JSON.parse(naHome.stdout).hookSpecificOutput.additionalContext, /começou na home/);
  const noProjeto = start(join(home, 'projeto'));
  assert.equal(noProjeto.status, 0, noProjeto.stderr);
  assert.equal(noProjeto.stdout, '');
});

test('Stop hooks report a blocked vault path without blocking the agent', () => {
  const home = tempDir();
  const blockedVault = join(home, 'blocked-vault');
  writeFileSync(blockedVault, 'not a directory');
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude', 'muri-saver.json'), JSON.stringify({ vault: blockedVault }));
  for (const [script, payload] of [
    ['hooks/obsidian-vault-check.mjs', { session_id: 'abc-123', transcript_path: TRANSCRIPT, cwd: home }],
    ['hooks/codex/obsidian-codex-session.mjs', { session_id: 'abc-123', cwd: home }],
  ]) {
    const r = run(script, [], { home, input: JSON.stringify(payload), env: { MURI_SAVER: '1' } });
    assert.equal(r.status, 0, r.out);
    assert.match(r.stderr, /muri-saver: falha ao gravar no vault \(ENOTDIR\).*doctor/);
    assert.doesNotMatch(r.stderr, /\n\s+at /, 'diagnostic must not dump a stack trace');
  }
});

test('cli dispatches subcommands and reports its version', () => {
  const home = tempDir();
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'));
  assert.equal(run('bin/cli.mjs', ['--version'], { home }).stdout.trim(), pkg.version);
  assert.match(run('bin/cli.mjs', ['ingest', '--help'], { home }).stdout, /--enrich/);
  assert.equal(run('bin/cli.mjs', ['nope'], { home }).status, 1);
});

test('doctor: guarda-destrutivo desligado é INFO (opt-in), ligado é OK, e planos do Codex e do Gemini (INFO) só aparecem quando há dado', () => {
  const home = fixtureHome();
  run('bin/install.mjs', [], { home });
  let out = run('bin/doctor.mjs', [], { home }).out;
  assert.match(out, /INFO +guarda-destrutivo desligado \(opt-in\) — .*--with-guard/);
  assert.doesNotMatch(out, /Gemini\/Antigravity: plano/);
  assert.doesNotMatch(out, /AVISO.*guarda-destrutivo/);

  const rollout = join(home, '.codex', 'sessions', '2026', '11', '27', 'rollout-2026-11-27T10-00-00-doctor.jsonl');
  mkdirSync(join(rollout, '..'), { recursive: true });
  writeFileSync(rollout, JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', rate_limits: { plan_type: 'plus', primary: { used_percent: 3, window_minutes: 300, resets_at: 1 } } } }) + '\n');
  run('bin/install.mjs', ['--update', '--with-guard', '--gemini-plan', 'AI Pro'], { home });
  out = run('bin/doctor.mjs', [], { home }).out;
  assert.match(out, /OK +guarda-destrutivo ligado/);
  assert.match(out, /INFO +Codex: plano plus \(rate_limits do último rollout\)/);
  assert.match(out, /INFO +Gemini\/Antigravity: plano AI Pro \(informado\)/);

  rmSync(join(home, '.claude', 'hooks', 'guarda-destrutivo.py'));
  assert.match(run('bin/doctor.mjs', [], { home }).out, /AVISO +guarda-destrutivo registrado em settings\.json, mas .* não existe/);
});
