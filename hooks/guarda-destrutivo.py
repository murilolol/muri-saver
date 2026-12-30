#!/usr/bin/env python3
"""Guarda destrutivo (PreToolUse de Bash no Claude Code). Opt-in: so roda se o hook for registrado.

Nega rm recursivo forcado (ou sudo rm -r), find -delete, git push forcado/+ref/:ref/--delete
(inclui --force-with-lease: ainda sobrescreve o remoto), git reset --hard, git clean -f,
git checkout -- / checkout ., git checkout/switch -f, git restore ., git stash drop/clear e git branch -D
(tambem --delete --force, -d -f, -df).
O agente pergunta ao usuario e, aprovado, repete com o prefixo MURI_OK=1 NO TRECHO destrutivo:
o prefixo vale so para o segmento (separado por ; && || | & e quebra de linha) que o carrega,
entao "MURI_OK=1 ls && rm -rf x" continua negado; uma substituicao $(...) ou `...` dentro do segmento
liberado e checada a parte. O corpo de heredoc (<<EOF ... EOF) e dado e e ignorado,
menos quando vai para um shell (bash <<EOF, cat <<EOF | sh).

E um freio contra acidente, NAO uma fronteira de seguranca: o proprio agente digita o prefixo,
e o hook nao entende expansao, variaveis nem scripts chamados (bash script.sh).
Limites conhecidos (conservador, prefere negar):
- shortcut: o split nao entende aspas; 'echo "rm -rf x"', 'grep rm -rf f' e
  'git commit -m "git reset --hard"' dao falso positivo (em heredoc de dado nao: o corpo e ignorado; so $() sem parenteses aninhados e checado). Saida: MURI_OK=1 no trecho.
  Vale revisar se isso incomodar de verdade (tokenizar com shlex).
- bash -c '...' e eval '...' caem na mesma busca por substring do segmento, sem recursao.
Falha aberto: payload invalido ou erro interno sai 0 sem saida.
"""
import json
import re
import sys

MOTIVO = (
    "Comando destrutivo bloqueado ({o}). Pergunte ao usuário e, com a aprovação explícita dele, "
    "repita o comando com o prefixo MURI_OK=1 no trecho destrutivo (ex.: MURI_OK=1 rm -rf x); "
    "o prefixo vale só para esse trecho. Este guarda é um freio contra acidente, não uma fronteira de segurança."
)
SEPARADOR = re.compile(r"&&|\|\||[;|\n&]")
LIBERADO = re.compile(r"^\s*(?:\w+=\S*\s+)*MURI_OK=1\s")
HEREDOC = re.compile(r"(?<!<)<<-?\s*(['\"]?)(\w+)\1[^\n]*\n.*?\n[ \t]*\2[ \t]*(?=\n|$)", re.S)
SHELL = re.compile(r"(?:^|[\s;&|(/])(?:ba|da|k|z)?sh(?=\s|$)")
SUBST = re.compile(r"\$\(([^()]*)\)|`([^`]*)`")
# rm precedido de inicio, espaco, aspas, (, ` ou barra invertida (\rm pula alias); cobre bash -c 'rm ...'; aceita caminho (/bin/rm).
RM = re.compile(r"(?:^|[\s\"'(`\\])(?:\S*/)?rm\s+(.*)")
GIT = [
    ("git push forcado", re.compile(r"\bgit\b.*\bpush\b.*(?:\s(?:--force(?:-with-lease)?(?:=\S*)?|--delete|--mirror|-[a-zA-Z]*f[a-zA-Z]*|\+\S+|:\S+))(?:\s|$)")),
    ("git reset --hard", re.compile(r"\bgit\b.*\breset\b.*\s--hard\b")),
    ("git clean -f", re.compile(r"\bgit\b.*\bclean\b.*\s(?:-[a-zA-Z]*f[a-zA-Z]*|--force)(?:\s|$)")),
    ("git checkout --", re.compile(r"\bgit\b.*\bcheckout\b.*\s(?:--|\.)(?:\s|$)")),
    ("git restore/checkout/switch -f", re.compile(r"\bgit\b.*\b(?:restore\b(?!(?!.*(?:--worktree|\s-[a-zA-Z]*W)).*--staged).*\s\.(?:\s|$)|(?:checkout|switch)\b.*\s(?:-f|--force|--discard-changes)(?:\s|$))")),
    ("git stash drop/clear", re.compile(r"\bgit\b.*\bstash\s+(?:drop|clear)\b")),
    ("git branch -D", re.compile(r"\bgit\b.*\bbranch\b.*\s-[a-zA-Z]*D[a-zA-Z]*(?:\s|$)")),
    # mesma delecao forcada: -d/--delete junto com -f/--force (qualquer ordem) ou -df/-fd
    ("git branch -D", re.compile(r"\bgit\b(?=.*\bbranch\b)(?=.*\s(?:-d|--delete)(?:\s|$))(?=.*\s(?:-f|--force)(?:\s|$))|\bgit\b.*\bbranch\b.*\s-[a-zA-Z]*(?:df|fd)[a-zA-Z]*(?:\s|$)")),
    ("find -delete", re.compile(r"\bfind\b.*\s-delete\b")),
]


def segmento_destrutivo(seg):
    m = RM.search(seg)
    if m:
        args = m.group(1).split()
        r = any(re.match(r"^-[a-zA-Z]*[rR]", a) for a in args) or "--recursive" in args
        f = any(re.match(r"^-[a-zA-Z]*f", a) for a in args) or "--force" in args
        sudo = re.search(r"(?:^|\s)sudo\s", seg[: m.start(1)]) is not None
        if r and (f or sudo):
            return "rm recursivo"
    for nome, p in GIT:
        if p.search(seg):
            return nome
    return None


def sem_heredoc(m):
    """Descarta o corpo do heredoc (dado), menos quando a linha o entrega a um shell: ai ele e comando."""
    inicio = m.string.rfind("\n", 0, m.start()) + 1
    cabeca = m.group(0).split("\n", 1)[0]
    return m.group(0) if SHELL.search(m.string[inicio:m.start()] + cabeca) else cabeca


def decidir(comando):
    """Retorna o nome da operacao negada ou None."""
    for seg in SEPARADOR.split(HEREDOC.sub(sem_heredoc, comando)):
        if LIBERADO.match(seg):
            # a aprovacao vale para o segmento, nao para o que ele executa por substituicao
            for sub in SUBST.findall(seg):
                nome = decidir("\n".join(sub))
                if nome:
                    return nome
            continue
        nome = segmento_destrutivo(seg)
        if nome:
            return nome
    return None


def main():
    dados = json.loads(sys.stdin.buffer.read().decode("utf-8", "replace"))  # Windows: stdin em texto usa cp1252
    if dados.get("tool_name") not in (None, "Bash"):
        return
    comando = (dados.get("tool_input") or {}).get("command") or ""
    nome = decidir(comando)
    if nome:
        print(json.dumps({"hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": "deny",
            "permissionDecisionReason": MOTIVO.format(o=nome),
        }}))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass  # falha aberto: erro do guarda nunca bloqueia o Bash
