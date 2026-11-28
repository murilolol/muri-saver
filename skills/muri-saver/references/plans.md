# What runs out first, by plan (checked 2026-11)

Provider limits change often. This table is advice about where the pressure
usually is, not a quota sheet: no message counts here, check the provider's
plan page and the host's usage view for real numbers.

| Plan | What usually runs out first | Advice |
|---|---|---|
| Claude Pro / Max (formerly Max 5x) | The 5h window, then the weekly cap | Short sessions, no marathon contexts, lower effort for mechanical work |
| Claude Ultra (formerly Max 20x) | The weekly cap (no 5h window on the verified account; weekly multiplier not confirmed) | Watch the weekly percentage; `/compact` does not lower it, fewer large-context turns do |
| Claude Team / Enterprise | Not confirmed (limits are set per organization) | Check the admin usage view; apply the same short-session habits |
| Claude API / pay-as-you-go | Money (tokens billed) | Context size and cache expiry drive cost; close idle long sessions |
| ChatGPT (Codex) | Not confirmed | Check the plan limits on the provider's page; `python ~/.claude/scripts/usage-status.py --codex` shows the detected plan |
| Google (Gemini CLI / Antigravity) | Not confirmed (5h window plus weekly, per docs/llm-chain.md) | Check the provider's page before relying on a number |

Cache TTL and the idle-session rule live in the global instructions
(CLAUDE.md), not here.
