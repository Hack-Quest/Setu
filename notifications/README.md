# Volunteer alerts

Apply the current `database/schema.sql` before deployment. Each assignment queues
delivery after commit. Delivery is best effort in the web process. A restart can
drop pending messages. The dashboard remains the source of assignment details.

## Email

Set `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` in the deployment environment.
[Verify the sender](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email)
and enable transactional sending. [Brevo may rewrite free sender addresses](https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders).
No SMTP port is required.

## Connect Telegram

Set `TELEGRAM_BOT_USERNAME`, `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET`.
Use a random URL-safe secret. Register the public HTTPS URL ending in
`/assignment/telegram/webhook` via Telegram's
[setWebhook](https://core.telegram.org/bots/api#setwebhook) with that same
`secret_token` and `allowed_updates` containing `message`. Keep secrets server-side.

The frontend's **Connect Telegram** button should call
`POST /assignment/telegram/connect` with the volunteer's bearer token and no body.
The 200 response contains `{"url":"https://t.me/SetuBot?start=…","expires_in":600}`.
Open the returned URL and ask the volunteer to tap **Start** in the private chat.
Do not cache or log the link. Creating a new link invalidates the previous one.
Telegram confirms a successful connection in chat. A new successful connection
replaces the volunteer's prior chat. Missing login returns 401, a different role
403, missing volunteer 404 and missing configuration 503.
