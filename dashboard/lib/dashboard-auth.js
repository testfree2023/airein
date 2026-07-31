/**
 * dashboard-auth.js — shared passphrase → HMAC-signed access token.
 *
 * Pure helpers (no HTTP). Used by dashboard/server.js.
 * Auth is OFF by default. Enable only with an explicit flag
 * (DASHBOARD_AUTH=1 / --auth / config.dashboard.auth.enabled) AND a password.
 */

'use strict';

const crypto = require('crypto');

const DEFAULT_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const COOKIE_NAME = 'airein_dash_token';
const MIN_SECRET_LEN = 16;

function b64url(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function b64urlJson(obj) {
  return b64url(JSON.stringify(obj));
}

function fromB64url(str) {
  const s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  return Buffer.from(s + pad, 'base64');
}

function deriveSecretFromPassword(password) {
  return crypto.createHash('sha256').update('airein-dashboard-auth|v1|' + password).digest('hex');
}

function isTruthyFlag(value) {
  if (value === true || value === 1) return true;
  if (value == null) return false;
  const s = String(value).trim().toLowerCase();
  return s === '1' || s === 'true' || s === 'yes' || s === 'on';
}

/**
 * Auth enablement is opt-in: explicit flag AND password.
 * Flag sources (any one): env DASHBOARD_AUTH, opts.cliAuth, fileAuth.enabled
 * @param {{ env?: NodeJS.ProcessEnv, fileAuth?: object, cliAuth?: boolean }} opts
 */
function loadAuthConfig(opts) {
  opts = opts || {};
  const env = opts.env || process.env;
  const fileAuth = opts.fileAuth && typeof opts.fileAuth === 'object' ? opts.fileAuth : {};

  const flagOn =
    isTruthyFlag(env.DASHBOARD_AUTH) ||
    opts.cliAuth === true ||
    isTruthyFlag(fileAuth.enabled);

  const password =
    (env.DASHBOARD_AUTH_PASSWORD && String(env.DASHBOARD_AUTH_PASSWORD)) ||
    (fileAuth.password && String(fileAuth.password)) ||
    '';

  let secret =
    (env.DASHBOARD_AUTH_SECRET && String(env.DASHBOARD_AUTH_SECRET)) ||
    (fileAuth.secret && String(fileAuth.secret)) ||
    '';
  if (!secret && password) secret = deriveSecretFromPassword(password);

  let ttlSeconds = DEFAULT_TTL_SECONDS;
  if (env.DASHBOARD_AUTH_TTL_SECONDS) {
    const n = parseInt(env.DASHBOARD_AUTH_TTL_SECONDS, 10);
    if (Number.isFinite(n) && n > 60) ttlSeconds = n;
  } else if (fileAuth.ttlSeconds != null) {
    const n = parseInt(fileAuth.ttlSeconds, 10);
    if (Number.isFinite(n) && n > 60) ttlSeconds = n;
  }

  return {
    enabled: Boolean(flagOn && password),
    requested: Boolean(flagOn),
    password: password,
    secret: secret,
    ttlSeconds: ttlSeconds,
  };
}

function checkPassword(expected, provided) {
  if (!expected || typeof expected !== 'string') return false;
  if (provided == null || typeof provided !== 'string') return false;
  const a = crypto.createHash('sha256').update(expected).digest();
  const b = crypto.createHash('sha256').update(provided).digest();
  try {
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function signPayload(secret, payloadB64) {
  return b64url(crypto.createHmac('sha256', secret).update(payloadB64).digest());
}

/**
 * @param {string} secret
 * @param {number} ttlSeconds
 * @param {number} [nowSec]
 */
function issueToken(secret, ttlSeconds, nowSec) {
  const now = nowSec == null ? Math.floor(Date.now() / 1000) : nowSec;
  const ttl = ttlSeconds >= 60 ? ttlSeconds : DEFAULT_TTL_SECONDS;
  const payload = { v: 1, iat: now, exp: now + ttl };
  const payloadB64 = b64urlJson(payload);
  const sig = signPayload(secret, payloadB64);
  return { token: 'v1.' + payloadB64 + '.' + sig, exp: payload.exp, iat: payload.iat };
}

/**
 * @param {string} secret
 * @param {string} token
 * @param {number} [nowSec]
 */
function verifyToken(secret, token, nowSec) {
  if (!secret || typeof secret !== 'string' || secret.length < MIN_SECRET_LEN) {
    return { ok: false, reason: 'bad-secret' };
  }
  if (!token || typeof token !== 'string') return { ok: false, reason: 'empty' };
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return { ok: false, reason: 'format' };
  const payloadB64 = parts[1];
  const sig = parts[2];
  const expect = signPayload(secret, payloadB64);
  const a = Buffer.from(sig);
  const b = Buffer.from(expect);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'sig' };
  }
  let payload;
  try {
    payload = JSON.parse(fromB64url(payloadB64).toString('utf8'));
  } catch {
    return { ok: false, reason: 'payload' };
  }
  const now = nowSec == null ? Math.floor(Date.now() / 1000) : nowSec;
  if (!payload || typeof payload.exp !== 'number' || payload.exp < now) {
    return { ok: false, reason: 'expired' };
  }
  return { ok: true, exp: payload.exp, iat: payload.iat };
}

function parseCookieHeader(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  const parts = cookieHeader.split(';');
  for (let i = 0; i < parts.length; i++) {
    const idx = parts[i].indexOf('=');
    if (idx < 0) continue;
    const k = parts[i].slice(0, idx).trim();
    const v = parts[i].slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

function extractToken(headers) {
  headers = headers || {};
  const authz = headers.authorization || headers.Authorization || '';
  if (typeof authz === 'string') {
    const m = authz.match(/^Bearer\s+(\S+)/i);
    if (m) return m[1];
  }
  const cookies = parseCookieHeader(headers.cookie || headers.Cookie || '');
  return cookies[COOKIE_NAME] || null;
}

function isPublicAuthPath(method, pathname) {
  const m = String(method || '').toUpperCase();
  const p = String(pathname || '');
  if (m === 'OPTIONS') return true;
  if (m === 'POST' && p === '/api/auth/login') return true;
  if (m === 'POST' && p === '/api/auth/logout') return true;
  if (m === 'GET' && p === '/api/auth/status') return true;
  if (m === 'GET' && p === '/') return true;
  if (m === 'GET' && /^\/[^/]+\.(js|css|svg|png|ico)$/i.test(p)) return true;
  return false;
}

function buildAuthSetCookie(token, opts) {
  opts = opts || {};
  const maxAge = opts.maxAge != null ? opts.maxAge : DEFAULT_TTL_SECONDS;
  const parts = [
    COOKIE_NAME + '=' + token,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=' + maxAge,
  ];
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

function buildClearAuthCookie(opts) {
  opts = opts || {};
  const parts = [
    COOKIE_NAME + '=',
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0',
  ];
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

module.exports = {
  DEFAULT_TTL_SECONDS,
  COOKIE_NAME,
  loadAuthConfig,
  isTruthyFlag,
  checkPassword,
  issueToken,
  verifyToken,
  extractToken,
  isPublicAuthPath,
  buildAuthSetCookie,
  buildClearAuthCookie,
  deriveSecretFromPassword,
};
