// NGO sign-up form -> POST /ngo_webhook. Needs common.gs.

function buildNgo(answers) {
  return {
    ngo_name: answer(answers, ["NGO Name"]),
    reg_number: answer(answers, ["Registration Number (Darpan ID)", "Registration Number"]),
    legal_structure: answer(answers, ["Legal Structure / Entity Type"]),
    email: answer(answers, ["Email Address", "Email"]),
    phone: answer(answers, ["Contact Number (Primary)"]),
    focus_areas: answer(answers, ["Primary Focus Areas (Thematic Focus - Select all that apply)"]),
    operation_level: answer(answers, ["Level of Operation"]),
    volunteer_count: answer(answers, [
      "Total Number of Pre-Verified Volunteers (Staff, long-term volunteers, etc.)",
    ]),
    location: answer(answers, ["Location"]),
  };
}

// Trigger: From spreadsheet, On form submit
function onNgoFormSubmit(e) {
  sendRow(e.range.getSheet(), e.range.getRow(), "/ngo_webhook", buildNgo);
}

// Trigger: Time-driven, every 5 minutes
function retryNgos() {
  retryRows(responseSheet(), "/ngo_webhook", buildNgo);
}
