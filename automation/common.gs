// Shared by the three form triggers: paste this file next to the trigger file.
//
// Project Settings > Script properties:
//   SETU_BASE_URL         e.g. https://your-app.onrender.com
//   FORMS_WEBHOOK_SECRET  the same value the server has
//
// Every response row gets a "SETU status" cell: "sent", or why it failed.

var STATUS_HEADER = "SETU status";
var MAX_ATTEMPTS = 5;

// First value of the first question title that has an answer
function answer(answers, titles) {
  for (var i = 0; i < titles.length; i++) {
    var value = answers[titles[i]];
    if (value && value[0]) return String(value[0]).trim();
  }
  return "";
}

function statusColumn(sheet) {
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  var found = headers.indexOf(STATUS_HEADER);
  if (found >= 0) return found + 1;
  sheet.getRange(1, headers.length + 1).setValue(STATUS_HEADER);
  return headers.length + 1;
}

// Sends one response row. buildData turns { question: [answer] } into JSON.
function sendRow(sheet, row, path, buildData) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var column = statusColumn(sheet);
    var status = sheet.getRange(row, column).getDisplayValue();
    var attempts = Number((status.match(/attempt (\d+)/) || [0, 0])[1]);
    if (status === "sent" || attempts >= MAX_ATTEMPTS) return;

    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
    var values = sheet.getRange(row, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
    var answers = {};
    var fingerprint = [];
    headers.forEach(function (header, i) {
      if (header === STATUS_HEADER) return;
      answers[header.trim()] = [values[i]];
      fingerprint.push(values[i]);
    });

    var data = buildData(answers);
    // Same response, same ID: the server saves a retried send only once
    data.submission_id = Utilities.base64EncodeWebSafe(Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      sheet.getParent().getId() + JSON.stringify(fingerprint),
      Utilities.Charset.UTF_8
    ));

    sheet.getRange(row, column).setValue(post(path, data, attempts + 1));
  } finally {
    lock.releaseLock();
  }
}

function post(path, data, attempt) {
  var settings = PropertiesService.getScriptProperties();
  var base = settings.getProperty("SETU_BASE_URL");
  var secret = settings.getProperty("FORMS_WEBHOOK_SECRET");
  var failed = "failed (attempt " + attempt + "): ";
  if (!base || !secret) return failed + "script properties are not set";

  try {
    var response = UrlFetchApp.fetch(base.replace(/\/+$/, "") + path, {
      method: "post",
      contentType: "application/json",
      headers: { "X-Forms-Secret": secret },
      payload: JSON.stringify(data),
      muteHttpExceptions: true,
    });
    var code = response.getResponseCode();
    // Too many at once is not this row's fault, so it does not use up an attempt
    if (code === 429) return "failed (attempt " + (attempt - 1) + "): busy, will retry";
    if (code !== 200) return failed + "server answered " + code;
    var error = JSON.parse(response.getContentText()).error;
    return error ? failed + String(error).slice(0, 200) : "sent";
  } catch (error) {
    return failed + String(error).slice(0, 200);
  }
}

// Run by a time trigger: resends every row that is not "sent" yet
function retryRows(sheet, path, buildData) {
  for (var row = 2; row <= sheet.getLastRow(); row++) {
    sendRow(sheet, row, path, buildData);
  }
}

// The tab the form writes to
function responseSheet() {
  var sheets = SpreadsheetApp.getActive().getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (sheets[i].getFormUrl()) return sheets[i];
  }
  return sheets[0];
}
