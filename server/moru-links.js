const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { db, initSchema } = require('./db');
const { GradeError, isId } = require('./conversation-grades');

const CODE_LIFETIME_MS = 5 * 60_000;
const BASE64URL_32 = /^[A-Za-z0-9_-]{43}$/;
const STATE = /^[A-Za-z0-9_-]{32,128}$/;
const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;
const digest = (value, encoding) => createHash('sha256').update(value).digest(encoding);
const isMatch = (pattern, value) => typeof value === 'string' && pattern.test(value);

function redirectFor(redirectUri) {
  const configured = process.env.MORU_LINK_REDIRECT_URI?.trim();
  const url = configured ? URL.parse(configured) : null;
  const loopback = url && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (!url || (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback))
      || url.username || url.password || url.search || url.hash) {
    throw new GradeError(503, 'link_unavailable', 'TeamFlow 尚未設定 Moru 帳號綁定。');
  }
  if (redirectUri !== configured) {
    throw new GradeError(400, 'invalid_redirect_uri', 'Moru 回跳網址與 TeamFlow 的設定不符。');
  }
  return url;
}

async function authorize(memberId, { redirectUri, state, codeChallenge, approve }) {
  const redirect = redirectFor(redirectUri);
  if (!isMatch(STATE, state) || !isMatch(BASE64URL_32, codeChallenge) || typeof approve !== 'boolean') {
    throw new GradeError(400, 'invalid_request', 'Moru 授權請求無效，請從 Moru 重新開始。');
  }
  redirect.searchParams.set('state', state);
  if (!approve) {
    redirect.searchParams.set('error', 'access_denied');
    return { redirectUrl: redirect.toString() };
  }

  const code = randomBytes(32).toString('base64url');
  const now = Date.now();
  await initSchema();
  await db.batch([
    { sql: 'DELETE FROM moru_link_codes WHERE expires_at <= ?', args: [now] },
    {
      sql: 'INSERT INTO moru_link_codes (code_hash, member_id, code_challenge, redirect_uri, expires_at) VALUES (?, ?, ?, ?, ?)',
      args: [digest(code, 'hex'), memberId, codeChallenge, redirectUri, now + CODE_LIFETIME_MS]
    }
  ]);
  redirect.searchParams.set('code', code);
  return { redirectUrl: redirect.toString() };
}

async function exchange({ code, codeVerifier, redirectUri, moruEmail }) {
  redirectFor(redirectUri);
  if (!isMatch(BASE64URL_32, code) || !isMatch(VERIFIER, codeVerifier)) {
    throw new GradeError(400, 'invalid_grant', '授權碼無效、已使用或已過期。');
  }
  const email = typeof moruEmail === 'string' ? moruEmail.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email)) {
    throw new GradeError(400, 'moru_email_required', '請使用有已驗證電子郵件的 Moru 帳號。');
  }

  await initSchema();
  const condition = 'code_hash = ? AND code_challenge = ? AND redirect_uri = ? AND expires_at > ?';
  const matchingEmail = 'EXISTS (SELECT 1 FROM users WHERE users.id = moru_link_codes.member_id AND LOWER(TRIM(users.email)) = ?)';
  const args = [digest(code, 'hex'), digest(codeVerifier, 'base64url'), redirectUri, Date.now()];
  // A valid code is consumed even if the accounts do not match. Only matching accounts are linked.
  const [, consumed] = await db.batch([
    {
      sql: 'INSERT INTO moru_account_links (member_id) SELECT member_id FROM moru_link_codes WHERE ' + condition
        + ' AND ' + matchingEmail + ' ON CONFLICT(member_id) DO NOTHING',
      args: [...args, email]
    },
    {
      sql: 'DELETE FROM moru_link_codes WHERE ' + condition + ' RETURNING member_id, ' + matchingEmail + ' AS email_matches',
      args: [...args, email]
    }
  ]);
  const grant = consumed.rows[0];
  if (!grant) throw new GradeError(400, 'invalid_grant', '授權碼無效、已使用或已過期。');
  if (!grant.email_matches) throw new GradeError(403, 'email_mismatch', 'Moru 與 TeamFlow 的登入 Email 必須相同。');
  return { memberId: grant.member_id };
}

async function listProjects({ memberId }) {
  if (!isId(memberId)) throw new GradeError(400, 'invalid_request', '成員識別碼無效。');
  await initSchema();
  const rows = await db.prepare(`
    SELECT p.id, p.title, p.status, p.created_by
    FROM moru_account_links l
    LEFT JOIN project_members m ON m.user_id = l.member_id
    LEFT JOIN projects p ON p.id = m.project_id
    WHERE l.member_id = ?
    ORDER BY p.title, p.id
  `).all(memberId);
  if (!rows.length) throw new GradeError(403, 'account_not_linked', '此 TeamFlow 帳號尚未授權 Moru。');
  return {
    projects: rows.filter(row => row.id).map(row => ({
      id: row.id,
      name: row.title,
      status: row.status || 'active',
      isLeader: row.created_by === memberId
    }))
  };
}

async function getLinkStatus(memberId) {
  await initSchema();
  const status = await db.prepare(
    'SELECT EXISTS (SELECT 1 FROM moru_account_links WHERE member_id = ?) AS linked,'
    + ' EXISTS (SELECT 1 FROM moru_link_codes WHERE member_id = ? AND expires_at > ?) AS pending'
  ).get(memberId, memberId, Date.now());
  return { linked: Boolean(status.linked), pending: Boolean(status.pending) };
}

function unlinkStatements(memberId) {
  return [
    { sql: 'DELETE FROM moru_link_codes WHERE member_id = ?', args: [memberId] },
    { sql: 'DELETE FROM moru_account_links WHERE member_id = ?', args: [memberId] }
  ];
}

async function revokeOwnLink(memberId) {
  await initSchema();
  await db.batch(unlinkStatements(memberId));
  return { linked: false, pending: false };
}

async function revoke({ memberId, operationId }) {
  if (!isId(memberId) || typeof operationId !== 'string' ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(operationId)) {
    throw new GradeError(400, 'invalid_request', '解除綁定的識別碼無效。');
  }
  await initSchema();
  const token = randomUUID();
  const claimed = 'EXISTS (SELECT 1 FROM moru_link_revocations WHERE operation_id = ? AND member_id = ? AND execution_token = ?)';
  await db.batch([
    {
      sql: 'INSERT INTO moru_link_revocations (operation_id, member_id, execution_token) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
      args: [operationId, memberId, token]
    },
    ...unlinkStatements(memberId).map(({ sql, args }) => ({
      sql: sql + ' AND ' + claimed,
      args: [...args, operationId, memberId, token]
    }))
  ]);
  return { unlinked: true };
}

module.exports = { authorize, exchange, listProjects, getLinkStatus, revokeOwnLink, revoke };
