(function informesModule() {
  const informesModal = document.getElementById('informesModal');
  if (!informesModal) {
    return;
  }

  const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024;
  const DRAFT_KEY = 'laJamoneraInformeDraft';
  const EMAIL_PREFS_KEY = 'laJamoneraInformeEmailPrefs';
  const USER_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

  const informesLoading = document.getElementById('informesLoading');
  const informesData = document.getElementById('informesData');
  const openUserFormBtn = document.getElementById('openUserFormBtn');
  const informesUsersList = document.getElementById('informesUsersList');
  const informeDateInput = document.getElementById('informeDateInput');
  const informeUserSelect = document.getElementById('informeUserSelect');
  const informeEditor = document.getElementById('informeEditor');
  const fontSizeSelect = document.getElementById('fontSizeSelect');
  const formatBlockSelect = document.getElementById('formatBlockSelect');
  const textColorInput = document.getElementById('textColorInput');
  const highlightColorInput = document.getElementById('highlightColorInput');
  const applyHighlightBtn = document.getElementById('applyHighlightBtn');
  const toggleEmojiPanel = document.getElementById('toggleEmojiPanel');
  const emojiPanel = document.getElementById('emojiPanel');
  const informePreview = document.getElementById('informePreview');
  const attachFilesBtn = document.getElementById('attachFilesBtn');
  const attachmentsInput = document.getElementById('attachmentsInput');
  const attachmentsGrid = document.getElementById('attachmentsGrid');
  const saveInformeBtn = document.getElementById('saveInformeBtn');
  const clearInformeBtn = document.getElementById('clearInformeBtn');
  const importanceRange = document.getElementById('importanceRange');
  const importanceLabel = document.getElementById('importanceLabel');
  const notifyAllUsersCheckbox = document.getElementById('notifyAllUsersCheckbox');
  const notifySpecificUsersCheckbox = document.getElementById('notifySpecificUsersCheckbox');
  const notifySpecificUsersList = document.getElementById('notifySpecificUsersList');
  const saveNotifyPreferenceBtn = document.getElementById('saveNotifyPreferenceBtn');
  const saveNotifyPreferenceSpinner = document.getElementById('saveNotifyPreferenceSpinner');
  const saveNotifyPreferenceIcon = document.getElementById('saveNotifyPreferenceIcon');
  const informesBoardLoading = document.getElementById('informesBoardLoading');
  const informesBoardEmpty = document.getElementById('informesBoardEmpty');
  const informesCardsGrid = document.getElementById('informesCardsGrid');
  const informesPagination = document.getElementById('informesPagination');
  const openFilterInformesBtn = document.getElementById('openFilterInformesBtn');
  const clearFilterInformesBtn = document.getElementById('clearFilterInformesBtn');
  const informesFilterInput = document.getElementById('informesFilterInput');

  const imageViewerModalEl = document.getElementById('imageViewerModal');
  const viewerImage = document.getElementById('viewerImage');
  const viewerStageSpinner = document.getElementById('viewerStageSpinner');
  const viewerBackBtn = document.getElementById('viewerBackBtn');
  const viewerPrevBtn = document.getElementById('viewerPrevBtn');
  const viewerNextBtn = document.getElementById('viewerNextBtn');
  const viewerZoomInBtn = document.getElementById('viewerZoomInBtn');
  const viewerZoomOutBtn = document.getElementById('viewerZoomOutBtn');

  const state = {
    users: {},
    attachments: [],
    imageViewerIndex: 0,
    viewerScale: 1,
    reportsByDate: {},
    reports: [],
    filteredReports: [],
    reportDayCount: {},
    activeRange: null,
    currentPage: 1,
    viewerImages: [],
    reportsLoaded: false,
    reopenViewerReportId: '',
    notifySpecificUserIds: [],
    search: '',
    emailPrefs: {}
  };

  let datePicker = null;
  let imageViewerModal = null;
  let reportsFilterPicker = null;
  const REPORTS_PER_PAGE = 9;
  let initialLoadPromise = null;
  let boardRenderSeq = 0;

  // Visor propio sobre sl-dialog: se apila sobre el modal/alerta abiertos por orden de apertura.
  const ensureImageViewerModal = () => {
    if (!imageViewerModal && imageViewerModalEl) {
      imageViewerModal = { show: () => LJModal.open(imageViewerModalEl), hide: () => LJModal.close(imageViewerModalEl) };
    }
  };

  const normalizeValue = (value) => String(value || '').trim();
  const normalizeLower = (value) => normalizeValue(value).toLowerCase();
  const makeId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  // LJAlert (sl-dialog) se apila solo sobre el modal abierto: sin target ni manejo de foco manual.
  const openIosSwal = (options) => Swal.fire({
    ...options,
    customClass: {
      popup: `ios-alert informes-alert ${options?.customClass?.popup || ''}`.trim(),
      title: 'ios-alert-title',
      htmlContainer: 'ios-alert-text',
      confirmButton: 'primary',
      denyButton: 'secondary',
      cancelButton: 'secondary',
      ...options.customClass
    }
  });

  const initialsFromName = (fullName) => {
    const parts = normalizeValue(fullName).split(/\s+/).filter(Boolean);
    if (!parts.length) return '';
    const initial = parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('');
    return initial || '';
  };

  const showState = (key) => {
    informesLoading.classList.toggle('d-none', key !== 'loading');
    informesData.classList.toggle('d-none', key !== 'data');
    if (key !== 'data') {
      informesData.classList.remove('has-scroll-hint');
    }
  };

  const getDateParts = (date) => {
    const year = String(date.getFullYear());
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return { year, month, day };
  };

  const getCurrentDate = () => {
    if (datePicker && datePicker.selectedDates && datePicker.selectedDates[0]) {
      return datePicker.selectedDates[0];
    }
    return new Date();
  };

  const getFileCategory = (file) => file.type.startsWith('image/') ? 'image' : 'doc';

  const fileIcon = (file) => {
    const name = normalizeLower(file.name);
    if (name.endsWith('.pdf')) return 'file-earmark-pdf';
    if (name.endsWith('.doc') || name.endsWith('.docx')) return 'file-earmark-word';
    if (name.endsWith('.xls') || name.endsWith('.xlsx') || name.endsWith('.csv')) return 'file-earmark-excel';
    return 'file-earmark-text';
  };

  const renderUserAvatar = (user) => {
    if (user.photoUrl) {
      return `<span class="user-avatar-thumb"><span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-user-photo" src="${escapeHtml((window.ljThumb || String)(user.photoUrl))}" alt="${escapeHtml(user.fullName)}"></span>`;
    }
    const initials = initialsFromName(user.fullName);
    return `<span class="user-avatar-thumb user-avatar-initials">${initials ? escapeHtml(initials) : '<sl-icon name="person-fill"></sl-icon>'}</span>`;
  };

  const prepareThumbLoaders = (selector) => {
    const nodes = Array.from(document.querySelectorAll(selector));
    nodes.forEach((img) => {
      const parent = img.closest('.user-avatar-thumb');
      const spinner = parent ? parent.querySelector('.thumb-loading') : null;
      const done = () => {
        img.classList.add('is-loaded');
        if (spinner) spinner.remove();
      };
      if (img.complete) {
        done();
      } else {
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', () => {
          if (spinner) spinner.remove();
        }, { once: true });
      }
    });
  };

  const toggleScrollHint = (element) => {
    if (!element) {
      return;
    }

    if (element === informesUsersList) {
      const hasOverflow = element.scrollWidth > element.clientWidth + 4;
      const nearEnd = element.scrollLeft + element.clientWidth >= element.scrollWidth - 6;
      element.classList.toggle('has-scroll-hint', hasOverflow && !nearEnd);
      return;
    }

    const hasOverflow = element.scrollHeight > element.clientHeight + 4;
    const nearBottom = element.scrollTop + element.clientHeight >= element.scrollHeight - 6;
    element.classList.toggle('has-scroll-hint', hasOverflow && !nearBottom);
  };

  const updateMainScrollHint = () => {
    toggleScrollHint(informesUsersList);
  };

  const getDateLabel = (value) => {
    const date = new Date(value || Date.now());
    return date.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getReportDateIso = (report = {}) => {
    const direct = normalizeValue(report.reportDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(direct)) return direct;
    const year = normalizeValue(report.year);
    const month = normalizeValue(report.month).padStart(2, '0');
    const day = normalizeValue(report.day).padStart(2, '0');
    if (/^\d{4}$/.test(year) && /^\d{2}$/.test(month) && /^\d{2}$/.test(day)) {
      return `${year}-${month}-${day}`;
    }
    const createdAt = Number(report.createdAt || 0);
    if (Number.isFinite(createdAt) && createdAt > 0) {
      const date = new Date(createdAt);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    }
    return '';
  };

  const getReportCardDateLabel = (report = {}) => {
    const createdAt = Number(report.createdAt || 0);
    if (Number.isFinite(createdAt) && createdAt > 0) {
      const d = new Date(createdAt);
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      const time = d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
      return `${day}/${month}/${year}, ${time}`;
    }
    return getDateLabel(report.createdAt);
  };

  const countCommentEntries = (comment) => {
    const replies = Array.isArray(comment?.replies) ? comment.replies : [];
    return 1 + replies.reduce((acc, item) => acc + countCommentEntries(item), 0);
  };

  const getCommentsCount = (report) => {
    const comments = sortComments(getCommentList(report));
    return comments.reduce((acc, item) => acc + countCommentEntries(item), 0);
  };

  const normalizeImportance = (value, fallback = 50) => {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return fallback;
    return Math.min(100, Math.max(0, Math.round(numeric)));
  };

  const IMPORTANCE_LEVELS = [
    { max: 14, label: 'Excelente', icon: 'fa-circle-check', tone: 'ok' },
    { max: 28, label: 'Muy bueno', icon: 'fa-thumbs-up', tone: 'ok' },
    { max: 42, label: 'Bueno', icon: 'fa-thumbs-up', tone: 'normal' },
    { max: 56, label: 'Normal', icon: 'fa-circle-minus', tone: 'normal' },
    { max: 70, label: 'Atención', icon: 'fa-circle-exclamation', tone: 'warn' },
    { max: 84, label: 'Importante', icon: 'fa-triangle-exclamation', tone: 'high' },
    { max: 100, label: 'Muy importante', icon: 'fa-bell', tone: 'critical' }
  ];

  // Ícono + texto del nivel (sin emojis), con separación propia.
  const importanceLabelHtml = (meta) => `<span class="importance-label-inner"><i class="fa-solid ${meta.icon}" aria-hidden="true"></i><span>${meta.label}</span></span>`;

  const getImportanceMeta = (importanceValue) => {
    const value = normalizeImportance(importanceValue, 50);
    return IMPORTANCE_LEVELS.find((item) => value <= item.max) || IMPORTANCE_LEVELS[IMPORTANCE_LEVELS.length - 1];
  };

  const getReportPath = (report) => `/informes/${report.year}/${report.month}/${report.day}/${report.id}`;

  const sanitizeHtmlForPdfMake = (rawHtml) => {
    const source = String(rawHtml || '').trim();
    if (!source) return '';

    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${source}</div>`, 'text/html');
    const root = doc.body.firstElementChild || doc.body;

    root.querySelectorAll('img').forEach((img) => {
      const url = normalizeValue(img.getAttribute('src'));
      const alt = normalizeValue(img.getAttribute('alt')) || 'Imagen';
      const replacement = doc.createElement('p');
      replacement.innerHTML = `<strong>${escapeHtml(alt)}</strong><br><small>Imagen externa omitida del PDF por restricción CORS.</small>${url ? `<br><small>${escapeHtml(url)}</small>` : ''}`;
      img.replaceWith(replacement);
    });

    return root.innerHTML;
  };

  const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('file_reader_error'));
    reader.readAsDataURL(blob);
  });

  const blobToSafePdfImageDataUrl = async (blob) => {
    const mime = normalizeLower(blob?.type || '');
    if (mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/jpg') {
      return blobToDataUrl(blob);
    }

    const objectUrl = URL.createObjectURL(blob);
    try {
      const image = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('image_decode_failed'));
        img.src = objectUrl;
      });

      const width = Math.max(1, Number(image.naturalWidth || image.width || 1));
      const height = Math.max(1, Number(image.naturalHeight || image.height || 1));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('canvas_context_unavailable');
      }
      ctx.drawImage(image, 0, 0, width, height);
      return canvas.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const imageUrlToDataUrl = async (url) => {
    const response = await fetch(url, { mode: 'cors' });
    if (!response.ok) {
      throw new Error('image_fetch_failed');
    }
    const blob = await response.blob();
    return blobToSafePdfImageDataUrl(blob);
  };

  const buildPdfEmbeddedImageBlocks = async (images) => {
    if (!images.length) {
      return [{ text: 'Sin imágenes adjuntas.', color: '#5a6482' }];
    }

    const blocks = [];
    for (const item of images) {
      const imageName = item.name || 'Imagen';
      blocks.push({ text: imageName, bold: true, margin: [0, 8, 0, 4] });
      try {
        const dataUrl = await imageUrlToDataUrl(item.url);
        blocks.push({ image: dataUrl, fit: [520, 320], margin: [0, 0, 0, 6] });
      } catch (error) {
        blocks.push({ text: `No se pudo incrustar la imagen. Link: ${item.url}`, link: item.url, color: '#1d4ed8', margin: [0, 0, 0, 6] });
      }
    }
    return blocks;
  };

  const buildPdfDefinition = async (report, options = {}) => {
    const includeAttachments = options.includeAttachments !== false;
    const attachments = Array.isArray(report?.attachments) ? report.attachments : [];
    const images = attachments.filter((item) => item.type === 'image' && item.url);
    const docs = attachments.filter((item) => item.type !== 'image' && item.url);

    const safeHtml = sanitizeHtmlForPdfMake(report.html || '');
    const htmlContent = window.htmlToPdfmake
      ? window.htmlToPdfmake(safeHtml || '<p>Sin contenido</p>', { window })
      : [{ text: safeHtml || 'Sin contenido' }];

    const imageBlocks = includeAttachments
      ? await buildPdfEmbeddedImageBlocks(images)
      : [{ text: 'No incluidas en esta impresión.', color: '#5a6482' }];

    let abrLogoDataUrl = null;
    try {
      abrLogoDataUrl = await imageUrlToDataUrl('./IMG/ABR LOGO.png');
    } catch (error) {
      abrLogoDataUrl = null;
    }

    return {
      pageSize: 'A4',
      pageMargins: [28, 24, 28, 24],
      defaultStyle: { fontSize: 11 },
      content: [
        ...(abrLogoDataUrl ? [{ image: abrLogoDataUrl, fit: [90, 45], alignment: 'center', margin: [0, 0, 0, 8] }] : []),
        { text: 'Informe bromatológico', style: 'title' },
        { text: `Usuario: ${report.userName || '-'}`, margin: [0, 2, 0, 0] },
        { text: `Puesto: ${report.userPosition || '-'}`, margin: [0, 2, 0, 0] },
        { text: `Fecha: ${getDateLabel(report.createdAt)}`, margin: [0, 2, 0, 10] },
        { text: 'Contenido', style: 'sectionTitle' },
        ...(Array.isArray(htmlContent) ? htmlContent : [htmlContent]),
        { text: 'Imágenes adjuntas', style: 'sectionTitle', margin: [0, 14, 0, 6] },
        ...imageBlocks,
        { text: 'Otros adjuntos', style: 'sectionTitle', margin: [0, 14, 0, 6] },
        !includeAttachments
          ? { text: 'No incluidos en esta impresión.', color: '#5a6482' }
          : (docs.length
            ? { ul: docs.map((item) => ({ text: `${item.name || 'Archivo'}${item.url ? ` - ${item.url}` : ''}`, link: item.url || undefined, color: item.url ? '#1d4ed8' : '#1f2a44' })) }
            : { text: 'Sin archivos adjuntos.', color: '#5a6482' })
      ],
      styles: {
        title: { fontSize: 18, bold: true },
        sectionTitle: { fontSize: 13, bold: true }
      }
    };
  };

  const openProcessingAlert = (message) => {
    Swal.fire({
      title: 'Procesando informe',
      html: `<div class="d-flex flex-column align-items-center gap-2"><sl-spinner class="meta-spinner-login" aria-label="Procesando"></sl-spinner><p class="mb-0">${escapeHtml(message)}</p></div>`,
      allowEscapeKey: false,
      allowOutsideClick: false,
      showConfirmButton: false,
      customClass: {
        popup: 'ios-alert informes-alert informes-saving-alert',
        title: 'ios-alert-title',
        htmlContainer: 'ios-alert-text'
      }
    });
  };

  const fetchLatestReportData = async (report) => {
    await window.laJamoneraReady;
    const path = getReportPath(report);
    const latest = await window.dbLaJamoneraRest.read(path);
    const latestHtml = await window.dbLaJamoneraRest.read(`${path}/html`);
    if (!latest || typeof latest !== 'object') {
      return {
        ...report,
        html: typeof latestHtml === 'string' ? latestHtml : report.html
      };
    }
    return {
      ...report,
      ...latest,
      html: typeof latestHtml === 'string' ? latestHtml : latest.html,
      id: latest.id || report.id,
      year: report.year,
      month: report.month,
      day: report.day
    };
  };

  const buildReportPdfBlob = async (report, options = {}) => {
    // pdfmake, sus fuentes y html-to-pdfmake (~2 MB) se bajan recién al pedir el PDF; el aviso "Procesando" ya está abierto.
    await window.ljLib?.('pdfmake');
    if (!window.pdfMake || !window.htmlToPdfmake) {
      throw new Error('pdf_lib_unavailable');
    }

    const docDefinition = await buildPdfDefinition(report, options);
    return await new Promise((resolve, reject) => {
      try {
        window.pdfMake.createPdf(docDefinition).getBlob((blob) => resolve(blob));
      } catch (error) {
        reject(error);
      }
    });
  };

  const downloadPdfBlob = (blob, fileName) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const printPdfBlob = async (blob) => new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';
    frame.src = url;
    document.body.appendChild(frame);

    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } catch (error) {
      }

      setTimeout(() => {
        URL.revokeObjectURL(url);
        frame.remove();
        resolve();
      }, 2500);
    };
  });

  const waitPrintWindowAssets = async (printWindow) => {
    const images = [...(printWindow?.document?.images || [])];
    if (!images.length) return;
    await Promise.all(images.map((img) => new Promise((resolve) => {
      if (img.complete) {
        resolve();
        return;
      }
      img.addEventListener('load', resolve, { once: true });
      img.addEventListener('error', resolve, { once: true });
    })));
  };

  const printReportDirect = async (report, includeAttachments) => {
    const attachments = Array.isArray(report?.attachments) ? report.attachments : [];
    const images = attachments.filter((item) => item.type === 'image' && item.url);
    const docs = attachments.filter((item) => item.type !== 'image' && item.url);
    const printWindow = window.open('', '_blank', 'width=1300,height=900');
    if (!printWindow) return;

    const attachmentsHtml = includeAttachments
      ? `
        <section style="margin-top:18px;">
          <h2 style="margin:0 0 10px;font-size:18px;">Imágenes adjuntas</h2>
          ${images.length
    ? `<div style="display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));">${images.map((item, idx) => `<figure style="margin:0;border:1px solid #d7def2;border-radius:12px;padding:10px;background:#fff;"><img src="${escapeHtml(item.url)}" style="width:100%;max-height:320px;object-fit:contain;border-radius:10px;"><figcaption style="font-size:12px;color:#4b5f8e;margin-top:6px;">${escapeHtml(item.name || `Adjunto ${idx + 1}`)}</figcaption></figure>`).join('')}</div>`
    : '<p style="margin:0;color:#5a6482;">Sin imágenes adjuntas.</p>'}
        </section>
        <section style="margin-top:16px;">
          <h2 style="margin:0 0 8px;font-size:18px;">Otros adjuntos</h2>
          ${docs.length
    ? `<ul style="margin:0;padding-left:18px;">${docs.map((item) => `<li><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener">${escapeHtml(item.name || 'Archivo adjunto')}</a></li>`).join('')}</ul>`
    : '<p style="margin:0;color:#5a6482;">Sin archivos adjuntos.</p>'}
        </section>`
      : '<p style="margin-top:14px;color:#5a6482;">Adjuntos no incluidos en esta impresión.</p>';

    printWindow.document.write(`
      <html>
        <head>
          <title>Informe ${escapeHtml(report.id || '')}</title>
          <style>
            body{font-family:Inter,Arial,sans-serif;padding:24px;color:#1f2a44}
            h1{font-size:24px;margin:0 0 10px}
            .meta{margin:0 0 16px;color:#55607f;font-size:14px}
            .content{border:1px solid #d7def2;border-radius:12px;padding:12px;background:#fff}
            .print-logo{display:block;margin:0 auto 10px;max-height:50px;width:auto}
          </style>
        </head>
        <body>
          <img src="${escapeHtml(new URL('./IMG/ABR LOGO.png', window.location.href).href)}" alt="ABR" class="print-logo">
          <h1>Informe bromatológico</h1>
          <p class="meta"><strong>Usuario:</strong> ${escapeHtml(report.userName || '-')} · <strong>Puesto:</strong> ${escapeHtml(report.userPosition || '-')} · <strong>Fecha:</strong> ${escapeHtml(getDateLabel(report.createdAt))}</p>
          <section class="content">${report.html || '<p>Sin contenido</p>'}</section>
          ${attachmentsHtml}
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    await waitPrintWindowAssets(printWindow);
    printWindow.print();
  };

  const printReport = async (report) => {
    const choice = await openIosSwal({
      title: 'Imprimir informe',
      html: '<p>Elegí cómo querés generar el informe.</p>',
      showDenyButton: true,
      showCancelButton: true,
      confirmButtonText: 'Imprimir',
      denyButtonText: 'Descargar PDF',
      cancelButtonText: 'Cancelar',
      scrollbarPadding: false, scrollBehavior: 'inside',
      customClass: {
        popup: 'informes-print-choice-alert',
        confirmButton: 'primary',
        denyButton: 'success',
        cancelButton: 'secondary'
      }
    });

    if (!choice.isConfirmed && !choice.isDenied) {
      return;
    }
    // «Descargar PDF»: pdfmake empieza a bajar mientras se contesta la pregunta siguiente.
    if (choice.isDenied) window.ljLib?.warm('pdfmake');

    const attachmentsChoice = await openIosSwal({
      title: 'Imprimir período',
      html: '<p>¿Querés incluir imágenes adjuntas?</p>',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'Incluir',
      denyButtonText: 'No incluir',
      cancelButtonText: 'Cancelar',
      customClass: {
        confirmButton: 'success',
        denyButton: 'danger',
        cancelButton: 'secondary'
      }
    });

    if (!attachmentsChoice.isConfirmed && !attachmentsChoice.isDenied) {
      return;
    }

    const includeAttachments = attachmentsChoice.isConfirmed;

    try {
      openProcessingAlert(choice.isConfirmed ? 'Leyendo informe y preparando impresión...' : 'Leyendo informe desde Firebase y generando PDF...');
      const latestReport = await fetchLatestReportData(report);
      if (!normalizeValue(latestReport.html || '')) {
        throw new Error('empty_report_html');
      }

      if (choice.isConfirmed) {
        await printReportDirect(latestReport, includeAttachments);
      } else {
        const blob = await buildReportPdfBlob(latestReport, { includeAttachments });
        const filename = `informe_${latestReport.id || Date.now()}.pdf`;
        downloadPdfBlob(blob, filename);
      }
    } catch (error) {
      let message = '<p>No se pudo generar el PDF del informe.</p>';
      if (error?.message === 'pdf_lib_unavailable') {
        message = '<p>No pudimos cargar la librería PDF (pdfmake/html-to-pdfmake). Reintentá en unos segundos.</p>';
      }
      if (error?.message === 'empty_report_html') {
        message = '<p>El informe no tiene contenido HTML para imprimir. Verificá que esté guardado correctamente en Firebase.</p>';
      }
      await openIosSwal({ title: 'Error al generar PDF', html: message, icon: 'error', confirmButtonText: 'Entendido' });
    } finally {
      Swal.close();
    }
  };

  const getImportanceValue = () => {
    if (!importanceRange) return 50;
    return normalizeImportance(importanceRange.value, 50);
  };

  const getCommentList = (report) => {
    const comments = report?.comments;
    if (!comments) return [];
    if (Array.isArray(comments)) return comments;
    if (typeof comments === 'object') return Object.values(comments);
    return [];
  };

  const sortComments = (comments) => [...comments].sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));

  const commentAccentFromUserId = (userId) => {
    const seed = String(userId || 'anon');
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) {
      hash = ((hash << 5) - hash) + seed.charCodeAt(i);
      hash |= 0;
    }
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 65%, 46%)`;
  };

  const setCollapsedSelection = (node, offset = 0) => {
    const selection = window.getSelection();
    if (!selection) return;
    const range = document.createRange();
    range.setStart(node, offset);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
  };

  const createPlainWrapper = (text = '​') => {
    const span = document.createElement('span');
    span.className = 'editor-plain-text';
    span.textContent = text || '​';
    return span;
  };

  const placeCaretOutsideFormatting = (node) => {
    if (!node) return;
    const styledTags = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'MARK', 'FONT', 'SPAN']);
    let cursor = node.parentElement;
    let styledAncestor = null;

    while (cursor && cursor !== informeEditor) {
      const hasInlineStyle = Boolean(cursor.getAttribute('style'));
      if (styledTags.has(cursor.tagName) || hasInlineStyle) {
        styledAncestor = cursor;
      }
      cursor = cursor.parentElement;
    }

    if (!styledAncestor || !styledAncestor.parentNode) {
      return;
    }

    const spacer = createPlainWrapper();
    styledAncestor.parentNode.insertBefore(spacer, styledAncestor.nextSibling);
    setCollapsedSelection(spacer.firstChild, spacer.firstChild.length);
  };

  const ensurePlainTypingContext = () => {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) {
      return;
    }

    const range = selection.getRangeAt(0);
    if (!range.collapsed || !informeEditor.contains(range.startContainer)) {
      return;
    }

    const plain = createPlainWrapper();
    range.insertNode(plain);
    setCollapsedSelection(plain.firstChild, plain.firstChild.length);
    placeCaretOutsideFormatting(plain);
  };

  const renderUsers = () => {
    const users = Object.values(state.users).sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)));
    const usersSummary = document.getElementById('informesUsersSummary');
    if (usersSummary) usersSummary.textContent = `${users.length} ${users.length === 1 ? 'usuario' : 'usuarios'}`;

    if (!users.length) {
      informesUsersList.innerHTML = '<div class="informes-empty">No hay usuarios cargados.</div>';
      informesUsersList.classList.remove('has-scroll-hint');
      renderUserSelect();
      return;
    }

    informesUsersList.innerHTML = users.map((user) => `
      <div class="informe-user-circle-wrap">
        <article class="informe-user-circle" data-user-id="${escapeHtml(user.id)}">
          ${renderUserAvatar(user)}
          <div class="informe-user-main">
            <h6>${escapeHtml(user.fullName)}</h6>
            <p>${escapeHtml(user.position)}</p><small class="email-user">${escapeHtml(user.email || '')}</small>
          </div>
        </article>
        <div class="informe-user-actions">
          <sl-button variant="default" size="small" class="lj-icon-btn family-manage-btn" type="button" data-user-edit="${user.id}" title="Editar usuario" aria-label="Editar usuario"><i class="fa-solid fa-pen"></i></sl-button>
          <sl-button variant="default" size="small" class="lj-icon-btn family-manage-btn" type="button" data-user-delete="${user.id}" title="Eliminar usuario" aria-label="Eliminar usuario"><i class="fa-solid fa-trash"></i></sl-button>
        </div>
      </div>
    `).join('');

    renderUserSelect();
    renderNotifySpecificUsers();
    prepareThumbLoaders('.js-user-photo');
    toggleScrollHint(informesUsersList);
  };

  const renderUserSelect = () => {
    const users = Object.values(state.users).sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)));
    const current = ljSelectValue(informeUserSelect);

    // "Seleccioná un usuario" es el placeholder del sl-select.
    const options = users.map((user) => `<sl-option value="${ljOptionValue(user.id)}">${escapeHtml(user.fullName)} (${escapeHtml(user.position)})</sl-option>`).join('');
    informeUserSelect.innerHTML = `${options}<sl-option value="create">Crear nuevo usuario</sl-option>`;

    ljSetSelectValue(informeUserSelect, current && state.users[current] ? current : '');
  };

  const readEmailPreferences = (userId) => {
    const selectedId = String(userId || '');
    const value = selectedId ? state.emailPrefs[selectedId] : null;
    return {
      notifyAll: Boolean(value?.notifyAll),
      notifySpecific: Boolean(value?.notifySpecific),
      selectedUserIds: Array.isArray(value?.selectedUserIds) ? value.selectedUserIds : []
    };
  };

  const writeEmailPreferences = async (userId, prefs) => {
    let selectedId = String(userId || '');
    let payload = prefs;

    if (userId && typeof userId === 'object' && !prefs) {
      payload = userId;
      selectedId = normalizeValue(ljSelectValue(informeUserSelect));
    }

    if (!selectedId || !payload || typeof payload !== 'object') return;

    const entry = {
      notifyAll: Boolean(payload.notifyAll),
      notifySpecific: Boolean(payload.notifySpecific),
      selectedUserIds: Array.isArray(payload.selectedUserIds) ? payload.selectedUserIds : [],
      updatedAt: Date.now()
    };

    state.emailPrefs[selectedId] = entry;
    await window.dbLaJamoneraRest.write(`/informes/email_preferences/${selectedId}`, entry);
  };

  const applyEmailPreferencesToUi = (prefs) => {
    if (notifyAllUsersCheckbox) notifyAllUsersCheckbox.checked = Boolean(prefs.notifyAll);
    if (notifySpecificUsersCheckbox) notifySpecificUsersCheckbox.checked = Boolean(prefs.notifySpecific);
    state.notifySpecificUserIds = Array.isArray(prefs.selectedUserIds)
      ? prefs.selectedUserIds.filter((id) => state.users[id])
      : [];
    updateNotifySpecificVisibility();
    renderNotifySpecificUsers();
  };

  const updateNotifySpecificVisibility = () => {
    const shouldShow = Boolean(notifySpecificUsersCheckbox?.checked);
    notifySpecificUsersList?.classList.toggle('d-none', !shouldShow);
  };

  const renderNotifySpecificUsers = () => {
    if (!notifySpecificUsersList) return;
    const users = Object.values(state.users)
      .filter((item) => normalizeValue(item.email))
      .sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)));

    if (!users.length) {
      notifySpecificUsersList.innerHTML = '<div class="informes-empty">No hay usuarios con email.</div>';
      return;
    }

    const selectedSet = new Set(state.notifySpecificUserIds);

    notifySpecificUsersList.innerHTML = users.map((user) => `
      <div class="notify-user-card">
        <div class="notify-user-main">
          ${renderUserAvatar(user)}
          <div class="notify-user-text">
            <strong>${escapeHtml(user.fullName || 'Usuario')}</strong>
            <small>${escapeHtml(user.email || '')}</small>
          </div>
        </div>
        <sl-checkbox data-notify-user-id="${user.id}" ${selectedSet.has(user.id) ? 'checked' : ''} aria-label="${escapeHtml(user.fullName || 'Usuario')}"></sl-checkbox>
      </div>
    `).join('');

    prepareThumbLoaders('#notifySpecificUsersList .js-user-photo');
  };

  // Las tarjetas eran <label> de un checkbox nativo: con sl-checkbox reenviamos a mano el clic en la tarjeta.
  const bindCardCheckboxes = (container) => {
    if (!container || container.dataset.cardToggleBound) return;
    container.dataset.cardToggleBound = '1';
    container.addEventListener('click', (event) => {
      if (event.target.closest('sl-checkbox')) return;
      event.target.closest('.notify-user-card')?.querySelector('sl-checkbox')?.click();
    });
  };

  const getSelectedNotificationUsers = () => {
    const users = Object.values(state.users || {});
    if (notifyAllUsersCheckbox?.checked) {
      return users.filter((user) => normalizeValue(user.email));
    }
    if (notifySpecificUsersCheckbox?.checked) {
      const selected = new Set(state.notifySpecificUserIds);
      return users.filter((user) => selected.has(user.id) && normalizeValue(user.email));
    }
    return [];
  };

  const buildReportEmailHtml = (report, attachments = []) => {
    const safeAttachments = Array.isArray(attachments) ? attachments : [];
    const imageAttachments = safeAttachments.filter((item) => item?.type === 'image' && normalizeValue(item?.url));
    const docAttachments = safeAttachments.filter((item) => item?.type !== 'image' && normalizeValue(item?.url));
    const creatorName = escapeHtml(report.userName || 'Usuario');
    const creatorEmail = normalizeValue(report.userEmail || '');
    const replyMailto = creatorEmail
      ? `mailto:${encodeURIComponent(creatorEmail)}?subject=${encodeURIComponent(`Consulta sobre informe de ${report.userName || 'usuario'}`)}`
      : '';

    const attachmentItems = docAttachments.length
      ? docAttachments.map((item) => `<li style="margin:0 0 6px;"><a href="${escapeHtml(item.url || '')}" target="_blank" rel="noopener noreferrer" style="color:#1c64d1;text-decoration:none;">${escapeHtml(item.name || 'Adjunto')}</a></li>`).join('')
      : '<li>Sin documentos adjuntos</li>';

    const imageBlocks = imageAttachments.length
      ? imageAttachments.map((item) => `
        <figure style="margin:0;border:1px solid #dce5fb;border-radius:12px;overflow:hidden;background:#ffffff;">
          <img src="${escapeHtml(item.url || '')}" alt="${escapeHtml(item.name || 'Imagen adjunta')}" style="display:block;width:100%;height:auto;max-height:420px;object-fit:contain;background:#f6f9ff;">
          <figcaption style="padding:8px 10px;font-size:12px;color:#526a97;">${escapeHtml(item.name || 'Imagen adjunta')}</figcaption>
        </figure>
      `).join('')
      : '<p style="margin:0;color:#5f729b;">Sin imágenes adjuntas.</p>';

    return `
      <div style="font-family:Inter,Arial,sans-serif;background:#f4f7ff;padding:18px;">
        <div style="max-width:720px;margin:0 auto;background:#fff;border:1px solid #dbe4fb;border-radius:18px;padding:18px;">
          <h2 style="margin:0 0 6px;color:#2351a0;">Nuevo informe bromatológico</h2>
          <p style="margin:0 0 14px;color:#4f638c;">Creador: <strong>${creatorName}</strong> · Fecha: ${getDateLabel(report.createdAt)}</p>
          ${creatorEmail ? `<p style="margin:0 0 12px;"><a href="${replyMailto}" style="display:inline-block;background:#1f7ae8;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:12px;font-weight:700;">Responder email a ${creatorName}</a></p>` : ''}
          <div style="border:1px solid #e2e8fb;border-radius:14px;padding:12px;background:#fbfdff;">${report.html || '<p>Sin contenido</p>'}</div>
          <h3 style="margin:14px 0 8px;color:#2d4f91;font-size:15px;">Imágenes adjuntas</h3>
          <div style="display:grid;gap:10px;">${imageBlocks}</div>
          <h3 style="margin:14px 0 6px;color:#2d4f91;font-size:15px;">Documentos y enlaces</h3>
          <ul style="margin:0;padding-left:18px;color:#4b5f89;">${attachmentItems}</ul>
        </div>
      </div>
    `;
  };

  const openResendReportEmailPrompt = async (report) => {
    const usersWithEmail = Object.values(state.users || {})
      .filter((user) => normalizeValue(user.email))
      .sort((a, b) => String(a.fullName || '').localeCompare(String(b.fullName || '')));

    const usersHtml = usersWithEmail.length
      ? usersWithEmail.map((user) => `
        <div class="notify-user-card">
          <div class="notify-user-main">
            ${renderUserAvatar(user)}
            <div class="notify-user-text">
              <strong>${escapeHtml(user.fullName || 'Usuario')}</strong>
              <small>${escapeHtml(user.email || '')}</small>
            </div>
          </div>
          <sl-checkbox data-resend-user-email="${escapeHtml(user.email || '')}" data-resend-user-name="${escapeHtml(user.fullName || '')}" aria-label="${escapeHtml(user.fullName || 'Usuario')}"></sl-checkbox>
        </div>
      `).join('')
      : '<div class="informes-empty">No hay usuarios con email cargado.</div>';

    const response = await openIosSwal({
      title: 'Reenviar informe por email',
      width: 760,
      showCancelButton: true,
      confirmButtonText: 'Reenviar',
      cancelButtonText: 'Cancelar',
      html: `
        <div class="text-start report-resend-wrap">
          <p class="mb-2">Seleccioná usuarios del listado o escribí emails nuevos (separados por coma).</p>
          <div id="resendUsersList" class="notify-specific-users-list">${usersHtml}</div>
          <sl-textarea id="resendExtraEmails" class="mt-3" label="Emails adicionales" resize="auto" placeholder="ejemplo@dominio.com, otro@dominio.com"></sl-textarea>
        </div>
      `,
      didOpen: () => {
        prepareThumbLoaders('#resendUsersList .js-user-photo');
        bindCardCheckboxes(document.getElementById('resendUsersList'));
      },
      preConfirm: () => {
        const selectedNodes = Array.from(document.querySelectorAll('sl-checkbox[data-resend-user-email]')).filter((node) => node.checked);
        const selected = selectedNodes.map((node) => ({
          email: normalizeValue(node.dataset.resendUserEmail),
          name: normalizeValue(node.dataset.resendUserName) || 'Usuario'
        })).filter((item) => item.email);

        const extraRaw = normalizeValue(document.getElementById('resendExtraEmails')?.value || '');
        const extraEmails = extraRaw
          ? extraRaw.split(',').map((item) => normalizeValue(item)).filter(Boolean)
          : [];

        const invalid = extraEmails.find((item) => !/^\S+@\S+\.\S+$/.test(item));
        if (invalid) {
          Swal.showValidationMessage(`Email inválido: ${invalid}`);
          return false;
        }

        const recipientsByEmail = new Map();
        selected.forEach((item) => {
          const key = item.email.toLowerCase();
          if (!recipientsByEmail.has(key)) recipientsByEmail.set(key, item);
        });
        extraEmails.forEach((email) => {
          const key = email.toLowerCase();
          if (!recipientsByEmail.has(key)) recipientsByEmail.set(key, { email, name: email });
        });

        const recipients = Array.from(recipientsByEmail.values());
        if (!recipients.length) {
          Swal.showValidationMessage('Seleccioná al menos un destinatario o escribí un email.');
          return false;
        }

        return recipients;
      }
    });

    if (!response.isConfirmed) return false;

    const latestReport = findReportById(report.id) || report;
    const emailHtml = buildReportEmailHtml(latestReport, latestReport.attachments || []);
    await sendEmailBatch(response.value || [], (target) => ({
      name: 'La Jamonera',
      subject: `Reenvío de informe bromatológico · ${latestReport.userName || 'La Jamonera'}`,
      html: emailHtml,
      nombre: target.name || target.email,
      email: target.email
    }));
  };


  const buildCommentThreadHtml = (comment, depth = 0) => {
    const replies = Array.isArray(comment?.replies) ? comment.replies : [];
    const margin = depth * 14;
    return `
      <div style="margin-left:${margin}px;border-left:${depth ? '2px solid #d6e1f8' : 'none'};padding-left:${depth ? '10px' : '0'};margin-top:8px;">
        <p style="margin:0;color:#2f4c84;"><strong>${escapeHtml(comment.userName || 'Usuario')}</strong> · ${getDateLabel(comment.createdAt)}</p>
        <p style="margin:4px 0 0;color:#4a5f87;">${escapeHtml(comment.text || '').replaceAll('\n', '<br>')}</p>
        ${replies.map((item) => buildCommentThreadHtml(item, depth + 1)).join('')}
      </div>
    `;
  };

  // Nunca lanza: los avisos por email van DESPUÉS de guardar. Antes, si fallaba el envío (sin conexión, servicio
  // caído), el informe o el comentario ya guardado se informaba como «no se pudo guardar» y al reintentar quedaba
  // duplicado.
  const sendEmailBatch = async (items, getPayload) => {
    if (!window.laJamoneraEmailSender || !Array.isArray(items) || !items.length) return;
    try {
      await window.laJamoneraEmailSender.ensureConfigLoaded();
    } catch (error) {
      console.error('[Informes] No se pudo preparar el envío de emails.', error);
      window.laJamoneraNotify?.show({ type: 'error', title: 'Error de email', message: 'No se pudieron enviar los avisos por email.' });
      return;
    }

    for (const item of items) {
      const payload = getPayload(item);
      if (!payload || !normalizeValue(payload.email)) {
        continue;
      }
      let response = null;
      try {
        response = await window.laJamoneraEmailSender.sendEmail(
          payload.name,
          payload.subject,
          payload.html,
          payload.nombre,
          payload.email
        );
      } catch (error) {
        console.error('[Informes] No se pudo enviar un email.', error);
      }

      if (response?.ok) {
        window.laJamoneraNotify?.show({
          type: 'success',
          title: 'Email enviado',
          message: `Se notificó a ${payload.nombre || payload.email}.`
        });
      } else {
        window.laJamoneraNotify?.show({
          type: 'error',
          title: 'Error de email',
          message: `No se pudo notificar a ${payload.nombre || payload.email}.`
        });
      }
    }
  };

  const renderAttachments = () => {
    if (!state.attachments.length) {
      attachmentsGrid.innerHTML = '<div class="informes-empty">No hay archivos adjuntos.</div>';
      return;
    }

    attachmentsGrid.innerHTML = state.attachments.map((item, idx) => {
      if (item.type === 'image') {
        return `
          <button type="button" class="lj-tile attachment-card" data-view-image="${idx}">
            <span class="attachment-loader"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span>
            <img src="${escapeHtml(item.previewUrl)}" alt="${escapeHtml(item.file.name)}" class="attachment-image js-attachment-preview">
          </button>
        `;
      }

      return `
        <div class="attachment-card attachment-doc">
          <sl-icon name="${fileIcon(item.file)}"></sl-icon>
          <span>${escapeHtml(item.file.name)}</span>
        </div>
      `;
    }).join('');

    const previews = Array.from(attachmentsGrid.querySelectorAll('.js-attachment-preview'));
    previews.forEach((img) => {
      const loader = img.parentElement.querySelector('.attachment-loader');
      const done = () => {
        img.classList.add('is-loaded');
        if (loader) loader.remove();
      };
      if (img.complete) {
        done();
      } else {
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', () => {
          if (loader) loader.remove();
        }, { once: true });
      }
    });
  };



  const escapeHtml = (value) => String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

  const setBoardState = (key) => {
    if (!informesBoardLoading || !informesBoardEmpty || !informesCardsGrid || !informesPagination) return;
    informesBoardLoading.classList.toggle('d-none', key !== 'loading');
    informesBoardEmpty.classList.toggle('d-none', key !== 'empty');
    informesCardsGrid.classList.toggle('d-none', key !== 'data');
    informesPagination.classList.toggle('d-none', key !== 'data');
  };

  const collectReports = async () => {
    await window.laJamoneraReady;
    let tree = null;
    try {
      tree = await window.dbLaJamoneraRest.read('/informes_index');
    } catch (error) {
      tree = null;
    }
    if (!tree) {
      tree = await window.dbLaJamoneraRest.read('/informes');
    }
    const output = [];
    const years = tree && typeof tree === 'object' ? Object.keys(tree) : [];
    years.forEach((year) => {
      const monthsObj = tree[year] || {};
      Object.keys(monthsObj).forEach((month) => {
        const daysObj = monthsObj[month] || {};
        Object.keys(daysObj).forEach((day) => {
          const reports = daysObj[day] || {};
          Object.keys(reports).forEach((id) => {
            const report = reports[id];
            if (!report || typeof report !== 'object') return;
            if (!report.html && !report.createdAt) return;
            output.push({ ...report, id: report.id || id, year, month, day });
          });
        });
      });
    });
    output.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
    return output;
  };

  const renderBoardPagination = (totalPages) => {
    if (totalPages <= 1) {
      informesPagination.innerHTML = '';
      return;
    }
    const cur = state.currentPage;
    const pages = Array.from({ length: totalPages }, (_, i) => i + 1)
      .map((p) => `<sl-button size="small" variant="${p === cur ? 'primary' : 'default'}" class="informes-page-btn" data-page="${p}">${p}</sl-button>`)
      .join('');
    informesPagination.innerHTML = `<nav class="informes-page-nav" aria-label="Paginación de informes">
      <sl-button size="small" variant="default" class="informes-page-btn" data-page="${Math.max(1, cur - 1)}"${cur === 1 ? ' disabled' : ''} aria-label="Página anterior" title="Página anterior"><i class="fa-solid fa-chevron-left"></i></sl-button>
      ${pages}
      <sl-button size="small" variant="default" class="informes-page-btn" data-page="${Math.min(totalPages, cur + 1)}"${cur === totalPages ? ' disabled' : ''} aria-label="Página siguiente" title="Página siguiente"><i class="fa-solid fa-chevron-right"></i></sl-button>
    </nav>`;
  };

  const needsReportDetailForCard = (report = {}) => Boolean(
    report.__indexLite
    || !normalizeValue(report.html)
    || (Number(report.attachmentsCount || 0) > 0 && !Array.isArray(report.attachments))
    || (Number(report.commentsCount || 0) > 0 && !report.comments)
  );

  const hydrateReportsForCards = async (reports = []) => Promise.all(reports.map((report) =>
    needsReportDetailForCard(report) ? ensureReportDetail(report) : report));

  const getReportCardAttachments = (report = {}) => Array.isArray(report.attachments) ? report.attachments : [];

  const getReportCardCommentsCount = (report = {}) => {
    const hydratedCount = getCommentsCount(report);
    return hydratedCount || Number(report.commentsCount || 0) || 0;
  };

  // Título y extracto en texto plano para la fila (el HTML completo se ve en "Ver informe completo").
  const getReportTextSummary = (html) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = String(html || '');
    const root = tpl.content;
    const heading = root.querySelector('h1, h2, h3, h4');
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
    const title = clean(heading?.textContent) || 'Informe bromatológico';
    heading?.remove();
    root.querySelectorAll('*').forEach((el) => el.append(' '));
    const text = clean(root.textContent).replace(/\s+([.,;:])/g, '$1');
    return { title, excerpt: text.length > 180 ? `${text.slice(0, 180)}…` : text };
  };

  const matchesReportSearch = (report) => {
    const user = state.users[report.userId] || {};
    const haystack = [
      user.fullName, report.userName, user.position, report.userPosition,
      getReportCardDateLabel(report), report.html ? getReportTextSummary(report.html).title : ''
    ].join(' ').toLowerCase();
    return haystack.includes(state.search);
  };

  const renderReportsBoard = async () => {
    const renderSeq = ++boardRenderSeq;
    const baseSource = state.filteredReports.length || state.activeRange ? state.filteredReports : state.reports;
    const source = state.search ? baseSource.filter(matchesReportSearch) : baseSource;
    if (!source.length) {
      setBoardState('empty');
      informesCardsGrid.innerHTML = '';
      informesPagination.innerHTML = '';
      return;
    }

    const totalPages = Math.max(1, Math.ceil(source.length / REPORTS_PER_PAGE));
    state.currentPage = Math.min(state.currentPage, totalPages);
    const startAt = (state.currentPage - 1) * REPORTS_PER_PAGE;
    const pageItems = await hydrateReportsForCards(source.slice(startAt, startAt + REPORTS_PER_PAGE));
    if (renderSeq !== boardRenderSeq) return;

    informesCardsGrid.innerHTML = pageItems.map((report) => {
      const user = state.users[report.userId] || {};
      const attachments = getReportCardAttachments(report);
      const imageCount = attachments.filter((item) => item.type === 'image').length;
      const docCount = Math.max(0, attachments.length - imageCount);
      const commentsCount = getReportCardCommentsCount(report);
      const importance = getImportanceMeta(report.importance);
      const displayName = user.fullName || report.userName || 'Usuario';
      const displayUser = user.fullName ? user : { fullName: displayName, photoUrl: '' };
      const { title, excerpt } = getReportTextSummary(report.html);

      return `
        <article class="informe-card informe-row" data-report-id="${report.id}" data-year="${report.year}" data-month="${report.month}" data-day="${report.day}">
          <div class="informe-row-avatar">${renderUserAvatar(displayUser)}</div>
          <div class="informe-row-main">
            <div class="informe-row-head">
              <h3 class="informe-row-title">${escapeHtml(title)}</h3>
              <span class="importance-chip importance-${importance.tone}">${normalizeImportance(report.importance, 50)}% · ${importanceLabelHtml(importance)}</span>
            </div>
            <p class="informe-row-sub">${escapeHtml(displayName)} · ${escapeHtml(user.position || report.userPosition || 'Sin puesto')}</p>
            ${excerpt ? `<p class="informe-row-excerpt">${escapeHtml(excerpt)}</p>` : ''}
            <div class="informe-row-meta">
              <span><i class="fa-regular fa-calendar"></i> ${getReportCardDateLabel(report)}</span>
              <span class="informe-card-comments ${commentsCount ? 'has-comments' : 'no-comments'}"><i class="fa-solid ${commentsCount ? 'fa-comment-dots' : 'fa-comment-slash'}"></i> ${commentsCount ? `${commentsCount} comentario(s)` : 'Sin comentarios'}</span>
              <span title="Imágenes adjuntas"><i class="fa-regular fa-image"></i> ${imageCount}</span>
              <span title="Documentos adjuntos"><i class="fa-regular fa-file-lines"></i> ${docCount}</span>
            </div>
          </div>
          <div class="informe-row-actions">
            <div class="informe-row-icons">
              <sl-button variant="default" size="small" class="lj-icon-btn informe-icon-btn" type="button" data-comment-report="${report.id}" title="Comentar" aria-label="Comentar"><i class="fa-regular fa-message"></i></sl-button>
              <sl-button variant="default" size="small" class="lj-icon-btn informe-icon-btn" type="button" data-print-report="${report.id}" title="Imprimir informe" aria-label="Imprimir informe"><i class="fa-solid fa-print"></i></sl-button>
              <sl-button variant="default" size="small" class="lj-icon-btn informe-icon-btn is-edit" type="button" data-edit-report="${report.id}" title="Editar" aria-label="Editar"><i class="fa-solid fa-pen"></i></sl-button>
              <sl-button variant="default" size="small" class="lj-icon-btn informe-icon-btn danger" type="button" data-delete-report="${report.id}" title="Borrar" aria-label="Borrar"><i class="fa-solid fa-trash"></i></sl-button>
            </div>
            <sl-button variant="primary" size="small" class="informe-view-btn" type="button" data-view-report="${report.id}">Ver informe completo</sl-button>
          </div>
        </article>
      `;
    }).join('');

    prepareThumbLoaders('.informe-card .js-user-photo');
    renderBoardPagination(totalPages);
    setBoardState('data');
  };

  const buildReportDayCount = async () => {
    const index = await window.dbLaJamoneraRest.read('/informes_index');
    const dayCount = {};
    if (index && typeof index === 'object') {
      Object.keys(index).forEach((year) => {
        Object.keys(index[year] || {}).forEach((month) => {
          Object.keys(index[year][month] || {}).forEach((day) => {
            const reports = index[year][month][day] || {};
            Object.keys(reports).forEach((id) => {
              const entry = reports[id];
              const createdAt = Number(entry?.createdAt || 0);
              if (!Number.isFinite(createdAt) || createdAt <= 0) return;
              const d = new Date(createdAt);
              const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
              dayCount[key] = (dayCount[key] || 0) + 1;
            });
          });
        });
      });
    }
    state.reportDayCount = dayCount;
  };

  const loadReportsBoard = async () => {
    if (!informesBoardLoading) return;
    setBoardState('loading');
    try {
      await buildReportDayCount();
      state.reports = await collectReports();
      if (!state.activeRange) {
        state.filteredReports = [];
      }
      await renderReportsBoard();
      if (reportsFilterPicker) {
        reportsFilterPicker.redraw();
      }
    } catch (error) {
      setBoardState('empty');
      informesBoardEmpty.textContent = 'No hay informes para cargar';
    }
  };

  const applyDateFilter = (startDate, endDate) => {
    if (!startDate || !endDate) {
      state.activeRange = null;
      state.filteredReports = [];
      state.currentPage = 1;
      clearFilterInformesBtn.classList.add('d-none');
      void renderReportsBoard();
      return;
    }

    state.activeRange = [startDate, endDate];
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    const startTs = start.getTime();
    const endTs = end.getTime();
    state.filteredReports = state.reports.filter((report) => {
      const createdAt = Number(report.createdAt || 0);
      if (!Number.isFinite(createdAt) || createdAt <= 0) return false;
      return createdAt >= startTs && createdAt <= endTs;
    });
    state.currentPage = 1;
    clearFilterInformesBtn.classList.remove('d-none');
    void renderReportsBoard();
  };

  const loadData = async () => {
    showState('loading');
    try {
      await window.laJamoneraReady;
      // Personas y preferencias de email en paralelo (antes una esperaba a la otra).
      const [users, emailPrefs] = await Promise.all([
        window.dbLaJamoneraRest.read('/informes/users'),
        window.dbLaJamoneraRest.read('/informes/email_preferences')
      ]);
      state.users = users && typeof users === 'object' ? users : {};
      state.emailPrefs = emailPrefs && typeof emailPrefs === 'object' ? emailPrefs : {};
      renderUsers();
      renderAttachments();
      showState('data');
      updateMainScrollHint();
      await loadReportsBoard();
    } catch (error) {
      await openIosSwal({ title: 'Error', html: '<p>No se pudieron cargar los datos de informes.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      showState('data');
    }
  };

  const ensureInitialDataLoaded = async () => {
    if (initialLoadPromise) {
      return initialLoadPromise;
    }

    initialLoadPromise = (async () => {
      await loadData();
      applyEmailPreferencesToUi(readEmailPreferences(ljSelectValue(informeUserSelect)));
      await restoreDraft();
      state.reportsLoaded = true;
      updateMainScrollHint();
    })();

    try {
      await initialLoadPromise;
    } finally {
      initialLoadPromise = null;
    }
  };

  const uploadToStorage = async (file, basePath) => {
    const ext = (file.name.split('.').pop() || 'bin').toLowerCase();
    const refPath = `${basePath}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const ref = window.storageLaJamonera.ref().child(refPath);
    await ref.put(file);
    return ref.getDownloadURL();
  };

  const promptUserKey = async () => {
    const keyCheck = await openIosSwal({
      title: 'Verificar clave',
      input: 'password',
      inputClass: 'informes-key-input',
      inputLabel: 'Ingresá la clave de 4 dígitos',
      inputAttributes: { maxlength: 4, inputmode: 'numeric', autocomplete: 'new-password' },
      confirmButtonText: 'Validar',
      showCancelButton: true,
      cancelButtonText: 'Cancelar',
      customClass: {
        popup: 'informes-key-alert'
      },
      didOpen: () => {
        const input = document.querySelector('.swal2-input.informes-key-input');
        if (input) {
          input.setAttribute('autocomplete', 'new-password');
          input.setAttribute('autocorrect', 'off');
          input.setAttribute('autocapitalize', 'off');
          input.setAttribute('spellcheck', 'false');
        }
      },
      preConfirm: (val) => {
        if (!/^\d{4}$/.test(String(val || ''))) {
          Swal.showValidationMessage('La clave debe tener 4 dígitos numéricos.');
          return false;
        }
        return String(val);
      }
    });
    return keyCheck;
  };

  const openUserForm = async (initial = null) => {
    let pendingUpload = null;
    const result = await openIosSwal({
      title: initial ? 'Editar usuario' : 'Cargar usuario',
      showCancelButton: true,
      confirmButtonText: initial ? 'Guardar cambios' : 'Crear usuario',
      cancelButtonText: 'Cancelar',
      customClass: { popup: 'informes-user-form-alert ingredientes-alert' },
      html: `
        <div class="ingrediente-form-grid">
          <section class="step-block">
            <h6 class="step-title">1) Datos personales</h6>
            <div class="step-content">
              <sl-input id="userFullName" label="Nombre y apellido *" autocomplete="off" placeholder="Ej: Juan Pérez" value="${initial ? escapeHtml(initial.fullName) : ''}"></sl-input>
              <sl-input id="userPosition" label="Puesto en la empresa *" autocomplete="off" placeholder="Ej: Bromatólogo" value="${initial ? escapeHtml(initial.position) : ''}"></sl-input>
              <sl-input id="userEmail" label="Email *" autocomplete="off" type="email" placeholder="Ej: usuario@empresa.com" value="${initial ? escapeHtml(initial.email || '') : ''}"></sl-input>
              <sl-input id="userPin" label="Clave de 4 dígitos *" type="password" password-toggle maxlength="4" inputmode="numeric" autocomplete="new-password" placeholder="${escapeHtml(window.ljPinPlaceholder(initial))}" value="${escapeHtml(window.ljPinFieldValue(initial))}"></sl-input>
            </div>
          </section>
          <section class="step-block">
            <h6 class="step-title">2) Fotografía (opcional)</h6>
            <div class="step-content">
              <div id="userPhotoPreview" class="image-preview-circle">${initial?.photoUrl ? `<img src="${escapeHtml(initial.photoUrl)}" alt="Foto">` : '<span class="image-placeholder-circle-2 user-initials-preview"><sl-icon name="person-fill"></sl-icon></span>'}</div>
              <input id="userPhotoInput" type="file" class="image-file-input" accept="image/*" hidden>
              <sl-button id="userPhotoPickBtn" type="button" variant="default" class="users-photo-pick"><i slot="prefix" class="fa-solid fa-camera"></i>Elegir foto</sl-button>
            </div>
          </section>
        </div>
      `,
      didOpen: () => {
        const fullNameInput = document.getElementById('userFullName');
        const photoInput = document.getElementById('userPhotoInput');
        const preview = document.getElementById('userPhotoPreview');
        document.getElementById('userPhotoPickBtn')?.addEventListener('click', () => photoInput.click());

        const updateInitials = () => {
          if (pendingUpload || (initial && initial.photoUrl)) {
            return;
          }
          const initials = initialsFromName(fullNameInput.value);
          preview.innerHTML = initials
            ? `<span class="image-placeholder-circle-2 user-initials-preview">${escapeHtml(initials)}</span>`
            : '<span class="image-placeholder-circle-2 user-initials-preview"><sl-icon name="person-fill"></sl-icon></span>';
        };

        fullNameInput.addEventListener('input', updateInitials);
        updateInitials();

        photoInput.addEventListener('change', async () => {
          const file = photoInput.files && photoInput.files[0];
          if (!file) return;
          if (!USER_PHOTO_TYPES.includes(file.type) || file.size > MAX_UPLOAD_SIZE_BYTES) {
            photoInput.value = '';
            return;
          }
          pendingUpload = file;
          preview.innerHTML = `<span class="image-preview-overlay"><sl-spinner class="meta-spinner-login" aria-label="Subiendo"></sl-spinner></span>`;
          const tmp = URL.createObjectURL(file);
          setTimeout(() => {
            preview.innerHTML = `<img src="${tmp}" alt="Vista previa">`;
          }, 600);
        });
      },
      preConfirm: async () => {
        const fullName = normalizeValue(document.getElementById('userFullName').value);
        const position = normalizeValue(document.getElementById('userPosition').value);
        const email = normalizeLower(document.getElementById('userEmail').value);
        const pin = window.ljPinResolve(document.getElementById('userPin').value, initial);

        if (!fullName || !position || !email) {
          Swal.showValidationMessage('Completá nombre, puesto e email.');
          return false;
        }
        if (!/^\S+@\S+\.\S+$/.test(email)) {
          Swal.showValidationMessage('Ingresá un email válido.');
          return false;
        }
        if (!pin) {
          Swal.showValidationMessage('La clave debe tener 4 dígitos.');
          return false;
        }

        let photoUrl = initial?.photoUrl || '';
        if (pendingUpload) {
          try {
            await window.laJamoneraReady;
            photoUrl = await uploadToStorage(pendingUpload, 'informes/users');
          } catch (error) {
            Swal.showValidationMessage('No se pudo subir la foto.');
            return false;
          }
        }

        return { fullName, position, email, pin, photoUrl };
      }
    });

    if (!result.isConfirmed) {
      return null;
    }

    const id = initial?.id || makeId('usr');
    const payload = {
      id,
      ...result.value,
      createdAt: initial?.createdAt || Date.now(),
      updatedAt: Date.now()
    };

    // Sólo el registro tocado: escribir el mapa entero borraba en el servidor a las personas que esta pantalla
    // no tenía cargadas (las creadas desde otra sesión, o todas si la lista no había llegado a cargar).
    await window.dbLaJamoneraRest.write(`/informes/users/${id}`, payload);
    state.users[id] = payload;
    renderUsers();
    return id;
  };

  const saveInforme = async () => {
    const selectedUserId = normalizeValue(ljSelectValue(informeUserSelect));
    const editorHtml = normalizeValue(informeEditor.innerHTML);

    if (!selectedUserId || !state.users[selectedUserId]) {
      await openIosSwal({ title: 'Falta usuario', html: '<p>Seleccioná un usuario válido para guardar.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }
    if (!editorHtml) {
      await openIosSwal({ title: 'Falta contenido', html: '<p>Escribí el contenido del informe.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }

    const keyCheck = await promptUserKey();
    if (!keyCheck.isConfirmed || !(await window.ljVerifyPin({ ...state.users[selectedUserId], id: state.users[selectedUserId]?.id || selectedUserId }, keyCheck.value))) {
      if (keyCheck.isConfirmed) {
        await openIosSwal({ title: 'Clave incorrecta', html: '<p>No coincide la clave del usuario.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      }
      return;
    }

    const date = getCurrentDate();
    const { year, month, day } = getDateParts(date);
    // Si un intento anterior falló a mitad de camino (el informe se escribió pero no el índice), el reintento reusa
    // el mismo id: antes generaba otro y el informe quedaba duplicado.
    if (!state.pendingReportId) state.pendingReportId = makeId('inf');
    const reportId = state.pendingReportId;

    Swal.fire({
      title: 'Guardando informe...',
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Guardando"></sl-spinner></div>',
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      customClass: { popup: 'ios-alert informes-alert informes-saving-alert', title: 'ios-alert-title', htmlContainer: 'ios-alert-text' }
    });

    try {
      await window.laJamoneraReady;
      const attachmentsSaved = [];

      for (const item of state.attachments) {
        const folder = item.type === 'image' ? 'images' : 'docs';
        const storagePath = `informes/${year}/${month}/${day}/${reportId}/${folder}`;
        const url = await uploadToStorage(item.file, storagePath);
        attachmentsSaved.push({
          name: item.file.name,
          type: item.type,
          mime: item.file.type,
          size: item.file.size,
          url
        });
      }

      const basePath = `/informes/${year}/${month}/${day}/${reportId}`;
      const reportPayload = {
        id: reportId,
        createdAt: Date.now(),
        reportDate: `${year}-${month}-${day}`,
        userId: selectedUserId,
        userName: state.users[selectedUserId].fullName,
        userPosition: state.users[selectedUserId].position,
        userEmail: state.users[selectedUserId].email || '',
        html: editorHtml,
        importance: getImportanceValue(),
        attachments: attachmentsSaved,
        comments: {}
      };

      await window.dbLaJamoneraRest.write(basePath, reportPayload);
      await window.dbLaJamoneraRest.write(`/informes_index/${year}/${month}/${day}/${reportId}`, {
        id: reportId,
        reportDate: `${year}-${month}-${day}`,
        userId: selectedUserId,
        userName: state.users[selectedUserId].fullName,
        importance: getImportanceValue(),
        createdAt: Date.now(),
        attachmentsCount: attachmentsSaved.length,
        commentsCount: 0
      });
      state.pendingReportId = '';

      const notifyTargets = getSelectedNotificationUsers();
      if (notifyTargets.length) {
        const uniqueByEmail = new Map();
        notifyTargets.forEach((user) => {
          const key = normalizeValue(user.email).toLowerCase();
          if (!key) return;
          if (!uniqueByEmail.has(key)) uniqueByEmail.set(key, user);
        });

        const emailHtml = buildReportEmailHtml(reportPayload, attachmentsSaved);
        await sendEmailBatch(Array.from(uniqueByEmail.values()), (target) => ({
          name: 'La Jamonera',
          subject: `Nuevo informe bromatológico · ${reportPayload.userName}`,
          html: emailHtml,
          nombre: target.fullName,
          email: target.email
        }));
      }

      state.attachments.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
      state.attachments = [];
      renderAttachments();
      informeEditor.innerHTML = '';
      resetEditorControls();
      clearTypingStates();
      importanceRange.value = '50';
      updateToolbarState();
      updatePreview();
      updateImportanceLabel();
      clearDraft();
      await loadReportsBoard();
      const printChoice = await openIosSwal({
        title: 'Informe guardado',
        html: '<p>El informe fue almacenado correctamente.</p><p>¿Querés imprimirlo ahora?</p>',
        icon: 'success',
        showCancelButton: true,
        confirmButtonText: 'Sí, imprimir',
        cancelButtonText: 'No, cerrar'
      });
      if (printChoice.isConfirmed) {
        await printReport(reportPayload);
      }
    } catch (error) {
      await openIosSwal({ title: 'Error al guardar', html: '<p>No se pudo guardar el informe. Reintentá.</p>', icon: 'error', confirmButtonText: 'Entendido' });
    } finally {
      Swal.close();
    }
  };



  // IA: Google Gemini vía Cloud Function (window.LJAI). Devuelve el JSON chat/completions.
  const callIa = (payload) => window.LJAI.chat(payload);

  const formatInformeWithIA = async () => {
    const editorHtml = normalizeValue(informeEditor?.innerHTML);
    if (!editorHtml || editorHtml === '<br>') {
      await openIosSwal({ title: 'Sin contenido', html: '<p>Escribí algo en el editor antes de usar la IA.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }
    const btn = document.getElementById('informeFormatIABtn');
    const originalHtml = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<sl-spinner class="meta-spinner-login" aria-label="Procesando"></sl-spinner> Procesando...';
    }
    try {
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = editorHtml;
      const plainText = (tempDiv.textContent || tempDiv.innerText || '').trim();
      const payload = {
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content: `Sos un asistente especializado en informes bromatológicos. Formateá el texto en HTML estructurado profesional.

REGLAS:
1. <h3 style="color:#1f2a44;margin:14px 0 6px;font-size:1.05rem;font-weight:700;border-bottom:2px solid #e2e8f4;padding-bottom:4px;"> para títulos
2. <h4 style="color:#2d4f8a;margin:10px 0 4px;font-size:0.92rem;font-weight:600;"> para subtítulos
3. <p style="margin:0 0 8px;line-height:1.6;"> para párrafos
4. <ul style="margin:4px 0 10px;padding-left:20px;"><li style="margin-bottom:4px;"> para listas
5. <mark style="background:#fff3cd;padding:2px 4px;border-radius:3px;font-weight:600;"> para valores fuera de norma, alertas, no conformidades
6. <mark style="background:#d4edda;padding:2px 4px;border-radius:3px;"> para valores conformes explícitos
7. Mantené TODA la información original
8. Respondé SOLO con HTML, sin markdown`
          },
          { role: 'user', content: `Formateá este informe bromatológico:\n\n${plainText}` }
        ]
      };
      const data = await callIa(payload);
      let content = data?.choices?.[0]?.message?.content || '';
      content = content.replace(/^```html?\s*/i, '').replace(/\s*```$/i, '').trim();
      if (!content) throw new Error('La IA no devolvió contenido.');
      informeEditor.innerHTML = content;
      updatePreview();
      persistDraft();
      window.laJamoneraNotify?.show({ type: 'success', title: 'Texto formateado', message: 'El informe fue estructurado correctamente.' });
    } catch (err) {
      await openIosSwal({ title: 'Error con IA', html: `<p>No se pudo conectar con la IA.</p><small style="color:#888;">${escapeHtml(err?.message || '')}</small>`, icon: 'error', confirmButtonText: 'Entendido' });
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = originalHtml; }
    }
  };

  const findReportById = (reportId) => {
    const source = state.reports || [];
    return source.find((item) => item.id === reportId) || null;
  };

  const ensureReportDetail = async (report) => {
    const id = normalizeValue(report?.id);
    const year = normalizeValue(report?.year);
    const month = normalizeValue(report?.month);
    const day = normalizeValue(report?.day);
    if (!id || !year || !month || !day) return report || null;
    if (report && !report.__indexLite && (report.html || Array.isArray(report.comments) || Array.isArray(report.attachments))) {
      return report;
    }
    try {
      const detail = await window.dbLaJamoneraRest.read(`/informes/${year}/${month}/${day}/${id}`);
      if (!detail || typeof detail !== 'object') return report || null;
      const merged = { ...report, ...detail, id: detail.id || id, year, month, day, __indexLite: false };
      const idx = (state.reports || []).findIndex((item) => item.id === id);
      if (idx >= 0) state.reports[idx] = merged;
      const filteredIdx = (state.filteredReports || []).findIndex((item) => item.id === id);
      if (filteredIdx >= 0) state.filteredReports[filteredIdx] = merged;
      return merged;
    } catch (error) {
      return report || null;
    }
  };

  const ensureUsersAvailableForComment = async () => {
    const users = Object.values(state.users || {});
    if (users.length) return true;
    const answer = await openIosSwal({
      title: 'Sin usuarios',
      html: '<p>Necesitás crear un usuario antes de comentar.</p>',
      showCancelButton: true,
      confirmButtonText: 'Crear usuario',
      cancelButtonText: 'Cancelar'
    });
    if (!answer.isConfirmed) return false;
    const id = await openUserForm();
    return Boolean(id);
  };

  const verifyReportCreatorPin = async (report) => {
    const user = state.users[report.userId];
    if (!user) {
      await openIosSwal({ title: 'Usuario no encontrado', html: '<p>No existe el usuario creador del informe.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return false;
    }
    const keyCheck = await promptUserKey();
    if (!keyCheck.isConfirmed) return false;
    if (!(await window.ljVerifyPin(user, keyCheck.value))) {
      await openIosSwal({ title: 'Clave incorrecta', html: '<p>No coincide la clave del creador.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return false;
    }
    return true;
  };

  const renderCommentTree = (comments = [], level = 0) => sortComments(comments).map((comment) => {
    const author = escapeHtml(comment.userName || 'Usuario');
    const text = escapeHtml(comment.text || '').replaceAll('\n', '<br>');

    const date = getDateLabel(comment.createdAt);
    const editedAt = Number(comment.updatedAt || 0);
    const dateLabel = editedAt ? `${date} · editado ${getDateLabel(editedAt)}` : date;
    const replies = Array.isArray(comment.replies) ? comment.replies : [];
    const accent = commentAccentFromUserId(comment.userId || comment.userName || 'anon');
    return `
      <article class="report-comment-item ${level > 0 ? 'is-reply' : ''}" style="--comment-accent:${accent};" data-comment-id="${comment.id}" data-comment-level="${level}">
        <header class="report-comment-head">
          <strong>${author}</strong>
          <small>${dateLabel}</small>
        </header>
        <p class="report-comment-text">${text}</p>
        <div class="report-comment-actions">
          <sl-button variant="default" size="small" type="button" class="report-comment-reply-btn" data-reply-comment="${comment.id}">Responder</sl-button>
          <sl-button variant="default" size="small" type="button" class="report-comment-reply-btn" data-edit-comment="${comment.id}">Editar</sl-button>
          <sl-button variant="default" size="small" type="button" class="report-comment-reply-btn is-danger" data-delete-comment="${comment.id}">Eliminar</sl-button>
        </div>
        ${replies.length ? `<div class="report-comment-replies">${renderCommentTree(replies, level + 1)}</div>` : ''}
      </article>
    `;
  }).join('');


  const buildCommentsPanel = (report) => {
    const comments = getCommentList(report);
    if (!comments.length) {
      return '<div class="informes-empty report-comments-empty">Sin comentarios todavía.</div>';
    }
    return `<div class="report-comments-thread">${renderCommentTree(comments)}</div>`;
  };

  const openReportViewer = async (report) => {
    report = await ensureReportDetail(report) || report;
    const attachments = Array.isArray(report.attachments) ? report.attachments : [];
    const imageAttachments = attachments.filter((item) => item.type === 'image');
    const lastUpdatedAt = Number(report.updatedAt || 0);
    const users = Object.values(state.users).sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)));
    const commentUserOptions = [...users.map((user) => `<sl-option value="${ljOptionValue(user.id)}">${escapeHtml(user.fullName)}</sl-option>`), '<sl-option value="create">Crear nuevo usuario</sl-option>'].join('');

    const attachmentHtml = attachments.length
      ? attachments.map((item, index) => {
        if (item.type === 'image') {
          return `<button type="button" class="lj-tile attachment-card" data-open-report-image="${index}"><span class="attachment-loader"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img src="${escapeHtml(item.url)}" alt="${escapeHtml(item.name)}" class="attachment-image js-informe-viewer-image"></button>`;
        }
        return `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" class="attachment-card attachment-doc"><sl-icon name="file-earmark"></sl-icon><span>${escapeHtml(item.name)}</span></a>`;
      }).join('')
      : '<div class="informes-empty">Sin adjuntos</div>';

    let hasViewerChanges = false;

    await openIosSwal({
      ljModal: true,
      title: 'Informe completo',
      tags: (() => { const imp = getImportanceMeta(report.importance); return `<span class="importance-chip importance-${imp.tone}">${normalizeImportance(report.importance, 50)}% · ${importanceLabelHtml(imp)}</span><span class="informe-date-tag"><i class="fa-regular fa-calendar" aria-hidden="true"></i>${getDateLabel(report.createdAt)}</span>`; })(),
      width: 980,
      html: `
        <div class="report-viewer">
          ${(() => {
            const author = { ...(state.users[report.userId] || {}) };
            author.fullName = author.fullName || report.userName || 'Usuario';
            const position = author.position || report.userPosition || '';
            const email = author.email || report.userEmail || '';
            const sub = [position ? `<span>${escapeHtml(position)}</span>` : '', email ? `<a href="mailto:${escapeHtml(email)}" class="report-author-mail">${escapeHtml(email)}</a>` : ''].filter(Boolean).join('<span class="report-author-dot" aria-hidden="true">·</span>');
            return `<div class="report-author-row">
              ${renderUserAvatar(author)}
              <div class="report-author-text">
                <strong>${escapeHtml(author.fullName)}</strong>
                <small>${sub || '<span>Sin puesto</span>'}</small>
              </div>
              <div class="report-author-meta">
                <span><i class="fa-regular fa-calendar" aria-hidden="true"></i>Creado ${getDateLabel(report.createdAt)}</span>
                <span><i class="fa-solid fa-pen" aria-hidden="true"></i>${lastUpdatedAt ? `Actualizado ${getDateLabel(lastUpdatedAt)}` : 'Sin actualizaciones'}</span>
              </div>
              <sl-button variant="default" size="small" type="button" class="report-resend-btn" data-resend-report-email="1" title="Reenviar informe por email" aria-label="Reenviar informe por email"><i slot="prefix" class="fa-regular fa-paper-plane"></i><span class="report-resend-label">Reenviar email</span></sl-button>
            </div>`;
          })()}
          <div class="report-viewer-content-wrap"><div class="report-viewer-content">${report.html || ''}</div></div>
          <div class="attachments-grid">${attachmentHtml}</div>
          <section class="report-comments-wrap">
            <div class="report-comments-head">
              <h6><i class="fa-regular fa-comments"></i> <span class="report-comments-title-text">Comentarios</span></h6>
            </div>

            <div class="report-inline-comment-form">
              <div class="report-inline-comment-reply d-none" id="inlineReplyLabel"></div>
              <sl-select id="inlineCommentUser" placeholder="Seleccioná un usuario" hoist>${commentUserOptions}</sl-select>
              <sl-textarea id="inlineCommentText" resize="auto" placeholder="Escribí un comentario"></sl-textarea>
              <sl-input id="inlineCommentPin" type="password" password-toggle inputmode="numeric" maxlength="4" placeholder="Clave de 4 dígitos" autocomplete="new-password" autocorrect="off" autocapitalize="off" spellcheck="false"></sl-input>
              <div class="d-flex justify-content-end gap-2">
                <sl-button variant="default" type="button" class="d-none" id="inlineCancelReplyBtn">Cancelar respuesta</sl-button>
                <sl-button variant="primary" type="button" id="inlineSendCommentBtn">
                  <sl-spinner id="inlineSendCommentSpinner" slot="prefix" class="meta-spinner-login d-none" aria-label="Enviando"></sl-spinner>
                  <i slot="prefix" class="fa-solid fa-paper-plane" id="inlineSendCommentIcon"></i>
                  Enviar comentario
                </sl-button>
              </div>
            </div>

            <div id="reportCommentsBody">${buildCommentsPanel(report)}</div>
          </section>
        </div>
      `,
      confirmButtonText: 'Cerrar',
      didOpen: (popup) => {
        prepareThumbLoaders('.report-author-row .js-user-photo');
        popup.querySelectorAll('.js-informe-viewer-image').forEach((img) => {
          const stop = () => {
            img.classList.add('is-loaded');
            img.closest('.attachment-card')?.querySelector('.attachment-loader')?.classList.add('d-none');
          };
          img.addEventListener('load', stop, { once: true });
          img.addEventListener('error', stop, { once: true });
          if (img.complete) stop();
        });
        const commentsBody = popup.querySelector('#reportCommentsBody');
        const userSelect = popup.querySelector('#inlineCommentUser');
        const textArea = popup.querySelector('#inlineCommentText');
        const pinInput = popup.querySelector('#inlineCommentPin');
        const sendBtn = popup.querySelector('#inlineSendCommentBtn');
        const spinner = popup.querySelector('#inlineSendCommentSpinner');
        const icon = popup.querySelector('#inlineSendCommentIcon');
        const replyLabel = popup.querySelector('#inlineReplyLabel');
        const cancelReplyBtn = popup.querySelector('#inlineCancelReplyBtn');

        let activeReplyCommentId = '';

        const refreshComments = () => {
          const latest = findReportById(report.id) || report;
          commentsBody.innerHTML = buildCommentsPanel(latest);
        };

        popup.querySelectorAll('[data-open-report-image]').forEach((node) => {
          node.addEventListener('click', (event) => {
            const idx = Number(event.currentTarget.dataset.openReportImage);
            const selected = attachments[idx];
            const imageIndex = imageAttachments.findIndex((item) => item.url === selected?.url);
            if (imageIndex < 0) return;
            state.viewerImages = imageAttachments.map((item) => ({ previewUrl: item.url }));
            state.reopenViewerReportId = report.id;
            Swal.close();
            setTimeout(() => openImageViewer(imageIndex), 80);
          });
        });

        userSelect?.addEventListener('change', async (event) => {
          const select = event.currentTarget;
          if (ljSelectValue(select) !== 'create') return;
          const id = await openUserForm();
          if (!id) {
            ljSetSelectValue(select, '');
            return;
          }
          const extra = document.createElement('sl-option');
          extra.value = ljOptionValue(id);
          extra.textContent = state.users[id] ? state.users[id].fullName : 'Usuario';
          select.insertBefore(extra, select.querySelector('sl-option[value="create"]'));
          ljSetSelectValue(select, id);
          renderUsers();
        });

        cancelReplyBtn?.addEventListener('click', () => {
          activeReplyCommentId = '';
          replyLabel?.classList.add('d-none');
          replyLabel.textContent = '';
          cancelReplyBtn.classList.add('d-none');
        });

        sendBtn?.addEventListener('click', async () => {
          const userId = normalizeValue(ljSelectValue(userSelect));
          const text = normalizeValue(textArea?.value);
          const pin = normalizeValue(pinInput?.value);

          sendBtn.setAttribute('disabled', 'disabled');
          spinner?.classList.remove('d-none');
          icon?.classList.add('d-none');

          // Si el guardado falla (se cortó la conexión), el botón vuelve a quedar disponible y el texto no se pierde.
          // Antes quedaba deshabilitado con el spinner hasta cerrar y volver a abrir el informe.
          let updatedReport = null;
          try {
            updatedReport = await addCommentToReport(report, activeReplyCommentId || null, {
              inlineData: { userId, text, pin },
              sourceReport: findReportById(report.id) || report,
              reloadBoard: false
            });
          } catch (error) {
            console.error('[Informes] No se pudo guardar el comentario.', error);
            window.laJamoneraNotify?.show({ type: 'error', title: 'No se pudo guardar el comentario', message: 'Revisá la conexión y volvé a intentar.' });
          } finally {
            spinner?.classList.add('d-none');
            icon?.classList.remove('d-none');
            sendBtn.removeAttribute('disabled');
          }

          if (!updatedReport) {
            return;
          }

          hasViewerChanges = true;
          textArea.value = '';
          pinInput.value = '';
          activeReplyCommentId = '';
          replyLabel?.classList.add('d-none');
          replyLabel.textContent = '';
          cancelReplyBtn.classList.add('d-none');
          refreshComments();
        });

        const resendBtn = popup.querySelector('[data-resend-report-email]');
        resendBtn?.addEventListener('click', async () => {
          await openResendReportEmailPrompt(findReportById(report.id) || report);
          const latest = findReportById(report.id) || report;
          setTimeout(() => {
            openReportViewer(latest);
          }, 80);
        });

        const reopenCurrentViewer = () => {
          Swal.close();
          setTimeout(async () => {
            const latest = findReportById(report.id) || report;
            await openReportViewer(latest);
          }, 80);
        };

        commentsBody?.addEventListener('click', async (event) => {
          const replyBtn = event.target.closest('[data-reply-comment]');
          if (replyBtn) {
            activeReplyCommentId = String(replyBtn.dataset.replyComment || '');
            const commentNode = replyBtn.closest('.report-comment-item');
            const author = commentNode?.querySelector('.report-comment-head strong')?.textContent || 'usuario';
            replyLabel.textContent = `Respondiendo a ${author}`;
            replyLabel.classList.remove('d-none');
            cancelReplyBtn.classList.remove('d-none');
            textArea?.focus();
            return;
          }

          const editBtn = event.target.closest('[data-edit-comment]');
          if (editBtn) {
            const commentId = String(editBtn.dataset.editComment || '');
            const edited = await editCommentInReport(findReportById(report.id) || report, commentId);
            if (edited) {
              hasViewerChanges = true;
              reopenCurrentViewer();
              return;
            }
            refreshComments();
            return;
          }

          const delBtn = event.target.closest('[data-delete-comment]');
          if (delBtn) {
            const commentId = String(delBtn.dataset.deleteComment || '');
            const removed = await deleteCommentFromReport(findReportById(report.id) || report, commentId);
            if (removed) {
              hasViewerChanges = true;
              reopenCurrentViewer();
              return;
            }
            refreshComments();
          }
        });
      },
      willClose: async () => {
        if (hasViewerChanges) {
          await loadReportsBoard();
        }
      }
    });
  };


  const editReport = async (report) => {
    report = await ensureReportDetail(report) || report;
    const allowed = await verifyReportCreatorPin(report);
    if (!allowed) return;

    const currentAttachments = Array.isArray(report.attachments) ? [...report.attachments] : [];
    const localUploads = [];

    const answer = await openIosSwal({
      title: 'Editar informe',
      html: `
        <div class="text-start report-edit-wrap">
          <label class="lj-label mb-2">Contenido del informe</label>
          <div class="editor-toolbar report-edit-toolbar" role="toolbar" aria-label="Herramientas de edición">
            <sl-button variant="text" type="button" class="lj-icon-btn editor-btn" data-edit-cmd="bold" title="Negrita" aria-label="Negrita"><i class="fa-solid fa-bold"></i></sl-button>
            <sl-button variant="text" type="button" class="lj-icon-btn editor-btn" data-edit-cmd="italic" title="Cursiva" aria-label="Cursiva"><i class="fa-solid fa-italic"></i></sl-button>
            <sl-button variant="text" type="button" class="lj-icon-btn editor-btn" data-edit-cmd="underline" title="Subrayado" aria-label="Subrayado"><i class="fa-solid fa-underline"></i></sl-button>
            <sl-button variant="text" type="button" class="lj-icon-btn editor-btn" data-edit-cmd="insertUnorderedList" title="Lista con viñetas" aria-label="Lista con viñetas"><i class="fa-solid fa-list-ul"></i></sl-button>
            <sl-button variant="text" type="button" class="lj-icon-btn editor-btn" data-edit-cmd="justifyLeft" title="Alinear a izquierda" aria-label="Alinear a izquierda"><i class="fa-solid fa-align-left"></i></sl-button>
            <sl-button variant="text" type="button" class="lj-icon-btn editor-btn" data-edit-cmd="justifyCenter" title="Alinear al centro" aria-label="Alinear al centro"><i class="fa-solid fa-align-center"></i></sl-button>
          </div>
          <div class="ai-format-btn-wrap">
            <sl-button variant="default" type="button" id="editFormatIABtn" class="ai-format-btn">
              <img slot="prefix" src="./IMG/gemini.webp" alt="IA" class="ia-icon-btn">
              Arreglar con IA
            </sl-button>
            <span class="ai-hint">Estructura el texto con títulos, subtítulos y resalta hallazgos importantes</span>
          </div>
          <div class="report-editor-scroll"><div id="editReportHtml" class="informe-editor" contenteditable="true">${report.html || ''}</div></div>
          <div class="importance-wrap mt-3">
            <label class="lj-label" for="editImportanceRange">Importancia sanitaria</label>
            <input id="editImportanceRange" type="range" min="0" max="100" value="${normalizeImportance(report.importance, 50)}" class="importance-range">
            <div id="editImportanceLabel" class="importance-label"></div>
          </div>
          <label class="lj-label mt-3 mb-2">Adjuntos actuales</label>
          <div id="editAttachmentsGrid" class="attachments-grid report-edit-attachments">
            ${currentAttachments.length ? currentAttachments.map((item, idx) => `
              <article class="attachment-card ${item.type !== 'image' ? 'attachment-doc' : ''}" data-edit-attachment="${idx}">
                ${item.type === 'image'
                  ? `<img src="${escapeHtml(item.url)}" alt="${escapeHtml(item.name)}" class="attachment-image is-loaded">`
                  : `<sl-icon name="file-earmark"></sl-icon><span>${escapeHtml(item.name)}</span>`}
                <sl-button variant="text" size="small" type="button" class="lj-icon-btn remove-attachment-btn is-danger" data-remove-edit-attachment="${idx}" title="Quitar adjunto" aria-label="Quitar adjunto"><i class="fa-solid fa-circle-xmark"></i></sl-button>
              </article>
            `).join('') : '<div class="informes-empty">Sin adjuntos</div>'}
          </div>
          <div class="mt-2 d-flex justify-content-end">
            <sl-button variant="default" type="button" id="editAddAttachmentsBtn" class="report-edit-add-btn"><i slot="prefix" class="fa-solid fa-paperclip"></i>Agregar adjuntos</sl-button>
            <input id="editAttachmentsInput" type="file" class="d-none" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt">
          </div>
        </div>
      `,
      width: 980,
      showCancelButton: true,
      confirmButtonText: 'Guardar cambios',
      cancelButtonText: 'Cancelar',
      didOpen: (popup) => {
        const grid = popup.querySelector('#editAttachmentsGrid');
        const input = popup.querySelector('#editAttachmentsInput');
        const addBtn = popup.querySelector('#editAddAttachmentsBtn');
        const editEditor = popup.querySelector('#editReportHtml');
        const editImportanceRange = popup.querySelector('#editImportanceRange');
        const editImportanceLabel = popup.querySelector('#editImportanceLabel');

        const updateEditImportanceLabel = () => {
          const meta = getImportanceMeta(editImportanceRange?.value);
          if (editImportanceLabel) {
            editImportanceLabel.innerHTML = `${normalizeImportance(editImportanceRange?.value, 50)}% · ${importanceLabelHtml(meta)}`;
          }
        };

        popup.querySelectorAll('[data-edit-cmd]').forEach((button) => {
          // Sin robar el foco: la selección del editor se conserva al aplicar el comando.
          button.addEventListener('mousedown', (event) => event.preventDefault());
          button.addEventListener('click', () => {
            editEditor?.focus();
            document.execCommand(button.dataset.editCmd, false, null);
          });
        });

        popup.querySelector('#editFormatIABtn')?.addEventListener('click', async () => {
          const currentHtml = normalizeValue(editEditor?.innerHTML);
          if (!currentHtml || currentHtml === '<br>') return;
          const btn = popup.querySelector('#editFormatIABtn');
          const originalHtml = btn ? btn.innerHTML : '';
          if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<sl-spinner class="meta-spinner-login" aria-label="Procesando"></sl-spinner> Procesando...';
          }
          try {
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = currentHtml;
            const plainText = (tempDiv.textContent || tempDiv.innerText || '').trim();
            const payload = {
              temperature: 0.2,
              messages: [
                {
                  role: 'system',
                  content: `Sos un asistente especializado en informes bromatológicos. Formateá el texto en HTML estructurado profesional.

REGLAS:
1. <h3 style="color:#1f2a44;margin:14px 0 6px;font-size:1.05rem;font-weight:700;border-bottom:2px solid #e2e8f4;padding-bottom:4px;"> para títulos
2. <h4 style="color:#2d4f8a;margin:10px 0 4px;font-size:0.92rem;font-weight:600;"> para subtítulos
3. <p style="margin:0 0 8px;line-height:1.6;"> para párrafos
4. <ul style="margin:4px 0 10px;padding-left:20px;"><li style="margin-bottom:4px;"> para listas
5. <mark style="background:#fff3cd;padding:2px 4px;border-radius:3px;font-weight:600;"> para valores fuera de norma, alertas, no conformidades
6. <mark style="background:#d4edda;padding:2px 4px;border-radius:3px;"> para valores conformes explícitos
7. Mantené TODA la información original
8. Respondé SOLO con HTML, sin markdown`
                },
                { role: 'user', content: `Formateá este informe:\n\n${plainText}` }
              ]
            };
            const data = await callIa(payload);
            let content = data?.choices?.[0]?.message?.content || '';
            content = content.replace(/^```html?\s*/i, '').replace(/\s*```$/i, '').trim();
            if (content && editEditor) editEditor.innerHTML = content;
            window.laJamoneraNotify?.show({ type: 'success', title: 'Texto formateado', message: 'El informe fue estructurado correctamente.' });
          } catch (err) {
            window.laJamoneraNotify?.show({ type: 'error', title: 'Error con IA', message: err?.message || 'No se pudo conectar.' });
          } finally {
            if (btn) { btn.disabled = false; btn.innerHTML = originalHtml; }
          }
        });

        editImportanceRange?.addEventListener('input', updateEditImportanceLabel);
        updateEditImportanceLabel();

        const redraw = () => {
          if (!grid) return;
          grid.innerHTML = currentAttachments.length
            ? currentAttachments.map((item, idx) => `
              <article class="attachment-card ${item.type !== 'image' ? 'attachment-doc' : ''}" data-edit-attachment="${idx}">
                ${item.type === 'image'
                  ? `<img src="${escapeHtml(item.url)}" alt="${escapeHtml(item.name)}" class="attachment-image is-loaded">`
                  : `<sl-icon name="file-earmark"></sl-icon><span>${escapeHtml(item.name)}</span>`}
                <sl-button variant="text" size="small" type="button" class="lj-icon-btn remove-attachment-btn is-danger" data-remove-edit-attachment="${idx}" title="Quitar adjunto" aria-label="Quitar adjunto"><i class="fa-solid fa-circle-xmark"></i></sl-button>
              </article>
            `).join('')
            : '<div class="informes-empty">Sin adjuntos</div>';
        };

        addBtn?.addEventListener('click', () => input?.click());
        input?.addEventListener('change', (event) => {
          const files = Array.from(event.target.files || []);
          files.forEach((file) => {
            const message = validateFile(file);
            if (message) return;
            const type = getFileCategory(file);
            const previewUrl = type === 'image' ? URL.createObjectURL(file) : '';
            const tmpId = makeId('tmpAtt');
            localUploads.push({ tmpId, file });
            currentAttachments.push({
              id: tmpId,
              name: file.name,
              type,
              mime: file.type,
              size: file.size,
              url: previewUrl,
              isLocal: true
            });
          });
          event.target.value = '';
          redraw();
        });

        let pendingDeleteIndex = null;

        const renderDeleteConfirm = () => {
          grid?.querySelectorAll('.attachment-delete-confirm').forEach((node) => node.remove());
          if (pendingDeleteIndex === null) return;
          const card = grid?.querySelector(`[data-edit-attachment="${pendingDeleteIndex}"]`);
          if (!card) {
            pendingDeleteIndex = null;
            return;
          }
          const confirm = document.createElement('div');
          confirm.className = 'attachment-delete-confirm';
          confirm.innerHTML = '<sl-button variant="danger" size="small" type="button" class="attachment-delete-btn yes" data-attachment-confirm="yes">Eliminar</sl-button><sl-button variant="default" size="small" type="button" class="attachment-delete-btn no" data-attachment-confirm="no">Cancelar</sl-button>';
          card.appendChild(confirm);
        };

        grid?.addEventListener('click', (event) => {
          const removeBtn = event.target.closest('[data-remove-edit-attachment]');
          if (removeBtn) {
            pendingDeleteIndex = Number(removeBtn.dataset.removeEditAttachment);
            renderDeleteConfirm();
            return;
          }

          const confirmBtn = event.target.closest('[data-attachment-confirm]');
          if (!confirmBtn) return;
          const decision = confirmBtn.dataset.attachmentConfirm;
          const idx = pendingDeleteIndex;
          pendingDeleteIndex = null;

          if (decision !== 'yes') {
            renderDeleteConfirm();
            return;
          }

          const target = currentAttachments[idx];
          if (!target) {
            renderDeleteConfirm();
            return;
          }

          if (target?.isLocal && target.url) {
            URL.revokeObjectURL(target.url);
          }
          currentAttachments.splice(idx, 1);
          redraw();
        });
      },
      preConfirm: () => {
        const html = normalizeValue(document.getElementById('editReportHtml').innerHTML);
        if (!html) {
          Swal.showValidationMessage('El informe no puede quedar vacío.');
          return false;
        }
        const importance = normalizeImportance(document.getElementById('editImportanceRange')?.value, 50);
        return { html, importance };
      }
    });

    if (!answer.isConfirmed) {
      currentAttachments.forEach((item) => {
        if (item.isLocal && item.url) URL.revokeObjectURL(item.url);
      });
      return;
    }

    Swal.fire({
      title: 'Guardando cambios...',
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Guardando"></sl-spinner></div>',
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      customClass: { popup: 'ios-alert informes-alert informes-saving-alert', title: 'ios-alert-title', htmlContainer: 'ios-alert-text' }
    });

    try {
      const path = getReportPath(report);
      // Base recién leída: conserva comentarios que se hayan agregado mientras se editaba y nunca guarda encima la
      // versión liviana del índice.
      const fresh = await readFreshReport(report);
      const uploadedMap = new Map();
      for (const item of localUploads) {
        const folder = getFileCategory(item.file) === 'image' ? 'images' : 'docs';
        const storagePath = `informes/${report.year}/${report.month}/${report.day}/${report.id}/${folder}`;
        const url = await uploadToStorage(item.file, storagePath);
        uploadedMap.set(item.tmpId, url);
      }

      const finalAttachments = currentAttachments.map((item) => {
        if (!item.isLocal) return item;
        const source = localUploads.find((upload) => upload.tmpId === item.id);
        return {
          name: item.name,
          type: item.type,
          mime: item.mime || source?.file?.type || '',
          size: item.size || source?.file?.size || 0,
          url: uploadedMap.get(item.id) || item.url
        };
      });

      const updatedAt = Date.now();
      const updated = { ...fresh, html: answer.value.html, importance: normalizeImportance(answer.value.importance, 50), attachments: finalAttachments, updatedAt };
      await window.dbLaJamoneraRest.write(path, updated);
      await window.dbLaJamoneraRest.write(`/informes_index/${report.year}/${report.month}/${report.day}/${report.id}`, {
        id: report.id,
        reportDate: report.reportDate,
        userId: report.userId,
        userName: report.userName,
        importance: normalizeImportance(updated.importance, 50),
        createdAt: Number(report.createdAt || Date.now()),
        attachmentsCount: finalAttachments.length,
        commentsCount: getCommentsCount(updated),
        updatedAt
      });
      await loadReportsBoard();
    } catch (error) {
      await openIosSwal({ title: 'Error al guardar cambios', html: '<p>No se pudieron guardar los cambios del informe. Reintentá.</p>', icon: 'error', confirmButtonText: 'Entendido' });
    } finally {
      currentAttachments.forEach((item) => {
        if (item.isLocal && item.url) URL.revokeObjectURL(item.url);
      });
      Swal.close();
    }
  };

  const deleteReport = async (report) => {
    report = await ensureReportDetail(report) || report;
    const allowed = await verifyReportCreatorPin(report);
    if (!allowed) return;
    const confirmation = await openIosSwal({
      title: 'Borrar informe',
      html: '<p>Esta acción eliminará el informe de forma definitiva.</p>',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Borrar',
      cancelButtonText: 'Cancelar'
    });
    if (!confirmation.isConfirmed) return false;
    const path = getReportPath(report);
    try {
      await window.dbLaJamoneraRest.write(path, null);
      await window.dbLaJamoneraRest.write(`/informes_index/${report.year}/${report.month}/${report.day}/${report.id}`, null);
    } catch (error) {
      // Antes el error no se mostraba: el informe seguía en pantalla y no se sabía si se había borrado.
      console.error('[Informes] No se pudo eliminar el informe.', error);
      await openIosSwal({ title: 'No se pudo eliminar', html: `<p>${escapeHtml(error?.message || 'Revisá la conexión y volvé a intentar.')}</p>`, icon: 'error', confirmButtonText: 'Entendido' });
    }
    await loadReportsBoard();
  };

  const reopenReportViewerById = async (reportId) => {
    const report = findReportById(reportId);
    if (report) {
      await openReportViewer(report);
    }
  };

  const findCommentById = (comments, commentId) => {
    for (const comment of comments) {
      if (comment.id === commentId) return comment;
      const replies = Array.isArray(comment.replies) ? comment.replies : [];
      const found = findCommentById(replies, commentId);
      if (found) return found;
    }
    return null;
  };


  const removeCommentById = (comments, commentId) => {
    const source = Array.isArray(comments) ? comments : [];
    return source.reduce((acc, comment) => {
      if (comment.id === commentId) {
        return acc;
      }
      const replies = removeCommentById(comment.replies, commentId);
      acc.push({ ...comment, replies });
      return acc;
    }, []);
  };

  const verifyCommentAuthorPin = async (comment) => {
    const user = state.users[comment?.userId];
    if (!user) {
      await openIosSwal({ title: 'Usuario no encontrado', html: '<p>No existe el usuario autor del comentario.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return false;
    }
    const keyCheck = await promptUserKey();
    if (!keyCheck.isConfirmed) return false;
    if (!(await window.ljVerifyPin(user, keyCheck.value))) {
      await openIosSwal({ title: 'Clave incorrecta', html: '<p>La clave no coincide con el autor del comentario.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return false;
    }
    return true;
  };

  // Lee el informe completo recién salido de la base (sin caché) justo antes de guardarle comentarios o cambios.
  // Antes se guardaba el registro ENTERO armado con lo que había en pantalla: un comentario que otra persona había
  // dejado mientras tanto se borraba, y si el detalle no había llegado a cargar se pisaba el informe con la versión
  // liviana del índice (sin contenido ni comentarios).
  const readFreshReport = async (report) => {
    const path = getReportPath(report);
    window.dbLaJamoneraRest.clearCache?.(path);
    const latest = await window.dbLaJamoneraRest.read(path);
    if (!latest || typeof latest !== 'object' || !normalizeValue(latest.html)) {
      throw new Error('No se pudo leer el informe completo. Revisá la conexión y volvé a intentar.');
    }
    const { __indexLite, ...clean } = { ...report, ...latest };
    return { ...clean, id: latest.id || report.id, year: report.year, month: report.month, day: report.day };
  };

  const persistReportFromViewer = async (report, partial = {}, options = {}) => {
    const path = getReportPath(report);
    const updatedAt = Date.now();
    const updated = { ...report, ...partial, updatedAt };
    await window.dbLaJamoneraRest.write(path, updated);
    await window.dbLaJamoneraRest.write(`/informes_index/${report.year}/${report.month}/${report.day}/${report.id}`, {
      id: report.id,
      reportDate: report.reportDate,
      userId: report.userId,
      userName: report.userName,
      importance: normalizeImportance(updated.importance, 50),
      createdAt: Number(report.createdAt || Date.now()),
      attachmentsCount: Array.isArray(updated.attachments) ? updated.attachments.length : 0,
      commentsCount: getCommentsCount(updated),
      updatedAt
    });

    state.reports = (state.reports || []).map((item) => (item.id === updated.id ? { ...item, ...updated } : item));

    if (options.reloadBoard !== false) {
      await loadReportsBoard();
    }

    return updated;
  };

  const editCommentInReport = async (report, commentId) => {
    const comments = sortComments(getCommentList(report));
    const target = findCommentById(comments, commentId);
    if (!target) {
      await openIosSwal({ title: 'Comentario no encontrado', html: '<p>No se encontró el comentario seleccionado.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return false;
    }

    const allowed = await verifyCommentAuthorPin(target);
    if (!allowed) return false;

    const response = await openIosSwal({
      title: 'Editar comentario',
      html: `<div class="text-start report-comment-form"><sl-textarea id="editCommentText" label="Comentario" resize="auto" placeholder="Escribí tu comentario" value="${escapeHtml(target.text || '')}"></sl-textarea></div>`,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      preConfirm: () => {
        const text = normalizeValue(document.getElementById('editCommentText')?.value);
        if (!text) {
          Swal.showValidationMessage('El comentario no puede estar vacío.');
          return false;
        }
        return { text };
      }
    });

    if (!response.isConfirmed) return false;

    try {
      // Se edita sobre la versión recién leída: así no se pierden comentarios nuevos de otras personas.
      const fresh = await readFreshReport(report);
      const freshComments = sortComments(getCommentList(fresh));
      const freshTarget = findCommentById(freshComments, commentId);
      if (!freshTarget) {
        await openIosSwal({ title: 'Comentario no encontrado', html: '<p>El comentario ya no existe (puede que lo hayan borrado).</p>', icon: 'error', confirmButtonText: 'Entendido' });
        return false;
      }
      freshTarget.text = response.value.text;
      freshTarget.updatedAt = Date.now();
      const commentsObject = freshComments.reduce((acc, item) => {
        acc[item.id] = item;
        return acc;
      }, {});
      await persistReportFromViewer(fresh, { comments: commentsObject }, { reloadBoard: false });
    } catch (error) {
      console.error('[Informes] No se pudo editar el comentario.', error);
      await openIosSwal({ title: 'No se pudo guardar', html: `<p>${escapeHtml(error?.message || 'Revisá la conexión y volvé a intentar.')}</p>`, icon: 'error', confirmButtonText: 'Entendido' });
      return false;
    }
    return true;
  };

  const deleteCommentFromReport = async (report, commentId) => {
    const comments = sortComments(getCommentList(report));
    const target = findCommentById(comments, commentId);
    if (!target) {
      await openIosSwal({ title: 'Comentario no encontrado', html: '<p>No se encontró el comentario seleccionado.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return false;
    }

    const allowed = await verifyCommentAuthorPin(target);
    if (!allowed) return false;

    const confirmation = await openIosSwal({
      title: 'Eliminar comentario',
      html: '<p>Se borrará el comentario y todas sus respuestas.</p>',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar'
    });

    if (!confirmation.isConfirmed) return false;

    try {
      const fresh = await readFreshReport(report);
      const cleaned = removeCommentById(sortComments(getCommentList(fresh)), commentId);
      const commentsObject = cleaned.reduce((acc, item) => {
        acc[item.id] = item;
        return acc;
      }, {});
      await persistReportFromViewer(fresh, { comments: commentsObject }, { reloadBoard: false });
    } catch (error) {
      console.error('[Informes] No se pudo eliminar el comentario.', error);
      await openIosSwal({ title: 'No se pudo eliminar', html: `<p>${escapeHtml(error?.message || 'Revisá la conexión y volvé a intentar.')}</p>`, icon: 'error', confirmButtonText: 'Entendido' });
      return false;
    }
    return true;
  };

  const addCommentToReport = async (report, parentCommentId = null, options = {}) => {
    report = await ensureReportDetail(report) || report;
    const sourceReport = options.sourceReport || report;

    let userId = '';
    let text = '';

    if (options.inlineData) {
      userId = normalizeValue(options.inlineData.userId);
      text = normalizeValue(options.inlineData.text);
      const pin = normalizeValue(options.inlineData.pin);

      if (!userId || !state.users[userId]) {
        window.laJamoneraNotify?.show({ type: 'warning', title: 'Falta usuario', message: 'Seleccioná un usuario válido.' });
        return null;
      }
      if (!text) {
        window.laJamoneraNotify?.show({ type: 'warning', title: 'Falta comentario', message: 'Escribí un comentario para continuar.' });
        return null;
      }
      if (!/^\d{4}$/.test(pin) || !(await window.ljVerifyPin({ ...state.users[userId], id: state.users[userId]?.id || userId }, pin))) {
        window.laJamoneraNotify?.show({ type: 'error', title: 'Clave incorrecta', message: 'La clave no coincide con el usuario seleccionado.' });
        return null;
      }
    } else {
      const canContinue = await ensureUsersAvailableForComment();
      if (!canContinue) return null;
      const users = Object.values(state.users);
      const optionsHtml = [
        ...users.map((user) => `<sl-option value="${ljOptionValue(user.id)}">${escapeHtml(user.fullName)}</sl-option>`),
        '<sl-option value="create">Crear nuevo usuario</sl-option>'
      ].join('');

      const commentPrompt = await openIosSwal({
        title: parentCommentId ? 'Responder comentario' : 'Nuevo comentario',
        html: `<div class="text-start report-comment-form"><sl-select id="commentUser" label="Usuario" placeholder="Seleccioná un usuario" hoist>${optionsHtml}</sl-select><sl-textarea id="commentText" label="Comentario" resize="auto" placeholder="Escribí tu comentario"></sl-textarea><sl-input id="commentPin" label="Clave" type="password" password-toggle inputmode="numeric" maxlength="4" placeholder="Clave de 4 dígitos" autocomplete="new-password" autocorrect="off" autocapitalize="off" spellcheck="false"></sl-input></div>`,
        showCancelButton: true,
        confirmButtonText: 'Continuar',
        cancelButtonText: 'Cancelar',
        didOpen: (popup) => {
          const userSelect = popup.querySelector('#commentUser');
          userSelect?.addEventListener('change', async (event) => {
            const select = event.currentTarget;
            if (ljSelectValue(select) !== 'create') return;
            const id = await openUserForm();
            if (!id) {
              ljSetSelectValue(select, '');
              return;
            }
            const extra = document.createElement('sl-option');
            extra.value = ljOptionValue(id);
            extra.textContent = state.users[id] ? state.users[id].fullName : 'Usuario';
            select.insertBefore(extra, select.querySelector('sl-option[value="create"]'));
            ljSetSelectValue(select, id);
          });
        },
        preConfirm: async () => {
          const localUserId = normalizeValue(ljSelectValue(document.getElementById('commentUser')));
          const localText = normalizeValue(document.getElementById('commentText').value);
          const pin = normalizeValue(document.getElementById('commentPin').value);
          if (!localUserId || !state.users[localUserId]) {
            Swal.showValidationMessage('Seleccioná un usuario.');
            return false;
          }
          if (!localText) {
            Swal.showValidationMessage('Escribí un comentario.');
            return false;
          }
          if (!/^\d{4}$/.test(pin)) {
            Swal.showValidationMessage('Ingresá una clave válida de 4 dígitos.');
            return false;
          }
          if (!(await window.ljVerifyPin({ ...state.users[localUserId], id: state.users[localUserId]?.id || localUserId }, pin))) {
            Swal.showValidationMessage('Clave incorrecta. Volvé a intentarlo.');
            return false;
          }
          return { userId: localUserId, text: localText };
        }
      });

      if (!commentPrompt.isConfirmed) {
        if (options.returnToViewer) {
          await reopenReportViewerById(sourceReport.id);
        }
        return null;
      }

      userId = commentPrompt.value.userId;
      text = commentPrompt.value.text;
    }

    const author = state.users[userId];
    // Los comentarios se agregan sobre la versión recién leída (copia propia): no se pisan comentarios de otras
    // personas y, si el guardado falla, la pantalla no queda con una respuesta «fantasma» que al reintentar se
    // guardaba dos veces.
    const freshReport = await readFreshReport(sourceReport);
    const comments = sortComments(getCommentList(freshReport));
    const commentId = makeId('cmt');
    const newComment = {
      id: commentId,
      userId: author.id,
      userName: author.fullName,
      text,
      createdAt: Date.now(),
      replies: []
    };

    let repliedCommentAuthorId = '';
    if (parentCommentId) {
      const parent = findCommentById(comments, parentCommentId);
      if (parent) {
        repliedCommentAuthorId = String(parent.userId || '');
        parent.replies = Array.isArray(parent.replies) ? parent.replies : [];
        parent.replies.push(newComment);
      } else {
        comments.push(newComment);
      }
    } else {
      comments.push(newComment);
    }

    const commentsObject = comments.reduce((acc, item) => {
      acc[item.id] = item;
      return acc;
    }, {});

    await persistReportFromViewer(freshReport, {
      comments: commentsObject
    }, { reloadBoard: options.reloadBoard !== false });

    const recipientsByEmail = new Map();
    const addRecipientByUserId = (targetUserId) => {
      const user = state.users[targetUserId];
      if (!user) return;
      const emailKey = normalizeValue(user.email).toLowerCase();
      if (!emailKey) return;
      if (!recipientsByEmail.has(emailKey)) {
        recipientsByEmail.set(emailKey, user);
      }
    };

    addRecipientByUserId(sourceReport.userId);
    if (repliedCommentAuthorId) {
      addRecipientByUserId(repliedCommentAuthorId);
      addRecipientByUserId(author.id);
    }

    if (recipientsByEmail.size) {
      const threadHtml = sortComments(comments).map((item) => buildCommentThreadHtml(item)).join('');
      const emailHtml = `
        <div style="font-family:Inter,Arial,sans-serif;background:#f4f7ff;padding:18px;">
          <div style="max-width:720px;margin:0 auto;background:#fff;border:1px solid #dbe4fb;border-radius:18px;padding:18px;">
            <h2 style="margin:0 0 6px;color:#2351a0;">Nueva actividad en informe</h2>
            <p style="margin:0 0 14px;color:#4f638c;">Informe de <strong>${escapeHtml(sourceReport.userName || 'Usuario')}</strong> · ${getDateLabel(sourceReport.createdAt)}</p>
            <div style="border:1px solid #e2e8fb;border-radius:14px;padding:12px;background:#fbfdff;">
              <p style="margin:0 0 8px;color:#2f4f8b;"><strong>${escapeHtml(author.fullName || 'Usuario')}</strong> dejó este comentario:</p>
              <p style="margin:0;color:#4a5f87;">${escapeHtml(newComment.text || '').replaceAll('\n', '<br>')}</p>
            </div>
            <h3 style="margin:14px 0 6px;color:#2d4f91;font-size:15px;">Hilo completo</h3>
            <div>${threadHtml}</div>
          </div>
        </div>
      `;

      await sendEmailBatch(Array.from(recipientsByEmail.values()), (target) => ({
        name: 'La Jamonera',
        subject: `Nuevo comentario en informe · ${sourceReport.userName || 'La Jamonera'}`,
        html: emailHtml,
        nombre: target.fullName,
        email: target.email
      }));
    }

    const latest = findReportById(sourceReport.id);
    if (options.returnToViewer && !options.inlineData) {
      await reopenReportViewerById(sourceReport.id);
    }
    return latest || { ...sourceReport, comments: commentsObject };
  };


  const updatePreview = () => {
    const hasContent = normalizeValue(informeEditor?.textContent || '');
    if (!hasContent) {
      informePreview.style.textAlign = 'left';
      informePreview.innerHTML = '<span style="color:#000000;background:#ffffff;font-weight:400;font-style:normal;text-decoration:none;">Texto vista previa</span>';
      return;
    }

    const previewColor = textColorInput.value || '#000000';
    const previewHighlight = highlightColorInput.value || '#ffffff';
    const previewBold = document.queryCommandState('bold');
    const previewItalic = document.queryCommandState('italic');
    const previewUnderline = document.queryCommandState('underline');
    const previewStrike = document.queryCommandState('strikeThrough');
    const align = ['justifyCenter', 'justifyRight', 'justifyFull'].find((cmd) => document.queryCommandState(cmd));
    informePreview.style.textAlign = align === 'justifyCenter' ? 'center' : align === 'justifyRight' ? 'right' : align === 'justifyFull' ? 'justify' : 'left';
    const deco = `${previewUnderline ? 'underline ' : ''}${previewStrike ? 'line-through' : 'none'}`.trim();
    informePreview.innerHTML = `<span style="color:${previewColor};background:${previewHighlight};font-weight:${previewBold ? 700 : 400};font-style:${previewItalic ? 'italic' : 'normal'};text-decoration:${deco || 'none'};">Texto vista previa</span>`;
  };

  const updateToolbarState = () => {
    const toggles = ['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList', 'justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull'];
    toggles.forEach((cmd) => {
      const button = document.querySelector(`.editor-btn[data-cmd="${cmd}"]`);
      if (!button) return;
      let active = false;
      try { active = document.queryCommandState(cmd); } catch (error) { active = false; }
      button.classList.toggle('is-active', !!active);
    });
  };

  const resetEditorControls = () => {
    ljSetSelectValue(fontSizeSelect, '3');
    ljSetSelectValue(formatBlockSelect, 'P');
    textColorInput.value = '#000000';
    highlightColorInput.value = '#ffffff';
  };

  const clearTypingStates = () => {
    ['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList'].forEach((cmd) => {
      let active = false;
      try { active = document.queryCommandState(cmd); } catch (error) { active = false; }
      if (active) {
        document.execCommand(cmd, false, null);
      }
    });
    document.execCommand('justifyLeft', false, null);
  };

  // Última selección dentro del editor: el sl-select / input color se llevan el foco y la sacan.
  let editorRange = null;
  document.addEventListener('selectionchange', () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && informeEditor.contains(sel.anchorNode)) editorRange = sel.getRangeAt(0).cloneRange();
  });
  const restoreEditorSelection = () => {
    const sel = window.getSelection();
    if (!editorRange || !sel || !editorRange.startContainer.isConnected) return;
    if (sel.rangeCount && informeEditor.contains(sel.anchorNode)) return;
    informeEditor.focus();
    sel.removeAllRanges();
    sel.addRange(editorRange);
  };

  const applyEditorCommand = (cmd, value = null) => {
    const selection = window.getSelection();
    const hasSelection =
      selection
      && selection.rangeCount > 0
      && !selection.isCollapsed
      && informeEditor.contains(selection.anchorNode)
      && informeEditor.contains(selection.focusNode);

    restoreEditorSelection();
    informeEditor.focus();
    if (cmd === 'removeFormat') {
      if (hasSelection && selection.rangeCount) {
        const range = selection.getRangeAt(0);
        const plainText = range.toString();
        range.deleteContents();
        const plainNode = createPlainWrapper(plainText);
        range.insertNode(plainNode);
        setCollapsedSelection(plainNode.firstChild, plainNode.firstChild.length);
        placeCaretOutsideFormatting(plainNode);
      }

      clearTypingStates();
      resetEditorControls();
      ensurePlainTypingContext();
      updateToolbarState();
      updatePreview();
      return;
    } else if (cmd === 'formatBlock') {
      document.execCommand('formatBlock', false, `<${value}>`);
    } else if (cmd === 'hiliteColor') {
      document.execCommand('styleWithCSS', false, true);
      document.execCommand('hiliteColor', false, value || 'transparent');
    } else if (cmd === 'foreColor') {
      document.execCommand('styleWithCSS', false, true);
      document.execCommand('foreColor', false, value);
    } else {
      document.execCommand(cmd, false, value);
    }
    updateToolbarState();
    updatePreview();
  };

  const updateImportanceLabel = () => {
    const meta = getImportanceMeta(getImportanceValue());
    importanceLabel.innerHTML = importanceLabelHtml(meta);
  };

  const EMOJIS = ['😀', '😁', '😂', '🤣', '😊', '🙂', '😉', '😍', '😘', '😎', '🤔', '😐', '😶', '🙄', '😢', '😭', '😡', '🤯', '🥳', '👍', '👎', '👏', '🙏', '💡', '🔥', '⚠️', '🚨', '✅', '❌', '🧪', '📌', '📎', '📅', '🧼', '🧫'];

  const renderEmojiPanel = () => {
    emojiPanel.innerHTML = EMOJIS.map((emoji) => `<button type="button" class="lj-tile emoji-btn" data-emoji="${emoji}">${emoji}</button>`).join('');
  };


  const readFileAsDataUrl = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  // Copia base64 de cada adjunto, leída una sola vez por archivo. Antes el borrador se guardaba en CADA tecla y
  // releía todos los adjuntos completos (hasta 10 MB cada uno): con fotos adjuntas escribir se volvía lento.
  const attachmentDataUrls = new WeakMap();
  const getAttachmentDataUrl = (file) => {
    if (!attachmentDataUrls.has(file)) {
      attachmentDataUrls.set(file, readFileAsDataUrl(file).catch((error) => {
        attachmentDataUrls.delete(file);
        throw error;
      }));
    }
    return attachmentDataUrls.get(file);
  };

  let draftTimer = null;
  const persistDraftNow = async () => {
    clearTimeout(draftTimer);
    draftTimer = null;
    try {
      const draft = {
        editorHtml: informeEditor.innerHTML,
        userId: ljSelectValue(informeUserSelect),
        importance: getImportanceValue(),
        date: informeDateInput.value,
        fontSize: ljSelectValue(fontSizeSelect),
        formatBlock: ljSelectValue(formatBlockSelect),
        textColor: textColorInput.value,
        highlightColor: highlightColorInput.value,
        updatedAt: Date.now()
      };
      let attachments = [];
      try {
        attachments = await Promise.all(state.attachments.map(async (item) => ({
          name: item.file.name,
          type: item.file.type,
          size: item.file.size,
          dataUrl: await getAttachmentDataUrl(item.file)
        })));
      } catch (_) {
        attachments = null;
      }
      try {
        if (!attachments) throw new Error('attachments_unavailable');
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, attachments }));
      } catch (_) {
        // Adjuntos demasiado pesados para el almacenamiento del navegador: se guarda al menos el texto. Antes no se
        // guardaba nada y al volver a abrir quedaba el borrador VIEJO encima de lo escrito.
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, attachments: [], attachmentsOmitted: state.attachments.length > 0 }));
      }
    } catch (error) {
      // noop
    }
  };
  // Borrador con una pausa corta después de la última tecla.
  const persistDraft = () => {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(persistDraftNow, 500);
  };

  const clearDraft = () => {
    clearTimeout(draftTimer);
    draftTimer = null;
    localStorage.removeItem(DRAFT_KEY);
  };

  const restoreDraft = async () => {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) {
      resetEditorControls();
      updatePreview();
      return;
    }
    try {
      const draft = JSON.parse(raw);
      informeEditor.innerHTML = draft.editorHtml || '';
      importanceRange.value = String(normalizeImportance(draft.importance, 50));
      if (draft.userId && state.users[draft.userId]) ljSetSelectValue(informeUserSelect, draft.userId);
      applyEmailPreferencesToUi(readEmailPreferences(ljSelectValue(informeUserSelect)));
      if (draft.date && datePicker) datePicker.setDate(draft.date, true, 'd/m/Y');
      if (draft.fontSize) ljSetSelectValue(fontSizeSelect, draft.fontSize);
      if (draft.formatBlock) ljSetSelectValue(formatBlockSelect, draft.formatBlock);
      if (draft.textColor) textColorInput.value = draft.textColor;
      if (draft.highlightColor) highlightColorInput.value = draft.highlightColor;

      // Si los adjuntos no entraron en el borrador, se conservan los que ya están en pantalla.
      if (draft.attachmentsOmitted && state.attachments.length) {
        renderAttachments();
        updateImportanceLabel();
        updateToolbarState();
        updatePreview();
        return;
      }

      state.attachments.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });

      state.attachments = await Promise.all((draft.attachments || []).map(async (item) => {
        const response = await fetch(item.dataUrl);
        const blob = await response.blob();
        const file = new File([blob], item.name, { type: item.type || blob.type });
        attachmentDataUrls.set(file, Promise.resolve(item.dataUrl));
        return {
          file,
          type: getFileCategory(file),
          previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : ''
        };
      }));

      renderAttachments();
      updateImportanceLabel();
      updateToolbarState();
      updatePreview();
    } catch (error) {
      clearDraft();
    }
  };

  const openImageViewer = (index) => {
    ensureImageViewerModal();
    const images = state.viewerImages.length ? state.viewerImages : state.attachments.filter((item) => item.type === 'image');
    if (!images.length || !imageViewerModal) return;
    state.imageViewerIndex = index;
    state.viewerScale = 1;
    viewerImage.style.transform = 'scale(1)';
    viewerImage.classList.remove('is-loaded');
    viewerStageSpinner?.classList.remove('d-none');
    viewerImage.src = images[state.imageViewerIndex].previewUrl;
    imageViewerModal.show();
  };

  const updateViewerImage = (delta) => {
    const images = state.viewerImages.length ? state.viewerImages : state.attachments.filter((item) => item.type === 'image');
    if (!images.length) return;
    state.imageViewerIndex = (state.imageViewerIndex + delta + images.length) % images.length;
    state.viewerScale = 1;
    viewerImage.style.transform = 'scale(1)';
    viewerImage.classList.remove('is-loaded');
    viewerStageSpinner?.classList.remove('d-none');
    viewerImage.src = images[state.imageViewerIndex].previewUrl;
  };

  const setViewerScale = (value) => {
    state.viewerScale = Math.max(1, Math.min(4, value));
    viewerImage.style.transform = `scale(${state.viewerScale})`;
  };

  const validateFile = (file) => {
    if (!file) return 'Archivo vacío';
    if (file.size > MAX_UPLOAD_SIZE_BYTES) return 'Cada archivo debe pesar menos de 10MB';
    return '';
  };

  openUserFormBtn.addEventListener('click', () => openUserForm());

  informesUsersList.addEventListener('click', async (event) => {
    const editBtn = event.target.closest('[data-user-edit]');
    if (editBtn) {
      const user = state.users[editBtn.dataset.userEdit];
      if (!user) return;
      const keyCheck = await promptUserKey();
      if (!keyCheck.isConfirmed || !(await window.ljVerifyPin(user, keyCheck.value))) {
        if (keyCheck.isConfirmed) {
          await openIosSwal({ title: 'Clave incorrecta', html: '<p>No coincide la clave del usuario.</p>', icon: 'error', confirmButtonText: 'Entendido' });
        }
        return;
      }
      await openUserForm(user);
      return;
    }

    const deleteBtn = event.target.closest('[data-user-delete]');
    if (deleteBtn) {
      const user = state.users[deleteBtn.dataset.userDelete];
      if (!user) return;
      const keyCheck = await promptUserKey();
      if (!keyCheck.isConfirmed || !(await window.ljVerifyPin(user, keyCheck.value))) {
        if (keyCheck.isConfirmed) {
          await openIosSwal({ title: 'Clave incorrecta', html: '<p>No coincide la clave del usuario.</p>', icon: 'error', confirmButtonText: 'Entendido' });
        }
        return;
      }
      const confirm = await openIosSwal({ title: 'Eliminar usuario', html: `<p>Se eliminará a ${escapeHtml(user.fullName)}.</p>`, icon: 'warning', showCancelButton: true, confirmButtonText: 'Eliminar', cancelButtonText: 'Cancelar' });
      if (!confirm.isConfirmed) return;
      await window.dbLaJamoneraRest.write(`/informes/users/${user.id}`, null);
      delete state.users[user.id];
      renderUsers();
    }
  });

  informeUserSelect.addEventListener('change', async () => {
    if (ljSelectValue(informeUserSelect) === 'create') {
      const id = await openUserForm();
      if (id) {
        ljSetSelectValue(informeUserSelect, id);
      } else {
        ljSetSelectValue(informeUserSelect, '');
      }
    }

    applyEmailPreferencesToUi(readEmailPreferences(ljSelectValue(informeUserSelect)));
  });

  notifyAllUsersCheckbox?.addEventListener('change', () => {
    if (notifyAllUsersCheckbox.checked && notifySpecificUsersCheckbox) {
      notifySpecificUsersCheckbox.checked = false;
    }
    updateNotifySpecificVisibility();
  });

  notifySpecificUsersCheckbox?.addEventListener('change', () => {
    if (notifySpecificUsersCheckbox.checked && notifyAllUsersCheckbox) {
      notifyAllUsersCheckbox.checked = false;
    }
    updateNotifySpecificVisibility();
  });

  bindCardCheckboxes(notifySpecificUsersList);
  notifySpecificUsersList?.addEventListener('change', (event) => {
    const input = event.target.closest('[data-notify-user-id]');
    if (!input) return;
    const userId = String(input.dataset.notifyUserId || '');
    if (!userId) return;
    const set = new Set(state.notifySpecificUserIds);
    if (input.checked) set.add(userId);
    else set.delete(userId);
    state.notifySpecificUserIds = Array.from(set);
  });

  saveNotifyPreferenceBtn?.addEventListener('click', async () => {
    const selectedUserId = normalizeValue(ljSelectValue(informeUserSelect));
    if (!selectedUserId || !state.users[selectedUserId]) {
      window.laJamoneraNotify?.show({ type: 'warning', title: 'Seleccioná un usuario', message: 'Primero elegí un usuario para guardar su preferencia.' });
      return;
    }

    saveNotifyPreferenceBtn.setAttribute('disabled', 'disabled');
    saveNotifyPreferenceSpinner?.classList.remove('d-none');
    saveNotifyPreferenceIcon?.classList.add('d-none');
    await new Promise((resolve) => setTimeout(resolve, 500));

    await writeEmailPreferences(selectedUserId, {
      notifyAll: Boolean(notifyAllUsersCheckbox?.checked),
      notifySpecific: Boolean(notifySpecificUsersCheckbox?.checked),
      selectedUserIds: state.notifySpecificUserIds
    });

    saveNotifyPreferenceSpinner?.classList.add('d-none');
    saveNotifyPreferenceIcon?.classList.remove('d-none');
    saveNotifyPreferenceBtn.removeAttribute('disabled');
    window.laJamoneraNotify?.show({ type: 'success', title: 'Preferencia guardada', message: `Se guardó la configuración para ${state.users[selectedUserId].fullName}.` });
  });

  // Los botones del editor no toman el foco: así la selección del contenteditable se conserva.
  [...document.querySelectorAll('.editor-btn[data-cmd]'), applyHighlightBtn, toggleEmojiPanel].forEach((button) => {
    button?.addEventListener('mousedown', (event) => event.preventDefault());
  });
  emojiPanel.addEventListener('mousedown', (event) => {
    if (event.target.closest('[data-emoji]')) event.preventDefault();
  });

  document.querySelectorAll('.editor-btn[data-cmd]').forEach((button) => {
    button.addEventListener('click', () => applyEditorCommand(button.dataset.cmd, button.dataset.value || null));
  });

  fontSizeSelect.addEventListener('change', () => applyEditorCommand('fontSize', ljSelectValue(fontSizeSelect)));
  formatBlockSelect.addEventListener('change', () => applyEditorCommand('formatBlock', ljSelectValue(formatBlockSelect)));
  textColorInput.addEventListener('input', () => applyEditorCommand('foreColor', textColorInput.value));
  highlightColorInput.addEventListener('input', updatePreview);
  applyHighlightBtn.addEventListener('click', () => applyEditorCommand('hiliteColor', highlightColorInput.value));

  toggleEmojiPanel.addEventListener('click', () => {
    emojiPanel.classList.toggle('is-open');
  });

  emojiPanel.addEventListener('click', (event) => {
    const button = event.target.closest('[data-emoji]');
    if (!button) return;
    applyEditorCommand('insertText', button.dataset.emoji);
    emojiPanel.classList.remove('is-open');
  });

  document.addEventListener('click', (event) => {
    if (!emojiPanel.classList.contains('is-open')) return;
    if (event.target.closest('.emoji-picker-wrap')) return;
    emojiPanel.classList.remove('is-open');
  });

  attachFilesBtn.addEventListener('click', () => attachmentsInput.click());
  attachmentsInput.addEventListener('change', (event) => {
    const files = Array.from(event.target.files || []);
    files.forEach((file) => {
      const message = validateFile(file);
      if (message) return;
      const type = getFileCategory(file);
      const previewUrl = type === 'image' ? URL.createObjectURL(file) : '';
      state.attachments.push({ file, type, previewUrl });
    });
    event.target.value = '';
    renderAttachments();
    persistDraft();
  });

  attachmentsGrid.addEventListener('click', (event) => {
    const card = event.target.closest('[data-view-image]');
    if (!card) return;
    const clickedIndex = Number(card.dataset.viewImage);
    const imageAttachments = state.attachments.filter((item) => item.type === 'image');
    const target = state.attachments[clickedIndex];
    const imageIndex = imageAttachments.findIndex((img) => img.previewUrl === target.previewUrl);
    if (imageIndex >= 0) {
      state.viewerImages = imageAttachments;
      openImageViewer(imageIndex);
    }
  });

  informesUsersList.addEventListener('scroll', () => {
    toggleScrollHint(informesUsersList);
  });

  saveInformeBtn.addEventListener('click', saveInforme);

  clearInformeBtn.addEventListener('click', async () => {
    const answer = await openIosSwal({
      title: 'Borrar informe',
      html: '<p>¿Qué querés borrar?</p>',
      showDenyButton: true,
      showCancelButton: true,
      confirmButtonText: 'Solo texto',
      denyButtonText: 'Texto y adjuntos',
      cancelButtonText: 'Cancelar',
      customClass: {
        popup: 'informes-clear-alert'
      }
    });

    if (answer.isConfirmed || answer.isDenied) {
      informeEditor.innerHTML = '';
      if (answer.isDenied) {
        state.attachments.forEach((item) => {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        });
        state.attachments = [];
        renderAttachments();
      }
      resetEditorControls();
      applyEditorCommand('removeFormat');
      updatePreview();
      persistDraft();
    }
  });

  informeEditor.addEventListener('input', () => {
    informeEditor.querySelectorAll('.editor-plain-text').forEach((node) => {
      if (node.textContent === '\u200B') {
        node.remove();
      }
    });
    updatePreview();
    persistDraft();
  });
  informeEditor.addEventListener('keyup', updateToolbarState);
  informeEditor.addEventListener('mouseup', updateToolbarState);
  document.addEventListener('selectionchange', () => {
    if (document.activeElement === informeEditor || informeEditor.contains(document.activeElement)) {
      updateToolbarState();
    }
  });

  importanceRange.addEventListener('input', () => { updateImportanceLabel(); persistDraft(); });

  viewerBackBtn?.addEventListener('click', () => imageViewerModal?.hide());
  viewerPrevBtn.addEventListener('click', () => updateViewerImage(-1));
  viewerNextBtn.addEventListener('click', () => updateViewerImage(1));
  viewerZoomInBtn.addEventListener('click', () => setViewerScale(state.viewerScale + 0.25));
  viewerZoomOutBtn.addEventListener('click', () => setViewerScale(state.viewerScale - 0.25));
  LJModal.on(imageViewerModalEl, 'hidden', async () => {
    if (!state.reopenViewerReportId) return;
    const report = findReportById(state.reopenViewerReportId);
    state.reopenViewerReportId = '';
    if (report) {
      await openReportViewer(report);
    }
  });

  viewerImage.addEventListener('load', () => {
    viewerImage.classList.add('is-loaded');
    viewerStageSpinner?.classList.add('d-none');
  });
  viewerImage.addEventListener('error', () => {
    viewerStageSpinner?.classList.add('d-none');
  });

  viewerImage.addEventListener('wheel', (event) => {
    event.preventDefault();
    const delta = event.deltaY > 0 ? -0.2 : 0.2;
    setViewerScale(state.viewerScale + delta);
  }, { passive: false });

  let pinchStartDistance = 0;
  let pinchStartScale = 1;
  viewerImage.addEventListener('touchstart', (event) => {
    if (event.touches.length === 2) {
      const [a, b] = event.touches;
      pinchStartDistance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      pinchStartScale = state.viewerScale;
    }
  }, { passive: true });

  viewerImage.addEventListener('touchmove', (event) => {
    if (event.touches.length === 2) {
      const [a, b] = event.touches;
      const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (pinchStartDistance) {
        const ratio = distance / pinchStartDistance;
        setViewerScale(pinchStartScale * ratio);
      }
    }
  }, { passive: true });

  window.addEventListener('beforeunload', persistDraftNow);
  LJModal.on(informesModal, 'hidden', persistDraftNow);
  informeUserSelect.addEventListener('change', persistDraft);
  fontSizeSelect.addEventListener('change', persistDraft);
  formatBlockSelect.addEventListener('change', persistDraft);
  textColorInput.addEventListener('change', persistDraft);
  highlightColorInput.addEventListener('change', persistDraft);

  window.laJamoneraReady.then(() => ensureInitialDataLoaded()).catch(() => setBoardState('empty'));



  if (informesPagination) {
    informesPagination.addEventListener('click', (event) => {
      const button = event.target.closest('[data-page]');
      if (!button) return;
      state.currentPage = Number(button.dataset.page || 1);
      void renderReportsBoard();
    });
  }

  if (informesCardsGrid) {
    informesCardsGrid.addEventListener('click', async (event) => {
      const article = event.target.closest('.informe-card');
      if (!article) return;
      const sourceReport = findReportById(article.dataset.reportId);
      if (!sourceReport) return;
      const report = await ensureReportDetail(sourceReport);
      if (!report) return;

      if (event.target.closest('[data-print-report]')) {
        await printReport(report);
        return;
      }
      if (event.target.closest('[data-view-report]')) {
        await openReportViewer(report);
        return;
      }
      if (event.target.closest('[data-edit-report]')) {
        await editReport(report);
        return;
      }
      if (event.target.closest('[data-delete-report]')) {
        await deleteReport(report);
        return;
      }
      if (event.target.closest('[data-comment-report]')) {
        try {
          await addCommentToReport(report);
        } catch (error) {
          console.error('[Informes] No se pudo guardar el comentario.', error);
          await openIosSwal({ title: 'No se pudo guardar el comentario', html: `<p>${escapeHtml(error?.message || 'Revisá la conexión y volvé a intentar.')}</p>`, icon: 'error', confirmButtonText: 'Entendido' });
        }
      }
    });
  }

  if (openFilterInformesBtn && informesFilterInput && window.flatpickr) {
    reportsFilterPicker = flatpickr(informesFilterInput, {
      mode: 'range',
      dateFormat: 'Y-m-d',
      locale: window.flatpickr?.l10ns?.es || undefined,
      positionElement: openFilterInformesBtn,
      appendTo: openFilterInformesBtn.parentElement,
      disableMobile: true,
      onReady: (_dates, _str, fp) => {
        fp.calendarContainer.classList.add('informes-filter-calendar');
      },
      onOpen: (_dates, _str, fp) => {
        fp.redraw();
      },
      onDayCreate: (_dObj, _dStr, _fp, dayElem) => {
        const dateObj = dayElem.dateObj;
        if (!dateObj) return;
        const key = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
        const count = state.reportDayCount[key] || 0;
        if (!count) return;
        const badge = document.createElement('span');
        badge.className = 'flatpickr-report-badge';
        badge.textContent = String(count);
        dayElem.appendChild(badge);
      },
      onClose: (selectedDates) => {
        if (selectedDates.length === 2) {
          applyDateFilter(selectedDates[0], selectedDates[1]);
          return;
        }
        if (selectedDates.length === 1) {
          applyDateFilter(selectedDates[0], selectedDates[0]);
        }
      }
    });

    openFilterInformesBtn.addEventListener('click', () => {
      if (reportsFilterPicker) {
        reportsFilterPicker.redraw();
        reportsFilterPicker.open();
      }
    });
  }

  if (clearFilterInformesBtn) {
    clearFilterInformesBtn.addEventListener('click', () => {
      if (reportsFilterPicker) {
        reportsFilterPicker.clear();
      }
      applyDateFilter(null, null);
    });
  }

  document.getElementById('informeFormatIABtn')?.addEventListener('click', formatInformeWithIA);

  // Buscador de la lista (filtra lo ya cargado: usuario, puesto, fecha, título).
  const informesSearchInput = document.getElementById('informesSearchInput');
  let informesSearchTimer = null;
  informesSearchInput?.addEventListener('sl-input', () => {
    clearTimeout(informesSearchTimer);
    informesSearchTimer = setTimeout(() => {
      state.search = normalizeLower(informesSearchInput.value);
      state.currentPage = 1;
      void renderReportsBoard();
    }, 200);
  });

  // Sección plegable de usuarios en el modal (como "Familias" en ingredientes).
  const informesUsersToggle = document.getElementById('informesUsersToggle');
  informesUsersToggle?.addEventListener('click', () => {
    const collapse = !informesUsersList.classList.contains('d-none');
    informesUsersList.classList.toggle('d-none', collapse);
    informesUsersToggle.setAttribute('aria-expanded', String(!collapse));
    const icon = informesUsersToggle.querySelector('i');
    if (icon) icon.className = `fa-solid ${collapse ? 'fa-chevron-right' : 'fa-chevron-down'}`;
  });

  LJModal.on(informesModal, 'show', async () => {
    if (!datePicker && window.flatpickr) {
      datePicker = flatpickr(informeDateInput, {
        dateFormat: 'd/m/Y',
        defaultDate: new Date(),
        locale: window.flatpickr.l10ns.es
      });
    }
    ensureImageViewerModal();

    renderEmojiPanel();
    updatePreview();
    updateToolbarState();
    updateImportanceLabel();
    await ensureInitialDataLoaded();
  });
})();
