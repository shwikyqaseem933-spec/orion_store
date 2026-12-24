const crypto = require('crypto');
const { query } = require('../config/db');
const env = require('../config/env');
const shield = require('../middleware/ddosShield');
const { getClientIp } = require('../middleware/validate');

// Lightweight Proof-of-Work challenge for Under-Attack Mode
function issueChallenge(req, res) {
  const ip = shield.normalizeIp(getClientIp(req));
  const salt = crypto.randomBytes(12).toString('hex');
  const ts = Math.floor(Date.now() / 1000);
  const sig = crypto
    .createHmac('sha256', env.CHALLENGE_SECRET)
    .update(`${ip}:${salt}:${ts}`)
    .digest('hex');

  res.json({
    salt,
    ts,
    sig,
    difficulty: 3, // SHA-256 hash starting with '000' (~4096 iterations, <20ms in real browser, expensive for flood bots)
  });
}

function verifyChallenge(req, res) {
  const ip = shield.normalizeIp(getClientIp(req));
  const { salt, ts, sig, nonce } = req.body || {};
  if (!salt || !ts || !sig || nonce === undefined) {
    return res.status(400).json({ error: 'بيانات التحقق غير مكتملة' });
  }

  if (Math.abs(Math.floor(Date.now() / 1000) - Number(ts)) > 120) {
    return res.status(400).json({ error: 'انتهت صلاحية التحدي الأمني، أعد المحاولة' });
  }

  const expectedSig = crypto
    .createHmac('sha256', env.CHALLENGE_SECRET)
    .update(`${ip}:${salt}:${ts}`)
    .digest('hex');

  if (sig !== expectedSig) {
    return res.status(403).json({ error: 'توقيع التحدي غير صالح' });
  }

  const hash = crypto.createHash('sha256').update(`${salt}:${nonce}`).digest('hex');
  if (!hash.startsWith('000')) {
    return res.status(403).json({ error: 'فشل إثبات المتصفح' });
  }

  const token = shield.signClearanceToken(ip);
  res.cookie('orion_clearance', token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 60 * 60 * 1000,
  });

  return res.json({ message: 'تم التحقق الأمني بنجاح', clearance: token });
}

async function getSecurityStatus(req, res) {
  return res.json(shield.getSecuritySnapshot());
}

async function updateDdosConfig(req, res, next) {
  try {
    const patch = {
      underAttackMode: Boolean(req.body.underAttackMode),
      burstMaxPer10s: Math.max(10, Math.min(500, parseInt(req.body.burstMaxPer10s, 10) || 45)),
      maxConcurrentPerIp: Math.max(5, Math.min(200, parseInt(req.body.maxConcurrentPerIp, 10) || 20)),
      autoBanMinutes: Math.max(1, Math.min(1440, parseInt(req.body.autoBanMinutes, 10) || 15)),
    };

    if (typeof req.body.whitelistedIps === 'string') {
      patch.whitelistedIps = req.body.whitelistedIps
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (Array.isArray(req.body.whitelistedIps)) {
      patch.whitelistedIps = req.body.whitelistedIps;
    }

    const existing = await query("SELECT value FROM store_settings WHERE key = 'security'");
    const merged = { ...(existing.rows[0]?.value || {}), ...patch };

    await query(
      `INSERT INTO store_settings (key, value, updated_at)
       VALUES ('security', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = $1::jsonb, updated_at = NOW()`,
      [JSON.stringify(merged)]
    );

    shield.updateRuntimeConfig(merged);
    return res.json({ message: 'تم تحديث إعدادات درع DDoS بنجاح', config: shield.getSecuritySnapshot().config });
  } catch (err) {
    next(err);
  }
}

async function manualBanIp(req, res, next) {
  try {
    const ip = String(req.body.ip || '').trim();
    const reason = String(req.body.reason || 'حظر يدوي من لوحة الإدارة').trim().slice(0, 200);
    const permanent = req.body.permanent === true || req.body.permanent === 'true';
    const minutes = Math.max(1, parseInt(req.body.minutes, 10) || 60);

    if (!ip || ip.length < 7) {
      return res.status(400).json({ error: 'يرجى إدخال عنوان IP صالح' });
    }

    await shield.banIp(ip, { reason, permanent, minutes });
    return res.json({ message: `تم حظر العنوان ${ip} بنجاح` });
  } catch (err) {
    next(err);
  }
}

async function manualUnbanIp(req, res, next) {
  try {
    const ip = decodeURIComponent(req.params.ip || '').trim();
    if (!ip) return res.status(400).json({ error: 'عنوان IP مطلوب' });
    await shield.unbanIp(ip);
    return res.json({ message: `تم فك الحظر عن ${ip}` });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  issueChallenge,
  verifyChallenge,
  getSecurityStatus,
  updateDdosConfig,
  manualBanIp,
  manualUnbanIp,
};
