# Connect Salah Coach registrations to Google Sheets

## 1. Create the sheet
1. Create a blank Google Sheet in the Google account that should receive registrations.
2. Name it **Salah Coach — Inscriptions**.
3. Open **Extensions → Apps Script**.

## 2. Add the receiver script
1. Replace the default editor contents with the code in [Code.gs](./Code.gs).
2. Save the project.

## 3. Deploy it
1. Click **Deploy → New deployment**.
2. Select **Web app** as the deployment type.
3. Set **Execute as: Me**.
4. Set **Who has access: Anyone** (the public website needs to submit without a Google sign-in).
5. Click **Deploy**, authorize the script, and copy the Web app URL ending in `/exec`.

The first successful registration automatically creates a tab named **Inscriptions** with column headings and one row per submission.

## 4. Finish connecting the website
Send the Web app URL ending in `/exec` to the developer so it can be inserted into `GOOGLE_SHEETS_WEB_APP_URL` in `website/assets/script.js`.

Until that URL is configured, the form retains its copy-message fallback and does not send data to Sheets.

## Data saved
Submission time, session, name, phone, email, participation mode, objective, editing add-on selection, training price, add-on price, total, duration, and source page URL.

## Important
Anyone with the web app URL can submit to this form endpoint. Keep the URL private from unnecessary sharing. Do not put sensitive personal data in the form.
