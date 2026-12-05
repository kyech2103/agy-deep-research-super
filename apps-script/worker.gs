/**
 * Ultimate Gemini Solver v5 (Pure-Google) — Worker Relay (Account B)
 * ------------------------------------------------------------------
 * Runs on Account B (Worker) with Safe Adaptive Polling (15-min idle -> 1-min active):
 *   1. Watches Account B's Gmail Drafts for `[UR][RES][<JOB_ID>][<STAGE>] ...`
 *   2. Supports Canary-Retry redelivery via content-hash idempotency (blocks identical dupes, allows improved retries)
 *   3. Sanitizes Gmail-wrapped links (google.com/url?q=http://...)
 *   4. Protects against 200KB consumer body limit & 100/day send quota (PropertiesService — zero extra OAuth scope)
 *   5. Auto-archives stale (>2h) [UR][REQ] threads so worker never gets stuck in 1-min ACTIVE polling
 *   6. Stays ACTIVE for ACTIVE_WINDOW_MIN after the latest [UR][REQ] (even once archived) or while a [UR][RES] draft is pending
 */

const WORKER_CONFIG = {
  MASTER_EMAIL: 'account_a_master@gmail.com',

  // Adaptive Trigger Cadence (minutes): 15-min idle = 96 polls/day
  IDLE_INTERVAL_MIN: 15,
  ACTIVE_INTERVAL_MIN: 1,

  // Safety limits (consumer Gmail: 100 emails/day, 200KB body)
  MIN_DRAFT_BODY_CHARS: 100,
  MAX_SAFE_BODY_CHARS: 145000,
  MAX_DAILY_SENDS: 92,
  MAX_SENT_HISTORY: 150,
  STALE_REQ_HOURS: 2,
  // Stay ACTIVE while Master sent a [UR][REQ] within this window, even if this worker already archived it
  ACTIVE_WINDOW_MIN: 60,
  PROCESSED_LABEL: 'UR/WorkerDone',
  DEBUG_LOG: true,
};

const RES_SUBJECT_RE = /^\[UR\]\[RES\]\[([A-Z0-9-]+)\]\[([A-Z0-9_-]+)\]\s*(.*)$/i;
const WORKER_KEYS = {
  SENT_HISTORY: 'UR_WORKER_SENT_KEYS',
  TRIGGER_MODE: 'UR_WORKER_TRIGGER_MODE', // 'IDLE' | 'ACTIVE'
};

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

      // Content-aware dedupe key: blocks exact duplicate drafts while allowing Canary-Retry improved drafts!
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

      GmailApp.sendEmail(WORKER_CONFIG.MASTER_EMAIL, subject, safeBody);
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
      'in:inbox from:' + WORKER_CONFIG.MASTER_EMAIL + ' subject:"[UR][REQ]"',
      0,
      10
    );
    if (!threads || threads.length === 0) return false;

    const now = Date.now();
    const staleMs = WORKER_CONFIG.STALE_REQ_HOURS * 3600 * 1000;
    const label = getOrCreateLabel_(WORKER_CONFIG.PROCESSED_LABEL);
    let activeFound = false;

    for (let i = 0; i < threads.length; i++) {
      const th = threads[i];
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

// The send loop above archives each answered [UR][REQ] before the active check runs,
// so an inbox-only check always came back empty and the worker never left the 15-min IDLE cadence.
function hasRecentMasterReq_() {
  try {
    const since = Math.floor((Date.now() - WORKER_CONFIG.ACTIVE_WINDOW_MIN * 60000) / 1000);
    const threads = GmailApp.search(
      'from:' + WORKER_CONFIG.MASTER_EMAIL + ' subject:"[UR][REQ]" after:' + since,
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
      if (RES_SUBJECT_RE.test(subject)) return true;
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

  out = out.replace(
    /https?:\/\/(?:www\.)?google\.com\/url\?[^\s)>\]]+/gi,
    function (fullUrl) {
      const qMatch = fullUrl.match(/[?&](?:q|url)=([^&]+)/i);
      if (!qMatch) return fullUrl;
      let decoded = qMatch[1];
      try {
        decoded = decodeURIComponent(decoded);
      } catch (e) {
        logW_('Non-fatal URL decode fallback: ' + e);
      }
      return stripSyntheticHttp_(decoded);
    }
  );

  out = out.replace(
    /\bhttp:\/\/(\*\.[^\s/)\]]+|\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2})/gi,
    '$1'
  );
  out = out.replace(/\n{4,}/g, '\n\n\n');
  return out.trim();
}

function stripSyntheticHttp_(url) {
  if (!/^http:\/\//i.test(url)) return url;
  const rest = url.slice(7);
  if (/^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?:[:/]|$)/i.test(rest)) return url;
  if (/^[^/\s]+:\d+(?:\/|$)/.test(rest)) return url;
  if (
    /^\*\./.test(rest) ||
    /^\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2}$/.test(rest) ||
    /^[a-z0-9.-]+\.[a-z]{2,}\/?$/i.test(rest)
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
      ' subject:"[UR][REQ][' + jobId + '][' + stage + ']"';
    const threads = GmailApp.search(query, 0, 5);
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
  if (WORKER_CONFIG.DEBUG_LOG) Logger.log('[UR-Worker-v5] ' + msg);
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
    '[UR-Worker-v5] Adaptive trigger installed (IDLE=' +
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
  const triggers = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === 'pollWorkerDrafts';
  }).length;
  const mode = PropertiesService.getScriptProperties().getProperty(WORKER_KEYS.TRIGGER_MODE) || 'NONE';

  Logger.log('=== Ultimate Gemini Solver v5 (Pure-Google) — Worker Self-Check ===');
  Logger.log('Active Account (Worker B): ' + (me || '(hidden)'));
  Logger.log('Master Email (Account A): ' + WORKER_CONFIG.MASTER_EMAIL + (configured ? ' [OK]' : ' [NOT CONFIGURED!]'));
  Logger.log('Current Drafts readable: ' + drafts + ' [OK]');
  Logger.log('Daily Sends Today: ' + sentToday + '/' + WORKER_CONFIG.MAX_DAILY_SENDS + ' [OK]');
  Logger.log('Triggers: ' + triggers + ' (mode=' + mode + ', idle=' + WORKER_CONFIG.IDLE_INTERVAL_MIN + 'm)' + (triggers === 1 ? ' [OK]' : ' [Run setupTrigger()]'));
  if (!configured) {
    throw new Error('WORKER_CONFIG.MASTER_EMAIL을 실제 Account A 주소로 수정하세요.');
  }
}
