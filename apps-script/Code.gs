/**
 * InternTracker — Apps Script bound to the "Intern Tracker" Google Sheet.
 *
 * 1. onSheetChange — whenever the Sheet is edited by hand, tells the InternTracker website to bring
 *    Google Calendar in line (POST /api/calendar/sync). Edits made through the website already update
 *    the calendar themselves; this covers edits made directly in the Sheet.
 * 2. checkGmail — every hour, sends new emails to the website (POST /api/gmail/ingest), which matches
 *    them to applications, asks Gemini what they mean and updates statuses. Gmail is only READ
 *    (appsscript.json limits the script to gmail.readonly): nothing is sent, moved, labelled or deleted.
 *
 * Setup (docs/setup/06-apps-script.md):
 *   Project Settings → Script Properties:
 *     SYNC_URL    = https://<your-app>.vercel.app      (no trailing slash)
 *     SYNC_SECRET = same value as SYNC_SECRET in Vercel
 *   Then run setup() once from the editor and allow the permissions.
 *
 * No secrets live in this file — they are read from Script Properties.
 */

/** Wait this long after an edit; if another edit comes in meanwhile, only the last one syncs. */
var QUIET_MS = 3000;

/** First Gmail check looks back this far; later checks start where the last one ended. */
var FIRST_LOOKBACK_DAYS = 3;
/** Messages per request to the website (its limit is 25). */
var BATCH = 20;
/** Threads per Gmail search page (Gmail's maximum), and a safety cap on pages per run. */
var PAGE = 100;
var MAX_PAGES = 20;

/** Run once (again after updating this file): checks settings, installs both triggers, test-syncs. */
function setup() {
  var cfg = readConfig_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var fn = t.getHandlerFunction();
    if (fn === 'onSheetChange' || fn === 'checkGmail') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('onSheetChange').forSpreadsheet(SpreadsheetApp.getActive()).onChange().create();
  ScriptApp.newTrigger('checkGmail').timeBased().everyHours(1).create();
  Logger.log('Triggers installed (on change + hourly Gmail). Test sync against ' + cfg.url + ' …');
  var result = callSync_(cfg);
  Logger.log(result.ok ? '✓ calendar: ' + result.text : '✗ calendar HTTP ' + result.code + ': ' + result.text);
}

/** Manual check from the editor (Run → testSync). */
function testSync() {
  var result = callSync_(readConfig_());
  Logger.log(result.ok ? '✓ ' + result.text : '✗ HTTP ' + result.code + ': ' + result.text);
}

/**
 * Installed trigger: runs on every edit / row insert / row delete in the spreadsheet.
 * (An onChange event does not say which tab changed; edits to the app's hidden tabs just cause a
 * harmless extra check — the website only rewrites events that actually differ.)
 */
function onSheetChange() {
  // debounce: typing in several cells quickly → one sync after the last edit
  var cache = CacheService.getScriptCache();
  var stamp = String(Date.now()) + Math.random();
  cache.put('lastChange', stamp, 60);
  Utilities.sleep(QUIET_MS);
  if (cache.get('lastChange') !== stamp) return; // a newer edit will do the sync

  // Its own lock (the document lock), so a long hourly Gmail check (script lock) never blocks this.
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) return;
  try {
    var result = callSync_(readConfig_());
    if (!result.ok) console.error('InternTracker calendar sync failed: HTTP ' + result.code + ' ' + result.text);
  } finally {
    lock.releaseLock();
  }
}

/** Hourly trigger (also fine to run by hand): sends emails received since the last check. */
function checkGmail() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    var cfg = readConfig_();
    var props = PropertiesService.getScriptProperties();
    var startedAt = Math.floor(Date.now() / 1000);
    var last = Number(props.getProperty('LAST_GMAIL_CHECK') || 0);
    // 5-minute overlap so nothing slips between runs; the website ignores messages it has already seen
    var since = last ? last - 300 : startedAt - FIRST_LOOKBACK_DAYS * 86400;
    // Social/Promotions are included: LinkedIn and job-board status emails often land there.
    // Emails that match no application are dropped by the website without reaching Gemini.
    var query = 'after:' + since + ' -from:me -in:sent -in:chats -in:spam -in:trash';

    var threads = [];
    var tooMany = false;
    for (var page = 0; page < MAX_PAGES; page++) {
      var batch = GmailApp.search(query, page * PAGE, PAGE);
      threads = threads.concat(batch);
      if (batch.length < PAGE) break;
      if (page === MAX_PAGES - 1) {
        // more than we can read in one run: keep LAST_GMAIL_CHECK so nothing is skipped; the website
        // ignores what it has already processed, so the next runs work through the rest
        console.warn('InternTracker: more than ' + PAGE * MAX_PAGES + ' threads since the last check');
        tooMany = true;
      }
    }

    var messages = [];
    threads.forEach(function (thread) {
      thread.getMessages().forEach(function (m) {
        if (m.getDate().getTime() / 1000 < since) return;
        messages.push({
          id: m.getId(),
          threadId: thread.getId(),
          from: m.getFrom(),
          subject: m.getSubject() || '',
          date: m.getDate().toISOString(),
          body: (m.getPlainBody() || '').slice(0, 5000),
        });
      });
    });

    var totals = { received: 0, matched: 0, updated: 0, review: 0, skipped: 0 };
    for (var i = 0; i < messages.length; i += BATCH) {
      var res = postJson_(cfg, '/api/gmail/ingest', { messages: messages.slice(i, i + BATCH) });
      if (!res.ok) {
        // keep LAST_GMAIL_CHECK as it was, so the next run tries these emails again
        console.error('InternTracker Gmail check failed: HTTP ' + res.code + ' ' + res.text);
        return;
      }
      var r = JSON.parse(res.text);
      Object.keys(totals).forEach(function (k) { totals[k] += r[k] || 0; });
    }
    if (!tooMany) props.setProperty('LAST_GMAIL_CHECK', String(startedAt));
    Logger.log('Gmail: ' + messages.length + ' new email(s) → ' + JSON.stringify(totals));
    // catch any Sheet edit whose calendar sync could not run while this check was busy
    var sync = callSync_(cfg);
    if (!sync.ok) console.error('InternTracker calendar sync failed: HTTP ' + sync.code + ' ' + sync.text);
  } finally {
    lock.releaseLock();
  }
}

function readConfig_() {
  var props = PropertiesService.getScriptProperties();
  var url = (props.getProperty('SYNC_URL') || '').trim().replace(/\/+$/, '');
  var secret = (props.getProperty('SYNC_SECRET') || '').trim();
  if (!/^https:\/\//.test(url)) throw new Error('Set SYNC_URL (https://…vercel.app) in Project Settings → Script Properties');
  if (secret.length < 24) throw new Error('Set SYNC_SECRET (24+ characters, same as in Vercel) in Script Properties');
  return { url: url, secret: secret };
}

function callSync_(cfg) {
  return postJson_(cfg, '/api/calendar/sync', {});
}

function postJson_(cfg, path, payload) {
  var res = UrlFetchApp.fetch(cfg.url + path, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    headers: { 'x-sync-secret': cfg.secret },
    muteHttpExceptions: true,
    followRedirects: false,
  });
  var code = res.getResponseCode();
  return { ok: code === 200, code: code, text: res.getContentText().slice(0, 500) };
}
