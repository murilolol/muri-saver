#!/usr/bin/env node
// Regenerates examples/vault/ and the README screenshots in assets/ from the
// test fixtures (fake demo sessions — no personal data). Dev-only.
//
//   node tools/build-assets.mjs                 examples + terminal SVGs + screenshots
//   node tools/build-assets.mjs --with-llm      also enrich one example session via a real `claude -p` (Haiku)
//   node tools/build-assets.mjs --with-doctor   also render doctor output (needs a real local setup)
//   node tools/build-assets.mjs --only-screenshots  re-render only the PNGs from the current examples/
//
// Screenshots need chrome-headless-shell (preferred, from PATH) or Chrome/Chromium. Missing = skipped.

import {
  mkdtempSync, cpSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, utimesSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ansiToSvg } from './ansi-to-svg.mjs';
import { renderNote } from './render-note.mjs';

const REPO = dirname(dirname(fileURLToPath(import.meta.url)));
const ASSETS = join(REPO, 'assets');
const EXAMPLES = join(REPO, 'examples', 'vault');
const FIXTURE_HOME = join(REPO, 'test', 'fixtures', 'home');
const TZ = 'America/Sao_Paulo';
const args = new Set(process.argv.slice(2));

const tmp = (p = 'muri-assets-') => mkdtempSync(join(os.tmpdir(), p));
// Logs, estado e cooldowns dos hooks ficam aqui, nunca no ~/.claude real de quem roda o build.
const RUNTIME = tmp('muri-assets-runtime-');

function run(cmd, cmdArgs, { env = {}, input, cwd } = {}) {
  const base = { ...process.env };
  for (const k of ['OBSIDIAN_VAULT', 'MURI_SAVER_CONFIG', 'MURI_SAVER_TZ', 'MURI_SAVER_NOW', 'MURI_SAVER']) delete base[k];
  // Nunca chama um modelo de verdade nem registra job: a narrativa de exemplo usa o agy falso.
  const hermetic = {
    MURI_SAVER_NARRATIVE_CHAIN: 'off', MURI_SAVER_SCHEDULER: 'dry', MURI_AIM_BRIDGE: '0',
    MURI_SAVER_RUNTIME_DIR: RUNTIME, MURI_SAVER_RUNTIME_SCRIPTS_DIR: RUNTIME,
  };
  const r = spawnSync(cmd, cmdArgs, { env: { ...base, ...hermetic, ...env }, input, cwd, encoding: 'utf8', timeout: 180000 });
  return `${r.stdout || ''}${r.stderr || ''}`;
}

const node = (script, scriptArgs, opts) => run(process.execPath, [join(REPO, script), ...scriptArgs], opts);

function anonymize(text, pairs) {
  let out = text;
  for (const [from, to] of pairs) out = out.split(from).join(to);
  return out;
}

function log(msg) {
  console.log(`[build-assets] ${msg}`);
}

// ------------------------------------------------------------ examples/vault

function buildExamples() {
  const source = tmp();
  cpSync(FIXTURE_HOME, source, { recursive: true });
  const vault = join(tmp(), 'Obsidian Vault');
  mkdirSync(join(vault, 'projects', 'demo-app'), { recursive: true });
  writeFileSync(join(vault, 'projects', 'demo-app', 'README.md'), '# demo-app\n\nProjeto fictício usado nos fixtures de teste do muri-saver.\n');

  const hookTranscript = join(FIXTURE_HOME, '.claude', 'projects', '-home-dev-demo-app', '0f1e2d3c-1111-4aaa-8bbb-222222222222.jsonl');
  const hookOut = run(process.execPath, [join(REPO, 'hooks', 'obsidian-vault-check.mjs')], {
    input: JSON.stringify({ session_id: 'b7e4c2a1-9d3f-4e5a-8b6c-1d2e3f4a5b6c', transcript_path: hookTranscript, cwd: '/home/dev/demo-app' }),
    env: { OBSIDIAN_VAULT: vault, MURI_SAVER: '1', MURI_SAVER_NOW: '2026-09-20T16:30:00Z', MURI_SAVER_TZ: TZ },
  });
  log(`hook Stop: ${hookOut.trim() || 'ok'}`);

  // Nota viva v2 completa: Stop (dump) + worker da narrativa, com o agy falso.
  const liveId = '3a3a3a3a-5555-4eee-8fff-666666666666';
  const liveTranscript = join(tmp(), `${liveId}.jsonl`);
  writeFileSync(liveTranscript, readFileSync(join(FIXTURE_HOME, '.claude', 'projects', '-home-dev-demo-app', '0f1e2d3c-1111-4aaa-8bbb-222222222222.jsonl'), 'utf8')
    .replaceAll('0f1e2d3c-1111-4aaa-8bbb-222222222222', liveId));
  const liveEnv = { OBSIDIAN_VAULT: vault, MURI_SAVER_TZ: 'UTC' };
  node('hooks/obsidian-vault-check.mjs', [], {
    input: JSON.stringify({ session_id: liveId, transcript_path: liveTranscript, cwd: '/home/dev/demo-app' }),
    env: { ...liveEnv, MURI_SAVER_NOW: '2026-10-03T14:00:00Z' },
  });
  const liveNote = join(vault, 'claude', 'sessions', readdirSync(join(vault, 'claude', 'sessions')).find((n) => n.includes('3a3a3a3a') && n.endsWith('.md')));
  const workerInput = join(tmp(), 'worker.json');
  writeFileSync(workerInput, JSON.stringify({ session_id: liveId, transcript_path: liveTranscript, cwd: '/home/dev/demo-app', vault_session_path: liveNote, hook_event_name: 'SessionEnd' }));
  node('hooks/obsidian-vault-check.mjs', [workerInput], {
    env: {
      ...liveEnv, MURI_SAVER_NOW: '2026-10-03T14:20:00Z', MURI_VAULT_WORKER: '1',
      MURI_SAVER_NARRATIVE_CHAIN: 'agy:gemini-4-hydrogen-low', MURI_SAVER_AGY_BIN: join(REPO, 'tools', 'test-bin', 'fake-agy.mjs'),
    },
  });
  log('nota viva v2 de exemplo (agy falso)');

  const llm = args.has('--with-llm');
  const claudeBin = join(os.homedir(), '.local', 'bin', 'claude');
  const ingestOut = node('bin/ingest-sessions.mjs', [
    '--all', '--source-home', source, '--vault', vault, '--skip-ai-memory', '--timezone', TZ,
    ...(llm ? ['--enrich', '--enrich-limit', '1'] : []),
  ], { env: llm && existsSync(claudeBin) ? { MURI_SAVER_CLAUDE_BIN: claudeBin } : {} });
  node('bin/ingest-sessions.mjs', ['--file', join(REPO, 'test', 'fixtures', 'desktop', 'conversations.json'), '--source-home', source, '--vault', vault, '--skip-ai-memory', '--timezone', TZ]);

  rmSync(EXAMPLES, { recursive: true, force: true });
  mkdirSync(dirname(EXAMPLES), { recursive: true });
  cpSync(vault, EXAMPLES, { recursive: true });
  log(`examples/vault regenerado (${llm ? 'com' : 'sem'} enriquecimento via LLM)`);
  return anonymize(ingestOut, [[source, '~/backup-maquina-antiga'], [vault, '~/Documents/Obsidian Vault']]);
}

// ------------------------------------------------------------ terminal SVGs

function fakeRepo(name, branch) {
  const dir = join(tmp(), name);
  mkdirSync(join(dir, '.git'), { recursive: true });
  writeFileSync(join(dir, '.git', 'HEAD'), `ref: refs/heads/${branch}\n`);
  writeFileSync(join(dir, '.git', 'index'), '');
  const past = new Date(Date.now() - 3600_000);
  utimesSync(join(dir, '.git', 'HEAD'), past, past);
  return dir;
}

// HOME temporário: o segmento do guarda lê ~/.claude/hooks/.guarda-contexto.json, nunca o real.
const STATUS_HOME = tmp('muri-assets-home-');

// Transcript mínimo com a última resposta `minutesAgo` atrás: é o que o segmento do guarda lê.
function fakeTranscript(ctx, minutesAgo) {
  const file = join(tmp(), 'transcript.jsonl');
  const timestamp = new Date(Date.now() - minutesAgo * 60_000).toISOString();
  writeFileSync(file, `${JSON.stringify({ timestamp, message: { usage: { input_tokens: 1000, cache_read_input_tokens: ctx - 1000 } } })}\n`);
  return file;
}

function statusline(payload, columns) {
  return run('python3', [join(REPO, 'scripts', 'statusline.py')], { input: JSON.stringify(payload), env: { COLUMNS: String(columns), HOME: STATUS_HOME } }).replace(/\n$/, '');
}

function buildStatuslineSvg() {
  const now = Math.floor(Date.now() / 1000);
  const normal = statusline({
    cwd: fakeRepo('muri-saver', 'main'), model: { display_name: 'Sonnet 5' }, transcript_path: fakeTranscript(64000, 12),
    context_window: { total_input_tokens: 64000, context_window_size: 1000000, used_percentage: 6 },
    cost: { total_duration_ms: 106000 },
    rate_limits: { five_hour: { used_percentage: 9, resets_at: now + 3 * 3600 + 41 * 60 + 30 }, seven_day: { used_percentage: 0, resets_at: now + 167 * 3600 + 90 } },
  }, 230);
  const watch = statusline({
    cwd: fakeRepo('painel', 'feat/relatorio'), model: { display_name: 'Opus 5.5' }, transcript_path: fakeTranscript(170000, 49),
    context_window: { total_input_tokens: 170000, context_window_size: 1000000, used_percentage: 17 },
    cost: { total_duration_ms: 2950000, total_lines_added: 86, total_lines_removed: 14 },
    rate_limits: { five_hour: { used_percentage: 41, resets_at: now + 2 * 3600 + 8 * 60 + 30 }, seven_day: { used_percentage: 23, resets_at: now + 120 * 3600 + 90 } },
  }, 230);
  const hot = statusline({
    cwd: fakeRepo('api-server', 'feat/login'), model: { display_name: 'Opus 5.5' }, transcript_path: fakeTranscript(212000, 80),
    context_window: { total_input_tokens: 212000, context_window_size: 1000000, used_percentage: 21 },
    cost: { total_duration_ms: 8049000, total_lines_added: 412, total_lines_removed: 97 },
    rate_limits: { five_hour: { used_percentage: 96, resets_at: now + 12 * 60 + 30 }, seven_day: { used_percentage: 64, resets_at: now + 51 * 3600 + 20 * 60 + 30 } },
  }, 230);
  const narrow = statusline({
    cwd: fakeRepo('landing-page', 'main'), model: { display_name: 'Haiku 4.5' },
    context_window: { total_input_tokens: 42000, context_window_size: 200000, used_percentage: 21 },
    cost: { total_duration_ms: 540000 },
    rate_limits: { five_hour: { used_percentage: 33, resets_at: now + 2 * 3600 + 5 * 60 + 30 }, seven_day: { used_percentage: 12, resets_at: now + 98 * 3600 + 30 } },
  }, 100);
  const gray = (s) => `\x1b[90m${s}\x1b[0m`;
  const text = [
    gray('# sessão normal — 🛡 mostra quanto falta pro cache esfriar (55 min sem resposta)'),
    normal,
    '',
    gray('# 120k — a cor segue os tokens, não o %: amarelo em 120k, vermelho em 200k'),
    watch,
    '',
    gray('# parada há 1h20 com 212k — o guarda-contexto vai segurar o próximo prompt'),
    hot,
    '',
    gray('# terminal estreito (<120 colunas) — só números, sem barras'),
    narrow,
  ].join('\n');
  writeFileSync(join(ASSETS, 'terminal-statusline.svg'), ansiToSvg(text, { title: 'statusline.py', fontSize: 13 }));
  log('assets/terminal-statusline.svg');
}

function buildInstallSvg() {
  const home = tmp();
  mkdirSync(join(home, '.codex'));
  mkdirSync(join(home, '.gemini'));
  const out = node('bin/install.mjs', ['--alias', 'mendes-saver', '--author-name', 'Mendes', '--vault', join(home, 'Documents', 'Obsidian Vault'), '--timezone', TZ],
    { env: { HOME: home, USERPROFILE: home } });
  const text = `\x1b[32m$\x1b[0m node bin/install.mjs --alias mendes-saver --author-name Mendes --vault "~/Documents/Obsidian Vault" --timezone ${TZ}\n${anonymize(out, [[home, '~']])}`;
  writeFileSync(join(ASSETS, 'terminal-install.svg'), ansiToSvg(text, { title: 'bin/install.mjs', fontSize: 12 }));
  log('assets/terminal-install.svg');
  return home;
}

function buildIngestSvg(ingestOut) {
  const text = `\x1b[32m$\x1b[0m node bin/ingest-sessions.mjs --all --source-home ~/backup-maquina-antiga ${args.has('--with-llm') ? '--enrich --enrich-limit 1' : ''}\n${ingestOut}`;
  writeFileSync(join(ASSETS, 'terminal-ingest.svg'), ansiToSvg(text, { title: 'bin/ingest-sessions.mjs', fontSize: 12 }));
  log('assets/terminal-ingest.svg');
}

function buildDoctorSvg(installHome) {
  const cfg = join(installHome, '.claude', 'muri-saver.json');
  const out = node('bin/doctor.mjs', [], { env: { MURI_SAVER_CONFIG: cfg } });
  const text = `\x1b[32m$\x1b[0m node bin/doctor.mjs\n${anonymize(out, [[installHome, '~'], [os.homedir(), '~']])}`
    .replace(/  OK   /g, '  \x1b[32mOK\x1b[0m   ')
    .replace(/  AVISO/g, '  \x1b[33mAVISO\x1b[0m')
    .replace(/  FALHA/g, '  \x1b[31mFALHA\x1b[0m')
    .replace(/(=== .* ===)/g, '\x1b[36m$1\x1b[0m');
  writeFileSync(join(ASSETS, 'terminal-doctor.svg'), ansiToSvg(text, { title: 'bin/doctor.mjs', fontSize: 12 }));
  log('assets/terminal-doctor.svg');
}

// ------------------------------------------------------------ screenshots

function findChrome() {
  // chrome-headless-shell primeiro: no macOS cada Chrome completo encerrado deixa um code_sign_clone pra trás.
  const shell = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['chrome-headless-shell'], { encoding: 'utf8' }).stdout?.split(/\r?\n/)[0];
  if (shell) return shell;
  const candidates = {
    darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium'],
    linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
    win32: ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'],
  }[process.platform] || [];
  return candidates.find(existsSync) || null;
}

function screenshot(chrome, htmlPath, outPath, width, height, scale = 1) {
  run(chrome, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--force-device-scale-factor=${scale}`,
    `--window-size=${width},${height}`, `--screenshot=${outPath}`, pathToFileURL(htmlPath).href,
  ]);
  log(`${outPath.replace(`${REPO}/`, '')}${existsSync(outPath) ? '' : ' (FALHOU)'}`);
}

function buildScreenshots() {
  const chrome = findChrome();
  if (!chrome) return log('Chrome/Chromium não encontrado — screenshots pulados.');
  const dir = tmp();

  const svg = readFileSync(join(ASSETS, 'architecture-diagram.svg'), 'utf8');
  const archHtml = join(dir, 'arch.html');
  writeFileSync(archHtml, `<!doctype html><html><body style="margin:0;background:#f5f5f5">${svg.replace('<svg ', '<svg width="820" height="680" ')}</body></html>`);
  screenshot(chrome, archHtml, join(ASSETS, 'architecture-diagram.png'), 820, 680, 2);

  const sessionsDir = join(EXAMPLES, 'claude', 'sessions');
  const notes = readdirSync(sessionsDir).filter((f) => f.endsWith('.md'));
  // A nota viva v2 (narrativa + dump) é o formato atual; a enriquecida pelo ingestor fica de reserva.
  const hasLive = (f) => { const c = readFileSync(join(sessionsDir, f), 'utf8'); return c.includes('<!-- auto-narrativa:start -->') && !c.includes('_Narrativa pendente'); };
  const enriched = notes.find(hasLive)
    || notes.find((f) => readFileSync(join(sessionsDir, f), 'utf8').includes('ingest-sessions-enriched')) || notes.find((f) => f.includes('0f1e2d3c'));
  const sessionHtml = join(dir, 'session.html');
  writeFileSync(sessionHtml, renderNote(readFileSync(join(sessionsDir, enriched), 'utf8'), { title: enriched }));
  screenshot(chrome, sessionHtml, join(ASSETS, 'vault-session.png'), 1280, 1500);

  const dailyName = 'Daily-2026-09-20.md';
  const dailyHtml = join(dir, 'daily.html');
  writeFileSync(dailyHtml, renderNote(readFileSync(join(EXAMPLES, 'dailies', dailyName), 'utf8'), { title: dailyName }));
  screenshot(chrome, dailyHtml, join(ASSETS, 'vault-daily.png'), 1280, 820);
}

if (args.has('--only-screenshots')) {
  buildScreenshots();
} else {
  const ingestOut = buildExamples();
  buildStatuslineSvg();
  const installHome = buildInstallSvg();
  buildIngestSvg(ingestOut);
  if (args.has('--with-doctor')) buildDoctorSvg(installHome);
  if (!args.has('--skip-screenshots')) buildScreenshots();
}
