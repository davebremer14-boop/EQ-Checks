/**
 * @OnlyCurrentDoc
 * EQ Checks - Google Sheet receiver
 * Paste into the Apps Script editor of the Google Sheet "EQ checks"
 * (Extensions > Apps Script), set TOKEN, then Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone). Copy the /exec URL into config.js.
 *
 * Tabs created automatically:
 *   Submissions - one row per check sheet / complaint submission
 *   Items       - one row per checklist item answer
 *   Complaints  - one row per complaint
 * Re-syncing a record replaces its rows (no duplicates).
 */
const TOKEN = 'change-me';          // must match TOKEN in config.js

const TAB_SUB = 'Submissions', TAB_ITEMS = 'Items', TAB_COMP = 'Complaints';
const H_SUB = ['Record ID','Form','Date','Time','Inspector','Work area','Weather','Works active','Overall','Items answered','Items total','Fails','Reviewed by','Photos','Signed','Last synced'];
const H_ITEMS = ['Record ID','Form','Date','Inspector','Item ID','Section','Check item','Frequency','Result','Comment','Photos'];
const H_COMP = ['Record ID','Complaint no.','Received','Received by','Complainant','Contact','Location','Nature','Notified to PTA PM','Hours to notify','12 h check','Investigation / findings','Mitigation / action','Date closed','Status','Photos','Last synced'];

function doGet() { return out_({ ok: true, service: 'EQ checks endpoint' }); }

function doPost(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    if (p.token !== TOKEN) return out_({ ok: false, error: 'bad token' });
    const lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      const r = p.record;
      if (r.formId === 'CP') upsertComplaint_(r); else upsertCheck_(r);
    } finally { lock.releaseLock(); }
    return out_({ ok: true });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#1F3864').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}

function removeRows_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) if (ids[i][0] === id) sh.deleteRow(i + 2);
}

function upsertCheck_(r) {
  const now = new Date();
  const D = r.data || {};
  const o = r.overall || {};
  const photos = Object.keys(r.answers || {}).reduce((n, k) => n + (r.answers[k].photoCount || 0), 0);
  const sub = sheet_(TAB_SUB, H_SUB);
  removeRows_(sub, r.id);
  sub.appendRow([r.id, r.formName, D.date, D.time, D.inspector, D.area, D.weather, D.works, o.label, o.ans, o.total, o.fails, r.reviewedBy || '', photos, r.hasSignature ? 'Yes' : 'No', now]);
  const it = sheet_(TAB_ITEMS, H_ITEMS);
  removeRows_(it, r.id);
  const rows = (r.itemDefs || []).map(def => {
    const a = (r.answers || {})[def.id] || {};
    return [r.id, r.formName, D.date, D.inspector, def.id, def.section, def.text, def.freq, a.r || '', a.c || '', a.photoCount || 0];
  });
  if (rows.length) it.getRange(it.getLastRow() + 1, 1, rows.length, H_ITEMS.length).setValues(rows);
}

function upsertComplaint_(r) {
  const F = r.fields || {};
  const sh = sheet_(TAB_COMP, H_COMP);
  removeRows_(sh, r.id);
  sh.appendRow([r.id, F.complaintNo, F.received, F.receivedBy, F.complainant, F.contact, F.location, F.nature, F.notified, r.hours == null ? '' : r.hours, r.flag, F.findings, F.mitigation, F.closed, F.status, r.photoCount || 0, new Date()]);
}

