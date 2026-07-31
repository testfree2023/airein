#!/usr/bin/env node
/**
 * Test: dashboard-auth.js — shared passphrase → HMAC token gate.
 */
'use strict';

const path = require('path');
const {
  describe, assertEqual, assertOk, printSummary, projectRoot,
} = require('../../test/helpers');

const auth = require(path.join(projectRoot(), 'dashboard', 'lib', 'dashboard-auth.js'));

describe('loadAuthConfig', (suite) => {
  suite.test('disabled when password empty', () => {
    const cfg = auth.loadAuthConfig({ env: {}, fileAuth: {} });
    assertEqual(cfg.enabled, false, 'disabled');
  });

  suite.test('password alone does not enable auth', () => {
    const cfg = auth.loadAuthConfig({
      env: { DASHBOARD_AUTH_PASSWORD: 'secret-pass' },
      fileAuth: {},
    });
    assertEqual(cfg.enabled, false, 'disabled without flag');
    assertEqual(cfg.requested, false, 'not requested');
    assertEqual(cfg.password, 'secret-pass', 'password still loaded');
  });

  suite.test('enabled only with DASHBOARD_AUTH=1 and password', () => {
    const cfg = auth.loadAuthConfig({
      env: { DASHBOARD_AUTH: '1', DASHBOARD_AUTH_PASSWORD: 'secret-pass' },
      fileAuth: {},
    });
    assertEqual(cfg.enabled, true, 'enabled');
    assertEqual(cfg.requested, true, 'requested');
    assertEqual(cfg.password, 'secret-pass', 'password');
    assertOk(cfg.secret && cfg.secret.length >= 32, 'derived secret');
    assertEqual(cfg.ttlSeconds, auth.DEFAULT_TTL_SECONDS, 'default ttl');
  });

  suite.test('flag without password stays disabled', () => {
    const cfg = auth.loadAuthConfig({
      env: { DASHBOARD_AUTH: 'true' },
      fileAuth: {},
    });
    assertEqual(cfg.enabled, false, 'disabled');
    assertEqual(cfg.requested, true, 'requested but incomplete');
  });

  suite.test('cliAuth + file password enables', () => {
    const cfg = auth.loadAuthConfig({
      env: {},
      fileAuth: { enabled: true, password: 'from-file' },
      cliAuth: true,
    });
    // file enabled alone is enough as flag; cliAuth also true
    assertEqual(cfg.enabled, true, 'enabled via file.enabled');
  });

  suite.test('env overrides file; custom ttl/secret', () => {
    const cfg = auth.loadAuthConfig({
      env: {
        DASHBOARD_AUTH: '1',
        DASHBOARD_AUTH_PASSWORD: 'from-env',
        DASHBOARD_AUTH_SECRET: 'fixed-secret-key-32bytes-min!!',
        DASHBOARD_AUTH_TTL_SECONDS: '3600',
      },
      fileAuth: { password: 'from-file', ttlSeconds: 99 },
    });
    assertEqual(cfg.password, 'from-env', 'env password wins');
    assertEqual(cfg.secret, 'fixed-secret-key-32bytes-min!!', 'env secret');
    assertEqual(cfg.ttlSeconds, 3600, 'env ttl');
  });
});

describe('password + token roundtrip', (suite) => {
  const secret = 'test-hmac-secret-key-please-long';
  const password = 'correct-horse';

  suite.test('wrong password rejected', () => {
    assertEqual(auth.checkPassword(password, 'wrong'), false, 'wrong');
    assertEqual(auth.checkPassword(password, ''), false, 'empty');
    assertEqual(auth.checkPassword(password, password), true, 'ok');
  });

  suite.test('issue + verify token within ttl', () => {
    const now = 1_700_000_000;
    const issued = auth.issueToken(secret, 3600, now);
    assertOk(issued.token.indexOf('v1.') === 0, 'v1 prefix');
    const v = auth.verifyToken(secret, issued.token, now + 10);
    assertEqual(v.ok, true, 'valid');
    assertEqual(v.exp, now + 3600, 'exp');
  });

  suite.test('expired / tampered / empty rejected', () => {
    const now = 1_700_000_000;
    const issued = auth.issueToken(secret, 60, now);
    assertEqual(auth.verifyToken(secret, issued.token, now + 61).ok, false, 'expired');
    assertEqual(auth.verifyToken(secret, issued.token + 'x', now).ok, false, 'tampered');
    assertEqual(auth.verifyToken(secret, '', now).ok, false, 'empty');
    assertEqual(auth.verifyToken('other-secret', issued.token, now).ok, false, 'wrong secret');
  });

  suite.test('tokens differ across issues (iat)', () => {
    const a = auth.issueToken(secret, 3600, 100);
    const b = auth.issueToken(secret, 3600, 101);
    assertOk(a.token !== b.token, 'different iat');
  });
});

describe('extractToken', (suite) => {
  suite.test('Bearer header wins over cookie', () => {
    assertEqual(
      auth.extractToken({
        authorization: 'Bearer tok-from-header',
        cookie: 'airein_dash_token=tok-from-cookie',
      }),
      'tok-from-header',
      'bearer'
    );
  });

  suite.test('cookie fallback', () => {
    assertEqual(
      auth.extractToken({ cookie: 'a=1; airein_dash_token=cook; b=2' }),
      'cook',
      'cookie'
    );
  });
});

describe('isPublicAuthPath', (suite) => {
  suite.test('login/status/static public; APIs private', () => {
    assertOk(auth.isPublicAuthPath('POST', '/api/auth/login'), 'login');
    assertOk(auth.isPublicAuthPath('GET', '/api/auth/status'), 'status');
    assertOk(auth.isPublicAuthPath('GET', '/'), 'index');
    assertOk(auth.isPublicAuthPath('GET', '/handbook-docs.js'), 'asset');
    assertOk(!auth.isPublicAuthPath('GET', '/api/projects'), 'projects');
    assertOk(!auth.isPublicAuthPath('GET', '/api/health'), 'health');
  });
});

describe('Set-Cookie helpers', (suite) => {
  suite.test('buildAuthCookie includes token and flags', () => {
    const c = auth.buildAuthSetCookie('abc.token', {
      maxAge: 3600,
      secure: true,
    });
    assertOk(c.indexOf('airein_dash_token=abc.token') === 0, 'name');
    assertOk(c.indexOf('HttpOnly') >= 0, 'httpOnly');
    assertOk(c.indexOf('SameSite=Strict') >= 0, 'sameSite');
    assertOk(c.indexOf('Secure') >= 0, 'secure');
    assertOk(c.indexOf('Max-Age=3600') >= 0, 'maxAge');
  });
});

process.exit(printSummary());
