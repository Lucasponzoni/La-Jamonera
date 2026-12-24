(function inventarioModule() {
  const inventarioModal = document.getElementById('inventarioModal');
  if (!inventarioModal) return;

  const DEFAULT_LOW_THRESHOLD = 5;
  const DEFAULT_EXPIRING_SOON_DAYS = 2;
  const LOT_TOKEN_OPTIONS = [
    { key: 'remito_factura', label: 'N° de factura' },
    { key: 'fecha_fabricacion', label: 'Fecha de fabricación' },
    { key: 'fecha_hoy', label: 'Fecha de hoy' },
    { key: 'fecha_vencimiento', label: 'Fecha de vencimiento' },
    { key: 'iniciales_producto', label: 'Iniciales del producto' },
    { key: 'siglas_personalizadas', label: 'Siglas personalizadas' }
  ];
  const LOT_SEPARATORS = ['.', '-', '_', ',', ';', '|'];
  // Versión del esquema de configuración de lote. Los registros guardados con
  // una versión anterior (o sin versión) se pisan con el default N° DE FACTURA
  // (el lote es directamente el número de factura del ingreso) hasta que el
  // usuario guarde una configuración propia (que ya sale versionada).
  const LOT_CONFIG_VERSION = 3;
  const buildDefaultLotConfig = () => ({
    configured: true,
    collapsed: true,
    version: LOT_CONFIG_VERSION,
    // Modo del lote (ver LOT_MODES): por defecto iniciales + factura + destino.
    modo: 'factura',
    especie: '',
    destinoDefault: 'R',
    tokens: ['remito_factura'],
    customAcronym: 'LJ',
    includeSeparator: true,
    separator: '-'
  });
  const PAGE_SIZE = 10;
  const NO_DATA_IMAGE_URL = 'https://firebasestorage.googleapis.com/v0/b/fg-lj-d6325.firebasestorage.app/o/extras%2FNo%20data.png?alt=media&token=2d7086a4-6f7d-4fb8-aa8c-51c579f59828';
  const ALLOWED_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const ALLOWED_INVOICE_UPLOAD_TYPES = [...ALLOWED_UPLOAD_TYPES, 'application/pdf'];
  const ALLOWED_RNE_UPLOAD_TYPES = [...ALLOWED_UPLOAD_TYPES, 'application/pdf'];
  const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024;
  const PROVIDER_AVATAR_TONES = [
    { bg: '#e9f1ff', border: '#bfd2ff', color: '#2f57b0' },
    { bg: '#e8f8ef', border: '#b9e8cb', color: '#167a43' },
    { bg: '#fff3e6', border: '#f4d5ae', color: '#9a621d' },
    { bg: '#f2edff', border: '#d9c9ff', color: '#6a43c2' },
    { bg: '#ffecef', border: '#f3bfca', color: '#a6324a' },
    { bg: '#e7f7ff', border: '#b8deef', color: '#1e617d' }
  ];

  const $ = (id) => document.getElementById(id);
  const nodes = {
    loading: $('inventarioLoading'),
    empty: $('inventarioEmpty'),
    data: $('inventarioData'),
    list: $('inventarioList'),
    families: $('inventarioFamilies'),
    statusFilters: $('inventarioStatusFilters'),
    autoEgresoFilters: $('inventarioAutoEgresoFilters'),
    searchInput: $('inventarioSearchInput'),
    createIngredientBtn: $('inventarioCreateIngredientBtn'),
    toolbarCreateBtn: $('inventarioToolbarCreateIngredientBtn'),
    configBtn: $('inventarioConfigBtn'),
    providersRneBtn: $('inventarioProvidersRneBtn'),
    weeklyConfigBtn: $('inventarioWeeklyConfigBtn'),
    providersRneAlert: $('inventarioProvidersRneAlert'),
    expiryAlert: $('inventarioExpiryAlert'),
    editorWrap: $('inventarioEditor'),
    editorForm: $('inventarioEditorForm'),
    editorTitle: $('inventarioEditorTitle'),
    backBtn: $('inventarioBackBtn'),
    openPeriodFilterBtn: $('inventarioOpenPeriodFilterBtn'),
    periodView: $('inventarioPeriodView'),
    periodBackBtn: $('inventarioPeriodBackBtn'),
    globalRange: $('inventarioGlobalRange'),
    globalApplyBtn: $('inventarioGlobalApplyBtn'),
    globalClearBtn: $('inventarioGlobalClearBtn'),
    globalExpandBtn: $('inventarioGlobalExpandBtn'),
    globalLoading: $('inventarioGlobalLoading'),
    globalPrintBtn: $('inventarioGlobalPrintBtn'),
    globalSheetBtn: $('inventarioGlobalSheetBtn'),
    globalExcelBtn: $('inventarioGlobalExcelBtn'),
    globalTableWrap: $('inventarioGlobalTableWrap'),
    imageViewerModal: $('imageViewerModal'),
    viewerImage: $('viewerImage'),
    viewerStage: $('viewerStage'),
    viewerStageSpinner: $('viewerStageSpinner'),
    viewerDocument: $('viewerDocument'),
    viewerPrevBtn: $('viewerPrevBtn'),
    viewerNextBtn: $('viewerNextBtn'),
    viewerCounter: $('viewerCounter'),
    viewerZoomInBtn: $('viewerZoomInBtn'),
    viewerZoomOutBtn: $('viewerZoomOutBtn'),
    viewerBackBtn: $('viewerBackBtn'),
    viewerDownloadBtn: $('viewerDownloadBtn')
  };

  // El autoloader define cada sl-* recién cuando aparece en el DOM. Varios renders de este
  // módulo leen .value/.checked en el mismo tick del innerHTML: precargamos los componentes
  // que usa inventario para que ya estén definidos (la mejora es sincrónica una vez definidos).
  (() => {
    const tags = ['sl-input', 'sl-select', 'sl-option', 'sl-textarea', 'sl-checkbox', 'sl-switch', 'sl-radio-group', 'sl-radio',
      'sl-button', 'sl-icon-button', 'sl-icon', 'sl-badge', 'sl-dropdown', 'sl-menu', 'sl-menu-item', 'sl-divider', 'sl-spinner'];
    const pending = tags.filter((tag) => !customElements.get(tag));
    if (!pending.length || !document.body) return;
    const holder = document.createElement('div');
    holder.hidden = true;
    holder.setAttribute('aria-hidden', 'true');
    holder.innerHTML = pending.map((tag) => `<${tag}></${tag}>`).join('');
    document.body.append(holder);
    Promise.all(pending.map((tag) => customElements.whenDefined(tag))).finally(() => holder.remove());
  })();

  const state = {
    ingredientes: {},
    familias: {},
    measures: [],
    inventario: { config: { globalLowThresholdKg: DEFAULT_LOW_THRESHOLD, expiringSoonDays: DEFAULT_EXPIRING_SOON_DAYS }, items: {} },
    search: '',
    activeFamilyId: 'all',
    familiesCollapsed: (() => { try { return localStorage.getItem('inventario_families_collapsed') === '1'; } catch (_) { return false; } })(),
    view: 'list',
    selectedIngredientId: '',
    editorDraft: null,
    editorDirty: false,
    resumeEditor: null,
    tablePage: 1,
    tableSearch: '',
    tableDateRange: '',
    dashboardDateRange: '',
    periodMode: false,
    globalTablePage: 1,
    activeStockStatus: 'all',
    viewerImages: [],
    viewerIndex: 0,
    entryCollapseByIngredient: {},
    globalEntryCollapse: {},
    providerRneFilter: 'all',
    providerRneSearch: '',
    providerRnePage: 1,
    pendingProviderDeleteId: '',
    weeklyConfigSearch: '',
    weeklyConfigPage: 1,
    activeAutoEgresoFilter: 'all',
    searchRenderTimer: null,
    inventoryLoadedFromIndex: false,
    fullInventoryLoaded: false,
    inventoryDetailLoaded: {},
    periodLots: null,
    inventoryExpiryExpanded: false
  };

  const safeObject = (value) => (value && typeof value === 'object' ? value : {});
  const normalizeValue = (value) => String(value || '').trim();
  const normalizeLower = (value) => normalizeValue(value).toLowerCase();
  const normalizeUpper = (value) => normalizeValue(value).toUpperCase();
  const capitalize = (value) => normalizeLower(value).replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());
  const sentenceCase = (value) => {
    const text = normalizeValue(value).toLowerCase();
    if (!text) return '';
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  const makeId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const AR_TIMEZONE = 'America/Argentina/Buenos_Aires';

  const getDateParts = (date, timeZone = AR_TIMEZONE) => {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const parts = formatter.formatToParts(date);
    const map = parts.reduce((acc, part) => {
      if (part.type !== 'literal') acc[part.type] = part.value;
      return acc;
    }, {});
    return {
      year: Number(map.year),
      month: Number(map.month),
      day: Number(map.day)
    };
  };

  const toIsoDate = ({ year, month, day }) => `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const getArgentinaIsoDate = (date = new Date()) => toIsoDate(getDateParts(date, AR_TIMEZONE));

  const addDaysToIso = (isoDate, days) => {
    const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(String(isoDate || ''));
    if (!match) return '';
    const utc = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    utc.setUTCDate(utc.getUTCDate() + Number(days || 0));
    return toIsoDate({
      year: utc.getUTCFullYear(),
      month: utc.getUTCMonth() + 1,
      day: utc.getUTCDate()
    });
  };

  const normalizeIsoDate = (value) => {
    const text = normalizeValue(value);
    const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(text);
    if (!match) return '';
    return `${match[1]}-${match[2]}-${match[3]}`;
  };

  const formatIsoDateEs = (isoDate) => {
    const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(normalizeValue(isoDate));
    if (!match) return '-';
    return `${match[3]}/${match[2]}/${match[1]}`;
  };

  const formatExpiryForUi = (entry) => {
    if (entry?.noPerecedero) return 'No perecedero';
    const iso = normalizeIsoDate(entry?.expiryDate);
    return iso ? formatIsoDateEs(iso) : '-';
  };

  const formatShortDateTimeEs = (value) => {
    const date = value instanceof Date ? value : new Date(Number(value) || value);
    if (Number.isNaN(date.getTime())) return '-';
    const datePart = new Intl.DateTimeFormat('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      timeZone: AR_TIMEZONE
    }).format(date);
    const timePart = new Intl.DateTimeFormat('es-AR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: AR_TIMEZONE
    }).format(date).replace(' a. m.', ' a. m.').replace(' p. m.', ' p. m.');
    return `${datePart}, ${timePart}`;
  };

  const getDaysUntilIso = (isoDate) => {
    const normalized = normalizeIsoDate(isoDate);
    if (!normalized) return null;
    const today = getArgentinaIsoDate();
    return Math.round((new Date(`${normalized}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86400000);
  };

  const isEntryNoPerecedero = (entry) => Boolean(entry?.noPerecedero);
  const isEntryUsoInterno = (entry) => Boolean(entry?.usoInternoEmpresa);
  const isEntryFrozen = (entry) => Boolean(entry?.isFrozen || entry?.frozen);

  // === Frozen product (CAA/SENASA) ===
  // Cuando un ingreso se marca como "congelado", el vencimiento se fija a 60 días
  // desde la fecha de ingreso, independientemente de los días sugeridos.
  const FROZEN_EXPIRY_DAYS = 60;

  const FROZEN_INFO_HTML = `
    <div class="frozen-info-content">
      <header class="frozen-info-hero">
        <div class="frozen-info-hero-icon"><sl-icon name="snow2"></sl-icon></div>
        <div>
          <p class="frozen-info-kicker">Procedimiento interno</p>
          <h3 class="frozen-info-hero-title">Congelamiento y descongelado seguro de alimentos</h3>
          <p class="frozen-info-hero-sub">Basado en CAA, BPM/POES y recomendaciones oficiales de inocuidad alimentaria</p>
        </div>
      </header>

      <article class="frozen-info-card frozen-info-card--blue">
        <header class="frozen-info-card-head">
          <span class="frozen-info-step">1</span>
          <h4><sl-icon name="clipboard2-check-fill"></sl-icon> Condición previa</h4>
        </header>
        <ul class="frozen-info-list">
          <li><sl-icon name="check-circle-fill"></sl-icon> Congelar solamente alimentos aptos, identificados, dentro de vida útil y con trazabilidad de lote/proveedor.</li>
          <li><sl-icon name="check-circle-fill"></sl-icon> Verificar integridad del envase, condiciones higiénico-sanitarias y ausencia de signos de alteración.</li>
          <li><sl-icon name="check-circle-fill"></sl-icon> Registrar fecha/hora de ingreso, fecha/hora de congelamiento, responsable, lote y temperatura de cámara.</li>
          <li><sl-icon name="check-circle-fill"></sl-icon> Mantener separación entre crudos/listos para consumir y evitar contaminación cruzada.</li>
        </ul>
      </article>

      <article class="frozen-info-card frozen-info-card--ice">
        <header class="frozen-info-card-head">
          <span class="frozen-info-step">2</span>
          <h4><sl-icon name="snow"></sl-icon> Congelamiento en cámara a -18&nbsp;°C</h4>
        </header>
        <div class="frozen-info-temp-grid">
          <div class="frozen-info-temp">
            <strong>-18&nbsp;°C</strong>
            <span>temperatura objetivo de cámara/freezer</span>
          </div>
        </div>
        <ul class="frozen-info-list">
          <li><sl-icon name="check-circle-fill"></sl-icon> Colocar el alimento protegido, rotulado y en envase apto para freezer.</li>
          <li><sl-icon name="check-circle-fill"></sl-icon> Disponerlo de forma que el frío circule y el descenso de temperatura sea uniforme.</li>
          <li><sl-icon name="check-circle-fill"></sl-icon> Controlar y documentar la temperatura de cámara durante el almacenamiento.</li>
          <li><sl-icon name="x-circle-fill"></sl-icon> Evitar aperturas prolongadas, fluctuaciones de temperatura y descongelamientos parciales.</li>
        </ul>
        <div class="frozen-info-callout frozen-info-callout--warn">
          <sl-icon name="exclamation-triangle-fill"></sl-icon>
          <p><strong>Importante:</strong> congelar no elimina peligros microbiológicos ni vuelve indefinida la vida útil. La fecha extendida debe estar definida por procedimiento, rotulado/trazabilidad y respaldo técnico del establecimiento.</p>
        </div>
      </article>

      <article class="frozen-info-card frozen-info-card--mint">
        <header class="frozen-info-card-head">
          <span class="frozen-info-step">3</span>
          <h4><sl-icon name="droplet-half"></sl-icon> Descongelado en cámara de 0 a 5&nbsp;°C</h4>
        </header>
        <ul class="frozen-info-list">
          <li><sl-icon name="check-circle-fill"></sl-icon> Pasar el alimento a cámara refrigerada entre <strong>0&nbsp;°C y 5&nbsp;°C</strong>, protegido e identificado.</li>
          <li><sl-icon name="check-circle-fill"></sl-icon> Registrar inicio/fin de descongelado, lote, responsable y temperatura de cámara.</li>
          <li><sl-icon name="check-circle-fill"></sl-icon> Mantenerlo separado de alimentos listos para consumir y contener posibles exudados.</li>
          <li><sl-icon name="x-circle-fill"></sl-icon> No descongelar a temperatura ambiente, cerca de fuentes de calor ni bajo canilla.</li>
          <li><sl-icon name="x-circle-fill"></sl-icon> No volver a congelar un alimento descongelado salvo que exista proceso validado y documentado.</li>
        </ul>
      </article>

      <article class="frozen-info-card frozen-info-card--rose">
        <header class="frozen-info-card-head">
          <span class="frozen-info-step">4</span>
          <h4><sl-icon name="calendar2-check"></sl-icon> Vencimiento extendido</h4>
        </header>
        <p class="frozen-info-text">El vencimiento extendido por congelamiento a -18&nbsp;°C debe usarse como criterio interno documentado. No es automático: depende del producto, proceso, envase, cadena de frío, rotulado y validación sanitaria.</p>
        <ul class="frozen-info-list">
          <li><sl-icon name="check-circle-fill"></sl-icon> Definir la duración a -18&nbsp;°C y las instrucciones de conservación/descongelado cuando correspondan.</li>
          <li><sl-icon name="check-circle-fill"></sl-icon> Mantener registros de temperaturas, lotes, fechas y responsables.</li>
          <li><sl-icon name="check-circle-fill"></sl-icon> Respaldar la vida útil con procedimiento BPM/POES, evaluación de riesgo y controles aplicables.</li>
        </ul>
        <div class="frozen-info-callout frozen-info-callout--info">
          <sl-icon name="info-circle-fill"></sl-icon>
          <p><strong>CAA:</strong> para alimentos cuya duración varía por temperatura, debe indicarse la condición de conservación, por ejemplo duración a -18&nbsp;°C, y las instrucciones necesarias de uso/descongelación cuando correspondan.</p>
        </div>
      </article>

      <article class="frozen-info-card frozen-info-card--violet">
        <header class="frozen-info-card-head">
          <span class="frozen-info-step">5</span>
          <h4><sl-icon name="folder-check"></sl-icon> Documentación mínima</h4>
        </header>
        <ul class="frozen-info-list frozen-info-list--two-col">
          <li><sl-icon name="check2-square"></sl-icon> Procedimiento escrito de congelamiento y descongelado.</li>
          <li><sl-icon name="check2-square"></sl-icon> Registros de temperatura de cámara/freezer.</li>
          <li><sl-icon name="check2-square"></sl-icon> Identificación de lote y fecha de congelamiento.</li>
          <li><sl-icon name="check2-square"></sl-icon> Registro de descongelado en cámara 0 a 5&nbsp;°C.</li>
          <li><sl-icon name="check2-square"></sl-icon> Trazabilidad de proveedor, ingreso, elaboración y egreso.</li>
          <li><sl-icon name="check2-square"></sl-icon> Verificación sanitaria según el producto y proceso.</li>
        </ul>
      </article>

      <footer class="frozen-info-conclusion">
        <sl-icon name="patch-check-fill"></sl-icon>
        <p>El criterio correcto es: congelar en cámara a <strong>-18&nbsp;°C</strong>, conservar cadena de frío, documentar todo el proceso y descongelar en cámara de <strong>0 a 5&nbsp;°C</strong>. La vida útil extendida debe estar respaldada por el procedimiento y los controles del establecimiento.</p>
      </footer>
    </div>`;

  const FROZEN_INFO_PDF_SECTIONS = [
    { title: '1. Condicion previa', lines: ['Congelar solamente alimentos aptos, identificados, dentro de vida util y con trazabilidad de lote/proveedor.', 'Verificar integridad del envase, condiciones higienico-sanitarias y ausencia de signos de alteracion.', 'Registrar fecha/hora de ingreso, fecha/hora de congelamiento, responsable, lote y temperatura de camara.', 'Mantener separacion entre crudos/listos para consumir y evitar contaminacion cruzada.'] },
    { title: '2. Congelamiento en camara a -18 C', lines: ['La temperatura objetivo de camara/freezer es -18 C.', 'Colocar el alimento protegido, rotulado y en envase apto para freezer.', 'Disponerlo de forma que el frio circule y el descenso de temperatura sea uniforme.', 'Controlar y documentar la temperatura de camara durante el almacenamiento.', 'Evitar aperturas prolongadas, fluctuaciones de temperatura y descongelamientos parciales.', 'Congelar no elimina peligros microbiologicos ni vuelve indefinida la vida util.'] },
    { title: '3. Descongelado en camara de 0 a 5 C', lines: ['Pasar el alimento a camara refrigerada entre 0 C y 5 C, protegido e identificado.', 'Registrar inicio/fin de descongelado, lote, responsable y temperatura de camara.', 'Mantenerlo separado de alimentos listos para consumir y contener posibles exudados.', 'No descongelar a temperatura ambiente, cerca de fuentes de calor ni bajo canilla.', 'No volver a congelar un alimento descongelado salvo que exista proceso validado y documentado.'] },
    { title: '4. Vencimiento extendido', lines: ['El vencimiento extendido por congelamiento a -18 C debe usarse como criterio interno documentado.', 'No es automatico: depende del producto, proceso, envase, cadena de frio, rotulado y validacion sanitaria.', 'Para alimentos cuya duracion varia por temperatura, debe indicarse la condicion de conservacion y las instrucciones necesarias de uso/descongelacion cuando correspondan.'] },
    { title: '5. Documentacion minima', lines: ['Procedimiento escrito de congelamiento y descongelado.', 'Registros de temperatura de camara/freezer.', 'Identificacion de lote y fecha de congelamiento.', 'Registro de descongelado en camara 0 a 5 C.', 'Trazabilidad de proveedor, ingreso, elaboracion y egreso.', 'Verificacion sanitaria segun el producto y proceso.'] }
  ];

  const getFrozenInfoLogoDataUrl = () => new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 96;
      const context = canvas.getContext('2d');
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => resolve('');
    image.src = './IMG/La Jamonera App.png';
  });

  const downloadFrozenInfoPdf = async () => {
    // jsPDF se baja recién cuando hace falta (ya no en cada carga de página).
    await window.ljLib?.('jspdf');
    if (!window.jspdf?.jsPDF) {
      openIosSwal({ title: 'No se pudo generar', html: '<p>No se pudo cargar la libreria PDF. Reintenta en unos segundos.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return;
    }
    const logoDataUrl = await getFrozenInfoLogoDataUrl();
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    const margin = 14;
    const maxWidth = 182;
    let y = 38;
    const drawHeader = () => {
      if (logoDataUrl) doc.addImage(logoDataUrl, 'PNG', margin, 9, 20, 20);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(17);
      doc.text('La Jamonera', logoDataUrl ? 39 : margin, 17);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text('Procedimiento interno de inocuidad alimentaria', logoDataUrl ? 39 : margin, 23);
      doc.setDrawColor(210, 222, 242);
      doc.line(margin, 32, 196, 32);
    };
    const drawFooters = () => {
      const pageCount = doc.getNumberOfPages();
      for (let page = 1; page <= pageCount; page += 1) {
        doc.setPage(page);
        doc.setDrawColor(210, 222, 242);
        doc.line(margin, 284, 196, 284);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text('Back Office para empresas · powered by Asesoria Bromatologica Rosario', 105, 290, { align: 'center' });
        doc.text(String(page), 196, 290, { align: 'right' });
      }
    };
    drawHeader();
    const addLines = (lines, size = 10, gap = 5) => {
      doc.setFontSize(size);
      lines.forEach((line) => {
        const wrapped = doc.splitTextToSize(line, maxWidth);
        if (y + wrapped.length * gap > 272) {
          doc.addPage();
          drawHeader();
          y = 38;
        }
        doc.text(wrapped, margin, y);
        y += wrapped.length * gap;
      });
    };
    doc.setFont('helvetica', 'bold');
    addLines(['Congelamiento y descongelado seguro de alimentos'], 15, 7);
    doc.setFont('helvetica', 'normal');
    addLines(['Basado en CAA, BPM/POES y recomendaciones oficiales de inocuidad alimentaria.'], 10, 6);
    y += 2;
    FROZEN_INFO_PDF_SECTIONS.forEach((section) => {
      doc.setFont('helvetica', 'bold');
      addLines([section.title], 12, 6);
      doc.setFont('helvetica', 'normal');
      addLines(section.lines.map((line) => `- ${line}`), 10, 5);
      y += 2;
    });
    doc.setFont('helvetica', 'bold');
    addLines(['Criterio operativo'], 12, 6);
    doc.setFont('helvetica', 'normal');
    addLines(['Congelar en camara a -18 C, conservar cadena de frio, documentar todo el proceso y descongelar en camara de 0 a 5 C. La vida util extendida debe estar respaldada por el procedimiento y los controles del establecimiento.'], 10, 5);
    drawFooters();
    doc.save('procedimiento-congelamiento-descongelado.pdf');
  };

  const openFrozenInfoSwal = () => openIosSwal({
    ljModal: true,
    title: 'Congelamiento a -18°C',
    html: FROZEN_INFO_HTML,
    showDenyButton: true,
    confirmButtonText: 'Entendido',
    denyButtonText: 'Descargar PDF',
    width: 720,
    customClass: { popup: 'ios-alert frozen-info-alert' }
  }).then((result) => {
    if (result.isDenied) downloadFrozenInfoPdf();
  });

  const frozenInfoIconHtml = (extraClass = '') =>
    `<sl-icon-button name="info-circle-fill" class="frozen-info-icon ${extraClass}" data-frozen-info label="Información sobre producto congelado" title="¿Qué significa congelado?"></sl-icon-button>`;

  const frozenBadgeHtml = (entry) => {
    if (!isEntryFrozen(entry)) return '';
    const frozenAt = normalizeValue(entry?.frozenAt);
    const frozenAtHtml = frozenAt
      ? `<span class="inventario-frozen-since">desde ${escapeHtml(formatIsoDateEs(frozenAt))}</span>`
      : '';
    return `<span class="inventario-frozen-badge" title="Producto congelado al ingreso (vto. 60 días)"><sl-icon name="snow2"></sl-icon><span>Congelado</span>${frozenAtHtml}</span>`;
  };

  const recordHasFrozenEntries = (record) =>
    Array.isArray(record?.entries) && record.entries.some(isEntryFrozen);

  const getExpiryBadgeTone = (days) => {
    if (!Number.isFinite(days)) return '';
    if (days <= 2) return 'is-danger';
    if (days <= 4) return 'is-warning';
    return 'is-success';
  };

  const getExpiryBadgeHtml = (entry) => {
    const available = getAvailableQty(entry);
    if (!Number.isFinite(available) || available <= 0) return '';
    if (isEntryNoPerecedero(entry)) return '<span class="inventario-expiry-days-badge is-neutral">No perecedero</span>';
    const days = getDaysUntilIso(entry?.expiryDate);
    if (!Number.isFinite(days)) return '';
    const tone = getExpiryBadgeTone(days);
    if (days < 0) {
      return `<span class="inventario-expiry-days-badge is-danger">Expirado hace ${Math.abs(days)} día(s)</span>`;
    }
    return `<span class="inventario-expiry-days-badge ${tone}">Vence en ${days} día(s)</span>`;
  };

  const getExpiryBadgeText = (entry) => {
    const available = getAvailableQty(entry);
    if (!Number.isFinite(available) || available <= 0) return '';
    if (isEntryNoPerecedero(entry)) return 'No perecedero';
    const days = getDaysUntilIso(entry?.expiryDate);
    if (!Number.isFinite(days)) return '';
    if (days < 0) return `Expirado hace ${Math.abs(days)} día(s)`;
    return `Vence en ${days} día(s)`;
  };

  const formatEntryDetailLabel = (entry) => {
    const unit = normalizeValue(entry?.unit || '');
    const qty = Number(entry?.qty || 0);
    const available = Number(getAvailableInUnit(entry, unit));
    const abbr = escapeHtml(getMeasureAbbr(unit || ''));
    const pkg = Number(entry?.packageQty || 0) > 0 ? ` x${Number(entry.packageQty)}` : '';
    return {
      qtyLabel: `${qty.toFixed(2)} ${escapeHtml(unit)}`,
      availableLabel: `disp. ${available.toFixed(2)} ${abbr}${pkg}`
    };
  };

  const parseNumber = (value) => {
    const parsed = Number(normalizeValue(value).replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : NaN;
  };


  const getDefaultBulkEntryDraft = (ingredientId = '') => ({
    id: makeId('bulk'),
    ingredientId,
    qty: '',
    unit: '',
    packageQty: '',
    noPerecedero: false,
    usoInternoEmpresa: false,
    entryDate: '',
    expiryDate: ''
  });
  const disableCalendarSuggestions = (input) => {
    if (!input) return;
    input.setAttribute('autocomplete', 'new-password');
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('spellcheck', 'false');
    input.setAttribute('inputmode', 'none');
    input.setAttribute('readonly', 'readonly');
  };

  const getDefaultProviderRne = () => ({
    number: '',
    expiryDate: '',
    infiniteExpiry: false,
    observations: '',
    attachmentUrl: '',
    attachmentType: '',
    updatedAt: 0,
    history: []
  });

  const getDefaultProvider = () => ({
    id: makeId('provider'),
    name: '',
    email: '',
    phone: '',
    photoUrl: '',
    nonFoodCategory: false,
    createdAt: Date.now(),
    rne: getDefaultProviderRne()
  });

  const normalizeProvider = (item) => {
    if (typeof item === 'string') {
      const name = normalizeUpper(item);
      if (!name) return null;
      return {
        ...getDefaultProvider(),
        name
      };
    }

    const source = safeObject(item);
    const name = normalizeUpper(source.name || source.label || source.provider);
    if (!name) return null;

    return {
      ...getDefaultProvider(),
      ...source,
      id: normalizeValue(source.id) || makeId('provider'),
      name,
      rne: {
        ...getDefaultProviderRne(),
        ...safeObject(source.rne),
        observations: normalizeValue(source?.rne?.observations || source?.rne?.observation || source?.rne?.observacion),
        history: Array.isArray(source?.rne?.history) ? source.rne.history : []
      }
    };
  };

  const getProviders = () => (Array.isArray(state.inventario?.config?.providers) ? state.inventario.config.providers : [])
    .map((item) => normalizeProvider(item))
    .filter(Boolean);

  const sortedProviders = () => getProviders().sort((a, b) => a.name.localeCompare(b.name, 'es'));

  const findProviderById = (providerId) => {
    const id = normalizeValue(providerId);
    if (!id) return null;
    return getProviders().find((item) => item.id === id) || null;
  };

  const findProviderByName = (providerName) => {
    const name = normalizeUpper(providerName);
    if (!name) return null;
    return getProviders().find((item) => normalizeUpper(item.name) === name) || null;
  };

  const resolveProvider = (value) => {
    const raw = normalizeValue(value);
    if (!raw) return null;
    return findProviderById(raw) || findProviderByName(raw);
  };

  const providerLabel = (value) => {
    const provider = resolveProvider(value);
    if (provider?.name) return provider.name;
    return normalizeValue(value) || 'No indica';
  };

  const providerInitials = (name) => {
    const tokens = normalizeValue(name).split(/\s+/).filter(Boolean);
    if (!tokens.length) return 'PR';
    if (tokens.length === 1) return tokens[0].slice(0, 2).toUpperCase();
    return `${tokens[0][0] || ''}${tokens[1][0] || ''}`.toUpperCase();
  };

  const getProviderAvatarTone = (providerName) => {
    const source = normalizeUpper(providerName || 'PR');
    const hash = [...source].reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return PROVIDER_AVATAR_TONES[hash % PROVIDER_AVATAR_TONES.length];
  };

  const providerAvatarStyle = (providerName) => {
    const tone = getProviderAvatarTone(providerName);
    return `--provider-avatar-bg:${tone.bg};--provider-avatar-border:${tone.border};--provider-avatar-color:${tone.color};`;
  };

  const sanitizeImageUrl = (value) => {
    const raw = normalizeValue(value);
    if (!raw) return '';
    const lower = raw.toLowerCase();
    if (['null', 'undefined', 'nan', '[object object]'].includes(lower)) return '';
    if (window.LaJamoneraImageGuard?.isBroken?.(raw)) return '';
    return raw;
  };

  const providerAvatarHtml = (provider, opts = {}) => {
    const sizeClass = opts.size === 'editor' ? 'inventario-provider-editor-avatar' : 'inventario-provider-avatar';
    const photoUrl = sanitizeImageUrl(provider?.photoUrl);
    const initials = escapeHtml(providerInitials(provider?.name));
    if (photoUrl) {
      return `<div class="${sizeClass}" data-provider-initials="${initials}" style="${providerAvatarStyle(provider?.name)}"><span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-inventario-thumb" src="${(window.ljThumb || String)(escapeHtml(photoUrl))}" alt="${escapeHtml(provider?.name || 'Proveedor')}"></div>`;
    }
    return `<div class="${sizeClass}" style="${providerAvatarStyle(provider?.name)}">${initials}</div>`;
  };

  const getRneRemainingDays = (expiryIso) => {
    const expiry = new Date(`${normalizeValue(expiryIso)}T00:00:00`);
    if (Number.isNaN(expiry.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((expiry.getTime() - today.getTime()) / 86400000);
  };

  const getProviderRneStatus = (provider) => {
    if (Boolean(provider?.nonFoodCategory)) {
      return { key: 'all', label: 'No alimentos', tone: 'neutral', helper: 'No requiere RNE.' };
    }
    const rne = safeObject(provider?.rne);
    const hasRne = Boolean(normalizeValue(rne.number) || normalizeValue(rne.observations) || normalizeValue(rne.attachmentUrl));
    if (!hasRne) {
      return { key: 'none', label: 'Sin RNE', tone: 'info', helper: 'Podés cargarlo más tarde.' };
    }
    if (Boolean(rne?.infiniteExpiry)) {
      return { key: 'all', label: 'RNE', tone: 'info', helper: 'Vencimiento infinito.' };
    }
    const remainingDays = getRneRemainingDays(rne.expiryDate);
    if (remainingDays == null) {
      return { key: 'all', label: 'RNE cargado', tone: 'info', helper: 'Sin fecha de caducidad declarada.' };
    }
    if (remainingDays < 0) {
      return { key: 'danger', label: 'RNE vencido', tone: 'danger', helper: `Venció hace ${Math.abs(remainingDays)} día(s).` };
    }
    if (remainingDays < 60) {
      return { key: 'danger', label: 'Vence en menos de 60 días', tone: 'danger', helper: `Vence en ${remainingDays} día(s).` };
    }
    if (remainingDays < 180) {
      return { key: 'warning', label: 'Vence en menos de 6 meses', tone: 'warning', helper: `Vence en ${remainingDays} día(s).` };
    }
    return { key: 'all', label: 'RNE al día', tone: 'info', helper: `Vence en ${remainingDays} día(s).` };
  };


  const createProviderWithName = (name) => ({
    ...getDefaultProvider(),
    name: normalizeUpper(name)
  });

  const saveProviderInConfig = (provider) => {
    const next = sortedProviders().filter((item) => item.id !== provider.id && normalizeUpper(item.name) !== normalizeUpper(provider.name));
    next.push(provider);
    state.inventario.config.providers = next;
    normalizeProvidersConfig();
  };

  const buildProviderRneHistoryEntry = (source) => ({
    number: normalizeValue(source?.number),
    expiryDate: normalizeValue(source?.expiryDate),
    infiniteExpiry: Boolean(source?.infiniteExpiry),
    observations: normalizeValue(source?.observations || source?.observation || source?.observacion),
    attachmentUrl: normalizeValue(source?.attachmentUrl),
    attachmentType: normalizeValue(source?.attachmentType),
    savedAt: Date.now()
  });

  const measureKey = (value) => normalizeLower(value);
  const getMeasureLabel = (name) => {
    const match = state.measures.find((item) => measureKey(item.name) === measureKey(name));
    if (!match) return capitalize(name || 'unidad');
    return `${capitalize(match.name)} (${normalizeValue(match.abbr) || 'S/A'})`;
  };

  const getMeasureAbbr = (name) => {
    const match = state.measures.find((item) => measureKey(item.name) === measureKey(name));
    return normalizeValue(match?.abbr) || capitalize(name || 'u.');
  };

  const getUnitMeta = (unitRaw) => {
    const unit = normalizeLower(unitRaw);
    const massMap = {
      kg: 1000, kilo: 1000, kilos: 1000, kilogramo: 1000, kilogramos: 1000,
      g: 1, gr: 1, gramo: 1, gramos: 1,
      oz: 28.3495, onza: 28.3495, onzas: 28.3495,
      cda: 15, cucharada: 15, cucharadas: 15,
      cdita: 5, cucharadita: 5, cucharaditas: 5,
      pzc: 0.5, pizca: 0.5, pizcas: 0.5
    };
    const volumeMap = {
      l: 1000, lt: 1000, lts: 1000, litro: 1000, litros: 1000,
      ml: 1, mililitro: 1, mililitros: 1,
      cc: 1, 'centimetros cubicos': 1,
      gota: 0.05, gotas: 0.05, gts: 0.05
    };
    if (massMap[unit]) return { category: 'peso', factor: massMap[unit] };
    if (volumeMap[unit]) return { category: 'volumen', factor: volumeMap[unit] };
    if (['u', 'un', 'un.', 'unidad', 'unidades'].includes(unit)) return { category: 'unidad', factor: 1 };
    return { category: 'otro', factor: 1 };
  };

  const toBase = (qty, unit) => {
    const amount = Number(qty || 0);
    if (!Number.isFinite(amount)) return Number.NaN;
    const meta = getUnitMeta(unit);
    return amount * (meta.factor || 1);
  };

  const fromBase = (baseQty, unit) => {
    const meta = getUnitMeta(unit);
    return Number(baseQty || 0) / (meta.factor || 1);
  };

  const formatQtyUnit = (qty, unit, digits = 2) => `${Number(qty || 0).toFixed(digits)} ${getMeasureAbbr(unit)}`;

  const openIosSwal = (options) => {
    const incomingCustomClass = safeObject(options?.customClass);
    const joinClass = (base, extra) => [base, extra].filter(Boolean).join(' ').trim();
    const reservedKeys = new Set(['popup', 'title', 'htmlContainer', 'confirmButton', 'cancelButton']);
    const passthroughCustomClass = Object.fromEntries(
      Object.entries(incomingCustomClass).filter(([key]) => !reservedKeys.has(key))
    );

    return Swal.fire({
      ...options,
      customClass: {
        ...passthroughCustomClass,
        popup: joinClass('ios-alert ingredientes-alert', incomingCustomClass.popup),
        title: joinClass('ios-alert-title', incomingCustomClass.title),
        htmlContainer: joinClass('ios-alert-text', incomingCustomClass.htmlContainer),
        confirmButton: joinClass('ios-btn-primary', incomingCustomClass.confirmButton),
        cancelButton: joinClass('ios-btn-secondary', incomingCustomClass.cancelButton)
      }
    });
  };

  const runWithBackSpinner = async (task) => {
    const modalContent = LJModal.body(inventarioModal);
    if (!modalContent) {
      await task();
      return;
    }
    if (window.getComputedStyle(modalContent).position === 'static') {
      modalContent.style.position = 'relative';
    }
    const overlay = document.createElement('div');
    overlay.className = 'modal-local-overlay';
    overlay.innerHTML = '<div class="modal-local-overlay-card"><sl-spinner class="meta-spinner-login" aria-label="Actualizando"></sl-spinner></div>';
    modalContent.appendChild(overlay);
    try {
      await task();
    } finally {
      overlay.remove();
    }
  };

  const setStateView = (view) => {
    state.view = view;
    nodes.loading.classList.toggle('d-none', view !== 'loading');
    nodes.empty.classList.toggle('d-none', view !== 'empty');
    nodes.data.classList.toggle('d-none', view !== 'list');
    nodes.editorWrap.classList.toggle('d-none', view !== 'editor');
  };

  const updateListScrollHint = () => {
    if (!nodes.list) return;
    const hasOverflow = nodes.list.scrollHeight > nodes.list.clientHeight + 4;
    const isAtEnd = nodes.list.scrollTop + nodes.list.clientHeight >= nodes.list.scrollHeight - 4;
    nodes.list.classList.toggle('has-scroll-hint', hasOverflow && !isAtEnd);
  };

  const ingredientAvatar = (item) => item?.imageUrl
    ? `<div class="ingrediente-avatar"><span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-inventario-thumb" src="${escapeHtml((window.ljThumb || String)(item.imageUrl))}" alt="${escapeHtml(capitalize(item.name))}" loading="lazy" decoding="async"></div>`
    : '<div class="ingrediente-avatar ingrediente-avatar-placeholder"><i class="fa-solid fa-carrot"></i></div>';

  const uploadImageToStorage = async (file, folder) => {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const refPath = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const ref = window.storageLaJamonera.ref().child(refPath);
    await ref.put(file);
    return ref.getDownloadURL();
  };

  const validateInvoiceFile = (file) => {
    if (!file) return '';
    if (!ALLOWED_INVOICE_UPLOAD_TYPES.includes(file.type)) return 'Formato no válido (JPG, PNG, WEBP, GIF o PDF).';
    if (file.size > MAX_UPLOAD_SIZE_BYTES) return 'El adjunto supera 5MB.';
    return '';
  };

  const setFilesOnInput = (input, files = []) => {
    if (!input || !files?.length) return;
    const dt = new DataTransfer();
    [...files].forEach((file) => dt.items.add(file));
    input.files = dt.files;
  };

  const getDefaultWeeklySheetConfig = () => ({
    configured: false,
    counterOnly: false,
    egresoEnabled: true,
    perishable: true,
    rotationDays: 7,
    updatedAt: 0
  });
  const INFINITE_STOCK_NOTICE = 'Stock infinito, producto comprado en el dia por caja chica, sin trazabilidad.';
  const isInfiniteStockRecord = (record = {}) => Boolean(record?.infiniteStock || record?.stockInfinito);

  const getDefaultRecord = (ingredientId) => ({
    ingredientId,
    stockKg: 0,
    stockBase: 0,
    stockUnit: '',
    infiniteStock: false,
    hasEntries: false,
    entries: [],
    lowThresholdKg: null,
    lowThresholdBase: null,
    lowThresholdMode: 'global',
    packageQty: null,
    expiringSoonDays: null,
    suggestedExpiryDays: null,
    lotConfig: buildDefaultLotConfig(),
    weeklySheetConfig: getDefaultWeeklySheetConfig()
  });

  const getRecord = (ingredientId) => {
    const saved = safeObject(state.inventario.items[ingredientId]);
    const base = getDefaultRecord(ingredientId);
    // Config de lote: sólo respetamos la guardada si es de la versión actual;
    // las viejas (o inexistentes) se reemplazan por el default N° DE FACTURA.
    const savedLotConfig = safeObject(saved.lotConfig);
    const merged = {
      ...base,
      ...saved,
      lotConfig: Number(savedLotConfig.version) >= LOT_CONFIG_VERSION
        ? { ...base.lotConfig, ...savedLotConfig }
        : buildDefaultLotConfig(),
      weeklySheetConfig: { ...getDefaultWeeklySheetConfig(), ...safeObject(saved.weeklySheetConfig) }
    };
    merged.infiniteStock = isInfiniteStockRecord(merged);
    return merged;
  };

  const recomputeRecordStock = (record, fallbackUnit = 'kilos') => {
    const entries = Array.isArray(record?.entries) ? record.entries : [];
    if (!entries.length) {
      record.stockBase = 0;
      record.stockKg = 0;
      record.stockUnit = '';
      return record;
    }
    const unit = record.stockUnit || entries[0]?.unit || fallbackUnit;
    const stockBase = entries.reduce((acc, entry) => {
      const availableBase = Number(entry?.availableBase);
      if (Number.isFinite(availableBase)) return acc + availableBase;
      return acc + toBase(getAvailableQty(entry), entry?.unit || unit);
    }, 0);
    record.stockUnit = unit;
    record.stockBase = Number(stockBase.toFixed(6));
    return record;
  };

  const currentThresholdFor = (record, fallbackUnit = 'kilos') => {
    const mode = normalizeValue(record.lowThresholdMode || '');
    const localBase = Number(record.lowThresholdBase);
    if (mode === 'custom' && Number.isFinite(localBase) && localBase >= 0) return localBase;
    const localLegacy = Number(record.lowThresholdKg);
    const unit = record.stockUnit || fallbackUnit || 'kilos';
    if (mode === 'custom' && Number.isFinite(localLegacy) && localLegacy >= 0) return toBase(localLegacy, unit);

    if (!mode) {
      if (Number.isFinite(localBase) && localBase > 0) return localBase;
      if (Number.isFinite(localLegacy) && localLegacy > 0) return toBase(localLegacy, unit);
    }
    const category = getUnitMeta(unit).category;
    const global = category === 'unidad'
      ? Number(state.inventario.config.globalLowThresholdUnits)
      : Number(state.inventario.config.globalLowThresholdKg);
    if (Number.isFinite(global) && global >= 0) return toBase(global, unit);
    return toBase(DEFAULT_LOW_THRESHOLD, unit);
  };

  const currentExpiringDaysFor = (record) => {
    const local = Number(record.expiringSoonDays);
    if (Number.isFinite(local) && local >= 0) return local;
    const global = Number(state.inventario.config.expiringSoonDays);
    return Number.isFinite(global) && global >= 0 ? global : DEFAULT_EXPIRING_SOON_DAYS;
  };

  const stockStatusFor = (record, fallbackUnit = 'kilos') => {
    if (isInfiniteStockRecord(record)) return { label: 'Stock infinito', className: 'status-good', infinite: true };
    const unit = record.stockUnit || fallbackUnit || 'kilos';
    const stockBase = Number(record.stockBase || toBase(record.stockKg || 0, unit)) || 0;
    if (!record.hasEntries) return { label: 'Nunca ingresó stock', className: 'status-never' };
    if (stockBase <= 0) return { label: 'Sin stock', className: 'status-empty' };
    if (stockBase <= currentThresholdFor(record, unit)) return { label: 'Stock bajo', className: 'status-low' };
    return { label: 'En stock', className: 'status-good' };
  };

  const isEntryExpiringSoon = (entry, days) => {
    if (isEntryNoPerecedero(entry)) return false;
    const expiry = new Date(entry.expiryDate || '');
    if (Number.isNaN(expiry.getTime())) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    expiry.setHours(0, 0, 0, 0);
    const diffDays = Math.round((expiry.getTime() - today.getTime()) / 86400000);
    return diffDays >= 0 && diffDays <= days;
  };

  const sumExpiringSoonKg = (record) => (Array.isArray(record.entries) ? record.entries : [])
    .filter((entry) => isEntryExpiringSoon(entry, currentExpiringDaysFor(record)))
    .reduce((acc, entry) => acc + getAvailableKg(entry), 0);

  const getExpiringSoonEntries = (record) => {
    const daysWindow = currentExpiringDaysFor(record);
    const todayIso = getArgentinaIsoDate();
    const entries = Array.isArray(record?.entries) ? record.entries : [];
    // Fallback para records lite (vienen de /inventario_index): si no hay
    // entries, usamos el summary precomputado. El optimizador congela diffDays
    // contra el today del momento de la build, así que lo recalculamos contra
    // el today actual y descartamos los que ya cruzaron a vencido.
    if (!entries.length && Array.isArray(record?.expiringEntries) && record.expiringEntries.length) {
      return record.expiringEntries
        .map((row) => {
          const expiryDate = normalizeValue(row.expiryDate);
          const diffDays = expiryDate
            ? Math.round((new Date(`${expiryDate}T00:00:00`).getTime() - new Date(`${todayIso}T00:00:00`).getTime()) / 86400000)
            : null;
          return {
            entryId: normalizeValue(row.entryId),
            qty: Number(row.qty || 0),
            unit: normalizeValue(row.unit) || record.stockUnit || 'kilos',
            diffDays,
            expiryDate,
            lotNumber: normalizeValue(row.lotNumber),
            packageQty: Number.isFinite(Number(row.packageQty)) ? Number(row.packageQty) : (record.packageQty || null)
          };
        })
        .filter((row) => row.qty > 0 && Number.isFinite(row.diffDays) && row.diffDays >= 0 && row.diffDays <= daysWindow)
        .sort((a, b) => a.diffDays - b.diffDays);
    }
    return entries
      .map((entry) => {
        const expiryDate = normalizeIsoDate(entry.expiryDate);
        const availableQty = getAvailableQty(entry);
        if (isEntryNoPerecedero(entry)) return null;
        if (!expiryDate || !Number.isFinite(availableQty) || availableQty <= 0) return null;
        if (expiryDate < todayIso) return null;
        const diffDays = Math.round((new Date(`${expiryDate}T00:00:00`).getTime() - new Date(`${todayIso}T00:00:00`).getTime()) / 86400000);
        if (diffDays < 0 || diffDays > daysWindow) return null;
        return {
          entryId: entry.id,
          qty: availableQty,
          unit: entry.unit,
          diffDays,
          expiryDate,
          lotNumber: normalizeValue(entry.lotNumber),
          packageQty: Number(entry.packageQty || record.packageQty || 0) || null
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.diffDays - b.diffDays);
  };

  const getExpiredEntries = (record) => {
    const todayIso = getArgentinaIsoDate();
    const entries = Array.isArray(record?.entries) ? record.entries : [];
    // Fallback para records lite (vienen de /inventario_index): si no hay
    // entries, usamos el summary precomputado. Mergeamos expiredEntries con los
    // expiringEntries que ya cruzaron la fecha (el bucket del optimizador es
    // del día en que se buildeó el índice) y recalculamos diffDays vs today.
    const liteExpired = Array.isArray(record?.expiredEntries) ? record.expiredEntries : [];
    const liteExpiring = Array.isArray(record?.expiringEntries) ? record.expiringEntries : [];
    if (!entries.length && (liteExpired.length || liteExpiring.length)) {
      const seen = new Set();
      return [...liteExpired, ...liteExpiring]
        .map((row) => {
          const expiryDate = normalizeValue(row.expiryDate);
          const diffDays = expiryDate
            ? Math.abs(Math.round((new Date(`${todayIso}T00:00:00`).getTime() - new Date(`${expiryDate}T00:00:00`).getTime()) / 86400000))
            : 0;
          return {
            entryId: normalizeValue(row.entryId),
            qty: Number(row.qty || 0),
            unit: normalizeValue(row.unit) || record.stockUnit || 'kilos',
            diffDays,
            expiryDate,
            lotNumber: normalizeValue(row.lotNumber),
            packageQty: Number.isFinite(Number(row.packageQty)) ? Number(row.packageQty) : (record.packageQty || null)
          };
        })
        .filter((row) => {
          if (row.qty <= 0 || !row.expiryDate || row.expiryDate >= todayIso) return false;
          if (seen.has(row.entryId)) return false;
          seen.add(row.entryId);
          return true;
        })
        .sort((a, b) => a.diffDays - b.diffDays);
    }
    return entries
      .map((entry) => {
        const expiryDate = normalizeIsoDate(entry.expiryDate);
        const availableQty = getAvailableQty(entry);
        if (isEntryNoPerecedero(entry)) return null;
        if (!expiryDate || !Number.isFinite(availableQty) || availableQty <= 0) return null;
        if (expiryDate >= todayIso) return null;
        const diffDays = Math.abs(Math.round((new Date(`${todayIso}T00:00:00`).getTime() - new Date(`${expiryDate}T00:00:00`).getTime()) / 86400000));
        return {
          entryId: entry.id,
          qty: availableQty,
          unit: entry.unit,
          diffDays,
          expiryDate,
          lotNumber: normalizeValue(entry.lotNumber),
          packageQty: Number(entry.packageQty || record.packageQty || 0) || null
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.diffDays - b.diffDays);
  };

  const ensureIndexes = () => {
    state.inventario.indexes = safeObject(state.inventario.indexes);
    state.inventario.indexes.invoiceByIngredient = safeObject(state.inventario.indexes.invoiceByIngredient);
    state.inventario.indexes.byDate = safeObject(state.inventario.indexes.byDate);
  };

  const rebuildInventarioIndexes = () => {
    ensureIndexes();
    const invoiceByIngredient = {};
    const byDate = {};

    Object.values(state.ingredientes).forEach((ingredient) => {
      const ingredientId = ingredient.id;
      const record = getRecord(ingredientId);
      const entries = Array.isArray(record.entries) ? record.entries : [];
      if (!invoiceByIngredient[ingredientId]) invoiceByIngredient[ingredientId] = {};

      entries.forEach((entry) => {
        const invoiceKey = normalizeLower(entry.invoiceNumber);
        if (invoiceKey) invoiceByIngredient[ingredientId][invoiceKey] = entry.id;

        const iso = normalizeValue(entry.entryDate);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
        const [year, month, day] = iso.split('-');
        byDate[year] = byDate[year] || {};
        byDate[year][month] = byDate[year][month] || {};
        byDate[year][month][day] = byDate[year][month][day] || [];
        byDate[year][month][day].push({ ingredientId, entryId: entry.id });
      });
    });

    state.inventario.indexes.invoiceByIngredient = invoiceByIngredient;
    state.inventario.indexes.byDate = byDate;
  };


  const normalizeProvidersConfig = () => {
    const seen = new Set();
    const providers = getProviders()
      .filter((provider) => {
        const key = normalizeUpper(provider.name);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    state.inventario.config.providers = providers;
  };

  // «Huella» de los lotes de un registro: qué lotes hay, cuánto queda en cada uno y cuántos movimientos tiene.
  // Las ventas del POS (~100 por día), Producción y el autoegreso descuentan lotes del lado del servidor; si el
  // registro en memoria ya no coincide con el de la base, guardarlo reescribiría el lote entero y borraría esos
  // descuentos y movimientos.
  const recordFingerprint = (record) => JSON.stringify((Array.isArray(record?.entries) ? record.entries : [])
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry) => {
      const base = Number.isFinite(Number(entry.availableBase)) ? Number(entry.availableBase) : toBase(getAvailableQty(entry), entry.unit || 'kilos');
      const count = (key) => (Array.isArray(entry[key]) ? entry[key].length : 0);
      return [String(entry.id || ''), Math.round(Number(base || 0) * 100) / 100, count('productionUsage'), count('movementHistory'), count('expiryResolutions')];
    })
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)));
  const EMPTY_FINGERPRINT = recordFingerprint({ entries: [] });
  const rememberFingerprint = (id, record) => {
    state.recordFingerprints = state.recordFingerprints || {};
    state.recordFingerprints[id] = recordFingerprint(record);
  };
  const readFreshRecord = async (id) => {
    window.dbLaJamoneraRest?.clearCache?.(`/inventario/items/${id}`);
    return safeObject(await window.dbLaJamoneraRest.read(`/inventario/items/${id}`));
  };
  const mapLimit = async (list, limit, fn) => {
    const out = new Array(list.length);
    let next = 0;
    const worker = async () => {
      while (next < list.length) {
        const i = next++;
        out[i] = await fn(list[i], i);
      }
    };
    await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
    return out;
  };
  const configSignature = (config) => {
    try { return JSON.stringify(config || {}); } catch (_) { return ''; }
  };
  // Inventario nunca edita las fórmulas de adobo ni las tablas de desposte: al reescribir la config se toman las de
  // la base, así no se pisan cambios hechos desde otra pantalla o herramienta mientras esta sesión estaba abierta.
  const writeInventarioConfig = async () => {
    const config = { ...safeObject(state.inventario.config) };
    try {
      window.dbLaJamoneraRest?.clearCache?.('/inventario/config');
      const fresh = safeObject(await window.dbLaJamoneraRest.read('/inventario/config'));
      ['adobos', 'desposte'].forEach((key) => {
        if (fresh[key] !== undefined) config[key] = fresh[key];
        else delete config[key];
      });
      Object.keys(fresh).forEach((key) => { if (!(key in config)) config[key] = fresh[key]; });
    } catch (error) {
      console.warn('[Inventario] No se pudo releer la config antes de guardarla.', error);
    }
    await window.dbLaJamoneraRest.write('/inventario/config', config);
    state.inventario.config = config;
    state.configSignature = configSignature(config);
  };

  // Para los guardados que no tenían manejo de error (la promesa rechazada quedaba sin aviso): avisa y devuelve false.
  const persistOrAlert = async (options) => {
    try {
      await persistInventario(options);
      return true;
    } catch (error) {
      await openIosSwal({ title: 'No se pudo guardar', html: `<p>${escapeHtml(error?.message || 'Ocurrió un error guardando el inventario.')}</p>`, icon: 'error', confirmButtonText: 'Entendido' });
      if (error?.code === 'inventario_conflicto' && state.view === 'editor' && state.selectedIngredientId) {
        renderEditor(state.selectedIngredientId, state.editorDraft);
      }
      return false;
    }
  };

  const persistInventario = async (options = {}) => {
    if (state.loadFailed) {
      // Con el inventario sin cargar, guardar reemplazaría la configuración real (proveedores, adobos, desposte) por vacíos.
      throw new Error('El inventario no se pudo cargar. Cerrá y volvé a abrir Inventario antes de guardar.');
    }
    normalizeProvidersConfig();
    await window.laJamoneraReady;
    // Sólo config (umbrales globales, proveedores): no se tocan los registros.
    if (options.configOnly) {
      await writeInventarioConfig();
      return;
    }
    const itemIds = [...new Set((Array.isArray(options.itemIds) ? options.itemIds : []).map(normalizeValue).filter(Boolean))];
    if (itemIds.length) {
      // Primero se relee cada registro de la base. Si alguien lo cambió desde que se cargó (ventas del POS,
      // Producción, autoegreso, otro usuario) no se guarda nada: se cargan los datos nuevos y se pide repetir.
      const fresh = await mapLimit(itemIds, 4, (id) => readFreshRecord(id));
      const fingerprints = state.recordFingerprints || {};
      const changed = [];
      itemIds.forEach((id, i) => {
        if (state.inventario.items?.[id]?.__indexLite) return;
        const base = fingerprints[id] ?? EMPTY_FINGERPRINT;
        if (recordFingerprint(fresh[i]) !== base) changed.push(i);
      });
      if (changed.length) {
        // Se descarta el cambio en memoria de todos los registros de este guardado (no se escribió ninguno).
        itemIds.forEach((id, i) => {
          state.inventario.items[id] = fresh[i];
          rememberFingerprint(id, fresh[i]);
          state.inventoryDetailLoaded[id] = true;
          const ingredient = state.ingredientes[id];
          if (ingredient) normalizeInventoryRecordForIngredient(ingredient);
        });
        rebuildInventarioIndexes();
        const names = changed.map((i) => capitalize(state.ingredientes[itemIds[i]]?.name || itemIds[i]));
        const error = new Error(`Mientras tenías esto abierto hubo movimientos nuevos en ${names.join(', ')} (ventas del local, producción o autoegreso). Ya se cargaron los datos actualizados: revisá y volvé a guardar.`);
        error.code = 'inventario_conflicto';
        throw error;
      }
      // La config (37 kB, proveedores incluidos) se reescribe sólo si cambió: antes cada ingreso la escribía y, con
      // la pantalla abierta un rato, devolvía los proveedores a como estaban al cargar.
      if (configSignature(state.inventario.config) !== state.configSignature) await writeInventarioConfig();
      const records = itemIds.map((itemId, i) => {
        let record = { ...safeObject(state.inventario.items?.[itemId]) };
        // Registro "liviano" del índice (sin lotes): se combina con el detalle completo para no borrar lotes.
        if (record.__indexLite) {
          ['__indexLite', 'entries', 'entriesCount', 'expiredEntries', 'expiringEntries', 'hasFrozenEntries'].forEach((k) => delete record[k]);
          record = { ...fresh[i], ...record };
          // El stock del índice puede estar atrasado (ventas del POS posteriores): se recalcula con los lotes reales.
          if (Array.isArray(record.entries) && record.entries.length) {
            record.hasEntries = true;
            recomputeRecordStock(record, record.stockUnit || 'kilos');
          }
          state.inventario.items[itemId] = record;
        }
        delete record.__indexLite;
        return record;
      });
      const written = new Set();
      try {
        await mapLimit(itemIds, 4, async (itemId, i) => {
          await window.dbLaJamoneraRest.write(`/inventario/items/${itemId}`, records[i]);
          rememberFingerprint(itemId, records[i]);
          written.add(itemId);
        });
      } catch (error) {
        // Lo que no se llegó a guardar vuelve a lo que hay en la base. Antes quedaba en memoria el cambio fallido
        // (p. ej. el ingreso nuevo): reintentar decía «Ingreso duplicado» y el guardado siguiente lo escribía igual.
        await mapLimit(itemIds.filter((id) => !written.has(id)), 4, async (id) => {
          const current = await readFreshRecord(id).catch(() => fresh[itemIds.indexOf(id)]);
          state.inventario.items[id] = current;
          rememberFingerprint(id, current);
          state.inventoryDetailLoaded[id] = true;
          const ingredient = state.ingredientes[id];
          if (ingredient) normalizeInventoryRecordForIngredient(ingredient);
        });
        rebuildInventarioIndexes();
        throw error;
      }
      return;
    }
    const hasLiteRecords = Object.values(safeObject(state.inventario.items)).some((item) => item?.__indexLite);
    let payload = state.inventario;
    if (hasLiteRecords) {
      const full = safeObject(await window.dbLaJamoneraRest.read('/inventario'));
      const mergedItems = {};
      Object.entries(safeObject(state.inventario.items)).forEach(([id, record]) => {
        const base = record?.__indexLite && full.items?.[id] ? safeObject(full.items[id]) : {};
        const cleanRecord = { ...safeObject(record) };
        if (cleanRecord.__indexLite) {
          delete cleanRecord.__indexLite;
          delete cleanRecord.entries;
          delete cleanRecord.entriesCount;
          delete cleanRecord.expiredEntries;
          delete cleanRecord.expiringEntries;
          delete cleanRecord.hasFrozenEntries;
        }
        mergedItems[id] = { ...base, ...cleanRecord };
      });
      payload = {
        ...safeObject(full),
        config: safeObject(state.inventario.config),
        items: mergedItems
      };
      state.inventario = payload;
      state.fullInventoryLoaded = true;
      state.inventoryLoadedFromIndex = false;
    }
    await window.dbLaJamoneraRest.write('/inventario', payload);
  };

  const persistMeasuresIfNeeded = async (measureName, measureAbbr) => {
    const key = measureKey(measureName);
    if (!key) return;
    if (state.measures.some((item) => measureKey(item.name) === key)) return;
    state.measures.push({ name: normalizeLower(measureName), abbr: normalizeValue(measureAbbr) || 'S/A' });
    await window.dbLaJamoneraRest.write('/ingredientes/config/measures', state.measures);
  };

  const normalizeInventoryRecordForIngredient = (ingredient) => {
    const current = getRecord(ingredient.id);
    current.infiniteStock = isInfiniteStockRecord(current);
    const entries = Array.isArray(current.entries) ? current.entries : [];
    if (!entries.length) {
      if (current.__indexLite) {
        current.hasEntries = Boolean(current.hasEntries);
        current.packageQty = Number.isFinite(Number(current.packageQty)) ? Number(current.packageQty) : null;
        current.stockUnit = current.stockUnit || '';
        current.stockBase = Number(current.stockBase || 0);
        current.stockKg = Number(current.stockKg || 0);
      } else {
        current.hasEntries = false;
        current.packageQty = null;
        current.stockUnit = '';
        current.stockBase = 0;
        current.stockKg = 0;
      }
      current.lowThresholdMode = current.lowThresholdMode || 'global';
    } else {
      current.hasEntries = true;
      const firstUnit = current.stockUnit || entries[0]?.unit || ingredient.measure || 'kilos';
      current.stockUnit = firstUnit;
      if (!Number.isFinite(Number(current.packageQty))) {
        const pkgEntry = entries.find((entry) => Number.isFinite(Number(entry?.packageQty)) && Number(entry.packageQty) > 0);
        current.packageQty = pkgEntry ? Number(pkgEntry.packageQty) : null;
      }
      recomputeRecordStock(current, firstUnit);
      if (!normalizeValue(current.lowThresholdMode)) {
        const hasLegacyCustom = Number.isFinite(Number(current.lowThresholdBase))
          ? Number(current.lowThresholdBase) > 0
          : Number.isFinite(Number(current.lowThresholdKg)) && Number(current.lowThresholdKg) > 0;
        current.lowThresholdMode = hasLegacyCustom ? 'custom' : 'global';
        if (!hasLegacyCustom) {
          current.lowThresholdBase = null;
          current.lowThresholdKg = null;
        }
      }
    }
    state.inventario.items[ingredient.id] = current;
    return current;
  };

  const loadData = async (options = {}) => {
    try {
      await window.laJamoneraReady;
    } catch (error) {
      console.error('[Inventario] Firebase no estuvo disponible al cargar.', error);
    }
    let ing = {};
    let inv = {};
    let invFailed = false;
    const previousFlags = {
      fromIndex: state.inventoryLoadedFromIndex,
      full: state.fullInventoryLoaded,
      detail: state.inventoryDetailLoaded
    };

    try {
      ing = await window.laJamoneraIngredientesAPI?.getIngredientesSnapshot?.() || {};
    } catch (error) {
      console.error('[Inventario] No se pudo leer snapshot de ingredientes.', error);
      ing = {};
    }

    try {
      const forceFull = Boolean(options.forceFull);
      if (!forceFull) {
        inv = safeObject(await window.dbLaJamoneraRest.read('/inventario_index'));
        state.inventoryLoadedFromIndex = Boolean(inv?.items);
        state.fullInventoryLoaded = !state.inventoryLoadedFromIndex;
      }
      if (forceFull || !inv?.items) {
        inv = safeObject(await window.dbLaJamoneraRest.read('/inventario'));
        state.inventoryLoadedFromIndex = false;
        state.fullInventoryLoaded = true;
      }
      state.inventoryDetailLoaded = state.fullInventoryLoaded ? { __all: true } : {};
    } catch (error) {
      console.error('[Inventario] No se pudo leer /inventario desde Firebase.', error);
      invFailed = true;
      inv = {};
      state.inventoryLoadedFromIndex = false;
      state.fullInventoryLoaded = false;
    }

    state.ingredientes = safeObject(ing?.items);
    state.familias = safeObject(ing?.familias);
    state.measures = Array.isArray(ing?.measures) ? ing.measures : [];
    if (invFailed && state.inventoryLoadedOnce) {
      // Falló un refresco: se conserva el inventario que ya estaba cargado. Antes quedaba en memoria un inventario
      // vacío (sin proveedores, sin lotes) y el guardado siguiente pisaba la configuración real con esos vacíos.
      state.inventoryLoadedFromIndex = previousFlags.fromIndex;
      state.fullInventoryLoaded = previousFlags.full;
      state.inventoryDetailLoaded = previousFlags.detail;
      Object.values(state.ingredientes).forEach((ingredient) => normalizeInventoryRecordForIngredient(ingredient));
      rebuildInventarioIndexes();
      return;
    }
    // Primera carga fallida: se marca para avisar con «Reintentar» y para que nada se guarde encima.
    state.loadFailed = invFailed;
    if (invFailed) state.inventoryDetailLoaded = {};
    else state.inventoryLoadedOnce = true;
    state.inventario = {
      config: {
        globalLowThresholdKg: Number(inv?.config?.globalLowThresholdKg) >= 0 ? Number(inv.config.globalLowThresholdKg) : DEFAULT_LOW_THRESHOLD,
        globalLowThresholdUnits: Number(inv?.config?.globalLowThresholdUnits) >= 0 ? Number(inv.config.globalLowThresholdUnits) : DEFAULT_LOW_THRESHOLD,
        expiringSoonDays: Number(inv?.config?.expiringSoonDays) >= 0 ? Number(inv.config.expiringSoonDays) : DEFAULT_EXPIRING_SOON_DAYS,
        // Flag de migración one-shot: lotes históricos regenerados al formato
        // LJ-ddmmaaaa-INICIALES. Debe sobrevivir la normalización del config.
        lotMigrationV2: Boolean(inv?.config?.lotMigrationV2),
        // Fórmulas de batch de adobo y tablas de desposte: se guardan acá y no se pueden perder al reescribir el config.
        ...(inv?.config?.adobos ? { adobos: inv.config.adobos } : {}),
        ...(inv?.config?.desposte ? { desposte: inv.config.desposte } : {}),
        providers: Array.isArray(inv?.config?.providers)
          ? inv.config.providers.map((item) => normalizeProvider(item)).filter(Boolean)
          : []
      },
      items: safeObject(inv?.items)
    };
    // Huella de cada registro tal como vino de la base (ver persistInventario). Del índice vienen sin lotes.
    state.recordFingerprints = {};
    if (state.fullInventoryLoaded) Object.entries(state.inventario.items).forEach(([id, record]) => rememberFingerprint(id, record));
    Object.values(state.ingredientes).forEach((ingredient) => normalizeInventoryRecordForIngredient(ingredient));
    normalizeProvidersConfig();
    state.configSignature = configSignature(state.inventario.config);
    rebuildInventarioIndexes();
    cargarPosSync();
  };

  // Productos sincronizados con el POS (Ventas del local): sus egresos son las ventas reales del local.
  // Se carga aparte (no frena la lista) y se vuelve a pintar cuando llega.
  const cargarPosSync = async () => {
    // loadData corre al abrir el módulo y después de cada guardado: con 1 minuto de margen no se repiten las dos
    // consultas al POS en cada ingreso o edición.
    if (state.posSyncAt && Date.now() - state.posSyncAt < 60_000) return;
    try {
      const client = window.supabaseLaJamonera;
      if (!client?.rpc) return;
      state.posSyncAt = Date.now();
      const [{ data, error }, { data: mp }] = await Promise.all([client.rpc('inventario_pos_sync'), client.rpc('pos_materia_prima')]);
      if (error) { state.posSyncAt = 0; return; }
      state.posSync = Object.fromEntries((data || []).map((r) => [r.ingrediente_id, r]));
      state.posActivo = Boolean((data || [])[0]?.activo);
      state.materiaPrima = new Set((mp || []).map((x) => (typeof x === 'string' ? x : Object.values(x || {})[0])).filter(Boolean));
      if (document.querySelector('[data-inv-select]')) renderList();
    } catch (_) { state.posSyncAt = 0; /* sin POS: Inventario sigue igual */ }
  };
  const posSyncDe = (id) => { const r = state.posSync?.[id]; return r && r.activo ? r : null; };
  // Cómo baja el stock de un producto: 'pos' (ventas reales), 'mp' (materia prima: producciones) o 'ia' (autoegreso).
  // En 'pos' y 'mp' la IA sólo resuelve los lotes vencidos con stock.
  const modoEgresoDe = (id) => {
    if (posSyncDe(id)) return 'pos';
    if (state.posActivo && state.materiaPrima?.has(id)) return 'mp';
    return 'ia';
  };
  const POS_LOGO = '<img src="./IMG/infomanager.svg" alt="" width="12" height="12" aria-hidden="true">';
  // Trazabilidad de una salida POS: factura de ingreso del lote → venta en el local → en qué se desglosó la venta
  // (en una promo o combo, los otros productos con su lote y factura). Datos de la RPC inventario_traza_pos.
  const fechaIso = (d) => (/^\d{4}-\d{2}-\d{2}/.test(String(d || '')) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '-');
  const abrirTrazaPos = async (movId) => {
    const client = window.supabaseLaJamonera;
    if (!client?.rpc) return;
    Swal.fire({ title: 'Trazabilidad', html: '<sl-spinner style="font-size:28px"></sl-spinner>', showConfirmButton: false, allowOutsideClick: true });
    const { data: t, error } = await client.rpc('inventario_traza_pos', { p_mov: movId });
    if (error || !t) { Swal.close(); return openIosSwal({ icon: 'error', title: 'Sin datos', html: '<p>No se encontró la venta de este movimiento.</p>', confirmButtonText: 'Cerrar' }); }
    const loteId = String(t.lote_id || '');
    const comps = Array.isArray(t.componentes) ? t.componentes : [];
    const propio = comps.find((c) => c.lote_id === loteId) || {};
    const grupos = [];
    comps.forEach((c) => {
      let g = grupos.find((x) => x.ref_id === c.ref_id && x.destino === c.destino);
      if (!g) { g = { ref_id: c.ref_id, destino: c.destino, nombre: c.nombre, filas: [] }; grupos.push(g); }
      g.filas.push(c);
    });
    const combo = grupos.length > 1;
    const facturaHtml = (c) => {
      const urls = Array.isArray(c.factura_urls) ? c.factura_urls.filter((u) => /^https:\/\//i.test(String(u || ''))) : [];
      return [c.proveedor ? escapeHtml(c.proveedor) : '', c.factura ? `Factura <b>${escapeHtml(c.factura)}</b>` : '', c.remito ? `Remito ${escapeHtml(c.remito)}` : '',
        c.lote ? `Lote ${escapeHtml(c.lote)}` : '', c.fecha_ingreso ? `ingresó ${fechaIso(c.fecha_ingreso)}` : '', c.vencimiento ? `vence ${fechaIso(c.vencimiento)}` : '',
        urls.length ? `<a href="${escapeHtml(urls[0])}" target="_blank" rel="noopener"><i class="fa-solid fa-file-invoice"></i> Ver factura</a>` : ''].filter(Boolean).join(' · ');
    };
    const cantTxt = (c) => `${Number(c.cantidad || 0).toLocaleString('es-AR', { maximumFractionDigits: 3 })} ${escapeHtml(c.unidad || '')}`;
    const cuando = t.fecha_hora ? new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t.fecha_hora)) : fechaIso(t.fecha);
    const desglose = grupos.map((g) => `<li class="${g.filas.some((f) => f.lote_id === loteId) ? 'is-este' : ''}">
        <b>${escapeHtml(capitalize(g.nombre || (g.destino === 'produccion' ? 'Producción' : 'Ingrediente')))}</b>${g.filas.some((f) => f.lote_id === loteId) ? ' <span class="inv-traza-este">este lote</span>' : ''}
        ${g.filas.map((f) => (f.estado === 'sin_stock'
          ? `<small class="is-esp"><i class="fa-solid fa-circle-exclamation"></i> ${cantTxt(f)} sin stock: no se descontaron</small>`
          : g.destino === 'produccion'
            ? `<small>${cantTxt(f)} de la producción <button type="button" class="inv-traza-link" data-traza-prod="${escapeHtml(f.lote_id)}">${escapeHtml(f.lote_id)}</button></small>`
            : `<small>${cantTxt(f)} · ${facturaHtml(f)}</small>`)).join('')}
      </li>`).join('');
    Swal.close();
    await openIosSwal({
      title: 'Trazabilidad',
      width: 640,
      confirmButtonText: 'Cerrar',
      html: `<div class="inv-traza text-start">
        <div class="inv-traza-paso"><span class="inv-traza-ico"><i class="fa-solid fa-truck-ramp-box"></i></span><div>
          <b>Ingreso</b><small>${escapeHtml(capitalize(propio.nombre || ''))}</small><small>${facturaHtml(propio) || 'Sin datos de la factura'}</small></div></div>
        <div class="inv-traza-paso"><span class="inv-traza-ico is-pos">${POS_LOGO}</span><div>
          <b>${t.reparto ? 'Reparto desde el POS' : 'Venta en el local'}</b>
          <small>${escapeHtml(t.comprobante || '')} · ${escapeHtml(cuando)}${t.caja ? ` · caja ${escapeHtml(t.caja)}` : ''}</small>
          <small>Se vendió <b>${escapeHtml(t.articulo || t.cod_articulo || '')}</b> × ${Number(t.cantidad || 0).toLocaleString('es-AR', { maximumFractionDigits: 3 })}${t.unidad ? ` ${escapeHtml(t.unidad)}` : ''}${propio.cantidad ? `: de este lote salieron ${cantTxt(propio)}` : ''}.</small></div></div>
        ${combo ? `<div class="inv-traza-paso"><span class="inv-traza-ico"><i class="fa-solid fa-layer-group"></i></span><div>
          <b>Se desglosó en</b><small>Es una promo o combo: estos son todos los productos que bajaron con esa venta.</small>
          <ul class="inv-traza-comps">${desglose}</ul></div></div>` : ''}
      </div>`,
      didOpen: (popup) => popup.addEventListener('click', (e) => {
        const b = e.target.closest('[data-traza-prod]');
        if (b) { Swal.close(); window.laJamoneraProduccionAPI?.openTraceabilityById?.(b.dataset.trazaProd); }
      })
    });
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-open-pos-trace]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    abrirTrazaPos(b.dataset.openPosTrace);
  }, true);
  const fmtCant = (n, abbr) => `${Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 })} ${abbr}`;
  const posDetalleHtml = (item, info) => {
    const p = posSyncDe(item.id);
    if (!p) return '';
    const ultima = p.ultima ? new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(p.ultima)) : 'Todavía no';
    return `<section class="inv-pos">
      <header><span class="inv-pos-logo">${POS_LOGO}</span><div><b>Sincronizado por POS</b><small>Baja con las ventas reales del local${p.articulos ? ` (${escapeHtml(p.articulos)})` : ''}. La IA solo resuelve vencidos.</small></div></header>
      <div class="inv-pos-datos">
        <div><span>Vendido hoy</span><b>${fmtCant(p.hoy, escapeHtml(info.abbr))}</b></div>
        <div><span>Últimos 7 días</span><b>${fmtCant(p.semana, escapeHtml(info.abbr))}</b></div>
        <div><span>Última venta</span><b>${escapeHtml(ultima)}</b></div>
        ${Number(p.sin_stock) ? `<div class="is-esp"><span>Ventas sin stock (7 días)</span><b>${Number(p.sin_stock)}</b></div>` : ''}
      </div>
    </section>`;
  };

  const ensureInventoryRecordDetail = async (ingredientId) => {
    const id = normalizeValue(ingredientId);
    if (!id || state.fullInventoryLoaded || state.inventoryDetailLoaded[id]) return;
    try {
      const detail = safeObject(await window.dbLaJamoneraRest.read(`/inventario/items/${id}`));
      if (Object.keys(detail).length) {
        state.inventario.items[id] = detail;
        rememberFingerprint(id, detail);
        const ingredient = state.ingredientes[id];
        if (ingredient) normalizeInventoryRecordForIngredient(ingredient);
        state.inventoryDetailLoaded[id] = true;
        // El control de «Ingreso duplicado» usa un índice de facturas por producto que se armaba al cargar la lista,
        // cuando los registros todavía no traen lotes: quedaba vacío y el duplicado no se detectaba.
        rebuildInventarioIndexes();
      }
    } catch (error) {
      console.warn('[Inventario] No se pudo leer detalle exacto de inventario.', id, error);
    }
  };

  const ensureFullInventoryLoaded = async () => {
    if (state.fullInventoryLoaded) return;
    await loadData({ forceFull: true });
  };

  // Ingresos por período: con Supabase se listan los lotes "livianos" (sin los historiales de consumo, que
  // pesan ~50 MB) y el detalle de un ingrediente se pide recién al desplegar una de sus filas.
  // Se guardan aparte (state.periodLots) para que ningún guardado use un registro incompleto.
  const ensurePeriodLotsLoaded = async () => {
    if (state.fullInventoryLoaded) return;
    const client = window.LJ_BACKEND === 'supabase' ? window.supabaseLaJamonera : null;
    if (!client) { await ensureFullInventoryLoaded(); return; }
    const { data, error } = await client.rpc('lj_inventario_lotes_lite');
    if (error) { console.warn('[Inventario] lotes livianos', error); await ensureFullInventoryLoaded(); return; }
    state.periodLots = safeObject(data);
  };
  const periodEntriesFor = (ingredientId) => {
    const record = getRecord(ingredientId);
    if (state.fullInventoryLoaded || state.inventoryDetailLoaded[ingredientId] || !state.periodLots) {
      return Array.isArray(record.entries) ? record.entries : [];
    }
    return Array.isArray(state.periodLots[ingredientId]) ? state.periodLots[ingredientId] : [];
  };
  const periodDetailLoading = new Set();
  const loadPeriodDetailsFor = async (ingredientIds) => {
    const ids = [...new Set(ingredientIds)].filter((id) => id && !state.inventoryDetailLoaded[id] && !periodDetailLoading.has(id));
    if (!ids.length) return;
    ids.forEach((id) => periodDetailLoading.add(id));
    try {
      await Promise.all(ids.map((id) => ensureInventoryRecordDetail(id)));
    } finally {
      ids.forEach((id) => periodDetailLoading.delete(id));
    }
    if (state.periodMode) renderGlobalPeriodTable();
  };

  // loadData() sin forceFull relee /inventario_index, cuyos records vienen
  // "lite" (sin entries). Si eso pasa mientras el editor de un ingrediente esta
  // abierto, la tabla de ingresos queda vacia ("Sin ingresos para mostrar")
  // hasta salir y volver a entrar. Recargamos el detalle del ingrediente
  // abierto para que la tabla se repinte con sus entries reales.
  const reloadEditorData = async (ingredientId) => {
    await loadData();
    await ensureInventoryRecordDetail(ingredientId);
  };

  const filteredIngredients = () => Object.values(state.ingredientes)
    .filter((item) => {
      if (state.activeFamilyId !== 'all' && item.familyId !== state.activeFamilyId) return false;
      if (state.activeStockStatus !== 'all') {
        const record = getRecord(item.id);
        if (state.activeStockStatus === 'expiring') {
          if (!getExpiringSoonEntries(record).length) return false;
        } else if (state.activeStockStatus === 'expired') {
          if (!getExpiredEntries(record).length) return false;
        } else {
          const stockClass = stockStatusFor(record, item.measure || 'kilos').className;
          if (stockClass !== state.activeStockStatus) return false;
        }
      }
      if (state.activeAutoEgresoFilter !== 'all') {
        const egresoEnabled = !!getRecord(item.id).weeklySheetConfig?.egresoEnabled;
        if (state.activeAutoEgresoFilter === 'enabled' && !egresoEnabled) return false;
        if (state.activeAutoEgresoFilter === 'disabled' && egresoEnabled) return false;
      }
      if (!state.search) return true;
      const text = [item.name, item.description, item.familyName, item.measure].map(normalizeLower).join(' ');
      return text.includes(state.search);
    })
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));

  const initThumbLoading = (scope = document) => {
    scope.querySelectorAll('.js-inventario-thumb').forEach((img) => {
      const parent = img.closest('.ingrediente-avatar, .family-circle-thumb, .recipe-inline-avatar-wrap, .receta-thumb-wrap, .recipe-suggest-avatar-wrap, .inventario-print-photo-wrap, .inventario-provider-avatar, .inventario-provider-editor-avatar, .user-avatar-thumb');
      const loader = parent?.querySelector('.thumb-loading');
      const done = () => {
        img.classList.add('is-loaded');
        loader?.classList.add('d-none');
      };
      const fail = () => {
        loader?.classList.add('d-none');
        if (parent?.matches('.inventario-provider-avatar, .inventario-provider-editor-avatar')) {
          const fallbackInitials = normalizeValue(parent.dataset.providerInitials) || 'PR';
          parent.innerHTML = escapeHtml(fallbackInitials);
        }
      };
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', fail, { once: true });
      if (img.complete && img.naturalWidth > 0) {
        done();
      } else if (img.complete) {
        fail();
      } else {
        const isProviderAvatar = parent?.matches('.inventario-provider-avatar, .inventario-provider-editor-avatar');
        const timeoutMs = isProviderAvatar ? 2500 : 7000;
        setTimeout(() => {
          if (!img.classList.contains('is-loaded')) {
            fail();
          }
        }, timeoutMs);
      }
    });
  };
  const requestDeleteConfirmation = async ({ title, text, subtext }) => {
    const result = await openIosSwal({
      title,
      html: `<div class="swal-stack-fields"><p>${text}</p><p><small>${subtext}</small></p></div>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar'
    });
    return result.isConfirmed;
  };

  const buildProviderDeleteConfirmHtml = (provider) => `<div class="inventario-provider-inline-confirm" data-provider-delete-confirm-wrap="${escapeHtml(provider.id)}">
    <div class="inventario-provider-inline-confirm-copy">
      <strong>Eliminar proveedor</strong>
      <p>Se borrará <strong>${escapeHtml(provider.name || 'este proveedor')}</strong> del listado.</p>
      <small>También se eliminará su RNE, historial, foto y referencias guardadas para futuras cargas.</small>
    </div>
    <div class="inventario-provider-inline-confirm-actions">
      <sl-button variant="danger" type="button" class="inventario-threshold-btn" data-provider-delete-accept="${escapeHtml(provider.id)}"><i slot="prefix" class="fa-solid fa-trash"></i><span>Eliminar proveedor</span></sl-button>
      <sl-button variant="default" type="button" class="inventario-threshold-btn" data-provider-delete-cancel="${escapeHtml(provider.id)}"><i slot="prefix" class="fa-solid fa-xmark"></i><span>Cancelar</span></sl-button>
    </div>
  </div>`;

  const waitPrintAssets = async (printWindow) => {
    const images = [...(printWindow?.document?.images || [])];
    await Promise.all(images.map((image) => {
      if (image.complete && image.naturalWidth > 0) {
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        const done = () => resolve();
        image.addEventListener('load', done, { once: true });
        image.addEventListener('error', done, { once: true });
        setTimeout(resolve, 6000);
      });
    }));
  };

  const parseAiJsonFromText = (text) => {
    const content = String(text || '').trim();
    if (!content) return null;
    try {
      return JSON.parse(content);
    } catch (error) {
      const block = content.match(/```json([\s\S]*?)```/i) || content.match(/```([\s\S]*?)```/);
      if (block?.[1]) {
        try { return JSON.parse(block[1].trim()); } catch (innerError) { }
      }
      const first = content.indexOf('{');
      const last = content.lastIndexOf('}');
      if (first >= 0 && last > first) {
        try { return JSON.parse(content.slice(first, last + 1)); } catch (innerError) { }
      }
      return null;
    }
  };

  // IA: Google Gemini vía Cloud Function (window.LJAI). Devuelve el JSON chat/completions.
  const callIa = (payload) => window.LJAI.chat(payload);

  const mondayStartIso = (isoDate) => {
    const normalized = normalizeIsoDate(isoDate);
    if (!normalized) return '';
    const date = new Date(`${normalized}T00:00:00`);
    if (Number.isNaN(date.getTime())) return '';
    const day = date.getDay();
    const diffToMonday = (day + 6) % 7;
    date.setDate(date.getDate() - diffToMonday);
    return getArgentinaIsoDate(date);
  };

  const addIsoDays = (isoDate, days) => addDaysToIso(isoDate, days);

  const resolveIngredientPerishableFlag = (ingredientId) => {
    const recordCfg = safeObject(state.inventario?.items?.[ingredientId]?.weeklySheetConfig);
    if (typeof recordCfg.perishable === 'boolean') return recordCfg.perishable;
    const ingredientCfg = safeObject(state.ingredientes?.[ingredientId]);
    if (typeof ingredientCfg.perishable === 'boolean') return ingredientCfg.perishable;
    return true;
  };

  const openProductsScopeSelector = async (title = 'Selector de productos', options = {}) => openIosSwal({
    title,
    html: `<div class="swal-stack-fields text-start">
      <sl-radio-group name="printScope" value="all" class="inventario-radio-group">
        <sl-radio value="all">Incluir todos los productos</sl-radio>
        <sl-radio value="exclude">Excluir algunos productos</sl-radio>
      </sl-radio-group>
      <div id="printProductsScope" class="notify-specific-users-list d-none">
        <div class="step-block"><strong>Familias</strong>${Object.values(state.familias).map((family) => `<sl-checkbox class="inventario-check-row inventario-selector-row" data-print-family value="${escapeHtml(family.id)}">${family.imageUrl ? `<span class="inventario-print-photo-wrap"><span class="thumb-loading"><sl-spinner class="meta-spinner" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-inventario-thumb inventario-print-photo" src="${escapeHtml((window.ljThumb || String)(family.imageUrl))}" alt="${escapeHtml(capitalize(family.name))}" loading="lazy" decoding="async"></span>` : ''}<span>${escapeHtml(capitalize(family.name))}</span></sl-checkbox>`).join('')}</div>
        <div class="step-block"><strong>Productos</strong>${Object.values(state.ingredientes).map((item) => {
          const perishable = resolveIngredientPerishableFlag(item.id);
          const disabledByType = typeof options.targetPerishable === 'boolean' ? perishable !== options.targetPerishable : false;
          return `<sl-checkbox class="inventario-check-row inventario-selector-row ${disabledByType ? 'is-disabled-by-perishable' : ''}" style="${disabledByType ? 'opacity:.55;text-decoration:line-through;' : ''}" data-print-product data-family-id="${escapeHtml(item.familyId || '')}" value="${escapeHtml(item.id)}" ${disabledByType ? 'disabled' : ''}>${item.imageUrl ? `<span class="inventario-print-photo-wrap"><span class="thumb-loading"><sl-spinner class="meta-spinner" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-inventario-thumb inventario-print-photo" src="${escapeHtml((window.ljThumb || String)(item.imageUrl))}" alt="${escapeHtml(capitalize(item.name))}" loading="lazy" decoding="async"></span>` : ''}<span>${escapeHtml(capitalize(item.name))}${disabledByType ? ` <small>(${options.targetPerishable ? 'No perecedero' : 'Perecedero'})</small>` : ''}</span></sl-checkbox>`;
        }).join('')}</div>
      </div>
    </div>`,
    showCancelButton: true,
    confirmButtonText: 'Continuar',
    cancelButtonText: 'Cancelar',
    didOpen: () => {
      const scopeGroup = document.querySelector('sl-radio-group[name="printScope"]');
      const list = document.getElementById('printProductsScope');
      const toggle = () => list?.classList.toggle('d-none', scopeGroup?.value !== 'exclude');
      scopeGroup?.addEventListener('sl-change', toggle);
      document.querySelectorAll('[data-print-family]').forEach((familyCheckbox) => {
        familyCheckbox.addEventListener('change', () => {
          const familyId = familyCheckbox.value;
          document.querySelectorAll(`[data-print-product][data-family-id="${familyId}"]`).forEach((productCheckbox) => {
            productCheckbox.checked = familyCheckbox.checked;
          });
        });
      });
      initThumbLoading(Swal.getHtmlContainer() || document);
    },
    preConfirm: () => {
      const mode = document.querySelector('sl-radio-group[name="printScope"]')?.value || 'all';
      const selected = [...document.querySelectorAll('sl-checkbox[data-print-product]')].filter((node) => node.checked).map((node) => node.value);
      if (mode === 'exclude' && !selected.length) {
        Swal.showValidationMessage('Seleccioná al menos un producto para excluir.');
        return false;
      }
      return { mode, selected };
    }
  });

  const openManagersSelector = async () => {
    await window.laJamoneraReady;
    const usersMap = safeObject(await window.dbLaJamoneraRest.read('/informes/users'));
    const users = Object.values(usersMap)
      .map((item) => ({
        id: normalizeValue(item.id || item.email || makeId('user')),
        fullName: normalizeValue(item.fullName || item.name || item.email || 'Usuario'),
        role: normalizeValue(item.position || item.role || item.sector || 'Sin cargo'),
        photoUrl: normalizeValue(item.photoUrl || '')
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'));

    const selector = await openIosSwal({
      title: 'Seleccionar encargados',
      html: `<div class="swal-stack-fields text-start">
        <sl-input id="ingresosManagersSearch" class="swal2-input" placeholder="Buscar encargado..."></sl-input>
        <div id="ingresosManagersList" class="notify-specific-users-list" style="max-height:300px;overflow:auto;padding-right:4px;">${users.map((user) => `<sl-checkbox class="inventario-check-row inventario-selector-row" data-ingreso-user-row data-ingreso-user value="${escapeHtml(user.id)}"><span style="display:inline-flex;align-items:center;gap:8px;">${user.photoUrl ? `<span class="user-avatar-thumb" style="width:30px;height:30px;"><span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-inventario-thumb" src="${escapeHtml(user.photoUrl)}" alt="${escapeHtml(user.fullName)}"></span>` : `<span class="user-avatar-fallback" style="width:30px;height:30px;border-radius:999px;border:1px solid var(--lj-border-strong);display:inline-flex;align-items:center;justify-content:center;font-size:11px;color:var(--lj-accent);background:var(--lj-accent-soft);">${escapeHtml((user.fullName.split(' ').filter(Boolean).map((p) => p[0]).join('').slice(0, 2) || 'US').toUpperCase())}</span>`}<span><strong>${escapeHtml(user.fullName)}</strong><small style="display:block;color:var(--lj-muted);">${escapeHtml(user.role)}</small></span></span></sl-checkbox>`).join('') || '<p class="text-muted">No hay usuarios cargados.</p>'}</div>
      </div>`,
      showCancelButton: true,
      confirmButtonText: 'Continuar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        const search = document.getElementById('ingresosManagersSearch');
        const rows = [...document.querySelectorAll('[data-ingreso-user-row]')];
        initThumbLoading(Swal.getHtmlContainer() || document);
        search?.addEventListener('input', () => {
          const q = normalizeLower(search.value);
          rows.forEach((row) => {
            row.classList.toggle('d-none', q && !normalizeLower(row.textContent).includes(q));
          });
        });
      },
      preConfirm: () => {
        const ids = [...document.querySelectorAll('sl-checkbox[data-ingreso-user]')].filter((node) => node.checked).map((node) => node.value);
        return { users, ids };
      }
    });
    if (!selector.isConfirmed) return null;
    const selectedUsers = selector.value.users.filter((user) => selector.value.ids.includes(user.id));
    const managersLabel = selectedUsers.length ? selectedUsers.map((user) => `${user.fullName} (${user.role})`).join(', ') : 'Sin encargado';
    return { selectedUsers, managersLabel };
  };

  const estimateIngresoTemperatures = async (rows) => {
    const isBreadLikeProduct = (name) => /(\bpan\b|lactal|panificado|pan de|boll|baguette|figazza|figaza|tostado|miga)/i.test(normalizeLower(name || ''));
    const fallback = rows.reduce((acc, row) => {
      const key = `${row.ingredientId}|${row.entryId}`;
      const name = normalizeLower(row.ingredientName || '');
      const isMeat = /(carne|pollo|cerdo|vacuno|res|chacin|hamburguesa|bondiola|jamon)/i.test(name);
      const isBread = isBreadLikeProduct(name);
      const seed = (normalizeValue(row.ingredientId).length + normalizeValue(row.entryId).length + Math.round(Number(row.qty || 0) * 10)) % 10;
      const value = isMeat ? (0.8 + (seed * 0.3)) : isBread ? (16 + (seed * 0.7)) : (4.2 + (seed * 0.4));
      if (isMeat) {
        acc[key] = Math.min(4, value).toFixed(1);
      } else if (isBread) {
        acc[key] = Math.max(12, Math.min(26, value)).toFixed(1);
      } else {
        acc[key] = Math.min(12, value).toFixed(1);
      }
      return acc;
    }, {});
    try {
      if (!window.LJAI) return fallback;
      const compactRows = rows.map((row) => ({
        key: `${row.ingredientId}|${row.entryId}`,
        sharedKey: normalizeValue(row.lotNumber || row.invoiceNumber || row.entryId || ''),
        producto: row.ingredientName,
        proveedor: row.provider,
        unidad: row.unit,
        cantidad: Number(row.qty || 0)
      }));
      const payload = {
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'Sos un empleado de un frigorífico recepcionando productos. Respondé SOLO JSON válido.' },
          { role: 'user', content: `Completá temperaturas de ingreso (°C) para cada item. Para carnes, temperatura máxima 4°C. Para panes/panificados (ej: pan lactal en bolsa) NO usar grados bajos: devolver siempre 12°C o más. No fuerces todos los valores al mismo número; variá por producto/proveedor/lote. Devolvé SOLO JSON con esta estructura: {"temperaturas":{"KEY":"X.X"}}. Items: ${JSON.stringify(compactRows)}` }
        ],
        temperature: 0.1
      };
      const data = await Promise.race([
        callIa(payload),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout_ia')), 12000))
      ]);
      const parsed = parseAiJsonFromText(data?.choices?.[0]?.message?.content || '');
      const map = safeObject(parsed?.temperaturas);
      const sharedTemperatures = {};
      rows.forEach((row) => {
        const key = `${row.ingredientId}|${row.entryId}`;
        const raw = Number(String(map[key] || '').replace(',', '.'));
        const name = normalizeLower(row.ingredientName || '');
        const isMeat = /(carne|pollo|cerdo|vacuno|res|chacin|hamburguesa|bondiola|jamon)/i.test(name);
        const isBread = isBreadLikeProduct(name);
        if (!Number.isFinite(raw)) return;
        const sharedKey = normalizeValue(row.lotNumber || row.invoiceNumber || row.entryId || '');
        if (sharedKey && sharedTemperatures[sharedKey]) {
          fallback[key] = sharedTemperatures[sharedKey];
          return;
        }
        if (isMeat) {
          fallback[key] = Math.min(raw, 4).toFixed(1);
          if (sharedKey) sharedTemperatures[sharedKey] = fallback[key];
          return;
        }
        if (isBread) {
          fallback[key] = Math.max(12, raw).toFixed(1);
          if (sharedKey) sharedTemperatures[sharedKey] = fallback[key];
          return;
        }
        fallback[key] = raw.toFixed(1);
        if (sharedKey) sharedTemperatures[sharedKey] = fallback[key];
      });
    } catch (error) {
    }
    return fallback;
  };

  const askRequiredRangeForIngresosSheet = async (options = {}) => {
    const title = normalizeValue(options.title) || 'Rango obligatorio para planilla';
    const description = normalizeValue(options.description) || 'Para evitar procesar datos infinitos, seleccioná un rango de fechas antes de continuar.';
    const picker = await openIosSwal({
      title,
      html: `<p>${escapeHtml(description)}</p><input id="sheetRangeInput" class="lj-input swal2-input" placeholder="Seleccionar rango">`,
      showCancelButton: true,
      confirmButtonText: 'Continuar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        const input = document.getElementById('sheetRangeInput');
        if (window.flatpickr && input) {
          window.flatpickr(input, {
            locale: window.flatpickr.l10ns?.es || undefined,
            mode: 'range',
            dateFormat: 'Y-m-d',
            allowInput: false,
            disableMobile: true,
            defaultDate: getDefaultRangeDates(state.dashboardDateRange)
          });
        }
      },
      preConfirm: () => {
        const raw = normalizeValue(document.getElementById('sheetRangeInput')?.value);
        const parsed = parseRangeValue(raw);
        if (!parsed.from || !parsed.to) {
          Swal.showValidationMessage('Debés seleccionar un rango completo (desde y hasta).');
          return false;
        }
        return parsed;
      }
    });
    return picker.isConfirmed ? picker.value : null;
  };


  const entryImageUrls = (entry) => {
    if (Array.isArray(entry?.invoiceImageUrls) && entry.invoiceImageUrls.length) {
      return entry.invoiceImageUrls.filter(Boolean);
    }
    if (entry?.invoiceImageUrl) {
      return [entry.invoiceImageUrl];
    }
    return [];
  };

  const invoiceUploadFileKey = (file) => file
    ? `${normalizeValue(file.name)}|${Number(file.size || 0)}|${Number(file.lastModified || 0)}`
    : '';

  const invoiceUploadSummary = (items = []) => {
    const uploaded = items.filter((item) => item.status === 'done' && item.url).length;
    const uploading = items.filter((item) => item.status === 'uploading').length;
    const failed = items.filter((item) => item.status === 'error').length;
    if (!uploaded && !uploading && !failed) return 'Sin archivos seleccionados';
    const parts = [];
    if (uploading) parts.push(`${uploading} subiendo`);
    if (uploaded) parts.push(`${uploaded} adjunto${uploaded === 1 ? '' : 's'} listo${uploaded === 1 ? '' : 's'}`);
    if (failed) parts.push(`${failed} con error`);
    return parts.join(' · ');
  };

  const createInvoiceUploadItem = (file) => ({
    id: makeId('invoice_upload'),
    file,
    fileKey: invoiceUploadFileKey(file),
    name: normalizeValue(file?.name) || 'Adjunto',
    status: 'uploading',
    url: '',
    error: ''
  });

  const createExistingInvoiceUploadItem = (url, index = 0) => ({
    id: makeId('invoice_existing'),
    file: null,
    fileKey: '',
    name: `Adjunto ${index + 1}`,
    status: 'done',
    url: normalizeValue(url),
    error: '',
    existing: true
  });

  const getInvoiceUploadItems = () => Array.isArray(state.editorDraft?.invoiceUploadItems)
    ? state.editorDraft.invoiceUploadItems
    : [];

  const setInvoiceUploadItems = (items = []) => {
    state.editorDraft.invoiceUploadItems = items;
    state.editorDraft.invoiceImageFiles = items
      .filter((item) => item.file && item.status !== 'done')
      .map((item) => item.file);
    state.editorDraft.invoiceImageCountLabel = invoiceUploadSummary(items);
  };

  const renderInvoiceUploadFeedbackHtml = (draft = state.editorDraft) => {
    const items = Array.isArray(draft?.invoiceUploadItems) ? draft.invoiceUploadItems : [];
    if (!items.length) {
      return escapeHtml(draft?.invoiceImageCountLabel || 'Sin archivos seleccionados');
    }
    return `<div class="inventario-file-upload-list">${items.map((item) => {
      const statusHtml = item.status === 'uploading'
        ? '<span class="inventario-file-upload-status is-uploading"><sl-spinner class="meta-spinner" aria-label="Subiendo"></sl-spinner><span>Subiendo</span></span>'
        : item.status === 'error'
          ? `<span class="inventario-file-upload-status is-error"><i class="fa-solid fa-circle-exclamation"></i><span>${escapeHtml(item.error || 'Error al subir')}</span></span>`
          : `<span class="inventario-file-upload-status is-done"><i class="fa-solid fa-circle-check"></i><span>${item.existing ? 'Cargado' : 'Subido'}</span></span>`;
      return `<span class="inventario-file-upload-row"><span class="inventario-file-upload-name">${escapeHtml(item.name || 'Adjunto')}</span><span class="inventario-file-upload-actions">${statusHtml}<sl-button variant="text" size="small" type="button" class="lj-icon-btn inventario-file-upload-remove" data-invoice-upload-remove="${escapeHtml(item.id)}" aria-label="Quitar adjunto" title="Quitar adjunto"><i class="fa-solid fa-xmark"></i></sl-button></span></span>`;
    }).join('')}</div>`;
  };

  const updateInvoiceUploadFeedback = () => {
    const feedback = nodes.editorForm?.querySelector('#inventoryInvoiceImageFeedback');
    if (feedback) feedback.innerHTML = renderInvoiceUploadFeedbackHtml();
  };

  const getInvoiceDraftImageUrls = () => {
    const seen = new Set();
    return getInvoiceUploadItems()
      .filter((item) => item.status === 'done' && normalizeValue(item.url))
      .map((item) => normalizeValue(item.url))
      .filter((url) => {
        if (seen.has(url)) return false;
        seen.add(url);
        return true;
      });
  };

  const uploadInvoiceDraftFiles = async (files = []) => {
    const selectedFiles = [...files].filter(Boolean);
    if (!selectedFiles.length) return true;
    const invalid = selectedFiles.map(validateInvoiceFile).find(Boolean);
    if (invalid) {
      await openIosSwal({ title: 'Adjunto inválido', html: `<p>${escapeHtml(invalid)}</p>`, icon: 'warning', confirmButtonText: 'Entendido' });
      return false;
    }
    const currentItems = getInvoiceUploadItems().filter((item) => item.status !== 'error');
    const knownKeys = new Set(currentItems.map((item) => item.fileKey).filter(Boolean));
    const newItems = selectedFiles
      .filter((file) => {
        const key = invoiceUploadFileKey(file);
        if (!key || knownKeys.has(key)) return false;
        knownKeys.add(key);
        return true;
      })
      .map(createInvoiceUploadItem);

    if (!newItems.length) {
      updateInvoiceUploadFeedback();
      return true;
    }

    const nextItems = [...currentItems, ...newItems];
    setInvoiceUploadItems(nextItems);
    updateInvoiceUploadFeedback();

    await Promise.all(newItems.map(async (item) => {
      let status = 'done';
      let url = '';
      let errorMessage = '';
      try {
        url = await uploadImageToStorage(item.file, 'inventario/facturas');
      } catch (error) {
        // La capa de datos ya reintentó (429, cortes de red); si llega acá, queda el motivo real en la consola.
        console.warn('[Inventario] no se pudo subir el adjunto', item.name, error);
        status = 'error';
        errorMessage = 'No se pudo subir';
      } finally {
        const liveItems = getInvoiceUploadItems();
        const liveItem = liveItems.find((current) => current.id === item.id);
        if (liveItem) {
          liveItem.url = url;
          liveItem.status = status;
          liveItem.file = null;
          liveItem.error = errorMessage;
          setInvoiceUploadItems(liveItems);
          updateInvoiceUploadFeedback();
        }
      }
    }));

    const newItemIds = new Set(newItems.map((item) => item.id));
    return !getInvoiceUploadItems().some((item) => newItemIds.has(item.id) && item.status === 'error');
  };

  const waitInvoiceDraftUploads = async () => {
    const legacyFiles = Array.isArray(state.editorDraft?.invoiceImageFiles) ? state.editorDraft.invoiceImageFiles : [];
    if (legacyFiles.length) {
      const uploadedLegacy = await uploadInvoiceDraftFiles(legacyFiles);
      if (!uploadedLegacy) throw new Error('No se pudieron subir todos los adjuntos.');
    }
    let guard = 0;
    while (getInvoiceUploadItems().some((item) => item.status === 'uploading') && guard < 400) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      guard += 1;
    }
    const failed = getInvoiceUploadItems().find((item) => item.status === 'error');
    if (failed) throw new Error(failed.error || 'No se pudieron subir todos los adjuntos.');
    if (getInvoiceUploadItems().some((item) => item.status === 'uploading')) {
      throw new Error('La subida de adjuntos sigue en curso.');
    }
    return getInvoiceDraftImageUrls();
  };

  const providerIdFromEntry = (entry) => resolveProvider(entry?.provider)?.id || '';

  const rerenderEditorKeepViewport = (ingredientId, draft, focusSelector = '') => {
    const modalBody = LJModal.body(inventarioModal);
    const scrollTop = modalBody?.scrollTop || 0;
    const active = focusSelector ? ljNativeInput(nodes.editorForm?.querySelector(focusSelector)) : null;
    const selStart = active && typeof active.selectionStart === 'number' ? active.selectionStart : null;
    const selEnd = active && typeof active.selectionEnd === 'number' ? active.selectionEnd : null;
    renderEditor(ingredientId, draft);
    requestAnimationFrame(() => {
      if (modalBody) {
        modalBody.scrollTop = scrollTop;
      }
      if (focusSelector) {
        const next = nodes.editorForm?.querySelector(focusSelector);
        next?.focus({ preventScroll: true });
        if (next && selStart != null && typeof next.setSelectionRange === 'function') {
          next.setSelectionRange(selStart, selEnd ?? selStart);
        }
      }
    });
  };

  const renderStatusFilters = () => {
    if (!nodes.statusFilters) return;
    const allIngredients = Object.values(state.ingredientes);
    const counts = {
      'status-empty': 0,
      'status-low': 0,
      'status-good': 0,
      'status-never': 0,
      expired: 0,
      expiring: 0
    };
    allIngredients.forEach((item) => {
      const record = getRecord(item.id);
      const statusClass = stockStatusFor(record, item.measure || 'kilos').className;
      counts[statusClass] = (counts[statusClass] || 0) + 1;
      if (getExpiredEntries(record).length) counts.expired += 1;
      if (getExpiringSoonEntries(record).length) counts.expiring += 1;
    });

    const statusOptions = [
      { key: 'all', label: 'Todos', tone: 'neutral', count: allIngredients.length, icon: 'fa-list' },
      { key: 'status-empty', label: 'Sin stock', tone: 'danger', count: counts['status-empty'], icon: 'fa-box-open' },
      { key: 'status-low', label: 'Stock bajo', tone: 'warning', count: counts['status-low'], icon: 'fa-arrow-trend-down' },
      { key: 'status-good', label: 'Con stock', tone: 'success', count: counts['status-good'], icon: 'fa-boxes-stacked' },
      { key: 'status-never', label: 'Nunca ingresó', tone: 'info', count: counts['status-never'], icon: 'fa-circle-question' }
    ];
    const dynamicOptions = [
      { key: 'expired', label: 'Vencidos', tone: 'danger', count: counts.expired, icon: 'fa-calendar-xmark' },
      { key: 'expiring', label: 'Por vencer', tone: 'warning', count: counts.expiring, icon: 'fa-hourglass-half' }
    ].filter((option) => option.count > 0);

    const chipTone = { danger: 'is-danger', warning: 'is-warning', success: 'is-success', info: 'is-info', neutral: '' };
    const renderOption = (option) => `<sl-button variant="default" size="small" type="button" class="recetas-chip inventario-status-btn ${chipTone[option.tone] || ''} ${state.activeStockStatus === option.key ? 'is-active' : ''}" data-inv-status-filter="${option.key}" ${option.count || option.key === 'all' ? '' : 'disabled'}><i slot="prefix" class="fa-solid ${option.icon}"></i>${option.label}<span slot="suffix" class="recetas-chip-count">${option.count}</span></sl-button>`;

    nodes.statusFilters.innerHTML = `${statusOptions.map(renderOption).join('')}${dynamicOptions.length ? '<span class="recetas-toolbar-divider inventario-status-divider" aria-hidden="true"></span>' : ''}${dynamicOptions.map(renderOption).join('')}`;
  };

  const renderAutoEgresoFilters = () => {
    if (!nodes.autoEgresoFilters) return;
    const allIngredients = Object.values(state.ingredientes);
    const counts = {
      all: allIngredients.length,
      enabled: allIngredients.filter(item => getRecord(item.id).weeklySheetConfig?.egresoEnabled).length,
      disabled: allIngredients.filter(item => !getRecord(item.id).weeklySheetConfig?.egresoEnabled).length
    };

    const options = [
      { key: 'all', label: 'Todos los productos', tone: 'neutral', count: counts.all, icon: 'fa-list' },
      { key: 'enabled', label: 'Con Autoegreso', tone: 'info', count: counts.enabled, icon: 'fa-robot' },
      { key: 'disabled', label: 'Sin Autoegreso', tone: 'neutral', count: counts.disabled, icon: 'fa-ban' }
    ];

    const renderOption = (option) => `
      <sl-button variant="default" size="small" type="button" class="inventario-status-btn tone-${option.tone} ${state.activeAutoEgresoFilter === option.key ? 'is-active' : ''}" data-inv-auto-egreso-filter="${option.key}">
        ${option.icon ? `<i slot="prefix" class="fa-solid ${option.icon}"></i>` : ''}
        <span>${option.label}</span>
        <strong>${option.count}</strong>
      </sl-button>`;

    nodes.autoEgresoFilters.innerHTML = options.map(renderOption).join('');
  };


  const getProviderRneCounts = () => {
    const providers = sortedProviders();
    return providers.reduce((acc, provider) => {
      const status = getProviderRneStatus(provider);
      acc.all += 1;
      if (status.key === 'none') acc.none += 1;
      if (status.key === 'warning') acc.warning += 1;
      if (status.key === 'danger') acc.danger += 1;
      return acc;
    }, { all: 0, none: 0, warning: 0, danger: 0 });
  };

  const renderProviderRneAlert = () => {
    const counts = getProviderRneCounts();
    const hasIssues = counts.none > 0 || counts.warning > 0 || counts.danger > 0;

    if (nodes.providersRneBtn) {
      nodes.providersRneBtn.innerHTML = `<i slot="prefix" class="fa-solid fa-file-shield"></i><span>RNE</span>${hasIssues ? `<strong slot="suffix" class="inventario-rne-alert-badge">${counts.none + counts.warning + counts.danger}</strong>` : ''}`;
    }

    if (!nodes.providersRneAlert || state.periodMode) {
      if (nodes.providersRneAlert) {
        nodes.providersRneAlert.classList.add('d-none');
        nodes.providersRneAlert.innerHTML = '';
      }
      return;
    }

    const providers = sortedProviders().map((provider) => {
      const expiryDate = normalizeValue(provider?.rne?.expiryDate);
      const remainingDays = getRneRemainingDays(expiryDate);
      if (!Number.isFinite(remainingDays) || remainingDays < 0 || remainingDays >= 180) {
        return null;
      }
      const tone = remainingDays < 90 ? 'danger' : 'warning';
      return {
        id: provider.id,
        name: provider.name,
        expiryDate,
        remainingDays,
        tone
      };
    }).filter(Boolean);

    const dangerRows = providers.filter((item) => item.tone === 'danger').sort((a, b) => a.remainingDays - b.remainingDays);
    const warningRows = providers.filter((item) => item.tone === 'warning').sort((a, b) => a.remainingDays - b.remainingDays);

    if (!dangerRows.length && !warningRows.length) {
      nodes.providersRneAlert.classList.add('d-none');
      nodes.providersRneAlert.innerHTML = '';
      return;
    }

    const rowHtml = (row, toneClass) => `<div class="inventario-rne-expiry-row ${toneClass}"><strong>${escapeHtml(row.name)}</strong><span>${escapeHtml(formatIsoDateEs(row.expiryDate))} · <strong>${row.remainingDays} día(s)</strong></span></div>`;

    const detailsCount = dangerRows.length + warningRows.length;

    const alertMessage = dangerRows.length ? 'Hay RNE críticos por vencer.' : 'Hay RNE próximos a vencer.';

    nodes.providersRneAlert.classList.remove('d-none');
    nodes.providersRneAlert.innerHTML = `<button type="button" class="lj-tile produccion-rne-expiry-alert ${dangerRows.length ? 'is-danger' : 'is-ok'} is-collapsible" data-rne-alert-toggle aria-expanded="false">
        <span class="produccion-rne-expiry-text"><sl-icon name="${dangerRows.length ? 'exclamation-octagon-fill' : 'exclamation-triangle-fill'}"></sl-icon><span>${alertMessage}</span></span>
        <span class="produccion-rne-expiry-collapse-meta"><strong>${detailsCount}</strong><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></span>
      </button>
      <div class="inventario-rne-expiry-board" data-rne-alert-details hidden>
        ${dangerRows.length ? `<section class="inventario-rne-expiry-group"><h6><strong>Vencen en menos de 3 meses</strong></h6>${dangerRows.map((row) => rowHtml(row, 'is-danger')).join('')}</section>` : ''}
        ${warningRows.length ? `<section class="inventario-rne-expiry-group"><h6><strong>Vencen en menos de 6 meses</strong></h6>${warningRows.map((row) => rowHtml(row, 'is-warning')).join('')}</section>` : ''}
      </div>`;

    const toggleBtn = nodes.providersRneAlert.querySelector('[data-rne-alert-toggle]');
    const details = nodes.providersRneAlert.querySelector('[data-rne-alert-details]');
    toggleBtn?.addEventListener('click', () => {
      if (!details) return;
      const expanded = toggleBtn.getAttribute('aria-expanded') === 'true';
      toggleBtn.setAttribute('aria-expanded', expanded ? 'false' : 'true');
      details.hidden = expanded;
      toggleBtn.classList.toggle('is-open', !expanded);
    });
  };

  const getInventoryExpiryAlertRows = () => {
    const rows = [];
    Object.values(state.ingredientes).forEach((ingredient) => {
      const record = getRecord(ingredient.id);
      if (isInfiniteStockRecord(record)) return;
      const collect = (items, type) => {
        items.forEach((item) => {
          const sourceEntry = (Array.isArray(record.entries) ? record.entries : []).find((entry) => normalizeValue(entry.id) === normalizeValue(item.entryId));
          const availableKg = Number(getAvailableKg(sourceEntry || item).toFixed(4));
          rows.push({
            id: `${ingredient.id}::${item.entryId}`,
            ingredientId: ingredient.id,
            entryId: item.entryId,
            ingredientName: capitalize(ingredient.name),
            imageUrl: normalizeValue(ingredient.imageUrl),
            lotNumber: normalizeValue(item.lotNumber),
            expiryDate: normalizeValue(item.expiryDate),
            diffDays: Number(item.diffDays || 0),
            qty: Number(item.qty || 0),
            unit: normalizeValue(item.unit || record.stockUnit || ingredient.measure || 'kilos'),
            packageQty: item.packageQty,
            availableKg,
            expired: type === 'expired'
          });
        });
      };
      collect(getExpiredEntries(record), 'expired');
      collect(getExpiringSoonEntries(record), 'soon');
    });
    return rows.sort((a, b) => (a.expired === b.expired ? a.diffDays - b.diffDays : (a.expired ? -1 : 1)) || a.ingredientName.localeCompare(b.ingredientName, 'es'));
  };

  const inventoryExpiryWhenLabel = (row) => row.expired
    ? `Expirado hace ${Math.abs(row.diffDays)} dia(s)`
    : (row.diffDays === 0 ? 'Vence hoy' : `Vence en ${row.diffDays} dia(s)`);

  const askInventoryExpiryResolutionType = async (count = 1) => {
    const result = await openIosSwal({
      title: count > 1 ? 'Resolver vencidos seleccionados' : 'Resolver lote vencido',
      html: '<p>Elegi como queres resolver el stock vencido.</p><small>Se creara el movimiento en el historial del ingreso y se descontara el stock disponible.</small>',
      icon: 'warning',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'Venta en mostrador',
      denyButtonText: 'Decomisado',
      cancelButtonText: 'Cancelar',
      customClass: {
        popup: 'expiry-resolution-alert',
        confirmButton: 'ios-btn-success',
        denyButton: 'ios-btn-danger',
        cancelButton: 'ios-btn-secondary'
      }
    });
    if (result.isConfirmed) return 'sold_counter';
    if (result.isDenied) return 'decommissioned';
    return '';
  };

  const resolveInventoryExpiryRows = async (rows = [], resolutionType = '') => {
    const targets = (Array.isArray(rows) ? rows : []).filter((row) => row?.expired && normalizeValue(row.ingredientId) && normalizeValue(row.entryId));
    if (!targets.length || !normalizeValue(resolutionType)) return 0;
    state.inventoryExpiryExpanded = true;
    Swal.fire({
      title: 'Resolviendo vencidos...',
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Resolviendo"></sl-spinner></div>',
      allowOutsideClick: false,
      showConfirmButton: false,
      customClass: { popup: 'ios-alert ingredientes-alert ingredientes-saving-alert' }
    });
    let resolved = 0;
    let failureMessage = '';
    try {
      for (const row of targets) {
        await ensureInventoryRecordDetail(row.ingredientId);
        const record = getRecord(row.ingredientId);
        const entry = (Array.isArray(record.entries) ? record.entries : [])
          .find((item) => normalizeValue(item.id) === normalizeValue(row.entryId));
        const actualAvailableKg = getAvailableKg(entry);
        const result = await resolveExpiredEntryStock({
          ingredientId: row.ingredientId,
          entryId: row.entryId,
          resolutionType,
          qtyKg: actualAvailableKg
        });
        if (result?.ok) resolved += 1;
        else if (!failureMessage) failureMessage = normalizeValue(result?.message) || 'No se pudo resolver el lote vencido.';
      }
      state.activeFamilyId = 'all';
      state.activeStockStatus = 'all';
      state.search = '';
      if (nodes.searchInput) nodes.searchInput.value = '';
      await loadData();
      renderFamilies();
      renderStatusFilters();
      renderList();
      renderInventoryExpiryAlert();
      if (!resolved && failureMessage) {
        await openIosSwal({ title: 'No se pudo resolver', html: `<p>${escapeHtml(failureMessage)}</p>`, icon: 'error', confirmButtonText: 'Entendido' });
      }
      return resolved;
    } finally {
      if (Swal.isVisible()) Swal.close();
    }
  };

  const renderInventoryExpiryAlert = () => {
    if (!nodes.expiryAlert) return;
    if (state.periodMode) {
      nodes.expiryAlert.classList.add('d-none');
      nodes.expiryAlert.innerHTML = '';
      state.inventoryExpiryExpanded = false;
      return;
    }
    const rows = getInventoryExpiryAlertRows();
    if (!rows.length) {
      nodes.expiryAlert.classList.add('d-none');
      nodes.expiryAlert.innerHTML = '';
      state.inventoryExpiryExpanded = false;
      return;
    }
    const expiredRows = rows.filter((row) => row.expired);
    const soonRows = rows.filter((row) => !row.expired);
    const tone = expiredRows.length ? 'is-danger' : 'is-warning';
    const expanded = Boolean(state.inventoryExpiryExpanded);
    const title = expiredRows.length
      ? `${expiredRows.length} lote(s) de inventario vencido(s) con stock`
      : `${soonRows.length} lote(s) de inventario proximo(s) a vencer`;
    const rowHtml = rows.map((row) => `<div class="produccion-expiry-row ${row.expired ? 'is-expired' : 'is-soon'}">
      <sl-checkbox class="produccion-expiry-select" data-inventory-expiry-select="${escapeHtml(row.id)}" ${row.expired ? '' : 'disabled'}><span class="visually-hidden">Seleccionar lote</span></sl-checkbox>
      <span class="produccion-expiry-thumb">${row.imageUrl ? `<img src="${(window.ljThumb || String)(escapeHtml(row.imageUrl))}" alt="${escapeHtml(row.ingredientName)}">` : '<i class="fa-solid fa-carrot"></i>'}</span>
      <span class="produccion-expiry-info"><strong>${escapeHtml(row.ingredientName)}</strong><small>Lote ${escapeHtml(row.lotNumber || row.entryId)} · ${escapeHtml(inventoryExpiryWhenLabel(row))} · ${escapeHtml(formatIsoDateEs(row.expiryDate))}</small></span>
      <span class="produccion-expiry-qty">${escapeHtml(formatQtyUnit(row.qty, row.unit))}${row.packageQty ? ` x${row.packageQty}` : ''}</span>
      ${row.expired ? `<sl-button variant="danger" size="small" type="button" class="inventario-threshold-btn" data-inventory-expiry-resolve-one="${escapeHtml(row.id)}"><i slot="prefix" class="fa-solid fa-check"></i><span>Resolver</span></sl-button>` : ''}
    </div>`).join('');
    nodes.expiryAlert.classList.remove('d-none');
    nodes.expiryAlert.innerHTML = `<section class="produccion-expiry-alert-card ${tone} ${expanded ? 'is-expanded' : ''}" data-inventory-expiry-alert>
      <button type="button" class="lj-tile produccion-rne-expiry-alert ${tone} is-collapsible ${expanded ? 'is-open' : ''}" data-inventory-expiry-toggle aria-expanded="${expanded ? 'true' : 'false'}">
        <span class="produccion-rne-expiry-text"><sl-icon name="${expiredRows.length ? 'exclamation-octagon-fill' : 'exclamation-triangle-fill'}"></sl-icon><span>${escapeHtml(title)}</span></span>
        <span class="produccion-rne-expiry-collapse-meta"><strong>${rows.length}</strong><i class="fa-solid fa-chevron-${expanded ? 'up' : 'down'}" aria-hidden="true"></i></span>
      </button>
      <div class="produccion-expiry-alert-details" data-inventory-expiry-details ${expanded ? '' : 'hidden'}>
        <div class="produccion-expiry-toolbar">
          <sl-button variant="default" size="small" type="button" class="inventario-threshold-btn" data-inventory-expiry-config><i slot="prefix" class="fa-solid fa-sliders"></i><span>Configurar dias</span></sl-button>
          <sl-button variant="default" size="small" type="button" class="inventario-threshold-btn" data-inventory-expiry-select-all ${expiredRows.length ? '' : 'disabled'}><i slot="prefix" class="fa-regular fa-square-check"></i><span>Seleccionar vencidos</span></sl-button>
          <sl-button variant="danger" size="small" type="button" class="inventario-threshold-btn" data-inventory-expiry-resolve-selected ${expiredRows.length ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-list-check"></i><span>Resolver seleccionados</span></sl-button>
          <sl-button variant="danger" size="small" type="button" class="inventario-threshold-btn" data-inventory-expiry-resolve-all ${expiredRows.length ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-check-double"></i><span>Resolver todos</span></sl-button>
        </div>
        <div class="produccion-expiry-list">${rowHtml}</div>
      </div>
    </section>`;

    const toggle = nodes.expiryAlert.querySelector('[data-inventory-expiry-toggle]');
    const details = nodes.expiryAlert.querySelector('[data-inventory-expiry-details]');
    const cardEl = nodes.expiryAlert.querySelector('[data-inventory-expiry-alert]');
    toggle?.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const wasExpanded = toggle.getAttribute('aria-expanded') === 'true';
      const nextExpanded = !wasExpanded;
      state.inventoryExpiryExpanded = nextExpanded;
      toggle.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
      details.hidden = !nextExpanded;
      toggle.classList.toggle('is-open', nextExpanded);
      const icon = toggle.querySelector('.produccion-rne-expiry-collapse-meta i');
      icon?.classList.toggle('fa-chevron-down', !nextExpanded);
      icon?.classList.toggle('fa-chevron-up', nextExpanded);
      // Sólo mostramos el "card frame" alrededor cuando está expandido,
      // así colapsado el alert no parece un div dentro de otro div.
      cardEl?.classList.toggle('is-expanded', nextExpanded);
    });
    nodes.expiryAlert.querySelector('[data-inventory-expiry-config]')?.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openGlobalConfig();
    });
    nodes.expiryAlert.querySelector('[data-inventory-expiry-select-all]')?.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      state.inventoryExpiryExpanded = true;
      nodes.expiryAlert.querySelectorAll('sl-checkbox[data-inventory-expiry-select]').forEach((checkbox) => {
        if (!checkbox.disabled) checkbox.checked = true;
      });
    });
    const resolveRowsFromAlert = async (mode, id = '', sourceElement = nodes.expiryAlert) => {
      const latest = getInventoryExpiryAlertRows().filter((row) => row.expired);
      const scope = sourceElement?.closest?.('[data-inventory-expiry-alert]') || nodes.expiryAlert;
      const selected = new Set([...scope.querySelectorAll('sl-checkbox[data-inventory-expiry-select]')].filter((node) => node.checked).map((node) => normalizeValue(node.dataset.inventoryExpirySelect)));
      const targets = mode === 'all' ? latest : mode === 'one' ? latest.filter((row) => row.id === id) : latest.filter((row) => selected.has(row.id));
      if (!targets.length) {
        await openIosSwal({ title: 'Sin seleccion', html: '<p>Selecciona al menos un lote vencido para resolver.</p>', icon: 'info' });
        return;
      }
      const resolutionType = await askInventoryExpiryResolutionType(targets.length);
      if (!resolutionType) return;
      state.inventoryExpiryExpanded = true;
      await resolveInventoryExpiryRows(targets, resolutionType);
    };
    nodes.expiryAlert.querySelector('[data-inventory-expiry-resolve-selected]')?.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      resolveRowsFromAlert('selected', '', event.currentTarget);
    });
    nodes.expiryAlert.querySelector('[data-inventory-expiry-resolve-all]')?.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      resolveRowsFromAlert('all', '', event.currentTarget);
    });
    nodes.expiryAlert.querySelectorAll('[data-inventory-expiry-resolve-one]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        resolveRowsFromAlert('one', normalizeValue(button.dataset.inventoryExpiryResolveOne), event.currentTarget);
      });
    });
  };


  // Filtro de familias: select con contador (mismo patrón que "Grupos" en Recetas).
  const renderFamilies = () => {
    if (!nodes.families) return;
    if (state.periodMode) {
      nodes.families.innerHTML = '';
      nodes.families.hidden = true;
      return;
    }
    nodes.families.hidden = false;
    const families = Object.values(state.familias).sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    const ingredientCounts = Object.values(state.ingredientes).reduce((acc, item) => {
      const familyId = normalizeValue(item?.familyId);
      if (!familyId) return acc;
      acc[familyId] = Number(acc[familyId] || 0) + 1;
      return acc;
    }, {});
    const total = Object.keys(state.ingredientes).length;
    const optionValue = (raw) => (window.ljOptionValue ? window.ljOptionValue(raw) : raw);
    const options = [`<sl-option value="${optionValue('all')}">Todas las familias<span slot="suffix" class="recetas-chip-count">${total}</span></sl-option>`]
      .concat(families.map((family) => `<sl-option value="${optionValue(family.id)}">${escapeHtml(capitalize(family.name))}<span slot="suffix" class="recetas-chip-count">${Number(ingredientCounts[family.id] || 0)}</span></sl-option>`));
    nodes.families.innerHTML = `<sl-select class="recetas-group-select inventario-family-select" data-inv-family-select hoist aria-label="Filtrar por familia"><i slot="prefix" class="fa-solid fa-carrot"></i>${options.join('')}</sl-select>`;
    const select = nodes.families.querySelector('[data-inv-family-select]');
    const active = state.activeFamilyId !== 'all' && !state.familias?.[state.activeFamilyId] ? 'all' : state.activeFamilyId;
    if (window.ljSetSelectValue) window.ljSetSelectValue(select, active || 'all');
    else select.value = active || 'all';
  };

  // ---------- Maestro-detalle (lista + ficha), mismo patrón que Recetas ----------
  const INV_TONE_BY_STATUS = { 'status-empty': 'bad', 'status-low': 'warn', 'status-good': 'ok', 'status-never': 'neu', 'status-expired': 'bad' };

  // Datos de stock/vencimientos de un ingrediente para la fila y la ficha.
  const inventorySummaryFor = (item) => {
    const record = getRecord(item.id);
    const infiniteStock = isInfiniteStockRecord(record);
    const status = stockStatusFor(record, item.measure || 'kilos');
    const stockUnit = record.stockUnit || item.measure || 'kilos';
    const stockBase = Number(record.stockBase || toBase(record.stockKg || 0, stockUnit)) || 0;
    const stockQty = fromBase(stockBase, stockUnit);
    const thresholdQty = fromBase(currentThresholdFor(record, stockUnit), stockUnit);
    const packageSuffix = Number(record.packageQty) > 0 ? ` x${Number(record.packageQty)}` : '';
    const expiredRows = infiniteStock ? [] : getExpiredEntries(record);
    const expiringRows = infiniteStock ? [] : getExpiringSoonEntries(record);
    const expiredQty = fromBase(expiredRows.reduce((acc, entry) => acc + toBase(entry.qty, entry.unit), 0), stockUnit);
    const realQty = Math.max(0, stockQty - expiredQty);
    const hasExpiredStock = expiredQty > 0.0001;
    const allStockExpired = hasExpiredStock && realQty <= 0.0001;
    const effectiveStatus = allStockExpired
      ? { label: 'Stock vencido', className: 'status-expired' }
      : (hasExpiredStock ? { label: `${status.label} · con vencidos`, className: `${status.className} has-expired` } : status);
    const tone = infiniteStock ? 'ok' : (allStockExpired ? 'bad' : (INV_TONE_BY_STATUS[status.className] || 'neu'));
    const shortLabel = infiniteStock
      ? 'Infinito'
      : (allStockExpired ? 'Vencido' : ({ 'status-empty': 'Sin stock', 'status-low': 'Stock bajo', 'status-good': 'En stock', 'status-never': 'Sin ingresos' }[status.className] || status.label));
    // Los records de /inventario_index vienen sin lotes: sólo hay entries reales tras leer el detalle.
    const detailLoaded = Boolean(state.fullInventoryLoaded || state.inventoryDetailLoaded?.[item.id]);
    const entries = detailLoaded && Array.isArray(record.entries) ? record.entries : null;
    return { record, entries, detailLoaded, infiniteStock, status, effectiveStatus, stockUnit, stockQty, thresholdQty, packageSuffix, expiredRows, expiringRows, expiredQty, realQty, hasExpiredStock, tone, shortLabel, abbr: getMeasureAbbr(stockUnit) };
  };

  const invListRowHtml = (item, on) => {
    const info = inventorySummaryFor(item);
    const stockText = info.infiniteStock ? 'Stock infinito' : `${info.stockQty.toFixed(2)} ${info.abbr}${info.packageSuffix}`;
    const sub = [capitalize(item.familyName || 'Sin familia'), stockText].join(' · ');
    const expiredFlag = info.expiredRows.length && info.tone !== 'bad'
      ? '<span class="recetas-tag tone-bad" title="Tiene lotes vencidos con stock" aria-label="Tiene lotes vencidos con stock"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i></span>'
      : '';
    return `<button type="button" class="lj-tile recetas-item inv-md-item ${on ? 'is-active' : ''}" role="option" aria-selected="${on}" tabindex="${on ? 0 : -1}" data-inv-select="${escapeHtml(item.id)}">
        ${ingredientAvatar(item)}
        <span class="recetas-item-copy"><strong title="${escapeHtml(capitalize(item.name))}">${lotAnimalBadgeHtml(info.record)}${escapeHtml(capitalize(item.name))}</strong><small title="${escapeHtml(sub)}">${escapeHtml(sub)}</small></span>
        <span class="md-item-tags">${posSyncDe(item.id) ? `<span class="recetas-tag tone-pos" title="Sincronizado por POS: baja con las ventas reales del local">${POS_LOGO}POS</span>` : ''}<span class="recetas-tag tone-${info.tone}">${escapeHtml(info.shortLabel)}</span>${expiredFlag}</span>
      </button>`;
  };

  const invNextExpiry = (info) => {
    const entries = info.entries || [];
    const candidates = entries.length
      ? entries
        .filter((entry) => !isEntryNoPerecedero(entry) && getAvailableQty(entry) > 0 && normalizeIsoDate(entry.expiryDate))
        .map((entry) => normalizeIsoDate(entry.expiryDate))
      : [...info.expiredRows, ...info.expiringRows].map((row) => normalizeIsoDate(row.expiryDate)).filter(Boolean);
    if (!candidates.length) return { value: '-', note: entries.length ? 'Sin lotes perecederos' : '', tone: 'neu' };
    const next = candidates.sort()[0];
    const todayIso = getArgentinaIsoDate();
    const diff = Math.round((new Date(`${next}T00:00:00`).getTime() - new Date(`${todayIso}T00:00:00`).getTime()) / 86400000);
    const tone = diff < 0 ? 'bad' : (diff <= currentExpiringDaysFor(info.record) ? 'warn' : 'ok');
    const note = diff < 0 ? `Venció hace ${Math.abs(diff)} día(s)` : (diff === 0 ? 'Vence hoy' : `En ${diff} día(s)`);
    return { value: formatIsoDateEs(next), note, tone };
  };

  const invLotsTableHtml = (info) => {
    const entries = info.entries;
    if (!entries) return '<p class="recetas-detail-empty-text inv-md-loading-lots"><sl-spinner aria-label="Cargando lotes"></sl-spinner><span>Cargando lotes...</span></p>';
    const rows = entries
      .filter((entry) => getAvailableQty(entry) > 0.0001)
      .sort((a, b) => String(normalizeIsoDate(a.expiryDate) || '9999').localeCompare(String(normalizeIsoDate(b.expiryDate) || '9999')));
    if (!rows.length) return '<p class="recetas-detail-empty-text">No hay lotes con stock disponible.</p>';
    const todayIso = getArgentinaIsoDate();
    return `<div class="recetas-detail-table-wrap inv-md-table-wrap"><table class="recetas-detail-table">
      <thead><tr><th>Ingreso</th><th>Lote</th><th>Proveedor</th><th class="is-num">Disponible</th><th>Vencimiento</th></tr></thead>
      <tbody>${rows.map((entry) => {
        const expiry = normalizeIsoDate(entry.expiryDate);
        const noPer = isEntryNoPerecedero(entry);
        const expired = !noPer && expiry && expiry < todayIso;
        const frozen = Boolean(entry.isFrozen || entry.frozen);
        const expiryCell = noPer
          ? '<span class="recetas-tag tone-neu">No perecedero</span>'
          : `${escapeHtml(expiry ? formatIsoDateEs(expiry) : '-')}${expired ? ' <span class="recetas-tag tone-bad">Vencido</span>' : ''}${frozen ? ' <span class="recetas-tag tone-info"><sl-icon name="snow2"></sl-icon>Congelado</span>' : ''}`;
        return `<tr class="${expired ? 'is-expired' : ''}">
          <td>${escapeHtml(formatIsoDateEs(normalizeIsoDate(entry.entryDate)) || '-')}</td>
          <td>${escapeHtml(normalizeValue(entry.lotNumber) || normalizeValue(entry.invoiceNumber) || '-')}</td>
          <td>${escapeHtml(providerLabel(entry.provider) || '-')}</td>
          <td class="is-num">${escapeHtml(formatQtyUnit(getAvailableQty(entry), entry.unit))}</td>
          <td>${expiryCell}</td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
  };

  const invDetailNode = () => nodes.list?.querySelector('.inv-md-detail');
  const invListNode = () => nodes.list?.querySelector('.inv-md-list');
  const isInvMobileLayout = () => window.matchMedia('(max-width: 767.98px)').matches;
  const setInvDetailOpen = (open) => {
    state.invDetailOpen = Boolean(open);
    nodes.list?.classList.toggle('is-detail-open', state.invDetailOpen);
  };

  const renderInvDetail = (item) => {
    const host = invDetailNode();
    if (!host) return;
    if (!item) {
      host.innerHTML = '<div class="recetas-detail-empty"><i class="fa-solid fa-boxes-stacked" aria-hidden="true"></i><p>Elegí un ingrediente de la lista para ver su stock.</p></div>';
      return;
    }
    const info = inventorySummaryFor(item);
    const thresholdMode = normalizeValue(info.record.lowThresholdMode) === 'custom' ? 'personalizado' : 'global';
    const next = invNextExpiry(info);
    const { entries } = info;
    const lotsWithStock = entries ? entries.filter((entry) => getAvailableQty(entry) > 0.0001).length : null;
    const stockTone = info.stockQty <= 0.0001 ? 'bad' : (info.status.className === 'status-low' ? 'warn' : 'ok');
    const stockValue = `${info.hasExpiredStock ? `<s>${info.stockQty.toFixed(2)}</s>` : info.stockQty.toFixed(2)} ${escapeHtml(info.abbr)}${escapeHtml(info.packageSuffix)}`;
    const stockKpi = info.infiniteStock
      ? '<b class="tone-ok">Infinito</b><small>Sin control manual</small>'
      : `<b class="tone-${stockTone}">${stockValue}</b>${info.hasExpiredStock ? `<small>Real ${info.realQty.toFixed(2)} ${escapeHtml(info.abbr)} sin vencidos</small>` : ''}`;
    const expiredCount = info.expiredRows.length;
    const expiredBanner = expiredCount
      ? `<div class="inventario-card-expired-banner inv-md-expired"><div class="inventario-card-expired-banner-text"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i><span><strong>${expiredCount}</strong> lote${expiredCount === 1 ? '' : 's'} vencido${expiredCount === 1 ? '' : 's'} con stock (${info.expiredQty.toFixed(2)} ${escapeHtml(info.abbr)})</span></div><sl-button variant="danger" size="small" type="button" data-inventario-resolve-expired="${item.id}"><i slot="prefix" class="fa-solid fa-check"></i>Resolver vencidos</sl-button></div>`
      : '';
    const soonRows = info.expiringRows;
    const soonHtml = soonRows.length
      ? `<section class="recetas-detail-section">
        <h6 class="recetas-detail-title"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i>Por vencer</h6>
        <div class="inventario-expiring-list">${soonRows.map((entry) => `<p class="inventario-expiring-line is-soon"><strong>${escapeHtml(formatQtyUnit(entry.qty, entry.unit))}${entry.packageQty ? ` x${entry.packageQty}` : ''}</strong><span>Vence en ${entry.diffDays} día(s)${entry.lotNumber ? ` · lote ${escapeHtml(entry.lotNumber)}` : ''}${entry.expiryDate ? ` · ${escapeHtml(formatIsoDateEs(entry.expiryDate))}` : ''}</span></p>`).join('')}</div>
      </section>`
      : '';
    host.innerHTML = `
      <div class="recetas-detail-mobilebar">
        <sl-button variant="default" size="small" type="button" data-inv-detail-back><i slot="prefix" class="fa-solid fa-arrow-left"></i>Volver</sl-button>
      </div>
      <header class="recetas-detail-head">
        <span class="inv-md-avatar-lg">${ingredientAvatar(item)}</span>
        <div class="recetas-detail-titles">
          <h6 class="recetas-detail-name">${escapeHtml(capitalize(item.name))}</h6>
          <p class="recetas-detail-group"><i class="fa-solid fa-carrot" aria-hidden="true"></i>${escapeHtml(capitalize(item.familyName || 'Sin familia'))} · ${escapeHtml(getMeasureLabel(item.measure || 'kilos'))}</p>
          <p class="inv-md-chips">
            <span class="recetas-tag tone-${info.tone}">${escapeHtml(info.effectiveStatus.label)}</span>
            ${posSyncDe(item.id) ? `<span class="recetas-tag tone-pos">${POS_LOGO}Sincronizado por POS</span>` : ''}
            ${recordHasFrozenEntries(info.record) ? '<span class="recetas-tag tone-info" title="Tiene lotes congelados"><sl-icon name="snow2"></sl-icon>Congelado</span>' : ''}
          </p>
        </div>
        <div class="recetas-detail-tools">
          <sl-button variant="success" size="small" type="button" data-inventario-open-editor="${item.id}" ${info.infiniteStock ? 'disabled title="Stock infinito sin carga manual"' : ''}><i slot="prefix" class="fa-solid fa-plus"></i>Ingresar stock</sl-button>
          ${state.inventario?.config?.adobos?.[item.id] ? `<sl-button variant="primary" size="small" type="button" data-preparar-batch="${item.id}"><i slot="prefix" class="fa-solid fa-mortar-pestle"></i>Preparar batch</sl-button>` : ''}
          <sl-button variant="default" size="small" type="button" data-inventario-open-editor="${item.id}"><i slot="prefix" class="fa-regular fa-eye"></i>Historial</sl-button>
          <sl-button variant="default" size="small" type="button" class="lj-icon-btn" data-inventario-config-item="${item.id}" title="Configurar umbral" aria-label="Configurar umbral"><i class="fa-solid fa-sliders"></i></sl-button>
        </div>
      </header>

      <div class="recetas-kpis">
        <div class="recetas-kpi"><span>Stock disponible</span>${stockKpi}</div>
        <div class="recetas-kpi"><span>Umbral ${thresholdMode}</span><b>${info.infiniteStock ? '-' : `${info.thresholdQty.toFixed(2)} ${escapeHtml(info.abbr)}`}</b></div>
        <div class="recetas-kpi"><span>Lotes con stock</span><b>${lotsWithStock == null ? '-' : lotsWithStock}</b><small>${Number(entries ? entries.length : (info.record.entriesCount || 0))} ingreso(s) en total</small></div>
        <div class="recetas-kpi"><span>Próximo vencimiento</span><b class="tone-${next.tone}">${escapeHtml(next.value)}</b>${next.note ? `<small>${escapeHtml(next.note)}</small>` : ''}</div>
      </div>

      ${posDetalleHtml(item, info)}
      ${expiredBanner}
      ${info.infiniteStock ? infiniteStockNoticeHtml() : ''}
      ${soonHtml}

      ${info.infiniteStock ? '' : `<section class="recetas-detail-section">
        <h6 class="recetas-detail-title"><i class="fa-solid fa-boxes-stacked" aria-hidden="true"></i>Lotes con stock</h6>
        ${invLotsTableHtml(info)}
      </section>`}

      ${item.description ? `<section class="recetas-detail-section">
        <h6 class="recetas-detail-title"><i class="fa-solid fa-align-left" aria-hidden="true"></i>Descripción</h6>
        <p class="recetas-detail-text">${escapeHtml(sentenceCase(item.description))}</p>
      </section>` : ''}`;
    initThumbLoading(host);
    // La lista viene "lite" (sin lotes): traemos sólo el detalle de este ingrediente.
    if (!entries && !info.infiniteStock) {
      const id = item.id;
      ensureInventoryRecordDetail(id).then(() => {
        if (state.invSelectedId !== id || state.view !== 'list') return;
        if (!state.inventoryDetailLoaded[id]) state.inventoryDetailLoaded[id] = true;
        renderInvDetail(state.ingredientes[id]);
        const row = invListNode()?.querySelector(`[data-inv-select="${CSS.escape(id)}"]`);
        if (row) {
          row.outerHTML = invListRowHtml(state.ingredientes[id], true);
          initThumbLoading(invListNode() || document);
        }
      });
    }
  };

  const selectInvItem = (ingredientId, options = {}) => {
    const id = normalizeValue(ingredientId);
    if (!id || !state.ingredientes[id]) return;
    state.invSelectedId = id;
    invListNode()?.querySelectorAll('[data-inv-select]').forEach((node) => {
      const on = node.dataset.invSelect === id;
      node.classList.toggle('is-active', on);
      node.setAttribute('aria-selected', on ? 'true' : 'false');
      node.tabIndex = on ? 0 : -1;
    });
    renderInvDetail(state.ingredientes[id]);
    invDetailNode()?.scrollTo?.({ top: 0 });
    if (options.openDetail && isInvMobileLayout()) {
      setInvDetailOpen(true);
      LJModal.body(inventarioModal)?.scrollTo({ top: 0 });
    }
    if (options.focus) invListNode()?.querySelector(`[data-inv-select="${CSS.escape(id)}"]`)?.focus();
  };

  const renderList = () => {
    renderStatusFilters();
    renderAutoEgresoFilters();
    renderProviderRneAlert();
    renderInventoryExpiryAlert();
    const items = filteredIngredients();
    let visibleItems = items;
    let helperHtml = '';
    if (!items.length && state.search) {
      const outsideMatches = Object.values(state.ingredientes).filter((item) => {
        const text = [item.name, item.description, item.familyName, item.measure].map(normalizeLower).join(' ');
        return text.includes(state.search);
      });
      if (outsideMatches.length) {
        visibleItems = outsideMatches.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
        helperHtml = '<div class="recetas-list-helper"><p>No hay resultados con los filtros actuales.</p><sl-button variant="default" size="small" type="button" data-inv-search-all><sl-icon slot="prefix" name="lightning-charge"></sl-icon>Buscar en toda la base</sl-button><small>Coincidencias <strong>fuera del filtro</strong> seleccionado</small></div>';
      }
    }
    if (!nodes.list.querySelector('.inv-md-list')) {
      nodes.list.innerHTML = '<div class="recetas-list inv-md-list" role="listbox" aria-label="Ingredientes del inventario"></div><section class="recetas-detail inv-md-detail" aria-live="polite"></section>';
    }
    const listNode = invListNode();
    if (!visibleItems.length) {
      listNode.innerHTML = '<div class="recetas-list-empty">No encontramos ingredientes con ese filtro.</div>';
      state.invSelectedId = '';
      setInvDetailOpen(false);
      renderInvDetail(null);
      if (state.periodMode) renderGlobalPeriodTable();
      return;
    }
    if (!visibleItems.some((item) => item.id === state.invSelectedId)) {
      state.invSelectedId = visibleItems[0].id;
      setInvDetailOpen(false);
    }
    listNode.innerHTML = helperHtml + visibleItems.map((item) => invListRowHtml(item, item.id === state.invSelectedId)).join('');
    initThumbLoading(listNode);
    setInvDetailOpen(state.invDetailOpen);
    renderInvDetail(state.ingredientes[state.invSelectedId]);
    if (state.periodMode) renderGlobalPeriodTable();
  };

  const parseRangeValue = (value) => {
    const raw = normalizeValue(value);
    if (!raw) return { from: '', to: '' };
    const parts = raw.split(/\s+to\s+|\s+a\s+/i).map((item) => normalizeValue(item));
    return {
      from: parts[0] || '',
      to: parts[1] || parts[0] || ''
    };
  };

  const getDefaultRangeDates = (value) => {
    const { from, to } = parseRangeValue(value);
    if (from && to) return [from, to];
    if (from) return [from];
    return null;
  };

  const getGlobalFilteredEntries = (ignoreRange = false) => {
    const range = parseRangeValue(state.dashboardDateRange);
    const rows = [];
    Object.values(state.ingredientes).forEach((ingredient) => {
      const record = getRecord(ingredient.id);
      periodEntriesFor(ingredient.id).forEach((entry) => {
        if (!ignoreRange && (range.from || range.to) && !inDateRange(entry.entryDate, range.from, range.to)) return;
        rows.push({
          ingredientId: ingredient.id,
          ingredientName: capitalize(ingredient.name),
          ingredientDescription: sentenceCase(ingredient.description || 'Sin descripción'),
          ingredientImageUrl: ingredient.imageUrl || '',
          entryDate: entry.entryDate || '-',
          entryDateTime: formatEntryDateTime(entry.entryDate, entry.createdAt),
          createdAt: entry.createdAt,
          expiryDate: entry.expiryDate || '',
          noPerecedero: Boolean(entry.noPerecedero),
          usoInternoEmpresa: Boolean(entry.usoInternoEmpresa),
          isFrozen: Boolean(entry.isFrozen || entry.frozen),
          frozenAt: normalizeValue(entry.frozenAt) || '',
          qtyKg: Number(entry.qtyKg || 0),
          qty: Number(entry.qty || 0),
          availableKg: getAvailableKg(entry),
          availableQty: getAvailableQty(entry),
          packageQty: Number(entry.packageQty || record.packageQty || 0) || null,
          productionUsage: getEntryUsages(entry),
          entryId: entry.id,
          unit: entry.unit || '',
          invoiceNumber: entry.invoiceNumber || '-',
          remitoNumber: normalizeValue(entry.remitoNumber),
          lotNumber: normalizeValue(entry.lotNumber),
          customLot: normalizeValue(entry.customLot),
          provider: providerLabel(entry.provider),
          invoiceImageUrls: entryImageUrls(entry),
          invoiceImageUrl: entryImageUrls(entry)[0] || '',
          expiryResolutions: Array.isArray(entry.expiryResolutions) ? entry.expiryResolutions : [],
          expiryResolutionStatus: normalizeValue(entry.expiryResolutionStatus),
          status: normalizeValue(entry.status),
          lotModo: normalizeValue(entry.lotModo),
          destino: normalizeValue(entry.destino),
          ventaLocal: Boolean(entry.ventaLocal),
          ptNumero: normalizeValue(entry.ptNumero),
          ptSolicitud: normalizeValue(entry.ptSolicitud),
          ptFileUrls: Array.isArray(entry.ptFileUrls) ? entry.ptFileUrls.filter(Boolean) : [],
          lotCriterio: normalizeValue(entry.lotCriterio),
          loteElaborador: normalizeValue(entry.loteElaborador),
          tropa: normalizeValue(entry.tropa),
          faenaFecha: normalizeValue(entry.faenaFecha),
          vtoCriterio: normalizeValue(entry.vtoCriterio),
          lotNota: normalizeValue(entry.lotNota),
          despostadoDe: entry.despostadoDe || null,
          esBatch: Boolean(entry.batchDe) || /batch de adobo/i.test(String(entry.provider || '')),
          isLite: Boolean(entry.__lite),
          liteUsageCount: entry.__lite ? Number(entry.__usageCount || 0) : 0
        });
      });
    });
    return rows.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
  };

  const getDayKgMap = (entries) => entries.reduce((acc, entry) => {
    const key = String(entry.entryDate || '');
    acc[key] = Number(acc[key] || 0) + (Number(entry.qtyKg) || 0);
    return acc;
  }, {});

  const getDaySummaryMap = (entries) => entries.reduce((acc, entry) => {
    const key = String(entry.entryDate || '');
    if (!key) return acc;
    acc[key] = acc[key] || { kg: 0, units: 0 };
    const meta = getUnitMeta(entry.unit);
    if (meta.category === 'peso') {
      acc[key].kg += Number(entry.qtyKg || 0);
    } else {
      acc[key].units += Number(entry.qty || 0);
    }
    return acc;
  }, {});

  const formatUsageAmount = (kilosUsed) => {
    const kg = Number(kilosUsed || 0);
    if (!Number.isFinite(kg) || kg <= 0) return '0.00 kilos';
    if (kg >= 1) return `${kg.toFixed(2)} kilos`;
    const grams = kg * 1000;
    if (grams >= 1) return `${grams.toFixed(2)} gramos`;
    return `${(grams * 1000).toFixed(2)} mg`;
  };
  const formatRawUsageAmount = (qty, unit) => {
    const amount = Number(qty || 0);
    const normalizedUnit = normalizeValue(unit).toLowerCase();
    if (!Number.isFinite(amount) || amount <= 0 || !normalizedUnit) return '';
    if (['kg', 'kilo', 'kilos', 'kilogramo', 'kilogramos'].includes(normalizedUnit)) return `${amount.toFixed(3)} kilos`;
    if (['g', 'gr', 'gramo', 'gramos'].includes(normalizedUnit)) return `${amount.toFixed(2)} gramos`;
    if (['mg', 'miligramo', 'miligramos'].includes(normalizedUnit)) return `${amount.toFixed(2)} mg`;
    if (['l', 'lt', 'litro', 'litros'].includes(normalizedUnit)) return `${amount.toFixed(3)} litros`;
    if (['ml', 'mililitro', 'mililitros', 'cc'].includes(normalizedUnit)) return `${amount.toFixed(2)} ml`;
    return `${amount.toFixed(2)} ${normalizedUnit}`;
  };

  // Filas de detalle (consumos y resolución) de un ingreso de la tabla por período. Se generan sólo
  // al expandir esa fila: abrir/cerrar no redibuja la tabla entera.
  const buildGlobalDetailHtml = (row, traces = getEntryTraceRows(row), resolutionRow = getEntryResolutionRowData(row)) => {
    const traceHtml = traces.map((trace) => `
      <div class="inv-mov ${getTraceRowClass(trace)}" data-global-detail-of="${escapeHtml(row.entryId)}">
        <span class="inv-mov-fecha"><img src="./IMG/Octicons-git-merge.svg" alt="" class="inventario-trace-icon">${escapeHtml(formatDateTime(trace.createdAt))}</span>
        <span class="inv-mov-tipo">${getTraceTypeLabelHtml(trace)}</span>
        <span class="inv-mov-kg">-${trace.displayAmount || formatUsageAmount(trace.kilosUsed)}</span>
        <span class="inv-mov-lote"><small>Lote</small>${escapeHtml(trace.ingredientLot)}</span>
        <span class="inv-mov-ref">${escapeHtml((trace.internalUse || isAutoGeneratedCounterTrace(trace)) ? row.provider : trace.productionId)}</span>
        <span class="inv-mov-acc">${traceActionHtml(trace)}</span>
      </div>`).join('');
    const resolutionHtml = resolutionRow ? `<div class="inv-mov inventario-resolution-row" data-global-detail-of="${escapeHtml(row.entryId)}">
        <span class="inv-mov-fecha"><img src="./IMG/Octicons-git-merge.svg" alt="" class="inventario-trace-icon">${escapeHtml(formatDateTime(resolutionRow.at))}</span>
        <span class="inv-mov-tipo"><span class="inventario-resolution-badge">${escapeHtml(resolutionRow.badge)}</span></span>
        <span class="inv-mov-kg">-${resolutionRow.resolvedKg.toFixed(2)} kilos <small class="inventario-available-line is-zero">disp. ${resolutionRow.availableKg.toFixed(3)} kg</small></span>
        <span class="inv-mov-lote"><small>Lote</small>${escapeHtml(row.lotNumber || '-')}</span>
        <span class="inv-mov-ref">${escapeHtml(row.provider)}</span>
        <span class="inv-mov-acc"><span class="recetas-tag tone-neu">Sin trazabilidad</span></span>
      </div>` : '';
    return resolutionHtml + traceHtml;
  };

  const renderGlobalPeriodTable = () => {
    if (!nodes.globalTableWrap) return;
    const rows = getGlobalFilteredEntries();
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    state.globalTablePage = Math.min(Math.max(1, state.globalTablePage), pages);
    const start = (state.globalTablePage - 1) * PAGE_SIZE;
    const pageRows = rows.slice(start, start + PAGE_SIZE);
    state.globalPageRowsById = Object.fromEntries(pageRows.map((row) => [row.entryId, row]));
    const canCollapse = pageRows.some((row) => hasEntryDetailRows(row) && state.globalEntryCollapse[row.entryId] === false);
    const canExpand = pageRows.some((row) => hasEntryDetailRows(row) && state.globalEntryCollapse[row.entryId] !== false);

    const htmlRows = pageRows.length ? pageRows.map((row, index) => {
      const traces = getEntryTraceRows(row);
      const isCollapsed = state.globalEntryCollapse[row.entryId] !== false;
      const expiryMeta = getEntryExpiryMeta(row);
      const isExpiredAvailable = expiryMeta.isExpired;
      const resolutionMeta = getEntryResolutionMeta(row);
      const resolutionLabel = resolutionMeta.badge;
      const resolutionRow = getEntryResolutionRowData(row);
      const expiredQtyClass = isExpiredAvailable ? 'inventario-expired-strike' : '';
      const detailHtml = (!isCollapsed && row.isLite && row.liteUsageCount)
        ? `<div class="inv-mov is-cargando" data-global-detail-of="${escapeHtml(row.entryId)}"><sl-spinner style="font-size:14px;vertical-align:-2px"></sl-spinner> Cargando consumos…</div>`
        : ((!isCollapsed && (traces.length || resolutionRow)) ? buildGlobalDetailHtml(row, traces, resolutionRow) : '');
      const availableClass = Number(row.availableQty || 0) <= 0 ? 'is-zero' : '';
      const record = { ...getRecord(row.ingredientId), ingredientId: row.ingredientId };
      const ingrediente = state.ingredientes[row.ingredientId] || {};
      const tonos = [isEntryFrozen(row) ? 'is-frozen' : '', isExpiredAvailable ? 'is-expired' : '', resolutionLabel ? 'is-resolved' : '', getExpiryBadgeHtml(row).includes('is-danger') ? 'is-danger' : ''].filter(Boolean).join(' ');
      const entry = { ...row, id: row.entryId };
      // Misma tarjeta de dos filas que el historial del producto, con el producto en la primera fila.
      return `<article class="inv-ing-card ${tonos}" data-global-row="${escapeHtml(row.entryId)}">
        <div class="inv-ing-fila is-top is-global">
          <div class="inv-ing-dato is-fecha"><span class="inv-ing-etq">Ingreso</span><b>${escapeHtml(row.entryDateTime)}</b>${getExpiryBadgeHtml(row) ? `<span>${getExpiryBadgeHtml(row)}</span>` : ''}${isEntryFrozen(row) ? `<span class="inventario-frozen-meta">${frozenBadgeHtml(row)}</span>` : ''}</div>
          <div class="inv-ing-dato is-prod"><span class="inv-ing-etq">Producto</span><span class="inv-ing-prod">${ingrediente.imageUrl ? `<img src="${(window.ljThumb || String)(escapeHtml(ingrediente.imageUrl))}" alt="" loading="lazy">` : '<i class="fa-solid fa-box"></i>'}<b>${escapeHtml(row.ingredientName)}</b></span></div>
          <div class="inv-ing-dato is-vence"><span class="inv-ing-etq">Vence</span><b>${escapeHtml(formatExpiryForUi(row))}</b>${vtoCriterioHtml(row.vtoCriterio)}</div>
          <div class="inv-ing-dato is-cant"><span class="inv-ing-etq">Cantidad</span><b class="inv-qty ${expiredQtyClass}">${Number(row.qty || 0).toFixed(2)} ${escapeHtml(row.unit || '')}</b><span class="inventario-available-line ${availableClass} ${expiredQtyClass}">disp. ${Number(row.availableQty || 0).toFixed(2)} ${escapeHtml(getMeasureAbbr(row.unit || ''))}${row.packageQty ? ` x${row.packageQty}` : ''}</span></div>
          <div class="inv-ing-dato is-prov"><span class="inv-ing-etq">Proveedor</span><b>${escapeHtml(row.provider)}</b></div>
          <div class="inventario-entry-actions inv-ing-acciones">${(traces.length || resolutionRow || row.liteUsageCount) ? `<sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-icon-only-btn" data-toggle-global-collapse="${row.entryId}" aria-label="Ver movimientos" title="Ver movimientos"><i class="fa-solid ${isCollapsed ? 'fa-chevron-down' : 'fa-chevron-up'}"></i></sl-button>` : ''}</div>
        </div>
        <div class="inv-ing-fila is-bottom">
          <div class="inv-ing-doc"><span class="inv-ing-etq"><i class="fa-regular fa-file-lines"></i> Factura</span>${entryFacturaCellHtml({ ...entry, invoiceNumber: entry.invoiceNumber === '-' ? '' : entry.invoiceNumber }, { global: true })}</div>
          <div class="inv-ing-doc is-lote"><span class="inv-ing-etq"><i class="fa-solid fa-barcode"></i> Lote <span class="inv-th-ayuda">pasá el mouse: criterio y armado</span></span>${entryLotCellHtml(entry, record)}</div>
          <div class="inv-ing-doc"><span class="inv-ing-etq"><i class="fa-solid fa-file-shield"></i> PT / Cert. sanitario</span>${entryPtCellHtml(entry, { global: true })}</div>
        </div>
        <div class="inv-ing-movs${detailHtml ? '' : ' is-vacio'}">${detailHtml}</div>
      </article>`;
    }).join('') : '<p class="inv-ing-vacio">Sin ingresos en ese rango.</p>';

    nodes.globalTableWrap.innerHTML = `
      <div class="inventario-print-row mb-2 inventario-trace-toolbar toolbar-scroll-x">
        <sl-button variant="default" size="small" type="button" class="inventario-threshold-btn" id="inventarioGlobalCollapseAllRowsBtn" ${canCollapse ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-compress"></i><span>Colapsar todo</span></sl-button>
        <sl-button variant="default" size="small" type="button" class="inventario-threshold-btn" id="inventarioGlobalExpandAllRowsBtn" ${canExpand ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-expand"></i><span>Descolapsar todo</span></sl-button>
      </div>
      <div class="inv-ing-lista inventario-global-table">${htmlRows}</div>
      <div class="inventario-pagination enhanced">
        <sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-global-page="prev" ${state.globalTablePage <= 1 ? 'disabled' : ''} aria-label="Página anterior" title="Página anterior"><i class="fa-solid fa-chevron-left"></i></sl-button>
        <span>Página ${state.globalTablePage} de ${pages}</span>
        <sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-global-page="next" ${state.globalTablePage >= pages ? 'disabled' : ''} aria-label="Página siguiente" title="Página siguiente"><i class="fa-solid fa-chevron-right"></i></sl-button>
      </div>`;
    const pendingDetail = pageRows.filter((row) => row.isLite && row.liteUsageCount && state.globalEntryCollapse[row.entryId] === false);
    if (pendingDetail.length) loadPeriodDetailsFor(pendingDetail.map((row) => row.ingredientId));
  };

  const openGlobalConfig = async () => {
    const result = await openIosSwal({
      title: 'Configuración global de inventario',
      html: `
        <div class="text-start">
          <label class="lj-label" for="globalLowThresholdInput">Umbral global de stock bajo (kg)</label>
          <sl-input id="globalLowThresholdInput" class="swal2-input" type="number" min="0" step="0.01" value="${state.inventario.config.globalLowThresholdKg}"></sl-input>
          <label class="lj-label mt-2" for="globalLowThresholdUnitInput">Umbral global de stock bajo (unidades)</label>
          <sl-input id="globalLowThresholdUnitInput" class="swal2-input" type="number" min="0" step="0.01" value="${state.inventario.config.globalLowThresholdUnits ?? DEFAULT_LOW_THRESHOLD}"></sl-input>
          <label class="lj-label mt-2" for="globalExpiringSoonInput">Días para considerar “próximo a caducar”</label>
          <sl-input id="globalExpiringSoonInput" class="swal2-input" type="number" min="0" step="1" value="${state.inventario.config.expiringSoonDays}"></sl-input>
        </div>`,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      preConfirm: () => {
        const low = parseNumber(document.getElementById('globalLowThresholdInput')?.value);
        const lowUnits = parseNumber(document.getElementById('globalLowThresholdUnitInput')?.value);
        const days = parseInt(document.getElementById('globalExpiringSoonInput')?.value || '', 10);
        if (!Number.isFinite(low) || low < 0) {
          Swal.showValidationMessage('Ingresá un umbral válido.');
          return false;
        }
        if (!Number.isFinite(days) || days < 0) {
          Swal.showValidationMessage('Ingresá días válidos (0 o más).');
          return false;
        }
        if (!Number.isFinite(lowUnits) || lowUnits < 0) {
          Swal.showValidationMessage('Ingresá un umbral válido para unidades.');
          return false;
        }
        return { low: Number(low.toFixed(2)), lowUnits: Number(lowUnits.toFixed(2)), days };
      }
    });
    if (!result.isConfirmed) return;
    state.inventario.config.globalLowThresholdKg = result.value.low;
    state.inventario.config.globalLowThresholdUnits = result.value.lowUnits;
    state.inventario.config.expiringSoonDays = result.value.days;
    await persistInventario({ configOnly: true });
    renderList();
  };

  const openProductThresholdConfig = async (ingredientId) => {
    const record = getRecord(ingredientId);
    const unit = record.stockUnit || state.ingredientes[ingredientId]?.measure || 'kilos';
    const unitAbbr = getMeasureAbbr(unit);
    const currentLocal = Number.isFinite(Number(record.lowThresholdBase))
      ? fromBase(Number(record.lowThresholdBase), unit)
      : record.lowThresholdKg;
    const result = await openIosSwal({
      title: 'Umbral por producto',
      html: `
        <div class="text-start">
          <label class="lj-label">Id unico de ingrediente</label>
          <div class="inventario-inline-field">
            <sl-input id="itemIngredientIdInput" value="${escapeHtml(ingredientId)}" readonly></sl-input>
            <sl-button variant="default" id="copyIngredientIdBtn" type="button" class="inventario-threshold-btn"><i slot="prefix" class="fa-regular fa-copy"></i><span>Copiar</span></sl-button>
          </div>
          <label class="lj-label mt-2" for="itemLowThresholdInput">Umbral de stock (${escapeHtml(unitAbbr)})</label>
          <sl-input id="itemLowThresholdInput" class="swal2-input" type="number" min="0" step="0.01" value="${currentLocal ?? ''}" placeholder="Vacío = usar global"></sl-input>
          <label class="lj-label mt-2" for="itemExpiringSoonInput">Próximo a caducar (días)</label>
          <sl-input id="itemExpiringSoonInput" class="swal2-input" type="number" min="0" step="1" value="${record.expiringSoonDays ?? ''}" placeholder="Vacío = usar global"></sl-input>
        </div>`,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        document.getElementById('copyIngredientIdBtn')?.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(String(ingredientId || ''));
          } catch (_error) {
            const input = document.getElementById('itemIngredientIdInput');
            input?.focus();
            input?.select?.();
            document.execCommand('copy');
          }
        });
      },
      preConfirm: () => {
        const lowRaw = normalizeValue(document.getElementById('itemLowThresholdInput')?.value);
        const daysRaw = normalizeValue(document.getElementById('itemExpiringSoonInput')?.value);

        let low = null;
        if (lowRaw) {
          low = parseNumber(lowRaw);
          if (!Number.isFinite(low) || low < 0) {
            Swal.showValidationMessage('Ingresá un umbral de stock válido.');
            return false;
          }
          low = Number(low.toFixed(2));
        }

        let days = null;
        if (daysRaw) {
          days = Number.parseInt(daysRaw, 10);
          if (!Number.isFinite(days) || days < 0) {
            Swal.showValidationMessage('Ingresá días válidos (0 o más).');
            return false;
          }
        }

        return { low, days };
      }
    });
    if (!result.isConfirmed) return;
    const next = getRecord(ingredientId);
    next.lowThresholdKg = null;
    next.lowThresholdBase = result.value.low == null ? null : Number(toBase(result.value.low, unit).toFixed(6));
    next.lowThresholdMode = result.value.low == null ? 'global' : 'custom';
    next.expiringSoonDays = result.value.days;
    state.inventario.items[ingredientId] = next;
    if (!(await persistOrAlert({ itemIds: [ingredientId] }))) return;
    renderList();

    if (state.selectedIngredientId === ingredientId && state.view === 'editor') {
      renderEditor(ingredientId, state.editorDraft);
    }
  };

  const lotTokenLabelFor = (token, customAcronym) => {
    if (token === 'siglas_personalizadas') {
      return customAcronym ? `Siglas (${escapeHtml(customAcronym)})` : 'Siglas';
    }
    return LOT_TOKEN_OPTIONS.find((item) => item.key === token)?.label || token;
  };

  const formatDateCompact = (isoDate) => {
    const normalized = normalizeIsoDate(isoDate) || getArgentinaIsoDate();
    return normalized.replaceAll('-', '');
  };

  const formatDateCompactDmy = (isoDate) => {
    const normalized = normalizeIsoDate(isoDate) || getArgentinaIsoDate();
    const [year, month, day] = normalized.split('-');
    return `${day || '01'}${month || '01'}${year || '1900'}`;
  };

  // Fecha de vencimiento para el número de lote, formato numérico ddmmaaaa
  // (día/mes/año como se lee en español): 10072026. Sin vencimiento → SINVTO.
  const formatLotExpiryDate = (isoDate) => (normalizeIsoDate(isoDate) ? formatDateCompactDmy(isoDate) : 'SINVTO');

  // Iniciales del producto para el lote: una letra por palabra significativa
  // ("Pimienta Negra Molida" → PNM); una sola palabra usa sus 3 primeras letras.
  // Los tokens de tamaño/código con dígitos se ignoran (ver abajo).
  const LOT_INITIALS_STOPWORDS = ['de', 'del', 'la', 'las', 'el', 'los', 'y', 'con', 'sin', 'a', 'en', 'para'];
  const getProductInitials = (name) => {
    const clean = normalizeValue(name)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\s]/g, ' ');
    const allWords = clean.split(/\s+/).filter((word) => word && !LOT_INITIALS_STOPWORDS.includes(word.toLowerCase()));
    // Palabras "reales": sólo letras. Los códigos/tamaños con dígitos ("X220",
    // "500g") se descartan salvo que no quede ninguna palabra alfabética, así
    // "Aceituna Rellena Barbera X220" → ARB (no ARBX).
    const alphaWords = allWords.filter((word) => /^[a-zA-Z]+$/.test(word));
    const words = alphaWords.length ? alphaWords : allWords;
    if (!words.length) return 'PROD';
    if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
    return words.slice(0, 4).map((word) => word[0]).join('').toUpperCase();
  };

  // ── Lote de ingreso (Glosario del legajo + informe de loteo v3) ──
  // 'pt'          carne de cerdo / vacuna: especie-establecimiento-N° de PT-destino (P-5364-05502-R).
  //               Si el PT no trae número definitivo va el de la solicitud con «S» (P-5364-05580S-R).
  //               Sin ninguno de los dos se guarda igual con lote por factura (iniciales-factura-destino, venta local)
  //               y al completar el PT editando el ingreso el lote se recalcula.
  // 'factura'     resto (pollo, envases, panificados…): iniciales-factura limpia-destino (SAL-000300000775-R).
  // 'vencimiento' especias individuales: sólo el vencimiento en números, ddmmaaaa (13072027).
  // 'tokens'      configuración personalizada anterior (casillas y orden).
  const LOT_MODES = [
    { key: 'pt', label: 'Carne con PT', hint: 'Especie · establecimiento · N° de PT · destino' },
    { key: 'factura', label: 'Iniciales + factura', hint: 'Iniciales · N° de factura · destino' },
    { key: 'vencimiento', label: 'Vencimiento (especias)', hint: 'Sólo la fecha de vencimiento en números: ddmmaaaa' },
    { key: 'tokens', label: 'Personalizado', hint: 'Elegís los datos y el orden' }
  ];
  const LOT_ESPECIES = { P: 'Cerdo', V: 'Vacuno' };
  const LOT_ESPECIE_ICONO = { P: '🐖', V: '🐄' };
  // Icono del animal de un producto configurado como carne con PT.
  const lotAnimalBadgeHtml = (record) => {
    const cfg = safeObject(record?.lotConfig);
    const especie = normalizeUpper(cfg.especie);
    if (lotModeOf(cfg) !== 'pt' || !LOT_ESPECIES[especie]) return '';
    return `<span class="inv-animal" title="${LOT_ESPECIES[especie]}">${LOT_ESPECIE_ICONO[especie]}</span>`;
  };
  // Icono del animal para un lote de carne (P-… cerdo, V-… vacuno).
  const lotAnimalIconHtml = (entry, record = null) => {
    if (entry?.lotModo !== 'pt' || entry?.customLot) return '';
    const match = /^([PV])-/.exec(normalizeUpper(entry?.lotNumber));
    const especie = match ? match[1] : normalizeUpper(safeObject((record || getRecord(state.selectedIngredientId))?.lotConfig).especie);
    if (!LOT_ESPECIES[especie]) return '';
    return `<span class="inv-lote-ico" title="${LOT_ESPECIES[especie]}">${LOT_ESPECIE_ICONO[especie]}</span> `;
  };
  const LOT_DESTINOS = { R: 'Producción', S: 'Salón' };
  // Criterio de loteo de la carne con PT:
  //  'instituto' (predeterminado) Instituto del Alimento de Rosario, PRO-ING-01. En orden, el primero que tenga dato:
  //               1) lote del rótulo del elaborador, tal cual · 2) tropa-DDMMAA (fecha de faena; un lote por tropa)
  //               3) N° de PT con «*», sólo si no hay lote, tropa ni faena.
  //  'senasa'     especie-establecimiento-N° de PT-destino (INS-MP-01, Glosario del legajo).
  // ── Desposte ─────────────────────────────────────────────────────────────
  // Una pieza (media res, pecho, jamón…) se convierte en los cortes que usan las recetas. Cada corte es un ingreso
  // nuevo que hereda lote, PT y vencimiento de la pieza (PRO-ING-01: la planilla de desposte anota el lote de ingreso).
  // restoEnOrigen: lo que no sale como corte queda en el mismo ingreso (ej. sacarle el cuero al pecho).
  // Los % son de referencia; en cada desposte se pueden cargar los kg pesados. Config propia en inventario/config/desposte.
  const DESPOSTE_TABLAS = {
    ing_1772984219876_d0wokq: { titulo: 'Desposte de media res vacuna', preguntar: true, restoEnOrigen: false, descarte: 19, cortes: [
      ['ing_1773266114997_na1pij', 44.6], ['ing_1776790078827_5ptdbl', 18.5], ['ing_1779317150076_b0q79c', 7.5],
      ['ing_1773344203663_voxifg', 4.7], ['ing_1772986788264_flt1dc', 4.1], ['ing_1775769181645_2ybbme', 1.6]] },
    ing_1772898296252_kue0y2: { titulo: 'Desposte de cuarto delantero', preguntar: true, restoEnOrigen: false, descarte: 19, cortes: [
      ['ing_1773266114997_na1pij', 62], ['ing_1776790078827_5ptdbl', 14.9], ['ing_1772986788264_flt1dc', 4.1]] },
    ing_1793312876981_vsmbea: { titulo: 'Desposte de media res de cerdo', preguntar: true, restoEnOrigen: false, descarte: 8, cortes: [
      ['ing_1773267186276_zxby3l', 22], ['ing_1773275861663_4su0sd', 14], ['ing_1773267070265_ti6bmr', 11], ['ing_1773267009405_q9lh3p', 10],
      ['ing_1772455176267_djnqz9', 6], ['ing_1773345171160_yfhysb', 6], ['ing_1773267121740_spmr8b', 5.5], ['ing_1772457891342_xozrd8', 5],
      ['ing_1773442124577_76kos3', 4.5], ['ing_1773701493834_dszvz8', 4.5], ['ing_1773276057565_2dhk2q', 2.5], ['ing_1780438310993_sv641p', 1]] },
    ing_1773267009405_q9lh3p: { titulo: 'Sacar cuero del pecho', preguntar: true, restoEnOrigen: true, descarte: 0, cortes: [['ing_1772457891342_xozrd8', 10]],
      aviso: 'No sacar el cuero si el pecho va a panceta.' },
    ing_1773701416621_syqlx4: { titulo: 'Sacar cuero del pecho doble', preguntar: true, restoEnOrigen: true, descarte: 0, cortes: [['ing_1772457891342_xozrd8', 10]],
      aviso: 'No sacar el cuero si el pecho va a panceta.' },
    ing_1773267186276_zxby3l: { titulo: 'Sacar cuero del jamón', preguntar: true, restoEnOrigen: true, descarte: 0, cortes: [['ing_1772457891342_xozrd8', 8]],
      aviso: 'No sacar el cuero si el jamón va a jamón crudo con hueso.' },
    ing_1773275861663_4su0sd: { titulo: 'Desposte de paleta', preguntar: true, restoEnOrigen: true, descarte: 2, cortes: [['ing_1772457891342_xozrd8', 8], ['ing_1773345171160_yfhysb', 15]],
      aviso: 'Porcentajes a medir: cargá los kg pesados.' }
  };

  const despostePara = (ingredientId) => {
    const propia = safeObject(state.inventario?.config?.desposte)[ingredientId];
    const tabla = propia && Array.isArray(propia.cortes) ? propia : DESPOSTE_TABLAS[ingredientId];
    if (!tabla) return null;
    // Sólo cortes que existen y se manejan en kilos (la cabeza, por ejemplo, va por unidad).
    const cortes = tabla.cortes
      .map(([id, pct]) => ({ ingredientId: id, pct: Number(pct) || 0, nombre: state.ingredientes[id]?.name || id, measure: normalizeLower(state.ingredientes[id]?.measure || 'kilos') }))
      .filter((c) => state.ingredientes[c.ingredientId] && ['kilos', 'kilo', 'kg'].includes(c.measure));
    return { ...tabla, cortes };
  };

  // Sólo se desposta carne con PT (la que no tiene PT queda para venta en el local).
  const tienePtParaDesposte = (entry) => entry?.ventaLocal !== true
    && Boolean(normalizeValue(entry?.ptNumero) || normalizeValue(entry?.ptSolicitud) || (Array.isArray(entry?.ptFileUrls) && entry.ptFileUrls.length));

  const esDespostable = (ingredientId, entry) => Boolean(despostePara(ingredientId))
    && tienePtParaDesposte(entry)
    && ['kilos', 'kilo', 'kg'].includes(normalizeLower(entry?.unit || 'kilos'))
    && getAvailableQty(entry) > 0.0001;

  const despostesDe = (entry) => (Array.isArray(entry?.movementHistory) ? entry.movementHistory : []).filter((m) => m?.type === 'desposte');

  const ejecutarDesposte = async ({ ingredientId, entryId, kgOrigen, cortes, descarteKg, modo }) => {
    await window.laJamoneraReady;
    const db = window.dbLaJamoneraRest;
    const tabla = despostePara(ingredientId);
    const records = {};
    const leer = async (id) => {
      if (!records[id]) {
        // Lectura sin caché: los cortes pueden haber vendido o producido recién. Queda como referencia para que
        // persistInventario detecte si cambian antes de guardar.
        records[id] = await readFreshRecord(id);
        rememberFingerprint(id, records[id]);
      }
      records[id].entries = Array.isArray(records[id].entries) ? records[id].entries : [];
      return records[id];
    };
    const origenRec = await leer(ingredientId);
    const entry = origenRec.entries.find((item) => item?.id === entryId);
    if (!entry) throw new Error('No se encontró el ingreso a despostar.');
    if (!tienePtParaDesposte(entry)) throw new Error('Sólo se despostan piezas con Permiso de Tránsito.');
    const disponible = getAvailableQty(entry);
    const kgCortes = cortes.reduce((acc, c) => acc + c.kg, 0);
    const salidaKg = tabla.restoEnOrigen ? kgCortes + descarteKg : kgOrigen;
    if (salidaKg > disponible + 0.0001) throw new Error(`Hay ${disponible.toFixed(2)} kg disponibles en el ingreso.`);
    const now = Date.now();
    // El desposte se hace el mismo día del ingreso de la pieza.
    const fecha = normalizeValue(entry.entryDate) || getArgentinaIsoDate();
    const momento = fecha === getArgentinaIsoDate() ? now : Date.parse(`${fecha}T12:00:00-03:00`);
    const despId = makeId('desp');
    const despostadoDe = {
      despId, fecha, titulo: tabla.titulo, ingredientId, ingredientName: state.ingredientes[ingredientId]?.name || '',
      entryId, lotNumber: entry.lotNumber || '', ptNumero: entry.ptNumero || '', ptSolicitud: entry.ptSolicitud || '',
      provider: entry.provider || '', invoiceNumber: entry.invoiceNumber || ''
    };
    const SIN_COPIAR = ['productionUsage', 'movementHistory', 'expiryResolutions', 'expiryResolutionStatus', 'status', 'lastEditedAt', 'despostadoDe'];
    const creados = [];
    for (const corte of cortes) {
      if (!(corte.kg > 0.0001)) continue;
      const rec = await leer(corte.ingredientId);
      const nuevo = Object.fromEntries(Object.entries(entry).filter(([k]) => !SIN_COPIAR.includes(k)));
      const kg = Number(corte.kg.toFixed(3));
      Object.assign(nuevo, {
        id: makeId('entry'), qty: kg, unit: 'kilos', qtyKg: kg, qtyBase: Number((kg * 1000).toFixed(6)),
        availableQty: kg, availableKg: kg, availableBase: Number((kg * 1000).toFixed(6)), packageQty: null,
        productionUsage: [], lotStatus: 'disponible', createdAt: now, despostadoDe,
        // El corte es carne fresca: no hereda el congelado de la pieza.
        isFrozen: false, frozenAt: ''
      });
      rec.entries.unshift(nuevo);
      rec.stockUnit = rec.stockUnit || 'kilos';
      rec.hasEntries = true;
      recomputeRecordStock(rec, rec.stockUnit);
      creados.push({ ingredientId: corte.ingredientId, ingredientName: state.ingredientes[corte.ingredientId]?.name || '', entryId: nuevo.id, kg });
    }
    // La pieza baja con el movimiento «desposte» (mismo criterio que una resolución: disponible proporcional).
    const restante = Math.max(0, disponible - salidaKg);
    const factor = disponible > 0 ? restante / disponible : 0;
    entry.availableQty = Number(restante.toFixed(4));
    entry.availableKg = Number((Number(entry.availableKg ?? disponible) * factor).toFixed(4));
    entry.availableBase = Number((Number(entry.availableBase ?? disponible * 1000) * factor).toFixed(6));
    entry.movementHistory = [{
      id: despId, type: 'desposte', createdAt: momento, date: fecha, qty: Number(salidaKg.toFixed(3)), qtyUnit: 'kilos', qtyKg: Number(salidaKg.toFixed(3)),
      reference: despId, titulo: tabla.titulo, cortes: creados, descarteKg: Number(descarteKg.toFixed(3)),
      observation: `${tabla.titulo}: ${creados.map((c) => `${c.ingredientName} ${c.kg} kg`).join(', ')}${descarteKg > 0.0001 ? ` · descarte ${descarteKg.toFixed(2)} kg` : ''}`
    }, ...(Array.isArray(entry.movementHistory) ? entry.movementHistory : [])];
    if (restante <= 0.0001) entry.lotStatus = 'despostado';
    recomputeRecordStock(origenRec, origenRec.stockUnit || 'kilos');
    Object.entries(records).forEach(([id, rec]) => { state.inventario.items[id] = rec; });
    rebuildInventarioIndexes();
    await persistInventario({ itemIds: Object.keys(records) });
    // Registro del desposte (planilla de desposte y trazabilidad).
    await db.write(`/desposte/items/${despId}`, {
      id: despId, fecha, createdAt: now, modo: modo || 'manual', titulo: tabla.titulo,
      origen: { ...despostadoDe, kgDespostados: Number(salidaKg.toFixed(3)), kgPieza: Number(kgOrigen.toFixed(3)), expiryDate: entry.expiryDate || '', entryDate: entry.entryDate || '' },
      cortes: creados, descarteKg: Number(descarteKg.toFixed(3)), restoEnOrigenKg: tabla.restoEnOrigen ? Number(restante.toFixed(3)) : 0
    });
    return { despId, creados };
  };

  // Ventana del desposte: kg de la pieza, cortes con kg sugeridos (editables con lo pesado) y descarte.
  const abrirDesposte = async (ingredientId, entryId, { trasIngreso = false } = {}) => {
    const tabla = despostePara(ingredientId);
    const record = getRecord(ingredientId);
    const entry = (record?.entries || []).find((item) => item?.id === entryId);
    if (!tabla || !entry) return false;
    const disponible = getAvailableQty(entry);
    const filas = tabla.cortes.map((c, i) => `<tr><td>${escapeHtml(capitalize(c.nombre))}</td><td class="r">${c.pct.toLocaleString('es-AR')} %</td>
      <td class="r"><input type="number" step="0.01" min="0" class="inv-desp-kg" data-desp-corte="${i}"></td></tr>`).join('');
    const res = await openIosSwal({
      title: trasIngreso ? '¿Despostar este ingreso?' : tabla.titulo,
      html: `<div class="inv-desp">
        <p class="inv-desp-orig"><b>${escapeHtml(capitalize(state.ingredientes[ingredientId]?.name || ''))}</b> · lote <code>${escapeHtml(entry.lotNumber || '-')}</code> · disp. ${disponible.toFixed(2)} kg</p>
        ${tabla.aviso ? `<p class="inv-desp-aviso"><i class="fa-solid fa-circle-info"></i> ${escapeHtml(tabla.aviso)}</p>` : ''}
        <label class="inv-desp-pieza">${tabla.restoEnOrigen ? 'Kg de la pieza a trabajar' : 'Kg a despostar'} <input type="number" step="0.01" min="0" id="invDespKg" value="${disponible.toFixed(2)}"></label>
        <table class="inv-desp-tabla"><thead><tr><th>Corte</th><th class="r">% ref.</th><th class="r">kg</th></tr></thead><tbody>${filas}</tbody>
        <tfoot><tr><td colspan="2">${tabla.restoEnOrigen ? 'Queda en el ingreso' : 'Descarte (hueso, grasa, merma)'}</td><td class="r" id="invDespResto">-</td></tr></tfoot></table>
        <p class="inv-desp-nota">Cada corte se carga con el mismo lote, PT y vencimiento. Si pesaste, cambiá los kg.</p></div>`,
      showCancelButton: true,
      confirmButtonText: 'Despostar',
      cancelButtonText: trasIngreso ? 'Ahora no' : 'Cancelar',
      customClass: { popup: 'inv-desp-popup' },
      didOpen: (popup) => {
        const kgInput = popup.querySelector('#invDespKg');
        const inputs = [...popup.querySelectorAll('[data-desp-corte]')];
        const editados = new Set();
        const recalcular = () => {
          const kg = Number(kgInput.value) || 0;
          inputs.forEach((input, i) => { if (!editados.has(i)) input.value = (kg * tabla.cortes[i].pct / 100).toFixed(2); });
          const suma = inputs.reduce((acc, input) => acc + (Number(input.value) || 0), 0);
          const resto = tabla.restoEnOrigen ? kg - suma - kg * (tabla.descarte || 0) / 100 : kg - suma;
          popup.querySelector('#invDespResto').textContent = `${resto.toFixed(2)} kg`;
        };
        kgInput.addEventListener('input', recalcular);
        inputs.forEach((input, i) => input.addEventListener('input', () => { editados.add(i); recalcular(); }));
        recalcular();
      },
      preConfirm: () => {
        const popup = Swal.getPopup();
        const kgOrigen = Number(popup.querySelector('#invDespKg').value) || 0;
        const cortes = [...popup.querySelectorAll('[data-desp-corte]')].map((input, i) => ({ ingredientId: tabla.cortes[i].ingredientId, kg: Number(input.value) || 0 }));
        const suma = cortes.reduce((acc, c) => acc + c.kg, 0);
        if (kgOrigen <= 0 || kgOrigen > disponible + 0.0001) { Swal.showValidationMessage(`Los kg tienen que estar entre 0 y ${disponible.toFixed(2)}.`); return false; }
        if (suma > kgOrigen + 0.0001) { Swal.showValidationMessage('Los cortes suman más que la pieza.'); return false; }
        if (suma <= 0) { Swal.showValidationMessage('Cargá al menos un corte.'); return false; }
        const descarteKg = tabla.restoEnOrigen ? kgOrigen * (tabla.descarte || 0) / 100 : kgOrigen - suma;
        return { kgOrigen, cortes, descarteKg };
      }
    });
    if (!res.isConfirmed) return false;
    try {
      const { creados } = await ejecutarDesposte({ ingredientId, entryId, ...res.value, modo: trasIngreso ? 'al ingresar' : 'manual' });
      await openIosSwal({
        title: 'Desposte registrado',
        html: `<p>${creados.map((c) => `${escapeHtml(capitalize(c.ingredientName))}: <b>${c.kg.toFixed(2)} kg</b>`).join('<br>')}</p><p class="inv-desp-nota">Con el lote ${escapeHtml(entry.lotNumber || '-')}.</p>`,
        icon: 'success',
        confirmButtonText: 'Listo'
      });
      return true;
    } catch (error) {
      await openIosSwal({ title: 'No se pudo despostar', html: `<p>${escapeHtml(error?.message || 'Error guardando el desposte.')}</p>`, icon: 'error', confirmButtonText: 'Entendido' });
      return false;
    }
  };

  const LOT_CRITERIOS = {
    instituto: { label: 'Instituto del Alimento', norma: 'PRO-ING-01', hint: 'Lote del rótulo → tropa-DDMMAA → N° de PT con *' },
    senasa: { label: 'SENASA', norma: 'INS-MP-01', hint: 'Especie · establecimiento · N° de PT · destino' }
  };
  const LOT_PASOS_INSTITUTO = [
    'Lote del rótulo del elaborador, copiado tal cual',
    'Tropa + fecha de faena → tropa-DDMMAA',
    'N° de PT con * (sin lote, tropa ni faena)'
  ];
  const lotCriterioOf = (lotConfig) => (['senasa', 'assal'].includes(normalizeValue(safeObject(lotConfig).criterio)) ? 'senasa' : 'instituto');
  // Criterio con el que se armó un ingreso ya guardado (los anteriores al criterio del Instituto son SENASA).
  const entryLotCriterio = (entry) => (entry?.lotCriterio === 'instituto' ? 'instituto' : 'senasa');
  // «43029-43636/37» → 43029, 43636, 43637 · «3790/91» → 3790, 3791: la parte corta reemplaza el final del número anterior.
  const parseTropas = (raw) => {
    const out = [];
    normalizeUpper(raw).replace(/TROPAS?|N°|Nº/g, ' ').replace(/\s*([/-])\s*/g, '$1').split(/[\s,;]+/).forEach((part) => {
      let base = '';
      part.split(/[/-]/).forEach((tok) => {
        if (!/^\d+$/.test(tok)) return;
        base = !base || tok.length >= base.length ? tok : base.slice(0, base.length - tok.length) + tok;
        if (!out.includes(base)) out.push(base);
      });
    });
    return out;
  };
  // Fecha ISO → DDMMAA (29/09/2026 → 290926).
  const formatDdmmaa = (isoDate) => {
    const normalized = normalizeIsoDate(isoDate);
    if (!normalized) return '';
    const [year, month, day] = normalized.split('-');
    return `${day}${month}${year.slice(2)}`;
  };
  const lotModeOf = (lotConfig) => {
    const modo = normalizeValue(safeObject(lotConfig).modo);
    return LOT_MODES.some((item) => item.key === modo) ? modo : 'tokens';
  };
  const lotDestino = (value) => (normalizeUpper(value) === 'S' ? 'S' : 'R');
  // N° de factura sin espacios ni guiones: «0003-00000775» → 000300000775.
  const cleanLotInvoice = (value) => normalizeUpper(value).replace(/[^0-9A-Z]/g, '');
  // «5364-A-05580» → establecimiento 5364, número 05580 (la letra del medio no va).
  // ASSAL («388013» o «ASSAL 388013») → sólo el número.
  const parsePtNumber = (raw) => {
    const txt = normalizeUpper(raw).replace(/ASSAL|N°|Nº|NRO\.?/g, ' ').trim();
    if (!txt) return null;
    const conLetra = txt.match(/^(\d+)\s*[-\s/]\s*[A-Z]{1,2}\s*[-\s/]\s*(\d+)$/);
    if (conLetra) return { establecimiento: conLetra[1], numero: conLetra[2] };
    const dosPartes = txt.match(/^(\d+)\s*[-\s/]\s*(\d+)$/);
    if (dosPartes) return { establecimiento: dosPartes[1], numero: dosPartes[2] };
    const solo = txt.replace(/[^0-9A-Z]/g, '');
    return solo ? { establecimiento: '', numero: solo } : null;
  };
  const formatLotExpiryDmySlash = (isoDate) => {
    const normalized = normalizeIsoDate(isoDate);
    if (!normalized) return '';
    const [year, month, day] = normalized.split('-');
    return `${day}/${month}/${year}`;
  };
  // Partes del lote con su explicación, para armar el número y para mostrarlo.
  const buildLotParts = ({ lotConfig, invoiceNumber, expiryDate, productName, ptNumero, ptSolicitud, destino, loteElaborador = '', tropa = '', faenaFecha = '', criterio = '' }) => {
    const config = safeObject(lotConfig);
    const modo = lotModeOf(config);
    const dest = lotDestino(destino || config.destinoDefault);
    const destPart = { valor: dest, etiqueta: 'Destino', detalle: LOT_DESTINOS[dest], tono: 'dest' };
    const factura = cleanLotInvoice(invoiceNumber);
    const facturaPart = { valor: factura || 'SINFACT', etiqueta: 'Factura', detalle: factura ? 'sin espacios ni guiones' : 'falta el N° de factura', tono: 'fact', falta: !factura };
    if (modo === 'pt' && (criterio || lotCriterioOf(config)) === 'instituto') {
      const base = { modo, criterio: 'instituto', provisional: false, aviso: '' };
      const rotulo = normalizeUpper(loteElaborador);
      if (rotulo) {
        return { ...base, separator: '', paso: 1, parts: [{ valor: rotulo, etiqueta: 'Lote del elaborador', detalle: 'copiado tal cual del rótulo', tono: 'pt' }] };
      }
      const tropas = parseTropas(tropa);
      const faena = formatDdmmaa(faenaFecha);
      if (tropas.length && faena) {
        if (tropas.length === 1) {
          return { ...base, separator: '-', paso: 2, parts: [
            { valor: tropas[0], etiqueta: 'Tropa', detalle: 'del PT', tono: 'est' },
            { valor: faena, etiqueta: 'Faena', detalle: formatLotExpiryDmySlash(faenaFecha), tono: 'vto' }
          ] };
        }
        // Un renglón del PT con varias tropas y sin el peso de cada una: no se sabe de cuál es la pieza, van todas.
        return { ...base, separator: ', ', paso: 2, aviso: 'El PT agrupa varias tropas en un mismo renglón; el lote las incluye a todas.',
          parts: tropas.map((t) => ({ valor: `${t}-${faena}`, etiqueta: `Tropa ${t}`, detalle: `faena ${formatLotExpiryDmySlash(faenaFecha)}`, tono: 'est' })) };
      }
      const ptTexto = normalizeUpper(ptNumero || ptSolicitud).replace(/ASSAL|N°|Nº|NRO\.?/g, ' ').trim().replace(/\s+/g, '');
      if (ptTexto) {
        return { ...base, separator: '', paso: 3, aviso: tropas.length ? 'Falta la fecha de faena para armar tropa-DDMMAA.' : '',
          parts: [
            { valor: ptTexto, etiqueta: normalizeUpper(ptNumero) ? 'N° de PT' : 'N° de solicitud', detalle: 'sin lote, tropa ni faena', tono: 'pt' },
            { valor: '*', etiqueta: 'Asterisco', detalle: 'el lote es el PT', tono: 'warn' }
          ] };
      }
      // Sin PT (venta en el local): lote por factura, como la reventa; se recalcula si después llega el PT.
      return { ...base, separator: '-', paso: 0, provisional: true, aviso: 'Sin PT: lote por factura (venta en el local). Se recalcula al cargar el PT.',
        parts: [{ valor: getProductInitials(productName), etiqueta: 'Iniciales', detalle: 'del producto', tono: 'ini' }, facturaPart, destPart] };
    }
    if (modo === 'pt') {
      const especie = LOT_ESPECIES[normalizeUpper(config.especie)] ? normalizeUpper(config.especie) : '';
      const especiePart = { valor: especie || '?', etiqueta: 'Animal', detalle: LOT_ESPECIES[especie] || 'falta elegir: P cerdo · V vacuno', tono: 'esp', falta: !especie, icono: LOT_ESPECIE_ICONO[especie] || '' };
      const pt = parsePtNumber(ptNumero);
      const sol = pt ? null : parsePtNumber(ptSolicitud);
      const fuente = pt || sol;
      if (!fuente) {
        return { modo, separator: '-', provisional: true, aviso: 'Sin PT: lote por factura (venta en el local). Se recalcula al cargar el PT.', parts: [{ valor: getProductInitials(productName), etiqueta: 'Iniciales', detalle: 'del producto', tono: 'ini' }, facturaPart, destPart] };
      }
      const parts = [especiePart];
      if (fuente.establecimiento) parts.push({ valor: fuente.establecimiento, etiqueta: 'Establecimiento', detalle: 'N° SENASA del frigorífico', tono: 'est' });
      parts.push(pt
        ? { valor: fuente.numero, etiqueta: 'N° de PT', detalle: fuente.establecimiento ? 'sin la letra del medio' : 'PT provincial (ASSAL)', tono: 'pt' }
        : { valor: `${fuente.numero}S`, etiqueta: 'N° de solicitud + S', detalle: 'el PT no trae número definitivo', tono: 'pt' });
      parts.push(destPart);
      return { modo, separator: '-', provisional: false, aviso: '', parts };
    }
    if (modo === 'factura') {
      return { modo, separator: '-', provisional: false, aviso: '', parts: [{ valor: getProductInitials(productName), etiqueta: 'Iniciales', detalle: 'del producto', tono: 'ini' }, facturaPart, destPart] };
    }
    if (modo === 'vencimiento') {
      const vto = formatLotExpiryDmySlash(expiryDate).replace(/\//g, '');
      return { modo, separator: '', provisional: false, aviso: '', parts: [{ valor: vto || 'SIN VTO', etiqueta: 'Vencimiento', detalle: 'día mes año, sólo números', tono: 'vto', falta: !vto }] };
    }
    return null;
  };
  const lotPartsToNumber = (lot) => lot.parts.map((part) => part.valor).join(lot.separator);
  // Tarjeta «Así se arma el lote»: cada parte con su color y qué significa.
  const lotExplainHtml = (lot, { titulo = 'Así se arma el lote' } = {}) => {
    if (!lot) return '';
    const chips = lot.parts.map((part, index) => `${index && lot.separator ? `<span class="inv-lote-sep">${escapeHtml(lot.separator)}</span>` : ''}<span class="inv-lote-part is-${part.tono}${part.falta ? ' is-falta' : ''}"><strong>${part.icono ? `<span class="inv-lote-ico">${part.icono}</span>` : ''}${escapeHtml(part.valor)}</strong><small>${escapeHtml(part.etiqueta)}</small>${part.detalle ? `<em>${escapeHtml(part.detalle)}</em>` : ''}</span>`).join('');
    // Se muestra como una etiqueta de lote: cabecera chica, franja tipo código de barras, número grande y las partes debajo.
    const criterio = lotCriterioDe(lot);
    return `<div class="inv-lote-explica inv-etiqueta${lot.provisional ? ' is-provisorio' : ''}">
      <div class="inv-et-cab"><i class="fa-solid fa-tag"></i> ${escapeHtml(titulo)}${criterio ? `<span class="inv-et-criterio">Criterio ${escapeHtml(LOT_CRITERIOS[criterio].label)} · ${escapeHtml(LOT_CRITERIOS[criterio].norma)}</span>` : ''}</div>
      <div class="inv-et-barra" aria-hidden="true"></div>
      <div class="inv-et-num"><code>${escapeHtml(lotPartsToNumber(lot))}</code></div>
      <div class="inv-lote-parts">${chips}</div>
      ${criterio === 'instituto' ? lotPasosHtml(lot) : ''}
      ${lot.aviso ? `<p class="inv-lote-aviso"><i class="fa-solid fa-triangle-exclamation"></i> ${escapeHtml(lot.aviso)}</p>` : ''}
    </div>`;
  };
  const lotCriterioDe = (lot) => (lot?.modo !== 'pt' ? '' : (lot.criterio === 'instituto' ? 'instituto' : 'senasa'));
  // Los tres pasos del criterio del Instituto: ✓ el que dio el lote, ✗ los que no tenían dato, – los que no hizo falta mirar.
  const lotPasosHtml = (lot) => `<ol class="inv-lote-pasos">${LOT_PASOS_INSTITUTO.map((texto, index) => {
    const n = index + 1;
    const estado = lot.paso === n ? 'si' : (lot.paso && n > lot.paso ? 'omit' : 'no');
    const marca = { si: '<i class="fa-solid fa-check"></i>', no: '<i class="fa-solid fa-xmark"></i>', omit: '<i class="fa-solid fa-forward"></i>' }[estado];
    return `<li class="is-${estado}"><span class="inv-paso-ico">${marca}</span><span>Paso ${n}. ${escapeHtml(texto)}</span></li>`;
  }).join('')}</ol>`;
  const LOT_MODO_TEXTO = { factura: 'Iniciales + factura', vencimiento: 'Vencimiento (especias)', tokens: 'Personalizado' };
  // Contenido del tooltip del lote en el historial: criterio, cómo se armó, vencimiento y nota.
  const entryLotTooltipHtml = (entry, record) => {
    const filas = [];
    let titulo = '';
    let pasos = '';
    let aviso = '';
    if (normalizeValue(entry.customLot)) {
      titulo = 'Lote propio del envase';
      filas.push(['Lote', 'cargado a mano en el ingreso: reemplaza al automático']);
    } else {
      const cfg = safeObject(record?.lotConfig);
      const criterio = entry.lotModo === 'pt' ? entryLotCriterio(entry) : '';
      const lot = buildLotParts({
        lotConfig: { ...cfg, modo: entry.lotModo || cfg.modo },
        invoiceNumber: entry.invoiceNumber,
        expiryDate: entry.expiryDate,
        productName: state.ingredientes[record?.ingredientId || state.selectedIngredientId]?.name || '',
        ptNumero: entry.ptNumero,
        ptSolicitud: entry.ptSolicitud,
        destino: entry.destino,
        loteElaborador: entry.loteElaborador,
        tropa: entry.tropa,
        faenaFecha: entry.faenaFecha,
        criterio
      });
      if (criterio) titulo = `Criterio ${LOT_CRITERIOS[criterio].label} · ${LOT_CRITERIOS[criterio].norma}`;
      else titulo = `Criterio: ${LOT_MODO_TEXTO[lotModeOf({ modo: entry.lotModo || cfg.modo })] || 'Personalizado'}`;
      if (lot) {
        if (criterio === 'instituto') pasos = lotPasosHtml(lot);
        lot.parts.forEach((part) => filas.push([part.etiqueta, `${part.valor}${part.detalle ? ` · ${part.detalle}` : ''}`]));
        aviso = lot.aviso || '';
      }
    }
    if (entry.expiryDate) filas.push(['Vence', `${formatLotExpiryDmySlash(entry.expiryDate)}${entry.vtoCriterio ? ` · ${entry.vtoCriterio}` : ''}`]);
    return `<div class="inv-lote-tip"><b class="inv-lote-tip-tit">${escapeHtml(titulo)}</b>
      <div class="inv-lote-tip-num">${escapeHtml(entry.lotNumber || '-')}</div>
      ${pasos}
      <dl>${filas.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`).join('')}</dl>
      ${aviso && !String(entry.lotNota || '').includes(aviso) ? `<p class="inv-lote-tip-aviso">${escapeHtml(aviso)}</p>` : ''}
      ${entry.lotNota ?`<p class="inv-lote-tip-nota"><b>Nota:</b> ${escapeHtml(entry.lotNota)}</p>` : ''}
    </div>`;
  };
  // Mismo detalle del tooltip pero como datos: se guarda en cada lote de una producción para que la
  // trazabilidad (también la pública) muestre cómo se armó el número de lote.
  const explicarLoteIngreso = (entry = {}, record = {}, productName = '') => {
    const detalle = { titulo: '', numero: normalizeValue(entry.lotNumber), pasos: [], filas: [], aviso: '', nota: normalizeValue(entry.lotNota) };
    if (normalizeValue(entry.customLot)) {
      detalle.titulo = 'Lote propio del envase';
      detalle.filas.push(['Lote', 'cargado a mano en el ingreso']);
    } else {
      const cfg = safeObject(record?.lotConfig);
      const criterio = entry.lotModo === 'pt' ? entryLotCriterio(entry) : '';
      const lot = buildLotParts({
        lotConfig: { ...cfg, modo: entry.lotModo || cfg.modo },
        invoiceNumber: entry.invoiceNumber,
        expiryDate: entry.expiryDate,
        productName,
        ptNumero: entry.ptNumero,
        ptSolicitud: entry.ptSolicitud,
        destino: entry.destino,
        loteElaborador: entry.loteElaborador,
        tropa: entry.tropa,
        faenaFecha: entry.faenaFecha,
        criterio
      });
      detalle.titulo = criterio
        ? `Criterio ${LOT_CRITERIOS[criterio].label} · ${LOT_CRITERIOS[criterio].norma}`
        : `Criterio: ${LOT_MODO_TEXTO[lotModeOf({ modo: entry.lotModo || cfg.modo })] || 'Personalizado'}`;
      if (lot) {
        if (criterio === 'instituto') {
          detalle.pasos = LOT_PASOS_INSTITUTO.map((texto, index) => {
            const n = index + 1;
            return { texto: `Paso ${n}. ${texto}`, estado: lot.paso === n ? 'si' : (lot.paso && n > lot.paso ? 'omit' : 'no') };
          });
        }
        detalle.filas = lot.parts.map((part) => [part.etiqueta, `${part.valor}${part.detalle ? ` · ${part.detalle}` : ''}`]);
        detalle.aviso = lot.aviso && !detalle.nota.includes(lot.aviso) ? lot.aviso : '';
      }
    }
    if (entry.expiryDate) detalle.filas.push(['Vence', `${formatLotExpiryDmySlash(entry.expiryDate)}${entry.vtoCriterio ? ` · ${entry.vtoCriterio}` : ''}`]);
    return detalle;
  };
  window.laJamoneraLoteDetalle = explicarLoteIngreso;

  const openWeeklySheetConfig = async (ingredientId, { force = false } = {}) => {
    const ingredient = state.ingredientes[ingredientId];
    if (!ingredient) return false;
    const record = getRecord(ingredientId);
    const current = { ...getDefaultWeeklySheetConfig(), ...safeObject(record.weeklySheetConfig) };
    if (!force && current.configured) {
      const quick = await openIosSwal({
        title: 'Planilla semanal',
        html: `<p><strong>${escapeHtml(capitalize(ingredient.name))}</strong></p><p><small>Perecedero: <strong>${current.perishable ? 'Sí' : 'No'}</strong> · ${{ pos: 'Baja con <strong>ventas del POS</strong> (IA sólo vencidos)', mp: '<strong>Materia prima</strong>: baja con producciones (IA sólo vencidos)' }[modoEgresoDe(ingredientId)] || `Autoegreso IA: <strong>${current.egresoEnabled ? 'Sí' : 'No'}</strong> · Rotación: <strong>${Number(current.rotationDays || 0)} día(s)</strong>`}</small></p>`,
        showDenyButton: true,
        showCancelButton: true,
        confirmButtonText: 'Editar',
        denyButtonText: 'Cerrar',
        cancelButtonText: 'Cancelar'
      });
      if (!quick.isConfirmed) return quick.isDenied;
    }

    const modo = modoEgresoDe(ingredientId);
    const pos = posSyncDe(ingredientId);
    const modoHtml = modo === 'pos'
      ? `<div class="inv-modo is-pos"><span class="inv-modo-ico">${POS_LOGO}</span><div><b>Baja con las ventas del POS</b>
          <small>Cada venta del local${pos?.articulos ? ` (${escapeHtml(pos.articulos)})` : ''} descuenta del lote más viejo. La IA no estima consumos: sólo, si un lote vence sin venderse, lo resuelve como venta en mostrador.</small></div></div>`
      : modo === 'mp'
        ? `<div class="inv-modo is-mp"><span class="inv-modo-ico"><i class="fa-solid fa-industry"></i></span><div><b>Materia prima: baja con las producciones</b>
            <small>Se usa en recetas, así que no baja por ventas ni por la IA. Sólo, si un lote vence con stock, la IA lo resuelve.</small></div></div>`
        : `<div class="inv-modo is-ia"><span class="inv-modo-ico"><i class="fa-solid fa-robot"></i></span><div><b>Baja con el autoegreso de la IA</b>
            <small>No está vinculado al POS ni se usa en recetas. Si lo habilitás, la IA estima el consumo diario y descuenta cada lote como venta en mostrador.</small></div></div>`;
    const ayudaIa = modo === 'ia';
    const result = await openIosSwal({
      title: 'Planilla Semanal',
      html: `<div class="swal-stack-fields text-start inv-planilla">
        <p class="mb-1"><strong>${escapeHtml(capitalize(ingredient.name))}</strong></p>
        ${modoHtml}
        <sl-checkbox class="inventario-check-row" id="invPerishable" ${current.perishable ? 'checked' : ''}>Producto perecedero</sl-checkbox>
        <small class="inv-ayuda">Tiene vencimiento. Si no, sus lotes nunca se resuelven por vencidos.</small>
        ${ayudaIa ? `<sl-checkbox class="inventario-check-row" id="invEgresoEnabled" ${current.egresoEnabled ? 'checked' : ''}><i class="fa-solid fa-robot"></i> Habilitado para autoegreso</sl-checkbox>
        <small class="inv-ayuda">La IA descuenta todos los días una parte del stock como venta en mostrador.</small>
        <label class="lj-label mt-2" for="invRotationDays">Días de rotación</label>
        <sl-input id="invRotationDays" class="swal2-input" type="number" min="0" step="1" value="${Number(current.rotationDays || 0)}"></sl-input>
        <small class="inv-ayuda">En cuántos días hábiles desde el ingreso se termina un lote (o antes, si vence antes). Ej.: 2 → un lote que entra el lunes queda en 0 el martes.</small>`
        : `<small class="inv-ayuda is-nota"><i class="fa-solid fa-circle-info"></i> «Habilitado para autoegreso» y «Días de rotación» no se usan en este producto.</small>`}
      </div>`,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        const egresoInput = document.getElementById('invEgresoEnabled');
        const rotationInput = document.getElementById('invRotationDays');
        const syncRotationDisabled = () => {
          if (!rotationInput) return;
          rotationInput.disabled = !Boolean(egresoInput?.checked);
        };
        egresoInput?.addEventListener('change', syncRotationDisabled);
        syncRotationDisabled();
      },
      preConfirm: () => {
        const rotationDays = ayudaIa ? Number(document.getElementById('invRotationDays')?.value || 0) : 0;
        if (!Number.isFinite(rotationDays) || rotationDays < 0) {
          Swal.showValidationMessage('Completá días de rotación con un número válido.');
          return false;
        }
        // Fuera del modo IA los campos no se muestran: se conserva lo guardado.
        return {
          perishable: Boolean(document.getElementById('invPerishable')?.checked),
          counterOnly: Boolean(current.counterOnly),
          egresoEnabled: ayudaIa ? Boolean(document.getElementById('invEgresoEnabled')?.checked) : Boolean(current.egresoEnabled),
          rotationDays: ayudaIa ? Math.round(rotationDays) : Number(current.rotationDays || 0)
        };
      }
    });

    if (!result.isConfirmed) return false;
    record.weeklySheetConfig = {
      ...getDefaultWeeklySheetConfig(),
      ...safeObject(record.weeklySheetConfig),
      ...result.value,
      configured: true,
      updatedAt: Date.now()
    };
    state.inventario.items[ingredientId] = record;
    if (!(await persistOrAlert({ itemIds: [ingredientId] }))) return false;
    return true;
  };

  const buildWeeklyConfigBulkRows = (filterMode = 'all', familyId = 'all') => Object.values(state.ingredientes)
    .filter((ingredient) => {
      if (familyId !== 'all' && ingredient.familyId !== familyId) return false;
      if (filterMode === 'all') return true;
      const egresoEnabled = !!getRecord(ingredient.id).weeklySheetConfig?.egresoEnabled;
      return filterMode === 'enabled' ? egresoEnabled : !egresoEnabled;
    })
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es'))
    .map((ingredient) => {
      const record = getRecord(ingredient.id);
      const cfg = { ...getDefaultWeeklySheetConfig(), ...safeObject(record.weeklySheetConfig) };
      const perishableClass = cfg.perishable ? 'is-perishable' : 'is-non-perishable';
      const suggestedVal = record.suggestedExpiryDays ?? 5;
      const modo = modoEgresoDe(ingredient.id);
      const egresoHtml = modo === 'pos'
        ? `<span class="inv-modo-chip is-pos" title="Baja con las ventas del POS. La IA sólo resuelve los lotes vencidos.">${POS_LOGO}Baja con ventas del POS · IA sólo vencidos</span>`
        : modo === 'mp'
          ? '<span class="inv-modo-chip is-mp" title="Se usa en recetas: baja con las producciones. La IA sólo resuelve los lotes vencidos."><i class="fa-solid fa-industry"></i>Materia prima · IA sólo vencidos</span>'
          : `<sl-checkbox class="inventario-check-row" data-weekly-egreso="${escapeHtml(ingredient.id)}" ${cfg.egresoEnabled ? 'checked' : ''}><i class="fa-solid fa-robot"></i> Habilitado para autoegreso</sl-checkbox>`;
      return `<article class="inventario-weekly-row ${perishableClass}" data-weekly-row="${escapeHtml(ingredient.id)}" data-weekly-name="${escapeHtml(normalizeLower(ingredient.name))}">
        <div class="inventario-weekly-product-head">
          <span class="inventario-print-photo-wrap inventario-weekly-thumb-wrap">${ingredient.imageUrl ? `<span class="thumb-loading"><sl-spinner class="meta-spinner" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-inventario-thumb" src="${escapeHtml((window.ljThumb || String)(ingredient.imageUrl))}" alt="${escapeHtml(capitalize(ingredient.name))}" loading="lazy" decoding="async">` : '<i class="fa-solid fa-drumstick-bite"></i>'}</span>
          <div>
            <h6>${escapeHtml(capitalize(ingredient.name))}</h6>
            <p>${escapeHtml(sentenceCase(ingredient.description || 'Sin descripción'))}</p>
          </div>
        </div>
        <div class="inventario-weekly-grid inventario-weekly-grid-v2">
          <div class="inventario-weekly-checks">
            <sl-checkbox class="inventario-check-row" data-weekly-perishable="${escapeHtml(ingredient.id)}" ${cfg.perishable ? 'checked' : ''}>Producto perecedero</sl-checkbox>
            ${egresoHtml}
          </div>
          <div class="inventario-weekly-inputs">
            <div class="inventario-weekly-field">
              <label class="lj-label" for="weeklyRotation_${escapeHtml(ingredient.id)}">Días de rotación${modo === 'ia' ? '' : ' <small>(no se usa)</small>'}</label>
              <sl-input id="weeklyRotation_${escapeHtml(ingredient.id)}" class="swal2-input" type="number" min="0" step="1" value="${Number(cfg.rotationDays || 0)}" data-weekly-rotation="${escapeHtml(ingredient.id)}" ${modo === 'ia' ? '' : 'disabled'}></sl-input>
            </div>
            <div class="inventario-weekly-field">
              <label class="lj-label" for="weeklySuggested_${escapeHtml(ingredient.id)}">Vencimiento sugerido (días)</label>
              <sl-input id="weeklySuggested_${escapeHtml(ingredient.id)}" class="swal2-input" type="number" min="0" step="1" value="${suggestedVal}" data-weekly-suggested="${escapeHtml(ingredient.id)}"></sl-input>
            </div>
          </div>
        </div>
      </article>`;
    }).join('');

  const openWeeklyConfigManager = async () => {
    state.activeAutoEgresoFilter = 'all';
    const weeklyPending = {};
    const result = await openIosSwal({
      ljModal: true,
      title: 'Planilla semanal · Productos',
      html: `<div class="inventario-weekly-bulk-wrap">
        <p class="inventario-weekly-bulk-intro">Editá en masa la configuración de todos los productos.</p>
        <div class="inventario-weekly-toolbar-v2">
          <sl-input id="inventarioWeeklySearchInput" type="search" class="ingredientes-search-input inventario-weekly-search" placeholder="Buscar producto"><i slot="prefix" class="fa-solid fa-magnifying-glass"></i></sl-input>
          <sl-dropdown class="inventario-weekly-family-dropdown" hoist>
            <sl-button slot="trigger" variant="default" caret id="inventarioWeeklyFamilyDropBtn">
              <i slot="prefix" class="fa-solid fa-layer-group"></i><span id="inventarioWeeklyFamilyDropLabel">Todas las familias</span>
            </sl-button>
            <sl-menu class="inventario-weekly-family-menu">
              <sl-menu-item type="checkbox" checked class="active" value="all" data-bulk-family-pick="all">Todas las familias</sl-menu-item>
              <sl-divider></sl-divider>
              ${Object.values(state.familias).sort((a, b) => a.name.localeCompare(b.name)).map(f => `<sl-menu-item type="checkbox" value="${ljOptionValue(f.id)}" data-bulk-family-pick="${f.id}">${escapeHtml(capitalize(f.name))}</sl-menu-item>`).join('')}
            </sl-menu>
          </sl-dropdown>
          <div id="inventarioWeeklyEgresoFilters" class="inventario-status-filters inventario-weekly-filters-row"></div>
        </div>
        <div class="inventario-weekly-bulk-list" id="inventarioWeeklyBulkList">${buildWeeklyConfigBulkRows()}</div>
        <div class="inventario-pagination enhanced"><sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" id="inventarioWeeklyPrevBtn" aria-label="Página anterior" title="Página anterior"><i class="fa-solid fa-chevron-left"></i></sl-button><span id="inventarioWeeklyPageText">Página 1</span><sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" id="inventarioWeeklyNextBtn" aria-label="Página siguiente" title="Página siguiente"><i class="fa-solid fa-chevron-right"></i></sl-button></div>
      </div>`,
      width: 'min(1100px, 96vw)',
      showCancelButton: true,
      confirmButtonText: 'Guardar cambios',
      cancelButtonText: 'Cancelar',
      customClass: {
        popup: 'ios-alert inventario-weekly-bulk-alert',
        confirmButton: 'ios-btn-primary inventario-weekly-save-btn',
        cancelButton: 'ios-btn-secondary inventario-weekly-cancel-btn'
      },
      didOpen: (popup) => {
        initThumbLoading(popup);
        const listNode = popup.querySelector('#inventarioWeeklyBulkList');
        const pageText = popup.querySelector('#inventarioWeeklyPageText');
        const prevBtn = popup.querySelector('#inventarioWeeklyPrevBtn');
        const nextBtn = popup.querySelector('#inventarioWeeklyNextBtn');
        const searchInput = popup.querySelector('#inventarioWeeklySearchInput');
        const filterHost = popup.querySelector('#inventarioWeeklyEgresoFilters');

        const renderEgresoFilters = () => {
          if (!filterHost) return;
          const allIngredients = Object.values(state.ingredientes);
          const counts = {
            all: allIngredients.length,
            enabled: allIngredients.filter(item => getRecord(item.id).weeklySheetConfig?.egresoEnabled).length,
            disabled: allIngredients.filter(item => !getRecord(item.id).weeklySheetConfig?.egresoEnabled).length
          };
          const options = [
            { key: 'all', label: 'Todos', tone: 'neutral', count: counts.all, icon: 'fa-list' },
            { key: 'enabled', label: 'Con Autoegreso', tone: 'success', count: counts.enabled, icon: 'fa-robot' },
            { key: 'disabled', label: 'Sin Autoegreso', tone: 'danger', count: counts.disabled, icon: 'fa-ban' }
          ];
          filterHost.innerHTML = options.map(opt => `<sl-button variant="default" size="small" type="button" class="inventario-status-btn tone-${opt.tone} ${state.activeAutoEgresoFilter === opt.key ? 'is-active' : ''}" data-bulk-auto-egreso-filter="${opt.key}">${opt.icon ? `<i slot="prefix" class="fa-solid ${opt.icon}"></i>` : ''}<span>${opt.label}</span><strong>${opt.count}</strong></sl-button>`).join('');
        };

        const syncPage = () => {
          const query = normalizeLower(searchInput?.value || '');
          const currentRows = [...listNode.querySelectorAll('[data-weekly-row]')];
          const filtered = currentRows.filter((row) => String(row.dataset.weeklyName || '').includes(query));
          const pager = getPagedRows(filtered, state.weeklyConfigPage, PAGE_SIZE);
          state.weeklyConfigPage = pager.page;
          currentRows.forEach((row) => {
            row.classList.toggle('d-none', !pager.rows.includes(row));
          });
          if (pageText) pageText.textContent = `Página ${pager.page} de ${pager.pages}`;
          if (prevBtn) prevBtn.disabled = pager.page <= 1;
          if (nextBtn) nextBtn.disabled = pager.page >= pager.pages;
        };

        // Cambiar de familia o de filtro rearma la lista desde lo guardado: sin esto se perdía lo que ya se había
        // tocado en las filas anteriores. Se recuerda y se vuelve a aplicar (y se usa al guardar).
        const capturePending = () => {
          listNode.querySelectorAll('[data-weekly-row]').forEach((row) => {
            const id = row.dataset.weeklyRow;
            const pick = (attr) => row.querySelector(`[${attr}]`);
            const entry = {};
            if (pick('data-weekly-perishable')) entry.perishable = Boolean(pick('data-weekly-perishable').checked);
            if (pick('data-weekly-egreso')) entry.egresoEnabled = Boolean(pick('data-weekly-egreso').checked);
            if (pick('data-weekly-rotation')) entry.rotation = String(pick('data-weekly-rotation').value ?? '');
            if (pick('data-weekly-suggested')) entry.suggested = String(pick('data-weekly-suggested').value ?? '');
            weeklyPending[id] = entry;
          });
        };
        const applyPending = () => {
          listNode.querySelectorAll('[data-weekly-row]').forEach((row) => {
            const entry = weeklyPending[row.dataset.weeklyRow];
            if (!entry) return;
            const pick = (attr) => row.querySelector(`[${attr}]`);
            if (entry.perishable !== undefined && pick('data-weekly-perishable')) {
              pick('data-weekly-perishable').checked = entry.perishable;
              row.classList.toggle('is-perishable', entry.perishable);
              row.classList.toggle('is-non-perishable', !entry.perishable);
            }
            if (entry.egresoEnabled !== undefined && pick('data-weekly-egreso')) {
              pick('data-weekly-egreso').checked = entry.egresoEnabled;
              if (pick('data-weekly-rotation')) pick('data-weekly-rotation').disabled = !entry.egresoEnabled;
            }
            if (entry.rotation !== undefined && pick('data-weekly-rotation')) pick('data-weekly-rotation').value = entry.rotation;
            if (entry.suggested !== undefined && pick('data-weekly-suggested')) pick('data-weekly-suggested').value = entry.suggested;
          });
        };

        const refreshList = () => {
          const activeFamilyBtn = popup.querySelector('[data-bulk-family-pick].active');
          const familyId = activeFamilyBtn?.dataset.bulkFamilyPick || 'all';
          capturePending();
          listNode.innerHTML = buildWeeklyConfigBulkRows(state.activeAutoEgresoFilter, familyId);
          applyPending();
          state.weeklyConfigPage = 1;
          syncPage();
          initThumbLoading(listNode);
          renderEgresoFilters();
        };

        popup.querySelector('#inventarioWeeklyFamilyFilter')?.addEventListener('change', refreshList);

        popup.querySelector('.inventario-weekly-family-dropdown')?.addEventListener('click', (e) => {
          const pick = e.target.closest('[data-bulk-family-pick]');
          if (pick) {
            const familyId = pick.dataset.bulkFamilyPick;
            const labelNode = popup.querySelector('#inventarioWeeklyFamilyDropLabel');
            const dropdownBtn = popup.querySelector('#inventarioWeeklyFamilyDropBtn');
            
            // Update UI
            popup.querySelectorAll('[data-bulk-family-pick]').forEach((btn) => {
              btn.classList.remove('active');
              btn.checked = false;
            });
            pick.classList.add('active');
            pick.checked = true;
            if (labelNode) labelNode.textContent = normalizeValue(pick.textContent);
            
            refreshList();
          }
        });

        filterHost.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-bulk-auto-egreso-filter]');
          if (btn) {
            state.activeAutoEgresoFilter = btn.dataset.bulkAutoEgresoFilter;
            refreshList();
          }
        });

        searchInput?.addEventListener('input', () => {
          state.weeklyConfigPage = 1;
          syncPage();
        });
        prevBtn?.addEventListener('click', () => {
          state.weeklyConfigPage -= 1;
          syncPage();
        });
        nextBtn?.addEventListener('click', () => {
          state.weeklyConfigPage += 1;
          syncPage();
        });
        listNode.addEventListener('change', (event) => {
          if (event.target.matches('[data-weekly-perishable]')) {
            const ingredientId = event.target.dataset.weeklyPerishable;
            listNode.querySelector(`[data-weekly-row="${ingredientId}"]`)?.classList.toggle('is-perishable', event.target.checked);
            listNode.querySelector(`[data-weekly-row="${ingredientId}"]`)?.classList.toggle('is-non-perishable', !event.target.checked);
          }
          if (event.target.matches('[data-weekly-egreso]')) {
            const ingredientId = event.target.dataset.weeklyEgreso;
            const input = listNode.querySelector(`[data-weekly-rotation="${ingredientId}"]`);
            if (input) input.disabled = !event.target.checked;
          }
        });
        renderEgresoFilters();
        syncPage();
      },
      preConfirm: () => {
        const payload = {};
        const errors = [];
        const container = Swal.getHtmlContainer();
        popupLoop: for (const ingredient of Object.values(state.ingredientes)) {
          const ingredientId = ingredient.id;
          const saved = getRecord(ingredientId);
          const pend = weeklyPending[ingredientId] || {};
          const perishableInput = container.querySelector(`[data-weekly-perishable="${ingredientId}"]`);
          // Si la fila no está en la lista actual (otra familia o filtro), se usa lo tocado antes o lo guardado.
          const perishable = perishableInput ? Boolean(perishableInput.checked) : (pend.perishable ?? !!saved.weeklySheetConfig?.perishable);
          const counterOnly = Boolean(saved.weeklySheetConfig?.counterOnly);
          const egresoInput = container.querySelector(`[data-weekly-egreso="${ingredientId}"]`);
          const egresoEnabled = egresoInput ? Boolean(egresoInput.checked) : (pend.egresoEnabled ?? !!saved.weeklySheetConfig?.egresoEnabled);
          const rotationInput = container.querySelector(`[data-weekly-rotation="${ingredientId}"]`);
          const rotationRaw = rotationInput ? rotationInput.value : pend.rotation;
          const rotationDays = rotationRaw !== undefined ? Number(rotationRaw || 0) : Number(saved.weeklySheetConfig?.rotationDays || 0);
          const suggestedInput = container.querySelector(`[data-weekly-suggested="${ingredientId}"]`);
          const suggestedRaw = suggestedInput ? suggestedInput.value : pend.suggested;
          const suggestedExpiryDays = suggestedRaw !== undefined ? (suggestedRaw === '' ? null : parseInt(suggestedRaw, 10)) : saved.suggestedExpiryDays;

          if (!Number.isFinite(rotationDays) || rotationDays < 0) {
            errors.push(capitalize(ingredient.name));
            if (errors.length > 2) break popupLoop;
            continue;
          }
          payload[ingredientId] = {
            perishable,
            counterOnly,
            egresoEnabled,
            rotationDays: Math.round(rotationDays),
            suggestedExpiryDays
          };
        }
        if (errors.length) {
          Swal.showValidationMessage(`Revisá días de rotación en: ${escapeHtml(errors.join(', '))}.`);
          return false;
        }
        return payload;
      }
    });

    if (!result.isConfirmed) return;
    // Sólo se guardan los productos que cambiaron (o que nunca se habían configurado). Antes se reescribían los ~250
    // registros completos, con todos sus lotes y movimientos, uno tras otro: tardaba minutos.
    const changedIds = [];
    Object.entries(result.value || {}).forEach(([ingredientId, cfg]) => {
      const record = getRecord(ingredientId);
      const { suggestedExpiryDays, ...weeklyCfg } = cfg;
      const previous = { ...getDefaultWeeklySheetConfig(), ...safeObject(record.weeklySheetConfig) };
      const nextSuggested = Number.isFinite(suggestedExpiryDays) ? suggestedExpiryDays : null;
      const prevSuggested = Number.isFinite(Number(record.suggestedExpiryDays)) && record.suggestedExpiryDays !== null && record.suggestedExpiryDays !== '' ? Number(record.suggestedExpiryDays) : null;
      const sameCfg = previous.configured && nextSuggested === prevSuggested
        && Object.keys(weeklyCfg).every((key) => previous[key] === weeklyCfg[key]);
      if (sameCfg) return;
      record.suggestedExpiryDays = nextSuggested;
      record.weeklySheetConfig = {
        ...previous,
        ...weeklyCfg,
        configured: true,
        updatedAt: Date.now()
      };
      state.inventario.items[ingredientId] = record;
      changedIds.push(ingredientId);
    });
    if (changedIds.length) {
      Swal.fire({
        title: 'Guardando...',
        html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Guardando"></sl-spinner></div>',
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false
      });
      try {
        await persistInventario({ itemIds: changedIds });
      } catch (error) {
        await openIosSwal({ title: 'No se pudo guardar', html: `<p>${escapeHtml(error?.message || 'Ocurrió un error guardando la planilla semanal.')}</p>`, icon: 'error', confirmButtonText: 'Entendido' });
        return;
      }
    }
    await openIosSwal({
      title: 'Configuración guardada',
      html: '<p>La planilla semanal quedó actualizada para todos los productos editados.</p>',
      icon: 'success',
      confirmButtonText: 'Entendido'
    });
  };

  // Vencimiento por defecto de un ingreso: ingreso + días sugeridos del producto (5 si no tiene).
  const suggestedDaysFor = (record) => (Number(record?.suggestedExpiryDays) > 0 ? Number(record.suggestedExpiryDays) : 5);

  const buildLotNumber = ({ lotConfig, invoiceNumber, entryDate, expiryDate, productName, ptNumero = '', ptSolicitud = '', destino = '', origen = {} }) => {
    const config = safeObject(lotConfig);
    const lot = buildLotParts({ lotConfig: config, invoiceNumber, expiryDate, productName, ptNumero, ptSolicitud, destino, ...safeObject(origen) });
    if (lot) return lotPartsToNumber(lot);
    const tokens = Array.isArray(config.tokens) ? config.tokens : [];
    const custom = normalizeUpper(config.customAcronym);
    const separator = config.includeSeparator ? (normalizeValue(config.separator) || '-') : '';
    if (!tokens.length) return normalizeValue(invoiceNumber);
    const resolved = tokens.map((token) => {
      if (token === 'remito_factura') return cleanLotInvoice(invoiceNumber) || 'SINFACT';
      if (token === 'fecha_fabricacion') return formatDateCompactDmy(entryDate);
      if (token === 'fecha_hoy') return formatDateCompactDmy(getArgentinaIsoDate());
      if (token === 'fecha_vencimiento') return formatLotExpiryDate(expiryDate);
      if (token === 'iniciales_producto') return getProductInitials(productName);
      if (token === 'siglas_personalizadas') return custom || 'LJ';
      return normalizeUpper(token);
    }).filter(Boolean);
    return resolved.join(separator) || normalizeValue(invoiceNumber);
  };

  const buildLotSummaryBadges = (lotConfig) => {
    const modo = lotModeOf(lotConfig);
    if (modo !== 'tokens') {
      const info = LOT_MODES.find((item) => item.key === modo);
      const extra = modo === 'pt'
        ? (LOT_ESPECIES[normalizeUpper(lotConfig?.especie)] ? `${LOT_ESPECIE_ICONO[normalizeUpper(lotConfig.especie)]} ${LOT_ESPECIES[normalizeUpper(lotConfig.especie)]}` : 'Falta elegir cerdo o vacuno')
        : (modo === 'factura' ? `Destino por defecto: ${LOT_DESTINOS[lotDestino(lotConfig?.destinoDefault)]}` : 'ddmmaaaa');
      const criterioBadge = modo === 'pt' ? `<span class="inventario-config-badge is-secondary">Criterio ${escapeHtml(LOT_CRITERIOS[lotCriterioOf(lotConfig)].label)}</span>` : '';
      return `<span class="inventario-config-badge">${escapeHtml(info.label)}</span>${criterioBadge}<span class="inventario-config-badge is-secondary">${escapeHtml(extra)}</span>`;
    }
    const tokens = Array.isArray(lotConfig?.tokens) ? lotConfig.tokens : [];
    const customAcronym = normalizeValue(lotConfig?.customAcronym);
    if (!tokens.length) {
      return '<span class="inventario-config-badge is-muted">Sin configuración</span>';
    }

    const separatorBadge = `<span class="inventario-config-badge is-secondary">Separador: ${escapeHtml(lotConfig?.separator || '-')}</span>`;
    const badges = [];
    tokens.forEach((token, index) => {
      badges.push(`<span class="inventario-config-badge">${lotTokenLabelFor(token, customAcronym)}</span>`);
      if (lotConfig?.includeSeparator && index < tokens.length - 1) {
        badges.push(separatorBadge);
      }
    });
    return badges.join('');
  };

  const formatDateTime = (value) => {
    const date = new Date(Number(value || 0));
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleString('es-AR', {
      timeZone: AR_TIMEZONE,
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatTimeOnly = (value) => {
    const date = new Date(Number(value || 0));
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleTimeString('es-AR', { timeZone: AR_TIMEZONE, hour: '2-digit', minute: '2-digit' });
  };

  const formatEntryDateTime = (entryDate, createdAt) => {
    const dateLabel = normalizeIsoDate(entryDate) ? formatIsoDateEs(entryDate) : '-';
    const timeLabel = formatTimeOnly(createdAt);
    return `${dateLabel}, ${timeLabel}`;
  };

  const getPagedRows = (rows, page = 1, pageSize = PAGE_SIZE) => {
    const list = Array.isArray(rows) ? rows : [];
    const pages = Math.max(1, Math.ceil(list.length / pageSize));
    const current = Math.min(Math.max(1, Number(page) || 1), pages);
    const start = (current - 1) * pageSize;
    return {
      page: current,
      pages,
      rows: list.slice(start, start + pageSize)
    };
  };

  const getAvailableQty = (entry) => {
    const value = Number(entry?.availableQty);
    if (Number.isFinite(value) && value >= 0) return value;
    return Number(entry?.qty || 0);
  };

  const getAvailableInUnit = (entry, unit = '') => {
    const targetUnit = unit || entry?.unit;
    const availableBase = Number(entry?.availableBase);
    if (Number.isFinite(availableBase) && availableBase >= 0) {
      return fromBase(availableBase, targetUnit);
    }
    const availableQty = Number(entry?.availableQty);
    if (Number.isFinite(availableQty)) return availableQty;
    return Number(entry?.qty || 0);
  };

  const getAvailableKg = (entry) => {
    const value = Number(entry?.availableKg);
    if (Number.isFinite(value) && value >= 0) return value;
    // Sin availableKg pero con disponible cargado: se convierte el disponible. Antes se devolvía qtyKg (lo
    // ingresado), y un lote ya consumido contaba como entero en vencidos y por vencer.
    const availableQtyRaw = entry?.availableQty;
    if (availableQtyRaw !== undefined && availableQtyRaw !== null && availableQtyRaw !== '' && Number.isFinite(Number(availableQtyRaw)) && Number(availableQtyRaw) >= 0) {
      return Number(convertToKg(Number(availableQtyRaw), entry?.unit || 'kilos') || 0);
    }
    const qtyKg = Number(entry?.qtyKg);
    if (Number.isFinite(qtyKg) && qtyKg >= 0) return qtyKg;
    const availableQty = getAvailableQty(entry);
    return Number(convertToKg(availableQty, entry?.unit || 'kilos') || 0);
  };

  const getEntryUsages = (entry) => Array.isArray(entry?.productionUsage) ? entry.productionUsage : [];
  const getEntryExpiryMeta = (entry, targetIso = getArgentinaIsoDate()) => {
    if (isEntryNoPerecedero(entry)) return { isExpired: false, availableKg: getAvailableKg(entry), expiredKg: 0 };
    const expiryIso = normalizeIsoDate(entry?.expiryDate);
    if (!expiryIso) return { isExpired: false, availableKg: getAvailableKg(entry), expiredKg: 0 };
    const availableKg = getAvailableKg(entry);
    const availableQty = getAvailableQty(entry);
    const hasAvailable = (Number.isFinite(availableKg) && availableKg > 0.0001) || (Number.isFinite(availableQty) && availableQty > 0.0001);
    const isExpired = expiryIso < targetIso && hasAvailable;
    return {
      isExpired,
      availableKg,
      expiredKg: isExpired ? Number(availableKg.toFixed(3)) : 0
    };
  };
  const getRecordExpiredAvailableKg = (record, targetIso = getArgentinaIsoDate()) => (Array.isArray(record?.entries) ? record.entries : [])
    .reduce((acc, entry) => acc + getEntryExpiryMeta(entry, targetIso).expiredKg, 0);
  const getEntryResolutionMeta = (entry) => {
    const resolutions = Array.isArray(entry?.expiryResolutions) ? entry.expiryResolutions : [];
    const latest = resolutions[0] || null;
    const latestIsAuto = Boolean(latest?.generatedAutomatically) || normalizeValue(latest?.source) === 'apps_script_auto_egreso' || ['auto_sold_local', 'auto_sold_counter'].includes(normalizeValue(latest?.type));
    if (latestIsAuto) return { badge: '', status: '' };
    const status = normalizeValue(entry?.expiryResolutionStatus || entry?.status || latest?.type);
    const totalKg = Number(entry?.qtyKg || 0);
    const availableKg = getAvailableKg(entry);
    const isFull = availableKg <= 0.0001;
    const resolvedKg = Number(latest?.qtyKg || 0);
    const baseLabel = status === 'sold_local'
      ? 'Vendida en local'
      : status === 'sold_branch'
        ? 'Vendido en sucursal'
        : status === 'sold_counter'
          ? 'Vendido en mostrador'
          : status === 'decommissioned'
            ? 'Decomisado'
            : '';
    if (!baseLabel) return { badge: '', status };
    if (isFull) return { badge: `${baseLabel}`, status };
    if (resolvedKg > 0.0001 && totalKg > 0.0001) {
      return { badge: `${baseLabel} ${resolvedKg.toFixed(1)}Kg de ${totalKg.toFixed(0)}Kg`, status };
    }
    return { badge: baseLabel, status };
  };
  const isBlueResolutionStatus = (status) => ['decommissioned', 'sold_counter'].includes(normalizeValue(status));

  const getEntryResolutionRowData = (entry) => {
    const meta = getEntryResolutionMeta(entry);
    const resolutions = Array.isArray(entry?.expiryResolutions) ? entry.expiryResolutions : [];
    const latest = resolutions[0] || {};
    const totalKg = Number(entry?.qtyKg || 0);
    const availableKg = getAvailableKg(entry);
    if (meta.badge) {
      const resolvedKgRaw = Number(latest?.qtyKg || 0);
      const resolvedKg = resolvedKgRaw > 0 ? resolvedKgRaw : Math.max(0, totalKg - availableKg);
      return {
        badge: meta.badge,
        status: meta.status,
        at: Number(latest?.createdAt || entry?.createdAt || 0),
        resolvedKg: Number(resolvedKg.toFixed(2)),
        availableKg: Number(availableKg.toFixed(3))
      };
    }
    const movements = Array.isArray(entry?.movementHistory) ? entry.movementHistory : [];
    const latestDispatchMovement = movements.find((movement) => normalizeValue(movement?.type) === 'resolucion_vencido_reparto_xlsx');
    if (!latestDispatchMovement) return null;
    const qtyKg = Math.max(0, Number(latestDispatchMovement?.qtyKg || 0));
    if (qtyKg <= 0.0001) return null;
    const obs = normalizeLower(latestDispatchMovement?.observation || '');
    const badge = obs.includes('decomis') ? 'Decomisado' : 'Vendido en mostrador';
    return {
      badge,
      status: badge === 'Decomisado' ? 'decommissioned' : 'sold_counter',
      at: Number(latestDispatchMovement?.createdAt || entry?.createdAt || 0),
      resolvedKg: Number(qtyKg.toFixed(2)),
      availableKg: Number(availableKg.toFixed(3))
    };
  };

  const getEntryTraceRows = (entry) => getEntryUsages(entry).map((usage) => ({
    id: usage.id || makeId('usage_row'),
    createdAt: Number(usage.producedAt || usage.createdAt || 0),
    productionDate: normalizeValue(usage.productionDate) || '-',
    expiryDateAtProduction: normalizeValue(usage.expiryDateAtProduction) || (isEntryNoPerecedero(entry) ? 'No perecedero' : '-'),
    kilosUsed: Number(usage.kilosUsed || 0),
    usedQty: Number(usage.usedQty || 0),
    usedUnit: normalizeValue(usage.usedUnit),
    displayAmount: formatRawUsageAmount(usage.usedQty, usage.usedUnit) || formatUsageAmount(usage.kilosUsed),
    ingredientLot: normalizeValue(usage.ingredientLot || usage.lotNumber) || normalizeValue(entry.lotNumber) || '-',
    productionId: normalizeValue(usage.productionId) || '-',
    internalUse: Boolean(usage.internalUse),
    generatedAutomatically: Boolean(usage.generatedAutomatically),
    source: normalizeValue(usage.source),
    note: normalizeValue(usage.note)
  })).sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));

  const isAutoGeneratedCounterTrace = (trace = {}) => Boolean(trace.generatedAutomatically) || normalizeValue(trace.source) === 'apps_script_auto_egreso' || normalizeUpper(trace.productionId).startsWith('AUTO-EGRESO-');
  // Egreso hecho por la sincronización con el POS (Ventas del local): venta real o reparto de BRENDA.
  const isPosTrace = (trace = {}) => normalizeValue(trace.source) === 'pos_im5';
  const getAutoGeneratedTraceLabel = (trace = {}) => {
    if (isPosTrace(trace)) return normalizeLower(trace.expiryDateAtProduction || '').includes('reparto') ? 'Reparto POS' : 'Venta POS';
    const traceType = normalizeValue(trace.type);
    if (['auto_dispatch_home', 'auto_dispatch_home_xlsx'].includes(traceType) || normalizeValue(trace.source) === 'dispatch_xlsx_home_delivery') return 'Reparto a domicilio';
    if (traceType === 'auto_sold_counter') return 'Venta en mostrador';
    if (traceType === 'auto_sold_local') return 'Venta en Local';
    const expiryLabel = normalizeLower(trace.expiryDateAtProduction || '');
    if (expiryLabel.includes('reparto a domicilio')) return 'Reparto a domicilio';
    if (expiryLabel.includes('mostrador')) return 'Venta en mostrador';
    return 'Venta en Local';
  };
  const getTraceRowClass = (trace = {}) => {
    if (isAutoGeneratedCounterTrace(trace)) {
      return ['Reparto a domicilio', 'Reparto POS'].includes(getAutoGeneratedTraceLabel(trace))
        ? 'inventario-auto-egreso-home-row'
        : 'inventario-auto-egreso-row';
    }
    return trace.internalUse ? 'inventario-internal-use-row' : 'inventario-trace-row';
  };
  const getTraceTypeLabelHtml = (trace = {}) => isPosTrace(trace)
    ? `<span class="inventario-resolution-badge inventario-auto-egreso-badge is-pos" title="${escapeHtml(trace.note || 'Sincronizado por POS')}">${POS_LOGO}${escapeHtml(getAutoGeneratedTraceLabel(trace))}${(trace.note || '').includes('·') ? ` · ${escapeHtml(trace.note.split('·').pop().trim())}` : ''}</span>`
    : isAutoGeneratedCounterTrace(trace)
    ? `<span class="inventario-resolution-badge inventario-auto-egreso-badge ${getAutoGeneratedTraceLabel(trace) === 'Reparto a domicilio' ? 'is-home-delivery' : ''}"><i class="fa-solid ${getAutoGeneratedTraceLabel(trace) === 'Reparto a domicilio' ? 'fa-truck' : 'fa-robot'}"></i>${escapeHtml(getAutoGeneratedTraceLabel(trace))}</span>`
    : (trace.internalUse ? '<span class="inventario-resolution-badge">Uso interno en empresa</span>' : escapeHtml(trace.expiryDateAtProduction || 'No perecedero'));

  // Botón de la columna «Trazabilidad» de un consumo: producción → su trazabilidad; venta POS → ingreso → venta →
  // desglose (combos); autoegreso o uso interno → sin trazabilidad.
  const traceActionHtml = (trace = {}) => {
    const btn = (attr, val) => `<sl-button variant="default" size="small" type="button" class="inventario-threshold-btn" ${attr}="${escapeHtml(val)}"><i slot="prefix" class="fa-solid fa-users-viewfinder"></i><span>Trazabilidad</span></sl-button>`;
    if (isPosTrace(trace) && /^usage_pos_/.test(normalizeValue(trace.id))) return btn('data-open-pos-trace', trace.id);
    if (trace.internalUse || isAutoGeneratedCounterTrace(trace)) return '<span class="recetas-tag tone-neu">Sin trazabilidad</span>';
    return btn('data-open-production-trace', trace.productionId);
  };

  const hasEntryDetailRows = (entry) => getEntryTraceRows(entry).length > 0 || Boolean(getEntryResolutionRowData(entry)) || Boolean(entry?.isLite && entry.liteUsageCount);

  const canExpandAnyRows = (entries = [], collapseMap = {}) => entries.some((entry) => {
    if (!hasEntryDetailRows(entry)) return false;
    return collapseMap[entry.id] !== false;
  });

  const canCollapseAnyRows = (entries = [], collapseMap = {}) => entries.some((entry) => {
    if (!hasEntryDetailRows(entry)) return false;
    return collapseMap[entry.id] === false;
  });


  const buildTraceRowsForEntry = (entry) => getEntryTraceRows(entry).map((trace) => ({
    __isTrace: true,
    fechaHora: formatDateTime(trace.createdAt),
    fechaCaducidad: isAutoGeneratedCounterTrace(trace) ? getAutoGeneratedTraceLabel(trace) : (trace.internalUse ? 'Uso interno en empresa' : (trace.expiryDateAtProduction || 'No perecedero')),
    cantidad: `-${trace.displayAmount || formatUsageAmount(trace.kilosUsed)}`,
    factura: trace.ingredientLot || '-',
    proveedor: (trace.internalUse || isAutoGeneratedCounterTrace(trace)) ? providerLabel(entry.provider) : (trace.productionId || '-'),
    imagenes: 'Trazabilidad',
    productionId: (trace.internalUse || isAutoGeneratedCounterTrace(trace)) ? providerLabel(entry.provider) : (trace.productionId || '-'),
    internalUse: Boolean(trace.internalUse)
  }));

  const buildPrintableRowsForEntries = (entries, includeTrace = false) => {
    const rows = [];
    entries.forEach((entry) => {
      const resolutionRow = getEntryResolutionRowData(entry);
      const expiryMeta = getEntryExpiryMeta(entry);
      const detail = formatEntryDetailLabel(entry);
      rows.push({
        __isTrace: false,
        __tone: expiryMeta.isExpired ? 'expired' : 'normal',
        __expired: expiryMeta.isExpired,
        fechaHora: formatDateTime(entry.createdAt),
        fechaCaducidad: [entry.expiryDate || '-', getExpiryBadgeText(entry)].filter(Boolean).join(' · '),
        cantidad: `${detail.qtyLabel} · ${detail.availableLabel}`,
        factura: entry.invoiceNumber || '-',
        proveedor: providerLabel(entry.provider),
        imagenes: entryImageUrls(entry).length ? `Ver adjunto (${entryImageUrls(entry).length})` : 'Sin adjunto'
      });
      if (resolutionRow) {
        rows.push({
          __isTrace: true,
          __tone: isBlueResolutionStatus(resolutionRow.status) ? 'resolution' : 'normal',
          fechaHora: formatDateTime(resolutionRow.at),
          fechaCaducidad: resolutionRow.badge,
          cantidad: `-${resolutionRow.resolvedKg.toFixed(2)} kilos · disp. ${resolutionRow.availableKg.toFixed(3)} kg`,
          factura: entry.invoiceNumber || '-',
          proveedor: providerLabel(entry.provider),
          imagenes: 'Resolución'
        });
      }
      if (includeTrace) rows.push(...buildTraceRowsForEntry(entry));
    });
    return rows;
  };

  const buildExportRowsForEntries = (entries, includeTrace = false) => {
    const rows = [];
    entries.forEach((entry) => {
      const urls = entryImageUrls(entry);
      const resolutionRow = getEntryResolutionRowData(entry);
      rows.push({
        Fecha: formatDateTime(entry.createdAt),
        'Fecha caducidad': [entry.expiryDate || '-', getExpiryBadgeText(entry)].filter(Boolean).join(' · '),
        Cantidad: `${formatEntryDetailLabel(entry).qtyLabel} · ${formatEntryDetailLabel(entry).availableLabel}`,
        'N° factura': entry.invoiceNumber || '-',
        Lote: entry.lotNumber || '-',
        Proveedor: providerLabel(entry.provider),
        Imágenes: imageLinksText(entry),
        __firstImage: urls[0] || '',
        __tone: getEntryExpiryMeta(entry).isExpired ? 'expired' : 'normal'
      });
      if (resolutionRow) {
        rows.push({
          Fecha: `↳ ${formatDateTime(resolutionRow.at)}`,
          'Fecha caducidad': resolutionRow.badge,
          Cantidad: `-${resolutionRow.resolvedKg.toFixed(2)} kilos · disp. ${resolutionRow.availableKg.toFixed(3)} kg`,
          'N° factura': entry.invoiceNumber || '-',
          Lote: entry.lotNumber || '-',
          Proveedor: providerLabel(entry.provider),
          Imágenes: 'Resolución',
          __tone: isBlueResolutionStatus(resolutionRow.status) ? 'resolution_yellow' : 'normal'
        });
      }
      if (includeTrace) {
        buildTraceRowsForEntry(entry).forEach((trace) => {
          rows.push({
            Fecha: `↳ ${trace.fechaHora}`,
            'Fecha caducidad': trace.fechaCaducidad,
            Cantidad: trace.cantidad,
            'N° factura': '-',
            Lote: trace.factura,
            Proveedor: trace.proveedor,
            Imágenes: 'Trazabilidad',
            __tone: 'trace'
          });
        });
      }
    });
    return rows;
  };

  const viewerZoom = window.LJVisorZoom?.attach({
    stage: nodes.viewerStage,
    image: nodes.viewerImage,
    zoomIn: nodes.viewerZoomInBtn,
    zoomOut: nodes.viewerZoomOutBtn
  });

  const isViewerPdfUrl = (url) => /\.pdf(?:$|[?#])/i.test(String(url || '').split('?')[0] || '');

  const ensureViewerDocumentPlaceholder = () => {
    let node = document.getElementById('viewerDocumentPlaceholder');
    if (node) return node;
    node = document.createElement('div');
    node.id = 'viewerDocumentPlaceholder';
    node.className = 'viewer-document d-none';
    node.style.display = 'grid';
    node.style.alignContent = 'center';
    node.style.justifyItems = 'center';
    node.style.gap = '12px';
    node.style.padding = '28px';
    node.style.textAlign = 'center';
    node.style.color = 'var(--lj-accent)';
    nodes.viewerDocument?.insertAdjacentElement('afterend', node);
    return node;
  };

  const renderViewerImage = () => {
    const item = state.viewerImages[state.viewerIndex];
    if (!item || !nodes.viewerImage) return;
    if (nodes.viewerCounter) {
      nodes.viewerCounter.textContent = `${state.viewerIndex + 1}/${state.viewerImages.length}`;
      nodes.viewerCounter.classList.toggle('d-none', state.viewerImages.length <= 1);
    }
    const isPdf = isViewerPdfUrl(item.src);
    const pdfPlaceholder = ensureViewerDocumentPlaceholder();
    if (nodes.viewerDownloadBtn) {
      nodes.viewerDownloadBtn.href = item.original || item.src || '#';
      const rawName = String(item.original || item.src || '').split('/').pop()?.split('?')[0] || 'adjunto';
      nodes.viewerDownloadBtn.download = decodeURIComponent(rawName) || 'adjunto';
    }
    nodes.viewerStage?.classList.toggle('is-document', isPdf);
    nodes.viewerStage?.classList.toggle('is-image', !isPdf);
    nodes.viewerImage.classList.toggle('d-none', isPdf);
    nodes.viewerImage.setAttribute('draggable', 'false');
    nodes.viewerZoomInBtn?.classList.toggle('d-none', isPdf);
    nodes.viewerZoomOutBtn?.classList.toggle('d-none', isPdf);
    nodes.viewerStageSpinner?.classList.remove('d-none');
    nodes.viewerImage.classList.remove('is-loaded');
    if (isPdf && !item.sinPaginas && window.LJVisorZoom?.usarPaginas()) {
      // En celular el PDF dentro de un iframe no se puede mirar bien: se muestra como imágenes.
      nodes.viewerDocument?.classList.add('d-none');
      pdfPlaceholder?.classList.add('d-none');
      window.LJVisorZoom.expandirPdf(state.viewerImages, state.viewerIndex).then(() => {
        if (state.viewerImages[state.viewerIndex]?.src === item.src && !item.sinPaginas) return;
        renderViewerImage();
      });
      return;
    }
    if (isPdf) {
      // Mostramos el PDF INLINE en el iframe. Si por algún motivo el browser
      // no lo soporta o el iframe falla, dejamos el placeholder como fallback.
      if (nodes.viewerDocument) {
        nodes.viewerDocument.classList.remove('d-none');
        // Usamos #toolbar=1&view=FitH para que arranque ajustado al ancho.
        nodes.viewerDocument.src = `${item.src}#view=FitH`;
        nodes.viewerDocument.onload = () => {
          nodes.viewerStageSpinner?.classList.add('d-none');
        };
      }
      // Placeholder oculto cuando el iframe está activo.
      pdfPlaceholder?.classList.add('d-none');
      if (pdfPlaceholder) {
        // Igual lo poblamos como fallback por si el iframe se rompe a futuro.
        pdfPlaceholder.innerHTML = `<i class="fa-regular fa-file-pdf" style="font-size:44px;color:var(--lj-danger);"></i><strong>Documento PDF adjunto</strong><p style="margin:0;color:var(--lj-muted);">Si el visor interno no carga el PDF, abrilo en una pestaña.</p><sl-button variant="primary" href="${escapeHtml(item.src)}" target="_blank" rel="noopener noreferrer"><i slot="prefix" class="fa-solid fa-up-right-from-square"></i><span>Abrir PDF</span></sl-button>`;
      }
      nodes.viewerImage.src = '';
      return;
    }
    // No es PDF: ocultamos iframe y placeholder, mostramos imagen.
    if (nodes.viewerDocument) {
      nodes.viewerDocument.classList.add('d-none');
      nodes.viewerDocument.src = '';
      nodes.viewerDocument.onload = null;
    }
    pdfPlaceholder?.classList.add('d-none');
    viewerZoom?.reset();
    nodes.viewerImage.src = item.src;
  };

  const openAttachmentViewer = async (entries, startIndex = 0, title = 'Adjuntos') => {
    const images = entries.flatMap((item) => entryImageUrls(item).map((url) => ({ src: url })));
    if (!images.length || !nodes.imageViewerModal) return;
    const viewerTitle = nodes.imageViewerModal.querySelector('.lj-dialog-heading');
    if (viewerTitle) viewerTitle.textContent = title;
    state.viewerImages = images;
    state.viewerIndex = Math.min(Math.max(0, startIndex), images.length - 1);
    viewerZoom?.reset();
    renderViewerImage();
    // Los sl-dialog comparten z-index y se apilan por orden en el DOM: lo movemos al final
    // del body (estando cerrado) para que quede arriba de cualquier modal o alerta abierta.
    if (!nodes.imageViewerModal.open && nodes.imageViewerModal !== document.body.lastElementChild) {
      document.body.append(nodes.imageViewerModal);
    }
    LJModal.open(nodes.imageViewerModal);
  };

  window.laJamoneraOpenImageViewer = openAttachmentViewer;


  const inDateRange = (value, from, to) => {
    const dateIso = normalizeIsoDate(value);
    if (!dateIso) return false;
    if (from && dateIso < from) return false;
    if (to && dateIso > to) return false;
    return true;
  };

  const getFilteredEntries = (entries) => {
    const search = normalizeLower(state.tableSearch);
    const range = parseRangeValue(state.tableDateRange);
    return entries.filter((entry) => {
      if (search) {
        const blob = [entry.entryDate, entry.expiryDate, entry.invoiceNumber, entry.provider, entry.qty, entry.unit].map(normalizeLower).join(' ');
        if (!blob.includes(search)) return false;
      }
      if ((range.from || range.to) && !inDateRange(entry.entryDate, range.from, range.to)) return false;
      return true;
    });
  };

  const isPdfAttachmentUrl = (url) => {
    const raw = String(url || '').split('?')[0] || '';
    try {
      return /\.pdf(?:$|[?#])/i.test(decodeURIComponent(raw));
    } catch (_) {
      return /\.pdf(?:$|[?#])/i.test(raw);
    }
  };

  const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

  const isFirebaseStorageUrl = (url) => /firebasestorage\.googleapis\.com|\.firebasestorage\.app/i.test(String(url || ''));

  const fetchPrintableBlob = async (url) => {
    const safeUrl = normalizeValue(url);
    // Imagenes de Storage: via Cloud Function (reemplazo de cors.sh) para sumar cabeceras CORS.
    if (isFirebaseStorageUrl(safeUrl) && window.laJamoneraProxy) {
      return window.laJamoneraProxy.imageResponse(safeUrl);
    }
    return fetch(safeUrl, { cache: 'force-cache', mode: 'cors' });
  };

  const loadPrintableImageSrc = async (url) => {
    const safeUrl = normalizeValue(url);
    if (!safeUrl || /^data:image\//i.test(safeUrl) || isPdfAttachmentUrl(safeUrl)) return safeUrl;
    try {
      const response = await fetchPrintableBlob(safeUrl);
      if (!response.ok) return safeUrl;
      const blob = await response.blob();
      if (!String(blob.type || '').startsWith('image/')) return safeUrl;
      return await blobToDataUrl(blob);
    } catch (_) {
      return safeUrl;
    }
  };

  const preloadImages = async (urls) => {
    const uniqueUrls = [...new Set(urls.filter(Boolean))];
    const printableMap = {};
    if (!uniqueUrls.length) return printableMap;

    await openIosSwal({
      title: 'Preparando impresión...',
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Preparando impresión"></sl-spinner></div>',
      allowOutsideClick: false,
      showConfirmButton: false,
      didOpen: async () => {
        await Promise.all(uniqueUrls.map(async (url) => {
          printableMap[url] = await loadPrintableImageSrc(url);
          if (printableMap[url] !== url || isPdfAttachmentUrl(url)) return;
          await new Promise((resolve) => {
            const img = new Image();
            img.onload = resolve;
            img.onerror = resolve;
            img.src = url;
          });
        }));
        Swal.close();
      }
    });
    return printableMap;
  };

  const openPrintEntries = async (ingredient, entries) => {
    const ask = await openIosSwal({
      title: 'Imprimir historial',
      html: '<p>¿Querés incluir imágenes adjuntas en la impresión?</p>',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'Incluir',
      denyButtonText: 'No incluir',
      cancelButtonText: 'Cancelar',
      customClass: {
        confirmButton: 'ios-btn-success',
        denyButton: 'ios-btn-danger ios-btn-deny-critical',
        cancelButton: 'ios-btn-secondary'
      }
    });
    if (!ask.isConfirmed && !ask.isDenied) return;

    const includeImages = ask.isConfirmed;

    const askTrace = await openIosSwal({
      title: 'Incluir trazabilidad',
      html: '<p>¿Querés incluir los datos colapsados de trazabilidad?</p>',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'Incluir',
      denyButtonText: 'No incluir',
      cancelButtonText: 'Cancelar',
      customClass: {
        confirmButton: 'ios-btn-success',
        denyButton: 'ios-btn-danger ios-btn-deny-critical',
        cancelButton: 'ios-btn-secondary'
      }
    });
    if (!askTrace.isConfirmed && !askTrace.isDenied) return;

    const includeTrace = askTrace.isConfirmed;

    if (includeImages) {
      await preloadImages(entries.flatMap((entry) => entryImageUrls(entry)).concat([ingredient.imageUrl]));
    }

    const tableRows = entries.flatMap((entry, index) => {
      const expiryMeta = getEntryExpiryMeta(entry);
      const expiryBadge = getExpiryBadgeText(entry);
      const detail = formatEntryDetailLabel(entry);
      const strikeClass = expiryMeta.isExpired ? ' style="text-decoration:line-through;font-weight:700;color:#b42338"' : '';
      const mainRow = `<tr class="inventario-row-tone ${index % 2 === 0 ? 'is-even-row' : 'is-odd-row'}${expiryMeta.isExpired ? ' is-expired-row-print' : ''}"><td>${escapeHtml(formatDateTime(entry.createdAt))}</td><td>${escapeHtml(entry.expiryDate || '-')}${expiryBadge ? `<br><small style="color:#b42338;font-weight:700">${escapeHtml(expiryBadge)}</small>` : ''}</td><td><span${strikeClass}>${escapeHtml(detail.qtyLabel)}</span><br><small${strikeClass}>${escapeHtml(detail.availableLabel)}</small></td><td><span${strikeClass}>${escapeHtml(detail.qtyLabel)}</span></td><td class="is-code">${escapeHtml(entry.invoiceNumber || '-')}</td><td class="inventario-provider-cell">${escapeHtml(providerLabel(entry.provider))}</td><td>${includeImages ? (entryImageUrls(entry).length ? `Ver adjunto (${entryImageUrls(entry).length})` : 'Sin adjunto') : (entryImageUrls(entry).length ? `Posee ${entryImageUrls(entry).length} adjunto/s` : 'Sin adjunto')}</td></tr>`;
      const resolution = getEntryResolutionRowData(entry);
      const resolutionRow = resolution
        ? `<tr class="is-resolution-row-print"><td>${escapeHtml(`↳ ${formatDateTime(resolution.at)}`)}</td><td>${escapeHtml(entry.expiryDate || '-')}</td><td>${escapeHtml(`-${resolution.resolvedKg.toFixed(2)} kilos`)}</td><td>${escapeHtml(resolution.badge)}</td><td class="is-code">${escapeHtml(entry.invoiceNumber || '-')}</td><td class="inventario-provider-cell">${escapeHtml(providerLabel(entry.provider))}</td><td>Resolución</td></tr>`
        : '';
      if (!includeTrace) return [mainRow, resolutionRow].filter(Boolean);
      const traceRows = buildTraceRowsForEntry(entry).map((trace) => `<tr class="is-trace-row"><td>${escapeHtml(`↳ ${trace.fechaHora}`)}</td><td>${escapeHtml(trace.fechaCaducidad || '-')}</td><td>${escapeHtml(trace.cantidad)}</td><td>${escapeHtml(trace.factura)}</td><td>${escapeHtml(trace.proveedor)}</td><td class="inventario-provider-cell">Trazabilidad</td><td></td></tr>`);
      return [mainRow, resolutionRow, ...traceRows].filter(Boolean);
    }).join('');

    const imagesHtml = includeImages
      ? `<section><h2 style="margin:16px 0 10px;font-size:18px;">Imágenes adjuntas</h2><div style="display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));">${entries.flatMap((entry) => entryImageUrls(entry).map((url, idx) => `<figure style="margin:0;border:1px solid #d7def2;border-radius:12px;padding:10px;background:#fff;"><img src="${url}" style="width:100%;max-height:320px;object-fit:contain;border-radius:10px;"/><figcaption style="font-size:12px;color:#4b5f8e;margin-top:6px;">${escapeHtml(entry.invoiceNumber || '-')} · ${escapeHtml(entry.entryDate || '-')} · ${idx + 1}</figcaption></figure>`)).join('')}</div></section>`
      : '';

    const printWindow = window.open('', '_blank', 'width=1300,height=900');
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head>
          <title>Historial inventario - ${escapeHtml(capitalize(ingredient.name))}</title>
          <style>
            body{font-family:Inter,Arial,sans-serif;padding:20px;color:#1f2a44}
            table{width:100%;border-collapse:collapse}
            th,td{border:1px solid #d7def2;padding:6px;font-size:11px;vertical-align:top}
            th{background:#eef3ff;font-size:10px;text-transform:uppercase;letter-spacing:.04em}
            .is-trace-row td{background:#ffecef}
            .is-resolution-row-print td{background:#fff6d9}
            .is-expired-row-print td{background:#ffecef}
          </style>
        </head>
        <body>
          <h1>Ingresos por período • La Jamonera</h1>
          <section style="margin-bottom:14px;">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">${ingredient.imageUrl ? `<img src="${ingredient.imageUrl}" style="width:62px;height:62px;border-radius:999px;object-fit:cover;border:1px solid #d7def2;">` : ''}<div><h2 style="margin:0;font-size:18px;">${escapeHtml(capitalize(ingredient.name))}</h2><p style="margin:0;color:#55607f;font-size:12px;">${escapeHtml(sentenceCase(ingredient.description || 'Sin descripción'))}</p></div></div>
            <table>
              <thead><tr><th>Fecha y hora</th><th>Fecha vencimiento</th><th>Cantidad / Disp.</th><th class="is-num">Cantidad</th><th>N° factura</th><th>Proveedor</th><th>Imagen</th></tr></thead>
              <tbody>${tableRows || '<tr><td colspan="7">Sin datos</td></tr>'}</tbody>
            </table>
          </section>
          ${imagesHtml}
        </body>
      </html>`);
    printWindow.document.close();
    printWindow.focus();
    await waitPrintAssets(printWindow);
    printWindow.print();
  };


  const openPrintGlobalPeriod = async (rows) => {
    const ask = await openIosSwal({
      title: 'Imprimir período',
      html: '<p>¿Querés incluir imágenes adjuntas?</p>',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'Incluir',
      denyButtonText: 'No incluir',
      cancelButtonText: 'Cancelar',
      customClass: {
        confirmButton: 'ios-btn-success',
        denyButton: 'ios-btn-danger ios-btn-deny-critical',
        cancelButton: 'ios-btn-secondary'
      }
    });
    if (!ask.isConfirmed && !ask.isDenied) return;
    const includeImages = ask.isConfirmed;

    const askTrace = await openIosSwal({
      title: 'Incluir trazabilidad',
      html: '<p>¿Querés incluir los datos colapsados de trazabilidad?</p>',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'Incluir',
      denyButtonText: 'No incluir',
      cancelButtonText: 'Cancelar',
      customClass: {
        confirmButton: 'ios-btn-success',
        denyButton: 'ios-btn-danger ios-btn-deny-critical',
        cancelButton: 'ios-btn-secondary'
      }
    });
    if (!askTrace.isConfirmed && !askTrace.isDenied) return;
    const includeTrace = askTrace.isConfirmed;

    const selector = await openProductsScopeSelector('Selector de productos');
    if (!selector.isConfirmed) return;

    const excluded = new Set(selector.value.mode === 'exclude' ? selector.value.selected : []);
    const scopedRows = rows.filter((row) => !excluded.has(row.ingredientId));
    const printableImageMap = includeImages
      ? await preloadImages(scopedRows.flatMap((row) => row.invoiceImageUrls || []).concat(scopedRows.map((row) => row.ingredientImageUrl)))
      : {};
    const printableImageSrc = (url) => printableImageMap[url] || url;
    const renderPrintableAttachment = (row, url, idx) => {
      const caption = `${row.ingredientName} · ${row.entryDate} · ${idx + 1}`;
      if (isPdfAttachmentUrl(url)) {
        return `<figure style="margin:0;border:1px solid #d7def2;border-radius:12px;padding:10px;background:#fff;"><div style="min-height:120px;display:flex;align-items:center;justify-content:center;border:1px dashed #b9c8eb;border-radius:10px;color:#31569b;font-weight:800;">PDF adjunto</div><figcaption style="font-size:12px;color:#4b5f8e;margin-top:6px;">${escapeHtml(caption)}</figcaption><a href="${escapeHtml(url)}" target="_blank" rel="noopener" style="font-size:11px;color:#31569b;">Abrir PDF</a></figure>`;
      }
      return `<figure style="margin:0;border:1px solid #d7def2;border-radius:12px;padding:10px;background:#fff;"><img src="${escapeHtml(printableImageSrc(url))}" style="width:100%;max-height:320px;object-fit:contain;border-radius:10px;"/><figcaption style="font-size:12px;color:#4b5f8e;margin-top:6px;">${escapeHtml(caption)}</figcaption></figure>`;
    };

    const grouped = scopedRows.reduce((acc, row) => {
      acc[row.ingredientId] = acc[row.ingredientId] || [];
      acc[row.ingredientId].push(row);
      return acc;
    }, {});

    const content = Object.keys(grouped).map((ingredientId) => {
      const productRows = grouped[ingredientId];
      const head = productRows[0];
      const tableRows = productRows.flatMap((row) => {
        const expiryMeta = getEntryExpiryMeta(row); const expiryBadge = getExpiryBadgeText(row); const detail = formatEntryDetailLabel(row); const strikeClass = expiryMeta.isExpired ? ' style="text-decoration:line-through;font-weight:700;color:#b42338"' : ''; const mainRow = `<tr${expiryMeta.isExpired ? ' style="background:#ffecef"' : ''}><td>${escapeHtml(row.entryDateTime)}</td><td>${escapeHtml(row.noPerecedero ? 'No perecedero' : (row.expiryDate || 'No perecedero'))}${expiryBadge ? `<br><small style="color:#b42338;font-weight:700">${escapeHtml(expiryBadge)}</small>` : ''}</td><td><span${strikeClass}>${escapeHtml(detail.qtyLabel)}</span><br><small${strikeClass}>${escapeHtml(detail.availableLabel)}</small></td><td><span${strikeClass}>${escapeHtml(detail.qtyLabel)}</span></td><td>${escapeHtml(row.invoiceNumber)}</td><td class="inventario-provider-cell">${escapeHtml(row.provider)}</td><td>${includeImages ? (row.invoiceImageUrls?.length ? `Ver adjunto (${row.invoiceImageUrls.length})` : 'Sin adjunto') : (row.invoiceImageUrls?.length ? `Posee ${row.invoiceImageUrls.length} adjunto/s` : 'Sin adjunto')}</td></tr>`;
        const resolution = getEntryResolutionRowData(row);
        const resolutionRow = resolution ? `<tr style="background:#fff6d9;"><td>${escapeHtml(`↳ ${formatDateTime(resolution.at)}`)}</td><td>${escapeHtml(row.noPerecedero ? 'No perecedero' : (row.expiryDate || 'No perecedero'))}</td><td>${escapeHtml(`-${resolution.resolvedKg.toFixed(2)} kilos`)}</td><td>${escapeHtml(resolution.badge)}</td><td>${escapeHtml(row.invoiceNumber || '-')}</td><td class="inventario-provider-cell">${escapeHtml(row.provider || '-')}</td><td>Resolución</td></tr>` : '';
        if (!includeTrace) return [mainRow, resolutionRow].filter(Boolean);
        const traceRows = buildTraceRowsForEntry(row).map((trace) => `<tr style="background:#ffecef;"><td>${escapeHtml(`↳ ${trace.fechaHora}`)}</td><td>${escapeHtml(trace.fechaCaducidad || '-')}</td><td>${escapeHtml(trace.cantidad)}</td><td>${escapeHtml(trace.factura)}</td><td>${escapeHtml(trace.proveedor)}</td><td class="inventario-provider-cell">Trazabilidad</td><td></td></tr>`);
        return [mainRow, resolutionRow, ...traceRows].filter(Boolean);
      }).join('');
      return `<section style="margin-bottom:14px;"><div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">${head.ingredientImageUrl ? `<img src="${escapeHtml(printableImageSrc(head.ingredientImageUrl))}" style="width:62px;height:62px;border-radius:999px;object-fit:cover;border:1px solid #d7def2;">` : ''}<div><h2 style="margin:0;font-size:18px;">${escapeHtml(head.ingredientName)}</h2><p style="margin:0;color:#55607f;font-size:12px;">${escapeHtml(head.ingredientDescription)}</p></div></div><table><thead><tr><th>Fecha y hora</th><th>Fecha vencimiento</th><th>Cantidad / Disp.</th><th class="is-num">Cantidad</th><th>N° factura</th><th>Proveedor</th><th>Imagen</th></tr></thead><tbody>${tableRows}</tbody></table></section>`;
    }).join('');

    const imagesHtml = includeImages
      ? `<section><h2 style="margin:16px 0 10px;font-size:18px;">Imágenes adjuntas del período</h2><div style="display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));">${scopedRows.flatMap((row) => (row.invoiceImageUrls || []).map((url, idx) => renderPrintableAttachment(row, url, idx))).join('')}</div></section>`
      : '';

    const win = window.open('', '_blank', 'width=1300,height=900');
    if (!win) return;
    const range = parseRangeValue(state.dashboardDateRange);
    const title = range.from && range.to ? `Ingresos del ${range.from.split('-').reverse().join('/')} al ${range.to.split('-').reverse().join('/')}` : 'Ingresos por período • La Jamonera';
    win.document.write(`<html><head><title>${title}</title><style>body{font-family:Inter,Arial;padding:20px;color:#1f2a44}table{width:100%;border-collapse:collapse}th,td{border:1px solid #d7def2;padding:6px;font-size:11px}th{background:#eef3ff;font-size:10px;text-transform:uppercase;letter-spacing:.04em}</style></head><body><h1>${title}</h1>${content || '<p>Sin datos.</p>'}${imagesHtml}</body></html>`);
    win.document.close();
    win.focus();
    await waitPrintAssets(win);
    win.print();
  };

  // Imprime un HTML en un iframe oculto: no depende de que el navegador permita abrir ventanas (window.open
  // después de varios await lo bloquea como popup y la planilla no aparecía).
  const printHtmlInFrame = async (html) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(frame);
    const win = frame.contentWindow;
    win.document.open();
    win.document.write(html);
    win.document.close();
    await waitPrintAssets(win);
    win.focus();
    win.print();
    setTimeout(() => frame.remove(), 60000);
  };

  // Panel de avance propio (no usa Swal: así no se pisa con los diálogos y siempre se ve qué está haciendo).
  const crearAvance = (titulo, pasos) => {
    const box = document.createElement('div');
    box.className = 'inv-avance';
    box.innerHTML = `<div class="inv-avance-card" role="status" aria-live="polite"><b>${escapeHtml(titulo)}</b><ol>${pasos.map((texto, i) => `<li data-paso="${i}" class="is-espera"><span class="inv-avance-ico"><i class="fa-regular fa-circle"></i></span><span class="inv-avance-txt">${escapeHtml(texto)}</span></li>`).join('')}</ol></div>`;
    document.body.appendChild(box);
    const iconos = { espera: 'fa-regular fa-circle', run: 'fa-solid fa-spinner fa-spin', ok: 'fa-solid fa-check', error: 'fa-solid fa-xmark' };
    return {
      paso(i, estado, texto) {
        const li = box.querySelector(`[data-paso="${i}"]`);
        if (!li) return;
        li.className = `is-${estado}`;
        li.querySelector('.inv-avance-ico').innerHTML = `<i class="${iconos[estado]}"></i>`;
        if (texto) li.querySelector('.inv-avance-txt').textContent = texto;
      },
      cerrar() { box.remove(); }
    };
  };

  // Materias primas = ingredientes que usan las recetas (RPC pos_materia_prima, la misma del modo «materia prima»).
  const cargarMateriaPrima = async () => {
    if (state.materiaPrima?.size) return;
    const client = window.supabaseLaJamonera;
    if (!client?.rpc) return;
    const { data } = await client.rpc('pos_materia_prima');
    state.materiaPrima = new Set((data || []).map((x) => (typeof x === 'string' ? x : Object.values(x || {})[0])).filter(Boolean));
  };

  const leerUsuariosEncargados = async () => {
    await window.laJamoneraReady;
    const usersMap = safeObject(await window.dbLaJamoneraRest.read('/informes/users'));
    return Object.values(usersMap)
      .map((item) => ({
        id: normalizeValue(item.id || item.email || makeId('user')),
        fullName: normalizeValue(item.fullName || item.name || item.email || 'Usuario'),
        role: normalizeValue(item.position || item.role || item.sector || 'Encargado'),
        photoUrl: normalizeValue(item.photoUrl || '')
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'));
  };

  // Todo en una sola ventana: rango, tipo, qué incluir, encargado y productos a excluir.
  const abrirOpcionesPlanilla = async (users) => {
    const opcion = (name, value, icon, titulo, texto, checked) => `<label class="inv-pl-opc"><input type="radio" name="${name}" value="${value}" ${checked ? 'checked' : ''}><span><i class="${icon}"></i><b>${titulo}</b><small>${texto}</small></span></label>`;
    const iniciales = (name) => (String(name).split(/\s+/).filter(Boolean).map((p) => p[0]).join('').slice(0, 2) || 'US').toUpperCase();
    const result = await openIosSwal({
      ljModal: true,
      title: 'Planilla de ingresos',
      width: 'min(720px, 96vw)',
      html: `<div class="inv-pl">
        <section><h4><i class="fa-regular fa-calendar"></i> Período</h4><input id="plRango" class="lj-input" placeholder="Elegí desde y hasta" autocomplete="off"></section>
        <section><h4><i class="fa-solid fa-temperature-low"></i> Materias primas</h4><div class="inv-pl-opcs">
          ${opcion('plTipo', 'per', 'fa-solid fa-snowflake', 'Perecederas', 'Carne, lácteos, frescos', true)}
          ${opcion('plTipo', 'noper', 'fa-solid fa-box', 'No perecederas', 'Especias, insumos, envases', false)}
        </div></section>
        <section><h4><i class="fa-solid fa-industry"></i> Qué ingresos</h4><div class="inv-pl-opcs">
          ${opcion('plUso', 'prod', 'fa-solid fa-industry', 'Sólo producción', 'Materias primas de las recetas · sin venta en local ni salón', true)}
          ${opcion('plUso', 'todos', 'fa-solid fa-list', 'Todos', 'Todo lo que ingresó en el período', false)}
        </div></section>
        <section><h4><i class="fa-solid fa-user-check"></i> Encargado de recepción</h4>
          <div class="inv-pl-users">${users.map((u, i) => `<label class="inv-pl-user"><input type="radio" name="plUser" value="${escapeHtml(u.id)}" ${i === 0 ? '' : ''}><span>${u.photoUrl ? `<img src="${escapeHtml(u.photoUrl)}" alt="" loading="lazy">` : `<em>${escapeHtml(iniciales(u.fullName))}</em>`}<b>${escapeHtml(u.fullName)}</b><small>${escapeHtml(u.role)}</small></span></label>`).join('') || '<p class="text-muted">No hay usuarios cargados.</p>'}</div>
        </section>
        <details class="inv-pl-excluir"><summary><i class="fa-solid fa-filter"></i> Excluir productos (opcional)</summary>
          <input id="plBuscar" class="lj-input" placeholder="Buscar producto" autocomplete="off">
          <div class="inv-pl-prods" id="plProds"></div>
        </details>
      </div>`,
      showCancelButton: true,
      confirmButtonText: 'Generar planilla',
      cancelButtonText: 'Cancelar',
      didOpen: (popup) => {
        const root = popup || document;
        const input = root.querySelector('#plRango');
        if (window.flatpickr && input) {
          window.flatpickr(input, { locale: window.flatpickr.l10ns?.es || undefined, mode: 'range', dateFormat: 'Y-m-d', allowInput: false, disableMobile: true, defaultDate: getDefaultRangeDates(state.dashboardDateRange) });
        }
        // La lista de productos se arma recién al abrir «Excluir» (son cientos y demoraban la ventana).
        const det = root.querySelector('.inv-pl-excluir');
        const host = root.querySelector('#plProds');
        det?.addEventListener('toggle', () => {
          if (!det.open || host.dataset.listo) return;
          host.dataset.listo = '1';
          host.innerHTML = Object.values(state.ingredientes).sort((a, b) => String(a.name).localeCompare(String(b.name), 'es'))
            .map((item) => `<label class="inv-pl-prod" data-nombre="${escapeHtml(normalizeLower(item.name))}"><input type="checkbox" value="${escapeHtml(item.id)}"><span>${escapeHtml(capitalize(item.name))}</span></label>`).join('');
        });
        root.querySelector('#plBuscar')?.addEventListener('input', (event) => {
          const q = normalizeLower(event.target.value);
          host.querySelectorAll('.inv-pl-prod').forEach((node) => node.classList.toggle('d-none', Boolean(q) && !node.dataset.nombre.includes(q)));
        });
      },
      preConfirm: () => {
        const root = Swal.getHtmlContainer() || document;
        const rango = parseRangeValue(normalizeValue(root.querySelector('#plRango')?.value));
        if (!rango.from || !rango.to) { Swal.showValidationMessage('Elegí el período completo (desde y hasta).'); return false; }
        const userId = root.querySelector('input[name="plUser"]:checked')?.value || '';
        if (!userId) { Swal.showValidationMessage('Elegí el encargado de recepción.'); return false; }
        return {
          rango,
          perecederas: root.querySelector('input[name="plTipo"]:checked')?.value !== 'noper',
          soloProduccion: root.querySelector('input[name="plUso"]:checked')?.value !== 'todos',
          encargado: users.find((u) => u.id === userId) || null,
          excluidos: [...root.querySelectorAll('#plProds input:checked')].map((node) => node.value)
        };
      }
    });
    return result.isConfirmed ? result.value : null;
  };

  // Planilla de ingresos con el formato del Registro de Ingreso de Materias Primas (PRO-ING-01 v01):
  // Fecha y hora · Producto · Proveedor · Cant. · Lote/CS · Vto. · Temp. · Rechazo · Observaciones · Controló.
  const openIngresosWeeklySheet = async () => {
    const carga = crearAvance('Planilla de ingresos', ['Cargando ingresos y encargados']);
    carga.paso(0, 'run');
    let users = [];
    try {
      [, users] = await Promise.all([ensurePeriodLotsLoaded(), leerUsuariosEncargados(), cargarMateriaPrima()]);
    } finally {
      carga.cerrar();
    }
    const op = await abrirOpcionesPlanilla(users);
    if (!op) return;

    // Producción = materias primas que usan las recetas (no lo que se revende, como la mayonesa), sin venta en local, salón ni uso interno.
    const vaAProduccion = (row) => state.materiaPrima?.has(row.ingredientId) && !row.ventaLocal && !row.usoInternoEmpresa && !(row.lotModo && normalizeUpper(row.destino) === 'S');
    const excluidos = new Set(op.excluidos);
    const scopedRows = getGlobalFilteredEntries(true)
      .filter((row) => inDateRange(row.entryDate, op.rango.from, op.rango.to))
      .filter((row) => !excluidos.has(row.ingredientId))
      .filter((row) => !row.esBatch) // el adobo es elaboración propia (batch), no un ingreso de materia prima
      .filter((row) => (op.perecederas ? resolveIngredientPerishableFlag(row.ingredientId) : !resolveIngredientPerishableFlag(row.ingredientId)))
      .filter((row) => !op.soloProduccion || vaAProduccion(row))
      .sort((a, b) => String(a.entryDate).localeCompare(String(b.entryDate)) || Number(a.createdAt || 0) - Number(b.createdAt || 0));
    if (!scopedRows.length) {
      await openIosSwal({ title: 'Sin resultados', html: '<p>No hay ingresos para lo que elegiste en ese período.</p>', icon: 'warning' });
      return;
    }

    const avance = crearAvance('Generando planilla', [`${scopedRows.length} ingresos del período`, 'Temperaturas de recepción (IA)', 'Fotos de productos y proveedores', 'Armando la planilla']);
    avance.paso(0, 'ok');
    try {
      avance.paso(1, 'run', 'Temperaturas de recepción: la IA está analizando…');
      avance.paso(2, 'run');
      const [tempMap] = await Promise.all([
        estimateIngresoTemperatures(scopedRows).then((map) => { avance.paso(1, 'ok', 'Temperaturas de recepción listas'); return map; }),
        preloadImages([...scopedRows.map((row) => sanitizeImageUrl(resolveProvider(row.provider)?.photoUrl)), ...scopedRows.map((row) => row.ingredientImageUrl)].filter(Boolean)).then(() => avance.paso(2, 'ok'))
      ]);
      avance.paso(3, 'run');
      const encargado = op.encargado;
      const iniciales = (name) => String(name || '').split(/\s+/).filter(Boolean).map((p) => `${p[0].toUpperCase()}.`).join('');
      const controlo = encargado ? iniciales(encargado.fullName) : '—';
      const tipo = op.perecederas ? 'PERECEDERAS' : 'NO PERECEDERAS';
      const corta = (iso) => { const v = normalizeIsoDate(iso); if (!v) return ''; const [y, m, d] = v.split('-'); return `${d}/${m}/${y.slice(2)}`; };
      const fechaHora = (row) => `${corta(row.entryDate) || '—'}<br><small>${escapeHtml(formatTimeOnly(row.createdAt))}</small>`;
      const cantidad = (row) => `${Number(row.qty || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 })} ${escapeHtml(getMeasureAbbr(row.unit || '') || row.unit || '')}${row.packageQty ? ` x${row.packageQty}` : ''}`;
      const loteCs = (row) => {
        const lote = normalizeUpper(row.lotNumber || row.invoiceNumber || '—');
        const cs = normalizeValue(row.ptNumero) || (normalizeValue(row.ptSolicitud) ? `Solic. ${row.ptSolicitud}` : '');
        return `<b>${escapeHtml(lote)}</b>${cs && !lote.endsWith('*') ? `<br><small>CS ${escapeHtml(cs)}</small>` : ''}`;
      };
      const vto = (row) => (row.noPerecedero || !normalizeIsoDate(row.expiryDate) ? 'No perecedero' : corta(row.expiryDate));
      const observaciones = (row) => {
        const obs = [];
        if (normalizeUpper(row.lotNumber).endsWith('*')) obs.push('Lote = N° PT. Permiso sin tropa ni fecha de faena.');
        if (normalizeValue(row.lotNota)) obs.push(row.lotNota);
        if (row.ventaLocal) obs.push('Venta en local.');
        return obs.length ? escapeHtml(obs.join(' ')) : '—';
      };
      const proveedorHtml = (row) => {
        const provider = resolveProvider(row.provider);
        const name = provider?.name || String(row.provider || '—');
        const photo = sanitizeImageUrl(provider?.photoUrl);
        const rne = normalizeValue(provider?.rne?.number);
        return `<div class="prov">${photo ? `<img src="${escapeHtml(photo)}" alt="">` : `<span class="prov-ini">${escapeHtml(providerInitials(name))}</span>`}<div><b>${escapeHtml(name)}</b>${rne ? `<small>RNE ${escapeHtml(rne)}</small>` : ''}</div></div>`;
      };
      const weeks = Object.values(scopedRows.reduce((acc, row) => {
        const weekStart = mondayStartIso(row.entryDate || '');
        if (!weekStart) return acc;
        if (!acc[weekStart]) acc[weekStart] = { weekStart, weekEnd: addIsoDays(weekStart, 6), rows: [] };
        acc[weekStart].rows.push(row);
        return acc;
      }, {})).sort((a, b) => a.weekStart.localeCompare(b.weekStart));
      const logo = new URL('./IMG/La Jamonera App 180.png', window.location.href).href;
      const kgDe = (rows) => rows.reduce((t, row) => t + (Number(row.qtyKg) || 0), 0);
      const kgTxt = (v) => `${v.toLocaleString('es-AR', { maximumFractionDigits: 1 })} kg`;
      const diaTxt = (iso) => { const t = new Date(`${iso}T12:00:00`); return Number.isNaN(t.getTime()) ? iso : t.toLocaleDateString('es-AR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }); };
      const productoHtml = (row) => `<div class="prod">${row.ingredientImageUrl ? `<img src="${escapeHtml(row.ingredientImageUrl)}" alt="">` : '<span class="prod-ini"></span>'}<b>${escapeHtml(capitalize(row.ingredientName || '—'))}</b></div>`;
      const filaHtml = (row) => `<tr>
              <td class="c">${fechaHora(row)}</td>
              <td>${productoHtml(row)}</td>
              <td>${proveedorHtml(row)}</td>
              <td class="n">${cantidad(row)}</td>
              <td class="c lote">${loteCs(row)}</td>
              <td class="c">${vto(row)}</td>
              <td class="c">${escapeHtml(String(tempMap[`${row.ingredientId}|${row.entryId}`] || '—'))}</td>
              <td class="c"><span class="no">NO</span></td>
              <td class="obs">${observaciones(row)}</td>
              <td class="c ctrl">${escapeHtml(controlo)}</td>
            </tr>`;
      const sections = weeks.map((week) => {
        const dias = Object.entries(week.rows.reduce((acc, row) => { (acc[row.entryDate] = acc[row.entryDate] || []).push(row); return acc; }, {})).sort(([x], [y]) => x.localeCompare(y));
        const cuerpo = dias.map(([dia, rows]) => `<tr class="dia"><td colspan="10"><b>${escapeHtml(diaTxt(dia))}</b><span>${rows.length} ingreso${rows.length === 1 ? '' : 's'} · ${kgTxt(kgDe(rows))}</span></td></tr>${rows.map(filaHtml).join('')}`).join('');
        return `<section class="hoja">
          <header class="cab">
            <div class="cab-emp"><img src="${escapeHtml(logo)}" alt=""><div><b>Frigorífico La Jamonera</b><small>RNE 21-85083</small></div></div>
            <div class="cab-tit"><small>Registro de ingreso de</small><b>MATERIAS PRIMAS ${tipo}</b><span>Semana del ${formatIsoDateEs(week.weekStart)} al ${formatIsoDateEs(week.weekEnd)}${op.soloProduccion ? ' · <em>sólo ingresos para producción</em>' : ''}</span></div>
            <div class="cab-enc"><small>Encargado de recepción</small><b>${escapeHtml(encargado?.fullName || '—')}</b></div>
          </header>
          <div class="resumen"><span><b>${week.rows.length}</b> ingresos</span><span><b>${kgTxt(kgDe(week.rows))}</b> recibidos</span><span><b>${new Set(week.rows.map((row) => row.provider)).size}</b> proveedores</span></div>
          <table class="reg">
            <colgroup><col style="width:7%"><col style="width:14%"><col style="width:16%"><col style="width:7%"><col style="width:12%"><col style="width:6.5%"><col style="width:5%"><col style="width:5.5%"><col style="width:21%"><col style="width:6%"></colgroup>
            <thead><tr><th>Fecha y hora</th><th>Producto</th><th>Proveedor</th><th>Cant.</th><th>Lote / CS</th><th>Vto.</th><th>Temp. °C</th><th>Rechazo</th><th>Observaciones</th><th>Controló</th></tr></thead>
            <tbody>${cuerpo}</tbody>
          </table>
          <footer class="pie">
            <div class="notas"><b>Lote / CS:</b> ${op.perecederas ? '1) lote del rótulo del elaborador · 2) tropa-DDMMAA (fecha de faena) · 3) N° de Permiso de Tránsito con * si no hay tropa ni faena. CS: N° de certificado sanitario / PT.' : 'si la materia prima trae lote se copia; si no, se toma la fecha de vencimiento como lote.'} <b>Rechazo:</b> si es SÍ, el motivo va en Observaciones.</div>
          </footer>
        </section>`;
      }).join('');
      const css = `@page{size:A4 landscape;margin:8mm}
        *{box-sizing:border-box}body{margin:0;padding:0 2px;font-family:Inter,'Segoe UI',Arial,sans-serif;color:#0f1b2d;font-size:9px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
        .hoja{page-break-after:always}.hoja:last-child{page-break-after:auto}
        .cab{display:grid;grid-template-columns:1fr 1.6fr 1fr;align-items:stretch;border:1.5px solid #0f1b2d;border-radius:0;overflow:hidden}
        .cab>div{padding:7px 10px;display:flex;flex-direction:column;justify-content:center}
        .cab-emp{flex-direction:row!important;align-items:center;gap:8px;justify-content:flex-start!important}.cab-emp img{width:38px;height:38px;object-fit:contain}
        .cab-emp b{font-size:11.5px;display:block}.cab-emp small{font-size:8.5px;color:#5a6573}
        .cab-tit{text-align:center;background:#fff;color:#0f1b2d;border-left:1px solid #d5dbe2;border-right:1px solid #d5dbe2}.cab-tit small{font-size:8.5px;letter-spacing:.14em;text-transform:uppercase;color:#5a6573}
        .cab-tit b{font-size:14px;letter-spacing:.03em;margin:1px 0}.cab-tit span{font-size:9px;color:#3d4757}.cab-tit em{font-style:normal;color:#007fa0;font-weight:600}
        .cab-enc{text-align:right;gap:2px}.cab-enc small{font-size:7.5px;text-transform:uppercase;letter-spacing:.1em;color:#5a6573}.cab-enc b{font-size:10.5px}.cab-enc span{font-size:8.5px;color:#5a6573;margin-top:4px}
        .resumen{display:flex;gap:18px;margin:5px 2px 4px;font-size:8.5px;color:#5a6573}.resumen b{color:#0f1b2d;font-size:10px}
        table{width:100%;border-collapse:collapse}
        .reg{table-layout:fixed}
        .reg th{background:#e8edf2;color:#0f1b2d;border:1px solid #9aa4b1;font-size:7.8px;text-transform:uppercase;padding:5px 3px;letter-spacing:.04em}
        .reg td{border:1px solid #c5ccd4;padding:3px 4px;vertical-align:middle;line-height:1.25;word-wrap:break-word}
        .reg tbody tr{break-inside:avoid}
        .reg thead{display:table-header-group}
        .reg tr.dia td{background:#f4f1ea;border-left:3px solid #00abd4;padding:3px 6px;font-size:8.5px}
        .reg tr.dia b{text-transform:capitalize;margin-right:10px}.reg tr.dia span{color:#5a6573}
        .c{text-align:center}.n{text-align:right;white-space:nowrap;font-weight:700}
        .reg small{color:#5a6573;font-size:7.3px}
        .lote b{font-family:Consolas,monospace;font-size:8.3px;word-break:break-all}
        .obs{font-size:7.8px;color:#253246}
        .no{display:inline-block;padding:0 5px;border:1px solid #9aa4b1;border-radius:2px;font-weight:700;font-size:7.5px}
        .ctrl{font-weight:700}
        .prov,.prod{display:flex;align-items:center;gap:5px}
        .prov img,.prov-ini,.prod img,.prod-ini{width:20px;height:20px;border-radius:3px;object-fit:cover;border:1px solid #d5dbe2;flex-shrink:0}
        .prov-ini{display:inline-grid;place-items:center;font-size:7.5px;font-weight:800;background:#eef2f7;color:#334}
        .prod-ini{background:#f1f4f7}
        .prov b,.prod b{display:block;font-size:8.3px;line-height:1.15}.prov small{display:block}
        .pie{margin-top:6px;break-inside:avoid}.notas{font-size:7.8px;line-height:1.35;color:#3d4757;border-top:1px dashed #9aa4b1;padding-top:4px}
        .firmas{display:flex;justify-content:flex-end;gap:28px;margin-top:14px;font-size:8.5px;color:#3d4757}
        .firmas span{display:flex;flex-direction:column;align-items:center;min-width:140px}.firmas i{order:-1;display:block;width:100%;border-bottom:1px solid #0f1b2d;height:16px;margin-bottom:3px}`;
      avance.paso(3, 'ok', 'Planilla lista: abriendo la impresión');
      await printHtmlInFrame(`<!doctype html><html><head><meta charset="utf-8"><title>Registro de ingreso de materias primas</title><style>${css}</style></head><body>${sections}</body></html>`);
    } catch (error) {
      avance.cerrar();
      await openIosSwal({ title: 'No se pudo generar la planilla', html: `<p>${escapeHtml(error?.message || 'Error inesperado.')}</p>`, icon: 'error' });
    } finally {
      avance.cerrar();
    }
  };

  const removeEntryWithSecurity = async (ingredientId, entryId) => {
    const confirm = await openIosSwal({
      title: 'Eliminar ingreso',
      html: '<p>Esta acción quitará la fila del historial y descontará su stock.</p>',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Continuar',
      cancelButtonText: 'Cancelar'
    });
    if (!confirm.isConfirmed) return false;

    const auth = await openIosSwal({
      title: 'Confirmación de seguridad',
      html: `<sl-input id="entryDeletePass" type="password" password-toggle class="swal2-input" placeholder="${window.ljSensitivePasswordLabel}"></sl-input>`,
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
      customClass: {
        confirmButton: 'ios-btn-danger',
        cancelButton: 'ios-btn-secondary'
      },
      preConfirm: async () => {
        const enteredPass = normalizeValue(document.getElementById('entryDeletePass')?.value);
        if (!enteredPass) {
          Swal.showValidationMessage('Ingresá la contraseña.');
          return false;
        }
        if (!(await window.ljVerifySensitivePassword(enteredPass))) {
          Swal.showValidationMessage('Contraseña incorrecta.');
          return false;
        }
        return true;
      }
    });

    if (!auth.isConfirmed) return false;

    const record = getRecord(ingredientId);
    const entries = Array.isArray(record.entries) ? [...record.entries] : [];
    const entry = entries.find((item) => item.id === entryId);
    if (!entry) return false;

    record.entries = entries.filter((item) => item.id !== entryId);
    const nextStock = Number(record.stockKg || 0) - Number(getAvailableKg(entry) || 0);
    record.stockKg = Number(Math.max(0, nextStock).toFixed(4));
    record.hasEntries = record.entries.length > 0;
    if (!record.hasEntries) {
      record.stockUnit = '';
      record.stockBase = 0;
      record.packageQty = null;
      record.lowThresholdBase = null;
    }
    recomputeRecordStock(record, entry.unit || state.ingredientes[ingredientId]?.measure || 'kilos');

    state.inventario.items[ingredientId] = record;
    rebuildInventarioIndexes();
    if (!(await persistOrAlert({ itemIds: [ingredientId] }))) return false;
    return true;
  };



  const editEntryWithSecurity = async (ingredientId, entryId) => {
    const record = getRecord(ingredientId);
    const entries = Array.isArray(record.entries) ? [...record.entries] : [];
    const idx = entries.findIndex((item) => item.id === entryId);
    if (idx < 0) return false;
    const entry = { ...entries[idx] };
    await window.laJamoneraReady;
    const usersMap = safeObject(await window.dbLaJamoneraRest.read('/informes/users'));
    const users = Object.values(usersMap).filter((user) => normalizeValue(user?.id) && window.ljPinIsSet(user));
    if (!users.length) {
      await openIosSwal({ title: 'Sin usuarios', html: '<p>No hay usuarios con clave para autorizar la edición.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
      return false;
    }

    const form = await openIosSwal({
      title: 'Editar ingreso',
      width: 'min(760px, 96vw)',
      html: `<div class="swal-stack-fields text-start">
        <div class="inventario-bulk-grid"><sl-input id="editInventoryQty" class="swal2-input" type="number" min="0" step="0.01" value="${Number(entry.qty || 0)}"></sl-input><sl-input id="editInventoryInvoice" class="swal2-input" value="${escapeHtml(entry.invoiceNumber || '')}" placeholder="N° factura"></sl-input></div>
        <sl-input id="editInventoryRemito" class="swal2-input" value="${escapeHtml(entry.remitoNumber || '')}" placeholder="N° remito (opcional)"></sl-input>
        <div class="inventario-bulk-grid"><input id="editInventoryEntryDate" class="lj-input swal2-input" value="${escapeHtml(entry.entryDate || '')}" placeholder="Fecha ingreso"><input id="editInventoryExpiryDate" class="lj-input swal2-input" value="${escapeHtml(entry.expiryDate || '')}" placeholder="Fecha caducidad"></div>
        <sl-checkbox class="inventario-check-row inventario-check-row-compact" id="editInventoryNoPerecedero" ${entry.noPerecedero ? 'checked' : ''}>No perecedero</sl-checkbox>
        <sl-checkbox class="inventario-check-row inventario-check-row-compact" id="editInventoryUsoInternoEmpresa" ${entry.usoInternoEmpresa ? 'checked' : ''}>Envases primarios & más</sl-checkbox>
        <small class="text-muted">Auto egreso</small>
        <sl-select id="editInventoryProvider" class="swal2-select" hoist placeholder="Seleccionar proveedor" value="${ljOptionValue((sortedProviders().find((provider) => normalizeValue(entry.provider) === provider.id || normalizeUpper(entry.provider) === normalizeUpper(provider.name)) || {}).id || '')}">${sortedProviders().map((provider) => `<sl-option value="${ljOptionValue(provider.id)}">${escapeHtml(provider.name)}</sl-option>`).join('')}</sl-select>
        <label for="editInventoryFiles" class="inventario-upload-dropzone" id="editInventoryFilesDropzone"><i class="fa-regular fa-file-lines"></i><span>Adjuntar archivos (click o arrastrá)</span></label>
        <input id="editInventoryFiles" class="image-file-input inventario-hidden-file-input" type="file" accept="image/*,application/pdf" multiple>
        <small id="editInventoryFilesFeedback" class="inventario-file-feedback">Sin archivos seleccionados</small>
        <div class="inventario-bulk-grid"><sl-select id="editInventoryUser" class="swal2-select" hoist placeholder="Usuario que modifica">${users.map((user) => `<sl-option value="${ljOptionValue(user.id)}">${escapeHtml(user.fullName || user.email || user.id)}</sl-option>`).join('')}</sl-select><sl-input id="editInventoryPin" class="swal2-input" type="password" maxlength="4" placeholder="Clave del usuario"></sl-input></div>
      </div>`,
      showCancelButton: true,
      confirmButtonText: 'Guardar cambios',
      cancelButtonText: 'Cancelar',
      customClass: {
        popup: 'inventario-edit-entry-alert'
      },
      didOpen: () => {
        const noPer = document.getElementById('editInventoryNoPerecedero');
        const exp = document.getElementById('editInventoryExpiryDate');
        const fileInput = document.getElementById('editInventoryFiles');
        const dropzone = document.getElementById('editInventoryFilesDropzone');
        const feedback = document.getElementById('editInventoryFilesFeedback');

        const updateFilesFeedback = () => {
          const count = fileInput?.files?.length || 0;
          if (!feedback) return;
          feedback.textContent = count ? `${count} archivo(s) seleccionado(s)` : 'Sin archivos seleccionados';
        };

        fileInput?.addEventListener('change', updateFilesFeedback);
        dropzone?.addEventListener('dragover', (event) => {
          event.preventDefault();
          dropzone.classList.add('is-dragging');
        });
        dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragging'));
        dropzone?.addEventListener('drop', (event) => {
          event.preventDefault();
          dropzone.classList.remove('is-dragging');
          setFilesOnInput(fileInput, event.dataTransfer?.files || []);
          updateFilesFeedback();
        });
        const sync = () => {
          if (!exp) return;
          exp.disabled = Boolean(noPer?.checked);
          if (noPer?.checked) exp.value = '';
        };
        noPer?.addEventListener('change', sync);
        sync();
        if (window.flatpickr) {
          ['editInventoryEntryDate', 'editInventoryExpiryDate'].forEach((id) => {
            const input = document.getElementById(id);
            if (!input) return;
            window.flatpickr(input, { locale: window.flatpickr.l10ns?.es || undefined, dateFormat: 'Y-m-d', altInput: true, altFormat: 'd/m/Y', allowInput: true, disableMobile: true });
          });
        }
      },
      preConfirm: async () => {
        const qty = parseNumber(document.getElementById('editInventoryQty')?.value);
        const invoice = normalizeValue(document.getElementById('editInventoryInvoice')?.value);
        const remito = normalizeValue(document.getElementById('editInventoryRemito')?.value);
        const entryDate = normalizeValue(document.getElementById('editInventoryEntryDate')?.value);
        const noPerecedero = Boolean(document.getElementById('editInventoryNoPerecedero')?.checked);
        const usoInternoEmpresa = Boolean(document.getElementById('editInventoryUsoInternoEmpresa')?.checked);
        const expiryDate = noPerecedero ? '' : normalizeValue(document.getElementById('editInventoryExpiryDate')?.value);
        const provider = providerLabel(normalizeValue(ljSelectValue(document.getElementById('editInventoryProvider'))));
        const userId = normalizeValue(ljSelectValue(document.getElementById('editInventoryUser')));
        const pin = normalizeValue(document.getElementById('editInventoryPin')?.value);
        const files = [...(document.getElementById('editInventoryFiles')?.files || [])];
        if (!Number.isFinite(qty) || qty <= 0) return Swal.showValidationMessage('Cantidad inválida.');
        if (!invoice) return Swal.showValidationMessage('Factura/remito obligatorio.');
        if (!entryDate) return Swal.showValidationMessage('Fecha de ingreso obligatoria.');
        if (!noPerecedero && !expiryDate) return Swal.showValidationMessage('Fecha de caducidad obligatoria.');
        if (!provider) return Swal.showValidationMessage('Proveedor obligatorio.');
        if (!userId || !usersMap[userId]) return Swal.showValidationMessage('Seleccioná usuario.');
        if (!(await window.ljVerifyPin({ ...usersMap[userId], id: usersMap[userId]?.id || userId }, pin))) return Swal.showValidationMessage('Clave incorrecta.');
        const urls = [...entryImageUrls(entry)];
        for (const file of files) {
          const message = validateInvoiceFile(file);
          if (message) return Swal.showValidationMessage(message);
          const uploaded = await uploadImageToStorage(file, 'inventario/facturas');
          if (uploaded) urls.push(uploaded);
        }
        return { qty, invoice, remito, entryDate, expiryDate, noPerecedero, usoInternoEmpresa, provider, userId, urls };
      }
    });

    if (!form.isConfirmed || !form.value) return false;
    const qtyValue = Number(form.value.qty.toFixed(2));
    const previousQty = Number(entry.qty || 0);
    const previousAvailable = Number(getAvailableQty(entry) || 0);
    const consumedQty = Math.max(0, previousQty - previousAvailable);
    const nextAvailableQty = Number(Math.max(0, qtyValue - consumedQty).toFixed(2));
    entry.qty = qtyValue;
    entry.qtyBase = Number(toBase(qtyValue, entry.unit || 'kilos').toFixed(6));
    entry.qtyKg = Number(convertToKg(qtyValue, entry.unit || 'kilos').toFixed(4));
    entry.availableQty = Math.min(qtyValue, nextAvailableQty);
    entry.availableBase = Number(toBase(entry.availableQty, entry.unit || 'kilos').toFixed(6));
    entry.availableKg = Number(convertToKg(entry.availableQty, entry.unit || 'kilos').toFixed(4));
    entry.invoiceNumber = form.value.invoice;
    entry.remitoNumber = form.value.remito;
    entry.entryDate = form.value.entryDate;
    entry.expiryDate = form.value.noPerecedero ? '' : form.value.expiryDate;
    entry.noPerecedero = Boolean(form.value.noPerecedero);
    entry.usoInternoEmpresa = Boolean(form.value.usoInternoEmpresa);
    entry.provider = form.value.provider;
    entry.invoiceImageUrls = form.value.urls;
    entry.invoiceImageUrl = form.value.urls[0] || '';
    entry.lastEditedAt = Date.now();
    entry.lastEditedBy = form.value.userId;

    entries[idx] = entry;
    record.entries = entries;
    recomputeRecordStock(record, record.stockUnit || entry.unit || 'kilos');
    state.inventario.items[ingredientId] = record;
    rebuildInventarioIndexes();
    if (!(await persistOrAlert({ itemIds: [ingredientId] }))) return false;
    return true;
  };

  const buildEntryEditDraft = (ingredientId, record, entry) => {
    const urls = entryImageUrls(entry);
    const uploadItems = urls.map((url, index) => createExistingInvoiceUploadItem(url, index));
    const providerId = providerIdFromEntry(entry);
    const qtyValue = Number(entry?.qty || 0);
    return {
      qty: Number.isFinite(qtyValue) && qtyValue > 0 ? String(qtyValue) : '',
      unit: entry.unit || record.stockUnit || state.ingredientes[ingredientId]?.measure || 'kilos',
      packageQty: entry.packageQty ?? record.packageQty ?? '',
      entryDate: entry.entryDate || getArgentinaIsoDate(),
      expiryDate: entry.noPerecedero ? '' : (entry.expiryDate || ''),
      noPerecedero: Boolean(entry.noPerecedero),
      usoInternoEmpresa: Boolean(entry.usoInternoEmpresa),
      // Cargar el flag de congelado desde el entry persistido para que el tile
      // se muestre correctamente al editar un ingreso ya cargado.
      isFrozen: Boolean(entry.isFrozen || entry.frozen),
      // Marcamos los flags como "no vienen de preferencia" porque vienen del
      // entry real que se está editando — no queremos mostrar el badge ámbar.
      flagsFromPreferences: { noPerecedero: false, isFrozen: false, usoInternoEmpresa: false },
      invoiceNumber: entry.invoiceNumber || '',
      remitoNumber: normalizeValue(entry.remitoNumber || ''),
      customLot: normalizeValue(entry.customLot || ''),
      provider: providerId,
      invoiceImageFile: null,
      invoiceImageFiles: [],
      invoiceUploadItems: uploadItems,
      invoiceImageCountLabel: invoiceUploadSummary(uploadItems),
      editingEntryId: entry.id,
      ptNumero: normalizeValue(entry.ptNumero || ''),
      ptSolicitud: normalizeValue(entry.ptSolicitud || ''),
      loteElaborador: normalizeValue(entry.loteElaborador || ''),
      tropa: normalizeValue(entry.tropa || ''),
      faenaFecha: normalizeIsoDate(entry.faenaFecha) || '',
      lotNota: normalizeValue(entry.lotNota || ''),
      ventaLocal: entry.ventaLocal == null ? null : Boolean(entry.ventaLocal),
      ptFiles: [],
      ptExistingUrls: Array.isArray(entry.ptFileUrls) ? entry.ptFileUrls.filter(Boolean) : [],
      destino: lotDestino(entry.destino || record.lotConfig.destinoDefault),
      lotModo: lotModeOf(record.lotConfig),
      lotEspecie: normalizeUpper(record.lotConfig.especie),
      lotCriterio: lotCriterioOf(record.lotConfig),
      lotDestinoDefault: lotDestino(record.lotConfig.destinoDefault),
      tokens: [...record.lotConfig.tokens],
      customAcronym: normalizeValue(record.lotConfig.customAcronym),
      includeSeparator: Boolean(record.lotConfig.includeSeparator),
      separator: record.lotConfig.separator || '-',
      showLotConfig: !Boolean(record.lotConfig.configured || record.lotConfig.collapsed),
      bulkEntries: []
    };
  };

  const loadEntryIntoStockForm = (ingredientId, entryId) => {
    const record = getRecord(ingredientId);
    const entry = (Array.isArray(record.entries) ? record.entries : []).find((item) => item.id === entryId);
    if (!entry) return false;
    const draft = buildEntryEditDraft(ingredientId, record, entry);
    renderEditor(ingredientId, draft);
    requestAnimationFrame(() => {
      const target = nodes.editorForm?.querySelector('#inventoryQty') || nodes.editorForm?.querySelector('#inventarioStockEntrySection');
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const qtyInput = nodes.editorForm?.querySelector('#inventoryQty');
      qtyInput?.focus({ preventScroll: true });
      if (qtyInput && typeof qtyInput.select === 'function') qtyInput.select();
    });
    return true;
  };

  const clearEntryMovements = async (ingredientId, entryId) => {
    const record = getRecord(ingredientId);
    const entries = Array.isArray(record.entries) ? [...record.entries] : [];
    const idx = entries.findIndex((item) => item.id === entryId);
    if (idx < 0) return false;
    const entry = { ...entries[idx] };
    const movements = getEntryUsages(entry);
    if (!movements.length) return false;

    const confirm = await openIosSwal({
      title: 'Eliminar movimientos',
      html: `<div class="text-start"><p>Se van a eliminar todos los movimientos asociados a este ingreso.</p><small class="text-muted">El stock consumido por esos movimientos volverá a quedar disponible en este lote. Esta acción no elimina el ingreso ni sus adjuntos.</small></div>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Eliminar movimientos',
      cancelButtonText: 'Cancelar',
      customClass: {
        confirmButton: 'ios-btn-danger inventario-clear-movements-confirm-btn',
        cancelButton: 'ios-btn-secondary'
      }
    });
    if (!confirm.isConfirmed) return false;

    openIosSwal({
      title: 'Eliminando movimientos...',
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Procesando"></sl-spinner></div>',
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false
    });
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));

    try {
      const entryUnit = entry.unit || record.stockUnit || 'kilos';
      const qtyBase = Number.isFinite(Number(entry.qtyBase))
        ? Number(entry.qtyBase)
        : Number(toBase(Number(entry.qty || 0), entryUnit).toFixed(6));
      const currentAvailableBase = Number.isFinite(Number(entry.availableBase))
        ? Number(entry.availableBase)
        : Number(toBase(getAvailableQty(entry), entryUnit).toFixed(6));
      const restoredBase = movements.reduce((acc, movement) => {
        const usedQty = Number(movement?.usedQty);
        const usedUnit = normalizeValue(movement?.usedUnit || entryUnit);
        if (Number.isFinite(usedQty) && usedQty > 0) {
          return acc + Number(toBase(usedQty, usedUnit).toFixed(6));
        }
        const kilosUsed = Number(movement?.kilosUsed);
        if (Number.isFinite(kilosUsed) && kilosUsed > 0) {
          return acc + Number(toBase(kilosUsed, 'kilos').toFixed(6));
        }
        return acc;
      }, currentAvailableBase);
      const nextAvailableBase = Number(Math.min(qtyBase, Math.max(0, restoredBase)).toFixed(6));
      const nextAvailableQty = Number(fromBase(nextAvailableBase, entryUnit).toFixed(4));

      entry.productionUsage = [];
      entry.usoInternoEmpresa = false;
      entry.availableBase = nextAvailableBase;
      entry.availableQty = nextAvailableQty;
      entry.availableKg = Number(convertToKg(nextAvailableQty, entryUnit).toFixed(4));
      if (nextAvailableQty > 0.0001) entry.lotStatus = 'disponible';
      entry.lastEditedAt = Date.now();

      entries[idx] = entry;
      record.entries = entries;
      recomputeRecordStock(record, record.stockUnit || entryUnit);
      state.inventario.items[ingredientId] = record;
      rebuildInventarioIndexes();
      await persistInventario({ itemIds: [ingredientId] });
      return true;
    } catch (error) {
      await openIosSwal({ title: 'No se pudo eliminar', html: `<p>${escapeHtml(error?.code === 'inventario_conflicto' ? error.message : 'Ocurrió un error eliminando los movimientos.')}</p>`, icon: 'error', confirmButtonText: 'Entendido' });
      return false;
    } finally {
      if (Swal.isVisible()) Swal.close();
    }
  };

  // Celdas del historial: factura (número + ver archivo), PT (número + ver archivo) y lote con el tooltip del criterio.
  const docBtnAttr = (entry, urls, tipo, opts) => (opts.global
    ? `data-open-global-images="${encodeURIComponent(JSON.stringify(urls))}" data-global-doc="${tipo}"`
    : (tipo === 'pt' ? `data-open-pt-files="${entry.id}"` : `data-open-invoice-image="${entry.id}"`));
  const entryFacturaCellHtml = (entry, opts = {}) => {
    const urls = entryImageUrls(entry);
    return `<span class="inv-doc-num">${escapeHtml(entry.invoiceNumber || 'Sin factura')}</span>${entry.remitoNumber ? `<small class="inv-doc-sub">Remito ${escapeHtml(entry.remitoNumber)}</small>` : ''}
      ${urls.length ? `<sl-button variant="default" size="small" type="button" class="inventario-threshold-btn inv-doc-btn" ${docBtnAttr(entry, urls, 'factura', opts)}><i slot="prefix" class="fa-regular fa-file-lines"></i><span>Ver factura${urls.length > 1 ? ` (${urls.length})` : ''}</span></sl-button>` : '<small class="inv-doc-sub is-falta">sin archivo</small>'}`;
  };
  const entryPtCellHtml = (entry, opts = {}) => {
    if (entry.lotModo !== 'pt') return '<small class="inv-doc-sub">No lleva</small>';
    const urls = Array.isArray(entry.ptFileUrls) ? entry.ptFileUrls.filter(Boolean) : [];
    const numero = normalizeValue(entry.ptNumero) || (normalizeValue(entry.ptSolicitud) ? `Solic. ${entry.ptSolicitud}` : '');
    return `${numero ? `<span class="inv-doc-num">${escapeHtml(numero)}</span>` : '<span class="inv-lote-pend" title="Lote provisorio: completá el PT editando el ingreso">PT pendiente</span>'}
      ${urls.length ? `<sl-button variant="default" size="small" type="button" class="inventario-threshold-btn inv-doc-btn" ${docBtnAttr(entry, urls, 'pt', opts)}><i slot="prefix" class="fa-solid fa-file-shield"></i><span>Ver PT${urls.length > 1 ? ` (${urls.length})` : ''}</span></sl-button>` : (numero ? '<small class="inv-doc-sub is-falta">sin archivo</small>' : '')}
      ${entry.ventaLocal ? '<span class="inv-lote-pend inv-venta-local" title="Sólo venta en local: no entra a producción; la IA lo descuenta como venta en mostrador">Venta local</span>' : ''}`;
  };
  // Motivo del vencimiento en dos partes: el caso del PT y la cuenta («PT en rango o sin fecha» · «faena 29/09 + 7»).
  const vtoCriterioHtml = (texto) => {
    if (!normalizeValue(texto)) return '';
    const [caso, cuenta] = String(texto).split(/:\s*/);
    return `<span class="inv-vto-crit"><i class="fa-regular fa-calendar-check"></i><span>${escapeHtml(cuenta ? caso : '')}${cuenta ? '<br>' : ''}<b>${escapeHtml(cuenta || caso)}</b></span></span>`;
  };
  const entryLotCellHtml = (entry, record) => {
    const criterio = entry.lotModo === 'pt' && !entry.customLot ? entryLotCriterio(entry) : '';
    const etiqueta = entry.customLot ? 'Lote propio' : (criterio ? LOT_CRITERIOS[criterio].label : (LOT_MODO_TEXTO[lotModeOf({ modo: entry.lotModo })] || ''));
    return `<sl-tooltip hoist placement="right" class="inv-lote-tooltip"><div slot="content">${entryLotTooltipHtml(entry, record)}</div>
      <span class="inv-lote-chip" tabindex="0">${lotAnimalIconHtml(entry, record)}<code>${escapeHtml(entry.lotNumber || '-')}</code><i class="fa-regular fa-circle-question" aria-hidden="true"></i></span></sl-tooltip>
      ${entry.despostadoDe ? `<details class="inv-desp-de-det"><summary class="inv-desp-de"><i class="fa-solid fa-scissors"></i> Desposte de ${escapeHtml(entry.despostadoDe.ingredientName || 'pieza')} <i class="fa-solid fa-chevron-down"></i></summary><dl class="inv-desp-datos is-corte"><div><dt>Desposte</dt><dd>${escapeHtml(entry.despostadoDe.titulo || 'Desposte')} · ${escapeHtml(formatIsoDateEs(entry.despostadoDe.fecha) || '-')}</dd></div><div><dt>Pieza de origen</dt><dd>${escapeHtml(capitalize(entry.despostadoDe.ingredientName || ''))} · lote <code>${escapeHtml(entry.despostadoDe.lotNumber || '-')}</code></dd></div><div><dt>PT</dt><dd>${escapeHtml(entry.despostadoDe.ptNumero || (entry.despostadoDe.ptSolicitud ? `Solic. ${entry.despostadoDe.ptSolicitud}` : '-'))}</dd></div><div><dt>Factura · proveedor</dt><dd>${escapeHtml(entry.despostadoDe.invoiceNumber || '-')} · ${escapeHtml(providerLabel(entry.despostadoDe.provider))}</dd></div></dl></details>` : ''}${etiqueta ? `<small class="inv-lote-crit${criterio ? ` is-${criterio}` : ''}">${escapeHtml(etiqueta)}</small>` : ''}${entry.lotNota ? `<small class="inv-lote-nota" title="${escapeHtml(entry.lotNota)}"><i class="fa-regular fa-note-sticky"></i> con nota</small>` : ''}`;
  };

  const renderEntryTable = (record) => {
    const source = Array.isArray(record.entries) ? [...record.entries] : [];
    const filtered = getFilteredEntries(source);
    const collapseMap = state.entryCollapseByIngredient[state.selectedIngredientId] || {};

    const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    state.tablePage = Math.min(Math.max(1, state.tablePage), pages);
    const start = (state.tablePage - 1) * PAGE_SIZE;
    const pageRows = filtered.slice(start, start + PAGE_SIZE);

    const rowsHtml = pageRows.length ? pageRows.map((entry, index) => {
      const traceRows = getEntryTraceRows(entry);
      const isCollapsed = collapseMap[entry.id] !== false;
      const expiryMeta = getEntryExpiryMeta(entry);
      const isExpiredAvailable = expiryMeta.isExpired;
      const resolutionMeta = getEntryResolutionMeta(entry);
      const resolutionLabel = resolutionMeta.badge;
      const resolutionRow = getEntryResolutionRowData(entry);
      // Desglose (movimientos y resolución) como renglones dentro de la tarjeta del ingreso.
      const traceHtml = (!isCollapsed && traceRows.length)
        ? traceRows.map((trace) => `
        <div class="inv-mov ${getTraceRowClass(trace)}">
          <span class="inv-mov-fecha"><img src="./IMG/Octicons-git-merge.svg" alt="" class="inventario-trace-icon">${formatDateTime(trace.createdAt)}</span>
          <span class="inv-mov-tipo">${getTraceTypeLabelHtml(trace)}</span>
          <span class="inv-mov-kg">-${trace.displayAmount || formatUsageAmount(trace.kilosUsed)}</span>
          <span class="inv-mov-lote"><small>Lote</small>${escapeHtml(trace.ingredientLot)}</span>
          <span class="inv-mov-ref">${escapeHtml((trace.internalUse || isAutoGeneratedCounterTrace(trace)) ? providerLabel(entry.provider) : trace.productionId)}</span>
          <span class="inv-mov-acc">${traceActionHtml(trace)}</span>
        </div>`).join('') : '';

      // Lote de adobo: de qué especias salió el batch, con botones para imprimir la planilla RE-BPM-XX y el rótulo.
      const batchHtml = entry.batchDe ? `<details class="inv-desp-det">
          <summary class="inv-mov inv-mov-desp">
            <span class="inv-mov-fecha"><i class="fa-solid fa-mortar-pestle"></i>${escapeHtml(formatIsoDateEs(entry.batchDe.fecha) || '')}</span>
            <span class="inv-mov-tipo"><span class="inv-desp-badge">Batch de adobo ${escapeHtml(entry.batchDe.sigla || '')}</span></span>
            <span class="inv-mov-kg is-batch">${Number(entry.batchDe.kg || entry.qty || 0).toFixed(2)} kg</span>
          </summary>
          <ul class="inv-desp-lista">${(entry.batchDe.componentes || []).map((c) => `<li><span class="n">${escapeHtml(capitalize(c.ingredientName || ''))}</span><span class="k">${Number(c.kg || 0).toFixed(3)} kg</span><span class="p">${c.infinito ? escapeHtml(c.nota || 'sin lote') : (c.lotes || []).map((l) => escapeHtml(l.lotNumber || '-')).join(' + ')}</span></li>`).join('')}</ul>
          <div class="inv-batch-pie">
            <span>${entry.batchDe.responsable ? `Responsable: <b>${escapeHtml(entry.batchDe.responsable)}</b>` : ''}</span>
            <span class="inv-batch-acciones">
              <sl-button variant="default" size="small" type="button" data-batch-planilla="${entry.id}"><i slot="prefix" class="fa-solid fa-print"></i>Planilla RE-BPM-XX</sl-button>
              <sl-button variant="default" size="small" type="button" data-batch-rotulo="${entry.id}"><i slot="prefix" class="fa-solid fa-tag"></i>Rótulo</sl-button>
            </span>
          </div>
        </details>` : '';

      // Despostes de esta pieza: renglón como los demás movimientos; el botón de la derecha abre el desglose.
      const despHtml = despostesDe(entry).map((m) => {
        const cortes = Array.isArray(m.cortes) ? m.cortes : [];
        const kgPieza = Number(m.qtyKg || 0);
        const pctNum = (kg) => (kgPieza > 0 ? Number(kg) / kgPieza * 100 : 0);
        const pt = entry.ptNumero || (entry.ptSolicitud ? `Solic. ${entry.ptSolicitud}` : '-');
        const kgCortes = cortes.reduce((acc, c) => acc + Number(c.kg || 0), 0);
        const fila = (nombre, kg, cls = '') => `<li class="${cls}"><span class="n">${escapeHtml(nombre)}</span><span class="b"><i style="width:${Math.min(100, pctNum(kg)).toFixed(1)}%"></i></span><span class="k">${Number(kg).toFixed(2)} kg</span><span class="p">${pctNum(kg).toFixed(1)} %</span></li>`;
        return `<details class="inv-desp-det">
          <summary class="inv-mov inv-mov-desp">
            <span class="inv-mov-fecha"><i class="fa-solid fa-scissors"></i>${escapeHtml(formatIsoDateEs(m.date) || formatDateTime(m.createdAt))}</span>
            <span class="inv-mov-tipo"><span class="inv-desp-badge">${escapeHtml(m.titulo || 'Desposte')}</span></span>
            <span class="inv-mov-kg">-${kgPieza.toFixed(2)} kg</span>
            <span class="inv-mov-lote"><small>Cortes</small>${cortes.length} · ${kgCortes.toFixed(2)} kg</span>
            <span class="inv-mov-ref"><small class="inv-desp-sub">Descarte</small>${Number(m.descarteKg || 0).toFixed(2)} kg</span>
            <span class="inv-mov-acc"><span class="inv-desp-btn" title="Ver desglose"><i class="fa-solid fa-chevron-down"></i></span></span>
          </summary>
          <div class="inv-desp-panel">
            <dl class="inv-desp-ficha">
              <div><dt>Pieza</dt><dd>${escapeHtml(capitalize(state.ingredientes[state.selectedIngredientId]?.name || ''))} · ${kgPieza.toFixed(2)} kg</dd></div>
              <div><dt>Desposte</dt><dd>${escapeHtml(formatIsoDateEs(m.date) || '-')}</dd></div>
              <div><dt>Lote</dt><dd><code>${escapeHtml(entry.lotNumber || '-')}</code></dd></div>
              <div><dt>PT</dt><dd>${escapeHtml(pt)}</dd></div>
              <div><dt>Vence</dt><dd>${escapeHtml(formatExpiryForUi(entry))}</dd></div>
              <div><dt>Factura</dt><dd>${escapeHtml(entry.invoiceNumber || '-')}<br><small>${escapeHtml(providerLabel(entry.provider))}</small></dd></div>
            </dl>
            <div class="inv-desp-cortes">
              <ul>${cortes.map((c) => fila(capitalize(c.ingredientName || ''), c.kg)).join('')}${Number(m.descarteKg) > 0.0001 ? fila('Descarte (sin ingreso)', m.descarteKg, 'is-desc') : ''}</ul>
              <p class="inv-desp-pie">Los cortes llevan el mismo lote, PT y vencimiento · ${escapeHtml(m.id || '')}</p>
            </div>
          </div>
        </details>`;
      }).join('');
      const availableQtyInUnit = getAvailableInUnit(entry, entry.unit || '');
      const availableClass = availableQtyInUnit <= 0.0001 ? 'is-zero' : '';
      const expiredQtyClass = isExpiredAvailable ? 'inventario-expired-strike' : '';
      const resolutionHtml = (!isCollapsed && resolutionRow) ? `<div class="inv-mov inventario-resolution-row">
          <span class="inv-mov-fecha"><img src="./IMG/Octicons-git-merge.svg" alt="" class="inventario-trace-icon">${formatDateTime(resolutionRow.at)}</span>
          <span class="inv-mov-tipo"><span class="inventario-resolution-badge">${escapeHtml(resolutionRow.badge)}</span></span>
          <span class="inv-mov-kg">-${resolutionRow.resolvedKg.toFixed(2)} kilos <small class="inventario-available-line is-zero">disp. ${resolutionRow.availableKg.toFixed(3)} kg</small></span>
          <span class="inv-mov-lote"><small>Lote</small>${escapeHtml(entry.lotNumber || '-')}</span>
          <span class="inv-mov-ref">${escapeHtml(providerLabel(entry.provider))}</span>
          <span class="inv-mov-acc"><span class="recetas-tag tone-neu">Sin trazabilidad</span></span>
        </div>` : '';
      const canEditEntry = availableQtyInUnit > 0.0001;
      const hasMovements = getEntryUsages(entry).length > 0;
      const tonos = [isEntryFrozen(entry) ? 'is-frozen' : '', isExpiredAvailable ? 'is-expired' : '', resolutionLabel ? 'is-resolved' : '', getExpiryBadgeHtml(entry).includes('is-danger') ? 'is-danger' : ''].filter(Boolean).join(' ');
      // Tarjeta del ingreso en dos filas: arriba fechas, cantidad, proveedor y acciones; abajo factura, lote y PT.
      return `
      <article class="inv-ing-card ${tonos}" data-entry-card="${entry.id}">
        <div class="inv-ing-fila is-top">
          <div class="inv-ing-dato is-fecha"><span class="inv-ing-etq">Ingreso</span><b>${formatEntryDateTime(entry.entryDate, entry.createdAt)}</b>${getExpiryBadgeHtml(entry) ? `<span>${getExpiryBadgeHtml(entry)}</span>` : ''}${isEntryFrozen(entry) ? `<span class="inventario-frozen-meta">${frozenBadgeHtml(entry)}</span>` : ''}</div>
          <div class="inv-ing-dato is-vence"><span class="inv-ing-etq">Vence</span><b>${escapeHtml(formatExpiryForUi(entry))}</b>${vtoCriterioHtml(entry.vtoCriterio)}</div>
          <div class="inv-ing-dato is-cant"><span class="inv-ing-etq">Cantidad</span><b class="inv-qty ${expiredQtyClass}">${Number(entry.qty || 0).toFixed(2)} ${escapeHtml(entry.unit || '')}</b><span class="inventario-available-line ${availableClass} ${expiredQtyClass}">disp. ${getAvailableInUnit(entry, entry.unit).toFixed(2)} ${escapeHtml(getMeasureAbbr(entry.unit || ''))}${entry.packageQty ? ` x${entry.packageQty}` : ''}</span></div>
          <div class="inv-ing-dato is-prov"><span class="inv-ing-etq">Proveedor</span><b>${escapeHtml(providerLabel(entry.provider))}</b></div>
          <div class="inventario-entry-actions inv-ing-acciones">
            ${traceRows.length ? `<sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-icon-only-btn" data-toggle-entry-collapse="${entry.id}" aria-label="Ver movimientos" title="Ver movimientos"><i class="fa-solid ${isCollapsed ? 'fa-chevron-down' : 'fa-chevron-up'}"></i></sl-button>` : ''}
            <sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-icon-only-btn" data-print-entry="${entry.id}" aria-label="Imprimir ingreso" title="Imprimir ingreso"><i class="fa-solid fa-print"></i></sl-button>
            <sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-icon-only-btn ${canEditEntry ? '' : 'is-disabled'}" data-edit-entry="${entry.id}" aria-label="Editar ingreso" title="Editar ingreso" ${canEditEntry ? '' : 'disabled'}><i class="fa-solid fa-pen"></i></sl-button>
            ${esDespostable(state.selectedIngredientId, entry) ? `<sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-icon-only-btn inv-desp-accion" data-despostar-entry="${entry.id}" aria-label="Despostar" title="${despostePara(state.selectedIngredientId)?.restoEnOrigen ? 'Sacar cuero / despostar' : 'Despostar'}"><i class="fa-solid fa-scissors"></i></sl-button>` : ''}
            <div class="inventario-entry-more-wrap">
              <sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-icon-only-btn" data-entry-more="${entry.id}" aria-label="Más opciones" title="Más opciones"><i class="fa-solid fa-ellipsis-vertical"></i></sl-button>
              <div class="inventario-entry-more-menu d-none" data-entry-more-menu="${entry.id}">
                ${esDespostable(state.selectedIngredientId, entry) ? `<sl-button variant="text" size="small" type="button" data-despostar-entry="${entry.id}"><i slot="prefix" class="fa-solid fa-scissors"></i><span>${despostePara(state.selectedIngredientId)?.restoEnOrigen ? 'Sacar cuero / despostar' : 'Despostar'}</span></sl-button>` : ''}
                <sl-button variant="text" size="small" type="button" data-clear-entry-movements="${entry.id}" ${hasMovements ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-rotate-left"></i><span>Eliminar movimientos</span></sl-button>
              </div>
            </div>
            <sl-button variant="default" size="small" type="button" class="lj-icon-btn is-danger inventario-delete-btn inventario-threshold-btn inventario-icon-only-btn" data-delete-entry="${entry.id}" aria-label="Eliminar ingreso" title="Eliminar ingreso"><i class="fa-solid fa-trash"></i></sl-button>
          </div>
        </div>
        <div class="inv-ing-fila is-bottom">
          <div class="inv-ing-doc"><span class="inv-ing-etq"><i class="fa-regular fa-file-lines"></i> Factura</span>${entryFacturaCellHtml(entry)}</div>
          <div class="inv-ing-doc is-lote"><span class="inv-ing-etq"><i class="fa-solid fa-barcode"></i> Lote <span class="inv-th-ayuda">pasá el mouse: criterio y armado</span></span>${entryLotCellHtml(entry, record)}</div>
          <div class="inv-ing-doc"><span class="inv-ing-etq"><i class="fa-solid fa-file-shield"></i> PT / Cert. sanitario</span>${entryPtCellHtml(entry)}</div>
        </div>
        ${batchHtml || resolutionHtml || traceHtml || despHtml ? `<div class="inv-ing-movs">${batchHtml}${despHtml}${resolutionHtml}${traceHtml}</div>` : ''}
      </article>`;
    }).join('') : '<p class="inv-ing-vacio">Sin ingresos para mostrar.</p>';

    const canCollapse = canCollapseAnyRows(filtered, collapseMap);
    const canExpand = canExpandAnyRows(filtered, collapseMap);

    return `
      <div class="inventario-table-wrap">
        <div class="inventario-table-head enhanced">
          <sl-input id="inventarioEntriesSearch" type="search" autocomplete="off" placeholder="Buscar en ingresos" value="${escapeHtml(state.tableSearch)}"><i slot="prefix" class="fa-solid fa-magnifying-glass"></i></sl-input>
          <div class="inventario-history-toolbar">
            <div class="inventario-table-range">
              <input id="inventarioEntriesRange" class="lj-input" autocomplete="off" placeholder="Rango de fechas" value="${escapeHtml(state.tableDateRange)}">
            </div>
            <div class="inventario-print-row toolbar-scroll-x">
              <sl-button variant="default" type="button" class="inventario-delete-btn inventario-threshold-btn ${state.tableDateRange ? '' : 'd-none'}" id="inventarioClearFilterBtn"><i slot="prefix" class="fa-solid fa-xmark"></i><span>Limpiar filtro</span></sl-button>
              <sl-button variant="default" type="button" class="inventario-expand-btn inventario-threshold-btn" id="inventarioExpandTableBtn"><i slot="prefix" class="fa-solid fa-up-right-and-down-left-from-center"></i><span>Ampliar</span></sl-button>
              <sl-button variant="default" type="button" class="inventario-threshold-btn" id="inventarioExcelBtn"><i slot="prefix" class="fa-solid fa-file-excel"></i><span>Excel</span></sl-button>
              <span class="inventario-period-divider" aria-hidden="true"></span>
              <sl-button variant="default" type="button" class="inventario-threshold-btn" id="inventarioPrintFilteredBtn"><i slot="prefix" class="fa-solid fa-print"></i><span>Imprimir filtro</span></sl-button>
              <sl-button variant="default" type="button" class="inventario-threshold-btn" id="inventarioPrintAllBtn"><i slot="prefix" class="fa-solid fa-print"></i><span>Imprimir total</span></sl-button>
            </div>
            <div class="inventario-print-row toolbar-scroll-x">
              <sl-button variant="default" type="button" class="inventario-threshold-btn" id="inventarioCollapseAllRowsBtn" ${canCollapse ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-compress"></i><span>Colapsar todo</span></sl-button>
              <sl-button variant="default" type="button" class="inventario-threshold-btn" id="inventarioExpandAllRowsBtn" ${canExpand ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-expand"></i><span>Descolapsar todo</span></sl-button>
            </div>
          </div>
        </div>
        <div class="inv-ing-lista">${rowsHtml}</div>
        <div class="inventario-pagination enhanced">
          <sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-entry-page="prev" ${state.tablePage <= 1 ? 'disabled' : ''} aria-label="Página anterior" title="Página anterior"><i class="fa-solid fa-chevron-left"></i></sl-button>
          <span>Página ${state.tablePage} de ${pages}</span>
          <sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-entry-page="next" ${state.tablePage >= pages ? 'disabled' : ''} aria-label="Página siguiente" title="Página siguiente"><i class="fa-solid fa-chevron-right"></i></sl-button>
        </div>
      </div>`;
  };

  const escapeHtml = (value) => String(value || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const infiniteStockNoticeHtml = () => `<div class="inventario-infinite-stock-note"><i class="fa-solid fa-infinity" aria-hidden="true"></i><span>${escapeHtml(INFINITE_STOCK_NOTICE)}</span></div>`;


  const openExpandedTable = async (title, tableHtml) => {
    await openIosSwal({
      ljModal: true,
      title,
      html: `<div class="inventario-expand-wrap">${tableHtml}</div>`,
      width: '92vw',
      confirmButtonText: 'Cerrar',
      didOpen: (popup) => {
        popup.querySelectorAll('.js-open-expanded-image').forEach((button) => {
          button.addEventListener('click', async () => {
            const raw = button.dataset.images;
            if (!raw) return;
            try {
              const urls = JSON.parse(decodeURIComponent(raw));
              if (!Array.isArray(urls) || !urls.length) return;
              await openAttachmentViewer([{ invoiceImageUrls: urls }], 0, 'Imagen del ingreso');
            } catch (error) {
            }
          });
        });
      },
      customClass: {
        popup: 'ios-alert inventario-expand-alert',
        confirmButton: 'ios-btn-secondary'
      }
    });
  };

  const imageLinksText = (entry) => {
    const urls = entryImageUrls(entry);
    if (!urls.length) return '-';
    return urls.map((_, index) => `LINK ${index + 1}`).join(', ');
  };

  const buildExpandedImageCell = (urls = []) => {
    if (!urls.length) return 'Sin foto';
    return `<sl-button variant="default" size="small" type="button" class="inventario-threshold-btn js-open-expanded-image" data-images="${encodeURIComponent(JSON.stringify(urls))}"><i slot="prefix" class="fa-regular fa-image"></i><span>Ver (${urls.length})</span></sl-button>`;
  };

  const showExcelPreparing = () => {
    Swal.fire({
      title: 'Exportando Excel...',
      html: '<sl-spinner class="meta-spinner-login" aria-label="Exportando Excel"></sl-spinner>',
      allowOutsideClick: false,
      showConfirmButton: false,
      customClass: {
        popup: 'ios-alert ingredientes-alert ingredientes-saving-alert',
        title: 'ios-alert-title',
        htmlContainer: 'ios-alert-text ingredientes-saving-html'
      }
    });
  };

  const makeWorkbook = async ({ fileName, sheetName, headers, rows }) => {
    // ExcelJS se baja recién acá (ya no en cada carga de página); el aviso de exportación cubre la espera.
    showExcelPreparing();
    await window.ljLib?.('exceljs');
    if (!window.ExcelJS) {
      await openIosSwal({ title: 'Excel no disponible', html: '<p>No se pudo cargar la librería ExcelJS.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return;
    }

    try {
      const wb = new window.ExcelJS.Workbook();
      const ws = wb.addWorksheet(sheetName);
      ws.columns = headers.map((header) => ({ header, key: header, width: 24 }));
      ws.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: headers.length }
      };
      ws.views = [{ state: 'frozen', ySplit: 1 }];

      const headerRow = ws.getRow(1);
      headerRow.height = 24;
      headerRow.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F7AE8' } };
        cell.font = { color: { argb: 'FFFFFFFF' }, bold: true };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCED8EE' } },
          left: { style: 'thin', color: { argb: 'FFCED8EE' } },
          bottom: { style: 'thin', color: { argb: 'FFCED8EE' } },
          right: { style: 'thin', color: { argb: 'FFCED8EE' } }
        };
      });

      rows.forEach((data, index) => {
        const rowData = headers.reduce((acc, header) => {
          acc[header] = data[header] ?? '';
          return acc;
        }, {});
        const row = ws.addRow(rowData);
        row.height = 21;
        const tone = data.__tone === 'trace'
          ? 'FFFFECEF'
          : data.__tone === 'resolution_yellow'
            ? 'FFFFF6D9'
            : data.__tone === 'expired'
              ? 'FFFFECEF'
              : (index % 2 === 0 ? 'FFF5F8FF' : 'FFEAF1FF');
        row.eachCell((cell) => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: tone } };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFD8E2F5' } },
            left: { style: 'thin', color: { argb: 'FFD8E2F5' } },
            bottom: { style: 'thin', color: { argb: 'FFD8E2F5' } },
            right: { style: 'thin', color: { argb: 'FFD8E2F5' } }
          };
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        });
        if (data.__tone === 'expired') {
          const qtyCol = headers.indexOf('Cantidad') + 1;
          if (qtyCol > 0) {
            const qtyCell = row.getCell(qtyCol);
            qtyCell.font = { ...(qtyCell.font || {}), strike: true, bold: true, color: { argb: 'FFB42338' } };
          }
        }

        const imgCol = headers.indexOf('Imágenes') + 1;
        if (imgCol > 0 && data.__firstImage) {
          const imageCell = row.getCell(imgCol);
          imageCell.note = data.__firstImage;
        }
      });

      const imgCol = headers.indexOf('Imágenes') + 1;
      if (imgCol > 0) {
        for (let rowIndex = 2; rowIndex <= ws.rowCount; rowIndex += 1) {
          const cell = ws.getCell(rowIndex, imgCol);
          const firstUrl = cell.note;
          if (firstUrl) {
            cell.value = { text: String(cell.value || 'LINK 1'), hyperlink: firstUrl };
            cell.font = { color: { argb: 'FF1F7AE8' }, underline: true };
          }
        }
      }

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([new Uint8Array(buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (error) {
      await openIosSwal({ title: 'No se pudo exportar', html: '<p>Ocurrió un error generando el archivo Excel.</p>', icon: 'error', confirmButtonText: 'Entendido' });
    } finally {
      if (Swal.isVisible()) Swal.close();
    }
  };

  const parseExcelDateToIso = (value) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      const excelEpoch = new Date(Date.UTC(1899, 11, 30));
      excelEpoch.setUTCDate(excelEpoch.getUTCDate() + Math.floor(value));
      return toIsoDate({
        year: excelEpoch.getUTCFullYear(),
        month: excelEpoch.getUTCMonth() + 1,
        day: excelEpoch.getUTCDate()
      });
    }
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return toIsoDate({
        year: value.getUTCFullYear(),
        month: value.getUTCMonth() + 1,
        day: value.getUTCDate()
      });
    }
    const text = normalizeValue(value);
    if (!text) return '';
    const normalized = normalizeIsoDate(text);
    if (normalized) return normalized;
    const esMatch = /^([0-9]{2})\/([0-9]{2})\/([0-9]{4})$/.exec(text);
    if (esMatch) return normalizeIsoDate(`${esMatch[3]}-${esMatch[2]}-${esMatch[1]}`);
    return '';
  };

  const alignScrollActionsToRight = (scope = document) => {
    const nodesToAlign = scope.querySelectorAll('.toolbar-scroll-x, .inventario-toolbar-actions, .produccion-toolbar-actions');
    requestAnimationFrame(() => {
      nodesToAlign.forEach((node) => {
        node.scrollLeft = node.scrollWidth;
      });
    });
  };

  const renderEditor = (ingredientId, draft = null) => {
    const ingredient = state.ingredientes[ingredientId];
    if (!ingredient) return;
    // Cada redibujo crea calendarios nuevos; los anteriores quedaban colgados del <body> (uno más por tecla en la
    // búsqueda de ingresos, por guardado, por producto abierto).
    nodes.editorForm?.querySelectorAll('input').forEach((input) => {
      try { input._flatpickr?.destroy(); } catch (_) { /* ya destruido */ }
    });
    const record = getRecord(ingredientId);
    const expiringDays = currentExpiringDaysFor(record);

    // Aplicar preferencias guardadas de cargas anteriores (por ingrediente).
    // Si el usuario marcó congelado/no perecedero/autoegreso en la última carga,
    // se pre-tildan acá. La UI muestra una pista visual junto al tile.
    const flagPrefs = safeObject(record.flagPreferences);
    const hasFlagPrefs = Object.keys(flagPrefs).length > 0;
    // Materia prima (se usa en recetas): destino R y sin autoegreso, la IA sólo la baja al vencer.
    const esMateriaPrima = Boolean(state.materiaPrima?.has(ingredientId));
    const prefIsFrozen = Boolean(flagPrefs.isFrozen);
    const prefNoPerecedero = Boolean(flagPrefs.noPerecedero);
    const prefAutoEgreso = Boolean(flagPrefs.usoInternoEmpresa);

    const baseDraft = {
      qty: '',
      unit: record.stockUnit || ingredient.measure || 'kilos',
      packageQty: record.packageQty ?? '',
      entryDate: getArgentinaIsoDate(),
      expiryDate: prefIsFrozen
        ? addDaysToIso(getArgentinaIsoDate(), FROZEN_EXPIRY_DAYS)
        : addDaysToIso(getArgentinaIsoDate(), suggestedDaysFor(record)),
      noPerecedero: prefNoPerecedero,
      isFrozen: prefIsFrozen,
      usoInternoEmpresa: prefAutoEgreso,
      // Flags que vinieron pre-tildados desde preferencias (para mostrar el aviso).
      flagsFromPreferences: hasFlagPrefs
        ? { noPerecedero: prefNoPerecedero, isFrozen: prefIsFrozen, usoInternoEmpresa: prefAutoEgreso }
        : { noPerecedero: false, isFrozen: false, usoInternoEmpresa: false },
      invoiceNumber: '',
      remitoNumber: '',
      customLot: '',
      provider: '',
      invoiceImageFile: null,
      invoiceImageFiles: [],
      invoiceUploadItems: [],
      invoiceImageCountLabel: 'Sin archivos seleccionados',
      editingEntryId: '',
      ptNumero: '',
      ptSolicitud: '',
      loteElaborador: '',
      tropa: '',
      faenaFecha: '',
      lotNota: '',
      ventaLocal: null,
      ptFiles: [],
      ptExistingUrls: [],
      destino: lotDestino(record.lotConfig.destinoDefault),
      lotModo: lotModeOf(record.lotConfig),
      lotEspecie: normalizeUpper(record.lotConfig.especie),
      lotCriterio: lotCriterioOf(record.lotConfig),
      lotDestinoDefault: lotDestino(record.lotConfig.destinoDefault),
      tokens: [...record.lotConfig.tokens],
      customAcronym: normalizeValue(record.lotConfig.customAcronym),
      includeSeparator: Boolean(record.lotConfig.includeSeparator),
      separator: record.lotConfig.separator || '-',
      showLotConfig: !Boolean(record.lotConfig.configured || record.lotConfig.collapsed),
      bulkEntries: []
    };
    state.editorDraft = { ...baseDraft, ...(draft || {}) };
    if (!Array.isArray(state.editorDraft.invoiceUploadItems)) state.editorDraft.invoiceUploadItems = [];
    state.editorDraft.invoiceImageCountLabel = invoiceUploadSummary(state.editorDraft.invoiceUploadItems);
    state.selectedIngredientId = ingredientId;
    state.editorDirty = false;
    setStateView('editor');
    nodes.editorTitle.textContent = `Inventario · ${capitalize(ingredient.name)}`;

    const providers = sortedProviders();
    const providerSearchValue = findProviderById(state.editorDraft?.provider)?.name || '';
    const editingEntryId = normalizeValue(state.editorDraft?.editingEntryId);
    const isEditingEntry = Boolean(editingEntryId);
    const bulkEntries = isEditingEntry ? [] : (Array.isArray(state.editorDraft?.bulkEntries) ? state.editorDraft.bulkEntries : []);
    const infiniteStock = isInfiniteStockRecord(record);
    const stockDisabledAttr = infiniteStock ? 'disabled' : '';
    const stockUnit = record.stockUnit || ingredient.measure || state.editorDraft.unit || 'kilos';
    const stockBase = Number(record.stockBase || toBase(record.stockKg || 0, stockUnit)) || 0;
    const stockQty = fromBase(stockBase, stockUnit);
    const expiredRows = infiniteStock ? [] : getExpiredEntries(record);
    const expiringRows = infiniteStock ? [] : getExpiringSoonEntries(record);
    const expiredBase = expiredRows.reduce((acc, entry) => acc + toBase(entry.qty, entry.unit), 0);
    const expiredQtyInStockUnit = fromBase(expiredBase, stockUnit);
    const realAvailableQty = Math.max(0, stockQty - expiredQtyInStockUnit);
    const expiryRows = [
      ...expiredRows.map((entry) => ({ ...entry, type: 'expired' })),
      ...expiringRows.map((entry) => ({ ...entry, type: 'soon' }))
    ];
    const expiringBase = expiringRows.reduce((acc, entry) => acc + toBase(entry.qty, entry.unit), 0);
    const expiringQtyInStockUnit = fromBase(expiringBase, stockUnit);
    const pkgSuffix = record.packageQty ? ` x${record.packageQty}` : '';
    // Lotes por vencer primero (hay que actuar), después los vencidos del más reciente al más viejo.
    const vtoRows = [
      ...expiringRows.map((entry) => ({ ...entry, type: 'soon' })).sort((a, b) => a.diffDays - b.diffDays),
      ...expiredRows.map((entry) => ({ ...entry, type: 'expired' })).sort((a, b) => a.diffDays - b.diffDays)
    ];
    const vtoEstado = (entry) => (entry.type === 'expired'
      ? `Vencido hace ${entry.diffDays} día(s)`
      : (entry.diffDays === 0 ? 'Vence hoy' : `Vence en ${entry.diffDays} día(s)`));
    const vtoTablaHtml = vtoRows.length
      ? `<details class="inv-vto-detalle"><summary><i class="fa-solid fa-chevron-right"></i>Ver los ${vtoRows.length} lote(s) vencidos o por vencer</summary><div class="inv-vto-scroll"><table class="inv-vto-tabla"><thead><tr><th>Estado</th><th class="is-num">Cantidad</th><th>Lote</th><th>Vence</th></tr></thead><tbody>${vtoRows.map((entry) => `<tr><td><span class="inv-vto-estado ${entry.type === 'expired' ? 'is-bad' : 'is-warn'}">${vtoEstado(entry)}</span></td><td class="is-num">${formatQtyUnit(entry.qty, entry.unit)}${entry.packageQty ? ` x${entry.packageQty}` : ''}</td><td class="is-code">${lotAnimalIconHtml(entry)}${escapeHtml(entry.lotNumber || '-')}</td><td>${entry.expiryDate ? formatIsoDateEs(entry.expiryDate) : '-'}</td></tr>`).join('')}</tbody></table></div></details>`
      : '';
    // Tres números claros: lo disponible de verdad, lo vencido (no cuenta) y lo que está por vencer.
    const headKpisHtml = infiniteStock
      ? '<div class="inv-kpi is-main"><small>Stock</small><strong class="inventario-infinity-symbol">&infin;</strong><span>Disponible sin control manual</span></div>'
      : [
        `<div class="inv-kpi is-main"><small>Disponible real</small><strong>${formatQtyUnit(realAvailableQty, stockUnit)}${pkgSuffix}</strong><span>${expiredQtyInStockUnit > 0.0001 ? `de ${formatQtyUnit(stockQty, stockUnit)} cargados` : 'todo el stock está vigente'}</span></div>`,
        expiredRows.length ? `<div class="inv-kpi is-bad"><small>Vencido</small><strong>${formatQtyUnit(expiredQtyInStockUnit, stockUnit)}${pkgSuffix}</strong><span>${expiredRows.length} lote(s) · no cuenta como disponible</span></div>` : '',
        expiringRows.length ? `<div class="inv-kpi is-warn"><small>${expiringDays === 0 ? 'Vence hoy' : `Por vencer (${expiringDays} días)`}</small><strong>${formatQtyUnit(expiringQtyInStockUnit, stockUnit)}${pkgSuffix}</strong><span>${expiringRows.length} lote(s)</span></div>` : ''
      ].join('');
    // Etiquetas de la cabecera: animal (carne con PT), cómo se arma el lote y si es materia prima.
    const lotCfgHead = safeObject(record.lotConfig);
    const headModo = lotModeOf(lotCfgHead);
    const headEspecie = LOT_ESPECIES[normalizeUpper(lotCfgHead.especie)] ? normalizeUpper(lotCfgHead.especie) : '';
    const headTagsHtml = `<div class="inv-head-tags inv-ph-tags">${headModo === 'pt' ? `<span class="recetas-tag ${headEspecie ? 'tone-neu' : 'tone-bad'}">${headEspecie ? `<span class="inv-animal">${LOT_ESPECIE_ICONO[headEspecie]}</span>${LOT_ESPECIES[headEspecie]}` : 'Sin animal elegido'}</span>` : ''}<span class="recetas-tag tone-neu"><i class="fa-solid fa-barcode"></i> Lote: ${escapeHtml(LOT_MODES.find((item) => item.key === headModo)?.label || 'Personalizado')}</span>${esMateriaPrima ? '<span class="recetas-tag tone-neu"><i class="fa-solid fa-industry"></i> Materia prima</span>' : ''}</div>`;
    const packageUnit = state.editorDraft.unit || stockUnit;
    const shouldShowPackageQty = getUnitMeta(packageUnit).category === 'unidad' || Number(record.packageQty) > 0;

    const lotModo = LOT_MODES.some((item) => item.key === state.editorDraft.lotModo) ? state.editorDraft.lotModo : 'tokens';
    // Config de lote del borrador (lo que se está editando, todavía sin guardar).
    const draftLotConfig = () => ({
      modo: lotModo,
      especie: state.editorDraft.lotEspecie,
      criterio: lotCriterioOf({ criterio: state.editorDraft.lotCriterio }),
      destinoDefault: state.editorDraft.lotDestinoDefault,
      tokens: [...state.editorDraft.tokens],
      customAcronym: normalizeValue(state.editorDraft.customAcronym),
      includeSeparator: Boolean(state.editorDraft.includeSeparator),
      separator: normalizeValue(state.editorDraft.separator) || '-'
    });
    const lotOptionRows = LOT_TOKEN_OPTIONS.map((option) => `
      <sl-checkbox class="inventario-check-row" data-lot-check="${option.key}" ${state.editorDraft.tokens.includes(option.key) ? 'checked' : ''}>${option.label}</sl-checkbox>`).join('');

    const tokensHtml = state.editorDraft.tokens.map((token) => `
      <div class="inventario-token-chip" draggable="true" data-token="${token}">
        <i class="fa-solid fa-grip-vertical"></i>
        <span>${lotTokenLabelFor(token, state.editorDraft.customAcronym)}</span>
      </div>`).join('');

    nodes.editorForm.innerHTML = `
      <section class="inv-ph">
        <div class="inv-ph-top">
          <div class="inventario-editor-photo inv-ph-photo">${ingredientAvatar(ingredient)}</div>
          <div class="inv-ph-copy">
            <div class="inv-ph-title"><h6 class="inv-ph-name">${escapeHtml(capitalize(ingredient.name))}</h6>${headTagsHtml}</div>
            <p class="inv-ph-desc">${escapeHtml(sentenceCase(ingredient.description || 'Sin descripción'))}</p>
            <p class="inv-ph-measure">${getMeasureLabel(ingredient.measure || 'kilos')}</p>
          </div>
          <div class="inv-ph-actions">
            <sl-button variant="success" type="button" id="inventarioEditIngredientBtn" class="inventario-head-action"><i slot="prefix" class="fa-solid fa-pen"></i><span>Editar ingrediente</span></sl-button>
          </div>
        </div>
        <div class="inv-ph-kpis">${headKpisHtml}</div>
        ${vtoTablaHtml}
        <div class="inv-ph-tools">
          <div class="inventario-check-row inventario-check-row-compact inventario-infinite-toggle"><sl-switch id="inventarioInfiniteStockToggle" ${infiniteStock ? 'checked' : ''}>Stock infinito</sl-switch><sl-spinner class="meta-spinner d-none" id="inventarioInfiniteStockSpinner" aria-label="Guardando"></sl-spinner></div>
          <sl-button variant="default" type="button" class="inventario-head-action" id="inventarioProductThresholdBtn"><i slot="prefix" class="fa-solid fa-sliders"></i><span>Configurar umbrales</span></sl-button>
          <sl-button variant="default" type="button" class="inventario-head-action" id="inventarioWeeklySheetBtn"><i slot="prefix" class="fa-regular fa-file-lines"></i><span>Planilla Semanal</span></sl-button>
        </div>
      </section>

      ${infiniteStock ? infiniteStockNoticeHtml() : ''}

      <section class="recipe-step-card step-block inventario-lot-section inv-collapse">
        <button type="button" class="inv-collapse-head" id="lotConfigToggleBtn" aria-expanded="${state.editorDraft.showLotConfig}" aria-controls="lotConfigBody">
          <span class="inv-collapse-title"><span class="recipe-step-number">1</span> Configuración de lote</span>
          <span class="inventario-collapse-summary">${buildLotSummaryBadges(draftLotConfig())}</span>
          <i class="fa-solid fa-chevron-down inv-collapse-chev" aria-hidden="true"></i>
        </button>
        <div id="lotConfigBody" class="step-content inv-collapse-body ${state.editorDraft.showLotConfig ? '' : 'd-none'}">
          <div class="inv-lote-modos" role="radiogroup" aria-label="Cómo se arma el lote">
            ${LOT_MODES.map((item) => `<button type="button" class="inv-lote-modo ${lotModo === item.key ? 'is-active' : ''}" data-lot-modo="${item.key}" role="radio" aria-checked="${lotModo === item.key}"><strong>${escapeHtml(item.label)}</strong><small>${escapeHtml(item.hint)}</small></button>`).join('')}
          </div>
          ${lotModo === 'pt' || lotModo === 'factura' ? `<div class="recipe-fields-flex mt-2">
            ${lotModo === 'pt' ? `<div class="recipe-field recipe-field-half">
              <span class="lj-label">Animal</span>
              <div class="inv-lote-destinos" role="radiogroup" aria-label="Animal">
                ${Object.entries(LOT_ESPECIES).map(([key, label]) => `<button type="button" class="inv-lote-destino inv-lote-animal ${normalizeUpper(state.editorDraft.lotEspecie) === key ? 'is-active' : ''}" data-lot-especie="${key}" role="radio" aria-checked="${normalizeUpper(state.editorDraft.lotEspecie) === key}"><span class="inv-lote-ico">${LOT_ESPECIE_ICONO[key]}</span><strong>${key}</strong><span>${label}</span></button>`).join('')}
              </div>
              <small class="text-muted">Primera letra del lote.</small>
            </div>` : ''}
            <div class="recipe-field recipe-field-half">
              <label class="lj-label" for="lotDestinoDefault">Destino por defecto</label>
              <sl-select id="lotDestinoDefault" hoist value="${ljOptionValue(state.editorDraft.lotDestinoDefault || 'R')}">${Object.entries(LOT_DESTINOS).map(([key, label]) => `<sl-option value="${key}">${key} · ${label}</sl-option>`).join('')}</sl-select>
              <small class="text-muted">Se puede cambiar en cada ingreso.</small>
            </div>
          </div>` : ''}
          ${lotModo === 'pt' ? `<div class="inv-lote-criterios mt-2">
            <span class="lj-label">Criterio para armar el lote</span>
            <div class="inv-lote-modos" role="radiogroup" aria-label="Criterio del lote">
              ${Object.entries(LOT_CRITERIOS).map(([key, item]) => `<button type="button" class="inv-lote-modo ${lotCriterioOf({ criterio: state.editorDraft.lotCriterio }) === key ? 'is-active' : ''}" data-lot-criterio="${key}" role="radio" aria-checked="${lotCriterioOf({ criterio: state.editorDraft.lotCriterio }) === key}"><strong>${escapeHtml(item.label)}${key === 'instituto' ? ' <em class="inv-lote-pred">predeterminado</em>' : ''}</strong><small>${escapeHtml(item.norma)} · ${escapeHtml(item.hint)}</small></button>`).join('')}
            </div>
            <small class="text-muted">${lotCriterioOf({ criterio: state.editorDraft.lotCriterio }) === 'instituto' ? 'Se usa el primero que tenga dato: 1) lote del rótulo del elaborador, tal cual · 2) tropa y fecha de faena del PT → tropa-DDMMAA · 3) N° de PT con * si no hay lote, tropa ni faena. Vence: el del PT si es una fecha; si es rango o no tiene, faena + 7; sin faena, emisión del PT + 7.' : 'Especie, establecimiento, N° de PT y destino. Los ingresos ya cargados conservan su lote.'}</small>
          </div>` : ''}
          <div id="lotConfigExplain" class="mt-2"></div>
          <div class="${lotModo === 'tokens' ? '' : 'd-none'}">
          <div class="inventario-check-grid">${lotOptionRows}</div>
          <div class="inventario-inline-fields">
            <sl-input id="lotCustomAcronym" placeholder="Ej: JAM" value="${escapeHtml(state.editorDraft.customAcronym)}" ${state.editorDraft.tokens.includes('siglas_personalizadas') ? '' : 'disabled'}></sl-input>
          </div>
          <sl-checkbox class="inventario-check-row" id="lotIncludeSeparator" ${state.editorDraft.includeSeparator ? 'checked' : ''}>Incluir separadores</sl-checkbox>
          <sl-select id="lotSeparator" class="inventario-lot-separator" hoist value="${ljOptionValue(LOT_SEPARATORS.includes(state.editorDraft.separator) ? state.editorDraft.separator : LOT_SEPARATORS[0])}" ${state.editorDraft.includeSeparator ? '' : 'disabled'}>
            ${LOT_SEPARATORS.map((sep) => `<sl-option value="${ljOptionValue(sep)}">${sep}</sl-option>`).join('')}
          </sl-select>
          <div class="inventario-lot-order" id="lotTokenOrder">${tokensHtml || '<div class="inventario-token-placeholder">Tildá opciones para generar badges.</div>'}</div>
          <code id="lotPatternPreview" class="inventario-lot-preview"></code>
          </div>
          <div class="recipe-table-actions inventario-save-inline mt-2">
            <sl-button variant="default" type="button" id="saveLotConfigBtn" class="recipe-table-action-btn">
              <sl-spinner slot="prefix" class="meta-spinner d-none" id="saveLotConfigSpinner" aria-label="Guardando"></sl-spinner>
              <i slot="prefix" class="fa-solid fa-floppy-disk"></i>
              <span>Guardar configuración de lote</span>
            </sl-button>
          </div>
        </div>
      </section>

      <section class="recipe-step-card step-block inv-collapse">
        <button type="button" class="inv-collapse-head" id="suggestedExpiryToggleBtn" aria-expanded="${!record.suggestedExpiryDays}" aria-controls="suggestedExpiryBody">
          <span class="inv-collapse-title"><span class="recipe-step-number">2</span> Días de vencimiento sugeridos</span>
          <span class="inventario-collapse-summary" id="suggestedExpirySummary">
            ${record.suggestedExpiryDays ? `<span class="inventario-config-badge"><i class="fa-solid fa-calendar-check me-1"></i> ${record.suggestedExpiryDays} días</span>` : '<span class="inventario-config-badge is-secondary">Sin sugerencia (5 días)</span>'}
          </span>
          <i class="fa-solid fa-chevron-down inv-collapse-chev" aria-hidden="true"></i>
        </button>
        <div id="suggestedExpiryBody" class="step-content inv-collapse-body ${record.suggestedExpiryDays ? 'd-none' : ''}">
          <div class="recipe-fields-flex">
            <div class="recipe-field recipe-field-half">
              <label class="lj-label" for="inventarioSuggestedExpiryDays"><i class="fa-solid fa-hourglass-half inventario-step-icon"></i> Días sugeridos</label>
              <sl-input id="inventarioSuggestedExpiryDays" type="number" min="0" step="1" value="${record.suggestedExpiryDays || ''}" placeholder="Ej: 5"></sl-input>
              ${record.suggestedExpiryDays ? `<div class="mt-2"><sl-badge variant="warning" pill class="inventario-suggest-badge"><i class="fa-solid fa-calendar-check me-1"></i> Sugerencia: ${record.suggestedExpiryDays} días</sl-badge></div>` : '<div class="mt-2"><sl-badge variant="neutral" pill class="inventario-suggest-badge is-empty">Sin sugerencia (default: 5)</sl-badge></div>'}
            </div>
            <div class="recipe-field recipe-field-half d-flex align-items-start pt-2">
               <div class="recipe-table-actions inventario-save-inline w-100 mt-4">
                <sl-button variant="default" type="button" id="saveSuggestedExpiryDaysBtn" class="recipe-table-action-btn w-100">
                  <sl-spinner slot="prefix" class="meta-spinner d-none" id="saveSuggestedExpiryDaysSpinner" aria-label="Guardando"></sl-spinner>
                  <i slot="prefix" class="fa-solid fa-floppy-disk"></i> <span>Guardar vencimiento</span>
                </sl-button>
              </div>
            </div>
            <div class="recipe-field recipe-field-full">
              <small class="text-muted">Al ingresar stock, se sumarán estos días a la fecha de ingreso para calcular el vencimiento automáticamente.</small>
            </div>
          </div>
        </div>
      </section>

      <section class="recipe-step-card step-block" id="inventarioStockEntrySection">
        <h6 class="step-title"><span class="recipe-step-number">3</span> ${isEditingEntry ? 'Editar ingreso' : 'Ingresar Stock'}</h6>
        ${isEditingEntry ? '<div class="inventario-editing-entry-note"><i class="fa-solid fa-pen"></i><span>Estás editando un ingreso existente. Guardá los cambios desde esta misma sección.</span></div>' : ''}
        <div class="step-content inventario-stock-grid inv-ing-form">
          <div class="inv-ing-grupo ">
            <div class="inv-ing-grupo-cab"><span class="inv-ing-grupo-num">A</span><strong>Cantidad y fechas</strong></div>
            <div class="recipe-fields-flex">
          <div class="recipe-field recipe-field-half">
            <label class="lj-label" for="inventoryQty"><i class="fa-solid fa-weight-hanging inventario-step-icon"></i> Cantidad a ingresar</label>
            <sl-input id="inventoryQty" type="number" autocomplete="off" min="0" step="0.01" value="${escapeHtml(String(state.editorDraft.qty ?? ''))}" ${stockDisabledAttr}></sl-input>
          </div>
          <div class="recipe-field recipe-field-half">
            <label class="lj-label" for="inventoryUnit"><i class="fa-solid fa-ruler-combined inventario-step-icon"></i> Unidad</label>
            <sl-select id="inventoryUnit" hoist value="${ljOptionValue((state.measures.find((m) => measureKey(m.name) === measureKey(state.editorDraft.unit)) || state.measures[0] || { name: 'add_measure' }).name)}" ${(record.stockUnit || infiniteStock) ? 'disabled' : ''}>
              ${state.measures.map((m) => `<sl-option value="${ljOptionValue(m.name)}">${escapeHtml(getMeasureLabel(m.name))}</sl-option>`).join('')}
              <sl-option value="add_measure">+ Agregar medida</sl-option>
            </sl-select>
            ${infiniteStock ? '<small class="text-muted">Unidad bloqueada por stock infinito.</small>' : (record.stockUnit ? `<small class="text-muted d-block">Bloqueada por ingresos previos.</small><sl-button variant="default" size="small" type="button" class="inventario-threshold-btn mt-1" data-mass-unit-change><i slot="prefix" class="fa-solid fa-right-left"></i><span>Cambiar unidad masivamente</span></sl-button>` : '')}
          </div>
          <div class="recipe-field recipe-field-half ${shouldShowPackageQty ? '' : 'd-none'}" id="inventoryPackageQtyWrap">
            <label class="lj-label" for="inventoryPackageQty"><i class="fa-solid fa-box inventario-step-icon"></i> Cantidad por paquete (opcional)</label>
            <sl-input id="inventoryPackageQty" type="number" min="1" step="1" value="${escapeHtml(String(state.editorDraft.packageQty || ''))}" ${(record.packageQty || infiniteStock) ? 'disabled' : ''}></sl-input>
            ${record.packageQty ? `<small class="text-muted">Fijado en ${record.packageQty} para este ingrediente.</small>` : ''}
          </div>
          <div class="recipe-field recipe-field-half">
            <label class="lj-label" for="inventoryEntryDate"><i class="fa-regular fa-calendar-plus inventario-step-icon"></i> Fecha de ingreso</label>
            <input id="inventoryEntryDate" class="lj-input" autocomplete="off" value="${escapeHtml(state.editorDraft.entryDate)}" placeholder="Seleccionar fecha" ${stockDisabledAttr}>
          </div>
          <div class="recipe-field recipe-field-half">
            <label class="lj-label" for="inventoryExpiryDate"><i class="fa-regular fa-calendar-check inventario-step-icon"></i> ${lotModo === 'pt' ? 'Apto hasta (vence según el PT)' : 'Fecha de caducidad'}</label>
            <input id="inventoryExpiryDate" class="lj-input" autocomplete="off" value="${escapeHtml(state.editorDraft.expiryDate)}" placeholder="Seleccionar fecha" ${(state.editorDraft.noPerecedero || state.editorDraft.isFrozen || infiniteStock) ? 'disabled' : ''}>
            ${state.editorDraft.isFrozen ? `<small class="text-muted d-block mt-1"><sl-icon name="info-circle" class="me-1"></sl-icon>Vencimiento fijo a <strong>${FROZEN_EXPIRY_DAYS} días</strong> desde la fecha de ingreso.</small>` : (lotModo === 'pt' ? '<small class="text-muted">«Vence el día» del PT; si es rango, el más corto. Sin fecha en el PT: ingreso + días sugeridos.</small>' : '')}
          </div>
            </div>
          </div>
          <div class="inv-ing-grupo ">
            <div class="inv-ing-grupo-cab"><span class="inv-ing-grupo-num">B</span><strong>Factura y proveedor</strong></div>
            <div class="recipe-fields-flex">
          <div class="recipe-field recipe-field-half">
            <label class="lj-label" for="inventoryInvoiceNumber"><i class="fa-solid fa-file-invoice inventario-step-icon"></i> Número de factura</label>
            <sl-textarea id="inventoryInvoiceNumber" name="inventory_code_free" class="inventario-invoice-textarea" rows="1" resize="none" placeholder="Ej: A-000123" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="text" value="${escapeHtml(state.editorDraft.invoiceNumber)}" ${stockDisabledAttr}></sl-textarea>
            <small id="inventoryInvoiceFeedback" class="inventario-field-feedback" role="status"></small>
          </div>
          <div class="recipe-field recipe-field-half">
            <label class="lj-label" for="inventoryRemitoNumber"><i class="fa-regular fa-file-lines inventario-step-icon"></i> Número de remito (opcional)</label>
            <sl-input id="inventoryRemitoNumber" name="inventory_remito_free" placeholder="Ej: R-0001-00045678" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="text" value="${escapeHtml(state.editorDraft.remitoNumber || '')}" ${stockDisabledAttr}></sl-input>
          </div>
          <div class="recipe-field recipe-field-half">
            <label class="lj-label" for="inventoryProviderSearch"><sl-icon name="box-seam-fill" class="inventario-step-icon"></sl-icon> Proveedor</label>
            <div class="recipe-ing-autocomplete">
              <div class="recipe-ing-input-wrap">
                <span class="recipe-inline-avatar-wrap recipe-inline-avatar-fallback"><span class="recipe-small-placeholder"><i class="fa-solid fa-truck-field"></i></span></span>
                <sl-input id="inventoryProviderSearch" type="search" placeholder="Buscar proveedor..." value="${escapeHtml(providerSearchValue)}" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false" ${stockDisabledAttr}></sl-input>
              </div>
            </div>
            <input type="hidden" id="inventoryProvider" value="${escapeHtml((providers.some((provider) => provider.id === normalizeValue(state.editorDraft.provider)) || normalizeValue(state.editorDraft.provider) === 'add_provider') ? normalizeValue(state.editorDraft.provider) : '')}" ${stockDisabledAttr}>
          </div>
          <div class="recipe-field recipe-field-full">
            <label class="lj-label" for="inventoryInvoiceImage"><i class="fa-regular fa-images inventario-step-icon"></i> Adjuntar factura o remito (imagen o PDF)</label>
            <label for="inventoryInvoiceImage" class="inventario-upload-dropzone ${infiniteStock ? 'is-disabled' : ''}">
              <i class="fa-regular fa-images"></i>
              <span>Arrastrá adjuntos o hacé click para seleccionar</span>
            </label>
            <input id="inventoryInvoiceImage" class="image-file-input inventario-hidden-file-input" autocomplete="off" type="file" accept="image/*,application/pdf" multiple ${stockDisabledAttr}>
            <small id="inventoryInvoiceImageFeedback" class="inventario-file-feedback">${renderInvoiceUploadFeedbackHtml(state.editorDraft)}</small>
          </div>
            </div>
          </div>
          <div class="inv-ing-grupo is-lote">
            <div class="inv-ing-grupo-cab"><span class="inv-ing-grupo-num">C</span><strong>Lote de este ingreso</strong><small>${({ pt: lotCriterioOf({ criterio: state.editorDraft.lotCriterio }) === 'instituto' ? 'Criterio Instituto del Alimento: cargá el PT y sus datos; el lote se arma solo.' : 'Criterio SENASA: cargá el PT y elegí el destino; el lote se arma solo.', factura: 'Se arma con las iniciales, la factura y el destino.', vencimiento: 'El lote es la fecha de vencimiento.' })[lotModo] || 'Según la configuración de lote.'}</small></div>
            <div class="recipe-fields-flex">
          ${lotModo === 'pt' ? `<div class="recipe-field recipe-field-half">
            <label class="lj-label" for="inventoryPtNumero"><i class="fa-solid fa-file-shield inventario-step-icon"></i> Cert. Sanitario / PT N°</label>
            <sl-input id="inventoryPtNumero" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="Ej: 5364-A-05502 · ASSAL 388013" value="${escapeHtml(state.editorDraft.ptNumero || '')}" ${stockDisabledAttr}></sl-input>
            <small class="text-muted">Sin PT a mano: guardá igual, queda provisorio; completalo editando el ingreso.</small>
          </div>
          <div class="recipe-field recipe-field-half">
            <label class="lj-label" for="inventoryPtSolicitud"><i class="fa-regular fa-file-lines inventario-step-icon"></i> N° de solicitud</label>
            <sl-input id="inventoryPtSolicitud" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="Ej: 5364-A-05580" value="${escapeHtml(state.editorDraft.ptSolicitud || '')}" ${stockDisabledAttr}></sl-input>
            <small class="text-muted">${lotCriterioOf({ criterio: state.editorDraft.lotCriterio }) === 'instituto' ? 'Sólo si el PT vino sin número definitivo.' : 'Sólo si el PT vino sin número definitivo (el lote lleva «S»).'}</small>
          </div>
          ${lotCriterioOf({ criterio: state.editorDraft.lotCriterio }) === 'instituto' ? `<div class="recipe-field recipe-field-full inv-lote-origen">
            <div class="inv-lote-origen-cab"><i class="fa-solid fa-list-ol"></i> Datos del PT para el lote <small>criterio Instituto del Alimento · se usa el primero que tenga dato</small></div>
            <div class="recipe-fields-flex">
              <div class="recipe-field recipe-field-third">
                <label class="lj-label" for="inventoryLoteElaborador"><span class="inv-paso-n">1</span> Lote del rótulo del elaborador</label>
                <sl-input id="inventoryLoteElaborador" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Ej: 051026" value="${escapeHtml(state.editorDraft.loteElaborador || '')}" ${stockDisabledAttr}></sl-input>
                <small class="text-muted">Si el PT o el rótulo lo trae: se copia tal cual.</small>
              </div>
              <div class="recipe-field recipe-field-third">
                <label class="lj-label" for="inventoryTropa"><span class="inv-paso-n">2</span> Tropa</label>
                <sl-input id="inventoryTropa" autocomplete="off" spellcheck="false" placeholder="Ej: 3782 · 43029-43636/37" value="${escapeHtml(state.editorDraft.tropa || '')}" ${stockDisabledAttr}></sl-input>
                <small class="text-muted">La del renglón del PT de esta pieza.</small>
              </div>
              <div class="recipe-field recipe-field-third">
                <label class="lj-label" for="inventoryFaenaFecha"><span class="inv-paso-n">2</span> Fecha de faena</label>
                <input id="inventoryFaenaFecha" class="lj-input" type="date" autocomplete="off" value="${escapeHtml(state.editorDraft.faenaFecha || '')}" ${stockDisabledAttr}>
                <small class="text-muted">Lote = tropa-DDMMAA.</small>
              </div>
            </div>
            <small class="text-muted"><span class="inv-paso-n">3</span> Sin lote, tropa ni faena: el lote es el N° de PT con *.</small>
          </div>` : ''}
          <div class="recipe-field recipe-field-full">
            <label class="lj-label" for="inventoryLotNota"><i class="fa-regular fa-note-sticky inventario-step-icon"></i> Nota del ingreso (opcional)</label>
            <sl-input id="inventoryLotNota" autocomplete="off" placeholder="Ej: El PT es menor a los kilos facturados: se toman los de la factura." value="${escapeHtml(state.editorDraft.lotNota || '')}" ${stockDisabledAttr}></sl-input>
          </div>
          <div class="recipe-field recipe-field-full">
            <sl-checkbox id="inventoryVentaLocal" ${ventaLocalDe({ esPt: true, ptNumero: state.editorDraft.ptNumero, ptSolicitud: state.editorDraft.ptSolicitud, ventaLocal: state.editorDraft.ventaLocal }) ? 'checked' : ''} ${(ptPendienteDe(state.editorDraft.ptNumero, state.editorDraft.ptSolicitud) || infiniteStock) ? 'disabled' : ''}>Sólo venta en local: no entra a producción</sl-checkbox>
            <small class="text-muted" id="inventoryVentaLocalHint">${ptPendienteDe(state.editorDraft.ptNumero, state.editorDraft.ptSolicitud) ? 'Sin PT queda marcado solo.' : 'Marcalo si esta carne no va a producción.'} La IA lo descuenta como venta en mostrador aunque el autoegreso del ingrediente esté apagado.</small>
          </div>` : ''}
          ${lotModo === 'pt' || lotModo === 'factura' ? `<div class="recipe-field recipe-field-half">
            <span class="lj-label"><i class="fa-solid fa-signs-post inventario-step-icon"></i> Destino de este ingreso</span>
            <div class="inv-lote-destinos" role="radiogroup" aria-label="Destino">
              ${Object.entries(LOT_DESTINOS).map(([key, label]) => `<button type="button" class="inv-lote-destino ${lotDestino(state.editorDraft.destino) === key ? 'is-active' : ''}" data-lot-destino="${key}" role="radio" aria-checked="${lotDestino(state.editorDraft.destino) === key}" ${stockDisabledAttr}><strong>${key}</strong><span>${label}</span></button>`).join('')}
            </div>
            <small class="text-muted">R: producción · S: salón.${esMateriaPrima ? ' Materia prima en R: sin autoegreso (la IA sólo baja vencidos).' : ''}</small>
          </div>` : ''}
          ${lotModo === 'pt' ? `<div class="recipe-field recipe-field-full">
            <label class="lj-label" for="inventoryPtFiles"><i class="fa-solid fa-file-shield inventario-step-icon"></i> Adjuntar PT / Cert. sanitario (imagen o PDF)</label>
            <label for="inventoryPtFiles" class="inventario-upload-dropzone ${infiniteStock ? 'is-disabled' : ''}" id="inventoryPtFilesDropzone">
              <i class="fa-solid fa-file-shield"></i>
              <span>Arrastrá el PT o hacé click para seleccionar</span>
            </label>
            <input id="inventoryPtFiles" class="image-file-input inventario-hidden-file-input" autocomplete="off" type="file" accept="image/*,application/pdf" multiple ${stockDisabledAttr}>
            <small id="inventoryPtFilesFeedback" class="inventario-file-feedback"></small>
          </div>` : ''}
          <div class="recipe-field recipe-field-full">
            <details class="inv-lote-propio" ${state.editorDraft.customLot ? 'open' : ''}>
              <summary><i class="fa-solid fa-barcode inventario-step-icon"></i> El envase trae su propio lote de fábrica (opcional)</summary>
              <sl-input id="inventoryCustomLot" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="Ej: L4521-A (lote de fábrica)" value="${escapeHtml(state.editorDraft.customLot || '')}" ${stockDisabledAttr}></sl-input>
              <small class="text-muted">Reemplaza al lote automático sólo en este ingreso.</small>
            </details>
          </div>
          <div class="recipe-field recipe-field-full" id="inventoryLotExplain"></div>
            </div>
          </div>
          <div class="inv-ing-grupo">
            <div class="recipe-fields-flex">
          <div class="recipe-field recipe-field-full inventario-flags-block">
            <div class="inventario-flags-head">
              <sl-icon name="tags-fill"></sl-icon>
              <span>Tipo de producto</span>
              <small class="text-muted">Marcá las opciones que correspondan</small>
            </div>
            <div class="inventario-flags-grid">
              ${[
                {
                  flag: 'noperecedero',
                  inputId: 'inventoryNoPerecedero',
                  checked: state.editorDraft.noPerecedero,
                  fromPref: Boolean(state.editorDraft.flagsFromPreferences?.noPerecedero),
                  icon: 'infinity',
                  title: 'No perecedero',
                  desc: 'Sin fecha de vencimiento',
                  hasInfo: false
                },
                {
                  flag: 'frozen',
                  inputId: 'inventoryIsFrozen',
                  checked: state.editorDraft.isFrozen,
                  fromPref: Boolean(state.editorDraft.flagsFromPreferences?.isFrozen),
                  icon: 'snow2',
                  title: 'Congelado al ingreso',
                  desc: `Vto. forzado a ${FROZEN_EXPIRY_DAYS} días`,
                  hasInfo: true
                },
                {
                  flag: 'autoegreso',
                  inputId: 'inventoryUsoInternoEmpresa',
                  checked: state.editorDraft.usoInternoEmpresa,
                  fromPref: Boolean(state.editorDraft.flagsFromPreferences?.usoInternoEmpresa),
                  icon: 'box-arrow-right',
                  title: 'Autoegreso',
                  desc: 'Envases primarios & uso interno',
                  hasInfo: false
                }
              ].map((tile) => `
                <div class="inventario-flag-tile-wrap ${tile.hasInfo ? 'has-info' : ''}">
                  <label class="inventario-flag-tile ${tile.checked ? 'is-checked' : ''} ${tile.fromPref && tile.checked ? 'is-from-pref' : ''} ${tile.hasInfo ? 'has-info' : ''}" data-flag="${tile.flag}">
                    <span class="inventario-flag-tile-icon"><sl-icon name="${tile.icon}"></sl-icon></span>
                    <div class="inventario-flag-tile-body">
                      <span class="inventario-flag-tile-title">${tile.title}</span>
                      <span class="inventario-flag-tile-desc">${tile.desc}</span>
                      ${tile.fromPref && tile.checked ? '<span class="inventario-flag-tile-pref"><sl-icon name="bookmark-star-fill"></sl-icon> Tildado por preferencia guardada</span>' : ''}
                    </div>
                    <sl-checkbox class="inventario-flag-tile-input" id="${tile.inputId}" ${tile.checked ? 'checked' : ''} ${stockDisabledAttr}><span class="visually-hidden">${tile.title}</span></sl-checkbox>
                    <span class="inventario-flag-tile-check" aria-hidden="true"><sl-icon name="check2"></sl-icon></span>
                  </label>
                  ${tile.hasInfo ? `<sl-icon-button name="info-circle-fill" class="frozen-info-icon inventario-flag-tile-info-btn" data-frozen-info label="Información sobre producto congelado" title="¿Qué significa congelado?"></sl-icon-button>` : ''}
                </div>
              `).join('')}
            </div>
          </div>
            </div>
          </div>
        </div>
          <div class="recipe-table-wrap inventario-bulk-table-wrap ${bulkEntries.length && !isEditingEntry ? '' : 'd-none'}" id="inventarioBulkTableWrap">
            <div class="recipe-table-scroll" aria-label="Tabla de productos en factura">
              <table class="recipe-table inventario-bulk-table">
                <thead><tr><th style="width:40px"><span class="visually-hidden">Orden</span><i class="fa-solid fa-grip-vertical" aria-hidden="true"></i></th><th style="min-width:320px">Producto</th><th style="width:180px">Fecha</th><th style="width:170px" class="is-num">Cantidad</th><th style="width:300px">Unidad</th><th style="width:72px" class="is-num">Acción</th></tr></thead>
                <tbody>${bulkEntries.map((extra, idx) => {
            const extraIngredient = state.ingredientes[extra.ingredientId] || null;
            const extraRecord = extraIngredient ? getRecord(extraIngredient.id) : null;
            const defaultUnit = normalizeValue(extra.unit || extraRecord?.stockUnit || extraIngredient?.measure || 'kilos');
            const isUnit = getUnitMeta(defaultUnit).category === 'unidad';
            const packageLocked = isUnit && Number(extraRecord?.packageQty) > 0;
            const packageVal = normalizeValue(extra.packageQty || (packageLocked ? extraRecord.packageQty : ''));
            const avatarHtml = extraIngredient?.imageUrl
              ? `<span class="recipe-inline-avatar-wrap"><span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="recipe-inline-avatar js-inventario-thumb" src="${(window.ljThumb || String)(escapeHtml(extraIngredient.imageUrl))}" alt="${escapeHtml(capitalize(extraIngredient.name))}" loading="lazy"></span>`
              : '<span class="recipe-inline-avatar-wrap"><span class="image-placeholder-circle-2"><i class="fa-solid fa-bowl-food"></i></span></span>';
            return `<tr data-bulk-index="${idx}" class="inventario-bulk-main-row">
              <td><i class="fa-solid fa-grip-lines"></i></td>
              <td>
                <div class="recipe-ing-autocomplete"><div class="recipe-ing-input-wrap">${avatarHtml}<sl-input type="search" data-bulk-search="${idx}" placeholder="Buscar producto..." value="${escapeHtml(extraIngredient ? capitalize(extraIngredient.name) : '')}" ${stockDisabledAttr}></sl-input></div></div>
                <input type="hidden" data-bulk-ingredient="${idx}" value="${escapeHtml(extraIngredient ? extraIngredient.id : '')}" ${stockDisabledAttr}>
              </td>
              <td><input class="lj-input" type="text" data-bulk-expiry-date="${idx}" value="${escapeHtml(extra.expiryDate || state.editorDraft.expiryDate)}" placeholder="Fecha" ${(extra.noPerecedero || infiniteStock) ? 'disabled' : ''}></td>
              <td><sl-input type="number" min="0" step="0.01" data-bulk-qty="${idx}" placeholder="Cantidad" value="${escapeHtml(extra.qty || '')}" ${stockDisabledAttr}></sl-input></td>
              <td><div class="inventario-bulk-unit-cell"><sl-select hoist data-bulk-unit="${idx}" value="${ljOptionValue((state.measures.find((m) => measureKey(m.name) === measureKey(defaultUnit)) || state.measures[0] || { name: '' }).name)}" ${(extraRecord?.stockUnit || packageLocked || infiniteStock) ? 'disabled' : ''}>${state.measures.map((m) => `<sl-option value="${ljOptionValue(m.name)}">${escapeHtml(getMeasureLabel(m.name))}</sl-option>`).join('')}</sl-select><div class="${isUnit ? '' : 'd-none'}" data-bulk-package-wrap="${idx}"><sl-input type="number" min="1" step="1" data-bulk-package="${idx}" placeholder="Cant. por paquete" value="${escapeHtml(packageVal)}" ${(packageLocked || infiniteStock) ? 'disabled' : ''}></sl-input></div></div></td>
              <td><sl-button variant="default" type="button" class="lj-icon-btn family-manage-btn" data-bulk-remove="${idx}" aria-label="Quitar producto" title="Quitar producto" ${stockDisabledAttr}><i class="fa-solid fa-trash"></i></sl-button></td>
            </tr>
            <tr class="inventario-bulk-secondary-row">
              <td></td>
              <td colspan="5"><div class="inventario-bulk-row-extras"><sl-checkbox class="inventario-check-row inventario-check-row-compact" data-bulk-no-perecedero="${idx}" ${extra.noPerecedero ? 'checked' : ''} ${stockDisabledAttr}>No perecedero</sl-checkbox><sl-checkbox class="inventario-check-row inventario-check-row-compact" data-bulk-auto-egreso="${idx}" ${extra.usoInternoEmpresa ? 'checked' : ''} ${stockDisabledAttr}>Autoegreso</sl-checkbox><span class="inventario-check-row inventario-check-row-compact inventario-frozen-row"><sl-checkbox data-bulk-frozen="${idx}" ${extra.isFrozen ? 'checked' : ''} ${stockDisabledAttr}><sl-icon name="snow2" class="me-1"></sl-icon>Congelado</sl-checkbox>${frozenInfoIconHtml()}</span></div></td>
            </tr>`;
          }).join('')}</tbody>
              </table>
            </div>
          </div>
          <div class="recipe-table-actions inventario-save-inline">
            <sl-button variant="success" type="button" id="addBulkInventoryBtn" class="recipe-table-action-btn inventario-add-bulk-btn ${isEditingEntry ? 'd-none' : ''}" ${isEditingEntry ? 'disabled' : stockDisabledAttr}><i slot="prefix" class="fa-solid fa-plus"></i><span>Productos en factura</span></sl-button>
            ${isEditingEntry ? '<sl-button variant="default" type="button" id="cancelInventoryEditBtn" class="recipe-table-action-btn"><i slot="prefix" class="fa-solid fa-xmark"></i><span>Cancelar edición</span></sl-button>' : ''}
            <sl-button variant="success" type="submit" id="saveInventoryBtn" class="recipe-table-action-btn recipe-table-action-btn-primary" ${stockDisabledAttr}>
              <sl-spinner slot="prefix" class="meta-spinner d-none" id="saveInventorySpinner" aria-label="Guardando"></sl-spinner>
              <i slot="prefix" class="fa-solid fa-floppy-disk" id="saveInventoryIcon"></i>
              <span>${isEditingEntry ? 'Guardar cambios' : 'Guardar ingreso'}</span>
            </sl-button>
          </div>
        </div>
      </section>

      <section class="recipe-step-card step-block">
        <h6 class="step-title"><span class="recipe-step-number">4</span> Historial de ingresos</h6>
        ${renderEntryTable(record)}
      </section>`;

    const syncDraft = () => {
      state.editorDraft.qty = nodes.editorForm.querySelector('#inventoryQty')?.value || '';
      state.editorDraft.unit = ljSelectValue(nodes.editorForm.querySelector('#inventoryUnit')) || 'kilos';
      state.editorDraft.packageQty = nodes.editorForm.querySelector('#inventoryPackageQty')?.value || '';
      state.editorDraft.entryDate = nodes.editorForm.querySelector('#inventoryEntryDate')?.value || '';
      state.editorDraft.expiryDate = nodes.editorForm.querySelector('#inventoryExpiryDate')?.value || '';
      state.editorDraft.noPerecedero = Boolean(nodes.editorForm.querySelector('#inventoryNoPerecedero')?.checked);
      state.editorDraft.usoInternoEmpresa = Boolean(nodes.editorForm.querySelector('#inventoryUsoInternoEmpresa')?.checked);
      state.editorDraft.isFrozen = Boolean(nodes.editorForm.querySelector('#inventoryIsFrozen')?.checked);
      // Si el producto se marca como congelado al ingreso, el vencimiento queda
      // forzado a 60 días desde la fecha de ingreso (CAA/SENASA orientativo).
      if (state.editorDraft.isFrozen && !state.editorDraft.noPerecedero) {
        const baseEntry = state.editorDraft.entryDate || getArgentinaIsoDate();
        const frozenExpiry = addDaysToIso(baseEntry, FROZEN_EXPIRY_DAYS);
        if (frozenExpiry) state.editorDraft.expiryDate = frozenExpiry;
      }
      state.editorDraft.invoiceNumber = nodes.editorForm.querySelector('#inventoryInvoiceNumber')?.value || '';
      state.editorDraft.remitoNumber = nodes.editorForm.querySelector('#inventoryRemitoNumber')?.value || '';
      state.editorDraft.customLot = nodes.editorForm.querySelector('#inventoryCustomLot')?.value || '';
      state.editorDraft.ptNumero = nodes.editorForm.querySelector('#inventoryPtNumero')?.value || '';
      state.editorDraft.ptSolicitud = nodes.editorForm.querySelector('#inventoryPtSolicitud')?.value || '';
      if (nodes.editorForm.querySelector('#inventoryLoteElaborador')) {
        state.editorDraft.loteElaborador = nodes.editorForm.querySelector('#inventoryLoteElaborador')?.value || '';
        state.editorDraft.tropa = nodes.editorForm.querySelector('#inventoryTropa')?.value || '';
        state.editorDraft.faenaFecha = nodes.editorForm.querySelector('#inventoryFaenaFecha')?.value || '';
      }
      if (nodes.editorForm.querySelector('#inventoryLotNota')) state.editorDraft.lotNota = nodes.editorForm.querySelector('#inventoryLotNota')?.value || '';
      // Sólo venta en local: sin PT queda marcado y bloqueado; con PT es elección del usuario.
      const ventaLocalBox = nodes.editorForm.querySelector('#inventoryVentaLocal');
      if (ventaLocalBox) {
        if (!ventaLocalBox.dataset.bound) {
          ventaLocalBox.dataset.bound = '1';
          ventaLocalBox.addEventListener('sl-change', () => { ventaLocalBox.dataset.touched = '1'; });
        }
        const sinPt = ptPendienteDe(state.editorDraft.ptNumero, state.editorDraft.ptSolicitud);
        if (sinPt) ventaLocalBox.checked = true;
        else if (ventaLocalBox.dataset.touched) state.editorDraft.ventaLocal = Boolean(ventaLocalBox.checked);
        else ventaLocalBox.checked = state.editorDraft.ventaLocal === true; // al completar el PT vuelve a producción salvo elección propia
        ventaLocalBox.disabled = sinPt || Boolean(infiniteStock);
        const hint = nodes.editorForm.querySelector('#inventoryVentaLocalHint');
        if (hint) hint.textContent = `${sinPt ? 'Sin PT queda marcado solo.' : 'Marcalo si esta carne no va a producción.'} La IA lo descuenta como venta en mostrador aunque el autoegreso del ingrediente esté apagado.`;
      }
      if (nodes.editorForm.querySelector('#lotDestinoDefault')) state.editorDraft.lotDestinoDefault = lotDestino(ljSelectValue(nodes.editorForm.querySelector('#lotDestinoDefault')));
      state.editorDraft.provider = nodes.editorForm.querySelector('#inventoryProvider')?.value || '';
      state.editorDraft.customAcronym = nodes.editorForm.querySelector('#lotCustomAcronym')?.value || '';
      state.editorDraft.includeSeparator = Boolean(nodes.editorForm.querySelector('#lotIncludeSeparator')?.checked);
      state.editorDraft.separator = ljSelectValue(nodes.editorForm.querySelector('#lotSeparator')) || '-';
      state.editorDraft.invoiceImageCountLabel = invoiceUploadSummary(getInvoiceUploadItems());
      state.editorDraft.bulkEntries = isEditingEntry ? [] : [...nodes.editorForm.querySelectorAll('[data-bulk-index]')].map((row) => {
        const idx = row.dataset.bulkIndex;
        const current = Array.isArray(state.editorDraft.bulkEntries) ? state.editorDraft.bulkEntries[idx] : null;
        return {
          id: `bulk_${idx}`,
          ingredientId: normalizeValue(nodes.editorForm.querySelector(`[data-bulk-ingredient="${idx}"]`)?.value),
          qty: normalizeValue(nodes.editorForm.querySelector(`[data-bulk-qty="${idx}"]`)?.value),
          unit: normalizeValue(ljSelectValue(nodes.editorForm.querySelector(`[data-bulk-unit="${idx}"]`))),
          packageQty: normalizeValue(nodes.editorForm.querySelector(`[data-bulk-package="${idx}"]`)?.value),
          noPerecedero: Boolean(nodes.editorForm.querySelector(`[data-bulk-no-perecedero="${idx}"]`)?.checked),
          usoInternoEmpresa: Boolean(nodes.editorForm.querySelector(`[data-bulk-auto-egreso="${idx}"]`)?.checked),
          isFrozen: Boolean(nodes.editorForm.querySelector(`[data-bulk-frozen="${idx}"]`)?.checked),
          entryDate: state.editorDraft.entryDate,
          expiryDate: (() => {
            const isFrozen = Boolean(nodes.editorForm.querySelector(`[data-bulk-frozen="${idx}"]`)?.checked);
            const noPere = Boolean(nodes.editorForm.querySelector(`[data-bulk-no-perecedero="${idx}"]`)?.checked);
            if (isFrozen && !noPere) {
              const base = state.editorDraft.entryDate || getArgentinaIsoDate();
              return addDaysToIso(base, FROZEN_EXPIRY_DAYS) || normalizeValue(nodes.editorForm.querySelector(`[data-bulk-expiry-date="${idx}"]`)?.value);
            }
            return normalizeValue(nodes.editorForm.querySelector(`[data-bulk-expiry-date="${idx}"]`)?.value) || normalizeValue(current?.expiryDate || state.editorDraft.expiryDate);
          })()
        };
      });
      state.editorDirty = true;
      renderLotExplain();
    };

    // Explicación visual del lote: en la configuración con un ejemplo y en el
    // ingreso con los datos reales que se van cargando.
    function renderLotExplain() {
      const custom = normalizeUpper(state.editorDraft.customLot);
      const real = buildLotParts({
        lotConfig: draftLotConfig(),
        invoiceNumber: state.editorDraft.invoiceNumber,
        expiryDate: state.editorDraft.noPerecedero ? '' : state.editorDraft.expiryDate,
        productName: ingredient.name || '',
        ptNumero: state.editorDraft.ptNumero,
        ptSolicitud: state.editorDraft.ptSolicitud,
        destino: state.editorDraft.destino,
        loteElaborador: state.editorDraft.loteElaborador,
        tropa: state.editorDraft.tropa,
        faenaFecha: state.editorDraft.faenaFecha
      });
      const box = nodes.editorForm.querySelector('#inventoryLotExplain');
      if (box) {
        box.innerHTML = custom
          ? `<div class="inv-lote-explica inv-etiqueta"><div class="inv-et-cab"><i class="fa-solid fa-tag"></i> Lote de este ingreso</div><div class="inv-et-barra" aria-hidden="true"></div><div class="inv-et-num"><code>${escapeHtml(custom)}</code></div><p class="inv-lote-aviso is-info"><i class="fa-solid fa-circle-info"></i> Se usa el lote propio del envase.</p></div>`
          : (real ? lotExplainHtml(real, { titulo: 'Lote de este ingreso' }) : '');
      }
      const ejemplo = buildLotParts({
        lotConfig: draftLotConfig(),
        invoiceNumber: state.editorDraft.invoiceNumber || '0003-00000775',
        expiryDate: state.editorDraft.expiryDate || addDaysToIso(getArgentinaIsoDate(), 5),
        productName: ingredient.name || '',
        ptNumero: (state.editorDraft.ptNumero || state.editorDraft.ptSolicitud) ? state.editorDraft.ptNumero : '5364-A-05502',
        ptSolicitud: state.editorDraft.ptSolicitud,
        destino: state.editorDraft.lotDestinoDefault,
        tropa: state.editorDraft.tropa || (state.editorDraft.loteElaborador ? '' : '3782'),
        faenaFecha: state.editorDraft.faenaFecha || (state.editorDraft.loteElaborador ? '' : '2026-09-29'),
        loteElaborador: state.editorDraft.loteElaborador
      });
      const cfgBox = nodes.editorForm.querySelector('#lotConfigExplain');
      if (cfgBox) cfgBox.innerHTML = ejemplo ? lotExplainHtml(ejemplo, { titulo: 'Ejemplo' }) : '';
    }

    const hasDuplicateInvoice = () => {
      const invoice = normalizeLower(nodes.editorForm.querySelector('#inventoryInvoiceNumber')?.value);
      if (!invoice) return false;
      const indexed = state.inventario.indexes?.invoiceByIngredient?.[ingredientId]?.[invoice];
      return Boolean(indexed && indexed !== editingEntryId);
    };

    const renderInvoiceFeedback = () => {
      const feedback = nodes.editorForm.querySelector('#inventoryInvoiceFeedback');
      const saveBtn = nodes.editorForm.querySelector('#saveInventoryBtn');
      if (!feedback || !saveBtn) return;
      if (infiniteStock) {
        feedback.textContent = '';
        feedback.classList.remove('is-error');
        saveBtn.setAttribute('disabled', 'disabled');
        return;
      }
      if (!hasDuplicateInvoice()) {
        feedback.textContent = '';
        feedback.classList.remove('is-error');
        saveBtn.removeAttribute('disabled');
        return;
      }
      feedback.textContent = 'Ya existe un ingreso para este producto con ese número de factura/remito.';
      feedback.classList.add('is-error');
      saveBtn.setAttribute('disabled', 'disabled');
    };

    const renderPattern = () => {
      const separator = state.editorDraft.includeSeparator ? state.editorDraft.separator : '';
      const pattern = state.editorDraft.tokens.map((token) => '${' + lotTokenLabelFor(token, state.editorDraft.customAcronym).replaceAll(' ', '_') + '}').join(separator);
      // Ejemplo real del lote con los datos actuales del formulario.
      const sample = state.editorDraft.tokens.length ? buildLotNumber({
        lotConfig: {
          tokens: [...state.editorDraft.tokens],
          customAcronym: normalizeValue(state.editorDraft.customAcronym),
          includeSeparator: Boolean(state.editorDraft.includeSeparator),
          separator: normalizeValue(state.editorDraft.separator) || '-'
        },
        invoiceNumber: normalizeValue(state.editorDraft.invoiceNumber) || 'A-000123',
        entryDate: state.editorDraft.entryDate || getArgentinaIsoDate(),
        expiryDate: state.editorDraft.expiryDate || addDaysToIso(getArgentinaIsoDate(), 5),
        productName: ingredient.name || ''
      }) : '';
      nodes.editorForm.querySelector('#lotPatternPreview').textContent = pattern ? `${pattern}${sample ? `  →  ${sample}` : ''}` : 'Sin patrón definido';
      nodes.editorForm.querySelector('.inventario-collapse-summary').innerHTML = buildLotSummaryBadges(draftLotConfig());
    };

    const syncNoPerecederoState = () => {
      const noPerecedero = Boolean(nodes.editorForm.querySelector('#inventoryNoPerecedero')?.checked);
      const expiryInput = nodes.editorForm.querySelector('#inventoryExpiryDate');
      if (!expiryInput) return;
      expiryInput.disabled = noPerecedero;
      if (noPerecedero) expiryInput.value = '';
      state.editorDraft.noPerecedero = noPerecedero;
      if (noPerecedero) state.editorDraft.expiryDate = '';
    };

    const wireTokenDrag = () => {
      const box = nodes.editorForm.querySelector('#lotTokenOrder');
      box.querySelectorAll('.inventario-token-chip').forEach((chip) => {
        chip.addEventListener('dragstart', (event) => {
          chip.classList.add('is-dragging');
          event.dataTransfer.setData('text/plain', chip.dataset.token);
          event.dataTransfer.effectAllowed = 'move';
        });
        chip.addEventListener('dragend', () => {
          chip.classList.remove('is-dragging');
          box.querySelectorAll('.drag-over').forEach((n) => n.classList.remove('drag-over'));
        });
        chip.addEventListener('dragover', (event) => {
          event.preventDefault();
          box.querySelectorAll('.drag-over').forEach((n) => n.classList.remove('drag-over'));
          chip.classList.add('drag-over');
        });
        chip.addEventListener('dragleave', () => chip.classList.remove('drag-over'));
        chip.addEventListener('drop', (event) => {
          event.preventDefault();
          const src = event.dataTransfer.getData('text/plain');
          const target = chip.dataset.token;
          chip.classList.remove('drag-over');
          if (!src || src === target) return;
          const arr = [...state.editorDraft.tokens];
          const s = arr.indexOf(src);
          const t = arr.indexOf(target);
          if (s < 0 || t < 0) return;
          arr.splice(s, 1);
          arr.splice(t, 0, src);
          state.editorDraft.tokens = arr;
          state.editorDirty = true;
          renderEditor(ingredientId, state.editorDraft);
        });
      });
    };

    nodes.editorForm.querySelector('#lotConfigToggleBtn')?.addEventListener('click', () => {
      const body = nodes.editorForm.querySelector('#lotConfigBody');
      const hidden = body.classList.toggle('d-none');
      state.editorDraft.showLotConfig = !hidden;
      nodes.editorForm.querySelector('#lotConfigToggleBtn').setAttribute('aria-expanded', String(!hidden));
    });

    nodes.editorForm.querySelector('#suggestedExpiryToggleBtn')?.addEventListener('click', () => {
      const body = nodes.editorForm.querySelector('#suggestedExpiryBody');
      const hidden = body.classList.toggle('d-none');
      nodes.editorForm.querySelector('#suggestedExpiryToggleBtn').setAttribute('aria-expanded', String(!hidden));
    });

    nodes.editorForm.querySelector('#saveSuggestedExpiryDaysBtn')?.addEventListener('click', async () => {
      const suggestedInput = nodes.editorForm.querySelector('#inventarioSuggestedExpiryDays');
      const spinner = nodes.editorForm.querySelector('#saveSuggestedExpiryDaysSpinner');
      const btn = nodes.editorForm.querySelector('#saveSuggestedExpiryDaysBtn');
      const val = parseInt(suggestedInput?.value || '', 10);
      if (Number.isNaN(val) || val < 0) {
        await openIosSwal({ title: 'Valor inválido', html: '<p>Ingresá un número de días válido.</p>', icon: 'warning' });
        return;
      }
      btn.disabled = true;
      spinner.classList.remove('d-none');
      try {
        const currentRecord = getRecord(ingredientId);
        currentRecord.suggestedExpiryDays = val || null;
        state.inventario.items[ingredientId] = currentRecord;
        await persistInventario({ itemIds: [ingredientId] });
        // Update UI immediately without alert
        renderEditor(ingredientId, state.editorDraft);
      } catch (error) {
        await openIosSwal({ title: 'Error', html: `<p>${escapeHtml(error?.code === 'inventario_conflicto' ? error.message : 'No se pudo guardar el valor.')}</p>`, icon: 'error' });
      } finally {
        btn.disabled = false;
        spinner.classList.add('d-none');
      }
    });

    const syncExpiryFromSuggested = () => {
      const entryInput = nodes.editorForm.querySelector('#inventoryEntryDate');
      const suggestedInput = nodes.editorForm.querySelector('#inventarioSuggestedExpiryDays');
      const expiryInput = nodes.editorForm.querySelector('#inventoryExpiryDate');
      const entryDate = entryInput?.value;
      const suggestedDays = parseInt(suggestedInput?.value || '0', 10);
      if (entryDate && suggestedDays > 0 && expiryInput && !expiryInput.disabled) {
        expiryInput.value = addDaysToIso(entryDate, suggestedDays);
        if (expiryInput._flatpickr) {
          expiryInput._flatpickr.setDate(expiryInput.value, false);
        }
        state.editorDraft.expiryDate = expiryInput.value;
      }
    };

    nodes.editorForm.querySelector('#inventoryEntryDate')?.addEventListener('change', syncExpiryFromSuggested);
    nodes.editorForm.querySelector('#inventarioSuggestedExpiryDays')?.addEventListener('input', syncExpiryFromSuggested);

    nodes.editorForm.querySelector('#inventarioProductThresholdBtn')?.addEventListener('click', async () => {
      await openProductThresholdConfig(ingredientId);
    });
    nodes.editorForm.querySelector('#saveLotConfigBtn')?.addEventListener('click', async () => {
      syncDraft();
      await saveLotConfigOnly(ingredientId);
    });
    nodes.editorForm.querySelector('#inventarioWeeklySheetBtn')?.addEventListener('click', async () => {
      await openWeeklySheetConfig(ingredientId, { force: true });
      renderEditor(ingredientId, state.editorDraft);
    });
    nodes.editorForm.querySelector('#inventarioInfiniteStockToggle')?.addEventListener('change', async (event) => {
      const toggle = event.target;
      const spinner = nodes.editorForm.querySelector('#inventarioInfiniteStockSpinner');
      const previousValue = isInfiniteStockRecord(getRecord(ingredientId));
      toggle.disabled = true;
      spinner?.classList.remove('d-none');
      await new Promise((resolve) => requestAnimationFrame(() => resolve()));
      try {
        const currentRecord = getRecord(ingredientId);
        currentRecord.infiniteStock = Boolean(toggle.checked);
        if (currentRecord.infiniteStock) {
          state.editorDraft = {
            ...state.editorDraft,
            qty: '',
            invoiceNumber: '',
            remitoNumber: '',
            customLot: '',
            ptNumero: '',
            ptSolicitud: '',
            loteElaborador: '',
            tropa: '',
            faenaFecha: '',
            lotNota: '',
            ptFiles: [],
            ptExistingUrls: [],
            destino: state.editorDraft.lotDestinoDefault,
            provider: '',
            invoiceImageFiles: [],
            invoiceImageFile: null,
            invoiceUploadItems: [],
            invoiceImageCountLabel: 'Sin archivos seleccionados',
            editingEntryId: '',
            bulkEntries: []
          };
        }
        state.inventario.items[ingredientId] = currentRecord;
        rebuildInventarioIndexes();
        await persistInventario({ itemIds: [ingredientId] });
        state.editorDirty = false;
        renderEditor(ingredientId, state.editorDraft);
      } catch (error) {
        toggle.checked = previousValue;
        await openIosSwal({ title: 'No se pudo actualizar', html: `<p>${escapeHtml(error?.code === 'inventario_conflicto' ? error.message : 'Ocurrió un error guardando el estado de stock infinito.')}</p>`, icon: 'error', confirmButtonText: 'Entendido' });
      } finally {
        toggle.disabled = false;
        spinner?.classList.add('d-none');
      }
    });

    nodes.editorForm.querySelector('#cancelInventoryEditBtn')?.addEventListener('click', () => {
      renderEditor(ingredientId, {
        ...state.editorDraft,
        editingEntryId: '',
        qty: '',
        invoiceNumber: '',
        remitoNumber: '',
        customLot: '',
        ptNumero: '',
        ptSolicitud: '',
        loteElaborador: '',
        tropa: '',
        faenaFecha: '',
        lotNota: '',
        ptFiles: [],
        ptExistingUrls: [],
        destino: state.editorDraft.lotDestinoDefault,
        provider: '',
        invoiceImageFiles: [],
        invoiceImageFile: null,
        invoiceUploadItems: [],
        invoiceImageCountLabel: 'Sin archivos seleccionados',
        noPerecedero: false,
        usoInternoEmpresa: false,
        isFrozen: false,
        expiryDate: addDaysToIso(getArgentinaIsoDate(), suggestedDaysFor(record)),
        entryDate: getArgentinaIsoDate(),
        bulkEntries: []
      });
    });

    nodes.editorForm.querySelectorAll('[data-lot-modo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncDraft();
        state.editorDraft.lotModo = btn.dataset.lotModo;
        state.editorDirty = true;
        renderEditor(ingredientId, state.editorDraft);
      });
    });
    nodes.editorForm.querySelectorAll('[data-lot-criterio]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncDraft();
        state.editorDraft.lotCriterio = lotCriterioOf({ criterio: btn.dataset.lotCriterio });
        state.editorDirty = true;
        renderEditor(ingredientId, state.editorDraft);
      });
    });
    nodes.editorForm.querySelectorAll('[data-lot-especie]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const especie = normalizeUpper(btn.dataset.lotEspecie);
        state.editorDraft.lotEspecie = especie;
        nodes.editorForm.querySelectorAll('[data-lot-especie]').forEach((other) => {
          const active = other.dataset.lotEspecie === especie;
          other.classList.toggle('is-active', active);
          other.setAttribute('aria-checked', String(active));
        });
        syncDraft();
        renderPattern();
      });
    });
    nodes.editorForm.querySelectorAll('[data-lot-destino]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const destino = lotDestino(btn.dataset.lotDestino);
        state.editorDraft.destino = destino;
        nodes.editorForm.querySelectorAll('[data-lot-destino]').forEach((other) => {
          const active = other.dataset.lotDestino === destino;
          other.classList.toggle('is-active', active);
          other.setAttribute('aria-checked', String(active));
        });
        // Materia prima a producción no lleva autoegreso: la IA sólo la da de baja al vencer.
        const autoEgreso = nodes.editorForm.querySelector('#inventoryUsoInternoEmpresa');
        if (destino === 'R' && esMateriaPrima && autoEgreso?.checked) {
          autoEgreso.checked = false;
          autoEgreso.closest('.inventario-flag-tile')?.classList.remove('is-checked', 'is-from-pref');
        }
        syncDraft();
      });
    });

    nodes.editorForm.querySelectorAll('[data-lot-check]').forEach((input) => {
      input.addEventListener('change', () => {
        const token = input.dataset.lotCheck;
        const tokens = [...state.editorDraft.tokens];
        const idx = tokens.indexOf(token);
        if (input.checked && idx < 0) tokens.push(token);
        if (!input.checked && idx >= 0) tokens.splice(idx, 1);
        state.editorDraft.tokens = tokens;
        const customField = nodes.editorForm.querySelector('#lotCustomAcronym');
        customField.disabled = !tokens.includes('siglas_personalizadas');
        state.editorDirty = true;
        renderEditor(ingredientId, state.editorDraft);
      });
    });

    nodes.editorForm.querySelector('#lotIncludeSeparator')?.addEventListener('change', () => {
      nodes.editorForm.querySelector('#lotSeparator').disabled = !nodes.editorForm.querySelector('#lotIncludeSeparator').checked;
      syncDraft();
      renderPattern();
    });
    nodes.editorForm.querySelector('#lotSeparator')?.addEventListener('change', () => {
      syncDraft();
      renderPattern();
    });

    nodes.editorForm.querySelector('#inventarioEditIngredientBtn').addEventListener('click', async () => {
      await window.laJamoneraIngredientesAPI?.openIngredientForm?.(state.ingredientes[ingredientId]);
      await reloadEditorData(ingredientId);
      renderEditor(ingredientId, state.editorDraft);
    });

    nodes.editorForm.querySelector('#inventoryUnit').addEventListener('change', async (event) => {
      const selectedUnit = ljSelectValue(event.currentTarget);
      if (selectedUnit !== 'add_measure') {
        syncDraft();
        const wrap = nodes.editorForm.querySelector('#inventoryPackageQtyWrap');
        const isUnit = getUnitMeta(selectedUnit).category === 'unidad' || Number(record.packageQty) > 0;
        wrap?.classList.toggle('d-none', !isUnit);
        if (!isUnit && !record.packageQty) {
          const packageInput = nodes.editorForm.querySelector('#inventoryPackageQty');
          if (packageInput) packageInput.value = '';
          state.editorDraft.packageQty = '';
        }
        return;
      }
      const result = await openIosSwal({
        title: 'Agregar medida',
        html: '<div class="swal-stack-fields"><sl-input id="newMeasureName" class="swal2-input" placeholder="Nombre"></sl-input><sl-input id="newMeasureAbbr" class="swal2-input" placeholder="Abreviatura"></sl-input></div>',
        showCancelButton: true,
        confirmButtonText: 'Guardar',
        cancelButtonText: 'Cancelar',
        preConfirm: () => {
          const name = normalizeLower(document.getElementById('newMeasureName')?.value);
          const abbr = normalizeValue(document.getElementById('newMeasureAbbr')?.value);
          if (!name) {
            Swal.showValidationMessage('Completá el nombre de la medida.');
            return false;
          }
          return { name, abbr };
        }
      });
      if (result.isConfirmed) {
        await persistMeasuresIfNeeded(result.value.name, result.value.abbr);
        await reloadEditorData(ingredientId);
        state.editorDraft.unit = result.value.name;
      }
      renderEditor(ingredientId, state.editorDraft);
    });

    let providerSuggestDropdown = null;
    const closeProviderSuggestions = () => {
      if (providerSuggestDropdown) {
        providerSuggestDropdown.remove();
        providerSuggestDropdown = null;
      }
    };
    const positionProviderSuggestions = (dropdown, input) => {
      const rect = input.getBoundingClientRect();
      dropdown.style.position = 'fixed';
      dropdown.style.left = `${Math.max(12, rect.left)}px`;
      dropdown.style.top = `${rect.bottom + 6}px`;
      dropdown.style.width = `${Math.max(rect.width, 260)}px`;
    };
    const applyProviderSelection = (providerId = '') => {
      const providerSelect = nodes.editorForm.querySelector('#inventoryProvider');
      const providerSearch = nodes.editorForm.querySelector('#inventoryProviderSearch');
      if (!providerSelect || !providerSearch) return;
      if (providerId === 'add_provider') {
        providerSelect.value = 'add_provider';
        providerSearch.value = '';
      } else {
        const provider = findProviderById(providerId);
        providerSelect.value = provider?.id || '';
        providerSearch.value = provider?.name || '';
      }
      providerSelect.dispatchEvent(new Event('change', { bubbles: true }));
    };

    const providerSearchInput = nodes.editorForm.querySelector('#inventoryProviderSearch');
    const showProviderSuggestions = () => {
      if (!providerSearchInput) return;
      const query = normalizeValue(providerSearchInput.value);
      const providerSelect = nodes.editorForm.querySelector('#inventoryProvider');
      if (!query && providerSelect && providerSelect.value) {
        providerSelect.value = '';
        syncDraft();
      }

      const source = sortedProviders()
        .filter((provider) => !query || normalizeLower(provider.name).includes(normalizeLower(query)))
        .slice(0, 10);

      const exact = sortedProviders().find((provider) => normalizeLower(provider.name) === normalizeLower(query));
      if (query && exact) {
        applyProviderSelection(exact.id);
        closeProviderSuggestions();
        return;
      }

      closeProviderSuggestions();
      const dropdown = document.createElement('div');
      dropdown.className = 'recipe-suggest-floating';
      dropdown.innerHTML = `${source.map((provider) => {
        const avatar = sanitizeImageUrl(provider?.photoUrl)
          ? `<span class="recipe-suggest-avatar-wrap"><span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="recipe-suggest-avatar js-inventario-thumb" src="${(window.ljThumb || String)(escapeHtml(sanitizeImageUrl(provider.photoUrl)))}" alt="${escapeHtml(provider.name)}" loading="lazy"></span>`
          : '<span class="recipe-suggest-avatar-wrap"><span class="image-placeholder-circle-2 inventario-provider-suggest-placeholder"><i class="fa-solid fa-truck-field inventario-provider-suggest-icon"></i></span></span>';
        return `<button type="button" class="lj-tile recipe-suggest-item" data-provider-pick="${escapeHtml(provider.id)}">${avatar}<span>${escapeHtml(provider.name)}</span></button>`;
      }).join('')}<button type="button" class="lj-tile recipe-suggest-item recipe-suggest-create" data-provider-create="1"><i class="fa-solid fa-plus"></i><span>nuevo proveedor</span></button>`;
      document.body.appendChild(dropdown);
      positionProviderSuggestions(dropdown, providerSearchInput);
      initThumbLoading(dropdown);
      dropdown.addEventListener('click', (event) => {
        const pick = event.target.closest('[data-provider-pick]');
        if (pick) {
          applyProviderSelection(pick.dataset.providerPick || '');
          closeProviderSuggestions();
          return;
        }
        if (event.target.closest('[data-provider-create]')) {
          applyProviderSelection('add_provider');
          closeProviderSuggestions();
        }
      });
      providerSuggestDropdown = dropdown;
    };
    providerSearchInput?.addEventListener('input', showProviderSuggestions);
    providerSearchInput?.addEventListener('focus', showProviderSuggestions);
    providerSearchInput?.addEventListener('click', showProviderSuggestions);
    providerSearchInput?.addEventListener('blur', () => {
      setTimeout(() => closeProviderSuggestions(), 140);
    });

    nodes.editorForm.querySelector('#inventoryProvider')?.addEventListener('change', async (event) => {
      if (event.target.value !== 'add_provider') {
        syncDraft();
        return;
      }

      const result = await openIosSwal({
        title: 'Agregar proveedor',
        html: `<div class="swal-stack-fields">
          <sl-input id="newProviderName" class="swal2-input" placeholder="Nombre del proveedor"></sl-input>
          <sl-input id="newProviderEmail" class="swal2-input" placeholder="Email (opcional)"></sl-input>
          <sl-input id="newProviderPhone" class="swal2-input" placeholder="Teléfono (opcional)"></sl-input>
          <sl-checkbox class="inventario-check-row inventario-check-row-compact" id="newProviderNonFood">No pertenece al rubro alimentos</sl-checkbox>
          <label for="newProviderPhoto" class="inventario-upload-dropzone"><i class="fa-regular fa-image"></i><span>Foto de perfil: click o arrastrá</span></label><input id="newProviderPhoto" class="image-file-input inventario-hidden-file-input" type="file" accept="image/*"><small id="newProviderPhotoFeedback" class="inventario-file-feedback">Sin foto seleccionada</small>
          <p class="text-start"><small><strong>Opcional:</strong> podés cargar el RNE ahora o hacerlo más tarde.</small></p>
          <sl-input id="newProviderRneNumber" class="swal2-input" placeholder="RNE (opcional, texto libre)"></sl-input>
          <sl-checkbox class="inventario-check-row inventario-check-row-compact" id="newProviderRneInfinite">Vencimiento infinito (∞)</sl-checkbox>
          <input id="newProviderRneExpiry" class="lj-input swal2-input" placeholder="Vencimiento RNE (opcional)">
          <sl-textarea id="newProviderRneObservations" class="swal2-textarea" rows="2" resize="auto" placeholder="Observaciones RNE (opcional)"></sl-textarea>
          <label for="newProviderRneFile" class="inventario-upload-dropzone"><i class="fa-regular fa-file"></i><span>Adjunto RNE: click o arrastrá</span></label><input id="newProviderRneFile" class="image-file-input inventario-hidden-file-input" type="file" accept="image/*,application/pdf"><small id="newProviderRneFeedback" class="inventario-file-feedback">Sin adjunto seleccionado</small>
        </div>`,
        showCancelButton: true,
        confirmButtonText: 'Guardar',
        cancelButtonText: 'Cancelar',
        willOpen: () => {
          const expiryInput = document.getElementById('newProviderRneExpiry');
          const numberInput = document.getElementById('newProviderRneNumber');
          const infiniteInput = document.getElementById('newProviderRneInfinite');
          const nonFoodInput = document.getElementById('newProviderNonFood');
          const observationsInput = document.getElementById('newProviderRneObservations');
          const rneFileInput = document.getElementById('newProviderRneFile');
          const syncInfinite = () => {
            const isNonFood = Boolean(nonFoodInput?.checked);
            if (expiryInput) {
              expiryInput.disabled = Boolean(infiniteInput?.checked) || isNonFood;
              if (infiniteInput?.checked || isNonFood) expiryInput.value = '';
            }
            if (infiniteInput) {
              infiniteInput.disabled = isNonFood;
              if (isNonFood) infiniteInput.checked = false;
            }
            if (numberInput) numberInput.disabled = isNonFood;
            if (observationsInput) observationsInput.disabled = isNonFood;
            if (rneFileInput) rneFileInput.disabled = isNonFood;
            if (isNonFood) {
              if (numberInput) numberInput.value = '';
              if (observationsInput) observationsInput.value = '';
            }
          };
          infiniteInput?.addEventListener('change', syncInfinite);
          nonFoodInput?.addEventListener('change', syncInfinite);
          syncInfinite();
          const wireDrop = (inputId, feedbackId) => {
            const input = document.getElementById(inputId);
            const dropzone = document.querySelector(`label[for="${inputId}"]`);
            const feedback = document.getElementById(feedbackId);
            const update = () => {
              const file = input?.files?.[0];
              if (feedback) feedback.textContent = file ? file.name : 'Sin archivo seleccionado';
            };
            input?.addEventListener('change', update);
            dropzone?.addEventListener('dragover', (event) => {
              event.preventDefault();
              dropzone.classList.add('is-dragging');
            });
            dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragging'));
            dropzone?.addEventListener('drop', (event) => {
              event.preventDefault();
              dropzone.classList.remove('is-dragging');
              const file = event.dataTransfer?.files?.[0];
              if (!file || !input) return;
              const dt = new DataTransfer();
              dt.items.add(file);
              input.files = dt.files;
              update();
            });
          };
          wireDrop('newProviderPhoto', 'newProviderPhotoFeedback');
          wireDrop('newProviderRneFile', 'newProviderRneFeedback');
          if (window.flatpickr && expiryInput) {
            window.flatpickr(expiryInput, {
              locale: window.flatpickr.l10ns?.es || undefined,
              dateFormat: 'Y-m-d',
              altInput: true,
              altFormat: 'd/m/Y',
              allowInput: true,
              disableMobile: true
            });
          }
        },
        preConfirm: async () => {
          const name = normalizeUpper(document.getElementById('newProviderName')?.value);
          const email = normalizeValue(document.getElementById('newProviderEmail')?.value);
          const phone = normalizeValue(document.getElementById('newProviderPhone')?.value);
          const nonFoodCategory = Boolean(document.getElementById('newProviderNonFood')?.checked);
          const infiniteExpiry = Boolean(document.getElementById('newProviderRneInfinite')?.checked);
          const rneNumber = nonFoodCategory ? '' : normalizeValue(document.getElementById('newProviderRneNumber')?.value);
          const rneObservations = nonFoodCategory ? '' : normalizeValue(document.getElementById('newProviderRneObservations')?.value);
          const rneExpiry = nonFoodCategory || infiniteExpiry ? '' : normalizeIsoDate(document.getElementById('newProviderRneExpiry')?.value);
          const rneFile = nonFoodCategory ? null : (document.getElementById('newProviderRneFile')?.files?.[0] || null);
          const photoFile = document.getElementById('newProviderPhoto')?.files?.[0] || null;

          if (!name) {
            Swal.showValidationMessage('Completá el nombre del proveedor.');
            return false;
          }
          if (rneFile && !ALLOWED_RNE_UPLOAD_TYPES.includes(rneFile.type)) {
            Swal.showValidationMessage('Adjunto RNE inválido. Permitido: PDF o imagen.');
            return false;
          }
          if (rneFile && rneFile.size > MAX_UPLOAD_SIZE_BYTES) {
            Swal.showValidationMessage('El adjunto RNE supera 5MB.');
            return false;
          }

          let attachmentUrl = '';
          if (rneFile) {
            attachmentUrl = await uploadImageToStorage(rneFile, 'inventario/proveedores/rne');
          }
          let photoUrl = '';
          if (photoFile) {
            if (!ALLOWED_UPLOAD_TYPES.includes(photoFile.type)) {
              Swal.showValidationMessage('La foto debe ser JPG, PNG, WEBP o GIF.');
              return false;
            }
            if (photoFile.size > MAX_UPLOAD_SIZE_BYTES) {
              Swal.showValidationMessage('La foto supera 5MB.');
              return false;
            }
            photoUrl = await uploadImageToStorage(photoFile, 'inventario/proveedores/avatar');
          }

          return {
            name,
            email,
            phone,
            photoUrl,
            nonFoodCategory,
            rne: {
              ...getDefaultProviderRne(),
              number: rneNumber,
              expiryDate: rneExpiry,
              infiniteExpiry: nonFoodCategory ? false : infiniteExpiry,
              observations: rneObservations,
              attachmentUrl,
              attachmentType: rneFile?.type || '',
              updatedAt: Date.now()
            }
          };
        }
      });

      if (result.isConfirmed) {
        const existing = findProviderByName(result.value.name);
        const provider = existing
          ? {
            ...existing,
            email: normalizeValue(result.value.email || existing.email),
            phone: normalizeValue(result.value.phone || existing.phone),
            photoUrl: normalizeValue(result.value.photoUrl || existing.photoUrl),
            nonFoodCategory: Boolean(result.value.nonFoodCategory),
            rne: {
              ...getDefaultProviderRne(),
              ...safeObject(existing.rne),
              ...safeObject(result.value.rne)
            }
          }
          : { ...createProviderWithName(result.value.name), email: normalizeValue(result.value.email), phone: normalizeValue(result.value.phone), photoUrl: normalizeValue(result.value.photoUrl), nonFoodCategory: Boolean(result.value.nonFoodCategory), rne: safeObject(result.value.rne) };
        saveProviderInConfig(provider);
        state.editorDraft.provider = provider.id;
        await persistInventario({ configOnly: true });
      }

      renderEditor(ingredientId, state.editorDraft);
    });

    nodes.editorForm.querySelectorAll('sl-input, sl-select, sl-textarea, sl-checkbox, sl-switch, input.lj-input, input[type="hidden"]').forEach((el) => {
      el.addEventListener('input', syncDraft);
      el.addEventListener('change', syncDraft);
    });
    nodes.editorForm.querySelectorAll('sl-input[type="number"]').forEach((input) => {
      input.addEventListener('wheel', (event) => {
        event.preventDefault();
        input.blur();
      }, { passive: false });
    });
    nodes.editorForm.querySelector('#inventoryNoPerecedero')?.addEventListener('change', () => {
      syncNoPerecederoState();
      syncDraft();
    });
    syncNoPerecederoState();

    // Tarjetas "Tipo de producto": el sl-checkbox va oculto dentro de la tarjeta;
    // el clic en cualquier parte de la tarjeta lo alterna y la clase is-checked refleja el estado.
    nodes.editorForm.querySelectorAll('.inventario-flag-tile').forEach((tile) => {
      const check = tile.querySelector('sl-checkbox');
      if (!check) return;
      tile.addEventListener('click', (event) => {
        if (event.target.closest('sl-checkbox, [data-frozen-info]')) return;
        event.preventDefault();
        if (!check.disabled) check.click();
      });
      check.addEventListener('sl-change', () => tile.classList.toggle('is-checked', Boolean(check.checked)));
    });

    nodes.editorForm.querySelector('#addBulkInventoryBtn')?.addEventListener('click', () => {
      const currentBulk = Array.isArray(state.editorDraft.bulkEntries) ? state.editorDraft.bulkEntries : [];
      const nextIndex = currentBulk.length;
      // Heredamos los flags del form principal (no perecedero / congelado / autoegreso)
      // para que la fila nueva arranque con el mismo "tipo de producto" que el principal.
      // Cuando el usuario seleccione un ingrediente, las preferencias guardadas de ESE
      // ingrediente sobreescriben estos defaults (ver el listener de [data-bulk-ingredient]).
      state.editorDraft.bulkEntries = [...currentBulk, {
        ...getDefaultBulkEntryDraft(''),
        entryDate: state.editorDraft.entryDate,
        expiryDate: state.editorDraft.expiryDate,
        noPerecedero: Boolean(state.editorDraft.noPerecedero),
        usoInternoEmpresa: Boolean(state.editorDraft.usoInternoEmpresa),
        isFrozen: Boolean(state.editorDraft.isFrozen)
      }];
      state.editorDraft.focusBulkSearchIndex = nextIndex;
      renderEditor(ingredientId, state.editorDraft);
    });

    nodes.editorForm.querySelectorAll('[data-bulk-remove]').forEach((button) => {
      button.addEventListener('click', () => {
        const idx = Number(button.dataset.bulkRemove);
        const currentBulk = Array.isArray(state.editorDraft.bulkEntries) ? state.editorDraft.bulkEntries : [];
        currentBulk.splice(idx, 1);
        state.editorDraft.bulkEntries = currentBulk;
        renderEditor(ingredientId, state.editorDraft);
      });
    });

    let bulkSuggestDropdown = null;
    let bulkSuggestSuppressUntil = 0;
    const closeBulkSuggestions = () => {
      if (bulkSuggestDropdown) {
        bulkSuggestDropdown.remove();
        bulkSuggestDropdown = null;
      }
    };
    const positionBulkSuggestions = (dropdown, input) => {
      const rect = input.getBoundingClientRect();
      dropdown.style.position = 'fixed';
      dropdown.style.left = `${Math.max(12, rect.left)}px`;
      dropdown.style.top = `${rect.bottom + 6}px`;
      dropdown.style.width = `${Math.max(rect.width, 240)}px`;
    };
    const applyBulkIngredient = (idx, ingredient) => {
      const select = nodes.editorForm.querySelector(`[data-bulk-ingredient="${idx}"]`);
      const input = nodes.editorForm.querySelector(`[data-bulk-search="${idx}"]`);
      if (!select || !input) return;
      select.value = ingredient.id;
      input.value = capitalize(ingredient.name);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const openBulkSuggestions = (input, idx, query) => {
      if (Date.now() < bulkSuggestSuppressUntil) return;
      closeBulkSuggestions();
      const source = Object.values(state.ingredientes)
        .filter((item) => normalizeLower(item.name).includes(normalizeLower(query)))
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es'))
        .slice(0, 10);
      if (!source.length && normalizeValue(query).length < 2) return;

      const dropdown = document.createElement('div');
      dropdown.className = 'recipe-suggest-floating';
      dropdown.innerHTML = `${source.map((item) => `
        <button type="button" class="lj-tile recipe-suggest-item" data-bulk-pick="${idx}" data-ing-id="${item.id}">
          <span class="recipe-suggest-avatar-wrap">${item.imageUrl
            ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="recipe-suggest-avatar js-inventario-thumb" src="${(window.ljThumb || String)(escapeHtml(item.imageUrl))}" alt="${escapeHtml(capitalize(item.name))}" loading="lazy">`
            : '<span class="image-placeholder-circle-2"><i class="fa-solid fa-bowl-food"></i></span>'}</span>
          <span>${escapeHtml(capitalize(item.name))}</span>
        </button>`).join('')}
        <button type="button" class="lj-tile recipe-suggest-item recipe-suggest-create" data-bulk-create="${idx}"><i class="fa-solid fa-plus"></i><span>Crear ingrediente</span></button>`;
      document.body.appendChild(dropdown);
      positionBulkSuggestions(dropdown, input);
      initThumbLoading(dropdown);
      dropdown.addEventListener('mousedown', (event) => { event.preventDefault(); });
      dropdown.addEventListener('click', async (event) => {
        const pick = event.target.closest('[data-bulk-pick]');
        if (pick) {
          const ingredientPick = state.ingredientes[pick.dataset.ingId];
          if (ingredientPick) applyBulkIngredient(Number(pick.dataset.bulkPick), ingredientPick);
          bulkSuggestSuppressUntil = Date.now() + 900;
          closeBulkSuggestions();
          return;
        }
        const create = event.target.closest('[data-bulk-create]');
        if (!create) return;
        closeBulkSuggestions();
        await window.laJamoneraIngredientesAPI?.openIngredientForm?.();
        await reloadEditorData(ingredientId);
        renderEditor(ingredientId, state.editorDraft);
      });
      bulkSuggestDropdown = dropdown;
    };

    nodes.editorForm.querySelectorAll('[data-bulk-search]').forEach((input) => {
      input.addEventListener('input', () => {
        const idx = Number(input.dataset.bulkSearch);
        const query = normalizeValue(input.value);
        const select = nodes.editorForm.querySelector(`[data-bulk-ingredient="${idx}"]`);
        if (!query) {
          if (select) {
            select.value = '';
            select.dispatchEvent(new Event('change', { bubbles: true }));
          }
          closeBulkSuggestions();
          return;
        }
        if (select) {
          select.value = '';
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
        openBulkSuggestions(input, idx, query);
      });
      input.addEventListener('blur', () => {
        setTimeout(() => closeBulkSuggestions(), 320);
      });
    });

    // nodes.editorForm sobrevive a cada renderEditor: sin quitar el anterior, cada redibujo (búsqueda, guardado,
    // cambio de producto) sumaba otro listener. Tras varios, «Cambiar unidad» abría un diálogo por cada uno, también
    // para productos abiertos antes, y el aviso de congelado se repetía.
    if (state.editorFormClickHandler) nodes.editorForm.removeEventListener('click', state.editorFormClickHandler);
    state.editorFormClickHandler = (event) => {
      if (!event.target.closest('[data-bulk-search]')) {
        closeBulkSuggestions();
      }
      if (!event.target.closest('#inventoryProviderSearch')) {
        closeProviderSuggestions();
      }
      if (event.target.closest('[data-frozen-info]')) {
        event.preventDefault();
        event.stopPropagation();
        openFrozenInfoSwal();
      }
      if (event.target.closest('[data-mass-unit-change]')) {
        event.preventDefault();
        openMassUnitChangeDialog(ingredientId);
      }
    };
    nodes.editorForm.addEventListener('click', state.editorFormClickHandler);

    // === Cambio masivo de unidad ===
    // Permite cambiar la unidad de un ingrediente que ya tiene stock cargado.
    // Permite cambiar a cualquier unidad registrada.
    // Recorre todas las entries y reescribe qty/qtyKg/qtyBase/availableQty/etc.
    // a la nueva unidad usando toBase/fromBase. Persiste y re-renderiza.
    async function openMassUnitChangeDialog(itemId) {
      const targetRecord = getRecord(itemId);
      const currentUnit = targetRecord.stockUnit || (state.ingredientes[itemId]?.measure || 'kilos');
      const currentMeta = getUnitMeta(currentUnit);
      const availableMeasures = state.measures.filter((m) => measureKey(m.name) !== measureKey(currentUnit));
      if (!availableMeasures.length) {
        await openIosSwal({
          title: 'Sin unidades disponibles',
          html: '<p>No hay otras unidades cargadas para cambiar.</p>',
          icon: 'warning',
          confirmButtonText: 'Entendido'
        });
        return;
      }
      const result = await openIosSwal({
        title: 'Cambiar unidad masivamente',
        html: `
          <div class="text-start">
            <p>Vas a cambiar la unidad de <strong>${escapeHtml(capitalize(state.ingredientes[itemId]?.name || ''))}</strong> y todos sus ingresos al nuevo formato. Esta operación es <strong>reversible</strong> repitiendo el proceso, pero conviene revisarlo.</p>
            <label class="lj-label mt-2">Unidad actual</label>
            <sl-input class="swal2-input" value="${escapeHtml(getMeasureLabel(currentUnit))}" readonly></sl-input>
            <label class="lj-label mt-2" for="massUnitChangeNewUnit">Nueva unidad</label>
            <sl-select id="massUnitChangeNewUnit" class="swal2-input" hoist value="${ljOptionValue(availableMeasures[0]?.name || '')}">
              ${availableMeasures.map((m) => `<sl-option value="${ljOptionValue(m.name)}">${escapeHtml(getMeasureLabel(m.name))}</sl-option>`).join('')}
            </sl-select>
            <small class="text-muted d-block mt-2">Podés elegir cualquier unidad cargada. Categoría actual: ${escapeHtml(currentMeta.category)}.</small>
          </div>`,
        showCancelButton: true,
        confirmButtonText: 'Aplicar cambio',
        cancelButtonText: 'Cancelar',
        preConfirm: () => {
          const v = ljSelectValue(document.getElementById('massUnitChangeNewUnit')) || '';
          if (!v) { Swal.showValidationMessage('Seleccioná una unidad'); return false; }
          return v;
        }
      });
      if (!result.isConfirmed) return;
      const newUnit = normalizeValue(result.value);
      const fromFactor = getUnitMeta(currentUnit).factor || 1;
      const toFactor = getUnitMeta(newUnit).factor || 1;
      const ratio = fromFactor / toFactor; // multiplicar qty por esto convierte de currentUnit a newUnit
      const entries = Array.isArray(targetRecord.entries) ? targetRecord.entries : [];
      entries.forEach((entry) => {
        if (!entry) return;
        const oldQty = Number(entry.qty || 0);
        const oldAvail = Number(entry.availableQty || 0);
        const newQty = Number((oldQty * ratio).toFixed(4));
        const newAvail = Number((oldAvail * ratio).toFixed(4));
        entry.qty = newQty;
        entry.availableQty = newAvail;
        entry.unit = newUnit;
        entry.qtyBase = Number(toBase(newQty, newUnit).toFixed(6));
        entry.availableBase = Number(toBase(newAvail, newUnit).toFixed(6));
        // qtyKg / availableKg se recalculan via convertToKg
        entry.qtyKg = Number(convertToKg(newQty, newUnit).toFixed(4));
        entry.availableKg = Number(convertToKg(newAvail, newUnit).toFixed(4));
      });
      targetRecord.entries = entries;
      targetRecord.stockUnit = newUnit;
      recomputeRecordStock(targetRecord, newUnit);
      state.inventario.items[itemId] = targetRecord;
      rebuildInventarioIndexes();
      if (!(await persistOrAlert({ itemIds: [itemId] }))) return;
      await openIosSwal({
        title: 'Unidad actualizada',
        html: `<p>Se cambiaron <strong>${entries.length}</strong> ingreso(s) a <strong>${escapeHtml(getMeasureLabel(newUnit))}</strong>.</p>`,
        icon: 'success',
        confirmButtonText: 'Listo'
      });
      renderEditor(itemId, { ...state.editorDraft, unit: newUnit });
    }

    nodes.editorForm.querySelectorAll('[data-bulk-ingredient]').forEach((select) => {
      select.addEventListener('change', () => {
        const idx = Number(select.dataset.bulkIngredient);
        const ingredientPick = state.ingredientes[select.value];
        if (!ingredientPick) {
          syncDraft();
          return;
        }
        const row = nodes.editorForm.querySelector(`[data-bulk-index="${idx}"]`);
        const unitSelect = nodes.editorForm.querySelector(`[data-bulk-unit="${idx}"]`);
        const packageInput = nodes.editorForm.querySelector(`[data-bulk-package="${idx}"]`);
        const packageWrap = nodes.editorForm.querySelector(`[data-bulk-package-wrap="${idx}"]`);
        const extraRecord = getRecord(ingredientPick.id);
        const defaultUnit = extraRecord.stockUnit || ingredientPick.measure || 'kilos';
        if (unitSelect) {
          ljSetSelectValue(unitSelect, defaultUnit);
          unitSelect.disabled = Boolean(extraRecord.stockUnit);
        }
        const isUnit = getUnitMeta(defaultUnit).category === 'unidad';
        packageWrap?.classList.toggle('d-none', !isUnit);
        if (packageInput) {
          packageInput.value = isUnit && Number(extraRecord.packageQty) > 0 ? String(extraRecord.packageQty) : '';
          packageInput.disabled = isUnit && Number(extraRecord.packageQty) > 0;
          if (!isUnit) packageInput.value = '';
        }
        syncDraft();
        // Aplicar las preferencias de flags guardadas en el ingrediente
        // seleccionado (no perecedero / congelado / autoegreso) al bulk row.
        // IMPORTANTE: esto va DESPUÉS de syncDraft (que lee el DOM y reconstruye
        // bulkEntries), si no las preferencias se sobrescriben con los valores
        // del DOM (que todavía tiene los checkboxes apagados).
        const prefs = safeObject(extraRecord.flagPreferences);
        const bulkArr = Array.isArray(state.editorDraft.bulkEntries) ? [...state.editorDraft.bulkEntries] : [];
        if (bulkArr[idx] && Object.keys(prefs).length > 0) {
          bulkArr[idx] = {
            ...bulkArr[idx],
            noPerecedero: Boolean(prefs.noPerecedero),
            isFrozen: Boolean(prefs.isFrozen),
            usoInternoEmpresa: Boolean(prefs.usoInternoEmpresa)
          };
          // Si quedó marcado como congelado, fijamos el vto a +60 días.
          if (prefs.isFrozen && !prefs.noPerecedero) {
            const baseEntry = bulkArr[idx].entryDate || state.editorDraft.entryDate || getArgentinaIsoDate();
            const forced = addDaysToIso(baseEntry, FROZEN_EXPIRY_DAYS);
            if (forced) bulkArr[idx].expiryDate = forced;
          }
          state.editorDraft.bulkEntries = bulkArr;
        }
        renderEditor(ingredientId, state.editorDraft);
      });
    });

    nodes.editorForm.querySelectorAll('[data-bulk-unit]').forEach((select) => {
      select.addEventListener('change', () => {
        const idx = Number(select.dataset.bulkUnit);
        const packageWrap = nodes.editorForm.querySelector(`[data-bulk-package-wrap="${idx}"]`);
        const packageInput = nodes.editorForm.querySelector(`[data-bulk-package="${idx}"]`);
        const isUnit = getUnitMeta(ljSelectValue(select)).category === 'unidad';
        packageWrap?.classList.toggle('d-none', !isUnit);
        if (!isUnit && packageInput) {
          packageInput.value = '';
          packageInput.disabled = false;
        }
        syncDraft();
      });
    });

    nodes.editorForm.querySelectorAll('[data-bulk-no-perecedero]').forEach((check) => {
      check.addEventListener('change', () => {
        const idx = check.dataset.bulkNoPerecedero;
        const expiryInput = nodes.editorForm.querySelector(`[data-bulk-expiry-date="${idx}"]`);
        if (!expiryInput) return;
        expiryInput.disabled = check.checked;
        if (check.checked) {
          expiryInput.value = '';
        } else if (!normalizeValue(expiryInput.value)) {
          expiryInput.value = normalizeValue(state.editorDraft.expiryDate);
        }
        syncDraft();
      });
    });

    const invoiceInput = nodes.editorForm.querySelector('#inventoryInvoiceImage');
    const invoiceDropzone = nodes.editorForm.querySelector('.inventario-upload-dropzone');
    const handleInvoiceFileSelection = async (fileList) => {
      if (infiniteStock) return;
      syncDraft();
      await uploadInvoiceDraftFiles(fileList);
      if (invoiceInput) invoiceInput.value = '';
    };
    invoiceInput?.addEventListener('change', async () => {
      await handleInvoiceFileSelection(invoiceInput.files || []);
    });
    const assignDroppedFiles = async (fileList) => {
      if (!invoiceInput || !fileList?.length) return;
      await handleInvoiceFileSelection(fileList);
    };
    invoiceDropzone?.addEventListener('dragover', (event) => {
      event.preventDefault();
      invoiceDropzone.classList.add('is-dragging');
    });
    invoiceDropzone?.addEventListener('dragleave', () => {
      invoiceDropzone.classList.remove('is-dragging');
    });
    invoiceDropzone?.addEventListener('drop', (event) => {
      event.preventDefault();
      event.stopPropagation();
      invoiceDropzone.classList.remove('is-dragging');
      assignDroppedFiles(event.dataTransfer?.files || []);
    });
    invoiceDropzone?.addEventListener('click', (event) => {
      event.preventDefault();
      invoiceInput?.click();
    });
    nodes.editorForm.querySelector('#inventoryInvoiceImageFeedback')?.addEventListener('click', (event) => {
      const removeBtn = event.target.closest('[data-invoice-upload-remove]');
      if (!removeBtn) return;
      const itemId = normalizeValue(removeBtn.dataset.invoiceUploadRemove);
      setInvoiceUploadItems(getInvoiceUploadItems().filter((item) => item.id !== itemId));
      updateInvoiceUploadFeedback();
      state.editorDirty = true;
    });
    // Aviso en vivo de factura repetida (estaba definido pero sin conectar).
    nodes.editorForm.querySelector('#inventoryInvoiceNumber')?.addEventListener('input', renderInvoiceFeedback);
    nodes.editorForm.querySelector('#inventoryInvoiceNumber')?.addEventListener('change', async () => {
      const invoice = normalizeLower(nodes.editorForm.querySelector('#inventoryInvoiceNumber')?.value);
      if (!invoice) return;
      const indexed = state.inventario.indexes?.invoiceByIngredient?.[ingredientId]?.[invoice];
      if (indexed && indexed !== editingEntryId) {
        await openIosSwal({
          title: 'Ingreso duplicado',
          html: '<p>Ya existe un ingreso para este producto con ese número de factura/remito.</p>',
          icon: 'warning',
          confirmButtonText: 'Entendido'
        });
      }
    });

    nodes.editorForm.querySelector('#inventarioEntriesSearch')?.addEventListener('input', (event) => {
      state.tableSearch = event.target.value;
      state.tablePage = 1;
      // Se redibuja todo el editor (formulario, calendarios, tabla): con una espera breve no se hace en cada tecla.
      clearTimeout(state.tableSearchTimer);
      state.tableSearchTimer = setTimeout(() => {
        state.tableSearchTimer = null;
        if (state.view !== 'editor' || state.selectedIngredientId !== ingredientId) return;
        rerenderEditorKeepViewport(ingredientId, state.editorDraft, '#inventarioEntriesSearch');
      }, 200);
    });

    if (window.flatpickr) {
      const locale = window.flatpickr.l10ns?.es || undefined;
      const dayMap = getDaySummaryMap(Array.isArray(record.entries) ? record.entries : []);
      const entriesRangeInput = nodes.editorForm.querySelector('#inventarioEntriesRange');
      disableCalendarSuggestions(entriesRangeInput);
      window.flatpickr(entriesRangeInput, {
        locale,
        mode: 'range',
        dateFormat: 'Y-m-d',
        allowInput: false,
        defaultDate: getDefaultRangeDates(state.tableDateRange),
        onDayCreate: (_dObj, _dStr, _fp, dayElem) => {
          const date = dayElem.dateObj ? getArgentinaIsoDate(dayElem.dateObj) : '';
          const summary = dayMap[date];
          if (summary && (summary.kg || summary.units)) {
            const bubble = document.createElement('span');
            const hasKg = summary.kg > 0.0001;
            const hasUnits = summary.units > 0.0001;
            bubble.className = `inventario-day-kg ${hasKg && hasUnits ? 'is-mixed' : ''}`;
            bubble.textContent = hasKg && hasUnits
              ? `${Number(summary.kg || 0).toFixed(0)}kg + ${Number(summary.units || 0).toFixed(0)}u.`
              : hasKg
                ? `${Number(summary.kg || 0).toFixed(2)}kg`
                : `${Number(summary.units || 0).toFixed(0)}u.`;
            dayElem.appendChild(bubble);
          }
        },
        onClose: (_selectedDates, dateStr, instance) => {
          const from = instance.selectedDates[0] ? getArgentinaIsoDate(instance.selectedDates[0]) : '';
          const to = instance.selectedDates[1] ? getArgentinaIsoDate(instance.selectedDates[1]) : '';
          const nextRange = from && to ? `${from} a ${to}` : (from || normalizeValue(dateStr));
          state.tableDateRange = normalizeValue(nextRange);
          state.tablePage = 1;
          rerenderEditorKeepViewport(ingredientId, state.editorDraft, '#inventarioEntriesSearch');
        }
      });
    }

    nodes.editorForm.querySelector('#inventarioClearFilterBtn')?.addEventListener('click', () => {
      state.tableDateRange = '';
      state.tablePage = 1;
      rerenderEditorKeepViewport(ingredientId, state.editorDraft, '#inventarioEntriesSearch');
    });

    nodes.editorForm.querySelector('#inventarioCollapseAllRowsBtn')?.addEventListener('click', () => {
      const map = { ...(state.entryCollapseByIngredient[ingredientId] || {}) };
      getFilteredEntries(Array.isArray(record.entries) ? record.entries : []).forEach((entry) => {
        if (hasEntryDetailRows(entry)) map[entry.id] = true;
      });
      state.entryCollapseByIngredient[ingredientId] = map;
      rerenderEditorKeepViewport(ingredientId, state.editorDraft, '#inventarioEntriesSearch');
    });

    nodes.editorForm.querySelector('#inventarioExpandAllRowsBtn')?.addEventListener('click', () => {
      const map = { ...(state.entryCollapseByIngredient[ingredientId] || {}) };
      getFilteredEntries(Array.isArray(record.entries) ? record.entries : []).forEach((entry) => {
        if (hasEntryDetailRows(entry)) map[entry.id] = false;
      });
      state.entryCollapseByIngredient[ingredientId] = map;
      rerenderEditorKeepViewport(ingredientId, state.editorDraft, '#inventarioEntriesSearch');
    });

    nodes.editorForm.querySelectorAll('[data-toggle-entry-collapse]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const entryId = btn.dataset.toggleEntryCollapse;
        if (!entryId) return;
        const map = { ...(state.entryCollapseByIngredient[ingredientId] || {}) };
        // Sin valor guardado la fila está colapsada (!== false): el toggle parte del estado visible, no de undefined.
        map[entryId] = map[entryId] === false;
        state.entryCollapseByIngredient[ingredientId] = map;
        rerenderEditorKeepViewport(ingredientId, state.editorDraft, '#inventarioEntriesSearch');
      });
    });

    nodes.editorForm.querySelectorAll('[data-open-production-trace]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const productionId = normalizeValue(btn.dataset.openProductionTrace);
        if (!productionId) return;
        await window.laJamoneraProduccionAPI?.openTraceabilityById?.(productionId);
      });
    });

    nodes.editorForm.querySelector('#inventarioExpandTableBtn')?.addEventListener('click', async () => {
      const fullRows = getFilteredEntries(Array.isArray(record.entries) ? record.entries : []);
      const collapseMap = { ...(state.entryCollapseByIngredient[ingredientId] || {}) };
      let expandedPage = 1;
      const renderRows = (rowsPage) => rowsPage.length ? rowsPage.map((entry, index) => {
        const traceRows = getEntryTraceRows(entry);
        const isCollapsed = collapseMap[entry.id] !== false;
        const expiryMeta = getEntryExpiryMeta(entry);
        const isExpiredAvailable = expiryMeta.isExpired;
        const resolutionMeta = getEntryResolutionMeta(entry);
        const resolutionLabel = resolutionMeta.badge;
        const resolutionRow = getEntryResolutionRowData(entry);
        const traceHtml = (!isCollapsed && traceRows.length)
          ? traceRows.map((trace) => `<tr class="${getTraceRowClass(trace)}"><td><div class="inventario-trace-main"><img src="./IMG/Octicons-git-merge.svg" alt="merge" class="inventario-trace-icon">${formatDateTime(trace.createdAt)}</div></td><td>${getTraceTypeLabelHtml(trace)}</td><td class="is-num inventario-trace-kilos">-${trace.displayAmount || formatUsageAmount(trace.kilosUsed)}</td><td></td><td>${escapeHtml(trace.ingredientLot)}</td><td>${escapeHtml((trace.internalUse || isAutoGeneratedCounterTrace(trace)) ? providerLabel(entry.provider) : trace.productionId)}</td><td>${traceActionHtml(trace)}</td></tr>`).join('')
          : '';
        const availableQtyInUnit = getAvailableInUnit(entry, entry.unit || '');
        const availableClass = availableQtyInUnit <= 0.0001 ? 'is-zero' : '';
        const expiredQtyClass = isExpiredAvailable ? 'inventario-expired-strike' : '';
        const resolutionHtml = (!isCollapsed && resolutionRow) ? `<tr class="inventario-resolution-row"><td><div class="inventario-trace-main"><img src="./IMG/Octicons-git-merge.svg" alt="merge" class="inventario-trace-icon">${formatDateTime(resolutionRow.at)}</div></td><td><span class="inventario-resolution-badge">${escapeHtml(resolutionRow.badge)}</span></td><td class="is-num inventario-trace-kilos">-${resolutionRow.resolvedKg.toFixed(2)} kilos<br><span class="inventario-available-line is-zero">disp. ${resolutionRow.availableKg.toFixed(3)} kg</span></td><td class="is-code">${escapeHtml(entry.invoiceNumber || '-')}</td><td>${escapeHtml(entry.lotNumber || '-')}</td><td class="inventario-provider-cell">${escapeHtml(providerLabel(entry.provider))}</td><td><span class="recetas-tag tone-neu">Sin trazabilidad</span></td></tr>` : '';
        return `<tr class="inventario-row-tone ${isExpiredAvailable ? 'is-expired-row' : ''} ${resolutionLabel ? 'is-resolution-row' : ''} ${index % 2 === 0 ? 'is-even-row' : 'is-odd-row'}"><td>${formatEntryDateTime(entry.entryDate, entry.createdAt)}${getExpiryBadgeHtml(entry) ? `<br><small>${getExpiryBadgeHtml(entry)}</small>` : ''}</td><td>${escapeHtml(formatExpiryForUi(entry))} </td><td class="is-num"><span class="inv-qty ${expiredQtyClass}">${Number(entry.qty || 0).toFixed(2)} ${escapeHtml(entry.unit || '')}</span><br><span class="inventario-available-line ${availableClass} ${expiredQtyClass}">disp. ${getAvailableInUnit(entry, entry.unit).toFixed(2)} ${escapeHtml(getMeasureAbbr(entry.unit || ''))}${entry.packageQty ? ` x${entry.packageQty}` : ''}</span></td><td class="inv-doc-cell">${entryFacturaCellHtml(entry)}</td><td class="inventario-lot-cell">${entryLotCellHtml(entry, getRecord(state.selectedIngredientId))}${entry.lotModo === 'pt' ? `<div class="inv-doc-cell mt-1">${entryPtCellHtml(entry)}</div>` : ''}</td><td class="inventario-provider-cell">${escapeHtml(providerLabel(entry.provider))}</td><td><div class="inventario-entry-actions">${(traceRows.length || resolutionRow) ? `<sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-icon-only-btn" data-expanded-entry-collapse="${entry.id}" aria-label="Ver detalle" title="Ver detalle"><i class="fa-solid ${isCollapsed ? 'fa-chevron-down' : 'fa-chevron-up'}"></i></sl-button>` : ''}</div></td></tr>${resolutionHtml}${traceHtml}`;
      }).join('') : '<tr><td colspan="7" class="text-center">Sin ingresos para mostrar.</td></tr>';
      await openIosSwal({
        ljModal: true,
        title: 'Historial ampliado',
        html: '<div id="inventarioExpandedEntryHost" class="inventario-expand-wrap"></div>',
        width: '92vw',
        confirmButtonText: 'Cerrar',
        didOpen: (popup) => {
          const renderContent = () => {
            const host = popup.querySelector('#inventarioExpandedEntryHost');
            if (!host) return;
            const pages = Math.max(1, Math.ceil(fullRows.length / PAGE_SIZE));
            expandedPage = Math.min(Math.max(1, expandedPage), pages);
            const start = (expandedPage - 1) * PAGE_SIZE;
            const pageRows = fullRows.slice(start, start + PAGE_SIZE);
            const canCollapse = fullRows.some((entry) => hasEntryDetailRows(entry) && collapseMap[entry.id] === false);
            const canExpand = fullRows.some((entry) => hasEntryDetailRows(entry) && collapseMap[entry.id] !== false);
            host.innerHTML = `<div class="inventario-print-row mb-2 inventario-trace-toolbar toolbar-scroll-x"><sl-button variant="default" size="small" type="button" class="inventario-threshold-btn" id="inventarioExpandedEntryCollapseAllRowsBtn" ${canCollapse ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-compress"></i><span>Colapsar todo</span></sl-button><sl-button variant="default" size="small" type="button" class="inventario-threshold-btn" id="inventarioExpandedEntryExpandAllRowsBtn" ${canExpand ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-expand"></i><span>Descolapsar todo</span></sl-button></div><div class="table-responsive inventario-table-compact-wrap"><table class="table recipe-table inventario-table-compact mb-0"><thead><tr><th>Fecha y hora</th><th>Fecha caducidad</th><th class="is-num">Cantidad</th><th>Nº factura</th><th>Lote</th><th>Proveedor</th><th>Imagen</th></tr></thead><tbody>${renderRows(pageRows)}</tbody></table></div><div class="inventario-pagination enhanced"><sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-expanded-entry-page="prev" ${expandedPage <= 1 ? 'disabled' : ''} aria-label="Página anterior" title="Página anterior"><i class="fa-solid fa-chevron-left"></i></sl-button><span>Página ${expandedPage} de ${pages}</span><sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-expanded-entry-page="next" ${expandedPage >= pages ? 'disabled' : ''} aria-label="Página siguiente"><i class="fa-solid fa-chevron-right"></i></sl-button></div>`;
          };
          renderContent();
          popup.addEventListener('click', async (event) => {
            const docBtn = event.target.closest('[data-open-invoice-image], [data-open-pt-files]');
            if (docBtn) {
              const entry = (record.entries || []).find((item) => item.id === (docBtn.dataset.openInvoiceImage || docBtn.dataset.openPtFiles));
              if (!entry) return;
              if (docBtn.dataset.openPtFiles) {
                const urls = Array.isArray(entry.ptFileUrls) ? entry.ptFileUrls.filter(Boolean) : [];
                if (urls.length) await openAttachmentViewer([{ invoiceImageUrls: urls }], 0, 'Cert. Sanitario / PT');
              } else if (entryImageUrls(entry).length) {
                await openAttachmentViewer([entry], 0, 'Factura / Remito');
              }
              return;
            }
            const entryCollapseBtn = event.target.closest('[data-expanded-entry-collapse]');
            if (entryCollapseBtn) {
              const entryId = entryCollapseBtn.dataset.expandedEntryCollapse;
              collapseMap[entryId] = collapseMap[entryId] === false;
              renderContent();
              return;
            }
            if (event.target.closest('#inventarioExpandedEntryCollapseAllRowsBtn')) {
              fullRows.forEach((entry) => {
                if (hasEntryDetailRows(entry)) collapseMap[entry.id] = true;
              });
              renderContent();
              return;
            }
            if (event.target.closest('#inventarioExpandedEntryExpandAllRowsBtn')) {
              fullRows.forEach((entry) => {
                if (hasEntryDetailRows(entry)) collapseMap[entry.id] = false;
              });
              renderContent();
              return;
            }
            const entryPageBtn = event.target.closest('[data-expanded-entry-page]');
            if (entryPageBtn) {
              expandedPage += entryPageBtn.dataset.expandedEntryPage === 'next' ? 1 : -1;
              renderContent();
              return;
            }
            const traceBtn = event.target.closest('[data-open-production-trace]');
            if (traceBtn) {
              const productionId = normalizeValue(traceBtn.dataset.openProductionTrace);
              if (productionId) await window.laJamoneraProduccionAPI?.openTraceabilityById?.(productionId);
              return;
            }
            const imageBtn = event.target.closest('.js-open-expanded-image');
            if (!imageBtn) return;
            try {
              const urls = JSON.parse(decodeURIComponent(imageBtn.dataset.images || '[]'));
              if (Array.isArray(urls) && urls.length) {
                await openAttachmentViewer([{ invoiceImageUrls: urls }], 0, 'Imagen del ingreso');
              }
            } catch (error) {
            }
          });
        },
        customClass: {
          popup: 'ios-alert inventario-expand-alert',
          confirmButton: 'ios-btn-secondary'
        }
      });
    });

    nodes.editorForm.querySelector('#inventarioPrintFilteredBtn')?.addEventListener('click', async () => {
      await openPrintEntries(ingredient, getFilteredEntries(Array.isArray(record.entries) ? record.entries : []));
    });
    nodes.editorForm.querySelector('#inventarioPrintAllBtn')?.addEventListener('click', async () => {
      await openPrintEntries(ingredient, Array.isArray(record.entries) ? record.entries : []);
    });

    nodes.editorForm.querySelector('#inventarioExcelBtn')?.addEventListener('click', async () => {
      const rows = getFilteredEntries(Array.isArray(record.entries) ? record.entries : []);
      const payload = buildExportRowsForEntries(rows, true);
      await makeWorkbook({
        fileName: `inventario_${normalizeLower(ingredient.name || 'producto')}_${Date.now()}.xlsx`,
        sheetName: 'Historial',
        headers: ['Fecha', 'Fecha caducidad', 'Cantidad', 'N° factura', 'Lote', 'Proveedor', 'Imágenes'],
        rows: payload
      });
    });

    nodes.editorForm.querySelectorAll('[data-print-entry]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const entryId = btn.dataset.printEntry;
        const entry = (record.entries || []).find((item) => item.id === entryId);
        if (!entry) return;
        await openPrintEntries(ingredient, [entry]);
      });
    });

    nodes.editorForm.querySelectorAll('[data-entry-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tablePage += btn.dataset.entryPage === 'next' ? 1 : -1;
        renderEditor(ingredientId, state.editorDraft);
      });
    });

    nodes.editorForm.querySelectorAll('[data-edit-entry]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const icon = btn.querySelector('i');
        const previousIcon = icon?.className || '';
        btn.setAttribute('disabled', 'disabled');
        if (icon) icon.className = 'fa-solid fa-spinner fa-spin';
        await new Promise((resolve) => requestAnimationFrame(() => resolve()));
        loadEntryIntoStockForm(ingredientId, btn.dataset.editEntry);
        if (icon) icon.className = previousIcon;
        btn.removeAttribute('disabled');
      });
    });

    const closeEntryMoreMenus = () => {
      nodes.editorForm.querySelectorAll('[data-entry-more-menu]').forEach((menu) => {
        menu.classList.add('d-none');
        menu.style.left = '';
        menu.style.top = '';
      });
    };
    const positionEntryMoreMenu = (btn, menu) => {
      if (!btn || !menu) return;
      menu.classList.remove('d-none');
      const rect = btn.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const gap = 8;
      const left = Math.min(
        Math.max(12, rect.right - menuRect.width),
        window.innerWidth - menuRect.width - 12
      );
      const openBelow = rect.bottom + gap + menuRect.height < window.innerHeight - 12;
      const top = openBelow
        ? rect.bottom + gap
        : Math.max(12, rect.top - menuRect.height - gap);
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
    };
    nodes.editorForm.querySelectorAll('[data-entry-more]').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        const menu = nodes.editorForm.querySelector(`[data-entry-more-menu="${btn.dataset.entryMore}"]`);
        const willOpen = menu?.classList.contains('d-none');
        closeEntryMoreMenus();
        if (willOpen) positionEntryMoreMenu(btn, menu);
      });
    });
    nodes.editorForm.querySelectorAll('[data-clear-entry-movements]').forEach((btn) => {
      btn.addEventListener('click', async (event) => {
        event.stopPropagation();
        if (btn.disabled) return;
        closeEntryMoreMenus();
        const updated = await clearEntryMovements(ingredientId, btn.dataset.clearEntryMovements);
        if (!updated) return;
        await reloadEditorData(ingredientId);
        renderEditor(ingredientId, state.editorDraft);
      });
    });
    nodes.editorForm.querySelectorAll('[data-batch-planilla], [data-batch-rotulo]').forEach((btn) => {
      btn.addEventListener('click', async (event) => {
        event.preventDefault(); event.stopPropagation();
        const entryId = btn.dataset.batchPlanilla || btn.dataset.batchRotulo;
        const entry = (getRecord(ingredientId)?.entries || []).find((item) => item?.id === entryId);
        if (!entry || !window.laJamoneraBatchAdobo) return;
        const nombre = state.ingredientes[ingredientId]?.name || '';
        if (btn.dataset.batchPlanilla) await window.laJamoneraBatchAdobo.imprimirPlanilla(entry, nombre);
        else await window.laJamoneraBatchAdobo.imprimirRotulo(entry, nombre);
      });
    });
    nodes.editorForm.querySelectorAll('[data-despostar-entry]').forEach((btn) => {
      btn.addEventListener('click', async (event) => {
        event.stopPropagation();
        closeEntryMoreMenus();
        const ok = await abrirDesposte(ingredientId, btn.dataset.despostarEntry);
        if (!ok) return;
        await reloadEditorData(ingredientId);
        renderEditor(ingredientId, state.editorDraft);
      });
    });
    nodes.editorForm.querySelector('.inventario-table-wrap')?.addEventListener('click', closeEntryMoreMenus);

    nodes.editorForm.querySelectorAll('[data-delete-entry]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const deleted = await removeEntryWithSecurity(ingredientId, btn.dataset.deleteEntry);
        if (!deleted) return;
        state.tablePage = 1;
        await reloadEditorData(ingredientId);
        renderEditor(ingredientId, state.editorDraft);
      });
    });

    // Certificado sanitario / PT adjunto: se listan los ya guardados y los nuevos; se suben al guardar.
    const renderPtFilesFeedback = () => {
      const box = nodes.editorForm.querySelector('#inventoryPtFilesFeedback');
      if (!box) return;
      const existing = Array.isArray(state.editorDraft.ptExistingUrls) ? state.editorDraft.ptExistingUrls : [];
      const files = Array.isArray(state.editorDraft.ptFiles) ? state.editorDraft.ptFiles : [];
      if (!existing.length && !files.length) { box.textContent = 'Sin archivos seleccionados'; return; }
      const fila = (nombre, estado, attr, idx, url) => `<span class="inventario-file-upload-row"><span class="inventario-file-upload-name">${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${nombre}</a>` : nombre}</span><span class="inventario-file-upload-actions"><span class="inventario-file-upload-status is-done"><i class="fa-solid fa-circle-check"></i><span>${estado}</span></span><sl-button variant="text" size="small" type="button" class="lj-icon-btn inventario-file-upload-remove" ${attr}="${idx}" aria-label="Quitar adjunto" title="Quitar adjunto"><i class="fa-solid fa-xmark"></i></sl-button></span></span>`;
      box.innerHTML = `<div class="inventario-file-upload-list">${existing.map((url, idx) => fila(`PT adjunto ${idx + 1}`, 'Cargado', 'data-pt-url-remove', idx, url)).join('')}${files.map((file, idx) => fila(escapeHtml(file.name), 'Se sube al guardar', 'data-pt-file-remove', idx, '')).join('')}</div>`;
    };
    renderPtFilesFeedback();
    const agregarPtFiles = async (files) => {
      for (const file of [...(files || [])]) {
        const message = validateInvoiceFile(file);
        if (message) {
          await openIosSwal({ title: 'Adjunto no válido', html: `<p>${escapeHtml(file.name)}: ${escapeHtml(message)}</p>`, icon: 'warning', confirmButtonText: 'Entendido' });
          continue;
        }
        state.editorDraft.ptFiles = [...(Array.isArray(state.editorDraft.ptFiles) ? state.editorDraft.ptFiles : []), file];
      }
      state.editorDirty = true;
      renderPtFilesFeedback();
    };
    nodes.editorForm.querySelector('#inventoryPtFiles')?.addEventListener('change', async (event) => {
      const input = event.currentTarget;
      await agregarPtFiles(input.files);
      input.value = '';
    });
    const ptDropzone = nodes.editorForm.querySelector('#inventoryPtFilesDropzone');
    ptDropzone?.addEventListener('dragover', (event) => { event.preventDefault(); ptDropzone.classList.add('is-dragging'); });
    ptDropzone?.addEventListener('dragleave', () => ptDropzone.classList.remove('is-dragging'));
    ptDropzone?.addEventListener('drop', async (event) => {
      event.preventDefault();
      ptDropzone.classList.remove('is-dragging');
      if (infiniteStock) return;
      await agregarPtFiles(event.dataTransfer?.files || []);
    });
    nodes.editorForm.querySelector('#inventoryPtFilesFeedback')?.addEventListener('click', (event) => {
      const rmFile = event.target.closest('[data-pt-file-remove]');
      const rmUrl = event.target.closest('[data-pt-url-remove]');
      if (rmFile) state.editorDraft.ptFiles = (state.editorDraft.ptFiles || []).filter((_, idx) => idx !== Number(rmFile.dataset.ptFileRemove));
      if (rmUrl) state.editorDraft.ptExistingUrls = (state.editorDraft.ptExistingUrls || []).filter((_, idx) => idx !== Number(rmUrl.dataset.ptUrlRemove));
      if (rmFile || rmUrl) { state.editorDirty = true; renderPtFilesFeedback(); }
    });
    nodes.editorForm.querySelectorAll('[data-open-pt-files]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const entry = (record.entries || []).find((item) => item.id === btn.dataset.openPtFiles);
        const urls = Array.isArray(entry?.ptFileUrls) ? entry.ptFileUrls.filter(Boolean) : [];
        if (!urls.length) return;
        await openAttachmentViewer([{ invoiceImageUrls: urls }], 0, 'Cert. Sanitario / PT');
      });
    });

    nodes.editorForm.querySelectorAll('[data-open-invoice-image]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const entryId = btn.dataset.openInvoiceImage;
        const entry = (record.entries || []).find((item) => item.id === entryId);
        if (!entry || !entryImageUrls(entry).length) return;
        await openAttachmentViewer([entry], 0, 'Factura / Remito');
      });
    });

    if (window.flatpickr) {
      const locale = window.flatpickr.l10ns?.es || undefined;
      window.flatpickr(nodes.editorForm.querySelector('#inventoryEntryDate'), {
        locale,
        dateFormat: 'Y-m-d',
        altInput: true,
        altFormat: 'd/m/Y',
        allowInput: true,
        disableMobile: true
      });
      const entryInput = nodes.editorForm.querySelector('#inventoryEntryDate');
      const expiryInput = nodes.editorForm.querySelector('#inventoryExpiryDate');
      const entryPicker = entryInput?._flatpickr || null;
      const getEntryDateValue = () => normalizeValue(entryInput?.value || state.editorDraft.entryDate || '');
      const syncExpiryMinDate = () => {
        const minDate = getEntryDateValue() || null;
        expiryInput?._flatpickr?.set('minDate', minDate);
        nodes.editorForm.querySelectorAll('[data-bulk-expiry-date]').forEach((bulkInput) => {
          bulkInput?._flatpickr?.set('minDate', minDate);
        });
      };

      window.flatpickr(expiryInput, {
        locale,
        dateFormat: 'Y-m-d',
        altInput: true,
        altFormat: 'd/m/Y',
        allowInput: true,
        disableMobile: true
      });
      nodes.editorForm.querySelectorAll('[data-bulk-entry-date]').forEach((input) => {
        window.flatpickr(input, {
          locale,
          dateFormat: 'Y-m-d',
          altInput: true,
          altFormat: 'd/m/Y',
          allowInput: true,
          disableMobile: true
        });
      });
      nodes.editorForm.querySelectorAll('[data-bulk-expiry-date]').forEach((input) => {
        window.flatpickr(input, {
          locale,
          dateFormat: 'Y-m-d',
          altInput: true,
          altFormat: 'd/m/Y',
          allowInput: true,
          disableMobile: true,
          minDate: getEntryDateValue() || null
        });
      });

      if (entryPicker) {
        entryPicker.set('onChange', [
          () => {
            syncExpiryMinDate();
            syncDraft();
          }
        ]);
      }
      entryInput?.addEventListener('change', syncExpiryMinDate);
      entryInput?.addEventListener('input', syncExpiryMinDate);
      const bindPickerTouchOpen = (input) => {
        const picker = input?._flatpickr;
        if (!picker) return;
        const openPicker = () => {
          try { picker.open(); } catch (_e) {}
        };
        input.addEventListener('focus', openPicker);
        input.addEventListener('click', openPicker);
        if (picker.altInput) {
          picker.altInput.addEventListener('focus', openPicker);
          picker.altInput.addEventListener('click', openPicker);
          picker.altInput.setAttribute('inputmode', 'none');
        }
      };
      bindPickerTouchOpen(entryInput);
      bindPickerTouchOpen(expiryInput);
      nodes.editorForm.querySelectorAll('[data-bulk-entry-date], [data-bulk-expiry-date]').forEach((input) => bindPickerTouchOpen(input));
      syncExpiryMinDate();
    }

    wireTokenDrag();
    renderPattern();
    renderLotExplain();
    renderInvoiceFeedback();
    initThumbLoading(nodes.editorForm);

    const focusBulkIdx = Number(state.editorDraft.focusBulkSearchIndex);
    if (Number.isInteger(focusBulkIdx) && focusBulkIdx >= 0) {
      const focusInput = nodes.editorForm.querySelector(`[data-bulk-search="${focusBulkIdx}"]`);
      if (focusInput) {
        focusInput.focus();
      }
      state.editorDraft.focusBulkSearchIndex = null;
    }
  };

  const convertToKg = (qty, unit) => {
    const meta = getUnitMeta(unit);
    const amount = Number(qty || 0);
    if (!Number.isFinite(amount)) return 0;
    if (meta.category === 'peso') return toBase(amount, unit) / 1000;
    return 0;
  };

  // Si el lote cambió en la base mientras tanto (venta del local, producción), se reintenta una vez con los datos
  // nuevos que ya cargó persistInventario. Cualquier error vuelve como { ok: false } en vez de cortar el lote masivo.
  const resolveExpiredEntryStock = async (params) => {
    try {
      return await resolveExpiredEntryStockOnce(params);
    } catch (error) {
      if (error?.code === 'inventario_conflicto') {
        try {
          return await resolveExpiredEntryStockOnce(params);
        } catch (retryError) {
          return { ok: false, message: normalizeValue(retryError?.message) || 'No se pudo resolver el lote vencido.' };
        }
      }
      return { ok: false, message: normalizeValue(error?.message) || 'No se pudo resolver el lote vencido.' };
    }
  };

  const resolveExpiredEntryStockOnce = async ({ ingredientId, entryId, resolutionType, qtyKg }) => {
    await ensureInventoryRecordDetail(ingredientId);
    const record = getRecord(ingredientId);
    const entries = Array.isArray(record.entries) ? [...record.entries] : [];
    const index = entries.findIndex((item) => normalizeValue(item.id) === normalizeValue(entryId));
    if (index < 0) return { ok: false, message: 'Lote no encontrado.' };
    const entry = { ...entries[index] };
    const expiryMeta = getEntryExpiryMeta(entry);
    if (!expiryMeta.isExpired) return { ok: false, message: 'El lote no está expirado o no tiene stock disponible.' };
    const availableKg = getAvailableKg(entry);
    const availableQty = getAvailableQty(entry);
    const hasKg = Number.isFinite(availableKg) && availableKg > 0.0001;
    const hasQty = Number.isFinite(availableQty) && availableQty > 0.0001;
    // Lotes cargados en unidades no convierten a kilos (convertToKg devuelve 0):
    // en ese caso se resuelve el stock completo por cantidad.
    if (!hasKg && !hasQty) return { ok: false, message: 'No hay stock disponible para resolver.' };
    const requestedQtyKg = Number(qtyKg);
    const safeQtyKg = hasKg
      ? (Number.isFinite(requestedQtyKg) && requestedQtyKg > 0.0001 ? Math.min(requestedQtyKg, availableKg) : availableKg)
      : 0;
    const ratio = hasKg ? safeQtyKg / availableKg : 1;
    const qtyToDiscount = Number((availableQty * ratio).toFixed(4));
    const availableBase = Number(entry.availableBase);
    const qtyBase = Number(entry.qtyBase);
    entry.availableKg = Number((availableKg - safeQtyKg).toFixed(4));
    entry.availableQty = Number(Math.max(0, availableQty - qtyToDiscount).toFixed(4));
    if (Number.isFinite(availableBase) && Number.isFinite(qtyBase) && qtyBase > 0) {
      const baseDiscount = Number((availableBase * ratio).toFixed(6));
      entry.availableBase = Number(Math.max(0, availableBase - baseDiscount).toFixed(6));
    }
    entry.expiryResolutions = Array.isArray(entry.expiryResolutions) ? entry.expiryResolutions : [];
    entry.expiryResolutions.unshift({
      id: makeId('expiry_resolution'),
      createdAt: Date.now(),
      type: normalizeValue(resolutionType),
      qtyKg: Number(safeQtyKg.toFixed(4))
    });
    entry.movementHistory = Array.isArray(entry.movementHistory) ? entry.movementHistory : [];
    entry.movementHistory.unshift({
      type: 'resolucion_vencido',
      createdAt: Date.now(),
      qty: qtyToDiscount,
      qtyUnit: normalizeValue(entry?.unit || record.stockUnit || 'kilos'),
      qtyKg: Number(safeQtyKg.toFixed(4)),
      reference: normalizeValue(resolutionType),
      observation: normalizeValue(resolutionType) === 'decommissioned' ? 'Lote vencido decomisado' : 'Lote vencido vendido en mostrador'
    });
    if (entry.availableKg <= 0.0001 && entry.availableQty <= 0.0001) {
      entry.expiryResolutionStatus = normalizeValue(resolutionType);
      entry.status = normalizeValue(resolutionType);
      entry.lotStatus = normalizeValue(resolutionType) === 'decommissioned' ? 'decomisado' : 'sin_trazabilidad';
    }
    entries[index] = entry;
    record.entries = entries;
    record.stockKg = Number(entries.reduce((acc, row) => acc + getAvailableKg(row), 0).toFixed(4));
    recomputeRecordStock(record, entry.unit || 'kilos');
    state.inventario.items[ingredientId] = record;
    rebuildInventarioIndexes();
    await persistInventario({ itemIds: [ingredientId] });
    return { ok: true, resolvedKg: safeQtyKg, remainingKg: entry.availableKg };
  };

  const backToList = async () => {
    if (state.editorDirty) {
      const answer = await openIosSwal({
        title: '¿Abandonar cambios?',
        html: '<p>Hay cambios sin guardar en este ingreso.</p>',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Abandonar',
        cancelButtonText: 'Seguir editando'
      });
      if (!answer.isConfirmed) return;
    }
    state.editorDirty = false;
    state.editorDraft = null;
    setStateView('list');
    renderFamilies();
    renderList();
  };

  // Config de lote a guardar a partir del borrador del editor.
  const lotConfigFromDraft = (draftValue) => {
    const draft = safeObject(draftValue);
    const tokens = Array.isArray(draft.tokens) ? [...draft.tokens] : [];
    const modo = lotModeOf({ modo: draft.lotModo });
    const listo = modo !== 'tokens' || tokens.length > 0;
    return {
      configured: listo,
      collapsed: listo,
      version: LOT_CONFIG_VERSION,
      modo,
      especie: LOT_ESPECIES[normalizeUpper(draft.lotEspecie)] ? normalizeUpper(draft.lotEspecie) : '',
      criterio: lotCriterioOf({ criterio: draft.lotCriterio }),
      destinoDefault: lotDestino(draft.lotDestinoDefault),
      tokens,
      customAcronym: normalizeValue(draft.customAcronym),
      includeSeparator: Boolean(draft.includeSeparator),
      separator: normalizeValue(draft.separator) || '-'
    };
  };

  // Sin N° de PT ni de solicitud el lote queda provisorio.
  const ptPendienteDe = (ptNumero, ptSolicitud) => !parsePtNumber(ptNumero) && !parsePtNumber(ptSolicitud);
  // «Sólo venta en local»: carne con PT pendiente (o marcada a mano) que no entra a producción;
  // la IA la descuenta como venta en mostrador aunque el ingrediente tenga el autoegreso apagado.
  const ventaLocalDe = ({ esPt, ptNumero, ptSolicitud, ventaLocal }) => Boolean(esPt && (ptPendienteDe(ptNumero, ptSolicitud) || ventaLocal === true));

  // Datos del lote que se guardan en el ingreso (para poder recalcularlo después).
  const lotEntryFields = ({ lotConfig, ptNumero = '', ptSolicitud = '', destino = '', ventaLocal = null, origen = {} }) => {
    const modo = lotModeOf(lotConfig);
    const esPt = modo === 'pt';
    const usaDestino = esPt || modo === 'factura';
    const datos = safeObject(origen);
    return {
      lotModo: modo,
      // Criterio y datos del PT con los que se armó el lote (para recalcularlo y explicarlo en el historial).
      lotCriterio: esPt ? lotCriterioOf(lotConfig) : '',
      loteElaborador: esPt ? normalizeUpper(datos.loteElaborador) : '',
      tropa: esPt ? normalizeUpper(datos.tropa) : '',
      faenaFecha: esPt ? (normalizeIsoDate(datos.faenaFecha) || '') : '',
      lotNota: normalizeValue(datos.lotNota),
      ptNumero: esPt ? normalizeUpper(ptNumero) : '',
      ptSolicitud: esPt ? normalizeUpper(ptSolicitud) : '',
      ptPendiente: esPt && ptPendienteDe(ptNumero, ptSolicitud),
      ventaLocal: ventaLocalDe({ esPt, ptNumero, ptSolicitud, ventaLocal }),
      destino: usaDestino ? lotDestino(destino || safeObject(lotConfig).destinoDefault) : ''
    };
  };

  const saveLotConfigOnly = async (ingredientId) => {
    // Mismo patrón que saveSuggestedExpiryDays: spinner dentro del botón,
    // sin alert de éxito. Sólo muestra alert si hay error.
    const record = getRecord(ingredientId);
    const draft = safeObject(state.editorDraft);
    const btn = nodes.editorForm?.querySelector('#saveLotConfigBtn');
    const spinner = nodes.editorForm?.querySelector('#saveLotConfigSpinner');
    const iconEl = btn?.querySelector('.fa-floppy-disk');
    if (btn) btn.disabled = true;
    spinner?.classList.remove('d-none');
    iconEl?.classList.add('d-none');
    try {
      record.lotConfig = lotConfigFromDraft(draft);
      state.inventario.items[ingredientId] = record;
      rebuildInventarioIndexes();
      await persistInventario({ itemIds: [ingredientId] });
      state.editorDirty = false;
      // Re-render para reflejar el estado guardado, sin alert de éxito.
      renderEditor(ingredientId, state.editorDraft);
    } catch (error) {
      await openIosSwal({ title: 'No se pudo actualizar lote', html: `<p>${escapeHtml(error?.code === 'inventario_conflicto' ? error.message : 'Ocurrió un error guardando la configuración de lote.')}</p>`, icon: 'error', confirmButtonText: 'Entendido' });
    } finally {
      if (btn) btn.disabled = false;
      spinner?.classList.add('d-none');
      iconEl?.classList.remove('d-none');
    }
  };

  const saveEntry = async (event) => {
    event.preventDefault();
    // Un guardado a la vez: Enter en un campo volvía a enviar el formulario mientras el anterior seguía subiendo
    // adjuntos o escribiendo, y el ingreso quedaba duplicado.
    if (state.savingEntry) return;
    state.savingEntry = true;
    try {
      await runSaveEntry(event);
    } finally {
      state.savingEntry = false;
    }
  };

  const runSaveEntry = async (event) => {
    const ingredientId = state.selectedIngredientId;
    if (!ingredientId) return;

    await ensureInventoryRecordDetail(ingredientId);
    const record = getRecord(ingredientId);
    const suggestedInput = nodes.editorForm.querySelector('#inventarioSuggestedExpiryDays');
    if (suggestedInput) {
      const sVal = parseInt(suggestedInput.value || '', 10);
      record.suggestedExpiryDays = Number.isNaN(sVal) || sVal < 0 ? null : sVal;
    }

    const qty = parseNumber(nodes.editorForm.querySelector('#inventoryQty')?.value);
    const ingredient = state.ingredientes[ingredientId] || {};
    const unit = normalizeValue(ljSelectValue(nodes.editorForm.querySelector('#inventoryUnit')) || ingredient.measure || 'kilos');
    const packageQtyRaw = normalizeValue(nodes.editorForm.querySelector('#inventoryPackageQty')?.value);
    const packageQty = packageQtyRaw ? Number.parseInt(packageQtyRaw, 10) : null;
    const entryDate = normalizeValue(nodes.editorForm.querySelector('#inventoryEntryDate')?.value);
    const noPerecedero = Boolean(nodes.editorForm.querySelector('#inventoryNoPerecedero')?.checked);
    const isFrozenMain = Boolean(nodes.editorForm.querySelector('#inventoryIsFrozen')?.checked);
    // Si es congelado y no es no-perecedero, forzamos vto = entryDate + 60 días.
    const expiryDate = (isFrozenMain && !noPerecedero && entryDate)
      ? (addDaysToIso(entryDate, FROZEN_EXPIRY_DAYS) || normalizeValue(nodes.editorForm.querySelector('#inventoryExpiryDate')?.value))
      : normalizeValue(nodes.editorForm.querySelector('#inventoryExpiryDate')?.value);
    const usoInternoEmpresa = Boolean(nodes.editorForm.querySelector('#inventoryUsoInternoEmpresa')?.checked);
    const invoiceNumber = normalizeValue(nodes.editorForm.querySelector('#inventoryInvoiceNumber')?.value);
    const remitoNumber = normalizeValue(nodes.editorForm.querySelector('#inventoryRemitoNumber')?.value);
    const customLot = normalizeValue(nodes.editorForm.querySelector('#inventoryCustomLot')?.value);
    const draftLotConfigValue = lotConfigFromDraft(state.editorDraft);
    const lotModoValue = draftLotConfigValue.modo;
    const ptNumero = lotModoValue === 'pt' ? normalizeUpper(nodes.editorForm.querySelector('#inventoryPtNumero')?.value) : '';
    const ptSolicitud = lotModoValue === 'pt' ? normalizeUpper(nodes.editorForm.querySelector('#inventoryPtSolicitud')?.value) : '';
    const destino = lotDestino(state.editorDraft.destino || draftLotConfigValue.destinoDefault);
    const valorDe = (selector) => normalizeValue(nodes.editorForm.querySelector(selector)?.value);
    const origen = {
      loteElaborador: lotModoValue === 'pt' ? normalizeUpper(valorDe('#inventoryLoteElaborador')) : '',
      tropa: lotModoValue === 'pt' ? normalizeUpper(valorDe('#inventoryTropa')) : '',
      faenaFecha: lotModoValue === 'pt' ? (normalizeIsoDate(valorDe('#inventoryFaenaFecha')) || '') : '',
      lotNota: valorDe('#inventoryLotNota')
    };
    const providerId = normalizeValue(nodes.editorForm.querySelector('#inventoryProvider')?.value);
    const providerData = findProviderById(providerId);
    const provider = providerLabel(providerId);
    const editingEntryId = normalizeValue(state.editorDraft?.editingEntryId);
    const isEditingEntry = Boolean(editingEntryId);
    const bulkEntries = isEditingEntry ? [] : (Array.isArray(state.editorDraft.bulkEntries) ? state.editorDraft.bulkEntries : []);

    if (isInfiniteStockRecord(record)) {
      await openIosSwal({ title: 'Stock infinito', html: `<p>${escapeHtml(INFINITE_STOCK_NOTICE)}</p>`, icon: 'info', confirmButtonText: 'Entendido' });
      return;
    }

    if (lotModoValue === 'pt' && !draftLotConfigValue.especie) {
      await openIosSwal({
        title: 'Falta elegir el animal',
        html: '<p>En «Configuración de lote» elegí P (cerdo) o V (vacuno): es la primera letra del lote.</p>',
        icon: 'warning',
        confirmButtonText: 'Entendido'
      });
      return;
    }

    const extraSinEspecie = bulkEntries
      .map((extra) => ({ extra, cfg: safeObject(getRecord(normalizeValue(extra.ingredientId)).lotConfig) }))
      .filter(({ extra, cfg }) => normalizeValue(extra.ingredientId) && lotModeOf(cfg) === 'pt' && !LOT_ESPECIES[normalizeUpper(cfg.especie)])
      .map(({ extra }) => capitalize(state.ingredientes[extra.ingredientId]?.name || extra.ingredientId));
    if (extraSinEspecie.length) {
      await openIosSwal({
        title: 'Falta elegir el animal',
        html: `<p>Estos productos de la factura usan lote con PT pero no tienen elegido P (cerdo) o V (vacuno): <strong>${escapeHtml(extraSinEspecie.join(', '))}</strong>. Configuralo desde su propio inventario.</p>`,
        icon: 'warning',
        confirmButtonText: 'Entendido'
      });
      return;
    }

    if (!isEditingEntry && !record.hasEntries && lotModoValue === 'tokens' && !state.editorDraft.tokens.length) {
      await openIosSwal({
        title: 'Configuración requerida',
        html: '<p>Antes del primer ingreso debés configurar el LOTE.</p>',
        icon: 'warning',
        confirmButtonText: 'Entendido'
      });
      return;
    }

    const weeklySheet = { ...getDefaultWeeklySheetConfig(), ...safeObject(record.weeklySheetConfig) };
    if (!isEditingEntry && !record.hasEntries && !weeklySheet.configured) {
      const configured = await openWeeklySheetConfig(ingredientId, { force: true });
      if (!configured) return;
      // `record` es una copia tomada antes de abrir ese diálogo: sin esto, al guardar el ingreso se volvía a
      // escribir la Planilla semanal con los valores por defecto (configured: false) y se perdía lo recién elegido.
      record.weeklySheetConfig = getRecord(ingredientId).weeklySheetConfig;
    }

    if (!Number.isFinite(qty) || qty <= 0) {
      await openIosSwal({ title: 'Cantidad inválida', html: '<p>Ingresá una cantidad mayor a 0.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }

    if (Number.isFinite(packageQty) && packageQty <= 0) {
      await openIosSwal({ title: 'Cantidad por paquete inválida', html: '<p>Ingresá un valor entero mayor a 0.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }

    if (record.stockUnit && measureKey(record.stockUnit) !== measureKey(unit)) {
      await openIosSwal({ title: 'Unidad incompatible', html: '<p>Estás intentando ingresar una unidad distinta a la configurada para este ingrediente.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }
    if (record.packageQty && Number.isFinite(packageQty) && Number(record.packageQty) !== Number(packageQty)) {
      await openIosSwal({ title: 'Cantidad por paquete bloqueada', html: `<p>Este ingrediente ya tiene definida una cantidad por paquete de <strong>${record.packageQty}</strong>.</p>`, icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }

    if (!entryDate || (!noPerecedero && !expiryDate)) {
      await openIosSwal({ title: 'Fechas incompletas', html: `<p>Completá fecha de ingreso ${noPerecedero ? '' : 'y caducidad'}.</p>`, icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }

    if (!invoiceNumber) {
      await openIosSwal({ title: 'Dato faltante', html: '<p>Completá el número de factura.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }

    if (!providerId || !providerData?.id) {
      await openIosSwal({ title: 'Proveedor requerido', html: '<p>Seleccioná un proveedor de la lista antes de guardar el ingreso.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }

    const duplicateEntryId = state.inventario.indexes?.invoiceByIngredient?.[ingredientId]?.[normalizeLower(invoiceNumber)];
    if (duplicateEntryId && duplicateEntryId !== editingEntryId) {
      await openIosSwal({
        title: 'Ingreso duplicado',
        html: '<p>Ya existe un ingreso para este producto con ese número de factura/remito.</p>',
        icon: 'warning',
        confirmButtonText: 'Entendido'
      });
      return;
    }

    const bulkIngredientIds = [...new Set(bulkEntries.map((extra) => normalizeValue(extra.ingredientId)).filter(Boolean))];
    await Promise.all(bulkIngredientIds.map((id) => ensureInventoryRecordDetail(id)));
    const unresolvedInventory = [ingredientId, ...bulkIngredientIds].filter((id) => getRecord(id).__indexLite);
    if (unresolvedInventory.length) {
      await openIosSwal({ title: 'No se pudo guardar', html: '<p>No pudimos cargar el detalle exacto de inventario. Reintentá en unos segundos.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return;
    }

    for (const extra of bulkEntries) {
      const extraIngredientId = normalizeValue(extra.ingredientId);
      if (!extraIngredientId) {
        await openIosSwal({ title: 'Producto faltante', html: '<p>Completá el producto en "Productos en factura" o eliminá la fila vacía.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
        return;
      }
      const extraRecord = getRecord(extraIngredientId);
      if (isInfiniteStockRecord(extraRecord)) {
        const extraIngredient = state.ingredientes[extraIngredientId] || {};
        await openIosSwal({ title: 'Stock infinito', html: `<p>${escapeHtml(capitalize(extraIngredient.name || 'Producto'))} tiene stock infinito y no admite ingreso manual.</p>`, icon: 'info', confirmButtonText: 'Entendido' });
        return;
      }
      const extraQty = parseNumber(extra.qty);
      if (!Number.isFinite(extraQty) || extraQty <= 0) {
        await openIosSwal({ title: 'Cantidad inválida', html: '<p>Revisá la cantidad en productos adicionales.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
        return;
      }
      const extraNoPerecedero = Boolean(extra.noPerecedero);
      const extraExpiry = normalizeValue(extra.expiryDate || expiryDate);
      if (!extraNoPerecedero && !extraExpiry) {
        await openIosSwal({ title: 'Fechas incompletas', html: '<p>Revisá fecha de caducidad en productos adicionales.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
        return;
      }
      if (state.inventario.indexes?.invoiceByIngredient?.[extraIngredientId]?.[normalizeLower(invoiceNumber)]) {
        await openIosSwal({ title: 'Ingreso duplicado', html: '<p>Ya existe un ingreso con esa factura para uno de los productos adicionales.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
        return;
      }
    }

    const saveBtn = nodes.editorForm.querySelector('#saveInventoryBtn');
    const spinner = nodes.editorForm.querySelector('#saveInventorySpinner');
    const icon = nodes.editorForm.querySelector('#saveInventoryIcon');
    saveBtn.setAttribute('disabled', 'disabled');
    spinner?.classList.remove('d-none');
    icon?.classList.add('d-none');
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));

    try {
      const invoiceImageUrls = await waitInvoiceDraftUploads();
      // Certificado sanitario / PT adjunto (sólo carne con PT): los nuevos se suben acá, los guardados se conservan.
      const ptFileUrls = lotModoValue === 'pt' ? [...(Array.isArray(state.editorDraft.ptExistingUrls) ? state.editorDraft.ptExistingUrls : [])] : [];
      if (lotModoValue === 'pt') {
        for (const file of [...(Array.isArray(state.editorDraft.ptFiles) ? state.editorDraft.ptFiles : [])]) {
          const url = await uploadImageToStorage(file, 'inventario/pt');
          if (url) ptFileUrls.push(url);
          // Ya subido: pasa a «guardados» del borrador, así reintentar tras un error no lo vuelve a subir.
          state.editorDraft.ptExistingUrls = [...ptFileUrls];
          state.editorDraft.ptFiles = (state.editorDraft.ptFiles || []).filter((item) => item !== file);
        }
      }

      if (isEditingEntry) {
        const entries = Array.isArray(record.entries) ? [...record.entries] : [];
        const idx = entries.findIndex((item) => item.id === editingEntryId);
        if (idx < 0) throw new Error('No se encontró el ingreso a editar.');

        const entry = { ...entries[idx] };
        const entryUnit = entry.unit || unit;
        const qtyValue = Number(qty.toFixed(2));
        const qtyBase = Number(toBase(qtyValue, entryUnit).toFixed(6));
        const qtyKg = Number(convertToKg(qtyValue, entryUnit).toFixed(4));
        const previousQty = Number(entry.qty || 0);
        const previousAvailable = Number(getAvailableQty(entry) || 0);
        const consumedQty = Math.max(0, previousQty - previousAvailable);
        const nextAvailableQty = usoInternoEmpresa ? 0 : Number(Math.max(0, qtyValue - consumedQty).toFixed(2));
        const nextAvailableBase = Number(toBase(nextAvailableQty, entryUnit).toFixed(6));
        const nextAvailableKg = Number(convertToKg(nextAvailableQty, entryUnit).toFixed(4));
        const nextPackageQty = Number.isFinite(packageQty) ? packageQty : (record.packageQty || entry.packageQty || null);

        entry.qty = qtyValue;
        entry.unit = entryUnit;
        entry.qtyKg = qtyKg;
        entry.qtyBase = qtyBase;
        entry.availableQty = nextAvailableQty;
        entry.availableBase = nextAvailableBase;
        entry.availableKg = nextAvailableKg;
        entry.packageQty = nextPackageQty;
        entry.invoiceNumber = invoiceNumber;
        entry.remitoNumber = remitoNumber;
        entry.entryDate = entryDate;
        entry.expiryDate = noPerecedero ? '' : expiryDate;
        entry.noPerecedero = Boolean(noPerecedero);
        entry.usoInternoEmpresa = Boolean(usoInternoEmpresa);
        // Propagar flag de congelado y registrar fecha de congelación.
        entry.isFrozen = Boolean(isFrozenMain);
        if (isFrozenMain) {
          entry.frozenAt = entry.frozenAt || entryDate || getArgentinaIsoDate();
        } else {
          entry.frozenAt = '';
        }
        entry.provider = provider;
        entry.invoiceImageUrls = invoiceImageUrls;
        entry.invoiceImageUrl = invoiceImageUrls[0] || '';
        entry.ptFileUrls = ptFileUrls;
        // Lote propio editado: si se carga uno, reemplaza el lote del ingreso.
        if (customLot) {
          entry.lotNumber = normalizeUpper(customLot);
          entry.customLot = normalizeUpper(customLot);
        } else if (!normalizeValue(entry.customLot)) {
          // Sin lote propio: regenerar el lote automático porque el vencimiento
          // pudo cambiar en esta edición (p.ej. congelado fuerza +60 días) y la
          // fecha dentro del lote debe reflejarlo.
          // También al completar el PT de un ingreso de carne cargado sin él.
          entry.lotNumber = buildLotNumber({
            lotConfig: draftLotConfigValue,
            invoiceNumber,
            entryDate,
            expiryDate: noPerecedero ? '' : expiryDate,
            productName: state.ingredientes[ingredientId]?.name || '',
            ptNumero,
            ptSolicitud,
            destino,
            origen
          });
        }
        Object.assign(entry, lotEntryFields({ lotConfig: draftLotConfigValue, ptNumero, ptSolicitud, destino, ventaLocal: state.editorDraft.ventaLocal, origen }));
        entry.lastEditedAt = Date.now();

        if (usoInternoEmpresa) {
          const currentUsage = Array.isArray(entry.productionUsage) ? entry.productionUsage : [];
          const existingInternal = currentUsage.find((usage) => usage?.internalUse);
          const nonInternalUsage = currentUsage.filter((usage) => !usage?.internalUse);
          entry.productionUsage = [
            ...nonInternalUsage,
            {
              id: existingInternal?.id || makeId('usage_internal'),
              createdAt: existingInternal?.createdAt || Date.now(),
              producedAt: existingInternal?.producedAt || Date.now(),
              productionDate: entryDate,
              expiryDateAtProduction: 'Uso interno en empresa',
              kilosUsed: qtyKg,
              usedQty: qtyValue,
              usedUnit: entryUnit,
              lotNumber: entry.lotNumber || '',
              ingredientLot: entry.lotNumber || '',
              productionId: '-',
              internalUse: true,
              note: 'Auto egreso · Envases primarios & más'
            }
          ];
          entry.lotStatus = 'sin_trazabilidad';
        } else if (entry.lotStatus === 'sin_trazabilidad' && nextAvailableQty > 0) {
          entry.lotStatus = 'disponible';
        }

        entries[idx] = entry;
        record.entries = entries;
        record.stockUnit = record.stockUnit || entryUnit;
        record.packageQty = record.packageQty || nextPackageQty;
        record.hasEntries = entries.length > 0;
        recomputeRecordStock(record, record.stockUnit || entryUnit);
        state.inventario.items[ingredientId] = record;
        rebuildInventarioIndexes();
        await persistInventario({ itemIds: [ingredientId] });
        state.editorDirty = false;
        renderEditor(ingredientId, {
          ...state.editorDraft,
          editingEntryId: '',
          qty: '',
          invoiceNumber: '',
          remitoNumber: '',
          customLot: '',
          ptNumero: '',
          ptSolicitud: '',
          loteElaborador: '',
          tropa: '',
          faenaFecha: '',
          lotNota: '',
          ptFiles: [],
          ptExistingUrls: [],
          destino: state.editorDraft.lotDestinoDefault,
          provider: '',
          invoiceImageCountLabel: 'Sin archivos seleccionados',
          invoiceImageFiles: [],
          invoiceUploadItems: [],
          noPerecedero: false,
          usoInternoEmpresa: false,
          expiryDate: addDaysToIso(getArgentinaIsoDate(), suggestedDaysFor(record)),
          entryDate: getArgentinaIsoDate(),
          bulkEntries: []
        });
        return;
      }

      const despostablesNuevos = [];
      const buildEntry = ({ targetIngredientId, targetRecord, qtyValue, unitValue, packageQtyValue, entryDateValue, expiryDateValue, noPerecederoValue, usoInternoValue, isFrozenValue, customLotValue = '', lotConfigValue, destinoValue }) => {
        // Si es congelado y NO es no-perecedero, forzamos el vto a 60 días.
        if (isFrozenValue && !noPerecederoValue && entryDateValue) {
          const forced = addDaysToIso(entryDateValue, FROZEN_EXPIRY_DAYS);
          if (forced) expiryDateValue = forced;
        }
        const qtyBase = Number(toBase(qtyValue, unitValue).toFixed(6));
        const qtyKg = Number(convertToKg(qtyValue, unitValue).toFixed(4));
        // Lote propio del ingreso (ej: lote de fábrica de un condimento):
        // reemplaza al lote generado por la configuración.
        const customLot = normalizeUpper(customLotValue);
        const targetLotFields = lotEntryFields({ lotConfig: lotConfigValue, ptNumero, ptSolicitud, destino: destinoValue, ventaLocal: state.editorDraft.ventaLocal, origen });
        const lotNumber = customLot || buildLotNumber({
          lotConfig: lotConfigValue,
          invoiceNumber,
          entryDate: entryDateValue,
          expiryDate: noPerecederoValue ? '' : expiryDateValue,
          productName: state.ingredientes[targetIngredientId]?.name || '',
          ptNumero: targetLotFields.ptNumero,
          ptSolicitud: targetLotFields.ptSolicitud,
          destino: targetLotFields.destino,
          origen
        });

        const entry = {
          id: makeId('entry'),
          qty: Number(qtyValue.toFixed(2)),
          unit: unitValue,
          qtyKg,
          qtyBase,
          availableQty: Number(qtyValue.toFixed(2)),
          availableBase: qtyBase,
          availableKg: qtyKg,
          packageQty: Number.isFinite(packageQtyValue) ? packageQtyValue : (targetRecord.packageQty || null),
          productionUsage: [],
          noPerecedero: noPerecederoValue,
          usoInternoEmpresa: usoInternoValue,
          isFrozen: Boolean(isFrozenValue),
          frozenAt: isFrozenValue ? entryDateValue : '',
          entryDate: entryDateValue,
          expiryDate: noPerecederoValue ? '' : expiryDateValue,
          invoiceNumber,
          remitoNumber,
          lotNumber,
          customLot,
          ...targetLotFields,
          provider,
          lotStatus: 'disponible',
          invoiceImageUrl: invoiceImageUrls[0] || '',
          invoiceImageUrls,
          // El PT es el mismo para todos los productos de la factura que llevan lote por PT.
          ptFileUrls: targetLotFields.lotModo === 'pt' ? [...ptFileUrls] : [],
          createdAt: Date.now()
        };

        if (usoInternoValue) {
          entry.productionUsage = [{
            id: makeId('usage_internal'),
            createdAt: Date.now(),
            producedAt: Date.now(),
            productionDate: entryDateValue,
            expiryDateAtProduction: 'Uso interno en empresa',
            kilosUsed: qtyKg,
            usedQty: Number(qtyValue.toFixed(2)),
            usedUnit: unitValue,
            lotNumber,
            ingredientLot: lotNumber,
            productionId: '-',
            internalUse: true,
            note: 'Auto egreso · Envases primarios & más'
          }];
          entry.availableQty = 0;
          entry.availableBase = 0;
          entry.availableKg = 0;
          entry.lotStatus = 'sin_trazabilidad';
        }

        targetRecord.entries = Array.isArray(targetRecord.entries) ? targetRecord.entries : [];
        targetRecord.entries.unshift(entry);
        targetRecord.stockUnit = targetRecord.stockUnit || unitValue;
        targetRecord.packageQty = targetRecord.packageQty || (Number.isFinite(packageQtyValue) ? packageQtyValue : null);
        targetRecord.hasEntries = true;
        recomputeRecordStock(targetRecord, targetRecord.stockUnit || unitValue);
        state.inventario.items[targetIngredientId] = targetRecord;
        if (despostePara(targetIngredientId) && !usoInternoValue && tienePtParaDesposte(entry)) despostablesNuevos.push({ ingredientId: targetIngredientId, entryId: entry.id });
        return entry;
      };

      buildEntry({
        targetIngredientId: ingredientId,
        targetRecord: record,
        qtyValue: qty,
        unitValue: unit,
        packageQtyValue: packageQty,
        entryDateValue: entryDate,
        expiryDateValue: expiryDate,
        noPerecederoValue: noPerecedero,
        usoInternoValue: usoInternoEmpresa,
        isFrozenValue: isFrozenMain,
        customLotValue: customLot,
        lotConfigValue: draftLotConfigValue,
        destinoValue: destino
      });

      for (const extra of bulkEntries) {
        const extraIngredientId = normalizeValue(extra.ingredientId);
        if (!extraIngredientId) continue;
        const extraIngredient = state.ingredientes[extraIngredientId];
        if (!extraIngredient) continue;
        const extraRecord = getRecord(extraIngredientId);
        const extraQty = parseNumber(extra.qty);
        const extraUnit = normalizeValue(extra.unit || extraRecord.stockUnit || extraIngredient.measure || 'kilos');
        const extraPackageRaw = normalizeValue(extra.packageQty);
        const extraPackage = extraPackageRaw ? Number.parseInt(extraPackageRaw, 10) : null;
        const extraEntryDate = normalizeValue(extra.entryDate || entryDate);
        const extraNoPerecedero = Boolean(extra.noPerecedero);
        const extraExpiryDate = normalizeValue(extra.expiryDate || expiryDate);
        buildEntry({
          targetIngredientId: extraIngredientId,
          targetRecord: extraRecord,
          qtyValue: extraQty,
          unitValue: extraUnit,
          packageQtyValue: extraPackage,
          entryDateValue: extraEntryDate,
          expiryDateValue: extraExpiryDate,
          noPerecederoValue: extraNoPerecedero,
          usoInternoValue: Boolean(extra.usoInternoEmpresa),
          isFrozenValue: Boolean(extra.isFrozen),
          // Cada producto de la factura arma el lote con su propia configuración
          // (misma factura y mismo PT; el destino es el suyo por defecto).
          lotConfigValue: extraRecord.lotConfig,
          destinoValue: extraRecord.lotConfig?.destinoDefault
        });
      }
      record.lotConfig = draftLotConfigValue;

      // Guardar las preferencias de flags usadas en esta carga para
      // pre-tildarlas en la próxima vez que el usuario abra el editor.
      record.flagPreferences = {
        noPerecedero: Boolean(noPerecedero),
        isFrozen: Boolean(isFrozenMain),
        usoInternoEmpresa: Boolean(usoInternoEmpresa),
        savedAt: Date.now()
      };

      state.inventario.items[ingredientId] = record;
      rebuildInventarioIndexes();
      await persistInventario({ itemIds: [ingredientId, ...bulkIngredientIds] });
      state.editorDirty = false;
      state.tablePage = 1;
      renderEditor(ingredientId, {
        ...state.editorDraft,
        qty: '',
        invoiceNumber: '',
        remitoNumber: '',
        customLot: '',
        ptNumero: '',
        ptSolicitud: '',
        loteElaborador: '',
        tropa: '',
        faenaFecha: '',
        lotNota: '',
        ptFiles: [],
        ptExistingUrls: [],
        destino: state.editorDraft.lotDestinoDefault,
        provider: '',
        invoiceImageCountLabel: 'Sin archivos seleccionados',
        invoiceImageFiles: [],
        invoiceUploadItems: [],
        editingEntryId: '',
        noPerecedero: false,
        usoInternoEmpresa: false,
        isFrozen: false,
        expiryDate: addDaysToIso(getArgentinaIsoDate(), suggestedDaysFor(record)),
        entryDate: getArgentinaIsoDate(),
        bulkEntries: []
      });
      // Piezas que se despostan (media res, pecho, jamón…): se pregunta al ingresar; también queda el botón «Despostar».
      let hubo = false;
      for (const d of despostablesNuevos) {
        if (await abrirDesposte(d.ingredientId, d.entryId, { trasIngreso: true })) hubo = true;
      }
      if (hubo) {
        await reloadEditorData(ingredientId);
        renderEditor(ingredientId, state.editorDraft);
      }
    } catch (error) {
      await openIosSwal({
        title: 'No se pudo guardar',
        html: `<p>${escapeHtml(error?.message || 'Ocurrió un error guardando el ingreso.')}</p>`,
        icon: 'error',
        confirmButtonText: 'Entendido'
      });
    } finally {
      saveBtn.removeAttribute('disabled');
      spinner?.classList.add('d-none');
      icon?.classList.remove('d-none');
    }
  };

  const snapshotEditorDraft = () => {
    if (state.view !== 'editor' || !state.selectedIngredientId) return;
    state.resumeEditor = {
      ingredientId: state.selectedIngredientId,
      draft: { ...safeObject(state.editorDraft) }
    };
  };

  const openCreateIngredient = async () => {
    await window.laJamoneraIngredientesAPI?.openIngredientForm?.();
    await loadData();
    renderProviderRneAlert();
    setStateView(Object.keys(state.ingredientes).length ? 'list' : 'empty');
    renderFamilies();
    renderList();
  };


  const openProviderRneEditor = async (providerId = '') => {
    const existing = findProviderById(providerId);
    const provider = existing || createProviderWithName('');
    const currentRne = safeObject(provider.rne);

    const result = await openIosSwal({
      title: existing ? `Proveedor: ${escapeHtml(provider.name)}` : 'Nuevo proveedor',
      html: `<div class="swal-stack-fields text-start">
        <label class="lj-label" for="providerNameInput"><strong>Nombre</strong></label>
        <sl-input id="providerNameInput" class="swal2-input" value="${escapeHtml(provider.name)}" placeholder="Nombre del proveedor"></sl-input>
        <label class="lj-label" for="providerRneNumberInput"><strong>RNE</strong></label>
        <sl-input id="providerRneNumberInput" class="swal2-input" value="${escapeHtml(currentRne.number || '')}" placeholder="Ej: 21-085083, RUCA N° 69354"></sl-input>
        <label class="lj-label" for="providerRneExpiryInput"><strong>Fecha de caducidad</strong></label>
        <input id="providerRneExpiryInput" class="lj-input swal2-input" value="${escapeHtml(currentRne.expiryDate || '')}" placeholder="Seleccionar fecha">
        <sl-checkbox class="inventario-check-row inventario-check-row-compact" id="providerRneInfiniteInput" ${currentRne.infiniteExpiry ? 'checked' : ''}>Vencimiento infinito (∞)</sl-checkbox>
        <label class="lj-label" for="providerRneObservationsInput"><strong>Observaciones</strong></label>
        <sl-textarea id="providerRneObservationsInput" class="swal2-textarea" rows="2" resize="auto" placeholder="Observaciones del registro" value="${escapeHtml(currentRne.observations || '')}"></sl-textarea>
        <label class="lj-label" for="providerRneFileInput"><strong>Adjunto PDF o imagen</strong></label>
        <input id="providerRneFileInput" class="image-file-input inventario-native-file" type="file" accept="image/*,application/pdf">
        ${normalizeValue(currentRne.attachmentUrl) ? '<small>Si subís un nuevo archivo, el actual pasa al historial.</small>' : '<small>Podés cargar el archivo más tarde.</small>'}
      </div>`,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      customClass: {
        popup: 'inventario-provider-form-alert',
        htmlContainer: 'inventario-provider-form-html'
      },
      willOpen: () => {
        if (window.flatpickr) {
          const expiryInput = document.getElementById('providerRneExpiryInput');
          if (expiryInput) {
            window.flatpickr(expiryInput, {
              locale: window.flatpickr.l10ns?.es || undefined,
              dateFormat: 'Y-m-d',
              altInput: true,
              altFormat: 'd/m/Y',
              allowInput: true,
              disableMobile: true,
              defaultDate: normalizeValue(currentRne.expiryDate) || undefined
            });
          }
        }
        const infiniteInput = document.getElementById('providerRneInfiniteInput');
        const expiryInput = document.getElementById('providerRneExpiryInput');
        const syncInfinite = () => {
          if (!expiryInput) return;
          expiryInput.disabled = Boolean(infiniteInput?.checked);
          if (infiniteInput?.checked) expiryInput.value = '';
        };
        infiniteInput?.addEventListener('change', syncInfinite);
        syncInfinite();
      },
      didOpen: (popup) => {
        requestAnimationFrame(() => {
          popup.querySelector('#providerNameInput')?.focus({ preventScroll: true });
        });
      },
      preConfirm: async () => {
        const name = normalizeUpper(document.getElementById('providerNameInput')?.value);
        const number = normalizeValue(document.getElementById('providerRneNumberInput')?.value);
        const observations = normalizeValue(document.getElementById('providerRneObservationsInput')?.value);
        const infiniteExpiry = Boolean(document.getElementById('providerRneInfiniteInput')?.checked);
        const expiryDate = infiniteExpiry ? '' : normalizeIsoDate(document.getElementById('providerRneExpiryInput')?.value);
        const file = document.getElementById('providerRneFileInput')?.files?.[0] || null;

        if (!name) {
          Swal.showValidationMessage('Completá el nombre del proveedor.');
          return false;
        }
        if (file && !ALLOWED_RNE_UPLOAD_TYPES.includes(file.type)) {
          Swal.showValidationMessage('Adjunto RNE inválido. Permitido: PDF o imagen.');
          return false;
        }
        if (file && file.size > MAX_UPLOAD_SIZE_BYTES) {
          Swal.showValidationMessage('El adjunto RNE supera 5MB.');
          return false;
        }

        let attachmentUrl = normalizeValue(currentRne.attachmentUrl);
        let attachmentType = normalizeValue(currentRne.attachmentType);
        const history = Array.isArray(currentRne.history) ? [...currentRne.history] : [];

        if (file) {
          if (normalizeValue(currentRne.attachmentUrl) || normalizeValue(currentRne.number)) {
            history.unshift(buildProviderRneHistoryEntry(currentRne));
          }
          attachmentUrl = await uploadImageToStorage(file, 'inventario/proveedores/rne');
          attachmentType = file.type;
        }

        return {
          id: provider.id,
          name,
          createdAt: Number(provider.createdAt || Date.now()),
          rne: {
            ...getDefaultProviderRne(),
            ...currentRne,
            number,
            expiryDate,
            infiniteExpiry,
            observations,
            attachmentUrl,
            attachmentType,
            history,
            updatedAt: Date.now()
          }
        };
      }
    });

    if (!result.isConfirmed) return false;
    saveProviderInConfig(result.value);
    await persistInventario({ configOnly: true });
    renderProviderRneAlert();
    return true;
  };

  const openProvidersRneManager = async () => {
    state.providerRnePage = 1;
    state.providerRneSearch = '';
    state.pendingProviderDeleteId = '';
    const result = await openIosSwal({
      ljModal: true,
      title: 'Centro de proveedores · RNE',
      html: `<div class="inventario-provider-manager" id="inventarioProviderRneManagerRoot"></div>`,
      confirmButtonText: 'Cerrar',
      showCancelButton: false,
      customClass: {
        popup: 'inventario-provider-rne-alert',
        htmlContainer: 'inventario-provider-rne-html'
      },
      didOpen: () => {
        const popup = Swal.getPopup();
        const root = popup.querySelector('#inventarioProviderRneManagerRoot');
        const ui = {
          mode: 'list',
          providerId: '',
          setMode(nextMode, providerId = '') {
            ui.mode = nextMode;
            ui.providerId = providerId;
            rerenderPreservingScroll();
          }
        };

        const getDaysTone = (remainingDays) => {
          if (!Number.isFinite(remainingDays)) return 'is-warning';
          if (remainingDays < 60) return 'is-danger';
          if (remainingDays < 180) return 'is-warning';
          return 'is-ok';
        };

        const renderProviderCard = (provider) => {
          const rne = safeObject(provider.rne);
          const hasNoFood = Boolean(provider.nonFoodCategory);
          const hasRne = Boolean(normalizeValue(rne.number) || normalizeValue(rne.observations) || normalizeValue(rne.attachmentUrl));
          const remainingDays = getRneRemainingDays(rne.expiryDate);
          const isInfinite = Boolean(rne.infiniteExpiry);
          const daysTone = getDaysTone(remainingDays);
          const daysBadge = (hasRne && isInfinite)
            ? '<span class="receta-rnpa-days is-ok"><sl-icon name="infinity"></sl-icon></span>'
            : (hasRne && Number.isFinite(remainingDays))
            ? `<span class="receta-rnpa-days ${daysTone}"><sl-icon name="clock-history"></sl-icon>${escapeHtml(String(remainingDays))} días</span>`
            : '';
          const pendingBadge = '<span class="receta-rnpa-badge is-pending"><i class="fa-solid fa-triangle-exclamation"></i>RNE pendiente</span>';
          const okBadge = '<span class="receta-rnpa-badge is-ok"><i class="fa-solid fa-file-shield"></i>RNE adjunto</span>';
          const noFoodBadge = '<span class="receta-rnpa-badge tone-neutral"><i class="fa-solid fa-store-slash"></i>No alimentos</span>';
          const validFrom = normalizeValue(rne.validFrom);
          const validityText = hasRne
            ? `${isInfinite ? `${escapeHtml(formatIsoDateEs(validFrom || ''))} → ∞` : (rne.expiryDate ? `${escapeHtml(formatIsoDateEs(validFrom || rne.expiryDate))} → ${escapeHtml(formatIsoDateEs(rne.expiryDate))}` : `${escapeHtml(formatIsoDateEs(validFrom || ''))} → Sin caducidad`)}`
            : 'Sin vigencia registrada';

          return `<article class="inventario-provider-card">
            ${providerAvatarHtml(provider)}
            <div class="inventario-provider-main">
              <div class="inventario-provider-head">
                <strong>${escapeHtml(provider.name)}</strong>
                <div class="inventario-provider-badges">${hasNoFood ? noFoodBadge : (hasRne ? okBadge : pendingBadge)}${hasNoFood ? '' : daysBadge}</div>
              </div>
              <p class="inventario-provider-state">${hasNoFood ? 'Proveedor fuera del rubro alimentos' : (hasRne ? 'Registro cargado' : 'Sin registro')}</p>
              ${(provider.email || provider.phone) ? `<p class="inventario-provider-line"><small>${provider.email ? `<i class="fa-regular fa-envelope"></i> ${escapeHtml(provider.email)}` : ''}${provider.email && provider.phone ? ' · ' : ''}${provider.phone ? `<i class="fa-solid fa-phone"></i> ${escapeHtml(provider.phone)}` : ''}</small></p>` : ''}
              ${hasNoFood ? '<p class="inventario-provider-line"><strong>RNE:</strong> No requerido para este proveedor.</p>' : (hasRne ? `<p class="inventario-provider-line"><strong>N° RNE:</strong> ${escapeHtml(rne.number || 'Sin número')}</p><p class="inventario-provider-line"><strong>Vigencia:</strong> ${validityText}</p>${normalizeValue(rne.observations) ? `<p class="inventario-provider-line"><strong>Observaciones:</strong> ${escapeHtml(rne.observations)}</p>` : ''}` : '')}
              <div class="inventario-provider-actions inventario-provider-actions-top">
                <sl-button variant="danger" size="small" type="button" class="lj-icon-btn inventario-threshold-btn" data-provider-delete-request="${provider.id}" aria-label="Eliminar proveedor" title="Eliminar proveedor"><i class="fa-solid fa-trash"></i></sl-button><sl-button variant="default" size="small" type="button" class="inventario-threshold-btn" data-provider-rne-edit="${provider.id}"><i slot="prefix" class="fa-solid fa-file-pen"></i><span>${hasRne ? 'Editar registro' : 'Cargar Registro'}</span></sl-button>
                <sl-button variant="default" size="small" type="button" class="inventario-threshold-btn" data-provider-photo-view="${provider.id}" ${sanitizeImageUrl(provider.photoUrl) ? '' : 'disabled'}><i slot="prefix" class="fa-regular fa-image"></i><span>Ver foto</span></sl-button><sl-button variant="default" size="small" type="button" class="inventario-threshold-btn" data-provider-rne-view="${provider.id}" ${normalizeValue(rne.attachmentUrl) ? '' : 'disabled'}><i slot="prefix" class="fa-regular fa-eye"></i><span>Visualizar adjunto</span></sl-button>
              </div>
              ${state.pendingProviderDeleteId === provider.id ? buildProviderDeleteConfirmHtml(provider) : ''}
            </div>
          </article>`;
        };

        const renderList = () => {
          const activeSearch = document.activeElement?.id === 'inventarioProviderSearchInput';
          const cursorStart = activeSearch ? ljNativeInput(document.activeElement)?.selectionStart : null;
          const cursorEnd = activeSearch ? ljNativeInput(document.activeElement)?.selectionEnd : null;
          const counts = getProviderRneCounts();
          const options = [
            { key: 'all', label: 'Todos', tone: 'neutral', count: counts.all, icon: 'fa-list' },
            { key: 'none', label: 'Sin RNE', tone: 'info', count: counts.none, icon: 'fa-file-circle-xmark' },
            { key: 'warning', label: 'Por vencer · 6 meses', tone: 'warning', count: counts.warning, icon: 'fa-hourglass-half' },
            { key: 'danger', label: 'Vence pronto · 60 días', tone: 'danger', count: counts.danger, icon: 'fa-triangle-exclamation' }
          ];
          const buildPager = () => {
            const providers = sortedProviders().filter((provider) => {
              if (state.providerRneFilter !== 'all' && getProviderRneStatus(provider).key !== state.providerRneFilter) return false;
              if (!state.providerRneSearch) return true;
              const blob = [provider.name, provider.email, provider.phone, provider.rne?.number, provider.rne?.observations].map(normalizeLower).join(' ');
              return blob.includes(state.providerRneSearch);
            });
            const pager = getPagedRows(providers, state.providerRnePage, PAGE_SIZE);
            state.providerRnePage = pager.page;
            return pager;
          };
          const pager = buildPager();

          root.innerHTML = `<div class="inventario-provider-manager-head">
            <div class="inventario-provider-manager-copy-wrap">
              <p class="inventario-provider-manager-kicker">Proveedores</p>
              <p class="inventario-provider-manager-copy">RNE, vencimientos y adjuntos.</p>
            </div>
            <div class="produccion-config-actions">
              <sl-button variant="default" type="button" class="inventario-threshold-btn" data-provider-listado="registro" title="Portada y tabla con el registro sanitario de cada proveedor"><i slot="prefix" class="fa-solid fa-file-shield"></i><span>Listado de proveedores</span></sl-button>
              <sl-button variant="default" type="button" class="inventario-threshold-btn" data-provider-listado="materias" title="Portada y tabla con las materias primas que se le compran a cada proveedor"><i slot="prefix" class="fa-solid fa-boxes-stacked"></i><span>Proveedores y materias primas</span></sl-button>
              <sl-button variant="default" type="button" class="inventario-threshold-btn" id="inventarioProviderExportExcelBtn"><i slot="prefix" class="fa-solid fa-file-excel"></i><span>Descargar Excel</span></sl-button>
              <sl-button variant="default" type="button" class="inventario-threshold-btn" id="inventarioProviderImportExcelBtn"><i slot="prefix" class="fa-solid fa-file-arrow-up"></i><span>Subir Excel</span></sl-button>
              <input id="inventarioProviderImportExcelInput" class="d-none" type="file" accept=".xlsx,.xlsm,.xls">
              <sl-button variant="primary" type="button" class="inventario-threshold-btn inventario-provider-create-fab" id="inventarioProviderCreateBtn" aria-label="Nuevo proveedor"><i slot="prefix" class="fa-solid fa-plus"></i><span>Proveedor</span></sl-button>
            </div>
          </div>
          <sl-input id="inventarioProviderSearchInput" type="search" class="ingredientes-search-input inventario-provider-search" value="${escapeHtml(state.providerRneSearch)}" placeholder="Buscar proveedor"><i slot="prefix" class="fa-solid fa-magnifying-glass"></i></sl-input>
          <div id="inventarioProviderRneFilters" class="inventario-status-filters">${options.map((option) => `<sl-button variant="default" size="small" type="button" class="inventario-status-btn tone-${option.tone} ${state.providerRneFilter === option.key ? 'is-active' : ''}" data-provider-rne-filter="${option.key}" ${option.count === 0 ? "disabled" : ""}><i slot="prefix" class="fa-solid ${option.icon}"></i><span>${option.label}</span><strong>${option.count}</strong></sl-button>`).join('')}</div>
          <div id="inventarioProviderRneList" class="inventario-provider-rne-list">${pager.rows.length ? pager.rows.map(renderProviderCard).join('') : '<div class="ingrediente-empty-list">No hay proveedores para este filtro.</div>'}</div>
          <div class="inventario-pagination enhanced"><sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-provider-page="prev" aria-label="Página anterior" title="Página anterior" ${pager.page <= 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></sl-button><span>Página ${pager.page} de ${pager.pages}</span><sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-provider-page="next" aria-label="Página siguiente" title="Página siguiente" ${pager.page >= pager.pages ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></sl-button></div>`;
          const renderProviderRowsOnly = () => {
            const nextPager = buildPager();
            const listNode = root.querySelector('#inventarioProviderRneList');
            const pagerWrap = root.querySelector('.inventario-pagination.enhanced');
            if (listNode) {
              listNode.innerHTML = nextPager.rows.length ? nextPager.rows.map(renderProviderCard).join('') : '<div class="ingrediente-empty-list">No hay proveedores para este filtro.</div>';
            }
            if (pagerWrap) {
              pagerWrap.innerHTML = `<sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-provider-page="prev" aria-label="Página anterior" title="Página anterior" ${nextPager.page <= 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></sl-button><span>Página ${nextPager.page} de ${nextPager.pages}</span><sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-provider-page="next" aria-label="Página siguiente" title="Página siguiente" ${nextPager.page >= nextPager.pages ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></sl-button>`;
            }
            initThumbLoading(root);
          };
          const searchInput = root.querySelector('#inventarioProviderSearchInput');
          searchInput?.addEventListener('input', (event) => {
            state.providerRneSearch = normalizeLower(event.target.value);
            state.providerRnePage = 1;
            renderProviderRowsOnly();
          });
          if (activeSearch && searchInput) {
            requestAnimationFrame(() => {
              searchInput.focus({ preventScroll: true });
              if (Number.isFinite(cursorStart) && Number.isFinite(cursorEnd)) {
                searchInput.setSelectionRange(cursorStart, cursorEnd);
              }
            });
          }
          initThumbLoading(root);
        };

        // ── Listado de proveedores (auditoría): datos de provider.listado, ver JS/proveedores_listado.js ──
        const PL = () => window.laJamoneraProveedoresListado;
        const listadoLots = async () => {
          await ensurePeriodLotsLoaded();
          const lots = {};
          Object.keys(state.ingredientes).forEach((id) => { lots[id] = periodEntriesFor(id); });
          return {
            lots,
            ingredientes: state.ingredientes,
            noPerecedero: (id, entry) => Boolean(entry?.noPerecedero || safeObject(getRecord(id).flagPreferences).noPerecedero)
          };
        };

        const renderListadoEditor = (provider) => {
          if (!PL()) return '';
          const l = PL().listadoDe(provider);
          const grupo = (g) => {
            const v = l[g.key];
            return `<div class="inventario-listado-grupo mt-2">
              <sl-checkbox class="inventario-check-row inventario-check-row-compact" data-listado-activo="${g.key}" ${v.activo ? 'checked' : ''}>${g.etiqueta}</sl-checkbox>
              <sl-input class="mt-1" data-listado-campo="${g.key}.rubro" value="${escapeHtml(v.rubro)}" placeholder="Rubro (ej: Cortes de cerdo)"></sl-input>
              <sl-input class="mt-1" data-listado-campo="${g.key}.productos" value="${escapeHtml(v.productos)}" placeholder="Productos (ej: Varios)"></sl-input>
              <input type="text" class="lj-input mt-1" data-listado-campo="${g.key}.conservacion" value="${escapeHtml(v.conservacion)}" placeholder="Conservación" list="inventarioListadoConservacion">
            </div>`;
          };
          return `<div class="produccion-rne-history-wrap mt-3">
            <h6><strong>Listado de proveedores (auditoría)</strong></h6>
            <sl-checkbox class="inventario-check-row inventario-check-row-compact" id="providerListadoIncluir" ${l.incluir ? 'checked' : ''}>Incluir en los listados</sl-checkbox>
            <label class="lj-label mt-2"><strong>Nombre en el listado</strong> (opcional)</label>
            <sl-input data-listado-campo="nombre" value="${escapeHtml(l.nombre)}" placeholder="Razón social, ej: ${escapeHtml(provider?.name || 'PROVEEDOR S.R.L.')}"></sl-input>
            <label class="lj-label mt-2"><strong>CUIT</strong> (opcional)</label>
            <sl-input data-listado-campo="cuit" value="${escapeHtml(l.cuit)}" placeholder="30-12345678-9"></sl-input>
            <label class="lj-label mt-2"><strong>Localidad</strong></label>
            <sl-input data-listado-campo="localidad" value="${escapeHtml(l.localidad)}" placeholder="Rosario"></sl-input>
            <label class="lj-label mt-2"><strong>Registro como sale en el listado</strong></label>
            <sl-input data-listado-campo="registro" value="${escapeHtml(l.registro)}" placeholder="${escapeHtml(provider?.rne?.number || 'Ej: N° SENASA: 5364')}"></sl-input>
            <small class="text-muted">Vacío = el número de RNE cargado arriba.</small>
            <label class="lj-label mt-2"><strong>Verificación</strong> (opcional)</label>
            <sl-input data-listado-campo="verificacion" value="${escapeHtml(l.verificacion)}" placeholder="Ej: Padrón SENASA; coincide con los PT 5364-A"></sl-input>
            <small class="text-muted">Si se completa, sale como «Verificado» con esta aclaración; si no, como «Identificado».</small>
            ${PL().GRUPOS.map(grupo).join('')}
            <datalist id="inventarioListadoConservacion">${PL().CONSERVACION.map((c) => `<option value="${escapeHtml(c)}"></option>`).join('')}</datalist>
            <label class="lj-label mt-2"><strong>Agrupa los ingresos de</strong> (opcional)</label>
            <sl-input data-listado-campo="alias" value="${escapeHtml(l.alias.join(', '))}" placeholder="Otros nombres del mismo proveedor, separados por coma"></sl-input>
            <label class="lj-label mt-2"><strong>Materias primas que se le compran</strong></label>
            <div id="providerListadoMaterias" class="inventario-listado-materias"><small class="text-muted">Cargando ingresos…</small></div>
            <small class="text-muted">Destildá lo que no va en el listado (reventa, compras sueltas).</small>
          </div>`;
        };

        const fillListadoMaterias = async (provider) => {
          const box = root.querySelector('#providerListadoMaterias');
          if (!box || !PL()) return;
          try {
            const datos = await listadoLots();
            const aliasInput = root.querySelector('[data-listado-campo="alias"]');
            const alias = String(aliasInput?.value || '').split(',').map((x) => normalizeUpper(x)).filter(Boolean);
            const l = PL().listadoDe(provider);
            const mps = PL().materiasPrimas({ ...provider, listado: { ...safeObject(provider.listado), alias } }, datos);
            if (!root.contains(box)) return;
            box.innerHTML = mps.length
              ? mps.map((m) => `<sl-checkbox class="inventario-check-row inventario-check-row-compact" data-listado-mp="${escapeHtml(m.ingredientId)}" ${l.mpExcluidos.includes(m.ingredientId) ? '' : 'checked'}>${escapeHtml(m.nombre)} <small class="text-muted">· ${m.n} ingreso${m.n === 1 ? '' : 's'}${m.np ? ' · no perecedero' : ''}</small></sl-checkbox>`).join('')
              : '<small class="text-muted">Sin ingresos de este proveedor. En el listado de materias primas salen los productos.</small>';
          } catch (error) {
            box.innerHTML = '<small class="text-muted">No se pudieron leer los ingresos.</small>';
          }
        };

        const readListadoEditor = (provider) => {
          if (!root.querySelector('#providerListadoIncluir')) return safeObject(provider.listado);
          const campo = (k) => normalizeValue(root.querySelector(`[data-listado-campo="${k}"]`)?.value);
          const grupo = (k) => ({
            activo: Boolean(root.querySelector(`[data-listado-activo="${k}"]`)?.checked),
            rubro: campo(`${k}.rubro`), productos: campo(`${k}.productos`), conservacion: campo(`${k}.conservacion`)
          });
          const marcadas = [...root.querySelectorAll('[data-listado-mp]')];
          const prev = safeObject(provider.listado);
          return {
            incluir: Boolean(root.querySelector('#providerListadoIncluir')?.checked),
            nombre: campo('nombre'), cuit: campo('cuit'), localidad: campo('localidad'), registro: campo('registro'), verificacion: campo('verificacion'),
            alias: campo('alias').split(',').map((x) => normalizeUpper(x)).filter(Boolean),
            // si la lista no llegó a cargarse se conservan las exclusiones anteriores
            mpExcluidos: marcadas.length ? marcadas.filter((n) => !n.checked).map((n) => n.dataset.listadoMp) : (Array.isArray(prev.mpExcluidos) ? prev.mpExcluidos : []),
            perecedero: grupo('perecedero'), noPerecedero: grupo('noPerecedero')
          };
        };

        const renderEditor = (providerId) => {
          const existing = findProviderById(providerId);
          const provider = existing || createProviderWithName('');
          const rne = { ...getDefaultProviderRne(), ...safeObject(provider.rne) };
          const history = Array.isArray(rne.history) ? rne.history : [];
          const historyHtml = history.length
            ? `<div class="produccion-rne-history">${history.map((item, index) => `<article class="produccion-rne-history-item" data-provider-history-item="${provider.id}|${index}"><div><strong>Versión ${index + 1}</strong><p><strong>N° RNE:</strong> ${escapeHtml(item.number || '-')}</p><p><strong>Vigencia:</strong> ${escapeHtml(formatIsoDateEs(item.validFrom || item.expiryDate || ''))} → ${item.replacedAt || item.savedAt ? escapeHtml(formatDateTime(item.replacedAt || item.savedAt)) : '-'}</p><p><strong>Vencimiento declarado:</strong> ${escapeHtml(item.expiryDate ? formatIsoDateEs(item.expiryDate) : '-')}</p>${normalizeValue(item.observations) ? `<p><strong>Observaciones:</strong> ${escapeHtml(item.observations)}</p>` : ''}</div><div class="produccion-rne-history-actions">${item.attachmentUrl ? `<sl-button variant="default" size="small" type="button" class="inventario-threshold-btn" data-provider-rne-history-view="${provider.id}|${index}"><sl-icon slot="prefix" name="eye"></sl-icon><span>Ver</span></sl-button>` : '<sl-button variant="danger" size="small" type="button" class="inventario-no-photo-btn" disabled>Sin adjunto</sl-button>'}<sl-button variant="danger" outline size="small" type="button" class="inventario-delete-btn inventario-threshold-btn" data-provider-rne-history-delete="${provider.id}|${index}"><i slot="prefix" class="fa-solid fa-trash"></i><span>Borrar</span></sl-button></div></article>`).join('')}</div>`
            : '<p class="produccion-rne-history-empty">Aún no hay historial de RNE.</p>';

          root.innerHTML = `<div class="inventario-provider-editor-top"><sl-button variant="default" type="button" class="inventario-threshold-btn" data-provider-rne-back><i slot="prefix" class="fa-solid fa-arrow-left"></i><span>Volver</span></sl-button></div>
            <section class="recipe-step-card step-block inventario-lot-section produccion-config-section">
              <div class="step-content">
                <label class="lj-label" for="providerNameInput"><strong>Proveedor</strong></label>
                <div class="inventario-provider-editor-top mt-2 mb-2">
                  ${providerAvatarHtml(provider, { size: 'editor' })}
                </div>
                <label class="lj-label mt-2" for="providerPhotoInput"><strong>Foto de perfil</strong> (opcional)</label>
                <div class="produccion-rne-file-row">
                  <input id="providerPhotoInput" class="image-file-input inventario-native-file" type="file" accept="image/*">
                </div>
                <sl-input id="providerNameInput" type="text" value="${escapeHtml(provider.name)}" placeholder="Nombre del proveedor"></sl-input>
                <label class="lj-label mt-2" for="providerEmailInput"><strong>Email</strong> (opcional)</label>
                <sl-input id="providerEmailInput" type="email" value="${escapeHtml(provider.email || '')}" placeholder="proveedor@email.com"></sl-input>
                <label class="lj-label mt-2" for="providerPhoneInput"><strong>Teléfono</strong> (opcional)</label>
                <sl-input id="providerPhoneInput" type="text" value="${escapeHtml(provider.phone || '')}" placeholder="+54 ..."></sl-input>
                <sl-checkbox class="inventario-check-row inventario-check-row-compact mt-2" id="providerNonFoodInput" ${provider.nonFoodCategory ? 'checked' : ''}>No pertenece al rubro alimentos</sl-checkbox>
                <label class="lj-label mt-2" for="providerRneNumberInput"><strong>Número de RNE</strong></label>
                <sl-textarea id="providerRneNumberInput" rows="1" resize="auto" class="inventario-rne-number-area" placeholder="Ej: 21-085083, RUCA N° 69354" value="${escapeHtml(rne.number || '')}"></sl-textarea>
                <small class="text-muted">Se acepta texto libre tal como figura en el registro.</small>
                <label class="lj-label mt-2" for="providerRneExpiryInput"><strong>Fecha de caducidad</strong></label>
                <input id="providerRneExpiryInput" type="text" class="lj-input" value="${escapeHtml(rne.expiryDate || '')}" placeholder="Seleccionar fecha">
                <sl-checkbox class="inventario-check-row inventario-check-row-compact mt-2" id="providerRneInfiniteInput" ${rne.infiniteExpiry ? 'checked' : ''}>Vencimiento infinito (∞)</sl-checkbox>
                <label class="lj-label mt-2" for="providerRneObservationsInput"><strong>Observaciones</strong></label>
                <sl-textarea id="providerRneObservationsInput" rows="2" resize="auto" placeholder="Observaciones del RNE" value="${escapeHtml(rne.observations || '')}"></sl-textarea>
                <label class="lj-label mt-2" for="providerRneFileInput"><strong>Archivo adjunto</strong> (PDF o imagen)</label>
                <div class="produccion-rne-file-row">
                  <input id="providerRneFileInput" class="image-file-input inventario-native-file" type="file" accept="image/*,application/pdf">
                  <span id="providerRneFileLoading" class="produccion-rne-upload-loading d-none"><sl-spinner class="meta-spinner-login produccion-rne-spinner" aria-label="Subiendo RNE"></sl-spinner></span>
                </div>
                <small class="text-muted">Se guarda la versión anterior en el historial.</small>
                <div class="produccion-config-actions mt-2">
                  <sl-button variant="default" type="button" class="inventario-threshold-btn" data-provider-rne-view="${provider.id}" ${normalizeValue(rne.attachmentUrl) ? '' : 'disabled'}><i slot="prefix" class="fa-regular fa-eye"></i><span>Visualizar adjunto actual</span></sl-button>
                  <sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-provider-rne-delete="${provider.id}" aria-label="Borrar RNE" title="Borrar RNE" ${(normalizeValue(rne.number) || normalizeValue(rne.attachmentUrl)) ? '' : 'disabled'}><i class="fa-solid fa-trash"></i></sl-button>
                </div>
                <div class="produccion-rne-history-wrap mt-2">
                  <h6><strong>Historial de RNE</strong></h6>
                  ${historyHtml}
                </div>
                ${renderListadoEditor(provider)}
                <div class="produccion-config-actions mt-3">
                  <sl-button variant="success" type="button" data-provider-rne-save="${provider.id}"><i slot="prefix" class="fa-solid fa-floppy-disk"></i><span>Guardar</span></sl-button>
                </div>
              </div>
            </section>`;

          if (window.flatpickr) {
            const expiryInput = root.querySelector('#providerRneExpiryInput');
            if (expiryInput) {
              window.flatpickr(expiryInput, {
                locale: window.flatpickr.l10ns?.es || undefined,
                dateFormat: 'Y-m-d',
                altInput: true,
                altFormat: 'd/m/Y',
                allowInput: true,
                disableMobile: true,
                defaultDate: normalizeValue(rne.expiryDate) || undefined
              });
            }
          }
          const infiniteInput = root.querySelector('#providerRneInfiniteInput');
          const nonFoodInput = root.querySelector('#providerNonFoodInput');
          const expiryInput = root.querySelector('#providerRneExpiryInput');
          const numberInputField = root.querySelector('#providerRneNumberInput');
          const observationsInputField = root.querySelector('#providerRneObservationsInput');
          const fileInputField = root.querySelector('#providerRneFileInput');
          const syncInfinite = () => {
            if (!expiryInput) return;
            const isNonFood = Boolean(nonFoodInput?.checked);
            expiryInput.disabled = Boolean(infiniteInput?.checked) || isNonFood;
            if (infiniteInput?.checked || isNonFood) expiryInput.value = '';
            if (numberInputField) numberInputField.disabled = isNonFood;
            if (observationsInputField) observationsInputField.disabled = isNonFood;
            if (fileInputField) fileInputField.disabled = isNonFood;
            if (isNonFood && numberInputField) numberInputField.value = '';
            if (isNonFood && observationsInputField) observationsInputField.value = '';
          };
          infiniteInput?.addEventListener('change', syncInfinite);
          nonFoodInput?.addEventListener('change', syncInfinite);
          syncInfinite();
          fillListadoMaterias(provider);
          root.querySelector('[data-listado-campo="alias"]')?.addEventListener('sl-change', () => fillListadoMaterias(provider));

          initThumbLoading(root);
          requestAnimationFrame(() => {
            root.querySelector('#providerNameInput')?.focus({ preventScroll: true });
          });
        };

        const rerender = () => {
          if (ui.mode === 'editor') {
            renderEditor(ui.providerId);
            return;
          }
          renderList();
          renderProviderRneAlert();
        };

        const rerenderPreservingScroll = () => {
          const htmlContainer = Swal.getHtmlContainer();
          const currentList = root.querySelector('#inventarioProviderRneList');
          const htmlScrollTop = htmlContainer?.scrollTop || 0;
          const listScrollTop = currentList?.scrollTop || 0;
          rerender();
          requestAnimationFrame(() => {
            if (htmlContainer) htmlContainer.scrollTop = htmlScrollTop;
            const nextList = root.querySelector('#inventarioProviderRneList');
            if (nextList) nextList.scrollTop = listScrollTop;
          });
        };

        root.addEventListener('click', async (event) => {
          const withButtonSpinner = async (button, task) => {
            if (!button) return;
            const icon = button.querySelector('i');
            const label = button.querySelector('span');
            const prevIcon = icon ? icon.className : '';
            const prevLabel = label ? label.textContent : '';
            button.disabled = true;
            if (icon) icon.className = 'fa-solid fa-spinner fa-spin';
            try {
              await task();
            } finally {
              if (icon) icon.className = prevIcon;
              if (label) label.textContent = prevLabel;
              button.disabled = false;
            }
          };

          const exportExcelBtn = event.target.closest('#inventarioProviderExportExcelBtn');
          if (exportExcelBtn) {
            await withButtonSpinner(exportExcelBtn, async () => {
              await window.ljLib?.('exceljs');
              if (!window.ExcelJS) {
                await openIosSwal({ title: 'Excel no disponible', html: '<p>No se pudo cargar la librería ExcelJS.</p>', icon: 'error', confirmButtonText: 'Entendido' });
                return;
              }
              const wb = new window.ExcelJS.Workbook();
              const ws = wb.addWorksheet('RNE proveedores');
              ws.mergeCells('A1:D1');
              ws.getCell('A1').value = 'Si la fecha de vencimiento está vacía, se considera INFINITO (∞).';
              ws.getCell('A1').font = { bold: true, color: { argb: 'FF1F3D7A' } };
              ws.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F0FF' } };
              ws.getCell('A1').alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
              ws.getRow(1).height = 24;
              ws.getRow(3).values = ['Proveedor', 'RNE', 'Vencimiento', 'Observacion'];
              ws.getRow(3).height = 22;
              ws.columns = [
                { key: 'provider', width: 38 },
                { key: 'rne', width: 30 },
                { key: 'expiry', width: 20 },
                { key: 'observations', width: 44 }
              ];
              ws.views = [{ state: 'frozen', ySplit: 3 }];
              ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: 4 } };
              ws.getRow(3).eachCell((cell) => {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F7AE8' } };
                cell.font = { color: { argb: 'FFFFFFFF' }, bold: true };
                cell.alignment = { vertical: 'middle', horizontal: 'center' };
                cell.border = {
                  top: { style: 'thin', color: { argb: 'FFCED8EE' } },
                  left: { style: 'thin', color: { argb: 'FFCED8EE' } },
                  bottom: { style: 'thin', color: { argb: 'FFCED8EE' } },
                  right: { style: 'thin', color: { argb: 'FFCED8EE' } }
                };
              });
              sortedProviders().forEach((provider, index) => {
                const rowNumber = 4 + index;
                const row = ws.getRow(rowNumber);
                const isNonFood = Boolean(provider.nonFoodCategory);
                const rne = safeObject(provider.rne);
                row.getCell(1).value = provider.name || '';
                row.getCell(2).value = isNonFood ? 'NO REQUIERE' : normalizeValue(rne.number || '');
                row.getCell(3).value = isNonFood
                  ? 'NO REQUIERE'
                  : (normalizeValue(rne.expiryDate) ? new Date(`${normalizeValue(rne.expiryDate)}T00:00:00`) : '');
                row.getCell(4).value = isNonFood ? '' : normalizeValue(rne.observations || '');
                row.eachCell((cell) => {
                  cell.border = {
                    top: { style: 'thin', color: { argb: 'FFD8E2F5' } },
                    left: { style: 'thin', color: { argb: 'FFD8E2F5' } },
                    bottom: { style: 'thin', color: { argb: 'FFD8E2F5' } },
                    right: { style: 'thin', color: { argb: 'FFD8E2F5' } }
                  };
                  cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
                  cell.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: isNonFood ? 'FFEDEFF5' : (index % 2 === 0 ? 'FFF5F8FF' : 'FFEAF1FF') }
                  };
                });
                if (!isNonFood) {
                  const expiryCell = row.getCell(3);
                  expiryCell.numFmt = 'yyyy-mm-dd';
                  expiryCell.dataValidation = {
                    type: 'date',
                    operator: 'greaterThan',
                    formulae: [new Date(1900, 0, 1)],
                    allowBlank: true,
                    showErrorMessage: true,
                    errorStyle: 'warning',
                    errorTitle: 'Fecha inválida',
                    error: 'Ingresá una fecha válida en formato fecha.'
                  };
                }
              });
              const buffer = await wb.xlsx.writeBuffer();
              const blob = new Blob([new Uint8Array(buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
              const url = URL.createObjectURL(blob);
              const anchor = document.createElement('a');
              anchor.href = url;
              anchor.download = `proveedores_rne_${Date.now()}.xlsx`;
              document.body.appendChild(anchor);
              anchor.click();
              anchor.remove();
              setTimeout(() => URL.revokeObjectURL(url), 2000);
            });
            return;
          }

          const listadoBtn = event.target.closest('[data-provider-listado]');
          if (listadoBtn) {
            await withButtonSpinner(listadoBtn, async () => {
              if (!PL()) return;
              const datos = await listadoLots();
              const html = PL().html(listadoBtn.dataset.providerListado, sortedProviders(), datos, { hoy: getArgentinaIsoDate() });
              await PL().imprimir(html);
            });
            return;
          }

          const importExcelBtn = event.target.closest('#inventarioProviderImportExcelBtn');
          if (importExcelBtn) {
            root.querySelector('#inventarioProviderImportExcelInput')?.click();
            return;
          }

          const createBtn = event.target.closest('#inventarioProviderCreateBtn');
          if (createBtn) {
            ui.setMode('editor', '');
            return;
          }

          const backBtn = event.target.closest('[data-provider-rne-back]');
          if (backBtn) {
            ui.setMode('list');
            return;
          }

          const filterBtn = event.target.closest('[data-provider-rne-filter]');
          if (filterBtn) {
            state.providerRneFilter = filterBtn.dataset.providerRneFilter || 'all';
            state.providerRnePage = 1;
            rerenderPreservingScroll();
            return;
          }

          const pageBtn = event.target.closest('[data-provider-page]');
          if (pageBtn) {
            state.providerRnePage += pageBtn.dataset.providerPage === 'next' ? 1 : -1;
            rerender();
            return;
          }

          const editBtn = event.target.closest('[data-provider-rne-edit]');
          if (editBtn) {
            ui.setMode('editor', editBtn.dataset.providerRneEdit || '');
            return;
          }

          const requestProviderDeleteBtn = event.target.closest('[data-provider-delete-request]');
          if (requestProviderDeleteBtn) {
            const providerId = normalizeValue(requestProviderDeleteBtn.dataset.providerDeleteRequest);
            state.pendingProviderDeleteId = state.pendingProviderDeleteId === providerId ? '' : providerId;
            rerenderPreservingScroll();
            return;
          }

          const cancelProviderDeleteBtn = event.target.closest('[data-provider-delete-cancel]');
          if (cancelProviderDeleteBtn) {
            state.pendingProviderDeleteId = '';
            rerenderPreservingScroll();
            return;
          }

          const acceptProviderDeleteBtn = event.target.closest('[data-provider-delete-accept]');
          if (acceptProviderDeleteBtn) {
            const providerId = normalizeValue(acceptProviderDeleteBtn.dataset.providerDeleteAccept);
            const provider = findProviderById(providerId);
            if (!provider) return;
            acceptProviderDeleteBtn.disabled = true;
            acceptProviderDeleteBtn.innerHTML = '<sl-spinner class="inventario-inline-delete-spinner" aria-label="Eliminando"></sl-spinner>';
            try {
              state.inventario.config = safeObject(state.inventario.config);
              const providers = Array.isArray(state.inventario.config.providers) ? state.inventario.config.providers : [];
              state.inventario.config.providers = providers.filter((item) => normalizeValue(item?.id) !== providerId);
              state.pendingProviderDeleteId = '';
              await persistInventario({ configOnly: true });
              rerenderPreservingScroll();
            } catch (error) {
              acceptProviderDeleteBtn.disabled = false;
              acceptProviderDeleteBtn.innerHTML = '<i slot="prefix" class="fa-solid fa-trash"></i><span>Eliminar proveedor</span>';
              await openIosSwal({ title: 'No se pudo eliminar', html: '<p>Ocurrió un error al borrar el proveedor. Intentá nuevamente.</p>', icon: 'error', confirmButtonText: 'Entendido' });
            }
            return;
          }

          const saveBtn = event.target.closest('[data-provider-rne-save]');
          if (saveBtn) {
            const originalSaveHtml = saveBtn.innerHTML;
            saveBtn.disabled = true;
            saveBtn.innerHTML = '<sl-spinner class="inventario-inline-delete-spinner" aria-label="Guardando"></sl-spinner>';
            const providerId = saveBtn.dataset.providerRneSave || '';
            const existing = findProviderById(providerId);
            const provider = existing || createProviderWithName('');
            const currentRne = { ...getDefaultProviderRne(), ...safeObject(provider.rne) };
            const name = normalizeUpper(root.querySelector('#providerNameInput')?.value);
            const email = normalizeValue(root.querySelector('#providerEmailInput')?.value);
            const phone = normalizeValue(root.querySelector('#providerPhoneInput')?.value);
            const number = normalizeValue(root.querySelector('#providerRneNumberInput')?.value);
            const observations = normalizeValue(root.querySelector('#providerRneObservationsInput')?.value);
            const nonFoodCategory = Boolean(root.querySelector('#providerNonFoodInput')?.checked);
            const infiniteExpiry = nonFoodCategory ? false : Boolean(root.querySelector('#providerRneInfiniteInput')?.checked);
            const expiryDate = (infiniteExpiry || nonFoodCategory) ? '' : normalizeIsoDate(root.querySelector('#providerRneExpiryInput')?.value);
            const file = nonFoodCategory ? null : (root.querySelector('#providerRneFileInput')?.files?.[0] || null);
            const photoFile = root.querySelector('#providerPhotoInput')?.files?.[0] || null;
            const loadingNode = root.querySelector('#providerRneFileLoading');
            const avatarNode = root.querySelector('.inventario-provider-editor-avatar');

            if (!name) {
              saveBtn.disabled = false;
              saveBtn.innerHTML = originalSaveHtml;
              await openIosSwal({ title: 'Dato faltante', html: '<p>Completá el nombre del proveedor.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
              return;
            }
            if (file && !ALLOWED_RNE_UPLOAD_TYPES.includes(file.type)) {
              saveBtn.disabled = false;
              saveBtn.innerHTML = originalSaveHtml;
              await openIosSwal({ title: 'Adjunto inválido', html: '<p>Permitido: PDF o imagen.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
              return;
            }
            if (file && file.size > MAX_UPLOAD_SIZE_BYTES) {
              saveBtn.disabled = false;
              saveBtn.innerHTML = originalSaveHtml;
              await openIosSwal({ title: 'Adjunto muy pesado', html: '<p>El adjunto RNE supera 5MB.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
              return;
            }
            if (photoFile && !ALLOWED_UPLOAD_TYPES.includes(photoFile.type)) {
              saveBtn.disabled = false;
              saveBtn.innerHTML = originalSaveHtml;
              await openIosSwal({ title: 'Foto inválida', html: '<p>La foto de perfil debe ser JPG, PNG, WEBP o GIF.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
              return;
            }
            if (photoFile && photoFile.size > MAX_UPLOAD_SIZE_BYTES) {
              saveBtn.disabled = false;
              saveBtn.innerHTML = originalSaveHtml;
              await openIosSwal({ title: 'Foto muy pesada', html: '<p>La foto de perfil supera 5MB.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
              return;
            }

            try {
              let attachmentUrl = nonFoodCategory ? '' : normalizeValue(currentRne.attachmentUrl);
              let attachmentType = nonFoodCategory ? '' : normalizeValue(currentRne.attachmentType);
              let photoUrl = normalizeValue(provider.photoUrl);
              const history = Array.isArray(currentRne.history) ? [...currentRne.history] : [];
              if (file) {
                if (normalizeValue(currentRne.attachmentUrl) || normalizeValue(currentRne.number)) {
                  history.unshift({ ...buildProviderRneHistoryEntry(currentRne), validFrom: normalizeValue(currentRne.validFrom), replacedAt: Date.now() });
                }
                loadingNode?.classList.remove('d-none');
                attachmentUrl = await uploadImageToStorage(file, 'inventario/proveedores/rne');
                attachmentType = file.type;
                loadingNode?.classList.add('d-none');
              }
              if (photoFile) {
                if (avatarNode) {
                  avatarNode.innerHTML = '<span class="produccion-company-logo-loading"><sl-spinner class="meta-spinner produccion-company-logo-spinner" aria-label="Subiendo foto"></sl-spinner></span>';
                }
                photoUrl = await uploadImageToStorage(photoFile, 'inventario/proveedores/avatar');
              }

              const nextProvider = {
                id: provider.id,
                name,
                email,
                phone,
                photoUrl,
                nonFoodCategory,
                createdAt: Number(provider.createdAt || Date.now()),
                listado: readListadoEditor(provider),
                rne: {
                  ...getDefaultProviderRne(),
                  ...currentRne,
                  number: nonFoodCategory ? '' : number,
                  expiryDate,
                  infiniteExpiry,
                  observations: nonFoodCategory ? '' : observations,
                  attachmentUrl: nonFoodCategory ? '' : attachmentUrl,
                  attachmentType: nonFoodCategory ? '' : attachmentType,
                  validFrom: normalizeValue(currentRne.validFrom) || getArgentinaIsoDate(),
                  history,
                  updatedAt: Date.now()
                }
              };
              saveProviderInConfig(nextProvider);
              await persistInventario({ configOnly: true });
              ui.setMode('list');
            } catch (error) {
              saveBtn.disabled = false;
              saveBtn.innerHTML = originalSaveHtml;
              loadingNode?.classList.add('d-none');
              await openIosSwal({ title: 'No se pudo guardar', html: '<p>Ocurrió un error al guardar el proveedor. Intentá nuevamente.</p>', icon: 'error', confirmButtonText: 'Entendido' });
            }
            return;
          }

          const photoViewBtn = event.target.closest('[data-provider-photo-view]');
          if (photoViewBtn) {
            const provider = findProviderById(photoViewBtn.dataset.providerPhotoView || '');
            const photoUrl = sanitizeImageUrl(provider?.photoUrl);
            if (!photoUrl) return;
            await openAttachmentViewer([{ invoiceImageUrls: [photoUrl] }], 0, `Foto proveedor · ${provider.name}`);
            return;
          }

          const viewBtn = event.target.closest('[data-provider-rne-view]');
          if (viewBtn) {
            const provider = findProviderById(viewBtn.dataset.providerRneView || '');
            const attachment = normalizeValue(provider?.rne?.attachmentUrl);
            if (!attachment) return;
            await openAttachmentViewer([{ invoiceImageUrls: [attachment] }], 0, `RNE · ${provider.name}`);
            return;
          }

          const historyViewBtn = event.target.closest('[data-provider-rne-history-view]');
          if (historyViewBtn) {
            const [provId, index] = String(historyViewBtn.dataset.providerRneHistoryView || '').split('|');
            const selected = findProviderById(provId);
            const item = Array.isArray(selected?.rne?.history) ? selected.rne.history[Number(index)] : null;
            const attachment = normalizeValue(item?.attachmentUrl);
            if (!attachment) return;
            await openAttachmentViewer([{ invoiceImageUrls: [attachment] }], 0, `Historial RNE #${Number(index) + 1}`);
            return;
          }

          const historyDeleteBtn = event.target.closest('[data-provider-rne-history-delete]');
          if (historyDeleteBtn) {
            const [provId, indexRaw] = String(historyDeleteBtn.dataset.providerRneHistoryDelete || '').split('|');
            const index = Number(indexRaw);
            const selected = findProviderById(provId);
            if (!selected) return;
            const ok = await requestDeleteConfirmation({
              title: 'Borrar versión del historial',
              text: `<strong>${escapeHtml(selected.name)}</strong>: se eliminará solo esta versión de historial.`,
              subtext: 'El RNE actual no será modificado.'
            });
            if (!ok) return;
            const nextHistory = Array.isArray(selected.rne?.history) ? [...selected.rne.history] : [];
            if (index < 0 || index >= nextHistory.length) return;
            nextHistory.splice(index, 1);
            selected.rne = { ...getDefaultProviderRne(), ...safeObject(selected.rne), history: nextHistory };
            saveProviderInConfig(selected);
            await persistInventario({ configOnly: true });
            rerenderPreservingScroll();
            return;
          }

          const deleteBtn = event.target.closest('[data-provider-rne-delete]');
          if (deleteBtn) {
            const provider = findProviderById(deleteBtn.dataset.providerRneDelete || '');
            if (!provider) return;
            const ok = await requestDeleteConfirmation({
              title: 'Borrar RNE actual del proveedor',
              text: `<strong>${escapeHtml(provider.name)}</strong>: se eliminará solo el RNE actual.`,
              subtext: 'El historial se conserva para trazabilidad y podés restaurar/cargar un nuevo RNE.'
            });
            if (!ok) return;
            provider.rne = {
              ...getDefaultProviderRne(),
              ...safeObject(provider.rne),
              number: '',
              expiryDate: '',
              observations: '',
              attachmentUrl: '',
              attachmentType: '',
              validFrom: '',
              updatedAt: Date.now()
            };
            saveProviderInConfig(provider);
            await persistInventario({ configOnly: true });
            rerender();
          }
        });

        root.addEventListener('change', async (event) => {
          const input = event.target.closest('#inventarioProviderImportExcelInput');
          if (!input) return;
          const file = input.files?.[0];
          input.value = '';
          if (!file) return;
          const importBtn = root.querySelector('#inventarioProviderImportExcelBtn');
          const withSpinner = async () => {
            if (!importBtn) return;
            const icon = importBtn.querySelector('i');
            importBtn.disabled = true;
            if (icon) icon.className = 'fa-solid fa-spinner fa-spin';
            try {
              await window.ljLib?.('exceljs');
              if (!window.ExcelJS) {
                await openIosSwal({ title: 'Excel no disponible', html: '<p>No se pudo cargar la librería ExcelJS.</p>', icon: 'error', confirmButtonText: 'Entendido' });
                return;
              }
              const wb = new window.ExcelJS.Workbook();
              const buffer = await file.arrayBuffer();
              await wb.xlsx.load(buffer);
              const ws = wb.worksheets[0];
              if (!ws) {
                await openIosSwal({ title: 'Archivo inválido', html: '<p>El Excel no contiene hojas.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
                return;
              }
              const errors = [];
              const providersByName = new Map(sortedProviders().map((provider) => [normalizeUpper(provider.name), provider]));
              const firstRow = ws.getRow(3);
              const normalizeHeader = (value) => normalizeUpper(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
              const headerMap = {};
              firstRow.eachCell((cell, colNumber) => {
                const token = normalizeHeader(cell.text);
                if (token.includes('PROVEEDOR')) headerMap.provider = colNumber;
                if (token === 'RNE' || token.includes('REGISTRO')) headerMap.rne = colNumber;
                if (token.includes('VENC') || token.includes('CADUC')) headerMap.expiry = colNumber;
                if (token.includes('OBSERV')) headerMap.observations = colNumber;
              });
              if (!headerMap.provider || !headerMap.rne || !headerMap.expiry) {
                await openIosSwal({ title: 'Formato incorrecto', html: '<p>Usá la plantilla descargada desde "Descargar Excel".</p>', icon: 'warning', confirmButtonText: 'Entendido' });
                return;
              }
              let updated = 0;
              let created = 0;
              for (let rowIndex = 4; rowIndex <= ws.rowCount; rowIndex += 1) {
                const row = ws.getRow(rowIndex);
                const name = normalizeUpper(row.getCell(headerMap.provider).text);
                const rneToken = normalizeValue(row.getCell(headerMap.rne).text);
                const expiryCell = row.getCell(headerMap.expiry).value;
                const expiryText = normalizeValue(row.getCell(headerMap.expiry).text);
                const observations = headerMap.observations ? normalizeValue(row.getCell(headerMap.observations).text) : '';
                if (!name && !rneToken && !expiryText && !observations) continue;
                if (!name) {
                  errors.push(`Fila ${rowIndex}: proveedor vacío.`);
                  continue;
                }
                let provider = providersByName.get(name);
                if (!provider) {
                  provider = createProviderWithName(name);
                  providersByName.set(name, provider);
                  created += 1;
                }
                const noRequire = normalizeUpper(rneToken) === 'NO REQUIERE' || normalizeUpper(expiryText) === 'NO REQUIERE';
                const normalizedRne = noRequire ? '' : normalizeValue(rneToken);
                const expiryIso = parseExcelDateToIso(expiryCell);
                if (!noRequire && expiryText && !expiryIso) {
                  errors.push(`Fila ${rowIndex} (${provider.name}): vencimiento inválido.`);
                  continue;
                }
                provider.nonFoodCategory = Boolean(noRequire);
                provider.rne = {
                  ...getDefaultProviderRne(),
                  ...safeObject(provider.rne),
                  number: normalizedRne,
                  expiryDate: noRequire ? '' : expiryIso,
                  infiniteExpiry: noRequire ? false : !expiryIso,
                  observations: noRequire ? '' : observations,
                  attachmentUrl: noRequire ? '' : normalizeValue(provider.rne?.attachmentUrl),
                  attachmentType: noRequire ? '' : normalizeValue(provider.rne?.attachmentType),
                  validFrom: noRequire ? '' : normalizeValue(provider.rne?.validFrom),
                  updatedAt: Date.now()
                };
                saveProviderInConfig(provider);
                updated += 1;
              }
              if (updated > 0) {
                await persistInventario({ configOnly: true });
                rerenderPreservingScroll();
                renderProviderRneAlert();
              }
              if (errors.length) {
                const details = errors.slice(0, 30).map((error) => `<li>${escapeHtml(error)}</li>`).join('');
                await openIosSwal({
                  title: updated ? 'Importación parcial' : 'No se pudo importar',
                  html: `<p>Se procesaron <strong>${updated}</strong> proveedor(es).${created ? ` Se crearon <strong>${created}</strong> nuevo(s).` : ''}</p><p>Errores detectados: <strong>${errors.length}</strong>.</p><ul style="text-align:left;max-height:240px;overflow:auto;">${details}</ul>`,
                  icon: updated ? 'warning' : 'error',
                  confirmButtonText: 'Entendido'
                });
                return;
              }
              await openIosSwal({ title: 'Importación completada', html: `<p>Se procesaron <strong>${updated}</strong> proveedor(es).${created ? ` Se crearon <strong>${created}</strong> nuevo(s).` : ''}</p>`, icon: 'success', confirmButtonText: 'Entendido' });
            } catch (error) {
              await openIosSwal({ title: 'No se pudo importar', html: '<p>El archivo Excel tiene errores o está dañado.</p>', icon: 'error', confirmButtonText: 'Entendido' });
            } finally {
              importBtn.disabled = false;
              const icon = importBtn.querySelector('i');
              if (icon) icon.className = 'fa-solid fa-file-arrow-up';
            }
          };
          await withSpinner();
        });

        rerender();
      }
    });

    if (result.isConfirmed) {
      renderProviderRneAlert();
    }
  };


  const onListClick = async (event) => {
    const selectBtn = event.target.closest('[data-inv-select]');
    if (selectBtn) {
      selectInvItem(selectBtn.dataset.invSelect, { openDetail: true });
      return;
    }
    if (event.target.closest('[data-inv-detail-back]')) {
      setInvDetailOpen(false);
      const id = state.invSelectedId;
      requestAnimationFrame(() => invListNode()?.querySelector(`[data-inv-select="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' }));
      return;
    }

    const searchAllBtn = event.target.closest('[data-inv-search-all]');
    if (searchAllBtn) {
      state.activeFamilyId = 'all';
      state.activeStockStatus = 'all';
      renderFamilies();
      renderStatusFilters();
      renderList();
      return;
    }

    const statusBtn = event.target.closest('[data-inv-status-filter]');
    if (statusBtn) {
      state.activeStockStatus = statusBtn.dataset.invStatusFilter;
      state.search = '';
      if (nodes.searchInput) nodes.searchInput.value = '';
      renderStatusFilters();
      renderList();
      return;
    }

    const autoEgresoBtn = event.target.closest('[data-inv-auto-egreso-filter]');
    if (autoEgresoBtn) {
      state.activeAutoEgresoFilter = autoEgresoBtn.dataset.invAutoEgresoFilter;
      renderAutoEgresoFilters();
      renderList();
      return;
    }

    if (event.target.closest('[data-inv-families-toggle]')) {
      state.familiesCollapsed = !state.familiesCollapsed;
      try { localStorage.setItem('inventario_families_collapsed', state.familiesCollapsed ? '1' : '0'); } catch (_) {}
      renderFamilies();
      return;
    }

    const familyBtn = event.target.closest('[data-inv-family-filter]');
    if (familyBtn) {
      state.activeFamilyId = familyBtn.dataset.invFamilyFilter;
      state.search = '';
      if (nodes.searchInput) nodes.searchInput.value = '';
      renderFamilies();
      renderStatusFilters();
      renderList();
      return;
    }

    const editorBtn = event.target.closest('[data-inventario-open-editor]');
    if (editorBtn) {
      state.tablePage = 1;
      state.tableSearch = '';
      await ensureInventoryRecordDetail(editorBtn.dataset.inventarioOpenEditor);
      renderEditor(editorBtn.dataset.inventarioOpenEditor);
      return;
    }

    const batchBtn = event.target.closest('[data-preparar-batch]');
    if (batchBtn && window.laJamoneraBatchAdobo) {
      const id = batchBtn.dataset.prepararBatch;
      const hecho = await window.laJamoneraBatchAdobo.abrirPreparar(id, { nombre: state.ingredientes[id]?.name || '' });
      if (hecho) { await reloadEditorData(id); renderList(); }
      return;
    }

    const thresholdBtn = event.target.closest('[data-inventario-config-item]');
    if (thresholdBtn) {
      await openProductThresholdConfig(thresholdBtn.dataset.inventarioConfigItem);
      return;
    }

    // Resolver lotes vencidos directamente desde la card.
    const resolveExpiredBtn = event.target.closest('[data-inventario-resolve-expired]');
    if (resolveExpiredBtn) {
      const ingredientId = normalizeValue(resolveExpiredBtn.dataset.inventarioResolveExpired);
      // El record en la lista puede venir "lite" (sin entries). Forzamos la
      // carga del detalle completo antes de resolver para que persistInventario
      // tenga los entries reales y pueda crear los movimientos correspondientes.
      await ensureInventoryRecordDetail(ingredientId);
      const record = getRecord(ingredientId);
      const expired = getExpiredEntries(record);
      if (!expired.length) return;
      const resolutionType = await askInventoryExpiryResolutionType(expired.length);
      if (!resolutionType) return;
      const ingredient = state.ingredientes[ingredientId] || {};
      // Adaptamos las filas al shape esperado por resolveInventoryExpiryRows.
      const rows = expired.map((row) => ({
        ingredientId,
        ingredientName: capitalize(ingredient.name || ''),
        entryId: row.entryId,
        availableKg: convertToKg(row.qty, row.unit),
        expired: true,
        diffDays: row.diffDays
      }));
      const resolved = await resolveInventoryExpiryRows(rows, resolutionType);
      if (resolved > 0) {
        renderList();
        renderInventoryExpiryAlert?.();
      }
      return;
    }
  };


  const setPeriodMode = (enabled) => {
    state.periodMode = enabled;
    nodes.searchInput?.closest('.inventario-toolbar')?.classList.toggle('d-none', enabled);
    if (nodes.families) {
      nodes.families.classList.toggle('d-none', enabled);
      nodes.families.hidden = enabled;
      if (enabled) {
        nodes.families.innerHTML = '';
        nodes.families.setAttribute('aria-hidden', 'true');
      } else {
        nodes.families.removeAttribute('aria-hidden');
      }
    }
    nodes.statusFilters?.classList.toggle('d-none', enabled);
    nodes.list?.classList.toggle('d-none', enabled);
    nodes.periodView?.classList.toggle('d-none', !enabled);
    if (enabled) {
      nodes.providersRneAlert?.classList.add('d-none');
      nodes.expiryAlert?.classList.add('d-none');
      nodes.globalClearBtn?.classList.toggle('d-none', !state.dashboardDateRange);
      return;
    }
    renderProviderRneAlert();
    renderInventoryExpiryAlert();
  };

  // Falla de carga: se avisa y se ofrece reintentar (antes se mostraba todo el inventario en cero, sin aviso).
  const showLoadError = (failed) => {
    const text = nodes.empty?.querySelector('.ingredientes-empty-text');
    const createBtn = nodes.empty?.querySelector('#inventarioCreateIngredientBtn');
    let retryBtn = nodes.empty?.querySelector('[data-inventario-retry]');
    if (!text) return;
    if (!text.dataset.defaultText) text.dataset.defaultText = text.textContent;
    if (failed && !retryBtn) {
      retryBtn = document.createElement('sl-button');
      retryBtn.setAttribute('variant', 'default');
      retryBtn.setAttribute('type', 'button');
      retryBtn.setAttribute('data-inventario-retry', '');
      retryBtn.textContent = 'Reintentar';
      retryBtn.addEventListener('click', () => {
        window.dbLaJamoneraRest?.clearCache?.('/inventario_index');
        loadInventario();
      });
      nodes.empty.appendChild(retryBtn);
    }
    text.textContent = failed ? 'No se pudo cargar el inventario. Revisá la conexión y reintentá.' : text.dataset.defaultText;
    createBtn?.classList.toggle('d-none', Boolean(failed));
    retryBtn?.classList.toggle('d-none', !failed);
    if (failed) setStateView('empty');
  };

  const loadInventario = async () => {
    setStateView('loading');
    syncIaSwitch();
    try {
      await loadData();
      showLoadError(state.loadFailed);
      if (state.loadFailed) return;
      if (!Object.keys(state.ingredientes).length) {
        renderProviderRneAlert();
        setStateView('empty');
        return;
      }
      setStateView('list');
      setPeriodMode(false);
      // Un pedido explícito (Ingredientes → Ingresar stock) gana sobre el borrador que quedó abierto.
      const explicitOpen = state.pendingOpen?.ingredientId && state.ingredientes[state.pendingOpen.ingredientId];
      if (!explicitOpen && state.resumeEditor?.ingredientId && state.ingredientes[state.resumeEditor.ingredientId]) {
        await ensureInventoryRecordDetail(state.resumeEditor.ingredientId);
        renderEditor(state.resumeEditor.ingredientId, state.resumeEditor.draft || null);
      } else {
        const pending = state.pendingOpen;
        state.pendingOpen = null;
        if (pending?.ingredientId && state.ingredientes[pending.ingredientId]) {
          state.activeFamilyId = 'all';
          state.activeStockStatus = 'all';
          state.invSelectedId = pending.ingredientId;
        }
        renderFamilies();
        renderStatusFilters();
        renderList();
        if (pending?.ingredientId && state.ingredientes[pending.ingredientId]) {
          selectInvItem(pending.ingredientId, { openDetail: true });
          invListNode()?.querySelector(`[data-inv-select="${CSS.escape(pending.ingredientId)}"]`)?.scrollIntoView({ block: 'center' });
          if (pending.editor) {
            await ensureInventoryRecordDetail(pending.ingredientId);
            const sameDraft = state.resumeEditor?.ingredientId === pending.ingredientId ? state.resumeEditor.draft : null;
            renderEditor(pending.ingredientId, sameDraft || null);
          }
        }
        alignScrollActionsToRight(document);
      }
      if (window.flatpickr && nodes.globalRange) {
        const locale = window.flatpickr.l10ns?.es || undefined;
        const dayMapGlobal = getDaySummaryMap(getGlobalFilteredEntries(true));
        disableCalendarSuggestions(nodes.globalRange);
        window.flatpickr(nodes.globalRange, {
          locale,
          mode: 'range',
          dateFormat: 'Y-m-d',
          allowInput: false,
          defaultDate: getDefaultRangeDates(state.dashboardDateRange),
          onDayCreate: (_dObj, _dStr, fp, dayElem) => {
            const date = dayElem.dateObj ? getArgentinaIsoDate(dayElem.dateObj) : '';
            const summary = dayMapGlobal[date];
            if (summary && (summary.kg || summary.units)) {
              const bubble = document.createElement('span');
              const hasKg = summary.kg > 0.0001;
              const hasUnits = summary.units > 0.0001;
              bubble.className = `inventario-day-kg ${hasKg && hasUnits ? 'is-mixed' : ''}`;
              bubble.style.top = (Number(dayElem.dateObj?.getDate() || 0) % 2 === 0) ? '-2px' : 'auto';
              bubble.style.bottom = (Number(dayElem.dateObj?.getDate() || 0) % 2 === 0) ? 'auto' : '-2px';
              bubble.textContent = hasKg && hasUnits
                ? `${Number(summary.kg || 0).toFixed(0)}kg + ${Number(summary.units || 0).toFixed(0)}u.`
                : hasKg
                  ? `${Number(summary.kg || 0).toFixed(2)}kg`
                  : `${Number(summary.units || 0).toFixed(0)}u.`;
              dayElem.appendChild(bubble);
            }
          },
          onClose: (_selectedDates, _dateStr, instance) => {
            const from = instance.selectedDates[0] ? getArgentinaIsoDate(instance.selectedDates[0]) : '';
            const to = instance.selectedDates[1] ? getArgentinaIsoDate(instance.selectedDates[1]) : '';
            nodes.globalRange.value = from && to ? `${from} a ${to}` : from;
          }
        });
      }
    } catch (error) {
      console.error('[Inventario] Error en loadInventario:', error);
      setStateView('empty');
      renderProviderRneAlert();
    }
  };

  nodes.searchInput?.addEventListener('input', (event) => {
    state.search = normalizeLower(event.target.value);
    if (state.searchRenderTimer) {
      clearTimeout(state.searchRenderTimer);
    }
    state.searchRenderTimer = setTimeout(() => {
      state.searchRenderTimer = null;
      // Re-render de familias para que se colapse / expanda según haya búsqueda.
      renderFamilies();
      renderList();
    }, 120); // espera breve: no redibujar ~250 filas con imágenes en cada tecla
  });
  nodes.list?.addEventListener('click', onListClick);
  nodes.families?.addEventListener('click', onListClick);
  // Filtro de familia (sl-select en la barra).
  nodes.families?.addEventListener('change', (event) => {
    const select = event.target.closest?.('[data-inv-family-select]');
    if (!select) return;
    const value = (window.ljSelectValue ? window.ljSelectValue(select) : select.value) || 'all';
    if (value === state.activeFamilyId) return;
    state.activeFamilyId = value;
    renderStatusFilters();
    renderList();
  });
  // Teclado en la lista: flechas cambian la selección (listbox con roving tabindex).
  nodes.list?.addEventListener('keydown', (event) => {
    const row = event.target.closest?.('[data-inv-select]');
    if (!row || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const rows = [...invListNode().querySelectorAll('[data-inv-select]')];
    const index = rows.indexOf(row);
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 : Math.max(0, Math.min(rows.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)));
    event.preventDefault();
    selectInvItem(rows[nextIndex].dataset.invSelect, { focus: true });
  });
  nodes.statusFilters?.addEventListener('click', onListClick);
  nodes.list?.addEventListener('scroll', updateListScrollHint);
  nodes.configBtn?.addEventListener('click', openGlobalConfig);
  nodes.providersRneBtn?.addEventListener('click', openProvidersRneManager);

  // Switch general del autoegreso con IA (/auto-egresos/estado). Lo ven todos; lo cambia sólo un admin, con confirmación.
  const iaSwitch = document.getElementById('inventarioIaAutoEgresoSwitch');
  const syncIaSwitch = async () => {
    if (!iaSwitch || !window.laJamoneraProxy) return;
    try {
      // Se consulta al abrir Inventario, con la sesión ya recuperada. Antes corría al cargar la página, cuando
      // todavía no había usuario: fallaba siempre («usuario no autenticado») y el switch quedaba apagado y gris.
      await window.laJamoneraReady;
      const [estado, me] = await Promise.all([
        window.laJamoneraProxy.getJson('/auto-egresos/estado').then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
        // Los permisos ya los pidió JS/data/authz.js (/me): no hace falta otro pedido.
        Promise.resolve(window.LJMe).then((value) => value || {}, () => ({}))
      ]);
      iaSwitch.checked = Boolean(estado.enabled);
      iaSwitch.disabled = !me.admin;
      iaSwitch.title = estado.enabled
        ? 'Autoegreso con IA prendido. La materia prima de producción nunca baja por IA.'
        : `Autoegreso con IA apagado${estado.motivo ? ` · ${estado.motivo}` : ''}`;
    } catch (error) {
      console.warn('[Inventario] estado del autoegreso', error);
    }
  };
  iaSwitch?.addEventListener('sl-change', async () => {
    const quiere = iaSwitch.checked;
    const ok = await openIosSwal({
      title: quiere ? '¿Prender el autoegreso con IA?' : '¿Apagar el autoegreso con IA?',
      html: quiere
        ? '<p>La IA vuelve a bajar stock todos los días según la rotación de cada producto y a resolver vencidos como venta en mostrador.</p><p>La materia prima de producción no baja nunca por IA, aunque esté vencida.</p>'
        : '<p>La IA deja de bajar stock y de resolver vencidos hasta que lo vuelvas a prender.</p>',
      icon: 'question', showCancelButton: true, confirmButtonText: quiere ? 'Prender' : 'Apagar', cancelButtonText: 'Cancelar'
    });
    if (!ok?.isConfirmed) { iaSwitch.checked = !quiere; return; }
    iaSwitch.disabled = true;
    try {
      const r = await window.laJamoneraProxy.postJson('/auto-egresos/estado', { enabled: quiere, motivo: quiere ? '' : 'Apagado desde Inventario' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    } catch (error) {
      iaSwitch.checked = !quiere;
      await openIosSwal({ title: 'No se pudo cambiar', html: '<p>No se pudo cambiar el autoegreso. Probá de nuevo.</p>', icon: 'error', confirmButtonText: 'Entendido' });
    } finally {
      await syncIaSwitch();
    }
  });
  nodes.weeklyConfigBtn?.addEventListener('click', openWeeklyConfigManager);
  nodes.createIngredientBtn?.addEventListener('click', openCreateIngredient);
  nodes.toolbarCreateBtn?.addEventListener('click', openCreateIngredient);
  nodes.backBtn?.addEventListener('click', async () => {
    const prevSelected = state.selectedIngredientId;
    await runWithBackSpinner(async () => {
      await backToList();
      if (state.view !== 'list') return;
      await loadData();
      renderFamilies();
      renderStatusFilters();
      if (prevSelected && state.ingredientes[prevSelected]) {
        state.selectedIngredientId = prevSelected;
      }
      renderList();
    });
  });
  nodes.editorForm?.addEventListener('submit', saveEntry);

  nodes.openPeriodFilterBtn?.addEventListener('click', async () => {
    state.globalTablePage = 1;
    setPeriodMode(true);
    nodes.globalLoading?.classList.remove('d-none');
    await ensurePeriodLotsLoaded();
    nodes.globalLoading?.classList.add('d-none');
    renderGlobalPeriodTable();
  });
  nodes.periodBackBtn?.addEventListener('click', async () => {
    await runWithBackSpinner(async () => {
      await loadData();
      setPeriodMode(false);
      renderFamilies();
      renderStatusFilters();
      renderList();
    });
  });
  nodes.globalApplyBtn?.addEventListener('click', async () => {
    state.dashboardDateRange = normalizeValue(nodes.globalRange?.value);
    nodes.globalClearBtn?.classList.toggle('d-none', !state.dashboardDateRange);
    state.globalTablePage = 1;
    nodes.globalLoading?.classList.remove('d-none');
    nodes.globalTableWrap?.classList.add('d-none');
    if (!state.periodLots) await ensurePeriodLotsLoaded();
    renderGlobalPeriodTable();
    nodes.globalLoading?.classList.add('d-none');
    nodes.globalTableWrap?.classList.remove('d-none');
  });
  nodes.globalClearBtn?.addEventListener('click', () => {
    state.dashboardDateRange = '';
    if (nodes.globalRange) nodes.globalRange.value = '';
    state.globalTablePage = 1;
    nodes.globalClearBtn?.classList.add('d-none');
    renderGlobalPeriodTable();
  });

  nodes.globalExpandBtn?.addEventListener('click', async () => {
    await ensureFullInventoryLoaded();
    const rows = getGlobalFilteredEntries();
    const collapseMap = { ...state.globalEntryCollapse };
    let expandedPage = 1;

    const renderExpandedRows = (rowsPage) => rowsPage.length ? rowsPage.map((row, index) => {
      const traceRows = getEntryTraceRows(row);
      const isCollapsed = collapseMap[row.entryId] !== false;
      const expiryMeta = getEntryExpiryMeta(row);
      const isExpiredAvailable = expiryMeta.isExpired;
      const resolutionMeta = getEntryResolutionMeta(row);
      const resolutionLabel = resolutionMeta.badge;
      const resolutionRow = getEntryResolutionRowData(row);
      const expiredQtyClass = isExpiredAvailable ? 'inventario-expired-strike' : '';
      const traceHtml = (!isCollapsed && traceRows.length)
        ? traceRows.map((trace) => `<tr class="${getTraceRowClass(trace)}"><td><div class="inventario-trace-main"><img src="./IMG/Octicons-git-merge.svg" alt="merge" class="inventario-trace-icon">${escapeHtml(formatDateTime(trace.createdAt))}</div></td><td>${escapeHtml(row.ingredientName)}</td><td class="is-num inventario-trace-kilos">-${trace.displayAmount || formatUsageAmount(trace.kilosUsed)}</td><td>${getTraceTypeLabelHtml(trace)}</td><td>${escapeHtml(trace.ingredientLot)}</td><td>${escapeHtml((trace.internalUse || isAutoGeneratedCounterTrace(trace)) ? row.provider : trace.productionId)}</td><td>${traceActionHtml(trace)}</td></tr>`).join('') : '';
      const resolutionHtml = (!isCollapsed && resolutionRow) ? `<tr class="inventario-resolution-row"><td><div class="inventario-trace-main"><img src="./IMG/Octicons-git-merge.svg" alt="merge" class="inventario-trace-icon">${escapeHtml(formatDateTime(resolutionRow.at))}</div></td><td>${escapeHtml(row.ingredientName)}</td><td class="is-num inventario-trace-kilos">-${resolutionRow.resolvedKg.toFixed(2)} kilos<br><span class="inventario-available-line is-zero">disp. ${resolutionRow.availableKg.toFixed(3)} kg</span></td><td><span class="inventario-resolution-badge">${escapeHtml(resolutionRow.badge)}</span></td><td>${escapeHtml(row.invoiceNumber)}</td><td class="inventario-provider-cell">${escapeHtml(row.provider)}</td><td><span class="recetas-tag tone-neu">Sin trazabilidad</span></td></tr>` : '';
      return `<tr class="inventario-row-tone ${isExpiredAvailable ? 'is-expired-row' : ''} ${resolutionLabel ? 'is-resolution-row' : ''} ${index % 2 === 0 ? 'is-even-row' : 'is-odd-row'}"><td>${escapeHtml(row.entryDateTime)}${getExpiryBadgeHtml(row) ? `<br><small>${getExpiryBadgeHtml(row)}</small>` : ''}</td><td>${escapeHtml(row.ingredientName)}</td><td><span class="${expiredQtyClass}">${row.qty.toFixed(2)} ${escapeHtml(row.unit)}</span></td><td><span class="${expiredQtyClass}">${row.qty.toFixed(2)} ${escapeHtml(row.unit)}</span><br><span class="inventario-available-line ${Number(row.availableQty || 0) <= 0 ? 'is-zero' : ''} ${expiredQtyClass}">disp. ${Number(row.availableQty || 0).toFixed(2)} ${escapeHtml(getMeasureAbbr(row.unit || ''))}${row.packageQty ? ` x${row.packageQty}` : ''}</span></td><td>${escapeHtml(row.invoiceNumber)}</td><td class="inventario-provider-cell">${escapeHtml(row.provider)}</td><td><div class="inventario-entry-actions">${(traceRows.length || resolutionRow) ? `<sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-icon-only-btn" data-expand-toggle-collapse="${row.entryId}" aria-label="Ver detalle" title="Ver detalle"><i class="fa-solid ${isCollapsed ? 'fa-chevron-down' : 'fa-chevron-up'}"></i></sl-button>` : ''}${buildExpandedImageCell(row.invoiceImageUrls)}</div></td></tr>${resolutionHtml}${traceHtml}`;
    }).join('') : '<tr><td colspan="7" class="text-center">Sin ingresos en ese rango.</td></tr>';

    const renderExpandedContent = (popup) => {
      const canCollapse = rows.some((row) => hasEntryDetailRows(row) && collapseMap[row.entryId] === false);
      const canExpand = rows.some((row) => hasEntryDetailRows(row) && collapseMap[row.entryId] !== false);
      const host = popup.querySelector('#inventarioExpandedGlobalHost');
      if (!host) return;
      const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
      expandedPage = Math.min(Math.max(1, expandedPage), pages);
      const start = (expandedPage - 1) * PAGE_SIZE;
      const pageRows = rows.slice(start, start + PAGE_SIZE);
      host.innerHTML = `<div class="inventario-print-row mb-2 inventario-trace-toolbar toolbar-scroll-x"><sl-button variant="default" size="small" type="button" class="inventario-threshold-btn" id="inventarioExpandedCollapseAllRowsBtn" ${canCollapse ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-compress"></i><span>Colapsar todo</span></sl-button><sl-button variant="default" size="small" type="button" class="inventario-threshold-btn" id="inventarioExpandedExpandAllRowsBtn" ${canExpand ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-expand"></i><span>Descolapsar todo</span></sl-button></div><div class="table-responsive inventario-table-compact-wrap"><table class="table recipe-table inventario-table-compact mb-0"><thead><tr><th>Fecha y hora</th><th>Producto</th><th class="is-num">Cantidad</th><th>Detalle</th><th>N° factura</th><th>Proveedor</th><th>Imagen / Acción</th></tr></thead><tbody>${renderExpandedRows(pageRows)}</tbody></table></div><div class="inventario-pagination enhanced"><sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-expanded-global-page="prev" ${expandedPage <= 1 ? 'disabled' : ''} aria-label="Página anterior" title="Página anterior"><i class="fa-solid fa-chevron-left"></i></sl-button><span>Página ${expandedPage} de ${pages}</span><sl-button variant="default" size="small" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-expanded-global-page="next" ${expandedPage >= pages ? 'disabled' : ''} aria-label="Página siguiente"><i class="fa-solid fa-chevron-right"></i></sl-button></div>`;
    };

    await openIosSwal({
      ljModal: true,
      title: 'Ingresos por periodo • La Jamonera',
      html: '<div id="inventarioExpandedGlobalHost" class="inventario-expand-wrap"></div>',
      width: '92vw',
      confirmButtonText: 'Cerrar',
      didOpen: (popup) => {
        renderExpandedContent(popup);
        popup.addEventListener('click', async (event) => {
          const toggleBtn = event.target.closest('[data-expand-toggle-collapse]');
          if (toggleBtn) {
            collapseMap[toggleBtn.dataset.expandToggleCollapse] = collapseMap[toggleBtn.dataset.expandToggleCollapse] === false;
            renderExpandedContent(popup);
            return;
          }
          if (event.target.closest('#inventarioExpandedCollapseAllRowsBtn')) {
            rows.forEach((row) => {
              if (hasEntryDetailRows(row)) collapseMap[row.entryId] = true;
            });
            renderExpandedContent(popup);
            return;
          }
          if (event.target.closest('#inventarioExpandedExpandAllRowsBtn')) {
            rows.forEach((row) => {
              if (hasEntryDetailRows(row)) collapseMap[row.entryId] = false;
            });
            renderExpandedContent(popup);
            return;
          }
          const globalPageBtn = event.target.closest('[data-expanded-global-page]');
          if (globalPageBtn) {
            expandedPage += globalPageBtn.dataset.expandedGlobalPage === 'next' ? 1 : -1;
            renderExpandedContent(popup);
            return;
          }
          const traceBtn = event.target.closest('[data-open-production-trace]');
          if (traceBtn) {
            const productionId = normalizeValue(traceBtn.dataset.openProductionTrace);
            if (productionId) await window.laJamoneraProduccionAPI?.openTraceabilityById?.(productionId);
            return;
          }
          const imageBtn = event.target.closest('.js-open-expanded-image');
          if (!imageBtn) return;
          try {
            const urls = JSON.parse(decodeURIComponent(imageBtn.dataset.images || '[]'));
            if (Array.isArray(urls) && urls.length) {
              await openAttachmentViewer([{ invoiceImageUrls: urls }], 0, 'Imagen del ingreso');
            }
          } catch (error) {
          }
        });
      },
      customClass: {
        popup: 'ios-alert inventario-expand-alert',
        confirmButton: 'ios-btn-secondary'
      }
    });
  });

  nodes.globalPrintBtn?.addEventListener('click', async () => {
    await ensureFullInventoryLoaded();
    const forcedRange = await askRequiredRangeForIngresosSheet({
      title: 'Rango obligatorio para imprimir',
      description: 'Seleccioná el rango de ingresos que querés imprimir con sus adjuntos.'
    });
    if (!forcedRange) return;
    state.dashboardDateRange = `${forcedRange.from} a ${forcedRange.to}`;
    if (nodes.globalRange) nodes.globalRange.value = state.dashboardDateRange;
    nodes.globalClearBtn?.classList.toggle('d-none', !state.dashboardDateRange);
    state.globalTablePage = 1;
    renderGlobalPeriodTable();
    await openPrintGlobalPeriod(getGlobalFilteredEntries());
  });
  nodes.globalSheetBtn?.addEventListener('click', async () => {
    // Carga sólo los lotes livianos y los encargados, con un aviso de avance mientras tanto.
    await openIngresosWeeklySheet();
  });
  nodes.globalExcelBtn?.addEventListener('click', async () => {
    await ensureFullInventoryLoaded();
    const rows = getGlobalFilteredEntries();
    const payload = rows.flatMap((row) => {
      const resolutionRow = getEntryResolutionRowData(row);
      const main = {
        'Fecha y hora': row.entryDateTime,
        Producto: row.ingredientName,
        Kilos: `${row.qtyKg.toFixed(2)} kg`,
        Cantidad: `${formatEntryDetailLabel(row).qtyLabel} · ${formatEntryDetailLabel(row).availableLabel}${getExpiryBadgeText(row) ? ` · ${getExpiryBadgeText(row)}` : ''}`,
        'N° factura': row.invoiceNumber,
        Proveedor: row.provider,
        Imágenes: row.invoiceImageUrls.length ? row.invoiceImageUrls.map((_, index) => `LINK ${index + 1}`).join(', ') : '-',
        __firstImage: row.invoiceImageUrls[0] || '',
        __tone: getEntryExpiryMeta(row).isExpired ? 'expired' : 'normal'
      };
      const resolution = resolutionRow ? {
        'Fecha y hora': `↳ ${formatDateTime(resolutionRow.at)}`,
        Producto: row.ingredientName,
        Kilos: `-${resolutionRow.resolvedKg.toFixed(2)} kg`,
        Cantidad: resolutionRow.badge,
        'N° factura': row.invoiceNumber,
        Proveedor: providerLabel(row.provider),
        Imágenes: 'Resolución',
        __tone: isBlueResolutionStatus(resolutionRow.status) ? 'resolution_yellow' : 'normal'
      } : null;
      const traces = buildTraceRowsForEntry(row).map((trace) => ({
        'Fecha y hora': `↳ ${trace.fechaHora}`,
        Producto: row.ingredientName,
        Kilos: trace.cantidad,
        Cantidad: trace.factura,
        'N° factura': trace.proveedor,
        Proveedor: 'Trazabilidad',
        Imágenes: 'Trazabilidad',
        __tone: 'trace'
      }));
      return [main, resolution, ...traces].filter(Boolean);
    });
    await makeWorkbook({
      fileName: `inventario_periodo_${Date.now()}.xlsx`,
      sheetName: 'Periodo',
      headers: ['Fecha y hora', 'Producto', 'Kilos', 'Cantidad', 'N° factura', 'Proveedor', 'Imágenes'],
      rows: payload
    });
  });
  nodes.globalTableWrap?.addEventListener('click', async (event) => {
    const pageBtn = event.target.closest('[data-global-page]');
    if (pageBtn) {
      state.globalTablePage += pageBtn.dataset.globalPage === 'next' ? 1 : -1;
      renderGlobalPeriodTable();
      return;
    }

    const toggleBtn = event.target.closest('[data-toggle-global-collapse]');
    if (toggleBtn) {
      const entryId = toggleBtn.dataset.toggleGlobalCollapse;
      if (entryId) {
        // Abre/cierra sólo esta fila (antes recalculaba y redibujaba toda la tabla: lento y volvía arriba).
        const nowCollapsed = state.globalEntryCollapse[entryId] !== false;
        state.globalEntryCollapse[entryId] = !nowCollapsed;
        const mainRow = toggleBtn.closest('[data-global-row]');
        const row = state.globalPageRowsById?.[entryId];
        if (!mainRow || !row || (row.isLite && nowCollapsed)) { renderGlobalPeriodTable(); return; }
        nodes.globalTableWrap.querySelectorAll(`[data-global-detail-of="${CSS.escape(entryId)}"]`).forEach((node) => node.remove());
        const movs = mainRow.querySelector('.inv-ing-movs');
        if (nowCollapsed && movs) movs.insertAdjacentHTML('beforeend', buildGlobalDetailHtml(row));
        movs?.classList.toggle('is-vacio', !movs.children.length);
        const icon = toggleBtn.querySelector('i');
        icon?.classList.toggle('fa-chevron-down', !nowCollapsed);
        icon?.classList.toggle('fa-chevron-up', nowCollapsed);
        const ids = Object.keys(state.globalPageRowsById || {}).filter((id) => hasEntryDetailRows(state.globalPageRowsById[id]));
        const collapseAll = nodes.globalTableWrap.querySelector('#inventarioGlobalCollapseAllRowsBtn');
        const expandAll = nodes.globalTableWrap.querySelector('#inventarioGlobalExpandAllRowsBtn');
        if (collapseAll) collapseAll.disabled = !ids.some((id) => state.globalEntryCollapse[id] === false);
        if (expandAll) expandAll.disabled = !ids.some((id) => state.globalEntryCollapse[id] !== false);
      }
      return;
    }

    if (event.target.closest('#inventarioGlobalCollapseAllRowsBtn')) {
      getGlobalFilteredEntries().forEach((row) => {
        if (hasEntryDetailRows(row)) state.globalEntryCollapse[row.entryId] = true;
      });
      renderGlobalPeriodTable();
      return;
    }

    if (event.target.closest('#inventarioGlobalExpandAllRowsBtn')) {
      getGlobalFilteredEntries().forEach((row) => {
        if (hasEntryDetailRows(row)) state.globalEntryCollapse[row.entryId] = false;
      });
      renderGlobalPeriodTable();
      return;
    }

    const traceBtn = event.target.closest('[data-open-production-trace]');
    if (traceBtn) {
      const productionId = normalizeValue(traceBtn.dataset.openProductionTrace);
      if (productionId) await window.laJamoneraProduccionAPI?.openTraceabilityById?.(productionId);
      return;
    }

    const btn = event.target.closest('[data-open-global-images]');
    if (!btn) return;
    const urls = JSON.parse(decodeURIComponent(btn.dataset.openGlobalImages || '[]'));
    if (!Array.isArray(urls) || !urls.length) return;
    await openAttachmentViewer([{ invoiceImageUrls: urls }], 0, btn.dataset.globalDoc === 'pt' ? 'Cert. Sanitario / PT' : 'Factura / Remito');
  });

  nodes.viewerPrevBtn?.addEventListener('click', () => {
    if (!state.viewerImages.length) return;
    state.viewerIndex = (state.viewerIndex - 1 + state.viewerImages.length) % state.viewerImages.length;
    viewerZoom?.reset();
    renderViewerImage();
  });
  nodes.viewerNextBtn?.addEventListener('click', () => {
    if (!state.viewerImages.length) return;
    state.viewerIndex = (state.viewerIndex + 1) % state.viewerImages.length;
    viewerZoom?.reset();
    renderViewerImage();
  });
  nodes.viewerBackBtn?.addEventListener('click', () => LJModal.close(nodes.imageViewerModal));
  nodes.viewerImage?.addEventListener('load', () => {
    nodes.viewerImage.classList.add('is-loaded');
    nodes.viewerStageSpinner?.classList.add('d-none');
  });
  nodes.viewerImage?.addEventListener('error', () => {
    nodes.viewerStageSpinner?.classList.add('d-none');
  });

  window.laJamoneraInventarioAPI = {
    ...(window.laJamoneraInventarioAPI || {}),
    resolveExpiredEntryStock,
    // Abre Inventario con un ingrediente seleccionado; editor=true va directo a "Ingresar stock".
    openIngredient: (ingredientId, options = {}) => {
      state.pendingOpen = { ingredientId: normalizeValue(ingredientId), editor: Boolean(options.editor) };
      LJModal.open(inventarioModal);
    },
    refreshInventarioData: async () => {
      await loadData();
      renderList();
    }
  };

  LJModal.on(inventarioModal, 'hide', () => {
    snapshotEditorDraft();
  });

  LJModal.on(inventarioModal, 'show', loadInventario);
})();
