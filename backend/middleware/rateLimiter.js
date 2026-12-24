const rateLimit = require('express-rate-limit');

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'تم تجاوز عدد الطلبات المسموح به، يرجى الانتظار قليلاً' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'محاولات تسجيل دخول كثيرة، يرجى المحاولة بعد 15 دقيقة' },
});

const codeRedeemLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'محاولات تفعيل كثيرة، يرجى الانتظار قبل المحاولة مجدداً' },
});

module.exports = { apiLimiter, authLimiter, codeRedeemLimiter };
