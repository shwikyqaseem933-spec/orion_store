const { query } = require('../config/db');
const tokenService = require('../services/tokenService');

async function requireAuth(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && req.cookies.orion_token) {
      token = req.cookies.orion_token;
    }

    if (!token) {
      return res.status(401).json({ error: 'يرجى تسجيل الدخول للمتابعة' });
    }

    const decoded = tokenService.verifyAuthToken(token);
    const { rows } = await query(
      'SELECT id, username, email, role, is_banned, ban_reason, permissions, created_at FROM users WHERE id = $1',
      [decoded.sub]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'الحساب غير موجود' });
    }

    const user = rows[0];
    if (user.is_banned) {
      return res.status(403).json({
        error: user.ban_reason ? `تم حظر حسابك: ${user.ban_reason}` : 'تم حظر حسابك من قبل الإدارة',
        code: 'USER_BANNED',
      });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'انتهت الجلسة أو الرمز غير صالح، يرجى تسجيل الدخول مجدداً' });
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'وصول مرفوض — هذه الصلاحية للإدارة فقط' });
  }
  next();
}

module.exports = { requireAuth, requireAdmin };
