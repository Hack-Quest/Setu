// NGO sign-up form -> POST /ngo_webhook. Needs common.gs.

function buildNgo(answers) {
  return {
    ngo_name: answer(answers, ["NGO Name"]),
    owner_name: answer(answers, ["Owner Name", "Name"]) || "Admin",
    reg_number: answer(answers, [
      "Registration Number (Darpan ID)",
      "Registration Number",
    ]),
    lat: parseFloat(answer(answers, ["Latitude"])) || 0,
    lng: parseFloat(answer(answers, ["Longitude"])) || 0,
    radius: parseFloat(answer(answers, ["Operational Radius (km)"])) || 10,
    location: answer(answers, ["Location"]),
    email: answer(answers, ["Email Address", "Email"]),
    description: answer(answers, [
      "Description",
      "Primary Focus Areas (Thematic Focus - Select all that apply)",
    ]),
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
