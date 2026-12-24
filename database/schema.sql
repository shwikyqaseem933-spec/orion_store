-- ============================================================================
-- ORION STORE v3.0 — Production Database Schema (PostgreSQL / Supabase)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(60) NOT NULL UNIQUE,
    email VARCHAR(160) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    is_banned BOOLEAN NOT NULL DEFAULT FALSE,
    ban_reason TEXT,
    permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_banned ON users(is_banned);

-- 2. Categories
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(80) NOT NULL UNIQUE,
    slug VARCHAR(80) NOT NULL UNIQUE,
    icon VARCHAR(60) NOT NULL DEFAULT 'grid',
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Applications
CREATE TABLE IF NOT EXISTS applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(140) NOT NULL,
    description TEXT NOT NULL,
    changelog TEXT DEFAULT '',
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    version VARCHAR(40) NOT NULL DEFAULT '1.0.0',
    file_size_label VARCHAR(40) NOT NULL DEFAULT '0 MB',
    file_size_bytes BIGINT NOT NULL DEFAULT 0,
    icon_url TEXT NOT NULL DEFAULT '/assets/logo.svg',
    download_url TEXT NOT NULL,
    package_name VARCHAR(160) DEFAULT '',
    screenshots JSONB NOT NULL DEFAULT '[]'::jsonb,
    min_android VARCHAR(40) DEFAULT 'Android 8.0+',
    developer_name VARCHAR(120) DEFAULT 'ORION Team',
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    requires_membership BOOLEAN NOT NULL DEFAULT FALSE,
    required_permission VARCHAR(80) DEFAULT '',
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    download_count BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safe migrations for existing databases
ALTER TABLE applications ADD COLUMN IF NOT EXISTS screenshots JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS min_android VARCHAR(40) DEFAULT 'Android 8.0+';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS developer_name VARCHAR(120) DEFAULT 'ORION Team';

CREATE INDEX IF NOT EXISTS idx_apps_category ON applications(category_id);
CREATE INDEX IF NOT EXISTS idx_apps_featured ON applications(is_featured);
CREATE INDEX IF NOT EXISTS idx_apps_downloads ON applications(download_count DESC);

-- 4. Activation Codes (Strict Single-Device Memberships)
CREATE TABLE IF NOT EXISTS activation_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    label VARCHAR(120) DEFAULT 'عضوية VIP',
    duration_days INT NOT NULL CHECK (duration_days > 0),
    permissions JSONB NOT NULL DEFAULT '["vip_access"]'::jsonb,
    allowed_app_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    allow_all_apps BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(20) NOT NULL DEFAULT 'unused' CHECK (status IN ('unused', 'active', 'expired', 'revoked')),
    redeemed_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    redeemed_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    bound_device_id VARCHAR(128),
    bound_device_secret_hash TEXT,
    bound_device_label VARCHAR(160),
    bound_device_platform VARCHAR(60),
    bound_at TIMESTAMPTZ,
    last_verified_at TIMESTAMPTZ,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_codes_code ON activation_codes(code);
CREATE INDEX IF NOT EXISTS idx_codes_user ON activation_codes(redeemed_by_user_id);
CREATE INDEX IF NOT EXISTS idx_codes_status ON activation_codes(status);

-- 5. Device Binding Security Audit Log
CREATE TABLE IF NOT EXISTS device_bindings_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code_id UUID REFERENCES activation_codes(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    device_id VARCHAR(128) NOT NULL,
    device_label VARCHAR(160),
    action VARCHAR(40) NOT NULL,
    ip_address VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_devlog_user ON device_bindings_log(user_id, created_at DESC);

-- 6. Downloads History
CREATE TABLE IF NOT EXISTS downloads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    app_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    device_id VARCHAR(128),
    status VARCHAR(30) NOT NULL DEFAULT 'started',
    ip_address VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_downloads_user ON downloads(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_downloads_app ON downloads(app_id);

-- 7. App Reviews & Star Ratings (NEW!)
CREATE TABLE IF NOT EXISTS app_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (app_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_app ON app_reviews(app_id, created_at DESC);

-- 8. User Favorites / Wishlist (NEW!)
CREATE TABLE IF NOT EXISTS favorites (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    app_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, app_id)
);

-- 9. App Requests & Support Tickets (NEW!)
CREATE TABLE IF NOT EXISTS app_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(30) NOT NULL DEFAULT 'app_request' CHECK (type IN ('app_request', 'bug_report', 'support')),
    title VARCHAR(160) NOT NULL,
    details TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'rejected')),
    admin_reply TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_requests_user ON app_requests(user_id, created_at DESC);

-- 10. User Notifications (NEW!)
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE, -- NULL = broadcast to all users
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    category VARCHAR(30) NOT NULL DEFAULT 'system', -- 'system', 'update', 'ticket', 'membership'
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, created_at DESC);

-- 11. Announcements
CREATE TABLE IF NOT EXISTS announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(180) NOT NULL,
    body TEXT NOT NULL,
    type VARCHAR(30) NOT NULL DEFAULT 'announcement' CHECK (type IN ('announcement', 'important', 'notification')),
    image_url TEXT DEFAULT '',
    link_url TEXT DEFAULT '',
    link_label VARCHAR(80) DEFAULT 'عرض التفاصيل',
    is_visible BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Store Settings & Branding
CREATE TABLE IF NOT EXISTS store_settings (
    key VARCHAR(80) PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. DDoS IP Blacklist
CREATE TABLE IF NOT EXISTS ip_blacklist (
    ip_address VARCHAR(64) PRIMARY KEY,
    reason TEXT DEFAULT 'DDoS / Flood detected',
    is_permanent BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ,
    blocked_requests BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Default Categories
INSERT INTO categories (name, slug, icon, sort_order) VALUES
    ('أدوات', 'tools', 'wrench', 1),
    ('ألعاب', 'games', 'gamepad', 2),
    ('تصميم', 'design', 'palette', 3),
    ('تواصل', 'social', 'message', 4),
    ('تخصيص', 'customize', 'sparkles', 5)
ON CONFLICT (slug) DO NOTHING;

-- Default Settings
INSERT INTO store_settings (key, value) VALUES
    ('branding', '{
        "storeName": "ORION STORE",
        "tagline": "متجر التطبيقات الحصري — سرعة، أناقة، وحماية فائقة لجهازك",
        "logoUrl": "/assets/logo.svg",
        "heroTitle": "متجر تطبيقاتك المستقبلي بأعلى أداء وحماية",
        "heroSubtitle": "حمّل أحدث التطبيقات والألعاب بروابط مباشرة فائقة السرعة، مع عضوية مشفّرة مرتبطة بجهاز واحد فقط وتجربة أندرويد أصلية."
    }'::jsonb),
    ('store', '{
        "maintenanceMode": false,
        "allowRegistration": true,
        "supportContact": "support@orionstore.local"
    }'::jsonb),
    ('downloads', '{
        "signedUrlTtlSeconds": 300,
        "proxyStreamEnabled": true,
        "cdnNotice": "يدعم روابط CDN المباشرة والملفات الكبيرة حتى عدة جيجابايت"
    }'::jsonb),
    ('membership', '{
        "enforceDeviceBinding": true,
        "allowSelfUnbind": false,
        "defaultDurationDays": 30
    }'::jsonb),
    ('security', '{
        "maxLoginAttempts": 10,
        "strictDeviceSignature": true,
        "underAttackMode": false,
        "burstMaxPer10s": 45,
        "maxConcurrentPerIp": 20,
        "autoBanMinutes": 15,
        "whitelistedIps": ["127.0.0.1", "::1"]
    }'::jsonb)
ON CONFLICT (key) DO NOTHING;
