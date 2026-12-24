const crypto = require('crypto');
const env = require('../config/env');
const { query } = require('../config/db');
const { getClientIp } = require('./validate');

/**
 * NEXORA SHIELD — Multi-Layer Application DDoS Mitigation Engine
 * Protects against:
 * 1. HTTP Flood / Sliding-Window Burst Abuse (auto-temp-ban with escalating duration)
 * 2. Concurrent Connection Exhaustion per IP (Slowloris & Socket Hoarding)
 * 3. Malformed / Automated Bot Floods & Suspicious User-Agent Storms
 * 4. "Under Attack Mode" with Cryptographic Proof-of-Work / Signed Clearance Cookie
 * 5. Persistent IP Blacklist (DB-backed + fast in-memory LRU check)
 */

const state = {
  config: {
    underAttackMode: false,
    burstMaxPer10s: env.DDOS_BURST_MAX_PER_10S,
    maxConcurrentPerIp: env.DDOS_MAX_CONCURRENT_PER_IP,
    autoBanMinutes: env.DDOS_AUTOBAN_MINUTES,
    whitelistedIps: new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']),
  },
  // ip -> { timestamps: number[], strikes: number }
  buckets: new Map(),
  // ip -> active concurrent request count
  concurrency: new Map(),
  // ip -> { expiresAt: number|null, permanent: boolean, reason: string, blockedHits: number }
  bannedIps: new Map(),
  // Live telemetry
  metrics: {
    startedAt: Date.now(),
    totalRequests: 0,
    blockedRequests: 0,
    autoBansTriggered: 0,
    concurrentRejects: 0,
    challengeIssued: 0,
    challengePassed: 0,
    recentEvents: [],
  },
};

function logSecurityEvent(type, ip, detail) {
  state.metrics.recentEvents.unshift({
    id: crypto.randomBytes(4).toString('hex'),
    type,
    ip,
    detail,
    timestamp: new Date().toISOString(),
  });
  if (state.metrics.recentEvents.length > 60) {
    state.metrics.recentEvents.length = 60;
  }
}

function normalizeIp(rawIp) {
  if (!rawIp) return 'unknown';
  return rawIp.replace(/^::ffff:/, '').trim();
}

function isWhitelisted(ip) {
  return state.config.whitelistedIps.has(ip) || state.config.whitelistedIps.has(`::ffff:${ip}`);
}

async function syncFromDatabase() {
  try {
    const secRes = await query("SELECT value FROM store_settings WHERE key = 'security'");
    const sec = secRes.rows[0]?.value;
    if (sec) {
      state.config.underAttackMode = Boolean(sec.underAttackMode);
      if (Number(sec.burstMaxPer10s) > 0) state.config.burstMaxPer10s = Number(sec.burstMaxPer10s);
      if (Number(sec.maxConcurrentPerIp) > 0) state.config.maxConcurrentPerIp = Number(sec.maxConcurrentPerIp);
      if (Number(sec.autoBanMinutes) > 0) state.config.autoBanMinutes = Number(sec.autoBanMinutes);
      if (Array.isArray(sec.whitelistedIps)) {
        state.config.whitelistedIps = new Set(sec.whitelistedIps.map(normalizeIp));
      }
    }

    const blRes = await query(
      'SELECT ip_address, reason, is_permanent, expires_at, blocked_requests FROM ip_blacklist WHERE is_permanent = TRUE OR expires_at > NOW()'
    );
    state.bannedIps.clear();
    for (const row of blRes.rows) {
      state.bannedIps.set(normalizeIp(row.ip_address), {
        permanent: row.is_permanent,
        expiresAt: row.expires_at ? new Date(row.expires_at).getTime() : null,
        reason: row.reason || 'Blocked by ORION Shield',
        blockedHits: Number(row.blocked_requests || 1),
      });
    }
  } catch (err) {
    // DB might not be seeded yet on very first boot
    console.warn('[ORION Shield] Deferred DB sync:', err.message);
  }
}

async function banIp(ip, { reason = 'HTTP Flood Detected', minutes = state.config.autoBanMinutes, permanent = false } = {}) {
  const cleanIp = normalizeIp(ip);
  const expiresAt = permanent ? null : Date.now() + minutes * 60 * 1000;
  state.bannedIps.set(cleanIp, {
    permanent,
    expiresAt,
    reason,
    blockedHits: (state.bannedIps.get(cleanIp)?.blockedHits || 0) + 1,
  });
  logSecurityEvent(permanent ? 'MANUAL_BAN' : 'AUTO_BAN', cleanIp, reason);

  try {
    await query(
      `INSERT INTO ip_blacklist (ip_address, reason, is_permanent, expires_at, blocked_requests, updated_at)
       VALUES ($1, $2, $3, $4, 1, NOW())
       ON CONFLICT (ip_address) DO UPDATE
       SET reason = $2, is_permanent = $3, expires_at = $4,
           blocked_requests = ip_blacklist.blocked_requests + 1, updated_at = NOW()`,
      [cleanIp, reason, permanent, expiresAt ? new Date(expiresAt) : null]
    );
  } catch {}
}

async function unbanIp(ip) {
  const cleanIp = normalizeIp(ip);
  state.bannedIps.delete(cleanIp);
  state.buckets.delete(cleanIp);
  logSecurityEvent('UNBAN', cleanIp, 'IP unbanned by Admin');
  try {
    await query('DELETE FROM ip_blacklist WHERE ip_address = $1', [cleanIp]);
  } catch {}
}

function signClearanceToken(ip) {
  const exp = Math.floor(Date.now() / 1000) + 3600; // 1 hour clearance
  const payload = Buffer.from(JSON.stringify({ ip: normalizeIp(ip), exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', env.CHALLENGE_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyClearanceToken(token, ip) {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', env.CHALLENGE_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed.ip === normalizeIp(ip) && parsed.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

// Clean up expired in-memory buckets every 60s
setInterval(() => {
  const now = Date.now();
  for (const [ip, rec] of state.buckets.entries()) {
    rec.timestamps = rec.timestamps.filter((t) => now - t < 60000);
    if (rec.timestamps.length === 0 && now - (rec.lastSeen || 0) > 120000) {
      state.buckets.delete(ip);
    }
  }
  for (const [ip, ban] of state.bannedIps.entries()) {
    if (!ban.permanent && ban.expiresAt && ban.expiresAt < now) {
      state.bannedIps.delete(ip);
    }
  }
}, 60000).unref();

function ddosShieldMiddleware(req, res, next) {
  const ip = normalizeIp(getClientIp(req));
  state.metrics.totalRequests++;

  // Allow static health & challenge verification routes carefully
  const isChallengeRoute = req.path.startsWith('/api/security/challenge');

  // 1. Check Blacklist
  const ban = state.bannedIps.get(ip);
  if (ban) {
    if (!ban.permanent && ban.expiresAt && ban.expiresAt < Date.now()) {
      state.bannedIps.delete(ip);
    } else {
      ban.blockedHits++;
      state.metrics.blockedRequests++;
      return res.status(403).json({
        error: 'تم حظر عنوان IP مؤقتاً بواسطة درع الحماية ORION Shield بسبب نشاط غير طبيعي.',
        code: 'DDOS_IP_BLOCKED',
      });
    }
  }

  // Skip rate/concurrency enforcement for whitelisted local/admin IPs (unless Under Attack testing is wanted)
  if (isWhitelisted(ip)) {
    return next();
  }

  // 2. Concurrent Connection Limit (Slowloris / Socket Flood Guard)
  const currentConc = (state.concurrency.get(ip) || 0) + 1;
  const maxConc = state.config.underAttackMode
    ? Math.max(6, Math.floor(state.config.maxConcurrentPerIp / 2))
    : state.config.maxConcurrentPerIp;

  if (currentConc > maxConc) {
    state.metrics.blockedRequests++;
    state.metrics.concurrentRejects++;
    logSecurityEvent('CONCURRENCY_LIMIT', ip, `Exceeded ${maxConc} concurrent requests`);
    return res.status(429).json({
      error: 'عدد الاتصالات المتزامنة تجاوز الحد المسموح به.',
      code: 'TOO_MANY_CONCURRENT',
    });
  }

  state.concurrency.set(ip, currentConc);
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    const left = (state.concurrency.get(ip) || 1) - 1;
    if (left <= 0) state.concurrency.delete(ip);
    else state.concurrency.set(ip, left);
  };
  res.on('finish', release);
  res.on('close', release);

  // 3. Sliding-Window Burst Analysis (10-second burst window)
  // Static assets are weighted lighter than API endpoints
  const isApi = req.path.startsWith('/api/');
  const now = Date.now();
  const rec = state.buckets.get(ip) || { timestamps: [], strikes: 0, lastSeen: now };
  rec.lastSeen = now;
  rec.timestamps.push(now);
  if (isApi) rec.timestamps.push(now); // API calls count 2x weight
  rec.timestamps = rec.timestamps.filter((t) => now - t <= 10000);
  state.buckets.set(ip, rec);

  const burstLimit = state.config.underAttackMode
    ? Math.max(15, Math.floor(state.config.burstMaxPer10s / 2))
    : state.config.burstMaxPer10s * 2; // adjusted for 2x API weight

  if (rec.timestamps.length > burstLimit) {
    rec.strikes++;
    state.metrics.blockedRequests++;
    if (rec.strikes >= 2) {
      state.metrics.autoBansTriggered++;
      const banMins = state.config.autoBanMinutes * Math.min(rec.strikes, 4);
      banIp(ip, { reason: `Burst Flood (${rec.timestamps.length} req/10s)`, minutes: banMins });
      return res.status(403).json({
        error: 'تم رصد هجوم إغراق (Flood) وحظر اتصالك تلقائياً.',
        code: 'DDOS_AUTO_BANNED',
      });
    }
    logSecurityEvent('BURST_THROTTLE', ip, `Spike: ${rec.timestamps.length} weight/10s`);
    res.setHeader('Retry-After', '10');
    return res.status(429).json({
      error: 'طلبات سريعة جداً — يرجى التمهل ثوانٍ معدودة.',
      code: 'BURST_RATE_LIMITED',
    });
  }

  // 4. Missing User-Agent Bot Filter on API routes
  const ua = String(req.headers['user-agent'] || '').trim();
  if (isApi && !ua) {
    state.metrics.blockedRequests++;
    logSecurityEvent('BOT_FILTER', ip, 'Blocked empty User-Agent API call');
    return res.status(403).json({ error: 'طلب غير مصرّح به (Bot Filter)', code: 'BOT_BLOCKED' });
  }

  // 5. Under-Attack Mode Clearance Check (protects API from headless floods)
  if (state.config.underAttackMode && isApi && !isChallengeRoute && !req.path.startsWith('/api/auth/login') && !req.path.startsWith('/api/security')) {
    const clearanceCookie = req.cookies?.orion_clearance || req.headers['x-orion-clearance'];
    if (!verifyClearanceToken(clearanceCookie, ip)) {
      state.metrics.challengeIssued++;
      return res.status(429).json({
        error: 'وضع الحماية القصوى (Under Attack Mode) مفعّل. جاري التحقق من المتصفح...',
        code: 'CHALLENGE_REQUIRED',
      });
    }
  }

  next();
}

function getSecuritySnapshot() {
  const activeBans = [];
  const now = Date.now();
  for (const [ip, info] of state.bannedIps.entries()) {
    if (info.permanent || !info.expiresAt || info.expiresAt > now) {
      activeBans.push({
        ip,
        reason: info.reason,
        permanent: info.permanent,
        expiresAt: info.expiresAt ? new Date(info.expiresAt).toISOString() : null,
        blockedHits: info.blockedHits,
      });
    }
  }

  let activeConnections = 0;
  for (const c of state.concurrency.values()) activeConnections += c;

  return {
    config: {
      underAttackMode: state.config.underAttackMode,
      burstMaxPer10s: state.config.burstMaxPer10s,
      maxConcurrentPerIp: state.config.maxConcurrentPerIp,
      autoBanMinutes: state.config.autoBanMinutes,
      whitelistedIps: Array.from(state.config.whitelistedIps),
    },
    metrics: {
      uptimeSeconds: Math.floor((Date.now() - state.metrics.startedAt) / 1000),
      totalRequests: state.metrics.totalRequests,
      blockedRequests: state.metrics.blockedRequests,
      autoBansTriggered: state.metrics.autoBansTriggered,
      concurrentRejects: state.metrics.concurrentRejects,
      activeConnections,
      trackedIps: state.buckets.size,
      activeBansCount: activeBans.length,
    },
    activeBans,
    recentEvents: state.metrics.recentEvents.slice(0, 25),
  };
}

function updateRuntimeConfig(patch = {}) {
  if (typeof patch.underAttackMode === 'boolean') state.config.underAttackMode = patch.underAttackMode;
  if (Number(patch.burstMaxPer10s) >= 10) state.config.burstMaxPer10s = Number(patch.burstMaxPer10s);
  if (Number(patch.maxConcurrentPerIp) >= 5) state.config.maxConcurrentPerIp = Number(patch.maxConcurrentPerIp);
  if (Number(patch.autoBanMinutes) >= 1) state.config.autoBanMinutes = Number(patch.autoBanMinutes);
  if (Array.isArray(patch.whitelistedIps)) {
    state.config.whitelistedIps = new Set(patch.whitelistedIps.map(normalizeIp).filter(Boolean));
  }
}

module.exports = {
  ddosShieldMiddleware,
  syncFromDatabase,
  banIp,
  unbanIp,
  getSecuritySnapshot,
  updateRuntimeConfig,
  signClearanceToken,
  verifyClearanceToken,
  normalizeIp,
};
