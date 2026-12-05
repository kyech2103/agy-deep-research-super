#!/usr/bin/env python3
"""
Ultimate Gemini Solver — Local Agent CLI Bridge (AGY / Claude Code)
-------------------------------------------------------------------
Zero-dependency Python stdlib bridge connecting local coding agents
(Antigravity, Claude Code, etc.) to the serverless 2-Account A2A
Breakthrough Engine (`master.gs` + `worker.gs`).

How it works:
  1. `send`: Sends `[UR-START] <title>` (or `[UR-MAX]`) to Account A via Gmail SMTP
     with a unique `CLIENT_REQ_ID` and optional pre-structured `## PROBLEM`,
     `## SCOUT_A`, `## SCOUT_B` sections.
  2. `master.gs` runs the full 2-account A2A breakthrough pipeline in Google Cloud
     (~18-26 min, <=72% quota/account) and emails Account A `[UR 완료]` with
     Google Docs URL, Drive archive URL, and full `*_FINAL_REPORT.md` attachment.
  3. `fetch`: Polls Account A's Inbox via IMAP SSL, extracts the full `.md`
     attachment to `~/.ur_solver/reports/`, and prints a compact token-saving
     summary + links to stdout (or `--full` for complete Markdown).

Usage:
  python ur_solver.py send --title "문제 제목" --problem "상세 설명" --async
  python ur_solver.py send --title "문제 제목" --problem-file brief.md --wait 1800
  python ur_solver.py fetch <CLIENT_REQ_ID> [--wait 600] [--full]
  python ur_solver.py status
"""

from __future__ import annotations

import argparse
import email
import email.header
import email.message
import email.policy
import imaplib
import json
import os
import re
import secrets
import smtplib
import ssl
import sys
import time
from contextlib import contextmanager
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

KST = timezone(timedelta(hours=9))
DEFAULT_POLL_INTERVAL = 20
DEFAULT_MAX_WAIT = 2400
DEFAULT_DAILY_LIMIT = 4
DEFAULT_COOLDOWN_MINUTES = 10


def get_base_dir() -> Path:
    env_dir = os.environ.get("UR_SOLVER_DIR", "").strip()
    base = Path(env_dir) if env_dir else (Path.home() / ".ur_solver")
    base.mkdir(parents=True, exist_ok=True)
    (base / "reports").mkdir(parents=True, exist_ok=True)
    return base


def load_env(base_dir: Path) -> Dict[str, str]:
    env: Dict[str, str] = {}
    env_path = base_dir / ".env"
    if env_path.exists():
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k:
                env[k] = v
    # Allow process environment variables to override .env
    for key in ("GMAIL_USER", "GMAIL_APP_PASSWORD", "MAX_WAIT_SECONDS", "DAILY_LIMIT", "COOLDOWN_MINUTES"):
        if os.environ.get(key):
            env[key] = os.environ[key].strip()
    return env


def load_usage(base_dir: Path) -> Dict[str, Any]:
    default: Dict[str, Any] = {
        "date": "",
        "count": 0,
        "last_ts": 0.0,
        "last_client_req_id": "",
        "last_title": "",
    }
    p = base_dir / "usage.json"
    if not p.exists():
        return default
    try:
        loaded = json.loads(p.read_text(encoding="utf-8"))
        if not isinstance(loaded, dict):
            return default
        return {**default, **loaded}
    except Exception:
        return default


def save_usage(base_dir: Path, data: Dict[str, Any]) -> None:
    p = base_dir / "usage.json"
    tmp = p.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, p)


@contextmanager
def acquire_send_lock(base_dir: Path, timeout_sec: float = 10.0, stale_sec: float = 90.0):
    lock_path = base_dir / ".send.lock"
    deadline = time.time() + timeout_sec
    while True:
        try:
            fd = os.open(str(lock_path), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            os.write(fd, f"{os.getpid()}:{time.time():.0f}\n".encode("ascii"))
            os.close(fd)
            break
        except FileExistsError:
            try:
                if time.time() - lock_path.stat().st_mtime > stale_sec:
                    lock_path.unlink(missing_ok=True)
                    continue
            except OSError:
                pass
            if time.time() >= deadline:
                raise RuntimeError(
                    "[BLOCKED] 다른 발송 프로세스가 실행 중입니다. 잠시 후 `status`로 최근 작업을 확인하세요."
                )
            time.sleep(0.2)
    try:
        yield
    finally:
        try:
            lock_path.unlink(missing_ok=True)
        except OSError:
            pass


def get_rate_limit_state(base_dir: Path, env: Dict[str, str]) -> Tuple[int, int, Dict[str, Any], float]:
    daily_limit = max(1, int(env.get("DAILY_LIMIT", str(DEFAULT_DAILY_LIMIT))))
    cooldown_min = max(0, int(env.get("COOLDOWN_MINUTES", str(DEFAULT_COOLDOWN_MINUTES))))
    today = datetime.now(KST).date().isoformat()
    now_ts = time.time()
    usage = load_usage(base_dir)
    if usage.get("date") != today:
        usage = {
            "date": today,
            "count": 0,
            "last_ts": float(usage.get("last_ts", 0.0) or 0.0),
            "last_client_req_id": usage.get("last_client_req_id", ""),
            "last_title": usage.get("last_title", ""),
        }
    last_ts = float(usage.get("last_ts", 0.0) or 0.0)
    elapsed_min = (now_ts - last_ts) / 60.0 if last_ts > 0 else float("inf")
    return daily_limit, cooldown_min, usage, elapsed_min


def check_and_record_rate_limit(
    base_dir: Path,
    env: Dict[str, str],
    dry_run: bool = False,
    client_req_id: str = "",
    title: str = "",
) -> None:
    daily_limit, cooldown_min, usage, elapsed_min = get_rate_limit_state(base_dir, env)
    if int(usage["count"]) >= daily_limit:
        raise RuntimeError(
            f"[BLOCKED] 오늘 일일 실행 상한({daily_limit}회)에 도달했습니다. "
            "2계정 쿼터 보호를 위해 발송을 중단합니다 (.env DAILY_LIMIT로 조정 가능)."
        )
    if cooldown_min > 0 and elapsed_min < cooldown_min:
        wait_left = round(cooldown_min - elapsed_min, 1)
        msg_lines = [
            f"[BLOCKED] 쿨다운({cooldown_min}분) 중입니다. {wait_left}분 후 다시 시도하세요."
        ]
        last_id = usage.get("last_client_req_id", "")
        if last_id:
            msg_lines.append(f"LAST_CLIENT_REQ_ID: {last_id}")
            if usage.get("last_title"):
                msg_lines.append(f"LAST_TITLE: {usage['last_title']}")
            msg_lines.append(
                f'HINT: 이미 발송된 동일 작업이라면 재발송하지 말고 `python "{Path(__file__).resolve()}" fetch {last_id}`로 회수하세요.'
            )
        raise RuntimeError("\n".join(msg_lines))
    if not dry_run:
        usage["count"] = int(usage["count"]) + 1
        usage["last_ts"] = time.time()
        if client_req_id:
            usage["last_client_req_id"] = client_req_id
        if title:
            usage["last_title"] = title
        save_usage(base_dir, usage)


def require_credentials(env: Dict[str, str]) -> Tuple[str, str]:
    user = env.get("GMAIL_USER", "").strip()
    pw = env.get("GMAIL_APP_PASSWORD", "").replace(" ", "").strip()
    if not user or not pw or "account_a_master" in user or "xxxx" in pw:
        raise RuntimeError(
            "Gmail 자격 증명이 설정되지 않았습니다. "
            f"{get_base_dir() / '.env'}에 GMAIL_USER(Account A)와 GMAIL_APP_PASSWORD를 입력하세요."
        )
    return user, pw


def generate_client_req_id() -> str:
    now_kst = datetime.now(KST).strftime("%Y%m%d-%H%M%S")
    suffix = secrets.token_hex(2).upper()
    return f"CLI-{now_kst}-{suffix}"


def build_request_body(
    client_req_id: str,
    problem: str,
    scout_a: str = "",
    scout_b: str = "",
) -> str:
    lines = [f"CLIENT_REQ_ID: {client_req_id}", ""]
    if scout_a.strip() and scout_b.strip():
        lines.extend(
            [
                "## PROBLEM",
                problem.strip(),
                "",
                "## SCOUT_A",
                scout_a.strip(),
                "",
                "## SCOUT_B",
                scout_b.strip(),
            ]
        )
    else:
        lines.append(problem.strip())
    return "\n".join(lines).strip() + "\n"


def send_start_email(
    user: str,
    pw: str,
    title: str,
    body: str,
    allow_max: bool = False,
    raw_a2a: bool = False,
) -> str:
    if raw_a2a and allow_max:
        tag = "[UR-RAW-MAX]"
    elif raw_a2a:
        tag = "[UR-RAW]"
    elif allow_max:
        tag = "[UR-MAX]"
    else:
        tag = "[UR-START]"
    subject = f"{tag} {title.strip()}"

    msg = email.message.EmailMessage()
    msg["From"] = user
    msg["To"] = user
    msg["Subject"] = subject
    msg.set_content(body, subtype="plain", charset="utf-8")

    ctx = ssl.create_default_context()
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ctx, timeout=30) as smtp:
        smtp.login(user, pw)
        smtp.send_message(msg)
    return subject


def decode_mime_header(value: Optional[str]) -> str:
    if not value:
        return ""
    parts = email.header.decode_header(value)
    decoded: List[str] = []
    for chunk, charset in parts:
        if isinstance(chunk, bytes):
            decoded.append(chunk.decode(charset or "utf-8", errors="replace"))
        else:
            decoded.append(str(chunk))
    return "".join(decoded)


def parse_completion_message(raw_bytes: bytes) -> Dict[str, Any]:
    msg = email.message_from_bytes(raw_bytes, policy=email.policy.default)
    subject = decode_mime_header(msg.get("Subject", ""))
    plain_parts: List[str] = []
    md_attachment: Optional[Tuple[str, str]] = None

    if msg.is_multipart():
        for part in msg.walk():
            ctype = part.get_content_type()
            disp = str(part.get("Content-Disposition") or "")
            filename = part.get_filename()
            if filename:
                filename = decode_mime_header(filename)
            if filename and (filename.lower().endswith(".md") or "attachment" in disp.lower()):
                payload = part.get_payload(decode=True) or b""
                charset = part.get_content_charset() or "utf-8"
                text = payload.decode(charset, errors="replace")
                if filename.lower().endswith(".md") or md_attachment is None:
                    md_attachment = (filename, text)
            elif ctype == "text/plain" and "attachment" not in disp.lower():
                payload = part.get_payload(decode=True) or b""
                charset = part.get_content_charset() or "utf-8"
                plain_parts.append(payload.decode(charset, errors="replace"))
    else:
        payload = msg.get_payload(decode=True) or b""
        charset = msg.get_content_charset() or "utf-8"
        plain_parts.append(payload.decode(charset, errors="replace"))

    body = "\n".join(plain_parts).strip()

    def _hdr(name: str) -> str:
        m = re.search(rf"^{name}\s*:\s*(.+)$", body, flags=re.MULTILINE)
        return m.group(1).strip() if m else ""

    status = "FAILED" if "[UR 중단]" in subject else "COMPLETED"
    return {
        "status": status,
        "subject": subject,
        "client_req_id": _hdr("CLIENT_REQ_ID"),
        "job_id": _hdr("JOB_ID"),
        "google_docs_url": _hdr("GOOGLE_DOCS_URL"),
        "drive_folder_url": _hdr("DRIVE_FOLDER_URL"),
        "quality_gate": _hdr("QUALITY_GATE"),
        "qa_verdict": _hdr("QA_VERDICT"),
        "execution_mode": _hdr("EXECUTION_MODE"),
        "output_mode": _hdr("OUTPUT_MODE") or "HUMAN_PLAYBOOK",
        "url_health_audit": _hdr("URL_HEALTH_AUDIT"),
        "body": body,
        "attachment_name": md_attachment[0] if md_attachment else "",
        "full_markdown": md_attachment[1].strip() if md_attachment else body,
    }


def find_all_mail_mailbox(imap: imaplib.IMAP4_SSL) -> Optional[str]:
    """Finds the localized Gmail All Mail folder via RFC6154 \\All special-use flag."""
    try:
        typ, lines = imap.list()
        if typ != "OK" or not lines:
            return None
        for raw in lines:
            line = raw.decode("utf-8", errors="replace") if isinstance(raw, bytes) else str(raw)
            if "\\All" in line:
                m = re.search(r'"([^"]+)"\s*$', line)
                if m:
                    return f'"{m.group(1)}"'
                parts = line.rsplit(" ", 1)
                if len(parts) == 2:
                    return parts[1].strip()
    except Exception:
        return None
    return None


def fetch_completion_once(
    user: str,
    pw: str,
    client_req_id: str,
) -> Optional[Dict[str, Any]]:
    ctx = ssl.create_default_context()
    with imaplib.IMAP4_SSL("imap.gmail.com", 993, ssl_context=ctx) as imap:
        imap.login(user, pw)
        candidates: List[str] = []
        all_mail = find_all_mail_mailbox(imap)
        if all_mail:
            candidates.append(all_mail)
        candidates.extend(['"[Gmail]/All Mail"', "INBOX"])
        for mailbox in candidates:
            typ, _ = imap.select(mailbox, readonly=True)
            if typ == "OK":
                break
        # Search for messages mentioning the exact CLIENT_REQ_ID
        typ, data = imap.search(None, "TEXT", f'"{client_req_id}"')
        if typ != "OK" or not data or not data[0]:
            return None

        ids = data[0].split()
        # Inspect newest first
        for msg_id in reversed(ids[-15:]):
            typ, msg_data = imap.fetch(msg_id, "(RFC822)")
            if typ != "OK" or not msg_data:
                continue
            raw = None
            for item in msg_data:
                if isinstance(item, tuple) and len(item) >= 2:
                    raw = item[1]
                    break
            if not raw:
                continue
            parsed = parse_completion_message(raw)
            subj = parsed["subject"]
            if (
                ("[UR 완료]" in subj or "[UR 중단]" in subj)
                and parsed["client_req_id"].upper() == client_req_id.upper()
            ):
                return parsed
    return None


def extract_compact_summary(full_md: str, max_chars: int = 3200) -> str:
    """
    Extracts Section 1 (Final Recommended Solution & Steps) + Section 3 (Plan B)
    + AUDIT metadata to save ~70-85% of AGY / Claude Code context tokens.
    """
    text = (full_md or "").strip()
    if len(text) <= max_chars:
        return text

    sections: List[str] = []
    # Match ## headings cleanly
    splits = list(re.finditer(r"(?m)^##\s+.+$", text))
    if not splits:
        return text[:max_chars] + "\n\n...(중략: 전체 원문 파일 참조)"

    for idx, m in enumerate(splits):
        heading = m.group(0).strip()
        start = m.start()
        end = splits[idx + 1].start() if idx + 1 < len(splits) else len(text)
        block = text[start:end].strip()

        if re.search(r"최종\s*권장\s*해법|결론|실행\s*단계", heading):
            sections.append(block[:2100] + ("\n...(이하 원문 파일 참조)" if len(block) > 2100 else ""))
        elif re.search(r"플랜\s*B|차선책", heading):
            sections.append(block[:700] + ("\n...(이하 원문 파일 참조)" if len(block) > 700 else ""))
        elif re.search(r"검증\s*메타데이터|AUDIT", heading, flags=re.IGNORECASE):
            sections.append(block[:500])
        elif re.search(r"독립\s*3티어|Triage\s*QA", heading, flags=re.IGNORECASE):
            sections.append(block[:900] + ("\n...(이하 원문 파일 참조)" if len(block) > 900 else ""))

    if not sections:
        return text[:max_chars] + "\n\n...(중략: 전체 원문 파일 참조)"

    joined = "\n\n".join(sections)
    if len(joined) > max_chars + 400:
        return joined[: max_chars + 400] + "\n\n...(중략: 전체 원문 파일 참조)"
    return joined


def load_jobs_db(base_dir: Path) -> List[Dict[str, Any]]:
    p = base_dir / "jobs.json"
    if not p.exists():
        return []
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_jobs_db(base_dir: Path, jobs: List[Dict[str, Any]]) -> None:
    p = base_dir / "jobs.json"
    p.write_text(json.dumps(jobs[-50:], ensure_ascii=False, indent=2), encoding="utf-8")


def record_job(base_dir: Path, entry: Dict[str, Any]) -> None:
    jobs = load_jobs_db(base_dir)
    jobs = [j for j in jobs if j.get("client_req_id") != entry.get("client_req_id")]
    jobs.append(entry)
    save_jobs_db(base_dir, jobs)


def save_report_and_print(
    base_dir: Path,
    result: Dict[str, Any],
    show_full: bool = False,
) -> int:
    job_id = result["job_id"] or result["client_req_id"]
    safe_id = re.sub(r"[^A-Za-z0-9_-]+", "_", job_id)
    report_path = base_dir / "reports" / f"{safe_id}.md"
    full_md = result["full_markdown"]
    report_path.write_text(full_md, encoding="utf-8")

    # Update jobs.json status
    jobs = load_jobs_db(base_dir)
    for j in jobs:
        if j.get("client_req_id") == result["client_req_id"]:
            j["status"] = result["status"]
            j["job_id"] = result["job_id"]
            j["report_path"] = str(report_path)
            j["google_docs_url"] = result["google_docs_url"]
            j["drive_folder_url"] = result["drive_folder_url"]
    save_jobs_db(base_dir, jobs)

    print(f"STATUS: {result['status']}")
    print(f"CLIENT_REQ_ID: {result['client_req_id']}")
    print(f"JOB_ID: {result['job_id']}")
    if result["quality_gate"]:
        print(f"QUALITY_GATE: {result['quality_gate']}")
    if result.get("qa_verdict"):
        print(f"QA_VERDICT: {result['qa_verdict']}")
    if result.get("execution_mode"):
        print(f"EXECUTION_MODE: {result['execution_mode']}")
    if result.get("url_health_audit"):
        print(f"URL_HEALTH_AUDIT: {result['url_health_audit']}")
    if result["google_docs_url"]:
        print(f"GOOGLE_DOCS_URL: {result['google_docs_url']}")
    if result["drive_folder_url"]:
        print(f"DRIVE_FOLDER_URL: {result['drive_folder_url']}")
    print(f"SAVED_REPORT: {report_path}")
    print(f"FULL_CHARS: {len(full_md)}")
    print("---")

    if show_full or result["status"] == "FAILED":
        print(full_md)
    else:
        summary = extract_compact_summary(full_md)
        saved_pct = (
            round((1.0 - len(summary) / max(1, len(full_md))) * 100, 1)
            if len(full_md) > len(summary)
            else 0.0
        )
        print(f"[COMPACT SUMMARY — {len(summary)}/{len(full_md)} chars, {saved_pct}% context saved]\n")
        print(summary)

    return 0 if result["status"] == "COMPLETED" else 2


def poll_until_ready(
    user: str,
    pw: str,
    client_req_id: str,
    wait_sec: int,
    poll_interval: int,
) -> Optional[Dict[str, Any]]:
    deadline = time.monotonic() + max(0, wait_sec)
    while True:
        found = fetch_completion_once(user, pw, client_req_id)
        if found:
            return found
        if time.monotonic() >= deadline:
            return None
        sleep_time = min(poll_interval, max(1, int(deadline - time.monotonic())))
        time.sleep(sleep_time)


def cmd_send(args: argparse.Namespace, base_dir: Path, env: Dict[str, str]) -> int:
    if not getattr(args, "approved", False):
        raise RuntimeError(
            "[BLOCKED] 사용자 명시 승인 없이는 11~13호출 2계정 파이프라인을 발송할 수 없습니다. "
            "사용자에게 질문·비용/시간을 안내하고 승인을 받은 뒤 --approved 플래그를 붙여 실행하세요."
        )
    user, pw = require_credentials(env)
    problem = args.problem or ""
    if args.problem_file:
        problem = Path(args.problem_file).read_text(encoding="utf-8")
    if not problem.strip():
        raise RuntimeError("--problem 또는 --problem-file 중 하나는 필수입니다.")

    with acquire_send_lock(base_dir):
        check_and_record_rate_limit(base_dir, env, dry_run=True)

        client_req_id = generate_client_req_id()
        body = build_request_body(
            client_req_id=client_req_id,
            problem=problem,
            scout_a=args.scout_a or "",
            scout_b=args.scout_b or "",
        )
        subject = send_start_email(
            user,
            pw,
            args.title,
            body,
            allow_max=args.max,
            raw_a2a=args.raw_a2a,
        )
        check_and_record_rate_limit(
            base_dir,
            env,
            dry_run=False,
            client_req_id=client_req_id,
            title=args.title,
        )

        record_job(
            base_dir,
            {
                "client_req_id": client_req_id,
                "title": args.title,
                "subject": subject,
                "allow_max": bool(args.max),
                "raw_a2a": bool(args.raw_a2a),
                "sent_at": datetime.now(KST).isoformat(timespec="seconds"),
                "status": "RUNNING",
            },
        )

    if args.async_mode or args.wait <= 0:
        print("STATUS: DISPATCHED")
        print(f"CLIENT_REQ_ID: {client_req_id}")
        print(f"SUBJECT: {subject}")
        print("ESTIMATED_TIME: 38-58 min (Pure-Google v5, 2 accounts, 11-13 calls w/ Wave 0 + conditional Discard-All W4.5, ~20-38% 5h quota/account, $0 API)")
        print(f"FETCH_CMD: python \"{Path(__file__).resolve()}\" fetch {client_req_id}")
        return 0

    max_wait = int(env.get("MAX_WAIT_SECONDS", DEFAULT_MAX_WAIT))
    wait_sec = min(args.wait, max_wait)
    if args.wait > max_wait:
        print(f"[WARN] --wait {args.wait}s clamped to MAX_WAIT_SECONDS={max_wait}s", file=sys.stderr)

    print(f"[INFO] Dispatched {client_req_id}. Polling up to {wait_sec}s...", file=sys.stderr)
    result = poll_until_ready(user, pw, client_req_id, wait_sec, args.interval)
    if not result:
        print("STATUS: PENDING")
        print(f"CLIENT_REQ_ID: {client_req_id}")
        print("HINT: 아직 Google Cloud에서 파이프라인 실행 중입니다. 잠시 후 아래 명령으로 회수하세요:")
        print(f"FETCH_CMD: python \"{Path(__file__).resolve()}\" fetch {client_req_id}")
        return 1
    return save_report_and_print(base_dir, result, show_full=args.full)


def cmd_fetch(args: argparse.Namespace, base_dir: Path, env: Dict[str, str]) -> int:
    user, pw = require_credentials(env)
    target_id = args.client_req_id
    if target_id == "--latest" or not target_id:
        jobs = load_jobs_db(base_dir)
        if not jobs:
            raise RuntimeError("최근 발송한 작업 이력이 없습니다.")
        target_id = jobs[-1]["client_req_id"]

    max_wait = int(env.get("MAX_WAIT_SECONDS", DEFAULT_MAX_WAIT))
    wait_sec = min(max(0, args.wait), max_wait)
    result = poll_until_ready(user, pw, target_id, wait_sec, args.interval)
    if not result:
        print("STATUS: PENDING")
        print(f"CLIENT_REQ_ID: {target_id}")
        print("HINT: 아직 완료 메일이 도착하지 않았습니다. 5분 뒤 다시 fetch를 실행하세요.")
        return 1
    return save_report_and_print(base_dir, result, show_full=args.full)


def cmd_status(args: argparse.Namespace, base_dir: Path, env: Dict[str, str]) -> int:
    daily_limit, cooldown_min, usage, elapsed_min = get_rate_limit_state(base_dir, env)
    print(f"TODAY_USAGE: {usage['count']}/{daily_limit}")
    if cooldown_min > 0 and elapsed_min < cooldown_min:
        print(f"COOLDOWN: ACTIVE ({round(cooldown_min - elapsed_min, 1)}분 남음)")
    else:
        print(f"COOLDOWN: READY ({cooldown_min}분 제한)")
    jobs = load_jobs_db(base_dir)
    if not jobs:
        print("기록된 작업이 없습니다.")
        return 0
    for j in jobs[-10:]:
        print(
            f"{j.get('sent_at', '')} | {j.get('client_req_id', '')} | "
            f"{j.get('status', 'UNKNOWN'):9s} | {j.get('title', '')}"
        )
        if j.get("google_docs_url"):
            print(f"   Docs: {j['google_docs_url']}")
        if j.get("report_path"):
            print(f"   File: {j['report_path']}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Ultimate Gemini Solver CLI (AGY / Claude Code Bridge)")
    sub = p.add_subparsers(dest="command", required=True)

    ps = sub.add_parser("send", help="Trigger a new 2-account A2A breakthrough run")
    ps.add_argument("--title", required=True, help="Short job title")
    ps.add_argument("--problem", default="", help="Problem brief, constraints, success criteria")
    ps.add_argument("--problem-file", default="", help="Path to Markdown file containing problem brief")
    ps.add_argument("--scout-a", default="", help="Optional custom SCOUT_A direction (primary specs)")
    ps.add_argument("--scout-b", default="", help="Optional custom SCOUT_B direction (walls & workarounds)")
    ps.add_argument("--max", action="store_true", help="Use [UR-MAX] to allow emergency 8th slot/account quality rewrite")
    ps.add_argument(
        "--raw-a2a",
        dest="raw_a2a",
        action="store_true",
        help="Use [UR-RAW] to output compact English/code solver bundle at Wave 5 for local AGY/Claude Code",
    )
    ps.add_argument("--async", dest="async_mode", action="store_true", help="Return immediately with CLIENT_REQ_ID")
    ps.add_argument("--wait", type=int, default=0, help="Wait synchronously up to N seconds (0 = async)")
    ps.add_argument("--interval", type=int, default=DEFAULT_POLL_INTERVAL, help="IMAP poll interval (sec)")
    ps.add_argument("--full", action="store_true", help="Print full Markdown instead of compact summary")
    ps.add_argument("--approved", action="store_true", help="Confirm explicit user approval before triggering 11-13 calls")

    pf = sub.add_parser("fetch", help="Fetch completed report by CLIENT_REQ_ID (or omit for latest)")
    pf.add_argument("client_req_id", nargs="?", default="", help="CLIENT_REQ_ID (omit for latest)")
    pf.add_argument("--wait", type=int, default=0, help="Poll up to N seconds if not ready yet")
    pf.add_argument("--interval", type=int, default=DEFAULT_POLL_INTERVAL, help="IMAP poll interval (sec)")
    pf.add_argument("--full", action="store_true", help="Print full Markdown instead of compact summary")

    sub.add_parser("status", help="List recent CLI jobs")
    return p


def main(argv: Optional[List[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    base_dir = get_base_dir()
    env = load_env(base_dir)
    try:
        if args.command == "send":
            return cmd_send(args, base_dir, env)
        if args.command == "fetch":
            return cmd_fetch(args, base_dir, env)
        if args.command == "status":
            return cmd_status(args, base_dir, env)
        return 1
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
