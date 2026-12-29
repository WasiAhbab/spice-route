const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(__dirname + '/password-recovery-gmail.gs', 'utf8');
new vm.Script(source);
const layout = source.slice(source.indexOf('function registrationEmailHtml('));
const render = vm.runInNewContext(layout + '\nregistrationEmailHtml');

test('renders a branded confirmation message with a fallback link', () => {
  const html = render('https://example.test/confirm-email#sample');
  assert.match(html, /Welcome to Spice Route/);
  assert.match(html, /Confirm email address/);
  assert.equal((html.match(/href="https:\/\/example.test\/confirm-email#sample"/g) || []).length, 2);
});

test('escapes special characters in the link', () => {
  assert.match(render('https://example.test/?a=1&b="x"'), /&amp;b=&quot;x&quot;/);
});
