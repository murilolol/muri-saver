<!-- gerado:banner -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/banner-escuro.svg">
  <img src="assets/readme/banner-claro.svg" width="100%" alt="muri-saver · Menos cota, nenhum contexto perdido e um diário de tudo. 3 agentes, 3 plataformas, 0 dependências, 167 testes.">
</picture>
<!-- /gerado:banner -->

<p align="center">
  <b>Português</b> &nbsp;·&nbsp; <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="#instalar">Instalar</a> &nbsp;·&nbsp;
  <a href="docs/architecture.md">Arquitetura</a> &nbsp;·&nbsp;
  <a href="docs/llm-chain.md">Cadeia de LLMs</a> &nbsp;·&nbsp;
  <a href="docs/vault-live-notes.md">Nota viva</a> &nbsp;·&nbsp;
  <a href="docs/reference.md">Referência</a> &nbsp;·&nbsp;
  <a href="CHANGELOG.md">Versões</a>
</p>

Kit de governança, memória e registro para agentes de código. Gasta menos cota, não deixa o contexto evaporar entre sessões e transforma cada sessão numa nota legível no Obsidian. O **Claude Code** recebe o conjunto completo; o **Codex** e o **Antigravity** recebem a governança, as skills e a nota viva ([matriz por agente e sistema](docs/agents.md)). Roda em macOS, Linux e Windows, com um instalador em Node e nenhuma dependência.

**Instalar em 1 minuto.** Precisa de Node 18+ e Python 3; ai-memory e Obsidian são opcionais; 0 dependências npm.

```bash
npx github:murilolol/muri-saver install && npx github:murilolol/muri-saver doctor
```

Isso instala no Claude Code e também no Codex e no Antigravity se `~/.codex` ou `~/.gemini` existir (recuse com `--no-codex`/`--no-antigravity`), **mescla** as suas configs e faz backup do que sobrescrever. Quer ver antes? Acrescente `--dry-run` (não escreve nada); `--with-all` força os três. Opções e próximos passos em [Instalar](#instalar).

> [!NOTE]
> Os números deste README vêm do uso real do autor e servem de diagnóstico, não de benchmark. Meça a sua rotina com `node bin/cli.mjs report` e `node bin/cli.mjs audit`. As capturas do vault usam dados fictícios de [`examples/vault/`](examples/vault/).

## Por que existe

Quem usa agente de código todo dia esbarra em três problemas: a **cota acaba** sem você entender por quê, o **contexto evapora** entre sessões e não sobra **nenhum registro legível** do que foi feito.

O muri-saver nasceu de auditar transcripts reais. Uma sessão sozinha gastou 2,1 bilhões de tokens de cache em 42 horas; um arquivo foi relido 54 vezes na mesma sessão; a automação de navegador tirou 501 screenshots onde 3 leituras de texto bastavam. Cada regra do kit responde a um desses achados, e o resto roda sozinho em hooks, sem você precisar lembrar.

## Em 77 segundos
<a id="em-90-segundos"></a>

https://github.com/user-attachments/assets/2539e5ed-4393-4391-82ba-e5e1eb926f9a

<sub><b>Ligue o som:</b> o vídeo é narrado e o player do GitHub começa mudo. Se não carregar, <a href="https://github.com/user-attachments/assets/2539e5ed-4393-4391-82ba-e5e1eb926f9a">abra o vídeo</a>. Telas do terminal real com um projeto fictício; os números vêm do uso real do autor (<a href="assets/readme/dados.json">fonte</a>).</sub>

<details>
<summary>Transcrição</summary>

Seu Claude acaba o limite rápido demais? Não é você que pede muito. É a conversa que incha sem você ver.

Medi trinta dias do meu uso. Uma sessão durou 42 horas. Um arquivo foi relido 54 vezes. E 71% do gasto veio de conversas gigantes.

Por isso eu criei o muri-saver: um kit que deixa o Claude Code mais leve, mais barato e com memória.

Primeiro, ele mostra o problema: a barra de status muda de cor conforme a conversa cresce. Voltou depois de uma hora? O guarda de contexto avisa antes de você pagar caro. E o `/compact` transforma 200 mil tokens em 30 mil.

Mas enxugar não pode apagar o que importa. O ai-memory grava as decisões de cada sessão, e a próxima começa de onde a outra parou. Sem reexplicar nada.

O Claude vira o coordenador. Pesquisa, leitura e revisão vão pro Gemini e pro Codex, na cota deles. O seu limite fica pro que só o Claude faz bem.

E tudo fica registrado: cada sessão vira uma nota no Obsidian, e o diário se escreve sozinho.

Menos tokens, menos custo, e um Claude que lembra. O muri-saver é grátis e de código aberto. Link na tela. Me segue: @muriloodev.

</details>

<table>
  <tr>
    <td width="33%"><img src="assets/video/statusline.jpg" alt="Status line em 218k de 1M, no vermelho, sugerindo /clear"><br><sub><b>Status line:</b> muda de cor conforme a conversa cresce</sub></td>
    <td width="33%"><img src="assets/video/guarda-contexto.jpg" alt="Guarda de contexto segurando um prompt depois de 1h12 parado, com o cache expirado"><br><sub><b>Guarda de contexto:</b> segura a retomada cara</sub></td>
    <td width="33%"><img src="assets/video/compact.jpg" alt="/compact levando o contexto de 218k para 34k"><br><sub><b><code>/compact</code> na hora certa:</b> 218k → 34k</sub></td>
  </tr>
  <tr>
    <td><img src="assets/video/ai-memory.jpg" alt="Sessão nova retomando o handoff gravado no ai-memory"><br><sub><b>Memória:</b> a sessão nova sabe de onde parou</sub></td>
    <td><img src="assets/video/delegacao.jpg" alt="Claude pedindo ao Gemini a revisão de um arquivo"><br><sub><b>Delegação:</b> pesquisa, leitura e revisão no Gemini e no Codex</sub></td>
    <td><img src="assets/video/obsidian.jpg" alt="Nota de sessão no Obsidian com narrativa, decisões e pendências"><br><sub><b>Nota viva:</b> cada sessão vira uma nota no Obsidian</sub></td>
  </tr>
</table>

## O que você vê no terminal

<img src="assets/terminal-statusline.svg" width="100%" alt="Status line do muri-saver: pasta, branch, ai-memory, duração, contexto colorido por tokens, quanto falta pro cache esfriar, selo de cache frio, cotas de 5h e 7 dias e modelo">

- **Status line:** o contexto aparece contra o ponto em que o Claude Code compacta (`autoCompactWindow` ou a janela do modelo) e muda de cor em 70% e 90% dele; mostra quanto falta para o cache esfriar (TTL de 1 h ou 5 min, lido do transcript) e as cotas de 5 horas e 7 dias com contagem regressiva. A de 5 horas some no plano que não tem essa janela.
- **Guarda de contexto:** depois de 55 minutos parado com mais de 40% do ponto de compactação, segura uma vez o próximo prompt, porque a retomada regravaria o cache inteiro (com TTL de 5 min, só avisa). Em 70% e 90% do ponto, lembra a hora de abrir sessão nova, e avisa quando a cota semanal passa de 70% e de 90%. `MURI_GUARDA=0` desliga.
- **Notificação:** alerta no desktop quando o Claude está esperando você (macOS e Linux). `MURI_NOTIFY=0` desliga.
- **Skill `muri-saver`:** diga "muri saver" e o agente entra no modo de economia agressiva: não reler, paralelizar, perfil por tarefa e sessões curtas.

## O que fica registrado

<img src="assets/vault-session.png" width="300" align="right" alt="Nota de sessão no Obsidian com síntese, decisões, ações e arquivos tocados">

1. **Cada turno** grava um dump local da sessão no seu vault, na hora, sem esperar modelo nenhum.
2. **A cada 15 minutos**, um processo à parte escreve a narrativa: síntese, decisões, ações e arquivos.
3. **No fim da sessão**, a narrativa ganha a versão final e entra no Daily do dia, junto com as sessões dos outros agentes.
4. **O ai-memory** consolida a sessão em páginas pesquisáveis, e a próxima sessão começa sabendo de onde parou.
5. **Segredos são mascarados** antes de qualquer gravação e antes de o texto ir para o modelo: uma chave colada vira `[REDACTED:ANTHROPIC_KEY]`.

A narrativa e a consolidação usam uma [cadeia de modelos](docs/llm-chain.md) que troca sozinha quando um bate no limite. **Nenhum padrão usa a cota do Claude.**

[A nota viva em detalhe →](docs/vault-live-notes.md)

<br clear="right">

## Privacidade

- **Fica na sua máquina:** o dump de cada turno, as notas do vault, o `muri-saver.json` e os logs. Segredos são mascarados antes de qualquer gravação e antes de o texto sair da máquina (chaves de Anthropic, OpenAI, Google, AWS, GitHub, GitLab, Stripe e npm, JWT, `Bearer`, `chave=valor` genérico e senha em URL). A máscara é por padrão de texto: um segredo sem formato reconhecível não é pego.
- **Vai para um LLM externo, por padrão:** a narrativa (a cada 15 minutos e no fim da sessão) envia o transcript já mascarado para a cadeia de modelos, que usa o Gemini via `agy` (Antigravity, plano Google) e, no fim da lista, a API do Gemini. A consolidação do ai-memory usa a API do Gemini e o `agy`. Por padrão nada disso gasta a cota do Claude. O que cada provedor faz com o conteúdo depende dos termos dele (veja os [termos da API do Gemini](https://ai.google.dev/gemini-api/terms) e os do seu plano Google), não deste projeto.
- **Como desligar:** `node bin/install.mjs --update --narrative-chain off` deixa o vault só com o dump local, sem LLM externo (é a opção "só dump local" do assistente da primeira instalação); `node bin/cli.mjs llm off` deixa o ai-memory só capturando. Detalhes em [Cadeia de LLMs](docs/llm-chain.md). Para reportar uma falha de segurança, veja o [`SECURITY.md`](SECURITY.md).

## Onde a cota vai

<!-- gerado:cota -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/cota-escuro.svg">
  <img src="assets/readme/cota-claro.svg" width="100%" alt="Gasto do Claude Code em 30 dias por faixa de contexto do turno: até 150k 11%, 150–250k 17%, acima de 250k 71%. Os turnos acima de 250k foram 52% dos turnos e 71% do gasto.">
</picture>
<!-- /gerado:cota -->

Trinta dias de uso medidos turno a turno mostraram que o problema não é a escolha de modelo, é o tamanho do contexto. Os turnos acima de 250k foram metade dos turnos e **71% do gasto**, porque cada um custa cerca de 2,5 vezes um turno de 100 a 150k. Na mesma análise, 64 retomadas com o cache já frio custaram 33,5 milhões de tokens-eq. Quantos pontos da cota semanal isso dá depende do plano, e a análise foi feita num plano menor; a calibração do [relatório de economia](docs/economy-report.md) faz essa conta no seu.

Daí a status line que mede o contexto contra o ponto de compactação, o guarda de contexto e o `autoCompactWindow` de cada perfil de plano (abaixo).

### Funcionou? Antes e depois

Comparei duas janelas de cerca de 30 dias do meu uso em 2026, com os mesmos pesos: uma antes de o kit existir e a mais recente.

<!-- gerado:antes-depois -->

| | Antes do kit (17/08 a 16/09) | Com o kit (30/11 a 30/12) |
|---|---:|---:|
| Contexto médio por turno | 352k | 179k |
| Turnos acima de 250k | 60% | 23% |
| Gasto nesses turnos | 77% | 31% |
| **Gasto por turno (tokens-eq)** | **45,5k** | **31,8k (−30%)** |
| Preço de API por turno, mesmo modelo (Opus 5.6) nos dois lados | US$ 0,113 | US$ 0,093 (−18%) |
| Preço de API por turno, com os modelos que usei | US$ 0,092 | US$ 0,103 (+12%) |
| Maior sessão | 2.465 turnos | 470 turnos |
| Screenshots × leituras de texto da página | 598 × 64 | 35 × 91 |
| Releituras do mesmo arquivo inteiro | 27% | 21% |
| Piorou: gasto em retomadas com cache frio | 2,5% | 6,1% |
| Cresceu: parte do gasto total em subagentes | 9% | 50% |

<!-- /gerado:antes-depois -->

Com o mesmo modelo dos dois lados, cada turno ficou **de 18% a 30% mais barato**, conforme o preço da leitura de cache. Na prática o turno saiu 12% mais caro, porque troquei o Sonnet 5 pelo Opus: o contexto menor pagou só parte da troca. É uma estimativa, não um teste A/B: os modelos, os projetos e o próprio Claude Code mudaram no período, e parte da queda vem de compactar mais cedo, que hoje também é o padrão dele. A tabela é da conversa principal, menos a última linha: os subagentes assumiram parte do trabalho. Método e limites no [relatório de economia](docs/economy-report.md#antes-e-depois-ago-a-dez2026).

### Confira a sua configuração

O `checkup.mjs`, do repositório irmão [muri-skills](https://github.com/murilolol/muri-skills), lê a sua configuração e aponta o que pesa à toa, com o conserto de cada item. Não altera nada.

```bash
git clone --depth 1 https://github.com/murilolol/muri-skills.git
node muri-skills/skills/muri-saver/scripts/checkup.mjs
```

Ele confere, entre outras coisas, cache de 1 h em subagentes, skills do claude.ai carregadas em toda sessão, `AGENTS.md` repetindo o `CLAUDE.md`, ai-memory sem a ponte de sessão e hook apontando para arquivo que sumiu. O que cada chave faz, como mudar e como desfazer está no [guia de configurações](https://github.com/murilolol/muri-skills/blob/main/skills/muri-saver/references/settings.md) (em inglês).

Vai atualizar o ai-memory? O `ai-memory-ensaio.mjs`, na mesma pasta, testa a migração numa cópia do backup antes de você mexer nos dados reais ([passo a passo](https://github.com/murilolol/muri-skills/blob/main/skills/muri-saver/references/ai-memory-upgrade.md), em inglês). Os dois scripts só foram testados no macOS até agora.

## Plano do Claude e contexto

**A janela vem do modelo, não do plano.** Os modelos mais novos rodam com 1M de contexto em qualquer plano pago; outros têm 500K ou 200K. O ponto em que o Claude Code compacta vem do `autoCompactWindow` do seu `settings.json` (sem ele, perto de 967k num modelo de 1M). **O plano define a cota:**

| Plano | Cota de 5 horas | Cota semanal | Base do `autoCompactWindow` |
|---|---|---|---|
| Pro | 1x | 1x | medido (250k) |
| Max (antigo Max 5x) | 5x o Pro | 5x o Pro | palpite |
| Ultra (antigo Max 20x) | a conta verificada não mostra janela de 5h (2026-11); a status line mostra se a sua mostra | multiplicador não confirmado | palpite |
| Team | 1,25x (Standard) ou 6,25x (Premium) o Pro | por membro | palpite |
| Enterprise e API | uso pago por token | — | palpite |

Os nomes mudaram em 30/10/2026: o Max 5x virou Max e o Max 20x virou Ultra. **ChatGPT/Codex e Gemini/Antigravity:** o plano é só exibido (o `doctor` lê o do Codex nos rollouts, e `--gemini-plan` registra o do Gemini); não há perfil de cota para eles, e a governança vale igual.

**O que o perfil ajusta:** um número só, o `autoCompactWindow` (Pro 250k, Max 400k, Ultra 500k, Team 250k, Enterprise 300k, API 250k; os valores ficam em [`hooks/plan-profiles.json`](hooks/plan-profiles.json)). Os avisos do guarda e as cores da status line ficam em 70% e 90% do ponto de compactação, em qualquer perfil. O instalador detecta o plano do Claude e o grava no `muri-saver.json`; o valor só vai para o `settings.json` com `--apply-compact`, e nunca por cima de um seu. O `doctor` mostra o perfil salvo e o detectado.

```bash
node bin/install.mjs --update --plan pro --apply-compact   # também vale 5x ou 20x no lugar do nome
```

Só o 250k tem base medida: veio da análise de 30 dias acima, feita num plano menor. Os outros valores são palpites até haver medição (`node bin/cli.mjs report` por uma ou duas semanas em cada plano). Um turno acima de 250k custa cerca de 2,5 vezes um de 100 a 150k em qualquer plano; o plano maior só dá mais cota para gastar.

## Os achados

<!-- gerado:achados -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/achados-escuro.svg">
  <img src="assets/readme/achados-claro.svg" width="100%" alt="71% do gasto em turnos acima de 250k; 2,1 bi tokens de cache numa sessão de 42 h; 54× o mesmo arquivo relido na mesma sessão; 501 screenshots contra 3 leituras de texto; 28 mi tokens em 4 loops sem confirmação; 64 retomadas com cache frio: 33,5 mi tokens-eq. Custo de cada hook por turno: guarda de contexto 40 ms, Stop do vault 60 ms, status line 36 ms, hook do ai-memory 17 ms.">
</picture>
<!-- /gerado:achados -->

Cada número virou uma regra curta na governança: memória antes de reler, texto antes de screenshot, confirmação antes de loop, sessão nova antes de maratona.

> [!IMPORTANT]
> Os hooks rodam em todo turno, então precisam ser baratos: **nenhum passa de 150 ms**. O `Stop` nunca espera um modelo; a narrativa roda num processo destacado.

## Instalar

Escolha o quanto quer instalar:

| Você quer | Comando | O que vem |
|---|---|---|
| **Só a skill** | `npx -y skills@1.7.4 add murilolol/muri-saver --skill muri-saver -g` | A skill, sem hooks, status line, guarda, nota viva nem os scripts de delegação e relatório que ela cita. A `grill-me` também vale sozinha |
| **Governança completa** | `npx github:murilolol/muri-saver install` | Skills, hooks, status line, guarda de contexto, governança e nota viva (Claude Code) |
| **Plugin do Claude Code** | `/plugin marketplace add murilolol/muri-saver` e depois `/plugin install muri-saver@muri-saver` | As skills `muri-saver` e `grill-me`, **sem hooks** (o plugin também expõe os executáveis de `bin/` no PATH do Bash) |
| **Plugin do Codex** | `codex plugin marketplace add murilolol/muri-saver && codex plugin add muri-saver@muri-saver` | Só as skills, **sem hooks** (validado no codex-cli 0.171.0; o primeiro comando só registra o marketplace) |

O plugin não traz hooks nem jobs: eles vêm do instalador. Para atualizar cada forma, veja [Atualizar por canal](INSTALL.md#atualizar-por-canal).

```bash
git clone https://github.com/murilolol/muri-saver.git
cd muri-saver
node bin/install.mjs --dry-run      # mostra o que faria, não escreve nada
node bin/install.mjs                # Claude Code + Codex/Antigravity se ~/.codex ou ~/.gemini existir
node bin/install.mjs --with-all     # força os três
node bin/doctor.mjs                 # confere tudo, só leitura
```

Sem clonar: `npx github:murilolol/muri-saver install` (nos comandos abaixo, troque `node bin/install.mjs` por `npx github:murilolol/muri-saver install` e `node bin/cli.mjs` por `npx github:murilolol/muri-saver`). Na primeira instalação, num terminal, o instalador pergunta só o que não veio por flag (plano, agentes detectados, se a narrativa pode usar LLM externo, skills companheiras); `--yes` silencia as perguntas. Se ele detectou Codex e você aceitou, abra o `codex` e **aprove os hooks do muri-saver em `/hooks`**: sem a aprovação eles não rodam. Depois, ligue o que quiser:

```bash
node bin/install.mjs --update --vault "/caminho/do/seu/vault"   # toda sessão vira nota no Obsidian
node bin/cli.mjs llm chain && node bin/cli.mjs llm tune          # ai-memory pela cadeia de modelos
node bin/install.mjs --update --with-jobs                         # jobs de fundo
```

**Guarda-destrutivo (opt-in):** `node bin/install.mjs --update --with-guard` registra no Claude Code um hook que nega `rm` recursivo com `-f`, `git push` forçado, `git reset --hard` e parecidos; com o seu OK, repita o comando com o prefixo `MURI_OK=1`. É um freio contra acidente, não uma fronteira de segurança. `--no-guard` desliga, e o `doctor` mostra se está ligado.

<details>
<summary>Como fica a saída do instalador e do doctor</summary>

<img src="assets/terminal-install.svg" width="100%" alt="Saída de node bin/install.mjs: arquivos copiados, hooks mesclados, plano detectado e próximos passos">

<img src="assets/terminal-doctor.svg" width="100%" alt="Saída de node bin/doctor.mjs: OK, AVISO e FALHA por item do ambiente">

</details>

Abra uma sessão nova e diga `muri-saver: revise este projeto gastando menos contexto`. O [ai-memory](https://github.com/akitaonrails/ai-memory) é um programa à parte ([como instalar](docs/ai-memory-obsidian-setup.md)); o Obsidian é opcional. Vai instalar com ajuda de uma IA? Mande o link deste repositório e peça para seguir o [`INSTALL-AI.md`](INSTALL-AI.md).

Configurações existentes são **mescladas**, nunca substituídas; o que o instalador sobrescreve ganha backup, e o `--uninstall` remove só o que você não editou. [Passo a passo →](INSTALL.md) &nbsp;·&nbsp; [Todas as opções →](docs/reference.md)

## O que vem junto

| Peça | Quando roda | O que resolve |
|---|---|---|
| **Governança** (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`) | toda sessão | Regras curtas: memória primeiro, contexto × cota, delegação, logs, git |
| **Skill `muri-saver`** | sob demanda | Economia agressiva: não reler, paralelizar, sessões curtas |
| **Status line, guarda e notificação** | sempre (Claude Code) | Contexto, cache e cota à vista; retomada cara barrada |
| **Guarda-destrutivo** (opt-in, `--with-guard`) | todo comando Bash (Claude Code) | Freio contra `rm -rf`, `git push --force` e afins; não é fronteira de segurança |
| **Nota viva no Obsidian** | todo turno e no fim | Dump local na hora e narrativa por LLM num processo à parte |
| **Cadeia de LLMs** | narrativa e ai-memory | Troca de modelo sozinha em limite ou erro, fora da cota do Claude |
| **Delegação** | opcional, sob pedido; precisa das CLIs `agy` (Antigravity) e `codex` instaladas e logadas | Leitura e pesquisa no Gemini, revisão e implementação no Codex, na cota deles |
| **Jobs de fundo** | agendador do sistema | Sessões ociosas, fila do ai-memory, backfill e relatório semanal; param sozinhos |
| **Relatório, auditoria e ingestor** | sob demanda | Quanto da cota foi para onde, chamadas repetidas e histórico antigo importado |

## Como funciona

<img src="assets/architecture-diagram.png" width="100%" alt="Arquitetura: Claude Code, Codex e Antigravity carregam a governança; os hooks de ciclo de vida e o ingestor de sessões alimentam o ai-memory e o vault do Obsidian">

Os três agentes carregam a mesma governança. Os hooks de ciclo de vida (`SessionStart`, `UserPromptSubmit`, `Stop`, `SessionEnd`) alimentam o ai-memory e o vault a cada turno; o ingestor importa o histórico antigo de cada agente sem gastar modelo.

<details>
<summary>Uma sessão, passo a passo</summary>

```mermaid
sequenceDiagram
    participant U as Voce
    participant A as Agente
    participant H as Hooks
    participant W as Worker
    participant L as Cadeia de LLMs
    participant M as ai-memory
    participant V as Obsidian

    U->>A: abre a sessao
    A->>H: SessionStart
    H->>M: sobe o servidor e o shim, entrega o handoff
    U->>A: trabalha
    A->>H: Stop (a cada turno)
    H->>V: dump local da nota e linha no Daily
    H-->>W: a cada 15 min de sessao, dispara o worker
    W->>L: transcript sem segredos
    L-->>W: narrativa (agy, Gemini API...)
    W->>V: bloco de narrativa, taxonomia, canvas
    A->>H: SessionEnd
    H-->>W: versao final da narrativa
    M->>L: consolida a sessao em paginas (via shim)
```

Se a cadeia inteira estiver em cooldown, a nota fica com o dump e ganha a narrativa depois: no próximo intervalo, no `SessionEnd` ou no job de backfill.

</details>

[A arquitetura em detalhe →](docs/architecture.md)

## Skills que eu uso junto

O muri-saver traz duas skills próprias, `muri-saver` e `grill-me`. As outras são de terceiros: instale cada uma direto da fonte (o `find-skills` ajuda) para receber as atualizações do autor. No Claude Code, eu desligo o que não uso com `skillOverrides` no `settings.json`, para a lista de skills não pesar no contexto ([como](docs/skills-companion.md#podar-o-que-você-não-usa-skilloverrides)). A minha skill de vídeo e essa stack, com crédito a cada autor, estão em [murilolol/muri-skills](https://github.com/murilolol/muri-skills).

A lista curada das companheiras, com instalação, créditos e a colisão do `prototype`, fica em [`docs/skills-companion.md`](docs/skills-companion.md); o `--with-companion-skills` instala seis delas (`find-skills`, `tdd`, `prototype`, `grill-with-docs`, `grilling` e `domain-modeling`).

### Orquestração, economia e memória

| Skill | Fonte | Pra quê |
|---|---|---|
| `muri-saver` | este repositório | Modo de economia de contexto e cota: sessão curta por assunto, sem releitura, texto antes de screenshot, delegação para outra cota |
| `grill-me` | este repositório | Entrevista pelo modal nativo de perguntas (AskUserQuestion) antes de decidir |
| ai-memory (servidor MCP + hooks, não é skill) | [akitaonrails/ai-memory](https://github.com/akitaonrails/ai-memory) | Memória entre sessões, busca e handoff |
| `find-skills` | [vercel-labs/skills](https://github.com/vercel-labs/skills) | Acha e instala skills via `npx skills` |
| `ponytail` (plugin) | [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | A menor mudança que resolve: YAGNI, stdlib primeiro, sem abstração pedida por ninguém |
| `codex` (plugin do Claude Code) | [openai/codex-plugin-cc](https://github.com/openai/codex-plugin-cc) | Usa o Codex de dentro do Claude Code para review e delegação |

### Planejamento e código

| Skill | Fonte | Pra quê |
|---|---|---|
| `tdd`, `grill-with-docs`, `codebase-design` | [mattpocock/skills](https://github.com/mattpocock/skills) | TDD, entrevista que vira ADR e glossário, desenho de código |
| `test-driven-development` | [obra/superpowers](https://github.com/obra/superpowers) | Disciplina de testar antes de implementar |
| `graphify` | [Graphify-Labs/graphify](https://github.com/Graphify-Labs/graphify) | Grafo de conhecimento do código (query, path, explain) |
| OpenSpec | [Fission-AI/OpenSpec](https://github.com/Fission-AI/OpenSpec) | Especificação antes de mudança grande |
| `agent-browser` | [vercel-labs/agent-browser](https://github.com/vercel-labs/agent-browser) | Automação de navegador para QA |

### Design e UI

| Skill | Fonte | Pra quê |
|---|---|---|
| `impeccable` | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | Desenhar, criticar e polir interface |
| `emil-design-eng` | [emilkowalski/skills](https://github.com/emilkowalski/skills) | Polimento de UI e decisões de motion |
| `design-taste-frontend` | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | Front-end sem cara de template |
| `frontend-design` | [anthropics/skills](https://github.com/anthropics/skills) | Direção visual intencional |
| `web-design-guidelines` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | Revisão contra as Web Interface Guidelines |
| `diagram-design` (plugin) | [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design) | Diagramas editoriais em HTML, SVG e PNG |

### Vídeo

| Skill | Fonte | Pra quê |
|---|---|---|
| `muri-video` | [murilolol/muri-skills](https://github.com/murilolol/muri-skills) | Pipeline de vídeo narrado: briefing, roteiro, TTS, Remotion, render 16:9 e 9:16. O vídeo acima saiu dela |
| `remotion-best-practices` | [remotion-dev/skills](https://github.com/remotion-dev/skills) | Boas práticas de Remotion |
| HyperFrames (plugin do Codex) | [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | Vídeo escrito em HTML + GSAP |
| `video-shotcraft` | [Vincentwei1021/video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft) | Vídeo de produto a partir de receitas de plano |
| `gsap-*` | [greensock/gsap-skills](https://github.com/greensock/gsap-skills) | Animação com GSAP |
| `image-to-video` | [prime-skills/runcomfy-agent-skills](https://github.com/prime-skills/runcomfy-agent-skills) | Anima uma imagem parada (RunComfy) |

### Documentos e notas

| Skill | Fonte | Pra quê |
|---|---|---|
| `pdf`, `docx`, `pptx`, `xlsx` | [anthropics/skills](https://github.com/anthropics/skills) | Ler e gerar documentos de escritório |
| `convert-documents-to-markdown` | [firecrawl/anydoc](https://github.com/firecrawl/anydoc) | Converte Office, PDF e EPUB em Markdown |
| `obsidian` (plugin) | [obsidianmd/obsidian-skills](https://github.com/obsidianmd/obsidian-skills) | Arquivos do vault: Markdown, Bases e Canvas |
| `claude-obsidian` (plugin) | [AgriciDaniel/claude-obsidian](https://github.com/AgriciDaniel/claude-obsidian) | Base de conhecimento local no Obsidian com citação de fontes |

## Versões

Do kit de regras soltas à guarda de contexto. O detalhe de cada uma está no [histórico de versões](CHANGELOG.md).

| Versão | Data | Marco |
|---|---|---|
| [2.0.0](CHANGELOG.md#200) | 25/09/2026 | Vault, fuso e alias configuráveis; segredos mascarados; `--update` e `--uninstall` |
| [2.1.0](CHANGELOG.md#210) | 02/10/2026 | Skills com núcleo curto; templates de 59 KB para 8 KB; comando `audit` |
| [3.1.0](CHANGELOG.md#310--2026-10-03) | 03/10/2026 | Nota viva, cadeia de LLMs, jobs de fundo em macOS, Linux e Windows, delegação |
| [3.2.0](CHANGELOG.md#320--2026-11-01) | 01/11/2026 | Guarda de contexto, status line nova, notificação e faxineiro |
| [3.3.0](CHANGELOG.md#330--2026-11-15) | 15/11/2026 | Máscara de segredos genérica, instalador estrito, perfil de plano e doctor do ai-memory |
| [3.4.0](CHANGELOG.md#340--2026-11-28) | 28/11/2026 | Guarda-destrutivo opt-in, assistente da primeira instalação, plugins de skills, plano do Codex no doctor e máscara de mais segredos |

## Tecnologia

<p>
  <img src="https://skillicons.dev/icons?i=nodejs,js,python,bash,sqlite,obsidian,apple,linux,windows" alt="Node.js, JavaScript, Python, Bash, SQLite, Obsidian, macOS, Linux e Windows">
</p>

Node.js 18 ou mais novo, só com a biblioteca padrão, e scripts auxiliares em Python e shell. Memória no [ai-memory](https://github.com/akitaonrails/ai-memory) (SQLite com busca FTS5 e servidor MCP local). Jobs no launchd, no `systemd --user` ou crontab e no Agendador de Tarefas do Windows. 167 testes com `node:test`, rodando numa home temporária com binários falsos: nenhum teste toca a sua configuração nem chama um modelo.

## Documentação

| Página | O que tem |
|---|---|
| [Instalação](INSTALL.md) · [para IA](INSTALL-AI.md) | Passo a passo, para humano e para agente |
| [Agentes e sistemas](docs/agents.md) | O que cada agente e cada SO recebe (sim, parcial, manual, não testado) |
| [Referência](docs/reference.md) | Opções do instalador, comandos, configuração, jobs, multiplataforma |
| [Arquitetura](docs/architecture.md) | Como as peças se encaixam |
| [Cadeia de LLMs](docs/llm-chain.md) | Modelos, shim, chave e limites do ai-memory |
| [Nota viva](docs/vault-live-notes.md) | Nota por sessão, taxonomia, ponte para o ai-memory |
| [Jobs de fundo](docs/background-jobs.md) | Jobs por sistema, como param sozinhos, logs |
| [Delegação](docs/delegation.md) | Gemini e Codex na cota deles |
| [Relatório de economia](docs/economy-report.md) · [Auditoria](docs/audit.md) | Para onde a cota foi, tokens-eq |
| [ai-memory e Obsidian](docs/ai-memory-obsidian-setup.md) · [Ingestor](docs/session-ingestor.md) | Memória, MCP e histórico antigo |
| [Skills companheiras](docs/skills-companion.md) · [Problemas conhecidos](docs/troubleshooting.md) | Terceiros que combinam e soluções |
| [Avaliar a skill](docs/evaluation.md) · [Pacotes ZIP](docs/zip-packages.md) | Cenários para comparar versões da skill; ZIPs das skills para marketplaces |

## Contribuindo e créditos

Contribuições são bem-vindas: veja o [`CONTRIBUTING.md`](CONTRIBUTING.md) e as [issues](https://github.com/murilolol/muri-saver/issues). Licença MIT ([`LICENSE`](LICENSE)). Feito por [@murilolol](https://github.com/murilolol) a partir do uso diário real; `muri-saver` e `grill-me` são conteúdo original. O [ai-memory](https://github.com/akitaonrails/ai-memory) é de [Fabio Akita](https://github.com/akitaonrails), e as skills companheiras são dos respectivos autores.

<sub>O banner, o gráfico e o cartão dos achados são gerados a partir de <a href="assets/readme/dados.json">assets/readme/dados.json</a> com <a href="tools/build-readme.mjs">tools/build-readme.mjs</a>. O mascote é o Pavio, do vídeo de apresentação. Se isso te economizou cota ou uma tarde de contexto perdido, uma ⭐ ajuda outra pessoa a achar.</sub>
