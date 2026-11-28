import { existsSync, readFileSync, readdirSync, statSync, openSync, readSync, closeSync } from 'node:fs';
import { join, dirname } from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execTool } from './exec.mjs';
import { resolveClaudeBin } from './enrich.mjs';

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
export const PLAN_PROFILES = JSON.parse(readFileSync(join(REPO_ROOT, 'hooks', 'plan-profiles.json'), 'utf8'));
// Perfil pelo id, ou null. Object.hasOwn: "__proto__" ou "constructor" não são perfis.
export const profileOf = (id) => (Object.hasOwn(PLAN_PROFILES.perfis, id) ? PLAN_PROFILES.perfis[id] : null);

// planTier, subscriptionType, "Claude <X> account", planDisplayName ou rateLimitTier → id do perfil.
// 20x antes de max: max_20x é o Ultra (o nome antigo do Max 20x).
// CLI antiga sem planTier: numa conta 20x, subscriptionType "max" e o --text "Claude Max account" dão
// max, não ultra. O doctor mostra o detectado e --plan corrige.
export function planFromName(name) {
  const s = String(name || '').toLowerCase();
  if (/20x|ultra/.test(s)) return 'ultra';
  if (/5x|max/.test(s)) return 'max';
  return ['pro', 'team', 'enterprise'].find((p) => s.includes(p)) || null;
}

// Cascata: `claude auth status` (JSON) → `--text` → ~/.claude.json. Os campos de plano não são
// documentados e podem mudar; sem resposta, fica "auto" (ninguém muda de comportamento).
export function detectPlan({ claudeBin = resolveClaudeBin(), home = os.homedir() } = {}) {
  // Sem ~/.claude.json o Claude Code nunca rodou aqui (deslogado), e rodar o `claude` criaria a config
  // dele no HOME: o --dry-run e o doctor não podem escrever.
  if (!existsSync(join(home, '.claude.json'))) return { plan: 'auto', source: null };
  const run = (args) => {
    try {
      return execTool(claudeBin, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10000 });
    } catch (err) {
      return err.stdout || ''; // deslogado, `auth status` imprime o JSON e sai com 1
    }
  };
  try {
    const j = JSON.parse(run(['auth', 'status']));
    if (['api_key', 'api_key_helper', 'third_party'].includes(j.authMethod)) return { plan: 'api', source: 'claude auth status' };
    // Deslogado ou token avulso: o ~/.claude.json pode ser de outra conta, então fica a pergunta.
    if (['none', 'oauth_token'].includes(j.authMethod)) return { plan: 'auto', source: null };
    const plan = planFromName(j.planTier) || planFromName(j.subscriptionType);
    if (plan) return { plan, source: 'claude auth status' };
  } catch {
    // CLI ausente, antiga ou saída que não é JSON: tenta o próximo
  }
  const text = planFromName((run(['auth', 'status', '--text']).match(/Claude (\w+) account/) || [])[1]);
  if (text) return { plan: text, source: 'claude auth status --text' };
  try {
    const acc = JSON.parse(readFileSync(join(home, '.claude.json'), 'utf8')).oauthAccount || {};
    const plan = planFromName(acc.planDisplayName) || planFromName(acc.organizationRateLimitTier);
    if (plan) return { plan, source: '~/.claude.json' };
  } catch {
    // arquivo interno do Claude Code: ausente ou em outro formato
  }
  return { plan: 'auto', source: null };
}

// Valor de --plan (ou resposta do assistente) → id do perfil, ou null se não for plano nenhum.
// Aceita o id ("ultra", "api", "auto") e os apelidos: "5x", "20x", "max5x", "max_20x" (via planFromName); o resto é null.
export function parsePlanArg(value) {
  const s = String(value ?? '').trim().toLowerCase();
  return profileOf(s) ? s : /^(max_?)?(5|20)x$/.test(s) ? planFromName(s) : null;
}

// Plano do Gemini/Antigravity: só o que o usuário declarou no muri-saver.json (geminiPlan). Não há detecção nem perfil de cota.
export const geminiPlanFromConfig = (config) => (typeof config?.geminiPlan === 'string' && config.geminiPlan.trim()) || null;

const CODEX_TAIL_BYTES = 256 * 1024;
const CODEX_TRIES = 5; // rollouts mais novos tentados: o de uma sessão recém-aberta ainda não tem token_count

function rollouts(dir, out = []) {
  let entries = [];
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) rollouts(p, out);
    else if (e.name.startsWith('rollout-') && e.name.endsWith('.jsonl')) {
      try { out.push({ p, m: statSync(p).mtimeMs }); } catch { /* sumiu no meio */ }
    }
  }
  return out;
}

function lastRateLimits(file) {
  const fd = openSync(file, 'r');
  try {
    const size = statSync(file).size;
    const start = Math.max(0, size - CODEX_TAIL_BYTES);
    const buf = Buffer.alloc(size - start);
    readSync(fd, buf, 0, buf.length, start);
    const lines = buf.toString('utf8').split('\n');
    if (start > 0) lines.shift(); // primeira linha cortada no meio
    for (let i = lines.length - 1; i >= 0; i--) {
      if (!lines[i].includes('"token_count"')) continue;
      try {
        const pl = JSON.parse(lines[i]).payload;
        if (pl?.type === 'token_count' && pl.rate_limits) return pl.rate_limits;
      } catch { /* linha truncada ou lixo */ }
    }
  } finally {
    closeSync(fd);
  }
  return null;
}

const codexWindow = (w) => (w ? { usedPercent: w.used_percent ?? null, windowMinutes: w.window_minutes ?? null, resetsAt: w.resets_at ?? null } : null);

// Plano do Codex/ChatGPT pelo rate_limits do último token_count dos rollouts (só leitura do fim do arquivo mais novo).
// Nunca toca em auth.json. Sem rollout, sem token_count ou formato diferente: null.
export function detectCodexPlan({ home = os.homedir(), codexDir, env = process.env } = {}) {
  const base = codexDir || env.CODEX_HOME || join(home, '.codex');
  const files = rollouts(join(base, 'sessions')).sort((a, b) => b.m - a.m).slice(0, CODEX_TRIES);
  for (const { p } of files) {
    try {
      const rl = lastRateLimits(p);
      if (rl) return { planType: rl.plan_type ?? null, primary: codexWindow(rl.primary), secondary: codexWindow(rl.secondary) };
    } catch { /* ilegível: tenta o próximo */ }
  }
  return null;
}
