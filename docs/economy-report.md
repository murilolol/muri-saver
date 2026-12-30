# Relatório de economia

`muri-saver report` (ou `python3 ~/.claude/scripts/muri-economy-report.py`)
responde à pergunta "isso está economizando de verdade?" com o que dá pra medir
na sua máquina, sem chamar modelo nem rede.

```bash
muri-saver report                 # últimos 7 dias no terminal
muri-saver report --days 14
muri-saver report --cutoff 2026-10-03T17:20:00Z   # antes × depois de uma mudança
muri-saver report --save          # também grava em <vault>/overview/economia/
muri-saver report --snapshot      # só anexa a cota atual ao histórico (job quota-snapshot)
```

## As seções

1. **Cota agora**: o cache de uso do Claude Code (`~/.claude.json`) ou, se você
   usa o app Maestri, o snapshot dele.
2. **Consumo do Claude por modelo e por dia**, em tokens-eq, lido dos transcripts
   (`~/.claude/projects/**/*.jsonl`, uma linha por mensagem, sem contar duas vezes
   o streaming; subagentes separados).
3. **Calibração**: "1% da cota semanal ≈ X tokens-eq", dividindo os tokens desde
   o início da janela pelo percentual usado. É a sua régua, não uma fórmula oficial.
4. **Custo fixo por sessão**: o 1º turno das sessões principais antes e depois de
   um corte (`--cutoff` ou `economy.cutoff` no `muri-saver.json`). Serve pra medir,
   por exemplo, quanto enxugar `CLAUDE.md` e skills economizou.
5. **Trabalho fora da cota do Claude**: delegações (`.delegations.log`), chamadas
   do shim do ai-memory por tipo de modelo, narrativas do vault e backfill.
6. **Histórico**: pico do uso semanal por semana (job `quota-snapshot`).

## Tokens-eq

Proxy do peso de cada token na cota, porque o provedor não publica a fórmula:

| Tipo | Peso | | Modelo | Fator |
|---|---|---|---|---|
| input | 1 | | Opus | 1 |
| cache write 5 min / 1 h | 1,25 / 2 | | Sonnet | 0,5 |
| cache read, Opus/Sonnet 5.5 e 5.6 | 0,05 | | Haiku | 0,2 |
| cache read, Fable 5.1/5.2 | 0,025 | | Fable 5.2 | 2 |
| cache read, demais | 0,1 | | demais Fable | 2,5 |
| output | 5 | | | |

As tabelas ficam no topo do script, pra ajustar quando os preços mudarem.

## O que a primeira medição mostrou

Numa semana real de uso pesado: **1% da cota semanal ≈ 1,3M tokens-eq**, 99%
do consumo em Opus na conversa principal, e um único dia com ~36% da semana. Ou
seja, o grosso não é o prefixo fixo (CLAUDE.md, skills), é **a quantidade de
turnos por sessão**. As alavancas que sobram: delegar leitura e pesquisa de
verdade, e sessões mais curtas: `/clear` com handoff do ai-memory em pontos naturais (ou
`/compact`), que é o que o guarda de contexto lembra em 70% e 90% do ponto de compactação.

## Antes e depois (ago a dez/2026)

A tabela do README compara a conversa principal do autor em duas janelas:

| | Antes | Depois |
|---|---|---|
| Período | 17/08 a 16/09/2026 | 30/11 a 30/12/2026 |
| Turnos / sessões | 18.698 / 98 | 7.139 / 81 |
| Modelo na maior parte | Sonnet 5 | Opus 5.5 e 5.6 |

**Como foi medido.** Transcripts do Claude Code, um turno por `message.id`, com os pesos originais do
kit nos dois lados (cache lido 0,1, entrada 1, cache gravado 1,25 ou 2, saída 5) e sem fator de modelo, para isolar
o efeito do contexto. Retomada fria: mais de 1 h parado, contexto acima de 80k e mais da metade
regravada. Releitura: `Read` do mesmo arquivo inteiro, sem `offset`, na mesma sessão.

**O que isso não prova:**

- Não é A/B. Modelos, projetos e versão do Claude Code mudaram junto. O ponto de compactação caiu (mediana de
  541k para 367k), e hoje o padrão do próprio Claude Code nos modelos de 1M fica perto disso.
- O resultado depende do preço usado. Pela [tabela oficial](https://platform.claude.com/docs/en/about-claude/pricing)
  lida em 2026-12-30, o preço de API por turno cai 30% se os dois lados forem Sonnet 5 (leitura de cache a 0,1x), cai 18% se
  forem Opus 5.6 (0,05x) e **sobe 12%** com os modelos usados de verdade. Preço de API não é a cota do plano, cuja fórmula não é pública.
- Parte das regras já existia no fim da primeira janela, e parte do trabalho foi para subagentes.
- O Claude Code apaga transcripts com mais de 30 dias por padrão (`cleanupPeriodDays`), então de meados de
  setembro ao fim de novembro só restam pedaços, que ficaram fora. O gráfico de "Onde a cota vai" é de 22/09 a 22/10
  e não pode mais ser refeito.

**O que ainda dá para melhorar:** as retomadas frias pesam mais do que antes, e metade do gasto agora está em
subagentes. Conferir o `subagentPromptCacheTtl` (1 h custa mais que os 5 min padrão) é o primeiro passo.
