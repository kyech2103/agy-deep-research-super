---
name: deep-research-super
description: Get the best available answer (and a runner-up) to a real problem - daily life, research, field work, coding, business - in a minute or two through the user's own Gemini web accounts, together with the one or two things to look at that would change the answer. Use when the user is stuck on a cause or a decision, asks for "deep-research-super" or "딥리서치 슈퍼", or comes back with what they saw.
---

# deep-research-super

One Gemini web call, usually 1-2 minutes, up to about 6 when the inboxes are resting. Give the command at least 9 minutes. The answer is about 2,000 characters. Do not send the same problem twice to double-check it: Gemini tends to copy its earlier answer. Continue the case with `--seen-file` instead.

## Before you send

1. Collect what is already knowable yourself: files, logs, photos, earlier messages. Do not make the user type what you can read.
2. Write the problem in plain Korean in this order: what it is, what happened when, what was tried and what came of it, limits, what is unknown (`모름: ...`). Keep exact error texts and numbers. Never add a fact the user did not give, and never write your own guess at the cause into it.
3. Leave out names, emails, passwords, serial numbers and the company's name. The text leaves this computer.

The user asking for this skill on a problem is the approval to send it. Ask only if the text would have to contain something private.

## Ask

Write the problem to a UTF-8 text file with your file tool, then pass the file. Quotes and line breaks inside the text break a command line argument, so do not put the text itself in the command.

```bash
S="$HOME/.deep_research_super/deep_research.py"; [ -f "$S" ] || S="$HOME/.ur_solver/deep_research.py"
python "$S" --title "<30자 이내>" --problem-file "<문제 글 파일>"
```

On Windows PowerShell (which does not expand `~/` for external commands):

```powershell
$s = "$env:USERPROFILE\.deep_research_super\deep_research.py"; if (!(Test-Path $s)) { $s = "$env:USERPROFILE\.ur_solver\deep_research.py" }
python $s --title "<30자 이내>" --problem-file "<문제 글 파일>"
```

Show `## 지금 답` and `## 이것만 확인하세요` first, trimmed to one screen without changing the causes, branches or numbers. If you see a mistake in them (a wrong date, a claim the problem contradicts), say so. Before the user acts on a legal, money or safety claim, check it at its source yourself: the answer has not been fact-checked. Do not ask the user anything extra.

## When the user comes back with what they saw

For a fault with an unknown cause this is the step that finds it. The first answer mostly says where to look, so do not present its top cause as settled.

If a listed branch already covers it, point to that branch; no new call is needed. Otherwise:

```bash
S="$HOME/.deep_research_super/deep_research.py"; [ -f "$S" ] || S="$HOME/.ur_solver/deep_research.py"
python "$S" --case <CASE_ID> --seen-file "<본 것 그대로 적은 파일>"
```

```powershell
$s = "$env:USERPROFILE\.deep_research_super\deep_research.py"; if (!(Test-Path $s)) { $s = "$env:USERPROFILE\.ur_solver\deep_research.py" }
python $s --case <CASE_ID> --seen-file "<본 것 그대로 적은 파일>"
```

The earlier answer and the new facts go along by themselves.

- `[BUSY]`: every inbox is resting (15 minutes each). Wait a few minutes, then send the saved question again with only `--case <CASE_ID>`.
- `[TIMEOUT]`: the same, after 15 minutes. Cases are kept in `~/.deep_research_super/asks/` (or `~/.ur_solver/asks/` on older installs).
- `[없는 주소]`: that source does not exist. Say so, and do not rely on the claim it was meant to support.
- `[UPDATE]`: a new version is out. After the answer, tell the user in one line, with the command it printed. Run that command only if they ask.
