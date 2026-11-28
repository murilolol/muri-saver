// Assistente da 1ª instalação (bin/install.mjs). Sem dependência: node:readline/promises.
// A lógica é função pura sobre um `ask` injetável, então os testes não precisam de TTY.
import readline from 'node:readline/promises';

// Planos oferecidos quando a detecção falha; a ordem é a das opções (a 1ª é a recomendada).
export const PLAN_CHOICES = ['auto', 'pro', 'max', 'ultra', 'team', 'enterprise', 'api'];

// Só a 1ª instalação, com terminal de verdade nas duas pontas, sem --update/--dry-run/--yes.
export function shouldPrompt({ args, prevCfg, env = process.env, stdinTTY = process.stdin.isTTY, stdoutTTY = process.stdout.isTTY }) {
  return Boolean(stdinTTY && stdoutTTY && !args.update && !args.dryRun && !args.yes && !prevCfg && env.MURI_SAVER_NO_PROMPT !== '1');
}

// `ask({id, text, choices})` devolve o índice (0 = recomendada) da opção escolhida.
// `needs` diz o que ainda não veio por flag; só isso é perguntado.
// Devolve só o que foi respondido: { plan, declined: [...], narrativeLocalOnly, companion }.
export async function onboard(ask, needs) {
  const out = { declined: [] };
  if (needs.plan) {
    const i = await ask({
      id: 'plan', text: 'Não consegui detectar o plano do Claude. Qual é o seu?',
      choices: ['Não sei / auto (Recommended)', 'Pro', 'Max 5x', 'Ultra (Max 20x)', 'Team', 'Enterprise', 'API (pay-as-you-go)'],
    });
    out.plan = PLAN_CHOICES[i];
  }
  for (const [id, label] of [['codex', 'Codex'], ['antigravity', 'Antigravity']]) {
    if (!needs[id]) continue;
    const i = await ask({ id, text: `${label} detectado. Configurar os hooks do muri-saver nele também?`, choices: ['Sim (Recommended)', 'Não, só o Claude'] });
    if (i === 1) out.declined.push(id);
  }
  if (needs.narrative) {
    const i = await ask({
      id: 'narrative', text: 'A narrativa do vault (resumo de cada sessão) pode usar um LLM externo? O texto da conversa vai para o provedor (Gemini via agy ou API).',
      choices: ['Sim, cadeia padrão (Recommended)', 'Só dump local, sem LLM externo'],
    });
    out.narrativeLocalOnly = i === 1;
  }
  if (needs.companion) {
    const i = await ask({
      id: 'companion', text: 'Instalar as skills companheiras de terceiros (find-skills, tdd, prototype, grill-with-docs, grilling, domain-modeling) via npx?',
      choices: ['Não, depois com --with-companion-skills (Recommended)', 'Sim'],
    });
    out.companion = i === 1;
  }
  return out;
}

// ask de verdade: lista numerada, Enter = opção 1, resposta inválida repete. EOF ou Ctrl+C rejeita (o instalador aborta sem escrever).
export function makeAsk(input = process.stdin, output = process.stdout) {
  const rl = readline.createInterface({ input, output });
  const closed = new Promise((_, reject) => rl.once('close', () => reject(new Error('entrada encerrada'))));
  closed.catch(() => {}); // evita unhandled se ninguém estiver esperando
  const ask = async ({ text, choices }) => {
    output.write(`\n${text}\n${choices.map((c, i) => `  ${i + 1}) ${c}`).join('\n')}\n`);
    for (;;) {
      const line = (await Promise.race([rl.question('> '), closed])).trim();
      if (!line) return 0;
      const n = Number(line);
      if (Number.isInteger(n) && n >= 1 && n <= choices.length) return n - 1;
      output.write(`Digite um número de 1 a ${choices.length} (Enter = 1).\n`);
    }
  };
  ask.close = () => rl.close();
  return ask;
}
