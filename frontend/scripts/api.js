window.OrionApi = (function () {
  const TOKEN_KEY = 'orion_auth_token';
  let clearanceToken = '';

  function baseUrl() {
    return (window.ORION_CONFIG && window.ORION_CONFIG.API_BASE) || '';
  }

  function resolveAsset(url) {
    if (!url) return '/assets/logo.svg';
    if (/^https?:\/\//i.test(url)) return url;
    return `${baseUrl()}${url}`;
  }

  async function getToken() { return (await window.OrionDevice.storageGet(TOKEN_KEY)) || ''; }
  async function setToken(t) { if (t) await window.OrionDevice.storageSet(TOKEN_KEY, t); }
  async function clearToken() { await window.OrionDevice.storageRemove(TOKEN_KEY); }

  async function solveDdosChallenge() {
    const chRes = await fetch(`${baseUrl()}/api/security/challenge`, { credentials: 'include' });
    if (!chRes.ok) return false;
    const { salt, ts, sig } = await chRes.json();
    const enc = new TextEncoder();
    let nonce = 0;
    while (nonce < 250000) {
      const digest = await crypto.subtle.digest('SHA-256', enc.encode(`${salt}:${nonce}`));
      const bytes = new Uint8Array(digest);
      if (bytes[0] === 0 && (bytes[1] & 0xf0) === 0) break;
      nonce++;
    }
    const vRes = await fetch(`${baseUrl()}/api/security/challenge/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ salt, ts, sig, nonce }),
    });
    if (!vRes.ok) return false;
    const vData = await vRes.json();
    clearanceToken = vData.clearance || '';
    return true;
  }

  async function request(path, options = {}, retriedChallenge = false) {
    const token = await getToken();
    const deviceId = await window.OrionDevice.getDeviceId();
    const deviceSecret = await window.OrionDevice.getDeviceSecret();

    const headers = new Headers(options.headers || {});
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (deviceId) headers.set('X-Device-Id', deviceId);
    if (deviceSecret) headers.set('X-Device-Secret', deviceSecret);
    if (clearanceToken) headers.set('X-Orion-Clearance', clearanceToken);

    const isFormData = options.body instanceof FormData;
    if (!isFormData && options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(`${baseUrl()}${path}`, {
      ...options,
      headers,
      credentials: 'include',
    });

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : await res.text();

    if (!res.ok) {
      if (data?.code === 'CHALLENGE_REQUIRED' && !retriedChallenge && window.crypto?.subtle) {
        const solved = await solveDdosChallenge();
        if (solved) return request(path, options, true);
      }
      const err = new Error(data?.error || `خطأ في الاتصال (${res.status})`);
      err.status = res.status;
      err.code = data?.code;
      throw err;
    }

    return data;
  }

  return {
    baseUrl,
    resolveAsset,
    getToken,
    setToken,
    clearToken,
    get: (p) => request(p, { method: 'GET' }),
    post: (p, body) => request(p, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body || {}) }),
    put: (p, body) => request(p, { method: 'PUT', body: body instanceof FormData ? body : JSON.stringify(body || {}) }),
    del: (p) => request(p, { method: 'DELETE' }),
  };
})();
