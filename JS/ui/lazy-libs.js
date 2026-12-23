// Carga diferida de las librerías pesadas de terceros (Excel, PDF, captura de HTML, gráficos).
//
// Antes se bajaban y ejecutaban en CADA carga de página (más de 1 MB comprimido, ~3,7 MB de JS) y,
// como los scripts corren en orden, frenaban el arranque de la app y la primera lectura de datos.
// Ahora se piden recién cuando el usuario exporta, imprime o abre una vista que las necesita.
//
//   const ok = await window.ljLib('exceljs');   // true si quedó disponible, false si no se pudo cargar
//   if (!window.ExcelJS) { ...mensaje de siempre... }
//
// ljLib nunca rechaza: si falla (sin conexión, CDN caído, tiempo agotado) devuelve false, borra la
// etiqueta y la próxima llamada vuelve a intentar. Las versiones van fijas y con SRI: si jsDelivr
// sirviera otro contenido, el navegador no lo ejecuta.
(function ljLazyLibs() {
  if (window.ljLib) return;
  const CDN = 'https://cdn.jsdelivr.net/npm/';
  const LOAD_TIMEOUT_MS = 45000;
  // Sello ?v= de esta misma hoja: se reutiliza para los archivos locales de vendor/.
  const ownStamp = (() => {
    try { return new URL(document.currentScript.src).search || ''; } catch (_) { return ''; }
  })();

  const LIBS = {
    exceljs: {
      ready: () => Boolean(window.ExcelJS),
      files: [{ src: `${CDN}exceljs@4.4.0/dist/exceljs.min.js`, integrity: 'sha384-Pqp51FUN2/qzfxZxBCtF0stpc9ONI6MYZpVqmo8m20SoaQCzf+arZvACkLkirlPz' }]
    },
    jspdf: {
      ready: () => Boolean(window.jspdf && window.jspdf.jsPDF),
      files: [{ src: `${CDN}jspdf@2.5.1/dist/jspdf.umd.min.js`, integrity: 'sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk' }]
    },
    html2canvas: {
      ready: () => typeof window.html2canvas === 'function',
      files: [{ src: `${CDN}html2canvas@1.4.1/dist/html2canvas.min.js`, integrity: 'sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H' }]
    },
    // pdfmake necesita sus fuentes (vfs_fonts) y el conversor de HTML, en ese orden.
    pdfmake: {
      ready: () => Boolean(window.pdfMake && window.pdfMake.vfs && window.htmlToPdfmake),
      files: [
        { src: `${CDN}pdfmake@0.2.10/build/pdfmake.min.js`, integrity: 'sha384-vseuUuO/VRMn00lXYd5m/Pk4l/7RjMqhXGf6G0RALy+On0txYb39dQsUQDAd7q5L', skipIf: () => Boolean(window.pdfMake) },
        { src: `${CDN}pdfmake@0.2.10/build/vfs_fonts.js`, integrity: 'sha384-zmD5tDN2awbMigS/yVcxHObSsdXXKh/27Y/bSII38WfNl+D7O/aVCIteAXsLY3p3', skipIf: () => Boolean(window.pdfMake && window.pdfMake.vfs) },
        { src: `${CDN}html-to-pdfmake@2.5.21/browser.js`, integrity: 'sha384-zGb+i1YaXGxxVKDqKogzBaK4BlA+0Yn3n1FioCOWU8kKh25KdzKFzPe+GysmnHhr', skipIf: () => Boolean(window.htmlToPdfmake) }
      ]
    },
    // ECharts es local (vendor/). Si la página trae <link rel="preload" data-lj-lib="echarts">, se usa
    // esa misma URL para aprovechar la descarga adelantada.
    echarts: {
      ready: () => Boolean(window.echarts),
      files: [{
        src: () => {
          const hint = document.querySelector('link[data-lj-lib="echarts"]');
          return hint && hint.href ? hint.href : `./vendor/echarts/echarts.min.js${ownStamp}`;
        }
      }]
    }
  };

  const injectScript = (file) => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    let timer = 0;
    const done = (error) => {
      window.clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      if (error) { script.remove(); reject(error); } else resolve();
    };
    script.src = typeof file.src === 'function' ? file.src() : file.src;
    script.async = true;
    if (file.integrity) {
      script.integrity = file.integrity;
      script.crossOrigin = 'anonymous';
    }
    script.onload = () => done();
    script.onerror = () => done(new Error(`no se pudo cargar ${script.src}`));
    timer = window.setTimeout(() => done(new Error(`tiempo agotado al cargar ${script.src}`)), LOAD_TIMEOUT_MS);
    document.head.appendChild(script);
  });

  const pending = new Map();
  const load = (name) => {
    const lib = LIBS[name];
    if (!lib) return Promise.reject(new Error(`librería desconocida: ${name}`));
    if (lib.ready()) return Promise.resolve();
    if (pending.has(name)) return pending.get(name);
    const promise = lib.files
      .reduce((chain, file) => chain.then(() => (file.skipIf && file.skipIf() ? undefined : injectScript(file))), Promise.resolve())
      .then(() => { if (!lib.ready()) throw new Error(`${name} se descargó pero no quedó disponible`); })
      .finally(() => pending.delete(name));
    pending.set(name, promise);
    return promise;
  };

  window.ljLib = (name) => load(name).then(() => true, (error) => {
    console.warn('[lazy-libs]', name, error && error.message ? error.message : error);
    return false;
  });
  // Empieza a bajar una librería sin esperarla (p. ej. al abrir el diálogo que después la usa).
  window.ljLib.warm = (...names) => { names.forEach((name) => { window.ljLib(name); }); };

  // Los botones de «Excel» no avisan que están preparando el archivo: ExcelJS empieza a bajar apenas
  // el usuario apunta, enfoca o toca uno, así el primer clic no espera a la librería.
  const INTENT_EVENTS = ['pointerover', 'focusin', 'touchstart'];
  const warmFromIntent = (event) => {
    if (LIBS.exceljs.ready()) {
      INTENT_EVENTS.forEach((type) => document.removeEventListener(type, warmFromIntent, true));
      return;
    }
    const target = event.target;
    const button = target && typeof target.closest === 'function' ? target.closest('sl-button, button') : null;
    if (button && button.querySelector('.fa-file-excel')) window.ljLib.warm('exceljs');
  };
  INTENT_EVENTS.forEach((type) => document.addEventListener(type, warmFromIntent, { capture: true, passive: true }));
})();
