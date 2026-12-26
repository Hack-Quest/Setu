// Emergency report form -> POST /webhook. Needs common.gs.

function buildNeed(answers) {
  return {
    reporter_name: answer(answers, ["Reporter Name"]),
    reporter_phone: answer(answers, ["Reporter Phone Number (10 digits)"]),
    location: answer(answers, [
      "Exact Location (Paste a Google Maps link or exact landmark)",
      "Exact Location (Paste a Google Maps link, Plus Code, or exact landmark)",
      "Location",
      "Area Pincode",
    ]),
    disaster_type: answer(answers, [
      "What is the primary category of this local need?",
      "Type of Disaster",
    ]),
    help_needed: answer(answers, [
      "What immediate help do you need? (Select all that apply)",
      "What is the primary category of this local need?",
    ]),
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
