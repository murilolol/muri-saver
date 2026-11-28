# Instalação

<p>
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A518-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js >= 18" />
  <img src="https://img.shields.io/badge/Python-3-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3" />
  <img src="https://img.shields.io/badge/macOS_%7C_Linux_%7C_Windows-cross--platform-555?style=flat-square" alt="Cross-platform" />
  <img src="https://img.shields.io/badge/tempo-~10min-blue?style=flat-square" alt="~10 minutos" />
</p>

> [!TIP]
> Tem uma IA à mão (Claude Code, Codex, Antigravity...)? É bem mais rápido
> mandar o link deste repositório pra ela e pedir pra instalar — o runbook
> completo, autônomo e que detecta o sistema operacional sozinho está em
> **[`INSTALL-AI.md`](./INSTALL-AI.md)**. Este documento aqui é a versão pra
> fazer manualmente, ou pra revisar o que a IA vai fazer antes de deixar ela
> rodar.

## Checklist

- [ ] [Pré-requisitos](#pré-requisitos) instalados
- [ ] [Passo 1](#passo-1--instalar-a-skill-os-hooks-e-o-claudemd) — skill, hooks e `CLAUDE.md`
- [ ] [Passo 2](#passo-2--instalar-e-configurar-o-ai-memory) — `ai-memory`
- [ ] [Passo 3](#passo-3--conectar-o-mcp-ai-memory--obsidian) — MCP (`ai-memory` + Obsidian)
- [ ] [Passo 4](#passo-4--verificar-tudo) — `bin/doctor.mjs`
- [ ] [Passo 5](#passo-5--importar-sessões-antigas-opcional) — importar histórico antigo (opcional)

Depois: [atualizar e remover](#atualizar-e-remover) · deu problema? [`docs/troubleshooting.md`](./docs/troubleshooting.md)

<br>

## Pré-requisitos

| Ferramenta | Por quê | Link |
|---|---|---|
| Node.js ≥ 18 | Roda os hooks (`.mjs`) e o instalador (`bin/`) | [nodejs.org](https://nodejs.org) |
| Python 3 | Roda `scripts/statusline.py`, `scripts/usage-status.py`, `scripts/muri-economy-report.py` e o hook `hooks/guarda-contexto.py` | já vem no macOS/Linux; [python.org](https://python.org) no Windows |
| [Claude Code](https://claude.com/claude-code) | O client que carrega a skill, os hooks e o `CLAUDE.md` | — |
| [ai-memory](https://github.com/akitaonrails/ai-memory) | Memória persistente cross-sessão (ver [o que é, no INSTALL-AI](./INSTALL-AI.md#3-ai-memory-memória-persistente)) | binário próprio, instalado à parte; testado com a 3.2.x |
| [Obsidian](https://obsidian.md) | Onde o vault de registro humano-legível vive | opcional, mas recomendado |

<br>

## Passo 1 — Instalar a skill, os hooks e o `CLAUDE.md`

```bash
git clone https://github.com/murilolol/muri-saver.git
cd muri-saver
node bin/install.mjs --dry-run   # revise o que seria feito, nada é escrito ainda
node bin/install.mjs --vault "$HOME/Documents/Obsidian Vault"   # instala (nunca sobrescreve sem backup)
```

Se não quiser Obsidian agora, use `node bin/install.mjs` sem `--vault`.
O registro no vault ficará inativo; você pode ativá-lo depois com
`node bin/install.mjs --update --vault "<caminho>"`. Se já instalou com um
vault, `--update` preserva essa configuração.

Sem clonar: `npx github:murilolol/muri-saver install --vault "..."` faz o
mesmo direto do GitHub. Na primeira instalação, num terminal, o instalador faz
até cinco perguntas rápidas (plano do Claude se a detecção falhar, agentes detectados,
se a narrativa pode usar LLM externo, skills companheiras); Enter aceita a opção 1 e
`--yes` pula tudo.

Isso copia a skill `muri-saver` (e `grill-me`) pra `~/.agents/skills/` e pra
`~/.claude/skills/` (a única pasta que o Claude Code carrega), os
hooks pra `~/.claude/hooks/`, os scripts pra `~/.claude/scripts/`, mescla os
hooks `SessionStart`, `Stop`, `SessionEnd`, `UserPromptSubmit` (guarda de
contexto) e `Notification` no seu `~/.claude/settings.json`, cria
`~/.claude/CLAUDE.md` a partir do template (só se você ainda não tiver um) e
grava tudo que fez em `~/.claude/muri-saver.json` — vault, fuso, alias e um
manifesto com o hash de cada arquivo. É esse arquivo que os hooks leem pra
saber onde gravar.

> [!TIP]
> O fuso dos nomes de arquivo é o do seu sistema. Pra fixar outro, use
> `--timezone America/Sao_Paulo` (qualquer nome IANA).

### 🏷️ Personalize com o seu nome (`--alias`)

Quer usar `mendes-saver`, `lucas-saver` ou só `lucas` em vez de `muri-saver`?
Passe `--alias`:

```bash
node bin/install.mjs --alias mendes-saver --author-name Mendes
```

Isso renomeia a skill, o `CLAUDE.md`/`GEMINI.md`/`AGENTS.md` e todos os
gatilhos de ativação — `"mendes saver"`, `"mendes-saver"`, `"/mendes-saver"` —
mantendo `"muri-saver"`/`"muri saver"` funcionando como alias alternativo
herdado do padrão original. Sem `--alias`, o padrão continua sendo
estritamente `muri-saver`.

### 🌐 Multi-agente (`--with-codex`, `--with-antigravity`, `--with-all`)

Além do Claude Code (sempre instalado), o instalador também configura
Antigravity/Gemini CLI e Codex CLI:

```bash
node bin/install.mjs --with-antigravity   # GEMINI.md + skill em ~/.gemini/
node bin/install.mjs --with-codex         # AGENTS.md + hook em ~/.codex/
node bin/install.mjs --with-all           # os três de uma vez
```

> [!NOTE]
> Sem essas flags, o instalador ainda detecta sozinho se `~/.gemini` ou
> `~/.codex` já existem (sinal de que você já usa aquele agente) e configura
> automaticamente mesmo assim — as flags só forçam a instalação quando a pasta
> ainda não existe.

<details>
<summary><strong>Ver todas as flags de <code>bin/install.mjs</code></strong></summary>

| Flag | O que faz |
|---|---|
| `--dry-run` | Simula, não escreve nada (flag desconhecida aqui só gera aviso; sem `--dry-run`, ela para a instalação com erro) |
| `--alias <nome>` / `--skill-name <nome>` | Renomeia a skill e os gatilhos de ativação |
| `--author-name <nome>` | Cosmético, aparece no log da instalação |
| `--vault "<caminho>"` | Vault usado pelos hooks e pelo ingestor (também cria a estrutura de pastas) |
| `--timezone <IANA>` | Fuso dos nomes de arquivo e diários (padrão: o do sistema) |
| `--update` | Reinstala reaproveitando o `muri-saver.json` salvo |
| `--uninstall` | Remove o que foi instalado (o que você editou fica) |
| `--with-codex` | Força suporte a Codex CLI mesmo sem `~/.codex` detectado |
| `--with-antigravity` | Força suporte a Antigravity mesmo sem `~/.gemini` detectado |
| `--with-all` | Os dois acima de uma vez |
| `--with-companion-skills` | Instala `find-skills`/`tdd`/`prototype`/`grill-with-docs`/`grilling`/`domain-modeling` via `npx skills add` (CLI com versão fixa, ver [skills-companion](docs/skills-companion.md#versão-fixa-do-cli)) |
| `--skip-claude-md` | Pula a criação do `CLAUDE.md` |
| `--language <tag>` | Idioma das narrativas do vault (padrão `pt-BR`) |
| `--plan <perfil>` | Perfil do plano do Claude: `pro`, `max`, `ultra`, `team`, `enterprise`, `api` ou `auto`; também `5x`/`20x` (padrão: o salvo, ou o detectado) |
| `--gemini-plan <nome>` | Plano do Gemini/Antigravity (texto livre); só grava no `muri-saver.json` e o `doctor` exibe |
| `--with-guard` / `--no-guard` | Opt-in: instala (ou desliga) o guarda-destrutivo, um `PreToolUse` de Bash só no Claude Code que nega `rm` recursivo com `-f`, `git push` forçado, `git reset --hard` e parecidos. Com o seu OK, repita o comando com o prefixo `MURI_OK=1`. Freio contra acidente, não fronteira de segurança. O `--update` mantém |
| `--no-codex` / `--no-antigravity` | Não configura o agente mesmo detectado; fica em `declined` no `muri-saver.json` e o `--update` respeita (`--with-codex`/`--with-antigravity` desfazem). Hooks já instalados ficam: use `--uninstall` |
| `--yes` | Não pergunta nada e usa os padrões (também `MURI_SAVER_NO_PROMPT=1`). Na primeira instalação, num terminal, sem `--yes`, o instalador pergunta o que não veio por flag |
| `--apply-compact` | Grava o `autoCompactWindow` do perfil no `settings.json`, só se você não tiver um |
| `--narrative-chain <lista>` | Modelos da narrativa do vault (`off` = só dump local) — [docs/llm-chain.md](./docs/llm-chain.md) |
| `--ai-memory-chain <lista>` | Modelos que o shim oferece ao ai-memory |
| `--llm-key-file <caminho>` | Arquivo `KEY=valor` com a `GEMINI_API_KEY` (a chave nunca é copiada) |
| `--with-jobs` / `--jobs <lista\|all>` / `--no-jobs` | Jobs de fundo no agendador do SO — [docs/background-jobs.md](./docs/background-jobs.md) |
| `--claude-dir`, `--skills-dir`, `--codex-dir`, `--gemini-dir` | Sobrescrevem os diretórios de destino (raramente necessário) |

Detalhes de uso de cada uma em
[`INSTALL-AI.md`](./INSTALL-AI.md#2-clonar-e-rodar-o-instalador).
</details>

<br>

## Passo 2 — Instalar e configurar o `ai-memory`

O `ai-memory` é a peça que dá memória persistente cross-sessão a este setup
— ver a explicação completa de [o que é e por que ele importa no
INSTALL-AI](./INSTALL-AI.md#3-ai-memory-memória-persistente). Siga
[`docs/ai-memory-obsidian-setup.md`](./docs/ai-memory-obsidian-setup.md) pra
instalar o binário, registrar os hooks oficiais dele
(`ai-memory install-hooks`), e ativar o modo session-aware do MCP.

<br>

## Passo 3 — Conectar o MCP (`ai-memory` + Obsidian)

No Claude Code, prefira `ai-memory install-mcp --client claude-code
--session-aware --apply`: ele configura a ponte MCP que identifica a sessão
correta. Para outros clientes sem essa ponte, há um exemplo HTTP em
[`mcp/mcp-servers.example.json`](./mcp/mcp-servers.example.json).
Se escolheu Obsidian, troque `<CAMINHO_ABSOLUTO_DO_VAULT>` em
[`mcp/obsidian.optional.example.json`](./mcp/obsidian.optional.example.json)
e mescle apenas a entrada `obsidian` em `mcpServers`. Preserve as demais
entradas do seu arquivo de configuração.

<br>

## Passo 4 — Verificar tudo

```bash
node bin/doctor.mjs   # use --vault "<caminho-do-seu-vault>" se configurado
```

Confere Node, Python, Claude Code CLI, binário e servidor do `ai-memory`,
hooks registrados, plugin `claude-obsidian`, MCP servers, app Obsidian
instalado, a estrutura de pastas do vault, o alias configurado (padrão ou
customizado) e as sessões brutas/governança de cada agente (Claude
Code/Antigravity/Codex) — tudo numa passada, com `OK`/`AVISO`/`FALHA` por
item.

<br>

## Passo 4b — Cadeia de LLMs e jobs de fundo (opcional, recomendado)

```bash
node bin/cli.mjs llm chain                  # ai-memory consolida pela cadeia de modelos
node bin/cli.mjs llm tune                   # limites recomendados do ai-memory
node bin/install.mjs --update --with-jobs   # sessões ociosas, reprocesso, backfill, relatório
node bin/cli.mjs jobs status
```

A cadeia usa por padrão a API do Gemini (grátis, por modelo) e o `agy`
(Antigravity, cota do plano Google), nunca a cota do Claude. Sem a chave e sem
o `agy`, a narrativa do vault fica desligada sozinha e as notas ficam só com o
dump local. Detalhes em [`docs/llm-chain.md`](./docs/llm-chain.md) e
[`docs/background-jobs.md`](./docs/background-jobs.md).

<br>

## Passo 5 — Importar sessões antigas (opcional)

Já usava Claude Code, Antigravity ou Codex antes de instalar o muri-saver?
O ingestor varre o histórico local de cada um e registra retroativamente no
Obsidian Vault e/ou no `ai-memory` — sem chamar nenhuma LLM (extração 100%
local):

```bash
node bin/ingest-sessions.mjs --all --dry-run   # simulação, veja o que seria importado
node bin/ingest-sessions.mjs --all --limit 20  # importa as 20 sessões mais recentes de cada agente
node bin/ingest-sessions.mjs --all --enrich --enrich-limit 5   # opcional: narrativa + taxonomia via Haiku em até 5 sessões
```

Tem a home de uma máquina antiga num backup? `--source-home /caminho/da/home`
lê as sessões de lá. Detalhes completos (formato de cada fonte, sanitização,
idempotência, custo do `--enrich`) em
[`docs/session-ingestor.md`](./docs/session-ingestor.md).

<br>

## Atualizar e remover

```bash
git pull                              # pega a versão nova do repositório
node bin/install.mjs --update         # reinstala com a config salva (alias, vault, fuso, agentes)
node bin/install.mjs --uninstall      # remove tudo que foi instalado e não editado por você
```

O `--update` atualiza os arquivos de governança que o instalador criou e
você não mexeu; os que você editou ficam como estão. O `--uninstall` move o
que remove pra `~/.claude/muri-saver-backups/<data>/` (pra desfazer é só
copiar de volta) e nunca toca no vault, nos dados do `ai-memory` ou em
skills de terceiros. Instalou uma versão anterior à v2? Rode
`node bin/install.mjs` uma vez antes — isso registra o que já existe.

### Atualizar por canal

| Como você instalou | Como atualizar |
|---|---|
| Instalador (clone) | `git pull` e `node bin/install.mjs --update` |
| Instalador (`npx`) | `npx github:murilolol/muri-saver update`; para fixar uma versão, `npx github:murilolol/muri-saver#vX.Y.Z update` (a tag precisa existir) |
| Só a skill (`npx skills`) | `npx -y skills@1.7.4 update` (o mesmo CLI com que instalou) |
| Plugin do Claude Code | `/plugin marketplace update muri-saver`; o plugin traz as skills (e expõe `bin/` no PATH), os hooks continuam do instalador |
| Plugin do Codex | `codex plugin marketplace upgrade muri-saver` (validado no codex-cli 0.171.0) |

O `--update` mostra "atualizando X -> Y (o que mudou: CHANGELOG.md)" e resume os arquivos de governança seus que não alterou.


<br>

## Skills companheiras (opcional)

`find-skills`, `tdd`, `prototype`, `grill-with-docs`, `grilling`, `domain-modeling`,
`openspec`, `graphify` e `impeccable` não são instaladas por `bin/install.mjs` a menos
que você use `--with-companion-skills` (e mesmo assim, só as 6 primeiras têm
instalação automática confiável). Cada uma, menos `grilling` e `domain-modeling`, tem uma página própria em
[`skills/companion/`](./skills/companion/) explicando o que é, quem fez, e o
comando exato de instalação — índice completo em
[`docs/skills-companion.md`](./docs/skills-companion.md), que também lista
`emil-design-eng` e `taste-skill` (ainda não uso, mas pretendo).

> [!NOTE]
> `grill-me` **não** está nessa lista porque já foi instalada no Passo 1 (é
> vendorizada, sempre acontece). `grill-with-docs` é diferente — uso as duas
> juntas, não uma no lugar da outra; ver a comparação em
> [`docs/skills-companion.md`](./docs/skills-companion.md#grill-me-vs-grill-with-docs--uso-as-duas-pra-situações-diferentes).

<br>

## Documentação de apoio

| | Documento | Conteúdo |
|---|---|---|
| 🧭 | [`docs/architecture.md`](./docs/architecture.md) | Visão geral / por que cada peça existe |
| 🧠 | [`docs/ai-memory-obsidian-setup.md`](./docs/ai-memory-obsidian-setup.md) | `ai-memory` + Obsidian (binário, MCP, marker file) |
| 🧩 | [`docs/skills-companion.md`](./docs/skills-companion.md) | Skills de terceiros que uso e recomendo |
| 📥 | [`docs/session-ingestor.md`](./docs/session-ingestor.md) | Como `bin/ingest-sessions.mjs` importa sessões antigas de cada agente |
| 🩹 | [`docs/troubleshooting.md`](./docs/troubleshooting.md) | Problemas conhecidos e como resolver |
| 🤖 | [`INSTALL-AI.md`](./INSTALL-AI.md) | Runbook completo pra uma IA instalar sozinha |
| 📖 | [`README.md`](./README.md) | Visão geral do projeto e achados reais |
