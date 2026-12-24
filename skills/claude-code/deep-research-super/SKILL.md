---
name: deep-research-super
description: Delegate complex, ambiguous, or deadlocked engineering, architecture, and policy problems to a 2-account ($0 external API) Dual-Track v7 12-slot 4-Neon pipeline and retrieve a verified execution playbook plus Google Docs archive.
---

# `deep-research-super` (v7 Dual-Track · Claude Code Skill)

## When to Use
- Multi-constraint architecture decisions, blocked production debugging, or policy/cost trade-offs where a single search cannot resolve hidden traps.
- When you want primary-source verbatim verification (`QUOTE:"..."`), an independent Zero-Shared-SPOF Plan B, live HTTP 404 / PyPI / npm package checks, and an 8-Gate audited Markdown + Google Docs playbook without burning main coding-agent tokens.

> **Do NOT use** for simple local file edits.
> **Never include** secrets, `.env` tokens, passwords, or private emails inside `--problem` or `--title`.

## Modes
- `--mode quick`: ~5–8 min (3–4 calls; 2-worker Wave 1 -> Judge -> conditional QA)
- `--mode ultra` *(default)*: ~12 min (10–12 calls; Pre-Scout -> STORM 4–6 workers -> Markov Reflection -> Wave 2 duel -> Synth Judge -> 8-Gate + Wave 3.5 QA)
- `--cloud`: Serverless Apps Script execution on Account A + B (works even if PC is turned off)
- `--raw-a2a`: Compact English/code specification for direct agent consumption

## Commands

1. Check connectivity (Account A IMAP & Account A/B Web Apps v7.0):
   ```bash
   python ~/.ur_solver/ur_solver.py status
   ```
2. Ask the user for confirmation, then launch with `--approved`:
   ```bash
   python ~/.ur_solver/ur_solver.py send \
     --title "<concise title <= 30 chars>" \
     --problem "Goal: ... / Constraints: ... / Key comparisons: ..." \
     --mode ultra --async --approved
   ```
   Put the installed versions of the software involved and every must-keep condition (for example, a logged-in browser) in `--problem`; without them the report may fix bugs you do not have. The OS edition and versions of common tools named in the request are attached automatically (`ENV_ATTACHED`); tell the user this when asking.
   An identical request within 24h returns the saved report instantly (`CACHE: HIT`, no quota used). Add `--fresh` when current facts matter.
3. Retrieve compact summary + `GOOGLE_DOCS_URL` + full Markdown path (`~/.ur_solver/reports/`):
   ```bash
   python ~/.ur_solver/ur_solver.py fetch <CLIENT_REQ_ID>
   ```
   `STATUS: PREVIEW_QA_PENDING` means the report is usable but not yet fact-checked by QA. Tell the user so, and run `fetch <CLIENT_REQ_ID> --final --wait 600` for the QA-patched version.
