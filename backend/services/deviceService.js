const crypto = require('crypto');

/**
 * Cryptographic Device Binding Helper:
 * Rather than trusting a mutable browser User-Agent or simple fingerprint,
 * when a device binds to a membership code, the server generates a high-entropy
 * 256-bit Device Secret, stores ONLY its SHA-256 hash in PostgreSQL, and returns
 * the raw secret ONCE to be stored securely on that device (Capacitor Preferences /
 * IndexedDB). Future requests must present both `X-Device-Id` and a valid
 * `X-Device-Secret` matching the stored hash.
 */
function generateDeviceSecret() {
  return crypto.randomBytes(32).toString('hex');
}

function hashDeviceSecret(secret) {
  return crypto.createHash('sha256').update(String(secret)).digest('hex');
}

function verifyDeviceSecret(presentedSecret, storedHash) {
  if (!presentedSecret || !storedHash) return false;
  const computed = hashDeviceSecret(presentedSecret);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sanitizeDeviceId(id) {
  if (typeof id !== 'string') return '';
  return id.trim().slice(0, 128);
}

function sanitizeDeviceLabel(label) {
  if (typeof label !== 'string') return 'Unknown Device';
  return label.trim().slice(0, 160) || 'Unknown Device';
}

module.exports = {
  generateDeviceSecret,
  hashDeviceSecret,
  verifyDeviceSecret,
  sanitizeDeviceId,
  sanitizeDeviceLabel,
};
