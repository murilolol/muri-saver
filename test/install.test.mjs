import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, appendFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { run, tempDir, REPO_ROOT } from './_helpers.mjs';

function freshHome() {
  const home = tempDir();
  mkdirSync(join(home, '.codex'), { recursive: true });
  mkdirSync(join(home, '.gemini'), { recursive: true });
  return home;
}

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

test('installed skill references stay usable through aliasing, update and uninstall', () => {
  const home = freshHome();
  const r = run('bin/install.mjs', ['--alias', 'lucas'], { home });
  assert.equal(r.status, 0, r.out);
  const reference = join(home, '.agents', 'skills', 'lucas', 'references', 'memory.md');
  assert.ok(existsSync(reference), 'installed SKILL.md must have its referenced memory adapter');
  const content = readFileSync(reference, 'utf8');
  assert.equal(run('bin/install.mjs', ['--update'], { home }).status, 0);
  assert.equal(readFileSync(reference, 'utf8'), content);
  assert.equal(run('bin/install.mjs', ['--uninstall'], { home }).status, 0);
  assert.equal(existsSync(reference), false);
});

test('install writes files, config with manifest, and merged hooks for all agents', () => {
  const home = freshHome();
  const vault = join(home, 'vault');
  const r = run('bin/install.mjs', ['--vault', vault, '--timezone', 'America/Sao_Paulo'], { home });
  assert.equal(r.status, 0, r.out);
  const cfg = readJson(join(home, '.claude', 'muri-saver.json'));
  assert.equal(cfg.alias, 'muri-saver');
  assert.equal(cfg.vault, vault);
  assert.equal(cfg.timezone, 'America/Sao_Paulo');
  assert.deepEqual(cfg.agents, ['claude', 'codex', 'antigravity']);
  assert.ok(cfg.manifest.length >= 10);
  assert.ok(existsSync(join(home, '.agents', 'skills', 'muri-saver', 'SKILL.md')));
  for (const s of ['muri-saver', 'grill-me']) assert.ok(existsSync(join(home, '.claude', 'skills', s, 'SKILL.md')), `~/.claude/skills/${s}`);
  assert.ok(existsSync(join(home, '.claude', 'CLAUDE.md')));
  assert.ok(existsSync(join(home, '.codex', 'AGENTS.md')));
  assert.ok(existsSync(join(home, '.gemini', 'GEMINI.md')));
  assert.ok(existsSync(join(vault, 'codex', 'dailies')));
  const settings = readJson(join(home, '.claude', 'settings.json'));
  assert.match(JSON.stringify(settings.hooks.Stop), /obsidian-vault-check\.mjs/);
  assert.ok(settings.statusLine);
  const gemini = readJson(join(home, '.gemini', 'config', 'hooks.json'));
  assert.ok(gemini['obsidian-vault-check'].Stop.length === 1);
});

test('re-running install is a no-op: nothing written, no backups', () => {
  const home = freshHome();
  run('bin/install.mjs', [], { home });
  const r = run('bin/install.mjs', [], { home });
  assert.match(r.out, /Pronto: 0 arquivo\(s\) criado\(s\)\/atualizado\(s\), \d+ já em dia, 0 backup\(s\)/);
  assert.equal(existsSync(join(home, '.claude', 'muri-saver-backups')), false);
});

test('switching alias renames the skill and moves the old folder to the backup dir', () => {
  const home = freshHome();
  run('bin/install.mjs', [], { home });
  const r = run('bin/install.mjs', ['--alias', 'lucas'], { home });
  assert.equal(r.status, 0, r.out);
  const skills = readdirSync(join(home, '.agents', 'skills')).sort();
  assert.deepEqual(skills, ['grill-me', 'lucas']);
  assert.match(readFileSync(join(home, '.agents', 'skills', 'lucas', 'SKILL.md'), 'utf8'), /^---\nname: lucas\n/);
  assert.match(readFileSync(join(home, '.claude', 'CLAUDE.md'), 'utf8'), /Alias personalizado/);
});

test('--update keeps a CLAUDE.md you edited and refreshes nothing else unnecessarily', () => {
  const home = freshHome();
  run('bin/install.mjs', ['--timezone', 'Asia/Tokyo'], { home });
  appendFileSync(join(home, '.claude', 'CLAUDE.md'), '\n# minha regra\n');
  const r = run('bin/install.mjs', ['--update'], { home });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /reaproveitando a config salva/);
  assert.match(readFileSync(join(home, '.claude', 'CLAUDE.md'), 'utf8'), /# minha regra/);
  assert.equal(readJson(join(home, '.claude', 'muri-saver.json')).timezone, 'Asia/Tokyo');
});

test('--update without a previous install fails clearly', () => {
  const r = run('bin/install.mjs', ['--update'], { home: freshHome() });
  assert.equal(r.status, 1);
  assert.match(r.out, /precisa de uma instalação anterior/);
});

test('invalid --timezone is rejected', () => {
  const r = run('bin/install.mjs', ['--timezone', 'Mars/Olympus'], { home: freshHome() });
  assert.equal(r.status, 1);
});

test('pre-existing user file is backed up before being overwritten', () => {
  const home = freshHome();
  mkdirSync(join(home, '.claude', 'scripts'), { recursive: true });
  writeFileSync(join(home, '.claude', 'scripts', 'statusline.py'), '# versão minha\n');
  const r = run('bin/install.mjs', [], { home });
  assert.match(r.out, /backup .*statusline\.py/);
});

test('--uninstall removes installed files and hook entries, keeps edited ones', () => {
  const home = freshHome();
  const settingsPath = join(home, '.claude', 'settings.json');
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(settingsPath, JSON.stringify({ model: 'sonnet', statusLine: { type: 'command', command: 'mine' } }));
  run('bin/install.mjs', [], { home });
  appendFileSync(join(home, '.claude', 'CLAUDE.md'), '\n# editado\n');
  const r = run('bin/install.mjs', ['--uninstall'], { home });
  assert.equal(r.status, 0, r.out);
  assert.equal(existsSync(join(home, '.agents', 'skills', 'muri-saver', 'SKILL.md')), false);
  assert.equal(existsSync(join(home, '.claude', 'skills', 'muri-saver', 'SKILL.md')), false);
  assert.equal(existsSync(join(home, '.claude', 'hooks', 'obsidian-vault-check.mjs')), false);
  assert.equal(existsSync(join(home, '.claude', 'muri-saver.json')), false);
  assert.ok(existsSync(join(home, '.claude', 'CLAUDE.md')), 'edited CLAUDE.md must stay');
  assert.deepEqual(readJson(settingsPath), { model: 'sonnet', statusLine: { type: 'command', command: 'mine' } });
  assert.ok(existsSync(join(home, '.claude', 'muri-saver-backups')));
});

test('--dry-run writes nothing and names what would change in settings.json', () => {
  const home = tempDir();
  const r = run('bin/install.mjs', ['--dry-run', '--with-all', '--with-companion-skills'], { home });
  assert.deepEqual(readdirSync(home), []);
  assert.match(r.out, /settings\.json \(.*hooks\.UserPromptSubmit, hooks\.Notification, statusLine\)/);
  assert.match(r.out, /npx skills@\d+\.\d+\.\d+ add mattpocock\/skills@tdd +\(https:\/\/github\.com\/mattpocock\/skills\)/, 'CLI com versão fixa e a origem visível');
});

test('a flag missing its value fails before doing anything (--vault --dry-run used to install for real)', () => {
  for (const argv of [['--vault', '--dry-run'], ['--dry-run', '--vault'], ['--alias', '-h']]) {
    const home = tempDir();
    const r = run('bin/install.mjs', argv, { home });
    assert.equal(r.status, 1, `${argv.join(' ')}: ${r.out}`);
    assert.match(r.out, /precisa de um valor/);
    assert.deepEqual(readdirSync(home), []);
  }
  assert.equal(existsSync(join(process.cwd(), '--dry-run')), false);
});

test('unknown flag: exit 1 on a real run, only a warning with --dry-run', () => {
  const home = tempDir();
  const real = run('bin/install.mjs', ['--tier', 'max'], { home });
  assert.equal(real.status, 1, real.out);
  assert.match(real.out, /flag\(s\) desconhecida\(s\): --tier, max/);
  assert.deepEqual(readdirSync(home), []);
  const dry = run('bin/install.mjs', ['--tier', '--dry-run'], { home });
  assert.equal(dry.status, 0, dry.out);
  assert.match(dry.out, /AVISO: flag\(s\) desconhecida\(s\): --tier/);
  assert.deepEqual(readdirSync(home), []);
});

test('reinstalling over older hook forms does not duplicate them', () => {
  const home = freshHome();
  const settingsPath = join(home, '.claude', 'settings.json');
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(settingsPath, JSON.stringify({ hooks: {
    Stop: [{ matcher: '', hooks: [{ type: 'command', command: 'node', args: [join(home, '.claude', 'hooks', 'obsidian-vault-check.mjs')], statusMessage: 'antiga' }] }],
    UserPromptSubmit: [{ matcher: '', hooks: [{ type: 'command', command: `python3 ${join(home, '.claude', 'hooks', 'guarda-contexto.py')}`, timeout: 5 }] }],
  } }));
  assert.equal(run('bin/install.mjs', [], { home }).status, 0);
  const { hooks } = readJson(settingsPath);
  for (const event of ['Stop', 'UserPromptSubmit']) assert.equal(hooks[event].length, 1, event);
});

test('hooks and status line call the Python found on PATH (python where there is no python3)', { skip: process.platform === 'win32' }, () => {
  const home = freshHome();
  const bin = tempDir();
  writeFileSync(join(bin, 'python'), '#!/bin/sh\ntouch "$0.rodou"\n', { mode: 0o755 });
  assert.equal(run('bin/install.mjs', [], { home, env: { PATH: bin } }).status, 0);
  const settings = readJson(join(home, '.claude', 'settings.json'));
  assert.equal(settings.hooks.UserPromptSubmit[0].hooks[0].command, 'python');
  assert.match(settings.statusLine.command, /^python \S+statusline\.py$/);
  assert.equal(existsSync(join(bin, 'python.rodou')), false, 'only reads PATH: on macOS without CLT, running python3 opens the install dialog');
});

test('"hooks": null in settings.json does not break the install', () => {
  const home = freshHome();
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({ hooks: null }));
  const dry = run('bin/install.mjs', ['--dry-run'], { home });
  assert.equal(dry.status, 0, dry.out);
  assert.match(dry.out, /settings\.json \(.*hooks\.Stop/);
  assert.equal(run('bin/install.mjs', [], { home }).status, 0);
  assert.ok(readJson(join(home, '.claude', 'settings.json')).hooks.Stop);
});

test('another grill-me in ~/.claude/skills is kept (and survives --uninstall)', () => {
  const home = freshHome();
  const theirs = join(home, '.claude', 'skills', 'grill-me', 'SKILL.md');
  mkdirSync(join(home, '.claude', 'skills', 'grill-me'), { recursive: true });
  writeFileSync(theirs, '---\nname: grill-me\ndescription: de terceiros\n---\n');
  const r = run('bin/install.mjs', [], { home });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /AVISO: .*grill-me.* não sobrescrevi/);
  assert.match(readFileSync(theirs, 'utf8'), /de terceiros/);
  assert.equal(readFileSync(join(home, '.agents', 'skills', 'grill-me', 'SKILL.md'), 'utf8'), readFileSync('skills/grill-me/SKILL.md', 'utf8'));
  assert.equal(run('bin/install.mjs', ['--uninstall'], { home }).status, 0);
  assert.match(readFileSync(theirs, 'utf8'), /de terceiros/);
});

test('SKILL.md só aponta para references que existem e os cenários de evals/ seguem o formato do skill-creator', () => {
  const dir = join(REPO_ROOT, 'skills', 'muri-saver');
  const links = [...readFileSync(join(dir, 'SKILL.md'), 'utf8').matchAll(/\]\((references\/[^)]+)\)/g)].map((m) => m[1]);
  assert.ok(links.length >= 4);
  for (const l of links) assert.ok(existsSync(join(dir, l)), l);
  const evals = readJson(join(REPO_ROOT, 'evals', 'muri-saver.json'));
  assert.equal(evals.skill_name, 'muri-saver');
  for (const e of evals.evals) assert.ok(e.id && e.prompt && e.expected_output && Array.isArray(e.files), JSON.stringify(e).slice(0, 80));
});

// Todo .py/.mjs citado num comando de hook ou statusLine tem que existir.
function referencedScripts(obj) {
  const found = [];
  (function walk(v) {
    if (typeof v === 'string') found.push(...(v.match(/[^\s"']+\.(?:py|mjs)/g) || []));
    else if (v && typeof v === 'object') Object.entries(v).filter(([k]) => !k.startsWith('_')).forEach(([, x]) => walk(x));
  })(obj);
  return found;
}

test('--claude-dir e --codex-dir: os comandos de hook apontam para os diretórios escolhidos, não para ~/.claude', () => {
  const home = freshHome();
  const alt = join(home, 'alt');
  const args = ['--with-all', '--claude-dir', join(alt, 'claude'), '--codex-dir', join(alt, 'codex'), '--gemini-dir', join(alt, 'gemini')];
  const r = run('bin/install.mjs', args, { home });
  assert.equal(r.status, 0, r.out);
  for (const f of [join(alt, 'claude', 'settings.json'), join(alt, 'codex', 'hooks.json'), join(alt, 'gemini', 'config', 'hooks.json')]) {
    const scripts = referencedScripts(readJson(f));
    assert.ok(scripts.length >= 1, f);
    for (const s of scripts) {
      assert.ok(s.startsWith(alt), `${f}: ${s} deveria estar sob ${alt}`);
      assert.ok(existsSync(s), `${f}: ${s} não existe`);
    }
  }
  assert.equal(existsSync(join(home, '.claude', 'settings.json')), false, 'nada vazou para ~/.claude');
  // --update e --uninstall usam os mesmos diretórios: nada fica no settings.
  assert.equal(run('bin/install.mjs', ['--update', '--claude-dir', join(alt, 'claude')], { home }).status, 0);
  assert.equal(run('bin/install.mjs', ['--uninstall', '--claude-dir', join(alt, 'claude')], { home }).status, 0);
  const left = readJson(join(alt, 'claude', 'settings.json'));
  assert.deepEqual(left.hooks || {}, {});
  assert.deepEqual(readJson(join(alt, 'codex', 'hooks.json')).hooks || {}, {});
});

test('settings.json inválido: FALHA clara, exit 1 e nada gravado; vazio, só espaço e BOM contam como {}', () => {
  const home = freshHome();
  const settings = join(home, '.claude', 'settings.json');
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(settings, '{ "model": "sonnet", // comentário\n}');
  for (const argv of [[], ['--dry-run']]) {
    const r = run('bin/install.mjs', argv, { home });
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /FALHA: .*settings\.json não é JSON válido \(position \d+\)\. Corrija e rode de novo\. Nada foi feito\./);
    assert.doesNotMatch(r.out, /Pronto/);
    assert.doesNotMatch(r.out, /sonnet/, 'o trecho do arquivo não vai pro log');
  }
  assert.deepEqual(readdirSync(join(home, '.claude')), ['settings.json'], 'nenhum arquivo foi gravado');
  assert.equal(readFileSync(settings, 'utf8'), '{ "model": "sonnet", // comentário\n}');
  // hooks.json do Codex também para a instalação (o agente está na lista).
  writeFileSync(settings, '');
  writeFileSync(join(home, '.codex', 'hooks.json'), '{oops');
  const codex = run('bin/install.mjs', [], { home });
  assert.equal(codex.status, 1, codex.out);
  assert.match(codex.out, /FALHA: .*hooks\.json não é JSON válido/);
  assert.equal(readFileSync(settings, 'utf8'), '', 'o settings vazio não foi tocado');
  writeFileSync(join(home, '.codex', 'hooks.json'), '{}');
  for (const empty of ['', '  \n', String.fromCharCode(0xfeff) + '{"model":"x"}']) {
    writeFileSync(settings, empty);
    const ok = run('bin/install.mjs', [], { home });
    assert.equal(ok.status, 0, `${JSON.stringify(empty)}: ${ok.out}`);
    assert.ok(readJson(settings).hooks.Stop);
  }
  assert.equal(readJson(settings).model, 'x', 'BOM: o conteúdo é preservado');
});

test('muri-saver.json corrompido: install, --update e --uninstall falham sem sobrescrever', () => {
  const home = freshHome();
  const cfg = join(home, '.claude', 'muri-saver.json');
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(cfg, '{bad');
  for (const argv of [[], ['--update'], ['--uninstall']]) {
    const r = run('bin/install.mjs', argv, { home });
    assert.equal(r.status, 1, `${argv.join(' ')}: ${r.out}`);
    assert.ok(r.out.includes(`FALHA: ${cfg} existe mas não é um JSON válido`), r.out);
    assert.equal(readFileSync(cfg, 'utf8'), '{bad');
  }
  assert.deepEqual(readdirSync(join(home, '.claude')), ['muri-saver.json'], 'nada foi gravado');
  // BOM (Notepad/PowerShell 5) não é corrupção
  const home2 = freshHome();
  assert.equal(run('bin/install.mjs', [], { home: home2 }).status, 0);
  const cfg2 = join(home2, '.claude', 'muri-saver.json');
  writeFileSync(cfg2, '\uFEFF' + readFileSync(cfg2, 'utf8'));
  const up = run('bin/install.mjs', ['--update'], { home: home2 });
  assert.equal(up.status, 0, up.out);
});

test('--with-guard é opt-in: sem a flag nada muda; com ela instala e registra, o --update mantém sem duplicar, --no-guard e --uninstall tiram', () => {
  const home = freshHome();
  const settingsPath = join(home, '.claude', 'settings.json');
  const hook = join(home, '.claude', 'hooks', 'guarda-destrutivo.py');
  const guardEntries = () => (readJson(settingsPath).hooks.PreToolUse || []).filter((e) => JSON.stringify(e).includes('guarda-destrutivo.py'));
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(settingsPath, JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Write', hooks: [{ type: 'command', command: 'meu-hook' }] }] } }));

  assert.equal(run('bin/install.mjs', [], { home }).status, 0);
  assert.equal(existsSync(hook), false);
  assert.equal(guardEntries().length, 0);
  assert.equal(readJson(join(home, '.claude', 'muri-saver.json')).guard, undefined);
  // 1ª instalação com settings.json sem a chave hooks (Claude Code novo): --with-guard instala
  const fresh = freshHome();
  mkdirSync(join(fresh, '.claude'), { recursive: true });
  writeFileSync(join(fresh, '.claude', 'settings.json'), JSON.stringify({ model: 'opus' }));
  const first = run('bin/install.mjs', ['--yes', '--with-guard'], { home: fresh });
  assert.equal(first.status, 0, first.out);
  assert.ok(existsSync(join(fresh, '.claude', 'hooks', 'guarda-destrutivo.py')), first.out);

  const on = run('bin/install.mjs', ['--update', '--with-guard'], { home });
  assert.equal(on.status, 0, on.out);
  assert.ok(existsSync(hook));
  assert.equal(guardEntries().length, 1);
  assert.equal(guardEntries()[0].matcher, 'Bash');
  assert.ok(guardEntries()[0].hooks[0].args[0].endsWith('guarda-destrutivo.py'));
  assert.equal(readJson(settingsPath).hooks.PreToolUse.length, 2, 'o hook seu continua');
  assert.equal(readJson(join(home, '.claude', 'muri-saver.json')).guard, true);
  assert.equal(readJson(join(home, '.codex', 'hooks.json')).hooks.PreToolUse, undefined, 'só Claude');
  assert.equal(readJson(join(home, '.gemini', 'config', 'hooks.json'))['guarda-destrutivo'], undefined, 'só Claude');

  assert.equal(run('bin/install.mjs', ['--update'], { home }).status, 0);
  assert.equal(guardEntries().length, 1, '--update lembra a escolha e não duplica');
  assert.ok(existsSync(hook));

  assert.equal(run('bin/install.mjs', ['--update', '--no-guard'], { home }).status, 0);
  assert.equal(guardEntries().length, 0);
  assert.equal(existsSync(hook), false, 'a cópia instalada sai (vai pro backup)');
  assert.equal(readJson(settingsPath).hooks.PreToolUse.length, 1);
  assert.equal(readJson(join(home, '.claude', 'muri-saver.json')).guard, undefined);

  run('bin/install.mjs', ['--update', '--with-guard'], { home });
  assert.equal(run('bin/install.mjs', ['--uninstall'], { home }).status, 0);
  assert.deepEqual(readJson(settingsPath).hooks, { PreToolUse: [{ matcher: 'Write', hooks: [{ type: 'command', command: 'meu-hook' }] }] });
});

test('--update não remove um guarda-destrutivo que você mesmo registrou (sem --with-guard salvo)', () => {
  const home = freshHome();
  const settingsPath = join(home, '.claude', 'settings.json');
  run('bin/install.mjs', [], { home });
  const mine = { matcher: 'Bash', hooks: [{ type: 'command', command: 'python3', args: [join(home, 'meus-hooks', 'guarda-destrutivo.py')] }] };
  const s = readJson(settingsPath);
  s.hooks.PreToolUse = [mine];
  writeFileSync(settingsPath, JSON.stringify(s));
  const own = JSON.stringify(readJson(settingsPath).hooks.PreToolUse);
  assert.equal(run('bin/install.mjs', ['--update'], { home }).status, 0);
  assert.equal(JSON.stringify(readJson(settingsPath).hooks.PreToolUse), own);
});

test('--with-guard por cima de um guarda que você já tinha no mesmo caminho: mantém o seu e o --uninstall não o remove', () => {
  const home = freshHome();
  const settingsPath = join(home, '.claude', 'settings.json');
  const hook = join(home, '.claude', 'hooks', 'guarda-destrutivo.py');
  run('bin/install.mjs', [], { home });
  mkdirSync(join(home, '.claude', 'hooks'), { recursive: true });
  writeFileSync(hook, '# meu guarda\n');
  const mine = { matcher: 'Bash', hooks: [{ type: 'command', command: `python3 ${hook}` }] };
  const s = readJson(settingsPath);
  s.hooks.PreToolUse = [mine];
  writeFileSync(settingsPath, JSON.stringify(s));
  const r = run('bin/install.mjs', ['--update', '--with-guard'], { home });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /já tem um guarda-destrutivo/);
  assert.equal(readFileSync(hook, 'utf8'), '# meu guarda\n');
  assert.deepEqual(readJson(settingsPath).hooks.PreToolUse, [mine]);
  assert.equal(readJson(join(home, '.claude', 'muri-saver.json')).guard, undefined);
  assert.equal(run('bin/install.mjs', ['--uninstall'], { home }).status, 0);
  assert.deepEqual(readJson(settingsPath).hooks?.PreToolUse, [mine]);
});

test('--plan aceita aliases (20x = ultra), --gemini-plan só grava, e nada imprime e-mail ou organização da conta', () => {
  const home = freshHome();
  const fake = join(home, 'fake-claude.mjs');
  writeFileSync(fake, `console.log(JSON.stringify({ authMethod: 'claude.ai', email: 'dona@exemplo.com', orgName: 'Empresa Secreta', planTier: 'max_5x' }));`);
  writeFileSync(join(home, '.claude.json'), JSON.stringify({ oauthAccount: { emailAddress: 'dona@exemplo.com', organizationName: 'Empresa Secreta' } }));
  const env = { MURI_SAVER_CLAUDE_BIN: fake };
  let r = run('bin/install.mjs', ['--plan', '20X', '--gemini-plan', 'AI Pro'], { home, env });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /Plano: ultra \(--plan\)/);
  assert.match(r.out, /Gemini\/Antigravity: plano AI Pro \(informado/);
  let cfg = readJson(join(home, '.claude', 'muri-saver.json'));
  assert.equal(cfg.plan, 'ultra');
  assert.equal(cfg.geminiPlan, 'AI Pro');
  assert.equal(run('bin/install.mjs', ['--update', '--plan', 'max_5x'], { home, env }).status, 0);
  assert.equal(readJson(join(home, '.claude', 'muri-saver.json')).plan, 'max');
  assert.equal(readJson(join(home, '.claude', 'muri-saver.json')).geminiPlan, 'AI Pro', '--update mantém');
  r = run('bin/install.mjs', ['--plan', 'free'], { home: freshHome() });
  assert.equal(r.status, 1);
  // Detecção automática (sem --plan) e doctor: só o plano, nunca a conta.
  const auto = freshHome();
  writeFileSync(join(auto, '.claude.json'), JSON.stringify({ oauthAccount: { emailAddress: 'dona@exemplo.com' } }));
  const out = run('bin/install.mjs', [], { home: auto, env }).out + run('bin/doctor.mjs', [], { home: auto, env }).out;
  assert.match(out, /Plano: max \(detectado por claude auth status\)/);
  assert.doesNotMatch(out, /dona@exemplo|Empresa Secreta/);
});

test('governança sua é listada no resumo, o --update mostra versão e CHANGELOG, e o original substituído é lembrado até o --uninstall', () => {
  const home = freshHome();
  writeFileSync(join(home, '.codex', 'AGENTS.md'), '# meu\n');
  mkdirSync(join(home, '.claude', 'scripts'), { recursive: true });
  writeFileSync(join(home, '.claude', 'scripts', 'statusline.py'), '# versão minha\n');
  const r = run('bin/install.mjs', [], { home });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /1 arquivo\(s\) de governança seus não foram alterados: compare com .*AGENTS\.md\.template/);
  const entry = () => readJson(join(home, '.claude', 'muri-saver.json')).manifest.find((e) => e.path.endsWith('statusline.py'));
  const backup = entry().replaced;
  assert.match(backup, /muri-saver-backups/);
  assert.equal(readFileSync(backup, 'utf8'), '# versão minha\n');

  const up = run('bin/install.mjs', ['--update'], { home });
  assert.match(up.out, /atualizando 3\.\d+\.\d+ -> 3\.\d+\.\d+ \(o que mudou: CHANGELOG\.md\)/);
  assert.equal(entry().replaced, backup, 'o --update não perde onde ficou o original');
  const un = run('bin/install.mjs', ['--uninstall'], { home });
  assert.ok(un.out.includes(`seu original de ${join(home, '.claude', 'scripts', 'statusline.py')} ficou em ${backup}`), un.out);
});
