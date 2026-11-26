const crypto = require('node:crypto');
const { db, initSchema } = require('./db');

const stateCookie = 'teamflow_google_state';
const codeCookie = 'teamflow_google_code';
const linkCookie = 'teamflow_google_link';
const callbackPath = '/api/auth/google/callback';
const linkCompletePath = '/api/auth/google/link/complete';
const codePrefix = 'google_login_';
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
    return { clientId, clientSecret, redirectUri, secure: !isLocal };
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

async function googleProfile(code, verifier, settings) {
  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(7000),
    body: new URLSearchParams({
      code,
      code_verifier: verifier,
      client_id: settings.clientId,
      client_secret: settings.clientSecret,
      redirect_uri: settings.redirectUri,
      grant_type: 'authorization_code'
    })
  });
  if (!tokenResponse.ok) throw new Error('Google token exchange failed');
  const { access_token: accessToken } = await tokenResponse.json();
  if (typeof accessToken !== 'string' || !accessToken) throw new Error('Missing Google access token');

  const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` }, redirect: 'error', signal: AbortSignal.timeout(7000)
  });
  if (!profileResponse.ok) throw new Error('Google user info request failed');
  return profileResponse.json();
}

async function findOrCreateUser(subject, email, name) {
  await initSchema();
  const findBySubject = db.prepare('SELECT * FROM users WHERE google_sub = ?');
  const existing = await findBySubject.get(subject);
  if (existing) return { user: existing };

  // Do not attach an identity to an existing password account based on email alone.
  await db.prepare(`
    INSERT INTO users (id, name, email, password_hash, google_sub, created_at, password_enabled)
    VALUES (?, ?, ?, '', ?, ?, 0)
    ON CONFLICT DO NOTHING
  `).run('user_' + crypto.randomBytes(8).toString('hex'), name.slice(0, 150), email, subject, new Date().toISOString());
  const user = await findBySubject.get(subject);
  return user ? { user } : { error: 'email_exists' };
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
    const profile = await googleProfile(code, intent.verifier, settings);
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
    const { user, error } = await findOrCreateUser(subject, email, name);
    if (error) return redirect(res, `/login?google=${error}`, [clearState]);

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

module.exports = { config, start, callback, exchange, clearHandoff, link, clearLink, codePrefix, redirect };
