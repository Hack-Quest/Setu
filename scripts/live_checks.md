# SETU provider checks

Run one check at a time from the project root, after the Brevo OTP and Gemini
configuration changes have been merged. Use the ignored `config/.env` or shell
environment. Never commit these values. The checks do not contact Supabase.

| Command | Required configuration |
| --- | --- |
| `python -m scripts.check_live gemini` | GEMINI_API_KEY and optionally GEMINI_MODEL |
| `python -m scripts.check_live groq` | GROQ_API_KEY and optionally TEST_GROQ_MODEL |
| `python -m scripts.check_live otp --send` | BREVO_API_KEY, BREVO_SENDER_EMAIL, TEST_EMAIL |
| `python -m scripts.check_live email --send` | BREVO_API_KEY, BREVO_SENDER_EMAIL, TEST_EMAIL |
| `python -m scripts.check_live telegram --send` | TELEGRAM_BOT_TOKEN, TELEGRAM_TEST_CHAT_ID |

Each scoring run makes two billable or quota-consuming classification requests,
using fictional incidents and controlled corroboration counts. A model override
applies only to the test. For example, use `TEST_GROQ_MODEL=openai/gpt-oss-20b`
if that model is available to the test account.

Use only designated test destinations. The private Telegram test account must
have started the bot. Each send command sends one real message. The login code
is never persisted. Success confirms provider acceptance. Check the test inbox
or chat separately to confirm delivery.
