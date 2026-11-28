import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './_helpers.mjs';

const lerTexto = (p) => readFileSync(join(REPO_ROOT, p), 'utf8');
const lerJson = (p) => JSON.parse(lerTexto(p));
const pkg = lerJson('package.json');

test('package.json version is the newest numeric CHANGELOG section and has a compare link', () => {
  const changelog = lerTexto('CHANGELOG.md');
  const topo = changelog.match(/^## \[(\d+\.\d+\.\d+)\]/m)?.[1]; // "## [Unreleased]" não casa
  assert.equal(topo, pkg.version);
  assert.match(changelog, new RegExp(`^\\[${pkg.version.replace(/\./g, '\\.')}\\]: https://`, 'm'));
});

test('plugin manifests, when present, share the package version and point to real skills', () => {
  for (const p of ['.claude-plugin/plugin.json', '.codex-plugin/plugin.json']) {
    if (!existsSync(join(REPO_ROOT, p))) continue;
    const m = lerJson(p);
    assert.equal(m.version, pkg.version, `${p} version`);
    // skills: lista de pastas (Claude) ou uma pasta-mãe (Codex, "./skills/"): a mãe precisa de ao menos 1 filha com SKILL.md.
    const pastas = typeof m.skills === 'string'
      ? readdirSync(join(REPO_ROOT, m.skills), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(m.skills, d.name))
      : m.skills || [];
    assert.ok(pastas.some((s) => existsSync(join(REPO_ROOT, s, 'SKILL.md'))), `${p}: nenhuma skill com SKILL.md`);
    if (Array.isArray(m.skills)) for (const s of pastas) assert.ok(existsSync(join(REPO_ROOT, s, 'SKILL.md')), `${p}: ${s}/SKILL.md`);
  }
});

test('readme data has no dead version field and its test count is not stale', () => {
  const dados = lerJson('assets/readme/dados.json');
  assert.equal('versao' in dados, false);
  // Contagem estática de test(...): um test() dentro de for conta 1 mas roda várias vezes, então o real fica um pouco acima.
  const dir = join(REPO_ROOT, 'test');
  const estatico = readdirSync(dir).filter((f) => f.endsWith('.test.mjs'))
    .reduce((s, f) => s + (readFileSync(join(dir, f), 'utf8').match(/^\s*test\(/gm) || []).length, 0);
  assert.ok(dados.testes >= estatico && dados.testes <= estatico + 10,
    `dados.json testes=${dados.testes}, contagem estática=${estatico}: atualize o número e rode tools/build-readme.mjs`);
});
