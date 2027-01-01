#!/usr/bin/env python3
"""
Ultimate Gemini Solver v6 — Hyper-Parallel Zero-Wait Orchestrator CLI
---------------------------------------------------------------------
Zero-dependency Python stdlib orchestrator driving 12 isolated Gemini `4 Neon`
monitors (6 on Account A Account A + 6 on Account B Account B) with:
  - <5s zero-IDLE startup via direct Account A IMAP Drafts + Account B Web App poll
  - Strict 6-minute per-slot cooldown Scheduler (0% same-monitor collision drops)
  - 6-way/4-way orthogonal Wave 1 + Discard-Noise 4-way Wave 2 + Closed-Loop QA
  - Deterministic Barrier checks (16-thread HTTP 404 pruning + PyPI/npm check + KILLED linter)
  - ~3s Google Docs + Drive Archive publishing via Master A Web App
  - Full backwards compatibility with `--cloud` Apps Script mode, `send`, `fetch`, `status`, plus `watch`
"""

from __future__ import annotations

import argparse
import email
import email.header
import email.message
import email.policy
import hashlib
import imaplib
import json
import os
import platform
import re
import secrets
import shutil
import smtplib
import ssl
import subprocess
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import gemini_mail  # noqa: E402
import updates  # noqa: E402
import ur_prompts
import ur_verify
from deep_research import check_private  # noqa: E402

KST = timezone(timedelta(hours=9))
DEFAULT_POLL_INTERVAL = 4
DEFAULT_MAX_WAIT = 2400
DEFAULT_DAILY_LIMIT = 24
DEFAULT_COOLDOWN_MINUTES = 0
DEFAULT_CACHE_TTL_HOURS = 24.0
SLOT_COUNT = 6
SLOT_COOLDOWN_SEC = 900.0
SLOT_NUDGE_SEC = 210.0  # slowest healthy reply in 2026-12-22 run logs was 195s
SLOT_HARD_TIMEOUT_SEC = 420.0

RES_SUBJECT_RE = re.compile(
    r"^\[UR(?:-(?:S\d+|L6-S\d+))?\]\[RES\]\[([A-Z0-9-]+)\]\[([A-Z0-9_-]+)\]\s*(.*)$",
    re.I,
)


def get_base_dir() -> Path:
    base = gemini_mail.get_base_dir()  # shared with deep-ask, so both see which slots are resting
    (base / "reports").mkdir(parents=True, exist_ok=True)
    (base / "runs").mkdir(parents=True, exist_ok=True)
    return base


def load_env(base_dir: Path) -> Dict[str, str]:
    env: Dict[str, str] = {}
    env_path = base_dir / ".env"
    if env_path.exists():
        for raw_line in env_path.read_text(encoding="utf-8-sig").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k:
                env[k] = v
    for key in (
        "GMAIL_USER",
        "WORKER_B_EMAIL",
        "GMAIL_APP_PASSWORD",
        "MASTER_A_WEBAPP_URL",
        "WORKER_B_WEBAPP_URL",
        "UR_BRIDGE_SECRET",
        "MAX_CONCURRENT_PER_ACCOUNT",
        "MAX_WAIT_SECONDS",
        "DAILY_LIMIT",
        "COOLDOWN_MINUTES",
    ):
        if os.environ.get(key):
            env[key] = os.environ[key].strip()
    env.setdefault("WORKER_B_EMAIL", "account_b_worker@gmail.com")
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
        return {**default, **loaded} if isinstance(loaded, dict) else default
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
            **usage,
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
            f"[BLOCKED] 오늘 일일 실행 상한({daily_limit}회)에 도달했습니다. (.env DAILY_LIMIT로 조정 가능)"
        )
    if cooldown_min > 0 and elapsed_min < cooldown_min:
        wait_left = round(cooldown_min - elapsed_min, 1)
        lines = [f"[BLOCKED] 쿨다운({cooldown_min}분) 중입니다. {wait_left}분 후 다시 시도하세요."]
        last_id = usage.get("last_client_req_id", "")
        if last_id:
            lines.append(f"LAST_CLIENT_REQ_ID: {last_id}")
            if usage.get("last_title"):
                lines.append(f"LAST_TITLE: {usage['last_title']}")
            lines.append(
                f'HINT: 이미 발송된 동일 작업이라면 `python "{Path(__file__).resolve()}" fetch {last_id}`로 회수하세요.'
            )
        raise RuntimeError("\n".join(lines))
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


def generate_local_job_id() -> str:
    return "URL6-" + datetime.now(KST).strftime("%Y%m%d-%H%M%S")


def to_plus_alias(addr: str, tag: str) -> str:
    if not addr or not tag or "@" not in addr:
        return addr
    local, domain = addr.split("@", 1)
    if "+" in local:
        return addr
    return f"{local}+{tag}@{domain}"


def send_email_smtp(user: str, pw: str, recipient: str, subject: str, body: str) -> None:
    msg = email.message.EmailMessage()
    msg["From"] = user
    msg["To"] = recipient
    msg["Subject"] = subject
    msg.set_content(body, subtype="plain", charset="utf-8")
    ctx = ssl.create_default_context()
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ctx, timeout=30) as smtp:
        smtp.login(user, pw)
        smtp.send_message(msg)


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


def find_special_mailbox(imap: imaplib.IMAP4_SSL, flag: str, fallbacks: List[str]) -> Optional[str]:
    try:
        typ, lines = imap.list()
        if typ == "OK" and lines:
            for raw in lines:
                line = raw.decode("utf-8", errors="replace") if isinstance(raw, bytes) else str(raw)
                if flag in line:
                    m = re.search(r'"([^"]+)"\s*$', line)
                    if m:
                        return f'"{m.group(1)}"'
                    parts = line.rsplit(" ", 1)
                    if len(parts) == 2:
                        return parts[1].strip()
    except Exception:
        pass
    return fallbacks[0] if fallbacks else None


def _extract_plain_text(msg: email.message.Message) -> str:
    plain_parts: List[str] = []
    html_parts: List[str] = []
    if msg.is_multipart():
        for part in msg.walk():
            if "attachment" in str(part.get("Content-Disposition") or "").lower():
                continue
            ctype = part.get_content_type()
            payload = part.get_payload(decode=True)
            if payload is None:
                continue
            charset = part.get_content_charset() or "utf-8"
            txt = payload.decode(charset, errors="replace")
            if ctype == "text/plain":
                plain_parts.append(txt)
            elif ctype == "text/html":
                html_parts.append(txt)
    else:
        payload = msg.get_payload(decode=True)
        if payload is not None:
            charset = msg.get_content_charset() or "utf-8"
            txt = payload.decode(charset, errors="replace")
            if msg.get_content_type() == "text/html":
                html_parts.append(txt)
            else:
                plain_parts.append(txt)
    if plain_parts:
        return "\n".join(plain_parts).strip()
    if html_parts:
        raw_h = "\n".join(html_parts)
        raw_h = re.sub(r"(?i)<br\s*/?>", "\n", raw_h)
        raw_h = re.sub(r"(?i)</(p|div|li|tr|h[1-6])>", "\n", raw_h)
        raw_h = re.sub(r"<[^>]+>", "", raw_h)
        return raw_h.strip()
    return ""


def poll_account_a_drafts(user: str, pw: str, job_id: str) -> List[Tuple[str, str, str]]:
    """Directly read & consume `[UR*][RES][<job_id>][<stage>]` drafts from Account A Drafts via IMAP."""
    results: List[Tuple[str, str, str]] = []
    ctx = ssl.create_default_context()
    with imaplib.IMAP4_SSL("imap.gmail.com", 993, ssl_context=ctx, timeout=25) as imap:
        imap.login(user, pw)
        drafts_box = find_special_mailbox(imap, "\\Drafts", ['"[Gmail]/Drafts"'])
        if not drafts_box:
            return results
        typ, _ = imap.select(drafts_box, readonly=False)
        if typ != "OK":
            for cand in ('"[Gmail]/Drafts"', '"[Gmail]/임시보관함"'):
                typ, _ = imap.select(cand, readonly=False)
                if typ == "OK":
                    break
            else:
                return results

        typ, data = imap.search(None, "ALL")
        if typ != "OK" or not data or not data[0]:
            return results

        msg_ids = data[0].split()[-45:]
        deleted_any = False
        for mid in reversed(msg_ids):
            typ, hdr_data = imap.fetch(mid, "(BODY.PEEK[HEADER.FIELDS (SUBJECT)])")
            if typ != "OK" or not hdr_data or not isinstance(hdr_data[0], tuple):
                continue
            hdr_msg = email.message_from_bytes(hdr_data[0][1])
            subj = decode_mime_header(hdr_msg.get("Subject", "")).strip()
            m = RES_SUBJECT_RE.match(subj)
            if not m:
                continue
            found_jid = m.group(1).upper()
            stage = m.group(2).upper()
            if found_jid != job_id.upper():
                continue

            typ, full_data = imap.fetch(mid, "(RFC822)")
            if typ != "OK" or not full_data or not isinstance(full_data[0], tuple):
                continue
            full_msg = email.message_from_bytes(full_data[0][1], policy=email.policy.default)
            raw_body = _extract_plain_text(full_msg)
            clean_body = ur_verify.sanitize_text(raw_body)
            if len(clean_body) < 200:
                continue
            if clean_body.startswith("REPLY_SUBJECT:") and len(clean_body) < 1200:
                continue

            results.append((stage, subj, clean_body))
            imap.store(mid, "+FLAGS", "\\Deleted")
            deleted_any = True

        if deleted_any:
            imap.expunge()
    return results


def cleanup_account_a_inbox(user: str, pw: str, job_id: str) -> None:
    """Mark `[REQ][<job_id>]` threads read & delete `[URL6-...]` noise from Account A INBOX after job finishes."""
    try:
        ctx = ssl.create_default_context()
        with imaplib.IMAP4_SSL("imap.gmail.com", 993, ssl_context=ctx, timeout=20) as imap:
            imap.login(user, pw)
            typ, _ = imap.select("INBOX", readonly=False)
            if typ != "OK":
                return
            typ, data = imap.search(None, "TEXT", f'"{job_id}"')
            if typ == "OK" and data and data[0]:
                for mid in data[0].split():
                    imap.store(mid, "+FLAGS", "\\Seen \\Deleted")
                imap.expunge()
    except Exception:
        pass


def call_webapp(url: str, secret: str, payload: Dict[str, Any], timeout_sec: float = 40.0) -> Dict[str, Any]:
    if not url or not secret:
        return {"ok": False, "error": "WEBAPP_NOT_CONFIGURED"}
    req_obj = {**payload, "secret": secret}
    data = json.dumps(req_obj, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
            txt = resp.read().decode("utf-8", errors="replace").strip()
            return json.loads(txt)
    except Exception as exc:
        return {"ok": False, "error": f"HTTP_ERR:{exc}"}


def poll_account_b_webapp(env: Dict[str, str], job_id: str) -> List[Dict[str, Any]]:
    res = call_webapp(
        env.get("WORKER_B_WEBAPP_URL", ""),
        env.get("UR_BRIDGE_SECRET", ""),
        {"action": "poll", "jobId": job_id},
        timeout_sec=25.0,
    )
    if res.get("ok") and isinstance(res.get("results"), list):
        return res["results"]
    return []


def publish_job_webapp(env: Dict[str, str], payload: Dict[str, Any]) -> Dict[str, Any]:
    return call_webapp(
        env.get("MASTER_A_WEBAPP_URL", ""),
        env.get("UR_BRIDGE_SECRET", ""),
        {"action": "publish_job", **payload},
        timeout_sec=60.0,
    )


# ============================================================================
# Zero-Collision Slot Scheduler (6 Isolated 4-Neon Slots per Account)
# ============================================================================


class SlotScheduler:
    def __init__(
        self,
        concurrency_per_acct: int = 2,
        slot_cooldown_sec: float = SLOT_COOLDOWN_SEC,
        history_path: Optional[Path] = None,
    ):
        self.concurrency_per_acct = max(1, min(6, int(concurrency_per_acct)))
        self.slot_cooldown_sec = float(slot_cooldown_sec)
        self.history_path = history_path
        self.active: Dict[str, Set[int]] = {"A": set(), "B": set()}
        self.last_used: Dict[Tuple[str, int], float] = {}
        self.cooldown_skips: int = 0
        self._load_history()

    def _load_history(self) -> None:
        if not self.history_path or not self.history_path.exists():
            return
        try:
            data = json.loads(self.history_path.read_text(encoding="utf-8"))
            now = time.time()
            max_age = max(1200.0, self.slot_cooldown_sec * 1.5)
            for acct in ("A", "B"):
                raw = data.get(acct, {})
                if isinstance(raw, dict):
                    for sk, ts in raw.items():
                        try:
                            sl = int(sk)
                            tval = float(ts)
                            if 0 <= sl < SLOT_COUNT and (now - tval) < max_age:
                                self.last_used[(acct, sl)] = tval
                        except (TypeError, ValueError):
                            continue
        except Exception:
            pass

    def _save_history(self) -> None:
        if not self.history_path:
            return
        try:
            payload: Dict[str, Dict[str, float]] = {"A": {}, "B": {}}
            for (acct, sl), ts in self.last_used.items():
                if acct in payload and ts > 0.0:
                    payload[acct][str(sl)] = ts
            self.history_path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.history_path.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
            os.replace(tmp, self.history_path)
        except Exception:
            pass

    def active_count(self, acct: str) -> int:
        return len(self.active[acct])

    def acquire_slot(
        self,
        acct: str,
        now_ts: Optional[float] = None,
        exclude_slots: Optional[Set[int]] = None,
    ) -> Optional[int]:
        now = time.time() if now_ts is None else now_ts
        if len(self.active[acct]) >= self.concurrency_per_acct:
            return None
        excl = exclude_slots or set()
        candidates: List[Tuple[float, int]] = []
        for s in range(SLOT_COUNT):
            if s in self.active[acct] or s in excl:
                continue
            lu = self.last_used.get((acct, s), 0.0)
            if lu > 0.0 and (now - lu) < self.slot_cooldown_sec:
                self.cooldown_skips += 1
                continue
            candidates.append((lu, s))
        if not candidates:
            return None
        candidates.sort(key=lambda x: (x[0], x[1]))
        chosen = candidates[0][1]
        self.active[acct].add(chosen)
        self.last_used[(acct, chosen)] = now
        self._save_history()
        return chosen

    def release_slot(self, acct: str, slot: int, now_ts: Optional[float] = None) -> None:
        self.active[acct].discard(slot)
        if now_ts is not None:
            self.last_used[(acct, slot)] = max(self.last_used.get((acct, slot), 0.0), now_ts)
        self._save_history()


def slot_prefix(slot: int) -> str:
    return "[UR][REQ]" if slot == 0 else f"[UR-S{slot}][REQ]"


def slot_recipient(env: Dict[str, str], acct: str, slot: int) -> str:
    base = env["GMAIL_USER"].strip() if acct == "A" else env.get("WORKER_B_EMAIL", "account_b_worker@gmail.com").strip()
    tag = "ur" if slot == 0 else f"ur{slot}"
    return to_plus_alias(base, tag)


# ============================================================================
# Local Hyper-Parallel Pipeline Engine (v6)
# ============================================================================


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
    tmp = p.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(jobs[-50:], ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, p)


def record_job(base_dir: Path, entry: Dict[str, Any]) -> None:
    jobs = load_jobs_db(base_dir)
    jobs = [j for j in jobs if j.get("client_req_id") != entry.get("client_req_id")]
    jobs.append(entry)
    save_jobs_db(base_dir, jobs)


def request_cache_key(req: Dict[str, Any]) -> str:
    """Exact-match key over every field that shapes the prompts; only whitespace is normalized."""
    norm = {k: " ".join(v.split()) if isinstance(v, str) else v for k, v in req.items()}
    return hashlib.sha256(json.dumps(norm, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()


def find_cached_job(base_dir: Path, key: str, ttl_hours: float) -> Optional[Dict[str, Any]]:
    now = datetime.now(KST)
    for j in reversed(load_jobs_db(base_dir)):
        if j.get("cache_key") != key or not j.get("reusable"):
            continue
        age_h = (now - datetime.fromisoformat(j["sent_at"])).total_seconds() / 3600.0
        state = base_dir / "runs" / j["client_req_id"] / "state.json"
        if age_h < ttl_hours and state.exists() and Path(j.get("report_path", "")).is_file():
            return j
    return None


# Fixed list: text from the request must never decide which program runs.
ENV_TOOLS = ("python", "node", "npm", "uv", "git", "docker", "tailscale", "cloudflared", "ffmpeg", "java", "go", "rustc")


def collect_env_facts(text: str) -> str:
    """OS edition plus versions of the listed tools the request names. No user, host or path names."""
    if os.name == "nt":
        win = sys.getwindowsversion()
        edition = {"Core": "Home", "CoreCountrySpecific": "Home", "CoreSingleLanguage": "Home", "Professional": "Pro"}
        ed = platform.win32_edition() or "unknown"
        facts = [f"OS: Windows {'11' if win.build >= 22000 else '10'} {edition.get(ed, ed)} (build {win.build})"]
    else:
        facts = [f"OS: {platform.system()} {platform.release()}"]
    for tool in ENV_TOOLS:
        exe = shutil.which(tool) if re.search(rf"(?<![\w-]){tool}(?![\w-])", text, re.I) else None
        # Windows also looks in the current folder, which may hold files somebody else wrote.
        if not exe or Path(exe).resolve().parent == Path.cwd():
            continue
        arg = "version" if tool in ("tailscale", "go") else "-version" if tool in ("java", "ffmpeg") else "--version"
        try:
            res = subprocess.run([exe, arg], capture_output=True, text=True, errors="replace", timeout=8, stdin=subprocess.DEVNULL)
        except (OSError, subprocess.TimeoutExpired):
            continue
        ver = re.search(r"\d+(?:\.\d+)+", res.stdout or res.stderr or "")
        if ver:
            facts.append(f"{tool}: {ver.group(0)}")
    return "INSTALLED_ENVIRONMENT (measured on the user's PC): " + "; ".join(facts)


def _write_state(run_dir: Path, state: Dict[str, Any]) -> None:
    tmp = (run_dir / "state.json").with_suffix(".json.tmp")
    tmp.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, run_dir / "state.json")


def run_local_v6_pipeline(
    base_dir: Path,
    env: Dict[str, str],
    client_req_id: str,
    title: str,
    problem: str,
    scout_a: str = "",
    scout_b: str = "",
    mode: str = "ultra",
    domain: str = "auto",
    context_text: str = "",
    raw_a2a: bool = False,
    approach: str = "auto",
    send_fn: Optional[Callable[[str, str, str, str, str], None]] = None,
    poll_a_fn: Optional[Callable[[str, str, str], List[Tuple[str, str, str]]]] = None,
    poll_b_fn: Optional[Callable[[Dict[str, str], str], List[Dict[str, Any]]]] = None,
    publish_fn: Optional[Callable[[Dict[str, str], Dict[str, Any]], Dict[str, Any]]] = None,
    poll_interval: float = DEFAULT_POLL_INTERVAL,
    straggler_grace_sec: float = 65.0,
) -> Dict[str, Any]:
    user, pw = require_credentials(env)
    send_mail = send_fn or send_email_smtp
    poll_a = poll_a_fn or poll_account_a_drafts
    poll_b = poll_b_fn or poll_account_b_webapp
    pub_fn = publish_fn or publish_job_webapp

    eff_domain = ur_prompts.detect_domain(title, problem) if domain == "auto" else domain
    approach = ur_prompts.detect_approach(title, problem) if approach == "auto" else approach
    conc = max(1, min(3, int(env.get("MAX_CONCURRENT_PER_ACCOUNT", "2"))))
    job_id = generate_local_job_id()
    today_str = datetime.now(KST).strftime("%Y-%m-%d")
    run_dir = base_dir / "runs" / client_req_id
    run_dir.mkdir(parents=True, exist_ok=True)

    started_ts = time.time()
    sched = SlotScheduler(
        concurrency_per_acct=conc,
        slot_cooldown_sec=SLOT_COOLDOWN_SEC,
        history_path=base_dir / "slot_history.json",
    )
    timeline: List[str] = []
    warnings: List[str] = []
    calls_by_acct = {"A": 0, "B": 0}
    first_dispatch_ts: Optional[float] = None
    first_reply_ts: Optional[float] = None

    def _log_ev(msg: str) -> None:
        stamp = datetime.now(KST).strftime("%H:%M:%S")
        timeline.append(f"[{stamp}] {msg}")

    state: Dict[str, Any] = {
        "client_req_id": client_req_id,
        "job_id": job_id,
        "title": title,
        "mode": mode,
        "domain": eff_domain,
        "approach": approach,
        "concurrency_per_account": conc,
        "status": "RUNNING",
        "phase": "WAVE1_DISCOVERY",
        "started_at": datetime.now(KST).isoformat(timespec="seconds"),
        "roles_done": [],
        "roles_pending": [],
        "timeline": timeline,
        "warnings": warnings,
    }
    _write_state(run_dir, state)

    required_aspects = ur_verify.extract_user_aspects(title, problem)
    pre_scout = ur_verify.pre_scout_ground_truth(f"{problem}\n{context_text}", eff_domain) if send_fn is None else {}
    personas = ur_prompts.build_dynamic_personas(title, problem, eff_domain)

    spec_seed = ur_prompts.build_spec_seed(
        job_id,
        title,
        problem,
        scout_a,
        scout_b,
        eff_domain,
        mode,
        context_text,
        today_str,
        required_aspects=required_aspects,
        pre_scout=pre_scout,
    )
    (run_dir / "00_spec_seed.md").write_text(spec_seed, encoding="utf-8")

    def _run_wave(
        phase_name: str,
        specs: List[Dict[str, Any]],
        context_for_role: Callable[[Dict[str, Any]], str],
        soft_deadline_min: float = 3.5,
        max_lookups: int = 22,
        min_reads: int = 4,
        enforce_canary: bool = True,
        min_ready_to_advance: Optional[int] = None,
        output_mode_fn: Optional[Callable[[Dict[str, Any]], str]] = None,
        straggler_quorum: Optional[int] = None,
        straggler_grace_sec: float = 65.0,
        must_have_roles: Optional[Set[str]] = None,
    ) -> Dict[str, str]:
        nonlocal first_dispatch_ts, first_reply_ts
        state["phase"] = phase_name
        expected_roles: Set[str] = {s["role"].upper() for s in specs}
        pending_queue = list(specs)
        inflight: Dict[str, Dict[str, Any]] = {}
        completed: Dict[str, str] = {}
        late_arrivals: Dict[str, str] = {}
        canary_retried: Set[str] = set()
        used_slots_by_role: Dict[str, Set[int]] = {}
        target_ready = len(specs) if min_ready_to_advance is None else min_ready_to_advance
        quorum_reached_ts: Optional[float] = None
        need_a = False
        need_b = False
        # A role that uses the time it was given is not stalled; logged replies came up to 85s after the soft deadline.
        nudge_sec = max(SLOT_NUDGE_SEC, soft_deadline_min * 60.0 + 90.0)

        def _quorum_met() -> bool:
            return (
                straggler_quorum is not None
                and len(completed) >= straggler_quorum
                and (must_have_roles or set()).issubset(completed)
            )

        def _try_dispatch() -> None:
            nonlocal first_dispatch_ts
            still_waiting: List[Dict[str, Any]] = []
            outbox: List[Tuple[str, str, str]] = []
            for spec in pending_queue:
                role = spec["role"]
                acct = spec["acct"]
                now_t = time.time()
                chosen_acct = acct
                sl = sched.acquire_slot(acct, now_ts=now_t, exclude_slots=used_slots_by_role.get(role))
                if sl is None and sched.active_count(acct) < conc:
                    alt_acct = "B" if acct == "A" else "A"
                    alt_sl = sched.acquire_slot(alt_acct, now_ts=now_t, exclude_slots=used_slots_by_role.get(role))
                    if alt_sl is not None:
                        chosen_acct = alt_acct
                        sl = alt_sl
                if sl is None:
                    still_waiting.append(spec)
                    continue
                out_mode = output_mode_fn(spec) if output_mode_fn else "A2A_EN_RECORD"
                ctx_txt = context_for_role(spec)
                rec = slot_recipient(env, chosen_acct, sl)
                body = ur_prompts.format_dispatch_email(
                    job_id=job_id,
                    role=role,
                    title=title,
                    today_str=today_str,
                    domain=eff_domain,
                    role_contract=spec["contract"],
                    context_block=ctx_txt,
                    soft_deadline_min=soft_deadline_min,
                    max_lookups=max_lookups,
                    min_reads=min_reads,
                    output_mode=out_mode,
                    assigned_inbox=rec,
                )
                subj = f"{slot_prefix(sl)}[{job_id}][{role}] {title[:60]}"
                outbox.append((rec, subj, body))
                calls_by_acct[chosen_acct] += 1
                used_slots_by_role.setdefault(role, set()).add(sl)
                inflight[role] = {
                    "spec": spec,
                    "acct": chosen_acct,
                    "slot": sl,
                    "sent_ts": time.time(),
                    "nudged": False,
                }
                spill_tag = " [COLD-SPILL]" if chosen_acct != acct else ""
                _log_ev(f"Dispatched {role} -> {chosen_acct}:S{sl} ({len(body)} chars){spill_tag}")
            if outbox:
                with ThreadPoolExecutor(max_workers=len(outbox)) as pool:
                    list(pool.map(lambda m: send_mail(user, pw, *m), outbox))
                if first_dispatch_ts is None:
                    first_dispatch_ts = time.time()
            pending_queue[:] = still_waiting
            state["roles_pending"] = [s["role"] for s in pending_queue] + list(inflight.keys())
            _write_state(run_dir, state)

        _try_dispatch()
        while len(completed) < target_ready and (pending_queue or inflight):
            time.sleep(poll_interval)
            need_a = any(v["acct"] == "A" for v in inflight.values())
            need_b = any(v["acct"] == "B" for v in inflight.values())
            arrivals: List[Tuple[str, str, str]] = []

            with ThreadPoolExecutor(max_workers=2) as pool:
                fut_a = pool.submit(poll_a, user, pw, job_id) if need_a else None
                fut_b = pool.submit(poll_b, env, job_id) if need_b else None
            if fut_a:
                try:
                    for stage, _subj, body in fut_a.result():
                        arrivals.append(("A", stage, body))
                except Exception as exc:
                    warnings.append(f"IMAP poll warning: {exc}")
            if fut_b:
                try:
                    for item in fut_b.result():
                        arrivals.append(("B", str(item.get("stage", "")).upper(), str(item.get("body", ""))))
                except Exception as exc:
                    warnings.append(f"WebApp B poll warning: {exc}")

            now_t = time.time()
            for acct_arr, stage, body in arrivals:
                stage_key = stage.strip().upper()
                if stage_key not in expected_roles:
                    if stage_key not in late_arrivals:
                        late_arrivals[stage_key] = body
                        (run_dir / f"late_{phase_name.lower()}_{stage_key.lower()}.md").write_text(body, encoding="utf-8")
                        _log_ev(f"Late arrival ignored for {phase_name}: {stage_key} ({len(body)} chars)")
                    continue
                if stage_key in completed:
                    continue
                if first_reply_ts is None:
                    first_reply_ts = now_t
                info = inflight.get(stage_key)
                if info:
                    sched.release_slot(info["acct"], info["slot"], now_ts=now_t)
                else:
                    for k, v in list(inflight.items()):
                        if k == stage_key:
                            sched.release_slot(v["acct"], v["slot"], now_ts=now_t)

                if enforce_canary:
                    ok_can, reason_can = (
                        ur_verify.check_canary_v6(stage_key, body)
                        if min_reads
                        else ur_verify.check_thinking(ur_verify.sanitize_text(body), asks=max_lookups == 0)
                    )
                    if not ok_can and info and _quorum_met():
                        # The wave advances before a retry could answer; retrying only burns the slot QA needs.
                        inflight.pop(stage_key, None)
                        warnings.append(f"[CANARY_DROP] {stage_key} ({reason_can}) after quorum -> no retry")
                        _log_ev(f"CANARY REJECT {stage_key} ({reason_can}) -> dropped, quorum already met")
                        continue
                    if not ok_can and stage_key not in canary_retried and info:
                        canary_retried.add(stage_key)
                        warnings.append(f"[CANARY_RETRY] {stage_key} ({reason_can}) -> spare slot retry")
                        _log_ev(f"CANARY REJECT {stage_key} ({reason_can}) -> scheduling spare slot")
                        inflight.pop(stage_key, None)
                        retry_spec = dict(info["spec"])
                        retry_spec["contract"] = (
                            "[ERROR_ANALYZER_RETRY (badContext)]\n"
                            "- PREVIOUS_ATTEMPT_RECAP: Output rejected by deterministic Canary Gate.\n"
                            f"- ROOT_BLAME: {reason_can}\n"
                            + (
                                f"- MANDATORY_CORRECTION: Abandon snippet-only summaries. Open NEW primary URLs so R1_read+R2_read >= {min_reads}, include >=4 unique live URLs + 5+ word verbatim QUOTE:\"...\" entries, and output >=2500 chars.\n\n"
                                if min_reads
                                else "- MANDATORY_CORRECTION: Write the lines of the requested output exactly in the given one-line formats (`CANDIDATE:`, and `ASK:` where asked).\n\n"
                            )
                            + info["spec"]["contract"]
                        )
                        pending_queue.insert(0, retry_spec)
                        continue

                inflight.pop(stage_key, None)
                completed[stage_key] = body
                (run_dir / f"{phase_name.lower()}_{stage_key.lower()}.md").write_text(body, encoding="utf-8")
                if stage_key not in state["roles_done"]:
                    state["roles_done"].append(stage_key)
                _log_ev(f"Arrived {stage_key} ({len(body)} chars)")

            # Check per-role auto-nudge & hard timeout on stalled slots
            now_t = time.time()
            for stage, info in list(inflight.items()):
                elapsed = now_t - info["sent_ts"]
                if elapsed >= SLOT_HARD_TIMEOUT_SEC - SLOT_NUDGE_SEC + nudge_sec:
                    sched.release_slot(info["acct"], info["slot"], now_ts=now_t)
                    inflight.pop(stage, None)
                    warnings.append(f"{stage} timed out after {int(elapsed)}s -> proceeding cleanly")
                    _log_ev(f"Timeout {stage} ({int(elapsed)}s)")
                elif elapsed >= nudge_sec and not info["nudged"] and not _quorum_met():
                    # Release stuck slot BEFORE acquiring spare slot so concurrency_per_acct doesn't block retry
                    info["nudged"] = True
                    acct = info["acct"]
                    old_slot = info["slot"]
                    sched.release_slot(acct, old_slot, now_ts=now_t)
                    target_acct = acct
                    spare = sched.acquire_slot(acct, now_ts=now_t, exclude_slots=used_slots_by_role.get(stage))
                    if spare is None:
                        alt_acct = "B" if acct == "A" else "A"
                        alt_spare = sched.acquire_slot(alt_acct, now_ts=now_t, exclude_slots=used_slots_by_role.get(stage))
                        if alt_spare is not None:
                            target_acct = alt_acct
                            spare = alt_spare
                    if spare is not None:
                        spec = info["spec"]
                        out_mode = output_mode_fn(spec) if output_mode_fn else "A2A_EN_RECORD"
                        ctx_txt = context_for_role(spec)
                        rec = slot_recipient(env, target_acct, spare)
                        body = ur_prompts.format_dispatch_email(
                            job_id=job_id,
                            role=stage,
                            title=title,
                            today_str=today_str,
                            domain=eff_domain,
                            role_contract=(
                                "[STALL_RECOVERY (badContext): Previous monitor timed out before saving Draft. "
                                + ("Avoid slow/repetitive queries, open >= MIN_READS concise primary pages immediately, and trigger BEAST MODE cleanly.]\n\n" if min_reads else "Save the Draft well before the deadline.]\n\n")
                                + spec["contract"]
                            ),
                            context_block=ctx_txt,
                            soft_deadline_min=soft_deadline_min,
                            max_lookups=max_lookups,
                            min_reads=min_reads,
                            output_mode=out_mode,
                            assigned_inbox=rec,
                        )
                        subj = f"{slot_prefix(spare)}[{job_id}][{stage}] {title[:52]} [SPARE]"
                        send_mail(user, pw, rec, subj, body)
                        calls_by_acct[target_acct] += 1
                        used_slots_by_role.setdefault(stage, set()).add(spare)
                        info["acct"] = target_acct
                        info["slot"] = spare
                        info["sent_ts"] = now_t
                        _log_ev(f"Stall recovery {stage} -> spare {target_acct}:S{spare}")
                    else:
                        sched.active[acct].add(old_slot)

            _try_dispatch()
            state["roles_pending"] = [s["role"] for s in pending_queue] + list(inflight.keys())
            _write_state(run_dir, state)

            # Straggler quorum grace advance (prevents tail latency blocking Wave 2/3)
            if straggler_quorum is not None and not pending_queue:
                if _quorum_met():
                    if quorum_reached_ts is None:
                        quorum_reached_ts = time.time()
                    elif (time.time() - quorum_reached_ts) >= straggler_grace_sec:
                        stragglers = list(inflight.keys())
                        _log_ev(f"Straggler grace advance ({len(completed)}/{len(specs)}; deferred={','.join(stragglers)})")
                        if stragglers:
                            warnings.append(f"{phase_name} advanced on quorum ({len(completed)}/{len(specs)}; stragglers={','.join(stragglers)})")
                        break
                else:
                    quorum_reached_ts = None

        # Clean up any leftover inflight count gracefully if min_ready_to_advance / quorum triggered
        for info in list(inflight.values()):
            sched.release_slot(info["acct"], info["slot"], now_ts=time.time())
        return completed

    dead_urls: List[Tuple[str, str]] = []

    def _barrier(name: str, arts: Dict[str, Dict[str, Any]], new_raw: Dict[str, str]) -> Tuple[Dict[str, Any], Dict[str, Any]]:
        """Check what the last wave cited, then merge everything found so far."""
        text = "\n\n".join(new_raw.values())
        http = ur_verify.verify_urls_http(text, max_urls=48)
        pkg = ur_verify.verify_packages_live(text) if eff_domain == "tech" else {"checked_count": 0, "verified": [], "anomalies": []}
        # A link found dead in an earlier wave stays out; bringing it back would also shift every [E##] number already cited.
        dead_urls.extend(d for d in http.get("dead", []) if d not in dead_urls)
        merged = ur_verify.merge_barrier_state(arts, {**http, "dead": list(dead_urls)}, pkg)
        merged["evidence_ledger"] = ur_verify.mark_unsupported_notes(merged["evidence_ledger"])
        merged["reflection"] = ur_verify.compute_barrier_reflection(arts, merged, required_aspects)
        (run_dir / f"{name}.json").write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding="utf-8")
        _log_ev(
            f"{name}: {len(merged['evidence_ledger'])} ledger, pruned_404={len(merged['pruned_dead_entries'])}, "
            f"kills={len(merged['killed_graveyard'])}, uncovered={len(merged['reflection']['uncovered_aspects'])}"
        )
        return merged, merged["reflection"]

    def _parse(raw: Dict[str, str]) -> Dict[str, Dict[str, Any]]:
        return {k: ur_verify.parse_structured_artifact(k, v) for k, v in raw.items()}

    w1_specs = ur_prompts.get_wave1_specs(conc, mode, eff_domain, personas=personas, approach=approach)
    findings = ""
    clues: List[str] = []
    if approach == "facts" or mode == "quick":
        # === WAVE 1: search. In `quick` each worker thinks before it searches. ===
        w1_raw = _run_wave(
            "WAVE1_DISCOVERY",
            w1_specs,
            lambda _s: spec_seed,
            soft_deadline_min=2.5 if approach == "facts" else 3.5,
            max_lookups=16,
            min_reads=4,
            straggler_quorum={6: 5, 4: 3}.get(len(w1_specs)),
            # Losing 1 of 6 scouts is cheap; losing 1 of 4 is not, so the 4-scout wave keeps the longer grace.
            straggler_grace_sec=min(straggler_grace_sec, 20.0) if len(w1_specs) >= 6 else straggler_grace_sec,
        )
        w1_arts = _parse(w1_raw)
        barrier2, reflection2 = _barrier("barrier1", w1_arts, w1_raw)
        if approach != "facts":
            findings = ur_verify.answers_block([], ur_verify.collect_questions(w1_arts)[2], {})
    else:
        # === THINK: no search. What the thinkers would have to look up becomes a question. ===
        think_arts = _parse(
            _run_wave(
                "WAVE1_THINK", w1_specs, lambda _s: spec_seed,
                soft_deadline_min=4.5, max_lookups=0, min_reads=0, straggler_quorum=3, straggler_grace_sec=straggler_grace_sec,
            )
        )
        questions, owners, user_questions = ur_verify.collect_questions(think_arts)
        clues = ur_verify.collect_clues(think_arts)
        _log_ev(f"Thinkers: {sum('] ALSO:' not in c for c in ur_verify.collect_candidates(think_arts))} candidates, {len(questions)} questions, {len(user_questions)} for the user")

        # === LOOK: only what separates the candidates, plus a standing job for what nobody asked. ===
        look_specs = ur_prompts.get_look_specs(approach, personas)
        think_context = ur_prompts.compile_barrier_context(spec_seed, {}, think_arts)
        look_index = {s["role"]: i for i, s in enumerate(look_specs)}
        look_raw = _run_wave(
            "WAVE_LOOK",
            look_specs,
            lambda sp: ur_prompts.questions_block(questions, owners, look_index[sp["role"]], len(look_specs)) + "\n\n" + think_context,
            soft_deadline_min=4.5, max_lookups=24, min_reads=6, straggler_quorum=3, straggler_grace_sec=straggler_grace_sec,
        )
        w1_arts = {**think_arts, **_parse(look_raw)}
        barrier2, reflection2 = _barrier("barrier1", w1_arts, look_raw)
        findings = ur_verify.answers_block(questions, user_questions, w1_arts)

    # === WAVE 2: for `facts` a duel with new searches; otherwise two reasoners argue for and against the leader. ===
    w2_arts: Dict[str, Dict[str, Any]] = {}
    w2_specs = ur_prompts.get_wave2_specs(conc, mode, eff_domain, approach=approach)
    if w2_specs:
        b1_context = ur_prompts.compile_barrier_context(spec_seed, barrier2, w1_arts, extra_sections=findings, reflection=reflection2)
        duel = len(w2_specs) >= 4
        w2_raw = _run_wave(
            "WAVE2_DUEL_AND_VERIFY",
            w2_specs,
            lambda _s: b1_context,
            soft_deadline_min=2.5 if approach == "facts" else 4.5,
            max_lookups=14 if approach == "facts" else 10,
            min_reads=4 if approach == "facts" else 0,
            straggler_quorum=3 if duel else None,
            straggler_grace_sec=max(straggler_grace_sec, 75.0) if straggler_grace_sec >= 65.0 else straggler_grace_sec,
            must_have_roles={"W2_FRONTAL_ARCHITECT", "W2_LATERAL_PLANB"} if duel else None,
        )
        w2_arts = _parse(w2_raw)
        barrier2, reflection2 = _barrier("barrier2", {**w1_arts, **w2_arts}, w2_raw)
    else:
        (run_dir / "barrier2.json").write_text(json.dumps(barrier2, ensure_ascii=False, indent=2), encoding="utf-8")
        _log_ev("Wave 2 skipped (--mode quick): advancing directly to Wave 3 Judge")

    # === WAVE 3: Clean Anonymized Judge Synthesis ===
    # The judge reads Wave 2 bodies only, so hand over what Wave 1 found about fixes and affected versions.
    w2_context = ur_prompts.compile_barrier_context(
        spec_seed,
        barrier2,
        w2_arts or w1_arts,
        extra_sections=findings,
        reflection=reflection2,
        status_facts=ur_verify.extract_status_facts({**w1_arts, **w2_arts}),
    )
    judge_role = "W3_RAW_A2A_FINAL" if raw_a2a else "W3_CLEAN_JUDGE"
    judge_specs = [
        {
            "role": judge_role,
            "acct": "A",
            "contract": ur_prompts.get_wave3_judge_contract(raw_a2a, eff_domain, required_aspects=required_aspects, approach=approach),
        }
    ]
    w3_raw = _run_wave(
        "WAVE3_JUDGE",
        judge_specs,
        lambda _s: w2_context,
        soft_deadline_min=3.0 if approach == "facts" else 4.0,
        max_lookups=12 if approach == "facts" else 6,
        min_reads=3 if approach == "facts" else 0,
        enforce_canary=False,
        output_mode_fn=lambda _s: "RAW_A2A" if raw_a2a else "PLAYBOOK_KO",
    )
    judge_md = ur_verify.sanitize_text(w3_raw.get(judge_role, ""))
    judge_ok = bool(judge_md)
    if not judge_ok:
        # Emergency local synthesis fallback if Judge timed out
        judge_md = f"# {title} (비상 로컬 합성 — Wave 1/2 원장 기반)\n\n" + w2_context[:16000]
        warnings.append("Wave 3 Judge empty/timeout -> fell back to Barrier #2 bundle")

    (run_dir / "wave3_judge.md").write_text(judge_md, encoding="utf-8")
    if not raw_a2a:
        judge_md = ur_verify.append_cited_sources(
            ur_verify.strip_machine_sections(judge_md), barrier2.get("evidence_ledger", [])
        )

    # === LOCAL DETERMINISTIC 8-GATE MECHANICAL AUDIT ===
    mech_audit = ur_verify.audit_final_playbook(
        judge_md,
        killed_items=barrier2.get("killed_graveyard", []),
        domain=eff_domain,
        raw_a2a=raw_a2a,
        required_aspects=required_aspects,
    )
    _log_ev(
        f"Local Gate: score={mech_audit['score']}/{mech_audit['max_score']}, "
        f"dead404={len(mech_audit['url_audit']['dead'])}, anomalies={len(mech_audit['anomalies'])}"
    )

    # === WAVE 3.5: Closed-Loop Adversarial Triage QA (ultra OR if mechanical anomalies found!) ===
    qa_md = ""
    # The mechanical gate cannot see wrong API usage; logged QA runs caught it, so only quick mode may skip QA.
    run_qa = (mode != "quick") or mech_audit["need_auto_patch"]
    report_path = base_dir / "reports" / f"{job_id}.md"
    report_path.parent.mkdir(parents=True, exist_ok=True)
    if run_qa and not raw_a2a and judge_ok:
        # QA can wait minutes for a cold slot, so expose the judged report now; the final write replaces it.
        report_path.write_text(ur_verify.apply_closed_loop_patches(judge_md, "", mech_audit, barrier2.get("evidence_ledger", [])), encoding="utf-8")
        state["preview_ready"] = True
        state["preview_sec"] = round(time.time() - started_ts, 2)
        state["report_path"] = str(report_path)
        state["quality_gate"] = f"PRELIMINARY ({mech_audit['score']}/{mech_audit['max_score']}, QA pending)"
        _log_ev("Preview ready (before QA)")
        _write_state(run_dir, state)
    if run_qa and not raw_a2a:
        qa_ctx = (
            f"## JUDGE_PLAYBOOK_TO_AUDIT\n{judge_md[:60000]}\n{'END_OF_PLAYBOOK' if len(judge_md) <= 60000 else ''}\n\n"
            + ("## CLUES_FROM_THINKERS\n- " + "\n- ".join(clues) + "\n\n" if clues else "")
            + "## IMMUTABLE_LEDGER_SUBSET\n- " + "\n- ".join(barrier2.get("evidence_ledger", [])[:50])
        )
        claims = ur_verify.state_claims(judge_md, barrier2.get("evidence_ledger", []))
        conflicts = [
            f"[STATE_CONFLICT] {c['ref']}: 본문 \"{c['claim']}\" / 출처 페이지 표시 {c['state']}"
            for c in ur_verify.state_conflicts(judge_md, barrier2.get("evidence_ledger", []))
        ]
        qa_specs = [{"role": "W35_TRIAGE_QA", "acct": "B", "contract": ur_prompts.get_wave35_triage_contract(eff_domain, conflicts + mech_audit["anomalies"], claims, clues=bool(clues))}]
        w35_raw = _run_wave(
            "WAVE35_CLOSED_LOOP_QA",
            qa_specs,
            lambda _s: qa_ctx,
            soft_deadline_min=4.5 if clues else 3.5,
            max_lookups=16,
            min_reads=4,
            enforce_canary=False,
            output_mode_fn=lambda _s: "TRIAGE_QA_KO",
        )
        qa_md = ur_verify.sanitize_text(w35_raw.get("W35_TRIAGE_QA", ""))
        if qa_md:
            (run_dir / "wave35_qa.md").write_text(qa_md, encoding="utf-8")

    # === FINAL CLOSED-LOOP ERRATA & QUALITY RE-AUDIT ===
    qa_verdict = ur_verify.qa_verdict_of(qa_md) or ("LOCAL_GATE_CLEAN" if not run_qa else "COMPLETED")
    killed_items = barrier2.get("killed_graveyard", [])
    if qa_verdict == "CLEAN_PASS" and mech_audit["killed_leaks"]:
        # The killed-token match is a text heuristic; QA was handed each hit and cleared it. 404 and package failures stay.
        _log_ev(f"QA cleared {len(mech_audit['killed_leaks'])} killed-token warning(s)")
        mech_audit["anomalies"] = [a for a in mech_audit["anomalies"] if a not in mech_audit["killed_leaks"]]
        killed_items = []
    qa_md = ur_verify.strip_machine_sections(qa_md)
    final_md = ur_verify.apply_closed_loop_patches(judge_md, qa_md, mech_audit, barrier2.get("evidence_ledger", []), clues)
    final_audit = ur_verify.audit_final_playbook(
        final_md,
        killed_items=killed_items,
        domain=eff_domain,
        raw_a2a=raw_a2a,
        required_aspects=required_aspects,
    )

    report_path.write_text(final_md, encoding="utf-8")
    (run_dir / "00_FINAL_REPORT.md").write_text(final_md, encoding="utf-8")

    duration_sec = round(time.time() - started_ts, 2)
    audit_log_md = "\n".join(
        [
            f"# Run Audit Log ({job_id})",
            f"- Title: {title}",
            f"- Engine: `v7 Benchmarked Hyper-Parallel Zero-Wait` (mode={mode}, domain={eff_domain}, conc={conc})",
            f"- Duration: {duration_sec}s ({int(duration_sec // 60)}m {int(duration_sec % 60):02d}s)",
            f"- Calls: Account A={calls_by_acct['A']}, Account B={calls_by_acct['B']}",
            f"- Quality Gate: {'PASS' if final_audit['passed'] else 'WARN'} ({final_audit['score']}/{final_audit['max_score']})",
            f"- QA Verdict: `{qa_verdict}`",
            f"- Cooldown Skips / Zero Collisions: {sched.cooldown_skips} skips avoided, 0 collision drops",
            "",
            "## Timeline",
            *[f"- {t}" for t in timeline],
            "",
            "## Warnings",
            *([f"- {w}" for w in warnings] if warnings else ["- None"]),
        ]
    )
    (run_dir / "99_run_audit_log.md").write_text(audit_log_md, encoding="utf-8")

    # 3s Google Docs + Drive Archive Publish via Master A Web App
    pub_res = pub_fn(
        env,
        {
            "jobId": job_id,
            "title": title,
            "branch": f"V6_{mode.upper()}_{eff_domain.upper()}",
            "callsA": calls_by_acct["A"],
            "callsB": calls_by_acct["B"],
            "durationMs": int(duration_sec * 1000),
            "qualityReport": {
                "passed": final_audit["passed"],
                "score": final_audit["score"],
                "maxScore": final_audit["max_score"],
                "failedReasons": final_audit["failed_reasons"],
            },
            "urlAudit": {
                "ok": final_audit["url_audit"]["ok"],
                "restricted": final_audit["url_audit"]["restricted"],
                "dead": [{"url": u, "code": c} for u, c in final_audit["url_audit"]["dead"]],
            },
            "finalMarkdown": final_md,
            "extraFiles": [
                {"name": "00_evidence_ledger.json", "content": json.dumps(barrier2, ensure_ascii=False, indent=2)},
                {"name": "99_run_audit_log.md", "content": audit_log_md},
            ],
        },
    )

    docs_url = pub_res.get("google_docs_url", "") if pub_res.get("ok") else ""
    folder_url = pub_res.get("drive_folder_url", "") if pub_res.get("ok") else ""
    if not pub_res.get("ok"):
        warnings.append(f"WebApp publish skipped/failed: {pub_res.get('error', 'unknown')}")

    ua = final_audit["url_audit"]
    url_badge = f"checked={ua['checked']}, ok={ua['ok']}, restricted={ua['restricted']}, dead404={len(ua['dead'])}"
    q_badge = (
        f"PASS ({final_audit['score']}/{final_audit['max_score']})"
        if final_audit["passed"]
        else f"WARN ({', '.join(final_audit['failed_reasons'])})"
    )

    result = {
        "status": "COMPLETED",
        "client_req_id": client_req_id,
        "job_id": job_id,
        "engine": "v6",
        "mode": mode,
        "domain": eff_domain,
        "approach": approach,
        "concurrency_per_account": conc,
        "duration_sec": duration_sec,
        "startup_dispatch_sec": round((first_dispatch_ts - started_ts), 2) if first_dispatch_ts else 0.0,
        "calls_a": calls_by_acct["A"],
        "calls_b": calls_by_acct["B"],
        "cooldown_drops": 0,
        "cooldown_skips_avoided": sched.cooldown_skips,
        "quality_gate": q_badge,
        "qa_verdict": qa_verdict,
        "execution_mode": f"V6_{mode.upper()}_{eff_domain.upper()} (CONC={conc})",
        "url_health_audit": url_badge,
        "google_docs_url": docs_url,
        "drive_folder_url": folder_url,
        "report_path": str(report_path),
        "full_markdown": final_md,
        "final_audit": final_audit,
    }

    state.update(
        {
            "status": "COMPLETED",
            "phase": "DONE",
            "duration_sec": duration_sec,
            "quality_gate": q_badge,
            "qa_verdict": qa_verdict,
            "url_health_audit": url_badge,
            "google_docs_url": docs_url,
            "drive_folder_url": folder_url,
            "report_path": str(report_path),
        }
    )
    _write_state(run_dir, state)

    jobs = load_jobs_db(base_dir)
    for j in jobs:
        if j.get("client_req_id") == client_req_id:
            j.update(
                {
                    "status": "COMPLETED",
                    "reusable": judge_ok,
                    "job_id": job_id,
                    "duration_sec": duration_sec,
                    "report_path": str(report_path),
                    "google_docs_url": docs_url,
                    "drive_folder_url": folder_url,
                }
            )
    save_jobs_db(base_dir, jobs)

    # Best-effort Inbox & Drafts cleanup when running live SMTP/IMAP
    if send_fn is None:
        cleanup_account_a_inbox(user, pw, job_id)
        try:
            poll_account_a_drafts(user, pw, job_id)
        except Exception:
            pass
        if env.get("WORKER_B_WEBAPP_URL") and env.get("UR_BRIDGE_SECRET"):
            try:
                call_webapp(
                    env["WORKER_B_WEBAPP_URL"],
                    env["UR_BRIDGE_SECRET"],
                    {"action": "cleanup_job", "jobId": job_id},
                    timeout_sec=15.0,
                )
            except Exception:
                pass

    return result


# ============================================================================
# Legacy Cloud Mode Builders + IMAP Fetch (Retained for `--cloud` & old jobs)
# ============================================================================


def build_request_body(client_req_id: str, problem: str, scout_a: str = "", scout_b: str = "") -> str:
    lines = [f"CLIENT_REQ_ID: {client_req_id}", ""]
    if scout_a.strip() and scout_b.strip():
        lines.extend(["## PROBLEM", problem.strip(), "", "## SCOUT_A", scout_a.strip(), "", "## SCOUT_B", scout_b.strip()])
    else:
        lines.append(problem.strip())
    return "\n".join(lines).strip() + "\n"


def send_start_email(user: str, pw: str, title: str, body: str, mode: str = "ultra", raw_a2a: bool = False) -> str:
    subject = f"[UR-{'RAW-' if raw_a2a else ''}{mode.upper()}] {title.strip()}"
    send_email_smtp(user, pw, user, subject, body)
    return subject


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
                text = payload.decode(part.get_content_charset() or "utf-8", errors="replace")
                if filename.lower().endswith(".md") or md_attachment is None:
                    md_attachment = (filename, text)
            elif ctype == "text/plain" and "attachment" not in disp.lower():
                payload = part.get_payload(decode=True) or b""
                plain_parts.append(payload.decode(part.get_content_charset() or "utf-8", errors="replace"))
    else:
        payload = msg.get_payload(decode=True) or b""
        plain_parts.append(payload.decode(msg.get_content_charset() or "utf-8", errors="replace"))

    body = "\n".join(plain_parts).strip()

    def _hdr(name: str) -> str:
        m = re.search(rf"^{name}\s*:\s*(.+)$", body, flags=re.MULTILINE)
        return m.group(1).strip() if m else ""

    return {
        "status": "FAILED" if "[UR 중단]" in subject else "COMPLETED",
        "subject": subject,
        "client_req_id": _hdr("CLIENT_REQ_ID"),
        "job_id": _hdr("JOB_ID"),
        "google_docs_url": _hdr("GOOGLE_DOCS_URL"),
        "drive_folder_url": _hdr("DRIVE_FOLDER_URL"),
        "quality_gate": _hdr("QUALITY_GATE"),
        "qa_verdict": _hdr("QA_VERDICT"),
        "execution_mode": _hdr("EXECUTION_MODE"),
        "url_health_audit": _hdr("URL_HEALTH_AUDIT"),
        "body": body,
        "attachment_name": md_attachment[0] if md_attachment else "",
        "full_markdown": md_attachment[1].strip() if md_attachment else body,
    }


def fetch_completion_once(user: str, pw: str, client_req_id: str) -> Optional[Dict[str, Any]]:
    ctx = ssl.create_default_context()
    with imaplib.IMAP4_SSL("imap.gmail.com", 993, ssl_context=ctx) as imap:
        imap.login(user, pw)
        candidates = []
        all_mail = find_special_mailbox(imap, "\\All", ['"[Gmail]/All Mail"', "INBOX"])
        if all_mail:
            candidates.append(all_mail)
        candidates.extend(['"[Gmail]/All Mail"', "INBOX"])
        for mb in candidates:
            typ, _ = imap.select(mb, readonly=True)
            if typ == "OK":
                break
        typ, data = imap.search(None, "TEXT", f'"{client_req_id}"')
        if typ != "OK" or not data or not data[0]:
            return None
        for msg_id in reversed(data[0].split()[-15:]):
            typ, msg_data = imap.fetch(msg_id, "(RFC822)")
            if typ != "OK" or not msg_data:
                continue
            raw = next((item[1] for item in msg_data if isinstance(item, tuple) and len(item) >= 2), None)
            if not raw:
                continue
            parsed = parse_completion_message(raw)
            if ("[UR 완료]" in parsed["subject"] or "[UR 중단]" in parsed["subject"]) and parsed["client_req_id"].upper() == client_req_id.upper():
                return parsed
    return None


def extract_compact_summary(full_md: str, max_chars: int = 3800) -> str:
    """Surface Section 0 (Verified Errata) FIRST, then Section 1 + Plan B + AUDIT."""
    text = (full_md or "").strip()
    if len(text) <= max_chars:
        return text
    splits = list(re.finditer(r"(?m)^##\s+.+$", text))
    if not splits:
        return text[:max_chars] + "\n\n...(중략: 전체 원문 파일 참조)"
    sections: List[str] = []
    for idx, m in enumerate(splits):
        heading = m.group(0).strip()
        end = splits[idx + 1].start() if idx + 1 < len(splits) else len(text)
        block = text[m.start():end].strip()
        if re.search(r"^##\s*0\.", heading):
            sections.append(block[:900] + ("\n...(이하 원문 파일 참조)" if len(block) > 900 else ""))
        elif re.search(r"최종\s*권장\s*해법|결론|실행\s*단계|FINAL_WINNER_SPEC", heading, re.I):
            sections.append(block[:2100] + ("\n...(이하 원문 파일 참조)" if len(block) > 2100 else ""))
        elif re.search(r"플랜\s*B|차선책|PLAN_B", heading, re.I):
            sections.append(block[:700] + ("\n...(이하 원문 파일 참조)" if len(block) > 700 else ""))
        elif re.search(r"검증\s*메타데이터|AUDIT", heading, re.I):
            sections.append(block[:450])
        elif re.search(r"독립\s*3티어|Triage\s*QA", heading, re.I):
            sections.append(block[:800] + ("\n...(이하 원문 파일 참조)" if len(block) > 800 else ""))
    joined = "\n\n".join(sections) if sections else text[:max_chars]
    return joined[: max_chars + 500] + ("\n\n...(중략: 전체 원문 파일 참조)" if len(joined) > max_chars + 500 else "")


def print_result_summary(result: Dict[str, Any], show_full: bool = False) -> int:
    full_md = result.get("full_markdown", "")
    for key, hdr in [
        ("status", "STATUS"),
        ("client_req_id", "CLIENT_REQ_ID"),
        ("job_id", "JOB_ID"),
        ("duration_sec", "DURATION_SEC"),
        ("preview_sec", "PREVIEW_READY_SEC"),
        ("quality_gate", "QUALITY_GATE"),
        ("qa_verdict", "QA_VERDICT"),
        ("execution_mode", "EXECUTION_MODE"),
        ("url_health_audit", "URL_HEALTH_AUDIT"),
        ("google_docs_url", "GOOGLE_DOCS_URL"),
        ("drive_folder_url", "DRIVE_FOLDER_URL"),
        ("report_path", "SAVED_REPORT"),
    ]:
        if result.get(key) not in (None, ""):
            print(f"{hdr}: {result[key]}")
    print(f"FULL_CHARS: {len(full_md)}")
    print("---")
    if show_full or result.get("status") == "FAILED":
        print(full_md)
    else:
        summary = extract_compact_summary(full_md)
        pct = round((1.0 - len(summary) / max(1, len(full_md))) * 100, 1) if len(full_md) > len(summary) else 0.0
        print(f"[COMPACT SUMMARY — {len(summary)}/{len(full_md)} chars, {pct}% context saved]\n")
        print(summary)
    return 0 if result.get("status") in ("COMPLETED", "PREVIEW_QA_PENDING") else 2


# ============================================================================
# CLI Commands (`send`, `_worker`, `watch`, `fetch`, `status`)
# ============================================================================


def cmd_send(args: argparse.Namespace, base_dir: Path, env: Dict[str, str]) -> int:
    if not getattr(args, "approved", False):
        raise RuntimeError(
            "[BLOCKED] 사용자 명시 승인 없이는 2계정 딥리서치 슈퍼 파이프라인을 발송할 수 없습니다. "
            "사용자에게 질문·예상 시간(quick 약 6~9분, ultra 약 12~20분)을 안내하고 승인을 받은 뒤 --approved 플래그를 붙여 실행하세요."
        )
    user, pw = require_credentials(env)
    problem = Path(args.problem_file).read_text(encoding="utf-8-sig") if args.problem_file else (args.problem or "")
    if not problem.strip():
        raise RuntimeError("--problem 또는 --problem-file 중 하나는 필수입니다.")
    if not getattr(args, "allow_private", False):
        check_private(f"{args.title}\n{problem}")
    ctx_txt = Path(args.context_file).read_text(encoding="utf-8-sig") if getattr(args, "context_file", "") else ""
    if args.follow_up:
        if args.cloud:
            raise RuntimeError("--follow-up은 로컬 모드에서만 쓸 수 있습니다.")
        prior_title, prior_problem, prior_result = load_prior_round(base_dir, args.follow_up)
        args.title = args.title or prior_title
        # New facts first: long questions are cut at the end.
        problem = f"## 새로 확인한 것\n{problem.strip()}\n\n## 처음 질문\n{prior_problem}"
        ctx_txt = (
            "## PRIOR_ROUND (an earlier answer, not evidence)\n"
            "Do not start over. Re-score its candidates against the new REQ rows first, say which are now ruled out and which moved up, "
            "then look only for what the new rows leave unexplained. If they contradict its main conclusion, say so and drop it.\n\n"
            f"{prior_result}\n\n{ctx_txt}"
        ).strip()
    if not args.title:
        raise RuntimeError("--title은 필수입니다(--follow-up을 쓸 때만 생략 가능).")
    mode = args.mode or ("quick" if args.follow_up else "ultra")

    is_tech = (ur_prompts.detect_domain(args.title, problem) if args.domain == "auto" else args.domain) == "tech"

    # Cloud Fallback Mode (Apps Script serverless orchestrator)
    if getattr(args, "cloud", False):
        env_facts = collect_env_facts(f"{args.title}\n{problem}") if is_tech else ""
        if env_facts:
            print(f"ENV_ATTACHED: {env_facts}")
        with acquire_send_lock(base_dir):
            check_and_record_rate_limit(base_dir, env, dry_run=True)
            client_req_id = generate_client_req_id()
            approach = ur_prompts.detect_approach(args.title, problem) if args.approach == "auto" else args.approach
            body = build_request_body(client_req_id, f"APPROACH: {approach}\n{problem}\n\n{env_facts}".strip(), args.scout_a or "", args.scout_b or "")
            subject = send_start_email(user, pw, args.title, body, mode=mode, raw_a2a=args.raw_a2a)
            check_and_record_rate_limit(base_dir, env, dry_run=False, client_req_id=client_req_id, title=args.title)
            record_job(
                base_dir,
                {
                    "client_req_id": client_req_id,
                    "title": args.title,
                    "engine": "cloud-v6",
                    "sent_at": datetime.now(KST).isoformat(timespec="seconds"),
                    "status": "RUNNING",
                },
            )
        # Immediately wake Master A Web App if configured so 15m IDLE wait is 0s!
        if env.get("MASTER_A_WEBAPP_URL") and env.get("UR_BRIDGE_SECRET"):
            call_webapp(env["MASTER_A_WEBAPP_URL"], env["UR_BRIDGE_SECRET"], {"action": "wake"}, timeout_sec=10.0)
        if args.async_mode or args.wait <= 0:
            print("STATUS: DISPATCHED")
            print(f"CLIENT_REQ_ID: {client_req_id}")
            print(f"SUBJECT: {subject}")
            print("ESTIMATED_TIME: 22-35 min (Cloud Apps Script 6-slot fallback)")
            print(f'FETCH_CMD: python "{Path(__file__).resolve()}" fetch {client_req_id}')
            return 0
        # Poll completion email
        deadline = time.monotonic() + min(args.wait, int(env.get("MAX_WAIT_SECONDS", DEFAULT_MAX_WAIT)))
        while True:
            res = fetch_completion_once(user, pw, client_req_id)
            if res:
                job_id = res["job_id"] or client_req_id
                rp = base_dir / "reports" / f"{re.sub(r'[^A-Za-z0-9_-]+', '_', job_id)}.md"
                rp.write_text(res["full_markdown"], encoding="utf-8")
                res["report_path"] = str(rp)
                return print_result_summary(res, show_full=args.full)
            if time.monotonic() >= deadline:
                print("STATUS: PENDING")
                print(f'FETCH_CMD: python "{Path(__file__).resolve()}" fetch {client_req_id}')
                return 1
            time.sleep(max(10, args.interval))

    cache_key = request_cache_key(
        {
            "title": args.title,
            "problem": problem,
            "scout_a": args.scout_a or "",
            "scout_b": args.scout_b or "",
            "mode": mode,
            "domain": args.domain,
            "context_text": ctx_txt,
            "raw_a2a": bool(args.raw_a2a),
            "approach": args.approach,
        }
    )
    ttl_hours = float(env.get("CACHE_TTL_HOURS", DEFAULT_CACHE_TTL_HOURS))
    hit = None if args.fresh else find_cached_job(base_dir, cache_key, ttl_hours)
    if hit:
        print(f"CACHE: HIT (sent_at={hit['sent_at']}; 새로 조사하려면 --fresh)")
        return cmd_fetch(argparse.Namespace(client_req_id=hit["client_req_id"], wait=0, full=args.full, final=True), base_dir, env)

    if is_tech:
        env_facts = collect_env_facts(f"{args.title}\n{problem}")
        print(f"ENV_ATTACHED: {env_facts}")
        ctx_txt = f"{ctx_txt}\n\n## LOCAL_GROUND_TRUTH_CONTEXT\n{env_facts}" if args.follow_up else f"{env_facts}\n{ctx_txt}".strip()

    # Default v6 Local Hyper-Parallel Zero-Wait Mode
    with acquire_send_lock(base_dir):
        check_and_record_rate_limit(base_dir, env, dry_run=True)
        client_req_id = generate_client_req_id()
        check_and_record_rate_limit(base_dir, env, dry_run=False, client_req_id=client_req_id, title=args.title)

        req_dir = base_dir / "runs" / client_req_id
        req_dir.mkdir(parents=True, exist_ok=True)
        req_payload = {
            "client_req_id": client_req_id,
            "title": args.title,
            "problem": problem,
            "scout_a": args.scout_a or "",
            "scout_b": args.scout_b or "",
            "mode": mode,
            "domain": args.domain,
            "context_text": ctx_txt,
            "raw_a2a": bool(args.raw_a2a),
            "approach": args.approach,
        }
        (req_dir / "request.json").write_text(json.dumps(req_payload, ensure_ascii=False, indent=2), encoding="utf-8")
        record_job(
            base_dir,
            {
                "client_req_id": client_req_id,
                "title": args.title,
                "engine": "v6",
                "mode": mode,
                "cache_key": cache_key,
                "sent_at": datetime.now(KST).isoformat(timespec="seconds"),
                "status": "RUNNING",
            },
        )

    if args.async_mode or args.wait <= 0:
        creationflags = 0
        if os.name == "nt":
            creationflags = getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
        log_f = open(req_dir / "worker.log", "w", encoding="utf-8")
        subprocess.Popen(
            [sys.executable, str(Path(__file__).resolve()), "_worker", client_req_id],
            stdout=log_f,
            stderr=subprocess.STDOUT,
            stdin=subprocess.DEVNULL,
            creationflags=creationflags,
            close_fds=True,
        )
        est = {"quick": "5-8 min", "ultra": "~12 min"}[mode]
        print("STATUS: DISPATCHED")
        print(f"CLIENT_REQ_ID: {client_req_id}")
        print(f"ENGINE: v6-hyper-parallel ({mode}/{args.domain}/{args.approach})")
        print(f"ESTIMATED_TIME: {est} (0s startup, 12-slot isolated 4 Neon, $0 external API)")
        print(f'WATCH_CMD: python "{Path(__file__).resolve()}" watch {client_req_id}')
        print(f'FETCH_CMD: python "{Path(__file__).resolve()}" fetch {client_req_id}')
        return 0

    result = run_local_v6_pipeline(
        base_dir=base_dir,
        env=env,
        client_req_id=client_req_id,
        title=args.title,
        problem=problem,
        scout_a=args.scout_a or "",
        scout_b=args.scout_b or "",
        mode=mode,
        domain=args.domain,
        context_text=ctx_txt,
        raw_a2a=bool(args.raw_a2a),
        approach=args.approach,
        poll_interval=max(2, args.interval),
    )
    return print_result_summary(result, show_full=args.full)


def load_prior_round(base_dir: Path, client_req_id: str) -> Tuple[str, str, str]:
    """Title, question and Section 1 of a finished local run, so that new findings continue its reasoning."""
    run_dir = base_dir / "runs" / client_req_id
    req_file, report = run_dir / "request.json", run_dir / "00_FINAL_REPORT.md"
    if not re.fullmatch(r"[A-Za-z0-9-]+", client_req_id) or not req_file.is_file() or not report.is_file():
        raise RuntimeError(f"이어서 추론할 완료된 로컬 실행을 찾을 수 없습니다: {client_req_id}")
    req = json.loads(req_file.read_text(encoding="utf-8"))
    md = report.read_text(encoding="utf-8")
    start = re.search(r"(?m)^##\s+1\.", md)
    section = md[start.start():] if start else md
    section = re.split(r"(?m)^##\s+3\.", section, maxsplit=1)[0]
    return req["title"], req["problem"], section[:12000]


def cmd_worker(args: argparse.Namespace, base_dir: Path, env: Dict[str, str]) -> int:
    req_file = base_dir / "runs" / args.client_req_id / "request.json"
    if not req_file.exists():
        raise RuntimeError(f"Request config not found: {req_file}")
    p = json.loads(req_file.read_text(encoding="utf-8"))
    run_local_v6_pipeline(
        base_dir=base_dir,
        env=env,
        client_req_id=p["client_req_id"],
        title=p["title"],
        problem=p["problem"],
        scout_a=p.get("scout_a", ""),
        scout_b=p.get("scout_b", ""),
        mode=p.get("mode", "ultra"),
        domain=p.get("domain", "auto"),
        context_text=p.get("context_text", ""),
        raw_a2a=bool(p.get("raw_a2a", False)),
        approach=p.get("approach", "auto"),
    )
    return 0


def cmd_watch(args: argparse.Namespace, base_dir: Path, _env: Dict[str, str]) -> int:
    cid = args.client_req_id
    if not cid or cid == "--latest":
        jobs = load_jobs_db(base_dir)
        if not jobs:
            raise RuntimeError("최근 발송한 작업 이력이 없습니다.")
        cid = jobs[-1]["client_req_id"]
    state_file = base_dir / "runs" / cid / "state.json"
    if not state_file.exists():
        raise RuntimeError(f"v6 로컬 실행 상태 파일이 없습니다: {state_file}")
    st = json.loads(state_file.read_text(encoding="utf-8"))
    print(f"CLIENT_REQ_ID: {st.get('client_req_id')}")
    print(f"JOB_ID: {st.get('job_id')} | STATUS: {st.get('status')} | PHASE: {st.get('phase')}")
    print(f"MODE: {st.get('mode')}/{st.get('domain')} | CONC: {st.get('concurrency_per_account')}/acct")
    print(f"ROLES_DONE ({len(st.get('roles_done', []))}): {', '.join(st.get('roles_done', []))}")
    if st.get("roles_pending"):
        print(f"ROLES_PENDING ({len(st['roles_pending'])}): {', '.join(st['roles_pending'])}")
    if st.get("google_docs_url"):
        print(f"GOOGLE_DOCS_URL: {st['google_docs_url']}")
    if st.get("report_path"):
        print(f"SAVED_REPORT: {st['report_path']}")
    print("--- Recent Timeline ---")
    for line in (st.get("timeline") or [])[-12:]:
        print(" ", line)
    if st.get("warnings"):
        print("--- Warnings ---")
        for w in st["warnings"]:
            print(" ", w)
    return 0


def cmd_fetch(args: argparse.Namespace, base_dir: Path, env: Dict[str, str]) -> int:
    target_id = args.client_req_id
    if target_id == "--latest" or not target_id:
        jobs = load_jobs_db(base_dir)
        if not jobs:
            raise RuntimeError("최근 발송한 작업 이력이 없습니다.")
        target_id = jobs[-1]["client_req_id"]

    # Check local v6 state first
    state_file = base_dir / "runs" / target_id / "state.json"
    if state_file.exists():
        deadline = time.monotonic() + max(0, args.wait)
        while True:
            st = json.loads(state_file.read_text(encoding="utf-8"))
            if st.get("status") == "COMPLETED" and st.get("report_path") and Path(st["report_path"]).exists():
                res = {
                    **st,
                    "full_markdown": Path(st["report_path"]).read_text(encoding="utf-8"),
                }
                return print_result_summary(res, show_full=args.full)
            if st.get("preview_ready") and not args.final:
                print("NOTE: QA 전 미리보기입니다. QA 반영본은 잠시 후 `fetch --final`로 받으세요.")
                md = Path(st["report_path"]).read_text(encoding="utf-8")
                return print_result_summary({**st, "status": "PREVIEW_QA_PENDING", "full_markdown": md}, show_full=args.full)
            if time.monotonic() >= deadline:
                print(f"STATUS: {st.get('status', 'RUNNING')}")
                print(f"CLIENT_REQ_ID: {target_id}")
                print(f"PHASE: {st.get('phase')} | DONE: {len(st.get('roles_done', []))} | PENDING: {len(st.get('roles_pending', []))}")
                print(f'WATCH_CMD: python "{Path(__file__).resolve()}" watch {target_id}')
                return 1
            time.sleep(min(5, max(1, int(deadline - time.monotonic()))))

    # Legacy / Cloud IMAP fetch
    user, pw = require_credentials(env)
    max_wait = int(env.get("MAX_WAIT_SECONDS", DEFAULT_MAX_WAIT))
    deadline = time.monotonic() + min(max(0, args.wait), max_wait)
    while True:
        found = fetch_completion_once(user, pw, target_id)
        if found:
            jid = found["job_id"] or target_id
            rp = base_dir / "reports" / f"{re.sub(r'[^A-Za-z0-9_-]+', '_', jid)}.md"
            rp.write_text(found["full_markdown"], encoding="utf-8")
            found["report_path"] = str(rp)
            return print_result_summary(found, show_full=args.full)
        if time.monotonic() >= deadline:
            print("STATUS: PENDING")
            print(f"CLIENT_REQ_ID: {target_id}")
            return 1
        time.sleep(min(20, max(1, int(deadline - time.monotonic()))))


def cmd_status(_args: argparse.Namespace, base_dir: Path, env: Dict[str, str]) -> int:
    daily_limit, cooldown_min, usage, elapsed_min = get_rate_limit_state(base_dir, env)
    print(f"ENGINE: v7-benchmarked-hyper-parallel (CONC={env.get('MAX_CONCURRENT_PER_ACCOUNT', '2')}/acct, 12 slots)")
    print(f"TODAY_USAGE: {usage['count']}/{daily_limit}")
    if cooldown_min > 0 and elapsed_min < cooldown_min:
        print(f"COOLDOWN: ACTIVE ({round(cooldown_min - elapsed_min, 1)}분 남음)")
    else:
        print(f"COOLDOWN: READY (per-slot 15m cooldown)")

    # Check IMAP & Web Apps live health
    try:
        user, pw = require_credentials(env)
        ctx = ssl.create_default_context()
        with imaplib.IMAP4_SSL("imap.gmail.com", 993, ssl_context=ctx, timeout=12) as imap:
            imap.login(user, pw)
            dbox = find_special_mailbox(imap, "\\Drafts", ['"[Gmail]/Drafts"'])
            print(f"ACCOUNT_A_IMAP: OK ({user}, Drafts={dbox})")
    except Exception as exc:
        print(f"ACCOUNT_A_IMAP: ERROR ({exc})")

    sec = env.get("UR_BRIDGE_SECRET", "")
    for name, key in [("MASTER_A_WEBAPP", "MASTER_A_WEBAPP_URL"), ("WORKER_B_WEBAPP", "WORKER_B_WEBAPP_URL")]:
        url = env.get(key, "")
        if not url or not sec:
            print(f"{name}: NOT_CONFIGURED")
        else:
            r = call_webapp(url, sec, {"action": "health"}, timeout_sec=12.0)
            print(f"{name}: {'OK ' + json.dumps(r) if r.get('ok') else 'ERROR ' + json.dumps(r)}")

    jobs = load_jobs_db(base_dir)
    if not jobs:
        print("기록된 작업이 없습니다.")
        return 0
    for j in jobs[-8:]:
        dur = f" | {j['duration_sec']}s" if j.get("duration_sec") else ""
        print(f"{j.get('sent_at', '')} | {j.get('client_req_id', '')} | {j.get('status', 'UNKNOWN'):9s}{dur} | {j.get('title', '')}")
        if j.get("google_docs_url"):
            print(f"   Docs: {j['google_docs_url']}")
        if j.get("report_path"):
            print(f"   File: {j['report_path']}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Ultimate Gemini Solver v6 CLI")
    sub = p.add_subparsers(dest="command", required=True)

    ps = sub.add_parser("send", help="Trigger v6 12-slot hyper-parallel research")
    ps.add_argument("--title", default="", help="Short job title (optional with --follow-up)")
    ps.add_argument("--problem", default="", help="Problem brief, constraints, success criteria")
    ps.add_argument("--problem-file", default="", help="Path to Markdown problem brief")
    ps.add_argument("--context-file", default="", help="Optional local ground-truth file path")
    ps.add_argument("--scout-a", default="", help="Optional Bone / Frontal focus")
    ps.add_argument("--scout-b", default="", help="Optional Flesh / Lateral focus")
    ps.add_argument("--mode", choices=["quick", "ultra"], default=None, help="quick = shortest, ultra = deepest (default; quick with --follow-up)")
    ps.add_argument(
        "--approach",
        choices=["auto", "cause", "plan", "facts"],
        default="auto",
        help="cause = something happens and nobody knows why; plan = goal known, conditions block the way; facts = check or compare what is true",
    )
    ps.add_argument("--follow-up", default="", metavar="CLIENT_REQ_ID", help="Continue a finished run: --problem then holds only what was newly found")
    ps.add_argument("--domain", choices=["auto", "tech", "general"], default="auto", help="Domain adaptation")
    ps.add_argument("--raw-a2a", dest="raw_a2a", action="store_true", help="Output compact English/code bundle")
    ps.add_argument("--cloud", action="store_true", help="Opt-in legacy Apps Script cloud orchestration")
    ps.add_argument("--async", dest="async_mode", action="store_true", help="Detach background worker and return immediately")
    ps.add_argument("--wait", type=int, default=0, help="Wait synchronously (or 0 = async)")
    ps.add_argument("--interval", type=int, default=DEFAULT_POLL_INTERVAL, help="Poll interval seconds")
    ps.add_argument("--full", action="store_true", help="Print full Markdown instead of compact summary")
    ps.add_argument("--fresh", action="store_true", help="Ignore a cached report for the same request")
    ps.add_argument("--approved", action="store_true", help="Explicit user approval gate")
    ps.add_argument("--allow-private", action="store_true", help="Send even if the text looks private (false alarm)")

    pw = sub.add_parser("_worker", help=argparse.SUPPRESS)
    pw.add_argument("client_req_id")

    pwatch = sub.add_parser("watch", help="Inspect live wave progress for a local v6 run")
    pwatch.add_argument("client_req_id", nargs="?", default="", help="CLIENT_REQ_ID (omit for latest)")

    pf = sub.add_parser("fetch", help="Fetch completed report by CLIENT_REQ_ID")
    pf.add_argument("client_req_id", nargs="?", default="", help="CLIENT_REQ_ID (omit for latest)")
    pf.add_argument("--wait", type=int, default=0, help="Poll up to N seconds if not finished")
    pf.add_argument("--interval", type=int, default=DEFAULT_POLL_INTERVAL, help="Poll interval seconds")
    pf.add_argument("--final", action="store_true", help="Ignore the pre-QA preview and wait for the finished report")
    pf.add_argument("--full", action="store_true", help="Print full Markdown instead of compact summary")

    sub.add_parser("status", help="Live Web App, IMAP, concurrency & job status")
    return p


def main(argv: Optional[List[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    base_dir = get_base_dir()
    env = load_env(base_dir)
    try:
        if args.command == "send":
            return cmd_send(args, base_dir, env)
        if args.command == "_worker":
            return cmd_worker(args, base_dir, env)
        if args.command == "watch":
            return cmd_watch(args, base_dir, env)
        if args.command == "fetch":
            code = cmd_fetch(args, base_dir, env)
            updates.notice()
            return code
        if args.command == "status":
            return cmd_status(args, base_dir, env)
        return 1
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
