(function () {
  const state = {
    user: null,
    membershipStatus: null,
    branding: {
      storeName: 'ORION STORE',
      tagline: 'متجر التطبيقات الحصري — سرعة، أناقة، وحماية فائقة لجهازك',
      logoUrl: '/assets/logo.svg',
      heroTitle: 'متجر تطبيقاتك المستقبلي بأعلى أداء وحماية',
      heroSubtitle: 'حمّل أحدث التطبيقات والألعاب بروابط مباشرة فائقة السرعة، مع عضوية مشفّرة مرتبطة بجهاز واحد فقط.',
    },
    categories: [],
    apps: [],
    downloads: [],
    announcements: [],
    notifications: [],
    unreadNotifs: 0,
    activePage: 'home',
    selectedCategory: 'all',
    searchQuery: '',
    storeSort: 'latest',
  };

  const esc = window.OrionToast.escapeHtml;

  async function init() {
    window.OrionNative.init();
    bindStaticEvents();

    try {
      const pub = await window.OrionApi.get('/api/settings/public');
      if (pub.branding) {
        state.branding = { ...state.branding, ...pub.branding };
        applyBranding();
      }
    } catch {}

    try {
      const meData = await window.OrionApi.get('/api/auth/me');
      state.user = meData.user;
      state.membershipStatus = meData.membershipStatus;
      await enterApp();
    } catch {
      showAuthScreen();
    } finally {
      const loader = document.getElementById('app-loader');
      if (loader) setTimeout(() => loader.classList.add('hidden'), 240);
    }
  }

  function applyBranding() {
    document.title = `${state.branding.storeName || 'ORION STORE'} — متجر التطبيقات`;
    const logoSrc = window.OrionApi.resolveAsset(state.branding.logoUrl);
    document.querySelectorAll('[data-brand-logo]').forEach((img) => {
      img.src = logoSrc;
      img.onerror = () => (img.src = '/assets/logo.svg');
    });
    document.querySelectorAll('[data-brand-name]').forEach((el) => {
      el.textContent = state.branding.storeName || 'ORION STORE';
    });
    document.querySelectorAll('[data-brand-tagline]').forEach((el) => {
      el.textContent = state.branding.tagline || '';
    });
  }

  function showAuthScreen() {
    document.getElementById('auth-screen').style.display = 'flex';
    document.getElementById('app-shell').style.display = 'none';
  }

  async function enterApp() {
    document.getElementById('auth-screen').style.display = 'none';
    document.getElementById('app-shell').style.display = 'flex';
    updateUserSidebar();
    await loadCoreData();
    navigateTo('home');
  }

  function updateUserSidebar() {
    if (!state.user) return;
    document.getElementById('sidebar-username').textContent = state.user.username;
    document.getElementById('user-avatar').textContent = state.user.username.slice(0, 1).toUpperCase();

    const badge = document.getElementById('sidebar-membership-badge');
    const ms = state.membershipStatus;
    if (state.user.role === 'admin') {
      badge.textContent = 'مدير النظام';
      badge.className = 'user-badge';
      document.getElementById('admin-panel-link').style.display = 'inline-flex';
    } else if (ms?.hasActiveMembership && ms.deviceAuthorized) {
      badge.textContent = `${ms.membership?.label || 'VIP'} • جهاز موثق ✓`;
      badge.className = 'user-badge';
      document.getElementById('admin-panel-link').style.display = 'none';
    } else if (ms?.hasActiveMembership && !ms.deviceAuthorized) {
      badge.textContent = 'عضوية مقفلة على جهاز آخر';
      badge.className = 'user-badge locked';
      document.getElementById('admin-panel-link').style.display = 'none';
    } else {
      badge.textContent = 'عضوية مجانية';
      badge.className = 'user-badge free';
      document.getElementById('admin-panel-link').style.display = 'none';
    }
  }

  async function loadCoreData() {
    const body = document.getElementById('content-body');
    body.innerHTML = `
      <div class="skeleton" style="height:220px; margin-bottom:22px;"></div>
      <div class="apps-grid">${Array.from({ length: 6 }).map(() => `<div class="skeleton" style="height:215px;"></div>`).join('')}</div>
    `;
    try {
      const [catRes, appsRes, annRes, notifRes] = await Promise.all([
        window.OrionApi.get('/api/categories'),
        window.OrionApi.get('/api/apps'),
        window.OrionApi.get('/api/announcements'),
        window.OrionApi.get('/api/notifications'),
      ]);
      state.categories = catRes.categories || [];
      state.apps = appsRes.apps || [];
      state.announcements = annRes.announcements || [];
      state.notifications = notifRes.notifications || [];
      state.unreadNotifs = notifRes.unreadCount || 0;
      renderNotificationsBadge();
    } catch (err) {
      window.OrionToast.error(err.message);
    }
  }

  function renderNotificationsBadge() {
    const badge = document.getElementById('notif-badge');
    if (!badge) return;
    if (state.unreadNotifs > 0) {
      badge.textContent = state.unreadNotifs > 9 ? '9+' : String(state.unreadNotifs);
      badge.classList.add('show');
    } else {
      badge.classList.remove('show');
    }
  }

  function renderNotificationsDropdown() {
    const dd = document.getElementById('notif-dropdown');
    dd.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; padding-bottom:10px; border-bottom:1px solid var(--border-subtle); margin-bottom:8px;">
        <strong style="color:var(--sky-light);">مركز الإشعارات</strong>
        <button id="mark-notifs-read" class="btn btn-secondary btn-sm" style="padding:4px 10px; font-size:0.74rem;">تحديد كمقروء</button>
      </div>
      ${
        state.notifications.length
          ? state.notifications
              .map(
                (n) => `
          <div class="notif-item ${!n.is_read && n.user_id ? 'unread' : ''}">
            <strong style="display:block; margin-bottom:3px; color:#FFF;">${esc(n.title)}</strong>
            <div style="color:var(--text-secondary); line-height:1.45;">${esc(n.message)}</div>
            <small style="color:var(--text-muted); font-size:0.72rem;">${new Date(n.created_at).toLocaleString('ar-EG')}</small>
          </div>`
              )
              .join('')
          : '<div style="text-align:center; padding:22px; color:var(--text-muted); font-size:0.84rem;">لا توجد إشعارات حالياً</div>'
      }
    `;
    const markBtn = dd.querySelector('#mark-notifs-read');
    if (markBtn) {
      markBtn.addEventListener('click', async () => {
        try {
          await window.OrionApi.post('/api/notifications/read-all', {});
          state.unreadNotifs = 0;
          state.notifications.forEach((n) => (n.is_read = true));
          renderNotificationsBadge();
          renderNotificationsDropdown();
        } catch {}
      });
    }
  }

  function navigateTo(page) {
    state.activePage = page;
    document.querySelectorAll('.nav-item[data-page], .bottom-nav-btn[data-page]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.page === page);
    });
    closeSidebar();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    renderCurrentPage();
  }

  function renderCurrentPage() {
    const body = document.getElementById('content-body');
    if (state.activePage === 'home') renderHome(body);
    else if (state.activePage === 'store') renderStore(body);
    else if (state.activePage === 'favorites') renderFavorites(body);
    else if (state.activePage === 'membership') renderMembership(body);
    else if (state.activePage === 'downloads') renderDownloads(body);
    else if (state.activePage === 'requests') renderRequests(body);
    else if (state.activePage === 'announcements') renderAnnouncements(body);
    else if (state.activePage === 'profile') renderProfile(body);
  }

  function renderDeviceLockBanner() {
    const ms = state.membershipStatus;
    if (!state.user || state.user.role === 'admin' || !ms?.hasActiveMembership || ms.deviceAuthorized) return '';

    if (ms.needsDeviceBind) {
      return `
        <div class="device-lock-banner" style="border-color:var(--border-sky); background:linear-gradient(135deg, rgba(56,189,248,0.16), rgba(13,18,28,0.92));">
          <div>
            <strong style="color:var(--sky-light); display:block; margin-bottom:4px;">تم فك ربط جهازك من الإدارة — عضويتك جاهزة للربط</strong>
            <span style="font-size:0.85rem; color:var(--text-secondary);">اضغط على زر ربط الجهاز لتفعيل عضوية VIP على هذا الجهاز حصراً.</span>
          </div>
          <button class="btn btn-primary btn-sm" data-jump-page="membership">ربط هذا الجهاز الآن</button>
        </div>
      `;
    }

    return `
      <div class="device-lock-banner">
        <div>
          <strong style="color:#FDA4AF; display:block; margin-bottom:4px;">تنبيه حماية الجهاز الواحد: عضويتك VIP مقفلة على جهاز آخر</strong>
          <span style="font-size:0.84rem; color:var(--text-secondary);">
            الجهاز المصرّح له حالياً: <strong>${esc(ms.membership?.bound_device_label || 'جهاز مسجل')}</strong>.
            لا يمكن تحميل تطبيقات VIP من هذا الجهاز إلا بعد فك الربط من الإدارة.
          </span>
        </div>
        <button class="btn btn-secondary btn-sm" data-jump-page="membership">عرض تفاصيل الربط</button>
      </div>
    `;
  }

  function getFilteredApps() {
    let list = [...state.apps];
    if (state.selectedCategory !== 'all') {
      list = list.filter((a) => a.category_slug === state.selectedCategory || a.category_id === state.selectedCategory);
    }
    if (state.searchQuery.trim()) {
      const q = state.searchQuery.trim().toLowerCase();
      list = list.filter(
        (a) =>
          (a.name || '').toLowerCase().includes(q) ||
          (a.description || '').toLowerCase().includes(q) ||
          (a.developer_name || '').toLowerCase().includes(q) ||
          (a.category_name || '').toLowerCase().includes(q)
      );
    }
    if (state.storeSort === 'downloads') list.sort((a, b) => Number(b.download_count || 0) - Number(a.download_count || 0));
    else if (state.storeSort === 'rating') list.sort((a, b) => Number(b.avg_rating || 0) - Number(a.avg_rating || 0));
    else list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return list;
  }

  function isRecentlyUpdated(dateStr) {
    if (!dateStr) return false;
    return Date.now() - new Date(dateStr).getTime() < 7 * 24 * 60 * 60 * 1000;
  }

  function renderCategoryChips() {
    return `
      <div class="chips-row">
        <button class="chip ${state.selectedCategory === 'all' ? 'active' : ''}" data-cat="all">الكل (${state.apps.length})</button>
        ${state.categories
          .map((c) => `<button class="chip ${state.selectedCategory === c.slug ? 'active' : ''}" data-cat="${esc(c.slug)}">${esc(c.name)} (${c.apps_count || 0})</button>`)
          .join('')}
      </div>
    `;
  }

  function renderAppCard(app, idx = 0) {
    const iconSrc = window.OrionApi.resolveAsset(app.icon_url);
    const isNew = isRecentlyUpdated(app.updated_at || app.created_at);
    return `
      <article class="app-card card-stagger" style="animation-delay:${Math.min(idx * 40, 280)}ms;">
        <div class="app-card-top">
          <img class="app-icon" src="${esc(iconSrc)}" alt="${esc(app.name)}" onerror="this.src='/assets/logo.svg'" />
          <div class="app-info">
            <h4 class="app-title">${esc(app.name)}</h4>
            <div class="app-badges">
              <span class="pill">${esc(app.category_name || 'عام')}</span>
              ${app.requires_membership ? '<span class="pill vip">VIP</span>' : ''}
              ${isNew ? '<span class="pill updated">محدّث</span>' : ''}
              ${Number(app.avg_rating) > 0 ? `<span class="pill rating-pill">★ ${Number(app.avg_rating).toFixed(1)}</span>` : ''}
            </div>
          </div>
          <button class="fav-btn ${app.is_favorite ? 'active' : ''}" data-fav-app="${app.id}" title="حفظ في المفضلة" aria-label="المفضلة">
            <svg class="ui-ico" style="width:16px; height:16px;" viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          </button>
        </div>
        <p class="app-desc">${esc(app.description)}</p>
        <div class="app-meta-row">
          <span>v${esc(app.version)}</span>
          <span>${esc(app.file_size_label)}</span>
          <span>${Number(app.download_count || 0).toLocaleString('ar-EG')} تحميل</span>
        </div>
        <div class="app-card-actions">
          <button class="btn btn-secondary btn-sm" data-open-app="${app.id}">التفاصيل</button>
          <button class="btn btn-primary btn-sm" data-download-app="${app.id}">تحميل</button>
        </div>
      </article>
    `;
  }

  function renderHome(container) {
    const featured = state.apps.filter((a) => a.is_featured).slice(0, 6);
    const latest = [...state.apps].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 6);
    const topRated = [...state.apps].filter((a) => Number(a.avg_rating) > 0).sort((a, b) => Number(b.avg_rating) - Number(a.avg_rating)).slice(0, 6);
    const topDownloaded = [...state.apps].sort((a, b) => Number(b.download_count || 0) - Number(a.download_count || 0)).slice(0, 6);
    const totalDl = state.apps.reduce((acc, a) => acc + Number(a.download_count || 0), 0);
    const searchActive = state.searchQuery.trim().length > 0 || state.selectedCategory !== 'all';
    const filtered = getFilteredApps();

    container.innerHTML = `
      <div class="page-view">
        ${renderDeviceLockBanner()}
        <section class="hero-banner">
          <div class="hero-text">
            <span class="hero-eyebrow"><span class="shield-dot"></span><span>${esc(state.branding.storeName)} • جاهز للأندرويد APK</span></span>
            <h2>${esc(state.branding.heroTitle)}</h2>
            <p>${esc(state.branding.heroSubtitle)}</p>
            <div class="hero-actions">
              <button class="btn btn-primary" data-jump-page="store">استكشف المتجر</button>
              <button class="btn btn-sky-soft" data-jump-page="membership">تفعيل كود VIP</button>
              <button class="btn btn-secondary" data-jump-page="requests">اطلب تطبيقاً</button>
            </div>
          </div>
          <div class="hero-metrics-card">
            <div class="hero-metric sky"><small>التطبيقات المتاحة</small><strong>${state.apps.length}</strong></div>
            <div class="hero-metric"><small>إجمالي التحميلات</small><strong>${totalDl.toLocaleString('ar-EG')}</strong></div>
            <div class="hero-metric"><small>المفضلة لديك</small><strong>${state.apps.filter((a) => a.is_favorite).length}</strong></div>
            <div class="hero-metric sky"><small>درع DDoS</small><strong style="font-size:1.05rem;">نشط ✓</strong></div>
          </div>
        </section>

        ${renderCategoryChips()}

        ${
          searchActive
            ? `
          <div class="section-header">
            <h3>نتائج التصفية (${filtered.length})</h3>
            <button class="btn btn-secondary btn-sm" id="clear-filters-btn">إعادة ضبط</button>
          </div>
          ${filtered.length ? `<div class="apps-grid">${filtered.map((a, i) => renderAppCard(a, i)).join('')}</div>` : `<div class="empty-state">لا توجد تطبيقات مطابقة لبحثك حالياً</div>`}
        `
            : `
          ${featured.length ? `<div class="section-header"><h3>التطبيقات المميزة</h3><button class="btn btn-secondary btn-sm" data-jump-page="store">عرض الكل</button></div><div class="apps-grid">${featured.map((a, i) => renderAppCard(a, i)).join('')}</div>` : ''}
          <div class="section-header"><h3>أحدث التطبيقات</h3><button class="btn btn-secondary btn-sm" data-jump-page="store">تصفح المتجر</button></div>
          ${latest.length ? `<div class="apps-grid">${latest.map((a, i) => renderAppCard(a, i)).join('')}</div>` : `<div class="empty-state">لم تتم إضافة تطبيقات بعد. يمكن للإدارة إضافة التطبيقات من /admin.</div>`}
          ${topRated.length ? `<div class="section-header"><h3>الأعلى تقييماً</h3></div><div class="apps-grid">${topRated.map((a, i) => renderAppCard(a, i)).join('')}</div>` : ''}
          ${topDownloaded.length ? `<div class="section-header"><h3>الأكثر تحميلاً</h3></div><div class="apps-grid">${topDownloaded.map((a, i) => renderAppCard(a, i)).join('')}</div>` : ''}
        `
        }
      </div>
    `;
    bindDynamicStoreEvents(container);
  }

  function renderStore(container) {
    const apps = getFilteredApps();
    container.innerHTML = `
      <div class="page-view">
        ${renderDeviceLockBanner()}
        <div class="section-header" style="margin-top:0;">
          <h3>متجر التطبيقات (${apps.length})</h3>
          <select id="store-sort-select" class="form-control" style="width:auto; padding:8px 14px;">
            <option value="latest" ${state.storeSort === 'latest' ? 'selected' : ''}>الأحدث أولاً</option>
            <option value="downloads" ${state.storeSort === 'downloads' ? 'selected' : ''}>الأكثر تحميلاً</option>
            <option value="rating" ${state.storeSort === 'rating' ? 'selected' : ''}>الأعلى تقييماً</option>
          </select>
        </div>
        ${renderCategoryChips()}
        ${apps.length ? `<div class="apps-grid">${apps.map((a, i) => renderAppCard(a, i)).join('')}</div>` : `<div class="empty-state">لا توجد تطبيقات في هذا القسم حالياً</div>`}
      </div>
    `;
    container.querySelector('#store-sort-select')?.addEventListener('change', (e) => {
      state.storeSort = e.target.value;
      renderStore(container);
    });
    bindDynamicStoreEvents(container);
  }

  function renderFavorites(container) {
    const favs = state.apps.filter((a) => a.is_favorite);
    container.innerHTML = `
      <div class="page-view">
        <div class="section-header" style="margin-top:0;"><h3>تطبيقاتي المفضلة (${favs.length})</h3></div>
        ${favs.length ? `<div class="apps-grid">${favs.map((a, i) => renderAppCard(a, i)).join('')}</div>` : `<div class="empty-state">لم تضف أي تطبيق إلى المفضلة بعد. اضغط على أيقونة القلب على أي تطبيق لحفظه هنا.</div>`}
      </div>
    `;
    bindDynamicStoreEvents(container);
  }

  function bindDynamicStoreEvents(container) {
    container.querySelectorAll('.app-card').forEach((card) => {
      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        card.style.setProperty('--my', `${e.clientY - rect.top}px`);
      });
    });

    container.querySelectorAll('[data-fav-app]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const appId = btn.dataset.favApp;
        try {
          const res = await window.OrionApi.post(`/api/favorites/${appId}`, {});
          const appObj = state.apps.find((a) => a.id === appId);
          if (appObj) appObj.is_favorite = res.is_favorite;
          btn.classList.toggle('active', res.is_favorite);
          window.OrionToast.info(res.message);
          if (state.activePage === 'favorites') renderFavorites(container);
        } catch (err) {
          window.OrionToast.error(err.message);
        }
      });
    });

    container.querySelectorAll('[data-cat]').forEach((btn) =>
      btn.addEventListener('click', () => { state.selectedCategory = btn.dataset.cat; renderCurrentPage(); })
    );
    container.querySelectorAll('[data-jump-page]').forEach((btn) =>
      btn.addEventListener('click', () => navigateTo(btn.dataset.jumpPage))
    );
    container.querySelector('#clear-filters-btn')?.addEventListener('click', () => {
      state.selectedCategory = 'all';
      state.searchQuery = '';
      document.getElementById('global-search').value = '';
      renderCurrentPage();
    });
    container.querySelectorAll('[data-open-app]').forEach((btn) =>
      btn.addEventListener('click', () => openAppDetails(btn.dataset.openApp))
    );
    container.querySelectorAll('[data-download-app]').forEach((btn) =>
      btn.addEventListener('click', () => openAppDetails(btn.dataset.downloadApp, true))
    );
  }

  /* ==================== APP DETAILS + SCREENSHOTS + REVIEWS + DOWNLOAD ==================== */
  async function openAppDetails(appId, autoStartDownload = false) {
    const app = state.apps.find((a) => a.id === appId);
    if (!app) return;

    const modal = document.getElementById('app-modal');
    const content = document.getElementById('app-modal-content');
    const iconSrc = window.OrionApi.resolveAsset(app.icon_url);
    const shots = Array.isArray(app.screenshots) ? app.screenshots : [];

    content.innerHTML = `
      <div class="modal-header">
        <div style="display:flex; align-items:center; gap:14px;">
          <img class="app-icon" src="${esc(iconSrc)}" alt="${esc(app.name)}" onerror="this.src='/assets/logo.svg'" />
          <div>
            <h3 style="font-size:1.28rem; font-weight:900;">${esc(app.name)}</h3>
            <small style="color:var(--sky-light); font-weight:700;">${esc(app.developer_name || 'ORION Team')}</small>
            <div class="app-badges" style="margin-top:6px;">
              <span class="pill">${esc(app.category_name || 'عام')}</span>
              <span class="pill">v${esc(app.version)}</span>
              <span class="pill">${esc(app.min_android || 'Android 8.0+')}</span>
              ${app.requires_membership ? '<span class="pill vip">يتطلب VIP</span>' : '<span class="pill updated">مجاني</span>'}
            </div>
          </div>
        </div>
        <button class="icon-btn" id="close-app-modal" aria-label="إغلاق">✕</button>
      </div>

      ${
        shots.length
          ? `<div class="shots-row">${shots.map((u) => `<img class="shot-thumb" src="${esc(window.OrionApi.resolveAsset(u))}" alt="Screenshot" />`).join('')}</div>`
          : ''
      }

      <div style="margin-bottom:16px; color:var(--text-secondary); line-height:1.75; white-space:pre-line;">
        ${esc(app.description)}
      </div>

      ${
        app.changelog
          ? `<div class="panel" style="padding:14px; background:rgba(4,6,10,0.68); margin-bottom:16px;">
               <strong style="display:block; margin-bottom:6px; color:var(--sky-light);">ما الجديد في v${esc(app.version)}:</strong>
               <div style="font-size:0.85rem; color:var(--text-secondary); white-space:pre-line;">${esc(app.changelog)}</div>
             </div>`
          : ''
      }

      <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:8px; margin-bottom:18px; text-align:center;">
        <div class="panel" style="padding:11px; margin:0;"><small style="color:var(--text-muted); display:block;">الحجم</small><strong>${esc(app.file_size_label)}</strong></div>
        <div class="panel" style="padding:11px; margin:0;"><small style="color:var(--text-muted); display:block;">التحميلات</small><strong>${Number(app.download_count || 0).toLocaleString('ar-EG')}</strong></div>
        <div class="panel" style="padding:11px; margin:0;"><small style="color:var(--text-muted); display:block;">التقييم</small><strong style="color:#FBBF24;">★ ${Number(app.avg_rating || 0).toFixed(1)}</strong></div>
        <div class="panel" style="padding:11px; margin:0;"><small style="color:var(--text-muted); display:block;">النظام</small><strong style="font-size:0.82rem;">${esc(app.min_android || '8.0+')}</strong></div>
      </div>

      <div style="display:flex; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
        <button id="btn-start-download" class="btn btn-primary" style="flex:1;">تحميل مباشر الآن</button>
        <button id="btn-direct-cdn" class="btn btn-sky-soft">تحميل عبر مدير النظام</button>
      </div>
      <div id="dl-progress-container"></div>

      <!-- Reviews & Star Ratings Section -->
      <div style="margin-top:22px; padding-top:18px; border-top:1px solid var(--border-subtle);">
        <h4 style="margin-bottom:12px; color:var(--sky-light);">التقييمات والمراجعات (${app.review_count || 0})</h4>
        <form id="review-form" class="panel" style="padding:16px; background:rgba(4,6,10,0.65);">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">
            <span style="font-size:0.85rem; color:var(--text-secondary);">أضف تقييمك:</span>
            <div class="stars-picker" id="stars-picker">
              ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="star-btn lit" data-star="${n}">★</button>`).join('')}
            </div>
          </div>
          <input id="review-comment" class="form-control" placeholder="اكتب رأيك بالتطبيق (اختياري)..." maxlength="500" style="margin-bottom:10px;" />
          <button type="submit" class="btn btn-sky-soft btn-sm">إرسال التقييم</button>
        </form>
        <div id="reviews-list"><div class="skeleton" style="height:60px;"></div></div>
      </div>
    `;

    modal.classList.add('open');
    document.getElementById('close-app-modal').addEventListener('click', () => modal.classList.remove('open'));
    document.getElementById('btn-start-download').addEventListener('click', () => startManagedDownload(app, false));
    document.getElementById('btn-direct-cdn').addEventListener('click', () => startManagedDownload(app, true));

    // Lightbox for screenshots
    content.querySelectorAll('.shot-thumb').forEach((img) => {
      img.addEventListener('click', () => {
        document.getElementById('lightbox-img').src = img.src;
        document.getElementById('lightbox-modal').classList.add('open');
      });
    });

    // Interactive stars
    let selectedRating = 5;
    const starBtns = content.querySelectorAll('.star-btn');
    starBtns.forEach((sb) => {
      sb.addEventListener('click', () => {
        selectedRating = Number(sb.dataset.star);
        starBtns.forEach((x) => x.classList.toggle('lit', Number(x.dataset.star) <= selectedRating));
      });
    });

    const loadReviews = async () => {
      try {
        const res = await window.OrionApi.get(`/api/reviews/${app.id}`);
        const listEl = document.getElementById('reviews-list');
        if (!listEl) return;
        const reviews = res.reviews || [];
        listEl.innerHTML = reviews.length
          ? reviews
              .map(
                (r) => `
            <div style="padding:11px 0; border-bottom:1px solid var(--border-subtle); font-size:0.86rem;">
              <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
                <strong>${esc(r.username)} ${r.role === 'admin' ? '<span class="pill vip">إدارة</span>' : ''}</strong>
                <span style="color:#FBBF24;">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
              </div>
              ${r.comment ? `<p style="color:var(--text-secondary); line-height:1.5;">${esc(r.comment)}</p>` : ''}
            </div>`
              )
              .join('')
          : '<p style="color:var(--text-muted); font-size:0.84rem;">كن أول من يقيّم هذا التطبيق!</p>';
      } catch {}
    };
    loadReviews();

    content.querySelector('#review-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await window.OrionApi.post(`/api/reviews/${app.id}`, {
          rating: selectedRating,
          comment: document.getElementById('review-comment').value.trim(),
        });
        window.OrionToast.success(res.message);
        document.getElementById('review-comment').value = '';
        await loadReviews();
        const fresh = await window.OrionApi.get(`/api/apps/${app.id}`);
        if (fresh.app) Object.assign(app, fresh.app);
      } catch (err) {
        window.OrionToast.error(err.message);
      }
    });

    if (autoStartDownload) startManagedDownload(app, false);
  }

  async function startManagedDownload(app, forceSystemDownloader = false) {
    const progressWrap = document.getElementById('dl-progress-container');
    const dlBtn = document.getElementById('btn-start-download');

    if (dlBtn) dlBtn.disabled = true;
    if (progressWrap) {
      progressWrap.innerHTML = `
        <div class="dl-progress-box">
          <div style="display:flex; justify-content:space-between; font-size:0.84rem;">
            <span id="dl-status-text">جاري التحقق من العضوية والجهاز وتوقيع الرابط...</span>
            <strong id="dl-pct-text" style="color:var(--sky-light);">0%</strong>
          </div>
          <div class="progress-track"><div id="dl-fill" class="progress-fill"></div></div>
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.78rem; color:var(--text-muted);">
            <span id="dl-bytes-text">${esc(app.file_size_label)}</span>
            <button id="dl-cancel-btn" class="btn btn-danger btn-sm" style="display:none;">إلغاء</button>
          </div>
        </div>
      `;
    }

    try {
      const ticketRes = await window.OrionApi.post(`/api/downloads/request/${app.id}`, {});
      const base = window.OrionApi.baseUrl();
      const streamUrl = `${base}${ticketRes.streamUrl}`;
      const directUrl = `${base}${ticketRes.directUrl}`;
      const isHugeFile = Number(app.file_size_bytes || 0) > 400 * 1024 * 1024;

      if (forceSystemDownloader || isHugeFile || window.OrionNative.isNative()) {
        updateProgressUI('بدأ التحميل المباشر عبر مدير تحميل الجهاز...', 100, app.file_size_label);
        window.OrionToast.success('بدأ التحميل المباشر بنجاح');
        if (window.OrionNative.isNative()) {
          await window.OrionNative.openExternalUrl(directUrl);
        } else {
          const a = document.createElement('a');
          a.href = directUrl;
          a.rel = 'noopener';
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
        app.download_count = Number(app.download_count || 0) + 1;
        if (dlBtn) dlBtn.disabled = false;
        return;
      }

      const controller = new AbortController();
      const cancelBtn = document.getElementById('dl-cancel-btn');
      if (cancelBtn) {
        cancelBtn.style.display = 'inline-flex';
        cancelBtn.onclick = () => controller.abort();
      }

      updateProgressUI('جاري التحميل...', 2, app.file_size_label);
      const response = await fetch(streamUrl, { signal: controller.signal });
      if (!response.ok) throw new Error(`فشل التحميل (${response.status})`);

      const contentLength = Number(response.headers.get('content-length') || app.file_size_bytes || 0);
      const reader = response.body?.getReader();
      if (!reader) { window.location.href = directUrl; return; }

      const chunks = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        if (contentLength > 0) {
          const pct = Math.min(99, Math.round((received / contentLength) * 100));
          updateProgressUI('جاري التحميل...', pct, `${formatBytes(received)} / ${formatBytes(contentLength)}`);
        } else {
          updateProgressUI('جاري التحميل...', 50, formatBytes(received));
        }
      }

      const blobUrl = URL.createObjectURL(new Blob(chunks));
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${app.name.replace(/[^a-zA-Z0-9\u0600-\u06FF._-]+/g, '_')}-${app.version}.apk`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);

      updateProgressUI('اكتمل التحميل بنجاح ✓', 100, formatBytes(received));
      if (cancelBtn) cancelBtn.style.display = 'none';
      app.download_count = Number(app.download_count || 0) + 1;
      window.OrionToast.success(`تم تحميل ${app.name} بنجاح`);
    } catch (err) {
      if (err.name === 'AbortError') {
        updateProgressUI('تم إلغاء التحميل', 0, 'متوقف');
        window.OrionToast.info('تم إلغاء التحميل');
      } else {
        updateProgressUI(`خطأ: ${err.message}`, 0, 'فشل التحميل');
        window.OrionToast.error(err.message);
      }
    } finally {
      if (dlBtn) dlBtn.disabled = false;
    }
  }

  function updateProgressUI(statusText, pct, bytesText) {
    const s = document.getElementById('dl-status-text');
    const p = document.getElementById('dl-pct-text');
    const f = document.getElementById('dl-fill');
    const b = document.getElementById('dl-bytes-text');
    if (s) s.textContent = statusText;
    if (p) p.textContent = `${pct}%`;
    if (f) f.style.width = `${pct}%`;
    if (b && bytesText) b.textContent = bytesText;
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0, v = bytes;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`;
  }

  /* ==================== MEMBERSHIP & STRICT SINGLE-DEVICE BINDING ==================== */
  async function renderMembership(container) {
    const [deviceId, meta] = await Promise.all([window.OrionDevice.getDeviceId(), window.OrionDevice.getDeviceMeta()]);
    let logs = [];
    try {
      const logRes = await window.OrionApi.get('/api/codes/my-device-logs');
      logs = logRes.logs || [];
    } catch {}

    const ms = state.membershipStatus;
    const mem = ms?.membership;
    const actionAr = { bound: 'تم ربط الجهاز', rejected_mismatch: 'محاولة فتح من جهاز آخر (مرفوضة)', admin_reset: 'فك ربط بواسطة الإدارة' };

    container.innerHTML = `
      <div class="page-view">
        <div class="section-header" style="margin-top:0;"><h3>العضوية وحماية الجهاز الواحد</h3></div>

        <div class="panel" style="border-color:var(--border-sky);">
          <h4 style="margin-bottom:14px; color:var(--sky-light);">حالة عضويتك وربط الجهاز</h4>
          ${
            ms?.hasActiveMembership && mem
              ? `
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:14px; margin-bottom:16px;">
              <div><small style="color:var(--text-muted); display:block;">نوع العضوية</small><strong>${esc(mem.label)}</strong></div>
              <div><small style="color:var(--text-muted); display:block;">تاريخ الانتهاء</small><strong>${new Date(mem.expires_at).toLocaleDateString('ar-EG')}</strong></div>
              <div><small style="color:var(--text-muted); display:block;">الجهاز المرتبط حصراً</small><strong>${esc(mem.bound_device_label || 'بانتظار الربط')}</strong></div>
              <div><small style="color:var(--text-muted); display:block;">حالة هذا الجهاز</small>
                <strong style="color:${ms.deviceAuthorized ? 'var(--success)' : 'var(--danger)'};">
                  ${ms.deviceAuthorized ? '✓ هذا هو الجهاز المصرّح له' : ms.needsDeviceBind ? 'بانتظار ربط الجهاز' : '✕ مقفل — جهاز مختلف'}
                </strong>
              </div>
            </div>
            ${ms.needsDeviceBind ? `<button id="rebind-device-btn" class="btn btn-primary">ربط هذا الجهاز بعضويتي الآن</button>` : ''}
            ${!ms.deviceAuthorized && !ms.needsDeviceBind ? `<div style="padding:12px; border-radius:12px; background:rgba(251,113,133,0.12); border:1px solid rgba(251,113,133,0.35); font-size:0.84rem; color:#FDA4AF;">العضوية تفتح على جهاز واحد فقط. لتغيير جهازك، افتح تذكرة دعم أو تواصل مع الإدارة لفك ربط الجهاز القديم.</div>` : ''}
          `
              : `<p style="color:var(--text-secondary);">لا تملك عضوية VIP مفعّلة حالياً. عند تفعيل الكود سيتم ربطه تشفيرياً بهذا الجهاز فقط (<strong>${esc(meta.label)}</strong>) ولن يعمل على أي جهاز آخر.</p>`
          }
        </div>

        <div class="panel">
          <h4 style="margin-bottom:14px;">تفعيل كود عضوية جديد</h4>
          <form id="redeem-code-form" style="display:flex; flex-wrap:wrap; gap:10px;">
            <input id="activation-code-input" class="form-control" style="flex:1; min-width:220px; direction:ltr; text-align:center; font-family:var(--font-mono); font-weight:700; letter-spacing:1.5px;" placeholder="ORN-XXXX-XXXX-XXXX" required />
            <button type="submit" class="btn btn-primary">تفعيل وربط بهذا الجهاز</button>
          </form>
          <p style="margin-top:12px; font-size:0.8rem; color:var(--text-muted);">
            معرّف جهازك الحالي: <code style="direction:ltr; display:inline-block; color:var(--sky-light);">${esc(deviceId)}</code> (${esc(meta.platform)})
          </p>
        </div>

        <div class="panel">
          <h4 style="margin-bottom:12px; color:var(--sky-light);">سجل أمان ربط الأجهزة</h4>
          ${
            logs.length
              ? logs
                  .map(
                    (l) => `
              <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; padding:9px 0; border-bottom:1px solid var(--border-subtle); font-size:0.84rem;">
                <span><strong style="color:${l.action === 'rejected_mismatch' ? '#FDA4AF' : 'var(--sky-light)'};">${actionAr[l.action] || l.action}</strong> — ${esc(l.device_label || '')}</span>
                <small style="color:var(--text-muted);">${new Date(l.created_at).toLocaleString('ar-EG')}</small>
              </div>`
                  )
                  .join('')
              : '<p style="color:var(--text-muted); font-size:0.84rem;">لا توجد عمليات ربط مسجلة بعد.</p>'
          }
        </div>
      </div>
    `;

    container.querySelector('#redeem-code-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = document.getElementById('activation-code-input').value.trim();
      try {
        const res = await window.OrionApi.post('/api/codes/redeem', {
          code,
          deviceLabel: meta.label,
          devicePlatform: meta.platform,
        });
        if (res.deviceSecret) await window.OrionDevice.saveDeviceSecret(res.deviceSecret);
        state.membershipStatus = res.membershipStatus;
        updateUserSidebar();
        window.OrionToast.success(res.message);
        renderMembership(container);
      } catch (err) {
        window.OrionToast.error(err.message);
      }
    });

    container.querySelector('#rebind-device-btn')?.addEventListener('click', async () => {
      try {
        const res = await window.OrionApi.post('/api/codes/rebind', {
          deviceLabel: meta.label,
          devicePlatform: meta.platform,
        });
        if (res.deviceSecret) await window.OrionDevice.saveDeviceSecret(res.deviceSecret);
        state.membershipStatus = res.membershipStatus;
        updateUserSidebar();
        window.OrionToast.success(res.message);
        renderMembership(container);
      } catch (err) {
        window.OrionToast.error(err.message);
      }
    });
  }

  /* ==================== APP REQUESTS & SUPPORT TICKETS ==================== */
  async function renderRequests(container) {
    container.innerHTML = `<div class="page-view"><div class="skeleton" style="height:220px;"></div></div>`;
    let myReqs = [];
    try {
      const res = await window.OrionApi.get('/api/requests/my');
      myReqs = res.requests || [];
    } catch {}

    const typeAr = { app_request: 'طلب تطبيق', bug_report: 'بلاغ رابط / مشكلة', support: 'دعم وفك جهاز' };
    const stAr = { pending: 'قيد الانتظار', in_progress: 'قيد التنفيذ', completed: 'مكتمل ✓', rejected: 'مغلق' };

    container.innerHTML = `
      <div class="page-view">
        <div class="section-header" style="margin-top:0;"><h3>طلبات التطبيقات وتذاكر الدعم</h3></div>
        <div class="panel">
          <h4 style="margin-bottom:14px; color:var(--sky-light);">أرسل طلباً جديداً للإدارة</h4>
          <form id="new-request-form">
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:12px;">
              <div class="form-group">
                <label class="form-label">نوع الطلب</label>
                <select name="type" class="form-control">
                  <option value="app_request">طلب إضافة تطبيق / لعبة</option>
                  <option value="bug_report">الإبلاغ عن رابط لا يعمل</option>
                  <option value="support">دعم فني / طلب فك ربط جهاز</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">العنوان</label>
                <input name="title" class="form-control" required placeholder="مثال: إضافة تطبيق تعديل فيديو..." />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">التفاصيل</label>
              <textarea name="details" class="form-control" required placeholder="اكتب اسم التطبيق أو تفاصيل مشكلتك بوضوح..."></textarea>
            </div>
            <button type="submit" class="btn btn-primary">إرسال الطلب</button>
          </form>
        </div>

        <div class="section-header"><h3>طلباتي السابقة (${myReqs.length})</h3></div>
        ${
          myReqs.length
            ? myReqs
                .map(
                  (r) => `
            <div class="panel" style="padding:18px;">
              <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                <div><span class="pill vip">${typeAr[r.type] || r.type}</span> <strong style="margin-right:6px;">${esc(r.title)}</strong></div>
                <span class="pill ${r.status === 'completed' ? 'updated' : ''}">${stAr[r.status] || r.status}</span>
              </div>
              <p style="font-size:0.86rem; color:var(--text-secondary); margin-bottom:10px;">${esc(r.details)}</p>
              ${
                r.admin_reply
                  ? `<div style="padding:11px 14px; border-radius:12px; background:rgba(56,189,248,0.1); border:1px solid var(--border-sky); font-size:0.85rem;">
                       <strong style="color:var(--sky-light);">رد الإدارة:</strong> ${esc(r.admin_reply)}
                     </div>`
                  : ''
              }
            </div>`
                )
                .join('')
            : '<div class="empty-state">لم ترسل أي طلبات بعد.</div>'
        }
      </div>
    `;

    container.querySelector('#new-request-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      try {
        const res = await window.OrionApi.post('/api/requests', {
          type: f.type.value,
          title: f.title.value.trim(),
          details: f.details.value.trim(),
        });
        window.OrionToast.success(res.message);
        renderRequests(container);
      } catch (err) {
        window.OrionToast.error(err.message);
      }
    });
  }

  /* ==================== DOWNLOADS, ANNOUNCEMENTS, PROFILE ==================== */
  async function renderDownloads(container) {
    container.innerHTML = `<div class="page-view"><div class="skeleton" style="height:180px;"></div></div>`;
    try {
      const res = await window.OrionApi.get('/api/downloads/my');
      state.downloads = res.downloads || [];
      container.innerHTML = `
        <div class="page-view">
          <div class="section-header" style="margin-top:0;"><h3>سجل تحميلاتي (${state.downloads.length})</h3></div>
          ${
            state.downloads.length
              ? state.downloads
                  .map(
                    (d) => `
              <div class="panel" style="display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap; padding:16px;">
                <div style="display:flex; align-items:center; gap:13px;">
                  <img class="app-icon" style="width:50px; height:50px;" src="${esc(window.OrionApi.resolveAsset(d.icon_url))}" onerror="this.src='/assets/logo.svg'" />
                  <div>
                    <strong>${esc(d.name)}</strong>
                    <div style="font-size:0.8rem; color:var(--text-muted);">v${esc(d.version)} • ${esc(d.file_size_label)} • ${new Date(d.created_at).toLocaleString('ar-EG')}</div>
                  </div>
                </div>
                <button class="btn btn-sky-soft btn-sm" data-redownload="${d.app_id}">تحميل مجدداً</button>
              </div>`
                  )
                  .join('')
              : `<div class="empty-state">لم تقم بتحميل أي تطبيق بعد.</div>`
          }
        </div>
      `;
      container.querySelectorAll('[data-redownload]').forEach((btn) =>
        btn.addEventListener('click', () => openAppDetails(btn.dataset.redownload, true))
      );
    } catch (err) {
      container.innerHTML = `<div class="empty-state">${esc(err.message)}</div>`;
    }
  }

  async function renderAnnouncements(container) {
    try {
      const res = await window.OrionApi.get('/api/announcements');
      state.announcements = res.announcements || [];
    } catch {}
    const typeLabels = { announcement: 'إعلان', important: 'تعميم مهم', notification: 'إشعار' };
    container.innerHTML = `
      <div class="page-view">
        <div class="section-header" style="margin-top:0;"><h3>الإعلانات والتعاميم</h3></div>
        ${
          state.announcements.length
            ? state.announcements
                .map(
                  (a) => `
            <article class="announcement-card ${a.type === 'important' ? 'important' : ''}">
              ${a.image_url ? `<img class="announcement-img" src="${esc(window.OrionApi.resolveAsset(a.image_url))}" alt="${esc(a.title)}" />` : ''}
              <div class="announcement-body">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
                  <span class="pill vip">${typeLabels[a.type] || 'إعلان'}</span>
                  <small style="color:var(--text-muted);">${new Date(a.created_at).toLocaleDateString('ar-EG')}</small>
                </div>
                <h4 style="font-size:1.16rem; margin-bottom:8px;">${esc(a.title)}</h4>
                <p style="color:var(--text-secondary); line-height:1.7; white-space:pre-line; margin-bottom:14px;">${esc(a.body)}</p>
                ${a.link_url ? `<a href="${esc(a.link_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">${esc(a.link_label || 'فتح الرابط')}</a>` : ''}
              </div>
            </article>`
                )
                .join('')
            : `<div class="empty-state">لا توجد إعلانات حالياً.</div>`
        }
      </div>
    `;
  }

  async function renderProfile(container) {
    const [deviceId, meta] = await Promise.all([window.OrionDevice.getDeviceId(), window.OrionDevice.getDeviceMeta()]);
    container.innerHTML = `
      <div class="page-view">
        <div class="section-header" style="margin-top:0;"><h3>حسابي والأمان</h3></div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(290px, 1fr)); gap:18px;">
          <div class="panel">
            <h4 style="margin-bottom:14px; color:var(--sky-light);">معلومات الحساب والجهاز</h4>
            <div style="display:flex; flex-direction:column; gap:11px; font-size:0.9rem;">
              <div><small style="color:var(--text-muted); display:block;">اسم المستخدم</small><strong>${esc(state.user.username)}</strong></div>
              <div><small style="color:var(--text-muted); display:block;">البريد الإلكتروني</small><strong>${esc(state.user.email)}</strong></div>
              <div><small style="color:var(--text-muted); display:block;">الجهاز الحالي</small><strong>${esc(meta.label)} (${esc(meta.platform)})</strong></div>
              <div>
                <small style="color:var(--text-muted); display:block;">معرّف التثبيت</small>
                <div style="display:flex; align-items:center; gap:8px; margin-top:4px;">
                  <code style="direction:ltr; color:var(--sky-light); font-size:0.8rem; word-break:break-all;">${esc(deviceId)}</code>
                  <button id="copy-dev-id" class="btn btn-secondary btn-sm">نسخ</button>
                </div>
              </div>
            </div>
          </div>

          <div class="panel">
            <h4 style="margin-bottom:14px; color:var(--sky-light);">تغيير كلمة المرور</h4>
            <form id="change-pw-form">
              <div class="form-group"><label class="form-label">كلمة المرور الحالية</label><input name="currentPassword" type="password" class="form-control" required /></div>
              <div class="form-group"><label class="form-label">كلمة المرور الجديدة (6 أحرف على الأقل)</label><input name="newPassword" type="password" minlength="6" class="form-control" required /></div>
              <button type="submit" class="btn btn-primary">تحديث كلمة المرور</button>
            </form>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#copy-dev-id').addEventListener('click', () => {
      navigator.clipboard?.writeText(deviceId);
      window.OrionToast.success('تم نسخ معرّف الجهاز');
    });

    container.querySelector('#change-pw-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      try {
        const res = await window.OrionApi.put('/api/auth/change-password', {
          currentPassword: f.currentPassword.value,
          newPassword: f.newPassword.value,
        });
        window.OrionToast.success(res.message);
        f.reset();
      } catch (err) {
        window.OrionToast.error(err.message);
      }
    });
  }

  function closeSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.remove('open');
  }

  function bindStaticEvents() {
    document.querySelectorAll('[data-toggle-pw]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.dataset.togglePw);
        if (input) input.type = input.type === 'password' ? 'text' : 'password';
      })
    );

    document.querySelectorAll('[data-auth-tab]').forEach((tab) =>
      tab.addEventListener('click', () => {
        document.querySelectorAll('[data-auth-tab]').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        const isLogin = tab.dataset.authTab === 'login';
        document.getElementById('login-form').style.display = isLogin ? 'block' : 'none';
        document.getElementById('register-form').style.display = isLogin ? 'none' : 'block';
      })
    );

    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('login-submit-btn');
      btn.disabled = true;
      try {
        const res = await window.OrionApi.post('/api/auth/login', {
          username: document.getElementById('login-username').value.trim(),
          password: document.getElementById('login-password').value,
        });
        await window.OrionApi.setToken(res.token);
        state.user = res.user;
        state.membershipStatus = res.membershipStatus;
        window.OrionToast.success(res.message);
        await enterApp();
      } catch (err) {
        window.OrionToast.error(err.message);
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('reg-submit-btn');
      btn.disabled = true;
      try {
        const res = await window.OrionApi.post('/api/auth/register', {
          username: document.getElementById('reg-username').value.trim(),
          email: document.getElementById('reg-email').value.trim(),
          password: document.getElementById('reg-password').value,
        });
        await window.OrionApi.setToken(res.token);
        state.user = res.user;
        state.membershipStatus = res.membershipStatus;
        window.OrionToast.success(res.message);
        await enterApp();
      } catch (err) {
        window.OrionToast.error(err.message);
      } finally {
        btn.disabled = false;
      }
    });

    document.querySelectorAll('.nav-item[data-page], .bottom-nav-btn[data-page]').forEach((btn) =>
      btn.addEventListener('click', () => navigateTo(btn.dataset.page))
    );
    document.getElementById('quick-membership-btn').addEventListener('click', () => navigateTo('membership'));

    const bellBtn = document.getElementById('notif-bell-btn');
    const notifDd = document.getElementById('notif-dropdown');
    bellBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      renderNotificationsDropdown();
      notifDd.classList.toggle('open');
    });
    document.addEventListener('click', (e) => {
      if (!notifDd.contains(e.target) && e.target !== bellBtn) notifDd.classList.remove('open');
    });

    document.getElementById('mobile-menu-btn').addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('open');
      document.getElementById('sidebar-backdrop').classList.toggle('open');
    });
    document.getElementById('sidebar-backdrop').addEventListener('click', closeSidebar);

    document.getElementById('global-search').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      if (state.activePage !== 'home' && state.activePage !== 'store') navigateTo('store');
      else renderCurrentPage();
    });

    document.getElementById('logout-btn').addEventListener('click', async () => {
      try { await window.OrionApi.post('/api/auth/logout', {}); } catch {}
      await window.OrionApi.clearToken();
      state.user = null;
      state.membershipStatus = null;
      window.OrionToast.info('تم تسجيل الخروج');
      showAuthScreen();
    });

    document.getElementById('app-modal').addEventListener('click', (e) => {
      if (e.target.id === 'app-modal') e.target.classList.remove('open');
    });
    document.getElementById('lightbox-modal').addEventListener('click', () => {
      document.getElementById('lightbox-modal').classList.remove('open');
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
