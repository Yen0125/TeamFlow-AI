const crypto = require('node:crypto');
const { db, initSchema } = require('./db');
const bcrypt = require('bcryptjs');

const stateCookie = 'teamflow_google_state';
const codeCookie = 'teamflow_google_code';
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
    if ((!isLocal && url.protocol !== 'https:') || url.pathname !== '/api/auth/google/callback' ||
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

function start(res, settings) {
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
  redirect(res, url.toString(), [cookie(settings, stateCookie, `${state}.${verifier}`, 600, '/api/auth/google/callback')]);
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

async function findOrCreateUser(profile) {
  const subject = profile?.sub;
  const email = typeof profile?.email === 'string' ? profile.email.trim().toLowerCase() : '';
  if (typeof subject !== 'string' || !subject || !email || profile.email_verified !== true) return { error: 'unverified' };

  await initSchema();
  const findBySubject = db.prepare('SELECT * FROM users WHERE google_sub = ?');
  const existing = await findBySubject.get(subject);
  if (existing) return { user: existing };

  // Do not attach an identity to an existing password account based on email alone.
  const name = (typeof profile.name === 'string' ? profile.name.trim() : '') || email.split('@')[0];
  const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('base64url'), 10);
  await db.prepare(`
    INSERT INTO users (id, name, email, password_hash, google_sub, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT DO NOTHING
  `).run('user_' + crypto.randomBytes(8).toString('hex'), name.slice(0, 150), email, passwordHash, subject, new Date().toISOString());
  const user = await findBySubject.get(subject);
  return user ? { user } : { error: 'email_exists' };
}

async function callback(req, res, url, settings) {
  const clearState = cookie(settings, stateCookie, '', 0, '/api/auth/google/callback');
  const [expected, verifier] = readCookie(req, stateCookie).split('.');
  const state = url.searchParams.get('state') || '';
  const code = url.searchParams.get('code');
  const isState = value => /^[a-f0-9]{64}$/.test(value || '');
  if (!isState(expected) || !isState(state) || !/^[\w-]{43}$/.test(verifier || '') ||
      !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(expected))) {
    return redirect(res, '/login?google=invalid_state', [clearState]);
  }
  if (!code) return redirect(res, '/login?google=cancelled', [clearState]);

  try {
    const { user, error } = await findOrCreateUser(await googleProfile(code, verifier, settings));
    if (error) return redirect(res, `/login?google=${error}`, [clearState]);

    const handoff = codePrefix + crypto.randomBytes(32).toString('hex');
    const now = new Date();
    await db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .run(handoff, user.id, now.toISOString(), new Date(now.getTime() + 120_000).toISOString());
    return redirect(res, '/login?google=complete', [clearState, cookie(settings, codeCookie, handoff, 120, '/api/auth/google/session')]);
  } catch {
    console.warn('[Google OAuth] Callback failed');
    return redirect(res, '/login?google=failed', [clearState]);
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

module.exports = { config, start, callback, exchange, clearHandoff, codePrefix, redirect };
