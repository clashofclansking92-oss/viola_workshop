"""Invio email tramite SMTP (facoltativo, configurato con le variabili SMTP_*)."""

import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, make_msgid, parseaddr

from app.core.config import Settings


class EmailNotConfigured(Exception):
    pass


class EmailSendError(Exception):
    """Invio non riuscito (rete, credenziali, provider): sicuramente non inviata."""


class EmailRejected(EmailSendError):
    """Il provider ha rifiutato questo messaggio o questo destinatario."""


class EmailUncertain(EmailSendError):
    """Connessione interrotta durante la consegna: l'email potrebbe essere partita."""


def send_email(
    settings: Settings,
    to: str,
    subject: str,
    text: str,
    sender_name: str = "",
    attachment: tuple[str, bytes] | None = None,
) -> None:
    if not settings.email_enabled:
        raise EmailNotConfigured()
    # SMTP_FROM può essere "indirizzo" oppure "Nome <indirizzo>".
    configured_name, sender = parseaddr(settings.smtp_from or settings.smtp_username)
    display_name = configured_name or sender_name

    msg = EmailMessage()
    msg["From"] = formataddr((display_name, sender)) if display_name else sender
    msg["To"] = to
    msg["Subject"] = " ".join(subject.split())  # un a capo non è ammesso nelle intestazioni
    msg["Message-ID"] = make_msgid()
    msg.set_content(text)
    if attachment:
        filename, data = attachment
        msg.add_attachment(data, maintype="application", subtype="pdf", filename=filename)

    accepted = False
    context = ssl.create_default_context()
    try:
        if settings.smtp_security == "ssl":
            server: smtplib.SMTP = smtplib.SMTP_SSL(
                settings.smtp_host, settings.smtp_port, context=context, timeout=20
            )
        else:
            server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20)
        with server:
            if settings.smtp_security == "starttls":
                server.starttls(context=context)
            if settings.smtp_username:
                server.login(settings.smtp_username, settings.smtp_password)
            try:
                server.send_message(msg)
            except (smtplib.SMTPServerDisconnected, OSError) as exc:
                # SMTPException deriva da OSError: i rifiuti espliciti vanno distinti.
                if isinstance(exc, smtplib.SMTPException) and not isinstance(exc, smtplib.SMTPServerDisconnected):
                    raise EmailRejected(str(exc)) from exc
                raise EmailUncertain(str(exc)) from exc
            accepted = True
    except (smtplib.SMTPException, OSError) as exc:
        if accepted:
            return  # errore solo nella chiusura della connessione
        raise EmailSendError(str(exc)) from exc
