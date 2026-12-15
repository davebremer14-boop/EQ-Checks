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

### Optional: PDFs saved to Google Drive (narrow permission)
Uses the `drive.file` permission: Google shows "See, edit, create and delete only the specific Drive files you use with this app". The script can only touch files it created itself (it can't see or delete anything else in your Drive), and its code never deletes - a re-synced PDF is updated in place. Drive has no create-only permission, so this is the narrowest option.
1. Apps Script editor > Project Settings > tick "Show appsscript.json manifest file in editor". Replace its contents with `apps-script/appsscript.json`.
2. Replace `Code.gs` with the contents of `apps-script/Code-with-Drive.gs.txt` (set the same `TOKEN`).
3. Left sidebar > Services (+) > Drive API > v3 > Add.
4. Redeploy (Deploy > Manage deployments > edit > New version) and approve the permissions.
5. In `config.js` set `UPLOAD_PDF_TO_DRIVE: true`.
A folder "EQ Checks PDFs" is created in My Drive on the first sync. This variant has not been run against Google here, so test one record first.

## 3. Changing the check items
Items are in `forms-data.js` (generated from the Excel check sheets). Edit the text/frequency there, or regenerate from the workbook. Bump `CACHE` in `sw.js` (e.g. `eq-checks-v3`) after any change so phones pick up the update.

## Notes
- Data lives on each phone until it syncs. Deleting a record in the app does not delete rows already in the sheet.
- Anyone with the Apps Script URL and TOKEN can post rows. Keep the repo private or keep the token out of public repos if that matters (GitHub Pages on a private repo needs a paid plan).
- Photos are compressed and kept on the phone and in the PDF; only the photo count goes to the sheet.
