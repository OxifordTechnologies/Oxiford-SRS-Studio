'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Auth = require('../lib/auth');
const login = require('../api/login');
const workspace = require('../api/workspace');

const SECRET = 'a'.repeat(43);
const PASSWORD = 'a-secure-test-password';
const NOW = 1_800_000_000;

function response() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) { this.headers[name] = value; },
    end(value) { this.body = value; }
  };
}

test('authentication configuration fails closed for missing or weak secrets', () => {
  assert.equal(Auth.configuration({}), null);
  assert.equal(Auth.configuration({ OX_ADMIN_PASSWORD: 'short', OX_SESSION_SECRET: SECRET }), null);
  assert.equal(Auth.configuration({ OX_ADMIN_PASSWORD: PASSWORD, OX_SESSION_SECRET: 'too short' }), null);
  assert.deepEqual(Auth.configuration({ OX_ADMIN_PASSWORD: PASSWORD, OX_SESSION_SECRET: SECRET }), {
    password: PASSWORD,
    secret: SECRET
  });
});

test('session tokens are signed and expire after eight hours', () => {
  const token = Auth.createSession(SECRET, NOW);
  assert.equal(Auth.verifySession(token, SECRET, NOW), true);
  assert.equal(Auth.verifySession(token, 'b'.repeat(43), NOW), false);
  assert.equal(Auth.verifySession(token, SECRET, NOW + 8 * 60 * 60), false);
  assert.equal(Auth.verifySession(token + 'x', SECRET, NOW), false);
});

test('login rejects cross-origin requests and issues an HttpOnly secure cookie', () => {
  const previous = {
    password: process.env.OX_ADMIN_PASSWORD,
    secret: process.env.OX_SESSION_SECRET,
    vercel: process.env.VERCEL
  };
  process.env.OX_ADMIN_PASSWORD = PASSWORD;
  process.env.OX_SESSION_SECRET = SECRET;
  process.env.VERCEL = '1';
  try {
    const denied = response();
    login({
      method: 'POST',
      headers: { origin: 'https://attacker.example', host: 'app.example', 'content-type': 'application/json' },
      body: { password: PASSWORD }
    }, denied);
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.headers['Set-Cookie'], undefined);

    const accepted = response();
    login({
      method: 'POST',
      headers: { origin: 'https://app.example', host: 'app.example', 'content-type': 'application/json' },
      body: { password: PASSWORD }
    }, accepted);
    assert.equal(accepted.statusCode, 200);
    assert.match(accepted.headers['Set-Cookie'], /HttpOnly/);
    assert.match(accepted.headers['Set-Cookie'], /Secure/);
    assert.match(accepted.headers['Set-Cookie'], /SameSite=Strict/);
    assert.equal(JSON.parse(accepted.body).authenticated, true);

    const rejected = response();
    login({
      method: 'POST',
      headers: { origin: 'https://app.example', host: 'app.example', 'content-type': 'application/json' },
      body: { password: 'wrong-password' }
    }, rejected);
    assert.equal(rejected.statusCode, 401);
    assert.equal(rejected.headers['Set-Cookie'], undefined);
  } finally {
    if (previous.password === undefined) delete process.env.OX_ADMIN_PASSWORD;
    else process.env.OX_ADMIN_PASSWORD = previous.password;
    if (previous.secret === undefined) delete process.env.OX_SESSION_SECRET;
    else process.env.OX_SESSION_SECRET = previous.secret;
    if (previous.vercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous.vercel;
  }
});

test('workspace handler redirects requests without a valid session', () => {
  const previous = {
    password: process.env.OX_ADMIN_PASSWORD,
    secret: process.env.OX_SESSION_SECRET
  };
  process.env.OX_ADMIN_PASSWORD = PASSWORD;
  process.env.OX_SESSION_SECRET = SECRET;
  try {
    const res = response();
    workspace({ method: 'GET', headers: {} }, res);
    assert.equal(res.statusCode, 302);
    assert.equal(res.headers.Location, '/login.html');
    assert.equal(res.headers['Cache-Control'], 'no-store, max-age=0');

    const authenticated = response();
    const token = Auth.createSession(SECRET);
    workspace({ method: 'GET', headers: { cookie: Auth.COOKIE_NAME + '=' + token } }, authenticated);
    assert.equal(authenticated.statusCode, 200);
    assert.equal(authenticated.headers['Content-Type'], 'text/html; charset=utf-8');
    assert.match(authenticated.body.toString(), /<title>Oxiford SRS Studio<\/title>/);
  } finally {
    if (previous.password === undefined) delete process.env.OX_ADMIN_PASSWORD;
    else process.env.OX_ADMIN_PASSWORD = previous.password;
    if (previous.secret === undefined) delete process.env.OX_SESSION_SECRET;
    else process.env.OX_SESSION_SECRET = previous.secret;
  }
});
