/**
 * Ultimate Gemini Solver v7 — Worker Relay & HTTPS Draft Bridge (Account B)
 * -------------------------------------------------------------------------
 * Supports:
 *   1. HTTPS Web App `doPost(e)` for local v7 zero-wait polling (`poll`, `cleanup_job`, `health` -> version 7.0)
 *   2. Cloud fallback adaptive trigger `pollWorkerDrafts()` (skips `URL6-` local jobs)
 *   3. Hardened Gmail redirect, auto-quoted reply tail & tracking suffix sanitization
 *   4. Content-aware FNV-1a dedupe hash (GmailApp-only -> zero extra OAuth re-consent)
 */

const WORKER_CONFIG = {
  MASTER_EMAIL: 'account_a_master@gmail.com',

  // Adaptive Trigger Cadence (minutes): 15-min idle = 96 polls/day
  IDLE_INTERVAL_MIN: 15,
  ACTIVE_INTERVAL_MIN: 1,

  // Safety limits (consumer Gmail: 100 emails/day, 200KB body)
  MIN_DRAFT_BODY_CHARS: 100,
  MIN_POLL_BODY_CHARS: 200,
  MAX_SAFE_BODY_CHARS: 145000,
  MAX_DAILY_SENDS: 92,
  MAX_SENT_HISTORY: 150,
  STALE_REQ_HOURS: 2,
  ACTIVE_WINDOW_MIN: 60,
  PROCESSED_LABEL: 'UR/WorkerDone',
  DEBUG_LOG: true,
};

const RES_SUBJECT_RE = /^\[UR(?:-(?:S\d+|L6-S\d+))?\]\[RES\]\[([A-Z0-9-]+)\]\[([A-Z0-9_-]+)\]\s*(.*)$/i;
const WORKER_KEYS = {
  SENT_HISTORY: 'UR_WORKER_SENT_KEYS',
  TRIGGER_MODE: 'UR_WORKER_TRIGGER_MODE',
  BRIDGE_SECRET: 'UR_BRIDGE_SECRET',
};

// ============================================================================
// HTTPS Web App Endpoint (Local v7 Zero-Wait Bridge)
// ============================================================================

function doPost(e) {
  let payload;
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    payload = JSON.parse(raw);
  } catch (err) {
    return jsonOut_({ ok: false, error: 'INVALID_JSON' });
  }

  const expectedSecret = PropertiesService.getScriptProperties().getProperty(WORKER_KEYS.BRIDGE_SECRET) || '';
  if (!expectedSecret || String(payload.secret || '') !== expectedSecret) {
    return jsonOut_({ ok: false, error: 'UNAUTHORIZED' });
  }

  const action = String(payload.action || 'health');
  if (action === 'health') {
    return jsonOut_({
      ok: true,
      version: '7.0',
      account: 'B',
      drafts: (GmailApp.getDrafts() || []).length,
      dailySends: getDailySendCountW_(),
    });
  }

  if (action === 'poll') {
    return jsonOut_(pollDraftsForWebApp_(String(payload.jobId || ''), payload.stages || null));
  }

  if (action === 'cleanup_job') {
    return jsonOut_(cleanupJobMailbox_(String(payload.jobId || '')));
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

function cleanupJobMailbox_(targetJobId) {
  const jobId = targetJobId.trim().toUpperCase();
  if (!jobId) return { ok: false, error: 'MISSING_JOB_ID' };
  let draftsDeleted = 0;
  let threadsArchived = 0;

  try {
    const drafts = GmailApp.getDrafts() || [];
    for (let i = 0; i < drafts.length; i++) {
      const subj = (drafts[i].getMessage().getSubject() || '').trim();
      const m = subj.match(RES_SUBJECT_RE);
      if (m && m[1].toUpperCase() === jobId) {
        drafts[i].deleteDraft();
        draftsDeleted++;
      }
    }

    const query = 'in:inbox from:' + WORKER_CONFIG.MASTER_EMAIL + ' "' + jobId + '"';
    const threads = GmailApp.search(query, 0, 30);
    const label = getOrCreateLabel_(WORKER_CONFIG.PROCESSED_LABEL);
    for (let i = 0; i < threads.length; i++) {
      threads[i].markRead();
      if (label) threads[i].addLabel(label);
      threads[i].moveToArchive();
      threadsArchived++;
    }
    return { ok: true, draftsDeleted: draftsDeleted, threadsArchived: threadsArchived };
  } catch (err) {
    return { ok: false, error: String(err), draftsDeleted: draftsDeleted, threadsArchived: threadsArchived };
  }
}

// ============================================================================
// Cloud Fallback Trigger Polling (Skips Local `URL6-` Jobs)
// ============================================================================

function pollWorkerDrafts() {
  if (!isConfiguredEmail_(WORKER_CONFIG.MASTER_EMAIL)) {
    logW_('ERROR: Set WORKER_CONFIG.MASTER_EMAIL before running.');
    return;
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    logW_('Skip tick: another worker instance holds the lock.');
    return;
  }

  try {
    rescueSpamFromMaster_();

    let sentToday = getDailySendCountW_();
    const drafts = GmailApp.getDrafts() || [];
    const sentKeys = loadSentKeys_();
    const sentSet = new Set(sentKeys);
    let sentModified = false;

    for (let i = 0; i < drafts.length; i++) {
      const draft = drafts[i];
      const msg = draft.getMessage();
      const subject = (msg.getSubject() || '').trim();
      const match = subject.match(RES_SUBJECT_RE);
      if (!match) continue;

      const jobId = match[1].toUpperCase();
      if (jobId.indexOf('URL6-') === 0) continue; // Local v7/v6 engine collects via Web App

      const stage = match[2].toUpperCase();
      const rawBody = extractCleanDraftBody_(msg);

      if (rawBody.length < WORKER_CONFIG.MIN_DRAFT_BODY_CHARS) {
        logW_('Draft too short (' + rawBody.length + ' chars) for ' + jobId + ':' + stage + ' — waiting.');
        continue;
      }

      if (rawBody.indexOf('REPLY_SUBJECT:') === 0 && rawBody.length < 1200) {
        logW_('Draft appears to be a request echo for ' + jobId + ':' + stage + ' — skipping.');
        continue;
      }

      const dedupeKey = jobId + ':' + stage + ':' + shortHashW_(rawBody.slice(0, 600) + '|' + rawBody.length);
      if (sentSet.has(dedupeKey)) {
        logW_('Exact duplicate draft detected for ' + dedupeKey + ' — deleting leftover draft.');
        draft.deleteDraft();
        continue;
      }

      if (sentToday >= WORKER_CONFIG.MAX_DAILY_SENDS) {
        logW_('CRITICAL: Daily send safety cap reached (' + sentToday + '/' + WORKER_CONFIG.MAX_DAILY_SENDS + '). Pausing ' + dedupeKey);
        continue;
      }

      const safeBody =
        rawBody.length > WORKER_CONFIG.MAX_SAFE_BODY_CHARS
          ? rawBody.slice(0, WORKER_CONFIG.MAX_SAFE_BODY_CHARS) +
            '\n\n[TRUNCATED_BY_WORKER_200KB_GUARD: original=' + rawBody.length + ' chars]'
          : rawBody;

      // Gmail breaks the lines of a sent plain body at about 78 characters, which splits tables and ledger rows; a file stays whole.
      GmailApp.sendEmail(WORKER_CONFIG.MASTER_EMAIL, subject, safeBody, { attachments: [Utilities.newBlob(safeBody, 'text/plain', 'answer.txt')] });
      sentToday = incrementDailySendCountW_();
      logW_('Forwarded ' + jobId + ':' + stage + ' (' + safeBody.length + ' chars) to ' + WORKER_CONFIG.MASTER_EMAIL);

      sentKeys.push(dedupeKey);
      sentSet.add(dedupeKey);
      sentModified = true;

      draft.deleteDraft();
      archiveRequestThread_(jobId, stage);
    }

    if (sentModified) {
      saveSentKeys_(sentKeys);
    }

    const inboxActive = checkActiveRequestsAndCleanStale_();
    const recentReq = hasRecentMasterReq_();
    const pendingDraft = hasPendingResDraft_();
    const hasActiveReq = inboxActive || recentReq || pendingDraft;
    if (hasActiveReq) {
      logW_('Active check: inbox=' + inboxActive + ', recentReq=' + recentReq + ', pendingDraft=' + pendingDraft);
    }
    syncAdaptiveWorkerTrigger_(hasActiveReq);
  } finally {
    lock.releaseLock();
  }
}

function shortHashW_(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h.toString(36);
}

function checkActiveRequestsAndCleanStale_() {
  try {
    const threads = GmailApp.search(
      'in:inbox from:' + WORKER_CONFIG.MASTER_EMAIL + ' ("[UR][REQ]" OR "[UR-S")',
      0,
      15
    );
    if (!threads || threads.length === 0) return false;

    const now = Date.now();
    const staleMs = WORKER_CONFIG.STALE_REQ_HOURS * 3600 * 1000;
    const label = getOrCreateLabel_(WORKER_CONFIG.PROCESSED_LABEL);
    let activeFound = false;

    for (let i = 0; i < threads.length; i++) {
      const th = threads[i];
      const subj = th.getFirstMessageSubject() || '';
      if (subj.indexOf('URL6-') !== -1 || subj.indexOf('[UR-L6-') !== -1) continue;
      const lastDate = th.getLastMessageDate().getTime();
      const ageMs = now - lastDate;
      if (ageMs > staleMs) {
        th.markRead();
        if (label) th.addLabel(label);
        th.moveToArchive();
        logW_('Auto-archived stale [UR][REQ] thread (' + Math.round(ageMs / 60000) + 'm old).');
      } else {
        activeFound = true;
      }
    }
    return activeFound;
  } catch (e) {
    logW_('Non-fatal active check error: ' + e);
    return false;
  }
}

function hasRecentMasterReq_() {
  try {
    const since = Math.floor((Date.now() - WORKER_CONFIG.ACTIVE_WINDOW_MIN * 60000) / 1000);
    const threads = GmailApp.search(
      'from:' + WORKER_CONFIG.MASTER_EMAIL + ' ("[UR][REQ]" OR "[UR-S") -subject:"URL6-" after:' + since,
      0,
      1
    );
    return !!(threads && threads.length);
  } catch (e) {
    logW_('Non-fatal recent request check error: ' + e);
    return false;
  }
}

function hasPendingResDraft_() {
  try {
    const drafts = GmailApp.getDrafts() || [];
    for (let i = 0; i < drafts.length; i++) {
      const subject = (drafts[i].getMessage().getSubject() || '').trim();
      const m = subject.match(RES_SUBJECT_RE);
      if (m && m[1].toUpperCase().indexOf('URL6-') !== 0) return true;
    }
    return false;
  } catch (e) {
    logW_('Non-fatal pending draft check error: ' + e);
    return false;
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
    logW_('Rescued ' + spamThreads.length + ' Master thread(s) from Spam to Inbox.');
  } catch (e) {
    logW_('Non-fatal spam rescue check error: ' + e);
  }
}

function syncAdaptiveWorkerTrigger_(isActive) {
  const desiredMode = isActive ? 'ACTIVE' : 'IDLE';
  const props = PropertiesService.getScriptProperties();
  const currentMode = props.getProperty(WORKER_KEYS.TRIGGER_MODE) || '';
  if (currentMode === desiredMode) return;

  try {
    const mins = isActive ? WORKER_CONFIG.ACTIVE_INTERVAL_MIN : WORKER_CONFIG.IDLE_INTERVAL_MIN;
    removeTriggers();
    ScriptApp.newTrigger('pollWorkerDrafts').timeBased().everyMinutes(mins).create();
    props.setProperty(WORKER_KEYS.TRIGGER_MODE, desiredMode);
    logW_('Adaptive trigger switched to ' + desiredMode + ' (' + mins + '-min interval).');
  } catch (e) {
    logW_('Non-fatal adaptive trigger switch error: ' + e);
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
          logW_('Non-fatal URL decode fallback: ' + e);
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
    logW_('Non-fatal archive error for ' + jobId + ':' + stage + ' -> ' + e);
  }
}

function getOrCreateLabel_(name) {
  if (!name) return null;
  let label = GmailApp.getUserLabelByName(name);
  if (!label) label = GmailApp.createLabel(name);
  return label;
}

function loadSentKeys_() {
  const raw = PropertiesService.getScriptProperties().getProperty(WORKER_KEYS.SENT_HISTORY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveSentKeys_(keys) {
  const trimmed =
    keys.length > WORKER_CONFIG.MAX_SENT_HISTORY
      ? keys.slice(keys.length - WORKER_CONFIG.MAX_SENT_HISTORY)
      : keys;
  PropertiesService.getScriptProperties().setProperty(WORKER_KEYS.SENT_HISTORY, JSON.stringify(trimmed));
}

function isConfiguredEmail_(email) {
  return (
    typeof email === 'string' &&
    email.indexOf('@') > 0 &&
    email.indexOf('account_a_master') === -1 &&
    email.indexOf('example.com') === -1
  );
}

function logW_(msg) {
  if (WORKER_CONFIG.DEBUG_LOG) Logger.log('[UR-Worker-v7] ' + msg);
}

function getDailySendCountW_() {
  const key = 'UR_W_SENDS_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd');
  return Number(PropertiesService.getScriptProperties().getProperty(key) || '0');
}

function incrementDailySendCountW_() {
  const props = PropertiesService.getScriptProperties();
  const key = 'UR_W_SENDS_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd');
  const next = Number(props.getProperty(key) || '0') + 1;
  props.setProperty(key, String(next));
  return next;
}

function setupTrigger() {
  if (!isConfiguredEmail_(WORKER_CONFIG.MASTER_EMAIL)) {
    throw new Error('먼저 WORKER_CONFIG.MASTER_EMAIL에 Account A 주소를 입력하세요.');
  }
  removeTriggers();
  ScriptApp.newTrigger('pollWorkerDrafts')
    .timeBased()
    .everyMinutes(WORKER_CONFIG.IDLE_INTERVAL_MIN)
    .create();
  PropertiesService.getScriptProperties().setProperty(WORKER_KEYS.TRIGGER_MODE, 'IDLE');
  Logger.log(
    '[UR-Worker-v7] Adaptive trigger installed (IDLE=' +
      WORKER_CONFIG.IDLE_INTERVAL_MIN + 'm, ACTIVE=' + WORKER_CONFIG.ACTIVE_INTERVAL_MIN + 'm).'
  );
}

function removeTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'pollWorkerDrafts') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}

function runSelfCheck() {
  const me = Session.getActiveUser().getEmail();
  const configured = isConfiguredEmail_(WORKER_CONFIG.MASTER_EMAIL);
  const drafts = GmailApp.getDrafts().length;
  const sentToday = getDailySendCountW_();
  const hasSecret = Boolean(PropertiesService.getScriptProperties().getProperty(WORKER_KEYS.BRIDGE_SECRET));
  const triggers = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === 'pollWorkerDrafts';
  }).length;
  const mode = PropertiesService.getScriptProperties().getProperty(WORKER_KEYS.TRIGGER_MODE) || 'NONE';

  Logger.log('=== Ultimate Gemini Solver v7 — Worker Self-Check ===');
  Logger.log('Active Account (Worker B): ' + (me || '(hidden)'));
  Logger.log('Master Email (Account A): ' + WORKER_CONFIG.MASTER_EMAIL + (configured ? ' [OK]' : ' [NOT CONFIGURED!]'));
  Logger.log('Bridge Secret Configured: ' + hasSecret);
  Logger.log('Current Drafts readable: ' + drafts + ' [OK]');
  Logger.log('Daily Sends Today: ' + sentToday + '/' + WORKER_CONFIG.MAX_DAILY_SENDS + ' [OK]');
  Logger.log('Triggers: ' + triggers + ' (mode=' + mode + ', idle=' + WORKER_CONFIG.IDLE_INTERVAL_MIN + 'm)' + (triggers === 1 ? ' [OK]' : ' [Run setupTrigger()]'));
  if (!configured) {
    throw new Error('WORKER_CONFIG.MASTER_EMAIL을 실제 Account A 주소로 수정하세요.');
  }
}
