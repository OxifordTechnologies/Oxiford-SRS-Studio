'use strict';

const crypto = require('node:crypto');

const COOKIE_NAME = '__Host-oxiford_session';
const SESSION_TTL_SECONDS = 8 * 60 * 60;

function configuration(env) {
  const password = env.OX_ADMIN_PASSWORD;
  const secret = env.OX_SESSION_SECRET;
  if (typeof password !== 'string' || password.length < 16
    || typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < 32) {
    return null;
  }
  return { password, secret };
}

function passwordMatches(candidate, expected) {
  if (typeof candidate !== 'string' || candidate.length > 1024) return false;
  const actualHash = crypto.createHash('sha256').update(candidate, 'utf8').digest();
  const expectedHash = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(actualHash, expectedHash);
}

function signature(payload, secret) {
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}

function createSession(secret, now = Math.floor(Date.now() / 1000)) {
  const payload = Buffer.from(JSON.stringify({ iat: now, exp: now + SESSION_TTL_SECONDS })).toString('base64url');
  return payload + '.' + signature(payload, secret);
}

function verifySession(token, secret, now = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string' || token.length > 512) return false;
  const parts = token.split('.');
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]{43}$/.test(parts[1])) return false;

  const actual = Buffer.from(parts[1], 'base64url');
  const expected = Buffer.from(signature(parts[0], secret), 'base64url');
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return false;

  let claims;
  try {
    claims = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  } catch (error) {
    return false;
  }
  return Number.isSafeInteger(claims.iat)
    && Number.isSafeInteger(claims.exp)
    && claims.iat <= now + 60
    && claims.exp > now
    && claims.exp - claims.iat === SESSION_TTL_SECONDS;
}

function readCookie(req) {
  const header = req.headers && req.headers.cookie;
  if (typeof header !== 'string') return '';
  const prefix = COOKIE_NAME + '=';
  const cookie = header.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return cookie ? cookie.slice(prefix.length) : '';
}

function isAuthenticated(req, secret) {
  return verifySession(readCookie(req), secret);
}

function setSessionCookie(res, token, env) {
  const secure = env.NODE_ENV === 'production' || env.VERCEL === '1';
  res.setHeader('Set-Cookie', COOKIE_NAME + '=' + token
    + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + SESSION_TTL_SECONDS
    + (secure ? '; Secure' : ''));
}

function clearSessionCookie(res, env) {
  const secure = env.NODE_ENV === 'production' || env.VERCEL === '1';
  res.setHeader('Set-Cookie', COOKIE_NAME
    + '=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'
    + (secure ? '; Secure' : ''));
}

function isSameOrigin(req, env) {
  const headers = req.headers || {};
  const origin = headers.origin;
  const host = (headers['x-forwarded-host'] || headers.host || '').split(',')[0].trim().toLowerCase();
  if (typeof origin !== 'string' || !host) return false;
  try {
    const parsed = new URL(origin);
    if (parsed.host.toLowerCase() !== host) return false;
    if ((env.NODE_ENV === 'production' || env.VERCEL === '1') && parsed.protocol !== 'https:') return false;
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch (error) {
    return false;
  }
}

function parseJsonBody(req) {
  if (!req.headers || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return null;
  const body = req.body;
  if (typeof body === 'string') {
    if (Buffer.byteLength(body, 'utf8') > 2048) return null;
    try {
      return JSON.parse(body);
    } catch (error) {
      return null;
    }
  }
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    if (Buffer.byteLength(JSON.stringify(body), 'utf8') > 2048) return null;
    return body;
  }
  return null;
}

function setPrivateHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function sendJson(res, status, value) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(value));
}

module.exports = {
  COOKIE_NAME,
  configuration,
  passwordMatches,
  createSession,
  verifySession,
  isAuthenticated,
  readCookie,
  setSessionCookie,
  clearSessionCookie,
  isSameOrigin,
  parseJsonBody,
  setPrivateHeaders,
  sendJson
};
