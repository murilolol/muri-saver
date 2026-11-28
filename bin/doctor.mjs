#!/usr/bin/env node
// Verificação de ambiente pro muri-saver: 100% leitura, não escreve nada em
// lugar nenhum. Detecta o SO e adapta os caminhos que checa (macOS, Linux,
// Windows). Feito pra uma IA rodar sozinha depois do install.mjs e decidir
// sozinha o que falta, sem precisar perguntar pro usuário item por item.
//
// Uso:
//   node doctor.mjs [--vault <caminho-do-obsidian-vault>]
//
// Saída: uma linha por checagem (OK / AVISO / FALHA), e no final um resumo.
// Sai com código 1 se alguma checagem crítica falhar, 0 caso contrário —
// útil se você quiser usar isto num script maior.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { execSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { configPath, readConfig, resolveVault, sha256File, readPackageVersion } from '../lib/config.mjs';
import { loadSqlite } from '../lib/parsers.mjs';
import { aiMemoryPaths, shimPort, bin, resolveBin, sqliteQuery } from '../hooks/muri-common.mjs';
import { guardAiMemoryHooks, jsonEqual } from '../lib/hooks-merge.mjs';
import { resolveChain, chainStatus } from '../hooks/muri-llm.mjs';
import { configuredJobs, jobStatus } from '../scripts/muri-jobs.mjs';
import { PLAN_PROFILES, detectPlan, profileOf, detectCodexPlan, geminiPlanFromConfig } from '../lib/plan.mjs';

const PLATFORM = process.platform; // 'darwin' | 'linux' | 'win32'
const HOME = os.homedir();
const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url))); // bin/doctor.mjs -> raiz do repo

let failures = 0;
let warnings = 0;

// Faixa major.minor do ai-memory com que o muri-saver foi testado, e as colunas do SQLite
// interno dele que finalize-idle e a ponte da nota viva leem (LIMIT 0: só valida).
const AIM_MIN = [3, 2];
const AIM_MAX = [3, 6];
const AIM_RANGE = `${AIM_MIN.join('.')} a ${AIM_MAX.join('.')}`;
const cmpMinor = (a, b) => a[0] - b[0] || a[1] - b[1]; // major.minor numérico: 3.10 > 3.9 (texto diria o contrário)
const AIM_SCHEMA_PROBE = 'SELECT s.id, s.agent_kind, s.started_at, s.ended_at, s.project_id, s.workspace_id, '
  + 'p.id, p.name, w.id, w.name, o.session_id, o.created_at FROM sessions s, projects p, workspaces w, observations o LIMIT 0';

function ok(label, detail) {
  console.log(`  OK    ${label}${detail ? ` — ${detail}` : ''}`);
}
function info(label, detail) {
  console.log(`  INFO  ${label}${detail ? ` — ${detail}` : ''}`);
}
function warn(label, detail) {
  warnings++;
  console.log(`  AVISO ${label}${detail ? ` — ${detail}` : ''}`);
}
function fail(label, detail) {
  failures++;
  console.log(`  FALHA ${label}${detail ? ` — ${detail}` : ''}`);
}

function section(title) {
  console.log(`\n=== ${title} ===`);
}

function readJsonSafe(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function fileContains(path, needle) {
  try {
    return readFileSync(path, 'utf8').includes(needle);
  } catch {
    return false;
  }
}

// Acha a skill muri-saver mesmo se instalada sob um alias custom (--alias no
// install.mjs renomeia a pasta e o frontmatter `name:`) — procura pelo texto
// distintivo do corpo da skill em vez de assumir o nome literal da pasta.
function detectAlias(skillsDir) {
  try {
    const entries = readdirSync(skillsDir, { withFileTypes: true }).filter((e) => e.isDirectory());
    for (const e of entries) {
      const p = join(skillsDir, e.name, 'SKILL.md');
      if (fileContains(p, 'Modo de economia agressiva')) return e.name;
    }
  } catch {
    // pasta de skills não existe ainda
  }
  return null;
}

// Conta arquivos (recursivo, limitado) pra dar um sinal de "tem sessões aqui"
// sem precisar ler o conteúdo de cada uma.
function countFilesRecursive(dir, matcher, maxDepth = 4, maxFiles = 200) {
  let count = 0;
  const stack = [{ d: dir, depth: 0 }];
  while (stack.length && count < maxFiles) {
    const { d, depth } = stack.pop();
    let entries;
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const full = join(d, e.name);
      if (e.isDirectory()) {
        if (depth < maxDepth) stack.push({ d: full, depth: depth + 1 });
      } else if (!matcher || matcher(e.name)) {
        count++;
      }
    }
  }
  return count;
}

function cmdExists(cmd, versionFlag = '--version') {
  try {
    execSync(`${cmd} ${versionFlag}`, { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

function tcpUp(host, port, timeoutMs = 500) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const done = (result) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
    socket.connect(port, host);
  });
}

function platformLabel() {
  if (PLATFORM === 'darwin') return 'macOS';
  if (PLATFORM === 'win32') return 'Windows';
  if (PLATFORM === 'linux') return 'Linux';
  return PLATFORM;
}

function chainLine(rows) {
  return rows.map((r) => `${r.model} ${r.available ? '✓' : r.cooling_until ? `(cooldown até ${r.cooling_until})` : '(indisponível)'}`).join(' → ');
}

// Cadeia de LLMs (narrativa do vault e consolidação do ai-memory) e jobs de fundo.
async function checkLlmAndJobs(config) {
  section('Cadeia de LLMs e jobs de fundo');
  const cfg = config || {};
  const narrative = chainStatus(resolveChain('narrative', cfg), cfg);
  if (!narrative.length) ok('narrativa do vault desligada', 'as notas ficam só com o dump local (llm.narrative = [] ou "off")');
  else if (narrative.some((r) => r.installed)) ok('cadeia da narrativa', chainLine(narrative));
  else warn('nenhum modelo da cadeia de narrativa está disponível', `${chainLine(narrative)} — instale o agy, exporte GEMINI_API_KEY (ou llm.apiKeyFile) ou ajuste llm.narrative; ver docs/llm-chain.md`);

  const tomlPath = join(aiMemoryPaths().dataDir, 'config.toml');
  const toml = existsSync(tomlPath) ? readFileSync(tomlPath, 'utf8') : '';
  const provider = (toml.match(/^llm_provider\s*=\s*"?([^"\n]+)"?/m) || [])[1];
  if (!toml) warn('config.toml do ai-memory não encontrado', `${tomlPath} — o servidor cria na primeira execução`);
  else if (!provider) warn('ai-memory sem provedor de LLM', 'ele captura as sessões mas nunca as consolida em páginas — rode `muri-saver llm chain` (ou gemini)');
  else ok('provedor de LLM do ai-memory', provider === 'openai-compat' && /49380/.test(toml) ? 'cadeia do muri-saver (shim local)' : provider);

  if (cfg.llm?.shim || /127\.0\.0\.1:49380/.test(toml)) {
    try {
      const res = await fetch(`http://127.0.0.1:${shimPort(cfg)}/health`, { signal: AbortSignal.timeout(3000) });
      const h = await res.json();
      if (h.chain.some((c) => c.available)) ok('shim da cadeia respondendo', chainLine(h.chain));
      else warn('shim de pé, mas todos os modelos estão em cooldown ou indisponíveis', chainLine(h.chain));
    } catch {
      warn('shim da cadeia fora do ar', 'abra uma sessão do agente (o SessionStart sobe) ou rode `muri-saver jobs install llm-shim`');
    }
  }

  const jobs = configuredJobs(cfg);
  if (!jobs.length) ok('jobs de fundo', 'nenhum registrado (opcional: node bin/install.mjs --update --with-jobs)');
  for (const job of jobs) {
    const st = jobStatus(job);
    if (/não instalado|presente, não carregado/.test(st)) warn(`job ${job}`, `${st} — rode \`muri-saver jobs install ${job}\``);
    else ok(`job ${job}`, st);
  }
  const queue = join(HOME, '.claude', 'scripts', '.ai-memory-parked-queue.tsv');
  if (existsSync(queue)) {
    const n = readFileSync(queue, 'utf8').split('\n').filter(Boolean).length;
    if (n) ok('sessões estacionadas do ai-memory na fila', `${n} pendente(s) — o job reprocess-parked cuida delas`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const vaultIdx = args.indexOf('--vault');
  const vaultArg = vaultIdx >= 0 ? args[vaultIdx + 1] : null;
  const cfgPath = configPath();
  const config = readConfig(cfgPath);
  const vaultPath = resolveVault({ cliVault: vaultArg, config });

  console.log(`muri-saver doctor — SO detectado: ${platformLabel()} (${PLATFORM}/${os.arch()})`);

  section('Runtimes');
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  if (nodeMajor >= 18) ok('Node.js', `v${process.versions.node}`);
  else fail(`Node.js v${process.versions.node} é antigo demais`, 'o muri-saver precisa de Node >= 18');
  if (await loadSqlite()) ok('node:sqlite disponível', 'o ingestor também lê o histórico SQLite do Codex');
  else warn('node:sqlite indisponível neste Node', 'opcional — só o SQLite do Codex fica de fora do ingestor (precisa de Node >= 22.5)');

  if (cmdExists('python3', '--version')) ok('Python 3', execSync('python3 --version').toString().trim());
  else if (cmdExists('python', '--version')) warn('Python 3 não encontrado como "python3"', 'encontrado como "python" — ajuste statusLine/comandos se necessário (comum no Windows)');
  else fail('Python 3 não encontrado no PATH', 'necessário pra usage-status.py e statusline.py');

  if (cmdExists('claude', '--version')) ok('Claude Code CLI', execSync('claude --version').toString().trim());
  else warn('Claude Code CLI não encontrado no PATH', 'pode estar instalado só pro app desktop — confirme com o usuário');

  section('ai-memory');
  // bin() procura no PATH, em ~/.local/bin e ~/.cargo/bin; o override de env não confere se o arquivo existe.
  const aim = bin('ai-memory');
  const aimFile = aim && (aim.pre[0] || aim.cmd);
  const hasAiMemory = !!aimFile && existsSync(aimFile);
  if (!hasAiMemory) {
    warn('binário ai-memory não encontrado', 'opcional: sem ele não há memória entre sessões e os jobs dele ficam de fora; para instalar, ver docs/ai-memory-obsidian-setup.md');
  } else {
    let version = '';
    try {
      version = execFileSync(aim.cmd, [...aim.pre, '--version'], { encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    } catch { /* abaixo */ }
    const v = /\d+\.\d+\.\d+/.exec(version)?.[0];
    // O schema vem antes da versão: acima da faixa testada, só o probe diz se ainda serve.
    const { dbPath } = aiMemoryPaths();
    let probe; // 'sem-banco' | 'sem-sqlite' | 'ok' | 'falhou'
    if (!existsSync(dbPath)) probe = 'sem-banco';
    else if (!(await loadSqlite()) && !resolveBin('sqlite3', 'MURI_SAVER_SQLITE_BIN')) probe = 'sem-sqlite';
    else probe = (await sqliteQuery(dbPath, AIM_SCHEMA_PROBE)) ? 'ok' : 'falhou';

    const upgradeDoc = 'ver "Upgrade" em docs/ai-memory-obsidian-setup.md';
    const current = v?.split('.').map(Number);
    if (!v) warn('binário ai-memory', `${aimFile}, mas \`ai-memory --version\` não respondeu`);
    else if (cmpMinor(current, AIM_MIN) < 0) warn('binário ai-memory', `${aimFile} (v${v}); o muri-saver foi testado com a ${AIM_RANGE} e lê o SQLite interno dele — ${upgradeDoc}`);
    else if (cmpMinor(current, AIM_MAX) <= 0) ok('binário ai-memory', `${aimFile} (v${v})`);
    else if (probe === 'ok') ok('binário ai-memory', `${aimFile} (v${v}); acima da faixa testada (${AIM_RANGE}), mas o schema que o muri-saver lê confere`);
    else warn('binário ai-memory', `${aimFile} (v${v}); acima da faixa testada (${AIM_RANGE}) e o schema não foi conferido — ${upgradeDoc}`);

    if (probe === 'sem-banco') warn('banco do ai-memory ainda não existe', `${dbPath} — o servidor cria na primeira sessão`);
    else if (probe === 'sem-sqlite') warn('schema do ai-memory não conferido', 'precisa de Node >= 22.5 (node:sqlite) ou do sqlite3 no PATH');
    else if (probe === 'ok') ok('schema do ai-memory', 'as colunas que finalize-idle e a nota viva leem existem');
    else warn('schema do ai-memory diferente do esperado', `${dbPath} — finalize-idle e a ponte da nota viva podem falhar nesta versão; ${upgradeDoc}`);

    const serverUp = await tcpUp('127.0.0.1', 49374);
    if (serverUp) ok('servidor ai-memory respondendo', 'http://127.0.0.1:49374');
    else warn('servidor ai-memory não está de pé agora', 'normal se nenhuma sessão do Claude Code rodou ainda — o hook SessionStart sobe sozinho');
  }

  section('Configuração do muri-saver (muri-saver.json)');
  if (!config && existsSync(cfgPath)) {
    fail(`${cfgPath} existe mas não é JSON válido`, 'corrija o arquivo (ou apague-o para reinstalar do zero); o install recusa até lá');
  } else if (!config) {
    warn(`${cfgPath} não encontrado`, 'instalação anterior à v2, ou ainda não instalado — rode node bin/install.mjs (registra o que já existe)');
  } else {
    ok('config encontrada', cfgPath);
    ok('versão instalada', `${config.version}${config.version !== readPackageVersion(REPO_ROOT) ? ` (este repositório está na ${readPackageVersion(REPO_ROOT)} — rode node bin/install.mjs --update)` : ''}`);
    ok('alias', config.alias === 'muri-saver' ? 'muri-saver (padrão)' : `${config.alias} (muri-saver continua como alternativo)`);
    ok('fuso horário', config.timezone);
    ok('agentes configurados', (config.agents || []).join(', '));
    const manifest = config.manifest || [];
    const missing = manifest.filter((e) => !existsSync(e.path));
    const edited = manifest.filter((e) => existsSync(e.path) && sha256File(e.path) !== e.sha256);
    if (!missing.length && !edited.length) ok('arquivos instalados íntegros', `${manifest.length} arquivo(s) conferidos por sha256`);
    if (missing.length) warn(`${missing.length} arquivo(s) instalado(s) sumiram`, `${missing.slice(0, 3).map((e) => e.path).join(', ')}${missing.length > 3 ? '...' : ''} — rode node bin/install.mjs --update`);
    if (edited.length) warn(`${edited.length} arquivo(s) editado(s) desde a instalação`, `${edited.slice(0, 3).map((e) => e.path).join(', ')}${edited.length > 3 ? '...' : ''} — normal se foi você; o --update/--uninstall preserva esses`);
  }

  await checkLlmAndJobs(config);

  section('Config do Claude Code');
  const claudeDir = join(HOME, '.claude');
  const settingsPath = join(claudeDir, 'settings.json');
  const settings = readJsonSafe(settingsPath);
  if (!settings) {
    fail(`${settingsPath} não encontrado ou inválido`);
  } else {
    const hooksStop = settings.hooks?.Stop || [];
    const hooksStart = settings.hooks?.SessionStart || [];
    const hasVaultHook = JSON.stringify(hooksStop).includes('obsidian-vault-check.mjs');
    const hasEnsureServerHook = JSON.stringify(hooksStart).includes('ai-memory-ensure-server.mjs');
    if (hasVaultHook) ok('hook Stop (obsidian-vault-check.mjs) registrado em settings.json');
    else fail('hook Stop (obsidian-vault-check.mjs) NÃO está em settings.json', 'rode node install.mjs, ou mescle claude-config/settings.snippet.json manualmente');
    if (hasEnsureServerHook) ok('hook SessionStart (ai-memory-ensure-server.mjs) registrado em settings.json');
    else fail('hook SessionStart (ai-memory-ensure-server.mjs) NÃO está em settings.json');

    const enabledPlugins = settings.enabledPlugins || {};
    const pluginKeys = Object.keys(enabledPlugins);
    // Prioriza especificamente o plugin "claude-obsidian" (AgriciDaniel) — não
    // confundir com outros plugins que também têm "obsidian" no nome, como o
    // "obsidian-skills" (kepano), que é um marketplace diferente e não é
    // requisito deste setup.
    const claudeObsidianKey = pluginKeys.find((k) => k.toLowerCase().includes('claude-obsidian'));
    const anyObsidianKey = pluginKeys.find((k) => k.toLowerCase().includes('obsidian'));
    const pluginKey = claudeObsidianKey || anyObsidianKey;
    if (claudeObsidianKey && enabledPlugins[claudeObsidianKey]) {
      ok('plugin claude-obsidian habilitado', claudeObsidianKey);
    } else if (pluginKey) {
      warn('plugin claude-obsidian não está habilitado', `${pluginKey}: ${enabledPlugins[pluginKey]} — habilite em /plugin ou settings.json se quiser usar (procure especificamente por "claude-obsidian@..."; outros plugins com "obsidian" no nome são marketplaces diferentes)`);
    } else {
      warn('plugin claude-obsidian não encontrado em enabledPlugins', 'opcional — só necessário se você quiser os comandos /wiki, /save etc. Ver claude-obsidian@AgriciDaniel no marketplace (/plugin marketplace add AgriciDaniel/claude-obsidian)');
    }
  }

  if (existsSync(join(claudeDir, 'hooks', 'obsidian-vault-check.mjs'))) ok('arquivo hooks/obsidian-vault-check.mjs presente em ~/.claude/hooks');
  else fail('~/.claude/hooks/obsidian-vault-check.mjs não encontrado');

  if (existsSync(join(claudeDir, 'hooks', 'ai-memory-ensure-server.mjs'))) ok('arquivo hooks/ai-memory-ensure-server.mjs presente em ~/.claude/hooks');
  else fail('~/.claude/hooks/ai-memory-ensure-server.mjs não encontrado');

  // Opt-in (--with-guard): desligado é INFO, não aviso.
  const guardRegistered = JSON.stringify(settings?.hooks?.PreToolUse || []).includes('guarda-destrutivo.py');
  // Guarda próprio noutro caminho (o install preserva): não cobrar o arquivo do muri-saver.
  const slash = (t) => t.replace(/\\+/g, '/');
  const ownGuard = guardRegistered && !slash(JSON.stringify(settings.hooks.PreToolUse)).includes(slash(join(claudeDir, 'hooks', 'guarda-destrutivo.py')));
  if (ownGuard) ok('guarda-destrutivo próprio registrado (fora do muri-saver)');
  else if (guardRegistered && existsSync(join(claudeDir, 'hooks', 'guarda-destrutivo.py'))) ok('guarda-destrutivo ligado (PreToolUse de Bash em settings.json)');
  else if (guardRegistered) warn('guarda-destrutivo registrado em settings.json, mas ~/.claude/hooks/guarda-destrutivo.py não existe', 'rode node bin/install.mjs --update');
  else info('guarda-destrutivo desligado (opt-in)', 'para ligar: node bin/install.mjs --update --with-guard');

  // ~/.agents/skills é lida por Codex e Antigravity; o Claude Code só carrega ~/.claude/skills.
  const skillDirs = new Set([config?.paths?.skillsDir || join(HOME, '.agents', 'skills'), join(claudeDir, 'skills')]);
  for (const skillsDir of skillDirs) {
    const shown = skillsDir.startsWith(HOME) ? `~${skillsDir.slice(HOME.length)}` : skillsDir;
    const detectedAlias = config?.alias && existsSync(join(skillsDir, config.alias, 'SKILL.md')) ? config.alias : detectAlias(skillsDir);
    if (detectedAlias && detectedAlias === 'muri-saver') ok(`skill muri-saver instalada em ${shown} (alias padrão)`);
    else if (detectedAlias) ok(`skill muri-saver instalada em ${shown} sob alias customizado "${detectedAlias}"`, 'muri-saver/muri saver continuam funcionando como alias alternativo');
    else fail(`nenhuma skill muri-saver (padrão ou alias customizado) encontrada em ${shown}`, 'rode node bin/install.mjs --update (ou node bin/install.mjs [--alias <nome>])');
  }

  if (existsSync(join(claudeDir, 'CLAUDE.md'))) ok('~/.claude/CLAUDE.md existe');
  else warn('~/.claude/CLAUDE.md não existe ainda', 'rode node install.mjs (ele cria a partir do template se não existir)');

  // O plano muda a cota, não a janela: o perfil só sugere o autoCompactWindow (avisos em 70%/90% do ponto).
  const detected = detectPlan();
  const plan = config?.plan || 'auto';
  const profile = profileOf(plan) || PLAN_PROFILES.perfis.auto;
  const win = profile.autoCompactWindow;
  const k = (n) => `${Math.round(n / 1000)}k`;
  const planDetail = `${win
    ? `perfil ${plan}: autoCompactWindow ${k(win)}${profile.palpite ? ' (palpite)' : ''}, avisos em ~${PLAN_PROFILES.marcos.map((f) => k(f * (win - PLAN_PROFILES.folga))).join(' e ~')}`
    : `perfil ${plan}: sem autoCompactWindow próprio`} · detectado: ${detected.plan}${detected.source ? ` (${detected.source})` : ''}`;
  const cur = settings?.autoCompactWindow;
  if (detected.plan !== 'auto' && plan !== detected.plan) warn('plano do Claude', `${planDetail} — rode node bin/install.mjs --update --plan ${detected.plan}`);
  // --plan sem --apply-compact: o valor que o muri-saver gravou antes ficou com o perfil anterior.
  else if (win && cur !== undefined && cur !== win && cur === config?.autoCompactInstalled) warn('plano do Claude', `${planDetail} — settings.json ainda tem ${k(cur)}; para gravar o do perfil: node bin/install.mjs --update --apply-compact`);
  else if (win && settings && settings.autoCompactWindow === undefined) ok('plano do Claude', `${planDetail} — para gravar o valor do perfil: node bin/install.mjs --update --apply-compact`);
  else ok('plano do Claude', planDetail);
  // Só exibição: o plano do Codex vem do rate_limits do último rollout (nunca do auth.json) e o do Gemini é o que o usuário informou.
  const codexPlan = detectCodexPlan({ home: HOME, codexDir: config?.paths?.codexDir });
  if (codexPlan) info(`Codex: plano ${codexPlan.planType ?? 'desconhecido'} (rate_limits do último rollout)`);
  const geminiPlan = geminiPlanFromConfig(config);
  if (geminiPlan) info(`Gemini/Antigravity: plano ${geminiPlan} (informado)`);

  section('MCP servers');
  const claudeJsonPath = join(HOME, '.claude.json');
  const claudeJson = readJsonSafe(claudeJsonPath);
  if (!claudeJson) {
    warn(`${claudeJsonPath} não encontrado`, 'normal se o Claude Code nunca rodou nesta máquina ainda');
  } else {
    const mcp = claudeJson.mcpServers || {};
    if (mcp['ai-memory']) ok('MCP "ai-memory" registrado em ~/.claude.json');
    else (hasAiMemory ? fail : warn)('MCP "ai-memory" NÃO registrado', 'rode `ai-memory install-mcp --client claude-code --session-aware --apply` (ou mescle mcp/mcp-servers.example.json em ~/.claude.json → mcpServers)');
    if (mcp['obsidian']) ok('MCP "obsidian" (@bitbonsai/mcpvault) registrado em ~/.claude.json');
    else warn('MCP "obsidian" NÃO registrado', 'opcional mas recomendado — mescle mcp/mcp-servers.example.json');
  }

  section('Obsidian (app)');
  if (!vaultPath) {
    ok('Obsidian opcional não configurado', 'use --vault <caminho> no instalador para ativar');
  } else {
    const obsidianAppCandidates = {
    darwin: ['/Applications/Obsidian.app'],
    win32: [
      join(HOME, 'AppData', 'Local', 'Obsidian', 'Obsidian.exe'),
      'C:\\Program Files\\Obsidian\\Obsidian.exe',
    ],
    linux: ['/usr/bin/obsidian', '/opt/Obsidian/obsidian', join(HOME, '.local', 'share', 'flatpak', 'app', 'md.obsidian.Obsidian')],
    }[PLATFORM] || [];
    const obsidianFound = obsidianAppCandidates.find(existsSync);
    if (obsidianFound) ok('app Obsidian encontrado', obsidianFound);
    else warn('app Obsidian não encontrado nos caminhos comuns', `baixe em https://obsidian.md — checados: ${obsidianAppCandidates.join(', ') || '(nenhum caminho conhecido pra este SO)'}`);

    section('Vault');
    if (existsSync(vaultPath)) {
      ok('pasta do vault existe', vaultPath);
      for (const sub of ['dailies', join('claude', 'sessions'), join('antigravity', 'sessions'), join('codex', 'sessions'), 'overview', 'projects']) {
        const p = join(vaultPath, sub);
        if (existsSync(p)) ok(`  vault/${sub}`);
        else warn(`  vault/${sub} não existe ainda`, 'roda node install.mjs --vault "<caminho>" pra criar');
      }
    } else {
      warn('pasta do vault não encontrada', `${vaultPath} — passe --vault "<caminho>" se o seu vault estiver em outro lugar`);
    }
  }

  section('Multi-agente — governança e sessões brutas de cada IA');
  // Claude Code
  const claudeProjectsDir = join(HOME, '.claude', 'projects');
  if (existsSync(claudeProjectsDir)) {
    const n = countFilesRecursive(claudeProjectsDir, (f) => f.endsWith('.jsonl'));
    ok('sessões brutas do Claude Code encontradas', `~/.claude/projects (${n}${n >= 200 ? '+' : ''} arquivo(s) .jsonl)`);
  } else {
    warn('~/.claude/projects não encontrado', 'normal se o Claude Code nunca rodou nesta máquina ainda');
  }

  // Antigravity / Gemini CLI
  const geminiDir = join(HOME, '.gemini');
  const antigravityBrainDir = join(geminiDir, 'antigravity-cli', 'brain');
  if (existsSync(antigravityBrainDir)) {
    const n = countFilesRecursive(antigravityBrainDir, (f) => f === 'transcript_full.jsonl' || f === 'transcript.jsonl');
    ok('sessões brutas do Antigravity encontradas', `~/.gemini/antigravity-cli/brain (${n}${n >= 200 ? '+' : ''} transcript(s))`);
  } else {
    warn('~/.gemini/antigravity-cli/brain não encontrado', 'normal se o Antigravity nunca rodou nesta máquina, ou se --with-antigravity ainda não foi usado');
  }
  if (existsSync(join(geminiDir, 'GEMINI.md'))) ok('~/.gemini/GEMINI.md existe (governança Antigravity instalada)');
  else warn('~/.gemini/GEMINI.md não existe ainda', 'rode node install.mjs --with-antigravity (ele cria a partir do template se não existir)');
  // `ai-memory install-hooks --apply` e `ai-memory upgrade` reescrevem o grupo e levam o aim-guard junto.
  const agyHooks = readJsonSafe(join(config?.paths?.geminiDir || geminiDir, 'config', 'hooks.json'));
  if (agyHooks?.['ai-memory']) {
    const guard = join(config?.paths?.claudeDir || claudeDir, 'hooks', 'aim-guard.mjs');
    if (jsonEqual(guardAiMemoryHooks(agyHooks, guard), agyHooks)) ok('aim-guard nos hooks do ai-memory (Antigravity)');
    else warn('hooks do ai-memory no Antigravity sem o aim-guard', 'as chamadas headless do muri-saver (agy -p) viram sessões no ai-memory — rode node bin/install.mjs --update');
  }

  // Codex
  const codexSessionsDir = join(HOME, '.codex', 'sessions');
  const codexSqliteCandidates = [join(HOME, '.codex', 'thread_history_1.sqlite')];
  if (existsSync(codexSessionsDir)) {
    const n = countFilesRecursive(codexSessionsDir, (f) => f.endsWith('.jsonl'));
    ok('sessões brutas do Codex encontradas', `~/.codex/sessions (${n}${n >= 200 ? '+' : ''} rollout(s) .jsonl)`);
  } else if (codexSqliteCandidates.some(existsSync)) {
    ok('histórico do Codex encontrado', 'via SQLite (thread_history_1.sqlite)');
  } else {
    warn('~/.codex/sessions não encontrado', 'normal se o Codex CLI nunca rodou nesta máquina, ou se --with-codex ainda não foi usado');
  }
  if (existsSync(join(HOME, '.codex', 'AGENTS.md'))) ok('~/.codex/AGENTS.md existe (governança Codex instalada)');
  else warn('~/.codex/AGENTS.md não existe ainda', 'rode node install.mjs --with-codex (ele cria a partir do template se não existir)');

  section('Ingestor de sessões (bin/ingest-sessions.mjs)');
  const ingestorPath = join(REPO_ROOT, 'bin', 'ingest-sessions.mjs');
  if (existsSync(ingestorPath)) {
    ok('bin/ingest-sessions.mjs presente neste repositório');
    console.log('        Sugestão: node bin/ingest-sessions.mjs --all --dry-run   (simulação, não escreve nada)');
  } else {
    warn('bin/ingest-sessions.mjs não encontrado neste checkout', 'confirme que você está rodando o doctor a partir da raiz do repositório muri-saver');
  }

  console.log(`\n${'-'.repeat(60)}`);
  console.log(`Resumo: ${failures} falha(s), ${warnings} aviso(s).`);
  if (failures === 0 && warnings === 0) console.log('Tudo certo — instalação completa.');
  else if (failures === 0) console.log('Instalação funcional, mas com itens opcionais pendentes (ver AVISOs acima).');
  else console.log('Existem FALHAs que impedem o funcionamento completo — ver INSTALL-AI.md pra corrigir cada uma.');

  process.exit(failures > 0 ? 1 : 0);
}

main();
