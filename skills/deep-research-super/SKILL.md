---
name: deep-research-super
description: Use ONLY when the user calls this skill by name (/deep-research-super, "딥리서치 슈퍼 써서", "딥 리서치 슈퍼로 조사해"). A problem without the name is not a reason to use it. Asks the one question that decides the most, then sends the problem to about 12 parallel Gemini workers on the user's own two Gemini web accounts and returns a checked report (10-20 minutes). Not for deep-ask, which is the short one.
---

# `deep-research-super`

Order that must not change: **the user's problem -> one deciding question -> the user's answer -> parallel run -> report.** Never answer the problem yourself in place of the run, and never skip the question to save time.

## When to Use
- Something keeps happening and nobody knows why, and the clues are too few to tell (a fault, a failed experiment, a bug, a recurring conflict at work).
- The goal is clear but the user's own conditions rule out the usual solutions.
- It always returns a best answer and a runner-up. If nothing meets every condition, it says which condition the answer breaks and which one, relaxed by how much, would open a better way.
- When you want primary-source verbatim verification (`QUOTE:"..."`), an independent Zero-Shared-SPOF Plan B, live HTTP 404 / PyPI / npm package checks, and an 8-Gate audited Markdown + Google Docs playbook without burning main coding-agent tokens.

> **Do NOT use** for simple local file edits.
> **Never include** secrets, `.env` tokens, passwords, or private emails inside `--problem` or `--title`.

## Modes
- `--mode quick`: ~6–9 min (3–4 calls; 2 workers who think first and then look up -> Judge -> conditional QA)
- `--mode ultra` *(default)*: ~12 min, up to 20 for `cause`/`plan` (12 calls): 4 workers think without searching -> 4 look up only what separates their candidates -> 1 argues for the best answer, 1 against it -> Judge writes -> 8-Gate + QA. ~12 min for `facts` (12 calls): 6 scouts search -> 4 cross-check -> Judge -> 8-Gate + QA
- `--cloud`: Serverless Apps Script execution on Account A + B (works even if PC is turned off)
- `--raw-a2a`: Compact English/code specification for direct agent consumption

## Approach (choose by how the answer is reached, not by field)
| `--approach` | When |
|---|---|
| `cause` | Something happens and the reason is unknown. Workers first reason out mechanisms, patterns, what the obvious cause cannot explain and causes outside the usual suspects; then others look up look-alike cases, cheap separating checks and interim measures. |
| `plan` | The goal is known, the conditions block the way. Workers first sort real limits from assumed ones and build routes backward from the goal, in other orders, splits and stand-ins; then others look up the limits' exact wording, people who managed under similar ones, and the arithmetic. |
| `facts` | Checking or comparing what is true today. |

Cause unknown and conditions tight at once: use `cause` first, then `plan` as a follow-up. `auto` guesses from the wording; name it yourself when you can.

## Before sending: one deciding question
1. Read what you can yourself first (files, logs, photos, earlier messages). Do not ask for those.
2. Think of the 3-5 answers that look most likely to you, and find the one fact that would change their order the most.
3. Ask the user that **one** question, in one short message, and stop there until they answer. Good ones: exact symptom and timing, what changed just before it began, whether all of them do it or only some, what was tried and what happened, which limit is truly fixed. In the same message say that the answer starts a run of 10-20 minutes that uses about 12 Gemini calls, and that the text goes to their two Gemini accounts.
4. Their answer is the approval to send. "I don't know" is an answer too: write it as `모름: ...` and go on. Ask a second question only if the answer makes the first one pointless.
5. Skip the question only when the user says to start at once, or when nothing they could tell you would change the order. Say so in one line.
6. Write one fact or condition per sentence in the problem. Each sentence becomes a row (REQ1, REQ2, ...) that every candidate answer is held against, up to 16 rows. Keep exact error texts and numbers. Add no fact the user did not give, and never your own guess at the cause.

## Commands

1. Check connectivity (Account A IMAP and both Web Apps):
   ```bash
   python ~/.deep_research_super/ur_solver.py status
   ```
2. After the user has answered the question, write the problem to a UTF-8 file and launch:
   ```bash
   python ~/.deep_research_super/ur_solver.py send \
     --title "<concise title <= 30 chars>" \
     --problem-file "<file with one fact per line: 목표, 본 것, 해 본 것, 못 하는 것, 모름>" \
     --approach cause|plan|facts --mode ultra --async --approved
   ```
   Put the installed versions of the software involved and every must-keep condition (for example, a logged-in browser) in `--problem`; without them the report may fix bugs you do not have. The OS edition and versions of common tools named in the request are attached automatically (`ENV_ATTACHED`); tell the user this when asking, or pass `--domain general` to leave them out.
   An identical request within 24h returns the saved report instantly (`CACHE: HIT`, no quota used). Add `--fresh` when current facts matter.
3. Retrieve compact summary + `GOOGLE_DOCS_URL` + full Markdown path (`~/.deep_research_super/reports/`):
   ```bash
   python ~/.deep_research_super/ur_solver.py fetch <CLIENT_REQ_ID>
   ```
   `STATUS: PREVIEW_QA_PENDING` means the report is usable but not yet fact-checked by QA. Tell the user so, and run `fetch <CLIENT_REQ_ID> --final --wait 600` for the QA-patched version.
4. Continue when the user comes back with something new - a check from the report was done, an attempt failed, a condition changed:
   ```bash
   python ~/.deep_research_super/ur_solver.py send --follow-up <CLIENT_REQ_ID> \
     --problem "<only what was newly found, one fact per sentence>" --async --approved
   ```
   It re-scores the earlier candidates instead of starting over (`quick`, ~6-9 min; add `--mode ultra` if the main conclusion fell). When you deliver a report, tell the user which check to do first and that its result can be fed back this way. If the result already matches a branch in the report, just follow that branch; no new run is needed.

On Windows PowerShell use `"$env:USERPROFILE\.deep_research_super\ur_solver.py"` instead of `~/`.

- `[BLOCKED] ... --allow-private`: the text looks like it holds an address, phone number, password or card number. Take it out; use `--allow-private` only for a false alarm.
- `[UPDATE]`: a new version is out. Tell the user in one line, with the command it printed. Run that command only if they ask.
- Before the user acts on a legal, money or safety claim, check it at its source yourself.
