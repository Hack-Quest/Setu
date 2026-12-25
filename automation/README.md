# Google Forms intake

Google Apps Scripts that send each form response to SETU. Do not run them
locally: they are pasted into the Google Sheet linked to each form.

| Form | Files to paste | On form submit | Every 5 minutes |
|---|---|---|---|
| Emergency report | `common.gs`, `needs_trigger.gs` | `onFormSubmit` | `retryNeeds` |
| Volunteer sign-up | `common.gs`, `volunteer_trigger.gs` | `onVolunteerFormSubmit` | `retryVolunteers` |
| NGO sign-up | `common.gs`, `ngo_trigger.gs` | `onNgoFormSubmit` | `retryNgos` |

## Set up each sheet

1. In the sheet, open **Extensions > Apps Script** and paste the two files.
2. In **Project Settings > Script properties**, add `SETU_BASE_URL` (the deployed
   site) and `FORMS_WEBHOOK_SECRET` (the same value the server has).
3. Under **Triggers**, add both triggers from the table. The first is
   *From spreadsheet, On form submit*; the second is *Time-driven, every 5 minutes*.

The volunteer form needs a required **Email Address** question. Without it a
volunteer cannot sign in or receive email alerts.

Each row gets a **SETU status** cell. A failed row is retried up to 5 attempts;
clear the cell to try again after fixing the cause.

The retry job sends every row without `sent`. If the sheet already holds old
responses, write `sent` in their status cells before adding that trigger.
