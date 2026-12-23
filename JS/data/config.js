// Backend de datos del sitio: 'firebase' (actual) o 'supabase' (migración).
// CORTE: cambiar DEFAULT_BACKEND a 'supabase'. Para probar sin cambiar el default:
// localStorage.setItem('lj-backend', 'supabase') y recargar (o 'firebase' para volver).
(function ljBackendConfig() {
  const DEFAULT_BACKEND = 'supabase';
  // JS/data/backend.js (cargado antes, sin defer) ya decidió el backend y bajó el SDK si hacía falta.
  let backend = window.LJ_BACKEND === 'firebase' || window.LJ_BACKEND === 'supabase' ? window.LJ_BACKEND : DEFAULT_BACKEND;
  if (!window.LJ_BACKEND) try {
    const override = localStorage.getItem('lj-backend');
    if (override === 'firebase' || override === 'supabase') backend = override;
  } catch (_) { /* almacenamiento bloqueado: default */ }
  window.LJ_BACKEND = backend;
  // Clave publicable (pública por diseño: la seguridad está en RLS / Edge Functions).
  window.LJ_SUPABASE = {
    url: 'https://bpbsqhdxbfhdticbnnnm.supabase.co',
    key: 'sb_publishable_rImpkWVzA815uOiCSciiYA_kvBrtxG1',
    functionsBase: 'https://bpbsqhdxbfhdticbnnnm.supabase.co/functions/v1/api',
    bucket: 'archivos',
    sdk: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.min.js',
    sdkIntegrity: 'sha384-WgXwGL6fUsYJWNaKJgVbrJKGRQwc1vieh2oy4kw9nXqpNDz3tdSsqEYUgeHD/NuF'
  };
  document.documentElement.dataset.ljBackend = backend;
  // Miniaturas: las portadas originales pesan 1-3 MB. Para listas y avatares se pide a Supabase
  // una versión redimensionada (webp, ~10 KB). Impresiones y visores siguen usando la URL original.
  const PUBLIC_PREFIX = `${window.LJ_SUPABASE.url}/storage/v1/object/public/`;
  window.ljThumb = (url, px = 160) => {
    const src = String(url || '');
    if (!src.startsWith(PUBLIC_PREFIX) || /\.(svg|gif|pdf)(\?|$)/i.test(src)) return src;
    const [pathPart] = src.slice(PUBLIC_PREFIX.length).split('?');
    return `${window.LJ_SUPABASE.url}/storage/v1/render/image/public/${pathPart}?width=${Math.round(px)}&resize=contain`;
  };
  // Imágenes de Storage que fallan: cuando se piden muchas juntas Storage puede contestar 429
  // («too_many_connections») y antes la foto quedaba rota hasta recargar. Ahora cada imagen se vuelve a pedir
  // hasta 2 veces, con una espera que crece con la cantidad de reintentos pendientes (para no repetir la avalancha).
  // Recién después una miniatura pasa a la imagen original y, si también falla, el sitio muestra su placeholder.
  const RENDER_PREFIX = `${window.LJ_SUPABASE.url}/storage/v1/render/image/public/`;
  const STORAGE_PREFIX = `${window.LJ_SUPABASE.url}/storage/v1/`;
  const IMG_RETRY_WAITS_MS = [900, 2600];
  const IMG_GAVE_UP_MS = 120000;
  const imgRetries = new WeakMap();
  // Direcciones que ya agotaron los reintentos: por 2 minutos no se insiste (una foto borrada no se pide 3 veces
  // en cada render de la lista).
  const imgGaveUp = new Map();
  let imgRetriesPending = 0;
  document.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement)) return;
    const src = img.src;
    if (!src.startsWith(STORAGE_PREFIX)) return;
    let tries = imgRetries.get(img);
    if (!tries || tries.src !== src) { tries = { src, n: 0 }; imgRetries.set(img, tries); }
    const gaveUp = Date.now() - (imgGaveUp.get(src) || 0) < IMG_GAVE_UP_MS;
    if (!gaveUp && tries.n < IMG_RETRY_WAITS_MS.length && navigator.onLine !== false) {
      const wait = IMG_RETRY_WAITS_MS[tries.n] + Math.random() * (400 + imgRetriesPending * 120);
      tries.n += 1;
      imgRetriesPending += 1;
      // El resto del sitio todavía no se entera del error: si el reintento también falla, vuelve a pasar por acá.
      event.stopPropagation();
      setTimeout(() => {
        imgRetriesPending -= 1;
        if (img.isConnected && img.src === src) img.src = src;
      }, wait);
      return;
    }
    if (!gaveUp) { if (imgGaveUp.size > 400) imgGaveUp.clear(); imgGaveUp.set(src, Date.now()); }
    if (!src.startsWith(RENDER_PREFIX)) return;
    event.stopPropagation();
    img.src = PUBLIC_PREFIX + src.slice(RENDER_PREFIX.length).split('?')[0];
  }, true);
})();
