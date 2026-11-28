# Agentes e sistemas suportados

O muri-saver nasceu no Claude Code: é nele que está o conjunto completo. Codex e Antigravity recebem a governança, as skills e a nota viva. Esta página diz o que existe em cada um, sem inflar. (EN: sim = yes, parcial = partial, manual = manual steps, não = no; this page is in Portuguese only.)

Legenda: **sim** funciona e tem teste ou uso diário; **parcial** funciona com ressalva (escrita na coluna); **manual** você copia um arquivo à mão; **não** não existe; **não testado** pode funcionar, ninguém conferiu.

## Por agente

| Recurso | Claude Code | Codex | Antigravity |
|---|---|---|---|
| Governança (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`) | sim | sim | sim |
| Skills `muri-saver` e `grill-me` | sim (`~/.claude/skills`) | sim (`~/.agents/skills`) | sim (`~/.gemini/config/skills`) |
| Nota viva no vault e Daily | sim | parcial: aprove os hooks em `/hooks` no Codex, senão não rodam | sim |
| Guarda de contexto e status line | sim | não | não |
| Guarda-destrutivo (`--with-guard`, opt-in) | sim | não (falta confirmar o payload do `PreToolUse` do Codex) | não |
| Plano e cota | plano detectado e perfil de `autoCompactWindow` | plano só exibido (lido do `rate_limits` dos rollouts, nunca do `auth.json`) | plano só exibido (o que você passar em `--gemini-plan`) |
| Notificação de "esperando você" | sim (macOS e Linux) | não | não |
| Delegação | como maestro | como delegado (`codex exec`) | como delegado (`agy`, Gemini) |
| ai-memory | opcional, com `ai-memory install-hooks` | opcional | opcional |

A delegação é opcional e sob pedido: precisa das CLIs `agy`/`codex` instaladas e logadas ([detalhes](delegation.md)).

O runtime dos hooks fica em `~/.claude/hooks` e `~/.claude/scripts` mesmo para quem usa só Codex ou Antigravity: os hooks deles chamam esses arquivos.

## Por sistema operacional

| Recurso | macOS | Linux | Windows |
|---|---|---|---|
| Instalador, `doctor`, hooks e nota viva | sim | sim | sim (o CI roda nos três; o uso diário do autor é no macOS) |
| Guarda de contexto, status line e guarda-destrutivo | sim | sim | sim, com Python 3 no PATH (`python` ou `py`) |
| Notificação | sim | sim | não |
| `faxineiro.sh` (limpeza de disco, bash) | sim | sim | não |
| Jobs de fundo | launchd | `systemd --user` ou crontab | Agendador de Tarefas |

## Outros agentes (não testados)

Nada abaixo é instalado nem testado pelo muri-saver. Se você usa um deles, os passos são manuais:

| Agente | O que dá para fazer |
|---|---|
| Gemini CLI | copie `antigravity-config/GEMINI.md.template` como `GEMINI.md` |
| Cursor, Copilot CLI, OpenCode | copie `codex-config/AGENTS.md.template` como `AGENTS.md` na raiz do projeto (não testado) |
| ChatGPT na web | cole as regras como instruções personalizadas; não há hooks |

O ai-memory tem instalador de hooks para vários desses agentes (`ai-memory install-hooks --agent <nome>`; veja a documentação dele). Se esses agentes executam hooks de usuário no seu setup, não foi confirmado.

Quer ver o que cada agente recebe do instalador? Rode `node bin/install.mjs --dry-run --with-all`: lista tudo e não escreve nada.
