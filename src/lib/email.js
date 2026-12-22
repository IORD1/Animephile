import nodemailer from 'nodemailer';

let transporter;

function getTransporter() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) {
    throw new Error('SMTP_USER and SMTP_PASS are not configured');
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'Gmail',
      auth: { user, pass },
      // nodemailer's defaults wait minutes on a dead connection, longer than
      // the cron function is allowed to run.
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
    });
  }
  return transporter;
}

export async function sendEmail({ to, subject, text, html }) {
  await getTransporter().sendMail({
    from: process.env.SMTP_USER,
    to,
    subject,
    ...(text && { text }),
    ...(html && { html }),
  });
}
