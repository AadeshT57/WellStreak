import { env } from '../config/env.js';

const escape = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const link = (path) => `${env.appUrl}${path}`;

function layout({ heading, paragraphs = [], cta, footnote }) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#cbd5e1">${p}</p>`).join('');
  const button = cta
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px 0 24px"><tr><td style="border-radius:10px;background:#4ade80">
         <a href="${escape(cta.url)}" style="display:inline-block;padding:12px 22px;font-weight:600;font-size:15px;color:#0b0f19;text-decoration:none">${escape(cta.label)}</a>
       </td></tr></table>
       <p style="margin:0 0 16px;font-size:12px;color:#94a3b8;word-break:break-all">If the button does not work, copy this link: ${escape(cta.url)}</p>`
    : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(heading)}</title></head>
<body style="margin:0;padding:0;background:#0b0f19;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b0f19;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#1e293b;border:1px solid #334155;border-radius:16px">
<tr><td style="padding:28px 28px 8px"><span style="font-size:20px;font-weight:800;color:#f8fafc;letter-spacing:-0.02em">Fit<span style="color:#4ade80">Sphere</span></span></td></tr>
<tr><td style="padding:12px 28px 28px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#f8fafc">${escape(heading)}</h1>
${body}${button}
${footnote ? `<p style="margin:16px 0 0;font-size:12px;color:#94a3b8">${footnote}</p>` : ''}
</td></tr></table>
<p style="margin:16px 0 0;font-size:11px;color:#64748b">FitSphere Ã¢â‚¬â€ one platform, every fitness journey. This is a transactional email about your account.</p>
</td></tr></table></body></html>`;
}

function text({ heading, paragraphs = [], cta }) {
  const strip = (s) => String(s).replace(/<[^>]+>/g, '');
  return [heading, '', ...paragraphs.map(strip), cta ? `\n${cta.label}: ${cta.url}` : ''].join('\n');
}

function build(subject, content) {
  return { subject, html: layout(content), text: text(content) };
}

export const templates = {
  welcome: ({ name }) =>
    build('Welcome to FitSphere', {
      heading: `Welcome, ${escape(name)}!`,
      paragraphs: [
        'Your FitSphere account is ready. Track workouts, nutrition and progress on your own Ã¢â‚¬â€ and connect with gyms, trainers and nutritionists whenever you are ready.',
      ],
      cta: { label: 'Open FitSphere', url: link('/app') },
    }),

  emailVerification: ({ name, token }) =>
    build('Verify your FitSphere email', {
      heading: 'Confirm your email address',
      paragraphs: [`Hi ${escape(name)}, please confirm this email address to activate all FitSphere features.`],
      cta: { label: 'Verify email', url: link(`/verify-email?token=${encodeURIComponent(token)}`) },
      footnote: 'This link expires in 24 hours. If you did not create a FitSphere account, you can ignore this email.',
    }),

  passwordReset: ({ name, token }) =>
    build('Reset your FitSphere password', {
      heading: 'Reset your password',
      paragraphs: [`Hi ${escape(name)}, we received a request to reset your password.`],
      cta: { label: 'Choose a new password', url: link(`/reset-password?token=${encodeURIComponent(token)}`) },
      footnote: 'This link expires in 30 minutes and can only be used once. If you did not request this, no action is needed.',
    }),

  passwordChanged: ({ name }) =>
    build('Your FitSphere password was changed', {
      heading: 'Password changed',
      paragraphs: [
        `Hi ${escape(name)}, your password was just changed and all other sessions were signed out.`,
        'If this was not you, reset your password immediately and contact support.',
      ],
    }),

  gymRegistrationReceived: ({ name, gymName }) =>
    build('We received your gym registration', {
      heading: 'Gym registration received',
      paragraphs: [
        `Hi ${escape(name)}, thanks for registering <strong>${escape(gymName)}</strong>.`,
        'Our team will review the details. Your gym becomes publicly discoverable once it is approved.',
      ],
      cta: { label: 'View gym status', url: link('/app/gym/profile') },
    }),

  gymVerificationDecision: ({ name, gymName, status, note }) =>
    build(`Gym verification update: ${gymName}`, {
      heading: `Your gym was ${status === 'approved' ? 'approved' : status === 'more_info' ? 'reviewed Ã¢â‚¬â€ more information needed' : status}`,
      paragraphs: [
        `Hi ${escape(name)}, the verification status of <strong>${escape(gymName)}</strong> has been updated.`,
        note ? `Reviewer note: ${escape(note)}` : '',
      ].filter(Boolean),
      cta: { label: 'Open gym dashboard', url: link('/app/gym/profile') },
    }),

  professionalVerificationDecision: ({ name, professionalType, status, note }) =>
    build(`Your ${professionalType} profile verification`, {
      heading: `${professionalType === 'trainer' ? 'Trainer' : 'Nutritionist'} verification: ${status.replace(/_/g, ' ')}`,
      paragraphs: [
        `Hi ${escape(name)}, your ${escape(professionalType)} profile verification status is now <strong>${escape(status.replace(/_/g, ' '))}</strong>.`,
        note ? `Reviewer note: ${escape(note)}` : '',
      ].filter(Boolean),
      cta: { label: 'View profile', url: link(`/app/${professionalType}/profile`) },
    }),

  membershipConfirmation: ({ name, gymName, planName, endDate }) =>
    build(`Your membership at ${gymName} is active`, {
      heading: 'Membership confirmed',
      paragraphs: [
        `Hi ${escape(name)}, your <strong>${escape(planName)}</strong> membership at <strong>${escape(gymName)}</strong> is now active.`,
        endDate ? `Valid until ${escape(new Date(endDate).toDateString())}. Your digital pass is available in the app.` : '',
      ].filter(Boolean),
      cta: { label: 'Open my pass', url: link('/app/memberships') },
    }),

  membershipRenewalReminder: ({ name, gymName, endDate }) =>
    build(`Your ${gymName} membership expires soon`, {
      heading: 'Membership renewal reminder',
      paragraphs: [`Hi ${escape(name)}, your membership at <strong>${escape(gymName)}</strong> expires on ${escape(new Date(endDate).toDateString())}. Contact the gym to renew.`],
      cta: { label: 'View membership', url: link('/app/memberships') },
    }),

  appointmentConfirmation: ({ name, withName, startAt, mode }) =>
    build('Appointment confirmed', {
      heading: 'Your appointment is confirmed',
      paragraphs: [
        `Hi ${escape(name)}, your ${mode === 'online' ? 'online' : 'in-person'} session with <strong>${escape(withName)}</strong> is confirmed for ${escape(new Date(startAt).toUTCString())}.`,
        'Times are shown in UTC in email; the app displays them in your timezone.',
      ],
      cta: { label: 'View appointments', url: link('/app/appointments') },
    }),

  appointmentCancellation: ({ name, withName, startAt, reason }) =>
    build('Appointment cancelled', {
      heading: 'An appointment was cancelled',
      paragraphs: [
        `Hi ${escape(name)}, your session with <strong>${escape(withName)}</strong> scheduled for ${escape(new Date(startAt).toUTCString())} was cancelled.`,
        reason ? `Reason: ${escape(reason)}` : '',
      ].filter(Boolean),
      cta: { label: 'View appointments', url: link('/app/appointments') },
    }),
};
