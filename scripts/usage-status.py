#!/usr/bin/env python3
"""Print current Claude Code usage/limit status, formatted pt-BR. Com --codex: plano e janelas do Codex."""
import json
import os
import sys
from datetime import datetime, timezone

HOME = os.environ.get("USERPROFILE") or os.path.expanduser("~")
DIAS = ["segunda-feira", "terca-feira", "quarta-feira", "quinta-feira",
        "sexta-feira", "sabado", "domingo"]


def local_tz():
    """(fuso, nome): MURI_SAVER_TZ ou o timezone do muri-saver.json; sem nada (ou sem tzdata), o do sistema."""
    name = os.environ.get("MURI_SAVER_TZ")
    if not name:
        try:
            with open(os.environ.get("MURI_SAVER_CONFIG") or os.path.join(HOME, ".claude", "muri-saver.json"),
                      encoding="utf-8") as f:
                name = json.load(f).get("timezone")
        except (OSError, ValueError, AttributeError):
            name = None
    try:
        from zoneinfo import ZoneInfo
        return ZoneInfo(name), name
    except Exception:
        return datetime.now().astimezone().tzinfo, "fuso local"


def fmt_dt(dt):
    return f"{dt.day:02d}/{dt.month:02d}/{dt.year} as {dt.hour:02d}:{dt.minute:02d}"


def fmt_delta(delta):
    total = int(delta.total_seconds())
    if total <= 0:
        return "ja deveria ter resetado"
    days, rem = divmod(total, 86400)
    hours, rem = divmod(rem, 3600)
    minutes, seconds = divmod(rem, 60)
    parts = []
    if days:
        parts.append(f"{days}d")
    if hours or days:
        parts.append(f"{hours}h")
    parts.append(f"{minutes}min")
    if not days and not hours:
        parts.append(f"{seconds}s")
    return " ".join(parts)


def level_tag(pct):
    if pct >= 90:
        return "CRITICO"
    if pct >= 75:
        return "ALERTA"
    if pct >= 50:
        return "ATENCAO"
    return "OK"


def codex_base():
    """Mesma precedencia do doctor (lib/plan.mjs): paths.codexDir do muri-saver.json, CODEX_HOME, ~/.codex."""
    cfg = os.environ.get("MURI_SAVER_CONFIG") or os.path.join(HOME, ".claude", "muri-saver.json")
    try:
        with open(cfg, encoding="utf-8-sig") as f:
            d = (json.load(f).get("paths") or {}).get("codexDir")
        if isinstance(d, str) and d:
            return d
    except (OSError, ValueError, AttributeError):
        pass
    return os.environ.get("CODEX_HOME") or os.path.join(HOME, ".codex")


def codex_latest_rate_limits():
    """rate_limits do ultimo token_count do rollout mais novo (ate 5 tentativas) em $CODEX_HOME/sessions. Nunca le auth.json."""
    base = codex_base()
    files = []
    for root, _, names in os.walk(os.path.join(base, "sessions")):
        for n in names:
            if n.startswith("rollout-") and n.endswith(".jsonl"):
                p = os.path.join(root, n)
                try:
                    files.append((os.path.getmtime(p), p))
                except OSError:
                    pass
    for _, p in sorted(files, reverse=True)[:5]:
        try:
            with open(p, "rb") as f:
                size = f.seek(0, os.SEEK_END)
                start = max(0, size - 256 * 1024)
                f.seek(start)
                lines = f.read().decode("utf-8", "replace").split("\n")
        except OSError:
            continue
        if start > 0:
            lines = lines[1:]  # primeira linha cortada no meio
        for line in reversed(lines):
            if '"token_count"' not in line:
                continue
            try:
                o = json.loads(line)
            except ValueError:
                continue
            pl = o.get("payload") if isinstance(o, dict) else None
            if not isinstance(pl, dict):
                continue
            if pl.get("type") == "token_count" and isinstance(pl.get("rate_limits"), dict):
                return pl["rate_limits"]
    return None


def window_label(minutes):
    if minutes == 300:
        return "Janela de 5h "
    if minutes == 10080:
        return "Semanal (7d) "
    if not minutes:
        return "Janela       "
    return f"Janela de {minutes // 60}h" if minutes % 60 == 0 else f"Janela de {minutes}min"


def main_codex():
    rl = codex_latest_rate_limits()
    if not rl:
        print(f"Uso do Codex -- sem rollout com rate_limits em {os.path.join(codex_base(), 'sessions')}")
        return
    tz, tz_name = local_tz()
    now = datetime.now(tz)
    print(f"Uso do Codex -- plano: {rl.get('plan_type') or 'desconhecido'} ({tz_name})")
    print("(do ultimo token_count do rollout mais novo: so atualiza quando o Codex roda)")
    for key in ("primary", "secondary"):
        w = rl.get(key)
        if not isinstance(w, dict) or not isinstance(w.get("used_percent"), (int, float)):
            continue
        pct = round(w["used_percent"])
        text = f"{window_label(w.get('window_minutes'))}: {pct:3d}% usado [{level_tag(pct)}]"
        if w.get("resets_at"):
            reset_dt = datetime.fromtimestamp(w["resets_at"], tz=timezone.utc).astimezone(tz)
            text += f" -- reseta {fmt_dt(reset_dt)} -> faltam {fmt_delta(reset_dt - now)}"
        print(text)


def main():
    if "--codex" in sys.argv[1:]:
        return main_codex()
    path = os.path.join(HOME, ".claude.json")
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    cached = data.get("cachedUsageUtilization") or {}
    util = cached.get("utilization") or {}
    tz, tz_name = local_tz()
    now = datetime.now(tz)
    weekday = DIAS[now.weekday()]

    print(f"Uso do Claude Code -- hoje, {weekday}, {fmt_dt(now)} ({tz_name})")

    # `cachedUsageUtilization` so FRESCA quanto a ultima vez que o proprio
    # Claude Code sincronizou com o servidor (normalmente ao abrir /usage ou
    # no inicio da sessao) -- NAO e recalculado em tempo real a cada turno.
    # Depois de uma sequencia pesada de tool calls sem reabrir /usage, o
    # numero aqui pode estar bem atras do uso real (achado real 2026-09-10:
    # mostrou 2% com o uso real ja em 18%). Avisar quando estiver velho em
    # vez de reportar silenciosamente um numero desatualizado.
    fetched_ms = cached.get("fetchedAtMs")
    if fetched_ms:
        fetched_dt = datetime.fromtimestamp(fetched_ms / 1000, tz=timezone.utc)
        age = datetime.now(timezone.utc) - fetched_dt
        age_min = int(age.total_seconds() // 60)
        if age_min >= 10:
            print(f"[AVISO] dado sincronizado ha {age_min}min -- pode estar desatualizado, "
                  f"abra /usage na sessao pra forcar um refresh antes de confiar no numero")
        else:
            print(f"(sincronizado ha {age_min}min)")
    print()

    so_semanal = util.get("five_hour") is None and (util.get("seven_day") or {}).get("utilization") is not None
    for key, label in (("five_hour", "Janela de 5h "), ("seven_day", "Semanal (7d) ")):
        entry = util.get(key) or {}
        pct = entry.get("utilization")
        resets_at = entry.get("resets_at")
        if pct is None or not resets_at:
            print(f"{label}: " + ("plano sem janela 5h (so semanal)" if key == "five_hour" and so_semanal
                                  else "sem dado disponivel"))
            continue
        pct = round(pct)
        reset_dt = datetime.fromisoformat(resets_at).astimezone(tz)
        remaining = reset_dt - now
        print(f"{label}: {pct:3d}% usado [{level_tag(pct)}] -- reseta {fmt_dt(reset_dt)} -> faltam {fmt_delta(remaining)}")


if __name__ == "__main__":
    main()
