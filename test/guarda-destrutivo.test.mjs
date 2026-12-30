import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findPython } from '../lib/exec.mjs';
import { tempDir, cleanEnv, REPO_ROOT } from './_helpers.mjs';

const py = findPython();
const skip = !py && 'Python 3 fora do PATH';
const home = tempDir();

function guarda(input) {
  const args = py === 'py' ? ['-3'] : [];
  const r = spawnSync(py, [...args, join(REPO_ROOT, 'hooks', 'guarda-destrutivo.py')], { input, encoding: 'utf8', env: cleanEnv(home) });
  return { status: r.status, out: r.stdout.trim() };
}
const bash = (command) => guarda(JSON.stringify({ tool_name: 'Bash', tool_input: { command } }));
const nega = (c) => { const r = bash(c); assert.equal(r.status, 0, c); assert.ok(r.out, `deveria negar: ${c}`); return JSON.parse(r.out).hookSpecificOutput; };

test('nega comandos destrutivos, com motivo em PT e instrução de MURI_OK=1', { skip }, () => {
  const sim = [
    'rm -rf x', 'rm -rf Área', 'rm -fr x', 'rm -Rf x', 'rm -r -f x', 'rm --recursive --force x', 'rm x -rf', '/bin/rm -rf x', 'sudo rm -r /x',
    'cd /a && rm -rf b', 'bash -c "rm -rf x"', "sh -c 'rm -rf x'",
    'git push --force', 'git push -f origin main', 'git push -uf origin main', 'git push --force-with-lease', 'git push origin +main',
    'git push origin :main', 'git push origin --delete feat',
    'git reset --hard HEAD~1', 'git -C repo reset --hard', 'git clean -fd', 'git clean --force',
    'git checkout -- a.txt', 'git checkout .', 'git stash drop', 'git stash clear', 'git branch -D feat',
    'find . -name x -delete', 'echo ok; git branch -D x',
    'git branch --delete --force feat', 'git branch -d -f feat', 'git branch -df feat', 'git branch -fd feat',
    '\\rm -rf x', 'git push --mirror', 'git checkout -f main', 'git switch -f main', 'git switch --discard-changes main', 'git restore .', 'git restore --staged --worktree .', 'git restore --worktree --staged .', 'git restore --staged -W .',
    'bash <<EOF\nrm -rf x\nEOF', "cat <<'EOF' | sh\ngit reset --hard\nEOF",
    'MURI_OK=1 echo $(rm -rf x)', 'MURI_OK=1 echo `git reset --hard`',
  ];
  for (const c of sim) nega(c);
  const o = nega('rm -rf x');
  assert.equal(o.hookEventName, 'PreToolUse');
  assert.equal(o.permissionDecision, 'deny');
  assert.match(o.permissionDecisionReason, /MURI_OK=1/);
  assert.match(o.permissionDecisionReason, /usuário/);
});

test('libera o que não é destrutivo', { skip }, () => {
  const nao = [
    'ls -la', 'rm arquivo', 'rm -f arquivo', 'rm -r vazio', 'git push', 'git push origin main', 'git push --follow-tags',
    'git push -u origin feat', 'git reset --soft HEAD~1', 'git clean -n', 'git checkout main', 'git branch -d feat',
    'git stash pop', 'git restore --staged .', 'git restore a.txt', 'git switch main', 'git commit -m "force"', 'MURI_OK=1 echo $(date)', 'echo <<<texto', 'find . -name x', 'npm run rm-all -rf', 'grep -rf padrao .', '',
  ];
  for (const c of nao) assert.equal(bash(c).out, '', c);
});

test('MURI_OK=1 vale só para o segmento que o carrega', { skip }, () => {
  assert.equal(bash('MURI_OK=1 rm -rf x').out, '');
  assert.equal(bash('FOO=1 MURI_OK=1 git reset --hard').out, '');
  assert.equal(bash('MURI_OK=1 ls && MURI_OK=1 rm -rf x').out, '');
  nega('MURI_OK=1 ls && rm -rf x');
  nega('MURI_OK=1 echo x; git push --force');
  nega('rm -rf x; MURI_OK=1 ls');
  nega('MURI_OK=1 ls\nrm -rf x');
  nega('MURI_OK=1 ls | rm -rf x');
});

test('heredoc: o corpo é dado, e MURI_OK=1 no comando vale para a mensagem inteira', { skip }, () => {
  const msg = 'feat: guarda nega rm -rf e git push --force\n- bloqueia git branch -D';
  for (const pre of ['', 'MURI_OK=1 ']) {
    assert.equal(bash(`${pre}git commit -m "$(cat <<'EOF'\n${msg}\nEOF\n)"`).out, '', pre);
    assert.equal(bash(`${pre}gh pr create --body "$(cat <<EOF\n${msg}\nEOF\n)"`).out, '', pre);
  }
  nega(`git commit -m "$(cat <<'EOF'\n${msg}\nEOF\n)" && git push --force`);
  nega('cat <<EOF\nsem terminador\nrm -rf x');
});

test('falha aberto em payload inválido e ignora outras ferramentas', { skip }, () => {
  for (const input of ['', 'não é json', '[]', '{}', JSON.stringify({ tool_name: 'Bash', tool_input: null }),
    JSON.stringify({ tool_name: 'Read', tool_input: { command: 'rm -rf x' } })]) {
    assert.deepEqual(guarda(input), { status: 0, out: '' }, input);
  }
});
