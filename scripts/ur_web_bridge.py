#!/usr/bin/env python3
"""
Web Gemini / Mobile App Bridge for Deep Research Super v7
---------------------------------------------------------
Companion daemon: while it runs, the PC engine picks up what the web skill saved within
seconds. While it is off, the `[UR-PLAN]` draft stays and Apps Script (master.gs) takes it.

Watches Account A (account_a_master@gmail.com) via IMAP for `[UR-PLAN*]` drafts and `[UR-V7*]` requests:
  - INBOX unread mail from allowlisted senders (owner_primary@gmail.com, account_a_master, account_b_worker)
  - Drafts saved by Web Gemini on account_a_master (`===END_UR_V7===` or `## PROBLEM` + >=120 chars)

Runs the full local v7 hyper-parallel pipeline and emails `[UR-V7][DONE]` with
Google Docs URL, Drive folder URL, quality metrics, and compressed summary.
"""

from __future__ import annotations

import argparse
import ctypes
import email
import email.policy
import email.utils
import imaplib
import json
import os
import re
import ssl
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import ur_solver
import ur_verify

WEB_V7_RE = re.compile(
    r"^\[UR-(?:V7|PLAN)(?:-(QUICK|FAST|SUPER|MAX|ULTRA|RAW|RAW-QUICK|RAW-MAX|RAW-ULTRA))?\]\s*(.+)$",
    re.I,
)
DEFAULT_ALLOWED_SENDERS = set()


def _log(msg: str) -> None:
    stamp = datetime.now(ur_solver.KST).strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{stamp}] [WEB-BRIDGE] {msg}", flush=True)


def parse_web_v7_subject(subject: str) -> Optional[Tuple[str, bool, str]]:
    """Parse `[UR-V7*]` subject into `(mode, raw_a2a, title)` or None if unrelated."""
    subj = (subject or "").strip()
    m = WEB_V7_RE.match(subj)
    if not m:
        return None
    title = m.group(2).strip()
    if not title or title.upper().startswith(("[DONE]", "[ERROR]")):
        return None
    tag = (m.group(1) or "ULTRA").upper()
    raw_a2a = tag.startswith("RAW")
    # FAST/SUPER are retired names that already-installed Gems may still send.
    mode = "quick" if tag.endswith(("QUICK", "FAST")) else "ultra"
    return mode, raw_a2a, title


def get_allowed_web_senders(env: Dict[str, str]) -> Set[str]:
    allowed: Set[str] = set(DEFAULT_ALLOWED_SENDERS)
    for key in ("GMAIL_USER", "WORKER_B_EMAIL"):
        addr = env.get(key, "").strip().lower()
        if addr:
            allowed.add(addr)
    extra = env.get("ALLOWED_WEB_SENDERS", "")
    for item in re.split(r"[,;\s]+", extra):
        item_c = item.strip().lower()
        if item_c and "@" in item_c:
            allowed.add(item_c)
    return allowed


def is_allowed_web_sender(from_header: str, env: Dict[str, str]) -> Tuple[bool, str]:
    _, addr = email.utils.parseaddr(from_header or "")
    norm = addr.strip().lower()
    if not norm:
        return False, ""
    return (norm in get_allowed_web_senders(env)), norm


def _extract_section_map(text: str) -> Dict[str, str]:
    sections: Dict[str, str] = {}
    current_key = "_PREAMBLE"
    buf: List[str] = []
    for line in text.splitlines():
        hm = re.match(r"^##\s*([A-Za-z0-9_가-힣 -]+?)\s*$", line.strip())
        if hm:
            sections[current_key] = "\n".join(buf).strip()
            current_key = hm.group(1).strip().upper()
            buf = []
        else:
            buf.append(line)
    sections[current_key] = "\n".join(buf).strip()
    return sections


def parse_web_v7_request(
    subject: str,
    raw_body: str,
    default_reply_to: str,
    env: Dict[str, str],
    source: str = "INBOX",
) -> Optional[Dict[str, Any]]:
    """Validate and parse a `[UR-V7*]` email or Draft body into pipeline arguments."""
    parsed_subj = parse_web_v7_subject(subject)
    if not parsed_subj:
        return None
    mode, raw_a2a, title = parsed_subj

    cleaned = ur_verify.sanitize_text(raw_body or "")
    if source.upper() == "DRAFT":
        has_end = "===END_UR_V7===" in cleaned or "===END_UR_PLAN===" in cleaned
        has_struct = bool(re.search(r"(?im)^##\s*(?:PROBLEM|문제)\b", cleaned)) and len(cleaned) >= 120
        if not has_end and not has_struct:
            return None

    cleaned = cleaned.replace("===END_UR_V7===", "").replace("===END_UR_PLAN===", "").strip()
    if len(cleaned) < 12:
        return None

    domain = "auto"
    reply_to = default_reply_to.strip().lower()
    kv_scout_a = ""
    kv_scout_b = ""
    body_lines: List[str] = []
    in_header_kv = True

    for ln in cleaned.splitlines():
        st = ln.strip()
        if in_header_kv and re.match(r"^(?:MODE|DOMAIN|RAW_A2A|REPLY_TO|SCOUT_A|SCOUT_B)\s*:\s*", st, re.I):
            k, v = st.split(":", 1)
            ku = k.strip().upper()
            val = v.strip()
            if ku == "MODE" and val.lower() in {"quick", "fast", "super", "ultra"}:
                mode = "quick" if val.lower() in {"quick", "fast"} else "ultra"
            elif ku == "DOMAIN" and val.lower() in {"auto", "tech", "general"}:
                domain = val.lower()
            elif ku == "RAW_A2A":
                raw_a2a = val.lower() in {"1", "true", "yes", "on"}
            elif ku == "REPLY_TO":
                ok_r, norm_r = is_allowed_web_sender(val, env)
                if ok_r:
                    reply_to = norm_r
            elif ku == "SCOUT_A":
                kv_scout_a = val
            elif ku == "SCOUT_B":
                kv_scout_b = val
            continue
        if st:
            in_header_kv = False
        body_lines.append(ln)

    sec_map = _extract_section_map("\n".join(body_lines))
    problem = (
        sec_map.get("PROBLEM")
        or sec_map.get("문제")
        or sec_map.get("_PREAMBLE")
        or "\n".join(body_lines)
    ).strip()
    if not problem:
        return None

    scout_a = (sec_map.get("SCOUT_A") or sec_map.get("DIRECTION_A") or kv_scout_a).strip()
    scout_b = (sec_map.get("SCOUT_B") or sec_map.get("DIRECTION_B") or kv_scout_b).strip()

    return {
        "title": title,
        "problem": problem,
        "scout_a": scout_a,
        "scout_b": scout_b,
        "mode": mode,
        "domain": domain,
        "raw_a2a": raw_a2a,
        "reply_to": reply_to or default_reply_to,
        "source": source,
    }


def _seen_path(base_dir: Path) -> Path:
    return base_dir / "web_bridge_seen.json"


def load_seen_ids(base_dir: Path) -> List[str]:
    p = _seen_path(base_dir)
    if not p.exists():
        return []
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_seen_ids(base_dir: Path, ids: List[str]) -> None:
    p = _seen_path(base_dir)
    tmp = p.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(ids[-200:], ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, p)


def pc_can_start(base_dir: Path, env: Dict[str, str]) -> bool:
    """False during the cooldown or past the daily limit: a `[UR-PLAN]` draft is then left for Apps Script."""
    try:
        ur_solver.check_and_record_rate_limit(base_dir, env, dry_run=True)
        return True
    except Exception:
        return False


def poll_web_v7_triggers(base_dir: Path, env: Dict[str, str]) -> List[Dict[str, Any]]:
    """Scan Account A Drafts & INBOX UNSEEN for authorized `[UR-V7*]` requests."""
    user, pw = ur_solver.require_credentials(env)
    seen_ids = load_seen_ids(base_dir)
    seen_set = set(seen_ids)
    seen_changed = False
    triggers: List[Dict[str, Any]] = []

    ctx = ssl.create_default_context()
    with imaplib.IMAP4_SSL("imap.gmail.com", 993, ssl_context=ctx, timeout=25) as imap:
        imap.login(user, pw)

        # 1. Scan Account A Drafts (for Web Gemini running inside account_a_master)
        drafts_box = ur_solver.find_special_mailbox(imap, "\\Drafts", ['"[Gmail]/Drafts"', '"[Gmail]/임시보관함"'])
        if drafts_box:
            typ, _ = imap.select(drafts_box, readonly=False)
            if typ != "OK":
                for cand in ('"[Gmail]/Drafts"', '"[Gmail]/임시보관함"'):
                    typ, _ = imap.select(cand, readonly=False)
                    if typ == "OK":
                        break
            if typ == "OK":
                typ_s, data_s = imap.search(None, "ALL")
                if typ_s == "OK" and data_s and data_s[0]:
                    deleted_any = False
                    plan_ok = pc_can_start(base_dir, env)
                    for mid in reversed(data_s[0].split()[-30:]):
                        t_h, h_d = imap.fetch(mid, "(BODY.PEEK[HEADER.FIELDS (SUBJECT MESSAGE-ID)])")
                        if t_h != "OK" or not h_d or not isinstance(h_d[0], tuple):
                            continue
                        hdr = email.message_from_bytes(h_d[0][1])
                        subj = ur_solver.decode_mime_header(hdr.get("Subject", "")).strip()
                        if not parse_web_v7_subject(subj):
                            continue
                        is_plan = subj.upper().startswith("[UR-PLAN")
                        if is_plan and not plan_ok:
                            continue
                        t_f, f_d = imap.fetch(mid, "(RFC822)")
                        if t_f != "OK" or not f_d or not isinstance(f_d[0], tuple):
                            continue
                        full_msg = email.message_from_bytes(f_d[0][1], policy=email.policy.default)
                        raw_body = ur_solver._extract_plain_text(full_msg)
                        req = parse_web_v7_request(subj, raw_body, default_reply_to=user, env=env, source="DRAFT")
                        if req:
                            triggers.append(req)
                            imap.store(mid, "+FLAGS", "\\Deleted")
                            deleted_any = True
                            if is_plan:
                                plan_ok = False  # one at a time; the next would only hit the cooldown
                    if deleted_any:
                        imap.expunge()

        # 2. Scan Account A INBOX UNSEEN (for main account owner_primary or worker/master mail triggers)
        typ_in, _ = imap.select("INBOX", readonly=False)
        if typ_in == "OK":
            typ_u, data_u = imap.search(None, "UNSEEN")
            if typ_u == "OK" and data_u and data_u[0]:
                for mid in data_u[0].split()[-25:]:
                    t_h, h_d = imap.fetch(mid, "(BODY.PEEK[HEADER.FIELDS (SUBJECT FROM MESSAGE-ID)])")
                    if t_h != "OK" or not h_d or not isinstance(h_d[0], tuple):
                        continue
                    hdr = email.message_from_bytes(h_d[0][1])
                    subj = ur_solver.decode_mime_header(hdr.get("Subject", "")).strip()
                    if not parse_web_v7_subject(subj):
                        continue
                    from_hdr = ur_solver.decode_mime_header(hdr.get("From", ""))
                    ok_sender, sender_addr = is_allowed_web_sender(from_hdr, env)
                    if not ok_sender:
                        _log(f"SECURITY: Ignored unauthorized [UR-V7] sender '{sender_addr}' ({subj[:50]})")
                        continue
                    msg_id = (hdr.get("Message-ID") or "").strip() or f"subj:{subj}:{mid.decode(errors='ignore')}"
                    if msg_id in seen_set:
                        imap.store(mid, "+FLAGS", "\\Seen")
                        continue
                    t_f, f_d = imap.fetch(mid, "(RFC822)")
                    if t_f != "OK" or not f_d or not isinstance(f_d[0], tuple):
                        continue
                    full_msg = email.message_from_bytes(f_d[0][1], policy=email.policy.default)
                    raw_body = ur_solver._extract_plain_text(full_msg)
                    req = parse_web_v7_request(subj, raw_body, default_reply_to=sender_addr, env=env, source="INBOX")
                    imap.store(mid, "+FLAGS", "\\Seen")
                    seen_ids.append(msg_id)
                    seen_set.add(msg_id)
                    seen_changed = True
                    if req:
                        triggers.append(req)

    if seen_changed:
        save_seen_ids(base_dir, seen_ids)
    return triggers


def format_done_email_body(result: Dict[str, Any]) -> str:
    full_md = result.get("full_markdown", "")
    summary = ur_solver.extract_compact_summary(full_md, max_chars=4500)
    lines = [
        f"Deep Research Super v7 완료 안내 ({result.get('job_id', '')})",
        "",
        f"- 제목: {result.get('title', '')}" if result.get("title") else f"- CLIENT_REQ_ID: {result.get('client_req_id', '')}",
        f"- 소요시간: {result.get('duration_sec', '')}s ({result.get('execution_mode', '')})",
        f"- 품질 게이트: {result.get('quality_gate', '')} | QA: {result.get('qa_verdict', '')}",
        f"- URL 감사: {result.get('url_health_audit', '')}",
        f"- Google Docs: {result.get('google_docs_url', '(미생성)')}",
        f"- Drive 폴더: {result.get('drive_folder_url', '(미생성)')}",
        f"- 로컬 리포트: {result.get('report_path', '')}",
        "",
        "============================================================",
        summary,
    ]
    return "\n".join(lines)


def process_triggers_once(
    base_dir: Path,
    env: Dict[str, str],
    poll_fn: Optional[Callable[[Path, Dict[str, str]], List[Dict[str, Any]]]] = None,
    pipeline_fn: Optional[Callable[..., Dict[str, Any]]] = None,
    send_fn: Optional[Callable[[str, str, str, str, str], None]] = None,
) -> List[Dict[str, Any]]:
    user, pw = ur_solver.require_credentials(env)
    poller = poll_fn or poll_web_v7_triggers
    runner = pipeline_fn or ur_solver.run_local_v6_pipeline
    sender = send_fn or ur_solver.send_email_smtp

    triggers = poller(base_dir, env)
    outcomes: List[Dict[str, Any]] = []
    for req in triggers:
        title = req["title"]
        reply_to = req["reply_to"]
        _log(f"Picked up {req['source']} trigger: mode={req['mode']}, domain={req['domain']}, reply_to={reply_to}, title={title[:60]}")
        try:
            with ur_solver.acquire_send_lock(base_dir):
                ur_solver.check_and_record_rate_limit(base_dir, env, dry_run=True)
                client_req_id = ur_solver.generate_client_req_id()
                ur_solver.check_and_record_rate_limit(base_dir, env, dry_run=False, client_req_id=client_req_id, title=title)
                req_dir = base_dir / "runs" / client_req_id
                req_dir.mkdir(parents=True, exist_ok=True)
                (req_dir / "request.json").write_text(
                    json.dumps(
                        {
                            "client_req_id": client_req_id,
                            "trigger_source": f"WEB_V7_{req['source']}",
                            "reply_to": reply_to,
                            **req,
                        },
                        ensure_ascii=False,
                        indent=2,
                    ),
                    encoding="utf-8",
                )
                ur_solver.record_job(
                    base_dir,
                    {
                        "client_req_id": client_req_id,
                        "title": title,
                        "engine": f"web-bridge-v7 ({req['source']})",
                        "mode": req["mode"],
                        "sent_at": datetime.now(ur_solver.KST).isoformat(timespec="seconds"),
                        "status": "RUNNING",
                    },
                )

            res = runner(
                base_dir=base_dir,
                env=env,
                client_req_id=client_req_id,
                title=title,
                problem=req["problem"],
                scout_a=req["scout_a"],
                scout_b=req["scout_b"],
                mode=req["mode"],
                domain=req["domain"],
                context_text="",
                raw_a2a=bool(req["raw_a2a"]),
            )
            res.setdefault("title", title)
            done_subj = f"[UR-V7][DONE][{res.get('job_id', client_req_id)}] {title[:70]}"
            sender(user, pw, reply_to, done_subj, format_done_email_body(res))
            _log(f"Completed & notified {reply_to}: {res.get('job_id')} ({res.get('duration_sec')}s)")
            outcomes.append({"ok": True, "result": res, "reply_to": reply_to})
        except Exception as exc:
            err_msg = str(exc)
            _log(f"ERROR running '{title[:50]}': {err_msg}")
            try:
                sender(user, pw, reply_to, f"[UR-V7][ERROR] {title[:70]}", f"Web Bridge v7 실행 오류:\n\n{err_msg}\n")
            except Exception as mail_exc:
                _log(f"Failed sending error notice: {mail_exc}")
            outcomes.append({"ok": False, "error": err_msg, "title": title})
    return outcomes


def _is_pid_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    if os.name == "nt":
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        handle = ctypes.windll.kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
        if not handle:
            return False
        ctypes.windll.kernel32.CloseHandle(handle)
        return True
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def cmd_run(args: argparse.Namespace, base_dir: Path, env: Dict[str, str]) -> int:
    lock_file = base_dir / "web_bridge.lock"
    if lock_file.exists():
        try:
            old_pid = int(lock_file.read_text(encoding="utf-8").strip().splitlines()[0])
            if old_pid != os.getpid() and _is_pid_alive(old_pid):
                raise RuntimeError(f"Web Bridge가 이미 실행 중입니다 (PID={old_pid}).")
        except (ValueError, IndexError):
            pass
    lock_file.write_text(f"{os.getpid()}\n", encoding="utf-8")

    interval = max(5, int(args.interval))
    _log(f"Started Web Gemini v7 Bridge (poll={interval}s, allowlist={sorted(get_allowed_web_senders(env))})")
    try:
        while True:
            try:
                process_triggers_once(base_dir, env)
            except KeyboardInterrupt:
                raise
            except Exception as exc:
                _log(f"Transient poll error (retrying in {interval}s): {exc}")
            time.sleep(interval)
    except KeyboardInterrupt:
        _log("Stopped cleanly by Ctrl+C.")
        return 0
    finally:
        try:
            if lock_file.exists():
                lock_file.unlink()
        except OSError:
            pass


def cmd_once(_args: argparse.Namespace, base_dir: Path, env: Dict[str, str]) -> int:
    outcomes = process_triggers_once(base_dir, env)
    print(f"PROCESSED_TRIGGERS: {len(outcomes)}")
    return 0


def cmd_status(_args: argparse.Namespace, base_dir: Path, env: Dict[str, str]) -> int:
    lock_file = base_dir / "web_bridge.lock"
    running_pid = 0
    if lock_file.exists():
        try:
            cand = int(lock_file.read_text(encoding="utf-8").strip().splitlines()[0])
            if _is_pid_alive(cand):
                running_pid = cand
        except Exception:
            pass
    print(f"WEB_BRIDGE: {'RUNNING (PID=' + str(running_pid) + ')' if running_pid else 'STOPPED'}")
    print(f"ALLOWED_SENDERS: {', '.join(sorted(get_allowed_web_senders(env)))}")
    jobs = [j for j in ur_solver.load_jobs_db(base_dir) if "web-bridge" in str(j.get("engine", "")).lower()]
    print(f"RECENT_WEB_V7_JOBS: {len(jobs)}")
    for j in jobs[-5:]:
        print(f"  - {j.get('sent_at', '')} | {j.get('status', '')} | {j.get('title', '')}")
    return 0


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="Web Gemini / Mobile App Bridge for Deep Research Super v7")
    sub = p.add_subparsers(dest="command", required=True)
    pr = sub.add_parser("run", help="Run continuous IMAP bridge daemon")
    pr.add_argument("--interval", type=int, default=15, help="Poll interval seconds (>=5)")
    sub.add_parser("once", help="Poll once and process any pending [UR-V7*] triggers")
    sub.add_parser("status", help="Check bridge daemon status and allowlist")
    args = p.parse_args(argv)

    base_dir = ur_solver.get_base_dir()
    env = ur_solver.load_env(base_dir)
    if args.command == "run":
        return cmd_run(args, base_dir, env)
    if args.command == "once":
        return cmd_once(args, base_dir, env)
    return cmd_status(args, base_dir, env)


if __name__ == "__main__":
    raise SystemExit(main())
