(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.Kreftjs) return;
  const cfg = window.kreftWp || {};
  const base = String(cfg.componentsUrl || '').replace(/\/+$/, '');

  function mountAll() {
    document.querySelectorAll('[data-kreft-component]').forEach((el) => {
      if (el.__kreftMounted) return;
      el.__kreftMounted = true;
      const name = String(el.getAttribute('data-kreft-component') || '').replace(/[^A-Za-z0-9_-]/g, '');
      if (!name || !base) return;
      let props = {};
      try { props = JSON.parse(el.getAttribute('data-kreft-props') || '{}'); } catch (_) {}
      window.Kreftjs.app(base + '/' + name + '.kreft', props).mount(el);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountAll);
  else mountAll();
})();
