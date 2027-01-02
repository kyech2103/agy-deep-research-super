// Offline checks for apps-script/worker.gs: node tests/test_worker.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const long = "답".repeat(300);
const draft = (subject, body) => ({ deleted: false, getMessage: () => ({ getSubject: () => subject, getPlainBody: () => body }), deleteDraft() { this.deleted = true; } });
const drafts = [draft("[UR][RES][URL6-1][ASK] 답변", long), draft("[UR][RES][URL6-2][ASK] 답변", long), draft("내 초안", long), draft("[UR][RES][URL6-1][ASK] 답변", "짧음")];
const ctx = vm.createContext({
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => "s3cret" }) },
  ContentService: { MimeType: { JSON: "json" }, createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  Logger: { log() {} },
  Utilities: { formatDate: () => "20270102" },
  GmailApp: { getDrafts: () => drafts, search: () => [], getUserLabelByName: () => ({}) },
});
vm.runInContext(fs.readFileSync(new URL("../apps-script/worker.gs", import.meta.url), "utf8"), ctx);
const post = (o) => ctx.doPost({ postData: { contents: JSON.stringify(o) } });

assert.equal(post({ action: "poll", jobId: "URL6-1" }).error, "UNAUTHORIZED");
assert.equal(post({ secret: "s3cret", action: "health" }).ok, true);
const res = post({ secret: "s3cret", action: "poll", jobId: "URL6-1" });
assert.deepEqual(res.results.map((r) => [r.jobId, r.stage, r.body]), [["URL6-1", "ASK", long]]);
assert.deepEqual(drafts.map((d) => d.deleted), [true, false, false, false]); // only the asked-for answer is taken
assert.equal(ctx.sanitizeGmailText_("see https://www.google.com/url?q=https://a.dev/x&source=gmail&ust=1766000000000000&usg=AOv ok"), "see https://a.dev/x ok");

// An answer for the cloud track goes to account A by mail, whole in a file: the mail body gets its lines broken.
const row = `[E1] | ${"근거 ".repeat(60)}| https://a.dev/x`;
const mails = [];
drafts.length = 0;
drafts.push(draft("[UR][RES][UR-9][W1_LOOK_EDGE] 답변", `${long}\n${row}`));
ctx.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
ctx.PropertiesService = { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) };
ctx.ScriptApp = { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() {} }) }) }) };
ctx.Utilities = { formatDate: () => "20270102", newBlob: (text, type, name) => ({ text, name }), computeDigest: () => [1, 2], DigestAlgorithm: {}, Charset: {} };
ctx.GmailApp.sendEmail = (to, subject, body, opts) => mails.push({ subject, body, file: opts.attachments[0] });
vm.runInContext("WORKER_CONFIG.MASTER_EMAIL = 'master.real@gmail.com'", ctx);
ctx.pollWorkerDrafts();
assert.equal(mails.length, 1);
assert.equal(mails[0].file.name, "answer.txt");
assert.ok(mails[0].file.text.includes(row) && mails[0].file.text === mails[0].body);
console.log("worker tests passed");
