const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { createServer } = require('node:http');
const { once } = require('node:events');

test('schema upgrades and project hot paths', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'teamflow-project-test-'));
  process.env.TURSO_DATABASE_URL = pathToFileURL(join(directory, 'test.db')).href;
  process.env.TURSO_AUTH_TOKEN = 'local-test';
  const modulePath = require.resolve('../server/db');
  const connections = [];
  function newInstance() {
    delete require.cache[modulePath];
    const instance = require(modulePath);
    connections.push(instance.db.client);
    return instance;
  }
  t.after(async () => {
    for (const client of connections) client.close();
    await rm(directory, { recursive: true, force: true });
  });
  const first = newInstance();
  const second = newInstance();
  await Promise.all([first.initSchema(), second.initSchema()]);
  assert.equal((await second.db.prepare('SELECT COUNT(*) AS n FROM users').get()).n, 3);
  process.env.TURSO_DATABASE_URL = 'file::memory:';

  await t.test('failed upgrade rolls back and the same instance can retry', async () => {
    const legacy = newInstance();
    const { db } = legacy;
    await db.exec(`
      CREATE TABLE users (id TEXT PRIMARY KEY, google_sub TEXT, password_hash TEXT);
      INSERT INTO users VALUES ('a', 'duplicate', ''), ('b', 'duplicate', '');
    `);
    await assert.rejects(legacy.initSchema(), /unique/i);
    assert.ok(!(await db.prepare("SELECT name FROM pragma_table_info('users') WHERE name = 'password_enabled'").get()));
    await db.exec('UPDATE users SET google_sub = NULL');
    await legacy.initSchema();
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM users WHERE password_enabled = 1').get()).n, 2);
  });

  const apiInstance = newInstance();
  await apiInstance.initSchema();
  const apiDb = apiInstance.db;
  const schedule = global.setInterval;
  const mock = t.mock.method(global, 'setInterval', (...args) => schedule(...args).unref());
  const server = createServer(require('../server'));
  mock.mock.restore();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  const leader = 'user_lin_001', member = 'user_chang_002', other = 'user_chen_003';
  const project = 'proj_campus_demo';
  await apiDb.prepare("INSERT INTO users (id,name,email,password_hash,created_at) VALUES ('empty','empty','empty@example.test','','now')").run();
  for (const id of [leader, member, 'empty']) {
    await apiDb.prepare("INSERT INTO sessions VALUES (?, ?, 'now', '2099-01-01')").run(id, id);
  }
  async function request(path, user, body) {
    return fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: 'Bearer ' + user, 'content-type': 'application/json' },
      body: body && JSON.stringify(body)
    });
  }
  await t.test('summaries and detail retain membership and personal contribution scope', async () => {
    assert.deepEqual((await (await request('/projects', 'empty')).json()).projects, []);
    assert.equal((await request('/projects/' + project, 'empty')).status, 403);
    const [summary] = (await (await request('/projects', member)).json()).projects;
    assert.equal(summary.taskCount, 1);
    assert.deepEqual(summary.tasks, []);
    for (const id of [leader, member]) {
      await apiDb.prepare('INSERT INTO invisible_contributions (id, project_id, user_id, hours, category, date) VALUES (?, ?, ?, 1, ?, ?)').run(id, project, id, 'test', '2026-01-01');
    }
    const detail = (await (await request('/projects/' + project, member)).json()).project;
    assert.deepEqual(detail.invisibleContributions.map(item => item.memberId), [member]);
  });

  const comments = '/tasks/task_001/comments';
  await t.test('simultaneous comments append once with deduplicated notifications', async () => {
    const results = await Promise.all([
      request(comments, member, { text: '@lin hi', mentions: [leader, other, member] }),
      request(comments, leader, { text: 'attached', attachment: { name: 'notes', data: 'x'.repeat(1024) } })
    ]);
    assert.deepEqual(results.map(res => res.status), [201, 201]);
    const row = await apiDb.prepare('SELECT comments_json, activities_json FROM tasks WHERE id = ?').get('task_001');
    const saved = JSON.parse(row.comments_json);
    assert.equal(saved.length, 3);
    assert.equal(saved.find(c => c.text === 'attached').attachment.data.length, 1024);
    assert.equal(JSON.parse(row.activities_json).length, 2);
    const recipients = await apiDb.prepare('SELECT user_id FROM notifications ORDER BY user_id').all();
    assert.deepEqual(recipients.map(r => r.user_id), [other, leader].sort());
  });

  await t.test('notification failure rolls back the comment and activity', async () => {
    const history = apiDb.prepare("SELECT comments_json, activities_json FROM tasks WHERE id = 'task_001'");
    const before = await history.get();
    await apiDb.exec("CREATE TRIGGER fail_notification BEFORE INSERT ON notifications BEGIN SELECT RAISE(ABORT, 'test failure'); END;");
    assert.equal((await request(comments, member, { text: 'rollback' })).status, 500);
    assert.deepEqual(await history.get(), before);
  });
});
