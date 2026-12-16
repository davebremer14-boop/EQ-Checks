/**
 * EQ Checks - PDF receiver for a SEPARATE Google account's Drive.
 *
 * Deploy this from the Google account whose Drive should hold the PDFs
 * (it does not need the "EQ checks" Google Sheet):
 *   1. Signed in as that account, go to https://script.google.com > New project.
 *      Name it e.g. "EQ Checks PDFs".
 *   2. Project Settings > tick "Show appsscript.json manifest file in editor".
 *      Replace appsscript.json with apps-script/pdf-drive/appsscript.json.
 *   3. Replace Code.gs with this file. Set PDF_TOKEN to your own secret word.
 *   4. Services (+) > Drive API > v3 > Add (already listed if you pasted appsscript.json).
 *   5. Run the function "setup" once from the editor and approve the permissions.
 *      This creates the folder and checks everything works.
 *   6. Deploy > New deployment > Web app > Execute as: Me > Who has access: Anyone > Deploy.
 *   7. Copy the /exec URL into config.js as PDF_SCRIPT_URL, and PDF_TOKEN to match.
 *
 * Permission used: drive.file only - the script can only see/change files it created
 * itself. It can't read or delete anything else in the Drive, and it never deletes:
 * a re-sent PDF (same file name) is updated in place.
 *
 * Folder layout (created on first use, in My Drive):
 *   EQ Checks PDFs / <form name> / MC0507_<form>_<date>_<who>.pdf
 */
const PDF_TOKEN = 'change-me';              // must match PDF_TOKEN in config.js
const PDF_FOLDER_NAME = 'EQ Checks PDFs';   // top folder in My Drive
const SUBFOLDER_PER_FORM = true;            // false = all PDFs straight into the top folder

function doGet() { return out_({ ok: true, service: 'EQ checks PDF endpoint' }); }

function doPost(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    if (p.token !== PDF_TOKEN) return out_({ ok: false, error: 'bad token' });
    if (!p.pdf || !p.name) return out_({ ok: false, error: 'missing pdf or name' });
    const lock = LockService.getScriptLock();
    lock.waitLock(25000);
    let id;
    try {
      const parent = SUBFOLDER_PER_FORM && p.form ? subFolderId_(p.form) : rootFolderId_();
      id = savePdf_(p.pdf, safeName_(p.name), parent);
    } finally { lock.releaseLock(); }
    return out_({ ok: true, id: id });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

/** Run once from the editor to authorise and create the folder. */
function setup() {
  const id = rootFolderId_();
  Logger.log('PDF folder ready: https://drive.google.com/drive/folders/' + id);
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function safeName_(n) { return String(n).replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 150); }

function q_(s) { return String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }

const FOLDER_MIME = 'application/vnd.google-apps.folder';

/** Returns the id of a folder we created earlier, or null if it was trashed/removed. */
function liveFolder_(id) {
  if (!id) return null;
  try {
    const f = Drive.Files.get(id, { fields: 'id,trashed' });
    return f && !f.trashed ? f.id : null;
  } catch (e) { return null; }
}

function rootFolderId_() {
  const props = PropertiesService.getScriptProperties();
  let id = liveFolder_(props.getProperty('PDF_FOLDER_ID'));
  if (id) return id;
  id = Drive.Files.create({ name: PDF_FOLDER_NAME, mimeType: FOLDER_MIME }).id;
  props.setProperty('PDF_FOLDER_ID', id);
  return id;
}

function subFolderId_(formName) {
  const name = String(formName).replace(/[\/\\]+/g, '-').slice(0, 100);
  const props = PropertiesService.getScriptProperties();
  const key = 'SUB_' + name;
  let id = liveFolder_(props.getProperty(key));
  if (id) return id;
  const root = rootFolderId_();
  const found = Drive.Files.list({
    q: "name = '" + q_(name) + "' and '" + root + "' in parents and mimeType = '" + FOLDER_MIME + "' and trashed = false",
    fields: 'files(id)', pageSize: 1
  }).files || [];
  id = found.length ? found[0].id : Drive.Files.create({ name: name, mimeType: FOLDER_MIME, parents: [root] }).id;
  props.setProperty(key, id);
  return id;
}

function savePdf_(b64, name, folderId) {
  const blob = Utilities.newBlob(Utilities.base64Decode(b64), 'application/pdf', name);
  const found = Drive.Files.list({
    q: "name = '" + q_(name) + "' and '" + folderId + "' in parents and trashed = false",
    fields: 'files(id)', pageSize: 1
  }).files || [];
  if (found.length) return Drive.Files.update({ name: name }, found[0].id, blob).id;
  return Drive.Files.create({ name: name, parents: [folderId], mimeType: 'application/pdf' }, blob).id;
}
