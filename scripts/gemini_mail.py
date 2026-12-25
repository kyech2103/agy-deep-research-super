"""Mail transport: send one question to a Gemini scheduled task and pick its answer up from Gmail drafts.

Account A is read over IMAP, account B through the Apps Script web app in apps-script/worker.gs.
Standard library only.
"""
from __future__ import annotations

import email
import email.header
import email.message
import email.policy
import imaplib
import json
import os
import re
import smtplib
import ssl
import time
import urllib.parse
import urllib.request
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

KST = timezone(timedelta(hours=9))
SLOT_COUNT = 6
SLOT_COOLDOWN_SEC = 900.0  # a scheduled task ignores mail that comes sooner than this

RES_SUBJECT_RE = re.compile(
    r"^\[UR(?:-(?:S\d+|L6-S\d+))?\]\[RES\]\[([A-Z0-9-]+)\]\[([A-Z0-9_-]+)\]\s*(.*)$",
    re.I,
)
GMAIL_TAIL_RE = re.compile(
    r"(https?://[^\s<>\"'`\])]+?)"
    r"((?:%60|%29|\)|%25[0-9A-F]{2})[^\s]*?)?"
    r"(?:%(?:25)*26|&amp;|&)source(?:%(?:25)*3D|=)gmail"
    r"(?:%(?:25)*26|&amp;|&)ust(?:%(?:25)*3D|=)\d+"
    r"(?:(?:%(?:25)*26|&amp;|&)(?:sa|usg)(?:%(?:25)*3D|=)[A-Za-z0-9_-]+)*",
    re.IGNORECASE,
)


def get_base_dir() -> Path:
    env_dir = (os.environ.get("DEEP_RESEARCH_SUPER_DIR") or os.environ.get("UR_SOLVER_DIR") or "").strip()
    if env_dir:
        base = Path(env_dir)
    else:
        base = Path.home() / ".deep_research_super"
        legacy = Path.home() / ".ur_solver"
        if not (base / ".env").exists() and (legacy / ".env").exists():
            base = legacy
    base.mkdir(parents=True, exist_ok=True)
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
        "WORKER_B_WEBAPP_URL",
        "UR_BRIDGE_SECRET",
    ):
        if os.environ.get(key):
            env[key] = os.environ[key].strip()
    return env


def load_usage(base_dir: Path) -> Dict[str, Any]:
    p = base_dir / "usage.json"
    if not p.exists():
        return {}
    try:
        loaded = json.loads(p.read_text(encoding="utf-8"))
        return loaded if isinstance(loaded, dict) else {}
    except Exception:
        return {}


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
                    "[BLOCKED] 다른 발송 프로세스가 실행 중입니다. 잠시 뒤 다시 실행하세요."
                )
            time.sleep(0.2)
    try:
        yield
    finally:
        try:
            lock_path.unlink(missing_ok=True)
        except OSError:
            pass


def require_credentials(env: Dict[str, str]) -> Tuple[str, str]:
    user = env.get("GMAIL_USER", "").strip()
    pw = env.get("GMAIL_APP_PASSWORD", "").replace(" ", "").strip()
    if not user or not pw or "account_a_master" in user or "xxxx" in pw:
        raise RuntimeError(
            "Gmail 자격 증명이 설정되지 않았습니다. "
            f"{get_base_dir() / '.env'}에 GMAIL_USER(Account A)와 GMAIL_APP_PASSWORD를 입력하세요."
        )
    return user, pw


def worker_email(env: Dict[str, str]) -> str:
    """Account B's address. Never a default: a made-up address could be a stranger's inbox."""
    addr = env.get("WORKER_B_EMAIL", "").strip()
    if "@" not in addr or "account_b_worker" in addr:
        raise RuntimeError(
            "B 계정 주소가 없거나 예시 그대로입니다. "
            f"{get_base_dir() / '.env'}에 WORKER_B_EMAIL=<내 B 계정 주소>를 적으세요."
        )
    return addr


def generate_local_job_id() -> str:
    return "DRS-" + datetime.now(KST).strftime("%Y%m%d-%H%M%S")


def to_plus_alias(addr: str, tag: str) -> str:
    if not addr or not tag or "@" not in addr:
        return addr
    local, domain = addr.split("@", 1)
    if "+" in local:
        return addr
    return f"{local}+{tag}@{domain}"


def slot_prefix(slot: int) -> str:
    return "[UR][REQ]" if slot == 0 else f"[UR-S{slot}][REQ]"


def slot_recipient(env: Dict[str, str], acct: str, slot: int) -> str:
    base = env["GMAIL_USER"].strip() if acct == "A" else worker_email(env)
    tag = "ur" if slot == 0 else f"ur{slot}"
    return to_plus_alias(base, tag)


def take_slot(base_dir: Path, acct: str) -> Optional[int]:
    """The slot of this account that has rested longest, marked as used now. None when all are resting."""
    path = base_dir / "slot_history.json"
    with acquire_send_lock(base_dir):
        try:
            history = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            history = {}
        used = history.setdefault(acct, {})
        now = time.time()
        slot = min(range(SLOT_COUNT), key=lambda s: used.get(str(s), 0.0))
        if now - used.get(str(slot), 0.0) < SLOT_COOLDOWN_SEC:
            return None
        used[str(slot)] = now
        tmp = path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(history, indent=2), encoding="utf-8")
        os.replace(tmp, path)
        return slot


def strip_synthetic_http(url: str) -> str:
    if not url.lower().startswith("http://"):
        return url
    rest = url[7:]
    if re.match(r"^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?:[:/]|$)", rest, re.I):
        return url
    if re.match(r"^[^/\s]+:\d+(?:[:/?#]|$)", rest):
        return url
    if (
        rest.startswith("*.")
        or re.match(r"^\d{1,3}(?:\.\d{1,3}){3}/\d{1,2}$", rest)
        or re.match(r"^[a-z0-9._-]+\.[a-z]{2,}/?$", rest, re.I)
    ):
        return rest.rstrip("/")
    return url


def _strip_gmail_url_suffix(url: str) -> str:
    u = re.sub(r"(?:%60|%29)+$", "", url or "", flags=re.I)
    return u.rstrip("`'\".,;:")


def _closing_backtick(m: "re.Match[str]", tail: str) -> str:
    """Gmail pulls the closing backtick of `https://...` into the link; put it back when the opening one is there."""
    src = m.string
    opened = m.start() > 0 and src[m.start() - 1] == "`"
    return "`" if opened and re.search(r"`|%60", tail, re.I) and src[m.end():m.end() + 1] != "`" else ""


def sanitize_text(text: str) -> str:
    """Clean Gmail redirect wrappers, leaked tracking tails, synthetic http://, and zero-width/BOM noise."""
    if not text:
        return ""
    out = str(text).replace("\r\n", "\n").replace("\r", "\n")
    out = re.sub(r"[\u200B-\u200D\uFEFF]", "", out)

    def _unwrap_google(m: re.Match) -> str:
        full_url = m.group(0)
        qm = re.search(r"[?&](?:q|url)=([^&]+)", full_url, re.I)
        if not qm:
            return full_url
        decoded = qm.group(1)
        for _ in range(2):
            nxt = urllib.parse.unquote(decoded)
            if nxt == decoded:
                break
            decoded = nxt
        base = _strip_gmail_url_suffix(strip_synthetic_http(decoded))
        return base + _closing_backtick(m, decoded)

    # Gmail links code such as `app.post("/x")` (.post is a real TLD), so stop at the tracking tail and keep what follows it.
    out = re.sub(
        r"https?://(?:www\.)?google\.com/url\?(?:"
        r"[^\s<>]+?(?:&amp;|&)source=gmail(?:&amp;|&)ust=\d+(?:(?:&amp;|&)(?:sa=[A-Z]|usg=[A-Za-z0-9_-]+))*"
        r"|[^\s<>]+)",
        _unwrap_google,
        out,
        flags=re.I,
    )

    for _ in range(3):
        prev = out
        def _gmail_tail_repl(m: re.Match) -> str:
            base = _strip_gmail_url_suffix(m.group(1))
            junk = m.group(2) or ""
            if junk and junk[0] in (")", "]", '"', "'", ","):
                return base + junk[0]
            return base + _closing_backtick(m, junk)
        out = GMAIL_TAIL_RE.sub(_gmail_tail_repl, out)
        if out == prev:
            break

    out = re.split(
        r"\n(?:On\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+[A-Z][a-z]{2}\s+\d{1,2},\s+20\d\d[^\n]*wrote:|20\d\d년\s*\d{1,2}월\s*\d{1,2}일[^\n]*작성:)\s*\n+(?=>)",
        out,
        maxsplit=1,
    )[0]

    out = re.sub(r"\*\.http://", "*.", out, flags=re.I)
    out = re.sub(r"\bhttp://(\*\.[^\s/)\]]+|\d{1,3}(?:\.\d{1,3}){3}/\d{1,2})", r"\1", out, flags=re.I)
    out = re.sub(r"\n{4,}", "\n\n\n", out)
    return out.strip()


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
            clean_body = sanitize_text(raw_body)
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
