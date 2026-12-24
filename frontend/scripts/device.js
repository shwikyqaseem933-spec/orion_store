window.OrionDevice = (function () {
  const KEY_ID = 'orion_device_install_id';
  const KEY_SECRET = 'orion_device_bound_secret';

  async function storageGet(key) {
    try {
      if (window.Capacitor?.Plugins?.Preferences) {
        const res = await window.Capacitor.Plugins.Preferences.get({ key });
        if (res.value) return res.value;
      }
    } catch {}
    return localStorage.getItem(key);
  }

  async function storageSet(key, value) {
    try {
      if (window.Capacitor?.Plugins?.Preferences) {
        await window.Capacitor.Plugins.Preferences.set({ key, value: String(value) });
      }
    } catch {}
    localStorage.setItem(key, String(value));
  }

  async function storageRemove(key) {
    try {
      if (window.Capacitor?.Plugins?.Preferences) {
        await window.Capacitor.Plugins.Preferences.remove({ key });
      }
    } catch {}
    localStorage.removeItem(key);
  }

  function generateUuid() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * On Android APK (Capacitor), uses @capacitor/device native identifier combined with
   * secure Preferences storage. On Web, generates a persistent cryptographic install ID.
   */
  async function getDeviceId() {
    let id = await storageGet(KEY_ID);
    if (!id || id.length < 12) {
      try {
        if (window.Capacitor?.Plugins?.Device?.getId) {
          const nativeId = await window.Capacitor.Plugins.Device.getId();
          if (nativeId?.identifier) {
            id = `APK-${nativeId.identifier}`;
          }
        }
      } catch {}
      if (!id || id.length < 12) {
        id = `ORN-${generateUuid()}`;
      }
      await storageSet(KEY_ID, id);
    }
    return id;
  }

  async function getDeviceSecret() {
    return (await storageGet(KEY_SECRET)) || '';
  }

  async function saveDeviceSecret(secret) {
    if (secret) await storageSet(KEY_SECRET, secret);
  }

  async function getDeviceMeta() {
    try {
      if (window.Capacitor?.Plugins?.Device?.getInfo) {
        const info = await window.Capacitor.Plugins.Device.getInfo();
        const brand = info.manufacturer ? `${info.manufacturer} ` : '';
        const model = info.model || 'Android Device';
        return {
          platform: `Android ${info.osVersion || ''} APK`.trim(),
          label: `${brand}${model}`.trim(),
        };
      }
    } catch {}

    const ua = navigator.userAgent || '';
    let platform = 'Web';
    if (/Android/i.test(ua)) platform = 'Android Browser';
    else if (/iPhone|iPad/i.test(ua)) platform = 'iOS Browser';
    else if (/Windows/i.test(ua)) platform = 'Windows Desktop';
    else if (/Mac/i.test(ua)) platform = 'macOS Desktop';
    else if (/Linux/i.test(ua)) platform = 'Linux Desktop';

    return { platform, label: `${platform} (${navigator.language || 'ar'})` };
  }

  return {
    getDeviceId,
    getDeviceSecret,
    saveDeviceSecret,
    getDeviceMeta,
    storageGet,
    storageSet,
    storageRemove,
  };
})();
