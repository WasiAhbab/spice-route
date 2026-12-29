// Deploy this web app as the Gmail account that should send Spice Route account emails.
function configureSpiceRoute() {
  const properties = PropertiesService.getScriptProperties();
  const origin = 'https://spcie-route-chi.vercel.app';
  const secret = properties.getProperty('SPICE_RECOVERY_SECRET') ||
    (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  properties.setProperties({ SPICE_RECOVERY_ORIGIN: origin, SPICE_RECOVERY_SECRET: secret });
}

function doPost(event) {
  const content = event && event.postData && event.postData.contents;
  if (!content || content.length > 2048) return reply(false);
  let request;
  try {
    request = JSON.parse(content);
  } catch (_) {
    return reply(false);
  }
  const { id, timestamp, email, link, signature } = request || {};
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id) ||
      !Number.isSafeInteger(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 120 ||
      typeof email !== 'string' || email.length > 254 ||
      !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) ||
      typeof link !== 'string' ||
      typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature)) return reply(false);

  const properties = PropertiesService.getScriptProperties();
  const origin = properties.getProperty('SPICE_RECOVERY_ORIGIN');
  const secret = properties.getProperty('SPICE_RECOVERY_SECRET');
  if (!origin || !secret) return reply(false);
  const reset = validLink(link, origin + '/reset-password#');
  if (!reset && !validLink(link, origin + '/confirm-email#')) return reply(false);

  const signed = [timestamp, id, email, link].join('\n');
  const expected = Utilities.computeHmacSha256Signature(signed, secret)
    .map(byte => (byte & 255).toString(16).padStart(2, '0')).join('');
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) mismatch |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  if (mismatch !== 0) return reply(false);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(4000)) return reply(false);
  try {
    const messageKey = 'spice_sent_' + id;
    if (properties.getProperty(messageKey)) return reply(true);
    const now = Date.now();
    for (const [key, value] of Object.entries(properties.getProperties())) {
      if (key.startsWith('spice_sent_') && Number(value) < now - 600000) properties.deleteProperty(key);
    }
    if (MailApp.getRemainingDailyQuota() < 1) return reply(false);
    const subject = reset ? 'Reset your Spice Route password' : 'Confirm your Spice Route email';
    const body = reset ? [
      'We received a request to reset your Spice Route password.',
      'Open this link to choose a new password:',
      link,
      'This link is single-use and expires in 30 minutes. If you did not request it, you can ignore this email.'
    ] : [
      'Confirm your email to create your Spice Route workspace.',
      'Open this link to set your password and finish signing up:',
      link,
      'This single-use link expires in 24 hours. If you did not request it, you can ignore this email.'
    ];
    const options = { name: 'Spice Route' };
    if (!reset) options.htmlBody = registrationEmailHtml(link);
    MailApp.sendEmail(email, subject, body.join('\n\n'), options);
    properties.setProperty(messageKey, String(now));
    return reply(true);
  } catch (_) {
    return reply(false);
  } finally {
    lock.releaseLock();
  }
}

function validLink(link, prefix) {
  return link.startsWith(prefix) && /^[A-Za-z0-9_-]{43}$/.test(link.slice(prefix.length));
}

function reply(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok })).setMimeType(ContentService.MimeType.JSON);
}

// Presentation only. The plain-text message remains available to mail clients.
function registrationEmailHtml(link) {
  const escapedLink = String(link).replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;');
  return `<!doctype html>
<html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#f2ede4;font-family:Arial,Helvetica,sans-serif;color:#24372e;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f2ede4;">
<tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background-color:#fffdf8;border:1px solid #dfd4c4;border-radius:16px;">
<tr><td style="background-color:#193d31;padding:25px 30px;border-radius:16px 16px 0 0;color:#fff4de;">
<div style="font-family:Georgia,serif;font-size:29px;font-weight:bold;letter-spacing:-1px;">Spice Route<span style="color:#e8a477;">.</span></div>
<div style="font-size:11px;letter-spacing:2px;color:#e6d5b8;margin-top:6px;">RESTAURANT MANAGEMENT</div>
</td></tr>
<tr><td style="padding:30px 30px 24px;">
<div style="font-size:11px;font-weight:bold;letter-spacing:1.6px;color:#995133;">ACCOUNT SETUP · 01</div>
<h1 style="font-family:Georgia,serif;font-size:32px;line-height:1.15;color:#193d31;margin:12px 0 16px;">Welcome to Spice Route</h1>
<p style="font-size:16px;line-height:1.6;margin:0 0 22px;">You’re one step away from your restaurant workspace. Confirm your email to finish setting up your account.</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background-color:#a34e30;border-radius:8px;">
<a href="${escapedLink}" style="display:inline-block;padding:15px 24px;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;">Confirm email address &rarr;</a>
</td></tr></table>
<p style="background-color:#f4eee3;border-left:3px solid #bd8056;padding:13px 15px;font-size:14px;line-height:1.5;margin:24px 0 18px;">This link can be used once and expires in 24 hours.</p>
<p style="font-size:14px;line-height:1.5;color:#536156;margin:0;">If you didn’t create an account, you can ignore this email.</p>
</td></tr>
<tr><td style="border-top:1px solid #e6ddcf;padding:18px 30px 24px;font-size:12px;line-height:1.6;color:#536156;">
Button not working? <a href="${escapedLink}" style="color:#854127;text-decoration:underline;">Open the confirmation link</a>.
</td></tr>
</table>
<div style="font-size:12px;color:#536156;padding:16px 8px;">Spice Route · Account notifications</div>
</td></tr></table></body></html>`;
}
