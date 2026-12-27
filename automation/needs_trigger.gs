// Emergency report form -> POST /webhook. Needs common.gs.

function buildNeed(answers) {
  return {
    reporter_name: answer(answers, ["Reporter Name"]),
    reporter_phone: answer(answers, ["Reporter Phone Number (10 digits)"]),
    // A typed address first: a pasted map link can't be looked up
    location: answer(answers, [
      "Location",
      "Exact Location (Paste a Google Maps link or exact landmark)",
      "Area Pincode",
    ]),
    pincode: answer(answers, ["Area Pincode"]),
    category: answer(answers, ["What is the primary category of this local need?"]),
    description: answer(answers, ["Describe the situation in your own words"]),
  };
}

// Trigger: From spreadsheet, On form submit
function onFormSubmit(e) {
  sendRow(e.range.getSheet(), e.range.getRow(), "/webhook", buildNeed);
}

// Trigger: Time-driven, every 5 minutes
function retryNeeds() {
  retryRows(responseSheet(), "/webhook", buildNeed);
}
