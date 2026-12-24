const bcrypt = require('bcryptjs');
const { query } = require('../config/db');
const env = require('../config/env');
const tokenService = require('../services/tokenService');
const codeService = require('../services/codeService');
const { isValidEmail, isValidUsername, getClientIp } = require('../middleware/validate');

function setAuthCookie(res, token) {
  res.cookie('orion_token', token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

async function register(req, res, next) {
  try {
    const storeSetting = await query("SELECT value FROM store_settings WHERE key = 'store'");
    if (storeSetting.rows[0]?.value?.allowRegistration === false) {
      return res.status(403).json({ error: 'التسجيل مغلق مؤقتاً من قبل الإدارة' });
    }

    const username = String(req.body.username || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!isValidUsername(username)) {
      return res.status(400).json({ error: 'اسم المستخدم يجب أن يكون بين 3 و32 حرفاً إنجليزياً أو أرقاماً' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'البريد الإلكتروني غير صالح' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
    }

    const existing = await query(
      'SELECT id FROM users WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($2)',
      [username, email]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'اسم المستخدم أو البريد الإلكتروني مستخدم بالفعل' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const { rows } = await query(
      `INSERT INTO users (username, email, password_hash, role, last_login_at)
       VALUES ($1, $2, $3, 'user', NOW())
       RETURNING id, username, email, role, permissions, created_at`,
      [username, email, passwordHash]
    );

    const user = rows[0];
    const token = tokenService.signAuthToken(user);
    setAuthCookie(res, token);

    await query(
      `INSERT INTO notifications (user_id, title, message, category)
       VALUES ($1, 'مرحباً بك في ORION STORE', 'تم إنشاء حسابك بنجاح! يمكنك تصفح التطبيقات أو تفعيل كود العضوية وربطه بجهازك.', 'system')`,
      [user.id]
    );

    return res.status(201).json({
      message: 'تم إنشاء الحساب بنجاح',
      token,
      user,
      membershipStatus: { hasActiveMembership: false, deviceAuthorized: false, needsDeviceBind: false, membership: null },
    });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const identifier = String(req.body.username || req.body.identifier || '').trim();
    const password = String(req.body.password || '');

    if (!identifier || !password) {
      return res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور' });
    }

    const { rows } = await query(
      `SELECT id, username, email, password_hash, role, is_banned, ban_reason, permissions, created_at
       FROM users
       WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($1)`,
      [identifier]
    );

    if (rows.length === 0) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });

    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });

    if (user.is_banned) {
      return res.status(403).json({
        error: user.ban_reason ? `تم حظر حسابك: ${user.ban_reason}` : 'تم حظر حسابك من قبل الإدارة',
      });
    }

    await query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);

    const safeUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      permissions: user.permissions,
      created_at: user.created_at,
    };

    const token = tokenService.signAuthToken(safeUser);
    setAuthCookie(res, token);

    const deviceId = req.headers['x-device-id'] || '';
    const deviceSecret = req.headers['x-device-secret'] || '';
    const membershipStatus = await codeService.evaluateUserMembership(user.id, deviceId, deviceSecret);

    // Log unauthorized second-device login attempt when user holds an active bound VIP membership
    if (user.role !== 'admin' && membershipStatus.hasActiveMembership && !membershipStatus.deviceAuthorized && !membershipStatus.needsDeviceBind) {
      await query(
        `INSERT INTO device_bindings_log (code_id, user_id, device_id, device_label, action, ip_address)
         VALUES ($1, $2, $3, 'Unauthorized Device Login', 'rejected_mismatch', $4)`,
        [membershipStatus.membership.id, user.id, deviceId || 'unknown', getClientIp(req)]
      );
    }

    return res.json({
      message: 'تم تسجيل الدخول بنجاح',
      token,
      user: safeUser,
      membershipStatus: sanitizeMembershipStatus(membershipStatus),
    });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res) {
  res.clearCookie('orion_token');
  return res.json({ message: 'تم تسجيل الخروج بنجاح' });
}

async function me(req, res, next) {
  try {
    const deviceId = req.headers['x-device-id'] || '';
    const deviceSecret = req.headers['x-device-secret'] || '';
    const membershipStatus = await codeService.evaluateUserMembership(req.user.id, deviceId, deviceSecret);

    return res.json({
      user: req.user,
      membershipStatus: sanitizeMembershipStatus(membershipStatus),
    });
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل' });
    }

    const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'الحساب غير موجود' });

    const ok = await bcrypt.compare(currentPassword, rows[0].password_hash);
    if (!ok) return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة' });

    const newHash = await bcrypt.hash(newPassword, 12);
    await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [newHash, req.user.id]);
    return res.json({ message: 'تم تغيير كلمة المرور بنجاح' });
  } catch (err) {
    next(err);
  }
}

function sanitizeMembershipStatus(status) {
  if (!status || !status.membership) {
    return { hasActiveMembership: false, deviceAuthorized: false, needsDeviceBind: false, membership: null };
  }
  const m = status.membership;
  return {
    hasActiveMembership: status.hasActiveMembership,
    deviceAuthorized: status.deviceAuthorized,
    needsDeviceBind: Boolean(status.needsDeviceBind),
    membership: {
      id: m.id,
      code: m.code,
      label: m.label,
      duration_days: m.duration_days,
      permissions: m.permissions,
      allow_all_apps: m.allow_all_apps,
      allowed_app_ids: m.allowed_app_ids,
      status: m.status,
      redeemed_at: m.redeemed_at,
      expires_at: m.expires_at,
      bound_device_id_preview: m.bound_device_id ? `${m.bound_device_id.slice(0, 14)}...` : null,
      bound_device_label: m.bound_device_label,
      bound_device_platform: m.bound_device_platform,
      bound_at: m.bound_at,
    },
  };
}

module.exports = { register, login, logout, me, changePassword, sanitizeMembershipStatus };
