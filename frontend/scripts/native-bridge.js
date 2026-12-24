window.OrionNative = (function () {
  function isNative() {
    return Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  }

  async function init() {
    if (!isNative()) return;
    try {
      const { StatusBar, SplashScreen, App } = window.Capacitor.Plugins || {};
      if (StatusBar) {
        await StatusBar.setBackgroundColor({ color: '#04060A' });
        await StatusBar.setStyle({ style: 'DARK' });
      }
      if (SplashScreen) setTimeout(() => SplashScreen.hide(), 350);
      if (App) {
        App.addListener('backButton', ({ canGoBack }) => {
          const openModal = document.querySelector('.modal-overlay.open');
          if (openModal) {
            openModal.classList.remove('open');
            return;
          }
          if (canGoBack) window.history.back();
          else App.exitApp();
        });
      }
    } catch {}
  }

  async function openExternalUrl(url) {
    if (isNative() && window.Capacitor.Plugins?.Browser) {
      await window.Capacitor.Plugins.Browser.open({ url });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  return { isNative, init, openExternalUrl };
})();
