# Segurança / Security

## Português

**Versão suportada:** só a última (hoje a 3.x mais recente). Corrija atualizando: `git pull` e depois `node bin/install.mjs --update`.

**Como reportar:** use a aba **Security > Report a vulnerability** deste repositório (Private Vulnerability Reporting). Não abra issue pública nem cole chaves, transcrições ou conteúdo do seu vault.

**Escopo:**
- hooks que leem transcrições e escrevem no vault (`hooks/`);
- o instalador e o atualizador (`bin/`), inclusive o que eles gravam em `~/.claude`, `~/.codex` e `~/.gemini`;
- a máscara de segredos (`lib/sanitize.mjs` e a cópia em `hooks/muri-common.mjs`): um formato de chave que passa em claro é uma vulnerabilidade válida. Mande só um exemplo sintético, nunca uma chave real.

**Fora do escopo:** conteúdo de skills de terceiros (`--with-companion-skills`) e a política de dados dos provedores de LLM que você configurar.

A máscara é um freio de acidente, não uma garantia: revise o que a cadeia de narrativa envia a um LLM externo (`docs/llm-chain.md`).

## English

**Supported version:** the latest release only. Fix by updating: `git pull`, then `node bin/install.mjs --update`.

**Reporting:** use **Security > Report a vulnerability** on this repository (Private Vulnerability Reporting). Do not open a public issue or paste keys, transcripts or vault content.

**Scope:**
- hooks that read transcripts and write to the vault (`hooks/`);
- the installer and updater (`bin/`), including what they write under `~/.claude`, `~/.codex` and `~/.gemini`;
- the secret mask (`lib/sanitize.mjs` and its copy in `hooks/muri-common.mjs`): a key format that slips through unmasked is a valid report. Send a synthetic sample only, never a real key.

**Out of scope:** third-party skill content (`--with-companion-skills`) and the data policies of the LLM providers you configure.

The mask is an accident brake, not a guarantee: review what the narrative chain sends to an external LLM (`docs/llm-chain.md`).
