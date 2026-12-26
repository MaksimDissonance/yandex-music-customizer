import { Customizer } from './app.js';

(function ymcBootstrap() {
  if (window.top !== window || window.__YMC_LOADED__) return;
  window.__YMC_LOADED__ = true;

  const start = () => {
    try {
      const app = new Customizer();
      window.__YMC_APP__ = app;
      app.init().catch((error) => {
        console.error('[YMC] init failed', error);
      });
    } catch (error) {
      console.error('[YMC] startup failed', error);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
