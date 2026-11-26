const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { db, initSchema } = require('./db');

const stateCookie = 'teamflow_google_state';
const codeCookie = 'teamflow_google_code';
const linkCookie = 'teamflow_google_link';
const confirmationCookie = 'teamflow_google_confirmation';
const callbackPath = '/api/auth/google/callback';
const linkCompletePath = '/api/auth/google/link/complete';
const confirmationPath = '/api/auth/google/confirm';
const codePrefix = 'google_login_';
const confirmationPrefix = `${codePrefix}confirm_`;
const confirmationLifetime = 300;
const sessionLifetime = 30 * 24 * 60 * 60 * 1000;

function config() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !redirectUri) return null;
  try {
    const url = new URL(redirectUri);
    const isLocal = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
    if ((!isLocal && url.protocol !== 'https:') || url.pathname !== callbackPath ||
        url.search || url.hash || url.username || url.password) return null;
    return { clientId, clientSecret, redirectUri, origin: url.origin, secure: !isLocal };
  } catch {
    return null;
  }
}

function readCookie(req, name) {
  return (req.headers.cookie || '').split(';').map(entry => entry.trim())
    .find(entry => entry.startsWith(`${name}=`))?.slice(name.length + 1) || '';
}

function cookie(settings, name, value, maxAge, path) {
  return `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${settings.secure ? '; Secure' : ''}`;
}

function redirect(res, location, cookies = []) {
  res.writeHead(303, { Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Set-Cookie': cookies });
  res.end();
}

function signCookie(settings, purpose, value, ttl) {
  const payload = Buffer.from(JSON.stringify({ ...value, expiresAt: Date.now() + ttl * 1000 })).toString('base64url');
  const signature = crypto.createHmac('sha256', settings.clientSecret).update(`${purpose}.${payload}`).digest('hex');
  return `${payload}.${signature}`;
}

function readSignedCookie(req, settings, purpose) {
  const value = readCookie(req, purpose);
  const [payload, signature, extra] = value.split('.');
  if (!payload || !/^[a-f0-9]{64}$/.test(signature || '') || extra !== undefined) return null;
  const expected = crypto.createHmac('sha256', settings.clientSecret).update(`${purpose}.${payload}`).digest('hex');
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const result = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return result.expiresAt > Date.now() ? result : null;
  } catch {
    return null;
  }
}

function sessionFingerprint(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function start(settings, token) {
  const state = crypto.randomBytes(32).toString('hex');
  const verifier = crypto.randomBytes(32).toString('base64url');
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: settings.clientId,
    redirect_uri: settings.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce: state,
    code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account'
  }).toString();
  const intent = { state, verifier, linkSession: token ? sessionFingerprint(token) : null };
  return {
    url: url.toString(),
    stateCookie: cookie(settings, stateCookie, signCookie(settings, stateCookie, intent, 600), 600, callbackPath)
  };
}

async function googleProfile(code, intent, settings) {
  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(7000),
    body: new URLSearchParams({
      code,
      code_verifier: intent.verifier,
      client_id: settings.clientId,
      client_secret: settings.clientSecret,
      redirect_uri: settings.redirectUri,
      grant_type: 'authorization_code'
    })
  });
  if (!tokenResponse.ok) throw new Error('Google token exchange failed');
  const { access_token: accessToken, id_token: idToken } = await tokenResponse.json();
  if (typeof accessToken !== 'string' || !accessToken) throw new Error('Missing Google access token');

  const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` }, redirect: 'error', signal: AbortSignal.timeout(7000)
  });
  if (!profileResponse.ok) throw new Error('Google user info request failed');
  return { profile: await profileResponse.json(), idToken };
}

function googleHostsEmail(email, subject, idToken, intent, settings) {
  if (email.endsWith('@gmail.com')) return true;
  // The ID token is received directly from Google's TLS-authenticated token endpoint.
  if (typeof idToken !== 'string') return false;
  const parts = idToken.split('.');
  if (parts.length !== 3 || !parts[2]) return false;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return ['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) &&
      claims.aud === settings.clientId && (!claims.azp || claims.azp === settings.clientId) &&
      Number.isFinite(claims.exp) && claims.exp > Date.now() / 1000 && claims.nonce === intent.state &&
      claims.sub === subject && claims.email?.trim().toLowerCase() === email && claims.email_verified === true &&
      typeof claims.hd === 'string' && claims.hd.length > 0;
  } catch {
    return false;
  }
}

async function findOrCreateUser(subject, email, name) {
  await initSchema();
  const findBySubject = db.prepare('SELECT * FROM users WHERE google_sub = ?');
  const existing = await findBySubject.get(subject);
  if (existing) return { user: existing };

  await db.prepare(`
    INSERT INTO users (id, name, email, password_hash, google_sub, created_at, password_enabled)
    SELECT ?, ?, ?, '', ?, ?, 0
    WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = ? COLLATE NOCASE)
    ON CONFLICT DO NOTHING
  `).run('user_' + crypto.randomBytes(8).toString('hex'), name.slice(0, 150), email, subject, new Date().toISOString(), email);
  const user = await findBySubject.get(subject);
  if (user) return { user };
  const matches = await db.prepare('SELECT id, google_sub, password_enabled FROM users WHERE email = ? COLLATE NOCASE LIMIT 2').all(email);
  const [match] = matches;
  if (matches.length === 1 && !match.google_sub && match.password_enabled === 1) return { linkTarget: match.id };
  return { error: 'email_exists' };
}

async function callback(req, res, url, settings) {
  const clearState = cookie(settings, stateCookie, '', 0, callbackPath);
  const intent = readSignedCookie(req, settings, stateCookie);
  const returnPage = intent?.linkSession ? '/profile?google_link=' : '/login?google=';
  const state = url.searchParams.get('state') || '';
  const code = url.searchParams.get('code');
  if (!intent || !/^[a-f0-9]{64}$/.test(state) || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(intent.state))) {
    return redirect(res, `${returnPage}invalid_state`, [clearState]);
  }
  if (!code) return redirect(res, `${returnPage}cancelled`, [clearState]);

  try {
    const { profile, idToken } = await googleProfile(code, intent, settings);
    const subject = profile?.sub;
    const email = typeof profile?.email === 'string' ? profile.email.trim().toLowerCase() : '';
    if (typeof subject !== 'string' || !subject || !email || profile.email_verified !== true) {
      return redirect(res, `${returnPage}unverified`, [clearState]);
    }
    if (intent.linkSession) {
      const proof = signCookie(settings, linkCookie, { subject, email, linkSession: intent.linkSession }, 120);
      return redirect(res, `${returnPage}complete`, [clearState, cookie(settings, linkCookie, proof, 120, linkCompletePath)]);
    }

    const name = (typeof profile.name === 'string' ? profile.name.trim() : '') || email.split('@')[0];
    const { user, error, linkTarget } = await findOrCreateUser(subject, email, name);
    if (error) return redirect(res, `/login?google=${error}`, [clearState]);
    if (linkTarget) {
      const requiresPassword = !googleHostsEmail(email, subject, idToken, intent, settings);
      const token = confirmationPrefix + crypto.randomBytes(32).toString('hex');
      const now = new Date();
      await db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
        .run(token, linkTarget, now.toISOString(), new Date(now.getTime() + confirmationLifetime * 1000).toISOString());
      const proof = signCookie(settings, confirmationCookie, { token, subject, email, requiresPassword }, confirmationLifetime);
      const result = requiresPassword ? 'confirm_link_with_password' : 'confirm_link';
      return redirect(res, `/login?google=${result}`, [clearState, cookie(settings, confirmationCookie, proof, confirmationLifetime, confirmationPath)]);
    }

    const handoff = codePrefix + crypto.randomBytes(32).toString('hex');
    const now = new Date();
    await db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .run(handoff, user.id, now.toISOString(), new Date(now.getTime() + 120_000).toISOString());
    return redirect(res, '/login?google=complete', [clearState, cookie(settings, codeCookie, handoff, 120, '/api/auth/google/session')]);
  } catch {
    console.warn('[Google OAuth] Callback failed');
    return redirect(res, `${returnPage}failed`, [clearState]);
  }
}

async function exchange(req) {
  const handoff = readCookie(req, codeCookie);
  if (!/^google_login_[a-f0-9]{64}$/.test(handoff)) return null;
  const now = new Date();
  const token = crypto.randomBytes(32).toString('hex');
  const row = await db.prepare(`
    UPDATE sessions SET token = ?, created_at = ?, expires_at = ?
    WHERE token = ? AND expires_at > ?
    RETURNING user_id
  `).get(token, now.toISOString(), new Date(now.getTime() + sessionLifetime).toISOString(), handoff, now.toISOString());
  if (!row) return null;
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(row.user_id);
  return user ? { token, user } : null;
}

function clearHandoff(settings) {
  return cookie(settings, codeCookie, '', 0, '/api/auth/google/session');
}

function clearConfirmation(settings) {
  return cookie(settings, confirmationCookie, '', 0, confirmationPath);
}

async function confirmLink(req, settings, confirm, password) {
  const proof = readSignedCookie(req, settings, confirmationCookie);
  if (!proof) return { status: 410, error: 'Google 綁定已過期，請重新開始登入。' };
  if (!confirm) {
    await db.prepare('DELETE FROM sessions WHERE token = ?').run(proof.token);
    return { cancelled: true };
  }

  await initSchema();
  let verifiedHash = null;
  if (proof.requiresPassword) {
    const account = await db.prepare(`
      SELECT users.password_hash FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE sessions.token = ? AND sessions.expires_at > ? AND users.password_enabled = 1
    `).get(proof.token, new Date().toISOString());
    if (!account) return { status: 410, error: 'Google 綁定已過期，請重新開始登入。' };
    if (typeof password !== 'string' || !password || !await bcrypt.compare(password, account.password_hash)) {
      return { status: 401, error: '原 TeamFlow 帳號的密碼不正確。', retry: true };
    }
    verifiedHash = account.password_hash;
  }

  const now = new Date();
  const timestamp = now.toISOString();
  const token = crypto.randomBytes(32).toString('hex');
  const [, updated] = await db.batch([
    {
      sql: `UPDATE users SET google_sub = ?
        WHERE id = (SELECT user_id FROM sessions WHERE token = ? AND expires_at > ?)
          AND email = ? COLLATE NOCASE AND password_enabled = 1 AND google_sub IS NULL
          AND (? IS NULL OR password_hash = ?)
          AND NOT EXISTS (SELECT 1 FROM users WHERE google_sub = ?)`,
      args: [proof.subject, proof.token, timestamp, proof.email, verifiedHash, verifiedHash, proof.subject]
    },
    {
      sql: `UPDATE sessions SET token = ?, created_at = ?, expires_at = ?
        WHERE token = ? AND expires_at > ? AND user_id = (
          SELECT id FROM users WHERE google_sub = ? AND email = ? COLLATE NOCASE AND password_enabled = 1
            AND (? IS NULL OR password_hash = ?)
        ) RETURNING user_id`,
      args: [token, timestamp, new Date(now.getTime() + sessionLifetime).toISOString(), proof.token, timestamp,
        proof.subject, proof.email, verifiedHash, verifiedHash]
    },
    { sql: 'DELETE FROM sessions WHERE token = ?', args: [proof.token] }
  ], 'write');
  const userId = updated.rows[0]?.user_id;
  if (!userId) return { status: 409, error: '此綁定已使用、過期或帳號狀態已變更，請重新開始登入。' };
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return { status: 409, error: 'TeamFlow 帳號已變更，請重新開始登入。' };
  return { token, user };
}

async function link(req, settings, userId, token) {
  const proof = readSignedCookie(req, settings, linkCookie);
  if (!proof || proof.linkSession !== sessionFingerprint(token)) return { status: 400, error: 'Google 綁定已過期或登入帳號已切換，請重新開始。' };

  await initSchema();
  const user = await db.prepare(`
    UPDATE users SET google_sub = ?
    WHERE id = ? AND (google_sub IS NULL OR google_sub = ?) AND password_enabled = 1
      AND EXISTS (SELECT 1 FROM sessions WHERE token = ? AND user_id = ? AND expires_at > ?)
      AND NOT EXISTS (SELECT 1 FROM users WHERE id <> ? AND (google_sub = ? OR email = ? COLLATE NOCASE))
    RETURNING *
  `).get(proof.subject, userId, proof.subject, token, userId, new Date().toISOString(), userId, proof.subject, proof.email);
  if (user) return { user };
  return { status: 409, error: '無法綁定。此 Google 帳號或信箱可能已由其他 TeamFlow 帳號使用，或登入已失效。' };
}

function clearLink(settings) {
  return cookie(settings, linkCookie, '', 0, linkCompletePath);
}

module.exports = { config, start, callback, exchange, clearHandoff, confirmLink, clearConfirmation, link, clearLink, codePrefix, redirect };
