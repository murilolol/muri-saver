#!/usr/bin/env node
// Gate local e do CI (npm run check): sintaxe de .mjs/.py/.sh e Unicode invisível em arquivos versionados.
// Os testes ficam no `npm test`. Node puro, sem shell: roda igual no Windows.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPython } from '../lib/exec.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const erros = [];
let n = 0;
const ls = (dir, ext) => (existsSync(join(raiz, dir)) ? readdirSync(join(raiz, dir)) : []).filter((f) => f.endsWith(ext)).map((f) => join(dir, f));
const roda = (cmd, args) => spawnSync(cmd, args, { cwd: raiz, encoding: 'utf8', windowsHide: true });

for (const f of ['bin', 'lib', 'hooks', 'hooks/codex', 'scripts', 'tools/test-bin'].flatMap((d) => ls(d, '.mjs'))) {
  n++;
  const r = roda(process.execPath, ['--check', f]);
  if (r.status !== 0) erros.push(`node --check ${f}\n${(r.stderr || '').trim().split('\n').slice(0, 4).join('\n')}`);
}

// compile() em vez de py_compile: mesma checagem de sintaxe, sem gravar __pycache__/.pyc.
const py = findPython();
const pys = ['hooks', 'scripts', 'tools'].flatMap((d) => ls(d, '.py'));
if (!py) console.log('aviso: Python não encontrado, .py não checados');
else for (const f of pys) {
  n++;
  const r = roda(py, ['-c', 'import sys; compile(open(sys.argv[1], encoding="utf-8").read(), sys.argv[1], "exec")', f]);
  if (r.status !== 0) erros.push(`python ${f}\n${(r.stderr || '').trim().split('\n').slice(-3).join('\n')}`);
}

if (roda('bash', ['--version']).status === 0) {
  n++;
  const r = roda('bash', ['-n', 'scripts/faxineiro.sh']);
  if (r.status !== 0) erros.push(`bash -n scripts/faxineiro.sh\n${(r.stderr || '').trim()}`);
} else console.log('aviso: bash não encontrado, faxineiro.sh não checado');

// Bidi, zero-width (inclui U+200D), BOM no meio e tag chars: texto que o leitor não vê e o modelo lê.
const invisivel = /[\u{200b}-\u{200f}\u{202a}-\u{202e}\u{2066}-\u{2069}\u{feff}\u{E0000}-\u{E007F}]/u;
const git = roda('git', ['ls-files']);
if (git.status !== 0) console.log('aviso: git ls-files falhou, Unicode invisível não checado');
else for (const f of git.stdout.split('\n').filter((x) => /\.(md|template|json|jsonl|mjs|py|yml|yaml|sh|svg)$/.test(x) && existsSync(join(raiz, x)))) {
  n++;
  const linhas = readFileSync(join(raiz, f), 'utf8').split('\n');
  const i = linhas.findIndex((l, k) => invisivel.test(k === 0 ? l.replace(/^\u{feff}/u, '') : l));
  if (i >= 0) erros.push(`Unicode invisível em ${f}:${i + 1}`);
}

if (erros.length) {
  console.error(`check: ${erros.length} problema(s) em ${n} verificações\n\n${erros.join('\n\n')}`);
  process.exit(1);
}
console.log(`check: ${n} verificações ok`);
