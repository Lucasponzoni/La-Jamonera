// Encabezado: botón de tema, menú lateral en celular y cierre del menú de usuario al navegar.
(function ljHeader() {
  const init = () => {
    const slot = document.querySelector('[data-lj-theme-slot]');
    if (slot && window.LJTheme && !slot.querySelector('[data-lj-theme-toggle]')) window.LJTheme.mountToggle(slot);

    const drawer = document.querySelector('.lj-header-drawer');
    document.addEventListener('click', (event) => {
      if (event.target.closest?.('[data-lj-drawer-open]')) drawer?.show();
      if (event.target.closest?.('.lj-drawer-nav a')) drawer?.hide();
    });

    // "Cerrar sesión" vive dentro del sl-dropdown: al hacer clic se cierra el panel.
    const userMenu = document.querySelector('.lj-user-menu');
    userMenu?.addEventListener('click', (event) => {
      if (event.target.closest?.('.js-logout')) userMenu.hide?.();
    });

    // Color del círculo del usuario: uno fijo por usuario, elegido por sus iniciales (se actualiza al loguearse).
    const ini = document.getElementById('topbarUserInitials');
    const btn = ini?.closest('.topbar-user-btn');
    if (ini && btn) {
      const COLORES = ['#1f5fbf', '#0f766e', '#7c3aed', '#c2410c', '#be185d', '#15803d', '#0369a1', '#a16207', '#4338ca', '#b91c1c'];
      const pintar = () => {
        const t = (ini.textContent || '').trim().toUpperCase();
        let h = 0; for (const ch of t) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        btn.style.setProperty('--lj-av', COLORES[h % COLORES.length]);
      };
      pintar();
      new MutationObserver(pintar).observe(ini, { childList: true, characterData: true, subtree: true });
    }

    // Botones flotantes «Ir arriba» / «Ir abajo»: aparecen solo cuando la página es larga y según dónde estés.
    if (!document.querySelector('.lj-scroll-nav') && !document.documentElement.classList.contains('login-protected')) {
      const nav = document.createElement('div');
      nav.className = 'lj-scroll-nav';
      nav.innerHTML = '<button type="button" class="lj-scroll-btn" data-ir="arriba" aria-label="Ir arriba" title="Ir arriba"><i class="fa-solid fa-arrow-up" aria-hidden="true"></i></button>'
        + '<button type="button" class="lj-scroll-btn" data-ir="abajo" aria-label="Ir abajo" title="Ir abajo"><i class="fa-solid fa-arrow-down" aria-hidden="true"></i></button>';
      document.body.appendChild(nav);
      const [arriba, abajo] = nav.querySelectorAll('button');
      const suave = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      arriba.addEventListener('click', () => window.scrollTo({ top: 0, behavior: suave }));
      abajo.addEventListener('click', () => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: suave }));
      let pend = false;
      const actualizar = () => {
        pend = false;
        const el = document.documentElement;
        const y = window.scrollY; const max = el.scrollHeight - window.innerHeight;
        const larga = max > 400;
        arriba.classList.toggle('is-visible', larga && y > 300);
        abajo.classList.toggle('is-visible', larga && y < max - 300);
      };
      const pedir = () => { if (!pend) { pend = true; requestAnimationFrame(actualizar); } };
      window.addEventListener('scroll', pedir, { passive: true });
      window.addEventListener('resize', pedir);
      new ResizeObserver(pedir).observe(document.body);
      actualizar();
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
