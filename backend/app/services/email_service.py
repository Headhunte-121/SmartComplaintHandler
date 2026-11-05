"""
SmartComplaintHandler - Transactional Email Service
Role: Sends verification codes and notifications. Provider is chosen from the environment:
        1. Resend HTTPS API   (RESEND_API_KEY)
        2. SMTP               (SMTP_HOST + SMTP_USER + SMTP_PASSWORD)
        3. Console fallback   (development only: the message is written to the server log)
      Standard library only, so it runs unchanged on Vercel serverless.
"""
import json
import logging
import smtplib
import ssl
import urllib.error
import urllib.request
from email.message import EmailMessage
from typing import Optional

from app.core.config import settings

logger = logging.getLogger(__name__)

SEND_TIMEOUT_SECONDS = 10


def active_provider() -> str:
    """Return 'resend', 'smtp' or 'console' depending on which credentials are configured."""
    if getattr(settings, "RESEND_API_KEY", None):
        return "resend"
    if getattr(settings, "SMTP_HOST", None) and getattr(settings, "SMTP_USER", None) and getattr(settings, "SMTP_PASSWORD", None):
        return "smtp"
    return "console"


def email_delivery_available() -> bool:
    """True when a real provider is configured, or when running locally where the console fallback is acceptable."""
    return active_provider() != "console" or settings.ENVIRONMENT != "production"


def _send_resend(to: str, subject: str, text: str, html: Optional[str]) -> None:
    body = {"from": settings.EMAIL_FROM, "to": [to], "subject": subject, "text": text}
    if html:
        body["html"] = html
    req = urllib.request.Request(
        "https://api.resend.com/emails",
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers={
            "Authorization": f"Bearer {settings.RESEND_API_KEY}",
            "Content-Type": "application/json",
            "User-Agent": "campus-desk/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=SEND_TIMEOUT_SECONDS) as resp:
        if resp.status >= 300:
            raise RuntimeError(f"Resend responded with HTTP {resp.status}")


def _send_smtp(to: str, subject: str, text: str, html: Optional[str]) -> None:
    msg = EmailMessage()
    msg["From"] = settings.EMAIL_FROM
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    if html:
        msg.add_alternative(html, subtype="html")
    port = int(settings.SMTP_PORT)
    if port == 465:
        with smtplib.SMTP_SSL(settings.SMTP_HOST, port, timeout=SEND_TIMEOUT_SECONDS, context=ssl.create_default_context()) as s:
            s.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            s.send_message(msg)
    else:
        with smtplib.SMTP(settings.SMTP_HOST, port, timeout=SEND_TIMEOUT_SECONDS) as s:
            s.starttls(context=ssl.create_default_context())
            s.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            s.send_message(msg)


def send_email(to: str, subject: str, text: str, html: Optional[str] = None) -> str:
    """
    Send one email. Returns the provider used ('resend', 'smtp' or 'console').
    Raises RuntimeError when a configured provider fails, so callers can tell the user honestly.
    """
    provider = active_provider()
    try:
        if provider == "resend":
            _send_resend(to, subject, text, html)
        elif provider == "smtp":
            _send_smtp(to, subject, text, html)
        else:
            logger.warning("EMAIL (console fallback) to=%s subject=%s\n%s", to, subject, text)
        return provider
    except (urllib.error.URLError, smtplib.SMTPException, OSError, RuntimeError) as exc:
        logger.error("Email delivery via %s failed for %s: %s", provider, to, exc)
        raise RuntimeError("Email delivery failed") from exc


def send_verification_code(to: str, code: str, minutes: int) -> str:
    """Send the 6-digit verification code used by registration and password reset."""
    subject = f"Your Campus Desk code is {code}"
    text = (
        f"Your Campus Desk verification code is {code}.\n\n"
        f"It expires in {minutes} minutes. If you did not request it, you can ignore this email."
    )
    html = (
        '<div style="font-family:system-ui,sans-serif;max-width:420px">'
        "<p>Your Campus Desk verification code is</p>"
        f'<p style="font-size:28px;letter-spacing:6px;font-weight:600;margin:8px 0">{code}</p>'
        f"<p>It expires in {minutes} minutes. If you did not request it, you can ignore this email.</p>"
        "</div>"
    )
    return send_email(to, subject, text, html)
