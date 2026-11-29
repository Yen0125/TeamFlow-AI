const { createHash, timingSafeEqual } = require('node:crypto');
const { db, initSchema } = require('./db');

const BODY_LIMIT = 256 * 1024;
const TEXT_LIMIT = 40_000;
const LEASE_MS = 90_000;
const PAGE_SIZE = 20;
const CRITERIA = ['relevance', 'initiative', 'verification', 'deliverable'];
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const SPEAKER = /^\s{0,3}(?:#{1,6}\s+)?\s*(?:\*\*|__)?(?:使用者|用戶|用户|助理|助手|User|Assistant|You said|ChatGPT said)(?:\*\*|__)?(?:\s*[:：]\s*(?:\*\*|__)?|\s*$)/i;

class MoruError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const invalidBody = () => new MoruError(400, 'invalid_request', '請提供有效的 JSON 請求及欄位。');
const tooLarge = () => new MoruError(413, 'too_large', '對話上限為 40,000 個 JavaScript 字元，JSON 請求不得超過 256 KiB。');
const noAccess = () => new MoruError(403, 'project_access_denied', '你已無權存取此專題，或專題不存在。');
const noTask = () => new MoruError(404, 'task_not_found', '找不到此任務，或任務不屬於目前專題。');
const timeout = () => new MoruError(504, 'grading_timeout', 'Moru 評分逾時。請先查看紀錄，稍後再手動重試。');
const invalidResult = () => new MoruError(502, 'invalid_result', 'Moru 回傳的評分資料不符預期，請稍後再試。');

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isId(value) {
  return typeof value === 'string' && value.length <= 128 && value.trim().length > 0;
}

// Read the wire bytes without accessing Vercel's parsed req.body.
async function readBody(req) {
  if (Number(req.headers['content-length']) > BODY_LIMIT) {
    req.resume();
    throw tooLarge();
  }
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    req.resume();
    throw new MoruError(415, 'invalid_content_type', '請使用 application/json。');
  }
  const bytes = await new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      if (size > BODY_LIMIT) return;
      size += chunk.length;
      if (size > BODY_LIMIT) {
        chunks.length = 0;
        reject(tooLarge());
      } else {
        chunks.push(chunk);
      }
    });
    req.once('end', () => {
      if (size <= BODY_LIMIT) resolve(Buffer.concat(chunks, size));
    });
    req.once('error', reject);
  });
  try {
    const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (isObject(body)) return body;
  } catch {
    // Parse errors may include transcript text. Return a fixed message.
  }
  throw invalidBody();
}

function chatGptMessages({ mapping, current_node: currentNode }) {
  if (!isObject(mapping) || typeof currentNode !== 'string') return [];
  const messages = [];
  const visited = new Set();
  let id = currentNode;
  while (id != null) {
    if (typeof id !== 'string' || visited.has(id) || !Object.hasOwn(mapping, id)) return [];
    visited.add(id);
    const node = mapping[id];
    if (!isObject(node)) return [];
    const message = node.message;
    if (['user', 'assistant'].includes(message?.author?.role)) {
      const parts = message.content?.parts;
      if (Array.isArray(parts)) messages.push(parts.filter(part => typeof part === 'string').join('\n'));
    }
    id = node.parent;
  }
  return messages;
}

function transcriptSources({ fileName, text }) {
  if (!/\.json$/i.test(fileName)) {
    let labeled = false;
    for (const line of text.split(/\r\n?|\n/)) {
      const label = line.match(SPEAKER);
      if (label) labeled = true;
      if (labeled && line.slice(label?.[0].length ?? 0).trim()) return [text];
    }
    return [];
  }
  try {
    let conversation = JSON.parse(text);
    if (Array.isArray(conversation) && conversation.length === 1) [conversation] = conversation;
    if (!isObject(conversation)) return [];
    if (Array.isArray(conversation.messages)) {
      return conversation.messages
        .filter(message => ['user', 'assistant'].includes(message?.role) && typeof message.content === 'string')
        .map(message => message.content);
    }
    return chatGptMessages(conversation);
  } catch {
    return [];
  }
}

function readTranscript(transcript) {
  const { fileName, text } = transcript || {};
  if (typeof text !== 'string' || typeof fileName !== 'string' || fileName.length > 200
      || !/\.(txt|md|json)$/i.test(fileName) || /[\\/\x00-\x1f]/.test(fileName)) {
    throw new MoruError(400, 'invalid_transcript', '請選擇有效的 .txt、.md 或 .json 對話檔。檔名上限為 200 字元。');
  }
  if (text.length > TEXT_LIMIT) throw tooLarge();
  const sources = transcriptSources({ fileName, text });
  if (!sources.some(source => source.trim())) {
    throw new MoruError(400, 'invalid_transcript', '找不到有發言者標記的對話。請使用有標記的 TXT／Markdown，或符合格式的單段 JSON。');
  }
  return { transcript: { fileName, text }, sources };
}

function verifyResult(result, ids, sources) {
  if (!isObject(result) || !Object.entries(ids).every(([key, id]) => result[key] === id)) throw invalidResult();
  const { rubricVersion, model, maxScore, status, score, summary, criteria } = result;
  if (typeof rubricVersion !== 'string' || !rubricVersion.trim() || typeof model !== 'string' || !model.trim()
      || maxScore !== 100 || typeof summary !== 'string' || !Array.isArray(criteria) || criteria.length !== CRITERIA.length
      || !['scored', 'insufficient_evidence'].includes(status)
      || (status === 'scored' ? !(Number.isFinite(score) && score >= 0 && score <= maxScore) : score !== null)) {
    throw invalidResult();
  }
  const normalizedSources = sources.map(source => source.replace(/\r\n?/g, '\n'));
  const checkedCriteria = CRITERIA.map(id => {
    const criterion = criteria.find(item => item?.id === id);
    if (!criterion) throw invalidResult();
    const { score, reason, evidence } = criterion;
    if (!Number.isFinite(score) || score < 0 || score > 25 || typeof reason !== 'string'
        || (evidence !== null && (typeof evidence !== 'string' || !evidence.trim()
          || !normalizedSources.some(source => source.includes(evidence.replace(/\r\n?/g, '\n')))))) {
      throw invalidResult();
    }
    return { id, score, reason, evidence };
  });
  return { ...ids, rubricVersion, model, maxScore, status, score, summary, criteria: checkedCriteria };
}

function moruSettings() {
  const base = process.env.MORU_BASE_URL?.trim();
  const secret = process.env.TEAMFLOW_MORU_SECRET?.trim();
  const callbackSecret = process.env.MORU_TEAMFLOW_SECRET?.trim();
  if (!base || !secret || !callbackSecret || secret === callbackSecret) {
    throw new MoruError(503, 'moru_configuration_error', 'TeamFlow 的 Moru 設定不完整。請確認後端已設定 MORU_BASE_URL 及兩把不同的密鑰。');
  }
  let url;
  try {
    url = new URL(base);
  } catch {
    // The validation below handles malformed and missing URLs alike.
  }
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash
      || /\/api\/teamflow-grade\/?$/.test(url.pathname)) {
    throw new MoruError(503, 'moru_configuration_error', 'TeamFlow 的 MORU_BASE_URL 無效。請填 Moru 的基底網址。');
  }
  url.pathname = url.pathname.replace(/\/+$/, '') + '/api/teamflow-grade';
  return { url, secret };
}

function upstreamError(status) {
  if (status >= 300 && status < 400) {
    return new MoruError(502, 'moru_redirected', 'Moru 評分網址發生重新導向。請確認 MORU_BASE_URL 指向可直接使用的 Moru 網址。');
  }
  switch (status) {
    case 400:
    case 415:
    case 422:
      return new MoruError(400, 'moru_invalid_transcript', 'Moru 無法處理此對話格式。');
    case 401:
      return new MoruError(502, 'moru_authentication_failed', 'TeamFlow 無法向 Moru 驗證服務身分。');
    case 403:
    case 404:
      return new MoruError(status, 'moru_context_denied', 'Moru 無法取得此次評分的專題或任務脈絡。');
    case 413:
      return tooLarge();
    case 429:
      return new MoruError(429, 'rate_limited', '已達 Moru 用量限制，請稍後再試。');
    case 408:
    case 504:
      return timeout();
    default:
      return new MoruError(503, 'moru_upstream_unavailable', 'Moru 評分服務回傳錯誤（HTTP ' + status + '）。請查看 Moru 的部署紀錄。');
  }
}

async function requestGrade(settings, payload, deadline) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw timeout();
  const signal = AbortSignal.timeout(remaining);
  let response;
  try {
    response = await fetch(settings.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + settings.secret
      },
      redirect: 'manual',
      signal,
      body: payload
    });
  } catch {
    if (signal.aborted) throw timeout();
    throw new MoruError(503, 'moru_connection_failed', 'TeamFlow 無法連上 Moru 評分服務。請確認 Moru 網址與部署狀態。');
  }
  if (!response.ok) {
    console.warn('[Moru] Upstream HTTP status', response.status);
    await response.body?.cancel().catch(() => {});
    throw upstreamError(response.status);
  }
  try {
    const parts = [];
    let size = 0;
    if (response.body) {
      for await (const part of response.body) {
        size += part.length;
        if (size > BODY_LIMIT) throw invalidResult();
        parts.push(part);
      }
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(parts, size)));
  } catch {
    throw signal.aborted ? timeout() : invalidResult();
  }
}

function contextItem(id, title, description) {
  return { id, name: title.slice(0, 240), description: (description || '').slice(0, 2000) };
}

async function projectContext(req) {
  const expected = process.env.MORU_TEAMFLOW_SECRET?.trim();
  const outgoing = process.env.TEAMFLOW_MORU_SECRET?.trim();
  const authorization = req.headers.authorization;
  const supplied = typeof authorization === 'string' && /^Bearer /i.test(authorization) ? authorization.slice(7) : '';
  // Hash both sides so the constant-time comparison always gets equal-length buffers.
  const hash = value => createHash('sha256').update(value).digest();
  const matches = timingSafeEqual(hash(supplied), hash(expected || ''));
  if (!expected || expected === outgoing || !matches) {
    throw new MoruError(401, 'invalid_service_credentials', 'Moru 服務憑證無效。');
  }
  const { projectId, memberId, taskId = null } = await readBody(req);
  if (!isId(projectId) || !isId(memberId) || (taskId !== null && !isId(taskId))) throw invalidBody();
  const context = await db.prepare(`
    SELECT p.title AS project_title, p.description AS project_description,
           t.id AS task_id, t.title AS task_title, t.description AS task_description
    FROM projects p
    JOIN project_members m ON m.project_id = p.id AND m.user_id = ?
    LEFT JOIN tasks t ON t.project_id = p.id AND t.id = ?
    WHERE p.id = ?
  `).get(memberId, taskId, projectId);
  if (!context) throw noAccess();
  if (taskId !== null && context.task_id === null) throw noTask();
  return {
    memberId,
    project: contextItem(projectId, context.project_title, context.project_description),
    task: taskId === null ? null : contextItem(taskId, context.task_title, context.task_description)
  };
}

function storedGrade(row) {
  return { ...JSON.parse(row.result_json), gradedAt: row.graded_at };
}

async function listGrades(projectId, memberId, cursor) {
  if (cursor !== null && (!/^[1-9]\d*$/.test(cursor) || !Number.isSafeInteger(Number(cursor)))) throw invalidBody();
  await initSchema();
  const before = cursor === null ? null : Number(cursor);
  const rows = await db.prepare(`
    SELECT s.rowid AS cursor, s.result_json, s.graded_at
    FROM moru_submissions s
    JOIN projects p ON p.id = s.project_id
    JOIN project_members m ON m.project_id = s.project_id AND m.user_id = ?
    WHERE s.project_id = ? AND (s.member_id = m.user_id OR p.created_by = m.user_id)
      AND s.result_json IS NOT NULL AND (? IS NULL OR s.rowid < ?)
    ORDER BY s.rowid DESC LIMIT ?
  `).all(memberId, projectId, before, before, PAGE_SIZE + 1);
  const page = rows.slice(0, PAGE_SIZE);
  return {
    grades: page.map(storedGrade),
    nextCursor: rows.length > PAGE_SIZE ? String(page[page.length - 1].cursor) : null
  };
}

function findSubmission(submissionId, projectId, memberId) {
  return db.prepare(`
    SELECT s.project_id, s.member_id, s.task_id, s.result_json, s.graded_at
    FROM moru_submissions s JOIN project_members m ON m.project_id = ? AND m.user_id = ?
    WHERE s.submission_id = ?
  `).get(projectId, memberId, submissionId);
}

function checkSubmission(row, projectId, memberId, taskId) {
  if (row.project_id !== projectId || row.member_id !== memberId || row.task_id !== taskId) {
    throw new MoruError(409, 'submission_conflict', '此提交識別碼已使用。請重新選擇檔案以建立新提交。');
  }
  return row.result_json === null ? null : storedGrade(row);
}

async function submitGrade(req, projectId, memberId, deadline) {
  const body = await readBody(req);
  const { taskId = null } = body;
  if (typeof body.submissionId !== 'string' || !UUID.test(body.submissionId)
      || (taskId !== null && !isId(taskId))) throw invalidBody();
  const submissionId = body.submissionId.toLowerCase();
  await initSchema();
  if (taskId !== null && !await db.prepare('SELECT 1 FROM tasks WHERE project_id = ? AND id = ?').get(projectId, taskId)) {
    throw noTask();
  }

  const existing = await findSubmission(submissionId, projectId, memberId);
  const previousGrade = existing && checkSubmission(existing, projectId, memberId, taskId);
  if (previousGrade) return previousGrade;

  const { transcript, sources } = readTranscript(body.transcript);
  const ids = { submissionId, projectId, memberId, taskId };
  const payload = JSON.stringify({ ...ids, transcript });
  if (Buffer.byteLength(payload) > BODY_LIMIT) throw tooLarge();
  const settings = moruSettings();
  const now = Date.now();
  const leaseUntil = now + LEASE_MS;
  const claim = await db.prepare(`
    INSERT INTO moru_submissions (submission_id, project_id, member_id, task_id, lease_until)
    SELECT ?, ?, ?, ?, ?
    WHERE EXISTS (SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?)
    ON CONFLICT (submission_id) DO UPDATE SET lease_until = excluded.lease_until
    WHERE moru_submissions.project_id = excluded.project_id AND moru_submissions.member_id = excluded.member_id
      AND moru_submissions.task_id IS excluded.task_id
      AND moru_submissions.result_json IS NULL AND moru_submissions.lease_until <= ?
  `).run(submissionId, projectId, memberId, taskId, leaseUntil, projectId, memberId, now);
  if (!claim.changes) {
    const row = await findSubmission(submissionId, projectId, memberId);
    if (!row) throw noAccess();
    const grade = checkSubmission(row, projectId, memberId, taskId);
    if (grade) return grade;
    throw new MoruError(409, 'submission_busy', '此提交正在處理。請先查看紀錄，稍後再試。');
  }

  try {
    const result = verifyResult(await requestGrade(settings, payload, deadline), ids, sources);
    const gradedAt = new Date().toISOString();
    const saved = await db.prepare(`
      UPDATE moru_submissions SET result_json = ?, graded_at = ?
      WHERE submission_id = ? AND lease_until = ? AND result_json IS NULL
        AND EXISTS (SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?)
        AND (? IS NULL OR EXISTS (SELECT 1 FROM tasks WHERE project_id = ? AND id = ?))
    `).run(JSON.stringify(result), gradedAt, submissionId, leaseUntil, projectId, memberId, taskId, projectId, taskId);
    if (!saved.changes) {
      if (taskId !== null && !await db.prepare('SELECT 1 FROM tasks WHERE project_id = ? AND id = ?').get(projectId, taskId)) {
        throw noTask();
      }
      throw noAccess();
    }
    return { ...result, gradedAt };
  } catch (error) {
    // An upstream timeout or transport failure can leave Moru working. Let the lease expire.
    if (error instanceof MoruError && !['grading_timeout', 'moru_connection_failed', 'moru_upstream_unavailable'].includes(error.code)) {
      await db.prepare('UPDATE moru_submissions SET lease_until = 0 WHERE submission_id = ? AND lease_until = ? AND result_json IS NULL')
        .run(submissionId, leaseUntil);
    }
    throw error;
  }
}

module.exports = { MoruError, isId, projectContext, listGrades, submitGrade, noAccess };
