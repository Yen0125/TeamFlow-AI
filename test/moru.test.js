const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');

test('Moru grading through TeamFlow HTTP routes and libSQL', async t => {
  process.env.TURSO_DATABASE_URL = 'file::memory:';
  process.env.TURSO_AUTH_TOKEN = 'local-test';
  process.env.TEAMFLOW_MORU_SECRET = 'test-outbound';
  process.env.MORU_TEAMFLOW_SECRET = 'test-callback';
  const { db, initSchema } = require('../server/db');
  const scheduleInterval = global.setInterval;
  const backgroundTimer = t.mock.method(global, 'setInterval', (...args) => scheduleInterval(...args).unref());
  const handler = require('../server');
  backgroundTimer.mock.restore();
  await initSchema();
  t.after(() => db.client.close());

  const projectId = 'proj_campus_demo';
  const taskId = 'task_001';
  const memberId = 'user_chang_002';
  const leaderId = 'user_lin_001';
  const peerId = 'user_chen_003';
  const now = new Date().toISOString();
  for (const id of [memberId, leaderId, peerId]) {
    await db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)').run(id, id, now, '2099-01-01T00:00:00.000Z');
  }
  await db.prepare('INSERT INTO projects (id, title, created_by, created_at) VALUES (?, ?, ?, ?)')
    .run('other-project', '另一個專題', leaderId, now);
  await db.prepare('INSERT INTO tasks (id, project_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run('other-task', 'other-project', '另一個任務', now, now);

  async function start(server) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    }));
    return 'http://127.0.0.1:' + server.address().port;
  }

  const teamflowUrl = await start(createServer(handler));
  const resultPath = '/api/projects/' + projectId + '/moru-grades';
  const contextPath = '/api/moru/project-context';
  const contextBody = { projectId, memberId, taskId };
  function call(path, token, body) {
    return fetch(teamflowUrl + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  }

  const quote = '我測了三組搜尋條件。';
  let moruCalls = 0;
  let modelCalls = 0;
  let redirectsFollowed = 0;
  let beforeCallback;
  let afterCallback;
  let upstreamMode = 'scored';
  let lastMoruPayload;
  const moruUrl = await start(createServer(async (req, res) => {
    try {
      if (req.url === '/redirect-target') {
        redirectsFollowed++;
        res.writeHead(200).end();
        return;
      }
      moruCalls++;
      assert.equal(req.url, '/api/teamflow-grade');
      assert.equal(req.method, 'POST');
      assert.equal(req.headers.authorization, 'Bearer test-outbound');
      assert.equal(req.headers['content-type'], 'application/json');
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { transcript, ...ids } = JSON.parse(Buffer.concat(chunks));
      lastMoruPayload = { ...ids, transcript };
      assert.equal(ids.memberId, memberId);
      await beforeCallback?.();
      const context = await call(contextPath, 'test-callback', {
        projectId: ids.projectId, memberId: ids.memberId, taskId: ids.taskId
      });
      const result = await context.json();
      if (!context.ok) {
        res.writeHead(context.status, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
        return;
      }
      modelCalls++;
      await afterCallback?.();
      if (upstreamMode === 'redirect') {
        res.writeHead(307, { Location: '/redirect-target' }).end();
        return;
      }
      if ([429, 503, 504].includes(upstreamMode)) {
        res.writeHead(upstreamMode, { 'Content-Type': 'application/json' }).end('{"error":"provider error"}');
        return;
      }
      const insufficient = upstreamMode === 'insufficient_evidence';
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
        ...ids,
        ...(upstreamMode === 'wrong_id' ? { memberId: leaderId } : {}),
        rubricVersion: 'test-v1',
        model: 'test-model',
        maxScore: 100,
        status: insufficient ? 'insufficient_evidence' : 'scored',
        score: insufficient ? null : 60,
        summary: insufficient ? '缺少成果佐證' : '有實測紀錄',
        criteria: ['relevance', 'initiative', 'verification', 'deliverable'].map(id => ({
          id,
          score: insufficient ? 0 : 15,
          reason: '佐證',
          evidence: insufficient ? null : upstreamMode === 'fake_quote' ? '虛構的引文' : quote
        }))
      }));
    } catch (error) {
      res.writeHead(500).end();
      t.diagnostic(String(error));
    }
  }));
  process.env.MORU_BASE_URL = moruUrl;

  function submission(fileName = 'chat.txt', text = '使用者：' + quote + '\n助理：建議新增測試。', task = taskId) {
    return { submissionId: randomUUID(), taskId: task, transcript: { fileName, text } };
  }

  await t.test('authenticates the callback and limits its response to current project context', async () => {
    for (const token of [undefined, 'invalid', 'test-outbound', memberId]) {
      assert.equal((await call(contextPath, token, contextBody)).status, 401);
    }
    const response = await call(contextPath, 'test-callback', contextBody);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const body = await response.json();
    assert.deepEqual(Object.keys(body), ['memberId', 'project', 'task']);
    assert.deepEqual(Object.keys(body.project), ['id', 'name', 'description']);
    assert.equal(body.task.id, taskId);
    assert.ok(body.project.name);
    const unscoped = await call(contextPath, 'test-callback', { ...contextBody, taskId: null });
    assert.equal((await unscoped.json()).task, null);
    assert.equal((await call(contextPath, 'test-callback', { ...contextBody, taskId: 'other-task' })).status, 404);
    assert.equal((await call(resultPath, memberId, { ...submission(), taskId: 'other-task' })).status, 404);
    assert.equal((await call(resultPath, undefined)).status, 401);
    assert.equal(moruCalls, 0);
  });

  let firstGrade;
  await t.test('submits a scoped TXT once during concurrency and returns the saved grade on replay', async () => {
    const entered = Promise.withResolvers();
    const release = Promise.withResolvers();
    beforeCallback = async () => { entered.resolve(); await release.promise; };
    const body = { ...submission(), memberId: leaderId, projectId: 'other-project' };
    const first = call(resultPath, memberId, body);
    try {
      await Promise.race([entered.promise, first.then(() => assert.fail('request never reached Moru'))]);
      const parallel = await call(resultPath, memberId, body);
      assert.equal(parallel.status, 409);
      assert.equal((await parallel.json()).code, 'submission_busy');
    } finally {
      beforeCallback = undefined;
      release.resolve();
    }
    const response = await first;
    assert.equal(response.status, 200);
    firstGrade = await response.json();
    assert.equal(firstGrade.memberId, memberId);
    assert.equal(firstGrade.taskId, taskId);
    assert.equal(firstGrade.score, 60);
    assert.equal(firstGrade.criteria[0].evidence, quote);
    assert.equal(lastMoruPayload.transcript.text, body.transcript.text);
    const replay = await call(resultPath, memberId, body);
    assert.deepEqual(await replay.json(), firstGrade);
    assert.equal(moruCalls, 1);
    const saved = await db.prepare('SELECT * FROM moru_submissions').all();
    assert.equal(saved.length, 1);
    assert.doesNotMatch(JSON.stringify(saved), /chat\.txt|建議新增測試/);
    assert.equal((await call(resultPath, peerId, body)).status, 409);
  });

  await t.test('accepts messages JSON, ChatGPT active-branch exports and Markdown labels', async () => {
    const messages = { messages: [{ role: 'user', content: quote }, { role: 'assistant', content: '收到' }] };
    const mapping = {
      root: { parent: null, message: null },
      u: { parent: 'root', message: { author: { role: 'user' }, content: { parts: [quote] } } }
    };
    for (const body of [
      submission('chat.json', JSON.stringify(messages), null),
      submission('chat.json', JSON.stringify([{ mapping, current_node: 'u' }]), null),
      submission('chat.md', '### You said\r\n' + quote + '\r\n**ChatGPT said:** 收到', null)
    ]) {
      const response = await call(resultPath, memberId, body);
      assert.equal(response.status, 200);
      const grade = await response.json();
      assert.equal(grade.taskId, null);
      assert.equal(grade.criteria[0].evidence, quote);
    }
    assert.equal((await call(resultPath, memberId, submission('chat.json', JSON.stringify([messages, messages])))).status, 400);
    assert.equal((await call(resultPath, memberId, submission('chat.txt', quote))).status, 400);
    assert.equal((await call(resultPath, memberId, submission('chat.txt', 'User:' + '測'.repeat(40_000)))).status, 413);
    const chunked = await fetch(teamflowUrl + resultPath, {
      method: 'POST',
      duplex: 'half',
      headers: { Authorization: 'Bearer ' + memberId, 'Content-Type': 'application/json' },
      body: (async function* () {
        yield Buffer.from('{"padding":"');
        yield Buffer.alloc(256 * 1024, 'a');
        yield Buffer.from('"}');
      })()
    });
    assert.equal(chunked.status, 413);
  });

  await t.test('detects missing, duplicate and malformed service settings before sending a transcript', async () => {
    const originalCalls = moruCalls;
    const originalSecret = process.env.MORU_TEAMFLOW_SECRET;
    try {
      delete process.env.MORU_TEAMFLOW_SECRET;
      let response = await call(resultPath, memberId, submission());
      assert.equal(response.status, 503);
      assert.equal((await response.json()).code, 'moru_configuration_error');
      process.env.MORU_TEAMFLOW_SECRET = process.env.TEAMFLOW_MORU_SECRET;
      response = await call(resultPath, memberId, submission());
      assert.equal((await response.json()).code, 'moru_configuration_error');
      process.env.MORU_TEAMFLOW_SECRET = originalSecret;
      process.env.MORU_BASE_URL = moruUrl + '/api/teamflow-grade';
      response = await call(resultPath, memberId, submission());
      assert.equal((await response.json()).code, 'moru_configuration_error');
      assert.equal(moruCalls, originalCalls);
    } finally {
      process.env.MORU_TEAMFLOW_SECRET = originalSecret;
      process.env.MORU_BASE_URL = moruUrl;
    }
  });

  await t.test('distinguishes insufficient evidence, service errors and invalid results', async () => {
    upstreamMode = 'insufficient_evidence';
    const response = await call(resultPath, memberId, submission());
    assert.equal(response.status, 200);
    const insufficient = await response.json();
    assert.equal(insufficient.status, 'insufficient_evidence');
    assert.equal(insufficient.score, null);

    for (const [mode, status, code] of [
      [429, 429, 'rate_limited'],
      [503, 503, 'moru_upstream_unavailable'],
      [504, 504, 'grading_timeout'],
      ['redirect', 502, 'moru_redirected'],
      ['wrong_id', 502, 'invalid_result'],
      ['fake_quote', 502, 'invalid_result']
    ]) {
      upstreamMode = mode;
      const body = submission();
      const response = await call(resultPath, memberId, body);
      assert.equal(response.status, status);
      assert.equal((await response.json()).code, code);
      if (status === 504) {
        const calls = moruCalls;
        const retry = await call(resultPath, memberId, body);
        assert.equal(retry.status, 409);
        assert.equal(moruCalls, calls);
      }
    }
    upstreamMode = 'scored';
    assert.equal(redirectsFollowed, 0);
  });

  await t.test('reads stored history for the author and leader, and stops grading after revocation', async () => {
    for (const id of [memberId, leaderId]) {
      const response = await call(resultPath, id);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      const { grades } = await response.json();
      assert.equal(grades.length, 5);
      assert.ok(grades.some(grade => grade.submissionId === firstGrade.submissionId && grade.rubricVersion === 'test-v1'));
    }
    assert.deepEqual((await (await call(resultPath, peerId)).json()).grades, []);
    const revoke = () => db.prepare('DELETE FROM project_members WHERE project_id = ? AND user_id = ?').run(projectId, memberId);
    const restore = () => db.prepare('INSERT INTO project_members (project_id, user_id, joined_at) VALUES (?, ?, ?)')
      .run(projectId, memberId, now);
    const lateSubmission = submission();
    afterCallback = revoke;
    const lateResponse = await call(resultPath, memberId, lateSubmission);
    afterCallback = undefined;
    assert.equal(lateResponse.status, 403);
    const lateRecord = await db.prepare('SELECT result_json FROM moru_submissions WHERE submission_id = ?')
      .get(lateSubmission.submissionId);
    assert.equal(lateRecord.result_json, null);
    await restore();

    const calls = modelCalls;
    beforeCallback = revoke;
    const response = await call(resultPath, memberId, submission());
    beforeCallback = undefined;
    assert.equal(response.status, 403);
    assert.equal(modelCalls, calls);
    const outbound = moruCalls;
    assert.equal((await call(resultPath, memberId, submission())).status, 403);
    assert.equal((await call(resultPath, memberId)).status, 403);
    assert.equal((await call(contextPath, 'test-callback', contextBody)).status, 403);
    assert.equal(moruCalls, outbound);
  });
});
