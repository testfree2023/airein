#!/usr/bin/env node
/**
 * Test: plan/project notes HTTP handlers on dashboard server.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  assertEqual, assertOk, printSummary, projectRoot,
} = require('../../test/helpers');

const SERVER_PATH = path.join(projectRoot(), 'dashboard', 'server.js');

function mockRes() {
  let _body = '';
  let _status = 0;
  return {
    setHeader() {},
    writeHead(status) { _status = status; },
    end(data) { _body = data || ''; },
    get status() { return _status; },
    get json() { try { return JSON.parse(_body); } catch { return _body; } },
  };
}

function mockReq(body) {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    on(event, fn) {
      if (event === 'data' && body) fn(Buffer.from(JSON.stringify(body)));
      if (event === 'end') fn();
    },
  };
}

async function main() {
  console.log('\nDashboard notes HTTP handlers');
  const mod = require(SERVER_PATH);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-notes-http-'));
  const planDir = path.join(dir, 'docs', 'plans', 'P001-test-plan');
  fs.mkdirSync(planDir, { recursive: true });
  fs.writeFileSync(path.join(planDir, 'requirements.md'), '# Req\n');

  const getRes = mockRes();
  mod.handleGetPlanNotes(dir, 'P001-test-plan', 'requirements', getRes);
  assertEqual(getRes.status, 200, 'plan get 200');
  assertEqual(getRes.json.notes.length, 0, 'plan empty');

  const postRes = mockRes();
  await mod.handleAddPlanNotes(dir, 'P001-test-plan', 'requirements', mockReq({
    quote: 'Req',
    body: 'please expand',
  }), postRes);
  assertEqual(postRes.status, 200, 'plan post 200');
  assertOk(postRes.json.ok, 'plan ok');
  assertEqual(postRes.json.notes.length, 1, 'plan one note');

  const again = mockRes();
  mod.handleGetPlanNotes(dir, 'P001-test-plan', 'requirements', again);
  assertEqual(again.json.notes[0].body, 'please expand', 'plan persisted');

  const bad = mockRes();
  mod.handleGetPlanNotes('/tmp', '../x', 'requirements', bad);
  assertEqual(bad.status, 400, 'bad plan id');

  fs.mkdirSync(path.join(dir, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'docs', 'design.md'), '# Design\n');
  const projPost = mockRes();
  await mod.handleAddProjectDocNotes(dir, 'docs/design.md', mockReq({
    quote: 'Design',
    body: 'clarify scope',
  }), projPost);
  assertEqual(projPost.status, 200, 'project post 200');

  const projGet = mockRes();
  mod.handleGetProjectDocNotes(dir, 'docs/design.md', projGet);
  assertEqual(projGet.status, 200, 'project get 200');
  assertEqual(projGet.json.notes[0].body, 'clarify scope', 'project persisted');
}

main()
  .then(() => process.exit(printSummary()))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });