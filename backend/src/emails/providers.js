import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

function parseFrom(from) {
  const match = from.match(/^\s*(.*?)\s*<\s*([^>]+)\s*>\s*$/);
  return match ? { name: match[1] || 'WellSphere', email: match[2] } : { name: 'WellSphere', email: from.trim() };
}

async function postJson(url, headers, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) throw new Error(`Email provider responded ${res.status}: ${(json.message || text || '').slice(0, 300)}`);
  return json;
}

const brevo = {
  name: 'brevo',
  async send({ to, subject, html, text }) {
    const sender = parseFrom(env.EMAIL_FROM);
    const json = await postJson(
      'https://api.brevo.com/v3/smtp/email',
      { 'api-key': env.BREVO_API_KEY },
      { sender, to: [{ email: to }], subject, htmlContent: html, textContent: text },
    );
    return { messageId: json.messageId };
  },
};

const resend = {
  name: 'resend',
  async send({ to, subject, html, text }) {
    const json = await postJson(
      'https://api.resend.com/emails',
      { Authorization: `Bearer ${env.RESEND_API_KEY}` },
      { from: env.EMAIL_FROM, to: [to], subject, html, text },
    );
    return { messageId: json.id };
  },
};

/** Development/test provider: logs the email and keeps it in memory for inspection. */
export const consoleOutbox = [];
const consoleProvider = {
  name: 'console',
  async send(message) {
    consoleOutbox.push({ ...message, sentAt: new Date() });
    if (consoleOutbox.length > 200) consoleOutbox.shift();
    logger.info(`[email:console] To: ${message.to} | ${message.subject}\n${message.text}`);
    return { messageId: `console-${Date.now()}` };
  },
};

const providers = { brevo, resend, console: consoleProvider };

export function getEmailProvider() {
  return providers[env.EMAIL_PROVIDER];
}
