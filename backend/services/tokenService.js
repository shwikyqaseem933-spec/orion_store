const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const env = require('../config/env');

function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      role: user.role,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

function verifyAuthToken(token) {
  return jwt.verify(token, env.JWT_SECRET);
}

function signDownloadTicket(payload, ttlSeconds = env.DOWNLOAD_TOKEN_TTL_SECONDS) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const data = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', env.DOWNLOAD_TOKEN_SECRET)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

function verifyDownloadTicket(ticket) {
  if (!ticket || !ticket.includes('.')) return null;
  const [data, sig] = ticket.split('.');
  const expected = crypto
    .createHmac('sha256', env.DOWNLOAD_TOKEN_SECRET)
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return parsed;
}

module.exports = {
  signAuthToken,
  verifyAuthToken,
  signDownloadTicket,
  verifyDownloadTicket,
};
