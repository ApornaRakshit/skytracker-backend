import nodemailer from 'nodemailer';
import db from '../config/database.js';

export async function getMailConfig() {
  const [rows] = await db.execute(
    "SELECT setting_value FROM site_settings WHERE setting_key = 'mail' LIMIT 1"
  );
  if (!rows.length || !rows[0].setting_value) return null;
  return typeof rows[0].setting_value === 'string'
    ? JSON.parse(rows[0].setting_value)
    : rows[0].setting_value;
}

function createTransporter(mail) {
  const port = Number(mail.smtp_port) || 465;
  const secure = mail.smtp_encryption === 'ssl' || port === 465;
  return nodemailer.createTransport({
    host: mail.smtp_host,
    port,
    secure,
    auth: {
      user: mail.smtp_user,
      pass: mail.smtp_pass
    },
    ...(mail.smtp_encryption === 'none' ? { ignoreTLS: true } : {})
  });
}

/**
 * Sends a password reset link email using dynamic SMTP settings.
 */
export async function sendPasswordResetEmail({ to, resetUrl }) {
  const mail = await getMailConfig();
  if (!mail?.smtp_host || !mail?.smtp_user || !mail?.smtp_pass) {
    throw new Error('SMTP server is not configured.');
  }
  const transporter = createTransporter(mail);
  const fromName = mail.from_name || 'AI Workspace Center';
  const fromEmail = mail.from_email || mail.smtp_user;

  await transporter.sendMail({
    from: `"${fromName}" <${fromEmail}>`,
    to,
    subject: 'Admin Password Reset Request',
    text: `Click the link below to reset your admin password (valid for 15 minutes):\n\n${resetUrl}`,
    html: `
      <h3>Admin Password Reset</h3>
      <p>Click the button below to reset your admin password. This link is valid for 15 minutes.</p>
      <p><a href="${resetUrl}" style="display:inline-block;padding:10px 18px;background:#22C55E;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Reset Password</a></p>
      <p>Or copy this URL: ${resetUrl}</p>
    `
  });
}

/**
 * Reads dynamic SMTP settings from `site_settings` (setting_key = 'mail')
 * and sends an email notification when a contact form is submitted.
 */
export async function sendContactNotification({ name, email, message }) {
  try {
    const mail = await getMailConfig();

    if (!mail?.smtp_host || !mail?.smtp_user || !mail?.smtp_pass || !mail?.receiver_email) {
      return;
    }

    const transporter = createTransporter(mail);

    const fromName = mail.from_name || 'AI Workspace Center';
    const fromEmail = mail.from_email || mail.smtp_user;

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: mail.receiver_email,
      replyTo: email,
      subject: `New Contact Message from ${name}`,
      text: `Name: ${name}\nEmail: ${email}\n\nMessage:\n${message}`,
      html: `
        <h3>New Contact Message</h3>
        <p><strong>Name:</strong> ${name}</p>
        <p><strong>Email:</strong> ${email}</p>
        <p><strong>Message:</strong></p>
        <p>${String(message).replace(/\n/g, '<br/>')}</p>
      `
    });
  } catch (err) {
    console.error('SMTP email send failed:', err.message);
  }
}
