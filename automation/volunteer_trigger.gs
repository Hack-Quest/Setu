// Volunteer sign-up form -> POST /volunteer_webhook. Needs common.gs.

function buildVolunteer(answers) {
  return {
    volunteer_name: answer(answers, ["Full Name"]),
    email: answer(answers, ["Email Address", "Email"]),
    phone: answer(answers, ["Phone Number"]),
    skills: answer(answers, ["Your Skills (e.g., Medical, Driving, Rescue)"]),
    location: answer(answers, ["Your City/Area"]),
    ngo_id: answer(answers, ["NGO Code (Optional)"]),
  };
}

// Trigger: From spreadsheet, On form submit
function onVolunteerFormSubmit(e) {
  sendRow(e.range.getSheet(), e.range.getRow(), "/volunteer_webhook", buildVolunteer);
}

// Trigger: Time-driven, every 5 minutes
function retryVolunteers() {
  retryRows(responseSheet(), "/volunteer_webhook", buildVolunteer);
}
