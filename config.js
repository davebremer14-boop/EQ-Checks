// ---- EQ Checks app configuration ----
// Fill these in after deploying apps-script/Code.gs (see README.md).
window.EQ_CONFIG = {
  PROJECT: 'MC0507 D&C Jetty Platform and Gangway Upgrades, Elizabeth Quay',
  SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbz_Yx0zzZROKAeSM82eEvDMXqH-IShI5r7fAhzDu7v7Vai-ndzWcRMoAlXaSTWGM4Jw/exec',        // Apps Script web app URL (ends in /exec). Leave blank to run offline-only.
  TOKEN: 'LIVE ACTION',    // Must match TOKEN in Code.gs
  UPLOAD_PDF_TO_DRIVE: true,  // true = also send each PDF to the Sheet's script (Code-with-Drive.gs.txt variant)

  // PDFs to a separate Google account's Drive (apps-script/pdf-drive/PdfToDrive.gs, deployed from that account).
  // When set, PDFs go here instead of via the Sheet's script. Leave blank to turn off.
  PDF_SCRIPT_URL: '',         // web app URL of PdfToDrive.gs (ends in /exec)
  PDF_TOKEN: ''               // Must match PDF_TOKEN in PdfToDrive.gs
};
