// Volunteer sign-up form -> POST /volunteer_webhook
// Project Settings > Script properties:
//   SETU_BASE_URL
//   FORMS_WEBHOOK_SECRET

var STATUS_HEADER = "SETU status";
var MAX_ATTEMPTS = 5;

function buildVolunteer(answers) {
  return {
    volunteer_name: answer(answers, ["Full Name"]),
    email: answer(answers, ["Email Address", "Email"]),
    phone: answer(answers, ["Phone Number"]),
    skills: answer(answers, ["Your Skills (e.g., Medical, Driving, Rescue)"]),
    location: answer(answers, ["Your City/Area"]),
    ngo_id: answer(answers, ["NGO Code (Optional)"]),
    availability: answer(answers, ["Are you available immediately?"]),
  };
}

// Trigger 1: From spreadsheet, On form submit
function onVolunteerFormSubmit(e) {
  sendRow(e.range.getSheet(), e.range.getRow(), "/volunteer_webhook", buildVolunteer);
}

// Trigger 2: Time-driven, every 5 minutes
function retryVolunteers() {
  retryRows(responseSheet(), "/volunteer_webhook", buildVolunteer);
}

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
    if (code === 429) return "failed (attempt " + (attempt - 1) + "): busy, will retry";
    if (code !== 200) return failed + "server answered " + code;
    var error = JSON.parse(response.getContentText()).error;
    return error ? failed + String(error).slice(0, 200) : "sent";
  } catch (error) {
    return failed + String(error).slice(0, 200);
  }
}

function retryRows(sheet, path, buildData) {
  for (var row = 2; row <= sheet.getLastRow(); row++) {
    sendRow(sheet, row, path, buildData);
  }
}

function responseSheet() {
  var sheets = SpreadsheetApp.getActive().getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (sheets[i].getFormUrl()) return sheets[i];
  }
  return sheets[0];
}
