const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { createServer } = require('node:http');
const { once } = require('node:events');

test('Moru account authorization and current project permissions', async t => {
  const callback = 'https://moru.example.test/api/teamflow/callback';
  const moruSecret = 'b'.repeat(64);
  const teamFlowSecret = 'a'.repeat(64);
  Object.assign(process.env, {
    TURSO_DATABASE_URL: 'file::memory:',
    TURSO_AUTH_TOKEN: 'local-test',
    MORU_LINK_REDIRECT_URI: callback,
    MORU_TEAMFLOW_SECRET: moruSecret,
    TEAMFLOW_MORU_SECRET: teamFlowSecret
  });

  const scheduleInterval = global.setInterval;
  const backgroundTimer = t.mock.method(global, 'setInterval', (...args) => scheduleInterval(...args).unref());
  const handler = require('../server');
  backgroundTimer.mock.restore();
  const { db, initSchema } = require('../server/db');
  await initSchema();
  t.after(() => db.client.close());

  const member = 'user_chang_002';
  const leader = 'user_lin_001';
  const memberEmail = 'chang@teamflow.app';
  const leaderEmail = 'lin@teamflow.app';
  const project = 'proj_campus_demo';
  for (const id of [member, leader]) {
    await db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)').run(id, id, new Date().toISOString(), '2099-01-01T00:00:00.000Z');
  }

  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/moru';
  const authorizePath = '/link/authorize';
  const exchangePath = '/link/exchange';
  const verifier = randomBytes(32).toString('base64url');
  const state = randomBytes(32).toString('base64url');
  const request = {
    redirectUri: callback,
    state,
    codeChallenge: createHash('sha256').update(verifier).digest('base64url'),
    approve: true
  };

  async function post(path, token, body) {
    const res = await fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: JSON.stringify(body)
    });
    assert.equal(res.headers.get('cache-control'), 'no-store');
    return { status: res.status, data: await res.json() };
  }

  const approve = async user => {
    const result = await post(authorizePath, user, { ...request, memberId: 'untrusted' });
    assert.equal(result.status, 200);
    const url = new URL(result.data.redirectUrl);
    assert.equal(url.origin + url.pathname, callback);
    assert.equal(url.searchParams.get('state'), state);
    return url.searchParams.get('code');
  };

  await t.test('requires a TeamFlow user and enforces exact callback allowlist and consent', async () => {
    assert.equal((await post(authorizePath, undefined, request)).status, 401);
    assert.equal((await post(authorizePath, moruSecret, request)).status, 401);
    for (const redirectUri of [callback + '/', callback + '?target=other', 'https://moru.example.test.evil/api/teamflow/callback']) {
      const invalid = await post(authorizePath, member, { ...request, redirectUri });
      assert.equal(invalid.status, 400);
      assert.equal(invalid.data.code, 'invalid_redirect_uri');
    }
    assert.equal((await post(authorizePath, member, { ...request, codeChallenge: 'invalid' })).status, 400);
    const denied = await post(authorizePath, member, { ...request, approve: false });
    const url = new URL(denied.data.redirectUrl);
    assert.equal(url.searchParams.get('state'), state);
    assert.equal(url.searchParams.get('error'), 'access_denied');
    assert.equal(url.searchParams.has('code'), false);
    assert.equal((await post('/projects', moruSecret, { memberId: member })).data.code, 'account_not_linked');
  });

  await t.test('binds the signed-in account, verifies PKCE and consumes each code once across concurrent requests', async () => {
    const code = await approve(member);
    const exchange = { code, codeVerifier: verifier, redirectUri: callback, moruEmail: ' CHANG@TeamFlow.app ' };
    assert.equal((await post(exchangePath, teamFlowSecret, exchange)).status, 401);
    assert.equal((await post(exchangePath, moruSecret, { ...exchange, codeVerifier: 'z'.repeat(43) })).data.code, 'invalid_grant');
    const results = await Promise.all([post(exchangePath, moruSecret, exchange), post(exchangePath, moruSecret, exchange)]);
    assert.deepEqual(results.map(result => result.status).sort(), [200, 400]);
    assert.deepEqual(results.find(result => result.status === 200).data, { memberId: member });
    assert.equal((await post(exchangePath, moruSecret, exchange)).data.code, 'invalid_grant');

    const expired = await approve(member);
    await db.prepare('UPDATE moru_link_codes SET expires_at = 0').run();
    assert.equal((await post(exchangePath, moruSecret, { ...exchange, code: expired })).data.code, 'invalid_grant');
  });

  await t.test('requires the authenticated Moru email to match the TeamFlow account', async () => {
    const code = await approve(leader);
    const input = { code, codeVerifier: verifier, redirectUri: callback };
    assert.equal((await post(exchangePath, moruSecret, input)).data.code, 'moru_email_required');
    const mismatch = await post(exchangePath, moruSecret, { ...input, moruEmail: memberEmail });
    assert.equal(mismatch.status, 403);
    assert.equal(mismatch.data.code, 'email_mismatch');
    assert.equal((await post('/projects', moruSecret, { memberId: leader })).data.code, 'account_not_linked');
    assert.equal((await post(exchangePath, moruSecret, { ...input, moruEmail: leaderEmail })).data.code, 'invalid_grant');
  });

  await t.test('lists only current memberships and retains live access checks for individual projects', async () => {
    assert.equal((await post('/projects', teamFlowSecret, { memberId: member })).status, 401);
    assert.equal((await post('/projects', moruSecret, { memberId: leader })).status, 403);
    const membership = await post('/projects', moruSecret, { memberId: member });
    assert.equal(membership.status, 200);
    const listed = membership.data.projects.find(item => item.id === project);
    assert.ok(listed);
    assert.deepEqual(Object.keys(listed), ['id', 'name', 'status', 'isLeader']);
    assert.equal(listed.isLeader, false);
    const code = await approve(leader);
    await post(exchangePath, moruSecret, { code, codeVerifier: verifier, redirectUri: callback, moruEmail: leaderEmail });
    const leadership = await post('/projects', moruSecret, { memberId: leader });
    assert.equal(leadership.data.projects.find(item => item.id === project).isLeader, true);

    const context = { memberId: member, projectId: project, taskId: null };
    assert.equal((await post('/project-context', moruSecret, context)).status, 200);
    await db.prepare('DELETE FROM project_members WHERE project_id = ? AND user_id = ?').run(project, member);
    assert.deepEqual((await post('/projects', moruSecret, { memberId: member })).data, { projects: [] });
    assert.equal((await post('/project-context', moruSecret, context)).status, 403);
  });

  await t.test('accepts only authorized Moru grades and saves them in the same project history', async () => {
    process.env.GEMINI_API_KEY = 'local-gemini-test-key';
    const fetchHttp = global.fetch;
    let modelCalls = 0;
    const quote = 'I reproduced the search issue and added a regression test.';
    t.mock.method(global, 'fetch', async (url, options) => {
      if (new URL(url).hostname !== 'generativelanguage.googleapis.com') return fetchHttp(url, options);
      modelCalls++;
      const input = JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);
      assert.equal(input.task, null);
      assert.deepEqual(input.transcript, [{ role: 'user', content: quote }]);
      const result = {
        summary: 'Verified search test',
        criteria: ['relevance', 'initiative', 'verification', 'deliverable'].map(id => ({ id, score: 20, reason: 'Direct evidence', evidence: quote }))
      };
      return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(result) }] } }] });
    });
    const path = '/conversation-grades';
    const body = {
      submissionId: randomUUID(), projectId: project, memberId: leader, taskId: 'ignored',
      transcript: { fileName: 'moru-conversation.json', text: JSON.stringify({ messages: [{ role: 'user', content: quote }] }) }
    };
    assert.equal((await post(path, teamFlowSecret, body)).status, 401);
    assert.equal((await post(path, moruSecret, { ...body, memberId: member })).status, 403);
    assert.equal((await post(path, moruSecret, { ...body, memberId: 'user_chen_003' })).status, 403);
    assert.equal(modelCalls, 0);
    const saved = await post(path, moruSecret, body);
    assert.equal(saved.status, 200);
    assert.equal(saved.data.score, 80);
    assert.equal(saved.data.taskId, null);
    assert.deepEqual(await post(path, moruSecret, body), saved);
    assert.equal(modelCalls, 1);
    const historyUrl = base.slice(0, -'/moru'.length) + '/projects/' + project + '/conversation-grades';
    const history = await fetch(historyUrl, { headers: { Authorization: 'Bearer ' + leader } });
    assert.equal(history.status, 200);
    assert.deepEqual((await history.json()).grades, [saved.data]);
  });

  await t.test('revokes a bound account, invalidates old codes, and ignores duplicate revocations after relinking', async () => {
    const path = '/link/revoke';
    const data = { operationId: randomUUID(), memberId: leader };
    const context = { memberId: leader, projectId: project, taskId: null };
    const priorCode = await approve(leader);
    assert.equal((await post(path, teamFlowSecret, data)).status, 401);
    const revoke = await post(path, moruSecret, data);
    assert.deepEqual(revoke, { status: 200, data: { unlinked: true } });
    assert.equal((await post('/projects', moruSecret, { memberId: leader })).status, 403);
    assert.equal((await post('/project-context', moruSecret, context)).status, 403);
    assert.equal((await post(exchangePath, moruSecret, { code: priorCode, codeVerifier: verifier, redirectUri: callback, moruEmail: leaderEmail })).status, 400);
    const freshCode = await approve(leader);
    assert.equal((await post(exchangePath, moruSecret, { code: freshCode, codeVerifier: verifier, redirectUri: callback, moruEmail: leaderEmail })).status, 200);
    assert.deepEqual(await post(path, moruSecret, data), revoke);
    assert.equal((await post('/project-context', moruSecret, context)).status, 200);
    assert.equal((await db.prepare('SELECT COUNT(*) AS total FROM moru_submissions WHERE member_id = ?').get(leader)).total, 1);
  });

  await t.test('lets TeamFlow users revoke only their own Moru access and preserves their grades', async () => {
    const url = base.slice(0, -'/moru'.length) + '/profile/moru-link';
    const profile = async (method, token, body) => {
      const res = await fetch(url, {
        method,
        headers: {
          ...(token && { Authorization: 'Bearer ' + token }),
          ...(body && { 'Content-Type': 'application/json' })
        },
        body: body && JSON.stringify(body)
      });
      assert.equal(res.headers.get('cache-control'), 'no-store');
      return { status: res.status, data: await res.json() };
    };
    assert.equal((await profile('GET')).status, 401);
    assert.equal((await profile('DELETE', moruSecret)).status, 401);
    assert.equal((await profile('POST', leader)).status, 405);
    assert.deepEqual(await profile('GET', leader), { status: 200, data: { linked: true, pending: false } });

    const priorCode = await approve(leader);
    assert.deepEqual((await profile('GET', leader)).data, { linked: true, pending: true });
    assert.equal((await profile('DELETE', member, { memberId: leader })).status, 200);
    assert.equal((await profile('GET', leader)).data.linked, true);
    const revoked = { status: 200, data: { linked: false, pending: false } };
    assert.deepEqual(await profile('DELETE', leader), revoked);
    assert.deepEqual(await profile('DELETE', leader), revoked);
    assert.deepEqual(await profile('GET', leader), revoked);
    assert.equal((await post(exchangePath, moruSecret, { code: priorCode, codeVerifier: verifier, redirectUri: callback, moruEmail: leaderEmail })).status, 400);
    assert.equal((await post('/projects', moruSecret, { memberId: leader })).status, 403);
    assert.equal((await post('/project-context', moruSecret, { memberId: leader, projectId: project, taskId: null })).status, 403);
    assert.equal((await post('/conversation-grades', moruSecret, { memberId: leader, projectId: project, submissionId: randomUUID() })).status, 403);
    const historyUrl = base.slice(0, -'/moru'.length) + '/projects/' + project + '/conversation-grades';
    const history = await fetch(historyUrl, { headers: { Authorization: 'Bearer ' + leader } });
    assert.equal(history.status, 200);
    assert.equal((await history.json()).grades.length, 1);

    const freshCode = await approve(leader);
    assert.deepEqual((await profile('GET', leader)).data, { linked: false, pending: true });
    assert.equal((await post(exchangePath, moruSecret, { code: freshCode, codeVerifier: verifier, redirectUri: callback, moruEmail: leaderEmail })).status, 200);
    assert.equal((await profile('GET', leader)).data.linked, true);
  });
});
