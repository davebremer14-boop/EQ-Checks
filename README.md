# EQ Checks - MC0507 Elizabeth Quay Jetty

Offline-capable mobile web app (PWA) for the EQ jetty construction check sheets.
Built from the Rev C Obligations Register check sheets (`EQ_Jetty_Field_Check_Sheets.xlsx`).

- Check sheets: Water & Silt Curtain, Site Inspection, Marine Fauna, Complaints
- Works offline; records are stored on the phone and sync to the Google Sheet "EQ checks" when back online
- Export a PDF of every check (Download or Share), including comments, photos and signature
- Install to the home screen (iPhone: Share > Add to Home Screen; Android: menu > Install app)

## 1. Publish on GitHub Pages
1. Create a repo (e.g. `EQ-checks-app`) and upload everything in this folder (keep the folder structure).
2. Repo Settings > Pages > Deploy from branch `main` / root.
3. Open `https://<your-user>.github.io/EQ-checks-app/` on the phone and add it to the home screen.

## 2. Connect the Google Sheet "EQ checks"
1. Open the sheet > Extensions > Apps Script. Paste `apps-script/Code.gs` over the default code.
2. Change `TOKEN` to your own secret word.
3. Deploy > New deployment > type **Web app** > Execute as **Me** > Who has access **Anyone** > Deploy. Authorise when asked.
4. Copy the Web app URL (ends `/exec`) into `config.js` as `SCRIPT_URL`, and set the same `TOKEN`. Commit.
5. The tabs `Submissions`, `Items` and `Complaints` are created on first sync. Re-syncing a record replaces its rows.

If you edit `Code.gs` later: Deploy > Manage deployments > edit > New version.

### Permissions
The default `Code.gs` is limited to the one spreadsheet (`@OnlyCurrentDoc`), so Google only asks to "see, edit, create and delete only the spreadsheet this script is bound to". It cannot touch your other Drive files.

### PDFs saved to the Sheet owner's Google Drive (one script - current setup)
The Sheet's own script also saves each PDF into the Drive of the account that deployed it. Use this when the Sheet's script is deployed from the account whose Drive should hold the PDFs (current setup: the dedicated EQ checks Google account).
1. Apps Script editor > Project Settings > tick "Show appsscript.json manifest file in editor". Replace its contents with `apps-script/appsscript.json`.
2. Replace `Code.gs` with the contents of `apps-script/Code-with-Drive.gs.txt` (`TOKEN` must match `config.js`).
3. Choose `authorize` in the function dropdown > **Run** > approve. This creates the folder "EQ Checks PDFs" in My Drive.
4. Redeploy: Deploy > Manage deployments > pencil > Version **New version** > Deploy. The link stays the same.
5. In `config.js` set `UPLOAD_PDF_TO_DRIVE: true` and leave `PDF_SCRIPT_URL` blank.

Uses the built-in DriveApp, so no Services add-on is needed. Google asks for access to the whole Drive of that account, so use a dedicated account. Re-syncing a record replaces its PDF; the old copy goes to the Drive bin (recoverable for 30 days).

### Alternative: PDFs saved to a separate Google account's Drive (two scripts)
Use this only when the PDFs should go to a different Google account from the one that deploys the Sheet's script. It is a small, PDF-only script that you deploy **from the account whose Drive should hold the PDFs**; the Sheet sync keeps working as before.
1. Sign in to Google as the PDF account and open https://script.google.com > **New project**. Name it `EQ Checks PDFs`.
2. Project Settings (gear) > tick "Show appsscript.json manifest file in editor". Back in Editor, replace `appsscript.json` with `apps-script/pdf-drive/appsscript.json`.
3. Replace `Code.gs` with `apps-script/pdf-drive/PdfToDrive.gs`. Change `PDF_TOKEN` to your own secret word (can differ from the Sheet `TOKEN`).
4. Check Services in the left sidebar lists **Drive API**; if not: Services (+) > Drive API > v3 > Add.
5. Choose the function `setup` in the toolbar > **Run** > approve the permissions. The log shows the link to the new folder `EQ Checks PDFs`.
6. Deploy > New deployment > **Web app** > Execute as **Me** > Who has access **Anyone** > Deploy. Copy the URL (ends `/exec`).
7. In `config.js` set `PDF_SCRIPT_URL` to that URL and `PDF_TOKEN` to the same word. Leave `UPLOAD_PDF_TO_DRIVE: false`. Commit.

PDFs are filed as `EQ Checks PDFs / <check sheet name> / MC0507_<form>_<date>_<who>.pdf` (set `SUBFOLDER_PER_FORM = false` for one flat folder). Editing and re-saving a record re-uploads its PDF and replaces the old one with the same name. Permission is `drive.file` only: the script can only see files it created, and never deletes.

The app tracks the Sheet sync and the PDF upload separately, so if one fails it retries just that part. Records already on a phone that were never uploaded to this Drive are uploaded on its next sync. If you edit `PdfToDrive.gs` later: Deploy > Manage deployments > edit > New version.

## 3. Changing the check items
Items are in `forms-data.js` (generated from the Excel check sheets). Edit the text/frequency there, or regenerate from the workbook. Bump `CACHE` in `sw.js` (e.g. `eq-checks-v4`) after any change so phones pick up the update.

## Notes
- Data lives on each phone until it syncs. Deleting a record in the app does not delete rows already in the sheet.
- Anyone with the Apps Script URL and TOKEN can post rows. Keep the repo private or keep the token out of public repos if that matters (GitHub Pages on a private repo needs a paid plan).
- Photos are compressed and kept on the phone and in the PDF; only the photo count goes to the sheet.
