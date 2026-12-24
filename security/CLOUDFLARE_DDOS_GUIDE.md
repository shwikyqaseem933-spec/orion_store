# دليل تفعيل الحماية الكاملة ضد DDoS لمتجر ORION STORE

يعمل المتجر الآن بطبقتين متكاملتين للحماية:
1. **طبقة التطبيق (مبنية داخل الخادم — ORION Shield):** تحمي من هجمات HTTP Flood، وSlowloris، والبوتات، وتدعم الحظر التلقائي للـ IP ووضع الهجوم (**Under Attack Mode**) مباشرة من لوحة الإدارة.
2. **طبقة الشبكة (Cloudflare Edge — مجانية وموصى بها عند النشر):** لصد الهجمات الضخمة (Volumetric Layer 3/4 DDoS) قبل أن تصل أصلاً لخادمك.

## خطوات ربط Cloudflare عند النشر على نطاقك:
1. أضف نطاقك إلى **Cloudflare** وفعّل السحابة البرتقالية (**Proxied**) لسجل `A` أو `CNAME`.
2. من قسم **Security -> Settings**:
   - فعّل **Bot Fight Mode**.
   - اجعل مستوى الأمان **Medium** أو **High** (وعند الهجوم الفعلي فعّل **Under Attack Mode**).
3. من **Security -> WAF -> Rate limiting rules**:
   - أنشئ قاعدة لمسار `/api/auth/` بحد أقصى 10 طلبات كل 10 ثوانٍ.
4. أخفِ عنوان IP الحقيقي للخادم (Origin IP) ولا تقبل اتصالات المنفذ `443` إلا من نطاقات Cloudflare IP.
