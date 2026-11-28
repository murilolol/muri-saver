# INSTALL-AI.md — runbook autônomo para a IA que for instalar isto

<p>
  <img src="https://img.shields.io/badge/audi%C3%AAncia-agente_de_IA-6E56CF?style=flat-square" alt="Audiência: agente de IA" />
  <img src="https://img.shields.io/badge/passos-11-blue?style=flat-square" alt="11 passos" />
  <img src="https://img.shields.io/badge/onboarding-%2Fgrill--me-D97757?style=flat-square" alt="Onboarding via /grill-me" />
</p>

> [!IMPORTANT]
> Este arquivo existe pra uma única finalidade: alguém manda o link deste
> repositório pro **próprio agente de IA** (Claude Code, Codex, Antigravity,
> Cursor, o que for) e diz "instala isso pra mim". Você (a IA lendo isto
> agora) deve seguir os passos abaixo **em ordem, executando os comandos
> diretamente**, detectando sozinha o sistema operacional, e só parando para
> perguntar ao usuário nos pontos marcados com ⚠️. Não peça confirmação a
> cada comando — peça só nas decisões que só o usuário pode tomar.

**Passos:** [0. Onboarding `/grill-me`](#0-onboarding-interativo-grill-me--sempre-o-primeiro-passo) ·
[1. Ambiente](#1-detectar-o-ambiente-primeiro-comando-técnico-sempre) ·
[2. Instalador](#2-clonar-e-rodar-o-instalador) ·
[3. ai-memory](#3-ai-memory-memória-persistente) ·
[4. MCP](#4-mcp-servers-ai-memory--obsidian) ·
[5. Plugin](#5-plugin-claude-obsidian-opcional-mas-recomendado) ·
[6. Obsidian](#6-app-obsidian-se-escolhido) ·
[7. Doctor](#7-verificação-automática) ·
[8. Ingestor](#8-importar-sessões-antigas-biningest-sessionsmjs--se-a-resposta-da-pergunta-3-foi-sim) ·
[9. Skills companheiras](#9-skills-companheiras-opcional) ·
[10. Confirmar](#10-reiniciar-e-confirmar)

## 0. Onboarding interativo (`/grill-me`) — sempre o primeiro passo

Antes de alterar a instalação, alinhe decisões ainda pendentes. Reutilize
respostas e autorização já fornecidas. **Não pergunte item por item em texto corrido** — dispare uma
bateria de perguntas usando a ferramenta nativa de formulário/modal do seu
harness:

- No **Claude Code**: `AskUserQuestion`.
- No **Antigravity**: `ask_question`.
- No **Codex**: use a ferramenta nativa de perguntas disponível, respeitando
  o modo e o schema; use a interface assíncrona quando exposta.
- Sem uma interface nativa, faça perguntas claras no formato suportado.
  Reutilize respostas e autorização já dadas; não invente preferências.

Antes de perguntar, descubra o fuso do sistema (vai pro resumo, sem pergunta):

```bash
node -e "console.log(Intl.DateTimeFormat().resolvedOptions().timeZone)"
```

O plano do Claude (vira a opção recomendada da pergunta 6) o instalador detecta
sozinho, e o `--dry-run` do Passo 2 mostra o resultado na linha `Plano:`; leia só
essa linha. **Não rode `claude auth status` nem `claude auth status --text`**:
a saída traz o e-mail e a organização do usuário. Nunca repita no chat, no
resumo nem em log os campos de identidade (e-mail, organização, nome da conta).

Desde 30/10/2026, o antigo Max 5x se chama Max e o antigo Max 20x se chama
Ultra (os apelidos `5x` e `20x` valem em `--plan`). Login por chave de API vira
`api`. Sem resposta clara, não chute: a opção recomendada passa a ser "Não sei".
Sem `--plan`, o instalador grava `auto` quando nada responde.

Num terminal interativo, a primeira instalação roda um assistente que pergunta
sozinho o que não veio por flag. Como você já fez estas perguntas ao usuário,
**passe sempre `--yes`** no Passo 2 para ele não perguntar de novo (sem TTY ele
já não pergunta).

Faça estas 9 perguntas no estilo da skill `grill-me` (com as opções sugeridas
entre parênteses; a opção recomendada vem primeiro):

1. **Identidade da skill**: "Você quer manter o nome padrão `muri-saver` ou
   personalizar (ex: `mendes-saver`, `lucas-saver`, `dev-saver`, ou só um
   nome como `lucas`)?" — (Recomendado: manter `muri-saver` se for a
   primeira vez usando; personalizar se o usuário já se identificou pelo
   nome/apelido na conversa.)
2. **Agentes usados nesta máquina**: "Quais IAs de código você usa aqui?"
   (multi-seleção: Claude Code / Antigravity (Google AGY / Gemini CLI) /
   Codex CLI / mais de um).
3. **Ingestão retroativa**: "Quer que eu importe as sessões antigas dessas
   IAs (que já existem na sua máquina) pro Obsidian Vault e/ou pro
   `ai-memory` agora, ou só configurar a governança daqui pra frente?" —
   opções: importar sem LLM (Recomendado, grátis, com `--dry-run` primeiro) /
   importar e enriquecer as N sessões mais recentes com narrativa via Haiku
   (`--enrich`, custa centavos por sessão da cota do usuário) / não importar.
4. **Obsidian opcional**: "Quer registrar sessões num vault do Obsidian?"
   Se sim, pergunte o caminho do vault existente ou sugira
   `~/Documents/Obsidian Vault`. Se não, instale sem `--vault`.
5. **Skills companheiras**: "Quer instalar também as skills companheiras
   recomendadas (`find-skills`, `tdd`, `prototype`, `grill-with-docs`, `grilling`
   e `domain-modeling`)?" — (Recomendado: sim, elas ajudam com descoberta de
   skills, TDD, prototipagem e entrevistas — mas nenhuma é obrigatória pro
   muri-saver funcionar.)
6. **Plano** (header `Plano`): "Qual plano do Claude você usa nesta máquina?
   Ele decide quando o muri-saver sugere compactar e abrir sessão nova." —
   opções: `Detectado: <plano> (Recomendado)` (sem detecção,
   `Não sei, usar o padrão (Recomendado)`, que grava `auto`) /
   `Pro / Team Standard` / `Max (antigo Max 5x) / Team Premium` /
   `Ultra (antigo Max 20x)`. A opção igual à detectada sai da lista. "API" ou
   "Enterprise" em texto livre gravam `api` ou `enterprise`. O plano do Codex
   (ChatGPT) e o do Gemini/Antigravity não entram aqui: o `doctor` só exibe o do
   Codex (lido dos rollouts) e o do Gemini é o que você passar em `--gemini-plan`.
7. **Compactar em** (header `Compactar`; só se o plano tiver perfil, ou seja,
   não for `auto`, e o modelo tiver janela de 1M): mostre antes o valor que
   vale hoje, nesta ordem: a variável `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, o
   `modelSettings.<modelo>.autoCompactWindow` e o `autoCompactWindow` do
   `~/.claude/settings.json`; sem nenhum, vale o padrão do Claude Code, perto
   de 967k. "A janela vem do modelo; o perfil do seu plano sugere compactar em
   `<N>k`. Gravo esse valor?" — opções: `Só se eu não tiver um (Recomendado)` /
   `Não mexer`. O instalador nunca troca um valor seu: quem quiser o do perfil
   apaga o próprio e roda de novo.
8. **Modelos para narrativa e memória** (só se houver vault ou ai-memory):
   "Qual cota usar para escrever as narrativas e consolidar a memória?" —
   opções: Google (Recomendado: `agy` e/ou `GEMINI_API_KEY`, nunca a cota do
   Claude) / modelo local ou OpenRouter (`openai:` com `llm.openai.baseUrl`) /
   Claude Haiku (gasta a cota do Claude) / só dump local (nada do
   transcript vai a LLM externo; sem narrativa nem consolidação). Nunca peça para o usuário colar a chave na conversa: peça o
   caminho de um arquivo `KEY=valor` (`--llm-key-file`) ou que ele exporte a
   variável no próprio shell.
9. **Jobs de fundo**: "Registro os jobs de fundo no agendador do sistema?"
   (multi-seleção: recomendados (Recomendado) / shim do ai-memory como serviço /
   nenhum). Explique em uma linha: encerram sessões ociosas, refazem sessões
   que ficaram sem cota, dão narrativa a notas antigas e geram o relatório
   semanal; os de fila se desativam sozinhos.

No resumo das respostas, mostre também o fuso detectado. Se o usuário
corrigir, passe `--timezone <nome IANA>` (ex: `America/Sao_Paulo`) no passo 2.

Com as respostas em mãos, os passos abaixo já te dizem exatamente qual flag
usar pra cada resposta — não precisa adivinhar.

Perguntas 6 e 7 viram flags do passo 2:

| Resposta | Flag |
|---|---|
| Detectado / Não sei | `--plan <detectado>` / `--plan auto` |
| Pro / Team Standard | `--plan pro` / `--plan team` |
| Max (antigo Max 5x) / Team Premium | `--plan max` (ou `--plan 5x`) |
| Ultra (antigo Max 20x) | `--plan ultra` (ou `--plan 20x`) |
| API / Enterprise | `--plan api` / `--plan enterprise` |
| Compactar: só se eu não tiver um | `--apply-compact` |
| Compactar: não mexer | nada |

Mapeamento das perguntas 8 e 9 para comandos (depois do passo 2):

| Resposta | Comando |
|---|---|
| Google | `node bin/cli.mjs llm chain` e, se houver chave em arquivo, `node bin/install.mjs --update --llm-key-file <caminho>` |
| Local/OpenRouter | editar `llm.openai` e `llm.narrative`/`llm.aiMemory` no `~/.claude/muri-saver.json` (ver docs/llm-chain.md), depois `node bin/cli.mjs llm chain` |
| Claude Haiku | `node bin/install.mjs --update --narrative-chain claude:claude-haiku-4-5` |
| Só dump local, sem LLM externo | `node bin/install.mjs --update --narrative-chain off` |
| Jobs recomendados | `node bin/install.mjs --update --with-jobs` |
| Shim como serviço | `node bin/cli.mjs jobs install llm-shim` |

Depois rode `node bin/cli.mjs llm tune` (com o OK do usuário: edita o
`config.toml` do ai-memory, com backup) e confira tudo com `node bin/doctor.mjs`.

## 1. Detectar o ambiente (primeiro comando técnico, sempre)

```bash
node -e "console.log(process.platform, process.arch, require('os').homedir())"
```

Isso te dá os três fatos que decidem todo o resto: `darwin` (macOS), `linux`
ou `win32` (Windows), e o caminho da home. **Todo o resto deste guia usa
caminhos relativos à home** (`~/.claude`, `~/.agents/skills`, etc.) — eles
funcionam nos três sistemas porque `bin/install.mjs`, `bin/doctor.mjs` e
`bin/ingest-sessions.mjs` resolvem isso sozinhos via `os.homedir()`/`path.join()`,
nunca com `/` ou `\` hardcoded. Você não precisa adaptar comandos manualmente
por SO, exceto onde este documento diz explicitamente o contrário (ex: onde o
Obsidian instala o app).

Depois, confirme os pré-requisitos:

```bash
node --version    # precisa ser >= 18
python3 --version # ou "python --version" no Windows, se "python3" não existir
claude --version  # Claude Code CLI
```

> [!WARNING]
> **Se Node ou Python não existirem**: pare e avise o usuário — não tente
> instalar runtimes de sistema sozinha sem confirmação explícita. Se
> `python3` não existir mas `python` (ou `py`) existir, comum no Windows, siga
> em frente: o instalador grava no `settings.json` o nome que respondeu.

## 2. Clonar e rodar o instalador

```bash
git clone https://github.com/murilolol/muri-saver.git
cd muri-saver
node bin/install.mjs --dry-run
```

Leia a saída do `--dry-run` (lista cada arquivo que seria copiado/mesclado —
nada é escrito ainda). Depois rode de verdade, **traduzindo as respostas do
Passo 0 em flags**:

Comece com `node bin/install.mjs --yes --plan <perfil-da-pergunta-6>` e acrescente
somente as flags escolhidas: `--apply-compact` (pergunta 7), `--timezone`
(se o usuário corrigiu o fuso), `--alias`, `--author-name`, `--with-antigravity`,
`--with-codex`, `--vault` e `--with-companion-skills`. Use `--with-all` para
Claude Code, Antigravity e Codex juntos; `--no-codex`/`--no-antigravity` recusam
um agente detectado (fica em `declined` no `muri-saver.json` e o `--update` respeita).
`--gemini-plan <nome>` registra o plano do Gemini/Antigravity, só para exibição.
O guarda-destrutivo é opt-in: só com `--with-guard`, e só se o usuário pedir (veja
abaixo). O mesmo comando em uma linha funciona em bash, zsh e PowerShell.

> [!IMPORTANT]
> Se a pessoa escolher Obsidian, passe `--vault` explicitamente: é esse caminho
> que vai pro `~/.claude/muri-saver.json`. Sem ele, os hooks do vault ficam
> inativos; `--update --vault "<caminho>"` ativa depois. Se o `doctor` disser
> que o `muri-saver.json` não existe mas o resto
> do muri-saver já está instalado (instalação anterior à v2), rodar este
> comando uma vez registra tudo — nas próximas vezes, `node bin/install.mjs --update`
> basta.

Isso, sozinho:
- copia `skills/muri-saver/SKILL.md` (com o alias aplicado, se algum foi
  pedido) e `skills/grill-me/SKILL.md` → `~/.agents/skills/<alias>/SKILL.md`
  e `~/.agents/skills/grill-me/SKILL.md`, e a mesma coisa em `~/.claude/skills/`
  (o Claude Code só carrega skills de lá; uma `grill-me` de outro autor que já
  esteja em `~/.claude/skills/` fica)
- copia `hooks/*.mjs` e `hooks/guarda-contexto.py` → `~/.claude/hooks/`
- copia `scripts/*` → `~/.claude/scripts/` (com permissão de execução)
- mescla os hooks `SessionStart`/`Stop`/`SessionEnd`/`UserPromptSubmit`/`Notification` + `statusLine` em
  `~/.claude/settings.json` (faz backup do arquivo original primeiro)
- cria `~/.claude/CLAUDE.md` a partir do template **só se ainda não existir**
- com `--with-antigravity`: cria `~/.gemini/GEMINI.md`, copia a skill pra
  `~/.gemini/config/skills/<alias>/`, mescla `~/.gemini/config/hooks.json`
- com `--with-codex`: cria `~/.codex/AGENTS.md`, copia o hook Codex, mescla
  `~/.codex/hooks.json`
- com `--with-all`: os dois acima de uma vez
- com `--with-guard` (opt-in, só Claude Code): copia `hooks/guarda-destrutivo.py` e
  registra um `PreToolUse` de Bash que nega `rm` recursivo com `-f`, `git push` forçado,
  `git reset --hard`, `git clean -f`, `git branch -D` e parecidos. É um freio contra
  acidente, não uma fronteira de segurança: aprovado pelo usuário, o comando é repetido
  com o prefixo `MURI_OK=1`. `--no-guard` desliga

Flags de diretório pra testes/instalações não-padrão (raramente necessárias):
`--claude-dir`, `--skills-dir`, `--codex-dir`, `--gemini-dir`.

> [!WARNING]
> **Se `~/.claude/CLAUDE.md` (ou `~/.gemini/GEMINI.md`/`~/.codex/AGENTS.md`)
> já existir**: o instalador avisa e não sobrescreve (você vai ver o AVISO na
> saída). Pergunte ao usuário se ele quer que você faça o merge seção por
> seção com o template correspondente em
> `claude-config/`/`antigravity-config/`/`codex-config/`, ou se prefere
> manter o dele como está.

## 3. `ai-memory` (memória persistente)

**O que é, antes de instalar:** [ai-memory](https://github.com/akitaonrails/ai-memory)
é um servidor de memória de longo prazo pra agentes de IA coding, criado por
[Fabio Akita](https://github.com/akitaonrails) (MIT, Rust, 8k+ estrelas). Ele
resolve o problema de cada agente/máquina ter sua própria memória isolada:
20+ harnesses (Claude Code, Codex, Cursor, Gemini CLI...) podem alimentar a
mesma memória compartilhada, guardada como wiki markdown versionada
(indexada em SQLite/FTS5), com captura automática via hooks e handoff real
entre sessões — sem exigir nenhuma chamada de LLM no caminho padrão. Se o
usuário perguntar "o que é isso", essa é a explicação; detalhes completos em
[`docs/ai-memory-obsidian-setup.md`](./docs/ai-memory-obsidian-setup.md).

Isto **não** é instalado pelo `bin/install.mjs` de propósito — é um projeto
externo com seu próprio instalador. Siga
**[`docs/ai-memory-obsidian-setup.md`](./docs/ai-memory-obsidian-setup.md)**
na íntegra. Resumo do que você vai fazer lá:

1. Instalar o binário `ai-memory` (<https://github.com/akitaonrails/ai-memory>).
2. `ai-memory install-hooks --agent claude-code --apply`
3. `ai-memory install-mcp --client claude-code --session-aware --apply`
4. Opcional: configurar um provedor de LLM pra consolidação rica.
   Consulte a documentação da versão instalada e `ai-memory llm-test --help`
   antes de configurar o provedor. Preserve as credenciais existentes e não
   publique tokens ou chaves.

## 4. MCP servers (`ai-memory` + Obsidian)

O `ai-memory install-mcp --client claude-code --session-aware --apply` do passo
anterior já configura o MCP do Claude Code. Não substitua essa ponte por
HTTP estático. O exemplo HTTP em
[`mcp/mcp-servers.example.json`](./mcp/mcp-servers.example.json) serve a
outros clientes sem ponte session-aware.

Se a pessoa escolheu Obsidian, abra
[`mcp/obsidian.optional.example.json`](./mcp/obsidian.optional.example.json)
e troque `<CAMINHO_ABSOLUTO_DO_VAULT>` pelo caminho absoluto real (resposta
da pergunta 4). Depois:

1. Leia `~/.claude.json` inteiro.
2. Localize (ou crie) a chave `mcpServers`.
3. Adicione apenas a entrada `obsidian` do exemplo **sem tocar em nenhuma
   outra entrada existente**, inclusive a ponte `ai-memory` já configurada.
4. Escreva o arquivo de volta.

> [!CAUTION]
> **Se `~/.claude.json` já tiver outros MCP servers com credenciais (API
> keys, tokens em `env`)**: nunca as edite, nunca as imprima no chat, nunca
> as copie pra nenhum arquivo deste repositório ou de qualquer lugar.

## 5. Plugin `claude-obsidian` (opcional, mas recomendado)

Dá os comandos `/wiki`, `/save`, canvas, etc. dentro do Claude Code. Se
`bin/doctor.mjs` (passo 7) reportar que ele não está habilitado:

```
/plugin marketplace add AgriciDaniel/claude-obsidian
/plugin install claude-obsidian@agricidaniel-claude-obsidian
```

(Nomes exatos podem variar por versão do Claude Code — se o comando falhar,
use `/plugin` sem argumento pra abrir o menu interativo e procure por
"claude-obsidian".)

## 6. App Obsidian (se escolhido)

Se a pessoa escolheu Obsidian e `bin/doctor.mjs` reportar que o app não foi encontrado, baixe em
<https://obsidian.md> — instalador nativo pra macOS/Windows/Linux. Depois de
instalado, abra o app pelo menos uma vez e aponte pro vault que você criou no
Passo 2 (`--vault`) ou pro vault existente do usuário.

## 7. Verificação automática

```bash
node bin/doctor.mjs          # ou: --vault "<caminho-do-vault>" se configurado
```

Isso substitui checar item por item manualmente — o script já detecta o SO e
reporta `OK` / `AVISO` / `FALHA` para: Node, Python, Claude Code CLI, binário
(com a versão), schema do SQLite e servidor do `ai-memory` (sem o binário, é só
`AVISO`: ele é opcional), aim-guard nos hooks do Antigravity, hooks registrados em `settings.json`, plugin
`claude-obsidian`, MCP servers em `~/.claude.json`, app Obsidian instalado, a
estrutura de pastas do vault, o alias configurado (padrão ou customizado), o perfil de plano (salvo e detectado), as
sessões brutas + governança de cada agente (Claude Code/Antigravity/Codex), e
a presença do ingestor. O guarda-destrutivo desligado aparece como `INFO` (é opt-in), e o plano
do Codex e o do Gemini, quando existem, aparecem só como informação. Trate cada `FALHA` como bloqueante e cada `AVISO`
como algo a mencionar pro usuário mas não necessariamente resolver sozinha.

Se `bin/doctor.mjs` reportar `FALHA` em algo, volte pra seção correspondente
deste documento antes de seguir em frente.

## 8. Importar sessões antigas (`bin/ingest-sessions.mjs`) — se a resposta da pergunta 3 foi sim

```bash
node bin/ingest-sessions.mjs --all --dry-run
```

Revise a saída com o usuário (quantas sessões por agente, desde quando) antes
de rodar de verdade. Sugestões de flag conforme o volume:

```bash
# Importação completa
node bin/ingest-sessions.mjs --all

# Só as N sessões mais recentes por agente (bom pra primeira importação de teste)
node bin/ingest-sessions.mjs --all --limit 20

# Só a partir de uma data
node bin/ingest-sessions.mjs --all --since 2026-09-01
```

Por padrão isso nunca chama LLM nenhuma (extração 100% local — ver
[`docs/session-ingestor.md`](./docs/session-ingestor.md) pro porquê) e é
idempotente: rodar de novo não duplica nada já importado.

Variações conforme a resposta da pergunta 3 e a situação do usuário:

```bash
# Enriquecer as sessões mais recentes com narrativa + taxonomia (Haiku, opt-in)
node bin/ingest-sessions.mjs --all --enrich --enrich-limit 5

# Sessões de uma máquina antiga copiadas pra um backup
node bin/ingest-sessions.mjs --all --source-home "/caminho/da/home/antiga"

# Export do Claude Desktop/Web
node bin/ingest-sessions.mjs --file "/caminho/conversations.json"
```

> [!WARNING]
> `--enrich` gasta cota do usuário (uma chamada Haiku por sessão, teto de
> US$ 0,20 cada). Só use se ele escolheu isso na pergunta 3, e respeite o
> número de sessões que ele aceitou.

## 9. Skills companheiras (opcional)

Se você rodou `bin/install.mjs --with-companion-skills` no Passo 2,
`find-skills`, `tdd`, `prototype`, `grill-with-docs`, `grilling` e
`domain-modeling` já foram instaladas.

> [!NOTE]
> **Não confunda `grill-me` com `grill-with-docs`**: `grill-me` já foi
> copiada no Passo 2 (é vendorizada, sempre acontece, nenhuma flag
> necessária) — é o padrão do dia a dia (e é ela que você já está usando pro
> onboarding do Passo 0). `grill-with-docs` é o upgrade opcional daqui
> (passo 9), só pra quando a entrevista precisa virar ADR/glossário
> permanente. As duas ficam instaladas ao mesmo tempo, uma não substitui a
> outra — comparação completa em
> [`docs/skills-companion.md`](./docs/skills-companion.md#grill-me-vs-grill-with-docs--uso-as-duas-pra-situações-diferentes).

Cada skill (instalada ou não) tem uma página própria em
[`skills/companion/<nome>/README.md`](./skills/companion/) — com o que ela
faz, o autor, quando usar e o comando de instalação. Se o usuário perguntar
sobre alguma delas, leia a página correspondente antes de responder, em vez
de inventar a descrição. Índice geral em
[`docs/skills-companion.md`](./docs/skills-companion.md) — são todas de
terceiros, mantidas fora deste repositório de propósito (nunca vendorize o
conteúdo delas aqui).

## 10. Reiniciar e confirmar

Peça pro usuário reiniciar o Claude Code (`/exit` e abrir de novo — e
Antigravity/Codex, se instalados) pra carregar `CLAUDE.md`/`GEMINI.md`/`AGENTS.md`,
as skills e os hooks novos. **No Codex**, ele precisa abrir o `codex` e aprovar os
hooks do muri-saver em `/hooks`: sem a aprovação eles não rodam. Depois, confirme com ele:

1. Digitar o gatilho da skill (ex: `muri saver`, ou o alias escolhido no
   Passo 0) numa conversa nova — o agente deve confirmar a ativação do modo.
2. Terminar essa sessão de teste e checar se apareceu uma entrada nova em
   `<vault>/dailies/Daily-YYYY-MM-DD.md` e em `<vault>/claude/sessions/`
   (ou `<vault>/antigravity/sessions/`/`<vault>/codex/sessions/`, conforme o
   agente testado).

Se os dois funcionarem, a instalação está completa. Rode
`node bin/doctor.mjs` de novo a qualquer momento pra confirmar o estado geral —
ele é 100% leitura, seguro de rodar quantas vezes quiser.

Diga ao usuário, no fim, os dois comandos de manutenção:
`node bin/install.mjs --update` (depois de `git pull`) e
`node bin/install.mjs --uninstall` (remove só o que não foi editado, com
backup). Se algo falhar em qualquer passo, consulte
[`docs/troubleshooting.md`](./docs/troubleshooting.md) antes de improvisar.
