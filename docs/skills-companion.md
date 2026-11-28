# Skills companheiras

<p>
  <img src="https://img.shields.io/badge/vendorizadas_aqui-2-brightgreen?style=flat-square" alt="2 skills vendorizadas" />
  <img src="https://img.shields.io/badge/companheiras_de_terceiros-11-blue?style=flat-square" alt="11 skills companheiras" />
  <img src="https://img.shields.io/badge/gerenciador-npx_skills-000?style=flat-square" alt="npx skills" />
</p>

Este repositório vendoriza (copia o arquivo inteiro) só as duas skills que são
realmente minhas: [`muri-saver`](../skills/muri-saver/SKILL.md) e
[`grill-me`](../skills/grill-me/SKILL.md). As outras skills que uso todo dia
— e que também valem a pena instalar pra ter a mesma experiência — **não
estão copiadas aqui**. São projetos de terceiros, mantidos nos repositórios
originais dos seus autores. Copiar o conteúdo delas pra cá seria desonesto
com quem escreveu, e pior pra você: a cópia fica desatualizada no dia
seguinte a um `git clone`, enquanto o comando de instalação sempre puxa a
versão mais recente direto da fonte.

Cada uma tem sua própria pasta em [`skills/companion/`](../skills/companion/)
— não com o código da skill, mas com um `README.md` curto explicando o que
ela é, quem fez, quando eu uso, a vantagem real de instalar, e o comando
exato pra instalar direto do autor original.

Todas rodam via [`npx skills`](https://skills.sh) (mantido pela Vercel), o
gerenciador de pacotes do ecossistema aberto de skills — instalar a primeira
da lista (`find-skills`) já te dá a ferramenta pra descobrir e instalar
qualquer skill nova que você precisar no futuro, sem precisar deste
documento.

<br>

## Índice

| | Skill | Status | Autor / fonte | Licença | Documentação |
|---|---|---|---|---|---|
| 🔍 | `find-skills` | ✅ uso hoje | [vercel-labs/skills](https://github.com/vercel-labs/skills) | MIT | [skills/companion/find-skills/](../skills/companion/find-skills/README.md) |
| 🧪 | `tdd` | ✅ uso hoje | [mattpocock/skills](https://github.com/mattpocock/skills) | MIT | [skills/companion/tdd/](../skills/companion/tdd/README.md) |
| 🧬 | `prototype` | ⚠️ ver [colisão](#colisão-do-prototype) | [mattpocock/skills](https://github.com/mattpocock/skills) | MIT | [skills/companion/prototype/](../skills/companion/prototype/README.md) |
| ❓ | `grill-me` | ✅ uso hoje | reescrita própria (ver nota abaixo) | MIT (deste repo) | já vendorizada em [`skills/grill-me/`](../skills/grill-me/SKILL.md) |
| 📝 | `grill-with-docs` | ✅ uso hoje | [mattpocock/skills](https://github.com/mattpocock/skills) | MIT | [skills/companion/grill-with-docs/](../skills/companion/grill-with-docs/README.md) |
| 🎤 | `grilling` | ✅ instalada pelo `--with-companion-skills` | [mattpocock/skills](https://github.com/mattpocock/skills) | MIT | sem página aqui: `npx skills add mattpocock/skills@grilling` |
| 🧱 | `domain-modeling` | ✅ instalada pelo `--with-companion-skills` | [mattpocock/skills](https://github.com/mattpocock/skills) | MIT | sem página aqui: `npx skills add mattpocock/skills@domain-modeling` |
| 📐 | `openspec` | ✅ uso hoje | [Fission-AI/OpenSpec](https://github.com/Fission-AI/OpenSpec) | MIT | [skills/companion/openspec/](../skills/companion/openspec/README.md) |
| 🕸️ | `graphify` | ✅ uso hoje | [Graphify-Labs/graphify](https://github.com/Graphify-Labs/graphify) (safishamsi) | Apache-2.0 | [skills/companion/graphify/](../skills/companion/graphify/README.md) |
| 🎨 | `impeccable` | ✅ uso hoje | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | Apache-2.0 | [skills/companion/impeccable/](../skills/companion/impeccable/README.md) |
| 🎞️ | `emil-design-eng` (pack) | ✅ uso hoje | [emilkowalski/skills](https://github.com/emilkowalski/skills) | MIT | [skills/companion/emil-design-eng/](../skills/companion/emil-design-eng/README.md) |
| 🖌️ | `taste-skill` | ✅ uso hoje | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | MIT | [skills/companion/taste-skill/](../skills/companion/taste-skill/README.md) |

> [!NOTE]
> Não recomendo por padrão o pacote inteiro `obra/superpowers`: é ótimo, mas
> pesado, e puxa muito contexto pro que meu fluxo precisa. Da coleção, a que uso
> de fato é a `test-driven-development`, que dá pra instalar avulsa com
> `npx skills add obra/superpowers@test-driven-development`.

### Colisão do `prototype`

O [`emilkowalski/skills`](https://github.com/emilkowalski/skills) também tem
uma skill chamada `prototype`: gera variantes de uma peça de UI atrás de um
seletor visual e só roda quando você a chama (`disable-model-invocation: true`).
As duas usam o mesmo nome e a pasta da última instalada sobrescreve a outra, então
instale só uma. O `--with-companion-skills` instala a do Matt Pocock (protótipo
descartável para responder uma pergunta de design); na minha máquina ficou a do
Emil, instalada junto com o pack `emil-design-eng`.

<br>

## `grill-me` vs `grill-with-docs` — uso as duas, pra situações diferentes

Não é "uma substitui a outra" — no meu fluxo real elas resolvem problemas
diferentes e as duas ficam instaladas ao mesmo tempo:

| | `grill-me` | `grill-with-docs` |
|---|---|---|
| **Instalação neste repo** | Vendorizada — sempre copiada por `bin/install.mjs`, nenhuma flag necessária | Não vendorizada — de terceiros, instale com `npx skills add mattpocock/skills@grill-with-docs` (ou `--with-companion-skills`) |
| **O que faz** | Entrevista rápida via modal nativo (`AskUserQuestion`/`ask_question`) pra alinhar requisitos/arquitetura antes de agir | A mesma entrevista, só que também gera ADR + glossário como artefato permanente enquanto entrevista |
| **Quando eu uso** | Praticamente sempre que a skill `muri-saver` decide que vale a pena entrevistar — é o padrão | Só quando a decisão é grande o suficiente pra merecer registro formal (feature fechada, arquitetura importante) — a exceção, não a regra |
| **Custo** | Mais leve — sem gerar documento | Mais pesado — grava ADR/glossário junto |

Na prática: `grill-me` é o padrão do dia a dia (por isso é minha, vendorizada,
sempre presente); `grill-with-docs` é o upgrade opcional pra quando o
resultado da entrevista precisa virar documentação que sobrevive à
conversa. A própria [`skills/muri-saver/SKILL.md`](../skills/muri-saver/SKILL.md)
orienta usar `grill-me` para decisões pendentes. Escolha `grill-with-docs`
quando o usuário pedir documentação persistente; não crie artefatos só para
economizar contexto.

### Por que `grill-me` é vendorizada e `grill-with-docs` não

O `grill-me` original do ecossistema (`mattpocock/skills@grill-me`) é hoje só
um redirecionamento de 5 linhas pra outra skill interna
(`Call the Skill tool with "grilling"`). A versão que uso e que está
vendorizada em [`skills/grill-me/SKILL.md`](../skills/grill-me/SKILL.md) é uma
reescrita completa e independente, feita por mim, especificamente pra forçar
o uso do modal nativo de perguntas em vez de texto cru no chat — é essa
versão que a governança global (`CLAUDE.md`/`GEMINI.md`/`AGENTS.md`) e a
skill `muri-saver` esperam encontrar. Por não ser uma cópia de conteúdo
alheio (o original tem 5 linhas genéricas; o meu é uma reescrita própria sob
o mesmo nome/conceito), ela é distribuída aqui sob a licença MIT deste
repositório, não a do projeto original.

`grill-with-docs`, por outro lado, está instalada e funcionando **sem
modificação** em relação ao `mattpocock/skills` original — não há reescrita
minha ali pra justificar vendorizar, então ela segue a mesma regra das
outras skills companheiras: documentação aqui, código na fonte oficial.

<br>

## Versão fixa do CLI

O `--with-companion-skills` do instalador (seis pacotes: `find-skills`, `tdd`, `prototype`, `grill-with-docs`, `grilling` e `domain-modeling`) roda `npx -y skills@1.7.4 add <pacote> -g -y`,
com o CLI numa versão fixa (um `npx skills` sem versão roda o que estiver
publicado no dia) e mostra o repositório de origem de cada pacote antes de
instalar. As skills em si vêm da fonte do autor, então recebem as atualizações
dele. Para subir o CLI, troque `SKILLS_CLI` em `bin/install.mjs`.

<br>

## Podar o que você não usa (`skillOverrides`)

Cada skill instalada entra na lista que o Claude Code manda para o modelo
(nome e descrição), em toda sessão. Com dezenas de skills, isso pesa no
contexto mesmo sem nenhuma ser usada. O Claude Code resolve isso sem mexer na
SKILL.md, com `skillOverrides` no `settings.json`
([doc oficial](https://code.claude.com/docs/en/skills#override-skill-visibility-from-settings)):

```json
{
  "skillOverrides": {
    "skill-que-nunca-uso": "off",
    "skill-que-so-chamo-na-mao": "user-invocable-only",
    "skill-rara": "name-only"
  }
}
```

| Valor | O modelo vê | No menu `/` |
|---|---|---|
| `"on"` (ou ausente) | nome e descrição | sim |
| `"name-only"` | só o nome | sim |
| `"user-invocable-only"` | nada | sim |
| `"off"` | nada | não |

O menu `/skills` grava isso para você: selecione a skill, `Espaço` troca o
estado e `Esc` salva em `.claude/settings.local.json` (para valer em todo
projeto, mova a chave para `~/.claude/settings.json`). A chave é o nome da
skill; skills de plugin não obedecem `skillOverrides` e são geridas pelo
`/plugin`. O instalador do muri-saver não mexe nessa chave: quais skills você
usa é decisão sua. Um bom momento para podar é a revisão periódica de consumo.

<br>

## Se um `npx skills add` falhar

O comando `@<nome>` às vezes precisa do caminho completo dentro do
repositório de origem em vez do nome curto (ex: `mattpocock/skills` organiza
tudo em `skills/engineering/...` e `skills/productivity/...`). Se o comando
de alguma página acima não resolver, peça pra sua IA rodar:

```bash
npx skills find <nome-da-skill> --owner <owner-do-repo>
```

e escolher o pacote certo na lista interativa.
