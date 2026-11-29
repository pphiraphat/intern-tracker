/**
 * InternTracker — Apps Script bound to the "Intern Tracker" Google Sheet.
 *
 * What it does now: whenever the Sheet is edited by hand, tells the InternTracker website to bring
 * Google Calendar in line (POST /api/calendar/sync). Edits made through the website already update
 * the calendar themselves; this covers edits made directly in the Sheet.
 * Later (Gmail sync) more functions are added to this same script.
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

/** Run once: checks the settings, installs the "on change" trigger, and does a test sync. */
function setup() {
  var cfg = readConfig_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'onSheetChange') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('onSheetChange').forSpreadsheet(SpreadsheetApp.getActive()).onChange().create();
  Logger.log('Trigger installed. Test sync against ' + cfg.url + ' …');
  var result = callSync_(cfg);
  Logger.log(result.ok ? '✓ ' + result.text : '✗ HTTP ' + result.code + ': ' + result.text);
}

/** Manual check from the editor (Run → testSync). */
function testSync() {
  var result = callSync_(readConfig_());
  Logger.log(result.ok ? '✓ ' + result.text : '✗ HTTP ' + result.code + ': ' + result.text);
}

/** Installed trigger: runs on every edit / row insert / row delete in the spreadsheet. */
function onSheetChange(e) {
  // the app's own hidden tabs (_details, _calendar, …) are not the user's data
  var sheet = e && e.source ? e.source.getActiveSheet() : null;
  if (sheet && sheet.getName().charAt(0) === '_') return;

  // debounce: typing in several cells quickly → one sync after the last edit
  var cache = CacheService.getScriptCache();
  var stamp = String(Date.now()) + Math.random();
  cache.put('lastChange', stamp, 60);
  Utilities.sleep(QUIET_MS);
  if (cache.get('lastChange') !== stamp) return; // a newer edit will do the sync

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    var result = callSync_(readConfig_());
    if (!result.ok) console.error('InternTracker calendar sync failed: HTTP ' + result.code + ' ' + result.text);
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
  var res = UrlFetchApp.fetch(cfg.url + '/api/calendar/sync', {
    method: 'post',
    headers: { 'x-sync-secret': cfg.secret },
    muteHttpExceptions: true,
    followRedirects: false,
  });
  var code = res.getResponseCode();
  return { ok: code === 200, code: code, text: res.getContentText().slice(0, 300) };
}
