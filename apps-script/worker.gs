/**
 * Account B web app: hands finished Gemini drafts to scripts/deep_research.py.
 * Deploy as a web app that runs as account B. Every request must carry UR_BRIDGE_SECRET.
 */

const WORKER_CONFIG = {
  MASTER_EMAIL: 'account_a_master@gmail.com', // account A, which sends the questions
  MIN_POLL_BODY_CHARS: 200,
  PROCESSED_LABEL: 'UR/WorkerDone',
};

const RES_SUBJECT_RE = /^\[UR(?:-(?:S\d+|L6-S\d+))?\]\[RES\]\[([A-Z0-9-]+)\]\[([A-Z0-9_-]+)\]\s*(.*)$/i;
const SECRET_KEY = 'UR_BRIDGE_SECRET'; // script property

// ============================================================================
// Web app endpoint
// ============================================================================

function doPost(e) {
  let payload;
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    payload = JSON.parse(raw);
  } catch (err) {
    return jsonOut_({ ok: false, error: 'INVALID_JSON' });
  }

  const expectedSecret = PropertiesService.getScriptProperties().getProperty(SECRET_KEY) || '';
  if (!expectedSecret || String(payload.secret || '') !== expectedSecret) {
    return jsonOut_({ ok: false, error: 'UNAUTHORIZED' });
  }

  const action = String(payload.action || 'health');
  if (action === 'health') {
    return jsonOut_({
      ok: true,
      account: 'B',
      drafts: (GmailApp.getDrafts() || []).length,
    });
  }

  if (action === 'poll') {
    return jsonOut_(pollDraftsForWebApp_(String(payload.jobId || ''), payload.stages || null));
  }

  return jsonOut_({ ok: false, error: 'UNKNOWN_ACTION:' + action });
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function pollDraftsForWebApp_(targetJobId, stagesFilter) {
  const wantedJob = targetJobId.trim().toUpperCase();
  const stageSet = Array.isArray(stagesFilter) && stagesFilter.length
    ? new Set(stagesFilter.map(function (s) { return String(s).trim().toUpperCase(); }))
    : null;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, error: 'LOCK_BUSY', results: [] };
  }

  const results = [];
  try {
    rescueSpamFromMaster_();
    const drafts = GmailApp.getDrafts() || [];
    for (let i = 0; i < drafts.length; i++) {
      const draft = drafts[i];
      const msg = draft.getMessage();
      const subject = (msg.getSubject() || '').trim();
      const match = subject.match(RES_SUBJECT_RE);
      if (!match) continue;

      const jobId = match[1].toUpperCase();
      const stage = match[2].toUpperCase();
      if (wantedJob && jobId !== wantedJob) continue;
      if (stageSet && !stageSet.has(stage)) continue;

      const body = extractCleanDraftBody_(msg);
      if (body.length < WORKER_CONFIG.MIN_POLL_BODY_CHARS) continue;
      if (body.indexOf('REPLY_SUBJECT:') === 0 && body.length < 1200) continue;

      results.push({
        jobId: jobId,
        stage: stage,
        subject: subject,
        body: body,
        chars: body.length,
      });

      draft.deleteDraft();
      archiveRequestThread_(jobId, stage);
    }
    return { ok: true, results: results };
  } catch (err) {
    return { ok: false, error: String(err), results: results };
  } finally {
    lock.releaseLock();
  }
}

function rescueSpamFromMaster_() {
  try {
    const spamThreads = GmailApp.search('in:spam from:' + WORKER_CONFIG.MASTER_EMAIL, 0, 5);
    if (!spamThreads || spamThreads.length === 0) return;
    for (let i = 0; i < spamThreads.length; i++) {
      spamThreads[i].moveToInbox();
      spamThreads[i].markUnread();
    }
    Logger.log('Rescued ' + spamThreads.length + ' Master thread(s) from Spam to Inbox.');
  } catch (e) {
    Logger.log('Non-fatal spam rescue check error: ' + e);
  }
}

function extractCleanDraftBody_(msg) {
  let text = '';
  try {
    text = msg.getPlainBody() || '';
  } catch (e) {
    text = msg.getBody() || '';
  }
  return sanitizeGmailText_(text);
}

function sanitizeGmailText_(text) {
  if (!text) return '';
  let out = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  out = out.replace(/[\u200B-\u200D\uFEFF]/g, '');

  // Strip Gmail auto-quoted reply tail so parent prompt constraints do not leak back
  out = out.replace(
    /\n+(?:On\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),[\s\S]{5,240}?wrote:|20\d\d년\s*\d{1,2}월\s*\d{1,2}일[\s\S]{5,240}?작성:)\s*\n+(?=>)[\s\S]*$/i,
    ''
  );

  // Unwrap google.com/url redirects and strip trailing Gmail tracking suffixes
  out = out.replace(
    // Stop at the tracking tail: Gmail links code such as app.post("/x"), and the text after the link must survive
    /https?:\/\/(?:www\.)?google\.com\/url\?(?:[^\s<>]+?(?:&amp;|&)source=gmail(?:&amp;|&)ust=\d+(?:(?:&amp;|&)(?:sa=[A-Z]|usg=[A-Za-z0-9_-]+))*|[^\s<>]+)/gi,
    function (fullUrl, at, src) {
      const qMatch = fullUrl.match(/[?&](?:q|url)=([^&]+)/i);
      if (!qMatch) return fullUrl;
      let decoded = qMatch[1];
      for (let k = 0; k < 2; k++) {
        try {
          const next = decodeURIComponent(decoded);
          if (next === decoded) break;
          decoded = next;
        } catch (e) {
          Logger.log('Non-fatal URL decode fallback: ' + e);
          break;
        }
      }
      return stripGmailUrlSuffixW_(stripSyntheticHttp_(decoded)) + closingBacktickW_(src, at, fullUrl, decoded);
    }
  );

  // Strip leaked Gmail tracking fragments directly attached to URLs (incl. chained/double-encoded tails)
  const gmailTailRe = /(https?:\/\/[^\s<>"'`\])]+?)((?:%60|%29|\)|%25[0-9A-F]{2})[^\s]*?)?(?:%(?:25)*26|&amp;|&)source(?:%(?:25)*3D|=)gmail(?:%(?:25)*26|&amp;|&)ust(?:%(?:25)*3D|=)\d+(?:(?:%(?:25)*26|&amp;|&)(?:sa|usg)(?:%(?:25)*3D|=)[A-Za-z0-9_-]+)*/gi;
  for (let pass = 0; pass < 3; pass++) {
    const prev = out;
    out = out.replace(gmailTailRe, function (hit, baseUrl, junk, at, src) {
      const ch = junk ? junk.charAt(0) : '';
      return stripGmailUrlSuffixW_(baseUrl) + (')]"\','.indexOf(ch) !== -1 ? ch : closingBacktickW_(src, at, hit, junk));
    });
    if (out === prev) break;
  }

  out = out.replace(
    /\bhttp:\/\/(\*\.[^\s/)\]]+|\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2})/gi,
    '$1'
  );
  out = out.replace(/\n{4,}/g, '\n\n\n');
  return out.trim();
}

// Gmail pulls the closing backtick of `https://...` into the link; put it back when the opening one is there.
function closingBacktickW_(src, at, matched, tail) {
  const end = at + matched.length;
  return src.charAt(at - 1) === '`' && /`|%60/i.test(tail || '') && src.charAt(end) !== '`' ? '`' : '';
}

function stripGmailUrlSuffixW_(url) {
  return String(url || '').replace(/(?:%60|%29)+$/i, '').replace(/[`'".,;:]+$/, '');
}

function stripSyntheticHttp_(url) {
  if (!/^http:\/\//i.test(url)) return url;
  const rest = url.slice(7);
  if (/^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?:[:/]|$)/i.test(rest)) return url;
  if (/^[^/\s]+:\d+(?:\/|$)/.test(rest)) return url;
  if (
    /^\*\./.test(rest) ||
    /^\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2}$/.test(rest) ||
    /^[a-z0-9._-]+\.[a-z]{2,}\/?$/i.test(rest)
  ) {
    return rest.replace(/\/$/, '');
  }
  return url;
}

function archiveRequestThread_(jobId, stage) {
  try {
    const query =
      'in:inbox from:' +
      WORKER_CONFIG.MASTER_EMAIL +
      ' "' + jobId + '" "' + stage + '"';
    const threads = GmailApp.search(query, 0, 8);
    if (!threads || threads.length === 0) return;

    const label = getOrCreateLabel_(WORKER_CONFIG.PROCESSED_LABEL);
    for (let i = 0; i < threads.length; i++) {
      threads[i].markRead();
      if (label) threads[i].addLabel(label);
      threads[i].moveToArchive();
    }
  } catch (e) {
    Logger.log('Non-fatal archive error for ' + jobId + ':' + stage + ' -> ' + e);
  }
}

function getOrCreateLabel_(name) {
  if (!name) return null;
  let label = GmailApp.getUserLabelByName(name);
  if (!label) label = GmailApp.createLabel(name);
  return label;
}

function runSelfCheck() {
  const hasSecret = Boolean(PropertiesService.getScriptProperties().getProperty(SECRET_KEY));
  Logger.log('Account A address: ' + WORKER_CONFIG.MASTER_EMAIL);
  Logger.log('UR_BRIDGE_SECRET set: ' + hasSecret);
  Logger.log('Drafts readable: ' + GmailApp.getDrafts().length);
  if (!hasSecret || WORKER_CONFIG.MASTER_EMAIL.indexOf('account_a_master') === 0) {
    throw new Error('MASTER_EMAIL과 스크립트 속성 UR_BRIDGE_SECRET을 먼저 설정하세요.');
  }
}
