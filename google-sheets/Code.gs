/**
 * Salah Coach registration form -> Google Sheets
 * Deploy this bound Apps Script as a Web App:
 * Execute as: Me
 * Who has access: Anyone
 */
const SHEET_NAME = "Inscriptions";

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const required = ["fullName", "phone", "participationMode", "objective"];
    required.forEach(function (key) {
      if (!String(data[key] || "").trim()) throw new Error("Missing required field: " + key);
    });

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) throw new Error("No spreadsheet is bound to this Apps Script project.");
    let sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) sheet = ss.insertSheet(SHEET_NAME);

    const headers = [
      "Received at", "Session", "Full name", "Phone", "Email",
      "Participation mode", "Main objective", "Editing add-on",
      "Training price (Dhs)", "Add-on price (Dhs)", "Total (Dhs)",
      "Duration", "Source URL"
    ];
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(headers);
      sheet.setFrozenRows(1);
    }

    function safe(value) {
      const text = String(value == null ? "" : value).trim();
      return /^[=+@\\-]/.test(text) ? "'" + text : text;
    }

    sheet.appendRow([
      new Date(),
      safe(data.session),
      safe(data.fullName),
      safe(data.phone),
      safe(data.email),
      safe(data.participationMode),
      safe(data.objective),
      safe(data.editingAddon),
      Number(data.trainingPrice) || 0,
      Number(data.addonPrice) || 0,
      Number(data.totalPrice) || 0,
      safe(data.duration),
      safe(data.source)
    ]);
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return ContentService.createTextOutput("Salah Coach registration endpoint is active.");
}