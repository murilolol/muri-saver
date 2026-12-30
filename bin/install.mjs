#!/usr/bin/env node
// Instalador do muri-saver: copia skill, hooks e scripts pro lugar certo e
// faz merge (nunca sobrescrita destrutiva) dos hooks nos arquivos de config de
// cada agente. 100% não-interativo, pra rodar tanto por humano quanto por uma
// IA instalando pra outra pessoa.
//
// Grava <claude-dir>/muri-saver.json com alias, vault, fuso, agentes e um
// manifesto (caminho + sha256 de cada arquivo instalado). É isso que permite
// `--update` (reaproveita tudo sem repetir flags) e `--uninstall` (remove só o
// que foi instalado e não foi editado por você, movendo pra uma pasta de
// backup em vez de apagar).
//
// Também registra, se pedido (--with-jobs/--jobs), os jobs de fundo no
// agendador nativo do SO (launchd, systemd --user/crontab, Agendador de
// Tarefas) via scripts/muri-jobs.mjs.
//
// Não instala o binário ai-memory nem o app Obsidian (ver
// docs/ai-memory-obsidian-setup.md).

import {
  existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, readdirSync, chmodSync, statSync,
  renameSync, unlinkSync, rmdirSync,
} from 'node:fs';
import { join, dirname, relative, isAbsolute } from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import {
  DEFAULT_ALIAS, configPath, readConfig, writeConfig, systemTimezone, isValidTimezone,
  sha256File, sha256Text, readPackageVersion,
} from '../lib/config.mjs';
import { sanitizeAlias, renderWithAlias } from '../lib/alias.mjs';
import {
  mergeHooks, removeHooks, mergeAntigravityHooks, removeAntigravityHooks, resolveHomePlaceholder, jsonEqual,
  guardAiMemoryHooks, unguardAiMemoryHooks,
} from '../lib/hooks-merge.mjs';
import { JOBS, PLATFORM, installJob, removeJob, legacyLaunchAgents } from '../scripts/muri-jobs.mjs';
import { bin } from '../hooks/muri-common.mjs';
import { parseEntry } from '../hooks/muri-llm.mjs';
import { findPython } from '../lib/exec.mjs';
import { shouldPrompt, onboard, makeAsk } from '../lib/onboarding.mjs';
import { PLAN_PROFILES, detectPlan, profileOf, parsePlanArg, geminiPlanFromConfig } from '../lib/plan.mjs';

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const VERSION = readPackageVersion(REPO_ROOT);
const HOME = os.homedir();

const HELP = `
Uso: node bin/install.mjs [opções]      (ou: node bin/cli.mjs install [opções])

Instalação
  --alias <nome>            Renomeia a skill e os gatilhos (padrão: muri-saver). Sinônimo: --skill-name
  --author-name <nome>      Cosmético, aparece no log e no muri-saver.json
  --vault <caminho>         Obsidian Vault usado pelos hooks e pelo ingestor (também cria as pastas)
  --timezone <IANA>         Fuso dos nomes de arquivo/diários (padrão: o do sistema; ex: America/Sao_Paulo)
  --with-antigravity        Configura Antigravity mesmo sem ~/.gemini detectado
  --with-codex              Configura Codex mesmo sem ~/.codex detectado
  --with-all                Os dois acima
  --no-codex, --no-antigravity
                            Não configura esse agente mesmo detectado; fica em "declined" no muri-saver.json e o --update respeita
                            (--with-codex/--with-antigravity desfazem). Hooks já instalados ficam: use --uninstall
  --with-companion-skills   Instala find-skills/tdd/prototype/grill-with-docs/grilling/domain-modeling via npx skills
  --skip-claude-md          Não cria o CLAUDE.md
  --with-guard              Opt-in: instala o guarda-destrutivo (PreToolUse de Bash) só no Claude; o --update mantém
  --no-guard                Desliga o guarda-destrutivo (tira o hook e a cópia instalada)
  --language <tag>          Idioma das narrativas do vault (padrão: pt-BR; ex: en, es)

Plano do Claude (ver README, seção "Plano do Claude e contexto")
  --plan <perfil>           ${Object.keys(PLAN_PROFILES.perfis).join(', ')}; também 5x/20x (= max/ultra) (padrão: o salvo, ou o detectado; sem detecção, auto)
  --gemini-plan <nome>      Plano do Gemini/Antigravity (texto livre; só grava no muri-saver.json e o doctor exibe)
  --apply-compact           Grava o autoCompactWindow do perfil no settings.json, só se você não tiver um

Modelos (cadeia de LLMs; ver docs/llm-chain.md)
  --narrative-chain <lista> Modelos da narrativa do vault, ex: "agy:gemini-4-hydrogen-low,gemini-api:gemini-2.5-flash"
                            ("off" desliga: o vault fica só com o dump local)
  --ai-memory-chain <lista> Modelos que o shim oferece ao ai-memory
  --llm-key-file <caminho>  Arquivo KEY=valor de onde ler GEMINI_API_KEY etc. (a chave nunca é copiada)

Jobs de fundo (ver docs/background-jobs.md)
  --with-jobs               Registra os jobs recomendados no agendador do SO
  --jobs <lista|all>        Escolhe os jobs: ${Object.keys(JOBS).join(', ')}
  --no-jobs                 Remove todos os jobs registrados

Primeira instalação
  Num terminal (TTY), sem muri-saver.json prévio, o instalador pergunta só o que não veio por flag: plano do Claude (se a detecção
  falhar), agentes detectados, se a narrativa do vault pode usar LLM externo e se instala as skills companheiras. Enter = opção 1.
  --yes                     Não pergunta nada, usa os padrões (também: MURI_SAVER_NO_PROMPT=1). Sem TTY nunca pergunta

Ciclo de vida
  --update                  Reinstala usando o muri-saver.json salvo (flags passadas sobrescrevem)
  --uninstall               Remove o que foi instalado (arquivos editados por você são mantidos)
  --dry-run                 Só mostra o que faria

Diretórios (raramente necessário)
  --claude-dir, --skills-dir, --codex-dir, --gemini-dir <caminho>
`;

function parseArgs(argv) {
  const args = {};
  const takes = {
    '--claude-dir': 'claudeDir', '--skills-dir': 'skillsDir', '--codex-dir': 'codexDir', '--gemini-dir': 'geminiDir',
    '--vault': 'vault', '--alias': 'alias', '--skill-name': 'alias', '--author-name': 'authorName', '--timezone': 'timezone',
    '--jobs': 'jobs', '--language': 'language', '--narrative-chain': 'narrativeChain', '--ai-memory-chain': 'aiMemoryChain',
    '--llm-key-file': 'llmKeyFile', '--plan': 'plan', '--gemini-plan': 'geminiPlan',
  };
  const flags = {
    '--dry-run': 'dryRun', '--skip-claude-md': 'skipClaudeMd', '--with-codex': 'withCodex', '--with-antigravity': 'withAntigravity',
    '--with-companion-skills': 'withCompanionSkills', '--update': 'update', '--uninstall': 'uninstall', '--help': 'help', '-h': 'help',
    '--with-jobs': 'withJobs', '--no-jobs': 'noJobs', '--apply-compact': 'applyCompact', '--with-guard': 'withGuard', '--no-guard': 'noGuard',
    '--no-codex': 'noCodex', '--no-antigravity': 'noAntigravity', '--yes': 'yes',
  };
  const unknown = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (takes[a]) {
      // Sem isso, `--vault --dry-run` gravava o vault "--dry-run" e instalava de verdade.
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('-')) {
        throw new Error(`${a} precisa de um valor${value === undefined ? '' : `, mas veio a flag ${value}`}`);
      }
      args[takes[a]] = value;
      i++;
    } else if (flags[a]) args[flags[a]] = true;
    else if (a === '--with-all') { args.withCodex = true; args.withAntigravity = true; }
    else unknown.push(a);
  }
  return { args, unknown };
}

function log(msg) {
  console.log(`[muri-saver] ${msg}`);
}

// Vazio/só espaço vale {} e o BOM (PowerShell 5 grava) é ignorado. `reason` só traz a posição do erro:
// a mensagem do JSON.parse cita um trecho do arquivo, que pode ter token.
function readJson(path) {
  if (!existsSync(path)) return { exists: false, data: null };
  const text = readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
  if (!text.trim()) return { exists: true, data: {} };
  try {
    return { exists: true, data: JSON.parse(text) };
  } catch (e) {
    return { exists: true, data: null, invalid: true, reason: (/position \d+/.exec(e.message) || ['posição desconhecida'])[0] };
  }
}

// Para antes de gravar qualquer coisa: um settings.json quebrado não pode terminar em "Pronto".
function invalidJson(paths) {
  const bad = paths.map((p) => ({ p, ...readJson(p) })).filter((r) => r.invalid);
  for (const r of bad) log(`FALHA: ${r.p} não é JSON válido (${r.reason}). Corrija e rode de novo. Nada foi feito.`);
  return bad.length > 0;
}

// Config do muri-saver que existe mas não lê: parar, senão o install reescreve e perde o manifesto e as chaves à mão.
function corruptConfig(cfgPath) {
  if (!existsSync(cfgPath) || readConfig(cfgPath)) return false;
  log(`FALHA: ${cfgPath} existe mas não é um JSON válido. Corrija o arquivo (ou apague-o para reinstalar do zero). Nada foi feito.`);
  return true;
}

function platformLabel(p) {
  return { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }[p] || p;
}

function stampNow() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

// ------------------------------------------------------------------ context

function createContext({ dryRun, claudeDir, prevManifest = [] }) {
  const stamp = stampNow();
  return {
    dryRun,
    stamp,
    manifest: [],
    prev: new Map(prevManifest.map((e) => [e.path, e])),
    backupRoot: join(claudeDir, 'muri-saver-backups', stamp),
    counts: { written: 0, unchanged: 0, backups: 0, moved: 0, kept: 0 },
    govKept: [], // templates de governança que não aplicamos porque o arquivo é seu
  };
}

function ensureDir(ctx, dir) {
  if (existsSync(dir)) return;
  if (!ctx.dryRun) mkdirSync(dir, { recursive: true });
}

function backupDestFor(ctx, file) {
  const rel = relative(HOME, file);
  const safe = !rel || rel.startsWith('..') || isAbsolute(rel) ? file.replace(/^[A-Za-z]:/, (m) => m[0]).replace(/^[\\/]+/, '') : rel;
  return join(ctx.backupRoot, safe);
}

// Every backup of one run lands in the same muri-saver-backups/<stamp>/
// folder, mirroring paths relative to home, so restoring is one copy back.
function backupCopy(ctx, path) {
  if (!existsSync(path)) return null;
  const dest = backupDestFor(ctx, path);
  log(`backup ${path} -> ${dest}`);
  if (!ctx.dryRun) {
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(path, dest);
  }
  ctx.counts.backups++;
  return dest;
}

function moveToBackup(ctx, file) {
  const dest = backupDestFor(ctx, file);
  if (ctx.dryRun) return dest;
  mkdirSync(dirname(dest), { recursive: true });
  try {
    renameSync(file, dest);
  } catch {
    copyFileSync(file, dest);
    unlinkSync(file);
  }
  try {
    const parent = dirname(file);
    rmdirSync(parent);
    if (parent === join(dirname(parent), 'references')) rmdirSync(dirname(parent));
  } catch {
    // parent not empty — fine
  }
  return dest;
}

function record(ctx, path, content, kind, extra = {}) {
  ctx.manifest.push({ path, sha256: sha256Text(content), kind, ...extra });
}

function writeManaged(ctx, dest, content, kind, extra = {}) {
  const current = existsSync(dest) ? readFileSync(dest, 'utf8') : null;
  const prev = ctx.prev.get(dest);
  // `replaced`: onde ficou o original seu que esta instalação substituiu (o --uninstall avisa).
  let replaced = prev?.replaced;
  if (current === content) {
    record(ctx, dest, content, kind, { ...extra, ...(replaced && { replaced }) });
    ctx.counts.unchanged++;
    return false;
  }
  // Overwriting something the installer didn't write last time (a file that
  // predates muri-saver, or one you edited since) gets a backup first.
  if (current !== null && (!prev || sha256Text(current) !== prev.sha256)) replaced = backupCopy(ctx, dest);
  record(ctx, dest, content, kind, { ...extra, ...(replaced && { replaced }) });
  log(`${current === null ? 'criar' : 'atualizar'} ${dest}`);
  if (!ctx.dryRun) {
    ensureDir(ctx, dirname(dest));
    writeFileSync(dest, content, 'utf8');
  }
  ctx.counts.written++;
  return true;
}

function copyManaged(ctx, src, dest, kind, transform) {
  const raw = readFileSync(src, 'utf8');
  return writeManaged(ctx, dest, transform ? transform(raw) : raw, kind);
}

// Only files the installer created and that nobody edited since then get
// refreshed; anything else is reported and left alone.
function writeGovernance(ctx, src, dest, alias) {
  const content = renderWithAlias(readFileSync(src, 'utf8'), alias);
  const prev = ctx.prev.get(dest);
  if (!existsSync(dest)) {
    log(`criar ${dest}`);
    if (!ctx.dryRun) {
      ensureDir(ctx, dirname(dest));
      writeFileSync(dest, content, 'utf8');
    }
    record(ctx, dest, content, 'governance', { created: true });
    ctx.counts.written++;
    return;
  }
  const currentHash = sha256File(dest);
  if (prev?.kind === 'governance' && prev.created && currentHash === prev.sha256) {
    if (currentHash === sha256Text(content)) {
      ctx.manifest.push(prev);
      ctx.counts.unchanged++;
      return;
    }
    backupCopy(ctx, dest);
    log(`atualizar ${dest} (criado pelo muri-saver e não editado desde então)`);
    if (!ctx.dryRun) writeFileSync(dest, content, 'utf8');
    record(ctx, dest, content, 'governance', { created: true });
    ctx.counts.written++;
    return;
  }
  if (prev) ctx.manifest.push(prev);
  const tpl = relative(process.cwd(), src) || src;
  ctx.govKept.push(tpl);
  log(`AVISO: ${dest} já existe e é seu (ou foi editado) — não sobrescrevi. Compare com: ${tpl}`);
}

// Chaves de topo que mudam e, dentro de `hooks`, os eventos (hooks.Stop...).
// `|| {}` e não default: `"hooks": null` no settings.json chega aqui como null.
const changedKeys = (a, b) => [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].filter((k) => !jsonEqual(a?.[k], b?.[k]));

function mergeJsonFile(ctx, path, label, compute) {
  const { exists, data, invalid } = readJson(path);
  if (invalid) {
    log(`AVISO: ${path} não é JSON válido — não mexi nele (${label}).`);
    return false;
  }
  const before = data || {};
  const after = compute(before);
  if (exists && jsonEqual(before, after)) {
    log(`${path} já está atualizado (${label}).`);
    return false;
  }
  backupCopy(ctx, path);
  const changed = changedKeys(before, after).flatMap((k) => (k === 'hooks' ? changedKeys(before.hooks, after.hooks).map((e) => `hooks.${e}`) : [k]));
  log(`gravar ${path} (${label}: ${changed.join(', ')})`);
  if (!ctx.dryRun) {
    ensureDir(ctx, dirname(path));
    writeFileSync(path, JSON.stringify(after, null, 2) + '\n', 'utf8');
  }
  return true;
}

let python;
// <HOME>/.claude e <HOME>/.codex viram os diretórios de verdade (--claude-dir/--codex-dir); o resto de <HOME> é a home.
function loadSnippet(relPath, { claudeDir, codexDir }) {
  // Hooks e status line chamam o Python que existe aqui (no Windows, em geral `python` ou `py`).
  python ??= findPython() || 'python3';
  const esc = (d) => JSON.stringify(d).slice(1, -1); // barra invertida do Windows dentro do JSON cru
  const raw = readFileSync(join(REPO_ROOT, relPath), 'utf8').replace(/("command":\s*")python3\b/g, `$1${python}`)
    .replaceAll('<HOME>/.claude', () => esc(claudeDir)).replaceAll('<HOME>/.codex', () => esc(codexDir));
  return resolveHomePlaceholder(JSON.parse(raw), HOME);
}

// ------------------------------------------------------------------ steps

function installSkills(ctx, skillsDir, alias, keepTheirGrillMe = false) {
  copyManaged(ctx, join(REPO_ROOT, 'skills', 'muri-saver', 'SKILL.md'), join(skillsDir, alias, 'SKILL.md'), 'skill',
    (c) => renderWithAlias(c, alias));
  const grillSrc = join(REPO_ROOT, 'skills', 'grill-me', 'SKILL.md');
  const grillDest = join(skillsDir, 'grill-me', 'SKILL.md');
  const prevGrill = ctx.prev.get(grillDest);
  // Há outras skills grill-me (de terceiros); a que não veio da última instalação, ou foi editada, fica.
  if (keepTheirGrillMe && existsSync(grillDest) && ![sha256File(grillSrc), prevGrill?.sha256].includes(sha256File(grillDest))) {
    log(`AVISO: ${grillDest} é outra skill grill-me (sua ou de terceiros) — não sobrescrevi.`);
    if (prevGrill) ctx.manifest.push(prevGrill);
  } else copyManaged(ctx, grillSrc, grillDest, 'skill');
  function installReferences(source, destination) {
    for (const entry of readdirSync(source, { withFileTypes: true })) {
      const src = join(source, entry.name);
      const dest = join(destination, entry.name);
      if (entry.isDirectory()) installReferences(src, dest);
      else if (entry.isFile()) copyManaged(ctx, src, dest, 'skill', (c) => renderWithAlias(c, alias));
    }
  }
  const refs = join(REPO_ROOT, 'skills', 'muri-saver', 'references');
  if (existsSync(refs)) installReferences(refs, join(skillsDir, alias, 'references'));
}

const GUARD_FILE = 'guarda-destrutivo.py';

function hasRegisteredGuard(claudeDir, codexDir) {
  try {
    const { hooks } = JSON.parse(readFileSync(join(claudeDir, 'settings.json'), 'utf8').replace(/^\uFEFF/, ''));
    if (!hooks) return false;
    return !jsonEqual(removeHooks(hooks, loadSnippet(join('claude-config', 'settings.snippet.json'), { claudeDir, codexDir })._opt_in_guard.hooks), hooks);
  } catch { return false; }
}

function installFlatDir(ctx, srcDir, destDir, kind, skip = []) {
  for (const f of readdirSync(srcDir)) {
    const full = join(srcDir, f);
    if (statSync(full).isDirectory() || skip.includes(f)) continue;
    const dest = join(destDir, f);
    const changed = copyManaged(ctx, full, dest, kind);
    if (changed && !ctx.dryRun && /\.(sh|py|mjs)$/.test(f)) {
      try {
        chmodSync(dest, 0o755);
      } catch {
        // best-effort (Windows)
      }
    }
  }
}

// compactWindow: autoCompactWindow do perfil, só com --apply-compact. Grava o global e só se não
// houver valor seu (env, modelSettings ou global); o que o muri-saver gravou antes pode ser trocado.
// withGuard: registra o PreToolUse do guarda-destrutivo (snippet.optInGuard); sem a flag só sai do settings se foi o muri-saver que pôs (prevCfg.guard).
function installClaudeSettings(ctx, dirs, prevCfg, compactWindow, withGuard) {
  const { claudeDir } = dirs;
  const snippet = loadSnippet(join('claude-config', 'settings.snippet.json'), dirs);
  const path = join(claudeDir, 'settings.json');
  let statusLineInstalled = Boolean(prevCfg?.statusLineInstalled);
  let autoCompactInstalled = prevCfg?.autoCompactInstalled ?? null;
  mergeJsonFile(ctx, path, 'hooks e statusLine do muri-saver', (existing) => {
    let hooks = mergeHooks(existing.hooks, snippet.hooks);
    if (withGuard) hooks = mergeHooks(hooks, snippet._opt_in_guard.hooks);
    else if (prevCfg?.guard) hooks = removeHooks(hooks, snippet._opt_in_guard.hooks);
    const result = { ...existing, hooks };
    if (!existing.statusLine) {
      result.statusLine = snippet.statusLine;
      statusLineInstalled = true;
    } else if (!jsonEqual(existing.statusLine, snippet.statusLine)) {
      log('settings.json já tem um statusLine seu — mantido. Veja claude-config/settings.snippet.json pra adotar o do muri-saver.');
      statusLineInstalled = false;
    }
    if (compactWindow) {
      const own = process.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW || existing.env?.CLAUDE_CODE_AUTO_COMPACT_WINDOW ? 'CLAUDE_CODE_AUTO_COMPACT_WINDOW'
        : Object.values(existing.modelSettings || {}).some((m) => m?.autoCompactWindow !== undefined) ? 'modelSettings'
          : existing.autoCompactWindow !== undefined && existing.autoCompactWindow !== autoCompactInstalled ? `autoCompactWindow ${existing.autoCompactWindow}` : null;
      if (own) log(`--apply-compact: você já tem um valor (${own}) — mantido.`);
      else {
        result.autoCompactWindow = compactWindow;
        autoCompactInstalled = compactWindow;
      }
    }
    return result;
  });
  return { hookTarget: { kind: 'claude-settings', path }, statusLineInstalled, autoCompactInstalled };
}

function installCodex(ctx, dirs, alias) {
  const { codexDir, claudeDir } = dirs;
  // O repassador do Codex fica em ~/.codex/hooks e precisa achar o hook do vault.
  const hooksDir = JSON.stringify(join(claudeDir, 'hooks')).slice(1, -1).replace(/'/g, "\\'");
  copyManaged(ctx, join(REPO_ROOT, 'hooks', 'codex', 'obsidian-codex-session.mjs'), join(codexDir, 'hooks', 'obsidian-codex-session.mjs'), 'hook',
    (c) => c.replace("'__MURI_SAVER_HOOKS_DIR__'", `'${hooksDir}'`));
  writeGovernance(ctx, join(REPO_ROOT, 'codex-config', 'AGENTS.md.template'), join(codexDir, 'AGENTS.md'), alias);
  const snippet = loadSnippet(join('codex-config', 'hooks.snippet.json'), dirs);
  const path = join(codexDir, 'hooks.json');
  mergeJsonFile(ctx, path, 'hooks do muri-saver pro Codex', (existing) => ({
    ...existing, hooks: mergeHooks(existing.hooks, snippet.hooks),
  }));
  return { kind: 'codex-hooks', path };
}

function installAntigravity(ctx, dirs, alias) {
  const { geminiDir, claudeDir } = dirs;
  const skillsDir = join(geminiDir, 'config', 'skills');
  installSkills(ctx, skillsDir, alias);
  writeGovernance(ctx, join(REPO_ROOT, 'antigravity-config', 'GEMINI.md.template'), join(geminiDir, 'GEMINI.md'), alias);
  const snippet = loadSnippet(join('antigravity-config', 'hooks.snippet.json'), dirs);
  const path = join(geminiDir, 'config', 'hooks.json');
  const guard = join(claudeDir, 'hooks', 'aim-guard.mjs');
  mergeJsonFile(ctx, path, 'hook Stop do muri-saver + aim-guard nos hooks do ai-memory (Antigravity)',
    (existing) => guardAiMemoryHooks(mergeAntigravityHooks(existing, snippet), guard));
  return { kind: 'gemini-hooks', path, guard };
}

const RECOMMENDED_JOBS = ['finalize-idle', 'reprocess-parked', 'quota-snapshot', 'economy-report'];
const AI_MEMORY_JOBS = ['finalize-idle', 'reprocess-parked', 'llm-shim'];

// O override MURI_SAVER_AI_MEMORY_BIN não confere se o arquivo existe; aqui confere.
function hasAiMemory() {
  const aim = bin('ai-memory');
  return !!aim && existsSync(aim.pre[0] || aim.cmd);
}

function desiredJobs(args, prevCfg, { vault, llm }) {
  if (args.noJobs) return [];
  if (args.jobs) {
    const list = args.jobs === 'all' ? Object.keys(JOBS) : String(args.jobs).split(',').map((j) => j.trim()).filter(Boolean);
    const unknown = list.filter((j) => !JOBS[j]);
    if (unknown.length) log(`AVISO: job(s) desconhecido(s) ignorado(s): ${unknown.join(', ')}`);
    return list.filter((j) => JOBS[j]);
  }
  if (args.withJobs) {
    const list = [...RECOMMENDED_JOBS, ...(vault ? ['vault-backfill'] : []), ...(llm?.shim ? ['llm-shim'] : [])];
    if (hasAiMemory()) return list;
    log(`ai-memory não encontrado: jobs ${AI_MEMORY_JOBS.filter((j) => list.includes(j)).join(', ')} ficam de fora (rode --update --with-jobs depois de instalar o binário).`);
    return list.filter((j) => !AI_MEMORY_JOBS.includes(j));
  }
  return Array.isArray(prevCfg?.jobs) ? prevCfg.jobs.filter((j) => JOBS[j]) : [];
}

// Registra os jobs pedidos e remove do agendador os que saíram da lista.
function syncJobs(ctx, wanted, previous, claudeDir) {
  const installed = [];
  for (const job of previous.filter((j) => !wanted.includes(j))) {
    log(`remover job ${job}`);
    if (!ctx.dryRun) removeJob(job);
  }
  for (const job of wanted) {
    log(`registrar job ${job} (${JOBS[job].desc})`);
    if (ctx.dryRun) { installed.push(job); continue; }
    const err = installJob(job, { scriptsDir: join(claudeDir, 'scripts'), hooksDir: join(claudeDir, 'hooks') });
    if (err) log(`AVISO: job ${job} não foi registrado: ${err}`);
    else installed.push(job);
  }
  const legacy = PLATFORM === 'darwin' ? legacyLaunchAgents().filter((l) => wanted.includes(l.job)) : [];
  if (legacy.length) {
    log('AVISO: LaunchAgents antigos (com.muri.*) fazem o mesmo que jobs desta instalação e dobram o trabalho. O instalador não mexe neles; para desligar, rode:');
    for (const l of legacy) log(`  launchctl bootout gui/$(id -u)/${l.label} && mv "${l.plist}" "${l.plist}.disabled"   # = ${l.job}`);
  }
  return installed;
}

function chainFromFlag(value, label) {
  if (value === undefined) return undefined;
  if (/^(off|none)$/i.test(value)) return [];
  const list = String(value).split(',').map((s) => s.trim()).filter(Boolean);
  const bad = list.filter((e) => !parseEntry(e));
  if (bad.length) log(`AVISO: entrada(s) inválida(s) em ${label} ignorada(s): ${bad.join(', ')} (formato tipo:modelo)`);
  return list.filter((e) => parseEntry(e));
}

const COMPANION_SKILLS = [
  'vercel-labs/skills@find-skills',
  'mattpocock/skills@tdd',
  'mattpocock/skills@prototype',
  'mattpocock/skills@grill-with-docs',
  'mattpocock/skills@grilling',
  'mattpocock/skills@domain-modeling',
];

// CLI fixado: um `npx skills` sem versão roda o que estiver publicado no dia.
const SKILLS_CLI = 'skills@1.7.4';

function installCompanionSkills(dryRun) {
  log(`Skills companheiras de terceiros via \`npx ${SKILLS_CLI} add\` (créditos e licenças em docs/skills-companion.md):`);
  for (const pkg of COMPANION_SKILLS) {
    log(`  npx ${SKILLS_CLI} add ${pkg}   (https://github.com/${pkg.split('@')[0]})`);
    if (dryRun) continue;
    try {
      execSync(`npx -y ${SKILLS_CLI} add ${pkg} -g -y`, { stdio: 'inherit' });
    } catch {
      log(`  AVISO: falhou instalar ${pkg} — rode manualmente depois, ou "npx ${SKILLS_CLI} find <nome> --owner <owner>".`);
    }
  }
}

function scaffoldVault(ctx, vault) {
  for (const d of ['dailies', join('claude', 'sessions'), join('antigravity', 'sessions'), join('codex', 'sessions'), join('codex', 'dailies'), 'overview', 'projects']) {
    ensureDir(ctx, join(vault, d));
  }
  log(`vault pronto em ${vault} (dailies/, claude|antigravity|codex/sessions/, overview/, projects/)`);
}

// Files from a previous install that this run no longer writes (e.g. the old
// skill folder after switching --alias) are moved to the backup folder, but
// only if untouched since the installer wrote them.
function cleanupStale(ctx) {
  const current = new Set(ctx.manifest.map((e) => e.path));
  for (const [path, entry] of ctx.prev) {
    if (current.has(path) || entry.kind === 'governance' || !existsSync(path)) continue;
    if (sha256File(path) !== entry.sha256) {
      log(`AVISO: ${path} não é mais instalado mas foi editado por você — mantido.`);
      ctx.counts.kept++;
      continue;
    }
    const dest = moveToBackup(ctx, path);
    log(`arquivo antigo não mais usado movido pra ${dest}`);
    ctx.counts.moved++;
  }
}

// ------------------------------------------------------------------ uninstall

function uninstall(args, claudeDir) {
  const cfgPath = configPath({ claudeDir });
  if (corruptConfig(cfgPath)) {
    process.exitCode = 1;
    return;
  }
  const cfg = readConfig(cfgPath);
  if (!cfg) {
    log(`Nenhuma instalação registrada em ${cfgPath} — nada a remover.`);
    log('Instalou antes da v2? Rode `node bin/install.mjs` uma vez (registra o que já está instalado) e depois --uninstall.');
    return;
  }
  // Settings ilegível: parar antes de mover hooks e config, senão sobram hooks apontando pra scripts que já não existem.
  if (invalidJson((cfg.hookTargets || []).map((t) => t.path))) {
    process.exitCode = 1;
    return;
  }
  const ctx = createContext({ dryRun: args.dryRun, claudeDir });
  if (ctx.dryRun) log('MODO --dry-run: nada será removido.');

  for (const entry of cfg.manifest || []) {
    if (!existsSync(entry.path)) continue;
    if (sha256File(entry.path) !== entry.sha256) {
      log(`mantido (editado por você): ${entry.path}`);
      ctx.counts.kept++;
      continue;
    }
    log(`remover ${entry.path}`);
    moveToBackup(ctx, entry.path);
    ctx.counts.moved++;
    if (entry.replaced) log(existsSync(entry.replaced) ? `  seu original de ${entry.path} ficou em ${entry.replaced}` : `  AVISO: o backup do seu original de ${entry.path} (${entry.replaced}) não existe mais.`);
  }

  const dirs = { claudeDir, codexDir: args.codexDir || cfg.paths?.codexDir || join(HOME, '.codex') };
  const snippets = {
    'claude-settings': loadSnippet(join('claude-config', 'settings.snippet.json'), dirs),
    'codex-hooks': loadSnippet(join('codex-config', 'hooks.snippet.json'), dirs),
    'gemini-hooks': loadSnippet(join('antigravity-config', 'hooks.snippet.json'), dirs),
  };
  let hookFiles = 0;
  for (const job of Object.keys(JOBS)) {
    if (!(cfg.jobs || []).includes(job)) continue;
    log(`remover job ${job}`);
    if (!ctx.dryRun) removeJob(job);
  }

  for (const target of cfg.hookTargets || []) {
    const { data, invalid, reason } = readJson(target.path);
    if (invalid) log(`AVISO: não consegui limpar os hooks de ${target.path} (JSON inválido, ${reason}) — remova à mão as entradas do muri-saver.`);
    if (!data || invalid) continue;
    const snippet = snippets[target.kind];
    let after;
    if (target.kind === 'gemini-hooks') {
      after = removeAntigravityHooks(target.guard ? unguardAiMemoryHooks(data, target.guard) : data, snippet);
    } else {
      after = { ...data, hooks: removeHooks(data.hooks, snippet.hooks) };
      if (target.kind === 'claude-settings' && cfg.guard) after.hooks = removeHooks(after.hooks, snippet._opt_in_guard.hooks);
      if (Object.keys(after.hooks).length === 0) delete after.hooks;
      if (target.kind === 'claude-settings' && cfg.statusLineInstalled && jsonEqual(data.statusLine, snippet.statusLine)) delete after.statusLine;
      if (target.kind === 'claude-settings' && cfg.autoCompactInstalled && data.autoCompactWindow === cfg.autoCompactInstalled) delete after.autoCompactWindow;
    }
    if (jsonEqual(data, after)) continue;
    log(`remover hooks do muri-saver de ${target.path}`);
    if (!ctx.dryRun) {
      const dest = backupDestFor(ctx, target.path);
      mkdirSync(dirname(dest), { recursive: true });
      copyFileSync(target.path, dest);
      writeFileSync(target.path, JSON.stringify(after, null, 2) + '\n', 'utf8');
    }
    hookFiles++;
  }

  log(`remover ${cfgPath}`);
  moveToBackup(ctx, cfgPath);

  log(`Pronto: ${ctx.counts.moved} arquivo(s) removido(s), ${ctx.counts.kept} mantido(s) por terem sido editados, hooks removidos de ${hookFiles} arquivo(s) de config.`);
  if (!ctx.dryRun) log(`Tudo que saiu está em ${ctx.backupRoot} — pra desfazer, copie de volta.`);
  log('Não removido de propósito: vault do Obsidian, dados do ai-memory e skills companheiras de terceiros.');
}

// ------------------------------------------------------------------ main

async function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (e) {
    log(`FALHA: ${e.message}. Nada foi feito (veja --help).`);
    process.exitCode = 1;
    return;
  }
  const { args, unknown } = parsed;
  if (args.help) return console.log(HELP);
  if (unknown.length) {
    const msg = `flag(s) desconhecida(s): ${unknown.join(', ')}`;
    if (!args.dryRun) {
      log(`FALHA: ${msg}. Nada foi feito (veja --help).`);
      process.exitCode = 1;
      return;
    }
    log(`AVISO: ${msg}, ignorada(s) no --dry-run. Sem o --dry-run, a instalação para aqui.`);
  }

  const claudeDir = args.claudeDir || join(HOME, '.claude');
  log(`muri-saver ${VERSION} — SO: ${platformLabel(process.platform)} (${process.platform}/${process.arch}) — home: ${HOME}`);
  if (args.uninstall) return uninstall(args, claudeDir);

  const cfgPath = configPath({ claudeDir });
  if (corruptConfig(cfgPath)) {
    process.exitCode = 1;
    return;
  }
  const prevCfg = readConfig(cfgPath);
  if (args.update && !prevCfg) {
    log(`FALHA: --update precisa de uma instalação anterior registrada em ${cfgPath}. Rode sem --update.`);
    process.exitCode = 1;
    return;
  }
  const planArg = args.plan === undefined ? null : parsePlanArg(args.plan);
  if (args.plan !== undefined && !planArg) {
    log(`FALHA: --plan "${args.plan}" não é um perfil válido (${Object.keys(PLAN_PROFILES.perfis).join(', ')}, 5x, 20x). Nada foi feito.`);
    process.exitCode = 1;
    return;
  }
  if (args.timezone && !isValidTimezone(args.timezone)) {
    log(`FALHA: --timezone "${args.timezone}" não é um fuso IANA válido (ex: America/Sao_Paulo, Europe/Lisbon, UTC).`);
    process.exitCode = 1;
    return;
  }

  const paths = {
    claudeDir,
    skillsDir: args.skillsDir || prevCfg?.paths?.skillsDir || join(HOME, '.agents', 'skills'),
    codexDir: args.codexDir || prevCfg?.paths?.codexDir || join(HOME, '.codex'),
    geminiDir: args.geminiDir || prevCfg?.paths?.geminiDir || join(HOME, '.gemini'),
  };
  const alias = sanitizeAlias(args.alias || prevCfg?.alias);
  const authorName = args.authorName ? String(args.authorName).trim() : (prevCfg?.authorName || null);
  const vault = args.vault || prevCfg?.vault || null;
  const timezone = args.timezone || prevCfg?.timezone || systemTimezone();
  const language = args.language || prevCfg?.language || 'pt-BR';
  const llm = { ...(prevCfg?.llm || {}) };
  const narrativeChain = chainFromFlag(args.narrativeChain, '--narrative-chain');
  const aiMemoryChain = chainFromFlag(args.aiMemoryChain, '--ai-memory-chain');
  if (narrativeChain !== undefined) llm.narrative = narrativeChain;
  if (aiMemoryChain !== undefined) llm.aiMemory = aiMemoryChain;
  if (args.llmKeyFile) llm.apiKeyFile = args.llmKeyFile;
  const prevAgents = new Set(prevCfg?.agents || []);
  // --with-guard por cima de um guarda seu (registrado antes e que o muri-saver não instalou): mantém o seu.
  const ownGuard = Boolean(args.withGuard) && !args.noGuard && !prevCfg?.guard && hasRegisteredGuard(claudeDir, paths.codexDir);
  if (ownGuard) log('--with-guard: você já tem um guarda-destrutivo registrado no settings.json — mantido (nada trocado, nada salvo como do muri-saver).');
  const wantGuard = args.noGuard || ownGuard ? false : Boolean(args.withGuard || prevCfg?.guard);
  const detected = planArg || prevCfg?.plan ? null : detectPlan();

  // 1ª instalação num terminal: pergunta só o que não veio por flag. Ctrl+C/EOF aborta antes de escrever.
  let wiz = {};
  if (shouldPrompt({ args, prevCfg })) {
    log('Primeira instalação: algumas perguntas (Enter = opção 1; --yes pula tudo e usa os padrões).');
    const ask = makeAsk();
    try {
      wiz = await onboard(ask, {
        plan: detected?.plan === 'auto' && !detected.source,
        codex: existsSync(paths.codexDir) && !args.withCodex && !args.noCodex,
        antigravity: existsSync(paths.geminiDir) && !args.withAntigravity && !args.noAntigravity,
        narrative: narrativeChain === undefined && process.env.MURI_SAVER_NARRATIVE_CHAIN === undefined,
        companion: !args.withCompanionSkills,
      });
    } catch {
      log('Cancelado. Nada foi escrito.');
      process.exitCode = 1;
      return;
    } finally {
      ask.close();
    }
  }
  if (wiz.narrativeLocalOnly) llm.narrative = []; // mesmo efeito de --narrative-chain off

  // declined: agente recusado (--no-X ou assistente) não volta por existsSync no --update; --with-X desfaz.
  // Agente que já tem hooks instalados não é recusado aqui: tirar é o --uninstall.
  const declined = new Set(prevCfg?.declined || []);
  for (const [id, no, with_] of [['codex', args.noCodex, args.withCodex], ['antigravity', args.noAntigravity, args.withAntigravity]]) {
    if (with_) declined.delete(id);
    if (!no && !wiz.declined?.includes(id)) continue;
    if (prevAgents.has(id)) log(`agente ${id} já instalado: use --uninstall para remover (--no-${id} só vale antes de instalar).`);
    else declined.add(id);
  }
  const wantAgent = (id, flag, dir) => !declined.has(id) && (flag || prevAgents.has(id) || existsSync(dir));
  const wantCodex = wantAgent('codex', args.withCodex, paths.codexDir);
  const wantAntigravity = wantAgent('antigravity', args.withAntigravity, paths.geminiDir);

  const dirs = { claudeDir, codexDir: paths.codexDir, geminiDir: paths.geminiDir };
  // Antes de escrever qualquer coisa: JSON quebrado nos arquivos que vamos mesclar para tudo.
  if (invalidJson([join(claudeDir, 'settings.json'), ...(wantCodex ? [join(paths.codexDir, 'hooks.json')] : []),
    ...(wantAntigravity ? [join(paths.geminiDir, 'config', 'hooks.json')] : [])])) {
    process.exitCode = 1;
    return;
  }

  const ctx = createContext({ dryRun: args.dryRun, claudeDir, prevManifest: prevCfg?.manifest });
  if (ctx.dryRun) log('MODO --dry-run: nada será escrito.');
  if (prevCfg) log(`Instalação anterior encontrada (${prevCfg.version || '?'}, alias "${prevCfg.alias}") — reaproveitando a config salva.`);
  if (args.update) log(`atualizando ${prevCfg.version || '?'} -> ${VERSION} (o que mudou: CHANGELOG.md)`);
  if (alias !== DEFAULT_ALIAS) log(`Alias personalizado: "${alias}"${authorName ? ` (autor: ${authorName})` : ''} — "muri-saver" continua como alias alternativo.`);
  log(`Fuso: ${timezone}${vault ? ` — vault: ${vault}` : ''}`);
  const plan = planArg || prevCfg?.plan || wiz.plan || detected.plan;
  const geminiPlan = args.geminiPlan?.trim() || geminiPlanFromConfig(prevCfg);
  if (geminiPlan) log(`Gemini/Antigravity: plano ${geminiPlan} (informado; só exibição, sem perfil de cota)`);
  const profile = profileOf(plan) || PLAN_PROFILES.perfis.auto;
  log(`Plano: ${plan} (${args.plan ? '--plan' : prevCfg?.plan ? 'salvo' : wiz.plan ? 'informado no assistente' : detected.source ? `detectado por ${detected.source}` : 'não detectado'})`);
  if (args.applyCompact && !profile.autoCompactWindow) log(`--apply-compact: o perfil ${plan} não define autoCompactWindow — nada a gravar (use --plan).`);

  installSkills(ctx, paths.skillsDir, alias);
  // O Claude Code só carrega skills de ~/.claude/skills; ~/.agents/skills ele usa para importar.
  const claudeSkills = join(claudeDir, 'skills');
  if (claudeSkills !== paths.skillsDir) installSkills(ctx, claudeSkills, alias, true);
  installFlatDir(ctx, join(REPO_ROOT, 'hooks'), join(claudeDir, 'hooks'), 'hook', wantGuard ? [] : [GUARD_FILE]);
  installFlatDir(ctx, join(REPO_ROOT, 'scripts'), join(claudeDir, 'scripts'), 'script');
  const settings = installClaudeSettings(ctx, dirs, prevCfg, args.applyCompact && profile.autoCompactWindow, wantGuard);
  const hookTargets = [settings.hookTarget];
  if (args.skipClaudeMd) log('--skip-claude-md: CLAUDE.md não foi tocado.');
  else writeGovernance(ctx, join(REPO_ROOT, 'claude-config', 'CLAUDE.md.template'), join(claudeDir, 'CLAUDE.md'), alias);
  if (vault) scaffoldVault(ctx, vault);

  const agents = ['claude'];
  if (wantCodex) {
    hookTargets.push(installCodex(ctx, dirs, alias));
    agents.push('codex');
  } else {
    log(declined.has('codex') ? 'Codex recusado (declined no muri-saver.json) — pulado; --with-codex reativa.' : '~/.codex não encontrado — Codex pulado (use --with-codex pra forçar).');
  }
  if (wantAntigravity) {
    hookTargets.push(installAntigravity(ctx, dirs, alias));
    agents.push('antigravity');
  } else {
    log(declined.has('antigravity') ? 'Antigravity recusado (declined no muri-saver.json) — pulado; --with-antigravity reativa.' : '~/.gemini não encontrado — Antigravity pulado (use --with-antigravity pra forçar).');
  }
  if (args.withCompanionSkills || wiz.companion) installCompanionSkills(ctx.dryRun);
  cleanupStale(ctx);
  const jobs = syncJobs(ctx, desiredJobs(args, prevCfg, { vault, llm }), Array.isArray(prevCfg?.jobs) ? prevCfg.jobs : [], claudeDir);

  // Chaves que o usuário editou à mão no muri-saver.json (narrative, economy,
  // vaultIgnoreCwd...) sobrevivem ao --update.
  const now = new Date().toISOString();
  const config = {
    ...(prevCfg || {}),
    version: VERSION,
    installedAt: prevCfg?.installedAt || now,
    updatedAt: now,
    alias,
    authorName,
    vault,
    timezone,
    language,
    plan: detected && plan === 'auto' ? undefined : plan, // auto sem detecção não fica salvo: o próximo --update detecta de novo
    declined: declined.size ? [...declined] : undefined,
    geminiPlan: geminiPlan || undefined,
    guard: wantGuard || undefined,
    llm,
    jobs,
    agents,
    paths,
    statusLineInstalled: settings.statusLineInstalled,
    autoCompactInstalled: settings.autoCompactInstalled,
    hookTargets,
    manifest: ctx.manifest,
  };
  if (!ctx.dryRun) writeConfig(cfgPath, config);

  const { written, unchanged, backups, moved } = ctx.counts;
  if (ctx.govKept.length) log(`${ctx.govKept.length} arquivo(s) de governança seus não foram alterados: compare com ${ctx.govKept.join(', ')}`);
  if (wantGuard) log('guarda-destrutivo ligado (PreToolUse de Bash, só no Claude). O agente pede sua confirmação e repete com MURI_OK=1 no trecho; --no-guard desliga.');
  log(`Pronto: ${written} arquivo(s) criado(s)/atualizado(s), ${unchanged} já em dia, ${backups} backup(s), ${moved} antigo(s) movido(s). Config: ${cfgPath}`);
  log('Próximos passos (detalhes em INSTALL-AI.md):');
  log('  1. ai-memory: instalar o binário e rodar `ai-memory install-hooks --agent claude-code --apply` e `ai-memory install-mcp --client claude-code --session-aware --apply`.');
  const aimAgents = agents.filter((a) => a !== 'claude').map((a) => (a === 'codex' ? 'codex' : 'antigravity-cli'));
  if (aimAgents.length) log(`     Também \`ai-memory install-hooks --apply\` com ${aimAgents.map((a) => `--agent ${a}`).join(' e ')}, depois \`node bin/install.mjs --update\` (religa o aim-guard).`);
  if (agents.includes('codex')) log('     Codex: abra o codex e aprove os hooks do muri-saver em /hooks (sem isso não rodam; depois de um --update que mude hooks, aprove de novo).');
  // Só dica: o muri-saver não escreve nada nessas ferramentas.
  for (const [dir, agent] of [['.cursor', 'cursor'], ['.copilot', 'copilot-cli'], [join('.config', 'opencode'), 'open-code']]) {
    if (existsSync(join(HOME, dir))) log(`     ~/${dir.replace(/\\/g, '/')} detectado: o ai-memory também liga nele (\`ai-memory install-hooks --agent ${agent} --apply\`); o muri-saver não mexe aí.`);
  }
  log(vault
    ? '  2. Obsidian: configure o MCP do vault se quiser comandos de leitura/escrita no app.'
    : '  2. Obsidian opcional: para ativar depois, rode --update --vault <caminho>.');
  log('  3. Reiniciar Claude Code/Antigravity/Codex pra carregar skill, hooks e governança.');
  log('  4. `node bin/doctor.mjs` pra conferir tudo.');
  log('  5. Opcional: `node bin/ingest-sessions.mjs --all --dry-run` pra importar sessões antigas.');
  log('  6. Opcional: consolidação do ai-memory pela cadeia de modelos: `node bin/cli.mjs llm chain` (docs/llm-chain.md).');
  if (!jobs.length) log('  7. Opcional: jobs de fundo (sessões ociosas, reprocesso, backfill, relatório): `--update --with-jobs`.');
  log('  Atualizar depois: `node bin/install.mjs --update` · Remover: `node bin/install.mjs --uninstall`.');
}

await main();
