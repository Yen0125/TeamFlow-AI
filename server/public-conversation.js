const CHATGPT_HOSTS = new Set(['chatgpt.com', 'www.chatgpt.com', 'chat.openai.com']);
const BODY_LIMIT = 8 * 1024 * 1024;
const GEMINI_RPC = 'ujx1Bf';

function shareError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

const unavailable = () => shareError(422, 'share_unavailable',
  '無法讀取這個公開對話。請確認連結未撤銷、在登出時仍可開啟，再重試或上傳對話檔。');

function parsePublicShare(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;

  if (CHATGPT_HOSTS.has(url.hostname)) {
    const id = /^\/share\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/?$/i.exec(url.pathname)?.[1];
    return id ? { provider: 'chatgpt', id } : null;
  }
  if (url.hostname === 'gemini.google.com') {
    const id = /^\/share\/([a-z0-9]{6,96})\/?$/i.exec(url.pathname)?.[1];
    return id ? { provider: 'gemini', id } : null;
  }
  if (url.hostname === 'g.co') {
    const id = /^\/gemini\/share\/([a-z0-9]{6,96})\/?$/i.exec(url.pathname)?.[1];
    return id ? { provider: 'gemini', id, shortened: true } : null;
  }
  return null;
}

async function readPublicResponse(response) {
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => {});
    if (response.status === 429) throw shareError(429, 'share_rate_limited', '分享平台目前限制讀取頻率，請稍後再試。');
    throw unavailable();
  }
  if (Number(response.headers.get('content-length')) > BODY_LIMIT) {
    await response.body.cancel().catch(() => {});
    throw shareError(413, 'share_too_large', '分享對話太大，請縮短後重新建立分享連結。');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > BODY_LIMIT) throw shareError(413, 'share_too_large', '分享對話太大，請縮短後重新建立分享連結。');
    chunks.push(chunk);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, size));
}

function textTurn(role, content) {
  return typeof content === 'string' && content.trim() ? [{ role, content }] : [];
}

function chatGptTurns(body) {
  const snapshot = JSON.parse(body);
  if (!Array.isArray(snapshot?.linear_conversation)) throw unavailable();
  return snapshot.linear_conversation.flatMap(entry => {
    const message = entry?.message ?? entry;
    const role = message?.author?.role;
    const content = message?.content;
    if ((role !== 'user' && role !== 'assistant') || message.metadata?.is_visually_hidden_from_conversation ||
        message.channel === 'analysis' || (message.recipient && message.recipient !== 'all') ||
        !Array.isArray(content?.parts) || /thought|reasoning/i.test(content.content_type || '')) return [];
    return textTurn(role, content.parts.filter(part => typeof part === 'string').join('\n'));
  });
}

function geminiTurns(body) {
  // The public web client sends a framed batch response with the conversation JSON in the RPC result.
  for (const line of body.split('\n')) {
    if (!line.startsWith('[[')) continue;
    const frame = JSON.parse(line);
    const entry = frame.find(value => value?.[0] === 'wrb.fr' && value[1] === GEMINI_RPC);
    if (!entry || typeof entry[2] !== 'string') continue;
    const turns = JSON.parse(entry[2])?.[0]?.[1];
    if (!Array.isArray(turns)) throw unavailable();
    return turns.flatMap(turn => [
      ...textTurn('user', turn?.[2]?.[0]?.[0]),
      ...textTurn('assistant', turn?.[3]?.[0]?.[0]?.[1]?.[0])
    ]);
  }
  throw unavailable();
}

async function resolveGeminiId(share, signal) {
  if (!share.shortened) return share.id;
  const response = await fetch('https://g.co/gemini/share/' + share.id, { redirect: 'manual', signal });
  await response.body?.cancel().catch(() => {});
  const location = response.headers.get('location');
  if (response.ok && !location) return share.id;
  if (![301, 302, 303, 307, 308].includes(response.status) || !location) throw unavailable();
  const target = parsePublicShare(new URL(location, 'https://g.co').href);
  if (target?.provider !== 'gemini' || target.shortened) throw unavailable();
  return target.id;
}

async function readPublicConversation(share, deadline) {
  const remaining = Math.min(8_000, deadline - Date.now());
  if (remaining <= 0) throw shareError(504, 'share_timeout', '讀取公開對話逾時，請稍後再試。');
  const signal = AbortSignal.timeout(remaining);
  try {
    let turns;
    if (share.provider === 'chatgpt') {
      const result = await fetch('https://chatgpt.com/backend-api/share/' + share.id, {
        headers: { Accept: 'application/json' }, redirect: 'error', signal
      });
      turns = chatGptTurns(await readPublicResponse(result));
    } else {
      const id = await resolveGeminiId(share, signal);
      const url = new URL('https://gemini.google.com/_/BardChatUi/data/batchexecute');
      url.search = new URLSearchParams({ rpcids: GEMINI_RPC, 'source-path': '/share/' + id, rt: 'c' });
      const parameters = JSON.stringify([null, id, [4]]);
      const body = new URLSearchParams({ 'f.req': JSON.stringify([[[GEMINI_RPC, parameters, null, 'generic']]]) });
      const result = await fetch(url, { method: 'POST', body, redirect: 'error', signal });
      turns = geminiTurns(await readPublicResponse(result));
    }
    signal.throwIfAborted();
    if (!turns.length) throw unavailable();
    return turns;
  } catch (error) {
    if (signal.aborted) throw shareError(504, 'share_timeout', '讀取公開對話逾時，請稍後再試。');
    if (Number.isInteger(error?.status) && typeof error.code === 'string') throw error;
    throw unavailable();
  }
}

module.exports = { parsePublicShare, readPublicConversation };
