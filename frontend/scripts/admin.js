(function () {
  const esc = window.OrionToast.escapeHtml;

  const state = {
    user: null,
    activeTab: 'overview',
    apps: [],
    categories: [],
    codes: [],
    users: [],
    announcements: [],
    requests: [],
  };

  const tabTitles = {
    overview: 'نظرة عامة والإحصائيات',
    ddos: 'درع DDoS وسجل حماية الأجهزة',
    apps: 'إدارة التطبيقات والتصنيفات',
    codes: 'أكواد التفعيل وحماية الجهاز الواحد',
    users: 'إدارة المستخدمين والأجهزة',
    requests: 'طلبات التطبيقات وتذاكر الدعم',
    announcements: 'إدارة الإعلانات والتعاميم',
    branding: 'الهوية البصرية والشعار',
    settings: 'إعدادات المتجر والتحميل',
  };

  async function init() {
    bindStaticEvents();
    try {
      const pub = await window.OrionApi.get('/api/settings/public');
      if (pub.branding) applyBranding(pub.branding);
    } catch {}

    try {
      const me = await window.OrionApi.get('/api/auth/me');
      if (me.user?.role === 'admin') { state.user = me.user; enterAdmin(); }
      else showAdminAuth();
    } catch { showAdminAuth(); }
    finally { setTimeout(() => document.getElementById('app-loader').classList.add('hidden'), 240); }
  }

  function applyBranding(b) {
    const logo = window.OrionApi.resolveAsset(b.logoUrl);
    document.querySelectorAll('[data-brand-logo]').forEach((img) => { img.src = logo; img.onerror = () => (img.src = '/assets/logo.svg'); });
    document.querySelectorAll('[data-brand-name]').forEach((el) => (el.textContent = b.storeName || 'ORION STORE'));
  }

  function showAdminAuth() {
    document.getElementById('admin-auth-screen').style.display = 'flex';
    document.getElementById('admin-shell').style.display = 'none';
  }

  function enterAdmin() {
    document.getElementById('admin-auth-screen').style.display = 'none';
    document.getElementById('admin-shell').style.display = 'flex';
    document.getElementById('admin-user-pill').textContent = `Admin: ${state.user.username}`;
    switchTab('overview');
  }

  function switchTab(tab) {
    state.activeTab = tab;
    document.getElementById('admin-page-title').textContent = tabTitles[tab] || tab;
    document.querySelectorAll('.nav-item[data-tab]').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tab));
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.remove('open');

    const root = document.getElementById('admin-content');
    root.innerHTML = `<div class="skeleton" style="height:260px;"></div>`;

    if (tab === 'overview') renderOverview(root);
    else if (tab === 'ddos') renderDdosShield(root);
    else if (tab === 'apps') renderApps(root);
    else if (tab === 'codes') renderCodes(root);
    else if (tab === 'users') renderUsers(root);
    else if (tab === 'requests') renderRequests(root);
    else if (tab === 'announcements') renderAnnouncements(root);
    else if (tab === 'branding') renderBranding(root);
    else if (tab === 'settings') renderSettings(root);
  }

  /* ==================== 1. OVERVIEW ==================== */
  async function renderOverview(root) {
    try {
      const [data, sec] = await Promise.all([
        window.OrionApi.get('/api/settings/overview'),
        window.OrionApi.get('/api/security/status'),
      ]);
      const s = data.stats;

      root.innerHTML = `
        <div class="page-view">
          <div class="stats-grid">
            <div class="stat-card"><div class="stat-label">المستخدمون</div><div class="stat-value">${s.users}</div><div class="stat-sub">المحظورون: ${s.bannedUsers}</div></div>
            <div class="stat-card"><div class="stat-label">التطبيقات</div><div class="stat-value">${s.apps}</div><div class="stat-sub">المميزة: ${s.featuredApps}</div></div>
            <div class="stat-card"><div class="stat-label">العضويات النشطة</div><div class="stat-value">${s.activeMemberships}</div><div class="stat-sub">مرتبطة بجهاز واحد</div></div>
            <div class="stat-card"><div class="stat-label">التحميلات</div><div class="stat-value">${Number(s.totalDownloads).toLocaleString('ar-EG')}</div><div class="stat-sub">التقييمات: ${s.totalReviews || 0}</div></div>
            <div class="stat-card"><div class="stat-label">طلبات معلّقة</div><div class="stat-value" style="color:var(--sky-light);">${s.pendingRequests || 0}</div><div class="stat-sub">الإجمالي: ${s.totalRequests || 0}</div></div>
            <div class="stat-card"><div class="stat-label">هجمات DDoS محجوبة</div><div class="stat-value" style="color:#FDA4AF;">${sec.metrics.blockedRequests}</div><div class="stat-sub">IP محظور: ${sec.metrics.activeBansCount}</div></div>
          </div>

          <div class="form-grid-2">
            <div class="panel">
              <h4 style="margin-bottom:14px; color:var(--sky-light);">الأكثر تحميلاً</h4>
              ${
                data.topApps.length
                  ? data.topApps
                      .map(
                        (a) => `
                  <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 0; border-bottom:1px solid var(--border-subtle);">
                    <div style="display:flex; align-items:center; gap:10px;">
                      <img src="${esc(window.OrionApi.resolveAsset(a.icon_url))}" style="width:38px; height:38px; border-radius:10px; object-fit:cover;" onerror="this.src='/assets/logo.svg'" />
                      <div><strong>${esc(a.name)}</strong><div style="font-size:0.75rem; color:var(--text-muted);">v${esc(a.version)}</div></div>
                    </div>
                    <strong style="color:var(--sky-light);">${Number(a.download_count).toLocaleString('ar-EG')}</strong>
                  </div>`
                      )
                      .join('')
                  : '<p style="color:var(--text-muted);">لا توجد بيانات بعد.</p>'
              }
            </div>

            <div class="panel">
              <h4 style="margin-bottom:14px; color:var(--sky-light);">أحدث التحميلات</h4>
              ${
                data.recentDownloads.length
                  ? data.recentDownloads
                      .map(
                        (d) => `
                  <div style="display:flex; justify-content:space-between; padding:10px 0; border-bottom:1px solid var(--border-subtle); font-size:0.86rem;">
                    <span><strong>${esc(d.username)}</strong> حمّل <strong>${esc(d.app_name)}</strong></span>
                    <small style="color:var(--text-muted);">${new Date(d.created_at).toLocaleString('ar-EG')}</small>
                  </div>`
                      )
                      .join('')
                  : '<p style="color:var(--text-muted);">لا توجد تحميلات بعد.</p>'
              }
            </div>
          </div>
        </div>
      `;
    } catch (err) { root.innerHTML = `<div class="empty-state">${esc(err.message)}</div>`; }
  }

  /* ==================== 2. DDOS SHIELD & DEVICE AUDIT ==================== */
  async function renderDdosShield(root) {
    try {
      const [snap, devLogRes] = await Promise.all([
        window.OrionApi.get('/api/security/status'),
        window.OrionApi.get('/api/codes/device-logs'),
      ]);
      const m = snap.metrics;
      const cfg = snap.config;
      const devLogs = devLogRes.logs || [];

      root.innerHTML = `
        <div class="page-view">
          <div class="shield-hero ${cfg.underAttackMode ? 'under-attack' : ''}">
            <div style="display:flex; align-items:center; gap:16px;">
              <span class="shield-indicator"></span>
              <div>
                <h3 style="font-size:1.22rem; margin-bottom:4px;">${cfg.underAttackMode ? 'وضع التصدي للهجوم (Under Attack Mode) مفعّل!' : 'درع ORION Shield نشط ويعمل بكفاءة'}</h3>
                <p style="font-size:0.85rem; color:var(--text-secondary);">حماية تلقائية ضد هجمات الإغراق (HTTP Flood)، وSlowloris، والبوتات، وتعدّد الأجهزة.</p>
              </div>
            </div>
            <div class="actions-row">
              <button id="btn-toggle-uam" class="btn ${cfg.underAttackMode ? 'btn-secondary' : 'btn-primary'}">${cfg.underAttackMode ? 'إيقاف وضع الهجوم' : 'تفعيل Under Attack Mode'}</button>
              <button id="btn-refresh-ddos" class="btn btn-sky-soft">تحديث</button>
            </div>
          </div>

          <div class="stats-grid">
            <div class="stat-card"><div class="stat-label">إجمالي الطلبات</div><div class="stat-value">${m.totalRequests.toLocaleString('ar-EG')}</div><div class="stat-sub">اتصالات نشطة: ${m.activeConnections}</div></div>
            <div class="stat-card"><div class="stat-label">طلبات محجوبة</div><div class="stat-value" style="color:#FDA4AF;">${m.blockedRequests.toLocaleString('ar-EG')}</div><div class="stat-sub">حظر تلقائي: ${m.autoBansTriggered}</div></div>
            <div class="stat-card"><div class="stat-label">IPs محظورة الآن</div><div class="stat-value">${m.activeBansCount}</div><div class="stat-sub">IPs قيد المراقبة: ${m.trackedIps}</div></div>
          </div>

          <div class="form-grid-2">
            <div class="panel">
              <h4 style="margin-bottom:14px; color:var(--sky-light);">ضبط حساسية درع DDoS</h4>
              <form id="ddos-config-form">
                <div class="form-group"><label class="form-label">الحد الأقصى للطلبات لكل IP / 10 ثوانٍ</label><input name="burstMaxPer10s" type="number" min="10" max="500" class="form-control" value="${cfg.burstMaxPer10s}" /></div>
                <div class="form-group"><label class="form-label">الحد الأقصى للاتصالات المتزامنة (Slowloris)</label><input name="maxConcurrentPerIp" type="number" min="5" max="200" class="form-control" value="${cfg.maxConcurrentPerIp}" /></div>
                <div class="form-group"><label class="form-label">مدة الحظر التلقائي (دقائق)</label><input name="autoBanMinutes" type="number" min="1" max="1440" class="form-control" value="${cfg.autoBanMinutes}" /></div>
                <div class="form-group"><label class="form-label">Whitelist IPs</label><input name="whitelistedIps" class="form-control" style="direction:ltr;" value="${esc((cfg.whitelistedIps || []).join(', '))}" /></div>
                <button type="submit" class="btn btn-primary" style="width:100%;">حفظ قواعد الحماية</button>
              </form>
            </div>

            <div class="panel">
              <h4 style="margin-bottom:14px; color:#FDA4AF;">حظر عنوان IP يدوياً</h4>
              <form id="manual-ban-form">
                <div class="form-group"><label class="form-label">عنوان IP</label><input name="ip" class="form-control" style="direction:ltr;" placeholder="185.220.101.4" required /></div>
                <div class="form-group"><label class="form-label">السبب</label><input name="reason" class="form-control" value="محاولة هجوم DDoS" /></div>
                <div class="form-group"><label class="form-label">المدة (دقائق)</label><input name="minutes" type="number" min="1" class="form-control" value="60" /></div>
                <label class="toggle-row"><span>حظر دائم</span><input name="permanent" type="checkbox" /></label>
                <button type="submit" class="btn btn-danger" style="width:100%;">حظر العنوان</button>
              </form>
            </div>
          </div>

          <div class="panel">
            <h4 style="margin-bottom:14px; color:#FDA4AF;">العناوين المحظورة (${snap.activeBans.length})</h4>
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>IP</th><th>السبب</th><th>المحاولات</th><th>ينتهي</th><th>إجراء</th></tr></thead>
                <tbody>
                  ${
                    snap.activeBans.length
                      ? snap.activeBans.map((b) => `<tr><td><span class="code-mono">${esc(b.ip)}</span></td><td>${esc(b.reason)}</td><td>${b.blockedHits}</td><td>${b.permanent ? '<span class="status-badge status-banned">دائم</span>' : new Date(b.expiresAt).toLocaleString('ar-EG')}</td><td><button class="btn btn-sky-soft btn-sm" data-unban-ip="${esc(b.ip)}">فك الحظر</button></td></tr>`).join('')
                      : '<tr><td colspan="5" style="text-align:center; padding:22px; color:var(--text-muted);">لا توجد عناوين محظورة</td></tr>'
                  }
                </tbody>
              </table>
            </div>
          </div>

          <div class="panel">
            <h4 style="margin-bottom:14px; color:var(--sky-light);">سجل مراقبة ربط الأجهزة (محاولات تعدد الأجهزة)</h4>
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>المستخدم</th><th>الكود</th><th>الحدث</th><th>الجهاز</th><th>IP</th><th>الوقت</th></tr></thead>
                <tbody>
                  ${
                    devLogs.length
                      ? devLogs.map((l) => `<tr><td><strong>${esc(l.username || '—')}</strong></td><td><span class="code-mono">${esc(l.code || '—')}</span></td><td><span class="status-badge ${l.action === 'rejected_mismatch' ? 'status-banned' : 'status-active'}">${esc(l.action)}</span></td><td>${esc(l.device_label || l.device_id)}</td><td><span class="code-mono">${esc(l.ip_address || '')}</span></td><td>${new Date(l.created_at).toLocaleString('ar-EG')}</td></tr>`).join('')
                      : '<tr><td colspan="6" style="text-align:center; padding:22px; color:var(--text-muted);">لا توجد أحداث أجهزة بعد</td></tr>'
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;

      root.querySelector('#btn-refresh-ddos').onclick = () => renderDdosShield(root);
      root.querySelector('#btn-toggle-uam').onclick = async () => {
        try { await window.OrionApi.put('/api/security/config', { ...cfg, underAttackMode: !cfg.underAttackMode }); window.OrionToast.success('تم تحديث وضع الهجوم'); renderDdosShield(root); } catch (e) { window.OrionToast.error(e.message); }
      };
      root.querySelector('#ddos-config-form').onsubmit = async (e) => {
        e.preventDefault(); const f = e.target;
        try { const r = await window.OrionApi.put('/api/security/config', { underAttackMode: cfg.underAttackMode, burstMaxPer10s: Number(f.burstMaxPer10s.value), maxConcurrentPerIp: Number(f.maxConcurrentPerIp.value), autoBanMinutes: Number(f.autoBanMinutes.value), whitelistedIps: f.whitelistedIps.value }); window.OrionToast.success(r.message); renderDdosShield(root); } catch (er) { window.OrionToast.error(er.message); }
      };
      root.querySelector('#manual-ban-form').onsubmit = async (e) => {
        e.preventDefault(); const f = e.target;
        try { const r = await window.OrionApi.post('/api/security/ban', { ip: f.ip.value.trim(), reason: f.reason.value.trim(), minutes: Number(f.minutes.value), permanent: f.permanent.checked }); window.OrionToast.success(r.message); renderDdosShield(root); } catch (er) { window.OrionToast.error(er.message); }
      };
      root.querySelectorAll('[data-unban-ip]').forEach((b) => b.onclick = async () => {
        try { const r = await window.OrionApi.del(`/api/security/ban/${encodeURIComponent(b.dataset.unbanIp)}`); window.OrionToast.success(r.message); renderDdosShield(root); } catch (er) { window.OrionToast.error(er.message); }
      });
    } catch (err) { root.innerHTML = `<div class="empty-state">${esc(err.message)}</div>`; }
  }

  /* ==================== 3. APPS & CATEGORIES ==================== */
  async function renderApps(root) {
    try {
      const [appsRes, catRes] = await Promise.all([
        window.OrionApi.get('/api/apps?includeAll=true'),
        window.OrionApi.get('/api/categories'),
      ]);
      state.apps = appsRes.apps || [];
      state.categories = catRes.categories || [];

      root.innerHTML = `
        <div class="page-view">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:18px;">
            <h3>التطبيقات (${state.apps.length})</h3>
            <div class="actions-row">
              <button id="btn-manage-categories" class="btn btn-sky-soft">التصنيفات</button>
              <button id="btn-add-app" class="btn btn-primary">+ إضافة تطبيق</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>التطبيق</th><th>التصنيف</th><th>الإصدار / الحجم</th><th>العضوية</th><th>التقييم</th><th>التحميلات</th><th>إجراءات</th></tr></thead>
              <tbody>
                ${
                  state.apps.length
                    ? state.apps.map((a) => `
                    <tr>
                      <td>
                        <div style="display:flex; align-items:center; gap:10px;">
                          <img src="${esc(window.OrionApi.resolveAsset(a.icon_url))}" style="width:42px; height:42px; border-radius:11px; object-fit:cover;" onerror="this.src='/assets/logo.svg'" />
                          <div><strong>${esc(a.name)}</strong><div style="font-size:0.75rem; color:var(--text-muted);">${esc(a.developer_name || '')}</div></div>
                        </div>
                      </td>
                      <td>${esc(a.category_name || '—')}</td>
                      <td>v${esc(a.version)} • ${esc(a.file_size_label)}</td>
                      <td>${a.requires_membership ? '<span class="pill vip">VIP</span>' : '<span class="pill updated">مجاني</span>'}</td>
                      <td style="color:#FBBF24;">★ ${Number(a.avg_rating || 0).toFixed(1)} (${a.review_count || 0})</td>
                      <td>${Number(a.download_count || 0)}</td>
                      <td>
                        <div class="actions-row">
                          <button class="btn btn-secondary btn-sm" data-edit-app="${a.id}">تعديل</button>
                          <button class="btn btn-danger btn-sm" data-del-app="${a.id}">حذف</button>
                        </div>
                      </td>
                    </tr>`).join('')
                    : '<tr><td colspan="7" style="text-align:center; padding:28px; color:var(--text-muted);">لا توجد تطبيقات بعد</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>
      `;

      root.querySelector('#btn-add-app').onclick = () => openAppModal(null);
      root.querySelector('#btn-manage-categories').onclick = openCategoriesModal;
      root.querySelectorAll('[data-edit-app]').forEach((b) => b.onclick = () => openAppModal(state.apps.find((x) => x.id === b.dataset.editApp)));
      root.querySelectorAll('[data-del-app]').forEach((b) => b.onclick = async () => {
        if (!confirm('حذف التطبيق نهائياً؟')) return;
        try { await window.OrionApi.del(`/api/apps/${b.dataset.delApp}`); window.OrionToast.success('تم الحذف'); renderApps(root); } catch (e) { window.OrionToast.error(e.message); }
      });
    } catch (err) { root.innerHTML = `<div class="empty-state">${esc(err.message)}</div>`; }
  }

  function openAppModal(app) {
    const isEdit = Boolean(app);
    const modal = document.getElementById('admin-modal');
    const box = document.getElementById('admin-modal-content');
    const shotsText = Array.isArray(app?.screenshots) ? app.screenshots.join('\n') : '';

    box.innerHTML = `
      <div class="modal-header"><h3>${isEdit ? 'تعديل التطبيق' : 'إضافة تطبيق جديد'}</h3><button class="icon-btn" id="close-admin-modal">✕</button></div>
      <form id="app-form" enctype="multipart/form-data">
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">اسم التطبيق *</label><input name="name" class="form-control" required value="${esc(app?.name || '')}" /></div>
          <div class="form-group"><label class="form-label">اسم المطوّر</label><input name="developer_name" class="form-control" value="${esc(app?.developer_name || 'ORION Team')}" /></div>
          <div class="form-group"><label class="form-label">التصنيف</label>
            <select name="category_id" class="form-control">
              <option value="">بدون تصنيف</option>
              ${state.categories.map((c) => `<option value="${c.id}" ${app?.category_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label class="form-label">إصدار الأندرويد المطلوب</label><input name="min_android" class="form-control" value="${esc(app?.min_android || 'Android 8.0+')}" /></div>
          <div class="form-group"><label class="form-label">رقم الإصدار *</label><input name="version" class="form-control" required value="${esc(app?.version || '1.0.0')}" /></div>
          <div class="form-group"><label class="form-label">الحجم للعرض *</label><input name="file_size_label" class="form-control" required value="${esc(app?.file_size_label || '50 MB')}" /></div>
        </div>
        <div class="form-group"><label class="form-label">رابط التحميل المباشر (HTTPS / CDN / R2) *</label><input name="download_url" type="url" class="form-control" style="direction:ltr;" required placeholder="https://cdn.example.com/app.apk" value="${esc(app?.download_url || '')}" /></div>
        <div class="form-group"><label class="form-label">أيقونة التطبيق (اختياري)</label><input name="icon" type="file" accept="image/*" class="form-control" /></div>
        <div class="form-group"><label class="form-label">روابط لقطات الشاشة (رابط في كل سطر — اختياري)</label><textarea name="screenshots" class="form-control" style="direction:ltr; min-height:66px;" placeholder="https://example.com/shot1.jpg">${esc(shotsText)}</textarea></div>
        <div class="form-group"><label class="form-label">الوصف *</label><textarea name="description" class="form-control" required>${esc(app?.description || '')}</textarea></div>
        <div class="form-group"><label class="form-label">سجل التحديثات</label><textarea name="changelog" class="form-control" style="min-height:62px;">${esc(app?.changelog || '')}</textarea></div>
        <div class="form-grid-2">
          <label class="toggle-row"><span>تطبيق مميز</span><input name="is_featured" type="checkbox" ${app?.is_featured ? 'checked' : ''} /></label>
          <label class="toggle-row"><span>يتطلب عضوية VIP (جهاز واحد)</span><input name="requires_membership" type="checkbox" ${app?.requires_membership ? 'checked' : ''} /></label>
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;">${isEdit ? 'حفظ التعديلات' : 'إضافة التطبيق'}</button>
      </form>
    `;
    modal.classList.add('open');
    document.getElementById('close-admin-modal').onclick = () => modal.classList.remove('open');
    document.getElementById('app-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      fd.set('is_featured', e.target.is_featured.checked ? 'true' : 'false');
      fd.set('requires_membership', e.target.requires_membership.checked ? 'true' : 'false');
      fd.set('is_published', 'true');
      try {
        if (isEdit) await window.OrionApi.put(`/api/apps/${app.id}`, fd);
        else await window.OrionApi.post('/api/apps', fd);
        window.OrionToast.success(isEdit ? 'تم تحديث التطبيق' : 'تم إضافة التطبيق');
        modal.classList.remove('open');
        renderApps(document.getElementById('admin-content'));
      } catch (err) { window.OrionToast.error(err.message); }
    };
  }

  function openCategoriesModal() {
    const modal = document.getElementById('admin-modal');
    const box = document.getElementById('admin-modal-content');
    box.innerHTML = `
      <div class="modal-header"><h3>إدارة التصنيفات</h3><button class="icon-btn" id="close-admin-modal">✕</button></div>
      <form id="cat-create-form" style="display:flex; gap:8px; margin-bottom:18px;">
        <input id="new-cat-name" class="form-control" placeholder="اسم التصنيف الجديد..." required />
        <button type="submit" class="btn btn-primary">إضافة</button>
      </form>
      ${state.categories.map((c) => `<div class="toggle-row"><span><strong>${esc(c.name)}</strong> (${c.apps_count || 0})</span><button class="btn btn-danger btn-sm" data-del-cat="${c.id}">حذف</button></div>`).join('')}
    `;
    modal.classList.add('open');
    document.getElementById('close-admin-modal').onclick = () => modal.classList.remove('open');
    document.getElementById('cat-create-form').onsubmit = async (e) => {
      e.preventDefault();
      try { await window.OrionApi.post('/api/categories', { name: document.getElementById('new-cat-name').value.trim() }); window.OrionToast.success('تمت الإضافة'); modal.classList.remove('open'); renderApps(document.getElementById('admin-content')); } catch (er) { window.OrionToast.error(er.message); }
    };
    box.querySelectorAll('[data-del-cat]').forEach((b) => b.onclick = async () => {
      try { await window.OrionApi.del(`/api/categories/${b.dataset.delCat}`); window.OrionToast.success('تم الحذف'); modal.classList.remove('open'); renderApps(document.getElementById('admin-content')); } catch (er) { window.OrionToast.error(er.message); }
    });
  }

  /* ==================== 4. CODES ==================== */
  async function renderCodes(root) {
    try {
      const [codesRes, appsRes] = await Promise.all([window.OrionApi.get('/api/codes'), window.OrionApi.get('/api/apps?includeAll=true')]);
      state.codes = codesRes.codes || [];
      state.apps = appsRes.apps || [];
      const statusAr = { unused: 'غير مستخدم', active: 'نشط', expired: 'منتهي', revoked: 'ملغي' };

      root.innerHTML = `
        <div class="page-view">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:18px;">
            <h3>أكواد العضويات (${state.codes.length})</h3>
            <button id="btn-create-code" class="btn btn-primary">+ إنشاء أكواد تفعيل</button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>الكود</th><th>المدة / التسمية</th><th>الحالة</th><th>المستخدم</th><th>الجهاز المرتبط (جهاز واحد)</th><th>الانتهاء</th><th>إجراءات</th></tr></thead>
              <tbody>
                ${
                  state.codes.length
                    ? state.codes.map((c) => `
                    <tr>
                      <td><span class="code-mono">${esc(c.code)}</span> <button class="btn btn-secondary btn-sm" style="padding:3px 7px;" data-copy-code="${esc(c.code)}">نسخ</button></td>
                      <td><strong>${esc(c.label)}</strong><div style="font-size:0.75rem; color:var(--text-muted);">${c.duration_days} يوم • ${c.allow_all_apps ? 'كل التطبيقات' : `${(c.allowed_app_ids || []).length} تطبيق`}</div></td>
                      <td><span class="status-badge status-${c.status}">${statusAr[c.status] || c.status}</span></td>
                      <td>${esc(c.redeemed_by_username || '—')}</td>
                      <td>${c.bound_device_id ? `<div><strong>${esc(c.bound_device_label || 'جهاز')}</strong><div style="font-size:0.72rem; color:var(--text-muted); direction:ltr;">${esc(c.bound_device_id.slice(0, 18))}...</div></div>` : 'غير مرتبط'}</td>
                      <td>${c.expires_at ? new Date(c.expires_at).toLocaleDateString('ar-EG') : 'عند التفعيل'}</td>
                      <td>
                        <div class="actions-row">
                          ${c.bound_device_id ? `<button class="btn btn-sky-soft btn-sm" data-reset-dev="${c.id}">فك الجهاز</button>` : ''}
                          <button class="btn btn-secondary btn-sm" data-reissue-code="${c.id}">إعادة إصدار</button>
                          ${c.status !== 'revoked' ? `<button class="btn btn-danger btn-sm" data-revoke-code="${c.id}">إلغاء</button>` : ''}
                          <button class="btn btn-danger btn-sm" data-delete-code="${c.id}">حذف</button>
                        </div>
                      </td>
                    </tr>`).join('')
                    : '<tr><td colspan="7" style="text-align:center; padding:28px; color:var(--text-muted);">لا توجد أكواد بعد</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>
      `;

      root.querySelector('#btn-create-code').onclick = openCreateCodeModal;
      root.querySelectorAll('[data-copy-code]').forEach((b) => b.onclick = () => { navigator.clipboard?.writeText(b.dataset.copyCode); window.OrionToast.success('تم نسخ الكود'); });
      root.querySelectorAll('[data-reset-dev]').forEach((b) => b.onclick = async () => {
        try { const r = await window.OrionApi.post(`/api/codes/${b.dataset.resetDev}/reset-device`, {}); window.OrionToast.success(r.message); renderCodes(root); } catch (e) { window.OrionToast.error(e.message); }
      });
      root.querySelectorAll('[data-revoke-code]').forEach((b) => b.onclick = async () => {
        if (!confirm('إلغاء الكود؟')) return;
        try { const r = await window.OrionApi.post(`/api/codes/${b.dataset.revokeCode}/revoke`, {}); window.OrionToast.success(r.message); renderCodes(root); } catch (e) { window.OrionToast.error(e.message); }
      });
      root.querySelectorAll('[data-reissue-code]').forEach((b) => b.onclick = async () => {
        if (!confirm('إعادة إصدار الكود؟')) return;
        try { const r = await window.OrionApi.post(`/api/codes/${b.dataset.reissueCode}/reissue`, {}); window.OrionToast.success(r.message); renderCodes(root); } catch (e) { window.OrionToast.error(e.message); }
      });
      root.querySelectorAll('[data-delete-code]').forEach((b) => b.onclick = async () => {
        if (!confirm('حذف الكود نهائياً؟')) return;
        try { await window.OrionApi.del(`/api/codes/${b.dataset.deleteCode}`); window.OrionToast.success('تم الحذف'); renderCodes(root); } catch (e) { window.OrionToast.error(e.message); }
      });
    } catch (err) { root.innerHTML = `<div class="empty-state">${esc(err.message)}</div>`; }
  }

  function openCreateCodeModal() {
    const modal = document.getElementById('admin-modal');
    const box = document.getElementById('admin-modal-content');
    box.innerHTML = `
      <div class="modal-header"><h3>إنشاء أكواد تفعيل ORION</h3><button class="icon-btn" id="close-admin-modal">✕</button></div>
      <form id="code-gen-form">
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">تسمية العضوية</label><input name="label" class="form-control" value="عضوية VIP" required /></div>
          <div class="form-group"><label class="form-label">المدة (أيام)</label><input name="duration_days" type="number" min="1" class="form-control" value="30" required /></div>
          <div class="form-group"><label class="form-label">عدد الأكواد (1-50)</label><input name="quantity" type="number" min="1" max="50" class="form-control" value="1" required /></div>
          <div class="form-group"><label class="form-label">البادئة</label><input name="prefix" class="form-control" value="ORN" maxlength="8" style="direction:ltr;" /></div>
        </div>
        <label class="toggle-row"><span>السماح بجميع التطبيقات</span><input id="allow-all-toggle" type="checkbox" checked /></label>
        <div id="specific-apps-wrap" style="display:none; margin-bottom:14px;">
          <div class="checklist-box">${state.apps.map((a) => `<label class="check-item"><input type="checkbox" name="allowed_app" value="${a.id}" /> ${esc(a.name)}</label>`).join('')}</div>
        </div>
        <div class="form-group"><label class="form-label">الصلاحيات</label><input name="permissions" class="form-control" style="direction:ltr;" value="vip_access,priority_download" /></div>
        <button type="submit" class="btn btn-primary" style="width:100%;">توليد الأكواد الآن</button>
      </form>
    `;
    modal.classList.add('open');
    document.getElementById('close-admin-modal').onclick = () => modal.classList.remove('open');
    const toggle = document.getElementById('allow-all-toggle');
    toggle.onchange = () => (document.getElementById('specific-apps-wrap').style.display = toggle.checked ? 'none' : 'block');
    document.getElementById('code-gen-form').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      try {
        const res = await window.OrionApi.post('/api/codes', {
          label: f.label.value.trim(),
          duration_days: Number(f.duration_days.value),
          quantity: Number(f.quantity.value),
          prefix: f.prefix.value.trim(),
          allow_all_apps: toggle.checked,
          allowed_app_ids: Array.from(f.querySelectorAll('input[name="allowed_app"]:checked')).map((i) => i.value),
          permissions: f.permissions.value.split(',').map((s) => s.trim()).filter(Boolean),
        });
        window.OrionToast.success(res.message);
        modal.classList.remove('open');
        renderCodes(document.getElementById('admin-content'));
      } catch (err) { window.OrionToast.error(err.message); }
    };
  }

  /* ==================== 5. USERS ==================== */
  async function renderUsers(root) {
    try {
      const res = await window.OrionApi.get('/api/users');
      state.users = res.users || [];
      root.innerHTML = `
        <div class="page-view">
          <h3 style="margin-bottom:18px;">المستخدمون (${state.users.length})</h3>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>المستخدم</th><th>الدور</th><th>العضوية</th><th>الجهاز المرتبط</th><th>الحالة</th><th>إجراءات</th></tr></thead>
              <tbody>
                ${state.users.map((u) => `
                  <tr>
                    <td><strong>${esc(u.username)}</strong><div style="font-size:0.75rem; color:var(--text-muted);">${esc(u.email)}</div></td>
                    <td>${u.role === 'admin' ? '<span class="pill vip">Admin</span>' : '<span class="pill">User</span>'}</td>
                    <td>${u.membership_status === 'active' ? `<strong>${esc(u.membership_label)}</strong>` : 'مجاني'}</td>
                    <td>${u.bound_device_id ? esc(u.bound_device_label || u.bound_device_id.slice(0, 14)) : '—'}</td>
                    <td>${u.is_banned ? '<span class="status-badge status-banned">محظور</span>' : '<span class="status-badge status-active">نشط</span>'}</td>
                    <td>
                      <div class="actions-row">
                        <button class="btn btn-secondary btn-sm" data-role-user="${u.id}" data-next-role="${u.role === 'admin' ? 'user' : 'admin'}">${u.role === 'admin' ? 'سحب الإدارة' : 'ترقية لإدارة'}</button>
                        ${u.bound_device_id ? `<button class="btn btn-sky-soft btn-sm" data-reset-user-dev="${u.id}">فك الجهاز</button>` : ''}
                        <button class="btn ${u.is_banned ? 'btn-primary' : 'btn-danger'} btn-sm" data-ban-user="${u.id}" data-next-ban="${!u.is_banned}">${u.is_banned ? 'إلغاء الحظر' : 'حظر'}</button>
                      </div>
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      root.querySelectorAll('[data-ban-user]').forEach((b) => b.onclick = async () => {
        const isBanned = b.dataset.nextBan === 'true';
        const reason = isBanned ? prompt('سبب الحظر:') || '' : '';
        try { const r = await window.OrionApi.put(`/api/users/${b.dataset.banUser}/ban`, { is_banned: isBanned, ban_reason: reason }); window.OrionToast.success(r.message); renderUsers(root); } catch (e) { window.OrionToast.error(e.message); }
      });
      root.querySelectorAll('[data-role-user]').forEach((b) => b.onclick = async () => {
        try { const r = await window.OrionApi.put(`/api/users/${b.dataset.roleUser}/permissions`, { role: b.dataset.nextRole, permissions: b.dataset.nextRole === 'admin' ? ['manage_apps', 'manage_codes', 'manage_users', 'manage_security'] : [] }); window.OrionToast.success(r.message); renderUsers(root); } catch (e) { window.OrionToast.error(e.message); }
      });
      root.querySelectorAll('[data-reset-user-dev]').forEach((b) => b.onclick = async () => {
        try { const r = await window.OrionApi.post(`/api/users/${b.dataset.resetUserDev}/reset-device`, {}); window.OrionToast.success(r.message); renderUsers(root); } catch (e) { window.OrionToast.error(e.message); }
      });
    } catch (err) { root.innerHTML = `<div class="empty-state">${esc(err.message)}</div>`; }
  }

  /* ==================== 6. REQUESTS & SUPPORT TICKETS ==================== */
  async function renderRequests(root) {
    try {
      const res = await window.OrionApi.get('/api/requests');
      state.requests = res.requests || [];
      const typeAr = { app_request: 'طلب تطبيق', bug_report: 'بلاغ مشكلة', support: 'دعم / فك جهاز' };
      const stAr = { pending: 'معلّق', in_progress: 'قيد التنفيذ', completed: 'مكتمل', rejected: 'مغلق' };

      root.innerHTML = `
        <div class="page-view">
          <h3 style="margin-bottom:18px;">طلبات المستخدمين والتذاكر (${state.requests.length})</h3>
          ${
            state.requests.length
              ? state.requests.map((r) => `
              <div class="panel">
                <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:8px;">
                  <div>
                    <span class="pill vip">${typeAr[r.type] || r.type}</span>
                    <strong style="margin:0 8px;">${esc(r.title)}</strong>
                    <small style="color:var(--text-muted);">بواسطة ${esc(r.username)}</small>
                  </div>
                  <span class="status-badge status-${r.status}">${stAr[r.status] || r.status}</span>
                </div>
                <p style="font-size:0.87rem; color:var(--text-secondary); margin-bottom:12px;">${esc(r.details)}</p>
                <form class="ticket-reply-form" data-ticket-id="${r.id}" style="display:flex; flex-wrap:wrap; gap:8px;">
                  <input name="admin_reply" class="form-control" style="flex:1; min-width:220px;" placeholder="اكتب ردك للمستخدم..." value="${esc(r.admin_reply || '')}" />
                  <select name="status" class="form-control" style="width:auto;">
                    <option value="pending" ${r.status === 'pending' ? 'selected' : ''}>معلّق</option>
                    <option value="in_progress" ${r.status === 'in_progress' ? 'selected' : ''}>قيد التنفيذ</option>
                    <option value="completed" ${r.status === 'completed' ? 'selected' : ''}>مكتمل</option>
                    <option value="rejected" ${r.status === 'rejected' ? 'selected' : ''}>مغلق</option>
                  </select>
                  <button type="submit" class="btn btn-primary btn-sm">حفظ وإشعار المستخدم</button>
                  <button type="button" class="btn btn-danger btn-sm" data-del-req="${r.id}">حذف</button>
                </form>
              </div>`).join('')
              : '<div class="empty-state">لا توجد طلبات أو تذاكر حالياً.</div>'
          }
        </div>
      `;

      root.querySelectorAll('.ticket-reply-form').forEach((f) => {
        f.onsubmit = async (e) => {
          e.preventDefault();
          try {
            const r = await window.OrionApi.put(`/api/requests/${f.dataset.ticketId}`, {
              admin_reply: f.admin_reply.value.trim(),
              status: f.status.value,
            });
            window.OrionToast.success(r.message);
            renderRequests(root);
          } catch (err) { window.OrionToast.error(err.message); }
        };
      });
      root.querySelectorAll('[data-del-req]').forEach((b) => b.onclick = async () => {
        if (!confirm('حذف التذكرة؟')) return;
        try { await window.OrionApi.del(`/api/requests/${b.dataset.delReq}`); window.OrionToast.success('تم الحذف'); renderRequests(root); } catch (e) { window.OrionToast.error(e.message); }
      });
    } catch (err) { root.innerHTML = `<div class="empty-state">${esc(err.message)}</div>`; }
  }

  /* ==================== 7. ANNOUNCEMENTS, 8. BRANDING, 9. SETTINGS ==================== */
  async function renderAnnouncements(root) {
    try {
      const res = await window.OrionApi.get('/api/announcements?all=true');
      state.announcements = res.announcements || [];
      root.innerHTML = `
        <div class="page-view">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:18px;">
            <h3>الإعلانات (${state.announcements.length})</h3>
            <button id="btn-add-ann" class="btn btn-primary">+ إعلان جديد</button>
          </div>
          ${
            state.announcements.length
              ? state.announcements.map((a) => `
              <div class="panel" style="display:flex; justify-content:space-between; gap:14px; flex-wrap:wrap;">
                <div style="flex:1; min-width:240px;">
                  <div style="display:flex; gap:8px; margin-bottom:6px;"><span class="pill vip">${esc(a.type)}</span><span class="pill">${a.is_visible ? 'ظاهر' : 'مخفي'}</span></div>
                  <h4 style="margin-bottom:6px;">${esc(a.title)}</h4>
                  <p style="font-size:0.86rem; color:var(--text-secondary);">${esc(a.body)}</p>
                </div>
                <div class="actions-row">
                  <button class="btn btn-secondary btn-sm" data-edit-ann="${a.id}">تعديل</button>
                  <button class="btn btn-danger btn-sm" data-del-ann="${a.id}">حذف</button>
                </div>
              </div>`).join('')
              : '<div class="empty-state">لا توجد إعلانات بعد.</div>'
          }
        </div>
      `;
      root.querySelector('#btn-add-ann').onclick = () => openAnnModal(null);
      root.querySelectorAll('[data-edit-ann]').forEach((b) => b.onclick = () => openAnnModal(state.announcements.find((x) => x.id === b.dataset.editAnn)));
      root.querySelectorAll('[data-del-ann]').forEach((b) => b.onclick = async () => {
        if (!confirm('حذف الإعلان؟')) return;
        try { await window.OrionApi.del(`/api/announcements/${b.dataset.delAnn}`); window.OrionToast.success('تم الحذف'); renderAnnouncements(root); } catch (e) { window.OrionToast.error(e.message); }
      });
    } catch (err) { root.innerHTML = `<div class="empty-state">${esc(err.message)}</div>`; }
  }

  function openAnnModal(ann) {
    const isEdit = Boolean(ann);
    const modal = document.getElementById('admin-modal');
    const box = document.getElementById('admin-modal-content');
    box.innerHTML = `
      <div class="modal-header"><h3>${isEdit ? 'تعديل الإعلان' : 'إنشاء إعلان'}</h3><button class="icon-btn" id="close-admin-modal">✕</button></div>
      <form id="ann-form" enctype="multipart/form-data">
        <div class="form-group"><label class="form-label">العنوان *</label><input name="title" class="form-control" required value="${esc(ann?.title || '')}" /></div>
        <div class="form-group"><label class="form-label">النوع</label>
          <select name="type" class="form-control">
            <option value="announcement" ${ann?.type === 'announcement' ? 'selected' : ''}>إعلان عام</option>
            <option value="important" ${ann?.type === 'important' ? 'selected' : ''}>تعميم مهم</option>
            <option value="notification" ${ann?.type === 'notification' ? 'selected' : ''}>إشعار</option>
          </select>
        </div>
        <div class="form-group"><label class="form-label">النص *</label><textarea name="body" class="form-control" required>${esc(ann?.body || '')}</textarea></div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">رابط (اختياري)</label><input name="link_url" type="url" class="form-control" style="direction:ltr;" value="${esc(ann?.link_url || '')}" /></div>
          <div class="form-group"><label class="form-label">نص الزر</label><input name="link_label" class="form-control" value="${esc(ann?.link_label || 'فتح الرابط')}" /></div>
        </div>
        <div class="form-group"><label class="form-label">صورة الإعلان</label><input name="image" type="file" accept="image/*" class="form-control" /></div>
        <label class="toggle-row"><span>إظهار للمستخدمين</span><input name="is_visible" type="checkbox" ${ann ? (ann.is_visible ? 'checked' : '') : 'checked'} /></label>
        <button type="submit" class="btn btn-primary" style="width:100%;">${isEdit ? 'حفظ' : 'نشر'}</button>
      </form>
    `;
    modal.classList.add('open');
    document.getElementById('close-admin-modal').onclick = () => modal.classList.remove('open');
    document.getElementById('ann-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      fd.set('is_visible', e.target.is_visible.checked ? 'true' : 'false');
      try {
        if (isEdit) await window.OrionApi.put(`/api/announcements/${ann.id}`, fd);
        else await window.OrionApi.post('/api/announcements', fd);
        window.OrionToast.success('تم الحفظ');
        modal.classList.remove('open');
        renderAnnouncements(document.getElementById('admin-content'));
      } catch (err) { window.OrionToast.error(err.message); }
    };
  }

  async function renderBranding(root) {
    const res = await window.OrionApi.get('/api/settings/admin');
    const b = res.settings?.branding || {};
    root.innerHTML = `
      <div class="page-view">
        <div class="panel">
          <h3 style="margin-bottom:18px; color:var(--sky-light);">تخصيص اسم وشعار المتجر</h3>
          <form id="branding-form" enctype="multipart/form-data">
            <div style="display:flex; align-items:center; gap:18px; margin-bottom:20px; flex-wrap:wrap;">
              <img src="${esc(window.OrionApi.resolveAsset(b.logoUrl))}" style="width:84px; height:84px; border-radius:22px; object-fit:cover; border:2px solid var(--border-sky);" onerror="this.src='/assets/logo.svg'" />
              <div class="form-group" style="flex:1; margin:0;"><label class="form-label">رفع شعار خاص بك</label><input name="logo" type="file" accept="image/*" class="form-control" /></div>
            </div>
            <div class="form-grid-2">
              <div class="form-group"><label class="form-label">اسم المتجر</label><input name="storeName" class="form-control" value="${esc(b.storeName || 'ORION STORE')}" /></div>
              <div class="form-group"><label class="form-label">الوصف القصير</label><input name="tagline" class="form-control" value="${esc(b.tagline || '')}" /></div>
            </div>
            <div class="form-group"><label class="form-label">عنوان Hero</label><input name="heroTitle" class="form-control" value="${esc(b.heroTitle || '')}" /></div>
            <div class="form-group"><label class="form-label">وصف Hero</label><textarea name="heroSubtitle" class="form-control">${esc(b.heroSubtitle || '')}</textarea></div>
            <div class="actions-row">
              <button type="submit" class="btn btn-primary">حفظ الهوية</button>
              <button type="button" id="reset-logo-btn" class="btn btn-secondary">استعادة شعار ORION الافتراضي</button>
            </div>
          </form>
        </div>
      </div>
    `;
    root.querySelector('#branding-form').onsubmit = async (e) => {
      e.preventDefault();
      try { const r = await window.OrionApi.put('/api/settings/branding', new FormData(e.target)); applyBranding(r.branding); window.OrionToast.success(r.message); renderBranding(root); } catch (err) { window.OrionToast.error(err.message); }
    };
    root.querySelector('#reset-logo-btn').onclick = async () => {
      const fd = new FormData(); fd.set('resetLogo', 'true');
      try { const r = await window.OrionApi.put('/api/settings/branding', fd); applyBranding(r.branding); window.OrionToast.success('تمت استعادة الشعار'); renderBranding(root); } catch (err) { window.OrionToast.error(err.message); }
    };
  }

  async function renderSettings(root) {
    const res = await window.OrionApi.get('/api/settings/admin');
    const st = res.settings || {};
    const store = st.store || {}, dl = st.downloads || {}, mem = st.membership || {};
    root.innerHTML = `
      <div class="page-view">
        <div class="form-grid-2">
          <div class="panel">
            <h4 style="margin-bottom:14px; color:var(--sky-light);">إعدادات المتجر</h4>
            <form id="set-store-form">
              <label class="toggle-row"><span>وضع الصيانة</span><input name="maintenanceMode" type="checkbox" ${store.maintenanceMode ? 'checked' : ''} /></label>
              <label class="toggle-row"><span>السماح بالتسجيل</span><input name="allowRegistration" type="checkbox" ${store.allowRegistration !== false ? 'checked' : ''} /></label>
              <div class="form-group"><label class="form-label">بريد الدعم</label><input name="supportContact" class="form-control" value="${esc(store.supportContact || '')}" /></div>
              <button type="submit" class="btn btn-primary btn-sm">حفظ</button>
            </form>
          </div>
          <div class="panel">
            <h4 style="margin-bottom:14px; color:var(--sky-light);">إعدادات التحميل</h4>
            <form id="set-downloads-form">
              <div class="form-group"><label class="form-label">صلاحية تذكرة التحميل (ثانية)</label><input name="signedUrlTtlSeconds" type="number" min="30" max="3600" class="form-control" value="${dl.signedUrlTtlSeconds || 300}" /></div>
              <label class="toggle-row"><span>تفعيل Streaming Proxy</span><input name="proxyStreamEnabled" type="checkbox" ${dl.proxyStreamEnabled !== false ? 'checked' : ''} /></label>
              <button type="submit" class="btn btn-primary btn-sm">حفظ</button>
            </form>
          </div>
          <div class="panel">
            <h4 style="margin-bottom:14px; color:var(--sky-light);">حماية العضويات والجهاز الواحد</h4>
            <form id="set-membership-form">
              <label class="toggle-row"><span>فرض قفل العضوية على جهاز واحد فقط</span><input name="enforceDeviceBinding" type="checkbox" ${mem.enforceDeviceBinding !== false ? 'checked' : ''} /></label>
              <div class="form-group"><label class="form-label">المدة الافتراضية (أيام)</label><input name="defaultDurationDays" type="number" min="1" class="form-control" value="${mem.defaultDurationDays || 30}" /></div>
              <button type="submit" class="btn btn-primary btn-sm">حفظ</button>
            </form>
          </div>
        </div>
      </div>
    `;
    bindSettingsForm('set-store-form', 'store', (f) => ({ maintenanceMode: f.maintenanceMode.checked, allowRegistration: f.allowRegistration.checked, supportContact: f.supportContact.value.trim() }));
    bindSettingsForm('set-downloads-form', 'downloads', (f) => ({ signedUrlTtlSeconds: Number(f.signedUrlTtlSeconds.value), proxyStreamEnabled: f.proxyStreamEnabled.checked }));
    bindSettingsForm('set-membership-form', 'membership', (f) => ({ enforceDeviceBinding: f.enforceDeviceBinding.checked, defaultDurationDays: Number(f.defaultDurationDays.value) }));
  }

  function bindSettingsForm(id, section, extract) {
    document.getElementById(id).onsubmit = async (e) => {
      e.preventDefault();
      try { const r = await window.OrionApi.put(`/api/settings/${section}`, extract(e.target)); window.OrionToast.success(r.message); } catch (err) { window.OrionToast.error(err.message); }
    };
  }

  function bindStaticEvents() {
    document.getElementById('admin-login-form').onsubmit = async (e) => {
      e.preventDefault();
      const btn = document.getElementById('admin-login-btn');
      btn.disabled = true;
      try {
        const res = await window.OrionApi.post('/api/auth/login', {
          username: document.getElementById('admin-username').value.trim(),
          password: document.getElementById('admin-password').value,
        });
        if (res.user?.role !== 'admin') { window.OrionToast.error('هذا الحساب لا يملك صلاحية الإدارة'); return; }
        await window.OrionApi.setToken(res.token);
        state.user = res.user;
        window.OrionToast.success('مرحباً بك في لوحة ORION STORE');
        enterAdmin();
      } catch (err) { window.OrionToast.error(err.message); } finally { btn.disabled = false; }
    };

    document.querySelectorAll('.nav-item[data-tab]').forEach((btn) => btn.onclick = () => switchTab(btn.dataset.tab));
    document.getElementById('mobile-menu-btn').onclick = () => {
      document.getElementById('sidebar').classList.toggle('open');
      document.getElementById('sidebar-backdrop').classList.toggle('open');
    };
    document.getElementById('sidebar-backdrop').onclick = () => {
      document.getElementById('sidebar').classList.remove('open');
      document.getElementById('sidebar-backdrop').classList.remove('open');
    };
    document.getElementById('admin-logout-btn').onclick = async () => {
      try { await window.OrionApi.post('/api/auth/logout', {}); } catch {}
      await window.OrionApi.clearToken();
      state.user = null;
      showAdminAuth();
    };
    document.getElementById('admin-modal').onclick = (e) => {
      if (e.target.id === 'admin-modal') e.target.classList.remove('open');
    };
  }

  document.addEventListener('DOMContentLoaded', init);
})();
