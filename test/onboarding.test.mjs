import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { run, tempDir } from './_helpers.mjs';
import { shouldPrompt, onboard, makeAsk, PLAN_CHOICES } from '../lib/onboarding.mjs';
import { resolveChain } from '../hooks/muri-llm.mjs';

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const tty = { stdinTTY: true, stdoutTTY: true, env: {} };

test('shouldPrompt: só na 1ª instalação, com TTY nas duas pontas, sem --update/--dry-run/--yes/MURI_SAVER_NO_PROMPT', () => {
  assert.equal(shouldPrompt({ args: {}, prevCfg: null, ...tty }), true);
  for (const [name, over] of [
    ['--update', { args: { update: true } }], ['--dry-run', { args: { dryRun: true } }], ['--yes', { args: { yes: true } }],
    ['config prévia', { prevCfg: {} }], ['stdin sem TTY', { stdinTTY: false }], ['stdout sem TTY', { stdoutTTY: false }],
    ['NO_PROMPT', { env: { MURI_SAVER_NO_PROMPT: '1' } }],
  ]) assert.equal(shouldPrompt({ args: {}, prevCfg: null, ...tty, ...over }), false, name);
});

test('onboard: só pergunta o que veio em needs e traduz as respostas', async () => {
  const asked = [];
  const answers = { plan: 3, codex: 1, antigravity: 0, narrative: 1, companion: 1 };
  const ask = async (q) => { asked.push(q.id); return answers[q.id]; };
  assert.deepEqual(await onboard(ask, { plan: true, codex: true, antigravity: true, narrative: true, companion: true }),
    { declined: ['codex'], plan: 'ultra', narrativeLocalOnly: true, companion: true });
  assert.deepEqual(asked, ['plan', 'codex', 'antigravity', 'narrative', 'companion']);

  asked.length = 0;
  assert.deepEqual(await onboard(ask, { antigravity: true }), { declined: [] });
  assert.deepEqual(asked, ['antigravity']);
  assert.deepEqual(await onboard(async () => 0, {}), { declined: [] }, 'sem needs, nada é perguntado');
  assert.equal(PLAN_CHOICES[0], 'auto', 'a opção 1 (recomendada) é "não sei / auto"');
  assert.deepEqual(await onboard(async () => 0, { plan: true, narrative: true, companion: true }),
    { declined: [], plan: 'auto', narrativeLocalOnly: false, companion: false }, 'Enter em tudo = padrões silenciosos de hoje');
});

test('makeAsk: número escolhe, Enter = 1, resposta inválida repete, EOF rejeita', async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  let printed = '';
  output.on('data', (d) => { printed += d; });
  const ask = makeAsk(input, output);
  const q = { text: 'Pergunta?', choices: ['a (Recommended)', 'b', 'c'] };
  const next = async (line) => { const p = ask(q); input.write(line); return p; };
  assert.equal(await next('2\n'), 1);
  assert.equal(await next('\n'), 0);
  const retry = ask(q);
  input.write('abc\n');
  await new Promise((r) => setTimeout(r, 50)); // a linha seguinte só vale depois da nova pergunta
  input.write('3\n');
  assert.equal(await retry, 2, 'inválido repete');
  assert.match(printed, /1\) a \(Recommended\)/);
  assert.match(printed, /Digite um número de 1 a 3/);
  const pending = ask(q);
  input.end();
  await assert.rejects(pending, /entrada encerrada/);
  ask.close();
});

test('--yes e MURI_SAVER_NO_PROMPT são aceitos e não mudam nada num ambiente sem TTY', () => {
  const home = tempDir();
  const r = run('bin/install.mjs', ['--yes'], { home });
  assert.equal(r.status, 0, r.out);
  assert.doesNotMatch(r.out, /Primeira instalação: algumas perguntas/);
  assert.equal(run('bin/install.mjs', ['--update'], { home, env: { MURI_SAVER_NO_PROMPT: '1' } }).status, 0);
});

test('--no-antigravity: não instala mesmo com ~/.gemini, grava declined, o --update respeita e --with-antigravity desfaz', () => {
  const home = tempDir();
  mkdirSync(join(home, '.gemini'), { recursive: true });
  const cfgPath = join(home, '.claude', 'muri-saver.json');
  const r = run('bin/install.mjs', ['--no-antigravity'], { home });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /Antigravity recusado/);
  assert.deepEqual(readJson(cfgPath).agents, ['claude']);
  assert.deepEqual(readJson(cfgPath).declined, ['antigravity']);
  assert.equal(existsSync(join(home, '.gemini', 'GEMINI.md')), false);
  assert.equal(existsSync(join(home, '.gemini', 'config', 'hooks.json')), false);

  assert.equal(run('bin/install.mjs', ['--update'], { home }).status, 0);
  assert.deepEqual(readJson(cfgPath).agents, ['claude'], '--update não readiciona por existsSync');
  assert.deepEqual(readJson(cfgPath).declined, ['antigravity']);

  assert.equal(run('bin/install.mjs', ['--update', '--with-antigravity'], { home }).status, 0);
  const cfg = readJson(cfgPath);
  assert.deepEqual(cfg.agents, ['claude', 'antigravity']);
  assert.equal(cfg.declined, undefined);
  assert.ok(existsSync(join(home, '.gemini', 'GEMINI.md')));
});

test('--no-codex com Codex já instalado não remove nada: avisa e manda usar --uninstall', () => {
  const home = tempDir();
  mkdirSync(join(home, '.codex'), { recursive: true });
  assert.equal(run('bin/install.mjs', [], { home }).status, 0);
  const hook = join(home, '.codex', 'hooks', 'obsidian-codex-session.mjs');
  assert.ok(existsSync(hook));
  const r = run('bin/install.mjs', ['--update', '--no-codex'], { home });
  assert.match(r.out, /agente codex já instalado: use --uninstall/);
  assert.ok(existsSync(hook));
  const cfg = readJson(join(home, '.claude', 'muri-saver.json'));
  assert.ok(cfg.agents.includes('codex'));
  assert.equal(cfg.declined, undefined);
});

test('companheiras: grilling e domain-modeling entram junto do grill-with-docs; próximos passos: aprovar hooks do Codex e dicas de outras ferramentas', () => {
  const home = tempDir();
  mkdirSync(join(home, '.codex'), { recursive: true });
  mkdirSync(join(home, '.cursor'), { recursive: true });
  mkdirSync(join(home, '.config', 'opencode'), { recursive: true });
  const r = run('bin/install.mjs', ['--dry-run', '--with-companion-skills'], { home });
  assert.equal(r.status, 0, r.out);
  for (const s of ['grill-with-docs', 'grilling', 'domain-modeling']) assert.match(r.out, new RegExp(`add mattpocock/skills@${s} `));
  assert.match(r.out, /Codex: abra o codex e aprove os hooks do muri-saver em \/hooks/);
  assert.match(r.out, /~\/\.cursor detectado.*--agent cursor/);
  assert.match(r.out, /~\/\.config\/opencode detectado.*--agent open-code/);
  assert.doesNotMatch(r.out, /~\/\.copilot detectado/);
  assert.equal(existsSync(join(home, '.cursor', 'hooks.json')), false, 'só dica, nada escrito');
});

test('"só dump local": llm.narrative = [] desliga a cadeia que o vault-check usa (mesma chave de --narrative-chain off)', () => {
  assert.deepEqual(resolveChain('narrative', { llm: { narrative: [] } }), []);
  assert.deepEqual(resolveChain('backfill', { llm: { narrative: [] } }), []);
  const home = tempDir();
  assert.equal(run('bin/install.mjs', ['--narrative-chain', 'off'], { home }).status, 0);
  assert.deepEqual(readJson(join(home, '.claude', 'muri-saver.json')).llm.narrative, []);
});
