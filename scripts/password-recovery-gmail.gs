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
  const registration = validLink(link, origin + '/confirm-email#');
  if (!reset && !registration && link !== origin + '/login') return reply(false);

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
    const { subject, body } = accountMessage(reset, registration, link, origin);
    MailApp.sendEmail(email, subject, body.join('\n\n'), { name: 'Spice Route' });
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

function accountMessage(reset, registration, link, origin) {
  if (reset) return {
    subject: 'Reset your Spice Route password',
    body: [
      'We received a request to reset your Spice Route password.',
      'Open this link to choose a new password:',
      link,
      'This link is single-use and expires in 30 minutes. If you did not request it, you can ignore this email.'
    ]
  };
  if (registration) return {
    subject: 'Confirm your Spice Route email',
    body: [
      'Confirm your email to create your Spice Route workspace.',
      'Open this link to set your password and finish signing up:',
      link,
      'This single-use link expires in 24 hours. If you did not request it, you can ignore this email.'
    ]
  };
  return {
    subject: 'Sign in to your Spice Route account',
    body: [
      'A sign-up request was made for this email. An account already exists on Spice Route.',
      'Sign in to your account:',
      link,
      'If you forgot your password, visit:',
      origin + '/forgot-password',
      'If you did not request help signing in, you can ignore this email.'
    ]
  };
}

function reply(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok })).setMimeType(ContentService.MimeType.JSON);
}
