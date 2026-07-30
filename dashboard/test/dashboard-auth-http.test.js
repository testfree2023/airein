#!/usr/bin/env node
/**
 * HTTP-level auth gate tests against dashboard handler (async main).
 */
'use strict';

const path = require('path');
const {
  assertEqual, assertOk, printSummary, projectRoot,
} = require('../../test/helpers');

const SERVER_PATH = path.join(projectRoot(), 'dashboard', 'server.js');

function mockReq(method, urlPath, body, headers) {
  const { URL } = require('url');
  const parsed = new URL(urlPath, 'http://localhost');
  return {
    method,
    url: parsed.pathname + parsed.search,
    headers: Object.assign({ host: 'localhost', 'content-type': 'application/json' }, headers || {}),
    on(event, fn) {
      if (event === 'data' && body) fn(Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)));
      if (event === 'end') fn();
    }
  };
}

function mockRes() {
  let _body = '';
  let _headers = {};
  let _statusCode = 0;
  return {
    setHeader(k, v) { _headers[k] = v; },
    writeHead(status, headers) {
      _statusCode = status;
      if (headers) Object.assign(_headers, headers);
    },
    end(data) { _body = data || ''; },
    get body() { return _body; },
    get json() { try { return JSON.parse(_body); } catch { return _body; } },
    get status() { return _statusCode; },
    get headers() { return _headers; }
  };
}

async function call(handler, method, urlPath, body, headers) {
  const req = mockReq(method, urlPath, body, headers);
  const res = mockRes();
  await handler(req, res);
  return res;
}

async function main() {
  console.log('\nDashboard auth HTTP gate');

  delete process.env.DASHBOARD_AUTH;
  delete process.env.DASHBOARD_AUTH;
  delete process.env.DASHBOARD_AUTH_PASSWORD;
  delete process.env.DASHBOARD_AUTH_SECRET;
  const { handler } = require(SERVER_PATH);

  let res = await call(handler, 'GET', '/api/projects');
  assertEqual(res.status, 200, 'open when auth off');

  process.env.DASHBOARD_AUTH = '1';
  process.env.DASHBOARD_AUTH_PASSWORD = 'unit-test-pass';
  process.env.DASHBOARD_AUTH_SECRET = 'unit-test-secret-key-32b!!!!';

  const denied = await call(handler, 'GET', '/api/projects');
  assertEqual(denied.status, 401, 'denied without token');

  const status = await call(handler, 'GET', '/api/auth/status');
  assertEqual(status.status, 200, 'status public');
  assertEqual(status.json.enabled, true, 'enabled flag');
  assertEqual(status.json.authenticated, false, 'not authed yet');

  const bad = await call(handler, 'POST', '/api/auth/login', { password: 'nope' });
  assertEqual(bad.status, 401, 'bad password rejected');

  const login = await call(handler, 'POST', '/api/auth/login', { password: 'unit-test-pass' });
  assertEqual(login.status, 200, 'login ok');
  assertOk(login.json.token, 'token in body');
  assertOk(String(login.headers['Set-Cookie'] || '').indexOf('airein_dash_token=') === 0, 'Set-Cookie');

  const ok = await call(handler, 'GET', '/api/projects', null, {
    authorization: 'Bearer ' + login.json.token,
  });
  assertEqual(ok.status, 200, 'bearer unlocks projects');

  delete process.env.DASHBOARD_AUTH_PASSWORD;
  delete process.env.DASHBOARD_AUTH_SECRET;
}

main()
  .then(() => process.exit(printSummary()))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
