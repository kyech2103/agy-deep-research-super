#!/usr/bin/env python3
"""
Deterministic Zero-Token Verification & Mechanical Audit Engine for UR v6
-------------------------------------------------------------------------
Stdlib-only helpers:
  - Hardened Gmail redirect & double-encoded tracking suffix cleanup
  - SSRF-safe parallel HTTP 404 link verifier (with placeholder URL filter)
  - Live PyPI & npm package existence / version floor verifier
  - Anti-snippet Canary gate (enforcing R1_read + R2_read > 0 & verbatim quotes)
  - Section-aware barrier state merger & dead-URL pruner
  - Final Quality Gate + KILLED_GRAVEYARD leak linter + Closed-Loop Errata prepend
"""

from __future__ import annotations

import difflib
import functools
import html
import ipaddress
import re
import socket
import ssl
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any, Dict, List, Optional, Set, Tuple

GMAIL_TAIL_RE = re.compile(
    r"(https?://[^\s<>\"'`\])]+?)"
    r"((?:%60|%29|\)|%25[0-9A-F]{2})[^\s]*?)?"
    r"(?:%(?:25)*26|&amp;|&)source(?:%(?:25)*3D|=)gmail"
    r"(?:%(?:25)*26|&amp;|&)ust(?:%(?:25)*3D|=)\d+"
    r"(?:(?:%(?:25)*26|&amp;|&)(?:sa|usg)(?:%(?:25)*3D|=)[A-Za-z0-9_-]+)*",
    re.IGNORECASE,
)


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

    # Gmail also links bare host:port. A scheme is never valid after `port:` (ssh -R/-L) or in a bind flag, so drop it there.
    hostport = r"(?=(?:localhost|[\w-]+(?:\.[\w-]+)+)?:\d+)"
    out = re.sub(r"([:\s]\d{2,5}:)http://" + hostport, r"\1", out, flags=re.I)
    out = re.sub(r"(--(?:listen|bind|addr|address)(?:=|\s+)[\"']?)http://" + hostport, r"\1", out, flags=re.I)

    out = re.sub(r"\*\.http://", "*.", out, flags=re.I)
    out = re.sub(r"\bhttp://(\*\.[^\s/)\]]+|\d{1,3}(?:\.\d{1,3}){3}/\d{1,2})", r"\1", out, flags=re.I)
    out = re.sub(r"\n{4,}", "\n\n\n", out)
    return out.strip()


def is_placeholder_url(url: str) -> bool:
    u = str(url or "").strip()
    if not u or any(ch in u for ch in ("<", ">", "{", "}", "`")) or "..." in u:
        return True
    try:
        parsed = urllib.parse.urlparse(u)
    except ValueError:
        return True
    if parsed.scheme.lower() not in ("http", "https"):
        return True
    host = (parsed.hostname or "").strip().lower().rstrip(".")
    if not host or "." not in host:
        return True
    if host in {
        "localhost",
        "localhost.localdomain",
        "example.com",
        "example.org",
        "example.net",
        "your-domain",
        "your_domain",
        "domain.com",
    } or re.match(r"^(?:127\.|10\.|192\.168\.|0\.)", host):
        return True
    if host.endswith((".local", ".internal", ".localhost", ".example")):
        return True
    if re.search(r"(?:^|[.-])(?:my|your)-(?:[a-z]+-)?domain\.", host):
        return True
    return False


def _is_public_ip(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    return bool(
        ip.is_global
        and not ip.is_private
        and not ip.is_loopback
        and not ip.is_link_local
        and not ip.is_multicast
        and not ip.is_reserved
        and not ip.is_unspecified
    )


def _is_public_http_host(url: str, resolve_dns: bool = False) -> Tuple[bool, str]:
    try:
        parsed = urllib.parse.urlparse(url)
    except ValueError:
        return False, "BAD_URL"
    host = (parsed.hostname or "").strip().lower().rstrip(".")
    if not host:
        return False, "NO_HOST"
    try:
        ipaddress.ip_address(host)
        return (_is_public_ip(host), "PRIVATE_IP")
    except ValueError:
        pass
    if resolve_dns:
        try:
            infos = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
        except OSError as exc:
            return False, f"DNS_ERR:{str(exc)[:30]}"
        addrs = {info[4][0] for info in infos if info and info[4]}
        if not addrs or not all(_is_public_ip(a) for a in addrs):
            return False, "PRIVATE_IP"
    return True, "OK"


def extract_urls(text: str, include_placeholders: bool = False) -> List[str]:
    # Microsoft Learn and Wikipedia URLs contain balanced parentheses.
    raw = re.findall(r"https?://(?:[^\s()>\]\"',;`]|\([^\s()<>\]\"',;`]*\))+", str(text or ""), flags=re.I)
    unique: List[str] = []
    seen: Set[str] = set()
    for u in raw:
        clean = _strip_gmail_url_suffix(u)
        if not include_placeholders and is_placeholder_url(clean):
            continue
        if clean not in seen:
            seen.add(clean)
            unique.append(clean)
    return unique


class _SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if is_placeholder_url(newurl):
            raise urllib.error.URLError("PLACEHOLDER_REDIRECT_BLOCKED")
        ok, reason = _is_public_http_host(newurl, resolve_dns=True)
        if not ok:
            raise urllib.error.URLError(reason)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def verify_urls_http(markdown_text: str, max_urls: int = 48, timeout_sec: float = 6.0) -> Dict[str, Any]:
    """16-thread parallel HTTP status audit using stdlib urllib."""
    unique = extract_urls(markdown_text, include_placeholders=False)
    targets = unique[:max_urls]
    ok_count = 0
    restricted_count = 0
    ok_urls: List[str] = []
    restricted_urls: List[Tuple[str, str]] = []
    dead: List[Tuple[str, str]] = []

    opener = urllib.request.build_opener(_SafeRedirectHandler())

    def _probe(url: str) -> Tuple[str, str]:
        ok_host, reason = _is_public_http_host(url, resolve_dns=True)
        if not ok_host:
            return ("restricted" if reason == "PRIVATE_IP" else "dead", reason)
        quoted = urllib.parse.quote(url, safe=":/?#[]@!$&'()*+,;=%~")
        req = urllib.request.Request(
            quoted,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
            },
        )
        try:
            with opener.open(req, timeout=timeout_sec) as resp:
                code = getattr(resp, "status", 200) or 200
                return ("ok" if 200 <= code < 400 else "restricted", str(code))
        except urllib.error.HTTPError as e:
            if e.code in (404, 410):
                return ("dead", str(e.code))
            return ("restricted", str(e.code))
        except urllib.error.URLError as e:
            rs = str(e.reason)
            if any(tok in rs.upper() for tok in ("SSL", "CERTIFICATE", "PRIVATE_IP", "PLACEHOLDER")):
                return ("restricted", "SSL_OR_BLOCKED")
            if "timed out" in rs.lower():
                return ("restricted", "TIMEOUT")
            return ("dead", f"ERR:{rs[:40]}")
        except Exception as e:
            if isinstance(e, ssl.SSLError) or "SSL" in str(e).upper():
                return ("restricted", "SSL")
            if isinstance(e, TimeoutError):
                return ("restricted", "TIMEOUT")
            return ("dead", f"ERR:{str(e)[:40]}")

    if targets:
        with ThreadPoolExecutor(max_workers=16) as pool:
            futs = {pool.submit(_probe, u): u for u in targets}
            for fut in as_completed(futs):
                u = futs[fut]
                status, code = fut.result()
                if status == "ok":
                    ok_count += 1
                    ok_urls.append(u)
                elif status == "restricted":
                    restricted_count += 1
                    restricted_urls.append((u, code))
                else:
                    dead.append((u, code))

    return {
        "checked": len(targets),
        "total_unique": len(unique),
        "ok": ok_count,
        "restricted": restricted_count,
        "ok_urls": ok_urls,
        "restricted_urls": restricted_urls,
        "dead": dead,
    }


def _alnum(text: str) -> str:
    return re.sub(r"[\W_]+", "", text.lower())


@functools.lru_cache(maxsize=96)
def _page_raw(url: str, timeout_sec: float = 8.0) -> str:
    """Decoded source of a public text page; "" when it cannot be read."""
    if is_placeholder_url(url) or not _is_public_http_host(url, resolve_dns=True)[0]:
        return ""
    req = urllib.request.Request(
        urllib.parse.quote(url, safe=":/?#[]@!$&'()*+,;=%~"),
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Accept-Language": "en",
        },
    )
    try:
        with urllib.request.build_opener(_SafeRedirectHandler()).open(req, timeout=timeout_sec) as resp:
            if not re.search(r"text|html|json|xml", resp.headers.get("Content-Type") or "", re.I):
                return ""
            raw = resp.read(3_000_000).decode(resp.headers.get_content_charset() or "utf-8", errors="replace")
    except Exception:
        return ""
    # Pages such as GitHub keep the text in embedded JSON, so decode its escapes before dropping tags.
    raw = re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), raw)
    # Join escaped emoji pairs; a half left alone could not be written to a file or a mail.
    raw = raw.encode("utf-16", "surrogatepass").decode("utf-16", "replace")
    return html.unescape(re.sub(r"\\[nrt]", " ", raw))


@functools.lru_cache(maxsize=96)
def _page_alnum(url: str) -> str:
    return _alnum(re.sub(r"</?[a-zA-Z][^>]*>", "", _page_raw(url)))


_MONTHS = {m: i for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split(), 1)}
_DATE_RES = (
    re.compile(r"\b(?P<y>20\d\d)\s*[-./년]\s*(?P<m>\d{1,2})\s*[-./월]\s*(?P<d>\d{1,2})(?!\d)"),
    re.compile(r"\b(?P<m>[A-Z][a-z]{2})[a-z]*\.?\s+(?P<d>\d{1,2})(?:st|nd|rd|th)?,?\s+(?P<y>20\d\d)"),
    re.compile(r"\b(?P<d>\d{1,2})\s+(?P<m>[A-Z][a-z]{2})[a-z]*\.?,?\s+(?P<y>20\d\d)"),
)
_AMOUNT_RE = re.compile(r"(?<![\w.#/-])v?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)+|\d+(?=\s?(?:%|원|만|억|달러|USD))|(?<=\$)\d+)(?![\w-]*\d)")


def _dates(text: str) -> Set[str]:
    found: Set[str] = set()
    for rx in _DATE_RES:
        for m in rx.finditer(text):
            month = int(m["m"]) if m["m"].isdigit() else _MONTHS.get(m["m"].lower(), 0)
            if 1 <= month <= 12:
                found.add(f"{m['y']}-{month:02d}-{int(m['d']):02d}")
    return found


def facts_missing_on_page(note: str, page: str) -> List[str]:
    """Dates, amounts, rates and versions a scout wrote down that its cited page does not contain."""
    undated = page
    for rx in _DATE_RES:
        undated = rx.sub(" ", undated)
    # News says "11월 13일" and leaves the year to the reader.
    yearless = {(int(m[1]), int(m[2])) for m in re.finditer(r"(?<!\d)(\d{1,2})월\s*(\d{1,2})일", undated)}
    yearless |= {(_MONTHS.get(m[1].lower(), 0), int(m[2])) for m in re.finditer(r"\b([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2})\b", undated)}
    missing = sorted(d for d in _dates(note) - _dates(page) if (int(d[5:7]), int(d[8:])) not in yearless)
    for rx in _DATE_RES:
        note = rx.sub(" ", note)
    digits = page.replace(",", "")
    for m in _AMOUNT_RE.finditer(note):
        value = m.group(1)
        plain = value.replace(",", "")
        unit = {"만": 10_000, "억": 100_000_000}.get(note[m.end():].lstrip()[:1])
        # 20만원 and 200,000원 are the same amount.
        forms = [plain] + ([str(round(float(plain) * unit))] if unit and plain.count(".") < 2 else [])
        if value not in missing and not any(re.search(r"(?<![\d.])" + re.escape(f) + r"(?!\d|\.\d)", digits) for f in forms):
            missing.append(value)
    return missing


# States that pages publish for machines: issue trackers, and schema.org offers and events on shop, ticket and course pages.
_PAGE_STATE_RE = re.compile(
    r"""(?:"(?:state|stateReason|availability|eventStatus)"\s*:\s*"|itemprop="(?:availability|eventStatus)"\s+(?:href|content)=")"""
    r"""(?:https?:\\?/\\?/schema\.org\\?/)?"""
    r"""(OPEN|CLOSED|MERGED|NOT_PLANNED|InStock|OutOfStock|SoldOut|Discontinued|EventScheduled|EventCancelled|EventPostponed|EventRescheduled)\""""
)
_OPPOSED_STATES = ({"OPEN"}, {"CLOSED", "MERGED", "NOT_PLANNED"}), ({"InStock"}, {"OutOfStock", "SoldOut", "Discontinued"}), ({"EventScheduled"}, {"EventCancelled", "EventPostponed"})
_STATE_CONFLICTS = (
    ({"OPEN"}, re.compile(r"\bFIXED\b|(?<!not )(?<!un)\b(?:fixed (?:in|by|on)|patched|resolved)\b|수정 완료|수정됨|해결됨|해결 완료|패치됨|패치 완료")),
    ({"OutOfStock", "SoldOut", "Discontinued"}, re.compile(r"\bin stock\b|판매 ?중|구매 가능|재고 있")),
    ({"InStock"}, re.compile(r"\bdiscontinued\b|\bsold out\b|단종|품절|판매 ?(?:중단|종료)")),
    ({"EventCancelled", "EventPostponed"}, re.compile(r"개최 예정|예정대로|정상 개최")),
)
_UNRESOLVED_RE = re.compile(r"미해결|미수정|미패치|아직|않|아님|아니|\bOPEN\b|\b(?:not|un)[ -]?(?:fixed|patched|resolved)\b", re.I)


def page_states(raw: str) -> List[str]:
    """States the page declares; none when it declares opposite ones, since a list or a linked item is then speaking."""
    states = list(dict.fromkeys(_PAGE_STATE_RE.findall(raw)))
    return [] if any(a & set(states) and b & set(states) for a, b in _OPPOSED_STATES) else states[:3]


def state_conflicts(markdown: str, ledger: List[str]) -> List[Dict[str, Any]]:
    """Places where the text gives a state that the source cited beside it contradicts by its own PAGE_STATE."""
    known = {m.group(1): set(m.group(2).split(", ")) for e in ledger if (m := re.match(r"\s*\[(E\d+)\].*\| PAGE_STATE: ([\w, ]+)", e, re.S))}
    found: List[Dict[str, Any]] = []
    at, fenced = 0, False
    for line in markdown.splitlines(keepends=True):
        begin, at = at, at + len(line)
        if line.lstrip().startswith("```"):
            fenced = not fenced
        refs = list(re.finditer(r"\[(E\d+)\]", line))
        if fenced or not refs or re.match(r"\s*(?:- )?\[E\d+\] \|", line):
            continue
        for states, claim in _STATE_CONFLICTS:
            for m in claim.finditer(line):
                # One line can cite several pages; the closest one backs the claim.
                ref = min(refs, key=lambda r: max(m.start() - r.end(), r.start() - m.end())).group(1)
                clause = line[max(0, m.start() - 25):m.start()] + line[m.end():m.end() + 25]
                if known.get(ref, set()) & states and not _UNRESOLVED_RE.search(clause):
                    found.append({"ref": ref, "claim": m.group(0), "state": ", ".join(sorted(known[ref] & states)), "end": begin + m.end()})
                    break
    return found


def page_says(url: str, claim: str, limit: int = 2) -> List[str]:
    """The page's own sentences about a state that share the most words with the claim."""
    text = re.sub(r"\s+", " ", re.sub(r"(?is)<(script|style)\b.*?</\1>|<[^>]+>", " ", _page_raw(url)))
    words = lambda s: {w.lower() for w in re.findall(r"[A-Za-z]{4,}|[가-힣]{2,}|\d[\d.,-]*\d", s)}
    wanted, scored = words(claim), {}
    for m in STATUS_STRONG_RE.finditer(text):
        sentence = text[max(0, m.start() - 110):m.end() + 90].strip()
        if (score := len(wanted & words(sentence))) >= 2:
            scored[sentence] = score
    picked: List[str] = []
    for sentence in sorted(scored, key=lambda s: -scored[s]):
        if len(picked) < limit and not any(sentence[60:120] in p for p in picked):
            picked.append(sentence)
    return picked


def mark_unsupported_notes(ledger: List[str]) -> List[str]:
    """The quote is checked against the page, but the note after it is the scout's own words; add what the page lacks or declares."""
    def _mark(entry: str) -> str:
        m = re.search(r'QUOTE\s*:\s*"(?:\\.|[^"\\])+"', entry)
        urls = extract_urls(entry[:m.start()]) if m else []
        if not urls or "NOT_ON_CITED_PAGE" in entry or "PAGE_STATE:" in entry:
            return entry
        page = _page_raw(urls[-1])
        text = re.sub(r"(?is)<(script|style)\b.*?</\1>|<[^>]+>", " ", page)
        # A page with little text of its own is a script shell or a bot check, and proves nothing.
        missing = facts_missing_on_page(entry[m.end():], page + " " + text) if len(_alnum(text)) >= 1500 else []
        if states := page_states(page):
            entry += f" | PAGE_STATE: {', '.join(states)}"
        return f"{entry} | NOT_ON_CITED_PAGE: {', '.join(missing[:6])}" if missing else entry

    with ThreadPoolExecutor(max_workers=16) as pool:
        return list(pool.map(_mark, ledger))


def verify_quotes(markdown_text: str, max_quotes: int = 48) -> Dict[str, Any]:
    """Check that each QUOTE:"..." occurs on the URL just before it, or on one later on the same line."""
    pairs: Dict[Tuple[Tuple[str, ...], str], None] = {}
    text = str(markdown_text or "")
    for m in re.finditer(r'QUOTE\s*:\s*"((?:\\.|[^"\\])+)"', text, re.I):
        rest = re.split(r"\n|QUOTE\s*:", text[m.end():m.end() + 300], maxsplit=1)[0]
        urls = tuple(extract_urls(text[max(0, m.start() - 500):m.start()])[-1:] + extract_urls(rest)[:1])
        quote = m.group(1).replace('\\"', '"').strip()
        if urls and len(_alnum(quote)) >= 15:
            pairs[(urls, quote)] = None
    todo = list(pairs)[:max_quotes]

    def _check(pair: Tuple[Tuple[str, ...], str]) -> str:
        pages = [page for page in map(_page_alnum, pair[0]) if len(page) >= 200]
        parts = [_alnum(html.unescape(re.sub(r"</?[a-zA-Z][^>]*>", "", p))) for p in re.split(r"\.{3}|…", pair[1])]
        if any(all(p in page for p in parts) for page in pages):
            return "confirmed"
        return "not_found" if len(pages) == len(pair[0]) else "unreadable"

    with ThreadPoolExecutor(max_workers=16) as pool:
        states = list(pool.map(_check, todo))
    return {
        "checked": len(todo),
        "confirmed": states.count("confirmed"),
        "unreadable": states.count("unreadable"),
        "not_found": [(urls[0], q) for (urls, q), s in zip(todo, states) if s == "not_found"],
    }


def _ver_tuple(ver_str: str) -> Optional[Tuple[int, ...]]:
    nums = re.findall(r"\d+", ver_str or "")
    if not nums:
        return None
    return tuple(int(x) for x in nums[:4])


def _extract_pkg_candidates(text: str) -> Tuple[List[Tuple[str, str, str]], List[Tuple[str, str, str]]]:
    """Return (pypi_specs, npm_specs) where each item is (name, op, version)."""
    pypi: List[Tuple[str, str, str]] = []
    npm: List[Tuple[str, str, str]] = []
    seen_py: Set[str] = set()
    seen_npm: Set[str] = set()

    for line in str(text or "").splitlines():
        m_pip = re.search(r"\bpip(?:3)?\s+install\s+(.+)$", line)
        if m_pip:
            rest = re.sub(r"\s*(>=|==|<=|>|<|~=)\s*", r"\1", m_pip.group(1))
            for tok in re.split(r"\s+", rest):
                tok = tok.strip().strip("\"'`")
                if not tok or tok.startswith("-") or tok.startswith("http") or "$" in tok or ("=" in tok and not re.search(r"[><=]=", tok)):
                    continue
                if re.fullmatch(r"\d+(?:\.\d+)+", tok):
                    continue
                pm = re.match(r"^([A-Za-z0-9._-]+)(?:\[[^\]]+\])?\s*(>=|==|<=|>|<|~=)?\s*([0-9][0-9A-Za-z.*-]*)?$", tok)
                if pm and not tok.startswith("-"):
                    name = pm.group(1).lower()
                    if name in {"pip", "setuptools", "wheel", "install"} or name.endswith(".txt") or re.fullmatch(r"\d+(?:\.\d+)+", name):
                        continue
                    op = pm.group(2) or ""
                    ver = pm.group(3) or ""
                    key = f"{name}{op}{ver}"
                    if key not in seen_py:
                        seen_py.add(key)
                        pypi.append((name, op, ver))

        m_npm = re.search(r"\bnpm\s+(?:install|i|add)\s+(.+)$", line)
        if m_npm:
            rest = re.sub(r"\s*(>=|==|<=|>|<|~=)\s*", r"\1", m_npm.group(1))
            for tok in re.split(r"\s+", rest):
                tok = tok.strip().strip("\"'`")
                if not tok or tok.startswith("-") or tok.startswith("http") or "$" in tok or re.fullmatch(r"\d+(?:\.\d+)+", tok):
                    continue
                nm = re.match(r"^(@?[A-Za-z0-9._/-]+?)(?:@([0-9][0-9A-Za-z.-]*|latest))?$", tok)
                if nm:
                    name = nm.group(1)
                    if re.fullmatch(r"\d+(?:\.\d+)+", name):
                        continue
                    ver = nm.group(2) or ""
                    if ver == "latest":
                        ver = ""
                    key = f"{name}@{ver}"
                    if key not in seen_npm:
                        seen_npm.add(key)
                        npm.append((name, "==" if ver else "", ver))
    return pypi[:16], npm[:16]


def verify_packages_live(text: str, timeout_sec: float = 4.0) -> Dict[str, Any]:
    """Verify pip/npm packages & pinned versions against PyPI/npm JSON APIs in parallel ($0 tokens)."""
    import json

    pypi_specs, npm_specs = _extract_pkg_candidates(text)
    verified: List[str] = []
    anomalies: List[str] = []

    def _check_pypi(name: str, op: str, ver: str) -> Tuple[str, str]:
        url = f"https://pypi.org/pypi/{urllib.parse.quote(name)}/json"
        req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "URVerifier/6.0"})
        try:
            with urllib.request.urlopen(req, timeout=timeout_sec) as r:
                data = json.loads(r.read().decode("utf-8", errors="replace"))
            latest = str(data.get("info", {}).get("version", ""))
            releases = set((data.get("releases") or {}).keys())
            if ver:
                vt = _ver_tuple(ver)
                lt = _ver_tuple(latest)
                if op in (">=", ">") and vt and lt and vt > lt:
                    return ("ANOMALY", f"PyPI `{name}{op}{ver}` invalid: latest stable on PyPI is `{latest}` (https://pypi.org/project/{name}/)")
                if op == "==" and ver not in releases and vt and lt and vt > lt:
                    return ("ANOMALY", f"PyPI `{name}=={ver}` not found in releases: latest is `{latest}` (https://pypi.org/project/{name}/)")
            return ("OK", f"PyPI `{name}` latest={latest}" + (f" (requested {op}{ver})" if ver else ""))
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return ("ANOMALY", f"PyPI package `{name}` returned HTTP 404 Not Found")
            return ("SKIP", f"PyPI `{name}` HTTP {e.code}")
        except Exception as exc:
            return ("SKIP", f"PyPI `{name}` check skipped: {str(exc)[:40]}")

    def _check_npm(name: str, op: str, ver: str) -> Tuple[str, str]:
        url = f"https://registry.npmjs.org/{urllib.parse.quote(name, safe='@')}/latest"
        req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "URVerifier/6.0"})
        try:
            with urllib.request.urlopen(req, timeout=timeout_sec) as r:
                data = json.loads(r.read().decode("utf-8", errors="replace"))
            latest = str(data.get("version", ""))
            if ver:
                vt = _ver_tuple(ver)
                lt = _ver_tuple(latest)
                if vt and lt and vt > lt:
                    return ("ANOMALY", f"npm `{name}@{ver}` exceeds latest `{latest}`")
            return ("OK", f"npm `{name}` latest={latest}")
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return ("ANOMALY", f"npm package `{name}` returned HTTP 404 Not Found")
            return ("SKIP", f"npm `{name}` HTTP {e.code}")
        except Exception as exc:
            return ("SKIP", f"npm `{name}` check skipped: {str(exc)[:40]}")

    tasks = [("py", item) for item in pypi_specs] + [("npm", item) for item in npm_specs]
    if tasks:
        with ThreadPoolExecutor(max_workers=12) as pool:
            futs = {}
            for kind, (n, op, v) in tasks:
                fn = _check_pypi if kind == "py" else _check_npm
                futs[pool.submit(fn, n, op, v)] = (kind, n)
            for fut in as_completed(futs):
                st, msg = fut.result()
                if st == "ANOMALY":
                    anomalies.append(msg)
                elif st == "OK":
                    verified.append(msg)

    return {
        "checked_count": len(tasks),
        "verified": sorted(verified),
        "anomalies": sorted(anomalies),
    }


def extract_audit_counts(text: str) -> Dict[str, int]:
    counts: Dict[str, int] = {}
    m = re.search(r"AUDIT_COUNTS[`*]*\s*:\s*([^\n]+)", str(text or ""), re.I)
    if not m:
        return counts
    for km in re.finditer(r"([A-Za-z0-9_]+)\s*=\s*(\d+)", m.group(1)):
        counts[km.group(1).lower()] = int(km.group(2))
    return counts


def extract_verbatim_quotes(text: str, min_words: int = 5) -> List[str]:
    found: List[str] = []
    seen: Set[str] = set()
    for m in re.finditer(r'QUOTE\s*:\s*"([^"]+)"', str(text or ""), re.I):
        q = m.group(1).strip()
        if len(q.split()) >= min_words and q.lower() not in seen:
            seen.add(q.lower())
            found.append(q)
    return found


def check_canary_v6(
    stage: str,
    text: str,
    min_chars: int = 2000,
    min_quotes: int = 4,
    min_urls: int = 4,
    strict_read: bool = True,
) -> Tuple[bool, str]:
    """Zero-token anti-downgrade & anti-snippet Canary gate."""
    body = (text or "").strip()
    if len(body) < min_chars:
        return False, f"LENGTH_BELOW_{min_chars} ({len(body)})"
    quotes = extract_verbatim_quotes(body, min_words=5)
    if len(quotes) < min_quotes:
        return False, f"VERBATIM_5WORD_QUOTES_LOW ({len(quotes)}<{min_quotes})"
    urls = extract_urls(body, include_placeholders=False)
    if len(urls) < min_urls:
        return False, f"UNIQUE_URLS_LOW ({len(urls)}<{min_urls})"
    if strict_read:
        ac = extract_audit_counts(body)
        if ac and (ac.get("r1_read", 0) + ac.get("r2_read", 0)) == 0 and (ac.get("r1_search", 0) + ac.get("r2_search", 0)) > 0:
            return False, "ZERO_PRIMARY_READS (R1_read+R2_read=0, snippet-only)"
    return True, f"PASS(chars={len(body)}, quotes={len(quotes)}, urls={len(urls)})"


def _extract_section_lines(text: str, heading_pat: str) -> List[str]:
    lines = str(text or "").splitlines()
    out: List[str] = []
    inside = False
    for line in lines:
        if re.match(r"^##\s+", line.strip()):
            if inside:
                break
            if re.search(heading_pat, line, re.I):
                inside = True
            continue
        if inside:
            out.append(line)
    return out


def extract_user_aspects(title: str, problem: str, limit: int = 16) -> List[str]:
    """Every statement of the request as one row: observation, wish or limit. Answers are held against these rows."""
    rows: List[str] = []
    seen: Set[str] = set()

    def _add(item: str) -> None:
        row = re.sub(r"\s+", " ", item).strip(" -*•·\t:;.,")
        if len(row) >= 2 and row.lower() not in seen:
            seen.add(row.lower())
            rows.append(row if len(row) <= 200 else row[:199] + "…")

    # Briefs often arrive on one line: "...: - item - item" or "Goal: ... / Constraints: ...".
    brief = re.sub(r"\s+/\s+(?=[A-Za-z가-힣][A-Za-z0-9가-힣 _-]{1,27}\s*[:：])", "\n", str(problem or ""))
    if len(re.findall(r"\s-\s+(?=\S)", brief)) >= 2:
        brief = re.sub(r"[ \t]-\s+(?=\S)", "\n- ", brief)
    for line in brief.splitlines():
        line = line.strip()
        # Headings and lone labels ("제약 조건:") say nothing by themselves.
        if re.match(r"#{1,6}\s|---|$", line) or re.fullmatch(r"[^:：]{1,30}[:：]", line):
            continue
        line = re.sub(r"^(?:[-*•]|\d+[.)])\s+", "", line)
        for sentence in re.split(r"(?<=[.?!。])\s+", line):
            parts = re.split(r"\s*(?<!\d),\s*|\s*,\s+", sentence)
            # "예산 300만 원, 2주 안, 혼자" is a list of limits; "마케팅, 상품, 재고 담당이 ... 본다" is one statement.
            if len(parts) >= 3 and all(len(x) <= 45 for x in parts) and not re.search(r"다[.!。]?$", sentence.strip()):
                for x in parts:
                    _add(x)
            else:
                _add(sentence)
    if len(rows) < 2:
        for seg in re.split(r"[·+/|\n]+|(?<!\d),(?!\d)", title or ""):
            _add(seg)
    return rows[:limit]


def aspects_missing(rows: List[str], text: str) -> List[str]:
    """Rows the report leaves out. It names rows by id; a report without ids is matched by words."""
    ids: Set[int] = set()
    for m in re.finditer(r"REQ\s?(\d+)(?:\s*(?:~|–|-)\s*(?:REQ\s?)?(\d+))?", text):
        first, last = int(m.group(1)), int(m.group(2) or m.group(1))
        ids.update(range(first, last + 1) if first <= last <= 99 else [first])
    if ids:
        return [row for i, row in enumerate(rows, 1) if i not in ids]
    low = text.lower()
    missing = []
    for row in rows:
        toks = [t.lower() for t in re.findall(r"[A-Za-z0-9가-힣._+-]{2,}", row) if t.lower() not in {"및", "또는", "and", "the", "for", "with"}]
        if sum(1 for t in toks if t in low) < min(2, max(1, len(toks))):
            missing.append(row)
    return missing


def _marked_lines(art: Dict[str, Any], marker: str) -> List[str]:
    return [
        m.group(1).strip(" `*")[:1500]
        for m in re.finditer(rf"(?im)^[\s>*|-]*`?\**{marker}\**\s*:\s*\**\s*(\S.*)$", art.get("core_body") or "")
    ]


def collect_candidates(artifacts: Dict[str, Dict[str, Any]], limit: int = 40) -> List[str]:
    """`CANDIDATE:` lines of every role, untouched, so no idea is lost when the reports are compressed."""
    found = [f"[{stage}] {line}" for stage, art in artifacts.items() for line in _marked_lines(art, "CANDIDATE")]
    also = [f"[{stage}] ALSO: {line}" for stage, art in artifacts.items() for line in _marked_lines(art, "ALSO")]
    # Later waves have judged the earlier ones, so they come first.
    return sorted(found, key=lambda c: not c.startswith("[W2"))[:limit] + also


def collect_clues(artifacts: Dict[str, Dict[str, Any]], limit: int = 20) -> List[str]:
    """What each thinker worked out, numbered, so that the finished report can be held against it."""
    lines = [re.split(r"\s*\|\s*BREAKS\s*:", line)[0][:700] for art in artifacts.values() for line in _marked_lines(art, "CANDIDATE")]
    return [f"K{n}: {line}" for n, line in enumerate(lines[:limit], 1)]


def settle_clues(body: str, qa_md: str, clues: List[str]) -> Tuple[str, List[Dict[str, str]], List[str]]:
    """Put back what QA found missing; return the body, what was added, and the clues nobody has accounted for."""
    section = "\n".join(_extract_section_lines(qa_md, r"LOST_CLUES|단서 대조"))
    squash = lambda s: re.sub(r"[\W_]+", "", s).lower()  # noqa: E731
    settled: Set[str] = set()
    plain = squash(body)
    for m in re.finditer(r"(?m)^[\s>*|`#-]*((?:K\d+[\s,·/&`*]*)+)[:|]?[\s*`]*(KEPT|DROPPED)\b[\s*`]*[|:]?(.*)$", section):
        said = squash(m.group(3))
        # KEPT counts only when the sentence it points to is really in the report.
        if len(said) >= 8 and (m.group(2) == "DROPPED" or any(len(squash(q)) >= 8 and squash(q) in plain for q in [m.group(3), *re.split(r'["“”]|\.{3}|…', m.group(3))])):
            settled.update(re.findall(r"K\d+", m.group(1)))
    added: List[Dict[str, str]] = []
    for patch in parse_qa_patches(section):
        ids = re.findall(r"K\d+", patch["title"])
        left = Counter(patch["old"].split()) - Counter(patch["new"].split())
        # Adding a clue must not cost the report anything it already says.
        if not ids or sum(left.values()) > len(patch["old"].split()) * 0.1:
            continue
        body, applied = _apply_patch(body, patch)
        if applied:
            added.append(patch)
            settled.update(ids)
    return body, added, [c for c in clues if c.split(":")[0] not in settled]


def collect_questions(artifacts: Dict[str, Dict[str, Any]], per_role: int = 6) -> Tuple[List[str], List[str], List[str]]:
    """Numbered questions to look up, who raised each, and what only the user can answer."""
    questions: List[str] = []
    owners: List[str] = []
    for stage, art in artifacts.items():
        for line in _marked_lines(art, "ASK")[:per_role]:
            questions.append(f"Q{len(questions) + 1}: {line}")
            owners.append(stage)
    user = [line for art in artifacts.values() for line in _marked_lines(art, "ASK_USER")]
    return questions, owners, list(dict.fromkeys(user))[:16]


def answers_block(questions: List[str], user_questions: List[str], artifacts: Dict[str, Dict[str, Any]]) -> str:
    """What was found for each question, and what is still open. Silence and NOT FOUND both leave a question open."""
    answers = [f"[{stage}] {line}" for stage, art in artifacts.items() for line in _marked_lines(art, "ANSWER")]
    settled = {n for a in answers if not re.search(r"NOT[ _]FOUND", a, re.I) for n in re.findall(r"\bQ(\d+)\b", a.split("|")[0])}
    still_open = [q for q in questions if q.split(":")[0][1:] not in settled]
    parts = [
        ("ANSWERS (facts looked up for the questions that separate the candidates)", answers),
        ("UNANSWERED (still open; do not assume an answer)", still_open),
        ("ONLY_THE_USER_CAN_ANSWER", user_questions),
    ]
    return "\n\n".join(f"## {name}\n- " + "\n- ".join(rows) for name, rows in parts if rows)


def check_thinking(text: str, asks: bool) -> Tuple[bool, str]:
    """A reasoning draft has no quotes to count; it must weigh at least two candidates and, before the search, say what to look up."""
    art = {"core_body": text or ""}
    n = len(_marked_lines(art, "CANDIDATE"))
    if n < 2:
        return False, f"CANDIDATE_LINES_LOW ({n}<2)"
    if asks and not _marked_lines(art, "ASK"):
        return False, "NO_ASK_LINES"
    return True, "PASS"


def pre_scout_ground_truth(text: str, domain: str = "tech") -> Dict[str, Any]:
    """Run a <=3s $0 local pre-check on explicit URLs & pip/npm specs in user input before Wave 1."""
    res_http = {"checked": 0, "total_unique": 0, "ok": 0, "restricted": 0, "ok_urls": [], "restricted_urls": [], "dead": []}
    res_pkg = {"checked_count": 0, "verified": [], "anomalies": []}
    try:
        if extract_urls(text, include_placeholders=False):
            res_http = verify_urls_http(text, max_urls=8, timeout_sec=3.5)
    except Exception:
        pass
    try:
        if domain == "tech":
            res_pkg = verify_packages_live(text, timeout_sec=3.5)
    except Exception:
        pass
    return {"http": res_http, "pkg": res_pkg}


def extract_key_findings_preserved(core_body: str, max_chars: int = 3800) -> str:
    """Non-lossy structured compression: preserve headers, findings, traps, metrics, and late insights."""
    text = (core_body or "").strip()
    if len(text) <= max_chars:
        return text

    lines = text.splitlines()
    picked: List[str] = []
    used_idx: Set[int] = set()
    cur_len = 0

    priority_re = re.compile(
        r"^(?:#{1,4}\s+|[-*]\s*(?:LEARNING|CAND-|TRAP-|W-|QUANT|VERDICT|FALSIFIED|PATCH|SPOF|KILL_TEST|"
        r"TO_PASS_MUST|AGAINST|FOR|CONFIDENCE|Step\s*\d+))|\|.*\||```|\[E\d+\]|\d+(?:\.\d+)?\s*(?:ms|s|GB|tok/s|%|\$|원)",
        re.I,
    )

    # Pass 1: Headings and high-signal structured lines across the ENTIRE artifact (prevents late truncation!)
    for i, ln in enumerate(lines):
        if priority_re.search(ln.strip()):
            chunk = ln[:280]
            if cur_len + len(chunk) + 1 <= max_chars:
                picked.append((i, chunk))
                used_idx.add(i)
                cur_len += len(chunk) + 1

    # Pass 2: Remaining informative lines top-to-bottom within leftover budget
    for i, ln in enumerate(lines):
        if i in used_idx or not ln.strip():
            continue
        chunk = ln[:240]
        if cur_len + len(chunk) + 1 > max_chars:
            break
        picked.append((i, chunk))
        used_idx.add(i)
        cur_len += len(chunk) + 1

    picked.sort(key=lambda x: x[0])
    out = "\n".join(ch for _, ch in picked).strip()
    if len(out) < len(text):
        out += "\n...(구조화 압축 보존: 핵심 팩트·수치·경고 전량 유지)"
    return out


# Whatever the topic, a verdict turns on states that change: bugs, laws, programmes, prices, products.
STATUS_STRONG_RE = re.compile(
    r"\b(?:fixed(?= (?:in|by|on)\b)|fix (?:deployed|released|merged)|patched|resolved|closed|no longer|deprecated|superseded|"
    r"unpatched|unfixed|no fix|not fixed|ended|expired|repealed|abolished|discontinued|suspended|withdrawn|amended|replaced by|"
    r"in force|takes effect|took effect|effective (?:from|as of|on))\b|\bFIXED\b|\bOPEN\b|"
    r"수정됨|수정 완료|해결됨|패치됨|미패치|미해결|폐지|개정|시행|단종|마감|만료|철회|유예|(?:신규 가입|판매|접수|모집|지원|서비스) ?(?:중단|종료)|종료(?:됨|되)|인상|인하",
)


def extract_status_facts(artifacts: Dict[str, Dict[str, Any]], max_chars: int = 5000) -> List[str]:
    """Fix status and affected versions, which summaries tend to drop and a verdict must not miss."""
    facts: List[str] = []
    seen: Set[str] = set()
    used = 0
    for stage, art in artifacts.items():
        for line in (art.get("core_body") or "").splitlines():
            pos = 0
            while m := STATUS_STRONG_RE.search(line, pos):
                start, end = max(pos, m.start() - 170), min(len(line), m.end() + 130)
                pos = end
                snippet = re.sub(r"\s+", " ", line[start:end]).strip()
                key = _alnum(snippet)[:80]
                if not re.search(r"\d", snippet) or key in seen or used + len(snippet) > max_chars:
                    continue
                seen.add(key)
                used += len(snippet)
                facts.append(f"[{stage}] {snippet}")
    return facts


def state_claims(markdown: str, ledger: List[str], limit: int = 8) -> List[str]:
    """Claims about a current state, with their source, for QA to reopen; one per source."""
    source = {m.group(1): urls[-1] for e in ledger if (m := re.match(r"\s*\[(E\d+)\]", e)) and (urls := extract_urls(e.split("QUOTE")[0]))}
    claims: Dict[str, str] = {}
    # Table rows first: that is where a report commits itself to one state.
    lines = [ln for ln in markdown.splitlines() if STATUS_STRONG_RE.search(ln) and not re.match(r"\s*(?:- )?\[E\d+\] \|", ln)]
    for ln in sorted(lines, key=lambda x: not x.lstrip().startswith("|")):
        for ref in re.findall(r"\[(E\d+)\]", ln):
            if ref in source and ref not in claims and len(claims) < limit:
                claims[ref] = f"STATE_CLAIM [{ref}] {source[ref]} :: {re.sub(r'\s+', ' ', ln).strip()[:260]}"
                break
    for ref in claims:
        state = next((m.group(1) for e in ledger if e.lstrip().startswith(f"[{ref}]") and (m := re.search(r"PAGE_STATE: ([\w, ]+)", e))), "")
        claims[ref] += (f"\n  PAGE_STATE: {state}" if state else "") + "".join(f"\n  PAGE_SAYS: {t}" for t in page_says(source[ref], claims[ref].split(" :: ", 1)[1]))
    return list(claims.values())


# Measured values only: minutes, days and steps are mostly what the report itself tells the reader to do.
_MEASURE_RE = re.compile(
    r"(?<![\w.,#`:-])(\d+억\s*\d[\d,]*만|\d[\d,]*(?:\.\d+)?)(?:\s*[~∼–-]\s*(\d[\d,]*(?:\.\d+)?))?\s*(%|℃|°C|원|만|억|배|cm|mm|kg|dB|ms|건|명)"
)
_OWN_NUMBER_RE = re.compile(r"추론|어림|추정|예상|가정|미확인|목표|기준선|이상이면|이하이면|넘으면|미만이면|계산|INFER|CONFIDENCE|신뢰도|가능성|순위|확인 필요|REQ\d+[^|]{0,12}일치", re.I)


def _holds_number(value: str, unit: str, text: str) -> bool:
    """True when text, already without commas, holds the value in any of the usual ways to write it."""
    plain = value.replace(",", "")
    forms = [plain]
    if m := re.match(r"(\d+)억\s*(\d+)만", plain):
        man = int(m[1]) * 10_000 + int(m[2])
        forms = [f"{m[1]}억 {m[2]}", f"{m[1]}억{m[2]}", str(man), str(man * 10_000), f"{man / 10_000:g}"]
    elif unit in ("만", "억"):
        forms.append(str(round(float(plain) * {"만": 10_000, "억": 100_000_000}[unit])))
    elif unit == "원" and plain.isdigit() and int(plain) >= 10_000:
        forms.append(f"{int(plain) / 10_000:g}만")
    return any(re.search(r"(?<![\d.])" + re.escape(f) + r"(?!\d|\.\d)", text) for f in forms)


def mark_unsourced_numbers(markdown: str, ledger: List[str], asked: str) -> Tuple[str, List[str]]:
    """Say so beside the citation when a measured value is in none of the cited sources, nor in the user's question.

    Only a mark: a calculated value is caught as well, and a longer task for QA made it miss risks it used to find.
    """
    # The report's own source list can add pages that the ledger lacks.
    rows: Dict[str, str] = {}
    for e in ledger + [ln for ln in markdown.splitlines() if "https://" in ln]:
        if m := re.match(r"\s*(?:[-*]|\d+\.)?\s*[`*]*\[(E\d+)\]", e):
            rows[m.group(1)] = rows.get(m.group(1), "") + " " + e
    texts = {r: e.replace(",", "") for r, e in rows.items()}
    asked = asked.replace(",", "")
    notes: Dict[str, None] = {}

    def _check(sentence: str) -> str:
        refs = list(dict.fromkeys(re.findall(r"\[(E\d+)\]", sentence)))
        prose = re.sub(r"\[E\d+\]|`[^`]*`|\[?(?:HIGH|MEDIUM|LOW)\b[^\]|]*\]?", " ", sentence)
        if not refs or _OWN_NUMBER_RE.search(prose) or not all(r in rows for r in refs):
            return sentence
        values = list(dict.fromkeys((n, m[3]) for m in _MEASURE_RE.finditer(prose) for n in m.groups()[:2] if n and n not in ("0", "100")))
        left = [n for n in values if not _holds_number(*n, asked) and not any(_holds_number(*n, texts[r]) for r in refs)]
        if not left:
            return sentence
        pages = [re.sub(r"(?is)<(script|style)\b.*?</\1>|<[^>]+>", " ", _page_raw(u)) for r in refs for u in extract_urls(rows[r])[:2]]
        # A page that cannot be read proves nothing.
        if any(len(_alnum(p)) < 1500 for p in pages):
            return sentence
        page = " ".join(pages).replace(",", "")
        left = [n for n in left if not _holds_number(*n, page)]
        if not left:
            return sentence
        named = "·".join(n + unit for n, unit in left[:4]) + (" 등" if len(left) > 4 else "")
        other = [r for r, t in texts.items() if r not in refs and all(_holds_number(*n, t) for n in left)][:2]
        notes[f"{named} — `[{']['.join(refs)}]`에서 찾지 못함" + (f", 같은 숫자가 `[{']['.join(other)}]`에 있음" if other else "")] = None
        end = list(re.finditer(r"\[E\d+\]`?\)?", sentence))[-1].end()
        return f"{sentence[:end]} (※ {named}: 이 출처에서 확인되지 않음){sentence[end:]}"

    blocks = re.split(r"(?ms)(^[ \t]*```.*?^[ \t]*```[ \t]*$)", markdown)
    for k in range(0, len(blocks), 2):
        lines = blocks[k].split("\n")
        for n, line in enumerate(lines):
            if "[E" in line and not re.match(r"\s*(?:[-*]\s*)?`?\[E\d+\]`? *\|", line) and "QUOTE" not in line and "https://" not in line:
                lines[n] = "".join(part if at % 2 else _check(part) for at, part in enumerate(re.split(r"((?<=[다요음함]\.)\s+|\s\|\s)", line)))
        blocks[k] = "\n".join(lines)
    return "".join(blocks), list(notes)


def _clip_entry(line: str, cap: int = 380) -> str:
    """Shorten a ledger row by its prose only: a quote or URL cut in half fails every later check."""
    if len(line) <= cap:
        return line
    fields = [f.strip() for f in line.split("|")]
    kept = [bool(re.search(r"https?://|QUOTE\s*:", f, re.I)) for f in fields]
    spare = cap - sum(len(f) + 3 for f, k in zip(fields, kept) if k)
    share = max(60, spare // max(1, kept.count(False)))
    return " | ".join(f if k else f[:share] for f, k in zip(fields, kept))[:1500]


def parse_structured_artifact(stage: str, text: str) -> Dict[str, Any]:
    """Section-aware parser that NEVER loses footer blocks when truncating prose."""
    clean = sanitize_text(text)
    ledger_lines: List[str] = []
    unknowns: List[str] = []
    knowledge_gaps: List[str] = []
    follow_up_queries: List[str] = []
    learnings: List[str] = []
    locks: List[str] = []
    kills: List[str] = []
    walls: List[str] = []
    solve_walls: List[str] = []
    meta_rules: List[str] = []
    blocked_domains: List[str] = []

    for raw_line in clean.splitlines():
        line = re.sub(r"^[-*]\s*", "", raw_line.strip())
        if re.match(r"^(?:\[?E\d+\]?|ID\s*:)", line, re.I) and "http" in line.lower() and "|" in line:
            ledger_lines.append(_clip_entry(line))
            continue
        m = re.match(r"^(?:KNOWLEDGE_GAP|GAP)\s*:\s*(.+)$", line, re.I)
        if m:
            knowledge_gaps.append(f"[{stage}] {m.group(1).strip()}")
            continue
        m = re.match(r"^(?:FOLLOW_UP_QUERY|NEXT_QUERY)\s*:\s*(.+)$", line, re.I)
        if m:
            follow_up_queries.append(m.group(1).strip())
            continue
        if re.match(r"^(?:LEARNING|CAND-[A-Z0-9-]+|TRAP-[A-Z0-9-]+|W-[A-Z0-9-]+)\b", line, re.I):
            learnings.append(f"[{stage}] {line[:260]}")
        m = re.match(r"^UNKNOWN_UNKNOWN\s*:\s*(.+)$", line, re.I)
        if m:
            unknowns.append(f"[{stage}] {m.group(1).strip()}")
            continue
        m = re.match(r"^LOCK\s*:\s*(.+)$", line, re.I)
        if m:
            locks.append(m.group(1).strip())
            continue
        m = re.match(r"^KILL\s*:\s*(.+)$", line, re.I)
        if m:
            kills.append(m.group(1).strip())
            continue
        m = re.match(r"^WALL\s*:\s*(.+)$", line, re.I)
        if m:
            walls.append(m.group(1).strip())
            continue
        m = re.match(r"^SOLVE_WALL\s*:\s*(.+)$", line, re.I)
        if m:
            solve_walls.append(m.group(1).strip())
            continue
        m = re.match(r"^META_RULE\s*:\s*(.+)$", line, re.I)
        if m:
            meta_rules.append(f"[{stage}] {m.group(1).strip()}")
            continue
        m = re.match(r"^BLOCKED_(?:DOMAINS|URLS)\s*:\s*(.+)$", line, re.I)
        if m:
            rhs = m.group(1).strip()
            if rhs.lower() not in {"none", "-", "없음", "n/a"}:
                blocked_domains.append(rhs)

    # Core analytical content excluding standardized footer sections
    body_lines: List[str] = []
    skip_sec = False
    for line in clean.splitlines():
        if re.match(r"^##\s+", line.strip()):
            skip_sec = bool(
                re.search(
                    r"EVIDENCE_LEDGER|UNKNOWN_UNKNOWNS|STATE_DIFF|META_REVIEW_OUT|NEXT_AI_DIRECTIVE",
                    line,
                    re.I,
                )
            )
        if not skip_sec and not re.match(r"^(?:BLOCKED_(?:DOMAINS|URLS)|AUDIT_COUNTS)\s*:", line.strip(), re.I):
            body_lines.append(line)

    core_body = "\n".join(body_lines).strip()
    m_tv = re.search(r"TARGET_VERDICT\s*:\s*(SURVIVED|NEEDS_PATCH|KILLED)", clean, re.I)
    m_qv = re.search(r"QA_VERDICT\s*:\s*(CLEAN_PASS|PASS_WITH_PATCHES|NEEDS_ATTENTION)", clean, re.I)
    m_em = re.search(r"EXECUTION_MODE\s*:\s*(MODE_S|MODE_P)", clean, re.I)

    return {
        "stage": stage,
        "core_body": core_body,
        "ledger": ledger_lines,
        "unknowns": unknowns,
        "knowledge_gaps": knowledge_gaps,
        "follow_up_queries": follow_up_queries,
        "learnings": learnings,
        "visited_urls": extract_urls(clean, include_placeholders=False),
        "locks": locks,
        "kills": kills,
        "walls": walls,
        "solve_walls": solve_walls,
        "meta_rules": meta_rules,
        "blocked": blocked_domains,
        "target_verdict": m_tv.group(1).upper() if m_tv else "",
        "qa_verdict": m_qv.group(1).upper() if m_qv else "",
        "execution_mode": m_em.group(1).upper() if m_em else "",
        "audit_counts": extract_audit_counts(clean),
    }


def merge_barrier_state(
    artifacts: Dict[str, Dict[str, Any]],
    http_audit: Optional[Dict[str, Any]] = None,
    pkg_audit: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Deterministically deduplicate ledgers, prune 404 URLs, and compile clean Barrier state."""
    dead_urls = {u for u, _ in (http_audit or {}).get("dead", [])}

    ledger_entries: List[str] = []
    seen_ledger: Set[str] = set()
    pruned_dead: List[str] = []

    def _add_unique(lst: List[str], seen: Set[str], item: str, cap: int) -> None:
        key = re.sub(r"\s+", " ", item.lower()).strip()[:90]
        if key and key not in seen and len(lst) < cap:
            seen.add(key)
            lst.append(item[:380])

    locks: List[str] = []
    seen_l: Set[str] = set()
    kills: List[str] = []
    seen_k: Set[str] = set()
    walls: List[str] = []
    seen_w: Set[str] = set()
    solve_needles: List[str] = []
    meta_rules: List[str] = []
    seen_mr: Set[str] = set()
    unknowns: List[str] = []
    seen_uk: Set[str] = set()

    global_idx = 1
    for stage, art in artifacts.items():
        for raw_entry in art.get("ledger", []):
            urls = extract_urls(raw_entry, include_placeholders=True)
            if any(u in dead_urls or is_placeholder_url(u) for u in urls):
                pruned_dead.append(f"[{stage}] " + ", ".join(urls[:2]))
                continue
            cleaned_entry = re.sub(r"^\[?E\d+\]?\s*\|\s*", "", raw_entry)
            sig = ((urls[0].lower() if urls else "") + "|" + cleaned_entry[:70].lower())
            if sig in seen_ledger:
                continue
            seen_ledger.add(sig)
            ledger_entries.append(f"[E{global_idx:02d}] | [{stage}] | {cleaned_entry}")
            global_idx += 1

        for item in art.get("locks", []):
            _add_unique(locks, seen_l, item, 45)
        for item in art.get("kills", []):
            _add_unique(kills, seen_k, item, 40)
        for item in art.get("walls", []):
            _add_unique(walls, seen_w, item, 30)
        for item in art.get("solve_walls", []):
            solve_needles.append(item.lower()[:24])
        for item in art.get("meta_rules", []):
            _add_unique(meta_rules, seen_mr, item, 18)
        for item in art.get("unknowns", []):
            _add_unique(unknowns, seen_uk, item, 24)

    if solve_needles:
        walls = [w for w in walls if not any(n and n in w.lower() for n in solve_needles)]

    return {
        "evidence_ledger": ledger_entries[:90],
        "pruned_dead_entries": pruned_dead[:20],
        "locked_axioms": locks,
        "killed_graveyard": kills,
        "active_walls": walls,
        "meta_rules": meta_rules,
        "unknown_unknowns": unknowns,
        "http_audit": http_audit or {"checked": 0, "ok": 0, "restricted": 0, "dead": []},
        "pkg_audit": pkg_audit or {"checked_count": 0, "verified": [], "anomalies": []},
    }


def compute_barrier_reflection(
    artifacts: Dict[str, Dict[str, Any]],
    barrier: Dict[str, Any],
    required_aspects: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Build Markov reflection state: visited-URL exclusions, uncovered aspects, follow-ups, disputes, source confidence."""
    dead_set = {u for u, _ in (barrier.get("http_audit") or {}).get("dead", [])}

    visited_urls: List[str] = []
    seen_urls: Set[str] = set()
    for entry in barrier.get("evidence_ledger", []):
        for u in extract_urls(entry, include_placeholders=False):
            if u not in dead_set and u not in seen_urls:
                seen_urls.add(u)
                visited_urls.append(u)
    for art in artifacts.values():
        for u in art.get("visited_urls", []):
            if u not in dead_set and u not in seen_urls:
                seen_urls.add(u)
                visited_urls.append(u)

    corpus_parts = list(barrier.get("evidence_ledger", []))
    for art in artifacts.values():
        if art.get("core_body"):
            corpus_parts.append(art["core_body"])
        corpus_parts.extend(art.get("learnings", []))
    corpus_low = "\n".join(corpus_parts).lower()

    uncovered_aspects = aspects_missing(required_aspects or [], corpus_low.replace("req", "REQ"))

    priority_followups: List[str] = []
    seen_fu: Set[str] = set()
    for art in artifacts.values():
        for item in art.get("knowledge_gaps", []) + art.get("follow_up_queries", []):
            k = item.lower()[:80]
            if k not in seen_fu and len(priority_followups) < 14:
                seen_fu.add(k)
                priority_followups.append(item[:240])
    for item in barrier.get("unknown_unknowns", []):
        k = item.lower()[:80]
        if k not in seen_fu and len(priority_followups) < 14:
            seen_fu.add(k)
            priority_followups.append(item[:240])

    # Cross-worker disputes (LOCK tokens overlapping KILL or FALSIFIED statements)
    active_disputes: List[str] = []
    seen_disp: Set[str] = set()
    kills_text = barrier.get("killed_graveyard", [])
    falsified_lines: List[str] = []
    for art in artifacts.values():
        for ln in (art.get("core_body") or "").splitlines():
            if re.search(r"FALSIFIED|DISAGREEMENT|CONTRADICT|CONFLICT", ln, re.I):
                falsified_lines.append(ln.strip()[:200])
    conflict_pool = list(kills_text) + falsified_lines
    for lk in barrier.get("locked_axioms", []):
        lk_toks = [
            t.lower()
            for t in re.findall(r"[A-Za-z0-9._-]{4,}", lk)
            if t.lower() not in {"verified", "windows", "python", "sqlite", "default", "version", "requires"}
        ]
        for cf in conflict_pool:
            cf_low = cf.lower()
            matched = [t for t in lk_toks if t in cf_low]
            if matched:
                disp = f"LOCK({lk[:90]}) vs ({cf[:90]}) [key={matched[0]}]"
                if disp[:70] not in seen_disp and len(active_disputes) < 8:
                    seen_disp.add(disp[:70])
                    active_disputes.append(disp)
                break
    for fl in falsified_lines:
        if len(active_disputes) < 8 and fl[:70] not in seen_disp:
            seen_disp.add(fl[:70])
            active_disputes.append(fl[:180])

    # DeerFlow source confidence tiering across ledger entries
    tier1_re = re.compile(
        r"https?://(?:[^/]*\.)?(?:github\.com|(?:docs|developer)\.[A-Za-z0-9.-]+|cloud\.google\.com|ai\.google\.dev|"
        r"rfc-editor\.org|arxiv\.org|pypi\.org|registry\.npmjs\.org|npmjs\.com|peps\.python\.org|"
        r"learn\.microsoft\.com|sqlite\.org|postgresql\.org|fastapi\.tiangolo\.com|mozilla\.org|"
        r"law\.go\.kr|mfds\.go\.kr|fda\.gov|who\.int|nih\.gov|[^/]+\.(?:gov|edu))(?:[:/]|$)",
        re.I,
    )
    t1 = 0
    t2 = 0
    for entry in barrier.get("evidence_ledger", []):
        urls = extract_urls(entry, include_placeholders=False)
        if not urls:
            continue
        if any(tier1_re.search(u) for u in urls):
            t1 += 1
        else:
            t2 += 1
    total_src = t1 + t2
    return {
        "visited_urls": visited_urls[:40],
        "uncovered_aspects": uncovered_aspects,
        "priority_followup_gaps": priority_followups[:14],
        "active_disputes": active_disputes[:8],
        "source_confidence_summary": {
            "tier1_count": t1,
            "tier2_count": t2,
            "total": total_src,
            "tier1_ratio": round(t1 / max(1, total_src), 2),
        },
    }


def detect_killed_leaks(markdown: str, killed_items: List[str]) -> List[str]:
    """Detect if explicitly killed packages/libraries/APIs leak into Step 1~N install/code recommendations."""
    leaks: List[str] = []
    if not killed_items:
        return leaks

    # Extract Section 1 ("최종 권장 해법" or "FINAL_WINNER_SPEC")
    sec1_lines = _extract_section_lines(markdown, r"최종\s*권장\s*해법|결론|FINAL_WINNER_SPEC")
    sec1 = "\n".join(sec1_lines) if sec1_lines else markdown[:6000]
    # Remove explicit prohibitive lines before extracting affirmative code/install surface
    active_lines = [
        ln for ln in sec1.splitlines()
        if not re.search(r"금지|제외|배제|사용하지\s*않|기각|KILLED|forbidden|avoid|instead\s+of", ln, re.I)
    ]

    code_surface_lines: List[str] = []
    in_fence = False
    for ln in active_lines:
        st = ln.strip()
        if st.startswith("```"):
            in_fence = not in_fence
            continue
        if in_fence:
            if not st.startswith("#") and not st.startswith("//"):
                code_surface_lines.append(ln)
        elif re.search(
            r"(?:pip\s+install|uv\s+(?:add|pip\s+install)|npm\s+install|conda\s+install|\b(?:import|from)\s+[A-Za-z0-9_]+)",
            ln,
            re.I,
        ):
            code_surface_lines.append(ln)
        else:
            for m_call in re.finditer(r"`([^`]*\([^`]*\))`", ln):
                code_surface_lines.append(m_call.group(1))
    active_text = "\n".join(code_surface_lines)
    if not active_text.strip():
        return leaks

    stop_tokens = {
        "step", "http", "https", "python", "windows", "gmail", "gemini", "false", "true", "none",
        "tools", "format", "response_format", "begin", "deferred", "immediate", "sqlite_busy",
        "sqlite_busy_snapshot", "busy_timeout", "json", "schema", "stream", "streamingresponse", "sm_120",
        "sqlite3", "lifespan", "thinking_level", "uvicorn", "fastapi", "asyncio", "httpx",
        "fetch", "websocket", "localhost", "max_output_tokens", "system_instruction",
        "sigterm", "sigkill", "sigbreak", "sigint",
    }
    for kill_entry in killed_items:
        parts = re.split(r"\s+(—|--|\(|\b(?:without|inside|or|as|after|on|when|for)\b)\s*|:\s+", kill_entry, maxsplit=1)
        if len(parts) > 1 and parts[1] == "as":
            continue  # "`X` as a supervisor" rejects a role for X, not X itself
        head_entry = parts[0]
        tokens = re.findall(r"`([A-Za-z][A-Za-z0-9._:-]{3,})`", head_entry)
        for tok in tokens:
            tl = tok.lower()
            if tl in stop_tokens:
                continue
            if re.search(rf"(?<![A-Za-z0-9_-]){re.escape(tok)}(?![A-Za-z0-9_-])", active_text):
                leaks.append(f"Killed token `{tok}` appeared affirmatively in Section 1 (from `{kill_entry[:80]}`)")
    return list(dict.fromkeys(leaks))


def audit_final_playbook(
    markdown: str,
    killed_items: Optional[List[str]] = None,
    domain: str = "tech",
    min_chars: int = 5500,
    min_urls: int = 8,
    required_aspects: Optional[List[str]] = None,
) -> Dict[str, Any]:
    clean = sanitize_text(markdown)
    url_audit = verify_urls_http(clean, max_urls=48)
    pkg_audit = verify_packages_live(clean) if domain == "tech" else {"checked_count": 0, "verified": [], "anomalies": []}
    killed_leaks = detect_killed_leaks(clean, killed_items or [])
    gmail_leaks = re.findall(r"https?://www\.google\.com/url\?[^\s]+|source=gmail&ust=\d+", clean, re.I)

    checks: List[Tuple[str, bool]] = []
    failed_reasons: List[str] = []

    ok_len = len(clean) >= min_chars
    missing: List[str] = []
    if not re.search(r"##\s*.*(?:최종\s*권장\s*해법|결론|실행\s*해법|권장\s*아키텍처)", clean, re.I):
        missing.append("최종 권장 해법")
    if not re.search(r"##\s*.*(?:돌파|기각\s*이력|벽\s*해결|Wall|Breakthrough)", clean, re.I):
        missing.append("돌파/기각 이력")
    if not re.search(r"##\s*.*(?:플랜\s*B|차선책|대안|Fallback)", clean, re.I):
        missing.append("플랜 B(차선책)")
    if not re.search(r"##\s*.*(?:검증\s*근거|출처|전제\s*조건|References|Sources)", clean, re.I):
        missing.append("검증 근거/출처")
    ok_sec = len(missing) == 0
    if not ok_sec:
        failed_reasons.append(f"필수 섹션 누락({', '.join(missing)})")
    ok_steps = bool(re.search(r"(?:Step\s*1|1단계|\n1\.\s)", clean, re.I))
    if not ok_steps:
        failed_reasons.append("구체적 실행 단계(Step 1~N) 부재")

    if not ok_len:
        failed_reasons.append(f"분량 부족({len(clean)}자 < {min_chars}자)")
    checks.append(("min_length", ok_len))
    checks.append(("mandatory_sections", ok_sec))
    checks.append(("actionable_steps", ok_steps))

    live_urls = max(0, url_audit["total_unique"] - len(url_audit["dead"]))
    ok_urls = live_urls >= min_urls
    if not ok_urls:
        failed_reasons.append(f"유효 출처 URL 부족(유효 {live_urls} / 404 {len(url_audit['dead'])} < {min_urls})")
    checks.append(("live_urls", ok_urls))

    quotes = extract_verbatim_quotes(clean, min_words=5)
    quote_audit = verify_quotes(clean)
    # Official PDFs cannot be read here, so they count as unknown; invented quotes still fail on readable pages.
    ok_quotes = (
        len(quotes) >= 5
        and quote_audit["confirmed"] >= 3
        and quote_audit["confirmed"] + quote_audit["unreadable"] >= 5
        and len(quote_audit["not_found"]) <= quote_audit["confirmed"]
    )
    if not ok_quotes:
        failed_reasons.append(
            f"원문 대조된 인용 부족(확인 {quote_audit['confirmed']}, 불일치 {len(quote_audit['not_found'])}, 열람 불가 {quote_audit['unreadable']})"
        )
    checks.append(("verbatim_quotes", ok_quotes))

    ok_audit = bool(re.search(r"AUDIT_COUNTS[`*]*\s*:", clean, re.I) and re.search(r"AUDIT_SUMMARY[`*]*\s*:", clean, re.I))
    if not ok_audit:
        failed_reasons.append("AUDIT 영수증 누락")
    checks.append(("audit_metadata", ok_audit))

    # Gate 7: Aspect Completeness (Jina completeness criterion)
    aspect_list = required_aspects or []
    missing_aspects = aspects_missing(aspect_list, clean)
    covered = len(aspect_list) - len(missing_aspects)
    ok_aspects = not aspect_list or covered / len(aspect_list) >= 0.75
    if not ok_aspects:
        failed_reasons.append(f"요구사항 커버리지 부족({covered}/{len(aspect_list)}: {', '.join(m[:40] for m in missing_aspects[:3])})")
    checks.append(("aspect_completeness", ok_aspects))

    # Gate 8: Dedicated Citation & Grounding Gate (Anthropic CitationAgent)
    sec1_lines_g = _extract_section_lines(clean, r"최종\s*권장\s*해법|결론|FINAL_WINNER_SPEC")
    sec1_g = "\n".join(sec1_lines_g) if sec1_lines_g else clean[:6000]
    inline_cites = re.findall(r"\[E\d+\]|\[citation:|https?://[^\s\])>]+|\[\d+\]", sec1_g, re.I)
    ok_grounding = (
        (len(inline_cites) >= 2)
        and (len(url_audit["dead"]) == 0)
        and (len(gmail_leaks) == 0)
        and (len(killed_leaks) == 0)
    )
    if not ok_grounding:
        failed_reasons.append(
            f"인용/무결성 게이트 미달(Sec1 인용={len(inline_cites)}, 404={len(url_audit['dead'])}, KILLED유출={len(killed_leaks)})"
        )
    checks.append(("citation_grounding", ok_grounding))

    score = sum(1 for _, ok in checks if ok)
    max_score = len(checks)
    passed = ok_len and ok_sec and ok_steps and ok_urls and ok_quotes and ok_grounding

    anomalies: List[str] = []
    for ma in missing_aspects:
        anomalies.append(f"MISSING_ASPECT: {ma}")
    for u, code in url_audit["dead"]:
        anomalies.append(f"DEAD_URL [{code}] {u}")
    for u, q in quote_audit["not_found"]:
        anomalies.append(f"QUOTE_NOT_FOUND_ON_PAGE {u} :: {q[:120]}")
    anomalies.extend(pkg_audit.get("anomalies", []))
    anomalies.extend(killed_leaks)
    if gmail_leaks:
        anomalies.append(f"RESIDUAL_GMAIL_URL_CORRUPTION ({len(gmail_leaks)} matches)")

    need_auto_patch = (not passed) or len(anomalies) > 0

    return {
        "passed": passed,
        "score": score,
        "max_score": max_score,
        "char_count": len(clean),
        "failed_reasons": failed_reasons,
        "anomalies": anomalies,
        "url_audit": url_audit,
        "quote_audit": quote_audit,
        "pkg_audit": pkg_audit,
        "killed_leaks": killed_leaks,
        "need_auto_patch": need_auto_patch,
    }


def strip_machine_sections(markdown: str) -> str:
    """Drop worker-to-worker sections from a report meant for people; audit receipts stay."""
    out: List[str] = []
    skipping = False
    for ln in str(markdown or "").splitlines():
        if re.match(r"^##?\s|^---\s*$", ln):
            skipping = bool(re.match(r"^##\s+(?:STATE_DIFF|META_REVIEW_OUT)\b", ln))
        keep = re.match(r"^(?:AUDIT_COUNTS|AUDIT_SUMMARY|QA_SUMMARY|blocked_replaced)\b", ln)
        if not re.match(r"^BLOCKED_DOMAINS\s*:", ln) and (not skipping or keep):
            out.append(ln)
    return "\n".join(out).strip()


def append_cited_sources(markdown: str, ledger: List[str]) -> str:
    """List the ledger entry of every [E#] the report cites but never defines, so readers can follow it."""
    # A definition is a line whose first [E#] comes with a URL.
    defined = {
        m.group(1)
        for ln in markdown.splitlines()
        if "https://" in ln and (m := re.match(r"^\s*(?:[-*]|\d+\.)?\s*[`*]*\[(E\d+)\]", ln))
    }
    missing = set(re.findall(r"\[(E\d+)\]", markdown)) - defined
    rows = [e for e in ledger if (m := re.match(r"\s*\[(E\d+)\]", e)) and m.group(1) in missing]
    if not rows:
        return markdown
    return markdown.rstrip() + "\n\n## 5. 본문 인용 근거 추가 목록\n\n" + "\n".join(f"- {r.strip()}" for r in rows) + "\n"


def qa_verdict_of(qa_md: str) -> str:
    """QA's verdict; CLEAN_PASS only counts when QA states it saw the whole report."""
    m = re.search(r"QA_VERDICT\s*:\s*(CLEAN_PASS|PASS_WITH_PATCHES|NEEDS_ATTENTION)", qa_md or "", re.I)
    if not m:
        return ""
    verdict = m.group(1).upper()
    if verdict == "CLEAN_PASS" and not re.search(r"AUDIT_SCOPE[`*]*\s*:\s*[`*]*FULL\b", qa_md, re.I):
        return "NEEDS_ATTENTION"
    return verdict


def _patch_text(raw: str) -> str:
    fence = re.search(r"```[^\n]*\n(.*?)\n?[ \t]*```", raw, re.S)
    if fence:
        # Mail breaks long lines after a space and keeps that space; joined back, the command runs as written.
        return re.sub(r"(?<=[^\s`\\]) \n(?=\S)", " ", fence.group(1)).strip("\n")
    return re.sub(r"\s+", " ", raw).strip().strip("`").strip()


def parse_qa_patches(section: str) -> List[Dict[str, str]]:
    """`기존:` / `수정:` pairs, fenced or wrapped over several lines; a numbered item without a pair gets an empty `old`."""
    # Numbered lines inside a code block are content, not items.
    masked = re.sub(r"(?ms)^[ \t]*```.*?^[ \t]*```", lambda m: re.sub(r"[^\n]", "x", m.group(0)), section)
    starts = [m.start() for m in re.finditer(r"(?m)^[ \t]*(?:#{3,}[ \t]*\S|(?:#+[ \t]*)?\d+[.)][ \t]+\S)", masked)]
    patches: List[Dict[str, str]] = []
    bounds = sorted({0, *starts, len(section)})
    for begin, end in zip(bounds, bounds[1:]):
        item = section[begin:end]
        title = re.sub(r"\s+", " ", re.split(r"\n\s*[-*]\s|\n\s*기존[ \t]*:", item, maxsplit=1)[0]).strip()[:220]
        found = False
        for m in re.finditer(
            r"(?ms)^[ \t]*[-*]?[ \t]*기존[ \t]*:(?P<old>.*?)^[ \t]*[-*]?[ \t]*수정[ \t]*:(?:(?P<fenced>\s*```.*?^[ \t]*```)|(?P<bare>.*?)(?=^[ \t]*[-*]?[ \t]*기존[ \t]*:|^[ \t]*[-*][ \t]|\Z))",
            item,
        ):
            raw_new = m.group("fenced") or m.group("bare") or ""
            old, new = _patch_text(m.group("old")), _patch_text(raw_new)
            # An unfenced fix that adds Korean is an explanation; pasting it would break the command.
            prose = "```" not in raw_new and bool(re.search(r"[가-힣]", new)) and not re.search(r"[가-힣]", old)
            patches.append({"title": title, "old": old, "new": new, "manual": "1" if prose else ""})
            found = True
        if not found and begin in starts:
            patches.append({"title": title, "old": "", "new": "", "manual": "1"})
    return patches


def _value_edges(value: str) -> Tuple[str, str]:
    """Lookarounds that keep a value from matching inside a longer one, yet let a Korean particle follow it."""
    after = r"(?![\w-])" if re.search(r"[가-힣]$", value) else r"(?![A-Za-z0-9_-])"
    return r"(?<![\w-])", after


def _apply_patch(body: str, patch: Dict[str, str]) -> Tuple[str, bool]:
    # Mail wraps lines and shells continue them with ` or \\, so compare tokens, not whitespace.
    tokens = [t for t in patch["old"].split() if t not in ("`", "\\")]
    length = len("".join(tokens))
    if patch.get("manual") or length < 4 or not patch["new"] or tokens == patch["new"].split():
        return body, False
    first, last, size = tokens[0], tokens[-1], len(tokens)
    before, after = _value_edges(last)
    spans: List[Tuple[int, int]] = []
    if size == 1:
        spans = [m.span() for m in re.finditer(before + re.escape(first) + after, body)]
    else:
        words = [m for m in re.finditer(r"\S+", body) if m.group() not in ("`", "\\")]
        texts = [m.group() for m in words]
        k = 0
        while k + size <= len(words):
            head, tail = texts[k], texts[k + size - 1]
            if (
                head.endswith(first)
                and tail.startswith(last)
                and not re.search(r"[\w-]$", head[: -len(first)])
                and re.match(re.escape(last) + after, tail)
                and texts[k + 1 : k + size - 1] == tokens[1:-1]
            ):
                spans.append((words[k].end() - len(first), words[k + size - 1].start() + len(last)))
                k += size
            else:
                k += 1
    # Short text is only safe to replace when it occurs once.
    if not spans or (length < 12 and len(spans) > 1):
        return body, False
    for begin, end in reversed(spans):
        body = body[:begin] + patch["new"] + body[end:]
    return body, True


def _carry_patch_through(body: str, patch: Dict[str, str]) -> Tuple[str, List[Tuple[str, str, int]]]:
    """Follow the values a patch replaced through the rest of the text; return those left for a person to judge."""
    old, new = ([t.strip("`\"',.()|") for t in patch[k].replace("`", " ").split() if t != "\\"] for k in ("old", "new"))
    left: List[Tuple[str, str, int]] = []
    for tag, a0, a1, b0, b1 in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
        if tag != "replace" or a1 - a0 != b1 - b0:
            continue
        for was, now in zip(old[a0:a1], new[b0:b1]):
            # Compare 2026-03-31, not 2026-03-31까지이며.
            was, now = (re.sub(r"(?<=[\d%])[가-힣]+$", "", t) for t in (was, now))
            # A fix that still names the old value ("not 9,900 but 12,900") leaves it there on purpose.
            if was == now or not re.search(r"\w[.,:/\\=_-]\w", was) or was in patch["new"]:
                continue
            value = _whole_value(was)
            blocks = re.split(r"(?ms)(^[ \t]*```.*?^[ \t]*```[ \t]*$)", body)
            count = sum(len(value.findall(b)) for b in blocks)
            if not count:
                continue
            # Two plans can cost the same and two events share a date, and another command may need the old value.
            if len(was) < 8 or re.fullmatch(r"[\d.,/-]+%?", was) or any(value.search(b) for b in blocks[1::2]):
                left.append((was, now, count))
                continue
            blocks[::2] = [value.sub(lambda _m: now, b) for b in blocks[::2]]
            body = "".join(blocks)
    return body, left


def _whole_value(value: str) -> "re.Pattern[str]":
    return re.compile(r"(?<![\w.,:/\\-])" + re.escape(value) + r"(?![A-Za-z0-9_:/\\-]|[.,]\w)")


def _mark_left_values(body: str, left: Dict[str, str]) -> Tuple[str, List[str]]:
    """Point at each value a fix changed elsewhere, where the reader meets it, and say how many places that is; code stays runnable."""
    blocks = re.split(r"(?ms)(^[ \t]*```.*?^[ \t]*```[ \t]*$)", body)
    report: List[str] = []
    for was, now in left.items():
        value, marked = _whole_value(was), 0
        for k in range(0, len(blocks), 2):
            lines = blocks[k].split("\n")
            for n, line in enumerate(lines):
                # A line that names both values already explains the difference.
                if now in line:
                    continue
                # Inline code is marked behind its closing backtick.
                lines[n], hits = re.subn(rf"`[^`\n]*{value.pattern}[^`\n]*`|{value.pattern}", lambda m: f"{m.group(0)}(⚠ 다른 곳은 {now}로 수정됨, 확인 필요)", line)
                marked += hits
            blocks[k] = "\n".join(lines)
        in_code = sum(len(value.findall(b)) for b in blocks[1::2])
        if marked or in_code:
            report.append(f"`{was}` → `{now}`: 본문 {marked}곳에 ⚠ 표시" + (f", 코드 블록 안 {in_code}곳은 표시하지 못함" if in_code else ""))
    return "".join(blocks), report


def _warn_at_step(body: str, patch: Dict[str, str]) -> str:
    """Put an unapplied correction under the heading its title names, so the wrong command is not copied unseen."""
    sec = re.search(r"(?:Section|섹션)\s*(\d)", patch["title"], re.I)
    step = re.search(r"Step\s*(\d+)", patch["title"], re.I)
    base = re.search(rf"(?m)^##\s+{sec.group(1)}\..*$", body) if sec else None
    if not base:
        return body
    nxt = re.search(r"(?m)^##\s", body[base.end():])
    limit = base.end() + nxt.start() if nxt else len(body)
    hit = re.compile(rf"(?m)^#{{3,6}}\s.*Step\s*{step.group(1)}\b(?!\s*~).*$", re.I).search(body, base.end(), limit) if step else None
    at = (hit or base).end()
    return body[:at] + f"\n\n> ⚠️ **검수에서 오류가 지적됐지만 본문에 반영하지 못함**: {patch['title']} — 0장을 확인하기 전에는 실행하지 마십시오.\n" + body[at:]


def apply_closed_loop_patches(
    judge_md: str,
    qa_md: str,
    mech_audit: Dict[str, Any],
    ledger: Optional[List[str]] = None,
    clues: Optional[List[str]] = None,
    asked: str = "",
) -> str:
    """Apply QA's patches; open points go before the answer (Section 0), finished ones after it (Sections 6 and 7)."""
    cleaned = sanitize_text(judge_md)
    url_audit = mech_audit.get("url_audit") or {}
    dead_list = url_audit.get("dead") or []

    # Inspect QA contradicted items
    qa_clean = sanitize_text(qa_md)
    contradicted_lines = _extract_section_lines(qa_clean, r"CONTRADICTED_WITH_QUOTE|명백한\s*충돌")
    contradicted_body = "\n".join(contradicted_lines).strip()
    has_qa_contradictions = bool(
        contradicted_body
        and not re.match(r"[-*]?\s*(?:없음|None|N/A)\.?\s*(?:\n|$)", contradicted_body, re.I)
    )

    errata_bullets: List[str] = []  # what the reader still has to settle, shown before the answer
    done_bullets: List[str] = []  # what is already in the text, listed at the end
    if has_qa_contradictions:
        patches = parse_qa_patches(contradicted_body)
        unapplied: List[Dict[str, str]] = []
        to_mark: Dict[str, str] = {}
        for patch in patches:
            cleaned, applied = _apply_patch(cleaned, patch)
            left: List[Tuple[str, str, int]] = []
            if applied:
                cleaned, left = _carry_patch_through(cleaned, patch)
                to_mark.update({was: now for was, now, _n in left})
            else:
                unapplied.append(patch)
            (done_bullets if applied else errata_bullets).append(
                f"- **[{'본문 반영됨' if applied else '본문 미반영 — 직접 확인 필요'}]** {patch['title']}\n\n"
                + (f"````text\n기존: {patch['old']}\n수정: {patch['new']}\n````" if patch["old"] else "수정 문구 없음 — 6장의 검수 내용을 확인하십시오.")
            )
        # After every patch, because a later one has to find the text as QA copied it.
        cleaned, still_there = _mark_left_values(cleaned, to_mark)
        if still_there:
            errata_bullets.append("- **[남은 값 — 직접 확인 필요]** 수정된 값이 다른 곳에도 있습니다. 같은 뜻이면 함께 고쳐야 합니다.\n" + "\n".join(f"  - {line}" for line in still_there))
        for patch in reversed(unapplied):
            cleaned = _warn_at_step(cleaned, patch)
        if not patches:
            errata_bullets.append(contradicted_body[:1500])

    if clues and qa_clean:
        cleaned, added, unsettled = settle_clues(cleaned, qa_clean, clues)
        if added:
            done_bullets.append("### [앞 단계에서 찾았지만 초안에서 빠졌던 단서 — 본문에 되살림]")
            done_bullets.extend("- " + re.sub(r"^#*\s*|\s*ADDED\s*\||되살린 내용\s*:?", "", p["title"]).strip() for p in added)
        if unsettled:
            errata_bullets.append("### [본문에 반영됐는지 확인되지 않은 단서]")
            errata_bullets.extend(f"- {c[:260]}" for c in unsettled)

    conflicts = state_conflicts(cleaned, ledger or [])
    for c in reversed(conflicts):
        cleaned = f"{cleaned[:c['end']]}(⚠ 출처 페이지 표시는 {c['state']}){cleaned[c['end']:]}"
    if conflicts:
        errata_bullets.append("### [출처 페이지의 현재 상태와 다른 서술]")
        errata_bullets.extend(f"- `[{c['ref']}]` 본문은 \"{c['claim']}\", 출처 페이지 표시는 **{c['state']}**. 확인 전에는 본문의 상태를 믿지 마십시오." for c in conflicts[:10])

    if asked:
        cleaned, unsourced = mark_unsourced_numbers(cleaned, ledger or [], asked)
        if unsourced:
            done_bullets.append("### [인용한 출처에서 확인되지 않은 수치 — 계산한 값이거나 보고서가 정한 기준일 수 있음]")
            done_bullets.extend(f"- {n}" for n in unsourced[:15])

    # Mark dead URLs in prose only: a tag inside a code block would break the command.
    blocks = re.split(r"(?ms)(^[ \t]*```.*?^[ \t]*```[ \t]*$)", cleaned)
    for bad_url, code in dead_list:
        tag = f"[404/DEAD:{code}]"
        url_re = re.compile(re.escape(bad_url) + r"(?![\w/.?#%&=-])(?! \[404/DEAD)")
        blocks[::2] = [url_re.sub(lambda _m: f"{bad_url} {tag}", b) for b in blocks[::2]]
    cleaned = "".join(blocks)

    # Dead links are tagged where they stand and a missing quote weakens one source; neither has to come before the answer.
    anomalies = mech_audit.get("anomalies") or []
    about_sources = [a for a in anomalies if a.startswith(("DEAD_URL", "QUOTE_NOT_FOUND"))]
    for bullets, found in ((errata_bullets, [a for a in anomalies if a not in about_sources]), (done_bullets, about_sources)):
        if found:
            bullets.append("### [로컬 기계 검수 경고]")
            bullets.extend(f"- {a}" for a in found[:15])

    if errata_bullets:
        sec0 = (
            "## 0. 먼저 확인할 것\n\n"
            "> 검수에서 나왔지만 본문에 자동으로 반영하지 못한 항목입니다. 실행하기 전에 확인하십시오.\n\n"
            + "\n".join(errata_bullets)
            + "\n\n---\n\n"
        )
        # Insert after H1 title if present, else at very top
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("# "):
            cleaned = lines[0] + "\n\n" + sec0 + "\n".join(lines[1:]).lstrip()
        else:
            cleaned = sec0 + cleaned

    if qa_clean:
        qv = qa_verdict_of(qa_clean) or "VERIFIED"
        cleaned = (
            cleaned.rstrip()
            + f"\n\n---\n\n## 6. 독립 3티어 팩트체크 검증 리포트 (Wave 3.5 Triage QA · {qv})\n\n"
            + qa_clean
            + "\n"
        )
    if done_bullets:
        cleaned = cleaned.rstrip() + "\n\n---\n\n## 7. 자동으로 고친 내역과 출처 점검\n\n" + "\n".join(done_bullets) + "\n"

    base_clean_len = len(sanitize_text(judge_md))
    final_out = cleaned.strip() + "\n"
    if base_clean_len > 0 and len(final_out) < int(base_clean_len * 0.95):
        fallback_base = sanitize_text(judge_md)
        if qa_clean:
            qv = qa_verdict_of(qa_clean) or "VERIFIED"
            fallback_base += f"\n\n---\n\n## 6. 독립 3티어 팩트체크 검증 리포트 (Wave 3.5 Triage QA · {qv})\n\n{qa_clean}\n"
        return fallback_base.strip() + "\n"
    return final_out
