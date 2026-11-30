const { createHash, timingSafeEqual } = require('node:crypto');

function hasMoruCredentials(req) {
  const expected = process.env.MORU_TEAMFLOW_SECRET?.trim();
  const outgoing = process.env.TEAMFLOW_MORU_SECRET?.trim();
  const header = req.headers.authorization;
  const supplied = typeof header === 'string' ? /^Bearer (\S+)$/i.exec(header)?.[1] : undefined;
  const hash = value => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(supplied || ''), hash(expected || '')) && Boolean(expected) && expected !== outgoing;
}

module.exports = { hasMoruCredentials };
