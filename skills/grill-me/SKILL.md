---
name: grill-me
description: Relentless interview that sharpens a plan or design. Always asks through the agent's native question tool, recommended option first. Use on "grill me" or when consequential choices remain unresolved.
---

# grill-me

Interview the user until you share an understanding. Map the plan as a
**design tree**: each decision branches into the decisions that hang off it.
Read the request, earlier answers and project evidence first; never re-ask an
established preference or an already authorized action.

## How to ask

Every question goes through the **native question tool** of the host when it
exists in this session, never as loose text; if it does not, use the numbered list:

| Host | Tool | Notes |
|---|---|---|
| Claude Code | `AskUserQuestion` | One call per round; `multiSelect: true` when several options can apply |
| Codex | numbered list in the chat | `request_user_input` exists only in Plan mode or behind an experimental flag: use it when the session has it, otherwise the numbered list (same format as Antigravity) |
| Gemini CLI | `ask_user` | Up to 4 questions per call: split a larger round into batches |
| Antigravity | numbered list in the chat | No native tool confirmed: one numbered question, options lettered, reply by number |
| Anything else | numbered list in the chat | Same format as above |

- Put the recommended option **first** and append `(Recommended)` to its label.
- Use multi-select only where the tool supports it and the options combine.
- Give each option a short consequence, so the choice is informed.
- Required answers are separate from optional preferences. A question is not a
  permission prompt.

## Rounds

1. The **frontier** is every decision whose prerequisites are already settled.
   Ask the whole frontier of a round together (in batches the tool allows).
2. The answers reshape the tree: recompute the frontier and ask the next round.
   A question that depends on one still open belongs to a later round.
3. Facts are your job: look them up (files, grep, history) instead of asking.
   Keep researching while a question waits; hold only the work that depends on
   the answer.
4. Broad redesign: cover the 5-8 unresolved axes that really exist. Narrow
   choice: 1-3 questions. Never invent questions to fill a quota.
5. Done when the frontier is empty and nothing is silently assumed. Summarize
   the chosen scope once, wait for the user's confirmation, then carry the task
   through validation.
