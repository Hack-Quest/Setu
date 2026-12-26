import logging
import os
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

import requests

logger = logging.getLogger(__name__)


def send_otp_email(to_email: str, otp: str) -> bool:
    """Report delivery acceptance to the login route so it can release failed codes."""

    subject = "Your Setu Login OTP"
    body = f"""
    <html>
      <body>
        <h2>Welcome to Setu</h2>
        <p>Your One-Time Password (OTP) for login is:</p>
        <h1 style="color: #4CAF50; letter-spacing: 2px;">{otp}</h1>
        <p>This OTP will expire in 10 minutes. Do not share it with anyone.</p>
        <p>If you did not request this, please ignore this email.</p>
        <br>
        <p>Stay Safe,</p>
        <p>The Setu Team</p>
      </body>
    </html>
    """

    render = os.getenv("RENDER", "").lower() == "true"
    provider = os.getenv("OTP_EMAIL_PROVIDER", "").strip().lower()
    if render or provider == "brevo" or (not provider and os.getenv("BREVO_API_KEY")):
        key = os.getenv("BREVO_API_KEY")
        sender = os.getenv("BREVO_SENDER_EMAIL")
        if not key or not sender:
            logger.warning("Brevo OTP delivery skipped (missing configuration)")
            return False
        try:
            response = requests.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={"api-key": key},
                json={"sender": {"name": "SETU", "email": sender},
                      "to": [{"email": to_email}], "subject": subject, "htmlContent": body},
                timeout=(3, 10), allow_redirects=False,
            )
        except requests.RequestException:
            logger.warning("Brevo OTP delivery failed (transport error)")
            return False
        if response.status_code != 201:
            logger.warning("Brevo OTP delivery failed (HTTP %d)", response.status_code)
            return False
        return True

    sender_email = os.getenv("GMAIL_SENDER")
    app_password = os.getenv("GMAIL_APP_PASSWORD")
    if provider not in ("", "smtp") or not sender_email or not app_password:
        return False

    msg = MIMEMultipart()
    msg['From'] = f"Setu Platform <{sender_email}>"
    msg['To'] = to_email
    msg['Subject'] = subject
    msg.attach(MIMEText(body, 'html'))

    try:
        # Connect to Gmail SMTP server
        with smtplib.SMTP('smtp.gmail.com', 587, timeout=15) as server:
            server.starttls()
            server.login(sender_email, app_password)
            server.send_message(msg)
        return True
    except (OSError, ValueError):
        return False
