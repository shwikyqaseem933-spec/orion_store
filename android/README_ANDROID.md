# دليل تحويل ORION STORE إلى تطبيق Android APK احترافي (Capacitor)

تم تجهيز الواجهة مسبقاً لتعمل كتطبيق أندرويد أصلي:
- شريط تنقل سفلي للهواتف (`mobile-bottom-nav`) + دعم `safe-area-inset`.
- ربط معرّف الجهاز الحقيقي على أندرويد عبر `@capacitor/device` + تخزين السر المشفّر في `@capacitor/preferences`.
- أيقونة التطبيق (`frontend/assets/icon-512.png`) وشاشة البداية (`frontend/assets/splash.png`) جاهزة باللونين الأسود والأزرق السماوي.

## خطوات التحويل عند اعتماد النسخة النهائية:
1. انشر الخادم (`backend/`) على استضافة HTTPS (مثل Render أو VPS)، ثم عدّل `API_BASE` داخل `frontend/scripts/config.js` إلى رابطك.
2. نفّذ الأوامر التالية:
```cmd
npm install
npx cap add android
npx cap sync android
npx cap open android
```
3. داخل Android Studio اختر **Build -> Generate Signed Bundle / APK -> APK** لإنشاء نسخة **Release APK** موقّعة وجاهزة للتوزيع.
