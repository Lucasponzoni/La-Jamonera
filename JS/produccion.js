(function produccionModule() {
  const produccionModal = document.getElementById('produccionModal');
  if (!produccionModal) return;
  const nodes = {
    loading: document.getElementById('produccionLoading'),
    empty: document.getElementById('produccionEmpty'),
    data: document.getElementById('produccionData'),
    list: document.getElementById('produccionList'),
    recipeGroups: document.getElementById('produccionRecipeGroups'),
    editor: document.getElementById('produccionEditor'),
    search: document.getElementById('produccionSearchInput'),
    historyView: document.getElementById('produccionPeriodView'),
    historyBackBtn: document.getElementById('produccionPeriodBackBtn'),
    historySearch: document.getElementById('produccionGlobalSearch'),
    historyRange: document.getElementById('produccionGlobalRange'),
    historyApplyBtn: document.getElementById('produccionGlobalApplyBtn'),
    historyClearBtn: document.getElementById('produccionGlobalClearBtn'),
    historyExpandBtn: document.getElementById('produccionGlobalExpandBtn'),
    historyExcelBtn: document.getElementById('produccionGlobalExcelBtn'),
    historyPrintBtn: document.getElementById('produccionGlobalPrintBtn'),
    historyMassPlanillasBtn: document.getElementById('produccionGlobalMassPlanillasBtn'),
    historyWeeklyPlanillaBtn: document.getElementById('produccionGlobalWeeklyPlanillaBtn'),
    historyLoading: document.getElementById('produccionGlobalLoading'),
    historyTableWrap: document.getElementById('produccionGlobalTableWrap'),
    dispatchBtn: document.getElementById('produccionDispatchBtn'),
    viewToggleBtn: document.getElementById('produccionViewToggleBtn'),
    dispatchView: document.getElementById('produccionDispatchView'),
    rneAlert: document.getElementById('produccionRneAlert'),
    modalTitle: document.getElementById('produccionModalLabel')
  };
  const FIAMBRES_IMAGE = 'https://i.postimg.cc/fyvNDdrt/FIambres.png';
  const BASE_ICON = '<i class="fa-solid fa-drumstick-bite"></i>';
  const CONFIG_PATH = '/produccion/config';
  const RESERVAS_PATH = '/produccion/reservas';
  const DRAFTS_PATH = '/produccion/drafts';
  const REGISTROS_PATH = '/produccion/registros';
  const PUBLIC_TRACES_PATH = '/public_traces';
  // Agrupaciones de recetas (carpetas tipo "Embutidos", "Salsas").
  // Schema: { [groupId]: { id, name, imageUrl, order, createdAt } }
  // El groupId se referencia desde recipe.recipeGroupId.
  const RECIPE_GROUPS_PATH = '/recetas_groups';
  const SEQUENCE_PATH = '/produccion/sequence';
  const REPARTO_PATH = '/Reparto';
  const LEGACY_REPARTO_PATH = '/REPARTO';
  const AUDIT_PATH = '/produccion/auditoria';
  const RESERVE_TTL_MS = 10 * 60 * 1000;
  const DEFAULT_PRODUCT_EXPIRY_ALERT_DAYS = 2;
  const PACKAGING_DELAY_FREEZE = 'freeze_before_packaging';
  const PACKAGING_DELAY_AGING = 'aging';
  const ALLOWED_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const ALLOWED_RNE_UPLOAD_TYPES = [...ALLOWED_UPLOAD_TYPES, 'application/pdf'];
  const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024;
  const QR_PRINT_SIZES = [
    { value: '80x40', label: '8cm x 4cm (80 x 40 mm)', widthMm: 80, heightMm: 40 },
    { value: '50x25', label: '5cm x 2.5cm (50 x 25 mm)', widthMm: 50, heightMm: 25 },
    { value: '80x25', label: '8cm x 2.5cm (80 x 25 mm)', widthMm: 80, heightMm: 25 },
    { value: '100x35', label: '10cm x 3.5cm (100 x 35 mm)', widthMm: 100, heightMm: 35 }
  ];
  const ROSARIO_DEPT_LOCALITIES = ['Rosario', 'Villa Gobernador Gálvez', 'Pérez', 'Funes', 'Roldán', 'Ibarlucea', 'Alvear', 'Pueblo Esther', 'General Lagos', 'Arroyo Seco', 'Piñero'];
  const state = {
    recetas: {},
    recipeGroups: {},
    activeRecipeGroupId: 'all',
    recipeGroupsCollapsed: (() => { try { return localStorage.getItem('produccion_recipe_groups_collapsed') === '1'; } catch (_) { return false; } })(),
    // La vista compacta es la inicial en cada apertura del modal;
    // el toggle sólo cambia la vista mientras el modal está abierto.
    compactList: true,
    prodSelectedId: '',
    prodDetailOpen: false,
    ingredientes: {},
    inventario: {},
    users: {},
    reservas: {},
    drafts: {},
    registros: {},
    search: '',
    view: 'loading',
    analysis: {},
    activeRecipeId: '',
    editorMode: 'produce',
    sinTrazabilidad: false,
    loteAntiguo: false,
    activeDraftId: '',
    activeReservationId: '',
    reservationTick: null,
    draftsTick: null,
    editorPlan: null,
    editorDesiredQty: 0,
    pendingExpiryActions: {},
    lotCollapseState: {},
    historyMode: false,
    dispatchMode: false,
    dispatchCreateMode: false,
    dispatchXlsxMode: false,
    historySearch: '',
    historyRange: '',
    historyPage: 1,
    historyTraceCollapse: {},
    dispatchSearch: '',
    dispatchRange: '',
    dispatchPage: 1,
    dispatchCollapse: {},
    dispatchDraft: null,
    dispatchXlsxDraft: null,
    dispatchXlsxPendingResume: false,
    dispatchXlsxUploadInProgress: false,
    dispatchXlsxPage: 1,
    dispatchXlsxPageSize: 25,
    dispatchXlsxFilter: 'all',
    repartoRecordsLoaded: false,
    reparto: {
      registros: {},
      sequenceByDate: {},
      clients: {},
      vehicles: {},
      localities: [...ROSARIO_DEPT_LOCALITIES]
    },
    config: {
      globalMinKg: 1,
      recipeMinKg: {},
      lastProductionByRecipe: {},
      preferredManagers: [],
      preferredManagersByRecipe: {},
      usersPreferences: {},
      productExpiryAlertDays: DEFAULT_PRODUCT_EXPIRY_ALERT_DAYS,
      idConfig: { prefix: 'PROD-LJ' },
      companyLogoUrl: '',
      rne: { number: '', expiryDate: '', attachmentUrl: '', attachmentType: '', validFrom: '', updatedAt: 0, history: [] }
    }
  };
  const pendingRegistroDetailIds = new Set();
  const pendingInventoryDetailIds = new Set();
  const failedRegistroDetailIds = new Set();
  const failedInventoryDetailIds = new Set();
  const safeObject = (value) => (value && typeof value === 'object' ? value : {});
  const normalizeValue = (value) => String(value || '').trim();
  const normalizeLower = (value) => normalizeValue(value).toLowerCase();
  const normalizeUpper = (value) => normalizeValue(value).toUpperCase();
  const INFINITE_STOCK_AVAILABLE_QTY = 999999999;
  const INFINITE_STOCK_NOTICE = 'Stock infinito: marca, lote y vencimiento no aplican.';
  // Stock infinito «compra local» (azúcar, cebolla, cebolla de verdeo, harina): comercio local como consumidor final.
  const COMPRA_LOCAL_NOTICE = 'Comercio local (consumidor final): marca, lote y vencimiento no aplican.';
  // El agua no tiene lote ni vencimiento: «No aplica» (Lucas, 31/10/2026).
  const AGUA_NOTICE = 'Agua: marca, lote y vencimiento no aplican.';
  const esAgua = (plan) => /^agua$/i.test(String(plan?.ingredientName || plan?.sourceIngredientName || '').trim());
  const infiniteNoticeFor = (plans = []) => {
    const lista = Array.isArray(plans) ? plans : [plans];
    if (lista.length && lista.every(esAgua)) return AGUA_NOTICE;
    return lista.some((plan) => plan?.compraLocal) ? COMPRA_LOCAL_NOTICE : INFINITE_STOCK_NOTICE;
  };
  const TRACE_PENDING_RNPA_CONFIG = 'Pendiente';
  const TRACE_PENDING_RNE_CONFIG = 'Pendiente';
  const isInfiniteStockRecord = (record = {}) => Boolean(record?.infiniteStock || record?.stockInfinito);
  const ARG_PROVINCIAS = ['Buenos Aires', 'CABA', 'Catamarca', 'Chaco', 'Chubut', 'Córdoba', 'Corrientes', 'Entre Ríos', 'Formosa', 'Jujuy', 'La Pampa', 'La Rioja', 'Mendoza', 'Misiones', 'Neuquén', 'Río Negro', 'Salta', 'San Juan', 'San Luis', 'Santa Cruz', 'Santa Fe', 'Santiago del Estero', 'Tierra del Fuego', 'Tucumán'];
  const COMPANY_LEGAL_NAME = 'FRIGORIFICO LA JAMONERA SA';
  const normalizeDispatchStore = (source = {}) => ({
    registros: safeObject(source?.registros),
    sequenceByDate: safeObject(source?.sequenceByDate),
    clients: safeObject(source?.clients),
    vehicles: safeObject(source?.vehicles),
    productIndex: safeObject(source?.productIndex),
    xlsxConfig: {
      productRules: safeObject(source?.xlsxConfig?.productRules),
      disabledProducts: safeObject(source?.xlsxConfig?.disabledProducts),
      clientSequence: Number(source?.xlsxConfig?.clientSequence || 0),
      importHistory: Array.isArray(source?.xlsxConfig?.importHistory) ? source.xlsxConfig.importHistory : []
    },
    localities: [...new Set([...(Array.isArray(source?.localities) ? source.localities : []), ...ROSARIO_DEPT_LOCALITIES].map((item) => normalizeValue(item)).filter(Boolean))]
  });
  const getWeekStartIso = (dateLike = nowTs()) => {
    const date = new Date(dateLike);
    if (Number.isNaN(date.getTime())) return toIsoDate();
    const day = date.getDay();
    const diff = (day + 6) % 7;
    date.setDate(date.getDate() - diff);
    return toIsoDate(date.getTime());
  };
  const toFiniteKg = (value) => {
    const n = Number(value || 0);
    return Number.isFinite(n) ? Number(n.toFixed(3)) : 0;
  };
  const getRecipeProductIndex = (recipeId) => {
    const id = normalizeValue(recipeId);
    if (!id) return null;
    if (!state.reparto.productIndex || typeof state.reparto.productIndex !== 'object') state.reparto.productIndex = {};
    if (!state.reparto.productIndex[id]) {
      state.reparto.productIndex[id] = {
        availableKg: 0,
        updatedAt: 0,
        weeklyOutByWeek: {},
        movements: {}
      };
    }
    const current = safeObject(state.reparto.productIndex[id]);
    current.weeklyOutByWeek = safeObject(current.weeklyOutByWeek);
    current.movements = safeObject(current.movements);
    state.reparto.productIndex[id] = current;
    return current;
  };
  const compactRecipeMovements = (entry) => {
    const movements = Object.values(safeObject(entry?.movements));
    if (movements.length <= 2000) return;
    const next = movements.sort((a, b) => Number(b.at || 0) - Number(a.at || 0)).slice(0, 2000)
      .reduce((acc, move) => {
        const key = normalizeValue(move.id) || makeId('prod_move');
        acc[key] = move;
        return acc;
      }, {});
    entry.movements = next;
  };
  const appendRecipeMovement = (recipeId, movement = {}) => {
    const entry = getRecipeProductIndex(recipeId);
    if (!entry) return;
    const moveId = normalizeValue(movement.id) || makeId('prod_move');
    const type = normalizeValue(movement.type) === 'egreso' ? 'egreso' : 'ingreso';
    const qtyKg = type === 'egreso' ? Math.abs(toFiniteKg(movement.qtyKg)) : toFiniteKg(movement.qtyKg);
    const at = Number(movement.at || nowTs());
    entry.movements[moveId] = {
      id: moveId,
      type,
      qtyKg,
      at,
      label: normalizeValue(movement.label),
      sourceId: normalizeValue(movement.sourceId),
      sourceCode: normalizeValue(movement.sourceCode),
      date: normalizeValue(movement.date),
      reason: normalizeValue(movement.reason),
      nonTraceable: Boolean(movement.nonTraceable),
      lotNumber: normalizeValue(movement.lotNumber),
      expiryDate: normalizeValue(movement.expiryDate)
    };
    entry.availableKg = toFiniteKg(type === 'egreso' ? Math.max(0, Number(entry.availableKg || 0) - qtyKg) : Number(entry.availableKg || 0) + qtyKg);
    if (type === 'egreso') {
      const week = getWeekStartIso(at);
      entry.weeklyOutByWeek[week] = toFiniteKg(Number(entry.weeklyOutByWeek[week] || 0) + qtyKg);
    }
    entry.updatedAt = nowTs();
    compactRecipeMovements(entry);
  };
  const getLastWeekOutFromIndex = (recipeId, days = 7) => {
    const entry = safeObject(state.reparto?.productIndex?.[recipeId]);
    const now = Date.now();
    const periodMs = Math.max(1, Number(days) || 7) * 24 * 60 * 60 * 1000;
    const periodAgo = now - periodMs;
    return Number(Object.entries(safeObject(entry.weeklyOutByWeek)).reduce((acc, [weekIso, qty]) => {
      const weekTs = Number(new Date(`${weekIso}T00:00:00`).getTime());
      if (!Number.isFinite(weekTs) || weekTs < periodAgo) return acc;
      return acc + Math.abs(Number(qty || 0));
    }, 0).toFixed(3));
  };
  const getProvidersCatalog = () => (Array.isArray(state.inventario?.config?.providers) ? state.inventario.config.providers : []);
  const normalizeRneRecord = (source = {}) => ({
    number: normalizeValue(source?.number),
    expiryDate: normalizeValue(source?.expiryDate),
    infiniteExpiry: Boolean(source?.infiniteExpiry),
    observations: normalizeValue(source?.observations || source?.observation || source?.observacion),
    attachmentUrl: normalizeValue(source?.attachmentUrl),
    attachmentType: normalizeValue(source?.attachmentType),
    validFrom: normalizeValue(source?.validFrom),
    updatedAt: Number(source?.updatedAt || 0)
  });
  const normalizeRnpaRecord = (source = {}) => ({
    number: normalizeValue(source?.number),
    denomination: normalizeValue(source?.denomination),
    brand: normalizeValue(source?.brand),
    businessName: normalizeValue(source?.businessName),
    exempt: Boolean(source?.exempt || source?.rnpaExempt || source?.rnpaNotRequired || source?.subproductNoRnpa),
    exemptReason: normalizeValue(source?.exemptReason || source?.rnpaExemptReason),
    expiryDate: normalizeValue(source?.expiryDate),
    attachmentUrl: normalizeValue(source?.attachmentUrl),
    attachmentType: normalizeValue(source?.attachmentType),
    attachmentName: normalizeValue(source?.attachmentName)
  });
  const mergeRneRecords = (...records) => records.reduce((acc, source) => {
    const current = normalizeRneRecord(safeObject(source));
    return {
      number: acc.number || current.number,
      expiryDate: acc.expiryDate || current.expiryDate,
      infiniteExpiry: Boolean(acc.infiniteExpiry || current.infiniteExpiry),
      observations: acc.observations || current.observations,
      attachmentUrl: acc.attachmentUrl || current.attachmentUrl,
      attachmentType: acc.attachmentType || current.attachmentType,
      validFrom: acc.validFrom || current.validFrom,
      updatedAt: Number(acc.updatedAt || current.updatedAt || 0)
    };
  }, normalizeRneRecord());
  const mergeRnpaRecords = (...records) => records.reduce((acc, source) => {
    const current = normalizeRnpaRecord(safeObject(source));
    return {
      number: acc.number || current.number,
      denomination: acc.denomination || current.denomination,
      brand: acc.brand || current.brand,
      businessName: acc.businessName || current.businessName,
      exempt: Boolean(acc.exempt || current.exempt),
      exemptReason: acc.exemptReason || current.exemptReason,
      expiryDate: acc.expiryDate || current.expiryDate,
      attachmentUrl: acc.attachmentUrl || current.attachmentUrl,
      attachmentType: acc.attachmentType || current.attachmentType,
      attachmentName: acc.attachmentName || current.attachmentName
    };
  }, normalizeRnpaRecord());
  const hasTraceRneNumber = (source = {}) => Boolean(normalizeValue(source?.number));
  const hasTraceRnpaInfo = (source = {}) => {
    const rnpa = safeObject(source);
    return Boolean(rnpa.exempt
      || normalizeValue(rnpa.number)
      || normalizeValue(rnpa.denomination)
      || normalizeValue(rnpa.brand)
      || normalizeValue(rnpa.businessName));
  };
  const getTraceRneDisplay = (source = {}) => normalizeValue(source?.number) || TRACE_PENDING_RNE_CONFIG;
  const getTraceRnpaNumberDisplay = (source = {}) => {
    if (source?.exempt) {
      const reason = normalizeValue(source?.exemptReason) || 'Venta mostrador';
      return `No requiere RNPA - ${reason}`;
    }
    return normalizeValue(source?.number) || TRACE_PENDING_RNPA_CONFIG;
  };
  const getTraceRnpaDetailDisplay = (source = {}) => {
    if (source?.exempt) return '';
    const detail = normalizeValue(source?.denomination || source?.brand || source?.businessName);
    if (detail) return detail;
    return normalizeValue(source?.number) ? '' : TRACE_PENDING_RNPA_CONFIG;
  };
  const findProviderFromTraceValue = (value) => {
    const source = normalizeValue(value);
    if (!source) return null;
    const providers = getProvidersCatalog();
    return providers.find((provider) => {
      const byId = normalizeValue(provider?.id);
      const byName = normalizeUpper(provider?.name);
      return source === byId || normalizeUpper(source) === byName;
    }) || null;
  };
  const findRecipeFromTraceRegistro = (registro = {}) => {
    const recipeId = normalizeValue(registro?.recipeId || registro?.traceability?.product?.id);
    if (recipeId && state.recetas?.[recipeId]) return safeObject(state.recetas[recipeId]);
    const title = normalizeLower(registro?.recipeTitle || registro?.traceability?.product?.title);
    if (!title) return {};
    return safeObject(Object.values(safeObject(state.recetas)).find((recipe) => normalizeLower(recipe?.title) === title));
  };
  const resolveProviderRneFromLot = (lot = {}) => {
    const persisted = normalizeRneRecord(safeObject(lot.providerRne));
    const provider = findProviderFromTraceValue(lot.provider);
    return mergeRneRecords(persisted, safeObject(provider?.rne));
  };
  const resolveRecipeRnpaFromRegistro = (registro = {}) => {
    const persisted = normalizeRnpaRecord(safeObject(registro?.traceability?.product?.rnpa));
    const recipe = findRecipeFromTraceRegistro(registro);
    const recipeRnpa = {
      ...safeObject(recipe?.rnpa),
      exempt: Boolean(recipe?.rnpaNotRequired || recipe?.rnpaExempt || recipe?.subproductNoRnpa),
      exemptReason: normalizeValue(recipe?.rnpaExemptReason) || 'Venta mostrador'
    };
    return mergeRnpaRecords(persisted, recipeRnpa);
  };
  const resolveCompanyRneFromRegistro = (registro = {}) => {
    const persisted = normalizeRneRecord(safeObject(registro?.traceability?.company?.rne));
    return mergeRneRecords(persisted, safeObject(state.config?.rne));
  };
  const enrichIngredientPlansWithSnapshots = (ingredientPlans = []) => (Array.isArray(ingredientPlans) ? ingredientPlans : []).map((ingredientPlan) => ({
    ...ingredientPlan,
    lots: (Array.isArray(ingredientPlan?.lots) ? ingredientPlan.lots : []).map((lot) => ({
      ...lot,
      providerRne: normalizeRneRecord(safeObject(lot?.providerRne?.number || lot?.providerRne?.attachmentUrl || lot?.providerRne?.observations ? lot.providerRne : findProviderFromTraceValue(lot?.provider)?.rne))
    }))
  }));
  const capitalize = (value) => normalizeLower(value).replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());
  const parseNumber = (value) => {
    const parsed = Number(normalizeValue(value).replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  };
  const isEntryNoPerecedero = (entry) => Boolean(entry?.noPerecedero);
  const isIsoDateToken = (value) => /^\d{4}-\d{2}-\d{2}$/.test(normalizeValue(value));
  const getEntryDateIso = (entry) => {
    const entryDate = normalizeValue(entry?.entryDate);
    return isIsoDateToken(entryDate) ? entryDate : '';
  };
  const isEntryFutureForProductionDate = (entry, productionDateIso) => {
    const entryDate = getEntryDateIso(entry);
    const productionDate = normalizeValue(productionDateIso);
    return Boolean(entryDate && productionDate && entryDate > productionDate);
  };
  const minIsoDate = (dates = []) => dates.filter(isIsoDateToken).sort()[0] || '';
  const maxIsoDate = (dates = []) => dates.filter(isIsoDateToken).sort().slice(-1)[0] || '';
  const disableCalendarSuggestions = (input) => {
    if (!input) return;
    input.setAttribute('autocomplete', 'new-password');
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('spellcheck', 'false');
    input.setAttribute('inputmode', 'none');
    input.setAttribute('readonly', 'readonly');
  };
  const parsePositive = (value, fallback = 1) => {
    const n = parseNumber(value);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  const makeId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const nowTs = () => Date.now();
  const sessionId = (() => {
    const key = 'laJamoneraProduccionSessionId';
    const current = normalizeValue(localStorage.getItem(key));
    if (current) return current;
    const next = makeId('prod_session');
    localStorage.setItem(key, next);
    return next;
  })();
  const getCurrentUserLabel = () => 'La Jamonera';
  const getUnitMeta = (unitRaw) => {
    const unit = normalizeLower(unitRaw);
    const massMap = {
      kg: 1000, kilo: 1000, kilos: 1000, kilogramo: 1000, kilogramos: 1000,
      g: 1, gr: 1, gramo: 1, gramos: 1,
      mg: 0.001, miligramo: 0.001, miligramos: 0.001,
      oz: 28.3495, onza: 28.3495, onzas: 28.3495,
      cda: 15, cucharada: 15, cucharadas: 15,
      cdita: 5, cucharadita: 5, cucharaditas: 5,
      pzc: 0.5, pizca: 0.5, pizcas: 0.5
    };
    const volumeMap = {
      l: 1000, lt: 1000, litro: 1000, litros: 1000,
      ml: 1, mililitro: 1, mililitros: 1, cc: 1,
      gota: 0.05, gotas: 0.05, gts: 0.05
    };
    if (massMap[unit]) return { category: 'peso', factor: massMap[unit], label: unit || 'g' };
    if (volumeMap[unit]) return { category: 'volumen', factor: volumeMap[unit], label: unit || 'ml' };
    if (['u', 'un', 'unidad', 'unidades'].includes(unit)) return { category: 'unidad', factor: 1, label: 'unidad' };
    if (['paquete', 'paquetes', 'pack', 'packs'].includes(unit)) return { category: 'paquete', factor: 1, label: 'paquete' };
    return { category: 'otro', factor: 1, label: unit || 'otro' };
  };
  const toBase = (qty, unit) => {
    const meta = getUnitMeta(unit);
    const amount = parseNumber(qty);
    if (!Number.isFinite(amount)) return Number.NaN;
    return amount * meta.factor;
  };
  const fromBase = (baseQty, unit) => {
    const meta = getUnitMeta(unit);
    return Number(baseQty || 0) / (meta.factor || 1);
  };
  // «Sólo venta en local» (carne sin PT o marcada a mano): producción nunca la toma, ni como stock ni en lote antiguo.
  const isEntryVentaLocal = (entry) => Boolean(entry?.ventaLocal);
  const getEntryAvailableQty = (entry) => {
    if (isEntryVentaLocal(entry)) return 0;
    const available = parseNumber(entry?.availableQty);
    const entryId = normalizeValue(entry?.id);
    const pendingQtyKg = Number(state.pendingExpiryActions?.[entryId]?.qtyKg || 0);
    const sourceAvailableKg = Number(entry?.availableKg);
    if (Number.isFinite(available) && available >= 0) {
      if (Number.isFinite(sourceAvailableKg) && sourceAvailableKg > 0 && pendingQtyKg > 0) {
        const ratio = Math.max(0, Math.min(1, pendingQtyKg / sourceAvailableKg));
        return Math.max(0, available - (available * ratio));
      }
      return available;
    }
    const qty = parseNumber(entry?.qty);
    if (!(Number.isFinite(qty) && qty > 0)) return 0;
    if (Number.isFinite(sourceAvailableKg) && sourceAvailableKg > 0 && pendingQtyKg > 0) {
      const ratio = Math.max(0, Math.min(1, pendingQtyKg / sourceAvailableKg));
      return Math.max(0, qty - (qty * ratio));
    }
    return qty;
  };
  // Cantidad ORIGINAL del lote (entry.qty), ignorando consumo posterior. Se usa
  // sólo en modo "lote antiguo" (producción retroactiva): los lotes ya consumidos
  // siguen existiendo como entries con disponible 0, pero a la fecha histórica
  // tenían su cantidad completa para la trazabilidad.
  const getEntryOriginalQty = (entry) => {
    if (isEntryVentaLocal(entry)) return 0;
    const qty = parseNumber(entry?.qty);
    if (Number.isFinite(qty) && qty > 0) return qty;
    return getEntryAvailableQty(entry);
  };
  const getEntryAvailableKg = (entry) => {
    if (isEntryVentaLocal(entry)) return 0;
    const availableKg = Number(entry?.availableKg);
    const entryId = normalizeValue(entry?.id);
    const pendingQtyKg = Number(state.pendingExpiryActions?.[entryId]?.qtyKg || 0);
    if (Number.isFinite(availableKg) && availableKg >= 0) return Math.max(0, availableKg - pendingQtyKg);
    const availableQty = getEntryAvailableQty(entry);
    const base = toBase(availableQty, entry?.unit);
    return Number.isFinite(base) ? Number((base / 1000).toFixed(4)) : 0;
  };
  const formatQty = (value, unit = '', digits = 2) => `${Number(value || 0).toFixed(digits)} ${unit}`.trim();
  const formatCompactQty = (value, unit = '') => {
    const amount = Number(value || 0);
    if (!Number.isFinite(amount)) return formatQty(0, unit, 2);
    const digits = amount >= 10 ? 2 : 3;
    return `${amount.toFixed(digits)} ${unit}`.trim();
  };
  const getIngredientPlanQtyKg = (item = {}) => {
    const qty = Number(item?.requiredQty ?? item?.neededQty ?? 0);
    const unit = normalizeValue(item?.unit || item?.ingredientUnit);
    const base = toBase(qty, unit);
    if (!Number.isFinite(base)) return 0;
    return Number((base / 1000).toFixed(6));
  };
  const toIsoDate = (value = nowTs()) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return getArgentinaIsoDate(date) || date.toISOString().slice(0, 10);
  };
  const mergeIsoDateWithCurrentTimeTs = (isoDate, fallbackTs = nowTs()) => {
    const safeIso = normalizeValue(isoDate);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(safeIso);
    if (!match) return Number(fallbackTs || nowTs());
    const now = new Date();
    return new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      now.getHours(),
      now.getMinutes(),
      now.getSeconds(),
      now.getMilliseconds()
    ).getTime();
  };
  // Un solo formateador: crear un Intl.DateTimeFormat por llamada es caro y esto corre por cada lote y cada
  // producción al ordenar listas.
  let argentinaDateFormatter = null;
  const getArgentinaIsoDate = (dateObj) => {
    if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return '';
    argentinaDateFormatter = argentinaDateFormatter || new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Argentina/Buenos_Aires',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const parts = argentinaDateFormatter.formatToParts(dateObj);
    const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${map.year}-${map.month}-${map.day}`;
  };
  // Fecha de producción del registro (YYYY-MM-DD); si falta, la de carga. Calendarios y filtros usan ésta.
  const getRegistroProductionIso = (item) => {
    const direct = normalizeValue(item?.productionDate).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(direct)) return direct;
    const createdAt = Number(item?.createdAt || 0);
    return createdAt ? getArgentinaIsoDate(new Date(createdAt)) : '';
  };
  const getProductionDayMap = () => getRegistrosList().reduce((acc, item) => {
    const iso = getRegistroProductionIso(item);
    if (iso) acc[iso] = (acc[iso] || 0) + 1;
    return acc;
  }, {});
  const getProductionKgDayMap = (rows = []) => (Array.isArray(rows) ? rows : []).reduce((acc, item) => {
    const iso = getRegistroProductionIso(item);
    if (!iso) return acc;
    acc[iso] = Number((Number(acc[iso] || 0) + Number(item?.quantityKg || 0)).toFixed(3));
    return acc;
  }, {});
  const formatDate = (value) => {
    if (!value) return 'Nunca producida';
    const d = new Date(Number(value));
    if (Number.isNaN(d.getTime())) return 'Nunca producida';
    return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };
  const formatDateTime = (value) => {
    const d = new Date(Number(value));
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  const formatExpiryHuman = (value) => {
    const raw = normalizeValue(value);
    if (!raw) return '-';
    if (normalizeLower(raw) === 'no perecedero') return 'No perecedero';
    return formatIsoEs(raw) || raw;
  };
  const formatIsoToDmyCompact = (iso) => {
    const text = normalizeValue(iso);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!match) return text.replaceAll('-', '');
    return `${match[3]}${match[2]}${match[1]}`;
  };
  const formatIsoEs = (iso) => {
    const text = normalizeValue(iso);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!match) return text || 'Sin VTO';
    return `${match[3]}-${match[2]}-${match[1]}`;
  };
  const hasPlanillaDisponible = (registro) => Number(registro?.planillaVersion || 0) >= 1;
  const getPublicTraceUrlForProduction = (productionId) => `https://www.lajamonera.online/${encodeURIComponent(normalizeValue(productionId))}`;
  const formatValidProductionRange = (entryDate, expiryDate) => {
    const from = formatIsoEs(normalizeValue(entryDate));
    const to = formatIsoEs(normalizeValue(expiryDate));
    if (!normalizeValue(entryDate) || !normalizeValue(expiryDate)) return '';
    return `(producible entre ${from} y ${to})`;
  };
  const addDaysToIso = (isoDate, days) => {
    const text = normalizeValue(isoDate);
    if (!text) return '';
    const utc = new Date(`${text}T00:00:00Z`);
    if (Number.isNaN(utc.getTime())) return '';
    utc.setUTCDate(utc.getUTCDate() + Number(days || 0));
    return utc.toISOString().slice(0, 10);
  };
  const diffDays = (fromIso, toIso) => {
    const from = normalizeValue(fromIso);
    const to = normalizeValue(toIso);
    if (!from || !to) return Number.NaN;
    const fromDate = new Date(`${from}T00:00:00Z`);
    const toDate = new Date(`${to}T00:00:00Z`);
    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) return Number.NaN;
    return Math.round((fromDate.getTime() - toDate.getTime()) / 86400000);
  };
  const moveIsoFromSunday = (isoDate) => {
    const text = normalizeValue(isoDate);
    if (!text) return '';
    const cursor = new Date(`${text}T00:00:00Z`);
    if (Number.isNaN(cursor.getTime())) return '';
    while (cursor.getUTCDay() === 0) {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return cursor.toISOString().slice(0, 10);
  };
  const resolvePackagingFromRegistro = (registro) => {
    const persisted = normalizeValue(registro?.packagingDate);
    const persistedAging = Number(registro?.agingDaysAtProduction);
    const persistedType = normalizeValue(registro?.packagingDelayTypeAtProduction || registro?.packagingDelayType);
    const recipe = state.recetas?.[registro?.recipeId] || {};
    const recipeType = normalizeValue(recipe?.packagingDelayType) || (recipe?.prePackagingFreeze ? PACKAGING_DELAY_FREEZE : PACKAGING_DELAY_AGING);
    const type = persistedType || recipeType || PACKAGING_DELAY_AGING;
    const label = type === PACKAGING_DELAY_FREEZE ? 'CONGELADO PREVIO A ENVASADO' : 'ENVASADO';
    const daysLabel = type === PACKAGING_DELAY_FREEZE ? 'días de congelado previo a envasado' : 'días de estacionado';
    if (persisted && Number.isFinite(persistedAging) && persistedAging > 0) {
      return { agingDays: persistedAging, packagingDate: persisted, type, label, daysLabel };
    }
    const agingDays = Number(registro?.agingDaysAtProduction ?? recipe?.agingDays);
    if (!Number.isFinite(agingDays) || agingDays <= 0) return { agingDays: 0, packagingDate: '', type, label, daysLabel };
    const baseDate = normalizeValue(registro?.productionDate) || toIsoDate(registro?.createdAt || nowTs());
    if (!baseDate) return { agingDays, packagingDate: '', type, label, daysLabel };
    const computed = addDaysToIso(baseDate, agingDays);
    return { agingDays, packagingDate: moveIsoFromSunday(computed), type, label, daysLabel };
  };
  const getRecipePackagingDelayType = (recipe = {}) =>
    normalizeValue(recipe?.packagingDelayType) || (recipe?.prePackagingFreeze ? PACKAGING_DELAY_FREEZE : PACKAGING_DELAY_AGING);
  const getRecipePackagingLabel = (recipe = {}) =>
    getRecipePackagingDelayType(recipe) === PACKAGING_DELAY_FREEZE ? 'Congelado previo a envasado' : 'Estacionado';
  const getRecipePackagingMeta = (recipe = {}, productionDate = '') => {
    const agingDays = Number(recipe?.agingDays || 0);
    const type = getRecipePackagingDelayType(recipe);
    const label = type === PACKAGING_DELAY_FREEZE ? 'CONGELADO PREVIO A ENVASADO' : 'ENVASADO';
    const daysLabel = type === PACKAGING_DELAY_FREEZE ? 'días de congelado previo a envasado' : 'días de estacionado';
    const packagingDate = agingDays > 0 && normalizeValue(productionDate)
      ? moveIsoFromSunday(addDaysToIso(productionDate, agingDays))
      : '';
    return { agingDays, packagingDate, type, label, daysLabel };
  };
  const getRecipeGroupLabel = (recipe = {}) => {
    const groupId = normalizeValue(recipe?.recipeGroupId);
    return groupId ? normalizeValue(state.recipeGroups?.[groupId]?.name) : '';
  };
  const resolveProductExpiryIso = (registro) => {
    const persisted = normalizeValue(registro?.productExpiryDate);
    if (persisted) return persisted;
    const recipe = state.recetas?.[registro?.recipeId] || {};
    const productionDate = normalizeValue(registro?.productionDate) || toIsoDate(registro?.createdAt || nowTs());
    const shelfLifeDays = Number(registro?.shelfLifeDaysAtProduction ?? recipe?.shelfLifeDays);
    if (!Number.isFinite(shelfLifeDays) || shelfLifeDays <= 0 || !productionDate) return '';
    // La caducidad corre desde el envasado (producción + estacionado), no desde
    // la producción. Si no hay estacionado, packagingDate queda vacío y se usa
    // la fecha de producción.
    const packagingDate = normalizeValue(resolvePackagingFromRegistro(registro).packagingDate) || productionDate;
    return addDaysToIso(packagingDate, shelfLifeDays);
  };
  const formatProductExpiryLabel = (registro) => {
    const expiryIso = resolveProductExpiryIso(registro);
    if (!expiryIso) return 'Sin VTO';
    return formatIsoEs(expiryIso);
  };
  const getProductExpiryStatusMeta = (registro) => {
    const expiryIso = resolveProductExpiryIso(registro);
    if (!expiryIso) return { expiryIso: '', label: 'Sin VTO', tone: 'is-warning', expired: false };
    const availableKg = getDispatchAvailableByProductionId(registro?.id);
    if (availableKg <= 0.0001) return { expiryIso, label: 'Lote vendido', tone: 'is-success', expired: false, sold: true, availableKg };
    const diff = getIsoDiffDays(expiryIso, toIsoDate());
    if (!Number.isFinite(diff)) return { expiryIso, label: 'Sin VTO', tone: 'is-warning', expired: false };
    if (diff < 0) return { expiryIso, label: `Vencido hace ${Math.abs(diff)} día(s)`, tone: 'is-danger', expired: true };
    if (diff === 0) return { expiryIso, label: 'Vence hoy', tone: 'is-warning', expired: false };
    // Mostramos los días restantes en lugar de "No vencido" para que el usuario
    // sepa de un vistazo cuánto tiempo de vida útil queda. Tono naranja si quedan
    // ≤ 7 días (urgente), azul para > 7 días (informativo).
    const tone = diff <= 7 ? 'is-warning' : 'is-info';
    const label = diff === 1 ? 'Vence mañana' : `Vence en ${diff} día(s)`;
    return { expiryIso, label, tone, expired: false, days: diff };
  };
  const formatKgBadgeValue = (value) => {
    const amount = Number(value || 0);
    if (!Number.isFinite(amount)) return '0';
    return amount.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 3 });
  };
  const renderProductExpiryCell = (registro) => {
    const meta = getProductExpiryStatusMeta(registro);
    const availableKg = Number(meta.availableKg ?? getDispatchAvailableByProductionId(registro?.id));
    const stockLabel = meta.expired && availableKg > 0.0001
      ? `<small class="prod-date-sub">${formatKgBadgeValue(availableKg)} kg disponibles vencidos</small>`
      : '';
    const tagTone = { 'is-danger': 'bad', 'is-warning': 'warn', 'is-success': 'ok', 'is-ok': 'ok', 'is-info': 'info' }[meta.tone] || 'neu';
    return `<span class="produccion-history-date-stack produccion-vto-stack"><span class="prod-date-main">${escapeHtml(formatProductExpiryLabel(registro))}</span><span class="recetas-tag tone-${tagTone}">${escapeHtml(meta.label)}</span>${stockLabel}</span>`;
  };
  const hasFrozenShelfLifeExtension = (registro = {}) => {
    if (Boolean(registro?.frozenShelfLifeExtensionAtProduction || registro?.traceability?.product?.frozenShelfLifeExtension)) return true;
    const recipe = state.recetas?.[registro?.recipeId] || {};
    return Boolean(recipe?.frozenShelfLifeExtension || recipe?.freezingShelfLifeExtension || recipe?.extendedByFreezing);
  };
  const getFrozenShelfLifeExtensionLabel = () => 'Vencimiento extendido por congelamiento a -18°C';
  const escapeHtml = (value) => String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
  const sanitizeImageUrl = (value) => {
    const url = normalizeValue(value);
    if (!url) return '';
    if (window.LaJamoneraImageGuard?.isBroken?.(url)) return '';
    if (/^(https?:)?\/\//i.test(url) || /^data:image\//i.test(url)) return url;
    return '';
  };
  const deepClone = (value) => JSON.parse(JSON.stringify(value || {}));
  const stripUndefinedDeep = (value) => {
    if (value === undefined) return null;
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map((item) => stripUndefinedDeep(item));
    return Object.entries(value).reduce((acc, [key, item]) => {
      if (item !== undefined) acc[key] = stripUndefinedDeep(item);
      return acc;
    }, {});
  };
  const getRegistrosList = () => Object.values(safeObject(state.registros));
  const getRegistroById = (key) => safeObject(state.registros?.[key]);
  const isRegistroDetailHydrated = (registro = {}) =>
    Boolean(registro?.__detailLoaded) || Array.isArray(registro?.lots);
  const ensureRegistroDetail = async (key) => {
    const id = normalizeValue(key);
    if (!id) return null;
    const current = safeObject(state.registros?.[id]);
    if (current.id && !current.__indexLite && isRegistroDetailHydrated(current)) return current;
    try {
      const detail = safeObject(await window.dbLaJamoneraRest.read(`${REGISTROS_PATH}/${id}`));
      if (detail.id || Object.keys(detail).length) {
        const merged = { ...current, ...detail, id, __indexLite: false, __detailLoaded: true };
        merged.traceCount = getTraceRowsFromRegistro(merged).length;
        state.registros[id] = merged;
        failedRegistroDetailIds.delete(id);
        return state.registros[id];
      }
    } catch (error) {
    }
    failedRegistroDetailIds.add(id);
    return current.id ? current : null;
  };
  const hydrateRegistroDetailsForRows = (rows = [], onDone = null, limit = 12) => {
    const ids = [...new Set((Array.isArray(rows) ? rows : [])
      .map((row) => normalizeValue(row?.id))
      .filter((id) => id && !failedRegistroDetailIds.has(id) && !isRegistroDetailHydrated(state.registros?.[id]) && !pendingRegistroDetailIds.has(id)))]
      .slice(0, limit);
    if (!ids.length) return false;
    ids.forEach((id) => pendingRegistroDetailIds.add(id));
    Promise.all(ids.map((id) => ensureRegistroDetail(id)))
      .finally(() => {
        ids.forEach((id) => pendingRegistroDetailIds.delete(id));
        if (typeof onDone === 'function') onDone();
      });
    return true;
  };
  const askSensitivePassword = async (title, html, withReason = false) => {
    const result = await openIosSwal({
      title,
      html: `<div class="swal-stack-fields"><sl-input id="produccionSecurePass" type="password" class="swal2-input" placeholder="${window.ljSensitivePasswordLabel}" autocomplete="new-password" name="produccion-secure-pass" autocapitalize="off" autocorrect="off" spellcheck="false" password-toggle></sl-input>${withReason ? '<sl-textarea id="produccionSecureReason" class="swal2-textarea" placeholder="Motivo" resize="auto"></sl-textarea><div class="d-flex flex-wrap gap-2 mt-2"><sl-button variant="default" type="button" class="inventario-threshold-btn" data-quick-reason="error de produccion">Error de producción</sl-button></div>' : ''}${html || ''}</div>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Validar',
      cancelButtonText: 'Cancelar',
      customClass: { popup: 'produccion-secure-alert', confirmButton: 'primary', cancelButton: 'secondary' },
      didOpen: () => {
        const passNode = document.getElementById('produccionSecurePass');
        if (passNode) {
          passNode.value = '';
          passNode.setAttribute('readonly', 'readonly');
          setTimeout(() => passNode.removeAttribute('readonly'), 60);
          passNode.focus({ preventScroll: true });
        }
        document.querySelectorAll('[data-quick-reason]').forEach((button) => {
          button.addEventListener('click', () => {
            const reasonNode = document.getElementById('produccionSecureReason');
            if (!reasonNode) return;
            reasonNode.value = normalizeValue(button.dataset.quickReason);
            reasonNode.focus({ preventScroll: true });
          });
        });
      },
      preConfirm: async () => {
        const entered = normalizeValue(document.getElementById('produccionSecurePass')?.value);
        if (!entered || !(await window.ljVerifySensitivePassword(entered))) {
          Swal.showValidationMessage('Clave incorrecta.');
          return false;
        }
        const reason = normalizeValue(document.getElementById('produccionSecureReason')?.value);
        if (withReason && !reason) {
          Swal.showValidationMessage('Ingresá un motivo.');
          return false;
        }
        return { reason };
      }
    });
    return result;
  };
  // Agrega una entrada escribiendo sólo su propio nodo (antes leía y reescribía toda la auditoría, ~7 MB).
  const appendAudit = async ({ action, productionId = '', before = null, after = null, reason = '' }) => {
    const id = makeId('audit');
    const entry = stripUndefinedDeep({
      id,
      action,
      productionId,
      user: getCurrentUserLabel(),
      reason: normalizeValue(reason),
      createdAt: nowTs(),
      before,
      after
    });
    await window.dbLaJamoneraRest.write(`${AUDIT_PATH}/${id}`, entry);
  };
  const updateEntryMovement = (entry, movement) => {
    const next = { ...entry };
    next.movementHistory = Array.isArray(next.movementHistory) ? [...next.movementHistory] : [];
    next.movementHistory.unshift(movement);
    return next;
  };
  const usageToBaseQty = (usage = {}, fallbackUnit = 'kilos') => {
    const usedQty = Number(usage?.usedQty);
    const usedUnit = normalizeValue(usage?.usedUnit) || fallbackUnit;
    if (Number.isFinite(usedQty) && usedQty > 0) {
      const baseQty = toBase(usedQty, usedUnit);
      if (Number.isFinite(baseQty) && baseQty > 0) return baseQty;
    }
    const kilosUsed = Number(usage?.kilosUsed);
    if (Number.isFinite(kilosUsed) && kilosUsed > 0) return kilosUsed * 1000;
    return 0;
  };
  const applyPlanOnInventory = (inventorySource, plan, productionId, productionDate, mode = 'consume') => {
    // Copia: antes se modificaba el inventario en memoria aunque después el guardado fallara o se cancelara
    // (stock «fantasma» que el siguiente guardado escribía en la base).
    const inventoryNext = { ...safeObject(inventorySource) };
    inventoryNext.items = { ...safeObject(inventoryNext.items) };
    const ingredientPlans = Array.isArray(plan?.ingredientPlans) ? plan.ingredientPlans : [];
    const safeProductionId = normalizeValue(productionId);
    const safeProductionDate = normalizeValue(productionDate) || toIsoDate();
    ingredientPlans.forEach((item) => {
      const ingredientId = normalizeValue(item?.ingredientId);
      if (!ingredientId) return;
      const record = safeObject(inventoryNext.items?.[ingredientId]);
      const nextEntries = Array.isArray(record.entries) ? [...record.entries] : [];
      const lots = Array.isArray(item?.lots) ? item.lots : [];
      lots.forEach((lot) => {
        const index = nextEntries.findIndex((entry) => normalizeValue(entry.id) === normalizeValue(lot?.entryId));
        if (index === -1) return;
        const entry = { ...nextEntries[index] };
        const entryUnit = normalizeValue(entry.unit || lot?.unit || item?.ingredientUnit || 'kilos') || 'kilos';
        const fullQty = parseNumber(entry?.qty);
        const maxQty = Number.isFinite(fullQty) && fullQty > 0 ? fullQty : Number.POSITIVE_INFINITY;
        const currentAvailableQty = getEntryAvailableQty(entry);
        entry.productionUsage = Array.isArray(entry.productionUsage) ? [...entry.productionUsage] : [];
        let safeAmount = 0;
        if (mode === 'restore') {
          const keepUsages = [];
          let restoreBaseQty = 0;
          entry.productionUsage.forEach((usage) => {
            if (normalizeValue(usage?.productionId) === safeProductionId) {
              restoreBaseQty += usageToBaseQty(usage, entryUnit);
            } else {
              keepUsages.push(usage);
            }
          });
          entry.productionUsage = keepUsages;
          safeAmount = Number.isFinite(restoreBaseQty) && restoreBaseQty > 0
            ? Number(fromBase(restoreBaseQty, entryUnit).toFixed(4))
            : 0;
          if (safeAmount <= 0) {
            nextEntries[index] = entry;
            return;
          }
          entry.availableQty = Number(Math.min(maxQty, currentAvailableQty + safeAmount).toFixed(4));
          entry.availableBase = Number(Math.max(0, toBase(entry.availableQty, entryUnit)).toFixed(6));
        } else {
          const takeBaseQty = Number(lot?.takeBaseQty);
          const fallbackTakeBaseQty = toBase(lot?.takeQty || 0, lot?.unit || item?.ingredientUnit || entryUnit);
          const safeTakeBaseQty = Number.isFinite(takeBaseQty) && takeBaseQty > 0 ? takeBaseQty : fallbackTakeBaseQty;
          const amountInEntryUnit = fromBase(safeTakeBaseQty, entryUnit);
          safeAmount = Number.isFinite(amountInEntryUnit) ? Number(amountInEntryUnit.toFixed(4)) : 0;
          if (safeAmount <= 0) return;
          entry.availableQty = Number(Math.max(0, currentAvailableQty - safeAmount).toFixed(4));
          entry.availableBase = Number(Math.max(0, toBase(entry.availableQty, entryUnit)).toFixed(6));
          entry.productionUsage.unshift({
            id: makeId('usage'),
            productionId: safeProductionId,
            producedAt: nowTs(),
            productionDate: safeProductionDate,
            expiryDateAtProduction: isEntryNoPerecedero(entry) ? 'No perecedero' : normalizeValue(entry.expiryDate),
            kilosUsed: Number((Number(safeTakeBaseQty || 0) / 1000).toFixed(4)),
            usedQty: Number(lot?.takeQty || 0),
            usedUnit: normalizeValue(lot?.unit || item?.ingredientUnit || entryUnit),
            usedBaseQty: Number(safeTakeBaseQty || 0),
            lotNumber: normalizeValue(entry.lotNumber) || normalizeValue(entry.invoiceNumber) || entry.id,
            ingredientLot: normalizeValue(entry.lotNumber) || normalizeValue(entry.invoiceNumber) || entry.id,
            ingredientEntryId: entry.id,
            ingredientId
          });
        }
        if (!Number.isFinite(Number(entry.availableBase))) {
          entry.availableBase = Number(Math.max(0, toBase(entry.availableQty, entryUnit)).toFixed(6));
        }
        const nextAvailableKg = Number((toBase(entry.availableQty, entryUnit) / 1000).toFixed(4));
        entry.availableKg = nextAvailableKg;
        entry.lotStatus = entry.availableQty <= 0 ? 'consumido_en_produccion' : 'disponible';
        const moveType = mode === 'consume' ? 'consumo_produccion' : 'reversion_produccion';
        nextEntries[index] = updateEntryMovement(entry, {
          type: moveType,
          productionId: safeProductionId,
          qty: Number(safeAmount.toFixed(4)),
          qtyUnit: entryUnit,
          createdAt: nowTs(),
          productionDate: safeProductionDate,
          user: getCurrentUserLabel(),
          reference: safeProductionId,
          observation: mode === 'consume' ? 'Consumo FEFO en producción' : 'Restitución por anulación/edición'
        });
      });
      const stockBase = nextEntries.reduce((acc, entry) => {
        const availableBase = Number(entry?.availableBase);
        if (Number.isFinite(availableBase) && availableBase >= 0) return acc + availableBase;
        return acc + Math.max(0, Number(toBase(getEntryAvailableQty(entry), entry?.unit || record.stockUnit || item?.ingredientUnit || 'kilos') || 0));
      }, 0);
      const stockKg = nextEntries.reduce((acc, entry) => acc + getEntryAvailableKg(entry), 0);
      inventoryNext.items[ingredientId] = {
        ...record,
        entries: nextEntries,
        stockBase: Number(stockBase.toFixed(6)),
        stockKg: Number(stockKg.toFixed(4))
      };
    });
    return inventoryNext;
  };
  const getRecipeIngredientIds = (recipe = {}) => {
    const ids = new Set();
    (Array.isArray(recipe.rows) ? recipe.rows : []).forEach((row) => {
      if (normalizeValue(row?.type) !== 'ingredient') return;
      const ingredientId = normalizeValue(row.ingredientId);
      if (ingredientId) ids.add(ingredientId);
      normalizeRelatedIngredients(row.relatedIngredients).forEach((item) => {
        if (item.ingredientId) ids.add(item.ingredientId);
      });
    });
    return [...ids];
  };
  // strict: si la lectura de algún ingrediente falla se corta con un error. Lo usan los guardados: con la lectura
  // fallida quedaba la copia vieja en memoria y se descontaba sobre ella, pisando lo que otro usuario había
  // consumido o ingresado mientras tanto.
  const ensureInventoryDetailsForIds = async (ids = [], options = {}) => {
    const force = Boolean(options.force);
    const strict = Boolean(options.strict);
    const uniqueIds = [...new Set((Array.isArray(ids) ? ids : []).map(normalizeValue).filter(Boolean))];
    if (!uniqueIds.length) return;
    await window.laJamoneraReady;
    const readErrors = [];
    await Promise.all(uniqueIds.map(async (ingredientId) => {
      const current = safeObject(state.inventario.items?.[ingredientId]);
      const hasEntries = Array.isArray(current.entries);
      if (!force && hasEntries && !current.__indexLite) return;
      try {
        // Forzar = leer del servidor: sin esto la "relectura" podía salir de la caché de 45 s.
        if (force) window.dbLaJamoneraRest.clearCache?.(`/inventario/items/${ingredientId}`);
        const detail = safeObject(await window.dbLaJamoneraRest.read(`/inventario/items/${ingredientId}`));
        if (Object.keys(detail).length) {
          state.inventario.items = safeObject(state.inventario.items);
          state.inventario.items[ingredientId] = { ...current, ...detail, __indexLite: false };
          failedInventoryDetailIds.delete(ingredientId);
        } else {
          failedInventoryDetailIds.add(ingredientId);
        }
      } catch (error) {
        failedInventoryDetailIds.add(ingredientId);
        readErrors.push(ingredientId);
      }
    }));
    if (strict && readErrors.length) {
      throw new Error(`No se pudo leer el inventario actualizado de ${readErrors.length} ingrediente(s); no se guardó nada. Revisá la conexión y probá de nuevo.`);
    }
  };
  const ensureInventoryDetailsForRecipe = async (recipe = {}, options = {}) => {
    await ensureInventoryDetailsForIds(getRecipeIngredientIds(recipe), options);
  };
  const hydrateInventoryDetailsForRecipes = (recipes = [], onDone = null, limit = 30) => {
    const ids = [...new Set((Array.isArray(recipes) ? recipes : []).flatMap((recipe) => getRecipeIngredientIds(recipe))
      .map(normalizeValue)
      .filter((id) => {
        if (!id || pendingInventoryDetailIds.has(id) || failedInventoryDetailIds.has(id)) return false;
        const current = safeObject(state.inventario.items?.[id]);
        return !Array.isArray(current.entries) || current.__indexLite;
      }))].slice(0, limit);
    if (!ids.length) return false;
    ids.forEach((id) => pendingInventoryDetailIds.add(id));
    ensureInventoryDetailsForIds(ids)
      .then(() => {
        (Array.isArray(recipes) ? recipes : []).forEach((recipe) => {
          if (recipe?.id) state.analysis[recipe.id] = analyzeRecipe(recipe);
        });
      })
      .finally(() => {
        ids.forEach((id) => pendingInventoryDetailIds.delete(id));
        if (typeof onDone === 'function') onDone();
      });
    return true;
  };
  const getInventoryIdsFromPlans = (...plans) => [...new Set(plans.flatMap((plan) =>
    (Array.isArray(plan?.ingredientPlans) ? plan.ingredientPlans : [])
      .map((item) => normalizeValue(item?.ingredientId))
      .filter(Boolean)))];
  // Huella de un registro de inventario: lotes, disponible y cantidad de movimientos/consumos de cada uno. Sirve para
  // saber si alguien (POS, autoegreso, otro usuario) lo movió entre la lectura y la escritura.
  const inventoryRecordFingerprint = (record) => JSON.stringify((Array.isArray(record?.entries) ? record.entries : [])
    .map((entry) => [
      normalizeValue(entry?.id),
      Number(entry?.availableQty ?? -1),
      Number(entry?.availableKg ?? -1),
      Array.isArray(entry?.movementHistory) ? entry.movementHistory.length : 0,
      Array.isArray(entry?.productionUsage) ? entry.productionUsage.length : 0
    ]));
  // Toma la huella de los registros tal como están en memoria (recién leídos), antes de aplicarles el descuento.
  const captureInventoryBaseline = (ids = [], inventory = state.inventario) => [...new Set((Array.isArray(ids) ? ids : []).map(normalizeValue).filter(Boolean))]
    .reduce((acc, ingredientId) => {
      acc[ingredientId] = inventoryRecordFingerprint(inventory?.items?.[ingredientId]);
      return acc;
    }, {});
  const INVENTORY_CHANGED_MESSAGE = 'El inventario de un insumo cambió mientras se guardaba (venta del local, egreso automático u otro usuario). No se guardó ese insumo: revisá y volvé a intentar.';
  // baseline: si viene, antes de escribir cada registro se relee del servidor (sin caché) y, si su huella no es la
  // de la lectura usada para calcular, no se escribe: guardar el registro entero pisaría ese movimiento.
  const writeInventoryRecords = async (inventory, ids = [], { baseline = null } = {}) => {
    const uniqueIds = [...new Set((Array.isArray(ids) ? ids : []).map(normalizeValue).filter(Boolean))];
    // Una fila del índice (sin lotes) nunca se guarda como si fuera el registro completo: el servidor borraría
    // todos los lotes del ingrediente. Pasaba cuando fallaba la lectura del detalle (sin red, 429, tiempo agotado).
    const withoutDetail = uniqueIds.filter((ingredientId) => inventory?.items?.[ingredientId]?.__indexLite);
    if (withoutDetail.length) {
      throw new Error(`No se pudo leer el detalle de inventario de ${withoutDetail.length} ingrediente(s); no se guardó el inventario. Reintentá en unos segundos.`);
    }
    // Primero se controlan TODOS (en paralelo) y recién después se escribe: si uno cambió no queda nada a medias.
    if (baseline) {
      const checked = uniqueIds.filter((ingredientId) => Object.prototype.hasOwnProperty.call(baseline, ingredientId));
      const changed = await Promise.all(checked.map(async (ingredientId) => {
        window.dbLaJamoneraRest.clearCache?.(`/inventario/items/${ingredientId}`);
        const fresh = await window.dbLaJamoneraRest.read(`/inventario/items/${ingredientId}`);
        return inventoryRecordFingerprint(fresh) !== baseline[ingredientId];
      }));
      if (changed.some(Boolean)) {
        const error = new Error(INVENTORY_CHANGED_MESSAGE);
        error.code = 'inventory_changed';
        throw error;
      }
    }
    for (const ingredientId of uniqueIds) {
      await window.dbLaJamoneraRest.write(`/inventario/items/${ingredientId}`, stripUndefinedDeep(safeObject(inventory?.items?.[ingredientId])));
    }
  };
  const writeInventoryRecordsForPlans = async (inventory, ...plans) => {
    const options = plans.length && plans[plans.length - 1]?.baseline ? plans.pop() : {};
    await writeInventoryRecords(inventory, getInventoryIdsFromPlans(...plans), options);
  };
  const initialsFromName = (value) => normalizeValue(value)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((item) => item.charAt(0).toUpperCase())
    .join('');
  const initialsFromPersonName = (value) => {
    const words = normalizeValue(value)
      .split(/\s+/)
      .map((item) => item.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ]/g, ''))
      .filter(Boolean);
    if (words.length < 2) return '';
    return words.slice(0, 2).map((item) => item.charAt(0).toUpperCase()).join('');
  };
  const getDispatchUserRole = (user) => normalizeValue(user?.cargo || user?.role || user?.puesto || user?.position || user?.jobTitle || 'Sin cargo');
  const renderUserAvatar = (user) => {
    const photoUrl = sanitizeImageUrl(user?.photoUrl);
    if (photoUrl) {
      return `<span class="user-avatar-thumb"><span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-produccion-user-photo" src="${escapeHtml((window.ljThumb || String)(photoUrl))}" alt="${escapeHtml(user.fullName || user.email || 'Usuario')}" loading="lazy" decoding="async"></span>`;
    }
    const initials = initialsFromName(user?.fullName || user?.email || '');
    return `<span class="user-avatar-thumb user-avatar-initials">${initials ? escapeHtml(initials) : '<sl-icon name="person-fill"></sl-icon>'}</span>`;
  };
  const prepareThumbLoaders = (selector) => {
    const list = Array.from(document.querySelectorAll(selector));
    list.forEach((img) => {
      const parent = img.closest('.user-avatar-thumb, .receta-thumb-wrap, .produccion-hero-avatar, .inventario-trace-avatar, .inventario-print-photo-wrap, .recipe-inline-avatar-wrap, .recipe-suggest-avatar-wrap, .produccion-trace-ingredient-avatar') || img.parentElement;
      const siblingSpinner = img.previousElementSibling?.classList?.contains('thumb-loading') ? img.previousElementSibling : null;
      const spinner = parent?.querySelector('.thumb-loading') || siblingSpinner;
      const done = () => {
        img.classList.add('is-loaded');
        spinner?.remove();
      };
      if (img.complete && img.naturalWidth > 0) {
        done();
      } else {
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', () => { spinner?.remove(); }, { once: true });
        if (typeof img.decode === 'function') {
          img.decode().then(done).catch(() => {});
        }
        setTimeout(() => {
          if (!img.classList.contains('is-loaded')) {
            spinner?.remove();
          }
        }, 7000);
      }
    });
  };
  const waitPrintAssets = async (printWindow) => {
    const images = [...(printWindow?.document?.images || [])];
    if (!images.length) return;
    await Promise.all(images.map((img) => new Promise((resolve) => {
      if (img.complete) {
        resolve();
        return;
      }
      const done = () => resolve();
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    })));
  };
  const preloadPrintImages = async (urls = []) => {
    const unique = [...new Set((Array.isArray(urls) ? urls : []).filter(Boolean))];
    if (!unique.length) return;
    Swal.fire({
      title: 'Preparando impresión...',
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Preparando impresión"></sl-spinner></div>',
      allowOutsideClick: false,
      showConfirmButton: false,
      customClass: {
        popup: 'ios-alert produccion-loading-alert',
        title: 'ios-alert-title',
        htmlContainer: 'ios-alert-text'
      }
    });
    try {
      await Promise.all(unique.map((url) => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => resolve();
        img.src = url;
      })));
    } finally {
      if (Swal.isVisible()) Swal.close();
    }
  };
  const openIosSwal = (options) => {
    const incoming = safeObject(options?.customClass);
    const joinClass = (base, extra) => [base, extra].filter(Boolean).join(' ').trim();
    const reserved = new Set(['popup', 'title', 'htmlContainer', 'confirmButton', 'cancelButton', 'denyButton']);
    const passthrough = Object.fromEntries(Object.entries(incoming).filter(([key]) => !reserved.has(key)));
    // LJAlert se apila solo sobre el sl-dialog abierto: no hace falta target ni returnFocus.
    const { target, returnFocus, buttonsStyling, ...rest } = safeObject(options);
    return Swal.fire({
      ...rest,
      customClass: {
        ...passthrough,
        popup: joinClass('ios-alert', incoming.popup),
        title: joinClass('ios-alert-title', incoming.title),
        htmlContainer: joinClass('ios-alert-text', incoming.htmlContainer),
        confirmButton: incoming.confirmButton || 'primary',
        cancelButton: incoming.cancelButton || 'secondary',
        denyButton: incoming.denyButton || 'warning'
      }
    });
  };
  // Una exportación a la vez: un segundo clic mientras se baja ExcelJS o se arma el archivo lo descargaba dos veces.
  let styledExcelBusy = false;
  const exportStyledExcel = async (options) => {
    if (styledExcelBusy) {
      // Se avisa en vez de ignorar el clic en silencio (puede ser otra exportación distinta).
      await openIosSwal({ title: 'Excel en preparación', html: '<p>Ya se está generando un Excel. Esperá a que se descargue y probá de nuevo.</p>', icon: 'info', confirmButtonText: 'Entendido' });
      return;
    }
    styledExcelBusy = true;
    try {
      await runStyledExcelExport(options);
    } finally {
      styledExcelBusy = false;
    }
  };
  const runStyledExcelExport = async ({ fileName, sheetName, headers, rows, headerFill }) => {
    // ExcelJS se baja recién acá (ya no en cada carga de página).
    await window.ljLib?.('exceljs');
    if (!window.ExcelJS) {
      await openIosSwal({ title: 'Excel no disponible', html: '<p>No se pudo cargar la librería de Excel. Revisá la conexión y probá de nuevo.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return;
    }
    const wb = new window.ExcelJS.Workbook();
    const ws = wb.addWorksheet(sheetName);
    ws.columns = headers.map((header) => ({ header, key: header, width: 24 }));
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    const headerRow = ws.getRow(1);
    headerRow.height = 24;
    const headerArgb = normalizeValue(headerFill) || 'FF1F7AE8';
    headerRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerArgb } };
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
      const tone = data.__tone === 'trace' ? 'FFFFECEF' : data.__tone === 'group_parent' ? 'FFF0F2F5' : data.__tone === 'movement_in' ? 'FFECFDF3' : data.__tone === 'movement_out' ? 'FFFFF1F2' : data.__tone === 'internal_use' ? 'FFFFF2E3' : data.__tone === 'resolution_yellow' ? 'FFFFF6D9' : data.__tone === 'assal_total' ? 'FFFCE4E4' : (index % 2 === 0 ? 'FFF5F8FF' : 'FFEAF1FF');
      row.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: tone } };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFD8E2F5' } },
          left: { style: 'thin', color: { argb: 'FFD8E2F5' } },
          bottom: { style: 'thin', color: { argb: 'FFD8E2F5' } },
          right: { style: 'thin', color: { argb: 'FFD8E2F5' } }
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        const colHeader = headers[cell.col - 1];
        if (data.__tone === 'trace' || data.__tone === 'internal_use') {
          cell.font = { color: { argb: 'FF1F2A44' }, bold: false };
        } else if (data.__tone === 'group_parent') {
          cell.font = { color: { argb: 'FF334155' }, bold: true };
        } else if (data.__tone === 'movement_in') {
          if (colHeader === 'Tipo' || colHeader === 'Código' || colHeader === 'Cantidad (kg)') {
            cell.font = { color: { argb: 'FF17803D' }, bold: true };
          } else {
            cell.font = { color: { argb: 'FF111827' }, bold: false };
          }
        } else if (data.__tone === 'movement_out') {
          if (colHeader === 'Tipo' || colHeader === 'Código' || colHeader === 'Cantidad (kg)') {
            cell.font = { color: { argb: 'FFB4232A' }, bold: true };
          } else {
            cell.font = { color: { argb: 'FF111827' }, bold: false };
          }
        } else if (data.__tone === 'assal_total') {
          cell.font = { color: { argb: 'FFB4232A' }, bold: true };
        }
      });
      if (data.__mergeAcross) {
        ws.mergeCells(row.number, 1, row.number, headers.length);
        const mergedCell = row.getCell(1);
        mergedCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      }
    });
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };
  const isHighlightedResolutionType = (type) => ['decommissioned', 'sold_counter'].includes(normalizeValue(type));
  const readMinKgForRecipe = (recipeId) => {
    const local = parseNumber(state.config.recipeMinKg?.[recipeId]);
    if (Number.isFinite(local) && local > 0) return local;
    return parsePositive(state.config.globalMinKg, 1);
  };
  const persistConfig = async () => {
    await window.laJamoneraReady;
    // Si la configuración no se pudo leer, state.config tiene los valores por defecto: guardarla borraba el RNE,
    // el logo, los umbrales y las preferencias reales.
    if (state.configLoadFailed) {
      const message = 'No se pudo leer la configuración de Producción; no se guardó para no pisarla. Recargá la página y probá de nuevo.';
      await openIosSwal({ title: 'Configuración no guardada', html: `<p>${message}</p>`, icon: 'error', confirmButtonText: 'Entendido' });
      throw new Error(message);
    }
    await window.dbLaJamoneraRest.write(CONFIG_PATH, state.config);
  };
  const uploadImageToStorage = async (file, folder) => {
    const safeName = String(file?.name || 'logo').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9._-]/g, '');
    const refPath = `${folder}/${Date.now()}_${safeName}`;
    const ref = window.storageLaJamonera.ref().child(refPath);
    await ref.put(file);
    return ref.getDownloadURL();
  };

  // Inputs de archivo: quedan nativos y ocultos; los dispara un sl-button (delegado en document).
  const filePickerHtml = (inputId, accept, extraAttrs = '') => `<span class="image-file-picker"><input id="${inputId}" class="image-file-input" type="file" accept="${accept}" ${extraAttrs} hidden><sl-button variant="default" type="button" data-prod-file-pick="${inputId}"><i slot="prefix" class="fa-solid fa-upload"></i>Elegir archivo</sl-button><span class="image-file-name" data-prod-file-name="${inputId}">Ningún archivo seleccionado</span></span>`;
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest?.('[data-prod-file-pick]');
    if (trigger && !trigger.disabled) document.getElementById(trigger.dataset.prodFilePick)?.click();
  });
  document.addEventListener('change', (event) => {
    const input = event.target;
    if (input?.tagName !== 'INPUT' || input.type !== 'file' || !input.id) return;
    document.querySelectorAll(`[data-prod-file-name="${input.id}"]`).forEach((node) => {
      node.textContent = input.files?.[0]?.name || 'Ningún archivo seleccionado';
    });
  });
  const runWithBackSpinner = async (task) => {
    const modalContent = LJModal.body(produccionModal);
    if (!modalContent) {
      await task();
      return;
    }
    if (window.getComputedStyle(modalContent).position === 'static') {
      modalContent.style.position = 'relative';
    }
    document.querySelectorAll('.produccion-dispatch-floating-suggest').forEach((node) => node.remove());
    const overlay = document.createElement('div');
    overlay.className = 'modal-local-overlay';
    overlay.innerHTML = '<div class="modal-local-overlay-card"><sl-spinner class="meta-spinner-login" aria-label="Actualizando"></sl-spinner></div>';
    // .lj-dialog-body scrollea: el overlay cubre sólo lo visible.
    overlay.style.top = `${modalContent.scrollTop}px`;
    overlay.style.bottom = 'auto';
    overlay.style.height = `${modalContent.clientHeight}px`;
    modalContent.appendChild(overlay);
    try {
      await task();
    } finally {
      overlay.remove();
    }
  };
  const setStateView = (view) => {
    state.view = view;
    if (view !== 'list' && state.draftsTick) {
      clearInterval(state.draftsTick);
      state.draftsTick = null;
    }
    nodes.loading.classList.toggle('d-none', view !== 'loading');
    nodes.empty.classList.toggle('d-none', view !== 'empty');
    nodes.data.classList.toggle('d-none', view !== 'list');
    nodes.editor.classList.toggle('d-none', view !== 'editor');
  };
  const updateProduccionListScrollHint = () => {
    if (!nodes.list) return;
    const hasOverflow = nodes.list.scrollHeight > nodes.list.clientHeight + 4;
    const isAtEnd = nodes.list.scrollTop + nodes.list.clientHeight >= nodes.list.scrollHeight - 4;
    nodes.list.classList.toggle('has-scroll-hint', hasOverflow && !isAtEnd);
  };
  const getRecipes = () => Object.values(safeObject(state.recetas));
  const getThumbPlaceholder = () => `<span class="image-placeholder-circle-2">${BASE_ICON}</span>`;
  const activeReservations = () => Object.values(safeObject(state.reservas))
    .filter((item) => Number(item?.expiresAt || 0) > nowTs() && item.status !== 'released');
  const getDraftExpiryTs = (draft) => Number(draft?.updatedAt || 0) + RESERVE_TTL_MS;
  const getDraftRemainingMs = (draft) => getDraftExpiryTs(draft) - nowTs();
  const formatCountdown = (remainingMs) => {
    const safeMs = Math.max(0, Number(remainingMs || 0));
    const mins = Math.floor(safeMs / 60000);
    const secs = Math.floor((safeMs % 60000) / 1000);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };
  const getRecipeDraftLockInfo = (recipeId) => {
    const relevantDrafts = Object.values(safeObject(state.drafts)).filter((draft) => (
      normalizeValue(draft?.recipeId) === normalizeValue(recipeId)
      && normalizeValue(draft?.status || 'active') === 'active'
      && getDraftRemainingMs(draft) > 0
    ));
    if (!relevantDrafts.length) return null;
    const draftWithTime = relevantDrafts.reduce((best, draft) => {
      if (!best) return draft;
      return getDraftExpiryTs(draft) > getDraftExpiryTs(best) ? draft : best;
    }, null);
    const reservationMap = safeObject(state.reservas);
    const blockedKg = relevantDrafts.reduce((acc, draft) => {
      const reservationId = normalizeValue(draft?.reservationId);
      const reservation = reservationMap[reservationId];
      if (!reservation || reservation.status !== 'active' || Number(reservation.expiresAt || 0) <= nowTs()) return acc;
      const locks = Array.isArray(reservation.locks) ? reservation.locks : [];
      const reservedKg = locks.reduce((sum, lock) => {
        const reservedBase = Number(lock?.reservedBaseQty);
        if (Number.isFinite(reservedBase) && reservedBase > 0) return sum + (reservedBase / 1000);
        const fallbackBase = toBase(lock?.reservedQty, lock?.unit);
        return sum + ((Number.isFinite(fallbackBase) && fallbackBase > 0) ? (fallbackBase / 1000) : 0);
      }, 0);
      return acc + reservedKg;
    }, 0);
    return {
      blockedKg: Number(blockedKg.toFixed(2)),
      remainingMs: getDraftRemainingMs(draftWithTime)
    };
  };
  const reservedByOthersForEntry = (ingredientId, entryId, unit) => {
    const baseUnit = normalizeLower(unit);
    const baseMeta = getUnitMeta(baseUnit);
    return activeReservations().reduce((acc, reservation) => {
      if (reservation.ownerSessionId === sessionId) return acc;
      const locks = Array.isArray(reservation?.locks) ? reservation.locks : [];
      locks.forEach((lock) => {
        if (lock.ingredientId !== ingredientId) return;
        if (entryId && lock.entryId && lock.entryId !== entryId) return;
        const lockMeta = getUnitMeta(lock.unit || baseUnit);
        if (lockMeta.category !== baseMeta.category) return;
        const lockBase = Number(lock.reservedBaseQty || toBase(lock.reservedQty, lock.unit || baseUnit) || 0);
        acc += fromBase(lockBase, baseUnit);
      });
      return acc;
    }, 0);
  };
  const getInventoryAvailability = (ingredientId, targetUnit, productionDateIso = toIsoDate()) => {
    const record = safeObject(state.inventario.items?.[ingredientId]);
    if (isInfiniteStockRecord(record)) {
      return {
        available: INFINITE_STOCK_AVAILABLE_QTY,
        total: INFINITE_STOCK_AVAILABLE_QTY,
        futureAvailable: 0,
        hasExpired: false,
        hasFuture: false,
        incompatibleUnits: [],
        nextToExpire: null,
        nextEntryDate: '',
        infiniteStock: true
      };
    }
    const entries = Array.isArray(record.entries) ? record.entries : [];
    const targetMeta = getUnitMeta(targetUnit);
    if (!entries.length) {
      const stockUnit = normalizeValue(record.stockUnit || targetUnit || 'kilos');
      const stockMeta = getUnitMeta(stockUnit);
      let base = Number(record.stockBase);
      if ((!Number.isFinite(base) || base <= 0) && targetMeta.category === 'peso') {
        const stockKg = Number(record.stockKg || 0);
        base = Number.isFinite(stockKg) ? stockKg * 1000 : 0;
      }
      if (stockMeta.category !== targetMeta.category || !Number.isFinite(base)) {
        base = 0;
      }
      const reserved = reservedByOthersForEntry(ingredientId, '', stockUnit);
      const reservedBase = toBase(reserved, stockUnit);
      const net = Math.max(0, base - (Number.isFinite(reservedBase) ? reservedBase : 0));
      return {
        available: fromBase(net, targetUnit),
        total: fromBase(base, targetUnit),
        futureAvailable: 0,
        hasExpired: false,
        hasFuture: false,
        incompatibleUnits: [],
        nextToExpire: null,
        nextEntryDate: ''
      };
    }
    const aggregate = entries.reduce((acc, entry) => {
      const qty = getEntryAvailableQty(entry);
      if (!Number.isFinite(qty) || qty <= 0) return acc;
      const entryMeta = getUnitMeta(entry.unit);
      const entryBase = qty * entryMeta.factor;
      const reservedQty = reservedByOthersForEntry(ingredientId, entry.id, entry.unit);
      const reservedBase = toBase(reservedQty, entry.unit);
      const netBase = Math.max(0, entryBase - (Number.isFinite(reservedBase) ? reservedBase : 0));
      const expiryIso = isEntryNoPerecedero(entry) ? '' : normalizeValue(entry.expiryDate);
      const expiredForDate = expiryIso && expiryIso < productionDateIso;
      if (entryMeta.category === targetMeta.category) {
        const entryDate = getEntryDateIso(entry);
        const futureForDate = isEntryFutureForProductionDate(entry, productionDateIso);
        if (futureForDate) {
          acc.futureBase += netBase;
          acc.hasFuture = true;
          if (entryDate && (!acc.nextEntryDate || entryDate < acc.nextEntryDate)) acc.nextEntryDate = entryDate;
          return acc;
        }
        acc.totalBase += netBase;
        if (!expiredForDate) acc.usableBase += netBase;
      } else {
        acc.incompatible.push(entry.unit || 'sin unidad');
      }
      if (expiredForDate) acc.hasExpired = true;
      if (!acc.nextToExpire && expiryIso) acc.nextToExpire = expiryIso;
      return acc;
    }, { totalBase: 0, usableBase: 0, futureBase: 0, incompatible: [], hasExpired: false, hasFuture: false, nextToExpire: null, nextEntryDate: '' });
    return {
      available: fromBase(aggregate.usableBase, targetUnit),
      total: fromBase(aggregate.totalBase, targetUnit),
      futureAvailable: fromBase(aggregate.futureBase, targetUnit),
      hasExpired: aggregate.hasExpired,
      hasFuture: aggregate.hasFuture,
      incompatibleUnits: aggregate.incompatible,
      nextToExpire: aggregate.nextToExpire,
      nextEntryDate: aggregate.nextEntryDate
    };
  };
  const getExpiredKgForIngredient = (ingredientId, productionDateIso = toIsoDate()) => {
    const record = safeObject(state.inventario.items?.[ingredientId]);
    if (isInfiniteStockRecord(record)) return 0;
    const entries = Array.isArray(record.entries) ? record.entries : [];
    return entries.reduce((acc, entry) => {
      const expiryIso = isEntryNoPerecedero(entry) ? '' : normalizeValue(entry.expiryDate);
      if (!expiryIso || expiryIso >= productionDateIso) return acc;
      const availableKg = getEntryAvailableKg(entry);
      if (!Number.isFinite(availableKg) || availableKg <= 0.0001) return acc;
      return acc + availableKg;
    }, 0);
  };
  const formatDateRangeForRecipe = (recipe) => {
    const ingredientRows = (Array.isArray(recipe?.rows) ? recipe.rows : []).filter((row) => row.type === 'ingredient' && row.ingredientId);
    let minEntry = '';
    let maxExpiry = '';
    ingredientRows.forEach((row) => {
      const record = safeObject(state.inventario.items?.[row.ingredientId]);
      const entries = Array.isArray(record.entries) ? record.entries : [];
      entries.forEach((entry) => {
        const availableQty = getEntryAvailableQty(entry);
        if (!Number.isFinite(availableQty) || availableQty <= 0.0001) return;
        const entryDate = normalizeValue(entry.entryDate);
        const expiryDate = isEntryNoPerecedero(entry) ? '' : normalizeValue(entry.expiryDate);
        if (entryDate && (!minEntry || entryDate < minEntry)) minEntry = entryDate;
        if (expiryDate && (!maxExpiry || expiryDate > maxExpiry)) maxExpiry = expiryDate;
      });
    });
    if (!minEntry && !maxExpiry) return 'sin rango disponible';
    return `${minEntry || '-'} a ${maxExpiry || '-'}`;
  };

  const getRecipeExpiredDateWindows = (recipe, analysis, todayIso = toIsoDate()) => {
    const requirementRows = Array.isArray(analysis?.requirements) ? analysis.requirements : [];
    const ingredientIds = new Set();
    requirementRows.forEach((requirement) => {
      const missingFresh = Number(requirement?.missingForMin || 0) > 0.0001;
      const coveredWithExpired = Number(requirement?.missingForMinIncludingExpired || 0) <= 0.0001;
      const includeByCoverage = missingFresh && coveredWithExpired;
      const includeByExpiredPresence = Boolean(requirement?.hasExpired);
      if (!includeByCoverage && !includeByExpiredPresence) return;
      if (includeByCoverage || includeByExpiredPresence) ingredientIds.add(normalizeValue(requirement.ingredientId));
      (Array.isArray(requirement.relatedOptions) ? requirement.relatedOptions : []).forEach((option) => {
        const hasExpiredCoverage = Number(option?.totalCoverageKg || 0) > Number(option?.coverageKg || 0);
        if (hasExpiredCoverage || option?.hasExpired) ingredientIds.add(normalizeValue(option.ingredientId));
      });
    });
    return [...ingredientIds].map((ingredientId) => {
      if (!ingredientId) return null;
      const record = safeObject(state.inventario.items?.[ingredientId]);
      const entries = Array.isArray(record.entries) ? record.entries : [];
      let from = '';
      let to = '';
      entries.forEach((entry) => {
        const availableQty = getEntryAvailableQty(entry);
        if (!Number.isFinite(availableQty) || availableQty <= 0.0001) return;
        if (isEntryNoPerecedero(entry)) return;
        const entryDate = normalizeValue(entry.entryDate);
        const expiryDate = normalizeValue(entry.expiryDate);
        if (!expiryDate || expiryDate >= todayIso) return;
        if (entryDate && (!from || entryDate < from)) from = entryDate;
        if (!to || expiryDate > to) to = expiryDate;
      });
      if (!from && !to) return null;
      return {
        ingredientName: capitalize(state.ingredientes?.[ingredientId]?.name || ingredientId || 'Ingrediente'),
        from,
        to
      };
    }).filter(Boolean);
  };

  const getRecipeExpiredKg = (recipe, productionDateIso = toIsoDate()) => {
    const ingredientRows = (Array.isArray(recipe?.rows) ? recipe.rows : []).filter((row) => row.type === 'ingredient' && row.ingredientId);
    const uniqueIds = [...new Set(ingredientRows.map((row) => row.ingredientId))];
    return uniqueIds.reduce((acc, ingredientId) => acc + getExpiredKgForIngredient(ingredientId, productionDateIso), 0);
  };
  const normalizeRelatedIngredients = (list = []) => (Array.isArray(list) ? list : [])
    .map((item) => ({
      ingredientId: normalizeValue(item?.ingredientId),
      ingredientName: normalizeValue(item?.ingredientName || state.ingredientes?.[item?.ingredientId]?.name),
      maxPercent: normalizeValue(item?.maxPercent)
    }))
    .filter((item) => item.ingredientId && normalizeLower(item.ingredientName));
  // Un sustituto repetido (o el mismo ingrediente como sustituto de sí mismo) contaba dos veces su stock: inflaba el
  // máximo producible y el plan podía tomar dos veces el mismo lote.
  const getRequirementRelatedOptions = (row, neededPerKg, unit, productionDateIso) => normalizeRelatedIngredients(row?.relatedIngredients)
    .filter((item, index, list) => item.ingredientId !== normalizeValue(row?.ingredientId)
      && list.findIndex((other) => other.ingredientId === item.ingredientId) === index)
    .map((item) => {
      const ingredient = state.ingredientes[item.ingredientId];
      const availability = getInventoryAvailability(item.ingredientId, unit, productionDateIso);
      const percentValue = Number(String(item.maxPercent || '').replace(',', '.'));
      const maxShare = Number.isFinite(percentValue) && percentValue > 0 ? Math.max(0, Math.min(1, percentValue / 100)) : 1;
      const maxCoverageKg = neededPerKg > 0 ? (availability.available / neededPerKg) : 0;
      const totalCoverageKg = neededPerKg > 0 ? (availability.total / neededPerKg) : 0;
      const futureCoverageKg = neededPerKg > 0 ? (availability.futureAvailable / neededPerKg) : 0;
      return {
        ingredientId: item.ingredientId,
        ingredientName: capitalize(item.ingredientName || ingredient?.name || 'Ingrediente relacionado'),
        maxPercent: item.maxPercent,
        maxShare,
        unit,
        available: availability.available,
        totalAvailable: availability.total,
        futureAvailable: availability.futureAvailable,
        coverageKg: Math.max(0, maxCoverageKg),
        totalCoverageKg: Math.max(0, totalCoverageKg),
        futureCoverageKg: Math.max(0, futureCoverageKg),
        hasExpired: availability.hasExpired,
        hasFuture: availability.hasFuture,
        nextEntryDate: normalizeValue(availability.nextEntryDate),
        infiniteStock: Boolean(availability.infiniteStock)
      };
    })
    .filter((item) => item.ingredientId);
  const computeMaxKgWithCaps = (sources = []) => {
    const valid = sources.filter((item) => Number(item.coverageKg || 0) > 0.0001);
    if (!valid.length) return 0;
    let low = 0;
    let high = valid.reduce((sum, item) => sum + Number(item.coverageKg || 0), 0);
    for (let i = 0; i < 32; i += 1) {
      const mid = (low + high) / 2;
      const supplied = valid.reduce((sum, item) => {
        const cap = Number(item.maxShare || 1);
        const maxForTarget = cap >= 1 ? Number(item.coverageKg || 0) : Math.min(Number(item.coverageKg || 0), mid * cap);
        return sum + maxForTarget;
      }, 0);
      if (supplied >= mid) {
        low = mid;
      } else {
        high = mid;
      }
    }
    return Number(low.toFixed(4));
  };
  const allocateAcrossFefoGroup = ({ entries = [], remaining = 0, requirement, productionDateIso, warnings, loteAntiguo = false, takenInPlan = null }) => {
    const lots = [];
    let pending = Number(remaining || 0);
    if (pending <= 0 || !entries.length) return { lots, remaining: 0 };
    // «Próximo a vencer» = vence dentro de 2 días de la fecha de producción. Antes se calculaba con
    // new Date('AAAA-MM-DD') (medianoche UTC = 21 h del día anterior en Argentina) y la ventana era de 1 día.
    const soonLimitIso = addDaysToIso(productionDateIso, 2);
    const availableGroup = entries.map((entry) => {
      const entryUnit = normalizeLower(entry.unit || requirement.unit);
      // En lote antiguo usamos la cantidad ORIGINAL e ignoramos reservas vigentes:
      // no se descuenta stock, sólo se arma la trazabilidad histórica.
      const entryQty = loteAntiguo ? getEntryOriginalQty(entry) : getEntryAvailableQty(entry);
      const reservedByOther = loteAntiguo ? 0 : reservedByOthersForEntry(requirement.ingredientId, entry.id, entryUnit);
      const takenByThisPlan = takenInPlan ? takenInPlan(requirement.ingredientId, entry, entryUnit) : 0;
      const available = Math.max(0, entryQty - reservedByOther - takenByThisPlan);
      const expiryIso = isEntryNoPerecedero(entry) ? '' : normalizeValue(entry.expiryDate);
      const futureForDate = isEntryFutureForProductionDate(entry, productionDateIso);
      const status = futureForDate ? 'future' : (!expiryIso || expiryIso >= productionDateIso ? 'ok' : 'expired');
      const isSoon = status === 'ok' && expiryIso && expiryIso >= productionDateIso && expiryIso <= soonLimitIso;
      const availableInReqUnit = fromBase(toBase(available, entryUnit), requirement.unit);
      return { entry, entryUnit, available, availableInReqUnit, expiryIso, status, isSoon };
    }).filter((item) => item.availableInReqUnit > 0.0001);
    const eligible = availableGroup.filter((item) => item.status === 'ok');
    const totalEligible = eligible.reduce((sum, item) => sum + item.availableInReqUnit, 0);

    availableGroup.forEach((item) => {
      if (item.isSoon) warnings.push(`${requirement.name}: lote próximo a vencer (${item.expiryIso}).`);
      const lotNumber = normalizeValue(item.entry.lotNumber) || normalizeValue(item.entry.invoiceNumber) || item.entry.id;
      let take = 0;
      if (item.status === 'ok' && totalEligible > 0 && pending > 0) {
        const proportional = pending * (item.availableInReqUnit / totalEligible);
        take = Math.min(item.availableInReqUnit, proportional);
      }
      lots.push({
        ingredientId: requirement.ingredientId,
        ingredientName: requirement.name,
        ingredientImage: state.ingredientes[requirement.ingredientId]?.imageUrl || '',
        entryId: item.entry.id,
        lotNumber,
        entryDate: item.entry.entryDate || '',
        createdAt: Number(item.entry.createdAt || 0),
        expiryDate: item.expiryIso || (isEntryNoPerecedero(item.entry) ? 'No perecedero' : ''),
        noPerecedero: isEntryNoPerecedero(item.entry),
        isFrozen: Boolean(item.entry.isFrozen || item.entry.frozen),
        frozenAt: normalizeValue(item.entry.frozenAt) || '',
        // Si el lote salió de un desposte, se guarda de qué pieza (para el gráfico de trazabilidad).
        despostadoDe: item.entry.despostadoDe || null,
        // Lote de adobo: de qué lotes de especia salió el batch (para el gráfico de trazabilidad).
        batchDe: item.entry.batchDe || null,
        // PT del ingreso y cómo se armó su lote: la trazabilidad los muestra (también la pública).
        ptNumero: normalizeValue(item.entry.ptNumero) || (normalizeValue(item.entry.ptSolicitud) ? `S/N° (Solic. ${normalizeValue(item.entry.ptSolicitud)})` : ''),
        ptFileUrls: Array.isArray(item.entry.ptFileUrls) ? item.entry.ptFileUrls.filter(Boolean) : [],
        loteDetalle: typeof window.laJamoneraLoteDetalle === 'function'
          ? window.laJamoneraLoteDetalle(item.entry, state.inventario.items?.[requirement.ingredientId], requirement.name)
          : null,
        provider: normalizeValue(item.entry.provider) || '-',
        invoiceNumber: normalizeValue(item.entry.invoiceNumber) || '-',
        invoiceImageUrls: Array.isArray(item.entry.invoiceImageUrls) ? item.entry.invoiceImageUrls : (item.entry.invoiceImageUrl ? [item.entry.invoiceImageUrl] : []),
        unit: requirement.unit,
        takeQty: item.status !== 'ok' ? 0 : Number(take.toFixed(4)),
        takeBaseQty: item.status !== 'ok' ? 0 : Number(toBase(take, requirement.unit).toFixed(6)),
        availableQty: Number(item.available.toFixed(4)),
        availableKg: getEntryAvailableKg(item.entry),
        entryAvailableQty: Number(item.available.toFixed(4)),
        status: item.status === 'future' ? 'future' : (item.status === 'expired' ? 'expired' : (item.isSoon ? 'soon' : 'ok'))
      });
    });

    let extraRemaining = pending - lots.reduce((sum, lot) => sum + Number(lot.takeQty || 0), 0);
    if (extraRemaining > 0.0001) {
      lots.forEach((lot) => {
        if (extraRemaining <= 0.0001 || lot.status !== 'ok') return;
        const remainingCapacity = Math.max(0, Number(((fromBase(toBase(lot.availableQty, requirement.unit), requirement.unit)) - Number(lot.takeQty || 0)).toFixed(4)));
        if (remainingCapacity <= 0.0001) return;
        const extraTake = Math.min(extraRemaining, remainingCapacity);
        lot.takeQty = Number((Number(lot.takeQty || 0) + extraTake).toFixed(4));
        lot.takeBaseQty = Number(toBase(lot.takeQty, requirement.unit).toFixed(6));
        extraRemaining = Math.max(0, Number((extraRemaining - extraTake).toFixed(6)));
      });
    }

    const consumed = lots.reduce((sum, lot) => sum + Number(lot.takeQty || 0), 0);
    pending = Math.max(0, Number((pending - consumed).toFixed(6)));
    return { lots, remaining: pending };
  };
  const analyzeRecipe = (recipe, productionDateIso = toIsoDate()) => {
    const rows = (Array.isArray(recipe.rows) ? recipe.rows : []).filter((row) => row.type === 'ingredient');
    const yieldQty = parseNumber(recipe.yieldQuantity);
    const yieldMeta = getUnitMeta(recipe.yieldUnit);
    const minKg = readMinKgForRecipe(recipe.id);
    if (!Number.isFinite(yieldQty) || yieldQty <= 0 || yieldMeta.category !== 'peso') {
      return {
        status: 'danger', statusText: 'Configuración inválida', maxKg: 0, progress: 0, canProduce: false,
        errors: ['La receta debe tener rendimiento en unidad de peso para calcular producción.'],
        requirements: [], missingForMin: [], hasExpired: false, minKg
      };
    }
    const yieldKg = toBase(yieldQty, recipe.yieldUnit) / 1000;
    const requirements = [];
    const errors = [];
    rows.forEach((row) => {
      const reqQty = parseNumber(row.quantity);
      const unit = normalizeLower(row.unit);
      if (!row.ingredientId || !Number.isFinite(reqQty) || reqQty <= 0 || !unit) return;
      const neededPerKg = reqQty / yieldKg;
      const availability = getInventoryAvailability(row.ingredientId, unit, productionDateIso);
      const relatedOptions = getRequirementRelatedOptions(row, neededPerKg, unit, productionDateIso);
      const coverage = neededPerKg > 0 ? Math.max(0, availability.available) / neededPerKg : 0;
      const totalCoverage = neededPerKg > 0 ? Math.max(0, availability.total) / neededPerKg : 0;
      const futureCoverage = neededPerKg > 0 ? Math.max(0, availability.futureAvailable) / neededPerKg : 0;
      const effectiveCoverage = computeMaxKgWithCaps([{ coverageKg: coverage, maxShare: 1 }, ...relatedOptions.map((item) => ({ coverageKg: item.coverageKg, maxShare: item.maxShare }))]);
      const effectiveTotalCoverage = computeMaxKgWithCaps([{ coverageKg: totalCoverage, maxShare: 1 }, ...relatedOptions.map((item) => ({ coverageKg: item.totalCoverageKg, maxShare: item.maxShare }))]);
      const effectiveFutureCoverage = computeMaxKgWithCaps([{ coverageKg: coverage + futureCoverage, maxShare: 1 }, ...relatedOptions.map((item) => ({ coverageKg: Number(item.coverageKg || 0) + Number(item.futureCoverageKg || 0), maxShare: item.maxShare }))]);
      const substituteCoverage = Math.max(0, effectiveCoverage - coverage);
      const substituteCoverageIncludingExpired = Math.max(0, effectiveTotalCoverage - totalCoverage);
      const nextEntryDate = minIsoDate([
        normalizeValue(availability.nextEntryDate),
        ...relatedOptions.map((item) => normalizeValue(item.nextEntryDate))
      ]);
      const infiniteRelatedShare = relatedOptions
        .filter((item) => item.infiniteStock)
        .reduce((sum, item) => sum + Math.max(0, Number(item.maxShare || 1)), 0);
      const hasFullInfiniteCoverage = Boolean(availability.infiniteStock || infiniteRelatedShare >= 0.9999);
      if (availability.incompatibleUnits.length) {
        errors.push(`Esta receta contiene unidades incompatibles para cálculo automático. Revisá ${capitalize(row.ingredientName)}.`);
      }
      requirements.push({
        ingredientId: row.ingredientId,
        name: capitalize(row.ingredientName || state.ingredientes[row.ingredientId]?.name || 'Ingrediente'),
        unit,
        neededPerKg,
        available: availability.available,
        totalAvailable: availability.total,
        futureAvailable: availability.futureAvailable,
        directCoverage: coverage,
        directTotalCoverage: totalCoverage,
        directFutureCoverage: futureCoverage,
        coverage: effectiveCoverage,
        totalCoverage: effectiveTotalCoverage,
        futureCoverage: Math.max(0, effectiveFutureCoverage - effectiveCoverage),
        relatedOptions,
        hasRelatedCoverage: relatedOptions.some((item) => item.coverageKg > 0.0001 || item.totalCoverageKg > 0.0001),
        substitutionCount: relatedOptions.length,
        substituteCoverage,
        substituteCoverageIncludingExpired,
        missingForMin: Math.max(0, (neededPerKg * minKg) - (availability.available + (substituteCoverage * neededPerKg))),
        missingForMinIncludingExpired: Math.max(0, (neededPerKg * minKg) - (availability.total + (substituteCoverageIncludingExpired * neededPerKg))),
        hasExpired: availability.hasExpired || relatedOptions.some((item) => item.hasExpired),
        hasFuture: availability.hasFuture || relatedOptions.some((item) => item.hasFuture),
        nextEntryDate,
        infiniteStock: hasFullInfiniteCoverage,
        hasInfiniteStockSource: Boolean(availability.infiniteStock || relatedOptions.some((item) => item.infiniteStock))
      });
    });
    if (!requirements.length) {
      return {
        status: 'danger', statusText: 'Sin insumos', maxKg: 0, progress: 0, canProduce: false,
        errors: ['La receta no tiene ingredientes válidos para producción.'],
        requirements: [], missingForMin: [], hasExpired: false, minKg
      };
    }
    const minCoverage = Math.min(...requirements.map((item) => item.coverage));
    const minTotalCoverage = Math.min(...requirements.map((item) => item.totalCoverage));
    const maxKg = Math.max(0, minCoverage);
    const maxKgIncludingExpired = Math.max(0, minTotalCoverage);
    const readyCount = requirements.filter((item) => item.missingForMin <= 0.0001).length;
    const readyCountIncludingExpired = requirements.filter((item) => item.missingForMinIncludingExpired <= 0.0001).length;
    const progress = Math.max(0, Math.min(100, (readyCount / Math.max(requirements.length, 1)) * 100));
    const progressIncludingExpired = Math.max(0, Math.min(100, (readyCountIncludingExpired / Math.max(requirements.length, 1)) * 100));
    const canProduce = maxKg >= minKg;
    const canProduceConsideringExpired = maxKgIncludingExpired >= minKg;
    const missingForMin = requirements.filter((item) => item.missingForMin > 0.0001);
    const missingForMinIncludingExpired = requirements.filter((item) => item.missingForMinIncludingExpired > 0.0001);
    const hasExpired = requirements.some((item) => item.hasExpired);
    const futureRequirements = requirements.filter((item) => item.hasFuture && item.missingForMin > 0.0001);
    const nextAvailableDate = maxIsoDate(futureRequirements.map((item) => item.nextEntryDate));
    const futureKg = futureRequirements.reduce((sum, item) => sum + Number(item.futureAvailable || 0), 0);
    const hasInfiniteStock = requirements.some((item) => item.infiniteStock);
    let status = 'danger';
    let statusText = 'Faltan insumos';
    if (canProduce) {
      status = 'success';
      statusText = 'Disponible';
    } else if (!canProduce && canProduceConsideringExpired) {
      status = 'warning';
      statusText = 'Stock vencido';
    } else if (progress >= 50) {
      status = 'warning';
      statusText = 'Stock parcial';
    }
    const expiredKg = getRecipeExpiredKg(recipe, productionDateIso);
    return {
      status,
      statusText,
      maxKg,
      maxKgIncludingExpired,
      progress,
      progressIncludingExpired,
      canProduce,
      canProduceConsideringExpired,
      errors,
      requirements,
      missingForMin,
      missingForMinIncludingExpired,
      hasExpired,
      hasFuture: requirements.some((item) => item.hasFuture),
      futureRequirements,
      nextAvailableDate,
      futureKg: Number(futureKg.toFixed(4)),
      hasInfiniteStock,
      minKg,
      expiredKg
    };
  };
  const sortEntriesFEFO = (entries = []) => [...entries].sort((a, b) => {
    const expiryA = isEntryNoPerecedero(a) ? '9999-12-31' : (normalizeValue(a.expiryDate) || '9999-12-31');
    const expiryB = isEntryNoPerecedero(b) ? '9999-12-31' : (normalizeValue(b.expiryDate) || '9999-12-31');
    if (expiryA !== expiryB) return expiryA.localeCompare(expiryB);
    return Number(a.createdAt || 0) - Number(b.createdAt || 0);
  });
  const getDispatchRecordsList = () => Object.values(safeObject(state.reparto?.registros));
  // Si la lectura falla se corta con un error (y se reintenta la próxima vez): antes quedaba «sin salidas» y, por
  // ejemplo, se podía eliminar una producción que ya tenía repartos vinculados.
  const ensureRepartoRecordsLoaded = async () => {
    if (state.repartoRecordsLoaded) return;
    await window.laJamoneraReady;
    let registros = null;
    let readFailed = false;
    try {
      registros = await window.dbLaJamoneraRest.read(`${REPARTO_PATH}/registros`);
    } catch (error) {
      readFailed = true;
      registros = null;
    }
    if (!registros) {
      try {
        registros = await window.dbLaJamoneraRest.read(`${LEGACY_REPARTO_PATH}/registros`);
      } catch (error) {
        registros = null;
      }
    }
    if (!registros && readFailed) {
      throw new Error('No se pudieron leer las salidas de productos. Revisá la conexión y probá de nuevo.');
    }
    state.reparto.registros = safeObject(registros);
    state.repartoRecordsLoaded = true;
  };
  // Para la card: devuelve la próxima producción NO vencida con stock disponible,
  // junto con su fecha de vto y los días restantes. Si todos están vencidos o
  // no hay producciones con stock, retorna nulls.
  const getRecipeNextExpiryMeta = (recipeId) => {
    const todayIso = toIsoDate();
    const candidates = getRegistrosList()
      .filter((item) => normalizeValue(item.recipeId) === normalizeValue(recipeId) && normalizeValue(item.status) !== 'anulada')
      .map((registro) => {
        const expiryIso = resolveProductExpiryIso(registro);
        const availableKg = getDispatchAvailableByProductionId(registro?.id);
        const days = expiryIso ? getIsoDiffDays(expiryIso, todayIso) : Number.NaN;
        return { registro, expiryIso, availableKg, days };
      })
      .filter((c) => c.availableKg > 0.0001 && c.expiryIso);

    if (!candidates.length) return { hasStock: false, expiryIso: '', days: null, availableKg: 0, expired: false };
    // Ordenar por días ascendente (los más próximos a vencer primero).
    candidates.sort((a, b) => Number(a.days || 0) - Number(b.days || 0));
    // Preferir el primer NO vencido; si todos vencidos, devolver el primero (peor vencido).
    const firstValid = candidates.find((c) => Number.isFinite(c.days) && c.days >= 0) || candidates[0];
    return {
      hasStock: true,
      expiryIso: firstValid.expiryIso,
      days: Number.isFinite(firstValid.days) ? firstValid.days : null,
      availableKg: Number(firstValid.availableKg.toFixed(3)),
      expired: Number.isFinite(firstValid.days) && firstValid.days < 0
    };
  };

  // Cantidad de días del período "Egresados" en la card. Configurable por el
  // usuario clickeando el label "(Xd)". Se persiste en localStorage.
  const getEgresadosPeriodDays = () => {
    try {
      const stored = Number(localStorage.getItem('produccion_egresados_period_days'));
      if (Number.isFinite(stored) && stored > 0 && stored <= 365) return stored;
    } catch (_) {}
    return 7;
  };
  const setEgresadosPeriodDays = (days) => {
    const value = Math.max(1, Math.min(365, Math.round(Number(days) || 7)));
    try { localStorage.setItem('produccion_egresados_period_days', String(value)); } catch (_) {}
    return value;
  };

  // Calcula producido/disponible/egresados como la suma por-producción del
  // disponible real. Esto es lo que ve el modal "Stock de [producto]" y es
  // la fuente de verdad. Antes sumábamos repartos desde getDispatchRecordsList()
  // pero ese array está vacío cuando se carga desde reparto_index (lite), lo
  // que daba disponibles inflados (produced - 0 = produced).
  const computeProducedStockFromRegistros = (recipeId, periodDays) => {
    const myRegistros = getRegistrosList()
      .filter((item) => normalizeValue(item.recipeId) === normalizeValue(recipeId) && normalizeValue(item.status) !== 'anulada');
    const produced = myRegistros.reduce((acc, item) => acc + Number(item.quantityKg || 0), 0);
    // Disponible: suma per-producción del disponible real (mismo cálculo que
    // hace el modal "Stock de [producto]"). Funciona aunque getDispatchRecordsList
    // esté vacío porque getDispatchAvailableByProductionId lee de productIndex.
    const available = myRegistros.reduce((acc, item) => acc + getDispatchAvailableByProductionId(item.id), 0);
    const dispatched = Math.max(0, produced - available);

    // Egresados en período N días: usamos productIndex.movements (que sí está
    // disponible aunque registros de reparto estén lite).
    const now = Date.now();
    const periodAgo = now - (periodDays * 24 * 60 * 60 * 1000);
    const indexedEntry = safeObject(state.reparto?.productIndex?.[recipeId]);
    const movementsOut = Object.values(safeObject(indexedEntry.movements))
      .filter((m) => normalizeValue(m?.type) === 'egreso' && Number(m?.at || 0) >= periodAgo)
      .reduce((acc, m) => acc + Math.abs(Number(m?.qtyKg || 0)), 0);
    // Si productIndex no tiene movements, fallback a sumar desde reparto.registros.
    const lastWeekOut = movementsOut > 0 ? movementsOut : getDispatchRecordsList().reduce((acc, reparto) => {
      const createdAt = Number(reparto.createdAt || 0);
      if (!Number.isFinite(createdAt) || createdAt < periodAgo) return acc;
      const products = Array.isArray(reparto.products) ? reparto.products : [];
      return acc + products
        .filter((row) => normalizeValue(row.recipeId) === normalizeValue(recipeId))
        .reduce((sum, row) => sum + Math.abs(Number(row.qtyKg || 0)), 0);
    }, 0);
    return {
      produced: Number(produced.toFixed(3)),
      dispatched: Number(dispatched.toFixed(3)),
      available: Number(available.toFixed(3)),
      lastWeekOut: Number(lastWeekOut.toFixed(3))
    };
  };

  const getProducedStockMeta = (recipeId) => {
    const periodDays = getEgresadosPeriodDays();
    // Siempre usamos el cálculo per-producción (es la fuente de verdad y
    // coincide exactamente con el modal "Stock de [producto]"). Antes hacíamos
    // un cruzado con productIndex.availableKg que podía estar stale.
    const real = computeProducedStockFromRegistros(recipeId, periodDays);
    return { ...real, periodDays };
  };
  const getRecipeHistoryRows = (recipeId) => {
    const indexed = safeObject(state.reparto?.productIndex?.[recipeId]);
    const rows = Object.values(safeObject(indexed.movements))
      .sort((a, b) => Number(b.at || 0) - Number(a.at || 0));
    return rows;
  };
  const rebuildProductIndexFromHistory = () => {
    state.reparto.productIndex = {};
    getRegistrosList()
      .filter((item) => normalizeValue(item.status) !== 'anulada')
      .forEach((registro) => {
        appendRecipeMovement(registro.recipeId, {
          id: `ing_${registro.id}`,
          type: 'ingreso',
          qtyKg: Number(registro.quantityKg || 0),
          at: Number(registro.createdAt || 0) || nowTs(),
          sourceId: registro.id,
          sourceCode: registro.id,
          label: 'Producción confirmada',
          date: registro.productionDate
        });
      });
    getDispatchRecordsList().forEach((reparto) => {
      const products = Array.isArray(reparto.products) ? reparto.products : [];
      products.forEach((product) => {
        appendRecipeMovement(product.recipeId, {
          id: `egr_${reparto.id}_${product.recipeId}`,
          type: 'egreso',
          qtyKg: Number(product.qtyKg || 0),
          at: Number(reparto.createdAt || 0) || nowTs(),
          sourceId: reparto.id,
          sourceCode: reparto.code,
          label: 'Reparto guardado',
          date: reparto.dispatchDate
        });
      });
    });
  };
  const buildPlanForRecipe = (recipe, qtyKg, productionDateIso = toIsoDate(), options = {}) => {
    const analysis = analyzeRecipe(recipe, productionDateIso);
    const ingredientPlans = [];
    const conflicts = [];
    const warnings = [];
    // Lo que este mismo plan ya tomó de cada lote (unidad base). Varias filas de la receta pueden caer en el
    // mismo ingrediente (p. ej. "Carne de res" y "Recortes" sustituidas por cuarto delantero): sin esto cada
    // fila veía el lote entero y se asignaba dos veces el mismo stock. En lote antiguo no se descuenta stock.
    const takenInPlanBase = {};
    const takenKey = (ingredientId, entryId) => `${normalizeValue(ingredientId)}::${normalizeValue(entryId)}`;
    const takenInPlan = options.loteAntiguo
      ? null
      : (ingredientId, entry, entryUnit) => fromBase(Number(takenInPlanBase[takenKey(ingredientId, entry.id)] || 0), entryUnit);
    const registerTaken = (lot) => {
      const base = Number(lot?.takeBaseQty || 0);
      if (base <= 0) return;
      const key = takenKey(lot.ingredientId, lot.entryId);
      takenInPlanBase[key] = Number((Number(takenInPlanBase[key] || 0) + base).toFixed(6));
    };
    analysis.requirements.forEach((requirement) => {
      const rowNeed = requirement.neededPerKg * qtyKg;
      let remaining = rowNeed;
      const consumeIngredientSource = ({ ingredientId, ingredientName, maxShare = 1, isSubstitute = false }) => {
        const plannedNeed = Math.min(remaining, rowNeed * Math.max(0, Number(maxShare || 0)));
        if (plannedNeed <= 0.0001) return;
        const record = safeObject(state.inventario.items?.[ingredientId]);
        if (isInfiniteStockRecord(record)) {
          const plannedUsed = Number(plannedNeed.toFixed(4));
          remaining = Math.max(0, Number((remaining - plannedUsed).toFixed(6)));
          ingredientPlans.push({
            ingredientId,
            ingredientName,
            ingredientUnit: requirement.unit,
            neededQty: plannedUsed,
            availableQty: INFINITE_STOCK_AVAILABLE_QTY,
            missingQty: 0,
            sourceIngredientId: requirement.ingredientId,
            sourceIngredientName: requirement.name,
            substitutionLabel: isSubstitute ? `Sustituye a ${requirement.name}` : '',
            isSubstitute,
            infiniteStock: true,
            noTraceability: true,
            compraLocal: Boolean(record.compraLocal),
            // Compra CF del día (cebolla, verdeo): lote = fecha de producción DDMMAAAA, sin ingreso que descontar.
            lots: record.loteFechaProduccion ? [{
              lotNumber: formatIsoToDmyCompact(productionDateIso),
              provider: 'Compra CF (consumidor final)',
              takeQty: plannedUsed,
              unit: requirement.unit,
              entryDate: productionDateIso,
              expiryDate: '',
              invoiceNumber: '',
              compraCF: true
            }] : []
          });
          return;
        }
        const entries = sortEntriesFEFO(Array.isArray(record.entries) ? record.entries : []);
        const reqMeta = getUnitMeta(requirement.unit);
        const groups = [];
        entries.forEach((entry) => {
          const entryUnit = normalizeLower(entry.unit || requirement.unit);
          const entryMeta = getUnitMeta(entryUnit);
          if (entryMeta.category !== reqMeta.category) return;
          const expiryKey = isEntryNoPerecedero(entry) ? '9999-12-31' : (normalizeValue(entry.expiryDate) || '9999-12-31');
          const createdKey = Number(entry.createdAt || 0);
          const key = `${expiryKey}::${createdKey}`;
          let group = groups.find((item) => item.key === key);
          if (!group) {
            group = { key, entries: [] };
            groups.push(group);
          }
          group.entries.push(entry);
        });
        const lots = [];
        let localRemaining = plannedNeed;
        groups.forEach((group) => {
          if (localRemaining <= 0.0001) return;
          const allocation = allocateAcrossFefoGroup({
            entries: group.entries,
            remaining: localRemaining,
            requirement: {
              ingredientId,
              name: ingredientName,
              unit: requirement.unit
            },
            productionDateIso,
            warnings,
            loteAntiguo: Boolean(options.loteAntiguo),
            takenInPlan
          });
          localRemaining = allocation.remaining;
          lots.push(...allocation.lots);
        });
        lots.forEach(registerTaken);
        const plannedUsed = Math.max(0, Number((plannedNeed - localRemaining).toFixed(4)));
        remaining = Math.max(0, Number((remaining - plannedUsed).toFixed(6)));
        const availableQty = lots
          .filter((lot) => lot.status !== 'expired' && lot.status !== 'future')
          .reduce((sum, lot) => sum + Number(lot.availableQty || 0), 0);
        ingredientPlans.push({
          ingredientId,
          ingredientName,
          ingredientUnit: requirement.unit,
          neededQty: Number(plannedNeed.toFixed(4)),
          availableQty: Number(availableQty.toFixed(4)),
          missingQty: Math.max(0, Number(localRemaining.toFixed(4))),
          sourceIngredientId: requirement.ingredientId,
          sourceIngredientName: requirement.name,
          substitutionLabel: isSubstitute ? `Sustituye a ${requirement.name}` : '',
          isSubstitute,
          lots
        });
      };

      // ============================================================
      // Pool FEFO combinado (original + sustitutos): la prioridad la
      // define la antigüedad del lote (vencimiento más próximo primero
      // y, a igual fecha, proporcional al stock disponible), NO el rol
      // de original/sustituto. Los topes por sustituto (maxShare de la
      // receta) se siguen respetando.
      // ============================================================
      const originalSource = {
        ingredientId: requirement.ingredientId,
        ingredientName: requirement.name,
        maxShare: 1,
        isOriginal: true
      };
      const relatedSources = requirement.relatedOptions.map((related) => ({ ...related, isOriginal: false }));
      const originalRecordForPlan = safeObject(state.inventario.items?.[requirement.ingredientId]);

      // Disponibilidad del original en unidad de receta (para el plan
      // informativo cuando el pool no le asigna consumo).
      const computeAvailableInReqUnit = (ingredientId) => {
        const record = safeObject(state.inventario.items?.[ingredientId]);
        const reqMeta = getUnitMeta(requirement.unit);
        return (Array.isArray(record.entries) ? record.entries : []).reduce((sum, entry) => {
          const entryUnit = normalizeLower(entry.unit || requirement.unit);
          if (getUnitMeta(entryUnit).category !== reqMeta.category) return sum;
          const expiryIso = isEntryNoPerecedero(entry) ? '' : normalizeValue(entry.expiryDate);
          if (expiryIso && expiryIso < productionDateIso) return sum;
          if (isEntryFutureForProductionDate(entry, productionDateIso)) return sum;
          const entryQty = options.loteAntiguo ? getEntryOriginalQty(entry) : getEntryAvailableQty(entry);
          const reservedByOther = options.loteAntiguo ? 0 : reservedByOthersForEntry(ingredientId, entry.id, entryUnit);
          const takenByThisPlan = takenInPlan ? takenInPlan(ingredientId, entry, entryUnit) : 0;
          return sum + Math.max(0, fromBase(toBase(Math.max(0, entryQty - reservedByOther - takenByThisPlan), entryUnit), requirement.unit));
        }, 0);
      };

      const soonLimitIso = addDaysToIso(productionDateIso, 2);
      const allocatePooled = (sources, poolNeed) => {
        const substituteNeed = poolNeed;
        const substituteGroups = [];
        const usageByRelated = {};
        const infiniteSources = [];
        sources.forEach((related) => {
          const maxAllowed = Math.min(substituteNeed, rowNeed * Math.max(0, Number(related.maxShare || 0)));
          if (maxAllowed <= 0.0001) return;
          const record = safeObject(state.inventario.items?.[related.ingredientId]);
          if (isInfiniteStockRecord(record)) {
            // Stock infinito no compite por antigüedad: cubre el faltante al final.
            infiniteSources.push({ related, maxAllowed });
            return;
          }
          const entries = sortEntriesFEFO(Array.isArray(record.entries) ? record.entries : []);
          const reqMeta = getUnitMeta(requirement.unit);
          entries.forEach((entry) => {
            const entryUnit = normalizeLower(entry.unit || requirement.unit);
            const entryMeta = getUnitMeta(entryUnit);
            if (entryMeta.category !== reqMeta.category) return;
            const expiryKey = isEntryNoPerecedero(entry) ? '9999-12-31' : (normalizeValue(entry.expiryDate) || '9999-12-31');
            const createdKey = String(Number(entry.createdAt || 0)).padStart(15, '0');
            const key = `${expiryKey}::${createdKey}`;
            let group = substituteGroups.find((item) => item.key === key);
            if (!group) {
              group = { key, entries: [] };
              substituteGroups.push(group);
            }
            group.entries.push({
              entry,
              related,
              maxAllowed
            });
          });
        });
        // FEFO estricto entre TODOS los ingredientes del pool: los grupos se
        // recorren por fecha de vencimiento y antigüedad de carga.
        substituteGroups.sort((a, b) => a.key.localeCompare(b.key));

        substituteGroups.forEach((group) => {
          if (remaining <= 0.0001) return;
          const perRelatedCap = {};
          group.entries.forEach(({ related }) => {
            const alreadyUsed = Number(usageByRelated[related.ingredientId] || 0);
            perRelatedCap[related.ingredientId] = Math.max(0, Number((Math.min(substituteNeed, rowNeed * Math.max(0, Number(related.maxShare || 0))) - alreadyUsed).toFixed(4)));
          });
          const prepared = group.entries.map(({ entry, related }) => {
            const entryUnit = normalizeLower(entry.unit || requirement.unit);
            const entryQty = options.loteAntiguo ? getEntryOriginalQty(entry) : getEntryAvailableQty(entry);
            const reservedByOther = options.loteAntiguo ? 0 : reservedByOthersForEntry(related.ingredientId, entry.id, entryUnit);
            const takenByThisPlan = takenInPlan ? takenInPlan(related.ingredientId, entry, entryUnit) : 0;
            const available = Math.max(0, entryQty - reservedByOther - takenByThisPlan);
            const expiryIso = isEntryNoPerecedero(entry) ? '' : normalizeValue(entry.expiryDate);
            const futureForDate = isEntryFutureForProductionDate(entry, productionDateIso);
            const status = futureForDate ? 'future' : (!expiryIso || expiryIso >= productionDateIso ? 'ok' : 'expired');
            const isSoon = status === 'ok' && expiryIso && expiryIso >= productionDateIso && expiryIso <= soonLimitIso;
            const availableInReqUnit = fromBase(toBase(available, entryUnit), requirement.unit);
            if (isSoon) warnings.push(`${related.ingredientName}: lote próximo a vencer (${expiryIso}).`);
            return { entry, related, entryUnit, available, availableInReqUnit, expiryIso, status, isSoon, takeQty: 0 };
          }).filter((item) => item.availableInReqUnit > 0.0001);
          let groupRemaining = Math.min(remaining, prepared.reduce((sum, item) => sum + (item.status !== 'ok' ? 0 : Math.min(item.availableInReqUnit, perRelatedCap[item.related.ingredientId] || 0)), 0));
          for (let pass = 0; pass < 6 && groupRemaining > 0.0001; pass += 1) {
            const eligible = prepared.filter((item) => item.status === 'ok' && item.availableInReqUnit - item.takeQty > 0.0001 && (perRelatedCap[item.related.ingredientId] || 0) > 0.0001);
            if (!eligible.length) break;
            const totalWeight = eligible.reduce((sum, item) => sum + Math.max(0, item.availableInReqUnit - item.takeQty), 0);
            if (totalWeight <= 0.0001) break;
            eligible.forEach((item) => {
              if (groupRemaining <= 0.0001) return;
              const remainingEntry = Math.max(0, item.availableInReqUnit - item.takeQty);
              const relatedCap = Math.max(0, perRelatedCap[item.related.ingredientId] || 0);
              const share = groupRemaining * (remainingEntry / totalWeight);
              const take = Math.min(remainingEntry, relatedCap, share);
              if (take <= 0.0001) return;
              // Descontamos lo que REALMENTE quedó asignado después de redondear
              // takeQty a 4 decimales. Si restáramos `take` sin redondear, el grupo
              // se daba por servido (groupRemaining ~ 0, sin pasada de sobrante)
              // mientras la suma de los lotes quedaba hasta 0.0003 kg corta: ese
              // resto volvía como faltante y bloqueaba con "faltan 0.00 kilos".
              const previousTake = item.takeQty;
              item.takeQty = Number((previousTake + take).toFixed(4));
              const applied = Number((item.takeQty - previousTake).toFixed(6));
              perRelatedCap[item.related.ingredientId] = Number((relatedCap - applied).toFixed(4));
              groupRemaining = Math.max(0, Number((groupRemaining - applied).toFixed(6)));
            });
          }
          if (groupRemaining > 0.0001) {
            prepared
              .filter((item) => item.status === 'ok')
              .forEach((item) => {
                if (groupRemaining <= 0.0001) return;
                const remainingEntry = Math.max(0, item.availableInReqUnit - item.takeQty);
                const relatedCap = Math.max(0, perRelatedCap[item.related.ingredientId] || 0);
                const take = Math.min(remainingEntry, relatedCap, groupRemaining);
                if (take <= 0.0001) return;
                const previousTake = item.takeQty;
                item.takeQty = Number((previousTake + take).toFixed(4));
                const applied = Number((item.takeQty - previousTake).toFixed(6));
                perRelatedCap[item.related.ingredientId] = Number((relatedCap - applied).toFixed(4));
                groupRemaining = Math.max(0, Number((groupRemaining - applied).toFixed(6)));
              });
          }
          prepared.forEach((item) => {
            const lotNumber = normalizeValue(item.entry.lotNumber) || normalizeValue(item.entry.invoiceNumber) || item.entry.id;
            const lot = {
              ingredientId: item.related.ingredientId,
              ingredientName: item.related.ingredientName,
              ingredientImage: state.ingredientes[item.related.ingredientId]?.imageUrl || '',
              entryId: item.entry.id,
              lotNumber,
              entryDate: item.entry.entryDate || '',
              createdAt: Number(item.entry.createdAt || 0),
              expiryDate: item.expiryIso || (isEntryNoPerecedero(item.entry) ? 'No perecedero' : ''),
              noPerecedero: isEntryNoPerecedero(item.entry),
              isFrozen: Boolean(item.entry.isFrozen || item.entry.frozen),
              frozenAt: normalizeValue(item.entry.frozenAt) || '',
              despostadoDe: item.entry.despostadoDe || null,
              batchDe: item.entry.batchDe || null,
              provider: normalizeValue(item.entry.provider) || '-',
              invoiceNumber: normalizeValue(item.entry.invoiceNumber) || '-',
              invoiceImageUrls: Array.isArray(item.entry.invoiceImageUrls) ? item.entry.invoiceImageUrls : (item.entry.invoiceImageUrl ? [item.entry.invoiceImageUrl] : []),
              unit: requirement.unit,
              takeQty: item.status !== 'ok' ? 0 : Number(item.takeQty.toFixed(4)),
              takeBaseQty: item.status !== 'ok' ? 0 : Number(toBase(item.takeQty, requirement.unit).toFixed(6)),
              availableQty: Number(item.available.toFixed(4)),
              availableKg: getEntryAvailableKg(item.entry),
              entryAvailableQty: Number(item.available.toFixed(4)),
              status: item.status === 'future' ? 'future' : (item.status === 'expired' ? 'expired' : (item.isSoon ? 'soon' : 'ok'))
            };
            const plannedUsed = Number(lot.takeQty || 0);
            if (!plannedUsed && lot.status !== 'expired') return;
            const expectSubstitute = !item.related.isOriginal;
            const existing = ingredientPlans.find((plan) => Boolean(plan.isSubstitute) === expectSubstitute && normalizeValue(plan.ingredientId) === normalizeValue(item.related.ingredientId) && normalizeValue(plan.sourceIngredientId) === normalizeValue(requirement.ingredientId));
            if (existing) {
              existing.neededQty = Number((existing.neededQty + plannedUsed).toFixed(4));
              existing.availableQty = Number((existing.availableQty + Number(lot.availableQty || 0)).toFixed(4));
              existing.lots.push(lot);
            } else {
              ingredientPlans.push({
                ingredientId: item.related.ingredientId,
                ingredientName: item.related.ingredientName,
                ingredientUnit: requirement.unit,
                neededQty: Number(plannedUsed.toFixed(4)),
                availableQty: Number(lot.availableQty || 0),
                missingQty: 0,
                sourceIngredientId: requirement.ingredientId,
                sourceIngredientName: requirement.name,
                substitutionLabel: expectSubstitute ? `Sustituye a ${requirement.name}` : '',
                isSubstitute: expectSubstitute,
                lots: [lot]
              });
            }
            if (plannedUsed > 0.0001) {
              registerTaken(lot);
              usageByRelated[item.related.ingredientId] = Number((Number(usageByRelated[item.related.ingredientId] || 0) + plannedUsed).toFixed(4));
              remaining = Math.max(0, Number((remaining - plannedUsed).toFixed(6)));
            }
          });
        });

        // Fuentes con stock infinito del pool: cubren el faltante al final,
        // sin competir por antigüedad con los lotes reales.
        infiniteSources.forEach(({ related, maxAllowed }) => {
          if (remaining <= 0.0001) return;
          const plannedUsed = Number(Math.min(remaining, maxAllowed).toFixed(4));
          if (plannedUsed <= 0.0001) return;
          const expectSubstitute = !related.isOriginal;
          ingredientPlans.push({
            ingredientId: related.ingredientId,
            ingredientName: related.ingredientName,
            ingredientUnit: requirement.unit,
            neededQty: plannedUsed,
            availableQty: INFINITE_STOCK_AVAILABLE_QTY,
            missingQty: 0,
            sourceIngredientId: requirement.ingredientId,
            sourceIngredientName: requirement.name,
            substitutionLabel: expectSubstitute ? `Sustituye a ${requirement.name}` : '',
            isSubstitute: expectSubstitute,
            infiniteStock: true,
            noTraceability: true,
            lots: []
          });
          usageByRelated[related.ingredientId] = Number((Number(usageByRelated[related.ingredientId] || 0) + plannedUsed).toFixed(4));
          remaining = Math.max(0, Number((remaining - plannedUsed).toFixed(6)));
        });
      };

      if (isInfiniteStockRecord(originalRecordForPlan) || !relatedSources.length) {
        // Original con stock infinito o receta sin sustitutos: consumo directo
        // clásico (original primero, sustitutos sólo para el faltante).
        consumeIngredientSource(originalSource);
        if (remaining > 0.0001 && relatedSources.length) {
          allocatePooled(relatedSources, remaining);
        }
      } else {
        allocatePooled([originalSource, ...relatedSources], rowNeed);
        // Si el pool no le asignó consumo al original (sustitutos más viejos
        // cubrieron todo), dejamos su plan informativo con el stock visible.
        if (!ingredientPlans.some((plan) => !plan.isSubstitute && normalizeValue(plan.ingredientId) === normalizeValue(requirement.ingredientId))) {
          ingredientPlans.push({
            ingredientId: requirement.ingredientId,
            ingredientName: requirement.name,
            ingredientUnit: requirement.unit,
            neededQty: 0,
            availableQty: Number(computeAvailableInReqUnit(requirement.ingredientId).toFixed(4)),
            missingQty: 0,
            sourceIngredientId: requirement.ingredientId,
            sourceIngredientName: requirement.name,
            substitutionLabel: '',
            isSubstitute: false,
            lots: []
          });
        }
      }

      const missing = Math.max(0, Number(remaining.toFixed(4)));
      // Sin trazabilidad si: flag global activo, O el ingrediente está marcado
      // individualmente en options.skipTraceIngredients (Set).
      const skipSet = options.skipTraceIngredients instanceof Set ? options.skipTraceIngredients : null;
      const isSkipped = skipSet ? skipSet.has(normalizeValue(requirement.ingredientId)) : false;
      const sinTrazForThis = options.sinTrazabilidad || isSkipped;
      // Marcamos los plans existentes del ingrediente como noTraceability si está skippeado.
      if (isSkipped) {
        ingredientPlans.forEach((p) => {
          if (normalizeValue(p.sourceIngredientId || p.ingredientId) === normalizeValue(requirement.ingredientId)) {
            p.noTraceability = true;
            p.sinTrazabilidad = true;
          }
        });
      }
      if (missing > 0.0001) {
        if (options.loteAntiguo) {
          // Lote antiguo: avisar pero permitir. No bloquea (no va a conflicts).
          // Los lotes históricos asignados quedan para la trazabilidad; el faltante
          // sólo se informa porque no se descuenta stock.
          warnings.push(`${requirement.name}: los lotes de la fecha ${productionDateIso} no cubren ${formatQty(missing, requirement.unit)}. Se produce igual (sin descontar stock).`);
        } else if (sinTrazForThis) {
          const existingPlan = ingredientPlans.find((p) => normalizeValue(p.ingredientId) === normalizeValue(requirement.ingredientId) && !p.isSubstitute);
          if (existingPlan) {
            // `missing` ya es el faltante total del insumo (lo que no cubrieron lotes ni sustitutos); el plan del
            // original pudo traer su propio faltante parcial: se reemplaza, no se suma (antes quedaba duplicado).
            existingPlan.missingQty = Number(missing.toFixed(4));
            existingPlan.noTraceability = true;
            existingPlan.sinTrazabilidad = true;
          } else {
            ingredientPlans.push({
              ingredientId: requirement.ingredientId,
              ingredientName: requirement.name,
              ingredientUnit: requirement.unit,
              neededQty: Number(missing.toFixed(4)),
              availableQty: 0,
              missingQty: Number(missing.toFixed(4)),
              sourceIngredientId: requirement.ingredientId,
              sourceIngredientName: requirement.name,
              substitutionLabel: '',
              isSubstitute: false,
              noTraceability: true,
              sinTrazabilidad: true,
              lots: []
            });
          }
        } else {
          const lots = ingredientPlans
            .filter((item) => normalizeValue(item.sourceIngredientId || item.ingredientId) === normalizeValue(requirement.ingredientId))
            .flatMap((item) => item.lots || []);
          const hasExpiredWithStock = lots.some((lot) => lot.status === 'expired' && Number(lot.availableQty || 0) > 0.0001);
          const futureLots = lots.filter((lot) => lot.status === 'future' && Number(lot.availableQty || 0) > 0.0001);
          const nextFutureDate = minIsoDate(futureLots.map((lot) => lot.entryDate));
          const futureConflict = nextFutureDate
            ? `${requirement.name}: faltan ${formatQty(missing, requirement.unit)} para la fecha ${productionDateIso}. Hay stock con ingreso posterior (${formatIsoEs(nextFutureDate)}); cambiá la fecha de producción a esa fecha o producí sin trazabilidad para el faltante.`
            : '';
          if (hasExpiredWithStock) {
            conflicts.push(`${requirement.name}: faltan ${formatQty(missing, requirement.unit)} para la fecha ${productionDateIso}. Resolvé vencidos, cambiá el rango de fecha o ingresá un nuevo lote.`);
          } else {
            conflicts.push(futureConflict || `${requirement.name}: faltan ${formatQty(missing, requirement.unit)} para la fecha ${productionDateIso}. Ingresá un nuevo lote o cambiá fecha.`);
          }
        }
      }
    });
    const flatLocks = ingredientPlans.flatMap((item) => item.lots.map((lot) => ({
      ingredientId: lot.ingredientId,
      entryId: lot.entryId,
      reservedQty: lot.takeQty,
      reservedBaseQty: lot.takeBaseQty,
      unit: lot.unit,
      lotNumber: lot.lotNumber
    }))).filter((lock) => Number(lock.reservedQty || 0) > 0.0001);
    return {
      recipeId: recipe.id,
      qtyKg: Number(qtyKg.toFixed(2)),
      productionDate: productionDateIso,
      ingredientPlans,
      locks: flatLocks,
      warnings,
      conflicts,
      isValid: conflicts.length === 0
    };
  };
  // Guarda sólo las reservas que cambian (antes se reescribía la colección entera: miles de filas).
  const patchReservas = async (changes) => {
    if (!Object.keys(changes).length) return;
    await window.dbLaJamoneraRest.update(RESERVAS_PATH, changes);
    state.reservas = { ...safeObject(state.reservas), ...changes };
  };
  const cleanupExpiredReservations = async ({ fresh = true } = {}) => {
    const now = nowTs();
    const reservas = fresh ? safeObject(await window.dbLaJamoneraRest.read(RESERVAS_PATH)) : safeObject(state.reservas);
    state.reservas = reservas;
    const changes = {};
    Object.entries(reservas).forEach(([id, reservation]) => {
      if (!reservation) return;
      if (Number(reservation.expiresAt || 0) <= now && reservation.status === 'active') {
        changes[id] = { ...reservation, status: 'released', releasedAt: now, releasedReason: 'expired' };
      }
    });
    await patchReservas(changes);
  };
  const applyPendingExpiryActionsOnInventory = (inventory) => {
    const pending = safeObject(state.pendingExpiryActions);
    if (!Object.keys(pending).length) return inventory;
    const next = deepClone(safeObject(inventory));
    const rawEntryAvailableQty = (entry) => {
      const available = parseNumber(entry?.availableQty);
      if (Number.isFinite(available) && available >= 0) return available;
      const qty = parseNumber(entry?.qty);
      return Number.isFinite(qty) && qty > 0 ? qty : 0;
    };
    const rawEntryAvailableKg = (entry) => {
      const availableKg = Number(entry?.availableKg);
      if (Number.isFinite(availableKg) && availableKg >= 0) return availableKg;
      const base = toBase(rawEntryAvailableQty(entry), entry?.unit || 'kilos');
      return Number.isFinite(base) ? Number((base / 1000).toFixed(4)) : 0;
    };

    Object.values(safeObject(next.items)).forEach((record) => {
      const entries = Array.isArray(record.entries) ? record.entries : [];
      entries.forEach((entry) => {
        const action = pending[normalizeValue(entry.id)];
        if (!action) return;
        const availableKg = rawEntryAvailableKg(entry);
        const availableQty = rawEntryAvailableQty(entry);
        const qtyKg = Math.max(0, Math.min(Number(action.qtyKg || 0), Number.isFinite(availableKg) ? availableKg : 0));
        if (qtyKg <= 0) return;
        const ratio = Number.isFinite(availableKg) && availableKg > 0 ? (qtyKg / availableKg) : 1;
        const qtyDiscount = Number.isFinite(availableQty) ? (availableQty * ratio) : 0;
        entry.availableKg = Number(Math.max(0, (Number.isFinite(availableKg) ? availableKg : 0) - qtyKg).toFixed(4));
        entry.availableQty = Number(Math.max(0, (Number.isFinite(availableQty) ? availableQty : 0) - qtyDiscount).toFixed(4));
        entry.availableBase = Number(Math.max(0, toBase(entry.availableQty, entry?.unit || record.stockUnit || 'kilos')).toFixed(6));
        entry.expiryResolutions = Array.isArray(entry.expiryResolutions) ? entry.expiryResolutions : [];
        entry.expiryResolutions.unshift({ id: makeId('expiry_resolution'), createdAt: nowTs(), type: action.type, qtyKg: Number(qtyKg.toFixed(4)) });
        entry.movementHistory = Array.isArray(entry.movementHistory) ? entry.movementHistory : [];
        entry.movementHistory.unshift({
          type: 'resolucion_vencido',
          createdAt: nowTs(),
          qty: Number(qtyDiscount.toFixed(4)),
          qtyUnit: normalizeValue(entry?.unit || record.stockUnit || 'kilos'),
          qtyKg: Number(qtyKg.toFixed(4)),
          reference: normalizeValue(action.type),
          observation: action.type === 'decommissioned' ? 'Lote vencido decomisado' : 'Lote vencido vendido en mostrador'
        });
        if (entry.availableKg <= 0.0001) {
          entry.expiryResolutionStatus = action.type;
          entry.status = action.type;
          entry.lotStatus = action.type === 'decommissioned' ? 'decomisado' : 'sin_trazabilidad';
        }
      });
      record.stockBase = Number(entries.reduce((acc, item) => acc + Number(item?.availableBase || 0), 0).toFixed(6));
      record.stockKg = Number(entries.reduce((acc, item) => acc + Number(item?.availableKg || 0), 0).toFixed(4));
    });
    return next;
  };
  const cleanupExpiredDrafts = async ({ fresh = true } = {}) => {
    const drafts = fresh ? safeObject(await window.dbLaJamoneraRest.read(DRAFTS_PATH)) : safeObject(state.drafts);
    const reservas = fresh ? safeObject(await window.dbLaJamoneraRest.read(RESERVAS_PATH)) : safeObject(state.reservas);
    const now = nowTs();
    const nextDrafts = { ...drafts };
    const reservasChanges = {};
    let draftsChanged = false;
    Object.entries(drafts).forEach(([id, draft]) => {
      const draftStatus = normalizeValue(draft?.status || 'active');
      if (draftStatus !== 'active') return;
      if (getDraftRemainingMs(draft) > 0) return;
      delete nextDrafts[id];
      draftsChanged = true;
      const reservationId = normalizeValue(draft?.reservationId);
      const reservation = reservas[reservationId];
      if (reservation?.status === 'active') {
        reservasChanges[reservationId] = {
          ...reservation,
          status: 'released',
          releasedAt: now,
          releasedReason: 'draft_expired'
        };
      }
    });
    // Sólo se borran los borradores vencidos, uno por uno: reescribir la colección entera con esta copia borraba
    // los borradores que otros usuarios crearon mientras tanto.
    if (draftsChanged) {
      await Promise.all(Object.keys(drafts).filter((id) => !(id in nextDrafts)).map((id) => writeDraftRecord(id, null)));
    }
    state.drafts = draftsChanged ? nextDrafts : drafts;
    state.reservas = reservas;
    await patchReservas(reservasChanges);
  };
  const releaseReservation = async (reason = 'manual') => {
    if (!state.activeReservationId) return;
    const reservation = safeObject(state.reservas[state.activeReservationId]);
    if (!reservation || reservation.status !== 'active') {
      state.activeReservationId = '';
      return;
    }
    const next = {
      ...reservation,
      status: 'released',
      releasedAt: nowTs(),
      releasedReason: reason
    };
    await patchReservas({ [state.activeReservationId]: next });
    state.activeReservationId = '';
    if (state.reservationTick) {
      clearInterval(state.reservationTick);
      state.reservationTick = null;
    }
    if (state.draftsTick) {
      clearInterval(state.draftsTick);
      state.draftsTick = null;
    }
  };
  const ensureReservationForPlan = async (plan) => {
    if (!plan?.locks?.length) {
      // Sin nada que reservar (p. ej. todo con stock infinito) no queda bloqueada la reserva anterior.
      if (state.activeReservationId) await releaseReservation('refresh');
      return;
    }
    // Mismo plan que la reserva vigente (mismos lotes y cantidades): no se reescribe nada.
    const current = state.activeReservationId ? safeObject(state.reservas?.[state.activeReservationId]) : null;
    if (current && current.status === 'active'
      && normalizeValue(current.recipeId) === normalizeValue(plan.recipeId)
      && Number(current.expiresAt || 0) - nowTs() > 60 * 1000
      && JSON.stringify(current.locks || []) === JSON.stringify(plan.locks)) return;
    if (state.activeReservationId) await releaseReservation('refresh');
    const reservationId = makeId('reserva');
    const reservation = {
      id: reservationId,
      recipeId: plan.recipeId,
      draftId: state.activeDraftId || '',
      ownerSessionId: sessionId,
      ownerLabel: getCurrentUserLabel(),
      createdAt: nowTs(),
      expiresAt: nowTs() + RESERVE_TTL_MS,
      status: 'active',
      locks: plan.locks
    };
    await patchReservas({ [reservationId]: reservation });
    state.activeReservationId = reservationId;
    if (state.reservationTick) clearInterval(state.reservationTick);
    state.reservationTick = setInterval(async () => {
      const remaining = Number(reservation.expiresAt || 0) - nowTs();
      const badge = nodes.editor.querySelector('#produccionReservaTimer');
      if (badge) {
        const mins = Math.max(0, Math.ceil(remaining / 60000));
        badge.textContent = `Reserva temporal: ${mins} min`;
      }
      if (remaining <= 0) {
        await releaseReservation('expired');
        await openIosSwal({
          title: 'Reserva vencida',
          html: '<p>La reserva temporal de stock venció. Recalculamos disponibilidad.</p>',
          icon: 'warning',
          confirmButtonText: 'Entendido'
        });
        await refreshData();
        renderList();
      }
    }, 5000);
  };
  // La reserva se actualiza en serie y con una pausa: antes cada tecla de la cantidad liberaba y creaba una reserva
  // (2 escrituras por tecla) y, al pisarse esas llamadas, quedaban reservas activas huérfanas que durante 10 minutos
  // le restaban stock disponible a los demás usuarios.
  let reservationSyncChain = Promise.resolve();
  let reservationSyncTimer = null;
  let reservationSyncPlan = null;
  const isReservationTargetActive = (plan) => Boolean(plan?.recipeId)
    && state.view === 'editor'
    && state.editorMode !== 'view'
    && !state.loteAntiguo
    && normalizeValue(state.activeRecipeId) === normalizeValue(plan.recipeId);
  const syncReservationForPlan = (plan) => {
    reservationSyncChain = reservationSyncChain
      .catch(() => {})
      .then(() => (isReservationTargetActive(plan) ? ensureReservationForPlan(plan) : null));
    return reservationSyncChain;
  };
  const cancelReservationSync = () => {
    if (reservationSyncTimer) clearTimeout(reservationSyncTimer);
    reservationSyncTimer = null;
    reservationSyncPlan = null;
  };
  const scheduleReservationSync = (plan, delayMs = 800) => {
    reservationSyncPlan = plan;
    if (reservationSyncTimer) clearTimeout(reservationSyncTimer);
    reservationSyncTimer = setTimeout(() => {
      const target = reservationSyncPlan;
      reservationSyncTimer = null;
      reservationSyncPlan = null;
      syncReservationForPlan(target).catch((error) => console.warn('[Producción] No se pudo actualizar la reserva de stock.', error));
    }, delayMs);
  };
  // Aplica ya la reserva pendiente y espera a que termine (antes de guardar borrador o confirmar).
  const flushReservationSync = async () => {
    if (reservationSyncTimer) {
      const target = reservationSyncPlan;
      cancelReservationSync();
      if (target) syncReservationForPlan(target);
    }
    await reservationSyncChain.catch(() => {});
  };
  // Cada borrador es una fila propia: se escribe o borra sólo ése. Antes se guardaba la colección entera con la copia
  // local y el servidor borraba los borradores que otros usuarios habían creado desde la última lectura.
  const writeDraftRecord = (draftId, value) => window.dbLaJamoneraRest.write(`${DRAFTS_PATH}/${draftId}`, value);
  const persistDraft = async (payload) => {
    const draftId = `${sessionId}_${payload.recipeId}`;
    const draft = {
      id: draftId,
      ownerSessionId: sessionId,
      ownerLabel: getCurrentUserLabel(),
      updatedAt: nowTs(),
      ...payload
    };
    await writeDraftRecord(draftId, stripUndefinedDeep(draft));
    state.drafts = { ...state.drafts, [draftId]: draft };
    state.activeDraftId = draftId;
  };
  const discardDraft = async () => {
    if (!state.activeDraftId) return;
    await writeDraftRecord(state.activeDraftId, null);
    const next = { ...state.drafts };
    delete next[state.activeDraftId];
    state.drafts = next;
    state.activeDraftId = '';
    state.activeReservationId = '';
  };
  const getCurrentDraftForRecipe = (recipeId) => {
    const own = Object.values(safeObject(state.drafts)).find((item) => item.recipeId === recipeId && item.ownerSessionId === sessionId);
    return own || null;
  };
  const getOwnDrafts = () => Object.values(safeObject(state.drafts))
    .filter((item) => item.ownerSessionId === sessionId && item.status === 'active' && item.recipeId && getDraftRemainingMs(item) > 0)
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
  const getDraftReservationCountdown = (draft) => {
    const reservationId = normalizeValue(draft?.reservationId);
    if (!reservationId) return null;
    const reservation = safeObject(state.reservas[reservationId]);
    if (reservation.status !== 'active') return null;
    const remainingMs = Number(reservation.expiresAt || 0) - nowTs();
    if (remainingMs <= 0) return null;
    return formatCountdown(remainingMs);
  };
  const getDraftExpirationCountdown = (draft) => {
    const remainingMs = getDraftRemainingMs(draft);
    if (remainingMs <= 0) return null;
    return formatCountdown(remainingMs);
  };
  const getForeignDraftConflict = (recipeId) => Object.values(safeObject(state.drafts)).find((item) => item.recipeId === recipeId && item.ownerSessionId !== sessionId);
  const openGlobalMinConfig = async () => {
    const currentRne = safeObject(state.config.rne);
    const rneHistoryHtml = (Array.isArray(currentRne.history) && currentRne.history.length)
      ? `<div class="produccion-rne-history">${currentRne.history.map((item, index) => `<article class="produccion-rne-history-item" data-rne-history-item="${index}"><div><strong>Versión ${index + 1}</strong><p><strong>N° RNE:</strong> ${escapeHtml(item.number || '-')}</p><p><strong>Vigencia:</strong> ${escapeHtml(formatIsoEs(item.validFrom || ''))} → ${item.replacedAt || item.savedAt ? escapeHtml(formatDateTime(item.replacedAt || item.savedAt)) : '-'}</p><p><strong>Vencimiento declarado:</strong> ${escapeHtml(formatIsoEs(item.expiryDate || ''))}</p></div><div class="produccion-rne-history-actions">${item.attachmentUrl ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-open-rne-history="${index}"><sl-icon slot="prefix" name="eye"></sl-icon><span>Ver</span></sl-button>` : '<sl-button variant="danger" type="button" class="inventario-no-photo-btn" disabled>Sin adjunto</sl-button>'}<sl-button size="small" variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-delete-rne-history="${index}" aria-label="Eliminar versión de historial"><i class="fa-solid fa-trash"></i></sl-button></div></article>`).join('')}</div>`
      : '<p class="produccion-rne-history-empty">Aún no hay historial de RNE.</p>';
    const result = await openIosSwal({
      title: 'Configuración de Producción',
      html: `<div class="text-center produccion-umbral-form produccion-config-form">
          <label class="lj-label" for="produccionGlobalMinInput"><strong>Umbral global de stock bajo (kg)</strong></label>
          <sl-input id="produccionGlobalMinInput" type="number" min="0" step="0.01" class="swal2-input" value="${Number(state.config.globalMinKg || 1).toFixed(2)}"></sl-input>
          <section class="recipe-step-card step-block inventario-lot-section mt-2 produccion-config-section">
            <button type="button" class="lj-tile inventario-collapse-head inventario-collapse-head-styled produccion-config-toggle" id="logoCompanyToggleBtn" aria-expanded="false">
              <span><span class="recipe-step-number">2</span> <sl-icon name="building"></sl-icon> <strong>Logo Empresa</strong></span>
              <span class="inventario-collapse-summary"><strong><sl-icon name="arrows-fullscreen"></sl-icon></strong></span>
            </button>
            <div id="logoCompanyBody" class="step-content d-none">
              <div class="produccion-company-logo-preview-wrap">
                <span class="produccion-company-logo-preview" id="produccionCompanyLogoPreview">${normalizeValue(state.config.companyLogoUrl) ? `<img src="${state.config.companyLogoUrl}" alt="Logo empresa">` : '<i class="fa-solid fa-image"></i>'}</span>
              </div>
              <div class="produccion-config-actions">
                <sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionOpenLogoViewerBtn" ${normalizeValue(state.config.companyLogoUrl) ? '' : 'disabled'}><i slot="prefix" class="fa-regular fa-eye"></i><span>Visualizar logo</span></sl-button>
              </div>
              ${filePickerHtml('produccionCompanyLogoFile', 'image/*')}
              <small class="text-muted"><strong>Formatos:</strong> JPG, PNG, WEBP o GIF. <strong>Máx:</strong> 5MB.</small>
            </div>
          </section>
          <section class="recipe-step-card step-block inventario-lot-section mt-2 produccion-config-section">
            <button type="button" class="lj-tile inventario-collapse-head inventario-collapse-head-styled produccion-config-toggle" id="rneToggleBtn" aria-expanded="false">
              <span><span class="recipe-step-number">3</span> <sl-icon name="shield-check"></sl-icon> <strong>RNE</strong> • Empresa</span>
              <span class="inventario-collapse-summary"><strong><sl-icon name="arrows-fullscreen"></sl-icon></strong></span>
            </button>
            <div id="rneBody" class="step-content d-none">
              <label class="lj-label" for="produccionRneNumberInput"><strong>Número de RNE</strong></label>
              <sl-input id="produccionRneNumberInput" type="text" placeholder="Ej: 12-34567, RUCA 69354" value="${escapeHtml(currentRne.number || '')}"></sl-input>
              <small class="text-muted">Se permiten números y guion (<strong>-</strong>).</small>
              <label class="lj-label mt-2" for="produccionRneExpiryInput"><strong>Fecha de caducidad</strong></label>
              <input id="produccionRneExpiryInput" type="text" class="lj-input" placeholder="Seleccionar fecha" value="${escapeHtml(currentRne.expiryDate || '')}">
              <div class="inventario-check-row inventario-check-row-compact mt-2"><sl-checkbox id="produccionRneInfiniteInput" ${currentRne.infiniteExpiry ? 'checked' : ''}>Vencimiento infinito (∞)</sl-checkbox></div>
              <label class="lj-label mt-2" for="produccionRneFile"><strong>Archivo adjunto</strong> (PDF o imagen)</label>
              <div class="produccion-rne-file-row">
                ${filePickerHtml('produccionRneFile', 'image/*,application/pdf')}
                <span id="produccionRneFileLoading" class="produccion-rne-upload-loading d-none"><sl-spinner class="meta-spinner-login produccion-rne-spinner" aria-label="Subiendo RNE"></sl-spinner></span>
              </div>
              <small class="text-muted">Se guarda la versión anterior en el historial.</small>
              <div class="produccion-config-actions">
                <sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionOpenRneViewerBtn" ${normalizeValue(currentRne.attachmentUrl) ? '' : 'disabled'}><i slot="prefix" class="fa-regular fa-eye"></i><span>Visualizar adjunto actual</span></sl-button>
                <sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" id="produccionDeleteRneBtn" aria-label="Eliminar RNE actual" ${(normalizeValue(currentRne.number) || normalizeValue(currentRne.attachmentUrl) || (Array.isArray(currentRne.history) && currentRne.history.length)) ? '' : 'disabled'}><i class="fa-solid fa-trash"></i></sl-button>
              </div>
              <div class="produccion-rne-history-wrap">
                <h6><strong>Historial de RNE</strong></h6>
                ${rneHistoryHtml}
              </div>
            </div>
          </section>
        </div>`,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      customClass: {
        popup: 'produccion-umbral-alert'
      },
      didOpen: (popup) => {
        requestAnimationFrame(() => {
          popup.querySelector('#produccionGlobalMinInput')?.focus({ preventScroll: true });
        });
        const setupToggle = (btnId, bodyId) => {
          const toggleBtn = popup.querySelector(btnId);
          const body = popup.querySelector(bodyId);
          toggleBtn?.addEventListener('click', () => {
            const hidden = body?.classList.contains('d-none');
            body?.classList.toggle('d-none', !hidden);
            toggleBtn.setAttribute('aria-expanded', String(hidden));
            toggleBtn.classList.toggle('is-open', Boolean(hidden));
          });
        };
        setupToggle('#logoCompanyToggleBtn', '#logoCompanyBody');
        setupToggle('#rneToggleBtn', '#rneBody');

        const fileInput = popup.querySelector('#produccionCompanyLogoFile');
        const preview = popup.querySelector('#produccionCompanyLogoPreview');
        const logoViewerBtn = popup.querySelector('#produccionOpenLogoViewerBtn');
        const rneViewerBtn = popup.querySelector('#produccionOpenRneViewerBtn');
        const deleteRneBtn = popup.querySelector('#produccionDeleteRneBtn');

        const setLoading = () => {
          if (!preview) return;
          preview.innerHTML = '<span class="produccion-company-logo-loading"><sl-spinner class="meta-spinner produccion-company-logo-spinner" aria-label="Cargando logo"></sl-spinner></span>';
        };
        const setFallback = () => {
          if (!preview) return;
          preview.innerHTML = '<i class="fa-solid fa-image"></i>';
        };
        const setImage = (url) => {
          const safeUrl = normalizeValue(url);
          if (!safeUrl) {
            setFallback();
            return;
          }
          setLoading();
          const image = new Image();
          image.alt = 'Logo empresa';
          image.src = safeUrl;
          image.onload = () => {
            if (!preview) return;
            preview.innerHTML = '';
            preview.appendChild(image);
          };
          image.onerror = () => {
            setFallback();
          };
        };
        setImage(state.config.companyLogoUrl);
        fileInput?.addEventListener('change', () => {
          const file = fileInput.files?.[0];
          if (!file) {
            setImage(state.config.companyLogoUrl);
            return;
          }
          const tempUrl = URL.createObjectURL(file);
          setImage(tempUrl);
        });
        logoViewerBtn?.addEventListener('click', async () => {
          const activeLogo = fileInput?.files?.[0] ? URL.createObjectURL(fileInput.files[0]) : normalizeValue(state.config.companyLogoUrl);
          if (!activeLogo) return;
          await window.laJamoneraOpenImageViewer?.([{ invoiceImageUrls: [activeLogo] }], 0, 'Logo empresa');
        });
        rneViewerBtn?.addEventListener('click', async () => {
          const currentUrl = normalizeValue(state.config.rne?.attachmentUrl);
          if (!currentUrl) return;
          await window.laJamoneraOpenImageViewer?.([{ invoiceImageUrls: [currentUrl] }], 0, 'Adjunto RNE');
        });

        deleteRneBtn?.addEventListener('click', async () => {
          const confirmDelete = await openIosSwal({
            title: 'Borrar RNE de Producción',
            html: '<p><strong>Confirmación:</strong> se eliminará solo el RNE actual.</p><p><small>El historial se conservará para trazabilidad.</small></p>',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Eliminar',
            cancelButtonText: 'Cancelar'
          });
          if (!confirmDelete.isConfirmed) return;
          state.config.rne = { ...safeObject(state.config.rne), number: '', expiryDate: '', infiniteExpiry: false, attachmentUrl: '', attachmentType: '', validFrom: '', updatedAt: 0 };
          await persistConfig();
          Swal.close();
          await openGlobalMinConfig();
        });
        popup.querySelectorAll('[data-open-rne-history]').forEach((button) => {
          button.addEventListener('click', async () => {
            const index = Number(button.dataset.openRneHistory || -1);
            const item = Array.isArray(state.config.rne?.history) ? state.config.rne.history[index] : null;
            const attachment = normalizeValue(item?.attachmentUrl);
            if (!attachment) return;
            await window.laJamoneraOpenImageViewer?.([{ invoiceImageUrls: [attachment] }], 0, `Historial RNE #${index + 1}`);
          });
        });

        popup.querySelectorAll('[data-delete-rne-history]').forEach((button) => {
          button.addEventListener('click', async () => {
            const index = Number(button.dataset.deleteRneHistory || -1);
            const history = Array.isArray(state.config.rne?.history) ? [...state.config.rne.history] : [];
            if (index < 0 || index >= history.length) return;
            const confirmDelete = await openIosSwal({
              title: 'Borrar versión de historial RNE',
              html: '<p><strong>Confirmación:</strong> se eliminará solo esta versión del historial.</p><p><small>El RNE actual no se modifica.</small></p>',
              icon: 'warning',
              showCancelButton: true,
              confirmButtonText: 'Eliminar',
              cancelButtonText: 'Cancelar'
            });
            if (!confirmDelete.isConfirmed) return;
            history.splice(index, 1);
            state.config.rne = { ...safeObject(state.config.rne), history };
            await persistConfig();
            button.closest('[data-rne-history-item]')?.remove();
          });
        });
        if (window.flatpickr) {
          const locale = window.flatpickr.l10ns?.es || undefined;
          const expiryInput = popup.querySelector('#produccionRneExpiryInput');
          if (expiryInput) {
            window.flatpickr(expiryInput, {
              locale,
              dateFormat: 'Y-m-d',
              altInput: true,
              altFormat: 'd/m/Y',
              allowInput: true,
              disableMobile: true,
              defaultDate: normalizeValue(currentRne.expiryDate) || undefined
            });
          }
        }
        const infiniteInput = popup.querySelector('#produccionRneInfiniteInput');
        const expiryInput = popup.querySelector('#produccionRneExpiryInput');
        const syncInfinite = () => {
          if (!expiryInput) return;
          expiryInput.disabled = Boolean(infiniteInput?.checked);
          if (infiniteInput?.checked) expiryInput.value = '';
        };
        infiniteInput?.addEventListener('change', syncInfinite);
        syncInfinite();
      },
      preConfirm: async () => {
        const value = document.getElementById('produccionGlobalMinInput')?.value;
        const n = parseNumber(value);
        if (!Number.isFinite(n) || n <= 0) {
          Swal.showValidationMessage('Ingresá un valor mayor a 0.');
          return false;
        }
        const rneNumber = normalizeValue(document.getElementById('produccionRneNumberInput')?.value);
        const rneInfiniteExpiry = Boolean(document.getElementById('produccionRneInfiniteInput')?.checked);
        const rneExpiryDate = rneInfiniteExpiry ? '' : normalizeValue(document.getElementById('produccionRneExpiryInput')?.value);

        const file = document.getElementById('produccionCompanyLogoFile')?.files?.[0];
        let companyLogoUrl = normalizeValue(state.config.companyLogoUrl);
        if (file) {
          const preview = document.getElementById('produccionCompanyLogoPreview');
          if (preview) {
            preview.innerHTML = '<span class="produccion-company-logo-loading"><sl-spinner class="meta-spinner produccion-company-logo-spinner" aria-label="Subiendo logo"></sl-spinner></span>';
          }
          if (!ALLOWED_UPLOAD_TYPES.includes(file.type)) {
            Swal.showValidationMessage('Formato de logo no admitido.');
            return false;
          }
          if (file.size > MAX_UPLOAD_SIZE_BYTES) {
            Swal.showValidationMessage('El logo supera 5MB.');
            return false;
          }
          try {
            companyLogoUrl = await uploadImageToStorage(file, 'produccion/logo_empresa');
          } catch (error) {
            Swal.showValidationMessage('No se pudo subir el logo a Firebase Storage.');
            return false;
          }
        }

        const rneFile = document.getElementById('produccionRneFile')?.files?.[0];
        const rneLoading = document.getElementById('produccionRneFileLoading');
        const previousRne = safeObject(state.config.rne);
        let nextRneAttachmentUrl = normalizeValue(previousRne.attachmentUrl);
        let nextRneAttachmentType = normalizeValue(previousRne.attachmentType);
        const nextHistory = Array.isArray(previousRne.history) ? [...previousRne.history] : [];

        if (rneFile) {
          if (!ALLOWED_RNE_UPLOAD_TYPES.includes(rneFile.type)) {
            Swal.showValidationMessage('Adjunto RNE inválido. Permitido: PDF o imagen.');
            return false;
          }
          if (rneFile.size > MAX_UPLOAD_SIZE_BYTES) {
            Swal.showValidationMessage('El adjunto de RNE supera 5MB.');
            return false;
          }
          if (normalizeValue(previousRne.attachmentUrl)) {
            nextHistory.unshift({
              number: normalizeValue(previousRne.number),
              validFrom: normalizeValue(previousRne.validFrom || toIsoDate(previousRne.updatedAt || nowTs())),
              expiryDate: normalizeValue(previousRne.expiryDate),
              attachmentUrl: normalizeValue(previousRne.attachmentUrl),
              attachmentType: normalizeValue(previousRne.attachmentType),
              savedAt: nowTs(),
              replacedAt: nowTs()
            });
          }
          try {
            rneLoading?.classList.remove('d-none');
            nextRneAttachmentUrl = await uploadImageToStorage(rneFile, 'produccion/rne');
            nextRneAttachmentType = rneFile.type;
          } catch (error) {
            Swal.showValidationMessage('No se pudo subir el archivo de RNE a Firebase Storage.');
            return false;
          } finally {
            rneLoading?.classList.add('d-none');
          }
        }
        return {
          minKg: n,
          companyLogoUrl,
          rne: {
            number: rneNumber,
            expiryDate: rneExpiryDate,
            infiniteExpiry: rneInfiniteExpiry,
            attachmentUrl: nextRneAttachmentUrl,
            attachmentType: nextRneAttachmentType,
            updatedAt: nowTs(),
            validFrom: rneFile ? toIsoDate(nowTs()) : (normalizeValue(previousRne.validFrom) || toIsoDate(nowTs())),
            history: nextHistory
          }
        };
      }
    });
    if (!result.isConfirmed) return;
    state.config.globalMinKg = Number(result.value.minKg.toFixed(2));
    state.config.companyLogoUrl = normalizeValue(result.value.companyLogoUrl);
    state.config.rne = {
      ...safeObject(state.config.rne),
      ...safeObject(result.value.rne)
    };
    await persistConfig();
    recomputeAnalysis();
    renderList();
  };
  const openRecipeMinConfig = async (recipeId) => {
    const currentRaw = state.config.recipeMinKg?.[recipeId];
    const result = await openIosSwal({
      title: 'Umbral por producto',
      html: `<div class="text-center produccion-umbral-form">
          <label class="lj-label" for="produccionRecipeMinInput">Umbral de stock (kg)</label>
          <sl-input id="produccionRecipeMinInput" type="number" min="0" step="0.01" class="swal2-input" value="${normalizeValue(currentRaw)}" placeholder="Vacío = usar global"></sl-input>
        </div>`,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      customClass: {
        popup: 'produccion-umbral-alert'
      },
      preConfirm: () => {
        const value = normalizeValue(document.getElementById('produccionRecipeMinInput')?.value);
        if (!value) return null;
        const n = parseNumber(value);
        if (!Number.isFinite(n) || n <= 0) {
          Swal.showValidationMessage('Ingresá un valor mayor a 0 o dejá vacío para usar global.');
          return false;
        }
        return n;
      }
    });
    if (!result.isConfirmed) return;
    if (result.value == null) {
      delete state.config.recipeMinKg[recipeId];
    } else {
      state.config.recipeMinKg[recipeId] = Number(result.value.toFixed(2));
    }
    await persistConfig();
    recomputeAnalysis();
    renderList();
  };
  const getUserByManagerToken = (token) => {
    const key = normalizeValue(token);
    if (!key) return null;
    const users = Object.values(safeObject(state.users));
    return users.find((user) => {
      const options = [
        user?.id,
        user?.email,
        user?.fullName,
        user?.name
      ].map(normalizeLower).filter(Boolean);
      return options.includes(normalizeLower(key));
    }) || null;
  };
  const getManagerDisplay = (token) => {
    const user = getUserByManagerToken(token);
    const raw = normalizeValue(token);
    const fallbackName = raw && !raw.startsWith('usr_') ? raw : 'Sin responsable';
    return {
      name: normalizeValue(user?.fullName || user?.name) || fallbackName,
      role: normalizeValue(user?.position || user?.role || user?.sector) || 'Encargado'
    };
  };
  const getManagerLabel = (item) => {
    const managers = Array.isArray(item?.managers) ? item.managers : [];
    const first = managers[0] || item?.createdBy || '';
    return getManagerDisplay(first);
  };
  const getHistoryRows = () => {
    const [from, to] = normalizeValue(state.historyRange).split(' a ').map((item) => normalizeValue(item));
    const query = normalizeLower(state.historySearch);
    // El rango filtra por fecha de PRODUCCIÓN (no de carga); un solo día = desde y hasta iguales.
    const toIso = to || from;
    return getRegistrosList()
      .filter((item) => {
        const iso = getRegistroProductionIso(item);
        if (from && (!iso || iso < from)) return false;
        if (toIso && (!iso || iso > toIso)) return false;
        if (!query) return true;
        const blob = [item?.id, item?.recipeTitle, item?.productionDate, item?.status].map(normalizeLower).join(' ');
        return blob.includes(query);
      })
      .sort((a, b) => getRegistroProductionIso(b).localeCompare(getRegistroProductionIso(a)) || Number(b.createdAt || 0) - Number(a.createdAt || 0));
  };
  const getTraceRowsFromRegistro = (registro) => (Array.isArray(registro?.lots) ? registro.lots : [])
    .flatMap((ingredientPlan) => (Array.isArray(ingredientPlan?.lots) ? ingredientPlan.lots : [])
      .filter((lot) => Number(lot?.takeQty || 0) > 0.0001)
      .map((lot, index) => ({
        id: `${registro.id}_${ingredientPlan.ingredientId || 'ing'}_${lot.entryId || index}`,
        index: index + 1,
        createdAt: Number(lot?.producedAt || registro?.createdAt || 0),
        ingredientId: ingredientPlan?.ingredientId || '',
        ingredientName: normalizeValue(ingredientPlan?.ingredientName) || 'Ingrediente',
        ingredientImageUrl: normalizeValue(state.ingredientes?.[ingredientPlan?.ingredientId]?.imageUrl),
        sourceIngredientName: normalizeValue(ingredientPlan?.sourceIngredientName),
        isSubstitute: Boolean(ingredientPlan?.isSubstitute),
        expiryDate: normalizeValue(lot?.expiryDate) || '-',
        amount: `${Number(lot?.takeQty || 0).toFixed(3)} ${lot?.unit || ingredientPlan?.unit || ''}`.trim(),
        lotNumber: normalizeValue(lot?.lotNumber || lot?.entryId || lot?.invoiceNumber) || '-',
        invoiceImageUrls: Array.isArray(lot?.invoiceImageUrls) ? lot.invoiceImageUrls : []
      })));
  const hasRegistroTracePreview = (registro = {}) => {
    if (getTraceRowsFromRegistro(registro).length > 0) return true;
    if (failedRegistroDetailIds.has(normalizeValue(registro?.id))) return false;
    return !isRegistroDetailHydrated(registro) && Number(registro?.traceCount || 0) > 0;
  };
  const isRegistroDetailLoading = (registro = {}) => pendingRegistroDetailIds.has(normalizeValue(registro?.id));
  // Celda "Adjuntos" del historial: con el índice lite los lots todavía no están,
  // así que mostramos "Cargando" hasta que el detalle hidrate (en vez de un falso
  // "Sin adjuntos").
  const renderTraceAttachmentsBtnHtml = (item, traceRows, attr) => {
    const urls = (Array.isArray(traceRows) ? traceRows : []).flatMap((trace) => trace.invoiceImageUrls);
    if (urls.length) return `<sl-button variant="default" type="button" class="inventario-threshold-btn" ${attr}='${encodeURIComponent(JSON.stringify(urls))}'><i slot="prefix" class="fa-regular fa-image"></i><span>Ver adjuntos</span></sl-button>`;
    if (!isRegistroDetailHydrated(item)) return '<sl-button variant="default" type="button" class="inventario-no-photo-btn" disabled><i slot="prefix" class="fa-solid fa-circle-notch fa-spin"></i><span>Cargando</span></sl-button>';
    return '<sl-button variant="danger" type="button" class="inventario-no-photo-btn" disabled>Sin adjuntos</sl-button>';
  };
  const renderTraceLoadingRow = (colspan = 10) =>
    `<tr class="inventario-trace-row"><td colspan="${colspan}"><div class="d-flex align-items-center justify-content-center gap-2 py-2 text-muted" aria-live="polite"><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i><span>Cargando movimientos...</span></div></td></tr>`;
  const getTraceIngredientLabelHtml = (trace, { includeRelation = true } = {}) => {
    const ingredientName = escapeHtml(trace?.ingredientName || 'Ingrediente');
    if (!includeRelation || !trace?.isSubstitute || !normalizeValue(trace?.sourceIngredientName)) return ingredientName;
    return `${ingredientName} <small class="inventario-trace-relation"><i class="fa-solid fa-link"></i> sustituye a ${escapeHtml(trace.sourceIngredientName)}</small>`;
  };
  const getTraceIngredientLabelText = (trace) => {
    const ingredientName = normalizeValue(trace?.ingredientName) || 'Ingrediente';
    if (!trace?.isSubstitute || !normalizeValue(trace?.sourceIngredientName)) return ingredientName;
    return `${ingredientName} (sustituye a ${trace.sourceIngredientName})`;
  };
  const getIngredientPlanUsedQty = (plan, { hasSiblingSubstitute = false } = {}) => {
    const lots = Array.isArray(plan?.lots) ? plan.lots : [];
    const usedFromLots = lots.reduce((sum, lot) => sum + Number(lot?.takeQty || 0), 0);
    if (usedFromLots > 0.0001) return Number(usedFromLots.toFixed(4));
    if (plan?.infiniteStock || plan?.noTraceability) return Number(((plan?.requiredQty ?? plan?.neededQty) || 0).toFixed(4));
    if (plan?.isSubstitute || hasSiblingSubstitute) return 0;
    return Number(((plan?.requiredQty ?? plan?.neededQty) || 0).toFixed(4));
  };
  const getIngredientPlanUsedQtyKg = (plan, options = {}) => {
    const qty = getIngredientPlanUsedQty(plan, options);
    const unit = normalizeValue(plan?.unit || plan?.ingredientUnit);
    const base = toBase(qty, unit);
    if (!Number.isFinite(base)) return 0;
    return Number((base / 1000).toFixed(6));
  };
  const hasSubstituteSibling = (plans = [], plan = {}) => {
    const sourceId = normalizeValue(plan?.sourceIngredientId || plan?.ingredientId);
    return (Array.isArray(plans) ? plans : []).some((candidate) => candidate?.isSubstitute && normalizeValue(candidate?.sourceIngredientId || candidate?.ingredientId) === sourceId);
  };
  const buildProductionConfirmSummaryRows = (plans = []) => {
    const groups = Object.values((Array.isArray(plans) ? plans : []).reduce((acc, plan, index) => {
      const sourceId = normalizeValue(plan?.sourceIngredientId || plan?.ingredientId || `ing_${index}`);
      if (!acc[sourceId]) {
        acc[sourceId] = {
          sourceId,
          sourceName: normalizeValue(plan?.sourceIngredientName || plan?.ingredientName || 'Ingrediente'),
          unit: normalizeValue(plan?.ingredientUnit || plan?.unit || ''),
          plans: []
        };
      }
      acc[sourceId].plans.push(plan);
      if (!acc[sourceId].unit) acc[sourceId].unit = normalizeValue(plan?.ingredientUnit || plan?.unit || '');
      return acc;
    }, {}));

    return groups.map((group) => {
      const parentPlans = group.plans.filter((plan) => !plan?.isSubstitute);
      const substitutePlans = group.plans.filter((plan) => plan?.isSubstitute);
      const hasSiblingSubstitute = substitutePlans.length > 0;
      const requiredQty = parentPlans.reduce((sum, plan) => sum + Number((plan?.requiredQty ?? plan?.neededQty) || 0), 0);
      const parentUsedQty = parentPlans.reduce((sum, plan) => sum + getIngredientPlanUsedQty(plan, { hasSiblingSubstitute }), 0);
      const substituteUsedQty = substitutePlans.reduce((sum, plan) => sum + getIngredientPlanUsedQty(plan, { hasSiblingSubstitute }), 0);
      const totalUsedQty = parentUsedQty + substituteUsedQty;
      const unit = group.unit || normalizeValue(group.plans[0]?.ingredientUnit || group.plans[0]?.unit || '');

      if (!hasSiblingSubstitute) {
        const normalRows = group.plans
          .map((plan) => {
            const usedQty = getIngredientPlanUsedQty(plan);
            if (usedQty <= 0.0001 && !plan.sinTrazabilidad) return '';
            const isSinTraz = Boolean(plan.sinTrazabilidad);
            const badge = isSinTraz
              ? `<span class="pc-notraz-badge"><sl-icon name="exclamation-triangle-fill"></sl-icon> Sin trazabilidad</span>`
              : (plan.infiniteStock ? `<small class="pc-infinite-badge"><i class="fa-solid fa-infinity"></i> Stock infinito</small>` : '');
            return `<li class="produccion-confirm-ingredient${isSinTraz ? ' is-no-traceability' : ''}"><div class="produccion-confirm-ingredient-main"><strong>${escapeHtml(plan.ingredientName || group.sourceName)}</strong><span>${formatCompactQty(isSinTraz ? plan.neededQty : usedQty, plan.ingredientUnit || plan.unit || unit)}</span></div>${badge}</li>`;
          })
          .filter(Boolean)
          .join('');
        return normalRows || `<li class="produccion-confirm-ingredient"><div class="produccion-confirm-ingredient-main"><strong>${escapeHtml(group.sourceName)}</strong><span>${formatCompactQty(totalUsedQty, unit)}</span></div></li>`;
      }

      const substituteRows = substitutePlans.map((plan) => {
        const usedQty = getIngredientPlanUsedQty(plan, { hasSiblingSubstitute });
        if (usedQty <= 0.0001) return '';
        return `<li><span><i class="fa-solid fa-link"></i> ${escapeHtml(plan.ingredientName || 'Sustituto')}</span><strong>${formatCompactQty(usedQty, plan.ingredientUnit || plan.unit || unit)}</strong></li>`;
      }).filter(Boolean).join('');
      const parentUsedHtml = parentUsedQty > 0.0001
        ? `<small>Uso del ingrediente original: <strong>${formatCompactQty(parentUsedQty, unit)}</strong></small>`
        : '<small>Ingrediente original sin consumo directo.</small>';
      return `<li class="produccion-confirm-ingredient is-substitution-group">
        <div class="produccion-confirm-ingredient-main">
          <strong>${escapeHtml(group.sourceName)}</strong>
          <span class="produccion-confirm-substitute-badge"><i class="fa-solid fa-link"></i> Cubierto con sustitutos</span>
        </div>
        <small>Requerido: <strong>${formatCompactQty(requiredQty || totalUsedQty, unit)}</strong> · Total usado: <strong>${formatCompactQty(totalUsedQty, unit)}</strong></small>
        ${parentUsedHtml}
        <ul class="produccion-confirm-substitute-list">${substituteRows}</ul>
      </li>`;
    }).join('');
  };
  const markProductionExport = async (productionId, type) => {
    const registros = deepClone(state.registros);
    const reg = registros[productionId];
    if (!reg) return;
    // Con la fila del índice (detalle sin cargar) no se escribe: pisaría el registro completo con uno recortado.
    if (reg.__indexLite || !isRegistroDetailHydrated(reg)) return;
    reg.exports = safeObject(reg.exports);
    reg.exports[type] = nowTs();
    reg.auditTrail = Array.isArray(reg.auditTrail) ? reg.auditTrail : [];
    reg.auditTrail.unshift({ action: `export_${type}`, user: getCurrentUserLabel(), at: nowTs() });
    registros[productionId] = reg;
    await window.dbLaJamoneraRest.write(`${REGISTROS_PATH}/${productionId}`, reg);
    state.registros = registros;
  };
  const reportHtml = (registro, withAttachments = true) => {
    const lotRows = (registro.lots || []).map((item) => `
      <tr><td colspan="10" style="background:#eef3ff;font-weight:700">${escapeHtml(item.ingredientName || item.ingredientId)}</td></tr>
      ${(item.lots || []).map((lot) => `<tr>
        <td>${escapeHtml(lot.entryId || '-')}</td>
        <td>${escapeHtml(lot.entryDate || '-')}</td>
        <td>${escapeHtml(formatExpiryHuman(lot.expiryDate))}</td>
        <td>${Number(lot.takeQty || 0).toFixed(2)}</td>
        <td>${escapeHtml(lot.unit || '')}</td>
        <td>${escapeHtml(lot.provider || '-')}</td>
        <td>${escapeHtml(lot.invoiceNumber || '-')}</td>
        <td>${withAttachments ? (Array.isArray(lot.invoiceImageUrls) ? lot.invoiceImageUrls.length : 0) : '-'}</td>
        <td>${escapeHtml(lot.status || '-')}</td>
        <td>${escapeHtml(lot.productionDate || registro.productionDate || '-')}</td>
      </tr>`).join('')}
    `).join('');
    return `
      <div class="report-viewer-content-wrap" style="text-align:left">
        <h3 style="margin:0 0 6px">Informe de producción ${escapeHtml(registro.id)}</h3>
        <p><strong>Producto:</strong> ${escapeHtml(registro.recipeTitle || '-')} · <strong>Fecha:</strong> ${escapeHtml(registro.productionDate || '-')} · <strong>Estado:</strong> ${escapeHtml(registro.status || '-')}</p>
        <p><strong>Cantidad:</strong> ${Number(registro.quantityKg || 0).toFixed(2)} kg · <strong>Encargados:</strong> ${escapeHtml((registro.managers || []).join(', ') || 'Sin asignar')}</p>
        <p><strong>Observaciones:</strong> ${escapeHtml(registro.observations || '-')}</p>
        <div style="overflow:auto"><table style="width:100%;border-collapse:collapse" border="1" cellpadding="6">
          <thead><tr><th>Lote</th><th>Ingreso</th><th>Vence</th><th>Cantidad</th><th>Unidad</th><th>Proveedor</th><th>Factura</th><th>Adjuntos</th><th>Estado</th><th>Fecha/Hora</th></tr></thead>
          <tbody>${lotRows || '<tr><td colspan="10">Sin lotes</td></tr>'}</tbody>
        </table></div>
      </div>`;
  };
  const printReport = async (registro) => {
    const include = await openIosSwal({
      title: 'Imprimir informe',
      html: '<p>¿Incluir facturas, remitos e imágenes adjuntas?</p>',
      showDenyButton: true,
      showCancelButton: true,
      confirmButtonText: 'Sí, incluir',
      denyButtonText: 'No incluir',
      cancelButtonText: 'Cancelar',
      customClass: { denyButton: 'danger' }
    });
    if (!include.isConfirmed && !include.isDenied) return;
    const win = window.open('', '_blank', 'width=1200,height=900');
    if (!win) return;
    win.document.write(`<html><head><title>${registro.id}</title></head><body>${reportHtml(registro, include.isConfirmed)}</body></html>`);
    win.document.close();
    win.focus();
    win.print();
    await markProductionExport(registro.id, 'print');
  };

  const getProductionTraceUrl = (registro) => {
    if (window.laJamoneraPlanillaProduccion?.getTraceUrl) {
      return window.laJamoneraPlanillaProduccion.getTraceUrl(registro);
    }
    return `https://www.lajamonera.online/produccion_publica.html?id=${encodeURIComponent(normalizeValue(registro?.id))}`;
  };

  const buildPublicTracePayload = (registro = {}) => {
    const managerIds = Array.isArray(registro?.managers) ? registro.managers.map((id) => normalizeValue(id)).filter(Boolean) : [];
    const usersMap = managerIds.reduce((acc, id) => {
      const user = safeObject(state.users?.[id]);
      acc[id] = {
        fullName: normalizeValue(user.fullName || user.name || id),
        name: normalizeValue(user.name || user.fullName || id)
      };
      return acc;
    }, {});

    return stripUndefinedDeep({
      version: 1,
      updatedAt: nowTs(),
      registro,
      config: { usersMap }
    });
  };

  const publishPublicTrace = async (registro = {}) => {
    const id = normalizeValue(registro?.id);
    if (!id) return;
    // Una fila del índice no tiene lotes ni adjuntos: publicarla dejaba la trazabilidad pública (QR) recortada.
    if (registro.__indexLite) return;
    await window.dbLaJamoneraRest.write(`${PUBLIC_TRACES_PATH}/${id}`, buildPublicTracePayload(registro));
  };

  const removePublicTrace = async (productionId) => {
    const id = normalizeValue(productionId);
    if (!id) return;
    await window.dbLaJamoneraRest.write(`${PUBLIC_TRACES_PATH}/${id}`, null);
  };

  const getQrPrintSizeConfig = (value) => {
    const item = QR_PRINT_SIZES.find((size) => size.value === value);
    return item || QR_PRINT_SIZES[0];
  };

  const loadImageFromDataUrl = (src) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo generar el QR para impresión.'));
    img.src = src;
  });

  const getQrDataUrl = async (text) => {
    const ready = await ensureQrCodeLib();
    if (!ready || !window.QRCode) return '';
    const holder = document.createElement('div');
    holder.style.cssText = 'position:fixed;left:-99999px;top:-99999px;width:240px;height:240px;';
    document.body.appendChild(holder);
    try {
      // eslint-disable-next-line no-new
      new window.QRCode(holder, { text, width: 220, height: 220, colorDark: '#111827', colorLight: '#ffffff' });
      await new Promise((resolve) => setTimeout(resolve, 120));
      const canvas = holder.querySelector('canvas');
      if (canvas?.toDataURL) return canvas.toDataURL('image/png');
      const img = holder.querySelector('img');
      return normalizeValue(img?.src);
    } finally {
      holder.remove();
    }
  };

  const drawRoundRect = (ctx, x, y, w, h, radius) => {
    const r = Math.max(0, Math.min(radius, Math.min(w, h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  const wrapTextLines = (ctx, text, maxWidth) => {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return ['-'];
    const lines = [];
    let line = '';
    words.forEach((word) => {
      const trial = line ? `${line} ${word}` : word;
      if (ctx.measureText(trial).width <= maxWidth || !line) {
        line = trial;
      } else {
        lines.push(line);
        line = word;
      }
    });
    if (line) lines.push(line);
    return lines;
  };


  const fitFontSizeByWidth = (ctx, textList, weight, startPx, minPx, maxWidth) => {
    const values = Array.isArray(textList) ? textList.filter(Boolean) : [textList].filter(Boolean);
    let size = Math.max(minPx, startPx);
    while (size > minPx) {
      ctx.font = `${weight} ${size}px Inter, Arial, sans-serif`;
      const widest = values.reduce((max, item) => Math.max(max, ctx.measureText(String(item)).width), 0);
      if (widest <= maxWidth) return size;
      size -= 1;
    }
    return minPx;
  };

  const splitProductionId = (raw) => {
    const value = normalizeValue(raw) || '-';
    const tokens = value.split('-').filter(Boolean);
    if (tokens.length <= 2) return [value];
    const first = tokens.slice(0, 2).join('-');
    const second = tokens.slice(2).join('-');
    return second ? [first, second] : [first];
  };

  const buildProductionQrCanvas = ({ registro, qrImage, sizeConfig }) => {
    const scale = 12;
    const width = Math.max(360, Math.round(sizeConfig.widthMm * scale));
    const height = Math.max(250, Math.round(sizeConfig.heightMm * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    const pagePad = Math.round(Math.min(width, height) * 0.055);
    const cardX = pagePad;
    const cardY = pagePad;
    const cardW = width - (pagePad * 2);
    const cardH = height - (pagePad * 2);

    drawRoundRect(ctx, cardX, cardY, cardW, cardH, Math.round(cardH * 0.09));
    ctx.fillStyle = '#fefefe';
    ctx.fill();
    ctx.strokeStyle = '#cfdaf2';
    ctx.lineWidth = Math.max(2, Math.round(Math.min(cardW, cardH) * 0.012));
    ctx.stroke();

    const contentPad = Math.round(cardH * 0.10);
    const qrSize = Math.round(Math.min(cardH - contentPad * 2, cardW * 0.35));
    const qrX = cardX + contentPad;
    const qrY = cardY + (cardH - qrSize) / 2;
    ctx.drawImage(qrImage, qrX, qrY, qrSize, qrSize);

    const textX = qrX + qrSize + Math.round(cardW * 0.08);
    const textW = Math.max(80, cardX + cardW - contentPad - textX);
    const title = 'PRODUCCION • LA JAMONERA';
    const idLines = splitProductionId(registro?.id);

    const titleFont = fitFontSizeByWidth(ctx, title, 800, Math.round(cardH * 0.105), Math.max(14, Math.round(cardH * 0.07)), textW);
    ctx.fillStyle = '#1a2f5c';
    ctx.font = `800 ${titleFont}px Inter, Arial, sans-serif`;
    const titleY = cardY + contentPad + titleFont;
    ctx.fillText(title, textX, titleY);

    const idFont = fitFontSizeByWidth(ctx, idLines, 900, Math.round(cardH * 0.18), Math.max(16, Math.round(cardH * 0.1)), textW);
    ctx.fillStyle = '#2452a6';
    ctx.font = `900 ${idFont}px Inter, Arial, sans-serif`;
    let idY = titleY + Math.round(idFont * 0.95);
    idLines.forEach((line) => {
      ctx.fillText(line, textX, idY);
      idY += Math.round(idFont * 0.98);
    });

    const noteBase = Math.max(13, Math.round(cardH * 0.075));
    const noteNormal = fitFontSizeByWidth(ctx, 'Escaneá el QR con tu celular para acceder a la', 500, noteBase, 12, textW);
    const noteBold = fitFontSizeByWidth(ctx, 'trazabilidad completa del producto.', 800, Math.max(noteNormal, noteBase), 12, textW);
    const note1 = wrapTextLines(ctx, 'Escaneá el QR con tu celular para acceder a la', textW);
    ctx.fillStyle = '#4d628f';
    ctx.font = `500 ${noteNormal}px Inter, Arial, sans-serif`;
    const noteLineH = Math.round(noteNormal * 1.18);
    let noteY = Math.max(idY + Math.round(cardH * 0.02), cardY + cardH - contentPad - (noteLineH * (note1.length + 1)));
    note1.forEach((line) => {
      ctx.fillText(line, textX, noteY);
      noteY += noteLineH;
    });

    ctx.fillStyle = '#304f8c';
    ctx.font = `800 ${noteBold}px Inter, Arial, sans-serif`;
    ctx.fillText('trazabilidad completa del producto.', textX, noteY);

    return canvas;
  };

  const buildPdfFromQrCanvases = (canvases, sizeConfig) => {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('No se pudo cargar la librería PDF.');
    }
    const { jsPDF } = window.jspdf;
    const orientation = sizeConfig.widthMm > sizeConfig.heightMm ? 'landscape' : 'portrait';
    const pdf = new jsPDF({ orientation, unit: 'mm', format: [sizeConfig.widthMm, sizeConfig.heightMm] });
    canvases.forEach((canvas, index) => {
      if (index > 0) pdf.addPage([sizeConfig.widthMm, sizeConfig.heightMm], orientation);
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, sizeConfig.widthMm, sizeConfig.heightMm, undefined, 'FAST');
    });
    return pdf;
  };

  const openProductionQrPrintConfigurator = async (registro) => {
    // jsPDF ya no se carga con la página: se empieza a bajar mientras el usuario configura la impresión.
    window.ljLib?.warm('jspdf');
    const qrDataUrl = await getQrDataUrl(getProductionTraceUrl(registro));
    if (!qrDataUrl) {
      await openIosSwal({ title: 'QR no disponible', html: '<p>No pudimos generar el código QR para esta producción.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }

    const qrImage = await loadImageFromDataUrl(qrDataUrl);

    const result = await openIosSwal({
      ljModal: true,
      title: `Impresión · QR ${escapeHtml(registro.id || '')}`,
      width: 820,
      customClass: {
        popup: 'recipe-print-alert produccion-qr-print-alert',
        denyButton: 'success'
      },
      html: `
        <div class="recipe-print-panel">
          <div class="recipe-print-controls">
            <label class="recipe-print-field">
              <span>Tamaño de hoja</span>
              <sl-select id="printQrSheetType" value="${ljOptionValue(QR_PRINT_SIZES[0].value)}" hoist>
                ${QR_PRINT_SIZES.map((item) => `<sl-option value="${ljOptionValue(item.value)}">${item.label}</sl-option>`).join('')}
              </sl-select>
            </label>
            <label class="recipe-print-field">
              <span>Cantidad por hoja</span>
              <sl-input id="printQrPerSheet" type="number" min="1" step="1" value="1" disabled></sl-input>
            </label>
            <label class="recipe-print-field">
              <span>Cantidad de hojas</span>
              <sl-input id="printQrSheetCount" type="number" min="1" step="1" value="1"></sl-input>
            </label>
          </div>
          <div class="recipe-print-meta" id="printQrLayoutMeta"></div>
          <div class="recipe-print-preview-wrap produccion-qr-preview-wrap" id="printQrPreviewPages"></div>
        </div>
      `,
      showCancelButton: true,
      cancelButtonText: 'Cerrar',
      showDenyButton: true,
      denyButtonText: 'Descargar',
      confirmButtonText: 'Imprimir',
      didOpen: (popup) => {
        const panel = popup.querySelector('.recipe-print-panel');
        const sheetTypeNode = panel.querySelector('#printQrSheetType');
        const perSheetNode = panel.querySelector('#printQrPerSheet');
        const sheetCountNode = panel.querySelector('#printQrSheetCount');
        const metaNode = panel.querySelector('#printQrLayoutMeta');
        const previewPagesNode = panel.querySelector('#printQrPreviewPages');

        const panelState = { sheet: QR_PRINT_SIZES[0].value, perSheet: 1, sheetCount: 1 };

        const normalizePanel = () => {
          panelState.sheet = getQrPrintSizeConfig(ljSelectValue(sheetTypeNode)).value;
          panelState.perSheet = 1;
          panelState.sheetCount = Math.max(1, Math.floor(Number(sheetCountNode.value) || 1));
          perSheetNode.value = '1';
          sheetCountNode.value = String(panelState.sheetCount);
          panel.dataset.sheet = panelState.sheet;
          panel.dataset.perSheet = '1';
          panel.dataset.sheetCount = String(panelState.sheetCount);
        };

        const drawPreview = () => {
          const sizeConfig = getQrPrintSizeConfig(panelState.sheet);
          const pageCanvas = buildProductionQrCanvas({ registro, qrImage, sizeConfig });
          const previewCount = Math.min(8, panelState.sheetCount);
          previewPagesNode.innerHTML = '';
          for (let index = 0; index < previewCount; index += 1) {
            const image = document.createElement('img');
            image.className = 'recipe-print-preview-canvas produccion-qr-preview-page';
            image.alt = `Preview ${index + 1}`;
            image.src = pageCanvas.toDataURL('image/png');
            previewPagesNode.appendChild(image);
          }
          if (panelState.sheetCount > previewCount) {
            const extra = document.createElement('p');
            extra.className = 'produccion-qr-preview-extra';
            extra.textContent = `+${panelState.sheetCount - previewCount} hoja(s) más`;
            previewPagesNode.appendChild(extra);
          }
          metaNode.innerHTML = `
            <strong>${escapeHtml(normalizeValue(registro.id) || 'Producción')}</strong>
            <span>Formato: ${sizeConfig.label}</span>
            <span>Disposición: 1 fila(s) × 1 columna(s)</span>
            <span>Cantidad por hoja: 1</span>
            <span>Cantidad de hojas: ${panelState.sheetCount}</span>
          `;
        };

        sheetTypeNode.addEventListener('change', () => {
          normalizePanel();
          drawPreview();
        });
        sheetCountNode.addEventListener('input', () => {
          normalizePanel();
          drawPreview();
        });

        normalizePanel();
        drawPreview();
      },
      preConfirm: () => {
        const panel = Swal.getPopup().querySelector('.recipe-print-panel');
        return {
          action: 'print',
          sheet: panel.dataset.sheet,
          perSheet: 1,
          sheetCount: Number(panel.dataset.sheetCount)
        };
      },
      preDeny: () => {
        const panel = Swal.getPopup().querySelector('.recipe-print-panel');
        return {
          action: 'download',
          sheet: panel.dataset.sheet,
          perSheet: 1,
          sheetCount: Number(panel.dataset.sheetCount)
        };
      }
    });

    if (!result.isConfirmed && !result.isDenied) return;

    const config = result.value || {};
    const sizeConfig = getQrPrintSizeConfig(config.sheet);
    await window.ljLib?.('jspdf');
    if (!window.jspdf?.jsPDF) {
      await openIosSwal({ title: 'No se pudo generar', html: '<p>No se pudo cargar la librería PDF. Revisá la conexión y probá de nuevo.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return;
    }
    const canvases = Array.from({ length: Math.max(1, Number(config.sheetCount) || 1) }, () => buildProductionQrCanvas({ registro, qrImage, sizeConfig }));
    const pdf = buildPdfFromQrCanvases(canvases, sizeConfig);
    const safeName = `${normalizeLower(normalizeValue(registro?.id) || 'produccion').replace(/[^a-z0-9]+/g, '-') || 'produccion'}-qr-${sizeConfig.value}`;

    if (config.action === 'download') {
      pdf.save(`${safeName}.pdf`);
      window.laJamoneraNotify?.show({ type: 'success', title: 'Descarga lista', message: 'Se descargó el PDF de impresión.' });
      return;
    }

    const pdfBlob = pdf.output('blob');
    const pdfUrl = URL.createObjectURL(pdfBlob);
    const printWindow = window.open(pdfUrl, '_blank');
    if (!printWindow) {
      URL.revokeObjectURL(pdfUrl);
      window.laJamoneraNotify?.show({ type: 'error', title: 'Bloqueado', message: 'Permití ventanas emergentes para imprimir.' });
      return;
    }

    const releaseUrl = () => setTimeout(() => URL.revokeObjectURL(pdfUrl), 60000);
    printWindow.addEventListener('load', () => {
      setTimeout(() => {
        try { printWindow.focus(); printWindow.print(); } catch (e) {}
        releaseUrl();
      }, 600);
    }, { once: true });
  };

  const loadExternalScript = (src, id) => new Promise((resolve) => {
    const existing = document.getElementById(id);
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve(true);
        return;
      }
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.id = id;
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve(true);
    };
    // Se quita el <script> fallido: si queda en la página, el próximo intento espera un evento que ya no llega.
    script.onerror = () => { script.remove(); resolve(false); };
    document.head.appendChild(script);
  });
  const loadScriptFromSources = async (sources, idPrefix) => {
    for (let index = 0; index < sources.length; index += 1) {
      const ok = await loadExternalScript(sources[index], `${idPrefix}_${index}`);
      if (ok) return true;
    }
    return false;
  };
  const ensureTraceDiagramLib = async () => {
    if (window.mermaid) return true;
    if (window.__laJamoneraLoadingMermaid) return window.__laJamoneraLoadingMermaid;
    window.__laJamoneraLoadingMermaid = (async () => {
      const loaded = await loadScriptFromSources([
        'https://unpkg.com/mermaid@10/dist/mermaid.min.js',
        'https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js'
      ], 'la-jamonera-mermaid');
      if (!loaded || !window.mermaid) return false;
      window.mermaid.initialize(window.LJTraceDiagram?.mermaidConfig?.() || { startOnLoad: false, theme: 'base', securityLevel: 'loose' });
      return true;
    })();
    return window.__laJamoneraLoadingMermaid;
  };
  const getTraceSafeNodeId = (value, fallback) => {
    const base = String(value || fallback || 'X').replace(/[^a-zA-Z0-9_]/g, '_');
    return /^[a-zA-Z_]/.test(base) ? base : `N_${base}`;
  };

  // Un mismo lote de proveedor puede estar cargado como varias entradas de
  // inventario (recepciones parciales del mismo remito, cargas en varias filas).
  // El consumo se asigna por entrada, pero la trazabilidad debe mostrar el lote
  // real: se consolidan las entradas del mismo lote en un unico nodo sumando lo
  // usado y lo disponible.
  const mergeTraceLotsByLotNumber = (lots = []) => {
    const merged = [];
    const index = {};
    (Array.isArray(lots) ? lots : []).forEach((lot, position) => {
      const lotNumber = normalizeValue(lot?.lotNumber);
      const key = lotNumber
        ? [
          normalizeLower(lotNumber),
          normalizeValue(lot?.expiryDate),
          normalizeLower(lot?.provider),
          normalizeLower(lot?.unit),
          (lot?.isFrozen || lot?.frozen) ? 'F' : 'N'
        ].join('::')
        : `entry::${normalizeValue(lot?.entryId) || position}`;
      const existing = index[key];
      if (!existing) {
        const clone = {
          ...lot,
          entryIds: [normalizeValue(lot?.entryId)].filter(Boolean),
          mergedEntries: 1
        };
        index[key] = clone;
        merged.push(clone);
        return;
      }
      existing.takeQty = Number((Number(existing.takeQty || 0) + Number(lot?.takeQty || 0)).toFixed(4));
      existing.takeBaseQty = Number((Number(existing.takeBaseQty || 0) + Number(lot?.takeBaseQty || 0)).toFixed(6));
      existing.availableQty = Number((Number(existing.availableQty || 0) + Number(lot?.availableQty || 0)).toFixed(4));
      existing.entryAvailableQty = Number((Number(existing.entryAvailableQty || 0) + Number(lot?.entryAvailableQty || 0)).toFixed(4));
      existing.availableKg = Number((Number(existing.availableKg || 0) + Number(lot?.availableKg || 0)).toFixed(6));
      existing.mergedEntries += 1;
      const entryId = normalizeValue(lot?.entryId);
      if (entryId && !existing.entryIds.includes(entryId)) existing.entryIds.push(entryId);
      const images = Array.isArray(lot?.invoiceImageUrls) ? lot.invoiceImageUrls : [];
      if (images.length) {
        const current = Array.isArray(existing.invoiceImageUrls) ? existing.invoiceImageUrls.slice() : [];
        images.forEach((url) => { if (url && !current.includes(url)) current.push(url); });
        existing.invoiceImageUrls = current;
      }
      // El estado mas critico entre las entradas del lote manda.
      const incomingStatus = normalizeValue(lot?.status);
      if (incomingStatus === 'expired') existing.status = 'expired';
      else if (incomingStatus === 'soon' && normalizeValue(existing.status) !== 'expired') existing.status = 'soon';
      const incomingEntryDate = normalizeValue(lot?.entryDate);
      if (incomingEntryDate && (!normalizeValue(existing.entryDate) || incomingEntryDate < normalizeValue(existing.entryDate))) {
        existing.entryDate = incomingEntryDate;
      }
      // Un lote puede haber ingresado con mas de una factura.
      const incomingInvoice = normalizeValue(lot?.invoiceNumber);
      if (incomingInvoice && incomingInvoice !== '-') {
        const currentInvoices = normalizeValue(existing.invoiceNumber) && existing.invoiceNumber !== '-'
          ? String(existing.invoiceNumber).split(' + ').map((value) => normalizeValue(value)).filter(Boolean)
          : [];
        if (!currentInvoices.includes(incomingInvoice)) currentInvoices.push(incomingInvoice);
        existing.invoiceNumber = currentInvoices.join(' + ');
      }
    });
    return merged;
  };

  const getTraceIngredientGroups = (registro) => Object.values((Array.isArray(registro?.lots) ? registro.lots : []).reduce((acc, item, index) => {
    const key = normalizeValue(item?.sourceIngredientId || item?.ingredientId || `trace_${index}`);
    if (!acc[key]) {
      acc[key] = {
        sourceIngredientId: key,
        sourceIngredientName: normalizeValue(item?.sourceIngredientName || item?.ingredientName || 'Ingrediente'),
        plans: []
      };
    }
    acc[key].plans.push(item);
    return acc;
  }, {}));

  const buildTraceMermaidDefinition = (registro) => {
    const isMobileTrace = Boolean(window.matchMedia && window.matchMedia('(max-width: 768px)').matches);
    const esc = (value) => String(value || '-')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    const groupedIngredients = getTraceIngredientGroups(registro);
    const totalIngredientsKg = groupedIngredients.reduce((sum, group) => {
      const hasSiblingSubstitute = group.plans.some((plan) => plan?.isSubstitute);
      return sum + group.plans.reduce((subtotal, item) => subtotal + getIngredientPlanUsedQtyKg(item, { hasSiblingSubstitute }), 0);
    }, 0);
    const mermaKg = Math.max(0, totalIngredientsKg - Number(registro?.quantityKg || 0));
    const manager = (Array.isArray(registro?.managers) && registro.managers[0]) ? getManagerDisplay(registro.managers[0]).name : 'Sin encargado';
    const productionDate = normalizeValue(registro?.productionDate) || toIsoDate(registro?.createdAt || nowTs());
    const packaging = resolvePackagingFromRegistro(registro);
    const companyRne = resolveCompanyRneFromRegistro(registro);
    const productRnpa = resolveRecipeRnpaFromRegistro(registro);
    const productRnpaNumber = getTraceRnpaNumberDisplay(productRnpa);
    const productRnpaLabel = getTraceRnpaDetailDisplay(productRnpa);
    const productRnpaNodeLabel = normalizeLower(productRnpaLabel) === normalizeLower(productRnpaNumber) ? '' : productRnpaLabel;
    const frozenShelfLifeExtension = hasFrozenShelfLifeExtension(registro);
    const frozenShelfLifeExtensionNodeLabel = frozenShelfLifeExtension ? `<br/><b>${esc(getFrozenShelfLifeExtensionLabel())}</b>` : '';

    const lines = [
      `flowchart ${isMobileTrace ? 'TB' : 'LR'}`,
      `C["<b>${esc(COMPANY_LEGAL_NAME)}</b>"]:::toneCompany`,
      `CR["<b>RNE EMPRESA</b><br/>${esc(getTraceRneDisplay(companyRne))} "]:::toneRegistry`,
      `P["<b>${esc((registro?.recipeTitle || 'Producto').toUpperCase())}</b>"]:::toneProduct`,
      `RNPA["<b>RNPA</b><br/>${esc(productRnpaNumber)}${productRnpaNodeLabel ? `<br/>${esc(productRnpaNodeLabel)}` : ''}"]:::toneRegistry`,
      `R["<b>PRODUCCIÓN</b> ${Number(registro?.quantityKg || 0).toFixed(2)} KG<br/><b>Fecha:</b> ${esc(formatIsoEs(productionDate))}"]:::toneProduction`,
      `L["<b>LOTE:</b> ${esc(registro?.id || '-')}<br/><b>VTO:</b> ${esc(formatProductExpiryLabel(registro))}${frozenShelfLifeExtensionNodeLabel}"]:::toneLot`,
      `M["<b>ENCARGADO:</b> ${esc(manager)}"]:::toneManager`,
      `I["<b>INGREDIENTES TOTALES</b> ${totalIngredientsKg.toFixed(3)} KG"]:::toneIngredients`,
      `W["<b>MERMA</b> ${mermaKg.toFixed(3)} KG"]:::toneWaste`,
      'C --> CR',
      'C --> P',
      'P -.-> RNPA',
      'P --> R',
      'R --> L',
      'R --> M',
      'R --> I',
      'I --> W'
    ];

    if (packaging.agingDays > 0 && packaging.packagingDate) {
      lines.push(`E["<b>${esc(packaging.label || 'ENVASADO')}</b><br/><b>+${packaging.agingDays} ${esc(packaging.daysLabel || 'días')}</b><br/>${esc(formatIsoEs(packaging.packagingDate))}"]:::toneManager`);
      lines.push('R -.-> E');
    }

    groupedIngredients.forEach((group, index) => {
      const hasSiblingSubstitute = group.plans.some((plan) => plan?.isSubstitute);
      const hasInfiniteStock = group.plans.some((plan) => plan?.infiniteStock || plan?.noTraceability);
      const usedPlans = group.plans.filter((plan) => getIngredientPlanUsedQty(plan, { hasSiblingSubstitute }) > 0.0001);
      const plansToRender = usedPlans.length ? usedPlans : group.plans;
      const item = plansToRender[0] || group.plans[0] || {};
      const lots = mergeTraceLotsByLotNumber(plansToRender.flatMap((plan) => Array.isArray(plan?.lots) ? plan.lots.filter((lot) => Number(lot?.takeQty || 0) > 0.0001) : []));
      const frozenLots = lots.filter((lot) => Boolean(lot?.isFrozen || lot?.frozen));
      const frozenQtyByUnit = frozenLots.reduce((acc, lot) => {
        const unit = normalizeValue(lot?.unit || item?.unit || item?.ingredientUnit || '');
        const key = unit || 'unidad';
        acc[key] = (acc[key] || 0) + Number(lot?.takeQty || 0);
        return acc;
      }, {});
      const frozenSummary = frozenLots.length
        ? `<b>${frozenLots.length} ${frozenLots.length === 1 ? 'lote congelado' : 'lotes congelados'}${Object.keys(frozenQtyByUnit).length ? ` (${esc(Object.entries(frozenQtyByUnit).map(([unit, qty]) => formatCompactQty(qty, unit === 'unidad' ? '' : unit)).join(' + '))})` : ''} a -18 grados</b>`
        : '';
      const nodeId = getTraceSafeNodeId(`ING_${index + 1}_${group?.sourceIngredientId || ''}`, `ING_${index + 1}`);
      const nodeLabel = [
        `<b>${index + 1}. ${esc((group?.sourceIngredientName || item?.ingredientName || 'Ingrediente').toUpperCase())}</b>`,
        plansToRender.some((plan) => plan.isSubstitute) ? `<b>Desglose de cortes usados:</b> ${esc(plansToRender.filter((plan) => plan.isSubstitute).map((plan) => plan.ingredientName).join(' + ') || '-')}` : '',
        `<b>Usado total:</b> ${esc(formatCompactQty(plansToRender.reduce((subtotal, plan) => subtotal + getIngredientPlanUsedQty(plan, { hasSiblingSubstitute }), 0), item?.unit || item?.ingredientUnit || ''))}`,
        hasInfiniteStock && lots.length ? `<b>Compra CF (consumidor final)</b><br/><b>Lotes usados:</b> ${lots.length}` : hasInfiniteStock ? (plansToRender.some((plan) => plan?.compraLocal) ? '<b>Compra:</b> comercio local · marca, lote y vencimiento: no aplica' : '<b>Stock:</b> infinito sin trazabilidad') : `<b>Lotes usados:</b> ${lots.length}`,
        frozenSummary
      ].filter(Boolean).join('<br/>');
      lines.push(`${nodeId}["${nodeLabel}"]:::toneIngredient`);
      lines.push(`I --> ${nodeId}`);
      plansToRender.forEach((plan, planIndex) => {
        const planNodeId = plansToRender.length > 1 ? `${nodeId}_SUB_${planIndex + 1}` : nodeId;
        if (plansToRender.length > 1) {
          const subLabel = [
            `<b>${esc((plan?.ingredientName || 'Ingrediente').toUpperCase())}</b>`,
            `<b>Usado:</b> ${esc(formatCompactQty(getIngredientPlanUsedQty(plan, { hasSiblingSubstitute }), plan?.unit || plan?.ingredientUnit || ''))}`
          ].join('<br/>');
          lines.push(`${planNodeId}["${subLabel}"]:::toneIngredient`);
          lines.push(`${nodeId} --> ${planNodeId}`);
        }
        let previousLotNodeId = '';
        const planLots = mergeTraceLotsByLotNumber((Array.isArray(plan?.lots) ? plan.lots : []).filter((lot) => Number(lot?.takeQty || 0) > 0.0001));
        if (!planLots.length) return;
        planLots.forEach((lot, lotIndex) => {
          const lotNodeId = `${planNodeId}_LOT_${lotIndex + 1}`;
        const rneId = `${lotNodeId}_RNE`;
        const providerRne = resolveProviderRneFromLot(lot);
        const lotQty = Number(lot?.takeQty || 0);
        const lotIsFrozen = Boolean(lot?.isFrozen || lot?.frozen);
        const providerRneObservation = normalizeValue(providerRne.observations);
        // Mostrar el paso de descongelado para todo lote marcado como congelado.
        const showThaw = lotIsFrozen;
        const mergedEntriesLabel = Number(lot?.mergedEntries || 1) > 1 ? `<br/><b>Ingresos del lote:</b> ${Number(lot.mergedEntries)}` : '';
        lines.push(`${lotNodeId}["<b>LOTE ${lotIndex + 1}</b>${lotIsFrozen ? ' fa:fa-snowflake' : ''}<br/>${esc(lot?.lotNumber || lot?.entryId || '-')}<br/><b>Usado:</b> ${esc(formatCompactQty(lotQty, lot?.unit || item?.unit || item?.ingredientUnit || ''))}${mergedEntriesLabel}<br/><b>Ingreso:</b> ${esc(formatIsoEs(lot?.entryDate || ''))}<br/><b>VTO:</b> ${esc(formatIsoEs(lot?.expiryDate || ''))}<br/><b>Proveedor:</b> ${esc(lot?.provider || '-')}"]:::toneLot`);
        lines.push(`${rneId}["<b>RNE PROVEEDOR</b><br/>${esc(getTraceRneDisplay(providerRne))}${providerRneObservation ? `<br/><b>Obs:</b> ${esc(providerRneObservation)}` : ''}"]:::toneRegistry`);
        // El nodo de DESCONGELADO va ANTES del LOTE: ingrediente -> DESCONGELADO -> LOTE -> RNE.
        if (showThaw) {
          const thawNodeId = `${lotNodeId}_THAW`;
          lines.push(`${thawNodeId}["<b>fa:fa-snowflake DESCONGELADO DE PRODUCTO</b><br/>(Descongelado en camara de 0 a 5 grados)<br/>${esc(formatIsoEs(productionDate))}"]:::toneThaw`);
          lines.push(`${planNodeId} -.->|DESCONGELADO| ${thawNodeId}`);
          lines.push(`${thawNodeId} -.->|LOTE ${lotIndex + 1}| ${lotNodeId}`);
        } else {
          lines.push(`${planNodeId} -.->|LOTE ${lotIndex + 1}| ${lotNodeId}`);
        }
        lines.push(`${lotNodeId} -.->|RNE| ${rneId}`);
        // Corte que salió de un desposte: LOTE -> DESPOSTE (pieza de origen con el mismo lote y su PT).
        const desp = lot?.despostadoDe;
        if (desp && desp.ingredientName) {
          const despNodeId = `${lotNodeId}_DESP`;
          const despPt = normalizeValue(desp.ptNumero) || (normalizeValue(desp.ptSolicitud) ? `Solic. ${desp.ptSolicitud}` : '');
          lines.push(`${despNodeId}["<b>fa:fa-scissors DESPOSTE</b><br/>de ${esc(String(desp.ingredientName).toUpperCase())}<br/><b>Lote:</b> ${esc(desp.lotNumber || '-')}${despPt ? `<br/><b>PT:</b> ${esc(despPt)}` : ''}<br/><b>Fecha:</b> ${esc(formatIsoEs(desp.fecha || ''))}"]:::toneThaw`);
          lines.push(`${lotNodeId} -.->|DESPOSTE| ${despNodeId}`);
        }
        // Lote de adobo: LOTE -> BATCH (fecha, kg) -> cada especia con su lote (IT v03: trazabilidad un paso atrás).
        const batch = lot?.batchDe;
        if (batch && Array.isArray(batch.componentes)) {
          const batchNodeId = `${lotNodeId}_BATCH`;
          lines.push(`${batchNodeId}["<b>fa:fa-mortar-pestle BATCH DE ADOBO ${esc(batch.sigla || '')}</b><br/>${esc(formatCompactQty(batch.kg, 'kilos'))} · ${esc(formatIsoEs(batch.fecha || ''))}${batch.vencePor ? `<br/><b>Vence por:</b> ${esc(batch.vencePor)}` : ''}"]:::toneThaw`);
          lines.push(`${lotNodeId} -.->|BATCH| ${batchNodeId}`);
          batch.componentes.forEach((comp, compIndex) => {
            const compNodeId = `${batchNodeId}_C${compIndex}`;
            const lotes = Array.isArray(comp.lotes) ? comp.lotes : [];
            const detalle = comp.infinito
              ? esc(comp.nota || 'Stock infinito, sin lote')
              : lotes.map((l) => `${esc(l.lotNumber || '-')} · ${esc(formatCompactQty(l.kg, 'kilos'))}${l.provider ? ` · ${esc(l.provider)}` : ''}`).join('<br/>');
            lines.push(`${compNodeId}["<b>${esc(String(comp.ingredientName || '').toUpperCase())}</b> ${esc(formatCompactQty(comp.kg, 'kilos'))}<br/>${detalle}"]:::toneLot`);
            lines.push(`${batchNodeId} -.-> ${compNodeId}`);
          });
        }
        if (previousLotNodeId) lines.push(`${previousLotNodeId} -.-> ${lotNodeId}`);
        previousLotNodeId = lotNodeId;
        });
      });
    });

    // Hacia adelante: a dónde fue lo producido (ventas del local por POS, repartos y lo que queda).
    const salidas = state.salidasPos?.[normalizeValue(registro?.id)];
    if (salidas && (Number(salidas.vendido_kg) > 0 || Number(salidas.repartos) > 0)) {
      const ventas = Number(salidas.ventas || 0);
      const nRep = Number(salidas.repartos || 0);
      if (Number(salidas.vendido_kg) > 0) {
        lines.push(`OUT_V["<b>fa:fa-cash-register VENDIDO EN EL LOCAL</b><br/>${Number(salidas.vendido_kg).toFixed(3)} KG · ${ventas} ${ventas === 1 ? 'venta' : 'ventas'}"]:::toneSale`);
        lines.push('L ==>|VENTAS POS| OUT_V');
      }
      if (nRep > 0) {
        lines.push(`OUT_R["<b>fa:fa-truck REPARTOS</b><br/>${nRep} ${nRep === 1 ? 'reparto' : 'repartos'} · ${Number(salidas.repartido_kg || 0).toFixed(3)} KG"]:::toneSale`);
        lines.push('L ==>|REPARTO| OUT_R');
      }
      lines.push(`OUT_S["<b>EN STOCK</b><br/>${getDispatchAvailableByProductionId(registro?.id).toFixed(3)} KG"]:::toneStock`);
      lines.push('L ==> OUT_S');
    }

    lines.push('linkStyle default stroke:#6e83a7,stroke-width:1.8px;');
    lines.push('classDef toneCompany fill:#2f6ecf,stroke:#1f57ad,color:#ffffff,stroke-width:1.8px;');
    lines.push('classDef toneProduct fill:#3b82f6,stroke:#1f5ec4,color:#ffffff,stroke-width:1.7px;');
    lines.push('classDef toneLot fill:#ffedd1,stroke:#e4b674,color:#704b1e,stroke-width:1.4px;');
    lines.push('classDef toneProduction fill:#ffe7a9,stroke:#dbb867,color:#6b4f16,stroke-width:1.55px;');
    lines.push('classDef toneManager fill:#ece0ff,stroke:#c0a2ea,color:#4f3a7d,stroke-width:1.35px;');
    lines.push('classDef toneIngredients fill:#d1f2df,stroke:#89c8a5,color:#1a5e3f,stroke-width:1.45px;');
    lines.push('classDef toneWaste fill:#ffd8de,stroke:#e994a4,color:#7d2233,stroke-width:1.4px;');
    lines.push('classDef toneIngredient fill:#eaf1ff,stroke:#9fb9e6,color:#173f78,stroke-width:1.35px;');
    lines.push('classDef toneRegistry fill:#e7efff,stroke:#8eaedf,color:#173d73,stroke-width:1.35px;');
    lines.push('classDef toneThaw fill:#d9ecff,stroke:#5b9bd5,color:#0c3a66,stroke-width:1.5px;');
    lines.push('classDef toneSale fill:#dcfce7,stroke:#16a34a,color:#14532d,stroke-width:1.6px;');
    lines.push('classDef toneStock fill:#f1f5f9,stroke:#94a3b8,color:#1e293b,stroke-width:1.4px;');
    return lines.join('\n');
  };

  const renderTraceabilityFallbackDiagram = (registro) => {
    const groupTraceIngredients = (plans = []) => Object.values((Array.isArray(plans) ? plans : []).reduce((acc, item, index) => {
      const key = normalizeValue(item?.sourceIngredientId || item?.ingredientId || `trace_${index}`);
      if (!acc[key]) {
        acc[key] = {
          sourceIngredientId: key,
          sourceIngredientName: normalizeValue(item?.sourceIngredientName || item?.ingredientName || 'Ingrediente'),
          plans: []
        };
      }
      acc[key].plans.push(item);
      return acc;
    }, {}));
    const ingredients = groupTraceIngredients(registro?.lots);
    const manager = (Array.isArray(registro?.managers) && registro.managers[0])
      ? getManagerDisplay(registro.managers[0]).name
      : 'Sin encargado';
    const productionDate = normalizeValue(registro?.productionDate) || toIsoDate(registro?.createdAt || nowTs());
    const companyRne = resolveCompanyRneFromRegistro(registro);
    const productRnpa = resolveRecipeRnpaFromRegistro(registro);
    const totalIngredientsKg = ingredients.reduce((sum, group) => {
      const hasSiblingSubstitute = group.plans.some((plan) => plan?.isSubstitute);
      return sum + group.plans.reduce((subtotal, plan) => subtotal + getIngredientPlanUsedQtyKg(plan, { hasSiblingSubstitute }), 0);
    }, 0);
    const mermaKg = Math.max(0, totalIngredientsKg - Number(registro?.quantityKg || 0));
    const productLabel = normalizeValue(registro?.recipeTitle || 'Producto');
    const ingredientRows = ingredients.map((group, index) => {
      const firstPlan = group.plans[0] || {};
      const lots = mergeTraceLotsByLotNumber(group.plans.flatMap((plan) => Array.isArray(plan?.lots) ? plan.lots.filter((lot) => Number(lot?.takeQty || 0) > 0.0001) : []));
      const firstLot = lots[0] || (Array.isArray(firstPlan?.lots) && firstPlan.lots[0] ? firstPlan.lots[0] : {});
      const hasSiblingSubstitute = group.plans.some((plan) => plan?.isSubstitute);
      const totalQty = group.plans.reduce((sum, plan) => sum + getIngredientPlanUsedQty(plan, { hasSiblingSubstitute }), 0);
      const substitutionText = group.plans.some((plan) => plan.isSubstitute)
        ? ` · Desglose de cortes usados: ${group.plans.filter((plan) => plan.isSubstitute).map((plan) => plan.ingredientName).join(' + ')}`
        : '';
      const infiniteText = group.plans.some((plan) => plan?.infiniteStock || plan?.noTraceability) ? (group.plans.some((plan) => plan?.compraLocal) ? ' · Comercio local, marca, lote y vencimiento: no aplica' : ' · Stock infinito sin trazabilidad') : '';
      return `<li><strong>${index + 1}. ${escapeHtml(group.sourceIngredientName || 'Ingrediente')}</strong><span>${escapeHtml(formatCompactQty(totalQty, firstPlan?.unit || firstPlan?.ingredientUnit || ''))} · Lote ${escapeHtml(firstLot?.lotNumber || firstLot?.entryId || '-')}${escapeHtml(substitutionText)}${escapeHtml(infiniteText)}</span></li>`;
    }).join('');
    return `<div class="produccion-trace-fallback-diagram" aria-label="Diagrama alternativo de trazabilidad">
      <div class="produccion-trace-fallback-flow">
        <article class="produccion-trace-fallback-node"><small>Empresa</small><strong>${escapeHtml(COMPANY_LEGAL_NAME)}</strong><span>RNE ${escapeHtml(getTraceRneDisplay(companyRne))}</span></article>
        <span class="produccion-trace-fallback-arrow">→</span>
        <article class="produccion-trace-fallback-node"><small>Producto</small><strong>${escapeHtml(productLabel)}</strong><span>RNPA ${escapeHtml(getTraceRnpaNumberDisplay(productRnpa))}</span></article>
        <span class="produccion-trace-fallback-arrow">→</span>
        <article class="produccion-trace-fallback-node"><small>Producción</small><strong>${Number(registro?.quantityKg || 0).toFixed(2)} kg</strong><span>${escapeHtml(formatIsoEs(productionDate))}</span></article>
      </div>
      <div class="produccion-trace-fallback-meta">
        <p><strong>Encargado:</strong> ${escapeHtml(manager)}</p>
        <p><strong>Total ingredientes:</strong> ${totalIngredientsKg.toFixed(3)} kg</p>
        <p><strong>Merma:</strong> ${mermaKg.toFixed(3)} kg</p>
      </div>
      <ul class="produccion-trace-fallback-list">${ingredientRows || '<li><strong>Sin ingredientes</strong><span>No hay lotes asociados en este registro.</span></li>'}</ul>
    </div>`;
  };

  const renderTraceabilityTree = (registro) => {
    const companyRne = resolveCompanyRneFromRegistro(registro);
    const productRnpa = resolveRecipeRnpaFromRegistro(registro);
    const productRnpaNumber = getTraceRnpaNumberDisplay(productRnpa);
    const productRnpaLabel = getTraceRnpaDetailDisplay(productRnpa);
    const packaging = resolvePackagingFromRegistro(registro);
    const frozenShelfLifeExtension = hasFrozenShelfLifeExtension(registro);
    const groupedIngredients = Object.values((Array.isArray(registro.lots) ? registro.lots : []).reduce((acc, item, index) => {
      const key = normalizeValue(item?.sourceIngredientId || item?.ingredientId || `trace_${index}`);
      if (!acc[key]) {
        acc[key] = {
          sourceIngredientId: key,
          sourceIngredientName: normalizeValue(item?.sourceIngredientName || item?.ingredientName || 'Ingrediente'),
          plans: []
        };
      }
      acc[key].plans.push(item);
      return acc;
    }, {}));
    // PT del lote (número y fila en la planilla de ingresos) y «cómo se armó el número de lote» (Lucas, 01/11/2026).
    const tracePtLabel = (lot) => {
      const pt = normalizeValue(lot?.ptNumero);
      if (!pt) return '';
      return `${pt}${lot?.ptFila ? ` · fila ${lot.ptFila} de la planilla de ingresos` : ''}`;
    };
    const traceLoteDetalleHtml = (lot) => {
      const d = lot?.loteDetalle && typeof lot.loteDetalle === 'object' ? lot.loteDetalle : {};
      const filas = Array.isArray(d.filas) ? d.filas : [];
      if (!d.titulo && !filas.length) return '';
      // Partes del número: valor grande y qué es, como en la etiqueta del inventario.
      const partes = filas.filter(([k]) => k !== 'Vence').map(([k, v]) => {
        const [valor, ...resto] = String(v || '').split(' · ');
        return `<span class="tl-parte"><strong>${escapeHtml(valor)}</strong><small>${escapeHtml(k)}</small>${resto.length ? `<em>${escapeHtml(resto.join(' · '))}</em>` : ''}</span>`;
      }).join('');
      const vence = filas.find(([k]) => k === 'Vence');
      const icono = { si: 'fa-circle-check', no: 'fa-circle-xmark', omit: 'fa-circle-minus' };
      const pasos = Array.isArray(d.pasos) && d.pasos.length
        ? `<ol class="tl-pasos">${d.pasos.map((paso) => `<li class="is-${escapeHtml(paso.estado)}"><i class="fa-solid ${icono[paso.estado] || 'fa-circle'}"></i><span>${escapeHtml(paso.texto)}</span></li>`).join('')}</ol>` : '';
      return `<details class="tl-armado"><summary><span><i class="fa-solid fa-tag"></i> ¿Cómo se armó el lote?</span><i class="fa-solid fa-chevron-down tl-chev"></i></summary>
        <div class="tl-armado-body">
          ${d.titulo ? `<span class="tl-criterio">${escapeHtml(d.titulo)}</span>` : ''}
          <div class="tl-numero"><code>${escapeHtml(d.numero || lot?.lotNumber || '')}</code></div>
          ${partes ? `<div class="tl-partes">${partes}</div>` : ''}
          ${pasos}
          ${vence ? `<p class="tl-vence-crit"><i class="fa-regular fa-calendar"></i> Vence ${escapeHtml(vence[1])}</p>` : ''}
          ${d.aviso ? `<p class="tl-aviso"><i class="fa-solid fa-triangle-exclamation"></i> ${escapeHtml(d.aviso)}</p>` : ''}
          ${d.nota ? `<p class="tl-nota"><i class="fa-regular fa-note-sticky"></i> ${escapeHtml(d.nota)}</p>` : ''}
        </div>
      </details>`;
    };
    const ingredients = groupedIngredients.map((group, idx) => {
      const item = group.plans[0] || {};
      const ingredientImage = normalizeValue(state.ingredientes[item.ingredientId]?.imageUrl);
      const mergedLots = mergeTraceLotsByLotNumber(group.plans.flatMap((plan) => Array.isArray(plan.lots) ? plan.lots : []).filter((lot) => Number(lot?.takeQty || 0) > 0.0001));
      const hasInfiniteStock = group.plans.some((plan) => plan?.infiniteStock || plan?.noTraceability);
      const aggregatedImages = mergedLots.flatMap((lot) => Array.isArray(lot.invoiceImageUrls) ? lot.invoiceImageUrls : []);
      const providerRneRows = mergedLots.map((lot) => {
        const providerRne = resolveProviderRneFromLot(lot);
        return {
          number: providerRne.number,
          observations: providerRne.observations,
          attachmentUrl: providerRne.attachmentUrl
        };
      });
      const providerRneSummary = providerRneRows.find((row) => row.number)
        || providerRneRows.find((row) => row.observations)
        || providerRneRows.find((row) => row.attachmentUrl)
        || { number: '', observations: '', attachmentUrl: '' };
      const lotCards = mergedLots.map((lot) => {
        const takenQty = Number(lot.takeQty || 0);
        const availableQty = Number(lot.availableQty || 0);
        const remainingQty = Math.max(0, availableQty - takenQty);
        const providerRne = resolveProviderRneFromLot(lot);
        const unitLabel = lot?.unit || item.unit || '';
        const usedPct = availableQty > 0 ? Math.max(4, Math.min(100, Math.round((takenQty / availableQty) * 100))) : 100;
        const rneText = getTraceRneDisplay(providerRne);
        const ptText = normalizeValue(lot?.ptNumero);
        // Tarjeta de lote pensada para leer de un vistazo y en el celular (Lucas, 01/11/2026).
        return `<article class="produccion-trace-lot-card tl-card">
          <header class="tl-head">
            <div class="tl-lote"><span class="tl-etq"><i class="fa-solid fa-barcode"></i> Lote</span><strong>${escapeHtml(lot?.lotNumber || lot?.entryId || '-')}</strong></div>
            <div class="tl-badges">
              <span class="tl-badge is-vence"><i class="fa-regular fa-calendar"></i> Vence ${escapeHtml(formatIsoEs(lot?.expiryDate || ''))}</span>
              ${Boolean(lot?.isFrozen || lot?.frozen) ? '<span class="tl-badge is-frio"><i class="fa-solid fa-snowflake"></i> Congelado -18 °C</span>' : ''}
              ${Number(lot?.mergedEntries || 1) > 1 ? `<span class="tl-badge">${Number(lot.mergedEntries)} ingresos del mismo lote</span>` : ''}
            </div>
          </header>
          <div class="tl-uso">
            <div class="tl-uso-num"><strong>${escapeHtml(formatCompactQty(takenQty, unitLabel))}</strong><span>usados en esta producción</span></div>
            <div class="tl-bar" aria-hidden="true"><span style="width:${usedPct}%"></span></div>
            <small>Había ${escapeHtml(formatCompactQty(availableQty, unitLabel))} · quedaron ${escapeHtml(formatCompactQty(remainingQty, unitLabel))}</small>
          </div>
          <dl class="tl-datos">
            <div><dt><i class="fa-solid fa-truck"></i> Proveedor</dt><dd>${escapeHtml(lot?.provider || 'Sin proveedor')}</dd></div>
            <div><dt><i class="fa-solid fa-id-card"></i> RNE</dt><dd>${escapeHtml(rneText)}</dd></div>
            <div><dt><i class="fa-solid fa-file-invoice"></i> Factura</dt><dd>${escapeHtml(lot?.invoiceNumber || '-')}</dd></div>
            <div><dt><i class="fa-solid fa-dolly"></i> Ingresó</dt><dd>${escapeHtml(normalizeValue(lot?.entryDate) ? formatIsoEs(lot.entryDate) : '-')}</dd></div>
          </dl>
          ${normalizeValue(providerRne.observations) ? `<p class="tl-obs"><i class="fa-solid fa-circle-info"></i> ${escapeHtml(providerRne.observations)}</p>` : ''}
          ${ptText ? `<div class="tl-pt"><i class="fa-solid fa-file-shield"></i><div><strong>PT ${escapeHtml(ptText)}</strong>${lot?.ptFila ? `<span>Fila ${escapeHtml(lot.ptFila)} de la planilla de ingresos</span>` : '<span>Permiso de tránsito / certificado sanitario</span>'}</div></div>` : ''}
          ${traceLoteDetalleHtml(lot)}
          <div class="produccion-trace-card-actions tl-acciones">${Array.isArray(lot.invoiceImageUrls) && lot.invoiceImageUrls.length ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-trace-images="${encodeURIComponent(JSON.stringify(lot.invoiceImageUrls))}"><i slot="prefix" class="fa-solid fa-paperclip"></i><span>Ver adjunto (${lot.invoiceImageUrls.length})</span></sl-button>` : '<sl-button variant="danger" type="button" class="inventario-no-photo-btn" disabled>Sin adjuntos</sl-button>'}${Array.isArray(lot.ptFileUrls) && lot.ptFileUrls.length ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-trace-images="${encodeURIComponent(JSON.stringify(lot.ptFileUrls))}"><i slot="prefix" class="fa-solid fa-file-shield"></i><span>Ver PT (${lot.ptFileUrls.length})</span></sl-button>` : ''}${providerRne.attachmentUrl ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-trace-images='${encodeURIComponent(JSON.stringify([providerRne.attachmentUrl]))}'><i slot="prefix" class="fa-regular fa-eye"></i><span>Ver adjunto RNE</span></sl-button>` : '<sl-button variant="danger" type="button" class="inventario-no-photo-btn" disabled>RNE sin adjunto</sl-button>'}</div>
        </article>`;
      }).join('');
      return `<article class="produccion-trace-ingredient-card">
        <header>
          <div class="produccion-trace-ingredient-head-main">
            <span class="produccion-trace-ingredient-index">${idx + 1}</span>
            <span class="produccion-trace-ingredient-avatar">${ingredientImage ? `<img src="${ingredientImage}" alt="${escapeHtml(item.ingredientName || 'Ingrediente')}">` : '<i class="fa-solid fa-carrot"></i>'}</span>
            <div>
              <h6><i class="fa-solid fa-box-open"></i> ${escapeHtml(group.sourceIngredientName || item.ingredientName || item.ingredientId || 'Ingrediente')}</h6>
              ${group.plans.some((plan) => plan.isSubstitute && getIngredientPlanUsedQty(plan) > 0.0001) ? `<small><i class="fa-solid fa-list"></i> Desglose de cortes usados: ${escapeHtml(group.plans.filter((plan) => plan.isSubstitute && getIngredientPlanUsedQty(plan) > 0.0001).map((plan) => plan.ingredientName).join(' + ') || '-')}</small>` : ''}
              ${hasInfiniteStock ? `<small><i class="fa-solid fa-infinity"></i> ${group.plans.some((plan) => plan?.compraLocal) ? 'Comercio local (consumidor final)' : 'Stock infinito sin trazabilidad'}</small>` : ''}
              <small>Cantidad usada: ${formatCompactQty(group.plans.reduce((sum, plan) => sum + getIngredientPlanUsedQty(plan, { hasSiblingSubstitute: group.plans.some((candidate) => candidate?.isSubstitute) }), 0), item.unit || item.ingredientUnit || '')}</small>
              <small> - RNE proveedor: <strong>${escapeHtml(getTraceRneDisplay(providerRneSummary))}</strong></small>
              ${normalizeValue(providerRneSummary.observations) ? `<small> - Obs. RNE: <strong>${escapeHtml(providerRneSummary.observations)}</strong></small>` : ''}
            </div>
          </div>
          <div class="produccion-trace-card-actions">${aggregatedImages.length ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-trace-images="${encodeURIComponent(JSON.stringify(aggregatedImages))}"><i slot="prefix" class="fa-regular fa-images"></i><span>Ver adjunto (${aggregatedImages.length})</span></sl-button>` : '<sl-button variant="danger" type="button" class="inventario-no-photo-btn" disabled>Sin adjuntos</sl-button>'}${providerRneSummary.attachmentUrl ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-trace-images='${encodeURIComponent(JSON.stringify([providerRneSummary.attachmentUrl]))}'><i slot="prefix" class="fa-regular fa-eye"></i><span>Ver adjunto RNE</span></sl-button>` : '<sl-button variant="danger" type="button" class="inventario-no-photo-btn" disabled>RNE sin adjunto</sl-button>'}</div>
        </header>
        <div class="produccion-trace-lots">${lotCards || (hasInfiniteStock ? `<div class="produccion-lote-infinite-note"><i class="fa-solid fa-infinity" aria-hidden="true"></i><span>${escapeHtml(infiniteNoticeFor(group.plans))}</span></div>` : '<p class="m-0">Sin lotes asociados.</p>')}</div>
      </article>`;
    }).join('');
    return `<section class="produccion-trace-v2 produccion-trace-apple-viewer">
      <div class="produccion-trace-diagram-wrap">
        <div class="produccion-trace-diagram">
          <article class="produccion-trace-summary">
            <h6><i class="fa-solid fa-diagram-project"></i> Trazabilidad ${escapeHtml(registro.id)}</h6>
            <div class="produccion-trace-grid">
              <p><strong>Empresa</strong><span>${escapeHtml(COMPANY_LEGAL_NAME)}</span></p>
              <p><strong>RNE empresa</strong><span>${escapeHtml(getTraceRneDisplay(companyRne))}</span></p>
              <p><strong>Producto</strong><span>${escapeHtml(registro.recipeTitle || '-')}</span></p>
              ${normalizeValue(registro.recipeNombreComercial || registro?.traceability?.product?.nombreComercial) ? `<p><strong>Nombre comercial</strong><span>${escapeHtml(registro.recipeNombreComercial || registro.traceability.product.nombreComercial)}</span></p>` : ''}
              <p><strong>RNPA</strong><span>${escapeHtml(productRnpaNumber)}</span></p>
              ${productRnpaLabel ? `<p><strong>Detalle RNPA</strong><span>${escapeHtml(productRnpaLabel)}</span></p>` : ''}
              <p><strong>Cantidad final</strong><span>${Number(registro.quantityKg || 0).toFixed(2)} kg</span></p>
              ${frozenShelfLifeExtension ? `<p><strong>Vencimiento</strong><span>${escapeHtml(getFrozenShelfLifeExtensionLabel())}</span></p>` : ''}
              ${packaging.agingDays > 0 && packaging.packagingDate ? `<p><strong>${escapeHtml(capitalize(packaging.label || 'envasado'))}</strong><span>${escapeHtml(formatIsoEs(packaging.packagingDate))} (+${packaging.agingDays})</span></p>` : ''}
              <p><strong>Fecha</strong><span>${escapeHtml(formatDateTime(registro.createdAt))}</span></p>
              <p><strong>Estado</strong><span>${escapeHtml(registro.status || '-')}</span></p>
            </div>
            <div class="produccion-trace-card-actions">${companyRne.attachmentUrl ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-trace-images='${encodeURIComponent(JSON.stringify([companyRne.attachmentUrl]))}'><i slot="prefix" class="fa-regular fa-eye"></i><span>Ver adjunto RNE empresa</span></sl-button>` : '<sl-button variant="danger" type="button" class="inventario-no-photo-btn" disabled>RNE empresa sin adjunto</sl-button>'}${productRnpa.exempt ? '<sl-button variant="default" type="button" class="inventario-threshold-btn" disabled><i slot="prefix" class="fa-solid fa-store"></i><span>RNPA no requerido</span></sl-button>' : (productRnpa.attachmentUrl ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-trace-images='${encodeURIComponent(JSON.stringify([productRnpa.attachmentUrl]))}'><i slot="prefix" class="fa-regular fa-eye"></i><span>Ver adjunto RNPA</span></sl-button>` : '<sl-button variant="danger" type="button" class="inventario-no-photo-btn" disabled>RNPA sin adjunto</sl-button>')}</div>
            <div class="produccion-trace-managers">${(Array.isArray(registro.managers) ? registro.managers : []).map((token) => { const manager = getManagerDisplay(token); return `<span class="produccion-trace-chip"><i class="fa-solid fa-user-tie"></i><strong>${escapeHtml(manager.name)}</strong><small>${escapeHtml(manager.role)}</small></span>`; }).join('') || '<span class="produccion-trace-chip"><i class="fa-solid fa-user-xmark"></i><strong>Sin responsable</strong><small>Encargado</small></span>'}</div>
          </article>
          <div class="produccion-trace-mermaid-wrap" data-trace-mermaid></div>
          <div class="produccion-trace-ingredients">${ingredients || '<p class="m-0">Sin desglose de lotes para esta producción.</p>'}</div>
        </div>
      </div>
    </section>`;
  };
  const initTraceMermaidDiagram = async (popup, registro) => {
    const host = popup.querySelector('[data-trace-mermaid]');
    if (!host) return;
    host.innerHTML = '<div class="produccion-trace-mermaid-loading" aria-live="polite"><sl-spinner class="meta-spinner-login" aria-label="Renderizando diagrama"></sl-spinner><p>Generando diagrama...</p></div>';
    const hasLib = await ensureTraceDiagramLib();
    if (!hasLib) {
      host.innerHTML = '<p class="m-0">No se pudo cargar Mermaid.</p>';
      return;
    }
    const source = buildTraceMermaidDefinition(registro);
    try {
      // Visor compartido con la vista pública (JS/ui/trace-diagram.js): controles, arrastre, zoom y pantalla completa.
      await window.LJTraceDiagram.render(host, source);
    } catch (error) {
      console.warn('[Produccion] Diagrama de trazabilidad:', error);
      host.innerHTML = renderTraceabilityFallbackDiagram(registro);
    }
  };
  const traceNeedsProviderRneLookup = (registro = {}) => (Array.isArray(registro?.lots) ? registro.lots : []).some((plan) => {
    if (plan?.infiniteStock || plan?.noTraceability) return false;
    return (Array.isArray(plan?.lots) ? plan.lots : []).some((lot) => (
      Number(lot?.takeQty || 0) > 0.0001
      && !hasTraceRneNumber(resolveProviderRneFromLot(lot))
    ));
  });
  const applyTraceConfigSnapshot = (config = {}) => {
    const source = safeObject(config);
    state.config = {
      ...state.config,
      rne: {
        ...safeObject(state.config?.rne),
        number: normalizeValue(source?.rne?.number),
        expiryDate: normalizeValue(source?.rne?.expiryDate),
        infiniteExpiry: Boolean(source?.rne?.infiniteExpiry),
        attachmentUrl: normalizeValue(source?.rne?.attachmentUrl),
        attachmentType: normalizeValue(source?.rne?.attachmentType),
        validFrom: normalizeValue(source?.rne?.validFrom),
        updatedAt: Number(source?.rne?.updatedAt || 0),
        history: Array.isArray(source?.rne?.history) ? source.rne.history : []
      }
    };
  };
  const hydrateTraceabilityLookupData = async (registro = {}) => {
    const needsRecipeLookup = !hasTraceRnpaInfo(resolveRecipeRnpaFromRegistro(registro));
    const needsInventoryLookup = traceNeedsProviderRneLookup(registro);
    const needsCompanyLookup = !hasTraceRneNumber(resolveCompanyRneFromRegistro(registro));
    if (!needsRecipeLookup && !needsInventoryLookup && !needsCompanyLookup) return;
    try {
      await window.laJamoneraReady;
      const safeRead = async (path, fallback = {}) => {
        try {
          const value = await window.dbLaJamoneraRest.read(path);
          return value == null ? fallback : value;
        } catch (error) {
          return fallback;
        }
      };
      // El RNE de los proveedores está en /inventario/config (catálogo de proveedores): no hace falta bajar el
      // inventario completo (~50 MB), que demoraba la apertura casi un minuto. Se lee una vez por sesión.
      const readProviders = needsInventoryLookup && !state.traceProvidersLoaded;
      const [recetas, inventarioConfig, config] = await Promise.all([
        needsRecipeLookup ? safeRead('/recetas', state.recetas) : state.recetas,
        readProviders ? safeRead('/inventario/config', null) : null,
        needsCompanyLookup ? safeRead(CONFIG_PATH, state.config) : state.config
      ]);
      if (needsRecipeLookup) state.recetas = safeObject(recetas);
      if (readProviders && inventarioConfig) {
        state.inventario = { ...safeObject(state.inventario), config: { ...safeObject(state.inventario?.config), ...safeObject(inventarioConfig) } };
        state.traceProvidersLoaded = true;
      }
      if (needsCompanyLookup) applyTraceConfigSnapshot(config);
    } catch (error) {
      console.warn('[Produccion] No se pudo completar la busqueda lazy de trazabilidad.', error);
    }
  };
  const ensureTraceabilityDerivedData = async (registro) => {
    if (!registro?.id) return registro;
    await hydrateTraceabilityLookupData(registro);
    const packaging = resolvePackagingFromRegistro(registro);
    const needsPersist = packaging.agingDays > 0 && packaging.packagingDate
      && (normalizeValue(registro.packagingDate) !== packaging.packagingDate
        || Number(registro.agingDaysAtProduction || 0) !== Number(packaging.agingDays || 0)
        || normalizeValue(registro.packagingDelayTypeAtProduction) !== normalizeValue(packaging.type));
    // Con la fila del índice (detalle sin cargar) no se guarda: se pisaría el registro completo.
    if (!needsPersist || registro.__indexLite) return registro;
    const updated = {
      ...registro,
      packagingDate: packaging.packagingDate,
      agingDaysAtProduction: Number(packaging.agingDays || 0),
      packagingDelayTypeAtProduction: packaging.type,
      packagingDelayLabelAtProduction: packaging.label
    };
    state.registros[registro.id] = updated;
    try {
      await window.dbLaJamoneraRest.write(`${REGISTROS_PATH}/${registro.id}`, updated);
      await publishPublicTrace(updated);
    } catch (error) {
    }
    return updated;
  };
  const openTraceability = async (registro) => {
    if (registro?.__indexLite && registro.id) {
      registro = await ensureRegistroDetail(registro.id) || registro;
    }
    Swal.fire({
      ljModal: true,
      title: 'Cargando trazabilidad...',
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Cargando trazabilidad"></sl-spinner></div>',
      allowOutsideClick: false,
      showConfirmButton: false,
      customClass: {
        popup: 'ios-alert produccion-loading-alert',
        title: 'ios-alert-title',
        htmlContainer: 'ios-alert-text'
      }
    });
    const traceRegistro = await ensureTraceabilityDerivedData(registro);
    // La copia pública (QR) se actualiza en segundo plano: no hace falta esperarla para mostrar la trazabilidad.
    publishPublicTrace(traceRegistro).catch((error) => console.warn('[Produccion] No se pudo publicar la trazabilidad publica.', error));
    Swal.close();
    await openIosSwal({
      ljModal: true,
      title: `Trazabilidad ${traceRegistro.id}`,
      html: renderTraceabilityTree(traceRegistro),
      width: '94vw',
      confirmButtonText: 'Cerrar',
      customClass: {
        popup: 'produccion-trace-alert'
      },
      didOpen: async (popup) => {
        await initTraceMermaidDiagram(popup, traceRegistro);
        popup.querySelectorAll('[data-prod-trace-images]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const urls = JSON.parse(decodeURIComponent(btn.dataset.prodTraceImages || '[]'));
            if (!Array.isArray(urls) || !urls.length) return;
            if (typeof window.laJamoneraOpenImageViewer === 'function') {
              await window.laJamoneraOpenImageViewer([{ invoiceImageUrls: urls }], 0, 'Adjuntos de lote');
            }
          });
        });
      },
      willClose: (popup) => {
        popup.__traceReactRoot?.unmount?.();
        const host = popup.querySelector('[data-trace-reactflow]');
        if (!popup.__traceReactRoot && host && window.ReactDOM?.unmountComponentAtNode) {
          window.ReactDOM.unmountComponentAtNode(host);
        }
        popup.__traceFlowApi = null;
      }
    });
  };
  const renderProductionDateCell = (item) => {
    const productionDate = normalizeValue(item?.productionDate) || toIsoDate(item?.createdAt || nowTs());
    const loadDate = Number(item?.createdAt || 0) > 0 ? formatDateTime(item.createdAt) : '-';
    return `<span class="produccion-history-date-stack"><span class="prod-date-main">${escapeHtml(formatIsoEs(productionDate) || productionDate || '-')}</span><small class="prod-date-sub">Carga ${escapeHtml(loadDate)}</small></span>`;
  };
  const renderHistoryTable = () => {
    if (!nodes.historyTableWrap) return;
    const rows = getHistoryRows();
    rows.forEach((item) => {
      if (state.historyTraceCollapse[item.id] !== undefined) return;
      if (hasRegistroTracePreview(item)) state.historyTraceCollapse[item.id] = true;
    });
    const PAGE = 10;
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    state.historyPage = Math.min(Math.max(1, state.historyPage), pages);
    const start = (state.historyPage - 1) * PAGE;
    const pageRows = rows.slice(start, start + PAGE);
    // Hidratamos todas las filas visibles (no sólo las expandidas): la columna
    // "Adjuntos" necesita los lots del detalle, que el índice lite no trae.
    hydrateRegistroDetailsForRows(pageRows, renderHistoryTable, PAGE);
    const traceableRows = rows.filter((item) => hasRegistroTracePreview(item));
    const canCollapseRows = traceableRows.some((item) => state.historyTraceCollapse[item.id] !== true);
    const canExpandRows = traceableRows.some((item) => state.historyTraceCollapse[item.id] === true);
    const htmlRows = pageRows.length ? pageRows.map((item, index) => {
      const manager = getManagerLabel(item);
      const traceRows = getTraceRowsFromRegistro(item);
      const hasTracePreview = hasRegistroTracePreview(item);
      const isCollapsed = state.historyTraceCollapse[item.id] === true;
      const planillaDisabled = hasPlanillaDisponible(item) ? '' : 'disabled';
      const traceHtml = (!isCollapsed && traceRows.length)
        ? traceRows.map((trace) => `<tr class="inventario-trace-row">
          <td><div class="inventario-trace-main"><img src="./IMG/Octicons-git-merge.svg" alt="merge" class="inventario-trace-icon"><span class="inventario-trace-avatar">${trace.ingredientImageUrl ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-produccion-thumb" src="${(window.ljThumb || String)(escapeHtml(trace.ingredientImageUrl))}" alt="${escapeHtml(trace.ingredientName)}">` : '<i class="fa-solid fa-carrot"></i>'}</span><span class="inventario-trace-label">${getTraceIngredientLabelHtml(trace)}</span></div></td>
          <td></td>
          <td><span class="produccion-trace-date">${escapeHtml(formatDateTime(trace.createdAt))}</span></td>
          <td class="inventario-trace-kilos">-${escapeHtml(trace.amount)}</td>
          <td>${escapeHtml(trace.lotNumber)}</td>
          <td><span class="produccion-trace-expiry">${escapeHtml(formatExpiryHuman(trace.expiryDate))}${normalizeLower(trace.expiryDate)==='no perecedero' ? '' : ' (VTO)'}</span></td>
          <td><span class="produccion-trace-badge">Trazabilidad</span></td>
          <td>-</td>
          <td>${trace.invoiceImageUrls.length ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-trace-images="${encodeURIComponent(JSON.stringify(trace.invoiceImageUrls))}"><i slot="prefix" class="fa-regular fa-image"></i><span>Adjunto (${trace.invoiceImageUrls.length})</span></sl-button>` : '<sl-button variant="danger" type="button" class="inventario-no-photo-btn" disabled>Sin adjuntos</sl-button>'}</td>
          <td>-</td>
        </tr>`).join('')
        : (!isCollapsed && hasTracePreview ? renderTraceLoadingRow(10) : '');
      return `<tr class="inventario-row-tone ${index % 2 === 0 ? 'is-even-row' : 'is-odd-row'}">
        <td><div class="d-flex align-items-center gap-2">${hasTracePreview ? `<sl-button size="small" variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-prod-collapse="${escapeHtml(item.id)}" title="${isCollapsed ? 'Descolapsar' : 'Colapsar'}" aria-label="${isCollapsed ? 'Descolapsar' : 'Colapsar'}"><i class="fa-solid ${isRegistroDetailLoading(item) ? 'fa-circle-notch fa-spin' : (isCollapsed ? 'fa-expand' : 'fa-compress')}"></i></sl-button>` : ''}<span class="is-code">${escapeHtml(item.id)}</span></div></td>
        <td>${renderProductionDateCell(item)}</td>
        <td>${(() => {
          // Buscamos el nombre comercial desde la traceabilidad guardada, el
          // campo legacy (recipeNombreComercial) o fallback al de la receta actual.
          const comercial = normalizeValue(
            item?.traceability?.product?.nombreComercial ||
            item?.recipeNombreComercial ||
            state.recetas?.[item?.recipeId]?.nombreComercial
          );
          const loteAntiguoBadge = item.loteAntiguo ? '<small class="produccion-lote-antiguo-tag"><sl-icon name="calendar-minus"></sl-icon> Lote antiguo</small>' : '';
          return `<span class="produccion-history-product-cell"><strong>${escapeHtml(capitalize(item.recipeTitle || '-'))}</strong>${comercial ? `<small class="produccion-history-product-comercial">${escapeHtml(capitalize(comercial))}</small>` : ''}${loteAntiguoBadge}</span>`;
        })()}</td>
        <td class="is-num">${Number(item.quantityKg || 0).toFixed(2)} kg</td>
        <td><span class="produccion-responsable-wrap"><strong>${escapeHtml(manager.name)}</strong><small>${escapeHtml(manager.role)}</small></span></td>
        <td class="produccion-vto-cell">${renderProductExpiryCell(item)}</td>
        <td><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-trace="${item.id}"><img slot="prefix" src="./IMG/family-tree-icon-no-bg.svg" alt="" style="width:14px;height:14px"><span>Trazabilidad</span></sl-button></td>
        <td><div class="produccion-planilla-actions"><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-planilla="${escapeHtml(item.id)}" ${planillaDisabled}><i slot="prefix" class="fa-regular fa-file-lines"></i><span>Planilla</span></sl-button><sl-button size="small" variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-prod-qr-print="${escapeHtml(item.id)}" title="Imprimir QR"><i class="fa-solid fa-qrcode"></i></sl-button></div></td>
        <td>${renderTraceAttachmentsBtnHtml(item, traceRows, 'data-prod-trace-images')}</td>
        <td><sl-button size="small" variant="default" type="button" class="lj-icon-btn is-danger inventario-threshold-btn" data-prod-cancel="${escapeHtml(item.id)}" title="Eliminar" aria-label="Eliminar"><i class="fa-solid fa-trash"></i></sl-button></td>
      </tr>${traceHtml}`;
    }).join('') : '<tr><td colspan="10" class="text-center">Sin producciones en ese rango.</td></tr>';
    nodes.historyTableWrap.innerHTML = `
      <div class="inventario-print-row mb-2 inventario-trace-toolbar toolbar-scroll-x">
        <sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionHistoryCollapseAllRowsBtn" ${canCollapseRows ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-compress"></i><span>Colapsar</span></sl-button>
        <sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionHistoryExpandAllRowsBtn" ${canExpandRows ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-expand"></i><span>Descolapsar</span></sl-button>
      </div>
      <div class="table-responsive inventario-global-table inventario-table-compact-wrap">
        <table class="table recipe-table inventario-table-compact mb-0">
          <thead><tr><th>Código</th><th>Fecha</th><th>Producto</th><th class="is-num">Kilos</th><th>Responsable</th><th>Vencimiento</th><th>Trazabilidad</th><th>Planilla</th><th>Adjuntos</th><th>Acciones</th></tr></thead>
          <tbody>${htmlRows}</tbody>
        </table>
      </div>
      <div class="inventario-pagination enhanced">
        <sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-prod-page="prev" ${state.historyPage <= 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></sl-button>
        <span>Página ${state.historyPage} de ${pages}</span>
        <sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-prod-page="next" ${state.historyPage >= pages ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></sl-button>
      </div>`;
    prepareThumbLoaders('.js-produccion-thumb');
  };
  const syncRecipeGroupsVisibility = () => {
    const shouldHide = Boolean(state.historyMode || state.dispatchMode);
    nodes.data?.classList.toggle('is-history-mode', Boolean(state.historyMode));
    nodes.data?.classList.toggle('is-dispatch-mode', Boolean(state.dispatchMode));
    if (!nodes.recipeGroups) return;
    nodes.recipeGroups.classList.toggle('d-none', shouldHide);
    nodes.recipeGroups.hidden = shouldHide;
    nodes.recipeGroups.style.display = shouldHide ? 'none' : '';
    if (shouldHide) {
      nodes.recipeGroups.setAttribute('aria-hidden', 'true');
    } else {
      nodes.recipeGroups.removeAttribute('aria-hidden');
    }
  };
  const setHistoryMode = (enabled) => {
    state.historyMode = enabled;
    if (enabled) state.dispatchMode = false;
    nodes.search?.closest('.produccion-toolbar')?.classList.toggle('d-none', enabled);
    nodes.rneAlert?.classList.toggle('d-none', enabled || !getRneExpiryMeta().visible);
    syncRecipeGroupsVisibility();
    nodes.list?.classList.toggle('d-none', enabled);
    nodes.historyView?.classList.toggle('d-none', !enabled);
    nodes.dispatchView?.classList.toggle('d-none', true);
  };
  const openHistory = async () => {
    state.historyPage = 1;
    if (nodes.historySearch) nodes.historySearch.value = state.historySearch;
    if (nodes.historyRange) nodes.historyRange.value = state.historyRange;
    nodes.historyClearBtn?.classList.toggle('d-none', !(state.historyRange || state.historySearch));
    setHistoryMode(true);
    renderHistoryTable();
  };

  const openMovementShortcut = async (rawCode) => {
    const code = normalizeValue(rawCode);
    if (!code) return;
    const upper = normalizeUpper(code);
    if (upper.startsWith('PROD-')) {
      state.historySearch = code;
      state.historyRange = '';
      state.historyPage = 1;
      await openHistory();
      return;
    }
    if (upper.startsWith('REP-')) {
      state.dispatchSearch = code;
      state.dispatchRange = '';
      state.dispatchPage = 1;
      await openDispatch();
      return;
    }
    await openIosSwal({ title: 'Código no reconocido', html: '<p>El código no corresponde a Producción ni Reparto.</p>', icon: 'info' });
  };

  const openRecipeQuickHistory = async (recipeId) => {
    Swal.fire({
      title: 'Cargando historial...',
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Cargando historial"></sl-spinner></div>',
      allowOutsideClick: false,
      showConfirmButton: false,
      customClass: {
        popup: 'ios-alert produccion-loading-alert',
        title: 'ios-alert-title',
        htmlContainer: 'ios-alert-text'
      }
    });
    await new Promise((resolve) => setTimeout(resolve, 120));
    const recipe = safeObject(state.recetas?.[recipeId]);
    const rows = getRecipeHistoryRows(recipeId);
    Swal.close();
    let page = 1;
    const PAGE_SIZE = 12;
    let query = '';
    let range = '';
    let expanded = false;
    const getFilteredRows = () => {
      const { from, to } = parseDispatchRange(range);
      return rows.filter((item) => {
        const text = normalizeLower(`${item.label || ''} ${item.sourceCode || ''} ${item.sourceId || ''}`);
        if (query && !text.includes(normalizeLower(query))) return false;
        const day = normalizeValue(item.date) || toIsoDate(item.at || 0);
        if (from && day < from) return false;
        if (to && day > to) return false;
        return true;
      });
    };
    const buildRowsHtml = (items) => items.map((item) => {
      const isOut = item.type === 'egreso';
      const isNonTraceable = Boolean(item.nonTraceable) || normalizeUpper(item.sourceCode) === 'SIN TRAZABILIDAD';
      const movementTypeLabel = isOut ? (normalizeValue(item.label) || 'Egreso') : 'Ingreso';
      const toneClass = isOut ? 'movement-type-out' : 'movement-type-in';
      const codeClass = isOut ? 'movement-code-out' : 'movement-code-in';
      const qty = Number(item.qtyKg || 0);
      const qtyClass = isOut ? 'movement-qty-out' : 'movement-qty-in';
      const qtyLabel = `${isOut ? '-' : '+'}${Math.abs(qty).toFixed(2)} kg`;
      const codeHtml = isNonTraceable
        ? '<span class="inventario-internal-no-trace">SIN TRAZABILIDAD</span>'
        : `<sl-button variant="text" type="button" class="p-0 ${codeClass}" data-history-shortcut-code="${escapeHtml(item.sourceCode || item.sourceId || '')}">${escapeHtml(item.sourceCode || item.sourceId || '-')}</sl-button>`;
      return `<tr class="${isOut ? 'is-movement-out' : 'is-movement-in'}"><td><span class="${toneClass}"><i class="fa-solid ${isOut ? 'fa-arrow-down' : 'fa-arrow-up'}"></i> ${escapeHtml(movementTypeLabel)}</span></td><td>${escapeHtml(formatDateTime(item.at || 0))}</td><td>${codeHtml}</td><td><span class="${qtyClass}">${qtyLabel}</span></td></tr>`;
    }).join('');
    const exportRecipeHistoryExcel = async () => {
      const filtered = getFilteredRows();
      if (!filtered.length) {
        await openIosSwal({ title: 'Sin datos', html: '<p>No hay movimientos para exportar.</p>', icon: 'info' });
        return;
      }
      const headers = ['Tipo', 'Fecha y hora', 'Código', 'Cantidad (kg)'];
      const rowsExcel = filtered.map((item) => ({
        Tipo: `${item.type === 'egreso' ? '↓' : '↑'} ${item.type === 'egreso' ? (normalizeValue(item.label) || 'Egreso') : 'Ingreso'}`,
        'Fecha y hora': formatDateTime(item.at || 0),
        Código: (Boolean(item.nonTraceable) || normalizeUpper(item.sourceCode) === 'SIN TRAZABILIDAD') ? 'SIN TRAZABILIDAD' : (item.sourceCode || item.sourceId || '-'),
        'Cantidad (kg)': `${item.type === 'egreso' ? '-' : '+'}${Math.abs(Number(item.qtyKg || 0)).toFixed(2)}`,
        __tone: item.type === 'egreso' ? 'movement_out' : 'movement_in'
      }));
      await exportStyledExcel({
        fileName: `historial_producto_${normalizeValue(recipe.title || 'producto').replace(/\s+/g, '_').toLowerCase()}_${Date.now()}.xlsx`,
        sheetName: 'Historial Producto',
        headers,
        rows: rowsExcel
      });
    };
    const printRecipeHistory = async () => {
      const ask = await openIosSwal({
        title: 'Imprimir período',
        html: '<p>Se imprimirá el período filtrado del historial rápido.</p>',
        showCancelButton: true,
        confirmButtonText: 'Imprimir',
        cancelButtonText: 'Cancelar',
        customClass: {
          confirmButton: 'success',
          cancelButton: 'secondary'
        }
      });
      if (!ask.isConfirmed) return;
      const filtered = getFilteredRows();
      const title = `Historial producto ${capitalize(recipe.title || 'Producto')}`;
      const bodyRows = buildRowsHtml(filtered) || '<tr><td colspan="4" class="text-center">Sin movimientos para el filtro.</td></tr>';
      const win = window.open('', '_blank', 'width=1300,height=900');
      if (!win) return;
      win.document.write(`<html><head><title>${escapeHtml(title)}</title><style>body{font-family:Inter,Arial,sans-serif;padding:12px;color:#223457}table{width:100%;border-collapse:collapse}th,td{border:1px solid #d5def2;padding:8px;font-size:11px;vertical-align:top}th{background:#eef3ff;font-size:10px;text-transform:uppercase;letter-spacing:.03em}.is-movement-in td{background:#ecfdf3;color:#111827;font-weight:400}.is-movement-out td{background:#fff1f2;color:#111827;font-weight:400}.movement-type-in,.movement-code-in{color:#17803d;font-weight:700}.movement-type-out,.movement-code-out{color:#b4232a;font-weight:700}</style></head><body><h2>${escapeHtml(title)}</h2><table><thead><tr><th>Tipo</th><th>Fecha y hora</th><th>Código</th><th>Cantidad</th></tr></thead><tbody>${bodyRows}</tbody></table></body></html>`);
      win.document.close();
      await waitPrintAssets(win);
      win.focus();
      win.print();
    };
    const renderRows = (popup) => {
      if (!popup) return;
      const filtered = getFilteredRows();
      const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      page = Math.min(Math.max(1, page), pages);
      const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
      const body = popup.querySelector('[data-recipe-history-body]');
      const pager = popup.querySelector('[data-recipe-history-pager]');
      const prevBtn = popup.querySelector('[data-recipe-history-prev]');
      const nextBtn = popup.querySelector('[data-recipe-history-next]');
      const expandBtn = popup.querySelector('[data-recipe-history-expand]');
      if (body) body.innerHTML = `<div class="table-responsive inventario-global-table inventario-table-compact-wrap ${expanded ? 'is-expanded' : ''}"><table class="table recipe-table inventario-table-compact mb-0"><thead><tr><th>Tipo</th><th>Fecha y hora</th><th>Código</th><th>Cantidad</th></tr></thead><tbody>${buildRowsHtml(pageRows) || '<tr><td colspan="4" class="text-center">Sin movimientos para el filtro.</td></tr>'}</tbody></table></div>`;
      popup.classList.toggle('is-expanded', expanded);
      if (expandBtn) {
        const label = expandBtn.querySelector('span');
        if (label) label.textContent = expanded ? 'Contraer tabla' : 'Ampliar tabla';
      }
      if (pager) pager.textContent = `Página ${page} de ${pages}`;
      if (prevBtn) prevBtn.disabled = page <= 1;
      if (nextBtn) nextBtn.disabled = page >= pages;
    };
    await openIosSwal({
      ljModal: true,
      title: `Historial rápido · ${escapeHtml(capitalize(recipe.title || 'Producto'))}`,
      width: 'min(720px,96vw)',
      customClass: { popup: 'produccion-recipe-history-alert' },
      html: `<div class="text-start produccion-recipe-history-modal"><sl-input type="search" class="mb-2" data-recipe-history-search placeholder="Buscar por código"><i slot="prefix" class="fa-solid fa-magnifying-glass"></i></sl-input><div class="produccion-inline-filter mb-2"><input type="text" class="lj-input" data-recipe-history-range placeholder="Filtrar rango (desde - hasta)" autocomplete="off"><sl-button variant="default" type="button" class="lj-icon-btn" data-recipe-history-range-clear aria-label="Limpiar rango"><i class="fa-solid fa-xmark"></i></sl-button></div><div class="inventario-print-row mb-2 inventario-trace-toolbar toolbar-scroll-x"><sl-button variant="default" type="button" class="inventario-threshold-btn" data-recipe-history-expand><i slot="prefix" class="fa-solid fa-up-right-and-down-left-from-center"></i><span>Ampliar tabla</span></sl-button><sl-button variant="default" type="button" class="inventario-threshold-btn" data-recipe-history-excel><i slot="prefix" class="fa-solid fa-file-excel prod-excel-icon"></i><span>Excel</span></sl-button><span class="inventario-period-divider" aria-hidden="true"></span><sl-button variant="default" type="button" class="inventario-threshold-btn" data-recipe-history-print><i slot="prefix" class="fa-solid fa-print"></i><span>Período</span></sl-button></div><div data-recipe-history-body class="dispatch-clients-manager-list produccion-recipe-history-table-host"></div><div class="d-flex align-items-center justify-content-between mt-2"><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-recipe-history-prev><i class="fa-solid fa-chevron-left"></i></sl-button><span data-recipe-history-pager>Página 1 de 1</span><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-recipe-history-next><i class="fa-solid fa-chevron-right"></i></sl-button></div></div>`,
      confirmButtonText: 'Cerrar',
      didOpen: (popup) => {
        const rangeInput = popup.querySelector('[data-recipe-history-range]');
        const safeRenderRows = () => {
          try {
            renderRows(popup);
          } catch (error) {
            const body = popup.querySelector('[data-recipe-history-body]');
            if (body) body.innerHTML = '<p class="text-danger mb-0">No se pudo renderizar el historial. Intentá nuevamente.</p>';
          }
        };
        popup.querySelector('[data-recipe-history-search]')?.addEventListener('input', (event) => {
          query = event.target.value;
          page = 1;
          safeRenderRows();
        });
        popup.addEventListener('click', async (event) => {
          if (event.target.closest('[data-recipe-history-range-clear]')) {
            range = '';
            if (rangeInput) rangeInput.value = '';
            page = 1;
            safeRenderRows();
            return;
          }
          if (event.target.closest('[data-recipe-history-prev]')) {
            page -= 1;
            safeRenderRows();
            return;
          }
          if (event.target.closest('[data-recipe-history-next]')) {
            page += 1;
            safeRenderRows();
            return;
          }
          if (event.target.closest('[data-recipe-history-expand]')) {
            expanded = !expanded;
            safeRenderRows();
            return;
          }
          if (event.target.closest('[data-recipe-history-excel]')) {
            await exportRecipeHistoryExcel();
            return;
          }
          if (event.target.closest('[data-recipe-history-print]')) {
            await printRecipeHistory();
            return;
          }
          const shortcutBtn = event.target.closest('[data-history-shortcut-code]');
          if (shortcutBtn) {
            const shortcutCode = normalizeValue(shortcutBtn.dataset.historyShortcutCode);
            Swal.close();
            await openMovementShortcut(shortcutCode);
          }
        });
        if (window.flatpickr && rangeInput) {
          try {
            const locale = window.flatpickr.l10ns?.es || undefined;
            disableCalendarSuggestions(rangeInput);
            window.flatpickr(rangeInput, {
              locale,
              mode: 'range',
              dateFormat: 'Y-m-d',
              allowInput: false,
              onClose: (_selectedDates, _dateStr, instance) => {
                const from = instance.selectedDates[0] ? getArgentinaIsoDate(instance.selectedDates[0]) : '';
                const to = instance.selectedDates[1] ? getArgentinaIsoDate(instance.selectedDates[1]) : from;
                range = from && to ? `${from} a ${to}` : from;
                rangeInput.value = range;
                page = 1;
                safeRenderRows();
              }
            });
          } catch (error) {
            // noop
          }
        }
        safeRenderRows();
      }
    });
  };
  const getDispatchClient = (clientId) => safeObject(state.reparto.clients?.[clientId]);
  const getDispatchVehicle = (vehicleId) => safeObject(state.reparto.vehicles?.[vehicleId]);
  const getDispatchRecordById = (dispatchId) => safeObject(state.reparto?.registros?.[dispatchId]);
  const ensureQrCodeLib = async () => {
    if (window.QRCode) return true;
    return loadScriptFromSources([
      'https://cdn.jsdelivr.net/npm/qrcodejs2@0.0.2/qrcode.min.js',
      'https://unpkg.com/qrcodejs2@0.0.2/qrcode.min.js'
    ], 'la-jamonera-qrcode-dispatch');
  };
  const waitNodeImages = async (root) => Promise.all([...(root?.querySelectorAll('img') || [])].map((img) => (
    img.complete ? Promise.resolve() : new Promise((resolve) => {
      img.addEventListener('load', resolve, { once: true });
      img.addEventListener('error', resolve, { once: true });
    })
  )));
  const getDispatchTraceUrl = (productionId) => {
    const id = encodeURIComponent(normalizeValue(productionId));
    return `https://www.lajamonera.online/produccion_publica.html?id=${id}`;
  };
  const formatDispatchPlanillaQty = (value, unit = 'kg') => {
    const normalizedUnit = normalizeLower(unit || 'kg');
    const amount = Math.abs(Number(value || 0));
    const pretty = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
    if (['unidad', 'unidades', 'u', 'un'].includes(normalizedUnit)) {
      return `${pretty} ${amount === 1 ? 'unidad' : 'unidades'}`;
    }
    if (['kilo', 'kilos', 'kg'].includes(normalizedUnit)) {
      return `${pretty} ${amount === 1 ? 'kilo' : 'kilos'}`;
    }
    return `${pretty} ${normalizedUnit || ''}`.trim();
  };
  const getDispatchAllocationDisplay = (item = {}, allocation = {}) => {
    const unit = normalizeValue(allocation.unit || item.qtyUnit || (item.sourceType === 'ingredient' ? 'unidades' : 'kilos'));
    const normalizedUnit = normalizeLower(unit);
    const amount = Math.abs(Number(allocation.qty || 0)) > 0
      ? Math.abs(Number(allocation.qty || 0))
      : (['unidad', 'unidades', 'u', 'un'].includes(normalizedUnit)
        ? Math.abs(Number(item.qty || 0))
        : Math.abs(Number(allocation.qtyKg || item.qtyKg || 0)));
    return {
      amount,
      unit,
      label: formatDispatchPlanillaQty(amount, unit)
    };
  };
  const getDispatchProductSummaryLabel = (item = {}) => {
    const qty = Math.abs(Number(item.qty || 0));
    const unit = normalizeValue(item.qtyUnit || (item.sourceType === 'ingredient' ? 'unidades' : 'kilos'));
    if (qty > 0 && unit) return formatDispatchPlanillaQty(qty, unit);
    const firstAllocation = Array.isArray(item.allocations) ? item.allocations[0] : null;
    return getDispatchAllocationDisplay(item, firstAllocation || {}).label || formatDispatchPlanillaQty(Number(item.qtyKg || 0), 'kilos');
  };
  const getDispatchLocationLabel = (dispatchRow = {}, clientInput = {}) => {
    const client = { ...safeObject(clientInput) };
    const clientDoc = normalizeValue(client.doc || client.dni || client.cuit || client.cuil || client.document || client.taxId);
    const importedInvoice = normalizeValue(dispatchRow.importedInvoice || (Array.isArray(dispatchRow.products) ? dispatchRow.products.find((item) => normalizeValue(item.sourceInvoiceNumber))?.sourceInvoiceNumber : ''));
    const rawAddress = normalizeValue(client.address);
    if (!isDispatchPlaceholderAddress(rawAddress)) {
      return [rawAddress, client.city, client.province, client.country].map((item) => normalizeValue(item)).filter(Boolean).join(' • ');
    }
    return `${clientDoc ? `Cliente ${clientDoc}` : (normalizeValue(client.name) || 'Cliente sin dirección')} • Dirección cargada en factura ${importedInvoice || '-'}`;
  };
  const getDispatchGroupedProducts = (dispatchRow = {}) => {
    const products = Array.isArray(dispatchRow.products) ? dispatchRow.products : [];
    const groups = [];
    const standalone = [];
    products.forEach((item, index) => {
      const allocations = Array.isArray(item.allocations) && item.allocations.length
        ? item.allocations
        : [{ lotNumber: '-', qtyKg: item.qtyKg, qty: item.qty, unit: item.qtyUnit || 'kilos', expiryDate: '', productionId: '' }];
      const normalizedItem = { ...item, allocations };
      const parentKey = normalizeValue(item.sourceRowId);
      if (dispatchRow.importedFromXlsx && parentKey) {
        const existing = groups.find((group) => group.key === parentKey);
        if (existing) {
          existing.items.push(normalizedItem);
          return;
        }
        groups.push({
          key: parentKey,
          label: normalizeValue(item.sourceParentLabel || item.recipeTitle || `Producto ${index + 1}`),
          items: [normalizedItem]
        });
        return;
      }
      standalone.push(normalizedItem);
    });
    return { groups, standalone };
  };
  const formatDispatchPlanillaExpiry = (value) => {
    const normalized = normalizeValue(value);
    if (!normalized) return '—';
    const formatted = escapeHtml(formatIsoEs(normalized) || normalized);
    return formatted || '—';
  };
  const isDispatchPlaceholderAddress = (value = '') => {
    const normalized = normalizeLower(value);
    return !normalized || normalized.includes('sin dirección') || normalized.includes('sin direccion') || normalized.includes('xlsx');
  };
  // Planilla de reparto con el diseño del «Registro protocolo» (Lucas, 01/11/2026): productos de elaboración propia
  // (milanesas incluidas: tienen RNPA) con lote del rótulo + N° de producción, kilos con coma decimal y un QR de
  // trazabilidad por producción (clickeable); la reventa va con su lote, sin QR. Sin facturas.
  const DISPATCH_MESES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  const formatDispatchKg = (value) => `${Number(value || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} kg`;
  const dispatchInitials = (value = '') => normalizeUpper(value).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Z0-9\s]/g, ' ').split(/\s+/).filter(Boolean).map((word) => word[0]).join('') || 'PROD';
  const dispatchProductionDate = (allocation = {}) => {
    const explicit = normalizeValue(allocation.productionDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(explicit)) return explicit;
    const match = /PROD-[A-Z]+-(\d{2})(\d{2})(\d{4})-/.exec(normalizeValue(allocation.productionId));
    return match ? `${match[3]}-${match[2]}-${match[1]}` : '';
  };
  const getDispatchOwnProducts = (dispatchRow = {}) => (Array.isArray(dispatchRow.products) ? dispatchRow.products : [])
    .filter((item) => normalizeValue(item.sourceType) === 'production' && Number(item.qtyKg || 0) > 0);
  // Productos de reventa (inventario) del reparto: van a la planilla con su lote, sin QR (Lucas, 01/11/2026).
  const getDispatchResaleProducts = (dispatchRow = {}) => (Array.isArray(dispatchRow.products) ? dispatchRow.products : [])
    .filter((item) => normalizeValue(item.sourceType) !== 'production' && (Number(item.qty || 0) > 0 || Number(item.qtyKg || 0) > 0));
  const getDispatchPrintableProducts = (dispatchRow = {}) => [...getDispatchOwnProducts(dispatchRow), ...getDispatchResaleProducts(dispatchRow)];
  const formatDispatchItemQty = (item = {}, allocation = {}) => {
    const unit = normalizeLower(allocation.unit || item.qtyUnit || '');
    if (!unit || /kilo|kg/.test(unit)) return formatDispatchKg(allocation.qtyKg ?? allocation.qty ?? item.qtyKg);
    const qty = Number(allocation.qty ?? item.qty ?? 0);
    return `${qty.toLocaleString('es-AR', { maximumFractionDigits: 3 })} ${qty === 1 ? unit.replace(/es$|s$/, '') : unit}`;
  };
  const getDispatchProductionTraces = (dispatchRow = {}) => {
    const seen = new Map();
    getDispatchOwnProducts(dispatchRow).forEach((item) => (Array.isArray(item.allocations) ? item.allocations : []).forEach((allocation) => {
      const productionId = normalizeValue(allocation.productionId);
      if (productionId && !seen.has(productionId)) seen.set(productionId, { productionId, url: getDispatchTraceUrl(productionId), productTitle: normalizeValue(item.recipeTitle) });
    }));
    return [...seen.values()];
  };
  const renderDispatchPlanillaQr = async (host, dispatchRow) => {
    if (!host || !dispatchRow?.id) return;
    const ready = await ensureQrCodeLib();
    if (!ready || !window.QRCode) return;
    const traces = getDispatchProductionTraces(dispatchRow);
    host.innerHTML = '';
    traces.forEach((trace) => {
      const card = document.createElement('a');
      card.className = 'planilla-qr-card dispatch-rep-qr';
      card.href = trace.url;
      card.target = '_blank';
      card.rel = 'noopener';
      const qrBox = document.createElement('div');
      qrBox.className = 'dispatch-rep-qrbox';
      const caption = document.createElement('p');
      caption.className = 'planilla-qr-note';
      caption.textContent = trace.productionId;
      card.appendChild(qrBox);
      card.appendChild(caption);
      host.appendChild(card);
      // eslint-disable-next-line no-new
      new window.QRCode(qrBox, { text: trace.url, width: 110, height: 110, colorDark: '#111827', colorLight: '#ffffff' });
    });
  };
  const printDispatchPlanilla = async (_node, dispatchRow) => {
    if (!dispatchRow?.id) return;
    await printDispatchPlanillasBatch([dispatchRow]);
  };
  const DISPATCH_PLANILLA_STYLE = '<style>.dispatch-rep .planilla-proto-formula{table-layout:fixed;width:100%}.dispatch-rep .planilla-proto-formula th,.dispatch-rep .planilla-proto-formula td{overflow-wrap:anywhere}.dispatch-rep .planilla-proto-formula th{white-space:nowrap;font-size:10px}.dispatch-rep .dispatch-rep-fecha{white-space:nowrap}.dispatch-rep .dispatch-rep-num{text-align:right}.dispatch-rep .planilla-proto-formula td small{display:block}.dispatch-rep-qrs{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}.dispatch-rep-qr{text-decoration:none;color:inherit}.dispatch-rep-qrbox{width:110px;height:110px;margin:0 auto}</style>';
  const buildDispatchPlanillaHtml = (dispatchRow) => {
    const client = { ...getDispatchClient(dispatchRow.clientId), ...safeObject(dispatchRow.clientSnapshot) };
    const vehicle = getDispatchVehicle(dispatchRow.vehicleId);
    const managerTokens = Array.isArray(dispatchRow.managers) ? dispatchRow.managers : [];
    const managerProfiles = Array.isArray(dispatchRow.managerProfiles) ? dispatchRow.managerProfiles : [];
    const managerLabel = managerTokens.length
      ? managerTokens.map((token) => { const manager = getManagerDisplay(token); return `${manager.name} (${manager.role})`; }).join(', ')
      : (managerProfiles.length ? managerProfiles.map((m) => `${normalizeValue(m.name) || 'Sin responsable'} (${normalizeValue(m.role) || 'Encargado'})`).join(', ') : '-');
    const location = getDispatchLocationLabel(dispatchRow, client);
    const products = getDispatchOwnProducts(dispatchRow);
    const rows = products.flatMap((item) => {
      const recipe = safeObject(state.recetas?.[item.recipeId]);
      const title = normalizeUpper(recipe.title || item.recipeTitle || '-');
      const commercial = normalizeUpper(recipe.nombreComercial);
      return (Array.isArray(item.allocations) ? item.allocations : []).map((allocation) => {
        const productionDate = dispatchProductionDate(allocation);
        const lot = productionDate ? `LJ-${productionDate.split('-').reverse().join('')}-${dispatchInitials(recipe.title || item.recipeTitle)}` : normalizeValue(allocation.lotNumber) || '-';
        return `<tr><td class="planilla-proto-ing"><strong>${escapeHtml(title)}</strong>${commercial && commercial !== title ? `<small class="planilla-substitute-note">${escapeHtml(commercial)}</small>` : ''}</td><td><strong>${escapeHtml(lot)}</strong>${allocation.productionId ? `<small class="planilla-substitute-note">${escapeHtml(allocation.productionId)}</small>` : ''}</td><td class="dispatch-rep-fecha">${escapeHtml(productionDate ? formatIsoEs(productionDate) : '-')}</td><td class="dispatch-rep-fecha">${escapeHtml(formatIsoEs(normalizeValue(allocation.expiryDate)) || '-')}</td><td class="planilla-qty-cell">${escapeHtml(formatDispatchKg(allocation.qtyKg))}</td></tr>`;
      });
    }).join('');
    const resaleRows = getDispatchResaleProducts(dispatchRow).flatMap((item) => {
      const title = normalizeUpper(item.recipeTitle || '-');
      const allocations = Array.isArray(item.allocations) && item.allocations.length ? item.allocations : [{ lotNumber: '-', qty: item.qty, unit: item.qtyUnit, qtyKg: item.qtyKg }];
      return allocations.map((allocation) => `<tr><td class="planilla-proto-ing"><strong>${escapeHtml(title)}</strong><small class="planilla-substitute-note">REVENTA</small></td><td><strong>${escapeHtml(normalizeValue(allocation.lotNumber) || '-')}</strong></td><td class="dispatch-rep-fecha">-</td><td class="dispatch-rep-fecha">${escapeHtml(normalizeValue(allocation.expiryDate) ? formatIsoEs(normalizeValue(allocation.expiryDate)) : '-')}</td><td class="planilla-qty-cell">${escapeHtml(formatDispatchItemQty(item, allocation))}</td></tr>`);
    }).join('');
    const allRows = `${rows}${resaleRows}` || '<tr><td colspan="5">Sin productos.</td></tr>';
    const total = products.reduce((sum, item) => sum + Number(item.qtyKg || 0), 0);
    const comments = (Array.isArray(dispatchRow.comments) ? dispatchRow.comments : []).map((c) => normalizeValue(c)).filter(Boolean);
    const dispatchIso = normalizeDispatchDateToken(dispatchRow.dispatchDate) || toIsoDate(dispatchRow.createdAt || nowTs());
    const [year, month] = dispatchIso.split('-');
    const vehicleLabel = vehicle.patent ? normalizeUpper(`${vehicle.number || '-'} · ${vehicle.patent} · ${vehicle.brand || vehicle.type || ''}`) : '-';
    const rne = normalizeValue(state.config?.rne?.number) || '21-085083';
    const html = `${DISPATCH_PLANILLA_STYLE}<div class="planilla-card planilla-print-a4 planilla-proto dispatch-rep" id="dispatchPlanillaPrintable">
      <table class="planilla-proto-head-table"><tbody>
        <tr><td class="planilla-proto-brand"><div class="planilla-proto-brand-inner"><img class="planilla-proto-logo" src="./IMG/La%20Jamonera%20Cerdito.webp" alt=""><span>Frigorífico<strong>La Jamonera</strong></span></div></td>
          <td class="planilla-proto-doc-title">REGISTRO DE SALIDA DE PRODUCTOS TERMINADOS</td>
          <td class="planilla-proto-version"><span><small>Versión</small><strong>004</strong></span><span><small>F. Reparto</small><strong>${escapeHtml(month ? `${DISPATCH_MESES[Number(month) - 1]} ${year}` : '-')}</strong></span></td></tr>
        <tr><td class="planilla-proto-format-label">FORMATO</td><td colspan="2" class="planilla-proto-format-value"><span class="planilla-proto-code">${escapeHtml(dispatchRow.code || dispatchRow.id)}</span><span class="planilla-proto-dot">&bull;</span>REPARTO A DOMICILIO<span class="planilla-proto-dot">&bull;</span>RNE EMPRESA ${escapeHtml(rne)}</td></tr>
      </tbody></table>
      <table class="planilla-proto-fields-table"><tbody>
        <tr><th>FECHA DE REPARTO</th><td>${escapeHtml(formatIsoEs(dispatchIso))} · 09:00</td></tr>
        <tr><th>CLIENTE</th><td><strong>${escapeHtml(normalizeUpper(client.name) || '-')}</strong></td></tr>
        <tr><th>DIRECCIÓN</th><td>${escapeHtml(normalizeUpper(location))}</td></tr>
        <tr><th>VEHÍCULO (UTA-URA)</th><td>${escapeHtml(vehicleLabel)}</td></tr>
        <tr><th>TEMPERATURA UNIDAD DE TRANSPORTE</th><td>5 °C · ESTADO A (ACEPTABLE)</td></tr>
      </tbody></table>
      <div class="planilla-table-scroll"><table class="planilla-table planilla-formula-table planilla-proto-formula">
        <colgroup><col style="width:31%"><col style="width:27%"><col style="width:14%"><col style="width:14%"><col style="width:14%"></colgroup>
        <thead><tr><th>PRODUCTO</th><th>N° DE LOTE</th><th>ELABORACIÓN</th><th>VENCE</th><th class="dispatch-rep-num">CANTIDAD</th></tr></thead>
        <tbody>${allRows}<tr class="planilla-proto-total-row"><td colspan="4"><strong>TOTAL ELABORACIÓN PROPIA</strong></td><td class="planilla-qty-cell"><strong>${escapeHtml(formatDispatchKg(total))}</strong></td></tr></tbody>
      </table></div>
      <p class="planilla-proto-aptitud">Elaboración propia: lote del rótulo y N° de producción · el QR abre su trazabilidad. Reventa: lote del proveedor, sin QR.</p>
      <table class="planilla-proto-fields-table"><tbody><tr><th>CONTROLÓ</th><td>${escapeHtml(normalizeUpper(managerLabel))}</td></tr></tbody></table>
      <section class="planilla-proto-bottom">
        <div class="planilla-proto-observations"><p><strong>OBSERVACIONES:</strong> ${escapeHtml(normalizeUpper(comments.join(' · ')) || 'SIN OBSERVACIONES')}</p></div>
        <div data-dispatch-planilla-qr class="dispatch-rep-qrs"></div>
      </section>
    </div>`;
    return { html, totalKg: total, dispatchIso };
  };
  // Carátula de la impresión masiva (estilo de los legajos de auditoría).
  const buildDispatchCoverHtml = (rows = []) => {
    const dates = rows.map((row) => normalizeDispatchDateToken(row.dispatchDate)).filter(Boolean).sort();
    const totalKg = rows.reduce((sum, row) => sum + getDispatchOwnProducts(row).reduce((s, item) => s + Number(item.qtyKg || 0), 0), 0);
    const tile = (label, value) => `<div class="dispatch-cv-tile"><small>${escapeHtml(label)}</small><b>${escapeHtml(value)}</b></div>`;
    return `<section class="dispatch-cv"><img class="dispatch-cv-logo" src="./IMG/ABR%20LOGO.png" alt=""><div class="dispatch-cv-marca">Asesoría Bromatológica · Rosario</div>
      <div class="dispatch-cv-kick">Registro · Salida de productos terminados</div><h1><span>Repartos a</span><span class="dispatch-cv-c">domicilio</span></h1>
      <p class="dispatch-cv-sub">planillas «Registro de salida de productos terminados»</p><div class="dispatch-cv-rule"></div>
      <div class="dispatch-cv-tiles">${tile('Período', dates.length ? `${formatIsoEs(dates[0])} al ${formatIsoEs(dates[dates.length - 1])}` : '-')}${tile('Repartos', `${rows.length} planillas`)}${tile('Kilos repartidos', formatDispatchKg(totalKg))}${tile('Productos', 'Elaboración propia y reventa')}${tile('Lotes', 'Lote del rótulo y N° de producción')}${tile('Trazabilidad', 'QR por producción (también clickeable)')}</div>
      <div class="dispatch-cv-nota"><h3>La Jamonera</h3><small>Generado el ${escapeHtml(formatIsoEs(toIsoDate()))}</small><p>Con vehículo, encargado y temperatura de la unidad de transporte.</p></div></section>`;
  };
  const DISPATCH_COVER_STYLE = '.dispatch-cv{font-family:"Inter","Segoe UI",Arial,sans-serif;color:#0F1B2D;padding:8mm 8mm 0}.dispatch-cv-logo{height:2.05cm;display:block}.dispatch-cv-marca{font-size:7.5pt;font-weight:800;letter-spacing:.22em;color:#00ABD4;text-transform:uppercase;margin-top:5px}.dispatch-cv-kick{margin-top:36px;font-size:7.5pt;font-weight:800;letter-spacing:.22em;color:#5A6573;text-transform:uppercase}.dispatch-cv h1{font-weight:900;font-size:40pt;line-height:.98;margin:10px 0 12px}.dispatch-cv h1 span{display:block}.dispatch-cv-c{color:#00ABD4}.dispatch-cv-sub{font-style:italic;font-size:15pt;color:#5A6573;margin:0 0 22px}.dispatch-cv-rule{height:3px;background:#00ABD4;margin:0 0 16px}.dispatch-cv-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}.dispatch-cv-tile{background:#F1ECE1;border-left:3px solid #00ABD4;padding:10px 11px 12px;min-height:66px}.dispatch-cv-tile small{display:block;font-size:6.6pt;font-weight:800;letter-spacing:.16em;color:#00ABD4;text-transform:uppercase;margin-bottom:5px}.dispatch-cv-tile b{font-size:9pt;font-weight:700;line-height:1.3}.dispatch-cv-nota{margin-top:26px;background:#FBF9F4;border:1px solid #E6E0D3;padding:16px 22px;text-align:center}.dispatch-cv-nota h3{margin:0 0 3px;font-size:10.5pt;font-weight:800}.dispatch-cv-nota small{display:block;font-size:6.8pt;font-weight:800;letter-spacing:.18em;color:#00ABD4;text-transform:uppercase;margin-bottom:8px}.dispatch-cv-nota p{margin:0;font-size:8.6pt;color:#5A6573}';
  // Reglas de planilla que la página ya cargó: se copian embebidas en la ventana de impresión.
  const collectDispatchPlanillaCss = () => [...document.styleSheets].map((sheet) => {
    if (!/CSS\/legacy\/(15-planilla|22-planilla-protocolo)\.css/.test(String(sheet.href || ''))) return '';
    try { return [...sheet.cssRules].map((rule) => rule.cssText).join('\n'); } catch (e) { return ''; }
  }).join('\n').replace(/<\/style/gi, '<\\/style');
  const printDispatchPlanillasBatch = async (rows = [], onProgress) => {
    // Repartos con algún producto, del más nuevo al más viejo.
    const list = (Array.isArray(rows) ? rows : []).filter((row) => getDispatchPrintableProducts(row).length)
      .sort((a, b) => normalizeValue(normalizeDispatchDateToken(b.dispatchDate)).localeCompare(normalizeValue(normalizeDispatchDateToken(a.dispatchDate))) || normalizeValue(b.code).localeCompare(normalizeValue(a.code)));
    if (!list.length) return;
    const win = window.open('', '_blank', 'width=1100,height=900');
    if (!win) return;
    const base = new URL('./', window.location.href).href;
    win.document.write(`<html><head><base href="${escapeHtml(base)}"><title>Repartos</title><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap" rel="stylesheet"><link rel="stylesheet" href="./CSS/legacy/15-planilla.css"><link rel="stylesheet" href="./CSS/legacy/22-planilla-protocolo.css"><style>${collectDispatchPlanillaCss()}</style><style>@page{size:A4 portrait;margin:10mm}body{width:190mm;margin:0 auto;padding:0;font-family:"Inter","Segoe UI",Arial,sans-serif;color:#111827;background:#ffffff}.page-break{page-break-before:always;break-before:page}${DISPATCH_COVER_STYLE}</style></head><body></body></html>`);
    win.document.close();
    if (list.length > 1) win.document.body.insertAdjacentHTML('beforeend', buildDispatchCoverHtml(list));
    for (let index = 0; index < list.length; index += 1) {
      const row = list[index];
      const section = win.document.createElement('section');
      section.className = index > 0 || list.length > 1 ? 'page-break' : '';
      section.innerHTML = buildDispatchPlanillaHtml(row).html;
      win.document.body.appendChild(section);
      const printable = section.querySelector('#dispatchPlanillaPrintable');
      if (printable) {
        await renderDispatchPlanillaQr(printable.querySelector('[data-dispatch-planilla-qr]'), row);
        await waitNodeImages(printable);
      }
      if (typeof onProgress === 'function') {
        onProgress(Math.min(95, Math.round(((index + 1) / list.length) * 95)));
      }
    }
    await waitPrintAssets(win);
    await new Promise((resolve) => setTimeout(resolve, 220));
    win.focus();
    win.print();
  };
  const openDispatchPlanilla = async (dispatchRow) => {
    if (!dispatchRow?.id) return;
    const html = buildDispatchPlanillaHtml(dispatchRow).html.replace(/Fecha y hora de carga en BackOffice:[^<]*/gi, '');
    Swal.fire({
      title: 'Generando planilla...',
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Cargando planilla"></sl-spinner></div>',
      allowOutsideClick: false,
      showConfirmButton: false,
      customClass: { popup: 'ios-alert produccion-loading-alert', title: 'ios-alert-title', htmlContainer: 'ios-alert-text' }
    });
    await new Promise((resolve) => setTimeout(resolve, 140));
    Swal.close();
    await openIosSwal({
      ljModal: true,
      title: `Planilla ${escapeHtml(dispatchRow.code || dispatchRow.id)}`,
      html: `<div class="planilla-toolbar"><sl-button variant="default" type="button" id="dispatchPlanillaPrintBtn"><i slot="prefix" class="fa-solid fa-print"></i><span>Imprimir</span></sl-button></div><div class="planilla-card">${html}</div>`,
      width: '98vw',
      confirmButtonText: 'Cerrar',
      customClass: { popup: 'produccion-trace-alert planilla-modal', confirmButton: 'secondary' },
      didOpen: async (popup) => {
        const printable = popup.querySelector('#dispatchPlanillaPrintable');
        if (!printable) return;
        await renderDispatchPlanillaQr(printable.querySelector('[data-dispatch-planilla-qr]'), dispatchRow);
        await waitNodeImages(printable);
        popup.querySelector('#dispatchPlanillaPrintBtn')?.addEventListener('click', async () => printDispatchPlanilla(printable, dispatchRow));
      }
    });
  };
  const getDispatchVehicleExpiryMeta = (vehicle = {}) => {
    const expiry = normalizeValue(vehicle.expiryDate);
    if (!expiry) return { tone: 'neutral', text: 'Sin vencimiento', days: null };
    const days = diffDays(expiry, toIsoDate());
    if (days < 0) return { tone: 'danger', text: 'Vencido', days };
    if (days <= 30) return { tone: 'danger', text: `Vence en ${days} día${days === 1 ? '' : 's'}`, days };
    if (days <= 90) return { tone: 'warning', text: `Vence en ${days} días`, days };
    return { tone: 'success', text: `Vigente (${days} días)`, days };
  };
  const formatDispatchVehicleLabel = (vehicle = {}) => {
    const meta = getDispatchVehicleExpiryMeta(vehicle);
    const brand = normalizeValue(vehicle.brand || vehicle.type || 'Vehículo');
    return `${vehicle.number || '-'} - ${vehicle.patent || '-'} - ${brand} (${meta.text})`;
  };
  // Salidas de cada producción fuera de Producción: ventas en el mostrador que bajó el POS (Ventas del local) y
  // repartos (incluye los REP-POS creados desde el POS). Las ventas restan del disponible; los repartos ya restan
  // por sus asignaciones. Sin la tabla o sin red: queda vacío y todo sigue como antes.
  const cargarSalidasPos = async () => {
    try {
      const client = window.supabaseLaJamonera;
      const ids = Object.keys(safeObject(state.registros));
      if (!client?.rpc || !ids.length) { state.salidasPos = {}; return; }
      const { data, error } = await client.rpc('produccion_salidas', { p_ids: ids });
      if (error) throw error;
      state.salidasPos = Object.fromEntries((data || []).map((r) => [r.produccion_id, r]));
    } catch (error) {
      state.salidasPos = state.salidasPos || {};
      console.warn('[Producción] No se pudieron leer las ventas del POS.', error?.message || error);
    }
  };
  const getPosSoldKg = (productionId) => Number(state.salidasPos?.[normalizeValue(productionId)]?.vendido_kg || 0);
  const getDispatchAvailableByProductionId = (productionId) => {
    const prod = safeObject(state.registros?.[productionId]);
    if (!prod.id || normalizeValue(prod.status) === 'anulada') return 0;
    const producedKg = Number(prod.quantityKg || 0);
    const dispatchedKg = getDispatchRecordsList().reduce((acc, rep) => {
      const products = Array.isArray(rep.products) ? rep.products : [];
      return acc + products.reduce((sum, row) => sum + (Array.isArray(row.allocations) ? row.allocations : []).reduce((inner, lot) => inner + (normalizeValue(lot.productionId) === normalizeValue(productionId) ? Number(lot.qtyKg || 0) : 0), 0), 0);
    }, 0);
    const directEgressKg = Object.values(safeObject(state.reparto?.productIndex?.[prod.recipeId]?.movements))
      .filter((movement) => normalizeValue(movement?.type) === 'egreso')
      .filter((movement) => [movement?.sourceId, movement?.sourceCode, movement?.lotNumber].some((value) => normalizeValue(value) === normalizeValue(productionId)))
      .reduce((acc, movement) => acc + Math.abs(Number(movement?.qtyKg || 0)), 0);
    return Number(Math.max(0, producedKg - dispatchedKg - directEgressKg - getPosSoldKg(productionId)).toFixed(3));
  };
  const getDispatchLotProductionDate = (reg = {}) => {
    const direct = normalizeDispatchDateToken(reg.productionDate || reg.elaborationDate || reg.fechaElaboracion);
    if (direct) return direct;
    const created = Number(reg.createdAt || 0);
    return created > 0 ? toIsoDate(created) : '';
  };
  const buildRecipeLotsForDispatch = (recipeId) => getRegistrosList()
    .filter((reg) => normalizeValue(reg.recipeId) === normalizeValue(recipeId) && normalizeValue(reg.status) !== 'anulada')
    .sort((a, b) => {
      const expiryA = normalizeValue(a.productExpiryDate) || '9999-12-31';
      const expiryB = normalizeValue(b.productExpiryDate) || '9999-12-31';
      if (expiryA !== expiryB) return expiryA.localeCompare(expiryB);
      return Number(a.createdAt || 0) - Number(b.createdAt || 0);
    })
    .map((reg) => ({
      productionId: reg.id,
      lotNumber: reg.id,
      productionDate: getDispatchLotProductionDate(reg),
      expiryDate: normalizeValue(reg.productExpiryDate),
      availableKg: getDispatchAvailableByProductionId(reg.id)
    }))
    .filter((row) => row.availableKg > 0.0001);
  const getProductionStockLotsForRecipe = (recipeId) => getRegistrosList()
    .filter((reg) => normalizeValue(reg.recipeId) === normalizeValue(recipeId) && normalizeValue(reg.status) !== 'anulada')
    .map((reg) => {
      const availableKg = getDispatchAvailableByProductionId(reg.id);
      const producedKg = Number(reg.quantityKg || 0);
      const expiryIso = resolveProductExpiryIso(reg);
      const diff = expiryIso ? getIsoDiffDays(expiryIso, toIsoDate()) : Number.NaN;
      // Tone "is-info" para "vence en N días"; warning sólo si está cerca; danger si vencido.
      let status;
      if (!expiryIso) {
        status = { label: 'Sin VTO', tone: 'is-warning', days: null };
      } else if (Number.isFinite(diff) && diff < 0) {
        status = { label: `Vencido hace ${Math.abs(diff)} día${Math.abs(diff) === 1 ? '' : 's'}`, tone: 'is-danger', days: diff };
      } else if (diff === 0) {
        status = { label: 'Vence hoy', tone: 'is-warning', days: 0 };
      } else if (Number.isFinite(diff) && diff <= 7) {
        status = { label: `Vence en ${diff} día${diff === 1 ? '' : 's'}`, tone: 'is-warning', days: diff };
      } else {
        status = { label: `Vence en ${diff} día${diff === 1 ? '' : 's'}`, tone: 'is-info', days: diff };
      }
      return {
        id: normalizeValue(reg.id),
        productionDate: normalizeValue(reg.productionDate) || toIsoDate(reg.createdAt || nowTs()),
        expiryIso,
        availableKg,
        producedKg,
        status
      };
    })
    .filter((row) => row.availableKg > 0.0001)
    .sort((a, b) => {
      const expiryA = normalizeValue(a.expiryIso) || '9999-12-31';
      const expiryB = normalizeValue(b.expiryIso) || '9999-12-31';
      if (expiryA !== expiryB) return expiryA.localeCompare(expiryB);
      return normalizeValue(a.productionDate).localeCompare(normalizeValue(b.productionDate));
    });
  const openProductionStockLotsAlert = async (recipeId) => {
    const recipe = safeObject(state.recetas?.[recipeId]);
    const lots = getProductionStockLotsForRecipe(recipeId);
    const totalKg = lots.reduce((sum, lot) => sum + Number(lot.availableKg || 0), 0);
    const totalProducedKg = lots.reduce((sum, lot) => sum + Number(lot.producedKg || 0), 0);
    const rowsHtml = lots.length
      ? lots.map((lot) => `<tr>
          <td><button type="button" class="lj-tile produccion-stock-id-link" data-history-shortcut-code="${escapeHtml(lot.id || '')}" title="Buscar en historial de movimientos"><strong>${escapeHtml(lot.id || '-')}</strong><small>${escapeHtml(formatIsoEs(lot.productionDate || '') || '-')}</small></button></td>
          <td class="produccion-stock-qty-cell"><strong>${escapeHtml(formatKgBadgeValue(lot.producedKg))} kg</strong></td>
          <td class="produccion-stock-qty-cell is-available"><strong>${escapeHtml(formatKgBadgeValue(lot.availableKg))} kg</strong></td>
          <td>${escapeHtml(formatIsoEs(lot.expiryIso || '') || 'Sin VTO')}</td>
          <td><span class="produccion-stock-lot-status ${lot.status.tone}">${escapeHtml(lot.status.label)}</span></td>
        </tr>`).join('')
      : '<tr><td colspan="5" class="text-center">Sin producciones con stock disponible.</td></tr>';
    await openIosSwal({
      ljModal: true,
      title: `Stock de ${escapeHtml(capitalize(recipe.title || 'producto'))}`,
      html: `<div class="produccion-stock-alert">
        <div class="produccion-stock-alert-summary">
          <span class="produccion-stock-alert-pill is-produced"><small>Total producido</small><strong>${escapeHtml(formatKgBadgeValue(totalProducedKg))} kg</strong></span>
          <span class="produccion-stock-alert-pill is-available"><small>Total disponible</small><strong>${escapeHtml(formatKgBadgeValue(totalKg))} kg</strong></span>
        </div>
        <div class="table-responsive inventario-global-table inventario-table-compact-wrap">
          <table class="table recipe-table inventario-table-compact mb-0">
            <thead><tr><th>Producción</th><th>Producido</th><th>Disponible</th><th>VTO</th><th>Estado</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>`,
      width: 820,
      confirmButtonText: 'Cerrar',
      customClass: { confirmButton: 'secondary' },
      didOpen: (popup) => {
        // Hace clickeable cada código de producción y lo abre en el buscador
        // del historial de movimientos (mismo flujo que usa el link de código
        // en historial de movimientos). NO abre trazabilidad.
        popup.querySelectorAll('[data-history-shortcut-code]').forEach((btn) => {
          btn.addEventListener('click', async (event) => {
            event.preventDefault();
            const code = normalizeValue(btn.dataset.historyShortcutCode);
            if (!code) return;
            Swal.close();
            await openMovementShortcut(code);
          });
        });
      }
    });
  };
  const isDispatchLotFutureForDate = (lot = {}, dispatchDateIso = toIsoDate()) => {
    const productionIso = normalizeValue(lot.productionDate);
    return Boolean(productionIso && dispatchDateIso && productionIso > dispatchDateIso);
  };
  const isDispatchLotExpiredForDate = (lot = {}, dispatchDateIso = toIsoDate()) => {
    const expiryIso = normalizeValue(lot.expiryDate);
    return Boolean(expiryIso && dispatchDateIso && expiryIso < dispatchDateIso);
  };
  const isDispatchLotUsableForDate = (lot = {}, dispatchDateIso = toIsoDate()) =>
    !isDispatchLotFutureForDate(lot, dispatchDateIso) && !isDispatchLotExpiredForDate(lot, dispatchDateIso);
  const getDispatchLotWindowLabel = (lot = {}) => {
    const from = normalizeValue(lot.productionDate);
    const to = normalizeValue(lot.expiryDate);
    if (from && to) return `del ${formatIsoEs(from)} al ${formatIsoEs(to)}`;
    if (from) return `desde ${formatIsoEs(from)}`;
    if (to) return `hasta ${formatIsoEs(to)}`;
    return 'sin rango cargado';
  };
  const getDispatchExpiredLots = (allocations = [], dispatchDateIso = toIsoDate()) =>
    (Array.isArray(allocations) ? allocations : []).filter((lot) => isDispatchLotExpiredForDate(lot, dispatchDateIso));
  const allocateDispatchLots = (recipeId, qtyKg, dispatchDateIso = toIsoDate()) => {
    const needed = Number(qtyKg || 0);
    const allLots = buildRecipeLotsForDispatch(recipeId);
    const futureLots = allLots.filter((lot) => isDispatchLotFutureForDate(lot, dispatchDateIso));
    const expiredLots = allLots.filter((lot) => isDispatchLotExpiredForDate(lot, dispatchDateIso));
    const usableLots = allLots.filter((lot) => isDispatchLotUsableForDate(lot, dispatchDateIso));
    const totalStockKg = allLots.reduce((acc, lot) => acc + Number(lot.availableKg || 0), 0);
    const availableKg = usableLots.reduce((acc, lot) => acc + Number(lot.availableKg || 0), 0);
    const futureKg = futureLots.reduce((acc, lot) => acc + Number(lot.availableKg || 0), 0);
    const expiredKg = expiredLots.reduce((acc, lot) => acc + Number(lot.availableKg || 0), 0);
    const nextAvailableDate = futureLots
      .map((lot) => normalizeValue(lot.productionDate))
      .filter(Boolean)
      .sort()[0] || '';
    if (!Number.isFinite(needed) || needed <= 0) {
      return {
        allocations: [],
        allLots,
        usableLots,
        futureLots,
        expiredLots,
        fulfilledKg: 0,
        missingKg: Math.max(0, Number(needed || 0)),
        hasStock: false,
        availableKg: Number(availableKg.toFixed(3)),
        totalStockKg: Number(totalStockKg.toFixed(3)),
        futureKg: Number(futureKg.toFixed(3)),
        expiredKg: Number(expiredKg.toFixed(3)),
        nextAvailableDate
      };
    }
    let remaining = needed;
    const allocations = [];
    usableLots.forEach((lot) => {
      if (remaining <= 0.0001) return;
      const takeKg = Math.min(remaining, Number(lot.availableKg || 0));
      if (takeKg <= 0.0001) return;
      allocations.push({ ...lot, qtyKg: Number(takeKg.toFixed(3)) });
      remaining = Number(Math.max(0, remaining - takeKg).toFixed(3));
    });
    return {
      allocations,
      allLots,
      usableLots,
      futureLots,
      expiredLots,
      fulfilledKg: Number((needed - remaining).toFixed(3)),
      missingKg: Number(remaining.toFixed(3)),
      hasStock: remaining <= 0.0001,
      availableKg: Number(availableKg.toFixed(3)),
      totalStockKg: Number(totalStockKg.toFixed(3)),
      futureKg: Number(futureKg.toFixed(3)),
      expiredKg: Number(expiredKg.toFixed(3)),
      nextAvailableDate
    };
  };
  const registerDispatchExpiredResolution = async ({ recipeId = '', lotNumber = '', productionId = '', qtyKg = 0, expiryDate = '', resolutionType = 'retail_sale', dispatchDate = toIsoDate() } = {}) => {
    const safeRecipeId = normalizeValue(recipeId);
    const safeLot = normalizeValue(lotNumber) || '-';
    const safeExpiry = normalizeValue(expiryDate);
    const safeQty = Number(qtyKg || 0);
    if (!safeRecipeId || safeQty <= 0) return false;
    const movementLabel = resolutionType === 'decommissioned'
      ? 'Decomisado'
      : (['sold_counter', 'counter_sale'].includes(normalizeValue(resolutionType)) ? 'Venta en mostrador' : 'Venta en Sucursal');
    const safeProductionId = normalizeValue(productionId) || safeLot;
    appendRecipeMovement(safeRecipeId, {
      id: makeId('egr_sin_trazabilidad'),
      type: 'egreso',
      qtyKg: Number(safeQty.toFixed(3)),
      at: nowTs(),
      sourceId: safeProductionId,
      sourceCode: safeProductionId,
      label: movementLabel,
      date: dispatchDate,
      reason: resolutionType,
      nonTraceable: false,
      lotNumber: safeLot,
      expiryDate: safeExpiry
    });
    return true;
  };
  const getProductExpiryAlertDays = () => {
    const days = Number(state.config?.productExpiryAlertDays);
    return Number.isFinite(days) && days >= 0 ? Math.round(days) : DEFAULT_PRODUCT_EXPIRY_ALERT_DAYS;
  };
  const getIsoDiffDays = (isoDate, baseIso = toIsoDate()) => {
    const expiry = normalizeValue(isoDate);
    const base = normalizeValue(baseIso);
    if (!expiry || !base) return null;
    const expiryTs = new Date(`${expiry}T00:00:00Z`).getTime();
    const baseTs = new Date(`${base}T00:00:00Z`).getTime();
    if (!Number.isFinite(expiryTs) || !Number.isFinite(baseTs)) return null;
    return Math.round((expiryTs - baseTs) / 86400000);
  };
  const getProductExpiryAlertRows = () => {
    const todayIso = toIsoDate();
    const daysWindow = getProductExpiryAlertDays();
    return getRegistrosList()
      .filter((registro) => normalizeValue(registro?.status) !== 'anulada')
      .map((registro) => {
        const expiryDate = normalizeValue(registro?.productExpiryDate);
        const availableKg = getDispatchAvailableByProductionId(registro.id);
        const diffDays = getIsoDiffDays(expiryDate, todayIso);
        if (!expiryDate || !Number.isFinite(diffDays) || availableKg <= 0.0001) return null;
        if (diffDays > daysWindow) return null;
        const recipe = safeObject(state.recetas?.[registro.recipeId]);
        return {
          id: registro.id,
          productionId: registro.id,
          recipeId: normalizeValue(registro.recipeId),
          productName: normalizeValue(registro.recipeTitle || recipe.title || 'Producto'),
          imageUrl: normalizeValue(recipe.imageUrl || registro?.traceability?.product?.imageUrl),
          lotNumber: normalizeValue(registro.id),
          expiryDate,
          diffDays,
          availableKg: Number(availableKg.toFixed(3)),
          expired: diffDays < 0
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.diffDays - b.diffDays || a.productName.localeCompare(b.productName, 'es'));
  };
  const productExpiryWhenLabel = (row) => row.diffDays < 0
    ? `Vencido hace ${Math.abs(row.diffDays)} dia(s)`
    : (row.diffDays === 0 ? 'Vence hoy' : `Vence en ${row.diffDays} dia(s)`);
  const askProductExpiryResolutionType = async (count = 1) => {
    const result = await openIosSwal({
      title: count > 1 ? 'Resolver vencidos seleccionados' : 'Resolver lote vencido',
      html: '<p>Elegi como queres resolver el stock vencido.</p><small>Se creara un movimiento negativo en el historial de produccion y se reducira el stock disponible.</small>',
      icon: 'warning',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'Venta en mostrador',
      denyButtonText: 'Decomisado',
      cancelButtonText: 'Cancelar',
      customClass: {
        popup: 'expiry-resolution-alert',
        confirmButton: 'success',
        denyButton: 'danger',
        cancelButton: 'secondary'
      }
    });
    if (result.isConfirmed) return 'sold_counter';
    if (result.isDenied) return 'decommissioned';
    return '';
  };
  const resolveProductExpiryRows = async (rows = [], resolutionType = '') => {
    const targets = (Array.isArray(rows) ? rows : []).filter((row) => row?.expired && Number(row.availableKg || 0) > 0.0001);
    if (!targets.length || !normalizeValue(resolutionType)) return 0;
    Swal.fire({
      title: 'Resolviendo vencidos...',
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Resolviendo"></sl-spinner></div>',
      allowOutsideClick: false,
      showConfirmButton: false,
      customClass: { popup: 'ios-alert produccion-loading-alert' }
    });
    let resolved = 0;
    try {
      for (const row of targets) {
        const freshAvailable = getDispatchAvailableByProductionId(row.productionId);
        const qtyKg = Math.min(Number(row.availableKg || 0), Number(freshAvailable || 0));
        if (qtyKg <= 0.0001) continue;
        const ok = await registerDispatchExpiredResolution({
          recipeId: row.recipeId,
          lotNumber: row.lotNumber,
          productionId: row.productionId,
          qtyKg,
          expiryDate: row.expiryDate,
          resolutionType,
          dispatchDate: toIsoDate()
        });
        if (ok) resolved += 1;
      }
      await persistRepartoStore();
      await refreshData({ silent: true });
      renderList();
      return resolved;
    } finally {
      if (Swal.isVisible()) Swal.close();
    }
  };
  const openProductExpiryDaysConfig = async () => {
    const result = await openIosSwal({
      title: 'Alerta de vencimiento',
      html: `<div class="text-start"><label class="lj-label" for="productionExpiryAlertDaysInput">Dias antes de alertar</label><sl-input id="productionExpiryAlertDaysInput" class="swal2-input" type="number" min="0" step="1" value="${getProductExpiryAlertDays()}"></sl-input></div>`,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      preConfirm: () => {
        const days = Number(document.getElementById('productionExpiryAlertDaysInput')?.value);
        if (!Number.isFinite(days) || days < 0) {
          Swal.showValidationMessage('Ingresa una cantidad de dias valida.');
          return false;
        }
        return Math.round(days);
      }
    });
    if (!result.isConfirmed) return;
    state.config.productExpiryAlertDays = result.value;
    await persistConfig();
    renderList();
  };
  const buildProductExpiryAlertHtml = () => {
    const rows = getProductExpiryAlertRows();
    if (!rows.length) return '';
    const expiredRows = rows.filter((row) => row.expired);
    const soonRows = rows.filter((row) => !row.expired);
    const tone = expiredRows.length ? 'is-danger' : 'is-warning';
    const title = expiredRows.length
      ? `${expiredRows.length} lote(s) de producto vencido(s) con stock`
      : `${soonRows.length} lote(s) de producto proximo(s) a vencer`;
    const rowHtml = rows.map((row) => `<div class="produccion-expiry-row ${row.expired ? 'is-expired' : 'is-soon'}">
        <span class="produccion-expiry-select"><sl-checkbox data-product-expiry-select="${escapeHtml(row.productionId)}" ${row.expired ? '' : 'disabled'} aria-label="Seleccionar lote"></sl-checkbox></span>
        <span class="produccion-expiry-thumb">${row.imageUrl ? `<img src="${(window.ljThumb || String)(escapeHtml(row.imageUrl))}" alt="${escapeHtml(row.productName)}">` : '<i class="fa-solid fa-drumstick-bite"></i>'}</span>
        <span class="produccion-expiry-info"><strong>${escapeHtml(row.productName)}</strong><small>Lote ${escapeHtml(row.lotNumber)} · ${escapeHtml(productExpiryWhenLabel(row))} · ${escapeHtml(formatIsoEs(row.expiryDate))}</small></span>
        <span class="produccion-expiry-qty">${row.availableKg.toFixed(2)} kg</span>
        ${row.expired ? `<sl-button size="small" variant="danger" type="button" class="inventario-threshold-btn" data-product-expiry-resolve-one="${escapeHtml(row.productionId)}"><i slot="prefix" class="fa-solid fa-check"></i><span>Resolver</span></sl-button>` : ''}
      </div>`).join('');
    return `<section class="produccion-expiry-alert-card ${tone}" data-production-expiry-alert>
      <button type="button" class="lj-tile produccion-rne-expiry-alert ${tone} is-collapsible" data-product-expiry-toggle aria-expanded="false">
        <span class="produccion-rne-expiry-text"><sl-icon name="${expiredRows.length ? 'exclamation-octagon-fill' : 'exclamation-triangle-fill'}"></sl-icon><span>${escapeHtml(title)}</span></span>
        <span class="produccion-rne-expiry-collapse-meta"><strong>${rows.length}</strong><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></span>
      </button>
      <div class="produccion-expiry-alert-details" data-product-expiry-details hidden>
        <div class="produccion-expiry-toolbar">
          <sl-button variant="default" type="button" class="inventario-threshold-btn" data-product-expiry-config><i slot="prefix" class="fa-solid fa-sliders"></i><span>${getProductExpiryAlertDays()} dias</span></sl-button>
          <sl-button variant="default" type="button" class="inventario-threshold-btn" data-product-expiry-select-all ${expiredRows.length ? '' : 'disabled'}><i slot="prefix" class="fa-regular fa-square-check"></i><span>Seleccionar vencidos</span></sl-button>
          <sl-button variant="danger" type="button" class="inventario-threshold-btn" data-product-expiry-resolve-selected ${expiredRows.length ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-list-check"></i><span>Resolver seleccionados</span></sl-button>
          <sl-button variant="danger" type="button" class="inventario-threshold-btn" data-product-expiry-resolve-all ${expiredRows.length ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-check-double"></i><span>Resolver todos</span></sl-button>
        </div>
        <div class="produccion-expiry-list">${rowHtml}</div>
      </div>
    </section>`;
  };
  const setDispatchMode = (enabled) => {
    state.dispatchMode = enabled;
    if (enabled) state.historyMode = false;
    nodes.search?.closest('.produccion-toolbar')?.classList.toggle('d-none', enabled);
    nodes.rneAlert?.classList.toggle('d-none', enabled || !getRneExpiryMeta().visible);
    syncRecipeGroupsVisibility();
    nodes.list?.classList.toggle('d-none', enabled);
    nodes.historyView?.classList.toggle('d-none', true);
    nodes.dispatchView?.classList.toggle('d-none', !enabled);
  };
  const normalizeDispatchDateToken = (value) => {
    const raw = normalizeValue(value);
    if (!raw) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const slash = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (slash) return `${slash[3]}-${slash[2]}-${slash[1]}`;
    const compact = raw.match(/^(\d{4})-(\d{2})-(\d{2}).*$/);
    return compact ? `${compact[1]}-${compact[2]}-${compact[3]}` : '';
  };
  const parseDispatchRange = (value) => {
    const raw = normalizeValue(value);
    if (!raw) return { from: '', to: '' };
    const chunks = raw.split(/\s+a\s+|\s+to\s+/i).map((item) => normalizeDispatchDateToken(item)).filter(Boolean);
    if (!chunks.length) {
      const single = normalizeDispatchDateToken(raw);
      return { from: single, to: single };
    }
    const from = chunks[0];
    const to = chunks[1] || from;
    return { from, to };
  };
  const getDispatchRowDateMeta = (row = {}) => {
    const dispatchIso = normalizeDispatchDateToken(row.dispatchDate);
    if (dispatchIso) {
      const createdAt = Number(row.createdAt || 0);
      const timeLabel = Number.isFinite(createdAt) && createdAt > 0
        ? new Date(createdAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
        : '';
      return {
        token: dispatchIso,
        label: `${formatIsoEs(dispatchIso)}${timeLabel ? `, ${timeLabel}` : ''}`
      };
    }
    const createdAt = Number(row.createdAt || 0);
    if (Number.isFinite(createdAt) && createdAt > 0) {
      return {
        token: toIsoDate(createdAt),
        label: formatDateTime(createdAt)
      };
    }
    return { token: '', label: '-' };
  };
  const getDispatchRows = () => {
    const all = getDispatchRecordsList().sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
    const query = normalizeLower(state.dispatchSearch);
    const { from, to } = parseDispatchRange(state.dispatchRange);
    return all.filter((row) => {
      const client = getDispatchClient(row.clientId);
      const text = `${row.code || ''} ${client.name || ''} ${(Array.isArray(row.products) ? row.products.map((p) => p.recipeTitle).join(' ') : '')}`.toLowerCase();
      if (query && !text.includes(query)) return false;
      const day = getDispatchRowDateMeta(row).token;
      if (from && day < from) return false;
      if (to && day > to) return false;
      return true;
    });
  };
  const rebuildProductIndexEntryMetrics = (entry) => {
    const target = safeObject(entry);
    const movements = Object.values(safeObject(target.movements));
    const weekly = {};
    let totalIn = 0;
    let totalOut = 0;
    movements.forEach((move) => {
      const type = normalizeValue(move.type) === 'egreso' ? 'egreso' : 'ingreso';
      const qtyKg = type === 'egreso' ? Math.abs(toFiniteKg(move.qtyKg)) : toFiniteKg(move.qtyKg);
      if (type === 'egreso') {
        totalOut += qtyKg;
        const week = getWeekStartIso(move.at || nowTs());
        weekly[week] = toFiniteKg(Number(weekly[week] || 0) + qtyKg);
        return;
      }
      totalIn += qtyKg;
    });
    target.availableKg = toFiniteKg(Math.max(0, totalIn - totalOut));
    target.weeklyOutByWeek = weekly;
    target.updatedAt = nowTs();
    return target;
  };

  const removeRecipeMovementsBySource = ({ recipeId, sourceId = '', sourceCode = '' }) => {
    const entry = getRecipeProductIndex(recipeId);
    if (!entry) return;
    const safeSourceId = normalizeValue(sourceId);
    const safeSourceCode = normalizeValue(sourceCode);
    const nextMovements = Object.values(safeObject(entry.movements)).filter((movement) => {
      const moveSourceId = normalizeValue(movement?.sourceId);
      const moveSourceCode = normalizeValue(movement?.sourceCode);
      if (safeSourceId && moveSourceId === safeSourceId) return false;
      if (safeSourceCode && moveSourceCode === safeSourceCode) return false;
      return true;
    }).reduce((acc, movement) => {
      const key = normalizeValue(movement?.id) || makeId('prod_move');
      acc[key] = movement;
      return acc;
    }, {});
    entry.movements = nextMovements;
    rebuildProductIndexEntryMetrics(entry);
    compactRecipeMovements(entry);
  };


  const renderDispatchHistoryTable = () => {
    if (!nodes.dispatchView || state.dispatchCreateMode) return;
    const rows = getDispatchRows();
    const PAGE = 8;
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    state.dispatchPage = Math.min(Math.max(1, state.dispatchPage), pages);
    const start = (state.dispatchPage - 1) * PAGE;
    const slice = rows.slice(start, start + PAGE);
    const canCollapse = slice.some((row) => state.dispatchCollapse[row.id] === false);
    const canExpand = slice.some((row) => state.dispatchCollapse[row.id] !== false);
    const htmlRows = slice.length ? slice.map((row, index) => {
      const products = Array.isArray(row.products) ? row.products : [];
      const kgTotal = products.reduce((acc, item) => acc + Number(item.qtyKg || 0), 0);
      const expiries = [...new Set(products.flatMap((item) => (Array.isArray(item.allocations) ? item.allocations : []).map((l) => normalizeValue(l.expiryDate)).filter(Boolean)))];
      const expiryLabel = expiries.length === 1 ? formatIsoEs(expiries[0]) : (expiries.length ? 'Ver detalle' : '-');
      const client = { ...getDispatchClient(row.clientId), ...safeObject(row.clientSnapshot) };
      const collapsed = state.dispatchCollapse[row.id] !== false;
      const productLabel = `${products.length} ${products.length === 1 ? 'producto' : 'productos'}`;
      const dispatchDateMeta = getDispatchRowDateMeta(row);
      const { groups, standalone } = getDispatchGroupedProducts(row);
      const detailRows = !collapsed ? [
        ...groups.flatMap((group) => {
          const parentRow = `<tr class="inventario-dispatch-group-row"><td colspan="8">${escapeHtml(group.label || 'Producto relacionado')}</td></tr>`;
          const childRows = group.items.flatMap((item) => {
            const allocations = Array.isArray(item.allocations) && item.allocations.length
              ? item.allocations
              : [{ lotNumber: '-', qtyKg: item.qtyKg, expiryDate: '', productionId: '' }];
            return allocations.map((allocation) => {
              const imageUrl = sanitizeImageUrl(item.recipeImageUrl || state.recetas?.[item.recipeId]?.imageUrl);
              const traceBtn = normalizeValue(allocation.productionId)
                ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-trace="${escapeHtml(allocation.productionId)}"><img slot="prefix" src="./IMG/family-tree-icon-no-bg.svg" alt="" style="width:14px;height:14px"><span>Trazabilidad</span></sl-button>`
                : '<span class="inventario-internal-no-trace">Sin trazabilidad</span>';
              const allocationDisplay = getDispatchAllocationDisplay(item, allocation);
              return `<tr class="inventario-trace-row"><td><div class="inventario-trace-main"><img src="./IMG/Octicons-git-merge.svg" alt="merge" class="inventario-trace-icon"><span class="inventario-trace-avatar">${imageUrl ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-produccion-thumb" src="${(window.ljThumb || String)(escapeHtml(imageUrl))}" alt="${escapeHtml(item.recipeTitle)}">` : '<i class="fa-solid fa-drumstick-bite"></i>'}</span><span class="inventario-trace-label">${escapeHtml(item.recipeTitle || '-')} ${escapeHtml(allocationDisplay.label)}</span></div></td><td>${escapeHtml(allocationDisplay.label)}</td><td>${escapeHtml(allocation.lotNumber || '-')} · ${escapeHtml(allocationDisplay.label)}</td><td>${escapeHtml(formatIsoEs(allocation.expiryDate || '')) || '-'}</td><td>${traceBtn}</td><td>${escapeHtml(client.name || '-')}</td><td>-</td><td>-</td></tr>`;
            });
          });
          return [parentRow, ...childRows];
        }),
        ...standalone.flatMap((item) => {
          const allocations = Array.isArray(item.allocations) && item.allocations.length
            ? item.allocations
            : [{ lotNumber: '-', qtyKg: item.qtyKg, expiryDate: '', productionId: '' }];
          return allocations.map((allocation) => {
            const imageUrl = sanitizeImageUrl(item.recipeImageUrl || state.recetas?.[item.recipeId]?.imageUrl);
            const traceBtn = normalizeValue(allocation.productionId)
              ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-trace="${escapeHtml(allocation.productionId)}"><img slot="prefix" src="./IMG/family-tree-icon-no-bg.svg" alt="" style="width:14px;height:14px"><span>Trazabilidad</span></sl-button>`
              : '<span class="inventario-internal-no-trace">Sin trazabilidad</span>';
            const allocationDisplay = getDispatchAllocationDisplay(item, allocation);
            return `<tr class="inventario-trace-row"><td><div class="inventario-trace-main"><img src="./IMG/Octicons-git-merge.svg" alt="merge" class="inventario-trace-icon"><span class="inventario-trace-avatar">${imageUrl ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-produccion-thumb" src="${(window.ljThumb || String)(escapeHtml(imageUrl))}" alt="${escapeHtml(item.recipeTitle)}">` : '<i class="fa-solid fa-drumstick-bite"></i>'}</span><span class="inventario-trace-label">${escapeHtml(item.recipeTitle || '-')} ${escapeHtml(allocationDisplay.label)}</span></div></td><td>${escapeHtml(allocationDisplay.label)}</td><td>${escapeHtml(allocation.lotNumber || '-')} · ${escapeHtml(allocationDisplay.label)}</td><td>${escapeHtml(formatIsoEs(allocation.expiryDate || '')) || '-'}</td><td>${traceBtn}</td><td>${escapeHtml(client.name || '-')}</td><td>-</td><td>-</td></tr>`;
          });
        })
      ].join('') : '';
      const locationLabel = getDispatchLocationLabel(row, client);
      const locationRow = !collapsed && locationLabel
        ? `<tr class="inventario-internal-use-row"><td colspan="8"><i class="fa-solid fa-house"></i> ${escapeHtml(locationLabel)}</td></tr>`
        : '';
      return `<tr class="inventario-row-tone ${index % 2 === 0 ? 'is-even-row' : 'is-odd-row'}"><td><div class="d-flex align-items-center gap-2">${products.length ? `<sl-button size="small" variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-dispatch-collapse="${escapeHtml(row.id)}" title="${collapsed ? 'Descolapsar' : 'Colapsar'}" aria-label="${collapsed ? 'Descolapsar' : 'Colapsar'}"><i class="fa-solid ${collapsed ? 'fa-expand' : 'fa-compress'}"></i></sl-button>` : ''}<span>${escapeHtml(dispatchDateMeta.label)}</span></div></td><td>${productLabel}</td><td>${products.map((item) => escapeHtml(getDispatchProductSummaryLabel(item))).join('<br>')}</td><td>${escapeHtml(expiryLabel)}</td><td>${escapeHtml(row.code || row.id || '-')}</td><td>${escapeHtml(client.name || '-')}</td><td><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-dispatch-planilla="${escapeHtml(row.id)}"><i slot="prefix" class="fa-regular fa-file-lines"></i><span>Planilla</span></sl-button></td><td><sl-button size="small" variant="default" type="button" class="lj-icon-btn is-danger inventario-threshold-btn" data-dispatch-delete="${escapeHtml(row.id)}" title="Eliminar" aria-label="Eliminar"><i class="fa-solid fa-trash"></i></sl-button></td></tr>${detailRows}${locationRow}`;
    }).join('') : '<tr><td colspan="8" class="text-center">Sin repartos para el filtro seleccionado.</td></tr>';
    const tableWrap = nodes.dispatchView.querySelector('#produccionDispatchTableWrap');
    if (!tableWrap) return;
    tableWrap.innerHTML = `<div class="inventario-print-row mb-2 inventario-trace-toolbar toolbar-scroll-x"><sl-button variant="default" type="button" class="inventario-threshold-btn" id="inventarioGlobalCollapseAllRowsBtn" ${canCollapse ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-compress"></i><span>Colapsar todo</span></sl-button><sl-button variant="default" type="button" class="inventario-threshold-btn" id="inventarioGlobalExpandAllRowsBtn" ${canExpand ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-expand"></i><span>Descolapsar todo</span></sl-button></div><div class="table-responsive inventario-global-table inventario-table-compact-wrap"><table class="table recipe-table inventario-table-compact mb-0 produccion-dispatch-table-center"><thead><tr><th>Fecha de reparto</th><th>Productos</th><th>Cantidad</th><th>Vencimiento</th><th>Número de reparto</th><th>Cliente</th><th>Planilla</th><th>Acciones</th></tr></thead><tbody>${htmlRows}</tbody></table></div><div class="inventario-pagination enhanced"><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-dispatch-page="prev" ${state.dispatchPage <= 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></sl-button><span>Página ${state.dispatchPage} de ${pages}</span><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-dispatch-page="next" ${state.dispatchPage >= pages ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></sl-button></div>`;
    prepareThumbLoaders('.js-produccion-thumb');
  };
  const renderDispatchMain = () => {
    if (!nodes.dispatchView) return;
    state.dispatchCreateMode = false;
    state.dispatchXlsxMode = false;
    nodes.dispatchView.innerHTML = `<div class="inventario-period-head produccion-dispatch-head"><sl-button variant="default" id="produccionDispatchBackBtn" type="button" class="inventario-threshold-btn"><i slot="prefix" class="fa-solid fa-arrow-left"></i><span>Volver</span></sl-button><h6 class="step-title mb-0">Salida de Productos</h6><div class="produccion-dispatch-head-actions"><sl-button variant="default" id="produccionDispatchXlsxBtn" type="button" class="inventario-threshold-btn"><i slot="prefix" class="fa-solid fa-file-excel prod-excel-icon"></i><span>Repartos por XLSX</span></sl-button><sl-button variant="success" id="produccionDispatchNewBtn" type="button" class="inventario-threshold-btn"><sl-icon slot="prefix" name="plus-lg"></sl-icon><span>Reparto</span></sl-button></div></div><div class="inventario-period-filters"><sl-input id="produccionDispatchSearch" type="search" class="produccion-dispatch-filter" placeholder="Buscar reparto, cliente o producto" value="${escapeHtml(state.dispatchSearch)}"><i slot="prefix" class="fa-solid fa-magnifying-glass"></i></sl-input><input id="produccionDispatchRange" class="lj-input produccion-dispatch-filter" placeholder="Seleccionar rango de fechas" value="${escapeHtml(state.dispatchRange)}"><div class="toolbar-scroll-x inventario-period-actions-scroll"><sl-button variant="default" id="produccionDispatchClearBtn" type="button" class="inventario-delete-btn inventario-threshold-btn ${(state.dispatchRange || state.dispatchSearch) ? '' : 'd-none'}"><i slot="prefix" class="fa-solid fa-xmark"></i><span>Limpiar filtro</span></sl-button><sl-button variant="primary" id="produccionDispatchApplyBtn" type="button" class="inventario-threshold-btn"><i slot="prefix" class="fa-solid fa-filter"></i><span>Aplicar</span></sl-button><sl-button variant="default" id="produccionDispatchExpandBtn" type="button" class="inventario-threshold-btn"><i slot="prefix" class="fa-solid fa-up-right-and-down-left-from-center"></i><span>Ampliar tabla</span></sl-button><sl-button variant="default" id="produccionDispatchExcelBtn" type="button" class="inventario-threshold-btn"><i slot="prefix" class="fa-solid fa-file-excel prod-excel-icon"></i><span>Excel</span></sl-button><sl-button variant="default" id="produccionDispatchAssalBtn" type="button" class="inventario-threshold-btn"><i slot="prefix" class="fa-solid fa-shield-halved prod-excel-icon"></i><span>Excel Assal</span></sl-button><span class="inventario-period-divider" aria-hidden="true"></span><sl-button variant="default" id="produccionDispatchPrintBtn" type="button" class="inventario-threshold-btn"><i slot="prefix" class="fa-solid fa-print"></i><span>Imprimir período</span></sl-button><sl-button variant="default" id="produccionDispatchMassBtn" type="button" class="inventario-threshold-btn"><i slot="prefix" class="fa-regular fa-file-lines"></i><span>Planillas masivas</span></sl-button></div></div><div id="produccionDispatchTableWrap"></div>`;
    const rangeInput = nodes.dispatchView.querySelector('#produccionDispatchRange');
    if (window.flatpickr && rangeInput) {
      const locale = window.flatpickr.l10ns?.es || undefined;
      disableCalendarSuggestions(rangeInput);
      window.flatpickr(rangeInput, {
        locale,
        mode: 'range',
        dateFormat: 'Y-m-d',
        altInput: true,
        altFormat: 'd/m/Y',
        allowInput: true,
        disableMobile: true,
        onClose: (selectedDates, dateStr, instance) => {
          const from = instance.selectedDates[0] ? toIsoDate(instance.selectedDates[0].getTime()) : '';
          const to = instance.selectedDates[1] ? toIsoDate(instance.selectedDates[1].getTime()) : from;
          state.dispatchRange = from && to ? `${from} a ${to}` : from;
          rangeInput.value = state.dispatchRange;
        }
      });
    }
    const searchInput = nodes.dispatchView.querySelector('#produccionDispatchSearch');
    const clearBtn = nodes.dispatchView.querySelector('#produccionDispatchClearBtn');
    const refreshDispatchFilters = () => {
      state.dispatchSearch = normalizeValue(searchInput?.value);
      state.dispatchPage = 1;
      renderDispatchHistoryTable();
      clearBtn?.classList.toggle('d-none', !(state.dispatchRange || state.dispatchSearch));
    };
    searchInput?.addEventListener('input', refreshDispatchFilters);
    searchInput?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        refreshDispatchFilters();
      }
    });
    renderDispatchHistoryTable();
    alignScrollActionsToRight(nodes.dispatchView);
  };
  const hasDispatchDraftChanges = (draft = {}) => {
    if (!draft || typeof draft !== 'object') return false;
    if (normalizeValue(draft.clientId || draft.clientName || draft.vehicleId || draft.vehicleSearch || draft.clientAddress || draft.clientCity)) return true;
    if (Array.isArray(draft.managers) && draft.managers.length) return true;
    if (Array.isArray(draft.comments) && draft.comments.some((item) => normalizeValue(item))) return true;
    if (Array.isArray(draft.proofs) && draft.proofs.some((item) => normalizeValue(item?.url || item?.name))) return true;
    const lines = Array.isArray(draft.lines) ? draft.lines : [];
    return lines.some((line) => normalizeValue(line?.recipeId || line?.recipeSearch || line?.qtyKg));
  };

  const confirmLeaveDispatchCreate = async () => {
    if (!hasDispatchDraftChanges(state.dispatchDraft)) return true;
    const result = await openIosSwal({
      title: 'Abandonar nuevo reparto',
      html: '<p>Hay cambios sin guardar en este reparto.</p>',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, salir',
      cancelButtonText: 'Seguir editando'
    });
    return Boolean(result.isConfirmed);
  };
  const hasDispatchXlsxDraftChanges = (draft = {}) => {
    if (!draft || typeof draft !== 'object') return false;
    if (normalizeValue(draft.uploadedFileName)) return true;
    return Array.isArray(draft.rows) && draft.rows.length > 0;
  };
  const confirmLeaveDispatchXlsxCreate = async () => {
    if (!hasDispatchXlsxDraftChanges(state.dispatchXlsxDraft)) return true;
    const result = await openIosSwal({
      title: 'Abandonar importación XLS/XLSX',
      html: '<p>Tenés una tabla cargada. Si salís, vas a abandonar la edición en curso.</p>',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, abandonar',
      cancelButtonText: 'Seguir editando'
    });
    return Boolean(result.isConfirmed);
  };

  const buildDispatchDraft = () => ({
    dispatchDate: toIsoDate(),
    clientId: '',
    clientName: '',
    clientAddress: '',
    clientCity: '',
    clientProvince: 'Santa Fe',
    clientCountry: 'Argentina',
    lines: [{ id: makeId('dispatch_row'), recipeId: '', recipeSearch: '', qtyKg: '', allocations: [] }],
    comments: [],
    proofs: [],
    managers: [],
    vehicleId: '',
    vehicleSearch: '',
    managerSearch: ''
  });
  const alignScrollActionsToRight = (scope = document) => {
    const nodesToAlign = scope.querySelectorAll('.toolbar-scroll-x, .inventario-toolbar-actions, .produccion-toolbar-actions');
    requestAnimationFrame(() => {
      nodesToAlign.forEach((node) => {
        node.scrollLeft = node.scrollWidth;
      });
    });
  };

  const openDispatch = async () => {
    state.dispatchPage = 1;
    setDispatchMode(true);
    if (nodes.dispatchView) {
      nodes.dispatchView.innerHTML = '<div class="ingredientes-loading" aria-live="polite"><sl-spinner class="meta-spinner-login" aria-label="Cargando repartos"></sl-spinner><p>Cargando salidas...</p></div>';
    }
    try {
      await ensureRepartoRecordsLoaded();
    } catch (error) {
      if (nodes.dispatchView) nodes.dispatchView.innerHTML = `<div class="ingredientes-loading" aria-live="polite"><p>${escapeHtml(error.message)}</p></div>`;
      return;
    }
    renderDispatchMain();
  };
  const buildDispatchXlsxDraft = () => ({
    rows: [],
    uploadedFileName: '',
    uploadedAt: 0,
    processing: false,
    managers: [],
    managerSearch: '',
    vehicleId: '',
    vehicleSearch: ''
  });
  const toDispatchXlsxToken = (value) => normalizeUpper(String(value || '').replace(/\s+/g, ' ').trim().replace(/[.:]/g, ''));
  const DISPATCH_XLSX_HEADERS = {
    client: ['NOMBCLI', 'NOMBREDECLIENTE', 'NOMBRECLIENTE'],
    invoice: ['NROCOMPROB', 'NROCOMPROBANTE', 'NUMERODEFACTURA', 'FACTURA'],
    date: ['FECHEMISION', 'FECHAEMISIONDEFACTURA', 'FECHAEMISION'],
    product: ['DETRENG', 'PRODUCTOS', 'PRODUCTO'],
    qty: ['CANTIDAD', 'CANTIDADENKILOS', 'KILOS'],
    observation: ['LEYENDACAB', 'OBSERVACIONES', 'OBSERVACION']
  };
  const normalizeDispatchXlsxProductKey = (value) => {
    const normalized = normalizeUpper(value).replace(/\s+/g, ' ').trim();
    return normalized.replace(/[.$#[\]/]/g, '_') || 'PRODUCTO_SIN_NOMBRE';
  };
  const getDispatchXlsxConfig = () => {
    state.reparto.xlsxConfig = safeObject(state.reparto.xlsxConfig);
    state.reparto.xlsxConfig.productRules = safeObject(state.reparto.xlsxConfig.productRules);
    state.reparto.xlsxConfig.disabledProducts = safeObject(state.reparto.xlsxConfig.disabledProducts);
    state.reparto.xlsxConfig.clientSequence = Number(state.reparto.xlsxConfig.clientSequence || 0);
    state.reparto.xlsxConfig.importHistory = Array.isArray(state.reparto.xlsxConfig.importHistory) ? state.reparto.xlsxConfig.importHistory : [];
    return state.reparto.xlsxConfig;
  };
  const getDispatchXlsxHistory = () => [...getDispatchXlsxConfig().importHistory].sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
  const appendDispatchXlsxHistory = (entry = {}) => {
    const cfg = getDispatchXlsxConfig();
    const next = [
      {
        id: makeId('dispatch_xlsx_file'),
        fileName: normalizeValue(entry.fileName),
        fileUrl: normalizeValue(entry.fileUrl),
        mimeType: normalizeValue(entry.mimeType),
        sizeBytes: Number(entry.sizeBytes || 0),
        createdAt: Number(entry.createdAt || nowTs())
      },
      ...cfg.importHistory
    ];
    cfg.importHistory = next.slice(0, 120);
  };
  const findDispatchClientByName = (name) => {
    const needle = normalizeLower(name);
    return Object.values(safeObject(state.reparto.clients)).find((client) => normalizeLower(client.name) === needle) || null;
  };
  const ensureDispatchXlsxClient = (name) => {
    const existing = findDispatchClientByName(name);
    if (existing?.id) return { client: existing, isNew: false };
    const cfg = getDispatchXlsxConfig();
    const next = Number(cfg.clientSequence || 0) + 1;
    cfg.clientSequence = next;
    const doc = String(next).padStart(7, '0');
    const id = makeId('dispatch_client_xlsx');
    const created = {
      id,
      name,
      doc,
      address: 'Sin dirección (XLSX)',
      city: 'Sin localidad',
      province: 'Santa Fe',
      country: 'Argentina',
      initials: initialsFromPersonName(name) || 'U',
      createdAt: nowTs(),
      source: 'xlsx_import'
    };
    state.reparto.clients[id] = created;
    return { client: created, isNew: true };
  };
  const parseDispatchXlsxQty = (value) => {
    const raw = String(value ?? '').trim().replace(/\s+/g, '');
    if (!raw) return 0;
    let normalized = raw;
    const hasComma = raw.includes(',');
    const hasDot = raw.includes('.');
    if (hasComma && hasDot) {
      const decimalSep = raw.lastIndexOf(',') > raw.lastIndexOf('.') ? ',' : '.';
      const thousandSep = decimalSep === ',' ? '.' : ',';
      normalized = raw.split(thousandSep).join('');
      normalized = normalized.replace(decimalSep, '.');
    } else if (hasComma) {
      normalized = raw.replace(/\./g, '').replace(',', '.');
    }
    const n = Number.parseFloat(normalized);
    return Number.isFinite(n) ? Number(n.toFixed(3)) : 0;
  };
  const toDispatchXlsxPositiveQty = (value) => {
    const qty = Number(parseDispatchXlsxQty(value) || 0);
    return Number.isFinite(qty) ? Number(Math.abs(qty).toFixed(3)) : 0;
  };
  const isDispatchXlsxRowQtyValid = (row) => {
    if (!row) return false;
    const sourceQty = Number(row.sourceQty || 0);
    if (!Number.isFinite(sourceQty) || sourceQty <= 0.0001) return false;
    const mappedIngredients = Array.isArray(row.mappedIngredients) ? row.mappedIngredients : [];
    if (mappedIngredients.length) {
      return mappedIngredients.every((item) => Number(item?.qty || 0) > 0.0001);
    }
    const mappedQty = Number(row.mappedQty || 0);
    return Number.isFinite(mappedQty) && mappedQty > 0.0001;
  };
  const toDispatchXlsxIsoFromSerial = (value) => {
    const serial = Number(value);
    if (!Number.isFinite(serial)) return '';
    const utcDays = Math.floor(serial - 25569);
    const utcValue = utcDays * 86400;
    const date = new Date(utcValue * 1000);
    return Number.isNaN(date.getTime()) ? '' : toIsoDate(date.getTime());
  };
  const parseDispatchXlsxDateValue = (value) => {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return toIsoDate(value.getTime());
    if (typeof value === 'number') {
      const iso = toDispatchXlsxIsoFromSerial(value);
      if (iso) return iso;
    }
    const raw = normalizeValue(value);
    if (!raw) return '';
    const normalized = normalizeDispatchDateToken(raw);
    if (normalized) return normalized;
    const loose = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (loose) return `${loose[3]}-${String(loose[2]).padStart(2, '0')}-${String(loose[1]).padStart(2, '0')}`;
    return raw;
  };
  const loadSheetJsOnce = async () => {
    if (window.XLSX) return;
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/xlsx/dist/xlsx.full.min.js';
      script.onload = resolve;
      script.onerror = () => reject(new Error('sheetjs_load_error'));
      document.head.appendChild(script);
    });
  };
  const readDispatchXlsxRows = async (file) => {
    await loadSheetJsOnce();
    const buffer = await file.arrayBuffer();
    const workbook = window.XLSX.read(buffer, { type: 'array', cellDates: true, raw: false });
    const first = workbook?.SheetNames?.[0];
    if (!first) throw new Error('sheet_missing');
    const sheet = workbook.Sheets[first];
    return window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  };
  const findDispatchXlsxLayoutFromRows = (rows) => {
    const maxRows = Math.min(50, rows.length);
    for (let rowIdx = 0; rowIdx < maxRows; rowIdx += 1) {
      const row = Array.isArray(rows[rowIdx]) ? rows[rowIdx] : [];
      const map = {};
      row.forEach((raw, col) => {
        const token = toDispatchXlsxToken(raw);
        if (!token) return;
        Object.entries(DISPATCH_XLSX_HEADERS).forEach(([key, aliases]) => {
          if (!map[key] && aliases.includes(token)) map[key] = col;
        });
      });
      if (map.client !== undefined && map.invoice !== undefined && map.date !== undefined && map.product !== undefined && map.qty !== undefined) {
        return { headerRow: rowIdx, map };
      }
    }
    return null;
  };
  const getDispatchXlsxProductRule = (sourceName) => {
    const key = normalizeDispatchXlsxProductKey(sourceName);
    return safeObject(getDispatchXlsxConfig().productRules[key]);
  };
  const isDispatchXlsxProductDisabled = (sourceName) => Boolean(getDispatchXlsxConfig().disabledProducts[normalizeDispatchXlsxProductKey(sourceName)]);
  const resolveDispatchXlsxProductMeta = (sourceName, qtyRaw, options = {}) => {
    const rule = getDispatchXlsxProductRule(sourceName);
    const targetId = normalizeValue(rule.targetId);
    const isIngredient = normalizeValue(rule.targetType) === 'ingredient';
    const targetMap = isIngredient ? safeObject(state.ingredientes) : safeObject(state.recetas);
    const target = safeObject(targetMap[targetId]);
    const sourceQty = toDispatchXlsxPositiveQty(qtyRaw);
    const effectiveDispatchDateIso = normalizeDispatchDateToken(options.dispatchDateIso) || toIsoDate();
    const configuredMultiplier = toDispatchXlsxPositiveQty(rule.customKg);
    if (Boolean(rule.useCustomKg) && Number(parseDispatchXlsxQty(rule.customKg) || 0) < 0) rule.customKg = configuredMultiplier;
    const hasConfiguredMultiplier = Boolean(rule.useCustomKg) && configuredMultiplier > 0;
    const effectiveMultiplier = hasConfiguredMultiplier ? configuredMultiplier : 1;
    const ingredientTargets = isIngredient && Array.isArray(rule.ingredientTargets) ? rule.ingredientTargets : [];
    const ingredientBreakdown = ingredientTargets.map((targetRow) => {
      const ingredientId = normalizeValue(targetRow.id);
      const ingredient = safeObject(state.ingredientes?.[ingredientId]);
      const stockMeta = getDispatchXlsxIngredientStockMeta(ingredientId, effectiveDispatchDateIso);
      const configuredQty = toDispatchXlsxPositiveQty(targetRow.qty);
      const useSourceQty = Boolean(targetRow.useSourceQty);
      if (!useSourceQty && Number(parseDispatchXlsxQty(targetRow.qty) || 0) < 0) targetRow.qty = configuredQty;
      const baseQty = useSourceQty ? sourceQty : configuredQty;
      const qty = Number(((useSourceQty ? baseQty : (baseQty * effectiveMultiplier)) || 0).toFixed(2));
      const unit = normalizeValue(targetRow.unit || stockMeta.unit || ingredient.stockUnit || 'unidades');
      const available = Number(stockMeta.available || 0);
      const expired = Number(stockMeta.expired || 0);
      return {
        id: ingredientId,
        title: normalizeValue(ingredient.name || ingredient.title || ingredientId),
        configuredQty,
        useSourceQty,
        qty,
        unit,
        available,
        expired,
        hasStock: available >= qty
      };
    }).filter((item) => item.id);
    if (ingredientBreakdown.length) {
      return {
        rule,
        targetId: ingredientBreakdown[0].id,
        targetTitle: ingredientBreakdown.map((item) => item.title).join(' + '),
        sourceQty,
        mappedQty: ingredientBreakdown.reduce((acc, item) => acc + Number(item.qty || 0), 0),
        availableKg: ingredientBreakdown.reduce((acc, item) => acc + Number(item.available || 0), 0),
        hasStock: ingredientBreakdown.every((item) => item.hasStock),
        ingredientBreakdown,
        multiplier: hasConfiguredMultiplier ? configuredMultiplier : sourceQty,
        multiplierFromRule: hasConfiguredMultiplier,
        availableUnit: ingredientBreakdown[0]?.unit || 'unidades',
        expiredQty: ingredientBreakdown.reduce((acc, item) => acc + Number(item.expired || 0), 0),
        futureQty: 0,
        nextAvailableDate: '',
        stockWindows: [],
        disabled: isDispatchXlsxProductDisabled(sourceName)
      };
    }
    const mappedQty = Number((hasConfiguredMultiplier ? (sourceQty * configuredMultiplier) : sourceQty).toFixed(3));
    let availableKg = 0;
    let expiredQty = 0;
    let futureQty = 0;
    let nextAvailableDate = '';
    let stockWindows = [];
    let availableUnit = 'kg';
    if (targetId) {
      if (isIngredient) {
        const ingredientStock = getDispatchXlsxIngredientStockMeta(targetId, effectiveDispatchDateIso);
        availableKg = Number(ingredientStock.available || 0);
        expiredQty = Number(ingredientStock.expired || 0);
        availableUnit = ingredientStock.unit || 'unidades';
      } else {
        const recipeStock = getDispatchXlsxRecipeStockMeta(targetId, effectiveDispatchDateIso);
        availableKg = Number(recipeStock.available || 0);
        expiredQty = Number(recipeStock.expired || 0);
        futureQty = Number(recipeStock.future || 0);
        nextAvailableDate = normalizeValue(recipeStock.nextAvailableDate);
        stockWindows = Array.isArray(recipeStock.windows) ? recipeStock.windows : [];
        availableUnit = recipeStock.unit || 'kg';
      }
    }
    const hasStock = targetId ? availableKg >= mappedQty : false;
    return {
      rule,
      targetId,
      targetTitle: normalizeValue(target.title || target.name),
      sourceQty,
      mappedQty,
      availableKg,
      availableUnit,
      expiredQty,
      futureQty,
      nextAvailableDate,
      stockWindows,
      hasStock,
      ingredientBreakdown: [],
      multiplier: hasConfiguredMultiplier ? configuredMultiplier : sourceQty,
      multiplierFromRule: hasConfiguredMultiplier,
      disabled: isDispatchXlsxProductDisabled(sourceName)
    };
  };
  const applyDispatchXlsxRuleToDraftRows = (sourceProduct) => {
    if (!state.dispatchXlsxDraft || !Array.isArray(state.dispatchXlsxDraft.rows)) return;
    const sourceKey = normalizeDispatchXlsxProductKey(sourceProduct);
    state.dispatchXlsxDraft.rows.forEach((row) => {
      if (normalizeDispatchXlsxProductKey(row.sourceProduct) !== sourceKey) return;
      const meta = resolveDispatchXlsxProductMeta(row.sourceProduct, row.sourceQty, { dispatchDateIso: row.invoiceDate });
      row.mappedTargetId = meta.targetId;
      row.mappedTargetTitle = meta.targetTitle;
      row.mappedQty = meta.mappedQty;
      row.mappedHasStock = meta.hasStock;
      row.mappedAvailableKg = meta.availableKg;
      row.mappedAvailableUnit = meta.availableUnit || row.mappedAvailableUnit || 'kg';
      row.mappedExpiredQty = Number(meta.expiredQty || 0);
      row.mappedFutureQty = Number(meta.futureQty || 0);
      row.mappedNextAvailableDate = normalizeValue(meta.nextAvailableDate);
      row.mappedStockWindows = Array.isArray(meta.stockWindows) ? meta.stockWindows : [];
      row.mappedType = normalizeValue(meta.rule.targetType) || row.mappedType || '';
      row.useCustomKg = Boolean(meta.rule.useCustomKg);
      row.mappingMultiplier = Number(meta.multiplier || 0);
      row.mappingMultiplierFromRule = Boolean(meta.multiplierFromRule);
      row.mappedIngredients = Array.isArray(meta.ingredientBreakdown) ? meta.ingredientBreakdown : [];
      row.conflictResolutions = safeObject(row.conflictResolutions);
      row.productConflictResolution = normalizeValue(row.productConflictResolution);
      row.disabled = meta.disabled;
    });
  };
  const parseDispatchXlsxWorkbook = async (file) => {
    const rowsRaw = await readDispatchXlsxRows(file);
    const layout = findDispatchXlsxLayoutFromRows(rowsRaw);
    if (!layout) throw new Error('headers_missing');
    const rows = [];
    const clientOps = [];
    for (let rowIdx = layout.headerRow + 1; rowIdx < rowsRaw.length; rowIdx += 1) {
      const row = Array.isArray(rowsRaw[rowIdx]) ? rowsRaw[rowIdx] : [];
      const readCell = (key) => row[layout.map[key]];
      const clientName = normalizeValue(readCell('client'));
      const invoiceNumber = normalizeValue(readCell('invoice'));
      const invoiceDate = parseDispatchXlsxDateValue(readCell('date'));
      const productName = normalizeValue(readCell('product'));
      const qtyRaw = readCell('qty');
      const observation = layout.map.observation !== undefined ? normalizeValue(readCell('observation')) : '';
      if (!clientName && !invoiceNumber && !productName) continue;
      const clientInfo = ensureDispatchXlsxClient(clientName || 'Cliente sin nombre');
      clientOps.push(clientInfo);
      const meta = resolveDispatchXlsxProductMeta(productName, qtyRaw, { dispatchDateIso: invoiceDate });
      rows.push({
        id: makeId('dispatch_xlsx_row'),
        rowIndex: rowIdx + 1,
        clientName: clientInfo.client.name,
        clientId: clientInfo.client.id,
        clientDoc: clientInfo.client.doc,
        clientStatus: clientInfo.isNew ? 'new' : 'existing',
        invoiceNumber,
        invoiceDate,
        sourceProduct: productName,
        sourceQty: meta.sourceQty,
        observation,
        mappedTargetId: meta.targetId,
        mappedTargetTitle: meta.targetTitle,
        mappedQty: meta.mappedQty,
        mappedHasStock: meta.hasStock,
        mappedAvailableKg: meta.availableKg,
        mappedAvailableUnit: meta.availableUnit || 'kg',
        mappedExpiredQty: Number(meta.expiredQty || 0),
        mappedFutureQty: Number(meta.futureQty || 0),
        mappedNextAvailableDate: normalizeValue(meta.nextAvailableDate),
        mappedStockWindows: Array.isArray(meta.stockWindows) ? meta.stockWindows : [],
        mappedType: normalizeValue(meta.rule.targetType) || 'production',
        useCustomKg: Boolean(meta.rule.useCustomKg),
        mappingMultiplier: Number(meta.multiplier || 0),
        mappingMultiplierFromRule: Boolean(meta.multiplierFromRule),
        mappedIngredients: Array.isArray(meta.ingredientBreakdown) ? meta.ingredientBreakdown : [],
        conflictResolutions: {},
        productConflictResolution: '',
        disabled: meta.disabled
      });
    }
    return { rows, touchedClients: clientOps.some((item) => item.isNew) };
  };
  const getDispatchXlsxTargetCatalog = (targetType) => {
    if (normalizeValue(targetType) === 'ingredient') {
      return Object.values(safeObject(state.ingredientes)).map((item) => ({
        id: normalizeValue(item.id),
        title: normalizeValue(item.name || item.title),
        imageUrl: sanitizeImageUrl(item.imageUrl)
      })).filter((item) => item.id && item.title);
    }
    return Object.values(safeObject(state.recetas)).map((item) => ({
      id: normalizeValue(item.id),
      title: normalizeValue(item.title),
      imageUrl: sanitizeImageUrl(item.imageUrl)
    })).filter((item) => item.id && item.title);
  };
  const getDispatchXlsxRecipeStockMeta = (recipeId, dispatchDateIso = toIsoDate()) => {
    const lots = buildRecipeLotsForDispatch(recipeId);
    const totals = lots.reduce((acc, lot) => {
      const qty = Number(lot.availableKg || 0);
      if (qty <= 0.0001) return acc;
      if (isDispatchLotFutureForDate(lot, dispatchDateIso)) {
        acc.future += qty;
        const date = normalizeValue(lot.productionDate);
        if (date && (!acc.nextAvailableDate || date < acc.nextAvailableDate)) acc.nextAvailableDate = date;
        acc.windows.push({ lotNumber: normalizeValue(lot.lotNumber), qtyKg: qty, window: getDispatchLotWindowLabel(lot) });
      } else if (isDispatchLotExpiredForDate(lot, dispatchDateIso)) {
        acc.expired += qty;
        acc.windows.push({ lotNumber: normalizeValue(lot.lotNumber), qtyKg: qty, window: getDispatchLotWindowLabel(lot), expired: true });
      }
      else acc.available += qty;
      acc.total += qty;
      return acc;
    }, { available: 0, expired: 0, future: 0, total: 0, nextAvailableDate: '', windows: [] });
    return {
      unit: 'kg',
      available: Number(totals.available.toFixed(2)),
      expired: Number(totals.expired.toFixed(2)),
      future: Number(totals.future.toFixed(2)),
      total: Number(totals.total.toFixed(2)),
      nextAvailableDate: totals.nextAvailableDate,
      windows: totals.windows
    };
  };
  const isSundayIso = (isoDate) => {
    const text = normalizeDispatchDateToken(isoDate);
    if (!text) return false;
    const date = new Date(`${text}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.getUTCDay() === 0;
  };
  const moveIsoOffSundayWithinRange = (preferredIso, fromIso = '', toIso = '') => {
    let candidate = normalizeDispatchDateToken(preferredIso);
    const from = normalizeDispatchDateToken(fromIso);
    const to = normalizeDispatchDateToken(toIso);
    if (!candidate) return '';
    if (from && candidate < from) candidate = from;
    if (to && candidate > to) candidate = to;
    if (!isSundayIso(candidate)) return candidate;
    const next = addDaysToIso(candidate, 1);
    if (next && (!to || next <= to)) return next;
    const prev = addDaysToIso(candidate, -1);
    if (prev && (!from || prev >= from)) return prev;
    return '';
  };
  const getDispatchXlsxDateFixMeta = (row = {}) => {
    if (!row || row.disabled) return { hasFix: false };
    const recipeId = normalizeValue(row.mappedTargetId);
    if (!recipeId || normalizeValue(row.mappedType) === 'ingredient') return { hasFix: false };
    if (Array.isArray(row.mappedIngredients) && row.mappedIngredients.length) return { hasFix: false };
    const mappedQty = Number(row.mappedQty || 0);
    const availableQty = Number(row.mappedAvailableKg || 0);
    const missingQty = Number(Math.max(0, mappedQty - availableQty).toFixed(4));
    if (!Number.isFinite(mappedQty) || mappedQty <= 0.0001 || missingQty <= 0.0001) return { hasFix: false };
    const dispatchDate = normalizeDispatchDateToken(row.invoiceDate) || toIsoDate();
    const lots = buildRecipeLotsForDispatch(recipeId);
    const buildMeta = (type, lot, preferredDate) => {
      const from = normalizeDispatchDateToken(lot?.productionDate) || normalizeDispatchDateToken(preferredDate);
      const to = normalizeDispatchDateToken(lot?.expiryDate);
      const suggestedDate = moveIsoOffSundayWithinRange(preferredDate || from || to, from, to);
      if (!suggestedDate) return { hasFix: false };
      return {
        hasFix: true,
        type,
        suggestedDate,
        from,
        to,
        windowText: getDispatchLotWindowLabel(lot || { productionDate: from, expiryDate: to }),
        availableKg: Number(lot?.availableKg || 0)
      };
    };
    const futureQty = Number(row.mappedFutureQty || 0);
    const nextAvailableDate = normalizeDispatchDateToken(row.mappedNextAvailableDate);
    if (futureQty > 0.0001 && nextAvailableDate) {
      const futureLots = lots
        .filter((lot) => isDispatchLotFutureForDate(lot, dispatchDate))
        .sort((a, b) => normalizeValue(a.productionDate).localeCompare(normalizeValue(b.productionDate)));
      const futureLot = futureLots.find((lot) => Number(lot.availableKg || 0) >= missingQty - 0.0001)
        || futureLots[0]
        || { productionDate: nextAvailableDate, expiryDate: '' };
      return buildMeta('future', futureLot, normalizeDispatchDateToken(futureLot.productionDate) || nextAvailableDate);
    }
    const expiredQty = Number(row.mappedExpiredQty || 0);
    if (expiredQty >= missingQty - 0.0001) {
      const expiredLots = lots
        .filter((lot) => isDispatchLotExpiredForDate(lot, dispatchDate))
        .sort((a, b) => {
          const expiryA = normalizeValue(a.expiryDate) || '';
          const expiryB = normalizeValue(b.expiryDate) || '';
          if (expiryA !== expiryB) return expiryB.localeCompare(expiryA);
          return normalizeValue(a.productionDate).localeCompare(normalizeValue(b.productionDate));
        });
      const expiredLot = expiredLots.find((lot) => Number(lot.availableKg || 0) >= missingQty - 0.0001) || expiredLots[0];
      if (expiredLot) return buildMeta('expired', expiredLot, normalizeDispatchDateToken(expiredLot.expiryDate) || normalizeDispatchDateToken(expiredLot.productionDate));
    }
    return { hasFix: false };
  };
  const getDispatchXlsxIngredientStockMeta = (ingredientId, dispatchDateIso = toIsoDate()) => {
    const inventoryItem = safeObject(state.inventario?.items?.[ingredientId]);
    const ingredient = safeObject(state.ingredientes?.[ingredientId]);
    const unit = normalizeValue(inventoryItem.stockUnit || inventoryItem.unit || ingredient.stockUnit || 'unidades');
    const entries = Array.isArray(inventoryItem.entries) ? inventoryItem.entries : [];
    let availableFromEntries = 0;
    let expiredFromEntries = 0;
    entries.forEach((entry) => {
      const entryUnit = normalizeValue(entry.unit || unit || 'unidades');
      const entryAvailable = getEntryAvailableQty(entry);
      const entryBase = toBase(entryAvailable, entryUnit);
      if (Number.isFinite(entryBase) && entryBase > 0) {
        const converted = fromBase(entryBase, unit);
        if (Number.isFinite(converted) && converted > 0) {
          const expiryIso = normalizeValue(entry.expiryDate);
          const isExpired = !isEntryNoPerecedero(entry) && expiryIso && dispatchDateIso && expiryIso < dispatchDateIso;
          if (isExpired) expiredFromEntries += converted;
          else availableFromEntries += converted;
        }
      }
    });
    const hasEntryRows = entries.length > 0;
    let available = availableFromEntries;
    let expired = expiredFromEntries;
    if (!hasEntryRows && (!Number.isFinite(available) || available < 0.0001)) {
      const baseStock = Number(inventoryItem.stockBase);
      if (Number.isFinite(baseStock) && baseStock > 0) {
        const converted = fromBase(baseStock, unit);
        if (Number.isFinite(converted)) available = converted;
      }
    }
    if (!hasEntryRows && (!Number.isFinite(available) || available < 0.0001) && Number.isFinite(Number(ingredient.stockKg))) {
      const converted = fromBase(Number(ingredient.stockKg || 0) * 1000, unit);
      if (Number.isFinite(converted)) available = converted;
    }
    if (!Number.isFinite(available) || available < 0) available = 0;
    if (!Number.isFinite(expired) || expired < 0) expired = 0;
    return { unit, available: Number(available.toFixed(2)), expired: Number(expired.toFixed(2)) };
  };
  const askDispatchXlsxRelationType = async () => {
    let selected = '';
    await openIosSwal({
      title: 'Relacionar producto',
      html: '<p>Elegí el origen para vincular este producto.</p><div class="dispatch-xlsx-type-actions"><sl-button variant="primary" type="button" data-dispatch-xlsx-type="ingredient">Ingredientes</sl-button><sl-button variant="primary" type="button" data-dispatch-xlsx-type="production">Productos</sl-button><span class="dispatch-xlsx-type-divider"></span><sl-button variant="default" type="button" data-dispatch-xlsx-type="cancel">Cancelar</sl-button></div>',
      showConfirmButton: false,
      didOpen: (popup) => {
        popup.addEventListener('click', (event) => {
          const btn = event.target.closest('[data-dispatch-xlsx-type]');
          if (!btn) return;
          const type = normalizeValue(btn.dataset.dispatchXlsxType);
          selected = type === 'cancel' ? '' : type;
          Swal.close();
        });
      }
    });
    return selected;
  };
  const askDispatchXlsxTarget = async (targetType) => {
    const catalog = getDispatchXlsxTargetCatalog(targetType);
    let query = '';
    let picked = '';
    const selectedIngredients = {};
    const isIngredientMode = normalizeValue(targetType) === 'ingredient';
    const getSelectedIngredientsList = () => Object.values(selectedIngredients).map((item, idx) => ({ ...item, idx: idx + 1 }));
    const renderIngredientInputs = (popup) => {
      const host = popup.querySelector('#dispatchXlsxIngredientQtyList');
      if (!host || !isIngredientMode) return;
      const selected = getSelectedIngredientsList();
      host.innerHTML = selected.length
        ? selected.map((item) => `<div class="dispatch-xlsx-ingredient-qty-row"><span class="dispatch-xlsx-ingredient-qty-label">Producto ${item.idx}: ${escapeHtml(capitalize(item.title || item.id))} (${escapeHtml(item.unit)})</span><sl-input type="number" step="0.01" min="0" class="dispatch-xlsx-ingredient-qty" data-dispatch-xlsx-ingredient-qty="${escapeHtml(item.id)}" placeholder="Si lo dejás vacío, usa la cantidad del XLSX" value="${escapeHtml(item.qty || '')}"></sl-input></div>`).join('')
        : '';
    };
    const renderList = (popup) => {
      const listHost = popup.querySelector('#dispatchXlsxTargetList');
      if (!listHost) return;
      const rows = catalog.filter((item) => normalizeLower(item.title).includes(normalizeLower(query))).slice(0, 80);
      listHost.innerHTML = rows.length
        ? `${isIngredientMode ? '' : `<sl-radio-group name="dispatchXlsxTargetPick" class="dispatch-xlsx-target-radios" value="${escapeHtml(picked)}">`}${rows.map((item) => {
          const checked = Boolean(selectedIngredients[item.id]);
          if (isIngredientMode) {
            const stockMeta = getDispatchXlsxIngredientStockMeta(item.id);
            const stockClass = stockMeta.available > 0 ? 'is-ok' : 'is-danger';
            const expiredInline = stockMeta.expired > 0
              ? ` <span class="dispatch-xlsx-stock-hint is-danger">→ ${stockMeta.expired.toFixed(2)} ${escapeHtml(stockMeta.unit)} vencidas</span>`
              : '';
            return `<div class="inventario-check-row inventario-selector-row dispatch-xlsx-selector-row"><sl-checkbox data-dispatch-xlsx-ingredient-pick="${escapeHtml(item.id)}" ${checked ? 'checked' : ''}><span class="dispatch-xlsx-selector-label"><span class="inventario-print-photo-wrap">${item.imageUrl ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-dispatch-xlsx-target-thumb" src="${(window.ljThumb || String)(escapeHtml(item.imageUrl))}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async">` : '<span class="image-placeholder-circle-2 dispatch-product-placeholder"><i class="fa-solid fa-drumstick-bite dispatch-product-table-icon dispatch-product-row-icon"></i></span>'}</span><span><strong>${escapeHtml(capitalize(item.title))}</strong><small class="d-block dispatch-xlsx-stock-hint ${stockClass}">Stock: ${stockMeta.available.toFixed(2)} ${escapeHtml(stockMeta.unit)}${expiredInline}</small></span></span></sl-checkbox></div>`;
          }
          return `<div class="inventario-check-row inventario-selector-row dispatch-xlsx-selector-row"><sl-radio value="${escapeHtml(item.id)}"><span class="dispatch-xlsx-selector-label"><span class="inventario-print-photo-wrap">${item.imageUrl ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-dispatch-xlsx-target-thumb" src="${(window.ljThumb || String)(escapeHtml(item.imageUrl))}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async">` : '<span class="image-placeholder-circle-2 dispatch-product-placeholder"><i class="fa-solid fa-drumstick-bite dispatch-product-table-icon dispatch-product-row-icon"></i></span>'}</span><span>${escapeHtml(capitalize(item.title))}</span></span></sl-radio></div>`;
        }).join('')}${isIngredientMode ? '' : '</sl-radio-group>'}`
        : '<p class="text-muted mb-0">Sin resultados para la búsqueda.</p>';
      prepareThumbLoaders('.js-dispatch-xlsx-target-thumb');
      renderIngredientInputs(popup);
    };
    const result = await openIosSwal({
      title: 'Seleccioná destino',
      width: 'min(760px,96vw)',
      html: `<div class="dispatch-xlsx-selector-wrap"><sl-input id="dispatchXlsxTargetSearch" class="dispatch-managers-search-group" placeholder="Buscar producto o ingrediente"><i slot="prefix" class="fa-solid fa-magnifying-glass"></i></sl-input><div id="dispatchXlsxTargetList" class="dispatch-xlsx-target-list"></div>${isIngredientMode ? '<div id="dispatchXlsxIngredientQtyList" class="dispatch-xlsx-ingredient-qty-list"></div>' : '<sl-input id="dispatchXlsxMapQty" type="number" step="0.01" class="swal2-input" placeholder="Cantidad (multiplicador opcional)"></sl-input><small class="dispatch-xlsx-multiplier-help">Si lo dejás vacío, se usará la cantidad original del XLSX.</small>'}</div>`,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      didOpen: (popup) => {
        renderList(popup);
        popup.querySelector('#dispatchXlsxTargetSearch')?.addEventListener('input', (event) => {
          query = normalizeValue(event.target.value);
          renderList(popup);
        });
        popup.addEventListener('change', (event) => {
          const radioGroup = event.target.closest('sl-radio-group[name="dispatchXlsxTargetPick"]');
          if (radioGroup) {
            picked = normalizeValue(radioGroup.value);
            return;
          }
          const checkbox = event.target.closest('[data-dispatch-xlsx-ingredient-pick]');
          if (!checkbox) return;
          const id = normalizeValue(checkbox.dataset.dispatchXlsxIngredientPick);
          if (!id) return;
          if (checkbox.checked) {
            const stockMeta = getDispatchXlsxIngredientStockMeta(id);
            selectedIngredients[id] = { id, qty: selectedIngredients[id]?.qty || '', unit: stockMeta.unit, title: catalog.find((item) => item.id === id)?.title || id };
          } else {
            delete selectedIngredients[id];
          }
          renderList(popup);
        });
        popup.addEventListener('input', (event) => {
          const qtyInput = event.target.closest('[data-dispatch-xlsx-ingredient-qty]');
          if (!qtyInput) return;
          const id = normalizeValue(qtyInput.dataset.dispatchXlsxIngredientQty);
          if (!id || !selectedIngredients[id]) return;
          selectedIngredients[id].qty = normalizeValue(qtyInput.value);
        });
      },
      preConfirm: () => {
        if (isIngredientMode) {
          const selectedList = getSelectedIngredientsList()
            .map((item) => {
              const rawQty = normalizeValue(item.qty);
              return {
                ...item,
                qty: rawQty ? toDispatchXlsxPositiveQty(rawQty) : 0,
                useSourceQty: !rawQty
              };
            })
            .filter((item) => item.id);
          if (!selectedList.length) {
            Swal.showValidationMessage('Seleccioná al menos un ingrediente.');
            return false;
          }
          if (selectedList.some((item) => !item.useSourceQty && Number(item.qty || 0) <= 0)) {
            Swal.showValidationMessage('Completá cantidad mayor a 0 para cada ingrediente seleccionado.');
            return false;
          }
          return {
            targetId: selectedList[0].id,
            ingredientTargets: selectedList,
            customKg: ''
          };
        }
        if (!picked) {
          Swal.showValidationMessage('Seleccioná un destino para continuar.');
          return false;
        }
        const customKgRaw = normalizeValue(document.getElementById('dispatchXlsxMapQty')?.value);
        const customKg = customKgRaw ? toDispatchXlsxPositiveQty(customKgRaw) : 0;
        if (customKgRaw && customKg <= 0) {
          Swal.showValidationMessage('El multiplicador debe ser mayor a 0.');
          return false;
        }
        return {
          targetId: picked,
          ingredientTargets: [],
          customKg
        };
      }
    });
    return result.isConfirmed ? result.value : null;
  };
  const openDispatchXlsxHistory = async () => {
    let range = '';
    let query = '';
    let page = 1;
    const PAGE_SIZE = 10;
    const filterRows = () => {
      const rows = getDispatchXlsxHistory();
      const parsed = parseDispatchRange(range);
      return rows.filter((row) => {
        const createdIso = toIsoDate(Number(row.createdAt || 0));
        if (parsed.from && createdIso < parsed.from) return false;
        if (parsed.to && createdIso > parsed.to) return false;
        if (query && !normalizeLower(`${row.fileName} ${createdIso}`).includes(normalizeLower(query))) return false;
        return true;
      });
    };
    const render = (popup) => {
      const host = popup.querySelector('#dispatchXlsxHistoryHost');
      if (!host) return;
      const rows = filterRows();
      const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
      page = Math.min(Math.max(1, page), pages);
      const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
      const body = pageRows.length ? pageRows.map((row) => `<tr><td>${escapeHtml(row.fileName || '-')}</td><td>${escapeHtml(formatDateTime(row.createdAt))}</td><td>${escapeHtml((Number(row.sizeBytes || 0) / 1024).toFixed(1))} KB</td><td><div class="dispatch-xlsx-history-actions"><sl-button variant="primary" class="inventario-threshold-btn" href="${escapeHtml(row.fileUrl || '#')}" download="${escapeHtml(row.fileName || 'archivo.xlsx')}"><i slot="prefix" class="fa-solid fa-download"></i><span>Descargar</span></sl-button><sl-button size="small" variant="danger" type="button" class="inventario-threshold-btn dispatch-xlsx-history-delete" data-dispatch-xlsx-history-delete="${escapeHtml(row.id || '')}"><span>Eliminar</span></sl-button></div></td></tr>`).join('') : '<tr><td colspan="4" class="text-center">Sin archivos en el período seleccionado.</td></tr>';
      host.innerHTML = `<div class="table-responsive dispatch-xlsx-history-table-wrap"><table class="table recipe-table inventario-bulk-table mb-0"><thead><tr><th>Archivo</th><th>Fecha / hora</th><th>Tamaño</th><th>Acciones</th></tr></thead><tbody>${body}</tbody></table></div><div class="inventario-pagination enhanced"><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-dispatch-xlsx-history-page="prev" ${page <= 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></sl-button><span>Página ${page} de ${pages}</span><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-dispatch-xlsx-history-page="next" ${page >= pages ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></sl-button></div>`;
    };
    await openIosSwal({
      ljModal: true,
      title: 'Historial de Archivos',
      width: 'min(980px,96vw)',
      html: '<div class="dispatch-xlsx-history-filters"><sl-input id="dispatchXlsxHistorySearch" placeholder="Buscar por nombre de archivo"><i slot="prefix" class="fa-solid fa-magnifying-glass"></i></sl-input><input id="dispatchXlsxHistoryRange" class="lj-input" placeholder="Rango de fechas"></div><div id="dispatchXlsxHistoryHost"></div>',
      confirmButtonText: 'Cerrar',
      didOpen: (popup) => {
        render(popup);
        const search = popup.querySelector('#dispatchXlsxHistorySearch');
        const rangeInput = popup.querySelector('#dispatchXlsxHistoryRange');
        search?.addEventListener('input', () => {
          query = normalizeValue(search.value);
          page = 1;
          render(popup);
        });
        if (window.flatpickr && rangeInput) {
          window.flatpickr(rangeInput, {
            locale: window.flatpickr.l10ns?.es || undefined,
            mode: 'range',
            dateFormat: 'Y-m-d',
            altInput: true,
            altFormat: 'd/m/Y',
            allowInput: true,
            disableMobile: true,
            onClose: (selectedDates, _dateStr, instance) => {
              const from = instance.selectedDates[0] ? toIsoDate(instance.selectedDates[0].getTime()) : '';
              const to = instance.selectedDates[1] ? toIsoDate(instance.selectedDates[1].getTime()) : from;
              range = from && to ? `${from} a ${to}` : from;
              page = 1;
              render(popup);
            }
          });
        }
        popup.addEventListener('click', async (event) => {
          const pagerBtn = event.target.closest('[data-dispatch-xlsx-history-page]');
          if (pagerBtn) {
            const action = normalizeValue(pagerBtn.dataset.dispatchXlsxHistoryPage);
            page = action === 'prev' ? page - 1 : page + 1;
            render(popup);
            return;
          }
          const deleteBtn = event.target.closest('[data-dispatch-xlsx-history-delete]');
          if (!deleteBtn) return;
          const id = normalizeValue(deleteBtn.dataset.dispatchXlsxHistoryDelete);
          if (!id) return;
          const ask = await openIosSwal({
            title: 'Eliminar archivo del historial',
            html: '<p>Se quitará el registro del historial, pero no se borrará el archivo físico del storage.</p>',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Eliminar',
            cancelButtonText: 'Cancelar'
          });
          if (!ask.isConfirmed) return;
          const cfg = getDispatchXlsxConfig();
          cfg.importHistory = getDispatchXlsxHistory().filter((row) => normalizeValue(row.id) !== id);
          await persistRepartoStore();
          render(popup);
        });
      }
    });
  };

  const normalizeDispatchXlsxObservation = (value) => {
    const normalized = normalizeValue(value);
    if (!normalized) return '';
    const compact = normalized.replace(/[.\-_,;:]/g, '').trim();
    return compact ? normalized : '';
  };
  const getRandomDispatchVehicleId = () => {
    const vehicles = Object.values(safeObject(state.reparto.vehicles || {}))
      .filter((item) => {
        const status = normalizeLower(item.status || item.state || 'activo');
        if (status && ['inactivo', 'baja', 'anulado'].includes(status)) return false;
        const expiry = normalizeValue(item.expiryDate);
        return !expiry || expiry >= toIsoDate();
      });
    if (!vehicles.length) return '';
    const idx = Math.floor(Math.random() * vehicles.length);
    return normalizeValue(vehicles[idx]?.id);
  };
  const buildDispatchTraceTargets = (dispatchRow = {}) => {
    const list = [];
    const seen = new Set();
    (Array.isArray(dispatchRow.products) ? dispatchRow.products : []).forEach((item) => {
      (Array.isArray(item.allocations) ? item.allocations : []).forEach((allocation) => {
        const traceUrl = normalizeValue(allocation.traceUrl || '');
        const productionId = normalizeValue(allocation.productionId || '');
        const url = traceUrl || (productionId ? getDispatchTraceUrl(productionId) : '');
        if (!url || seen.has(url)) return;
        seen.add(url);
        list.push({ url, label: normalizeValue(allocation.traceLabel || allocation.lotNumber || productionId || item.recipeTitle) || 'Trazabilidad', productTitle: normalizeValue(item.recipeTitle || item.sourceParentLabel || item.sourceProductLabel), parentLabel: normalizeValue(item.sourceParentLabel || item.sourceProductLabel) });
      });
    });
    return list;
  };
  const consumeIngredientForDispatch = ({ ingredientId = '', requestedQty = 0, requestedUnit = 'kilos', dispatchCode = '', dispatchId = '', dispatchDate = toIsoDate(), invoiceNumber = '' } = {}) => {
    state.inventario = safeObject(state.inventario);
    state.inventario.items = safeObject(state.inventario.items);
    const record = safeObject(state.inventario?.items?.[ingredientId]);
    const entries = Array.isArray(record.entries) ? [...record.entries] : [];
    const targetBase = toBase(Number(requestedQty || 0), requestedUnit);
    if (!Number.isFinite(targetBase) || targetBase <= 0) {
      return { consumedQty: 0, forcedQty: 0, allocations: [], qtyKg: 0, unit: requestedUnit };
    }
    let remainingBase = targetBase;
    const allocations = [];
    const sorted = entries.map((item) => ({ ...item })).sort((a, b) => {
      const aExpiry = normalizeValue(a.expiryDate) || '9999-12-31';
      const bExpiry = normalizeValue(b.expiryDate) || '9999-12-31';
      if (aExpiry !== bExpiry) return aExpiry.localeCompare(bExpiry);
      return Number(a.createdAt || 0) - Number(b.createdAt || 0);
    });
    sorted.forEach((entry) => {
      if (remainingBase <= 0.0001) return;
      const entryUnit = normalizeValue(entry.unit || record.stockUnit || requestedUnit || 'kilos');
      const availableQty = getEntryAvailableQty(entry);
      const availableBase = toBase(availableQty, entryUnit);
      if (!Number.isFinite(availableBase) || availableBase <= 0.0001) return;
      const takeBase = Math.min(remainingBase, availableBase);
      const takeQty = Number(fromBase(takeBase, entryUnit).toFixed(4));
      const nextAvailableQty = Number(Math.max(0, availableQty - takeQty).toFixed(4));
      entry.availableQty = nextAvailableQty;
      entry.availableBase = Number(Math.max(0, toBase(nextAvailableQty, entryUnit)).toFixed(6));
      entry.availableKg = Number(Math.max(0, entry.availableBase / 1000).toFixed(4));
      entry.movementHistory = Array.isArray(entry.movementHistory) ? entry.movementHistory : [];
      entry.movementHistory.unshift({
        id: makeId('mov_dispatch_ingredient'),
        type: 'egreso_reparto_domicilio',
        qty: takeQty,
        qtyUnit: entryUnit,
        qtyKg: Number((takeBase / 1000).toFixed(4)),
        createdAt: nowTs(),
        date: dispatchDate,
        reference: dispatchCode || dispatchId,
        sourceId: dispatchId,
        sourceCode: dispatchCode,
        observation: `Reparto a domicilio${invoiceNumber ? ` · Factura ${invoiceNumber}` : ''}`
      });
      entry.productionUsage = Array.isArray(entry.productionUsage) ? entry.productionUsage : [];
      entry.productionUsage.unshift({
        id: makeId('usage_dispatch_home'),
        productionId: `AUTO-EGRESO-${dispatchCode || dispatchId || makeId('dispatch_xlsx')}`,
        producedAt: nowTs(),
        productionDate: dispatchDate,
        expiryDateAtProduction: 'Reparto a domicilio',
        kilosUsed: Number((takeBase / 1000).toFixed(4)),
        usedQty: takeQty,
        usedUnit: entryUnit,
        usedBaseQty: Number(takeBase.toFixed(6)),
        lotNumber: normalizeValue(entry.lotNumber) || normalizeValue(entry.invoiceNumber) || entry.id,
        ingredientLot: normalizeValue(entry.lotNumber) || normalizeValue(entry.invoiceNumber) || entry.id,
        ingredientEntryId: entry.id,
        ingredientId,
        generatedAutomatically: true,
        source: 'dispatch_xlsx_home_delivery',
        type: 'auto_dispatch_home_xlsx'
      });
      allocations.push({
        ingredientId,
        entryId: normalizeValue(entry.id),
        lotNumber: normalizeValue(entry.lotNumber || entry.invoiceNumber || entry.id),
        qtyKg: Number((takeBase / 1000).toFixed(3)),
        qty: takeQty,
        unit: entryUnit,
        expiryDate: normalizeValue(entry.expiryDate),
        traceUrl: normalizeValue(Array.isArray(entry.invoiceImageUrls) ? entry.invoiceImageUrls[0] : entry.invoiceImageUrl),
        traceLabel: normalizeValue(entry.invoiceNumber || entry.lotNumber || entry.id)
      });
      remainingBase = Number(Math.max(0, remainingBase - takeBase).toFixed(6));
    });
    const merged = entries.map((entry) => {
      const match = sorted.find((row) => row.id === entry.id);
      return match ? { ...entry, ...match } : entry;
    });
    const nextStockBase = merged.reduce((acc, entry) => acc + Number(entry.availableBase || toBase(getEntryAvailableQty(entry), normalizeValue(entry.unit || record.stockUnit || requestedUnit || 'kilos')) || 0), 0);
    const nextStockKg = merged.reduce((acc, entry) => acc + Number(entry.availableKg || (toBase(getEntryAvailableQty(entry), normalizeValue(entry.unit || record.stockUnit || requestedUnit || 'kilos')) / 1000) || 0), 0);
    state.inventario.items[ingredientId] = { ...record, entries: merged, stockBase: Number(nextStockBase.toFixed(6)), stockKg: Number(nextStockKg.toFixed(4)) };
    const consumedBase = targetBase - remainingBase;
    const forcedBase = Math.max(0, remainingBase);
    return {
      consumedQty: Number(fromBase(consumedBase, requestedUnit).toFixed(3)),
      forcedQty: Number(fromBase(forcedBase, requestedUnit).toFixed(3)),
      allocations,
      qtyKg: Number((consumedBase / 1000).toFixed(3)),
      unit: requestedUnit
    };
  };
  const resolveDispatchXlsxIngredientExpiredConflict = ({ ingredientId = '', requestedQty = 0, requestedUnit = 'kilos', dispatchDate = toIsoDate(), resolutionType = 'sold_counter', dispatchCode = '', dispatchId = '' } = {}) => {
    const safeIngredientId = normalizeValue(ingredientId);
    if (!safeIngredientId) return { resolvedQty: 0, unresolvedQty: Number(requestedQty || 0) };
    state.inventario = safeObject(state.inventario);
    state.inventario.items = safeObject(state.inventario.items);
    const record = safeObject(state.inventario?.items?.[safeIngredientId]);
    const entries = Array.isArray(record.entries) ? [...record.entries] : [];
    let remainingBase = Number(toBase(Number(requestedQty || 0), requestedUnit) || 0);
    if (remainingBase <= 0.0001) return { resolvedQty: 0, unresolvedQty: 0 };
    const sorted = entries.map((item) => ({ ...item })).sort((a, b) => {
      const aExpiry = normalizeValue(a.expiryDate) || '9999-12-31';
      const bExpiry = normalizeValue(b.expiryDate) || '9999-12-31';
      if (aExpiry !== bExpiry) return aExpiry.localeCompare(bExpiry);
      return Number(a.createdAt || 0) - Number(b.createdAt || 0);
    });
    sorted.forEach((entry) => {
      if (remainingBase <= 0.0001) return;
      const expiryIso = normalizeValue(entry.expiryDate);
      if (!expiryIso || expiryIso >= dispatchDate || isEntryNoPerecedero(entry)) return;
      const entryUnit = normalizeValue(entry.unit || record.stockUnit || requestedUnit || 'kilos');
      const availableQty = getEntryAvailableQty(entry);
      const availableBase = toBase(availableQty, entryUnit);
      if (!Number.isFinite(availableBase) || availableBase <= 0.0001) return;
      const takeBase = Math.min(remainingBase, availableBase);
      const takeQty = Number(fromBase(takeBase, entryUnit).toFixed(4));
      const nextAvailableQty = Number(Math.max(0, availableQty - takeQty).toFixed(4));
      entry.availableQty = nextAvailableQty;
      entry.availableBase = Number(Math.max(0, toBase(nextAvailableQty, entryUnit)).toFixed(6));
      entry.availableKg = Number(Math.max(0, entry.availableBase / 1000).toFixed(4));
      const movementDate = normalizeValue(expiryIso) || dispatchDate;
      const actionTs = mergeIsoDateWithCurrentTimeTs(movementDate);
      entry.expiryResolutions = Array.isArray(entry.expiryResolutions) ? entry.expiryResolutions : [];
      entry.expiryResolutions.unshift({ id: makeId('expiry_resolution_xlsx'), createdAt: actionTs, type: resolutionType, qtyKg: Number((takeBase / 1000).toFixed(4)) });
      entry.productionUsage = Array.isArray(entry.productionUsage) ? entry.productionUsage : [];
      if (resolutionType === 'sold_counter') {
        const movementDate = normalizeValue(expiryIso) || dispatchDate;
        entry.productionUsage.unshift({
          id: makeId('usage_auto_egreso'),
          productionId: `AUTO-EGRESO-${dispatchCode || dispatchId || makeId('dispatch_xlsx')}`,
          producedAt: actionTs,
          productionDate: movementDate,
          expiryDateAtProduction: 'Venta en mostrador',
          kilosUsed: Number((takeBase / 1000).toFixed(4)),
          usedQty: takeQty,
          usedUnit: entryUnit,
          usedBaseQty: Number(takeBase.toFixed(6)),
          lotNumber: normalizeValue(entry.lotNumber) || normalizeValue(entry.invoiceNumber) || entry.id,
          ingredientLot: normalizeValue(entry.lotNumber) || normalizeValue(entry.invoiceNumber) || entry.id,
          ingredientEntryId: entry.id,
          ingredientId: safeIngredientId,
          generatedAutomatically: true,
          source: 'apps_script_auto_egreso',
          type: 'auto_sold_counter'
        });
      }
      entry.movementHistory = Array.isArray(entry.movementHistory) ? entry.movementHistory : [];
      entry.movementHistory.unshift({
        id: makeId('mov_dispatch_xlsx_expired'),
        type: 'resolucion_vencido_reparto_xlsx',
        qty: takeQty,
        qtyUnit: entryUnit,
        qtyKg: Number((takeBase / 1000).toFixed(4)),
        createdAt: actionTs,
        date: movementDate,
        reference: dispatchCode || dispatchId,
        sourceId: dispatchId,
        sourceCode: dispatchCode,
        observation: resolutionType === 'decommissioned' ? 'Lote vencido decomisado' : 'Lote vencido vendido en mostrador'
      });
      if (entry.availableKg <= 0.0001) {
        entry.expiryResolutionStatus = resolutionType;
        entry.status = resolutionType;
        entry.lotStatus = resolutionType === 'decommissioned' ? 'decomisado' : 'sin_trazabilidad';
      }
      remainingBase = Number(Math.max(0, remainingBase - takeBase).toFixed(6));
    });
    const merged = entries.map((entry) => {
      const match = sorted.find((row) => row.id === entry.id);
      return match ? { ...entry, ...match } : entry;
    });
    const nextStockBase = merged.reduce((acc, entry) => acc + Number(entry.availableBase || toBase(getEntryAvailableQty(entry), normalizeValue(entry.unit || record.stockUnit || requestedUnit || 'kilos')) || 0), 0);
    const nextStockKg = merged.reduce((acc, entry) => acc + Number(entry.availableKg || (toBase(getEntryAvailableQty(entry), normalizeValue(entry.unit || record.stockUnit || requestedUnit || 'kilos')) / 1000) || 0), 0);
    state.inventario.items[safeIngredientId] = { ...record, entries: merged, stockBase: Number(nextStockBase.toFixed(6)), stockKg: Number(nextStockKg.toFixed(4)) };
    const unresolvedQty = Number(fromBase(remainingBase, requestedUnit).toFixed(3));
    const resolvedQty = Number(Math.max(0, Number(requestedQty || 0) - unresolvedQty).toFixed(3));
    return { resolvedQty, unresolvedQty };
  };
  const resolveDispatchXlsxRecipeExpiredConflict = async ({ recipeId = '', qtyKg = 0, dispatchDate = toIsoDate(), resolutionType = 'retail_sale' } = {}) => {
    const safeRecipeId = normalizeValue(recipeId);
    let remaining = Number(qtyKg || 0);
    if (!safeRecipeId || remaining <= 0.0001) return { resolvedKg: 0, unresolvedKg: Math.max(0, remaining) };
    const lots = buildRecipeLotsForDispatch(safeRecipeId).filter((lot) => isDispatchLotExpiredForDate(lot, dispatchDate));
    for (const lot of lots) {
      if (remaining <= 0.0001) break;
      const lotAvailable = Number(lot.availableKg || 0);
      if (lotAvailable <= 0.0001) continue;
      const takeKg = Math.min(remaining, lotAvailable);
      await registerDispatchExpiredResolution({
        recipeId: safeRecipeId,
        lotNumber: normalizeValue(lot.lotNumber),
        productionId: normalizeValue(lot.productionId),
        qtyKg: Number(takeKg.toFixed(3)),
        expiryDate: normalizeValue(lot.expiryDate),
        resolutionType,
        dispatchDate
      });
      remaining = Number(Math.max(0, remaining - takeKg).toFixed(3));
    }
    return { resolvedKg: Number((Number(qtyKg || 0) - remaining).toFixed(3)), unresolvedKg: Number(remaining.toFixed(3)) };
  };
  const recomputeDispatchXlsxDraftRows = (draft) => {
    if (!draft || !Array.isArray(draft.rows)) return;
    draft.rows.forEach((row) => {
      const meta = resolveDispatchXlsxProductMeta(row.sourceProduct, row.sourceQty, { dispatchDateIso: row.invoiceDate });
      row.mappedTargetId = meta.targetId;
      row.mappedTargetTitle = meta.targetTitle;
      row.mappedQty = meta.mappedQty;
      row.mappedHasStock = meta.hasStock;
      row.mappedAvailableKg = meta.availableKg;
      row.mappedAvailableUnit = meta.availableUnit || row.mappedAvailableUnit || 'kg';
      row.mappedExpiredQty = Number(meta.expiredQty || 0);
      row.mappedFutureQty = Number(meta.futureQty || 0);
      row.mappedNextAvailableDate = normalizeValue(meta.nextAvailableDate);
      row.mappedStockWindows = Array.isArray(meta.stockWindows) ? meta.stockWindows : [];
      row.mappedType = normalizeValue(meta.rule.targetType) || row.mappedType || '';
      row.useCustomKg = Boolean(meta.rule.useCustomKg);
      row.mappingMultiplier = Number(meta.multiplier || 0);
      row.mappingMultiplierFromRule = Boolean(meta.multiplierFromRule);
      row.mappedIngredients = Array.isArray(meta.ingredientBreakdown) ? meta.ingredientBreakdown : [];
      row.conflictResolutions = safeObject(row.conflictResolutions);
      row.productConflictResolution = normalizeValue(row.productConflictResolution);
      row.disabled = meta.disabled;
    });
  };
  const getDispatchXlsxRowsNeedingDateFix = (draft) => {
    if (!draft || !Array.isArray(draft.rows)) return [];
    return draft.rows.filter((row) => getDispatchXlsxDateFixMeta(row).hasFix);
  };
  const applyDispatchXlsxSuggestedDates = (draft, rowIds = []) => {
    if (!draft || !Array.isArray(draft.rows)) return 0;
    const allowedIds = new Set((Array.isArray(rowIds) ? rowIds : []).map((item) => normalizeValue(item)).filter(Boolean));
    let changed = 0;
    for (let iteration = 0; iteration < 6; iteration += 1) {
      recomputeDispatchXlsxDraftRows(draft);
      const pendingRows = getDispatchXlsxRowsNeedingDateFix(draft).filter((row) => !allowedIds.size || allowedIds.has(normalizeValue(row.id)));
      if (!pendingRows.length) break;
      let iterationChanged = 0;
      pendingRows.forEach((row) => {
        const fixMeta = getDispatchXlsxDateFixMeta(row);
        const nextDate = normalizeDispatchDateToken(fixMeta.suggestedDate || row.mappedNextAvailableDate);
        if (!nextDate || normalizeDispatchDateToken(row.invoiceDate) === nextDate) return;
        row.invoiceDate = nextDate;
        changed += 1;
        iterationChanged += 1;
      });
      if (!iterationChanged) break;
    }
    recomputeDispatchXlsxDraftRows(draft);
    return changed;
  };
  const buildDispatchXlsxResolutionPreview = (draft) => {
    const result = {
      ingredient: {},
      product: {}
    };
    if (!draft || !Array.isArray(draft.rows)) return result;

    const ingredientExpiredTotal = {};
    const productExpiredTotal = {};

    draft.rows.forEach((row) => {
      if (row.disabled || !normalizeValue(row.mappedTargetId)) return;
      const effectiveDate = normalizeDispatchDateToken(row.invoiceDate) || toIsoDate();
      const mappedIngredients = Array.isArray(row.mappedIngredients) ? row.mappedIngredients : [];
      if (mappedIngredients.length) {
        mappedIngredients.forEach((item) => {
          const ingredientId = normalizeValue(item.id);
          if (!ingredientId || ingredientExpiredTotal[ingredientId] !== undefined) return;
          ingredientExpiredTotal[ingredientId] = Number(getDispatchXlsxIngredientStockMeta(ingredientId, effectiveDate).expired || 0);
        });
        return;
      }
      const recipeId = normalizeValue(row.mappedTargetId);
      if (!recipeId || productExpiredTotal[recipeId] !== undefined) return;
      productExpiredTotal[recipeId] = Number(getDispatchXlsxRecipeStockMeta(recipeId, effectiveDate).expired || 0);
    });

    const ingredientConsumedBySelection = {};
    const productConsumedBySelection = {};
    Object.keys(ingredientExpiredTotal).forEach((id) => { ingredientConsumedBySelection[id] = 0; });
    Object.keys(productExpiredTotal).forEach((id) => { productConsumedBySelection[id] = 0; });

    draft.rows.forEach((row) => {
      if (row.disabled || !normalizeValue(row.mappedTargetId)) return;
      const rowId = normalizeValue(row.id);
      const mappedIngredients = Array.isArray(row.mappedIngredients) ? row.mappedIngredients : [];
      if (mappedIngredients.length) {
        result.ingredient[rowId] = result.ingredient[rowId] || {};
        mappedIngredients.forEach((item) => {
          const ingredientId = normalizeValue(item.id);
          if (!ingredientId) return;
          const requested = Number(item.qty || 0);
          const available = Number(item.available || 0);
          const missing = Math.max(0, requested - available);
          const totalExpired = Number(ingredientExpiredTotal[ingredientId] || 0);
          const consumed = Number(ingredientConsumedBySelection[ingredientId] || 0);
          const before = Number(Math.max(0, totalExpired - consumed).toFixed(4));
          const chosen = normalizeValue(row.conflictResolutions?.[ingredientId]?.type);
          const covered = chosen ? Math.min(missing, before) : 0;
          if (chosen) ingredientConsumedBySelection[ingredientId] = Number((consumed + covered).toFixed(4));
          result.ingredient[rowId][ingredientId] = { expiredAvailable: before, covered };
        });
        return;
      }
      const recipeId = normalizeValue(row.mappedTargetId);
      if (!recipeId) return;
      const requestedKg = Number(row.mappedQty || row.sourceQty || 0);
      const availableKg = Number(row.mappedAvailableKg || 0);
      const missingKg = Math.max(0, requestedKg - availableKg);
      const totalExpired = Number(productExpiredTotal[recipeId] || 0);
      const consumed = Number(productConsumedBySelection[recipeId] || 0);
      const before = Number(Math.max(0, totalExpired - consumed).toFixed(4));
      const chosen = normalizeValue(row.productConflictResolution);
      const covered = chosen ? Math.min(missingKg, before) : 0;
      if (chosen) productConsumedBySelection[recipeId] = Number((consumed + covered).toFixed(4));
      result.product[rowId] = { expiredAvailable: before, covered };
    });
    return result;
  };
  const processDispatchXlsxRows = async () => {
    const draft = state.dispatchXlsxDraft;
    recomputeDispatchXlsxDraftRows(draft);
    const resolutionPreview = buildDispatchXlsxResolutionPreview(draft);
    draft.vehicleId = normalizeValue(nodes.dispatchView?.querySelector('#dispatchXlsxVehicleSelect')?.value || draft.vehicleId);
    draft.managers = [...(nodes.dispatchView?.querySelectorAll('sl-checkbox[data-dispatch-xlsx-manager]') || [])]
      .filter((n) => n.checked)
      .map((n) => normalizeValue(n.dataset.dispatchXlsxManager || n.value))
      .filter(Boolean);
    if (!draft.vehicleId) {
      await openIosSwal({ title: 'Vehículo requerido', html: '<p>Seleccioná o creá una UTA/URA para continuar.</p>', icon: 'warning' });
      return;
    }
    if (!draft.managers.length) {
      await openIosSwal({ title: 'Responsable requerido', html: '<p>Seleccioná al menos un responsable para procesar el XLSX.</p>', icon: 'warning' });
      return;
    }
    const activeRows = (Array.isArray(draft?.rows) ? draft.rows : []).filter((row) => !row.disabled);
    const invalidQtyRows = activeRows.filter((row) => !isDispatchXlsxRowQtyValid(row));
    if (invalidQtyRows.length) {
      await openIosSwal({ title: 'Cantidad inválida', html: '<p>Hay filas activas con cantidad 0 o inválida. Corregí la relación o deshabilitá esas filas antes de procesar.</p>', icon: 'warning' });
      return;
    }
    const missingTargetRows = activeRows.filter((row) => !normalizeValue(row.mappedTargetId));
    if (missingTargetRows.length) {
      await openIosSwal({ title: 'Filas sin relación', html: '<p>Hay filas activas sin producto relacionado. Relacionalas o deshabilitalas antes de procesar.</p>', icon: 'warning' });
      return;
    }
    const rows = activeRows.filter((row) => normalizeValue(row.mappedTargetId));
    if (!rows.length) {
      await openIosSwal({ title: 'Sin filas activas', html: '<p>No hay filas listas para procesar.</p>', icon: 'warning' });
      return;
    }
    Swal.fire({ title: 'Procesando ingresos...', html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Procesando"></sl-spinner></div>', allowOutsideClick: false, showConfirmButton: false, customClass: { popup: 'ios-alert produccion-loading-alert' } });
    try {
      const touchedInventoryIds = new Set();
      const ingredientRowsToLoad = [...new Set(rows.flatMap((row) =>
        (Array.isArray(row.mappedIngredients) ? row.mappedIngredients : [])
          .map((item) => normalizeValue(item.id))
          .filter(Boolean)))];
      await ensureInventoryDetailsForIds(ingredientRowsToLoad, { force: true, strict: true });
      const xlsxInventoryBaseline = captureInventoryBaseline(ingredientRowsToLoad);
      const byDispatch = {};
      rows.forEach((row) => {
        const key = `${normalizeValue(row.invoiceDate || toIsoDate())}__${normalizeValue(row.invoiceNumber)}__${normalizeValue(row.clientId || row.clientName)}`;
        byDispatch[key] = byDispatch[key] || [];
        byDispatch[key].push(row);
      });
      const dispatchDateNow = nowTs();
      for (const groupRows of Object.values(byDispatch)) {
        const first = groupRows[0] || {};
        const dispatchDate = normalizeDispatchDateToken(first.invoiceDate) || toIsoDate();
        const dayToken = formatIsoToDmyCompact(dispatchDate);
        const seq = Number(state.reparto.sequenceByDate?.[dayToken] || 0) + 1;
        state.reparto.sequenceByDate[dayToken] = seq;
        const code = `REP-LJ-${dayToken}-${String(seq).padStart(3, '0')}`;
        const repartoId = makeId('reparto_xlsx');
        const vehicleId = normalizeValue(draft.vehicleId) || getRandomDispatchVehicleId();
        const client = getDispatchClient(first.clientId);
        const clientAddress = normalizeValue(client.address);
        const comments = [...new Set(groupRows.map((row) => normalizeDispatchXlsxObservation(row.observation)).filter(Boolean))];
        const products = [];
        for (const row of groupRows) {
          if (normalizeValue(row.mappedType) === 'ingredient' && Array.isArray(row.mappedIngredients) && row.mappedIngredients.length) {
            row.mappedIngredients.forEach((mappedItem) => {
              const ingredientId = normalizeValue(mappedItem.id);
              if (!ingredientId) return;
              touchedInventoryIds.add(ingredientId);
              const rowPreview = safeObject(resolutionPreview.ingredient?.[normalizeValue(row.id)]?.[ingredientId]);
              const requestedQty = Number(mappedItem.qty || 0);
              const availableQty = Number(mappedItem.available || 0);
              const missingQty = Math.max(0, requestedQty - availableQty);
              const expiredForRow = Number(rowPreview.expiredAvailable || 0);
              if (missingQty > 0.0001 && expiredForRow > 0.0001) {
                const chosen = normalizeValue(row.conflictResolutions?.[ingredientId]?.type);
                if (!chosen) {
                  throw new Error(`conflict_pending_ingredient:${row.id}:${ingredientId}`);
                }
                resolveDispatchXlsxIngredientExpiredConflict({
                  ingredientId,
                  requestedQty: Math.min(missingQty, expiredForRow),
                  requestedUnit: normalizeValue(mappedItem.unit || 'kilos'),
                  dispatchDate,
                  resolutionType: chosen,
                  dispatchCode: code,
                  dispatchId: repartoId
                });
              }
              const ingredient = safeObject(state.ingredientes?.[ingredientId]);
              const consumeResult = consumeIngredientForDispatch({
                ingredientId,
                requestedQty,
                requestedUnit: normalizeValue(mappedItem.unit || getDispatchXlsxIngredientStockMeta(ingredientId).unit || 'kilos'),
                dispatchCode: code,
                dispatchId: repartoId,
                dispatchDate,
                invoiceNumber: normalizeValue(row.invoiceNumber)
              });
              const itemAlloc = [...consumeResult.allocations];
              if (consumeResult.forcedQty > 0.0001) {
                itemAlloc.push({ lotNumber: normalizeValue(row.invoiceNumber) || 'Sin trazabilidad', qtyKg: Number((toBase(consumeResult.forcedQty, consumeResult.unit) / 1000).toFixed(3)), qty: consumeResult.forcedQty, unit: consumeResult.unit, expiryDate: '', productionId: '', forced: true, traceUrl: '' });
              }
              products.push({ recipeId: ingredientId, recipeTitle: normalizeValue(ingredient.name || ingredient.title || row.sourceProduct), recipeImageUrl: normalizeValue(ingredient.imageUrl), qtyKg: Number((toBase(Number(mappedItem.qty || 0), consumeResult.unit) / 1000).toFixed(3)), qty: Number(mappedItem.qty || 0), qtyUnit: normalizeValue(consumeResult.unit || mappedItem.unit || 'kilos'), allocations: itemAlloc, sourceType: 'ingredient', sourceRowId: normalizeValue(row.id), sourceParentLabel: normalizeValue(row.sourceProduct), sourceInvoiceNumber: normalizeValue(row.invoiceNumber) });
            });
            continue;
          }
          const recipeId = normalizeValue(row.mappedTargetId);
          const recipe = safeObject(state.recetas?.[recipeId]);
          const qtyKg = Number(row.mappedQty || row.sourceQty || 0);
          const stockMeta = getDispatchXlsxRecipeStockMeta(recipeId, dispatchDate);
          const missingKg = Math.max(0, qtyKg - Number(stockMeta.available || 0));
          const rowProductPreview = safeObject(resolutionPreview.product?.[normalizeValue(row.id)]);
          const expiredForRow = Number(rowProductPreview.expiredAvailable || 0);
          if (missingKg > 0.0001 && expiredForRow > 0.0001) {
            const chosen = normalizeValue(row.productConflictResolution);
            if (!chosen) {
              throw new Error(`conflict_pending_product:${row.id}:${recipeId}`);
            }
            await resolveDispatchXlsxRecipeExpiredConflict({
              recipeId,
              qtyKg: Math.min(missingKg, expiredForRow),
              dispatchDate,
              resolutionType: chosen === 'decommissioned' ? 'decommissioned' : 'retail_sale'
            });
          }
          const allocated = allocateDispatchLots(recipeId, qtyKg, dispatchDate);
          if (!allocated.hasStock && Array.isArray(allocated.futureLots) && allocated.futureLots.length) {
            throw new Error(`future_block_product:${row.id}:${recipeId}`);
          }
          const allocs = [...allocated.allocations];
          if (allocated.missingKg > 0.0001) {
            allocs.push({ lotNumber: normalizeValue(row.invoiceNumber) || 'Sin trazabilidad', qtyKg: Number(allocated.missingKg.toFixed(3)), expiryDate: '', productionId: '', forced: true, traceUrl: '' });
          }
          products.push({ recipeId, recipeTitle: normalizeValue(recipe.title || row.sourceProduct), recipeImageUrl: normalizeValue(recipe.imageUrl), qtyKg: Number(qtyKg.toFixed(3)), qty: Number(qtyKg.toFixed(3)), qtyUnit: 'kilos', allocations: allocs, sourceType: 'production', sourceRowId: normalizeValue(row.id), sourceParentLabel: normalizeValue(row.sourceProduct), sourceInvoiceNumber: normalizeValue(row.invoiceNumber) });
          appendRecipeMovement(recipeId, { id: `egr_${repartoId}_${recipeId}_${makeId('mv')}`, type: 'egreso', qtyKg: Number(qtyKg.toFixed(3)), at: dispatchDateNow, sourceId: repartoId, sourceCode: code, label: 'Reparto a domicilio', date: dispatchDate, nonTraceable: allocated.missingKg > 0.0001 });
        }
        state.reparto.registros[repartoId] = {
          id: repartoId,
          code,
          dispatchDate,
          clientId: normalizeValue(first.clientId),
          vehicleId,
          managers: [...draft.managers],
          managerProfiles: draft.managers.map((userId) => {
            const user = safeObject(state.users?.[userId]);
            return {
              id: userId,
              name: normalizeValue(user.fullName || user.email || userId),
              role: getDispatchUserRole(user)
            };
          }),
          comments,
          proofs: [],
          importedFromXlsx: true,
          importedInvoice: normalizeValue(first.invoiceNumber),
          clientSnapshot: { id: normalizeValue(first.clientId), name: normalizeValue(first.clientName || client.name), doc: normalizeValue(first.clientDoc || client.doc), address: clientAddress, city: normalizeValue(client.city || ''), province: normalizeValue(client.province || ''), country: normalizeValue(client.country || 'Argentina') },
          products,
          createdAt: dispatchDateNow,
          createdBy: getCurrentUserLabel()
        };
      }
      await writeInventoryRecords(state.inventario, [...touchedInventoryIds], { baseline: xlsxInventoryBaseline });
      await persistRepartoStore();
      Swal.close();
      state.dispatchXlsxDraft = buildDispatchXlsxDraft();
      renderDispatchMain();
      await openIosSwal({ title: 'Importación procesada', html: '<p>Se generaron los repartos con la lógica de trazabilidad disponible y faltantes forzados sin trazabilidad.</p>', icon: 'success' });
    } catch (error) {
      await discardUnsavedDispatchChanges();
      Swal.close();
      const errText = normalizeValue(error?.message);
      if (errText.startsWith('conflict_pending_ingredient')) {
        await openIosSwal({ title: 'Conflicto pendiente', html: '<p>Tenés ingredientes con faltantes por vencimiento sin resolver. Usá "Resolver conflicto" antes de procesar.</p>', icon: 'warning' });
        return;
      }
      if (errText.startsWith('conflict_pending_product')) {
        await openIosSwal({ title: 'Conflicto pendiente', html: '<p>Tenés productos con faltantes por vencimiento sin resolver. Usá "Resolver conflicto" antes de procesar.</p>', icon: 'warning' });
        return;
      }
      if (errText.startsWith('future_block_product')) {
        await openIosSwal({ title: 'Fecha de reparto no válida', html: '<p>Hay stock relacionado, pero la fecha de reparto es anterior a la elaboración de una producción. Cambiá la fecha con el calendario en la fila del XLSX y volvé a procesar.</p>', icon: 'warning' });
        return;
      }
      await openIosSwal({ title: 'No se pudo procesar', html: '<p>Ocurrió un error al procesar el XLSX.</p>', icon: 'error' });
    }
  };
  // El proceso del XLSX descuenta inventario y arma repartos en memoria fila por fila: si se corta a mitad (conflicto o
  // error) esos cambios quedaban y los escribía el siguiente guardado. Se vuelve a leer todo desde la base.
  const discardUnsavedDispatchChanges = async () => {
    try {
      ['/inventario', '/inventario_index', REPARTO_PATH, '/reparto_index'].forEach((path) => window.dbLaJamoneraRest.clearCache?.(path));
      await refreshData({ silent: true });
    } catch (error) {
      console.warn('[Producción] No se pudo recargar el estado después del error.', error);
    }
  };
  const resolveDispatchXlsxConflictsNow = async ({ draft, rowId = '', conflictType = 'ingredient', ingredientId = '', resolutionType = 'sold_counter' } = {}) => {
    if (!draft || !Array.isArray(draft.rows)) return;
    recomputeDispatchXlsxDraftRows(draft);
    Swal.fire({
      title: 'Resolviendo conflictos...',
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Resolviendo"></sl-spinner></div>',
      allowOutsideClick: false,
      showConfirmButton: false,
      customClass: { popup: 'ios-alert produccion-loading-alert' }
    });
    try {
      let resolvedCount = 0;
      const touchedInventoryIds = new Set();
      const safeRowId = normalizeValue(rowId);
      const rows = draft.rows.filter((row) => normalizeValue(row.id) === safeRowId && !row.disabled && normalizeValue(row.mappedTargetId));
      const conflictIngredientIds = rows.flatMap((row) =>
        (Array.isArray(row.mappedIngredients) ? row.mappedIngredients : [])
          .map((item) => normalizeValue(item.id))
          .filter(Boolean));
      await ensureInventoryDetailsForIds(conflictIngredientIds, { force: true, strict: true });
      const conflictInventoryBaseline = captureInventoryBaseline(conflictIngredientIds);
      for (const row of rows) {
        const dispatchDate = normalizeDispatchDateToken(row.invoiceDate) || toIsoDate();
        const mappedIngredients = Array.isArray(row.mappedIngredients) ? row.mappedIngredients : [];
        if (conflictType === 'ingredient') {
          if (!mappedIngredients.length) continue;
          for (const item of mappedIngredients) {
            const currentIngredientId = normalizeValue(item.id);
            if (!currentIngredientId || (normalizeValue(ingredientId) && currentIngredientId !== normalizeValue(ingredientId))) continue;
            touchedInventoryIds.add(currentIngredientId);
            const requestedQty = Number(item.qty || 0);
            const stockMeta = getDispatchXlsxIngredientStockMeta(currentIngredientId, dispatchDate);
            const availableQty = Number(stockMeta.available || 0);
            const expiredQty = Number(stockMeta.expired || 0);
            const missingQty = Math.max(0, requestedQty - availableQty);
            const qtyToResolve = Math.min(missingQty, expiredQty);
            if (qtyToResolve <= 0.0001) continue;
            row.conflictResolutions = safeObject(row.conflictResolutions);
            row.conflictResolutions[currentIngredientId] = { type: resolutionType, at: nowTs() };
            const result = resolveDispatchXlsxIngredientExpiredConflict({
              ingredientId: currentIngredientId,
              requestedQty: qtyToResolve,
              requestedUnit: normalizeValue(item.unit || 'kilos'),
              dispatchDate,
              resolutionType
            });
            if (Number(result?.resolvedQty || 0) > 0.0001) {
              resolvedCount += 1;
            }
          }
          continue;
        }

        if (mappedIngredients.length) continue;
        const recipeId = normalizeValue(row.mappedTargetId);
        if (!recipeId) continue;
        const qtyKg = Number(row.mappedQty || row.sourceQty || 0);
        const stockMeta = getDispatchXlsxRecipeStockMeta(recipeId, dispatchDate);
        const missingKg = Math.max(0, qtyKg - Number(stockMeta.available || 0));
        const expiredKg = Number(stockMeta.expired || 0);
        const qtyToResolve = Math.min(missingKg, expiredKg);
        if (qtyToResolve <= 0.0001) continue;
        row.productConflictResolution = resolutionType;
        const result = await resolveDispatchXlsxRecipeExpiredConflict({
          recipeId,
          qtyKg: qtyToResolve,
          dispatchDate,
          resolutionType: resolutionType === 'decommissioned' ? 'decommissioned' : 'retail_sale'
        });
        if (Number(result?.resolvedKg || 0) > 0.0001) {
          resolvedCount += 1;
        }
      }

      if (resolvedCount > 0) {
        await writeInventoryRecords(state.inventario, [...touchedInventoryIds], { baseline: conflictInventoryBaseline });
        await persistRepartoStore();
      }
      recomputeDispatchXlsxDraftRows(draft);
      renderDispatchXlsxCreate(draft);
      Swal.close();
      await openIosSwal({
        title: 'Conflicto resuelto',
        html: `<p>Resolución aplicada en <strong>${resolvedCount}</strong> fila(s). Recalculamos la previsualización del XLSX.</p>`,
        icon: 'success'
      });
    } catch (error) {
      await discardUnsavedDispatchChanges();
      Swal.close();
      await openIosSwal({ title: 'No se pudo resolver', html: '<p>Ocurrió un error al resolver el conflicto de vencido.</p>', icon: 'error' });
    }
  };
  const renderDispatchXlsxCreate = (draft) => {
    if (!nodes.dispatchView) return;
    state.dispatchCreateMode = false;
    state.dispatchXlsxMode = true;
    recomputeDispatchXlsxDraftRows(draft);
    const resolutionPreview = buildDispatchXlsxResolutionPreview(draft);
    const rows = Array.isArray(draft.rows) ? draft.rows : [];
    const rowsNeedingDateFix = getDispatchXlsxRowsNeedingDateFix(draft);
    const rowsNeedingDateFixIds = new Set(rowsNeedingDateFix.map((row) => normalizeValue(row.id)).filter(Boolean));
    const readyToProcess = rows.length > 0 && rows.every((row) => row.disabled || (normalizeValue(row.mappedTargetId) && isDispatchXlsxRowQtyValid(row)));
    const unrelatedRows = rows.filter((r) => !normalizeValue(r.mappedTargetId) && !r.disabled);
    const conflictRows = rows.filter((row) => {
      if (!row || row.disabled) return false;
      if (!normalizeValue(row.mappedTargetId)) return true;
      if (!isDispatchXlsxRowQtyValid(row)) return true;
      if (rowsNeedingDateFixIds.has(normalizeValue(row.id))) return true;
      const mappedIngredients = Array.isArray(row.mappedIngredients) ? row.mappedIngredients : [];
      if (mappedIngredients.length) {
        return mappedIngredients.some((item) => Number(item?.qty || 0) - Number(item?.available || 0) > 0.0001);
      }
      return Number(row.mappedQty || 0) - Number(row.mappedAvailableKg || 0) > 0.0001;
    });
    const isFilteringUnrelated = state.dispatchXlsxFilter === 'unrelated_only';
    const visibleRows = isFilteringUnrelated ? conflictRows : rows;
    const xlsxPageSize = state.dispatchXlsxPageSize || 25;
    const xlsxTotalPages = Math.max(1, Math.ceil(visibleRows.length / xlsxPageSize));
    state.dispatchXlsxPage = Math.min(Math.max(1, state.dispatchXlsxPage || 1), xlsxTotalPages);
    const xlsxPageStart = (state.dispatchXlsxPage - 1) * xlsxPageSize;
    const xlsxPageSlice = visibleRows.slice(xlsxPageStart, xlsxPageStart + xlsxPageSize);
    const xlsxPageRangeFrom = visibleRows.length ? xlsxPageStart + 1 : 0;
    const xlsxPageRangeTo = Math.min(xlsxPageStart + xlsxPageSize, visibleRows.length);
    const formatMissingDispatchXlsxParts = (parts = []) => {
      const clean = parts.filter(Boolean);
      if (!clean.length) return '';
      if (clean.length === 1) return clean[0];
      if (clean.length === 2) return `${clean[0]} y ${clean[1]}`;
      return `${clean.slice(0, -1).join(', ')} y ${clean[clean.length - 1]}`;
    };
    const formatDispatchXlsxQtyWithUnit = (qty, unit) => {
      const amount = Number(qty || 0);
      const safeUnit = normalizeValue(unit || 'unidades');
      const singularMap = { kilos: 'kilo', kilo: 'kilo', unidades: 'unidad', unidad: 'unidad' };
      const pluralMap = { kilo: 'kilos', kilos: 'kilos', unidad: 'unidades', unidades: 'unidades' };
      const abs = Math.abs(amount);
      const isSingular = abs > 0.0001 && abs < 1.0001;
      if (singularMap[safeUnit] || pluralMap[safeUnit]) {
        const unitLabel = isSingular ? (singularMap[safeUnit] || safeUnit) : (pluralMap[safeUnit] || safeUnit);
        return `${amount.toFixed(2)} ${unitLabel}`;
      }
      return `${amount.toFixed(2)} ${safeUnit}`;
    };
    const body = xlsxPageSlice.length ? xlsxPageSlice.map((row) => {
      const mappedIngredients = Array.isArray(row.mappedIngredients) ? row.mappedIngredients : [];
      const rowQtyValid = isDispatchXlsxRowQtyValid(row);
      const getResolvedMissingQty = (item) => {
        const requested = Number(item?.qty || 0);
        const available = Number(item?.available || 0);
        return Number(Math.max(0, requested - available).toFixed(4));
      };
      const ingredientHasPendingConflict = (item) => getResolvedMissingQty(item) > 0.0001;
      const hasAnyIngredientPendingConflict = mappedIngredients.some((item) => ingredientHasPendingConflict(item));
      const productMissingQty = Math.max(0, Number(row.mappedQty || 0) - Number(row.mappedAvailableKg || 0));
      const productConflictResolutionType = normalizeValue(row.productConflictResolution);
      const rowProductPreview = safeObject(resolutionPreview.product?.[normalizeValue(row.id)]);
      const resolvedProductMissingQty = Number(productMissingQty.toFixed(4));
      const rowHasStock = mappedIngredients.length
        ? rowQtyValid && !hasAnyIngredientPendingConflict
        : rowQtyValid && resolvedProductMissingQty <= 0.0001;
      const stockUnit = normalizeValue(row.mappedAvailableUnit || (mappedIngredients[0]?.unit) || (normalizeValue(row.mappedType) === 'ingredient' ? 'unidades' : 'kg'));
      const availableQty = Number(row.mappedAvailableKg || 0);
      const qtyClass = !rowQtyValid
        ? 'is-danger'
        : rowHasStock
        ? 'is-ok'
        : (!mappedIngredients.length && availableQty > 0.0001 ? 'is-warning' : 'is-danger');
      const expiredQty = Number(row.mappedExpiredQty || 0);
      const futureQty = Number(row.mappedFutureQty || 0);
      const nextAvailableDate = normalizeValue(row.mappedNextAvailableDate);
      const dateFixMeta = getDispatchXlsxDateFixMeta(row);
      const showFutureDateAlert = !mappedIngredients.length
        && (Number(row.mappedQty || 0) - Number(row.mappedAvailableKg || 0) > 0.0001)
        && futureQty > 0.0001
        && Boolean(nextAvailableDate);
      const multiplierLabel = row.mappingMultiplierFromRule
        ? Number(row.mappingMultiplier || 0).toFixed(2)
        : (Number(row.sourceQty || 0) > 0 ? Number(row.sourceQty || 0).toFixed(2) : '1.00');
      const qtyMap = row.mappedTargetTitle
        ? (mappedIngredients.length
          ? `<span class="dispatch-xlsx-qty-main">${multiplierLabel} → <span class="dispatch-xlsx-mapped-kg ${qtyClass}">${mappedIngredients.map((item) => {
            const requested = Number(item.qty || 0);
            const available = Number(item.available || 0);
            const missing = getResolvedMissingQty(item);
            const hasExpiredConflict = Number(item.expired || 0) > 0.0001 && missing > 0.0001;
            const toneClass = missing <= 0.0001
              ? 'is-ok'
              : (hasExpiredConflict ? 'is-danger' : (Number(item.expired || 0) <= 0.0001 && available > 0.0001 ? 'is-warning' : 'is-danger'));
            return `<span class="dispatch-xlsx-mapped-kg ${toneClass}">${escapeHtml(formatDispatchXlsxQtyWithUnit(requested, item.unit || 'u'))}</span>`;
          }).join(' + ')}</span></span>`
          : `<span class="dispatch-xlsx-qty-main">${multiplierLabel} → <span class="dispatch-xlsx-mapped-kg ${qtyClass}">${escapeHtml(formatDispatchXlsxQtyWithUnit(Number(row.mappedQty || 0), stockUnit))}</span></span>`)
        : escapeHtml(formatDispatchXlsxQtyWithUnit(Number(row.sourceQty || 0), stockUnit));
      const relationMeta = row.mappedTargetTitle
        ? `<small class="dispatch-xlsx-map-link"><i class="fa-solid fa-link" aria-hidden="true"></i>${escapeHtml(capitalize(row.mappedTargetTitle))}</small>`
        : '';
      const ingredientDetail = mappedIngredients.length
        ? `<div class="dispatch-xlsx-ingredient-breakdown">${mappedIngredients.map((item) => {
          const missingQty = getResolvedMissingQty(item);
          const hasConflict = missingQty > 0.0001;
          const resolutionType = normalizeValue(row.conflictResolutions?.[item.id]?.type);
          const resolutionBadge = resolutionType
            ? `<span class="dispatch-xlsx-conflict-badge ${resolutionType === 'decommissioned' ? 'is-decommissioned' : 'is-sold'}">${resolutionType === 'decommissioned' ? 'Decomisado' : 'Vendido mostrador'}</span>`
            : '';
          const itemPreview = safeObject(resolutionPreview.ingredient?.[normalizeValue(row.id)]?.[normalizeValue(item.id)]);
          const hasExpiredForConflict = (Number.isFinite(Number(itemPreview.expiredAvailable)) ? Number(itemPreview.expiredAvailable) : Number(item.expired || 0)) > 0.0001;
          const showResolveBtn = (hasConflict && hasExpiredForConflict) || Boolean(resolutionType);
          const resolveBtn = showResolveBtn
            ? `<sl-button variant="${resolutionType ? 'default' : 'danger'}" size="small" type="button" class="dispatch-xlsx-conflict-btn" data-dispatch-xlsx-resolve-conflict="ingredient" data-dispatch-xlsx-row="${escapeHtml(row.id)}" data-dispatch-xlsx-ingredient="${escapeHtml(item.id)}">${resolutionType ? 'Cambiar elección' : 'Resolver conflicto'}</sl-button>`
            : '';
          const toneClass = hasConflict
            ? ((Number(item.expired || 0) > 0.0001) ? 'is-danger' : (Number(item.available || 0) > 0.0001 ? 'is-warning' : 'is-danger'))
            : 'is-ok';
          const showExpiredPart = !resolutionType && (Number.isFinite(Number(itemPreview.expiredAvailable)) ? Number(itemPreview.expiredAvailable) : Number(item.expired || 0)) > 0;
          const showMissingPart = !resolutionType && hasConflict;
          return `<div class="dispatch-xlsx-ingredient-item"><small class="dispatch-xlsx-ingredient-line ${toneClass}">• ${escapeHtml(item.title)}: <strong>${escapeHtml(formatDispatchXlsxQtyWithUnit(Number(item.qty || 0), item.unit || 'u'))}</strong> · Disp.: <strong>${escapeHtml(formatDispatchXlsxQtyWithUnit(Number(item.available || 0), item.unit || 'u'))}</strong>${showExpiredPart ? ` · <span class="dispatch-xlsx-expired-part">${escapeHtml(formatDispatchXlsxQtyWithUnit((Number.isFinite(Number(itemPreview.expiredAvailable)) ? Number(itemPreview.expiredAvailable) : Number(item.expired || 0)), item.unit || 'u'))} vencidas</span>` : ''}${showMissingPart ? ` · <strong>Faltan ${escapeHtml(formatDispatchXlsxQtyWithUnit(missingQty, item.unit || 'u'))}</strong>` : ''}</small>${(resolutionBadge || resolveBtn) ? `<div class="dispatch-xlsx-conflict-actions">${resolutionBadge}${resolveBtn}</div>` : ''}</div>`;
        }).join('')}</div>`
        : '';
      let stockLine = row.mappedTargetTitle
        ? (() => {
          const base = mappedIngredients.length
            ? (rowHasStock
              ? 'Stock utilizable completo.'
              : '')
            : `${rowHasStock ? 'Stock utilizable:' : 'Stock utilizable insuficiente:'} <strong class="dispatch-xlsx-stock-ok">${escapeHtml(formatDispatchXlsxQtyWithUnit(availableQty, stockUnit))}</strong>${showFutureDateAlert ? ` <span class="dispatch-xlsx-stock-future">· Desde ${escapeHtml(formatIsoEs(nextAvailableDate || ''))}: ${escapeHtml(formatDispatchXlsxQtyWithUnit(futureQty, stockUnit))}</span>` : ''}${expiredQty > 0 ? ` <span class="dispatch-xlsx-stock-expired">· Vencido: ${escapeHtml(formatDispatchXlsxQtyWithUnit(expiredQty, stockUnit))}</span>` : ''}`;
          if (rowHasStock) return base;
          const missingParts = mappedIngredients.length
            ? mappedIngredients.map((item) => {
              const missingQty = getResolvedMissingQty(item);
              if (missingQty <= 0.0001) return '';
              return `${escapeHtml(formatDispatchXlsxQtyWithUnit(missingQty, item.unit || 'u'))} del producto ${escapeHtml(normalizeValue(item.title || item.id || ''))}`;
            }).filter(Boolean)
            : (() => {
              const missingQty = resolvedProductMissingQty;
              if (missingQty <= 0.0001) return [];
              return [`${escapeHtml(formatDispatchXlsxQtyWithUnit(missingQty, stockUnit))} del producto ${escapeHtml(capitalize(row.mappedTargetTitle || row.sourceProduct || ''))}`];
            })();
          if (!missingParts.length) return base;
          const canResolveProductConflict = !mappedIngredients.length && Number(row.mappedQty || 0) > Number(row.mappedAvailableKg || 0) && ((Number.isFinite(Number(rowProductPreview.expiredAvailable)) ? Number(rowProductPreview.expiredAvailable) : Number(expiredQty || 0)) > 0.0001 || Boolean(productConflictResolutionType));
          const missingCreateQty = mappedIngredients.length
            ? mappedIngredients.reduce((acc, item) => acc + getResolvedMissingQty(item), 0)
            : resolvedProductMissingQty;
          const createHint = missingCreateQty > 0.0001 && futureQty <= 0.0001 && !dateFixMeta.hasFix
            ? `<span class="dispatch-xlsx-stock-create"> Se creará ${escapeHtml(formatDispatchXlsxQtyWithUnit(missingCreateQty, mappedIngredients.length ? (mappedIngredients[0]?.unit || 'u') : stockUnit))} sin trazabilidad.</span>`
            : '';
          const productResolveBtn = canResolveProductConflict && !dateFixMeta.hasFix
            ? ` <sl-button variant="${productConflictResolutionType ? 'default' : 'danger'}" size="small" type="button" class="dispatch-xlsx-conflict-btn" data-dispatch-xlsx-resolve-conflict="production" data-dispatch-xlsx-row="${escapeHtml(row.id)}">${productConflictResolutionType ? 'Cambiar elección' : 'Resolver conflicto'}</sl-button>`
            : '';
          const dateHint = showFutureDateAlert
            ? `<br><span class="dispatch-xlsx-stock-future">Hay stock, pero se puede repartir desde ${escapeHtml(formatIsoEs(nextAvailableDate))}. Editá la fecha de reparto en esta fila.</span>`
            : '';
          return `${base ? `${base}<br>` : ''}<span class="dispatch-xlsx-stock-missing">↳ Faltan ${formatMissingDispatchXlsxParts(missingParts)}.</span>${dateHint}${createHint ? `<br>${createHint}` : ''}${productResolveBtn}`;
        })()
        : 'Pendiente de relación';
      const clientBadge = row.clientStatus === 'new'
        ? `<span class="produccion-badge is-warning dispatch-xlsx-client-badge">Alta automática · DNI ${escapeHtml(row.clientDoc || '-')}</span>`
        : `<span class="produccion-badge dispatch-xlsx-client-badge">Registrado · DNI ${escapeHtml(row.clientDoc || '-')}</span>`;
      if (row.mappedTargetTitle && !rowQtyValid) stockLine = 'Cantidad inválida: debe ser mayor a 0.';
      const dateLabel = /^\d{4}-\d{2}-\d{2}$/.test(row.invoiceDate || '') ? formatIsoEs(row.invoiceDate) : (row.invoiceDate || '-');
      const rowStateClass = row.disabled
        ? 'dispatch-xlsx-row-disabled'
        : (row.mappedTargetTitle ? 'dispatch-xlsx-row-related' : 'dispatch-xlsx-row-pending');
      return `<tr class="${rowStateClass}"><td><div class="dispatch-xlsx-client"><strong class="dispatch-xlsx-client-name" title="${escapeHtml(row.clientName || '-')}">${escapeHtml(row.clientName || '-')}</strong>${clientBadge}</div></td><td class="dispatch-xlsx-invoice-cell">${escapeHtml(row.invoiceNumber || '-')}</td><td class="dispatch-xlsx-date-cell"><input class="lj-input dispatch-xlsx-date-input" data-dispatch-xlsx-date="${escapeHtml(row.id)}" value="${escapeHtml(row.invoiceDate || '')}" placeholder="Fecha reparto"><small>${escapeHtml(dateLabel)}</small></td><td><div class="dispatch-xlsx-mapping"><strong>${escapeHtml(row.sourceProduct || '-')}</strong>${relationMeta}${ingredientDetail}<span class="dispatch-xlsx-map-state ${row.mappedTargetTitle ? 'is-related' : 'is-pending'}">${row.mappedTargetTitle ? `<i class="fa-solid fa-circle-check"></i> Relacionado` : `<sl-icon name="x-circle-fill"></sl-icon> Sin relacionado`}</span></div></td><td class="dispatch-xlsx-kilos-cell"><span class="${qtyClass}">${qtyMap}</span><small class="d-block ${qtyClass}">${stockLine}</small></td><td><sl-switch size="small" class="dispatch-xlsx-toggle" data-dispatch-xlsx-row-enabled="${escapeHtml(row.id)}" ${row.disabled ? '' : 'checked'}>${row.disabled ? 'Deshabilitado' : (rowQtyValid ? 'Activo' : 'Revisar')}</sl-switch></td><td><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-dispatch-xlsx-map="${escapeHtml(row.id)}"><i slot="prefix" class="fa-solid fa-link"></i><span>Relacionar</span></sl-button></td></tr>`;
    }).join('') : (rows.length
      ? `<tr><td colspan="7" class="text-center">${isFilteringUnrelated ? 'No hay conflictos con el filtro activo.' : 'Sin filas en esta página.'}</td></tr>`
      : '<tr><td colspan="7" class="text-center">Adjuntá un XLS/XLSX para comenzar.</td></tr>');
    const uploadHint = state.dispatchXlsxUploadInProgress ? '<span class="dispatch-xlsx-uploading"><i class="fa-solid fa-spinner fa-spin"></i> Subiendo Excel...</span>' : '';
    const usersRows = Object.values(safeObject(state.users)).map((user) => `<sl-checkbox class="produccion-user-check" data-user-search="${escapeHtml(normalizeLower(`${user.fullName || ''} ${user.email || ''} ${getDispatchUserRole(user) || ''}`))}" data-dispatch-xlsx-manager="${escapeHtml(user.id)}" value="${escapeHtml(user.id)}" ${(Array.isArray(draft.managers) && draft.managers.includes(user.id)) ? 'checked' : ''}><span class="produccion-user-check-body">${renderUserAvatar(user)}<span class="produccion-user-text"><strong>${escapeHtml(user.fullName || user.email || user.id)}</strong><small>${escapeHtml(getDispatchUserRole(user))}</small></span></span></sl-checkbox>`).join('');
    const hasImportedFile = Boolean(normalizeValue(draft.uploadedFileName)) || rows.length > 0;
    const vehicleManagersSection = hasImportedFile
      ? `<section class="recipe-step-card step-block"><h6 class="step-title"><span class="recipe-step-number">2</span> Vehículo y responsables</h6><div class="step-content recipe-fields-flex"><div class="recipe-field recipe-field-half"><label class="lj-label">Transporte habilitado (UTA/URA)</label><small class="d-block text-muted mb-1">Unidad de Transporte Alimentario / Unidad de Reparto Alimentario.</small><div class="inventario-provider-search-wrap"><sl-input id="dispatchXlsxVehicleInput" placeholder="Seleccionar unidad habilitada" value="${escapeHtml(draft.vehicleSearch || (draft.vehicleId ? formatDispatchVehicleLabel(getDispatchVehicle(draft.vehicleId)) : ''))}" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false"></sl-input><input type="hidden" id="dispatchXlsxVehicleSelect" value="${escapeHtml(draft.vehicleId || '')}"></div><div class="dispatch-vehicle-actions"><sl-button variant="default" type="button" class="inventario-threshold-btn" id="dispatchXlsxAddVehicleBtn"><i slot="prefix" class="fa-solid fa-plus"></i><span>Nueva unidad</span></sl-button><sl-button variant="default" type="button" class="inventario-threshold-btn" id="dispatchXlsxManageVehiclesBtn"><i slot="prefix" class="fa-solid fa-pen-to-square"></i><span>Gestionar UTA/URA</span></sl-button></div></div><div class="recipe-field recipe-field-half"><label class="lj-label">Responsables</label><sl-input id="dispatchXlsxManagersSearch" class="dispatch-managers-search-group" placeholder="Buscar responsable" value="${escapeHtml(draft.managerSearch || '')}"><i slot="prefix" class="fa-solid fa-magnifying-glass"></i></sl-input><div class="produccion-managers-grid">${usersRows}</div></div></div></section>`
      : '';
    const fixAllDatesBtn = rowsNeedingDateFix.length
      ? `<sl-button variant="default" type="button" id="dispatchXlsxFixAllDatesBtn" class="recipe-table-action-btn recipe-table-action-btn-neutral"><i slot="prefix" class="fa-solid fa-wand-magic-sparkles"></i><span>Corregir fechas (${rowsNeedingDateFix.length})</span></sl-button>`
      : "";
    const disableUnrelatedBtn = unrelatedRows.length
      ? `<sl-button variant="default" type="button" id="dispatchXlsxConflictsDisableAll"><i slot="prefix" class="fa-solid fa-ban"></i><span>Deshabilitar filas sin relación</span></sl-button>`
      : '';
    const conflictsBtn = conflictRows.length
      ? `<div class="dispatch-xlsx-conflicts-wrap"><sl-button variant="default" id="dispatchXlsxConflictsBtn" type="button" class="recipe-table-action-btn recipe-table-action-btn-danger" aria-expanded="false" aria-controls="dispatchXlsxConflictsPanel"><i slot="prefix" class="fa-solid fa-triangle-exclamation"></i><span>Conflictos</span><span class="dispatch-xlsx-conflicts-badge">${conflictRows.length}</span></sl-button><div id="dispatchXlsxConflictsPanel" class="dispatch-xlsx-conflicts-panel d-none"><p class="dispatch-xlsx-conflicts-title">${conflictRows.length} fila(s) con conflicto</p>${disableUnrelatedBtn}<sl-button variant="default" type="button" id="dispatchXlsxConflictsFilterToggle"><i slot="prefix" class="fa-solid fa-filter"></i><span>${isFilteringUnrelated ? 'Quitar filtro de conflictos' : 'Mostrar solo conflictos'}</span></sl-button></div></div>`
      : (isFilteringUnrelated
        ? `<sl-button variant="default" type="button" id="dispatchXlsxConflictsFilterToggle" class="recipe-table-action-btn recipe-table-action-btn-neutral"><i slot="prefix" class="fa-solid fa-filter-circle-xmark"></i><span>Quitar filtro de conflictos</span></sl-button>`
        : '');
    const xlsxPaginationHtml = rows.length > xlsxPageSize
      ? `<div class="inventario-pagination enhanced dispatch-xlsx-pagination"><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-dispatch-xlsx-page="prev" ${state.dispatchXlsxPage <= 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></sl-button><span>Página ${state.dispatchXlsxPage} de ${xlsxTotalPages} · Mostrando ${xlsxPageRangeFrom}-${xlsxPageRangeTo} de ${visibleRows.length}</span><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-dispatch-xlsx-page="next" ${state.dispatchXlsxPage >= xlsxTotalPages ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></sl-button></div>`
      : '';
    nodes.dispatchView.innerHTML = `<div class="inventario-period-head produccion-dispatch-head"><sl-button variant="default" id="produccionDispatchBackToListBtn" type="button" class="inventario-threshold-btn"><i slot="prefix" class="fa-solid fa-arrow-left"></i><span>Volver</span></sl-button><h6 class="step-title mb-0">Repartos por XLSX</h6><div class="dispatch-xlsx-head-actions">${uploadHint}${conflictsBtn}${fixAllDatesBtn}<sl-button variant="default" id="dispatchXlsxUploadBtn" type="button" class="recipe-table-action-btn recipe-table-action-btn-monography"><i slot="prefix" class="fa-solid fa-file-arrow-up"></i><span>Adjuntar XLSX</span></sl-button><sl-button variant="default" type="button" id="dispatchXlsxHistoryBtn" class="recipe-table-action-btn recipe-table-action-btn-neutral"><i slot="prefix" class="fa-regular fa-message"></i><span>Historial de Archivos</span></sl-button></div><input id="dispatchXlsxFileInput" class="d-none" type="file" accept=".xlsx,.xls" hidden></div><section class="recipe-step-card step-block produccion-dispatch-create"><h6 class="step-title"><span class="recipe-step-number">1</span> Previsualización importada ${draft.uploadedFileName ? `<small>· ${escapeHtml(draft.uploadedFileName)}</small>` : ''}</h6><div class="table-responsive recipe-table-wrap dispatch-products-table dispatch-xlsx-table-wrap"><table class="table recipe-table inventario-bulk-table mb-0 dispatch-xlsx-table"><thead><tr><th>Cliente</th><th>Factura</th><th>Fecha</th><th>Producto</th><th>Cantidad</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>${body}</tbody></table></div>${xlsxPaginationHtml}</section>${vehicleManagersSection}<div class="produccion-config-actions"><sl-button variant="primary" type="button" id="dispatchXlsxProcessBtn" ${readyToProcess ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-gears"></i><span>Procesar ingresos</span></sl-button></div>`;
    nodes.dispatchView.querySelectorAll('.dispatch-xlsx-date-cell small').forEach((node) => node.remove());
    nodes.dispatchView.querySelectorAll('.dispatch-xlsx-stock-future').forEach((hint) => {
      const stockCell = hint.closest('td');
      if (stockCell) {
        const separator = hint.previousSibling;
        if (separator && separator.nodeType === Node.ELEMENT_NODE && separator.tagName === 'BR') separator.remove();
        hint.remove();
      }
    });
    rowsNeedingDateFix.forEach((sourceRow) => {
      const rowId = normalizeValue(sourceRow?.id);
      if (!rowId) return;
      const dateInput = Array.from(nodes.dispatchView.querySelectorAll('[data-dispatch-xlsx-date]'))
        .find((input) => normalizeValue(input.dataset.dispatchXlsxDate) === rowId);
      const row = dateInput?.closest('tr');
      if (!row || row.nextElementSibling?.classList.contains('dispatch-xlsx-date-alert-row')) return;
      const fixMeta = getDispatchXlsxDateFixMeta(sourceRow);
      const nextDate = normalizeDispatchDateToken(fixMeta.suggestedDate || sourceRow.mappedNextAvailableDate);
      if (!nextDate) return;
      const selectedDate = normalizeDispatchDateToken(sourceRow.invoiceDate) || toIsoDate();
      const reason = fixMeta.type === 'expired'
        ? `No se puede repartir el ${escapeHtml(formatIsoEs(selectedDate))}: el lote esta vencido para esa fecha.`
        : `No se puede repartir el ${escapeHtml(formatIsoEs(selectedDate))}: el lote todavia no estaba elaborado.`;
      const windowText = normalizeValue(fixMeta.windowText) || `desde ${formatIsoEs(nextDate)}`;
      const alertRow = document.createElement('tr');
      alertRow.className = 'dispatch-xlsx-date-alert-row';
      alertRow.innerHTML = `<td colspan="7"><div class="dispatch-xlsx-date-alert"><span class="dispatch-xlsx-date-alert-copy"><i class="fa-solid fa-calendar-days"></i><strong>${reason}</strong><span>Se puede repartir ${escapeHtml(windowText)}. Fecha sugerida: ${escapeHtml(formatIsoEs(nextDate))}.</span></span><sl-button variant="default" type="button" class="dispatch-xlsx-fix-date-btn" data-dispatch-xlsx-fix-date="${escapeHtml(rowId)}" data-dispatch-xlsx-next-date="${escapeHtml(nextDate)}"><i slot="prefix" class="fa-solid fa-wand-magic-sparkles"></i><span>Corregir fecha</span></sl-button></div></td>`;
      row.insertAdjacentElement('afterend', alertRow);
    });
    if (hasImportedFile) prepareThumbLoaders('.js-produccion-user-photo');
    if (window.flatpickr) {
      nodes.dispatchView.querySelectorAll('[data-dispatch-xlsx-date]').forEach((input) => {
        window.flatpickr(input, {
          locale: window.flatpickr.l10ns?.es || undefined,
          dateFormat: 'Y-m-d',
          altInput: true,
          altFormat: 'd/m/Y',
          allowInput: true,
          disableMobile: true,
          onChange: (_selected, dateStr) => {
            const rowId = normalizeValue(input.dataset.dispatchXlsxDate);
            const row = (Array.isArray(state.dispatchXlsxDraft?.rows) ? state.dispatchXlsxDraft.rows : []).find((item) => normalizeValue(item.id) === rowId);
            if (!row) return;
            row.invoiceDate = normalizeDispatchDateToken(dateStr) || toIsoDate();
            recomputeDispatchXlsxDraftRows(state.dispatchXlsxDraft);
            renderDispatchXlsxCreate(state.dispatchXlsxDraft);
          }
        });
      });
    }
    alignScrollActionsToRight(nodes.dispatchView);
  };
  const renderDispatchCreate = (draft) => {
    if (!nodes.dispatchView) return;
    state.dispatchCreateMode = true;
    const lineRows = draft.lines.map((line, idx) => {
      const dispatchDateIso = normalizeValue(draft.dispatchDate) || toIsoDate();
      const alloc = allocateDispatchLots(line.recipeId, Number(line.qtyKg || 0), dispatchDateIso);
      line.allocations = alloc.allocations;
      const expiredLots = Array.isArray(alloc.expiredLots) ? alloc.expiredLots : getDispatchExpiredLots(alloc.allocations, dispatchDateIso);
      const futureLots = Array.isArray(alloc.futureLots) ? alloc.futureLots : [];
      const requestedKg = Number(line.qtyKg || 0);
      const availableKg = Number(alloc.availableKg || 0);
      const totalStockKg = Number(alloc.totalStockKg || 0);
      const missingKg = Number(alloc.missingKg || 0);
      const formatDispatchKg = (kg) => {
        const value = Number(kg || 0);
        return value > 0 && value < 0.01 ? value.toFixed(3) : value.toFixed(2);
      };
      const stockDateHint = [
        futureLots.length && alloc.nextAvailableDate
          ? `<small class="dispatch-date-hint">Hay ${formatDispatchKg(alloc.futureKg)} kg elaborados para fecha futura. Se puede repartir desde ${escapeHtml(formatIsoEs(alloc.nextAvailableDate))}.</small>`
          : '',
        expiredLots.length
          ? `<small class="dispatch-date-hint is-expired">Hay ${formatDispatchKg(alloc.expiredKg)} kg vencidos para ${escapeHtml(formatIsoEs(dispatchDateIso))}.</small>`
          : ''
      ].filter(Boolean).join('');
      let stockStatus = normalizeValue(line.recipeId)
        ? (requestedKg <= 0
          ? `<span class="produccion-dispatch-ok"><i class="fa-solid fa-circle-check"></i> <strong>Disponible:</strong> ${availableKg.toFixed(2)} kg</span>`
          : (alloc.hasStock
            ? `<span class="produccion-dispatch-ok dispatch-stock-block"><i class="fa-solid fa-circle-check"></i> <strong>Disponible:</strong> ${availableKg.toFixed(2)} kg</span><span class="produccion-dispatch-ok dispatch-stock-block"><strong class="dispatch-uses-label">Usás:</strong> <span class="dispatch-uses-value">${requestedKg.toFixed(2)} kg</span></span>`
            : (availableKg > 0.0001
              ? `<span class="produccion-dispatch-missing dispatch-stock-block"><i class="fa-solid fa-circle-exclamation"></i> <strong>Disponible:</strong> ${availableKg.toFixed(2)} kg</span><span class="produccion-dispatch-missing dispatch-stock-block"><strong>Faltan:</strong> ${alloc.missingKg.toFixed(2)} kg</span>`
              : '<span class="produccion-dispatch-missing"><i class="fa-solid fa-circle-xmark"></i> <strong>Sin stock disponible.</strong></span>')))
        : '<span class="text-muted">Seleccionar producto.</span>';
      stockStatus = normalizeValue(line.recipeId)
        ? (requestedKg <= 0
          ? `<span class="produccion-dispatch-ok"><i class="fa-solid fa-circle-check"></i> <strong>Disponible utilizable:</strong> ${formatDispatchKg(availableKg)} kg</span>${totalStockKg > availableKg ? `<span class="dispatch-stock-muted">Stock total: ${formatDispatchKg(totalStockKg)} kg</span>` : ''}${stockDateHint}`
          : (alloc.hasStock
            ? `<span class="produccion-dispatch-ok dispatch-stock-block"><i class="fa-solid fa-circle-check"></i> <strong>Disponible utilizable:</strong> ${formatDispatchKg(availableKg)} kg</span><span class="produccion-dispatch-ok dispatch-stock-block"><strong class="dispatch-uses-label">Usás:</strong> <span class="dispatch-uses-value">${formatDispatchKg(requestedKg)} kg</span></span>${totalStockKg > availableKg ? `<span class="dispatch-stock-muted">Stock total: ${formatDispatchKg(totalStockKg)} kg</span>` : ''}`
            : (totalStockKg > 0.0001
              ? `<span class="produccion-dispatch-missing dispatch-stock-block"><i class="fa-solid fa-circle-exclamation"></i> <strong>Disponible utilizable:</strong> ${formatDispatchKg(availableKg)} kg</span><span class="produccion-dispatch-missing dispatch-stock-block"><strong>Faltan para esta fecha:</strong> ${formatDispatchKg(missingKg)} kg</span><span class="dispatch-stock-muted">Stock total: ${formatDispatchKg(totalStockKg)} kg</span>${stockDateHint}`
              : '<span class="produccion-dispatch-missing"><i class="fa-solid fa-circle-xmark"></i> <strong>Sin stock disponible.</strong></span>')))
        : '<span class="text-muted">Seleccionar producto.</span>';
      const blockedLotsText = [...futureLots, ...expiredLots]
        .slice(0, 4)
        .map((lot) => `${escapeHtml(lot.lotNumber)} · ${formatDispatchKg(lot.availableKg)} kg (${escapeHtml(getDispatchLotWindowLabel(lot))})`)
        .join('<br>');
      const lotsText = alloc.allocations.map((lot) => `${escapeHtml(lot.lotNumber)} · ${formatDispatchKg(lot.qtyKg)} kg`).join('<br>') || (blockedLotsText || 'Sin asignar');
      const expiries = [...new Set(alloc.allocations.map((lot) => normalizeValue(lot.expiryDate)).filter(Boolean))];
      const blockedWindows = [...futureLots, ...expiredLots].slice(0, 3).map((lot) => getDispatchLotWindowLabel(lot));
      const expiryText = expiries.length === 1
        ? `<span class="${expiredLots.length ? 'dispatch-expiry-text-danger' : ''}">${escapeHtml(formatIsoEs(expiries[0]))}</span>`
        : (expiries.length
          ? expiries.map((item) => `<span class="${item && item < dispatchDateIso ? 'dispatch-expiry-text-danger' : ''}">${escapeHtml(formatIsoEs(item))}</span>`).join('<br>')
          : (blockedWindows.length ? blockedWindows.map((item) => `<span class="dispatch-expiry-text-danger">${escapeHtml(item)}</span>`).join('<br>') : 'Sin fecha'));
      const recipe = safeObject(state.recetas[line.recipeId]);
      const recipeTitle = normalizeValue(line.recipeSearch || recipe.title);
      const recipeImage = sanitizeImageUrl(recipe.imageUrl);
      const futureLot = alloc.hasStock ? null : futureLots[0];
      const futureHelpRow = futureLot
        ? `<tr class="dispatch-date-block-row"><td colspan="6"><p class="dispatch-expired-copy"><strong>Hay stock, pero no para esta fecha.</strong> El lote ${escapeHtml(futureLot.lotNumber || '-')} fue elaborado el ${escapeHtml(formatIsoEs(futureLot.productionDate || ''))}; podes repartirlo desde ${escapeHtml(formatIsoEs(futureLot.productionDate || ''))}${futureLot.expiryDate ? ` hasta ${escapeHtml(formatIsoEs(futureLot.expiryDate))}` : ''}. Cambia el dia de reparto con el calendario.</p></td></tr>`
        : '';
      const expiredLot = alloc.hasStock ? null : expiredLots[0];
      const expiredHelpRow = expiredLot
        ? `<tr class="dispatch-expired-row"><td colspan="6"><p class="dispatch-expired-copy">Podes sacar a reparto la unidad cambiando la fecha hasta el dia ${escapeHtml(formatIsoEs(expiredLot.expiryDate || ''))}. Tambien podes marcar los kilos disponibles del lote como vendidos en mostrador o decomisados.</p><div class="dispatch-expired-actions"><sl-button variant="default" type="button" class="inventario-threshold-btn" data-dispatch-expired-action="retail_sale" data-dispatch-row="${idx}"><i slot="prefix" class="fa-solid fa-store"></i><span>Marcar venta en mostrador</span></sl-button><sl-button variant="danger" type="button" class="inventario-threshold-btn" data-dispatch-expired-action="decommissioned" data-dispatch-row="${idx}"><i slot="prefix" class="fa-solid fa-trash"></i><span>Marcar decomisado</span></sl-button></div></td></tr>`
        : '';
      return `<tr><td><div class="recipe-ing-autocomplete" data-dispatch-product-wrap="${idx}"><div class="recipe-ing-input-wrap dispatch-product-input-wrap"><span class="recipe-inline-avatar-wrap">${recipeImage ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="recipe-inline-avatar js-dispatch-inline-thumb" src="${escapeHtml(recipeImage)}" alt="${escapeHtml(recipeTitle || 'Producto')}">` : '<span class="image-placeholder-circle-2 dispatch-product-placeholder"><i class="fa-solid fa-drumstick-bite dispatch-product-table-icon dispatch-product-row-icon"></i></span>'}</span><sl-input type="search" class="dispatch-product-search-input" data-dispatch-product-search="${idx}" placeholder="Seleccionar producto" value="${escapeHtml(recipeTitle)}" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false"></sl-input></div><input type="hidden" data-dispatch-product-id="${idx}" value="${escapeHtml(line.recipeId)}"></div></td><td><sl-input type="number" step="0.01" min="0" data-dispatch-qty="${idx}" value="${escapeHtml(line.qtyKg || '')}"></sl-input></td><td class="dispatch-stock-cell">${stockStatus}</td><td class="dispatch-lot-cell">${lotsText}</td><td class="dispatch-expiry-cell ${(expiredLots.length || futureLots.length) ? 'is-danger' : ''}">${expiryText}</td><td><sl-button size="small" variant="default" type="button" class="lj-icon-btn family-manage-btn" data-dispatch-remove="${idx}"><i class="fa-solid fa-trash"></i></sl-button></td></tr>${futureHelpRow}${expiredHelpRow}`;
    }).join('');
    const commentRows = draft.comments.map((comment, idx) => `<tr class="dispatch-comment-row"><td colspan="5"><sl-textarea class="dispatch-comment-textarea" data-dispatch-comment="${idx}" placeholder="Agregá comentarios y observaciones" resize="auto" value="${escapeHtml(comment)}"></sl-textarea></td><td><sl-button size="small" variant="default" type="button" class="lj-icon-btn family-manage-btn" data-dispatch-comment-remove="${idx}"><i class="fa-solid fa-trash"></i></sl-button></td></tr>`).join('');
    const proofRows = (Array.isArray(draft.proofs) ? draft.proofs : []).map((proof, idx) => `<tr class="dispatch-proof-row"><td colspan="4"><label class="inventario-upload-dropzone dispatch-proof-drop" for="dispatchProofFile_${idx}"><i class="fa-solid fa-paperclip"></i><span>${escapeHtml(proof?.name || 'Adjuntar comprobante (imagen/PDF)')}</span></label><input id="dispatchProofFile_${idx}" class="inventario-hidden-file-input" type="file" accept="image/*,application/pdf" data-dispatch-proof-file="${idx}" hidden>${proof?.url ? `<p class="dispatch-proof-name">Cargado: ${escapeHtml(proof.name || 'comprobante')}</p>` : ''}</td><td class="dispatch-proof-expiry-cell">Comprobante</td><td><sl-button size="small" variant="default" type="button" class="lj-icon-btn family-manage-btn" data-dispatch-proof-remove="${idx}"><i class="fa-solid fa-trash"></i></sl-button></td></tr>`).join('');
    nodes.dispatchView.innerHTML = `<div class="inventario-period-head"><sl-button variant="default" id="produccionDispatchBackToListBtn" type="button" class="inventario-threshold-btn"><i slot="prefix" class="fa-solid fa-arrow-left"></i><span>Volver</span></sl-button><h6 class="step-title mb-0">Nuevo reparto</h6></div>
    <section class="recipe-step-card step-block"><h6 class="step-title"><span class="recipe-step-number">1</span> Datos generales</h6><div class="step-content recipe-fields-flex"><div class="recipe-field recipe-field-half"><label class="lj-label">Día de reparto</label><input id="dispatchDateInput" class="lj-input" value="${escapeHtml(draft.dispatchDate)}"></div><div class="recipe-field recipe-field-half"><div class="dispatch-client-head"><label class="lj-label mb-0">Cliente <small class="dispatch-client-helper">(si no existe, crealo)</small></label><div class="dispatch-client-head-actions"><sl-button variant="default" size="small" type="button" class="dispatch-quick-client-btn" id="dispatchQuickCreateClientBtn"><i slot="prefix" class="fa-solid fa-plus"></i><span>Nuevo cliente</span></sl-button><sl-button variant="default" size="small" type="button" class="dispatch-quick-client-btn" id="dispatchQuickEditClientBtn"><i slot="prefix" class="fa-solid fa-pen"></i><span>Modificar cliente</span></sl-button></div></div><div class="inventario-provider-search-wrap"><sl-input id="dispatchClientInput" placeholder="Buscar por nombre, DNI o CUIL" value="${escapeHtml(draft.clientName)}"></sl-input><input type="hidden" id="dispatchClientId" value="${escapeHtml(draft.clientId)}"></div></div><div class="recipe-field recipe-field-half"><label class="lj-label">Dirección de reparto</label><sl-input id="dispatchClientAddressInput" placeholder="Dirección" value="${escapeHtml(draft.clientAddress || '')}" ${draft.clientId ? '' : 'disabled'}></sl-input></div><div class="recipe-field recipe-field-half"><label class="lj-label">Localidad</label><input id="dispatchClientCityInput" class="lj-input" list="dispatchLocalitiesList" placeholder="Localidad" value="${escapeHtml(draft.clientCity || '')}" ${draft.clientId ? '' : 'disabled'}><datalist id="dispatchLocalitiesList"></datalist></div><div class="recipe-field recipe-field-half"><label class="lj-label">Provincia</label><sl-select id="dispatchClientProvinceInput" hoist value="${ljOptionValue(normalizeValue(draft.clientProvince || 'Santa Fe'))}" ${draft.clientId ? '' : 'disabled'}>${ARG_PROVINCIAS.map((item) => `<sl-option value="${ljOptionValue(item)}">${escapeHtml(item)}</sl-option>`).join('')}</sl-select></div><div class="recipe-field recipe-field-half"><label class="lj-label">País</label><sl-input id="dispatchClientCountryInput" value="${escapeHtml(draft.clientCountry || 'Argentina')}" ${draft.clientId ? '' : 'disabled'}></sl-input></div></div></section>
    <section class="recipe-step-card step-block produccion-dispatch-create"><div class="d-flex align-items-center justify-content-between mb-2"><h6 class="step-title mb-0"><span class="recipe-step-number">2</span> Productos a repartir</h6></div><div class="table-responsive recipe-table-wrap dispatch-products-table"><table class="table recipe-table inventario-bulk-table mb-0"><thead><tr><th>Producto</th><th>Kilos</th><th>Stock</th><th>Lote</th><th>Vencimiento</th><th></th></tr></thead><tbody>${lineRows}${commentRows}${proofRows}</tbody></table></div><div class="toolbar-scroll-x dispatch-actions-row mt-2"><sl-button variant="success" type="button" class="recipe-table-action-btn" id="dispatchAddProductBtn"><i slot="prefix" class="fa-solid fa-plus"></i><span>Producto</span></sl-button><sl-button variant="default" type="button" class="recipe-table-action-btn recipe-table-action-btn-neutral" id="dispatchAddCommentBtn"><i slot="prefix" class="fa-regular fa-message"></i><span>Comentario</span></sl-button><sl-button variant="default" type="button" class="recipe-table-action-btn recipe-table-action-btn-monography" id="dispatchAddProofBtn"><i slot="prefix" class="fa-solid fa-paperclip"></i><span>Adjuntar comprobantes</span></sl-button></div></section>
    <section class="recipe-step-card step-block"><h6 class="step-title"><span class="recipe-step-number">3</span> Vehículo y responsables</h6><div class="step-content recipe-fields-flex"><div class="recipe-field recipe-field-half"><label class="lj-label">Transporte habilitado (UTA/URA)</label><small class="d-block text-muted mb-1">Unidad de Transporte Alimentario / Unidad de Reparto Alimentario.</small><div class="inventario-provider-search-wrap"><sl-input id="dispatchVehicleInput" placeholder="Seleccionar unidad habilitada" value="${escapeHtml(draft.vehicleSearch || (draft.vehicleId ? formatDispatchVehicleLabel(getDispatchVehicle(draft.vehicleId)) : ''))}" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false"></sl-input><input type="hidden" id="dispatchVehicleSelect" value="${escapeHtml(draft.vehicleId)}"></div><div class="dispatch-vehicle-actions"><sl-button variant="default" type="button" class="inventario-threshold-btn" id="dispatchAddVehicleBtn"><i slot="prefix" class="fa-solid fa-plus"></i><span>Nueva unidad</span></sl-button><sl-button variant="default" type="button" class="inventario-threshold-btn" id="dispatchManageVehiclesBtn"><i slot="prefix" class="fa-solid fa-pen-to-square"></i><span>Gestionar UTA/URA</span></sl-button></div></div><div class="recipe-field recipe-field-half"><label class="lj-label">Responsables</label><sl-input id="dispatchManagersSearch" class="dispatch-managers-search-group" placeholder="Buscar responsable" value="${escapeHtml(draft.managerSearch || '')}"><i slot="prefix" class="fa-solid fa-magnifying-glass"></i></sl-input><div class="produccion-managers-grid">${Object.values(safeObject(state.users)).map((user) => `<sl-checkbox class="produccion-user-check" data-user-search="${escapeHtml(normalizeLower(`${user.fullName || ''} ${user.email || ''} ${getDispatchUserRole(user) || ''}`))}" data-dispatch-manager="${escapeHtml(user.id)}" value="${escapeHtml(user.id)}" ${draft.managers.includes(user.id) ? 'checked' : ''}><span class="produccion-user-check-body">${renderUserAvatar(user)}<span class="produccion-user-text"><strong>${escapeHtml(user.fullName || user.email || user.id)}</strong><small>${escapeHtml(getDispatchUserRole(user))}</small></span></span></sl-checkbox>`).join('')}</div></div></div></section><div class="produccion-config-actions"><sl-button variant="primary" type="button" id="dispatchSaveBtn"><i slot="prefix" class="fa-solid fa-floppy-disk"></i><span>Guardar reparto</span></sl-button></div>`;
    const localitiesList = nodes.dispatchView.querySelector('#dispatchLocalitiesList');
    // datalist nativo (sl-input no soporta list): opciones creadas por DOM.
    (Array.isArray(state.reparto.localities) ? state.reparto.localities : []).forEach((loc) => localitiesList?.append(new Option('', String(loc ?? ''))));
    const dateInput = nodes.dispatchView.querySelector('#dispatchDateInput');
    if (window.flatpickr && dateInput) {
      window.flatpickr(dateInput, {
        locale: window.flatpickr.l10ns?.es || undefined,
        dateFormat: 'Y-m-d',
        altInput: true,
        altFormat: 'd/m/Y',
        allowInput: true,
        disableMobile: true,
        onChange: (_selected, dateStr) => {
          const nextDate = normalizeValue(dateStr) || toIsoDate();
          if (nextDate === state.dispatchDraft?.dispatchDate) return;
          state.dispatchDraft.dispatchDate = nextDate;
          renderDispatchCreate(state.dispatchDraft);
        }
      });
    }
    prepareThumbLoaders('.js-produccion-user-photo, .js-dispatch-inline-thumb');
  };
  const persistRepartoStore = async () => {
    if (!state.repartoRecordsLoaded) {
      // El guardado sólo manda los registros que cambiaron: si no se pudieron leer las salidas se guarda igual.
      try {
        await ensureRepartoRecordsLoaded();
      } catch (error) {
        console.warn('[Producción] Guardando Reparto sin el listado completo de salidas.', error);
      }
    }
    await window.dbLaJamoneraRest.write(REPARTO_PATH, stripUndefinedDeep(state.reparto));
  };
  const DISPATCH_NEW_LOCALITY_VALUE = '__new_locality__';
  const getDispatchLocalities = () => (Array.isArray(state.reparto.localities) ? state.reparto.localities : []).map((item) => normalizeValue(item)).filter(Boolean);
  const renderDispatchLocalityOptions = () => {
    // La opción vacía pasa a ser el placeholder del sl-select; el valor elegido va en el atributo value del sl-select.
    const options = getDispatchLocalities().map((loc) => `<sl-option value="${ljOptionValue(loc)}">${escapeHtml(loc)}</sl-option>`).join('');
    const newOption = `<sl-option value="${ljOptionValue(DISPATCH_NEW_LOCALITY_VALUE)}">+ Nueva localidad</sl-option>`;
    return `${options}${newOption}`;
  };
  const askForNewDispatchLocality = async (seed = '') => {
    const result = await openIosSwal({
      title: 'Nueva localidad',
      customClass: { popup: 'dispatch-locality-alert' },
      input: 'text',
      inputValue: normalizeValue(seed),
      inputPlaceholder: 'Ej: Granadero Baigorria',
      showCancelButton: true,
      confirmButtonText: 'Guardar localidad',
      cancelButtonText: 'Cancelar',
      preConfirm: (value) => {
        const city = normalizeValue(value);
        if (!city) {
          Swal.showValidationMessage('Ingresá una localidad válida.');
          return false;
        }
        return city;
      }
    });
    if (!result.isConfirmed) return '';
    await ensureDispatchLocalitySaved(result.value);
    return normalizeValue(result.value);
  };
  const openCreateDispatchClient = async (seedName = '') => {
    const result = await openIosSwal({
      title: 'Nuevo cliente',
      customClass: { popup: 'dispatch-client-alert' },
      html: `<div class="swal-stack-fields text-start"><div class="dispatch-client-preview"><span id="dispatchClientInitialsPreview" class="user-avatar-thumb dispatch-client-preview-avatar">${initialsFromPersonName(seedName) || '<sl-icon name=\"person-fill\"></sl-icon>'}</span></div><sl-input id="dispatchClientName" class="swal2-input" placeholder="Nombre y apellido / Razón social" value=""></sl-input><sl-input id="dispatchClientDoc" class="swal2-input" placeholder="DNI o CUIL"></sl-input><sl-input id="dispatchClientAddress" class="swal2-input" placeholder="Dirección"></sl-input><sl-select id="dispatchClientCity" class="swal2-select" placeholder="Seleccionar localidad" hoist>${renderDispatchLocalityOptions('')}</sl-select><sl-select id="dispatchClientProvince" class="swal2-select" value="${ljOptionValue('Santa Fe')}" hoist>${ARG_PROVINCIAS.map((item) => `<sl-option value="${ljOptionValue(item)}">${escapeHtml(item)}</sl-option>`).join('')}</sl-select><sl-input id="dispatchClientCountry" class="swal2-input" value="Argentina" placeholder="País"></sl-input></div>`,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        const nameInput = document.getElementById('dispatchClientName');
        const preview = document.getElementById('dispatchClientInitialsPreview');
        const citySelect = document.getElementById('dispatchClientCity');
        nameInput?.focus();
        const sync = () => {
          if (!preview) return;
          const initials = initialsFromPersonName(nameInput?.value || '');
          preview.innerHTML = initials ? escapeHtml(initials) : '<sl-icon name="person-fill"></sl-icon>';
        };
        nameInput?.addEventListener('input', sync);
        citySelect?.addEventListener('change', async () => {
          if (ljSelectValue(citySelect) !== DISPATCH_NEW_LOCALITY_VALUE) return;
          const created = await askForNewDispatchLocality('');
          citySelect.innerHTML = renderDispatchLocalityOptions(created);
          ljSetSelectValue(citySelect, created || '');
        });
        sync();
      },
      preConfirm: () => {
        const name = normalizeValue(document.getElementById('dispatchClientName')?.value);
        const doc = normalizeValue(document.getElementById('dispatchClientDoc')?.value);
        const address = normalizeValue(document.getElementById('dispatchClientAddress')?.value);
        const city = normalizeValue(ljSelectValue(document.getElementById('dispatchClientCity')));
        const province = normalizeValue(ljSelectValue(document.getElementById('dispatchClientProvince'))) || 'Santa Fe';
        const country = normalizeValue(document.getElementById('dispatchClientCountry')?.value) || 'Argentina';
        if (!name) return Swal.showValidationMessage('Completá nombre o razón social.');
        if (!doc) return Swal.showValidationMessage('Completá DNI o CUIL.');
        if (!address) return Swal.showValidationMessage('Completá dirección.');
        if (!city) return Swal.showValidationMessage('Completá localidad.');
        if (!province) return Swal.showValidationMessage('Completá provincia.');
        if (!country) return Swal.showValidationMessage('Completá país.');
        return {
          name,
          doc,
          address,
          city,
          province,
          country
        };
      }
    });
    if (!result.isConfirmed) return null;
    const id = makeId('dispatch_client');
    const initials = initialsFromPersonName(result.value.name) || 'U';
    state.reparto.clients[id] = { id, ...result.value, initials, createdAt: nowTs() };
    await persistRepartoStore();
    await ensureDispatchLocalitySaved(result.value.city);
    return state.reparto.clients[id];
  };
  const DISPATCH_CLIENT_TONES = [
    { bg: '#eef3ff', color: '#2f4c9a', border: '#ced9ff' },
    { bg: '#e8f8f1', color: '#1f7a58', border: '#bfe9d8' },
    { bg: '#fff3e8', color: '#9a5f1b', border: '#ffd9b5' },
    { bg: '#f3edff', color: '#6d39b4', border: '#dacbff' },
    { bg: '#ffeef2', color: '#b43b62', border: '#ffcfe0' }
  ];
  const getDispatchClientTone = (seed = '') => {
    const source = normalizeValue(seed || 'client');
    const hash = [...source].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    return DISPATCH_CLIENT_TONES[hash % DISPATCH_CLIENT_TONES.length];
  };
  const getDispatchClientAvatarStyle = (client = {}) => {
    const tone = getDispatchClientTone(client.id || client.name || client.initials);
    return `background:${tone.bg};color:${tone.color};border:1px solid ${tone.border};`;
  };

  const ensureDispatchLocalitySaved = async (locality) => {
    const city = normalizeValue(locality);
    if (!city) return;
    const current = Array.isArray(state.reparto.localities) ? state.reparto.localities : [];
    if (current.some((item) => normalizeLower(item) === normalizeLower(city))) return;
    state.reparto.localities = [...current, city].sort((a, b) => normalizeValue(a).localeCompare(normalizeValue(b), 'es'));
    await persistRepartoStore();
  };
  const openDispatchClientsManager = async () => {
    let query = '';
    let page = 1;
    const PAGE = 8;
    let mode = 'list';
    let editingId = '';
    const getRows = () => Object.values(safeObject(state.reparto.clients || {}))
      .filter((item) => {
        const hay = normalizeLower(`${item.name || ''} ${item.doc || ''} ${item.address || ''}`);
        return !query || hay.includes(normalizeLower(query));
      })
      .sort((a, b) => normalizeValue(a.name).localeCompare(normalizeValue(b.name), 'es'));
    const renderList = (popup) => {
      const host = popup.querySelector('[data-dispatch-clients-host]');
      if (!host) return;
      const rows = getRows();
      const pages = Math.max(1, Math.ceil(rows.length / PAGE));
      page = Math.min(Math.max(1, page), pages);
      const slice = rows.slice((page - 1) * PAGE, page * PAGE);
      host.innerHTML = `<div class="dispatch-clients-manager-toolbar mb-2"><sl-input id="dispatchClientsManagerSearch" type="search" class="dispatch-clients-manager-search" placeholder="Buscar cliente" value="${escapeHtml(query)}"><i slot="prefix" class="fa-solid fa-magnifying-glass"></i></sl-input><sl-button variant="success" type="button" class="inventario-threshold-btn" data-client-create-inline><i slot="prefix" class="fa-solid fa-plus"></i><span>Crear cliente</span></sl-button></div><div class="dispatch-clients-manager-list">${slice.map((item) => `<article class="dispatch-client-row"><div class="dispatch-client-row-main"><span class="user-avatar-thumb dispatch-client-suggest-avatar" style="${getDispatchClientAvatarStyle(item)}">${escapeHtml(item.initials || initialsFromPersonName(item.name) || 'U')}</span><div><strong>${escapeHtml(item.name || '-')}</strong><small>${escapeHtml(item.doc || '-')}</small></div></div><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-client-edit="${escapeHtml(item.id)}"><i slot="prefix" class="fa-solid fa-pen"></i><span>Editar</span></sl-button></article>`).join('') || '<p class="m-0">Sin clientes para ese filtro.</p>'}</div><div class="inventario-pagination enhanced mt-2"><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-client-page="prev" ${page <= 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></sl-button><span>Página ${page} de ${pages}</span><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-client-page="next" ${page >= pages ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></sl-button></div>`;
      const searchInput = host.querySelector('#dispatchClientsManagerSearch');
      if (searchInput) {
        ljReady(host).then(() => {
          if (!searchInput.isConnected) return;
          searchInput.focus();
          const len = String(searchInput.value || '').length;
          searchInput.setSelectionRange(len, len);
        });
      }
    };
    const renderEdit = (popup, clientId) => {
      const host = popup.querySelector('[data-dispatch-clients-host]');
      const client = safeObject(state.reparto.clients?.[clientId]);
      if (!host || !client.id) return;
      host.innerHTML = `<div class=\"dispatch-clients-edit-head mb-2\"><div class=\"inventario-period-head mb-0\"><sl-button variant="default" type=\"button\" class=\"inventario-threshold-btn\" data-client-edit-back><i slot="prefix" class=\"fa-solid fa-arrow-left\"></i><span>Volver</span></sl-button><h6 class=\"step-title mb-0\">Editar cliente</h6></div><sl-button variant="success" type=\"button\" class=\"inventario-threshold-btn\" data-client-create-inline><i slot="prefix" class=\"fa-solid fa-plus\"></i><span>Crear cliente</span></sl-button></div><div class=\"swal-stack-fields text-start\"><div class=\"dispatch-client-preview\"><span id=\"dispatchClientEditInitialsPreview\" class=\"user-avatar-thumb dispatch-client-preview-avatar\" style=\"${getDispatchClientAvatarStyle(client)}\">${escapeHtml(client.initials || initialsFromPersonName(client.name) || 'U')}</span></div><sl-input id=\"dispatchClientEditName\" class=\"swal2-input\" placeholder=\"Nombre\" value=\"${escapeHtml(client.name || '')}\"></sl-input><sl-input id=\"dispatchClientEditDoc\" class=\"swal2-input\" placeholder=\"DNI/CUIL\" value=\"${escapeHtml(client.doc || '')}\"></sl-input><sl-input id=\"dispatchClientEditAddress\" class=\"swal2-input\" placeholder=\"Dirección\" value=\"${escapeHtml(client.address || '')}\"></sl-input><sl-select id=\"dispatchClientEditCity\" class=\"swal2-select\" placeholder=\"Seleccionar localidad\" hoist value=\"${getDispatchLocalities().includes(normalizeValue(client.city)) ? ljOptionValue(normalizeValue(client.city)) : ''}\">${renderDispatchLocalityOptions(client.city || '')}</sl-select><sl-select id=\"dispatchClientEditProvince\" class=\"swal2-select\" hoist value=\"${ljOptionValue(normalizeValue(client.province || 'Santa Fe'))}\">${ARG_PROVINCIAS.map((prov) => `<sl-option value=\"${ljOptionValue(prov)}\">${escapeHtml(prov)}</sl-option>`).join('')}</sl-select><sl-input id=\"dispatchClientEditCountry\" class=\"swal2-input\" placeholder=\"País\" value=\"${escapeHtml(client.country || 'Argentina')}\"></sl-input></div><div class=\"produccion-config-actions\"><sl-button variant="success" type=\"button\" data-client-edit-save=\"${escapeHtml(client.id)}\"><i slot="prefix" class=\"fa-solid fa-floppy-disk\"></i><span>Guardar</span></sl-button></div>`;
      const nameInput = host.querySelector('#dispatchClientEditName');
      const citySelect = host.querySelector('#dispatchClientEditCity');
      const preview = host.querySelector('#dispatchClientEditInitialsPreview');
      const syncPreview = () => {
        if (!preview) return;
        const initials = initialsFromPersonName(nameInput?.value || client.name || '');
        preview.textContent = initials || 'U';
      };
      citySelect?.addEventListener('change', async () => {
        if (ljSelectValue(citySelect) !== DISPATCH_NEW_LOCALITY_VALUE) return;
        const created = await askForNewDispatchLocality('');
        citySelect.innerHTML = renderDispatchLocalityOptions(created || client.city || '');
        ljSetSelectValue(citySelect, created || normalizeValue(client.city || ''));
      });
      nameInput?.addEventListener('input', syncPreview);
      syncPreview();
    };
    await openIosSwal({
      ljModal: true,
      title: 'Clientes de reparto',
      width: 'min(860px,96vw)',
      html: '<div data-dispatch-clients-host></div>',
      confirmButtonText: 'Cerrar',
      didOpen: (popup) => {
        renderList(popup);
        popup.addEventListener('input', (event) => {
          const search = event.target.closest('#dispatchClientsManagerSearch');
          if (!search) return;
          query = normalizeValue(search.value);
          page = 1;
          renderList(popup);
        });
        popup.addEventListener('click', async (event) => {
          const pageBtn = event.target.closest('[data-client-page]');
          if (pageBtn) {
            page += pageBtn.dataset.clientPage === 'next' ? 1 : -1;
            renderList(popup);
            return;
          }
          if (event.target.closest('[data-client-create-inline]')) {
            const created = await openCreateDispatchClient('');
            if (created) {
              page = 1;
              query = '';
              renderList(popup);
            }
            return;
          }
          const editBtn = event.target.closest('[data-client-edit]');
          if (editBtn) {
            mode = 'edit';
            editingId = editBtn.dataset.clientEdit;
            renderEdit(popup, editingId);
            return;
          }
          if (event.target.closest('[data-client-edit-back]')) {
            mode = 'list';
            editingId = '';
            renderList(popup);
            return;
          }
          const saveBtn = event.target.closest('[data-client-edit-save]');
          if (saveBtn) {
            const id = saveBtn.dataset.clientEditSave;
            const current = safeObject(state.reparto.clients?.[id]);
            if (!current.id) return;
            const name = normalizeValue(popup.querySelector('#dispatchClientEditName')?.value);
            const doc = normalizeValue(popup.querySelector('#dispatchClientEditDoc')?.value);
            const address = normalizeValue(popup.querySelector('#dispatchClientEditAddress')?.value);
            const city = normalizeValue(ljSelectValue(popup.querySelector('#dispatchClientEditCity')));
            const province = normalizeValue(ljSelectValue(popup.querySelector('#dispatchClientEditProvince'))) || 'Santa Fe';
            const country = normalizeValue(popup.querySelector('#dispatchClientEditCountry')?.value) || 'Argentina';
            if (!name || !doc || !address || !city) {
              await openIosSwal({ title: 'Datos incompletos', html: '<p>Completá nombre, documento, dirección y localidad.</p>', icon: 'warning' });
              return;
            }
            state.reparto.clients[id] = { ...current, name, doc, address, city, province, country, initials: initialsFromPersonName(name) || current.initials || 'U', updatedAt: nowTs() };
            await ensureDispatchLocalitySaved(city);
            if (state.dispatchDraft?.clientId === id) {
              state.dispatchDraft.clientName = name;
              state.dispatchDraft.clientAddress = address;
              state.dispatchDraft.clientCity = city;
              state.dispatchDraft.clientProvince = province;
              state.dispatchDraft.clientCountry = country;
            }
            await persistRepartoStore();
            await openIosSwal({ title: 'Cliente actualizado', html: '<p>Se guardaron los cambios.</p>', icon: 'success' });
            mode = 'list';
            editingId = '';
            renderList(popup);
            if (state.dispatchCreateMode && state.dispatchDraft) renderDispatchCreate(state.dispatchDraft);
          }
        });
      }
    });
  };

  const openCreateDispatchVehicle = async () => {
    const result = await openIosSwal({
      title: 'Nueva UTA / URA',
      customClass: { popup: 'dispatch-vehicle-alert' },
      html: '<div class="swal-stack-fields text-start"><sl-input id="dispatchVehicleNumber" class="swal2-input" placeholder="Número de URA / UTA"></sl-input><sl-input id="dispatchVehiclePatent" class="swal2-input" placeholder="Patente"></sl-input><sl-input id="dispatchVehicleBrand" class="swal2-input" placeholder="Marca"></sl-input><sl-input id="dispatchVehicleType" class="swal2-input" value="Camión" placeholder="Tipo"></sl-input><input id="dispatchVehicleExpiry" class="lj-input swal2-input" placeholder="Vencimiento"><label for="dispatchVehicleFile" class="inventario-upload-dropzone"><i class="fa-regular fa-file"></i><span id="dispatchVehicleFileLabel">Adjunto: click o arrastrá</span></label><input id="dispatchVehicleFile" class="image-file-input inventario-hidden-file-input" type="file" accept="image/*,application/pdf" hidden></div>',
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        const expiryInput = document.getElementById('dispatchVehicleExpiry');
        const fileInput = document.getElementById('dispatchVehicleFile');
        const dropzone = document.querySelector('label[for="dispatchVehicleFile"]');
        const fileLabel = document.getElementById('dispatchVehicleFileLabel');
        if (window.flatpickr && expiryInput) {
          window.flatpickr(expiryInput, { locale: window.flatpickr.l10ns?.es || undefined, dateFormat: 'Y-m-d', altInput: true, altFormat: 'd/m/Y', allowInput: true, disableMobile: true });
        }
        fileInput?.addEventListener('change', () => {
          const file = fileInput.files?.[0];
          if (fileLabel) fileLabel.textContent = file ? `Adjunto: ${file.name}` : 'Adjunto: click o arrastrá';
        });
        dropzone?.addEventListener('dragover', (event) => {
          event.preventDefault();
          dropzone.classList.add('is-dragging');
        });
        dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragging'));
        dropzone?.addEventListener('drop', (event) => {
          event.preventDefault();
          dropzone.classList.remove('is-dragging');
          const file = event.dataTransfer?.files?.[0];
          if (!file || !fileInput) return;
          const dt = new DataTransfer();
          dt.items.add(file);
          fileInput.files = dt.files;
        });
      },
      preConfirm: async () => {
        const number = normalizeValue(document.getElementById('dispatchVehicleNumber')?.value);
        const patent = normalizeValue(document.getElementById('dispatchVehiclePatent')?.value);
        const brand = normalizeValue(document.getElementById('dispatchVehicleBrand')?.value);
        const type = normalizeValue(document.getElementById('dispatchVehicleType')?.value) || 'Camión';
        const expiryDate = normalizeValue(document.getElementById('dispatchVehicleExpiry')?.value);
        if (!number) return Swal.showValidationMessage('Completá el número de URA/UTA.');
        if (!patent) return Swal.showValidationMessage('Completá patente.');
        if (!brand) return Swal.showValidationMessage('Completá marca.');
        if (!type) return Swal.showValidationMessage('Completá tipo.');
        if (!expiryDate) return Swal.showValidationMessage('Completá vencimiento.');
        const file = document.getElementById('dispatchVehicleFile')?.files?.[0] || null;
        if (!file) return Swal.showValidationMessage('Adjuntá respaldo del vehículo.');
        let attachmentUrl = '';
        if (file) {
          const validType = [...ALLOWED_UPLOAD_TYPES, 'application/pdf'].includes(file.type);
          if (!validType) return Swal.showValidationMessage('Adjunto inválido (imagen o PDF).');
          if (file.size > MAX_UPLOAD_SIZE_BYTES) return Swal.showValidationMessage('El adjunto supera 5MB.');
          attachmentUrl = await uploadImageToStorage(file, 'reparto/vehiculos');
        }
        return {
          number,
          patent,
          brand,
          type,
          expiryDate,
          attachmentUrl
        };
      }
    });
    if (!result.isConfirmed) return null;
    const id = makeId('dispatch_vehicle');
    state.reparto.vehicles[id] = { id, ...result.value, createdAt: nowTs() };
    await persistRepartoStore();
    return state.reparto.vehicles[id];
  };

  const openEditDispatchVehicle = async (vehicleId) => {
    const current = safeObject(state.reparto.vehicles?.[vehicleId]);
    if (!current.id) return null;
    const result = await openIosSwal({
      title: 'Editar UTA / URA',
      customClass: { popup: 'dispatch-vehicle-alert' },
      html: `<div class="swal-stack-fields text-start"><sl-input id="dispatchVehicleEditNumber" class="swal2-input" placeholder="Número de URA / UTA" value="${escapeHtml(current.number || '')}"></sl-input><sl-input id="dispatchVehicleEditPatent" class="swal2-input" placeholder="Patente" value="${escapeHtml(current.patent || '')}"></sl-input><sl-input id="dispatchVehicleEditBrand" class="swal2-input" placeholder="Marca" value="${escapeHtml(current.brand || '')}"></sl-input><sl-input id="dispatchVehicleEditType" class="swal2-input" placeholder="Tipo" value="${escapeHtml(current.type || 'Camión')}"></sl-input><input id="dispatchVehicleEditExpiry" class="lj-input swal2-input" placeholder="Vencimiento" value="${escapeHtml(current.expiryDate || '')}"><label for="dispatchVehicleEditFile" class="inventario-upload-dropzone"><i class="fa-regular fa-file"></i><span id="dispatchVehicleEditFileLabel">${normalizeValue(current.attachmentUrl) ? 'Adjunto actual cargado (opcional reemplazar)' : 'Adjunto: click o arrastrá'}</span></label><input id="dispatchVehicleEditFile" class="image-file-input inventario-hidden-file-input" type="file" accept="image/*,application/pdf" hidden></div>`,
      showCancelButton: true,
      confirmButtonText: 'Guardar cambios',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        const expiryInput = document.getElementById('dispatchVehicleEditExpiry');
        const fileInput = document.getElementById('dispatchVehicleEditFile');
        const dropzone = document.querySelector('label[for="dispatchVehicleEditFile"]');
        const fileLabel = document.getElementById('dispatchVehicleEditFileLabel');
        if (window.flatpickr && expiryInput) {
          window.flatpickr(expiryInput, { locale: window.flatpickr.l10ns?.es || undefined, dateFormat: 'Y-m-d', altInput: true, altFormat: 'd/m/Y', allowInput: true, disableMobile: true, defaultDate: normalizeValue(current.expiryDate) || undefined });
        }
        fileInput?.addEventListener('change', () => {
          const file = fileInput.files?.[0];
          if (fileLabel) fileLabel.textContent = file ? `Adjunto: ${file.name}` : (normalizeValue(current.attachmentUrl) ? 'Adjunto actual cargado (opcional reemplazar)' : 'Adjunto: click o arrastrá');
        });
        dropzone?.addEventListener('dragover', (event) => {
          event.preventDefault();
          dropzone.classList.add('is-dragging');
        });
        dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragging'));
        dropzone?.addEventListener('drop', (event) => {
          event.preventDefault();
          dropzone.classList.remove('is-dragging');
          const file = event.dataTransfer?.files?.[0];
          if (!file || !fileInput) return;
          const dt = new DataTransfer();
          dt.items.add(file);
          fileInput.files = dt.files;
        });
      },
      preConfirm: async () => {
        const number = normalizeValue(document.getElementById('dispatchVehicleEditNumber')?.value);
        const patent = normalizeValue(document.getElementById('dispatchVehicleEditPatent')?.value);
        const brand = normalizeValue(document.getElementById('dispatchVehicleEditBrand')?.value);
        const type = normalizeValue(document.getElementById('dispatchVehicleEditType')?.value) || 'Camión';
        const expiryDate = normalizeValue(document.getElementById('dispatchVehicleEditExpiry')?.value);
        if (!number) return Swal.showValidationMessage('Completá el número de URA/UTA.');
        if (!patent) return Swal.showValidationMessage('Completá patente.');
        if (!brand) return Swal.showValidationMessage('Completá marca.');
        if (!type) return Swal.showValidationMessage('Completá tipo.');
        if (!expiryDate) return Swal.showValidationMessage('Completá vencimiento.');
        const file = document.getElementById('dispatchVehicleEditFile')?.files?.[0] || null;
        let attachmentUrl = normalizeValue(current.attachmentUrl);
        if (file) {
          const validType = [...ALLOWED_UPLOAD_TYPES, 'application/pdf'].includes(file.type);
          if (!validType) return Swal.showValidationMessage('Adjunto inválido (imagen o PDF).');
          if (file.size > MAX_UPLOAD_SIZE_BYTES) return Swal.showValidationMessage('El adjunto supera 5MB.');
          attachmentUrl = await uploadImageToStorage(file, 'reparto/vehiculos');
        }
        return { number, patent, brand, type, expiryDate, attachmentUrl };
      }
    });
    if (!result.isConfirmed) return null;
    state.reparto.vehicles[vehicleId] = { ...current, ...result.value, id: vehicleId, updatedAt: nowTs() };
    await persistRepartoStore();
    const label = formatDispatchVehicleLabel(state.reparto.vehicles[vehicleId]);
    if (state.dispatchDraft?.vehicleId === vehicleId) state.dispatchDraft.vehicleSearch = label;
    if (state.dispatchXlsxDraft?.vehicleId === vehicleId) state.dispatchXlsxDraft.vehicleSearch = label;
    if (state.dispatchMode && state.dispatchCreateMode && state.dispatchDraft) renderDispatchCreate(state.dispatchDraft);
    if (state.dispatchMode && state.dispatchXlsxMode && state.dispatchXlsxDraft) renderDispatchXlsxCreate(state.dispatchXlsxDraft);
    return state.reparto.vehicles[vehicleId];
  };

  const openDispatchVehiclesManager = async () => {
    const rows = Object.values(safeObject(state.reparto.vehicles || {}));
    const html = rows.length
      ? `<sl-input id="dispatchVehiclesSearchInput" type="search" class="dispatch-vehicles-search-group" placeholder="Buscar por número, patente o marca" autocomplete="off"><i slot="prefix" class="fa-solid fa-magnifying-glass"></i></sl-input><div id="dispatchVehiclesManagerList" class="dispatch-vehicles-manager-list">${rows.map((item) => {
        const meta = getDispatchVehicleExpiryMeta(item);
        return `<div class="dispatch-vehicle-manager-card tone-${meta.tone}" data-vehicle-search="${escapeHtml(normalizeLower(`${item.number || ''} ${item.patent || ''} ${item.brand || ''} ${item.type || ''}`))}"><p><strong>${escapeHtml(formatDispatchVehicleLabel(item))}</strong></p><small>${escapeHtml(item.brand || '-')} · ${escapeHtml(item.patent || '-')}</small><div class="dispatch-vehicle-manager-actions"><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-vehicle-edit="${escapeHtml(item.id)}"><i slot="prefix" class="fa-solid fa-pen"></i><span>Editar</span></sl-button><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-vehicle-view="${escapeHtml(item.id)}"><i slot="prefix" class="fa-regular fa-eye"></i><span>Adjunto</span></sl-button><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-vehicle-upload="${escapeHtml(item.id)}"><i slot="prefix" class="fa-solid fa-upload"></i><span>Reemplazar</span></sl-button><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-vehicle-clear="${escapeHtml(item.id)}"><i slot="prefix" class="fa-solid fa-paperclip"></i><span>Quitar</span></sl-button><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-vehicle-toggle="${escapeHtml(item.id)}"><i slot="prefix" class="fa-solid fa-toggle-${item.enabled === false ? 'off' : 'on'}"></i><span>${item.enabled === false ? 'Deshabilitado' : 'Habilitado'}</span></sl-button><sl-button size="small" variant="default" type="button" class="lj-icon-btn is-danger inventario-threshold-btn" data-vehicle-delete="${escapeHtml(item.id)}" title="Eliminar" aria-label="Eliminar"><i class="fa-solid fa-trash"></i></sl-button></div></div>`;
      }).join('')}</div>`
      : '<p>No hay unidades cargadas.</p>';
    const result = await openIosSwal({
      ljModal: true,
      title: 'Gestionar UTA/URA',
      html,
      width: 'min(980px,96vw)',
      confirmButtonText: 'Cerrar',
      didOpen: () => {
        const box = Swal.getHtmlContainer();
        const refreshVehiclesManagerList = () => {
          const list = box?.querySelector('#dispatchVehiclesManagerList');
          if (!list) return;
          const rowsLive = Object.values(safeObject(state.reparto.vehicles || {}));
          list.innerHTML = rowsLive.map((item) => {
            const meta = getDispatchVehicleExpiryMeta(item);
            return `<div class="dispatch-vehicle-manager-card tone-${meta.tone}" data-vehicle-search="${escapeHtml(normalizeLower(`${item.number || ''} ${item.patent || ''} ${item.brand || ''} ${item.type || ''}`))}"><p><strong>${escapeHtml(formatDispatchVehicleLabel(item))}</strong></p><small>${escapeHtml(item.brand || '-')} · ${escapeHtml(item.patent || '-')}</small><div class="dispatch-vehicle-manager-actions"><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-vehicle-edit="${escapeHtml(item.id)}"><i slot="prefix" class="fa-solid fa-pen"></i><span>Editar</span></sl-button><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-vehicle-view="${escapeHtml(item.id)}"><i slot="prefix" class="fa-regular fa-eye"></i><span>Adjunto</span></sl-button><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-vehicle-upload="${escapeHtml(item.id)}"><i slot="prefix" class="fa-solid fa-upload"></i><span>Reemplazar</span></sl-button><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-vehicle-clear="${escapeHtml(item.id)}"><i slot="prefix" class="fa-solid fa-paperclip"></i><span>Quitar</span></sl-button><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-vehicle-toggle="${escapeHtml(item.id)}"><i slot="prefix" class="fa-solid fa-toggle-${item.enabled === false ? 'off' : 'on'}"></i><span>${item.enabled === false ? 'Deshabilitado' : 'Habilitado'}</span></sl-button><sl-button size="small" variant="default" type="button" class="lj-icon-btn is-danger inventario-threshold-btn" data-vehicle-delete="${escapeHtml(item.id)}" title="Eliminar" aria-label="Eliminar"><i class="fa-solid fa-trash"></i></sl-button></div></div>`;
          }).join('') || '<p>No hay unidades cargadas.</p>';
        };
        const searchInput = box?.querySelector('#dispatchVehiclesSearchInput');
        searchInput?.addEventListener('input', () => {
          const query = normalizeLower(searchInput.value);
          box.querySelectorAll('.dispatch-vehicle-manager-card[data-vehicle-search]').forEach((card) => {
            const hay = normalizeLower(card.getAttribute('data-vehicle-search') || '');
            card.classList.toggle('d-none', Boolean(query) && !hay.includes(query));
          });
        });
        
        box?.addEventListener('click', async (ev) => {
          const id = ev.target.closest('[data-vehicle-edit],[data-vehicle-view],[data-vehicle-upload],[data-vehicle-clear],[data-vehicle-toggle],[data-vehicle-delete]')?.dataset.vehicleEdit
            || ev.target.closest('[data-vehicle-view]')?.dataset.vehicleView
            || ev.target.closest('[data-vehicle-upload]')?.dataset.vehicleUpload
            || ev.target.closest('[data-vehicle-clear]')?.dataset.vehicleClear
            || ev.target.closest('[data-vehicle-toggle]')?.dataset.vehicleToggle
            || ev.target.closest('[data-vehicle-delete]')?.dataset.vehicleDelete;
          if (!id) return;
          const vehicle = safeObject(state.reparto.vehicles[id]);
          if (!vehicle.id) return;
          if (ev.target.closest('[data-vehicle-edit]')) {
            await openEditDispatchVehicle(id);
            refreshVehiclesManagerList();
            return;
          }
          if (ev.target.closest('[data-vehicle-view]')) {
            if (!vehicle.attachmentUrl) {
              await openIosSwal({ title: 'Sin adjunto', html: '<p>No hay adjunto cargado.</p>', icon: 'info' });
            } else if (typeof window.laJamoneraOpenImageViewer === 'function') {
              await window.laJamoneraOpenImageViewer([{ invoiceImageUrls: [vehicle.attachmentUrl] }], 0, 'Adjunto UTA/URA');
            } else {
              window.open(vehicle.attachmentUrl, '_blank', 'noopener,noreferrer');
            }
            return;
          }
          if (ev.target.closest('[data-vehicle-upload]')) {
            const pick = await openIosSwal({ title: 'Reemplazar adjunto', customClass: { popup: 'dispatch-vehicle-replace-alert' }, html: '<div class="dispatch-vehicle-replace-wrap"><label for="vehicleReplaceFile" class="inventario-upload-dropzone"><i class="fa-solid fa-upload"></i><span id="vehicleReplaceLabel">Seleccioná un archivo PDF o imagen</span></label><input id="vehicleReplaceFile" type="file" class="inventario-hidden-file-input" accept="image/*,application/pdf"></div>', showCancelButton: true, confirmButtonText: 'Subir', didOpen: () => { const fileInput = document.getElementById('vehicleReplaceFile'); const label = document.getElementById('vehicleReplaceLabel'); fileInput?.addEventListener('change', () => { const file = fileInput.files?.[0]; if (label) label.textContent = file ? file.name : 'Seleccioná un archivo PDF o imagen'; }); }, preConfirm: async () => {
              const file = document.getElementById('vehicleReplaceFile')?.files?.[0];
              if (!file) return Swal.showValidationMessage('Seleccioná un archivo.');
              if (![...ALLOWED_UPLOAD_TYPES, 'application/pdf'].includes(file.type)) return Swal.showValidationMessage('Sólo imagen o PDF.');
              if (file.size > MAX_UPLOAD_SIZE_BYTES) return Swal.showValidationMessage('Máximo 5MB.');
              return uploadImageToStorage(file, 'reparto/vehiculos');
            } });
            if (pick.isConfirmed && pick.value) {
              state.reparto.vehicles[id].attachmentUrl = pick.value;
              await persistRepartoStore();
              refreshVehiclesManagerList();
            }
            return;
          }
          if (ev.target.closest('[data-vehicle-clear]')) {
            state.reparto.vehicles[id].attachmentUrl = '';
            await persistRepartoStore();
            refreshVehiclesManagerList();
            return;
          }
          if (ev.target.closest('[data-vehicle-toggle]')) {
            state.reparto.vehicles[id].enabled = state.reparto.vehicles[id].enabled === false;
            await persistRepartoStore();
            refreshVehiclesManagerList();
            return;
          }
          if (ev.target.closest('[data-vehicle-delete]')) {
            // El guardado del Reparto entero no borra los registros que faltan (el vehículo seguía en la base y
            // volvía a aparecer al reconstruir índices): se elimina por su ruta, igual que las salidas.
            // Primero se borra en la base y recién después de la pantalla: si el servidor lo rechaza (p. ej. sin
            // permiso para borrar) se avisa y el vehículo sigue en la lista, igual que en la base.
            try {
              await window.dbLaJamoneraRest.write(`${REPARTO_PATH}/vehicles/${id}`, null);
              delete state.reparto.vehicles[id];
            } catch (error) {
              console.error('[Producción] No se pudo eliminar el vehículo:', error);
              const sinPermiso = /sin_permiso/i.test(String(error?.message || error?.code || ''));
              await openIosSwal({
                title: 'No se pudo eliminar',
                html: sinPermiso
                  ? '<p>Tu usuario no tiene permiso para eliminar vehículos.</p>'
                  : `<p>No se pudo eliminar el vehículo. Revisá la conexión y probá de nuevo.</p>${error?.message ? `<p class="text-muted" style="font-size:.85rem"><strong>Detalle:</strong> ${escapeHtml(error.message)}</p>` : ''}`,
                icon: 'error',
                confirmButtonText: 'Entendido'
              });
            }
            refreshVehiclesManagerList();
          }
        });
      }
    });
    return result.isConfirmed;
  };
  const showRestoringStockOverlay = (title = 'Restaurando stock...') => {
    Swal.fire({
      title,
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Restaurando stock"></sl-spinner></div>',
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      customClass: {
        popup: 'ios-alert ingredientes-alert ingredientes-saving-alert',
        title: 'ios-alert-title',
        htmlContainer: 'ios-alert-text ingredientes-saving-html'
      }
    });
  };

  const cancelProduction = async (registro) => {
    const productionId = normalizeValue(registro?.id);
    if (!productionId) return;
    if (registro.__indexLite || !isRegistroDetailHydrated(registro)) {
      // Llegó la fila del índice (falló la lectura del detalle): no trae los lotes usados, así que eliminarla
      // borraba la producción SIN devolver el stock y avisaba «se restauró el stock». Se relee; si el servidor
      // no responde, no se toca nada.
      let exists = null;
      try {
        window.dbLaJamoneraRest.clearCache?.(`${REGISTROS_PATH}/${productionId}`);
        exists = await window.dbLaJamoneraRest.read(`${REGISTROS_PATH}/${productionId}`);
      } catch (error) {
        await openIosSwal({ title: 'No se pudo cargar la producción', html: '<p>No se pudo leer el detalle de esta producción, así que no se eliminó nada. Revisá la conexión y probá de nuevo.</p>', icon: 'error', confirmButtonText: 'Entendido' });
        return false;
      }
      if (exists && typeof exists === 'object' && Object.keys(exists).length) {
        failedRegistroDetailIds.delete(productionId);
        const full = await ensureRegistroDetail(productionId);
        if (!full || full.__indexLite || !isRegistroDetailHydrated(full)) {
          await openIosSwal({ title: 'No se pudo cargar la producción', html: '<p>No se pudo leer el detalle de esta producción, así que no se eliminó nada. Revisá la conexión y probá de nuevo.</p>', icon: 'error', confirmButtonText: 'Entendido' });
          return false;
        }
        registro = full;
      }
    }
    try {
      await ensureRepartoRecordsLoaded();
    } catch (error) {
      await openIosSwal({ title: 'No se pudo verificar', html: `<p>${escapeHtml(error.message)} No se eliminó nada.</p>`, icon: 'error', confirmButtonText: 'Entendido' });
      return false;
    }
    const linkedDispatch = getDispatchRecordsList().filter((row) => (Array.isArray(row?.products) ? row.products : []).some((product) => (Array.isArray(product?.allocations) ? product.allocations : []).some((allocation) => normalizeValue(allocation?.productionId) === productionId)));
    if (linkedDispatch.length) {
      await openIosSwal({ title: 'Eliminación bloqueada', html: '<p>Esta producción está asociada a una salida de productos. Eliminá primero los repartos vinculados.</p>', icon: 'warning' });
      return;
    }
    const isLoteAntiguo = Boolean(registro.loteAntiguo);
    const confirmDelete = await openIosSwal({
      title: 'Eliminar producción',
      html: isLoteAntiguo
        ? '<p>Se eliminará la producción de <strong>lote antiguo</strong> y su trazabilidad. No hay stock que restaurar (esta producción nunca tocó inventario).</p><small>Esta acción no se puede deshacer.</small>'
        : '<p>Se eliminará la producción, se restaurará el stock de insumos usados y se limpiarán los movimientos relacionados del historial.</p><small>Esta acción no se puede deshacer.</small>',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar'
    });
    if (!confirmDelete.isConfirmed) return;
    const auth = await askSensitivePassword(window.LJ_BACKEND === 'supabase' ? 'Confirmá con tu contraseña' : 'Clave general requerida', '<p>Confirmá para eliminar la producción y revertir su impacto.</p>', true);
    if (!auth.isConfirmed) return;
    showRestoringStockOverlay(isLoteAntiguo ? 'Eliminando producción...' : 'Restaurando stock...');
    try {
      if (isLoteAntiguo) {
        // Lote antiguo: nunca descontó stock ni registró movimiento en producto.
        // Sólo borramos el registro y su trazabilidad pública; NO restauramos nada.
        const registros = deepClone(state.registros);
        const previous = deepClone(registros[productionId]);
        delete registros[productionId];
        await window.dbLaJamoneraRest.write(`${REGISTROS_PATH}/${productionId}`, null);
        await removePublicTrace(productionId);
        await appendAudit({ action: 'produccion_lote_antiguo_eliminada', productionId, before: previous, after: null, reason: auth.value.reason });
        state.registros = registros;
        await refreshAfterMutation();
        if (Swal.isVisible()) Swal.close();
        await openIosSwal({ title: 'Producción eliminada', html: `<p>Se eliminó ${productionId} (lote antiguo).</p>`, icon: 'success', confirmButtonText: 'Entendido' });
        return true;
      }
      await ensureInventoryDetailsForIds(getInventoryIdsFromPlans({ ingredientPlans: registro.lots || [] }), { force: true, strict: true });
      const latestInventory = safeObject(state.inventario);
      const cancelBaseline = captureInventoryBaseline(getInventoryIdsFromPlans({ ingredientPlans: registro.lots || [] }), latestInventory);
      const restored = applyPlanOnInventory(latestInventory, { ingredientPlans: registro.lots || [] }, productionId, registro.productionDate, 'restore');
      const registros = deepClone(state.registros);
      const previous = deepClone(registros[productionId]);
      delete registros[productionId];
      removeRecipeMovementsBySource({ recipeId: registro.recipeId, sourceId: productionId, sourceCode: productionId });
      await writeInventoryRecordsForPlans(restored, { ingredientPlans: registro.lots || [] }, { baseline: cancelBaseline });
      await window.dbLaJamoneraRest.write(`${REGISTROS_PATH}/${productionId}`, null);
      await removePublicTrace(productionId);
      const recipeIndexPath = `${REPARTO_PATH}/productIndex/${normalizeValue(registro.recipeId)}`;
      if (normalizeValue(registro.recipeId)) {
        await window.dbLaJamoneraRest.write(recipeIndexPath, stripUndefinedDeep(safeObject(state.reparto?.productIndex?.[registro.recipeId])));
      }
      await appendAudit({ action: 'produccion_eliminada', productionId, before: previous, after: null, reason: auth.value.reason });
      state.inventario = restored;
      state.registros = registros;
      await refreshAfterMutation();
      if (Swal.isVisible()) Swal.close();
      await openIosSwal({ title: 'Producción eliminada', html: `<p>Se eliminó ${productionId} y se restauró el stock.</p>`, icon: 'success', confirmButtonText: 'Entendido' });
      return true;
    } catch (error) {
      console.error('[Producción] Falló al eliminar la producción:', error);
      if (Swal.isVisible()) Swal.close();
      // Reintentar es seguro: la devolución de stock sólo toma los consumos que todavía tengan este ID.
      await openIosSwal({ title: 'No se pudo eliminar', html: `<p>Ocurrió un error restaurando stock. Intentá nuevamente.</p>${error?.message ? `<p class="text-muted" style="font-size:.85rem"><strong>Detalle:</strong> ${escapeHtml(error.message)}</p>` : ''}`, icon: 'error' });
      return false;
    }
  };


  const refreshAfterMutation = async () => {
    await refreshData({ silent: true });
    if (state.historyMode) renderHistoryTable();
    if (state.dispatchMode) {
      if (state.dispatchCreateMode) {
        renderDispatchCreate();
      } else {
        renderDispatchMain();
      }
    }
    if (state.view === 'editor' && state.activeRecipeId) {
      await renderEditor(state.activeRecipeId);
    } else if (state.view === 'list') {
      renderList();
    }
  };

  const deleteDispatchRecord = async (dispatchRow) => {
    const dispatchId = normalizeValue(dispatchRow?.id);
    if (!dispatchId) return;
    const confirmDelete = await openIosSwal({
      title: 'Eliminar salida de productos',
      html: '<p>Se eliminará la salida, se restaurará el stock disponible y se limpiarán los movimientos relacionados del historial.</p><small>Esta acción no se puede deshacer.</small>',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar'
    });
    if (!confirmDelete.isConfirmed) return;
    const auth = await askSensitivePassword(window.LJ_BACKEND === 'supabase' ? 'Confirmá con tu contraseña' : 'Clave general requerida', '<p>Confirmá para eliminar la salida de productos.</p>', true);
    if (!auth.isConfirmed) return;
    showRestoringStockOverlay();
    try {
      const repartoNext = normalizeDispatchStore(deepClone(state.reparto));
      const previous = deepClone(repartoNext.registros[dispatchId]);
      delete repartoNext.registros[dispatchId];
      state.reparto = repartoNext;
      (Array.isArray(dispatchRow?.products) ? dispatchRow.products : []).forEach((product) => {
        removeRecipeMovementsBySource({ recipeId: product.recipeId, sourceId: dispatchId, sourceCode: dispatchRow.code });
      });
      await window.dbLaJamoneraRest.write(`${REPARTO_PATH}/registros/${dispatchId}`, null);
      const affectedRecipeIds = [...new Set((Array.isArray(dispatchRow?.products) ? dispatchRow.products : [])
        .map((product) => normalizeValue(product.recipeId))
        .filter(Boolean))];
      await Promise.all(affectedRecipeIds.map((recipeId) =>
        window.dbLaJamoneraRest.write(`${REPARTO_PATH}/productIndex/${recipeId}`, stripUndefinedDeep(safeObject(state.reparto?.productIndex?.[recipeId])))));
      await appendAudit({ action: 'reparto_eliminado', dispatchId, before: previous, after: null, reason: auth.value.reason });
      if (state.dispatchMode && !state.dispatchCreateMode && !state.dispatchXlsxMode) {
        renderDispatchHistoryTable();
      }
      if (Swal.isVisible()) Swal.close();
      await openIosSwal({ title: 'Salida eliminada', html: `<p>Se eliminó ${escapeHtml(dispatchRow.code || dispatchId)} y se restauró el stock disponible.</p>`, icon: 'success' });
    } catch (error) {
      if (Swal.isVisible()) Swal.close();
      await openIosSwal({ title: 'No se pudo eliminar', html: '<p>Ocurrió un error restaurando stock. Intentá nuevamente.</p>', icon: 'error' });
    }
  };

  const editProduction = async (registro) => {
    if (registro.status === 'anulada') {
      await openIosSwal({ title: 'No editable', html: '<p>Una producción anulada no puede editarse.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }
    if (registro.loteAntiguo) {
      await openIosSwal({ title: 'No editable', html: '<p>Una producción de <strong>lote antiguo</strong> (retroactiva) no puede editarse. Si necesitás corregirla, eliminala y cargala de nuevo.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }
    const auth = await askSensitivePassword('Editar producción', '<p>Se recalculará el consumo FEFO.</p>', true);
    if (!auth.isConfirmed) return;
    const form = await openIosSwal({
      title: `Editar ${registro.id}`,
      html: `<div class="swal-stack-fields"><sl-input id="editQty" type="number" min="0.1" step="0.01" class="swal2-input" value="${Number(registro.quantityKg || 0).toFixed(2)}"></sl-input><sl-input id="editDate" type="date" class="swal2-input" value="${registro.productionDate || toIsoDate()}"></sl-input><sl-textarea id="editObs" class="swal2-textarea" resize="auto" value="${escapeHtml(registro.observations || '')}"></sl-textarea></div>`,
      showCancelButton: true,
      confirmButtonText: 'Guardar cambios',
      cancelButtonText: 'Cancelar',
      preConfirm: () => ({ qty: parsePositive(document.getElementById('editQty')?.value, 0), date: normalizeValue(document.getElementById('editDate')?.value), obs: normalizeValue(document.getElementById('editObs')?.value) })
    });
    if (!form.isConfirmed) return;
    const recipe = state.recetas[registro.recipeId];
    if (!recipe) return;
    await ensureInventoryDetailsForRecipe(recipe, { force: true });
    const currentInventory = safeObject(state.inventario);
    const restored = applyPlanOnInventory(currentInventory, { ingredientPlans: registro.lots || [] }, registro.id, registro.productionDate, 'restore');
    const backup = state.inventario;
    state.inventario = restored;
    const plan = buildPlanForRecipe(recipe, form.value.qty, form.value.date || toIsoDate());
    state.inventario = backup;
    if (!plan.isValid) {
      await openIosSwal({ title: 'No se puede editar', html: `<p>${plan.conflicts.join('<br>')}</p>`, icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }
    const consumed = applyPlanOnInventory(restored, plan, registro.id, form.value.date || toIsoDate(), 'consume');
    const packagingMeta = getRecipePackagingMeta(recipe, form.value.date || toIsoDate());
    const agingDaysAtProduction = Number(packagingMeta.agingDays || 0);
    const packagingDate = packagingMeta.packagingDate;
    const registros = deepClone(state.registros);
    const prev = deepClone(registros[registro.id]);
    const snapshotIngredientPlans = enrichIngredientPlansWithSnapshots(plan.ingredientPlans);
    registros[registro.id] = {
      ...registro,
      quantityKg: Number(form.value.qty.toFixed(2)),
      productionDate: form.value.date || toIsoDate(),
      observations: form.value.obs,
      lots: snapshotIngredientPlans,
      agingDaysAtProduction,
      packagingDate,
      frozenShelfLifeExtensionAtProduction: Boolean(recipe.frozenShelfLifeExtension || recipe.freezingShelfLifeExtension || recipe.extendedByFreezing),
      packagingDelayTypeAtProduction: packagingMeta.type,
      packagingDelayLabelAtProduction: packagingMeta.label,
      editedAt: nowTs(),
      editedBy: getCurrentUserLabel(),
      editReason: auth.value.reason,
      traceability: {
        ...safeObject(registro.traceability),
        product: {
          ...safeObject(registro.traceability?.product),
          packagingDelayType: packagingMeta.type,
          packagingDelayLabel: packagingMeta.label,
          frozenShelfLifeExtension: Boolean(recipe.frozenShelfLifeExtension || recipe.freezingShelfLifeExtension || recipe.extendedByFreezing)
        },
        ingredients: snapshotIngredientPlans.map((ingredientPlan) => {
          const hasSiblingSubstitute = hasSubstituteSibling(snapshotIngredientPlans, ingredientPlan);
          return {
          ingredientId: ingredientPlan.ingredientId,
          ingredientName: ingredientPlan.ingredientName,
          ingredientImageUrl: normalizeValue(state.ingredientes[ingredientPlan.ingredientId]?.imageUrl || safeObject(registro.traceability).ingredients?.find((item) => normalizeValue(item?.ingredientId) === normalizeValue(ingredientPlan.ingredientId))?.ingredientImageUrl),
          requiredQty: getIngredientPlanUsedQty(ingredientPlan, { hasSiblingSubstitute }),
          unit: normalizeValue(ingredientPlan.ingredientUnit || ''),
          lots: (Array.isArray(ingredientPlan.lots) ? ingredientPlan.lots : []).map((lot) => ({
            entryId: lot.entryId,
            lotNumber: lot.lotNumber,
            takeQty: lot.takeQty,
            unit: lot.unit,
            expiryDate: lot.expiryDate,
            provider: lot.provider,
            providerRne: normalizeRneRecord(safeObject(lot.providerRne)),
            invoiceNumber: lot.invoiceNumber,
            invoiceImageUrls: Array.isArray(lot.invoiceImageUrls) ? lot.invoiceImageUrls : [],
            ptNumero: lot.ptNumero || '', ptFila: lot.ptFila || null,
            ptFileUrls: Array.isArray(lot.ptFileUrls) ? lot.ptFileUrls : [], loteDetalle: lot.loteDetalle || null
          }))
        };
        })
      }
    };
    await writeInventoryRecordsForPlans(consumed, { ingredientPlans: registro.lots || [] }, plan);
    await window.dbLaJamoneraRest.write(`${REGISTROS_PATH}/${registro.id}`, registros[registro.id]);
    await appendAudit({ action: 'produccion_editada', productionId: registro.id, before: prev, after: registros[registro.id], reason: auth.value.reason });
    state.inventario = consumed;
    state.registros = registros;
    renderHistoryTable();
    await openIosSwal({ title: 'Producción editada', html: `<p>${registro.id} fue recalculada y guardada.</p>`, icon: 'success', confirmButtonText: 'Entendido' });
  };

  const getRneExpiryMeta = () => {
    const hasAttachment = Boolean(normalizeValue(state.config?.rne?.attachmentUrl));
    if (Boolean(state.config?.rne?.infiniteExpiry)) {
      return { visible: false, days: null, tone: 'ok', text: 'RNE con vencimiento infinito (∞).', hasAttachment, infinite: true };
    }
    const expiryIso = normalizeValue(state.config?.rne?.expiryDate);
    if (!expiryIso) return { visible: false, days: null, tone: 'none', text: '', hasAttachment, infinite: false };
    const expiryTs = new Date(`${expiryIso}T00:00:00`).getTime();
    if (!Number.isFinite(expiryTs)) return { visible: false, days: null, tone: 'none', text: '', hasAttachment, infinite: false };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Math.ceil((expiryTs - today.getTime()) / (1000 * 60 * 60 * 24));
    const tone = days < 0 ? 'danger' : days < 60 ? 'danger' : days < 180 ? 'warning' : 'ok';
    const text = days < 0
      ? `El RNE de la Jamonera venció hace ${Math.abs(days)} días (${formatIsoEs(expiryIso)}).`
      : `El RNE de la Jamonera vence en ${days} días (${formatIsoEs(expiryIso)}).`;
    const visible = tone === 'warning' || tone === 'danger';
    return { visible, days, tone, text, hasAttachment, infinite: false };
  };

  const renderRneExpiryAlert = () => {
    if (!nodes.rneAlert) return;
    const meta = getRneExpiryMeta();
    nodes.rneAlert.className = `produccion-rne-expiry-alert ${meta.visible ? '' : 'd-none'} ${meta.tone === 'danger' ? 'is-danger' : meta.tone === 'ok' ? 'is-ok' : 'is-warning'}`.trim();
    if (!meta.visible) {
      nodes.rneAlert.innerHTML = '';
      return;
    }
    nodes.rneAlert.innerHTML = `<sl-icon name="${meta.tone === 'danger' ? 'exclamation-octagon-fill' : meta.tone === 'ok' ? 'check-circle-fill' : 'exclamation-triangle-fill'}"></sl-icon><span>${escapeHtml(meta.text)}</span>`;
  };

  const renderModalRneBadge = () => {
    if (!nodes.modalTitle) return;
    const meta = getRneExpiryMeta();
    const attachmentLabel = meta.hasAttachment ? 'RNE adjunto' : 'Sin adjunto';
    let expiryBadge = '';
    if (meta.infinite) {
      expiryBadge = '<span class="produccion-modal-rne-badge is-ok"><sl-icon name="infinity"></sl-icon>RNE</span>';
    } else if (meta.days != null) {
      const expiryLabel = meta.days < 0 ? `Vencido hace ${Math.abs(meta.days)} días` : `Vence en ${meta.days} días`;
      expiryBadge = `<span class="produccion-modal-rne-badge ${meta.tone === 'danger' ? 'is-danger' : meta.tone === 'warning' ? 'is-warning' : 'is-ok'}"><sl-icon name="clock-history"></sl-icon>${escapeHtml(expiryLabel)}</span>`;
    }
    const attachmentBadge = `<span class="produccion-modal-rne-badge ${meta.hasAttachment ? 'is-ok' : 'is-warning'}"><sl-icon name="paperclip"></sl-icon>${attachmentLabel}</span>`;
    if (!expiryBadge) {
      nodes.modalTitle.innerHTML = `Producción <span class="produccion-modal-rne-badges">${attachmentBadge}</span>`;
      return;
    }
    nodes.modalTitle.innerHTML = `Producción <span class="produccion-modal-rne-badges">${attachmentBadge}${expiryBadge}</span>`;
  };

  // === Agrupaciones de recetas =================================================
  // Las "recipeGroups" son carpetas con imagen para clasificar recetas (ej.
  // "Embutidos", "Salsas"). Cada receta puede tener `recipeGroupId` que apunta
  // a un grupo. La barra superior se renderiza con `renderRecipeGroups()` y
  // se filtra el listado por `state.activeRecipeGroupId`.
  // -----------------------------------------------------------------------------
  const getRecipeGroupsList = () =>
    Object.values(safeObject(state.recipeGroups))
      .filter((g) => g && g.id)
      .sort((a, b) => {
        const oa = Number(a.order || 0);
        const ob = Number(b.order || 0);
        if (oa !== ob) return oa - ob;
        return String(a.name || '').localeCompare(String(b.name || ''), 'es');
      });

  const getRecipesByGroupCount = () => {
    const counts = {};
    Object.values(safeObject(state.recetas)).forEach((r) => {
      const gid = normalizeValue(r?.recipeGroupId);
      if (!gid) return;
      counts[gid] = Number(counts[gid] || 0) + 1;
    });
    return counts;
  };

  const persistRecipeGroups = async () =>
    window.dbLaJamoneraRest.write(RECIPE_GROUPS_PATH, state.recipeGroups);

  // Sólo las recetas cuyo grupo cambió, de a 4 en paralelo: antes se actualizaban TODAS, una por una y dos veces
  // (receta + índice), cada vez que se tocaba un grupo.
  const persistRecetas = async (ids = null) => {
    const wanted = ids ? new Set([...ids].map(normalizeValue)) : null;
    const rows = Object.values(safeObject(state.recetas)).filter((recipe) => recipe?.id && (!wanted || wanted.has(normalizeValue(recipe.id))));
    for (let i = 0; i < rows.length; i += 4) {
      await Promise.all(rows.slice(i, i + 4).map(async (recipe) => {
        const recipeGroupId = normalizeValue(recipe.recipeGroupId);
        await window.dbLaJamoneraRest.update(`/recetas/${recipe.id}`, { recipeGroupId });
        await window.dbLaJamoneraRest.update(`/recetas_index/items/${recipe.id}`, { recipeGroupId });
      }));
    }
  };

  // Sube imagen a Firebase Storage usando el mismo patrón que usuarios/recetas.
  const uploadRecipeGroupImage = async (file) => {
    if (!file || !window.storageLaJamonera) return '';
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const refPath = `recetas/grupos/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const ref = window.storageLaJamonera.ref().child(refPath);
    await ref.put(file);
    return ref.getDownloadURL();
  };

  const renderRecipeGroups = () => {
    if (!nodes.recipeGroups) return;
    if (state.historyMode || state.dispatchMode) {
      nodes.recipeGroups.innerHTML = '';
      syncRecipeGroupsVisibility();
      return;
    }
    const groups = getRecipeGroupsList();
    const counts = getRecipesByGroupCount();
    const active = state.activeRecipeGroupId || 'all';
    // Si hay búsqueda activa, forzamos collapse sin tocar la preferencia guardada.
    const hasSearch = Boolean(normalizeValue(state.search));
    const collapsed = Boolean(state.recipeGroupsCollapsed) || hasSearch;

    // Mismo patrón que Recetas: selector de grupo (con cantidades) + menú "Grupos".
    if (active !== 'all' && !state.recipeGroups?.[active]) state.activeRecipeGroupId = 'all';
    const current = state.activeRecipeGroupId || 'all';
    const totalRecipes = Object.keys(safeObject(state.recetas)).length;
    const groupId = current === 'all' ? '' : current;
    const disabledAttr = groupId ? '' : 'disabled';
    nodes.recipeGroups.innerHTML = `
      <div class="recetas-group-filter produccion-group-filter">
        <sl-select class="recetas-group-select" data-produccion-group-select value="${ljOptionValue(current)}" hoist aria-label="Filtrar por grupo">
          <i slot="prefix" class="fa-regular fa-folder"></i>
          <sl-option value="all">Todos los grupos (${totalRecipes})</sl-option>
          ${groups.map((g) => `<sl-option value="${ljOptionValue(g.id)}">${escapeHtml(capitalize(g.name || 'Grupo'))} (${Number(counts[g.id] || 0)})</sl-option>`).join('')}
        </sl-select>
        <sl-dropdown class="recetas-group-menu" hoist placement="bottom-end">
          <sl-button slot="trigger" variant="default" caret title="Gestionar grupos de recetas"><i slot="prefix" class="fa-solid fa-layer-group"></i>Grupos</sl-button>
          <sl-menu>
            <sl-menu-item data-recipe-group-create><i slot="prefix" class="fa-solid fa-plus"></i>Nuevo grupo</sl-menu-item>
            <sl-divider></sl-divider>
            <sl-menu-item data-recipe-group-edit="${escapeHtml(groupId)}" ${disabledAttr}><i slot="prefix" class="fa-solid fa-pen"></i>Editar grupo seleccionado</sl-menu-item>
            <sl-menu-item data-recipe-group-manage="${escapeHtml(groupId)}" ${disabledAttr}><i slot="prefix" class="fa-solid fa-list-check"></i>Asignar recetas al grupo</sl-menu-item>
            <sl-menu-item data-recipe-group-delete="${escapeHtml(groupId)}" ${disabledAttr} class="is-danger"><i slot="prefix" class="fa-solid fa-trash"></i>Eliminar grupo seleccionado</sl-menu-item>
          </sl-menu>
        </sl-dropdown>
        ${hasSearch ? '<small class="produccion-group-note">Buscando en todos los grupos</small>' : ''}
      </div>`;
    void collapsed;
  };

  const openRecipeGroupForm = async (existingId = '') => {
    const existing = existingId ? safeObject(state.recipeGroups[existingId]) : null;
    // Usa el mismo image step que ingredientes/familias (Link / Subir / IA).
    const imageStep = window.laJamoneraIngredientesAPI?.imageStep;
    if (!imageStep) {
      // Fallback mínimo si la API no está cargada todavía.
      await Swal.fire({ title: 'Cargando...', text: 'Esperá unos segundos y volvé a intentar.', icon: 'info' });
      return;
    }
    let resolveImage;
    const result = await Swal.fire({
      title: existing ? 'Editar grupo de recetas' : 'Nuevo grupo de recetas',
      html: `
        <div class="ingrediente-form-grid text-start recipe-group-form">
          <section class="step-block">
            <h6 class="step-title">1) Datos del grupo</h6>
            <div class="step-content">
              <sl-input id="recipeGroupNameInput" label="Nombre del grupo *" placeholder="Ej: Embutidos" value="${escapeHtml(existing?.name || '')}"></sl-input>
            </div>
          </section>
          ${imageStep.buildHtml('recipeGroupImage', existing?.imageUrl || '')}
        </div>`,
      showCancelButton: true,
      confirmButtonText: existing ? 'Guardar cambios' : 'Crear grupo',
      cancelButtonText: 'Cancelar',
      customClass: { popup: 'ios-alert', confirmButton: 'primary', cancelButton: 'secondary' },
      didOpen: () => {
        // Carpetas de Storage propias para grupos de recetas.
        resolveImage = imageStep.attach('recipeGroupImage', {
          uploadFolder: 'recetas/grupos/uploads',
          aiFolder: 'recetas/grupos/ia',
          optional: true
        });
      },
      preConfirm: async () => {
        const name = normalizeValue(document.getElementById('recipeGroupNameInput')?.value);
        if (!name) { Swal.showValidationMessage('Ingresá un nombre'); return false; }
        try {
          const imageUrl = await resolveImage();
          return { name, imageUrl: imageUrl || existing?.imageUrl || '' };
        } catch (error) {
          Swal.showValidationMessage(error?.message || 'No se pudo procesar la imagen');
          return false;
        }
      }
    });
    if (!result.isConfirmed || !result.value) return;
    const id = existing?.id || `rg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    state.recipeGroups[id] = {
      id,
      name: result.value.name,
      imageUrl: result.value.imageUrl || '',
      order: existing?.order ?? Object.keys(state.recipeGroups).length,
      createdAt: existing?.createdAt || Date.now(),
      updatedAt: Date.now()
    };
    await persistRecipeGroups();
    state.activeRecipeGroupId = id;
    renderRecipeGroups();
    renderList();
  };

  const deleteRecipeGroup = async (groupId) => {
    const group = safeObject(state.recipeGroups[groupId]);
    if (!group?.id) return;
    const recipesInGroup = Object.values(safeObject(state.recetas)).filter((r) => normalizeValue(r?.recipeGroupId) === groupId);
    const ok = await Swal.fire({
      title: '¿Eliminar grupo?',
      html: `<p>Vas a eliminar el grupo <strong>${escapeHtml(group.name)}</strong>.</p>${recipesInGroup.length ? `<p class="text-warning">Hay <strong>${recipesInGroup.length}</strong> receta(s) asociadas — quedarán sin grupo.</p>` : ''}`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
      customClass: { popup: 'ios-alert', confirmButton: 'danger', cancelButton: 'secondary' }
    });
    if (!ok.isConfirmed) return;
    delete state.recipeGroups[groupId];
    // Quitar groupId de las recetas asociadas.
    const changedRecipeIds = new Set();
    Object.values(state.recetas).forEach((r) => {
      if (r && normalizeValue(r.recipeGroupId) === groupId) {
        r.recipeGroupId = '';
        changedRecipeIds.add(r.id);
      }
    });
    await persistRecipeGroups();
    if (changedRecipeIds.size) await persistRecetas(changedRecipeIds);
    state.activeRecipeGroupId = 'all';
    renderRecipeGroups();
    renderList();
  };

  const openRecipeGroupAssign = async (groupId) => {
    const group = safeObject(state.recipeGroups[groupId]);
    if (!group?.id) return;
    const allRecipes = Object.values(safeObject(state.recetas))
      .filter((r) => r && r.id)
      .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'es'));
    if (!allRecipes.length) {
      await Swal.fire({ title: 'Sin recetas', html: '<p>No hay recetas creadas todavía.</p>', icon: 'info', customClass: { popup: 'ios-alert', confirmButton: 'primary' } });
      return;
    }
    const html = `
      <div class="text-start produccion-group-assign-list">
        <p class="mb-2"><small>Marcá las recetas que pertenecen a <strong>${escapeHtml(group.name)}</strong>.</small></p>
        ${allRecipes.map((r) => {
          const inThis = normalizeValue(r.recipeGroupId) === groupId;
          const otherGroup = !inThis && r.recipeGroupId ? safeObject(state.recipeGroups[r.recipeGroupId])?.name : '';
          return `<sl-checkbox class="produccion-group-assign-row" data-assign-recipe="${escapeHtml(r.id)}" ${inThis ? 'checked' : ''}>
            <span class="produccion-group-assign-thumb">${r.imageUrl ? `<img src="${(window.ljThumb || String)(escapeHtml(r.imageUrl))}" alt="">` : '<sl-icon name="egg-fried"></sl-icon>'}</span>
            <span class="produccion-group-assign-name"><strong>${escapeHtml(capitalize(r.title || '-'))}</strong>${otherGroup ? `<small> · actualmente en <em>${escapeHtml(capitalize(otherGroup))}</em></small>` : ''}</span>
          </sl-checkbox>`;
        }).join('')}
      </div>`;
    const result = await Swal.fire({
      ljModal: true,
      title: `Recetas en "${escapeHtml(group.name)}"`,
      html,
      width: 640,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      customClass: { popup: 'ios-alert produccion-group-assign-alert', confirmButton: 'primary', cancelButton: 'secondary' },
      preConfirm: () => {
        const checked = Array.from(document.querySelectorAll('sl-checkbox[data-assign-recipe]'))
          .filter((el) => el.checked)
          .map((el) => normalizeValue(el.dataset.assignRecipe));
        return checked;
      }
    });
    if (!result.isConfirmed) return;
    const targetIds = new Set(result.value || []);
    const changedRecipeIds = new Set();
    Object.values(state.recetas).forEach((r) => {
      if (!r) return;
      const isInTarget = targetIds.has(normalizeValue(r.id));
      const before = normalizeValue(r.recipeGroupId);
      const wasInThisGroup = before === groupId;
      if (isInTarget) r.recipeGroupId = groupId;
      else if (wasInThisGroup) r.recipeGroupId = '';
      if (normalizeValue(r.recipeGroupId) !== before) changedRecipeIds.add(r.id);
    });
    await persistRecetas(changedRecipeIds);
    renderRecipeGroups();
    renderList();
  };

  const renderList = () => {
    renderRneExpiryAlert();
    renderModalRneBadge();
    renderRecipeGroups();
    const query = normalizeLower(state.search);
    const activeGroup = state.activeRecipeGroupId || 'all';
    const matchesQuery = (item) => !query
      || normalizeLower(item.title).includes(query)
      || normalizeLower(item.description).includes(query)
      || normalizeLower(item.nombreComercial).includes(query)
      || normalizeLower(getRecipeGroupLabel(item)).includes(query);
    const allMatching = getRecipes()
      .filter(matchesQuery)
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
    // Vista compacta: recetas más producidas arriba para ubicarlas rápido.
    const usageByRecipe = {};
    {
      getRegistrosList().forEach((reg) => {
        if (normalizeValue(reg.status) === 'anulada') return;
        const rid = normalizeValue(reg.recipeId);
        if (!rid) return;
        usageByRecipe[rid] = (usageByRecipe[rid] || 0) + 1;
      });
      const usageOf = (item) => usageByRecipe[normalizeValue(item.id)] || 0;
      const lastProductionOf = (item) => Number(state.config.lastProductionByRecipe?.[item.id] || item.lastProductionAt || item.production?.lastAt || 0);
      allMatching.sort((a, b) => (usageOf(b) - usageOf(a))
        || (lastProductionOf(b) - lastProductionOf(a))
        || (Number(b.updatedAt || 0) - Number(a.updatedAt || 0)));
    }
    const inGroup = allMatching.filter((item) => activeGroup === 'all' || normalizeValue(item?.recipeGroupId) === activeGroup);
    const outsideGroup = allMatching.filter((item) => activeGroup !== 'all' && normalizeValue(item?.recipeGroupId) !== activeGroup);
    // Si filtro de grupo activo + búsqueda + 0 resultados en grupo + sí hay fuera
    // → mostramos "Sin resultados en este grupo" + helper para ver toda la base.
    let helperHtml = '';
    let list = inGroup;
    if (!inGroup.length && outsideGroup.length && query) {
      const groupName = activeGroup === 'all' ? '' : (state.recipeGroups?.[activeGroup]?.name || '');
      helperHtml = `<div class="ingrediente-empty-list with-illustration"><p class="ingrediente-empty-title">No hay resultados en "${escapeHtml(capitalize(groupName))}".</p><sl-button variant="default" type="button" class="inventario-threshold-btn" data-prod-search-all><sl-icon slot="prefix" name="lightning-charge"></sl-icon><span>Buscar en toda la base</span></sl-button></div><hr class="inventario-filter-separator"><p class="inventario-filter-helper">Coincidencias <strong>fuera del grupo</strong> seleccionado</p>`;
      list = outsideGroup;
    }
    if (!list.length) {
      nodes.list.innerHTML = '<div class="ingrediente-empty-list">No hay recetas para ese filtro.</div>';
      updateProduccionListScrollHint();
      setStateView(getRecipes().length ? 'list' : 'empty');
      return;
    }
    // ===== Vista maestro-detalle (mismo patrón que Recetas): lista a la izquierda, ficha a la derecha =====
    const todayIso = toIsoDate();
    const monthPrefix = todayIso.slice(0, 7);
    const toneOf = (analysis) => {
      const expiredOnly = Boolean(!analysis.canProduce && analysis.canProduceConsideringExpired);
      if (expiredOnly) return { tone: 'info', label: 'Con expirados' };
      if (analysis.status === 'success') return { tone: 'ok', label: 'Disponible' };
      if (analysis.status === 'warning') return { tone: 'warn', label: analysis.statusText || 'Stock parcial' };
      return { tone: 'bad', label: analysis.statusText || 'Sin insumos' };
    };
    const maxKgOf = (analysis) => (Boolean(!analysis.canProduce && analysis.canProduceConsideringExpired)
      ? Number(analysis.maxKgIncludingExpired || 0)
      : Number(analysis.maxKg || 0));
    const isInfiniteMax = (analysis) => Boolean(Array.isArray(analysis.requirements) && analysis.requirements.length && analysis.requirements.every((item) => item.infiniteStock));
    const thumbHtml = (recipe, size = '') => `<span class="recetas-thumb receta-thumb-wrap ${size}">${recipe.imageUrl
      ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="receta-thumb js-produccion-thumb" src="${(window.ljThumb || String)(escapeHtml(recipe.imageUrl))}" alt="" loading="lazy">`
      : getThumbPlaceholder()}</span>`;
    const recipeRegistros = (recipeId) => getRegistrosList()
      .filter((reg) => normalizeValue(reg.recipeId) === normalizeValue(recipeId) && normalizeValue(reg.status) !== 'anulada')
      .sort((x, y) => getRegistroProductionIso(y).localeCompare(getRegistroProductionIso(x)) || Number(y.createdAt || 0) - Number(x.createdAt || 0));

    if (!list.some((item) => item.id === state.prodSelectedId)) {
      state.prodSelectedId = list[0].id;
      state.prodDetailOpen = false;
    }

    const rowsHtml = list.map((recipe) => {
      const analysis = state.analysis[recipe.id] || analyzeRecipe(recipe);
      const tone = toneOf(analysis);
      const on = recipe.id === state.prodSelectedId;
      const sub = [recipe.nombreComercial ? capitalize(recipe.nombreComercial) : '', capitalize(getRecipeGroupLabel(recipe) || '') || 'Sin grupo'].filter(Boolean).join(' · ');
      const maxLabel = isInfiniteMax(analysis) ? 'Sin límite' : `${maxKgOf(analysis).toFixed(1)} kg`;
      return `<button type="button" class="lj-tile recetas-item prod-md-item ${on ? 'is-active' : ''}" role="option" aria-selected="${on}" tabindex="${on ? 0 : -1}" data-prod-select="${escapeHtml(recipe.id)}">
          ${thumbHtml(recipe)}
          <span class="recetas-item-copy"><strong>${escapeHtml(capitalize(recipe.title || 'Sin título'))}</strong><small>${escapeHtml(sub)}</small></span>
          <span class="prod-md-item-tags">
            <span class="recetas-tag tone-${tone.tone}" title="Estado del stock">${escapeHtml(tone.label)}</span>
            <span class="prod-md-item-max" title="Máximo producible hoy">${escapeHtml(maxLabel)}</span>
          </span>
        </button>`;
    }).join('');

    const buildFichaHtml = (recipe) => {
      const analysis = state.analysis[recipe.id] || analyzeRecipe(recipe);
      const tone = toneOf(analysis);
      const isExpiredOnlyAvailable = Boolean(!analysis.canProduce && analysis.canProduceConsideringExpired);
      const canOpenProduction = Array.isArray(analysis.requirements) && analysis.requirements.length > 0;
      const hasStockToday = Boolean(analysis.canProduce || analysis.canProduceConsideringExpired);
      const dispatchMeta = getProducedStockMeta(recipe.id);
      const draftLock = getRecipeDraftLockInfo(recipe.id);
      const foreignDraft = getForeignDraftConflict(recipe.id);
      const groupLabel = getRecipeGroupLabel(recipe);
      const regs = recipeRegistros(recipe.id);
      const lastReg = regs[0] || null;
      const lastIso = lastReg ? getRegistroProductionIso(lastReg) : '';
      const lastFallbackTs = state.config.lastProductionByRecipe?.[recipe.id] || recipe.lastProductionAt || recipe.production?.lastAt || 0;
      const monthRegs = regs.filter((reg) => getRegistroProductionIso(reg).startsWith(monthPrefix));
      const monthKg = monthRegs.reduce((acc, reg) => acc + Number(reg.quantityKg || 0), 0);
      const total = analysis.requirements.length;
      const missing = analysis.requirements.filter((item) => item.missingForMin > 0.0001).length;
      const coverage = isExpiredOnlyAvailable ? Number(analysis.progressIncludingExpired || 0) : Number(analysis.progress || 0);
      const maxKg = maxKgOf(analysis);
      const maxValue = isInfiniteMax(analysis) ? 'Sin límite' : `${maxKg.toFixed(2)} kg${isExpiredOnlyAvailable ? '*' : ''}`;
      const maxTone = isInfiniteMax(analysis) || maxKg > 0.0001 ? (analysis.canProduce ? 'ok' : 'warn') : 'bad';

      const expiryHtml = (() => {
        const expMeta = getRecipeNextExpiryMeta(recipe.id);
        if (!expMeta.hasStock) return '';
        if (expMeta.expired) return `<span class="recetas-tag tone-bad" title="Vto. ${escapeHtml(formatIsoEs(expMeta.expiryIso))}"><i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>Vencido</span>`;
        if (!Number.isFinite(expMeta.days)) return '';
        const label = expMeta.days === 0 ? 'Vence hoy' : `Vence en ${expMeta.days} día${expMeta.days === 1 ? '' : 's'}`;
        return `<span class="recetas-tag ${expMeta.days <= 7 ? 'tone-warn' : 'tone-neu'}" title="Vto. ${escapeHtml(formatIsoEs(expMeta.expiryIso))}"><i class="fa-regular fa-clock" aria-hidden="true"></i>${escapeHtml(label)}</span>`;
      })();

      const substitutable = analysis.requirements.filter((item) => item.missingForMin > 0.0001 && item.hasRelatedCoverage);
      const badges = [
        substitutable.length ? `<span class="recetas-tag tone-warn">Sustituible por ${substitutable.reduce((sum, item) => sum + item.substitutionCount, 0)} ingrediente(s)</span>` : '',
        analysis.hasExpired ? '<span class="recetas-tag tone-bad">Posee lotes expirados</span>' : '',
        analysis.nextAvailableDate ? `<span class="recetas-tag tone-warn">Stock desde ${escapeHtml(formatIsoEs(analysis.nextAvailableDate))}</span>` : '',
        foreignDraft ? '<span class="recetas-tag tone-warn">Borrador en uso por otro usuario</span>' : ''
      ].filter(Boolean).join('');
      const expiredWindowsHtml = (() => {
        if (!analysis.hasExpired) return '';
        const windows = getRecipeExpiredDateWindows(recipe, analysis, todayIso);
        if (!windows.length) return '';
        const headline = isExpiredOnlyAvailable
          ? `Podés producir con lote vencido hasta ${Number(analysis.maxKgIncludingExpired || 0).toFixed(2)} kg. Rangos con lotes vencidos:`
          : 'Rangos con lotes vencidos por ingrediente:';
        return `<p class="prod-ficha-alert-line"><i class="fa-solid fa-calendar-days" aria-hidden="true"></i><span>${headline}<br>${windows.map((item) => `<strong>${escapeHtml(item.ingredientName)}:</strong> ${escapeHtml(formatIsoEs(item.from || ''))} a ${escapeHtml(formatIsoEs(item.to || ''))}`).join('<br>')}</span></p>`;
      })();
      const expiredKgLine = Number(analysis.expiredKg || 0) > 0.0001
        ? `<p class="prod-ficha-alert-line"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i><span>Kilos expirados: <strong>${Number(analysis.expiredKg || 0).toFixed(2)} kg</strong></span></p>` : '';
      const draftLockLine = draftLock?.blockedKg > 0
        ? `<p class="prod-ficha-alert-line" data-draft-lock-line="${recipe.id}"><i class="fa-solid fa-lock" aria-hidden="true"></i><span>Bloqueado por borrador: <strong>${draftLock.blockedKg.toFixed(2)} kg</strong> · disponible en <strong data-draft-lock-time="${recipe.id}">${formatCountdown(draftLock.remainingMs)}</strong></span></p>` : '';
      const alertsHtml = (badges || expiredWindowsHtml || expiredKgLine || draftLockLine)
        ? `<section class="recetas-detail-section prod-ficha-alerts">
            <h6 class="recetas-detail-title"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>Alertas</h6>
            ${badges ? `<div class="prod-ficha-tags">${badges}</div>` : ''}${expiredKgLine}${expiredWindowsHtml}${draftLockLine}
          </section>` : '';

      const insumoStateHtml = (item) => {
        if (item.infiniteStock) return '<span class="recetas-tag tone-neu">Stock infinito</span>';
        if (item.missingForMin <= 0.0001) return '<span class="recetas-tag tone-ok"><i class="fa-solid fa-circle-check" aria-hidden="true"></i>Listo</span>';
        if (item.missingForMinIncludingExpired <= 0.0001) return '<span class="recetas-tag tone-warn"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>Sólo vencido</span>';
        return `<span class="recetas-tag tone-bad"><i class="fa-solid fa-circle-xmark" aria-hidden="true"></i>Faltan ${escapeHtml(formatQty(item.missingForMin, item.unit))}</span>`;
      };
      // Subfilas con el stock de cada sustituto del insumo (ingredientes relacionados de la receta).
      const substituteRowsHtml = (item) => (Array.isArray(item.relatedOptions) ? item.relatedOptions : []).map((opt) => {
        const pct = Number(String(opt.maxPercent || '').replace(',', '.'));
        const limit = Number.isFinite(pct) && pct > 0 && pct < 100 ? ` · hasta ${pct}%` : '';
        const stock = opt.infiniteStock ? 'Sin límite' : formatQty(opt.available, opt.unit || item.unit);
        const expiredOnly = !opt.infiniteStock && opt.available <= 0.0001 && opt.totalAvailable > 0.0001;
        const tag = opt.infiniteStock
          ? '<span class="recetas-tag tone-neu">Stock infinito</span>'
          : opt.available > 0.0001
            ? '<span class="recetas-tag tone-ok"><i class="fa-solid fa-circle-check" aria-hidden="true"></i>Con stock</span>'
            : expiredOnly
              ? '<span class="recetas-tag tone-warn"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>Sólo vencido</span>'
              : '<span class="recetas-tag tone-bad"><i class="fa-solid fa-circle-xmark" aria-hidden="true"></i>Sin stock</span>';
        const extra = expiredOnly ? `<small class="prod-ficha-hint">${escapeHtml(formatQty(opt.totalAvailable, opt.unit || item.unit))} vencido</small>`
          : (opt.nextEntryDate && opt.available <= 0.0001 ? `<small class="prod-ficha-hint">ingresa ${escapeHtml(formatIsoEs(opt.nextEntryDate))}</small>` : '');
        return `<tr class="prod-ficha-subrow"><td><span class="prod-ficha-subname"><i class="fa-solid fa-arrow-turn-up fa-rotate-90" aria-hidden="true"></i>${escapeHtml(opt.ingredientName)}</span><small class="prod-ficha-hint">sustituto${escapeHtml(limit)}</small></td><td class="is-num prod-ficha-muted">-</td><td class="is-num">${escapeHtml(stock)}${extra}</td><td>${tag}</td></tr>`;
      }).join('');
      const insumosHtml = analysis.errors?.length
        ? `<p class="recetas-detail-empty-text">${escapeHtml(analysis.errors[0])}</p>`
        : (total ? `<div class="recetas-detail-table-wrap"><table class="recetas-detail-table prod-ficha-table">
            <thead><tr><th>Ingrediente</th><th class="is-num">Por kg</th><th class="is-num">Disponible</th><th>Estado</th></tr></thead>
            <tbody>${analysis.requirements.map((item) => {
              const hints = [item.hasRelatedCoverage ? `sustituye con ${item.substitutionCount}` : '', item.nextEntryDate ? `ingresa ${formatIsoEs(item.nextEntryDate)}` : ''].filter(Boolean).join(' · ');
              return `<tr><td>${escapeHtml(item.name)}${hints ? `<small class="prod-ficha-hint">${escapeHtml(hints)}</small>` : ''}</td><td class="is-num">${escapeHtml(formatQty(item.neededPerKg, item.unit, 3))}</td><td class="is-num">${item.infiniteStock ? 'Sin límite' : `${escapeHtml(formatQty(item.available, item.unit))}${item.available <= 0.0001 && item.hasRelatedCoverage ? '<small class="prod-ficha-hint">cubre con sustitutos</small>' : ''}`}</td><td>${insumoStateHtml(item)}</td></tr>${substituteRowsHtml(item)}`;
            }).join('')}</tbody>
          </table></div>` : '<p class="recetas-detail-empty-text">La receta no tiene ingredientes vinculados.</p>');

      const recentHtml = regs.length
        ? `<div class="recetas-detail-table-wrap"><table class="recetas-detail-table prod-ficha-table">
            <thead><tr><th>Producción</th><th class="is-num">Kilos</th><th class="prod-col-code">Código</th><th class="is-num">Acciones</th></tr></thead>
            <tbody>${regs.slice(0, 6).map((reg) => `<tr>
              <td title="${escapeHtml(reg.id || '')}">${escapeHtml(formatIsoEs(getRegistroProductionIso(reg)) || '-')}<small class="prod-ficha-hint prod-code-inline">${escapeHtml(reg.id || '')}</small></td>
              <td class="is-num">${Number(reg.quantityKg || 0).toFixed(2)}</td>
              <td class="prod-col-code"><span class="prod-ficha-code">${escapeHtml(reg.id || '-')}</span></td>
              <td class="is-num"><span class="prod-ficha-row-actions">
                <sl-button size="small" variant="default" type="button" class="lj-icon-btn" data-fp-trace="${escapeHtml(reg.id)}" title="Trazabilidad" aria-label="Trazabilidad"><i class="fa-solid fa-diagram-project"></i></sl-button>
                <sl-button size="small" variant="default" type="button" class="lj-icon-btn" data-fp-planilla="${escapeHtml(reg.id)}" title="Planilla" aria-label="Planilla"><i class="fa-regular fa-file-lines"></i></sl-button>
                <sl-button size="small" variant="default" type="button" class="lj-icon-btn" data-fp-qr="${escapeHtml(reg.id)}" title="Imprimir QR" aria-label="Imprimir QR"><i class="fa-solid fa-qrcode"></i></sl-button>
              </span></td>
            </tr>`).join('')}</tbody>
          </table></div>
          <sl-button variant="text" size="small" type="button" class="prod-ficha-link" data-open-production-stock="${recipe.id}"><i slot="prefix" class="fa-solid fa-list-ul"></i>Ver todas las producciones</sl-button>`
        : '<p class="recetas-detail-empty-text">Todavía no hay producciones registradas.</p>';

      return `
        <div class="recetas-detail-mobilebar">
          <sl-button variant="default" size="small" type="button" data-prod-detail-back><i slot="prefix" class="fa-solid fa-arrow-left"></i>Volver</sl-button>
        </div>
        <header class="recetas-detail-head">
          ${thumbHtml(recipe, 'is-large')}
          <div class="recetas-detail-titles">
            <h6 class="recetas-detail-name">${escapeHtml(capitalize(recipe.title || 'Sin título'))}</h6>
            ${recipe.nombreComercial ? `<p class="recetas-detail-commercial">${escapeHtml(capitalize(recipe.nombreComercial))}</p>` : ''}
            <p class="recetas-detail-group"><i class="fa-regular fa-folder" aria-hidden="true"></i>${escapeHtml(groupLabel ? capitalize(groupLabel) : 'Sin grupo')}<span class="recetas-tag tone-${tone.tone}">${escapeHtml(tone.label)}</span></p>
          </div>
          <div class="recetas-detail-tools">
            <sl-button variant="primary" size="small" type="button" data-open-produccion="${recipe.id}" data-open-produccion-mode="produce" ${canOpenProduction ? '' : 'disabled'} title="${hasStockToday ? 'Producir' : 'Sin stock para hoy: entrá y probá otra fecha'}"><i slot="prefix" class="fa-solid fa-plus"></i>Producir</sl-button>
            <sl-button variant="default" size="small" type="button" data-open-produccion="${recipe.id}" data-open-produccion-mode="view"><i slot="prefix" class="fa-regular fa-eye"></i>Ver receta</sl-button>
            <sl-dropdown hoist placement="bottom-end" class="recetas-detail-more prod-ficha-more">
              <sl-button slot="trigger" variant="default" size="small" class="lj-icon-btn" title="Más acciones" aria-label="Más acciones"><i class="fa-solid fa-ellipsis-vertical"></i></sl-button>
              <sl-menu>
                <sl-menu-item data-open-recipe-history="${recipe.id}"><i slot="prefix" class="fa-solid fa-clock-rotate-left"></i>Historial de movimientos</sl-menu-item>
                <sl-menu-item data-open-production-stock="${recipe.id}"><i slot="prefix" class="fa-solid fa-list-ul"></i>Producciones y stock</sl-menu-item>
                <sl-menu-item data-fp-planilla="${escapeHtml(lastReg?.id || '')}" ${lastReg ? '' : 'disabled'}><i slot="prefix" class="fa-regular fa-file-lines"></i>Planilla de la última producción</sl-menu-item>
                <sl-menu-item data-fp-trace="${escapeHtml(lastReg?.id || '')}" ${lastReg ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-diagram-project"></i>Trazabilidad de la última producción</sl-menu-item>
                <sl-menu-item data-fp-qr="${escapeHtml(lastReg?.id || '')}" ${lastReg ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-qrcode"></i>QR de la última producción</sl-menu-item>
                <sl-divider></sl-divider>
                <sl-menu-item data-set-recipe-min="${recipe.id}"><i slot="prefix" class="fa-solid fa-sliders"></i>Umbral mínimo</sl-menu-item>
                <sl-menu-item data-recipe-image-view="${recipe.id}" ${normalizeValue(recipe.imageUrl) ? '' : 'disabled'}><i slot="prefix" class="fa-regular fa-image"></i>Ver imagen</sl-menu-item>
                ${analysis.canProduce ? '' : '<sl-menu-item data-open-inventario="1"><i slot="prefix" class="fa-solid fa-boxes-stacked"></i>Ir a inventario</sl-menu-item>'}
                <sl-divider></sl-divider>
                <sl-menu-item data-produce-sin-trazabilidad="${recipe.id}"><i slot="prefix" class="fa-solid fa-triangle-exclamation"></i>Producir sin trazabilidad</sl-menu-item>
                <sl-menu-item data-produce-lote-antiguo="${recipe.id}"><i slot="prefix" class="fa-solid fa-calendar-minus"></i>Producir lote antiguo</sl-menu-item>
              </sl-menu>
            </sl-dropdown>
          </div>
        </header>

        <div class="recetas-kpis">
          <div class="recetas-kpi"><span>Máx. producible hoy</span><b class="tone-${maxTone}">${escapeHtml(maxValue)}</b><small>Mínimo ${analysis.minKg.toFixed(2)} kg · cobertura ${coverage.toFixed(0)}%</small></div>
          <div class="recetas-kpi"><span>Última producción</span><b>${escapeHtml(lastIso ? formatIsoEs(lastIso) : formatDate(lastFallbackTs))}</b><small>${lastReg ? `${Number(lastReg.quantityKg || 0).toFixed(2)} kg` : 'Por fecha de producción'}</small></div>
          <div class="recetas-kpi"><span>Producido este mes</span><b>${monthKg.toFixed(2)} kg</b><small>${monthRegs.length} producción${monthRegs.length === 1 ? '' : 'es'}</small></div>
          <div class="recetas-kpi"><span>Insumos faltantes</span><b class="tone-${missing ? (missing === total ? 'bad' : 'warn') : 'ok'}">${missing} de ${total}</b><small>${missing ? 'Para el mínimo de hoy' : 'Todo listo'}</small></div>
        </div>

        <div class="prod-ficha-facts">
          <span class="prod-ficha-fact"><i class="fa-solid fa-warehouse" aria-hidden="true"></i>Stock elaborado <strong>${dispatchMeta.available.toFixed(2)} kg</strong></span>
          ${expiryHtml}
          <button type="button" class="lj-tile prod-ficha-fact prod-ficha-fact-btn" data-egresados-period title="Cambiar período de egresados"><i class="fa-solid fa-truck-fast" aria-hidden="true"></i>Egresados ${dispatchMeta.periodDays || 7} días <strong>${dispatchMeta.lastWeekOut.toFixed(2)} kg</strong><i class="fa-solid fa-pen prod-ficha-fact-edit" aria-hidden="true"></i></button>
        </div>

        ${alertsHtml}

        <section class="recetas-detail-section">
          <h6 class="recetas-detail-title"><i class="fa-solid fa-flask" aria-hidden="true"></i>Insumos para el mínimo de hoy</h6>
          ${insumosHtml}
        </section>

        <section class="recetas-detail-section">
          <h6 class="recetas-detail-title"><i class="fa-solid fa-industry" aria-hidden="true"></i>Últimas producciones</h6>
          ${recentHtml}
        </section>`;
    };
    const selectedRecipe = list.find((item) => item.id === state.prodSelectedId) || list[0];
    const cardsHtml = `<div class="recetas-md prod-md ${state.prodDetailOpen ? 'is-detail-open' : ''}" data-prod-md>
        <div class="recetas-list prod-md-list" role="listbox" aria-label="Recetas para producir">${rowsHtml}</div>
        <section class="recetas-detail prod-md-detail" aria-live="polite">${buildFichaHtml(selectedRecipe)}</section>
      </div>`;
    const drafts = getOwnDrafts();
    const draftsHtml = drafts.length
      ? `<section class="produccion-drafts-wrap">
          <h6 class="step-title"><span class="recipe-step-number">B</span> Borradores</h6>
          <div class="produccion-drafts-grid">${drafts.map((draft) => {
            const recipe = state.recetas[draft.recipeId] || {};
            return `<article class="produccion-draft-card">
              <div>
                <strong>${escapeHtml(capitalize(recipe.title || 'Receta'))}</strong>
                <small>Actualizado: ${formatDateTime(draft.updatedAt)}</small>
                ${getDraftReservationCountdown(draft) ? `<small class="produccion-reserva-timer" data-draft-reservation-timer="${draft.id}">Reserva activa: ${getDraftReservationCountdown(draft)}</small>` : '<small data-draft-reservation-timer="">Reserva sin bloqueo activo.</small>'}
                ${getDraftExpirationCountdown(draft) ? `<small class="produccion-reserva-timer" data-draft-expiry-timer="${draft.id}">Borrador vence en: ${getDraftExpirationCountdown(draft)}</small>` : '<small data-draft-expiry-timer="">Borrador vencido.</small>'}
              </div>
              <div class="produccion-draft-actions">
                <sl-button variant="default" type="button" data-open-draft="${draft.id}"><i slot="prefix" class="fa-solid fa-pen"></i><span>Continuar</span></sl-button>
                <sl-button variant="danger" type="button" data-delete-draft="${draft.id}"><i slot="prefix" class="fa-solid fa-trash"></i><span>Descartar</span></sl-button>
              </div>
            </article>`;
          }).join('')}</div>
        </section>`
      : '';
    const productExpiryAlertHtml = buildProductExpiryAlertHtml();
    nodes.list.innerHTML = `${productExpiryAlertHtml}${draftsHtml}${helperHtml}${cardsHtml}`;
    document.querySelectorAll('.js-produccion-thumb').forEach((image) => {
      const wrap = image.closest('.receta-thumb-wrap');
      image.addEventListener('error', () => {
        if (wrap) wrap.innerHTML = getThumbPlaceholder();
      }, { once: true });
    });
    prepareThumbLoaders('.js-produccion-thumb');
    updateProduccionListScrollHint();
    if (state.draftsTick) clearInterval(state.draftsTick);
    state.draftsTick = setInterval(async () => {
      if (state.view !== 'list' || state.historyMode || state.activeRecipeId || state.draftsCleanupRunning) return;
      const ownDrafts = Object.values(safeObject(state.drafts)).filter((item) => item.ownerSessionId === sessionId && item.status === 'active' && item.recipeId);
      let hasExpiredDraft = false;
      ownDrafts.forEach((draft) => {
        const reservationNode = nodes.list.querySelector(`[data-draft-reservation-timer="${draft.id}"]`);
        const reservationCountdown = getDraftReservationCountdown(draft);
        if (reservationNode) reservationNode.textContent = reservationCountdown ? `Reserva activa: ${reservationCountdown}` : 'Reserva sin bloqueo activo.';
        const expiryNode = nodes.list.querySelector(`[data-draft-expiry-timer="${draft.id}"]`);
        const draftCountdown = getDraftExpirationCountdown(draft);
        if (expiryNode) expiryNode.textContent = draftCountdown ? `Borrador vence en: ${draftCountdown}` : 'Borrador vencido.';
        if (!draftCountdown) hasExpiredDraft = true;
      });
      // Sólo las recetas que muestran un bloqueo (antes se buscaba cada receta en el DOM una vez por segundo).
      nodes.list.querySelectorAll('[data-draft-lock-time]').forEach((timerNode) => {
        const recipeId = timerNode.dataset.draftLockTime;
        const lock = getRecipeDraftLockInfo(recipeId);
        if (!lock?.blockedKg || lock.remainingMs <= 0) {
          const lockLine = timerNode.closest('[data-draft-lock-line]');
          lockLine?.remove();
          return;
        }
        timerNode.textContent = formatCountdown(lock.remainingMs);
      });
      if (hasExpiredDraft) {
        // Una limpieza a la vez: el intervalo es de 1 s y la limpieza lee y escribe en la base.
        state.draftsCleanupRunning = true;
        try {
          await cleanupExpiredDrafts();
          recomputeAnalysis();
          const activeDraftNodes = nodes.list.querySelectorAll('[data-draft-expiry-timer]');
          if (activeDraftNodes.length && state.view === 'list' && !state.activeRecipeId) {
            renderList();
          }
        } catch (error) {
          console.warn('[Producción] No se pudieron limpiar los borradores vencidos.', error);
        } finally {
          state.draftsCleanupRunning = false;
        }
      }
    }, 1000);
    setStateView('list');
  };
  const buildLotsBreakdownHtml = (plan) => {
    const mergeIcon = './IMG/Octicons-git-merge.svg';
    const gitIcon = './IMG/Octicons-git-branch.svg';
    const groupKeys = plan.ingredientPlans.map((row, index) => `${row.ingredientId}_${index}`);
    const allExpanded = groupKeys.every((key) => state.lotCollapseState[key] !== true);
    const allCollapsed = groupKeys.every((key) => state.lotCollapseState[key] === true);
    const getExpiryBadge = (expiryDate) => {
      const expiry = normalizeValue(expiryDate);
      if (!expiry) return '<span class="produccion-expiry-badge is-unknown">Sin fecha</span>';
      const days = Math.ceil((new Date(`${expiry}T00:00:00`).getTime() - new Date(`${plan.productionDate}T00:00:00`).getTime()) / 86400000);
      if (days < 0) return `<span class="produccion-expiry-badge is-danger">Vencido ${Math.abs(days)}d</span>`;
      if (days <= 2) return `<span class="produccion-expiry-badge is-danger">${days}d</span>`;
      if (days <= 4) return `<span class="produccion-expiry-badge is-warning">${days}d</span>`;
      return `<span class="produccion-expiry-badge is-ok">${days}d</span>`;
    };
    return `<div class="produccion-lote-global-actions">
        <sl-button variant="default" type="button" id="produccionCollapseAllBtn" ${allCollapsed ? 'disabled' : ''}>Colapsar todo</sl-button>
        <sl-button variant="default" type="button" id="produccionExpandAllBtn" ${allExpanded ? 'disabled' : ''}>Descolapsar todo</sl-button>
      </div>` + plan.ingredientPlans.map((row, index) => {
      // Ocultar sustitutos que no aportan a la fecha (todo vencido/futuro → neededQty 0).
      // Mantiene index alineado con groupKeys devolviendo ''.
      if (row.isSubstitute && !(row.infiniteStock || row.noTraceability) && Number(row.neededQty || 0) <= 0.0001) return '';
      const substituteCoveredQty = row.isSubstitute ? 0 : plan.ingredientPlans
        .filter((item) => item.isSubstitute && normalizeValue(item.sourceIngredientId) === normalizeValue(row.ingredientId))
        .reduce((sum, item) => sum + Number(item.neededQty || 0), 0);
      const hasSubstituteCoverage = !row.isSubstitute && substituteCoveredQty > 0.0001;
      const rowInfiniteStock = Boolean(row.infiniteStock || row.noTraceability);
      const netMissingQty = Math.max(0, Number(row.missingQty || 0) - substituteCoveredQty);
      const fullyCoveredBySubstitute = hasSubstituteCoverage && netMissingQty <= 0.0005;
      const hasMeaningfulMissing = netMissingQty > 0.0005;
      const isSkippedIngredient = (state.skipTraceIngredients instanceof Set)
        && state.skipTraceIngredients.has(normalizeValue(row.sourceIngredientId || row.ingredientId));
      const toneClass = isSkippedIngredient ? 'is-sin-traz'
        : (rowInfiniteStock ? 'is-infinite' : (hasMeaningfulMissing ? (hasSubstituteCoverage ? 'is-substitutable' : 'is-missing') : ''));
      const unit = row.ingredientUnit;
      const fmt = (q) => formatCompactQty(q, unit);
      // Chip de estado: texto + color para entender la fila de un vistazo.
      const statusChips = [];
      if (isSkippedIngredient) {
        statusChips.push('<span class="produccion-lote-status-chip is-sin-traz"><sl-icon name="exclamation-triangle-fill"></sl-icon> Sin trazabilidad</span>');
      } else if (row.isSubstitute) {
        statusChips.push(`<span class="produccion-lote-status-chip is-substitute"><i class="fa-solid fa-link"></i> Aporta ${fmt(row.neededQty)}</span>`);
      } else if (rowInfiniteStock) {
        statusChips.push('<span class="produccion-lote-status-chip is-infinite"><i class="fa-solid fa-infinity"></i> Stock infinito</span>');
      } else {
        if (hasSubstituteCoverage) {
          statusChips.push('<span class="produccion-lote-status-chip is-substitutable"><i class="fa-solid fa-link"></i> Cubierto con sustitutos</span>');
        }
        if (hasMeaningfulMissing) {
          statusChips.push(`<span class="produccion-lote-status-chip is-missing"><sl-icon name="exclamation-triangle-fill"></sl-icon> Faltan ${fmt(netMissingQty)}</span>`);
        } else if (!hasSubstituteCoverage) {
          statusChips.push('<span class="produccion-lote-status-chip is-ok"><i class="fa-solid fa-check"></i> Completo</span>');
        }
      }
      const statusChipsHtml = statusChips.join(' ');
      // Detalle de cantidades en palabras claras.
      let qtyDetailHtml;
      if (row.isSubstitute) {
        qtyDetailHtml = `<p class="produccion-lote-qty-detail">
          <span class="produccion-qty-need">Aporta a la receta: <strong>${fmt(row.neededQty)}</strong></span>
          <span class="produccion-qty-sep">·</span>
          <span class="produccion-qty-have">Stock disponible: <strong>${fmt(row.availableQty)}</strong></span>
        </p>`;
      } else {
        const ownLabel = hasSubstituteCoverage ? 'Stock propio' : 'Disponible';
        const parts = [];
        if (rowInfiniteStock) {
          parts.push('<span class="produccion-qty-have">Disponible: <strong class="produccion-infinite-symbol">&infin;</strong></span>');
        } else if (Number(row.availableQty || 0) > 0.0001) {
          parts.push(`<span class="produccion-qty-have">${ownLabel}: <strong>${fmt(row.availableQty)}</strong></span>`);
        }
        if (hasSubstituteCoverage) {
          parts.push(`<span class="produccion-qty-substitute">Cubren sustitutos: <strong>${fmt(substituteCoveredQty)}</strong></span>`);
        }
        if (hasMeaningfulMissing) {
          parts.push(`<span class="produccion-qty-missing">Falta conseguir: <strong>${fmt(netMissingQty)}</strong></span>`);
        }
        qtyDetailHtml = `<p class="produccion-lote-qty-detail">
          <span class="produccion-qty-need">Receta necesita: <strong>${fmt(row.neededQty)}</strong></span>
          ${parts.length ? `<span class="produccion-qty-sub-line">${parts.join('<span class="produccion-qty-sep">·</span>')}</span>` : ''}
        </p>`;
      }
      return `
      <article class="produccion-lote-group ${toneClass}" data-lot-group="${row.ingredientId}_${index}">
        <header class="produccion-lote-head">
          <div class="produccion-lote-main">
            <img src="${(window.ljThumb || String)(state.ingredientes[row.ingredientId]?.imageUrl || FIAMBRES_IMAGE)}" alt="${row.ingredientName}" class="produccion-lote-ingredient-image">
            <div>
              <h6>${row.ingredientName}</h6>
              ${statusChipsHtml ? `<div class="produccion-lote-status-chips">${statusChipsHtml}</div>` : ''}
              ${row.isSubstitute ? `<p class="produccion-lote-substitute-line"><i class="fa-solid fa-link"></i> Reemplaza a <strong>${escapeHtml(row.sourceIngredientName || row.sourceIngredientId || '')}</strong></p>` : ''}
              ${isSkippedIngredient ? `<p class="produccion-lote-sin-traz-note"><sl-icon name="exclamation-triangle-fill"></sl-icon> Este ingrediente se producirá <strong>sin trazabilidad</strong> — los faltantes no se descontarán de stock. <button type="button" class="lj-tile produccion-lote-undo-skip" data-skip-trace-ingredient="${escapeHtml(row.sourceIngredientId || row.ingredientId)}" ${state.editorMode === 'view' ? 'disabled' : ''}><i class="fa-solid fa-rotate-left"></i> Quitar</button></p>` : ''}
              ${qtyDetailHtml}
            </div>
          </div>
          <div class="produccion-lote-head-actions">
            <sl-button size="small" variant="default" type="button" class="produccion-lote-toggle-btn" data-lot-toggle="${row.ingredientId}_${index}">
              <i slot="prefix" class="fa-solid ${state.lotCollapseState[`${row.ingredientId}_${index}`] ? 'fa-chevron-down' : 'fa-chevron-up'}"></i>
              <span>${state.lotCollapseState[`${row.ingredientId}_${index}`] ? 'Desplegar' : 'Colapsar'}</span>
            </sl-button>
            <img src="${gitIcon}" alt="Desglose" class="produccion-merge-icon" width="20" height="20" style="width:20px;height:20px;">
          </div>
        </header>
        <div class="produccion-lote-rows ${state.lotCollapseState[`${row.ingredientId}_${index}`] ? 'is-collapsed' : ''}">
          ${row.lots.length ? row.lots.map((lot) => `
          <div class="produccion-lote-row tone-${lot.status}">
            <div><strong class="produccion-lote-key">Lote:</strong> <span class="produccion-lote-value">${lot.lotNumber}</span></div>
            <div><strong>Ingreso:</strong> ${formatIsoEs(lot.entryDate || '') || formatDateTime(lot.createdAt)}</div>
            <div><strong>Vence:</strong> ${formatExpiryHuman(lot.expiryDate)} ${normalizeLower(lot.expiryDate) === 'no perecedero' ? '' : getExpiryBadge(lot.expiryDate)}</div>
            <div><strong>Usar:</strong> ${formatCompactQty(lot.takeQty, lot.unit)}</div>
            ${lot.status === 'expired' ? (state.loteAntiguo
              ? `<div class="produccion-lote-neutral-help"><sl-icon name="info-circle"></sl-icon> Lote ya vencido al ${formatIsoEs(plan.productionDate)} ${formatValidProductionRange(lot.entryDate, lot.expiryDate)}: no se usa para la trazabilidad de esta fecha.</div>`
              : `<div class="produccion-lote-expired-help"><strong>Lote expirado:</strong> no se usará con fecha ${formatIsoEs(plan.productionDate)}. Cambiá la fecha o resolvelo manualmente ${formatValidProductionRange(lot.entryDate, lot.expiryDate)}.</div>
              <div class="produccion-lote-blocked-actions">
                <sl-button size="small" variant="default" type="button" data-set-production-date="${escapeHtml(lot.entryDate || '')}" ${state.editorMode === 'view' ? 'disabled' : ''}><i slot="prefix" class="fa-solid fa-calendar-day"></i><span>Cambiar fecha</span></sl-button>
                <sl-button size="small" variant="warning" type="button" data-skip-trace-ingredient="${escapeHtml(lot.ingredientId)}" ${state.editorMode === 'view' ? 'disabled' : ''}><i slot="prefix" class="fa-solid fa-arrow-right"></i><span>Producir sin trazabilidad este ingrediente</span></sl-button>
              </div>`) : ''}
            ${lot.status === 'future' && !fullyCoveredBySubstitute ? (state.loteAntiguo
              ? `<div class="produccion-lote-neutral-help"><sl-icon name="info-circle"></sl-icon> Lote ingresado el ${formatIsoEs(lot.entryDate || '')}, posterior al ${formatIsoEs(plan.productionDate)}: no existía a esa fecha, no se usa.</div>`
              : `<div class="produccion-lote-expired-help"><strong>Lote posterior a la fecha:</strong> ingresó el ${formatIsoEs(lot.entryDate || '')}. No se usará con fecha ${formatIsoEs(plan.productionDate)}; cambiá la producción a ${formatIsoEs(lot.entryDate || '')} o producí sin trazabilidad para el faltante.</div>
              <div class="produccion-lote-blocked-actions">
                <sl-button size="small" variant="default" type="button" data-set-production-date="${escapeHtml(lot.entryDate || '')}" ${state.editorMode === 'view' ? 'disabled' : ''}><i slot="prefix" class="fa-solid fa-calendar-day"></i><span>Usar fecha ${formatIsoEs(lot.entryDate || '')}</span></sl-button>
                <sl-button size="small" variant="warning" type="button" data-skip-trace-ingredient="${escapeHtml(lot.ingredientId)}" ${state.editorMode === 'view' ? 'disabled' : ''}><i slot="prefix" class="fa-solid fa-arrow-right"></i><span>Producir sin trazabilidad este ingrediente</span></sl-button>
              </div>`) : ''}
            <div><strong class="produccion-provider-key">Proveedor:</strong> ${lot.provider || '-'}</div>
            <div><strong>Factura:</strong> ${lot.invoiceNumber || '-'}</div>
            <div class="produccion-lote-adjuntos-row"><strong>Adjuntos:</strong> ${lot.invoiceImageUrls.length
              ? `<sl-button variant="default" size="small" type="button" class="produccion-lote-adjuntos-btn" data-lot-images="${encodeURIComponent(JSON.stringify(lot.invoiceImageUrls))}"><i slot="prefix" class="fa-regular fa-image"></i><span>Ver (${lot.invoiceImageUrls.length})</span></sl-button>`
              : '<span>Sin adjuntos</span>'}</div>
            ${lot.status === 'expired' && !state.loteAntiguo ? `<div class="produccion-lote-expired-actions"><sl-button size="small" variant="default" type="button" data-resolve-expired-lot="${escapeHtml(lot.ingredientId)}" data-resolve-expired-entry="${escapeHtml(lot.entryId)}" data-resolve-expired-qtykg="${Number(lot.availableKg || 0).toFixed(4)}" data-resolve-expired-mode="sold_counter" ${state.editorMode === 'view' ? 'disabled' : ''}><i slot="prefix" class="fa-solid fa-shop"></i><span>Vendido en mostrador</span></sl-button><sl-button size="small" variant="danger" type="button" data-resolve-expired-lot="${escapeHtml(lot.ingredientId)}" data-resolve-expired-entry="${escapeHtml(lot.entryId)}" data-resolve-expired-qtykg="${Number(lot.availableKg || 0).toFixed(4)}" data-resolve-expired-mode="decommissioned" ${state.editorMode === 'view' ? 'disabled' : ''}><i slot="prefix" class="fa-solid fa-trash"></i><span>Decomisado</span></sl-button></div>` : ''}
          </div>`).join('<hr class="produccion-lote-separator">') : (rowInfiniteStock ? `<div class="produccion-lote-infinite-note"><i class="fa-solid fa-infinity" aria-hidden="true"></i><span>${escapeHtml(infiniteNoticeFor(row))}</span></div>` : '<p class="produccion-lote-empty">Sin lotes aptos para la fecha elegida.</p>')}
        </div>
      </article>
    `;
    }).join('');
  };
  const saveEditorDraft = async () => {
    const recipe = state.recetas[state.activeRecipeId];
    if (!recipe || !state.editorPlan || state.loteAntiguo) return;
    await flushReservationSync();
    const qty = parsePositive(nodes.editor.querySelector('#produccionQtyInput')?.value, state.editorPlan.qtyKg || 1);
    const productionDate = normalizeValue(nodes.editor.querySelector('#produccionDateInput')?.value) || toIsoDate();
    const observations = normalizeValue(nodes.editor.querySelector('#produccionObsInput')?.value);
    const managers = [...nodes.editor.querySelectorAll('sl-checkbox[data-manager-check]')].filter((node) => node.checked).map((node) => node.value).filter(Boolean);
    const skipTraceList = state.skipTraceIngredients instanceof Set
      ? [...state.skipTraceIngredients]
      : [];
    await persistDraft({
      recipeId: recipe.id,
      quantityKg: qty,
      productionDate,
      managers,
      observations,
      locks: state.editorPlan.locks,
      lotPlan: state.editorPlan,
      pendingExpiryActions: safeObject(state.pendingExpiryActions),
      skipTraceIngredients: skipTraceList,
      sinTrazabilidad: Boolean(state.sinTrazabilidad),
      reservationId: state.activeReservationId,
      step: 'editor',
      status: 'active'
    });
  };
  const buildManagersHtml = (selected = [], disabled = false) => {
    const users = Object.values(safeObject(state.users))
      .sort((a, b) => String(a.fullName || a.email || '').localeCompare(String(b.fullName || b.email || '')));
    return users.map((user) => {
      const fullName = normalizeValue(user.fullName || user.name || user.email || 'Usuario');
      const userId = normalizeValue(user.id) || normalizeValue(user.email) || `user_${normalizeLower(fullName).replace(/[^a-z0-9]+/g, '_')}`;
      const position = normalizeValue(user.position || user.role || 'Sin puesto');
      return `<sl-checkbox class="produccion-user-check" data-manager-check value="${escapeHtml(userId)}" ${selected.includes(userId) ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span class="produccion-user-check-body">
        ${renderUserAvatar(user)}
        <span class="produccion-user-text"><strong>${escapeHtml(fullName)}</strong><small>${escapeHtml(position)}</small></span>
      </span></sl-checkbox>`;
    }).join('');
  };
  const renderEditor = async (recipeId, options = {}) => {
    const mode = normalizeValue(options.mode) === 'view' ? 'view' : 'produce';
    const isViewOnly = mode === 'view';
    state.editorMode = mode;
    state.sinTrazabilidad = !isViewOnly && Boolean(options.sinTrazabilidad);
    state.loteAntiguo = !isViewOnly && Boolean(options.loteAntiguo);
    state.editorRenderSeq = Number(state.editorRenderSeq || 0) + 1;
    const editorRenderSeq = state.editorRenderSeq;
    const recipe = state.recetas[recipeId];
    if (!recipe) return;
    // Cargar entries completos del inventario siempre — tanto en producir como
    // en visualizar — para que el desglose de lotes calcule disponibilidad real.
    // Antes sólo se hacía en modo producir y en visualizar mostraba "Disponible 0.000".
    await ensureInventoryDetailsForRecipe(recipe);
    let analysis = state.analysis[recipeId] || analyzeRecipe(recipe);
    if (!analysis) return;
    const foreignDraft = (!isViewOnly && !state.loteAntiguo) ? getForeignDraftConflict(recipe.id) : null;
    if (foreignDraft) {
      const action = await openIosSwal({
        title: 'Conflicto de borrador',
        html: `<p>Existe un borrador en uso para esta receta por ${foreignDraft.ownerLabel || 'otro usuario'}.</p>`,
        showCancelButton: true,
        showDenyButton: true,
        confirmButtonText: 'Cancelar borrador y continuar',
        denyButtonText: 'Cargar borrador',
        cancelButtonText: 'Volver'
      });
      if (action.isDismissed) return;
      if (action.isDenied) {
        state.activeDraftId = foreignDraft.id;
      } else if (action.isConfirmed) {
        await writeDraftRecord(foreignDraft.id, null);
        const next = { ...state.drafts };
        delete next[foreignDraft.id];
        state.drafts = next;
      }
    }
    const ownDraft = (!isViewOnly && !state.loteAntiguo) ? getCurrentDraftForRecipe(recipe.id) : null;
    const preferredManagers = Array.isArray(state.config.preferredManagersByRecipe?.[recipe.id])
      ? state.config.preferredManagersByRecipe[recipe.id]
      : (Array.isArray(state.config.preferredManagers) ? state.config.preferredManagers : []);
    // Lote antiguo: fecha por defecto ~1 mes atrás (cualquier fecha pasada es válida).
    const initialDate = ownDraft?.productionDate || (state.loteAntiguo ? addDaysToIso(toIsoDate(), -30) : toIsoDate());
    analysis = analyzeRecipe(recipe, initialDate);
    const hasOnlyInfiniteStock = Array.isArray(analysis.requirements) && analysis.requirements.length && analysis.requirements.every((item) => item.infiniteStock);
    const editorMaxKg = (hasOnlyInfiniteStock || state.sinTrazabilidad || state.loteAntiguo) ? 999999 : Math.max(0.1, Number(analysis.maxKg || 0), Number(analysis.maxKgIncludingExpired || 0));
    const requestedInitialQty = ownDraft ? parsePositive(ownDraft.quantityKg, analysis.minKg) : Math.max(analysis.minKg, 0.1);
    // En modo VISUALIZAR (isViewOnly) NO clampeamos al stock disponible:
    // queremos mostrar al usuario qué lotes se usarían "si tuviera stock"
    // para que pueda revisar la receta completa aunque no haya material.
    // En modo PRODUCIR sí clampeamos (no podés producir más de lo disponible).
    const initialQty = isViewOnly
      ? Math.max(0.1, requestedInitialQty)
      : Math.min(editorMaxKg, Math.max(0.1, requestedInitialQty));
    // Cantidad que el usuario pidió realmente (antes de clampear por stock).
    // Si entró sin stock para hoy y después elige otra fecha con lotes, la
    // recuperamos en vez de dejar el input pegado al mínimo.
    state.editorDesiredQty = Math.max(0.1, requestedInitialQty);
    const initialObs = ownDraft?.observations || '';
    const initialManagers = Array.isArray(ownDraft?.managers) ? ownDraft.managers : preferredManagers;
    state.pendingExpiryActions = isViewOnly ? {} : safeObject(ownDraft?.pendingExpiryActions);
    if (isViewOnly) {
      state.skipTraceIngredients = new Set();
      state.sinTrazabilidad = false;
    } else if (ownDraft) {
      const restoredSkip = Array.isArray(ownDraft.skipTraceIngredients) ? ownDraft.skipTraceIngredients : [];
      state.skipTraceIngredients = new Set(restoredSkip.map((id) => normalizeValue(id)).filter(Boolean));
      state.sinTrazabilidad = Boolean(ownDraft.sinTrazabilidad);
    } else {
      state.skipTraceIngredients = new Set();
    }
    state.lotCollapseState = {};
    state.editorPlan = buildPlanForRecipe(recipe, initialQty, initialDate, { sinTrazabilidad: state.sinTrazabilidad, skipTraceIngredients: state.skipTraceIngredients, loteAntiguo: state.loteAntiguo });
    // Lote antiguo no reserva stock (no se descuenta nada).
    if (!isViewOnly && !state.loteAntiguo) {
      const initialPlan = state.editorPlan;
      reservationSyncChain = reservationSyncChain.catch(() => {}).then(() => ensureReservationForPlan(initialPlan));
      await reservationSyncChain;
    }
    state.activeDraftId = isViewOnly ? '' : (ownDraft?.id || state.activeDraftId);
    nodes.editor.innerHTML = `
      <div class="recetas-editor-header produccion-editor-header">
        <sl-button variant="default" id="produccionBackBtn" type="button" class="recetas-back-btn"><i slot="prefix" class="fa-solid fa-arrow-left"></i><span>Atrás</span></sl-button>
        <div>
          <p class="recetas-editor-kicker">${isViewOnly ? 'Visualización' : (state.loteAntiguo ? 'Lote antiguo' : 'Producción')}</p>
          <h6 class="recetas-editor-title mb-0">${isViewOnly ? 'Detalle de producción (solo lectura)' : (state.loteAntiguo ? 'Producción retroactiva (lote antiguo)' : 'Detalle de producción')}</h6>
        </div>
      </div>
      <section class="inventario-product-head-v2 produccion-head-box">
        <div class="produccion-hero-wrap">
          <img src="${FIAMBRES_IMAGE}" class="produccion-hero-bg" alt="Producción">
          <div class="produccion-hero-avatar">
            <span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img id="produccionHeadImage" class="produccion-head-image js-produccion-head-photo" src="${escapeHtml(sanitizeImageUrl(recipe.imageUrl) || FIAMBRES_IMAGE)}" alt="${escapeHtml(capitalize(recipe.title || 'Producto'))}" loading="lazy">
          </div>
        </div>
        <div class="inventario-product-copy">
          <p class="inventario-editor-kicker"><img src="./IMG/Octicons-git-branch.svg" class="produccion-head-icon" alt="Flujo"> Flujo de producción</p>
          <h3 class="inventario-editor-name">${escapeHtml(capitalize(recipe.title || 'Sin título'))}</h3>
          ${recipe.nombreComercial ? `<p class="produccion-nombre-comercial-editor">${escapeHtml(capitalize(recipe.nombreComercial))}</p>` : ''}
          <p class="inventario-editor-meta">${escapeHtml(capitalize(recipe.description || 'Sin descripción.'))}</p>
          <p class="produccion-max-line"${state.loteAntiguo ? ' style="display:none"' : ''}>Máximo para la fecha: <strong id="produccionDateMaxValue">${hasOnlyInfiniteStock ? '&infin;' : `${analysis.maxKg.toFixed(2)} kg`}</strong><span id="produccionDateMaxHelp">${(!hasOnlyInfiniteStock && Number(analysis.maxKgIncludingExpired || 0) > Number(analysis.maxKg || 0)) ? ` <span class="produccion-expired-max-help">(con vencidos: ${Number(analysis.maxKgIncludingExpired || 0).toFixed(2)} kg)</span>` : ''}</span><span id="produccionBatchHint"></span></p>
          <div id="produccionMissingPanel" class="produccion-missing-panel-v2 d-none" aria-live="polite"></div>
          <p id="produccionReservaTimer" class="produccion-reserva-timer"></p>
        </div>
      </section>
      ${state.sinTrazabilidad ? `<div class="produccion-sin-traz-banner"><sl-icon name="exclamation-triangle-fill"></sl-icon><div><strong>Modo sin trazabilidad activo</strong>Los insumos sin stock suficiente se registrarán como "sin trazabilidad" en esta producción. El resto se traza normalmente.</div></div>` : ''}
      ${state.loteAntiguo ? `<div class="produccion-sin-traz-banner produccion-lote-antiguo-banner"><sl-icon name="calendar-minus"></sl-icon><div><strong>Modo lote antiguo (producción retroactiva)</strong>Elegí una fecha pasada. Buscamos los lotes que existían y no estaban vencidos a esa fecha. <b>No</b> se descuenta stock ni se registra movimiento en producto/ingredientes: sólo se genera la planilla y la trazabilidad.</div></div>` : ''}
      <section class="recipe-step-card step-block">
        <h6 class="step-title"><span class="recipe-step-number">1</span> ¿Qué cantidad deseás producir?</h6>
        <div class="produccion-qty-grid">
          <sl-input id="produccionQtyInput" type="number" min="0.1" step="0.01" max="${editorMaxKg.toFixed(2)}" value="${initialQty.toFixed(2)}" ${isViewOnly ? 'disabled' : ''}></sl-input>
          <sl-button variant="default" id="produccionQtyMaxBtn" type="button" ${(isViewOnly || hasOnlyInfiniteStock || state.sinTrazabilidad || state.loteAntiguo) ? 'disabled' : ''}>Usar máximo</sl-button>
        </div>
        <p id="produccionQtyHelp" class="produccion-qty-help"></p>
      </section>
      <section class="recipe-step-card step-block">
        <h6 class="step-title"><span class="recipe-step-number">2</span> Fecha de producción</h6>
        <input id="produccionDateInput" type="text" class="lj-input" value="${initialDate}" ${isViewOnly ? 'disabled' : ''}>
        <p class="produccion-qty-help">Si cambiás la fecha, recalculamos vencimientos y lotes (FEFO).</p>
      </section>
      <section class="recipe-step-card step-block">
        <h6 class="step-title"><span class="recipe-step-number">3</span> Encargados</h6>
        <div class="produccion-managers-actions">
          <sl-button variant="default" id="produccionSaveManagersPrefBtn" type="button" ${isViewOnly ? 'disabled' : ''}><i slot="prefix" class="fa-regular fa-bookmark"></i><span>Guardar preferencia</span></sl-button>
        </div>
        <div class="produccion-managers-grid">${buildManagersHtml(initialManagers, isViewOnly)}</div>
      </section>
      <section class="recipe-step-card step-block">
        <h6 class="step-title"><span class="recipe-step-number">4</span> Observaciones</h6>
        <sl-textarea id="produccionObsInput" rows="3" resize="auto" placeholder="Notas de producción, incidentes, reemplazos..." value="${escapeHtml(initialObs)}" ${isViewOnly ? 'disabled' : ''}></sl-textarea>
      </section>
      <section class="recipe-step-card step-block">
        <h6 class="step-title"><span class="recipe-step-number">5</span> Desglose por lotes (FEFO)</h6>
        <p class="produccion-fefo-note"><strong>FEFO:</strong> <span>First Expired, First Out</span> · primero vence, primero se usa.</p>
        <div id="produccionLotsBreakdown" class="produccion-lotes-wrap"></div>
      </section>
      <section class="recipe-step-card step-block produccion-history-section" data-collapsed="true">
        <button type="button" class="lj-tile produccion-history-toggle" data-toggle-history aria-expanded="false">
          <span class="produccion-history-toggle-left">
            <span class="recipe-step-number">6</span>
            <span class="step-title-text">Historial de producción</span>
          </span>
          <i class="fa-solid fa-chevron-down produccion-history-toggle-icon"></i>
        </button>
        <div id="produccionRecipeHistory" class="produccion-recipe-history produccion-recipe-history-body"></div>
      </section>
      <section class="recipe-step-card step-block">
        <div class="produccion-final-actions">
          ${isViewOnly
            ? '<span class="produccion-view-only-note"><i class="fa-regular fa-eye"></i><span>Entraste desde Visualizar: no se guardan borradores ni se puede confirmar.</span></span>'
            : (state.loteAntiguo
              ? '<sl-button variant="success" id="produccionConfirmBtn" type="button"><i slot="prefix" class="fa-solid fa-check"></i><span>Confirmar producción retroactiva</span></sl-button>'
              : '<sl-button variant="default" id="produccionSaveDraftBtn" type="button"><i slot="prefix" class="fa-solid fa-floppy-disk"></i><span>Guardar borrador</span></sl-button><sl-button variant="success" id="produccionConfirmBtn" type="button"><i slot="prefix" class="fa-solid fa-check"></i><span>Confirmar producción</span></sl-button>')}
        </div>
      </section>`;
    // Los listeners sobre el contenedor del editor (que no se recrea) se quitan al volver a abrirlo: antes se
    // acumulaban uno por apertura y cada clic o búsqueda en el historial se procesaba N veces.
    nodes.editor.__renderAbort?.abort();
    const editorAbort = new AbortController();
    nodes.editor.__renderAbort = editorAbort;
    const qtyInput = nodes.editor.querySelector('#produccionQtyInput');
    const dateInput = nodes.editor.querySelector('#produccionDateInput');
    const qtyHelp = nodes.editor.querySelector('#produccionQtyHelp');
    const missingPanel = nodes.editor.querySelector('#produccionMissingPanel');
    // Los sl-* recién insertados tienen que estar definidos antes de leer .value (cantidad, observaciones).
    await ljReady(nodes.editor);

    // Construye un panel que lista cada ingrediente con su estado para la fecha
    // seleccionada: OK (verde) / sólo cubierto con vencidos (amarillo) / faltante
    // (rojo). Se muestra cuando no se puede producir o cuando hay faltantes,
    // así el usuario ve de un vistazo qué insumos están bloqueando.
    // Panel "Para producir más": sutil, colapsado por defecto, ubicado debajo
    // de "Máximo para la fecha". Sólo muestra los ingredientes que actualmente
    // limitan la producción (bottlenecks) y dice cuánto se podría producir si
    // ingresás X kg de ese ingrediente. Si todos los insumos tienen stock para
    // producir más de 10x el mínimo, no aparece nada (no hay bottleneck claro).
    const renderMissingPanel = (qty) => {
      if (!missingPanel) return;
      const requirements = Array.isArray(analysis?.requirements) ? analysis.requirements : [];
      const currentMaxKg = Number(analysis.maxKg || 0);
      if (!requirements.length) {
        missingPanel.classList.add('d-none');
        missingPanel.innerHTML = '';
        return;
      }

      if (!Number.isFinite(Number(state.missingPanelExtraKg)) || Number(state.missingPanelExtraKg) <= 0) state.missingPanelExtraKg = 50;
      const targetExtraKg = Math.max(0.01, Number(state.missingPanelExtraKg || 50));
      const targetMaxKg = currentMaxKg + targetExtraKg;
      const productionDate = normalizeValue(dateInput?.value) || toIsoDate();
      const candidates = requirements.map((item) => {
        const neededPerKg = Number(item.neededPerKg || 0);
        const coverageKg = Number(item.coverage || 0);
        if (!Number.isFinite(neededPerKg) || neededPerKg <= 0 || item.infiniteStock) return null;
        const kgGapForTarget = Math.max(0, targetMaxKg - coverageKg);
        const neededQtyForTarget = kgGapForTarget * neededPerKg;
        if (neededQtyForTarget <= 0.0001) return null;
        return {
          name: item.name || 'Ingrediente',
          unit: item.unit || 'kilos',
          neededPerKg,
          coverageKg,
          directAvailable: Number(item.available || 0),
          neededQtyForTarget,
          missingForMin: Number(item.missingForMin || 0),
          hasExpired: Boolean(item.hasExpired),
          nextEntryDate: normalizeValue(item.nextEntryDate),
          relatedCount: Array.isArray(item.relatedOptions) ? item.relatedOptions.length : 0
        };
      }).filter(Boolean).sort((a, b) => a.coverageKg - b.coverageKg);

      if (!candidates.length) {
        missingPanel.classList.add('d-none');
        missingPanel.innerHTML = '';
        return;
      }

      const visibleTips = candidates.slice(0, 6);
      const hiddenCount = Math.max(0, candidates.length - visibleTips.length);

      if (typeof state.missingPanelCollapsed !== 'boolean') state.missingPanelCollapsed = true;
      const collapsed = Boolean(state.missingPanelCollapsed);
      const tipCount = candidates.length;

      missingPanel.classList.remove('d-none');
      missingPanel.innerHTML = `
        <button type="button" class="lj-tile produccion-missing-toggle-v2" data-toggle-missing aria-expanded="${!collapsed}">
          <span><i class="fa-solid fa-lightbulb"></i> ¿Cómo producir más?</span>
          <span class="produccion-missing-toggle-v2-meta">${tipCount} sugerencia${tipCount === 1 ? '' : 's'} <i class="fa-solid fa-chevron-${collapsed ? 'down' : 'up'}"></i></span>
        </button>
        <div class="produccion-missing-body-v2 ${collapsed ? 'd-none' : ''}">
          <div class="produccion-missing-extra-row">
            <label for="produccionMissingExtraKg">Extra a producir</label>
            <div class="produccion-missing-extra-control">
              <sl-input id="produccionMissingExtraKg" type="number" size="small" min="0.01" step="0.01" value="${targetExtraKg.toFixed(2)}" data-missing-extra-kg></sl-input>
              <span>kg</span>
              <sl-button variant="default" size="small" type="button" class="lj-icon-btn produccion-missing-extra-apply" data-missing-extra-apply title="Calcular extra"><i class="fa-solid fa-calculator"></i></sl-button>
            </div>
          </div>
          <p class="produccion-missing-summary-v2">Para pasar de <strong>${currentMaxKg.toFixed(2)} kg</strong> a <strong>${targetMaxKg.toFixed(2)} kg</strong> en ${escapeHtml(formatIsoEs(productionDate))}, ingresá estos insumos.</p>
          ${visibleTips.map((t) => {
            const coverageText = Number.isFinite(t.coverageKg) ? `${t.coverageKg.toFixed(2)} kg` : 'sin límite';
            const flags = [
              t.missingForMin > 0.0001 ? 'bloquea el mínimo' : '',
              t.hasExpired ? 'hay lotes vencidos no contados como frescos' : '',
              t.nextEntryDate ? `stock futuro desde ${formatIsoEs(t.nextEntryDate)}` : '',
              t.relatedCount ? `${t.relatedCount} sustituto(s) configurado(s)` : ''
            ].filter(Boolean);
            return `
            <div class="produccion-missing-tip-line">
              <i class="fa-solid fa-arrow-trend-up"></i>
              <span>
                Ingresá <strong>${escapeHtml(formatQty(t.neededQtyForTarget, t.unit))}</strong> de <strong>${escapeHtml(t.name)}</strong> para que este insumo soporte el salto de <strong>+${targetExtraKg.toFixed(2)} kg</strong>.
                <small>Hoy este insumo cubre ${escapeHtml(coverageText)}; consumo de receta: ${escapeHtml(formatQty(t.neededPerKg, t.unit))} por kg producido.${flags.length ? ` ${escapeHtml(flags.join(' · '))}.` : ''}</small>
              </span>
            </div>`;
          }).join('')}
          ${hiddenCount ? `<p class="produccion-missing-more-v2">Y ${hiddenCount} ingrediente(s) más también necesitarían ingreso para ese salto.</p>` : ''}
        </div>`;
      missingPanel.querySelector('[data-toggle-missing]')?.addEventListener('click', (event) => {
        event.preventDefault();
        state.missingPanelCollapsed = !state.missingPanelCollapsed;
        renderMissingPanel(qty);
      });
      const applyExtra = () => {
        const input = missingPanel.querySelector('[data-missing-extra-kg]');
        const next = Number(input?.value || 0);
        if (Number.isFinite(next) && next > 0) {
          state.missingPanelExtraKg = next;
          renderMissingPanel(qty);
        }
      };
      missingPanel.querySelector('[data-missing-extra-kg]')?.addEventListener('change', applyExtra);
      missingPanel.querySelector('[data-missing-extra-kg]')?.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          applyExtra();
        }
      });
      missingPanel.querySelector('[data-missing-extra-apply]')?.addEventListener('click', applyExtra);
    };
    const lotsWrap = nodes.editor.querySelector('#produccionLotsBreakdown');
    const confirmBtn = nodes.editor.querySelector('#produccionConfirmBtn');
    const recipeHistoryState = { search: '', range: '', page: 1 };
    let recipeHistoryRangePicker = null;
    editorAbort.signal.addEventListener('abort', () => {
      clearTimeout(recipeHistoryState.timer);
      recipeHistoryRangePicker?.destroy?.();
      recipeHistoryRangePicker = null;
    });
    const RECIPE_HISTORY_PAGE = 10;
    const getRecipeHistoryRows = () => {
      // Rango por fecha de PRODUCCIÓN; búsqueda por código, fechas (aaaa-mm-dd y dd-mm-aaaa), lote, responsable y kilos.
      const [from, to] = normalizeValue(recipeHistoryState.range).split(' a ').map((item) => normalizeValue(item));
      const toIso = to || from;
      const terms = normalizeLower(recipeHistoryState.search).split(/\s+/).filter(Boolean);
      return getRegistrosList()
        .filter((item) => normalizeValue(item.recipeId) === normalizeValue(recipe.id))
        .filter((item) => {
          const iso = getRegistroProductionIso(item);
          if (from && (!iso || iso < from)) return false;
          if (toIso && (!iso || iso > toIso)) return false;
          if (!terms.length) return true;
          const dmy = iso ? iso.split('-').reverse().join('-') : '';
          const blob = [item.id, item.recipeTitle, item.status, formatDateTime(item.createdAt), item.productionDate, iso, dmy,
            item.lotNumber, item.productLotNumber, getManagerLabel(item).name, Number(item.quantityKg || 0).toFixed(2)]
            .map(normalizeLower)
            .join(' ');
          return terms.every((term) => blob.includes(term));
        })
        .sort((a, b) => getRegistroProductionIso(b).localeCompare(getRegistroProductionIso(a)) || Number(b.createdAt || 0) - Number(a.createdAt || 0));
    };
    const getRecipeCalendarKgMap = () => getProductionKgDayMap(getRegistrosList().filter((item) => normalizeValue(item.recipeId) === normalizeValue(recipe.id)));
    const printRecipeHistoryRows = async (rows) => {
      const ask = await openIosSwal({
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
      if (!ask.isConfirmed && !ask.isDenied) return;
      const askTrace = await openIosSwal({
        title: 'Incluir trazabilidad',
        html: '<p>¿Querés incluir los datos colapsados de trazabilidad?</p>',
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
      if (!askTrace.isConfirmed && !askTrace.isDenied) return;
      const includeTrace = askTrace.isConfirmed;
      const attachedImages = ask.isConfirmed
        ? rows.flatMap((item) => getTraceRowsFromRegistro(item).flatMap((trace) => trace.invoiceImageUrls || []))
        : [];
      if (ask.isConfirmed) {
        await preloadPrintImages(attachedImages);
      }
      const win = window.open('', '_blank', 'width=1300,height=900');
      if (!win) return;
      const bodyRows = rows.flatMap((item) => {
        const manager = getManagerLabel(item);
        const productImage = normalizeValue(item?.traceability?.product?.imageUrl) || normalizeValue(state.recetas?.[item.recipeId]?.imageUrl);
        const productCell = `<span style="display:inline-flex;align-items:center;gap:8px;">${productImage ? `<img src="${escapeHtml(productImage)}" style="width:28px;height:28px;border-radius:999px;object-fit:cover;border:1px solid #d7def2;">` : ''}<strong>${escapeHtml(normalizeUpper(item.recipeTitle || '-'))}</strong></span>`;
        const main = `<tr><td>${escapeHtml(item.id || '-')}</td><td>${escapeHtml(formatDateTime(item.createdAt))}</td><td>${productCell}</td><td class="is-num">${Number(item.quantityKg || 0).toFixed(2)} kg</td><td>${escapeHtml(manager.name)}<br><small>${escapeHtml(manager.role)}</small></td><td>${escapeHtml(formatProductExpiryLabel(item))} (VTO)</td></tr>`;
        const resolutions = (Array.isArray(item?.lots) ? item.lots : [])
          .flatMap((plan) => (Array.isArray(plan?.lots) ? plan.lots : [])
            .flatMap((lot) => (Array.isArray(lot?.expiryResolutions) ? lot.expiryResolutions : [])
              .filter((res) => isHighlightedResolutionType(res.type))
              .map((res) => `<tr class="is-resolution-row"><td>↳ RES</td><td>${escapeHtml(formatDateTime(res.createdAt))}</td><td>${escapeHtml(normalizeUpper(item.recipeTitle || '-'))}</td><td>-${Number(res.qtyKg || 0).toFixed(2)} kg</td><td>${escapeHtml(res.type === 'decommissioned' ? 'Decomisado' : 'Vendido en mostrador')}</td><td>${escapeHtml(formatProductExpiryLabel(item))} (VTO)</td></tr>`)));
        if (!includeTrace) return [main, ...resolutions];
        const traces = getTraceRowsFromRegistro(item).map((trace) => `<tr class="is-trace-row"><td>↳ ${trace.index}</td><td><span class="print-trace-date">${escapeHtml(formatDateTime(trace.createdAt))}</span></td><td><span style="display:inline-flex;align-items:center;gap:8px;">${trace.ingredientImageUrl ? `<img src="${(window.ljThumb || String)(escapeHtml(trace.ingredientImageUrl))}" style="width:22px;height:22px;border-radius:999px;object-fit:cover;border:1px solid #d7def2;">` : ''}<span>${getTraceIngredientLabelHtml(trace)}</span></span></td><td>-${escapeHtml(trace.amount)}</td><td>${escapeHtml(trace.lotNumber)}</td><td><span class="print-trace-vto">${escapeHtml(formatExpiryHuman(trace.expiryDate))}${normalizeLower(trace.expiryDate)==='no perecedero' ? '' : ' (VTO)'}</span></td></tr>`);
        return [main, ...resolutions, ...traces];
      }).join('');
      const tracesWithAttachments = rows.flatMap((item) => getTraceRowsFromRegistro(item).filter((trace) => Array.isArray(trace.invoiceImageUrls) && trace.invoiceImageUrls.length));
      const imagesHtml = ask.isConfirmed && tracesWithAttachments.length
        ? `<section><h2 style="margin:16px 0 10px;font-size:18px;">Imágenes adjuntas</h2><div style="display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));">${tracesWithAttachments.map((trace) => `<figure style="margin:0;border:1px solid #d7def2;border-radius:12px;padding:10px;background:#fff;"><div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;"><figcaption style="font-size:12px;color:#4b5f8e;font-weight:700;">${escapeHtml(getTraceIngredientLabelText(trace))}</figcaption></div>${(trace.invoiceImageUrls || []).map((url) => `<img src="${url}" style="width:100%;max-height:220px;object-fit:contain;border-radius:10px;margin-top:8px;">`).join('')}</figure>`).join('')}</div></section>`
        : '';
      win.document.write(`<html><head><title>Historial producción ${escapeHtml(capitalize(recipe.title || ''))}</title><style>body{font-family:Inter,Arial;padding:20px;color:#1f2a44}table{width:100%;border-collapse:collapse}th,td{border:1px solid #d7def2;padding:6px;font-size:11px;vertical-align:top}th{background:#eef3ff;font-size:10px;text-transform:uppercase;letter-spacing:.04em}.is-trace-row td{background:#ffecef}.is-resolution-row td{background:#fff6d9}.print-trace-date{color:#1f6fd6;font-weight:700}.print-trace-vto{color:#b04a09;font-weight:700}</style></head><body><h1>Historial producción ${escapeHtml(capitalize(recipe.title || ''))}</h1><table><thead><tr><th>ID</th><th>Fecha y hora</th><th>Producto</th><th>Cantidad</th><th>Responsable</th><th>Vencimiento</th></tr></thead><tbody>${bodyRows || '<tr><td colspan="6">Sin datos</td></tr>'}</tbody></table>${imagesHtml}</body></html>`);
      win.document.close();
      win.focus();
      await waitPrintAssets(win);
      win.print();
    };
    const renderRecipeHistory = () => {
      const filteredRows = getRecipeHistoryRows();
      const node = nodes.editor.querySelector('#produccionRecipeHistory');
      if (!node || state.editorRenderSeq !== editorRenderSeq) return;
      const pages = Math.max(1, Math.ceil(filteredRows.length / RECIPE_HISTORY_PAGE));
      recipeHistoryState.page = Math.min(Math.max(1, recipeHistoryState.page), pages);
      const rows = filteredRows.slice((recipeHistoryState.page - 1) * RECIPE_HISTORY_PAGE, recipeHistoryState.page * RECIPE_HISTORY_PAGE);
      // Al redibujar se conserva el foco y el cursor del buscador (antes se perdían en cada letra).
      const activeSearch = document.activeElement?.closest?.('#produccionRecipeHistorySearch') || null;
      const caret = activeSearch ? (window.ljNativeInput?.(activeSearch)?.selectionStart ?? null) : null;
      hydrateRegistroDetailsForRows(rows.slice(0, 12), () => {
        if (state.activeRecipeId === recipe.id && state.editorRenderSeq === editorRenderSeq) renderRecipeHistory();
      }, 12);
      rows.forEach((item) => {
        if (state.historyTraceCollapse[item.id] !== undefined) return;
        if (hasRegistroTracePreview(item)) state.historyTraceCollapse[item.id] = true;
      });
      const hasAnyHistory = getRegistrosList().some((item) => normalizeValue(item.recipeId) === normalizeValue(recipe.id));
      if (!hasAnyHistory) {
        return;
      }
      const traceableRows = rows.filter((item) => hasRegistroTracePreview(item));
      const canCollapseRows = traceableRows.some((item) => state.historyTraceCollapse[item.id] !== true);
      const canExpandRows = traceableRows.some((item) => state.historyTraceCollapse[item.id] === true);
      const htmlRows = rows.map((item, index) => {
        const manager = getManagerLabel(item);
        const traceRows = getTraceRowsFromRegistro(item);
        const hasTracePreview = hasRegistroTracePreview(item);
        const isCollapsed = state.historyTraceCollapse[item.id] === true;
        const planillaDisabled = hasPlanillaDisponible(item) ? '' : 'disabled';
        const traceHtml = (!isCollapsed && traceRows.length)
          ? traceRows.map((trace) => `<tr class="inventario-trace-row"><td><div class="inventario-trace-main"><img src="./IMG/Octicons-git-merge.svg" alt="merge" class="inventario-trace-icon"><span class="inventario-trace-avatar">${trace.ingredientImageUrl ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-produccion-thumb" src="${(window.ljThumb || String)(escapeHtml(trace.ingredientImageUrl))}" alt="${escapeHtml(trace.ingredientName)}">` : '<i class="fa-solid fa-carrot"></i>'}</span><span class="inventario-trace-label">${getTraceIngredientLabelHtml(trace)}</span></div></td><td></td><td><span class="produccion-trace-date">${escapeHtml(formatDateTime(trace.createdAt))}</span></td><td class="inventario-trace-kilos">-${escapeHtml(trace.amount)}</td><td>${escapeHtml(trace.lotNumber)}</td><td><span class="produccion-trace-expiry">${escapeHtml(formatExpiryHuman(trace.expiryDate))}${normalizeLower(trace.expiryDate)==='no perecedero' ? '' : ' (VTO)'}</span></td><td><span class="produccion-trace-badge">Trazabilidad</span></td><td>-</td><td>${trace.invoiceImageUrls.length ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-recipe-prod-trace-images="${encodeURIComponent(JSON.stringify(trace.invoiceImageUrls))}"><i slot="prefix" class="fa-regular fa-image"></i><span>Adjunto (${trace.invoiceImageUrls.length})</span></sl-button>` : '<sl-button variant="danger" type="button" class="inventario-no-photo-btn" disabled>Sin adjuntos</sl-button>'}</td><td>-</td></tr>`).join('') : '';
        const resolvedTraceHtml = traceHtml || (!isCollapsed && hasTracePreview ? renderTraceLoadingRow(10) : '');
        return `<tr class="inventario-row-tone ${index % 2 === 0 ? 'is-even-row' : 'is-odd-row'}"><td><div class="d-flex align-items-center gap-2">${hasTracePreview ? `<sl-button size="small" variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-recipe-prod-collapse="${escapeHtml(item.id || '')}" title="${isCollapsed ? 'Descolapsar' : 'Colapsar'}" aria-label="${isCollapsed ? 'Descolapsar' : 'Colapsar'}"><i class="fa-solid ${isRegistroDetailLoading(item) ? 'fa-circle-notch fa-spin' : (isCollapsed ? 'fa-expand' : 'fa-compress')}"></i></sl-button>` : ''}<span class="is-code">${escapeHtml(item.id || '-')}</span></div></td><td>${renderProductionDateCell(item)}</td><td>${escapeHtml(capitalize(item.recipeTitle || '-'))}</td><td class="is-num">${Number(item.quantityKg || 0).toFixed(2)} kg</td><td><span class="produccion-responsable-wrap"><strong>${escapeHtml(manager.name)}</strong><small>${escapeHtml(manager.role)}</small></span></td><td class="produccion-vto-cell">${renderProductExpiryCell(item)}</td><td><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-recipe-prod-trace="${escapeHtml(item.id || '')}"><img slot="prefix" src="./IMG/family-tree-icon-no-bg.svg" alt="" style="width:14px;height:14px"><span>Trazabilidad</span></sl-button></td><td><div class="produccion-planilla-actions"><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-recipe-prod-planilla="${escapeHtml(item.id || '')}" ${planillaDisabled}><i slot="prefix" class="fa-regular fa-file-lines"></i><span>Planilla</span></sl-button><sl-button size="small" variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-recipe-prod-qr-print="${escapeHtml(item.id || '')}" title="Imprimir QR"><i class="fa-solid fa-qrcode"></i></sl-button></div></td><td>${renderTraceAttachmentsBtnHtml(item, traceRows, 'data-recipe-prod-trace-images')}</td><td><sl-button size="small" variant="default" type="button" class="lj-icon-btn is-danger inventario-threshold-btn" data-recipe-prod-delete="${escapeHtml(item.id || '')}" title="Eliminar" aria-label="Eliminar"><i class="fa-solid fa-trash"></i></sl-button></td></tr>${resolvedTraceHtml}`;
      }).join('');
      // El calendario anterior se destruye: si no, cada redibujo dejaba otro calendario colgado en la página.
      recipeHistoryRangePicker?.destroy?.();
      recipeHistoryRangePicker = null;
      node.innerHTML = `
        <div class="inventario-table-head enhanced">
          <sl-input id="produccionRecipeHistorySearch" type="search" autocomplete="off" placeholder="Buscar por producción" value="${escapeHtml(recipeHistoryState.search)}"><i slot="prefix" class="fa-solid fa-magnifying-glass"></i></sl-input>
          <div class="inventario-history-toolbar">
            <div class="inventario-table-range">
              <input id="produccionRecipeHistoryRange" class="lj-input" autocomplete="off" placeholder="Rango de fechas" value="${escapeHtml(recipeHistoryState.range)}">
            </div>
            <div class="inventario-print-row toolbar-scroll-x">
              <sl-button variant="default" type="button" class="inventario-delete-btn inventario-threshold-btn ${recipeHistoryState.range ? '' : 'd-none'}" id="produccionRecipeHistoryClearBtn"><i slot="prefix" class="fa-solid fa-xmark"></i><span>Limpiar rango</span></sl-button>
              <sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionRecipeHistoryExpandBtn"><i slot="prefix" class="fa-solid fa-up-right-and-down-left-from-center"></i><span>Ampliar</span></sl-button>
              <sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionRecipeHistoryExcelBtn"><i slot="prefix" class="fa-solid fa-file-excel prod-excel-icon"></i><span>Excel</span></sl-button>
              <span class="inventario-period-divider" aria-hidden="true"></span>
              <sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionRecipeHistoryPrintFilteredBtn"><i slot="prefix" class="fa-solid fa-print"></i><span>Imprimir filtro</span></sl-button>
              <sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionRecipeHistoryPrintAllBtn"><i slot="prefix" class="fa-solid fa-print"></i><span>Imprimir total</span></sl-button>
            </div>
            <div class="inventario-print-row toolbar-scroll-x">
              <sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionRecipeHistoryCollapseAllRowsBtn" ${canCollapseRows ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-compress"></i><span>Colapsar</span></sl-button>
              <sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionRecipeHistoryExpandAllRowsBtn" ${canExpandRows ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-expand"></i><span>Descolapsar</span></sl-button>
            </div>
          </div>
        </div>
        <div class="table-responsive inventario-table-compact-wrap">
          <table class="table recipe-table inventario-table-compact mb-0">
            <thead><tr><th>Código</th><th>Fecha</th><th>Producto</th><th class="is-num">Kilos</th><th>Responsable</th><th>Vencimiento</th><th>Trazabilidad</th><th>Planilla</th><th>Adjuntos</th><th>Acciones</th></tr></thead>
            <tbody>${htmlRows || '<tr><td colspan="10" class="text-center text-muted">No hay producciones para ese filtro.</td></tr>'}</tbody>
          </table>
        </div>
        ${filteredRows.length > RECIPE_HISTORY_PAGE ? `<div class="inventario-pagination recipe-history-pager">
          <sl-button variant="default" size="small" type="button" class="lj-icon-btn" data-recipe-history-page="prev" title="Página anterior" aria-label="Página anterior" ${recipeHistoryState.page <= 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></sl-button>
          <span>Página ${recipeHistoryState.page} de ${pages} · ${filteredRows.length} producciones</span>
          <sl-button variant="default" size="small" type="button" class="lj-icon-btn" data-recipe-history-page="next" title="Página siguiente" aria-label="Página siguiente" ${recipeHistoryState.page >= pages ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></sl-button>
        </div>` : `<div class="recipe-history-count">${filteredRows.length} producción(es)</div>`}`;
      if (activeSearch) {
        const search = node.querySelector('#produccionRecipeHistorySearch');
        if (search) {
          customElements.whenDefined('sl-input').then(() => search.updateComplete).then(() => {
            search.focus({ preventScroll: true });
            const input = window.ljNativeInput?.(search);
            if (input && caret != null) input.setSelectionRange(caret, caret);
          });
        }
      }
      prepareThumbLoaders('.js-produccion-thumb');
      const rangeNode = nodes.editor.querySelector('#produccionRecipeHistoryRange');
      if (window.flatpickr && rangeNode) {
        const locale = window.flatpickr.l10ns?.es || undefined;
        const dayMap = getRecipeCalendarKgMap();
        disableCalendarSuggestions(rangeNode);
        recipeHistoryRangePicker = window.flatpickr(rangeNode, {
          locale,
          mode: 'range',
          dateFormat: 'Y-m-d',
          allowInput: false,
          defaultDate: normalizeValue(recipeHistoryState.range).split(' a ').filter(Boolean),
          onDayCreate: (_dObj, _dStr, _fp, dayElem) => {
            const iso = dayElem?.dateObj ? getArgentinaIsoDate(dayElem.dateObj) : '';
            const producedKg = Number(dayMap[iso] || 0);
            if (producedKg <= 0) return;
            const bubble = document.createElement('span');
            bubble.className = 'inventario-day-kg';
            bubble.textContent = `${producedKg.toFixed(2)}kg`;
            dayElem.appendChild(bubble);
          },
          onClose: (_dates, _str, instance) => {
            const from = instance.selectedDates[0] ? toIsoDate(instance.selectedDates[0].getTime()) : '';
            const to = instance.selectedDates[1] ? toIsoDate(instance.selectedDates[1].getTime()) : '';
            recipeHistoryState.range = from && to ? `${from} a ${to}` : from;
            recipeHistoryState.page = 1;
            renderRecipeHistory();
          }
        });
      }
    };
    const updateEditorPlan = async (formatInput = false) => {
      // Llamadas solapadas (tipeo, cambio de fecha): sólo la última pinta el plan; una respuesta vieja no pisa la nueva.
      state.editorPlanSeq = Number(state.editorPlanSeq || 0) + 1;
      const planSeq = state.editorPlanSeq;
      const productionDate = normalizeValue(dateInput.value) || toIsoDate();
      analysis = analyzeRecipe(recipe, productionDate);
      const hasOnlyInfiniteStockForDate = Array.isArray(analysis.requirements) && analysis.requirements.length && analysis.requirements.every((item) => item.infiniteStock);
      const traceableMaxKg = hasOnlyInfiniteStockForDate ? 999999 : Math.max(0, Number(analysis.maxKg || 0));
      const editorMaxKg = (state.sinTrazabilidad || state.loteAntiguo) ? 999999 : Math.max(0, Number(analysis.maxKg || 0), Number(analysis.maxKgIncludingExpired || 0));
      const maxValueNode = nodes.editor.querySelector('#produccionDateMaxValue');
      const maxHelpNode = nodes.editor.querySelector('#produccionDateMaxHelp');
      if (maxValueNode) maxValueNode.innerHTML = hasOnlyInfiniteStockForDate ? '&infin;' : `${traceableMaxKg.toFixed(2)} kg`;
      if (maxHelpNode) {
        const expiredExtra = !hasOnlyInfiniteStockForDate && Number(analysis.maxKgIncludingExpired || 0) > Number(analysis.maxKg || 0)
          ? ` <span class="produccion-expired-max-help">(con vencidos: ${Number(analysis.maxKgIncludingExpired || 0).toFixed(2)} kg)</span>`
          : '';
        const futureExtra = !state.sinTrazabilidad && analysis.nextAvailableDate
          ? ` <span class="produccion-expired-max-help">(hay stock desde ${formatIsoEs(analysis.nextAvailableDate)})</span>`
          : '';
        maxHelpNode.innerHTML = `${expiredExtra}${futureExtra}`;
      }
      // Adobo (batch): si no alcanza para lo que se quiere producir, se ofrece armar el batch siguiente.
      const batchHintNode = nodes.editor.querySelector('#produccionBatchHint');
      if (batchHintNode && window.laJamoneraBatchAdobo && !state.loteAntiguo) {
        let adobos = {};
        try { adobos = await window.laJamoneraBatchAdobo.adobos(); } catch (error) { adobos = {}; }
        if (planSeq !== state.editorPlanSeq || state.editorRenderSeq !== editorRenderSeq) return;
        const deseado = Math.max(Number(state.editorDesiredQty || 0), parsePositive(qtyInput.value, 0));
        const faltanAdobo = (analysis.requirements || [])
          .filter((req) => adobos[normalizeValue(req.ingredientId)])
          .map((req) => ({ ingredientId: req.ingredientId, name: req.name, kg: Math.max(0, (deseado - Number(req.coverage || 0)) * Number(req.neededPerKg || 0)) }))
          .filter((item) => item.kg > 0.001);
        batchHintNode.innerHTML = faltanAdobo.map((item) => ` <button type="button" class="btn btn-sm btn-outline-warning produccion-batch-btn" data-produccion-batch="${escapeHtml(item.ingredientId)}" data-kg="${item.kg.toFixed(3)}"><i class="fa-solid fa-mortar-pestle"></i> Falta ${item.kg.toFixed(2)} kg de ${escapeHtml(item.name)} · Preparar batch</button>`).join('');
      }
      if (!state.sinTrazabilidad && !state.loteAntiguo) qtyInput.max = editorMaxKg.toFixed(2);
      let qty = parsePositive(qtyInput.value, 0.1);
      // Al cambiar la fecha puede aparecer stock que antes no estaba (lotes con
      // ingreso anterior, o vencidos que a esa fecha todavía eran válidos).
      // En ese caso devolvemos la cantidad deseada, acotada al nuevo máximo.
      if (!state.sinTrazabilidad && !state.loteAntiguo) {
        const desired = Math.min(Number(state.editorDesiredQty || 0), editorMaxKg);
        if (desired > qty + 0.0001) {
          qty = desired;
          qtyInput.value = qty.toFixed(2);
        }
      }
      if (!state.sinTrazabilidad && !state.loteAntiguo && qty > editorMaxKg) {
        qty = editorMaxKg;
        qtyInput.value = qty.toFixed(2);
      } else if (formatInput) {
        qtyInput.value = qty.toFixed(2);
      }
      // Limpieza automática: si cambió la fecha y ahora hay lotes DIRECTOS
      // (no sustitutos) aptos para un ingrediente que estaba marcado como
      // "sin trazabilidad", lo sacamos del set. Usamos directCoverage para
      // no descartar selecciones del usuario cuando sólo hay sustitutos.
      if (state.skipTraceIngredients instanceof Set && state.skipTraceIngredients.size > 0) {
        const reqMap = new Map((analysis.requirements || []).map((r) => [normalizeValue(r.ingredientId), r]));
        const qtyForCheck = qty;
        [...state.skipTraceIngredients].forEach((id) => {
          const key = normalizeValue(id);
          const req = reqMap.get(key);
          if (!req) return; // No tocamos si no encontramos requirement — preserva selección del usuario.
          // Sólo limpiamos si la cobertura DIRECTA ya alcanza la cantidad pedida.
          if (Number(req.directCoverage || 0) >= qtyForCheck - 0.0001) {
            state.skipTraceIngredients.delete(id);
          }
        });
        // Re-sync el flag global con el set ya limpio.
        state.sinTrazabilidad = state.skipTraceIngredients.size > 0;
      }
      state.editorPlan = buildPlanForRecipe(recipe, qty, productionDate, { sinTrazabilidad: state.sinTrazabilidad, skipTraceIngredients: state.skipTraceIngredients, loteAntiguo: state.loteAntiguo });
      lotsWrap.innerHTML = buildLotsBreakdownHtml(state.editorPlan);
      // El historial de la receta no depende de la cantidad ni de la fecha: ya no se redibuja en cada tecla.
      const expiredLotsCount = state.editorPlan.ingredientPlans.reduce((acc, row) => acc + row.lots.filter((lot) => lot.status === 'expired' && Number(lot.takeQty || 0) > 0.0001).length, 0);
      // Lote antiguo: nunca bloquea por validez ni por vencidos (sólo asigna lotes 'ok' históricos).
      const canConfirm = !isViewOnly && (state.editorPlan.isValid || state.sinTrazabilidad || state.loteAntiguo) && qty > 0 && (state.loteAntiguo || expiredLotsCount === 0);
      if (confirmBtn) confirmBtn.disabled = !canConfirm;
      if (canConfirm) {
        qtyHelp.textContent = state.loteAntiguo
          ? `Producción retroactiva para ${formatIsoEs(productionDate)}. Escala: ${qty.toFixed(2)} kg. No se descuenta stock; se generan planilla y trazabilidad con los lotes de esa fecha.`
          : state.sinTrazabilidad
          ? `Escala: ${qty.toFixed(2)} kg. Modo sin trazabilidad: los insumos faltantes no serán trazados.`
          : `Podés producir ${traceableMaxKg === 999999 ? 'sin límite trazable' : `hasta ${traceableMaxKg.toFixed(2)} kg trazables`} para ${formatIsoEs(productionDate)}. Escala aplicada: ${qty.toFixed(2)} kg.`;
      } else if (isViewOnly) {
        qtyHelp.textContent = 'Modo visualización: podés revisar el desglose, pero no confirmar ni guardar borradores desde esta vista.';
      } else if (qty <= 0) {
        qtyHelp.textContent = analysis.nextAvailableDate
          ? `Para ${formatIsoEs(productionDate)} no hay stock trazable. Hay stock desde ${formatIsoEs(analysis.nextAvailableDate)}: cambiá la fecha o producí sin trazabilidad.`
          : `Para ${formatIsoEs(productionDate)} no hay stock trazable. Probá con una fecha anterior (lotes que a esa fecha todavía no estaban vencidos) o producí sin trazabilidad.`;
      } else {
        const conflictText = state.editorPlan.conflicts.slice(0, 2).join(' ');
        const futureHint = analysis.nextAvailableDate
          ? ` Hay stock que ingresa desde ${formatIsoEs(analysis.nextAvailableDate)}; cambiá la fecha o producí sin trazabilidad para el faltante.`
          : '';
        qtyHelp.textContent = `Para ${formatIsoEs(productionDate)} podés producir con trazabilidad hasta ${traceableMaxKg.toFixed(2)} kg.${futureHint}${conflictText ? ` ${conflictText}` : ''}`;
      }
      if (expiredLotsCount > 0) {
        qtyHelp.textContent += ` Detectamos ${expiredLotsCount} lote(s) vencido(s): resolvé su estado o cambiá la fecha para continuar.`;
      }
      // Panel con lista detallada de ingredientes y su estado de cobertura.
      // Se muestra cuando qty=0 o cuando hay faltantes, así el usuario ve qué bloquea.
      renderMissingPanel(qty);
      if (!isViewOnly && !state.loteAntiguo) scheduleReservationSync(state.editorPlan);
    };
    nodes.editor.addEventListener('click', async (event) => {
      if (state.editorRenderSeq !== editorRenderSeq) return;
      // Toggle de la sección "Historial de producción" (colapsada por default).
      const historyToggle = event.target.closest('[data-toggle-history]');
      if (historyToggle) {
        const section = historyToggle.closest('.produccion-history-section');
        if (section) {
          const isCollapsed = section.getAttribute('data-collapsed') === 'true';
          section.setAttribute('data-collapsed', isCollapsed ? 'false' : 'true');
          historyToggle.setAttribute('aria-expanded', isCollapsed ? 'true' : 'false');
        }
        event.preventDefault();
        return;
      }
      const resolveExpiredBtn = event.target.closest('[data-resolve-expired-entry]');
      if (resolveExpiredBtn) {
        if (isViewOnly) return;
        const ingredientId = normalizeValue(resolveExpiredBtn.dataset.resolveExpiredLot);
        const entryId = normalizeValue(resolveExpiredBtn.dataset.resolveExpiredEntry);
        const maxQtyKg = parseNumber(resolveExpiredBtn.dataset.resolveExpiredQtykg) || 0;
        const resolutionType = normalizeValue(resolveExpiredBtn.dataset.resolveExpiredMode);
        if (!ingredientId || !entryId || maxQtyKg <= 0) return;
        if (!resolutionType) return;
        const label = resolutionType === 'decommissioned' ? 'decomisar' : 'vender en mostrador';
        const askConfirm = await openIosSwal({
          title: 'Confirmar acción',
          html: `<div class="text-center produccion-resolve-qty-wrap"><p>Se aplicará <strong>${label}</strong> sobre el lote completo.</p><p>Cantidad afectada: <strong>${maxQtyKg.toFixed(3)} kg</strong>.</p></div>`,
          showCancelButton: true,
          confirmButtonText: 'Confirmar',
          cancelButtonText: 'Cancelar',
        });
        if (!askConfirm.isConfirmed) return;
        state.pendingExpiryActions[entryId] = {
          ingredientId,
          type: resolutionType,
          qtyKg: Number(maxQtyKg.toFixed(3))
        };
        await updateEditorPlan();
        await openIosSwal({ title: 'Acción preparada', html: '<p>La resolución se aplicará al confirmar la producción.</p>', icon: 'success', confirmButtonText: 'Continuar' });
        return;
      }

      // Cambiar fecha de producción al ISO del lote (entryDate del lote futuro
      // o fin del rango válido del expirado).
      const setDateBtn = event.target.closest('[data-set-production-date]');
      if (setDateBtn) {
        if (isViewOnly) return;
        const newIso = normalizeValue(setDateBtn.dataset.setProductionDate);
        if (!newIso) return;
        if (dateInput) {
          dateInput.value = newIso;
          if (dateInput._flatpickr) dateInput._flatpickr.setDate(newIso, false);
        }
        await updateEditorPlan();
        return;
      }

      // Toggle "sin trazabilidad" para un ingrediente puntual.
      // Click una vez → marca, click otra vez → desmarca.
      const skipTraceBtn = event.target.closest('[data-skip-trace-ingredient]');
      if (skipTraceBtn) {
        if (isViewOnly) return;
        const ingredientId = normalizeValue(skipTraceBtn.dataset.skipTraceIngredient);
        if (!ingredientId) return;
        if (!(state.skipTraceIngredients instanceof Set)) state.skipTraceIngredients = new Set();
        if (state.skipTraceIngredients.has(ingredientId)) {
          state.skipTraceIngredients.delete(ingredientId);
        } else {
          state.skipTraceIngredients.add(ingredientId);
        }
        // Si hay al menos uno marcado, activamos el flag global sinTrazabilidad
        // para que el plan use la rama correspondiente al persistir.
        state.sinTrazabilidad = state.skipTraceIngredients.size > 0;
        await updateEditorPlan();
        return;
      }

      const toggleBtn = event.target.closest('[data-lot-toggle]');
      if (toggleBtn && state.editorPlan) {
        const ingredientId = toggleBtn.dataset.lotToggle;
        state.lotCollapseState[ingredientId] = !state.lotCollapseState[ingredientId];
        lotsWrap.innerHTML = buildLotsBreakdownHtml(state.editorPlan);
        return;
      }
      if (event.target.closest('#produccionCollapseAllBtn') && state.editorPlan) {
        state.editorPlan.ingredientPlans.forEach((item, index) => {
          state.lotCollapseState[`${item.ingredientId}_${index}`] = true;
        });
        lotsWrap.innerHTML = buildLotsBreakdownHtml(state.editorPlan);
        return;
      }
      if (event.target.closest('#produccionExpandAllBtn') && state.editorPlan) {
        state.editorPlan.ingredientPlans.forEach((item, index) => {
          state.lotCollapseState[`${item.ingredientId}_${index}`] = false;
        });
        lotsWrap.innerHTML = buildLotsBreakdownHtml(state.editorPlan);
        return;
      }
      if (event.target.closest('#produccionRecipeHistoryClearBtn')) {
        recipeHistoryState.range = '';
        renderRecipeHistory();
        return;
      }
      if (event.target.closest('#produccionRecipeHistoryCollapseAllRowsBtn')) {
        getRecipeHistoryRows().forEach((item) => {
          if (hasRegistroTracePreview(item)) state.historyTraceCollapse[item.id] = true;
        });
        renderRecipeHistory();
        return;
      }
      if (event.target.closest('#produccionRecipeHistoryExpandAllRowsBtn')) {
        getRecipeHistoryRows().forEach((item) => {
          if (hasRegistroTracePreview(item)) state.historyTraceCollapse[item.id] = false;
        });
        renderRecipeHistory();
        return;
      }
      const recipePlanillaBtn = event.target.closest('[data-recipe-prod-planilla]');
      if (recipePlanillaBtn) {
        const reg = await ensureRegistroDetail(recipePlanillaBtn.dataset.recipeProdPlanilla);
        if (reg) await window.laJamoneraPlanillaProduccion?.openByRegistro?.(reg, { companyLogoUrl: normalizeValue(state.config.companyLogoUrl), usersMap: safeObject(state.users), recetas: safeObject(state.recetas), allowInvoices: true });
        return;
      }
      const recipeQrPrintBtn = event.target.closest('[data-recipe-prod-qr-print]');
      if (recipeQrPrintBtn) {
        const reg = await ensureRegistroDetail(recipeQrPrintBtn.dataset.recipeProdQrPrint);
        if (reg) await openProductionQrPrintConfigurator(reg);
        return;
      }
      const recipeTraceBtn = event.target.closest('[data-recipe-prod-trace]');
      if (recipeTraceBtn) {
        const reg = await ensureRegistroDetail(recipeTraceBtn.dataset.recipeProdTrace);
        if (reg) await openTraceability(reg);
        return;
      }
      const recipeTraceImageBtn = event.target.closest('[data-recipe-prod-trace-images]');
      if (recipeTraceImageBtn) {
        const urls = JSON.parse(decodeURIComponent(recipeTraceImageBtn.dataset.recipeProdTraceImages || '[]'));
        if (Array.isArray(urls) && urls.length && typeof window.laJamoneraOpenImageViewer === 'function') {
          await window.laJamoneraOpenImageViewer([{ invoiceImageUrls: urls }], 0, 'Adjuntos de lote');
        }
        return;
      }
      const recipeCollapseBtn = event.target.closest('[data-recipe-prod-collapse]');
      if (recipeCollapseBtn) {
        const prodId = recipeCollapseBtn.dataset.recipeProdCollapse;
        state.historyTraceCollapse[prodId] = !state.historyTraceCollapse[prodId];
        renderRecipeHistory();
        return;
      }
      const recipePrintBtn = event.target.closest('[data-recipe-prod-print]');
      if (recipePrintBtn) {
        const reg = await ensureRegistroDetail(recipePrintBtn.dataset.recipeProdPrint);
        if (reg) await printReport(reg);
        return;
      }
      const recipeDeleteBtn = event.target.closest('[data-recipe-prod-delete]');
      if (recipeDeleteBtn) {
        const reg = await ensureRegistroDetail(recipeDeleteBtn.dataset.recipeProdDelete);
        if (reg) {
          const deleted = await cancelProduction(reg);
          if (deleted) renderRecipeHistory();
        }
        return;
      }
      if (event.target.closest('#produccionRecipeHistoryExpandBtn')) {
        let rows = getRecipeHistoryRows();
        const collapseMap = { ...state.historyTraceCollapse };
        let expandedPage = 1;
        const EXPANDED_PAGE_SIZE = 12;
        const refreshExpandedRows = () => {
          rows = getRecipeHistoryRows();
          const liveIds = new Set(rows.map((item) => normalizeValue(item.id)));
          Object.keys(collapseMap).forEach((id) => {
            if (!liveIds.has(normalizeValue(id))) delete collapseMap[id];
          });
          rows.forEach((item) => {
            if (collapseMap[item.id] !== undefined) return;
            if (hasRegistroTracePreview(item)) collapseMap[item.id] = true;
          });
          expandedPage = Math.min(Math.max(1, expandedPage), Math.max(1, Math.ceil(rows.length / EXPANDED_PAGE_SIZE)));
        };
        const totalPages = () => Math.max(1, Math.ceil(rows.length / EXPANDED_PAGE_SIZE));
        const getPageRows = () => {
          expandedPage = Math.min(Math.max(1, expandedPage), totalPages());
          const start = (expandedPage - 1) * EXPANDED_PAGE_SIZE;
          return rows.slice(start, start + EXPANDED_PAGE_SIZE);
        };
        const renderRows = () => getPageRows().length
          ? getPageRows().map((item, index) => {
            const manager = getManagerLabel(item);
            const traceRows = getTraceRowsFromRegistro(item);
            const hasTracePreview = hasRegistroTracePreview(item);
            const isCollapsed = collapseMap[item.id] === true;
            const planillaDisabled = hasPlanillaDisponible(item) ? '' : 'disabled';
            const traceHtml = (!isCollapsed && traceRows.length)
              ? traceRows.map((trace) => `<tr class="inventario-trace-row"><td><div class="inventario-trace-main"><img src="./IMG/Octicons-git-merge.svg" alt="merge" class="inventario-trace-icon"><span class="inventario-trace-avatar">${trace.ingredientImageUrl ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-produccion-thumb" src="${(window.ljThumb || String)(escapeHtml(trace.ingredientImageUrl))}" alt="${escapeHtml(trace.ingredientName)}">` : '<i class="fa-solid fa-carrot"></i>'}</span><span class="inventario-trace-label">${getTraceIngredientLabelHtml(trace)}</span></div></td><td></td><td><span class="produccion-trace-date">${escapeHtml(formatDateTime(trace.createdAt))}</span></td><td class="inventario-trace-kilos">-${escapeHtml(trace.amount)}</td><td>${escapeHtml(trace.lotNumber)}</td><td><span class="produccion-trace-expiry">${escapeHtml(formatExpiryHuman(trace.expiryDate))}${normalizeLower(trace.expiryDate)==='no perecedero' ? '' : ' (VTO)'}</span></td><td><span class="produccion-trace-badge">Trazabilidad</span></td><td>-</td><td>${trace.invoiceImageUrls.length ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-recipe-prod-trace-images="${encodeURIComponent(JSON.stringify(trace.invoiceImageUrls))}"><i slot="prefix" class="fa-regular fa-image"></i><span>Adjunto (${trace.invoiceImageUrls.length})</span></sl-button>` : '<sl-button variant="danger" type="button" class="inventario-no-photo-btn" disabled>Sin adjuntos</sl-button>'}</td></tr>`).join('')
              : '';
            const resolvedTraceHtml = traceHtml || (!isCollapsed && hasTracePreview ? renderTraceLoadingRow(10) : '');
            return `<tr class="inventario-row-tone ${index % 2 === 0 ? 'is-even-row' : 'is-odd-row'}"><td><div class="d-flex align-items-center gap-2">${hasTracePreview ? `<sl-button size="small" variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-recipe-prod-collapse="${escapeHtml(item.id || '')}" title="${isCollapsed ? 'Descolapsar' : 'Colapsar'}" aria-label="${isCollapsed ? 'Descolapsar' : 'Colapsar'}"><i class="fa-solid ${isRegistroDetailLoading(item) ? 'fa-circle-notch fa-spin' : (isCollapsed ? 'fa-expand' : 'fa-compress')}"></i></sl-button>` : ''}<span class="is-code">${escapeHtml(item.id || '-')}</span></div></td><td>${renderProductionDateCell(item)}</td><td>${escapeHtml(capitalize(item.recipeTitle || '-'))}</td><td class="is-num">${Number(item.quantityKg || 0).toFixed(2)} kg</td><td><span class="produccion-responsable-wrap"><strong>${escapeHtml(manager.name)}</strong><small>${escapeHtml(manager.role)}</small></span></td><td class="produccion-vto-cell">${renderProductExpiryCell(item)}</td><td><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-recipe-prod-trace="${escapeHtml(item.id || '')}"><img slot="prefix" src="./IMG/family-tree-icon-no-bg.svg" alt="" style="width:14px;height:14px"><span>Trazabilidad</span></sl-button></td><td><div class="produccion-planilla-actions"><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-recipe-prod-planilla="${escapeHtml(item.id || '')}" ${planillaDisabled}><i slot="prefix" class="fa-regular fa-file-lines"></i><span>Planilla</span></sl-button><sl-button size="small" variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-recipe-prod-qr-print="${escapeHtml(item.id || '')}" title="Imprimir QR"><i class="fa-solid fa-qrcode"></i></sl-button></div></td><td>${renderTraceAttachmentsBtnHtml(item, traceRows, 'data-recipe-prod-trace-images')}</td><td><sl-button size="small" variant="default" type="button" class="lj-icon-btn is-danger inventario-threshold-btn" data-recipe-prod-delete="${escapeHtml(item.id || '')}" title="Eliminar" aria-label="Eliminar"><i class="fa-solid fa-trash"></i></sl-button></td></tr>${resolvedTraceHtml}`;
          }).join('')
          : '<tr><td colspan="10" class="text-center">Sin producciones.</td></tr>';
        const renderExpandedContent = (popup) => {
          const host = popup.querySelector('#produccionRecipeExpandedHistoryHost');
          if (!host) return;
          refreshExpandedRows();
          hydrateRegistroDetailsForRows(getPageRows(), () => renderExpandedContent(popup), EXPANDED_PAGE_SIZE);
          const traceableRows = rows.filter((item) => hasRegistroTracePreview(item));
          const canCollapseRows = traceableRows.some((item) => collapseMap[item.id] !== true);
          const canExpandRows = traceableRows.some((item) => collapseMap[item.id] === true);
          const pages = totalPages();
          host.innerHTML = `<div class="inventario-print-row mb-2 inventario-trace-toolbar toolbar-scroll-x"><sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionRecipeExpandedHistoryCollapseAllRowsBtn" ${canCollapseRows ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-compress"></i><span>Colapsar</span></sl-button><sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionRecipeExpandedHistoryExpandAllRowsBtn" ${canExpandRows ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-expand"></i><span>Descolapsar</span></sl-button></div><div class="table-responsive inventario-table-compact-wrap"><table class="table recipe-table inventario-table-compact mb-0"><thead><tr><th>Código</th><th>Fecha</th><th>Producto</th><th class="is-num">Kilos</th><th>Responsable</th><th>Vencimiento</th><th>Trazabilidad</th><th>Planilla</th><th>Adjuntos</th><th>Acciones</th></tr></thead><tbody>${renderRows()}</tbody></table></div><div class="inventario-pagination enhanced"><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-recipe-expanded-page="prev" ${expandedPage <= 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></sl-button><span>Página ${expandedPage} de ${pages}</span><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-recipe-expanded-page="next" ${expandedPage >= pages ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></sl-button></div>`;
          prepareThumbLoaders('.js-produccion-thumb');
        };
        await openIosSwal({
          ljModal: true,
          title: 'Historial de producción (ampliado)',
          html: '<div id="produccionRecipeExpandedHistoryHost" class="inventario-expand-wrap"></div>',
          width: '92vw',
          confirmButtonText: 'Cerrar',
          customClass: { confirmButton: 'secondary' },
          didOpen: (popup) => {
            renderExpandedContent(popup);
            popup.addEventListener('click', async (clickEvent) => {
              if (clickEvent.target.closest('#produccionRecipeExpandedHistoryCollapseAllRowsBtn')) {
                rows.forEach((item) => {
                  if (hasRegistroTracePreview(item)) collapseMap[item.id] = true;
                });
                renderExpandedContent(popup);
                return;
              }
              if (clickEvent.target.closest('#produccionRecipeExpandedHistoryExpandAllRowsBtn')) {
                rows.forEach((item) => {
                  if (hasRegistroTracePreview(item)) collapseMap[item.id] = false;
                });
                renderExpandedContent(popup);
                return;
              }
              const collapseBtn = clickEvent.target.closest('[data-recipe-prod-collapse]');
              if (collapseBtn) {
                const prodId = collapseBtn.dataset.recipeProdCollapse;
                collapseMap[prodId] = !collapseMap[prodId];
                renderExpandedContent(popup);
                return;
              }
              const pageBtn = clickEvent.target.closest('[data-recipe-expanded-page]');
              if (pageBtn) {
                expandedPage += pageBtn.dataset.recipeExpandedPage === 'next' ? 1 : -1;
                renderExpandedContent(popup);
                return;
              }
              const planillaBtn = clickEvent.target.closest('[data-recipe-prod-planilla]');
              if (planillaBtn) {
                const reg = await ensureRegistroDetail(planillaBtn.dataset.recipeProdPlanilla);
                if (reg) await window.laJamoneraPlanillaProduccion?.openByRegistro?.(reg, { companyLogoUrl: normalizeValue(state.config.companyLogoUrl), usersMap: safeObject(state.users), recetas: safeObject(state.recetas), allowInvoices: true });
                return;
              }
              const qrPrintBtn = clickEvent.target.closest('[data-recipe-prod-qr-print]');
              if (qrPrintBtn) {
                const reg = await ensureRegistroDetail(qrPrintBtn.dataset.recipeProdQrPrint);
                if (reg) await openProductionQrPrintConfigurator(reg);
                return;
              }
              const traceBtn = clickEvent.target.closest('[data-recipe-prod-trace]');
              if (traceBtn) {
                const reg = await ensureRegistroDetail(traceBtn.dataset.recipeProdTrace);
                if (reg) await openTraceability(reg);
                return;
              }
              const traceImageBtn = clickEvent.target.closest('[data-recipe-prod-trace-images]');
              if (traceImageBtn && typeof window.laJamoneraOpenImageViewer === 'function') {
                const urls = JSON.parse(decodeURIComponent(traceImageBtn.dataset.recipeProdTraceImages || '[]'));
                if (Array.isArray(urls) && urls.length) {
                  await window.laJamoneraOpenImageViewer([{ invoiceImageUrls: urls }], 0, 'Adjuntos de lote');
                }
                return;
              }
              const deleteBtn = clickEvent.target.closest('[data-recipe-prod-delete]');
              if (deleteBtn) {
                const reg = await ensureRegistroDetail(deleteBtn.dataset.recipeProdDelete);
                if (reg) {
                  const deleted = await cancelProduction(reg);
                  if (deleted) {
                    refreshExpandedRows();
                    renderExpandedContent(popup);
                    renderRecipeHistory();
                  }
                }
              }
            });
          }
        });
        return;
      }
      if (event.target.closest('#produccionRecipeHistoryExcelBtn')) {
        const rows = getRecipeHistoryRows();
        const payload = rows.flatMap((item) => {
          const manager = getManagerLabel(item);
          const main = {
            'ID producción': item.id || '-',
            'Fecha y hora': formatDateTime(item.createdAt),
            Producto: item.recipeTitle || '-',
            'Fabricado (KG.)': `${Number(item.quantityKg || 0).toFixed(2)} kg`,
            Responsable: manager.name,
            'VTO producto': formatProductExpiryLabel(item),
            Trazabilidad: '-',
            Acciones: '-'
          };
          const resolutions = (Array.isArray(item?.lots) ? item.lots : [])
            .flatMap((plan) => (Array.isArray(plan?.lots) ? plan.lots : [])
              .flatMap((lot) => (Array.isArray(lot?.expiryResolutions) ? lot.expiryResolutions : []).map((res) => ({
                'ID producción': '↳ RES',
                'Fecha y hora': formatDateTime(res.createdAt),
                Producto: item.recipeTitle || '-',
                'Fabricado (KG.)': `-${Number(res.qtyKg || 0).toFixed(2)} kg`,
                Responsable: res.type === 'decommissioned' ? 'Decomisado' : 'Vendido mostrador',
                'VTO producto': formatProductExpiryLabel(item),
                Trazabilidad: 'Resolución vencido',
                Acciones: '-',
                __tone: isHighlightedResolutionType(res.type) ? 'resolution_yellow' : 'normal'
              }))));
          const traces = getTraceRowsFromRegistro(item).map((trace) => ({
            'ID producción': `↳ ${trace.index}`,
            'Fecha y hora': formatDateTime(trace.createdAt),
            Producto: getTraceIngredientLabelText(trace),
            'Fabricado (KG.)': `-${trace.amount}`,
            Responsable: trace.lotNumber,
            'VTO producto': trace.expiryDate || '-',
            Trazabilidad: 'Adjunto',
            Acciones: '-',
            __tone: 'trace'
          }));
          return [main, ...resolutions, ...traces];
        });
        await exportStyledExcel({
          fileName: `produccion_receta_${normalizeLower(recipe.title || 'receta').replace(/\s+/g, '_')}_${Date.now()}.xlsx`,
          sheetName: 'Producción receta',
          headers: ['ID producción', 'Fecha y hora', 'Producto', 'Fabricado (KG.)', 'Responsable', 'VTO producto', 'Trazabilidad', 'Acciones'],
          rows: payload
        });
        return;
      }
      if (event.target.closest('#produccionRecipeHistoryPrintFilteredBtn')) {
        await printRecipeHistoryRows(getRecipeHistoryRows());
        return;
      }
      if (event.target.closest('#produccionRecipeHistoryPrintAllBtn')) {
        const allRows = getRegistrosList().filter((item) => normalizeValue(item.recipeId) === normalizeValue(recipe.id));
        await printRecipeHistoryRows(allRows);
        return;
      }
      const attachmentBtn = event.target.closest('[data-lot-images]');
      if (attachmentBtn) {
        const raw = decodeURIComponent(attachmentBtn.dataset.lotImages || '');
        let urls = [];
        try {
          urls = JSON.parse(raw);
        } catch (error) {
          urls = [];
        }
        if (typeof window.laJamoneraOpenImageViewer === 'function') {
          await window.laJamoneraOpenImageViewer([{ invoiceImageUrls: urls }], 0, 'Adjuntos de lote');
        } else {
          await openIosSwal({ title: 'Visor no disponible', html: '<p>No se pudo abrir el visor de imágenes.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
        }
      }
    }, { signal: editorAbort.signal });
    nodes.editor.addEventListener('input', (event) => {
      const searchNode = event.target.closest('#produccionRecipeHistorySearch');
      if (!searchNode) return;
      recipeHistoryState.search = normalizeValue(searchNode.value);
      recipeHistoryState.page = 1;
      clearTimeout(recipeHistoryState.timer);
      recipeHistoryState.timer = setTimeout(renderRecipeHistory, 180);
    }, { signal: editorAbort.signal });
    nodes.editor.addEventListener('click', (event) => {
      const pageBtn = event.target.closest('[data-recipe-history-page]');
      if (!pageBtn || pageBtn.disabled) return;
      recipeHistoryState.page += pageBtn.dataset.recipeHistoryPage === 'next' ? 1 : -1;
      renderRecipeHistory();
      nodes.editor.querySelector('#produccionRecipeHistory')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, { signal: editorAbort.signal });
    if (window.flatpickr) {
      const locale = window.flatpickr.l10ns?.es || undefined;
      const datePicker = window.flatpickr(dateInput, {
        locale,
        dateFormat: 'Y-m-d',
        altInput: true,
        altFormat: 'd/m/Y',
        defaultDate: initialDate,
        // Lote antiguo: sólo fechas pasadas (tope = ayer).
        maxDate: state.loteAntiguo ? addDaysToIso(toIsoDate(), -1) : undefined,
        allowInput: true,
        onChange: async () => {
          await updateEditorPlan();
        }
      });
      editorAbort.signal.addEventListener('abort', () => datePicker?.destroy?.());
    } else {
      // Sin flatpickr el input queda como texto plano: recalculamos igual.
      dateInput.addEventListener('change', async () => { await updateEditorPlan(); });
    }
    // Lo que el usuario tipea manda: pasa a ser la cantidad deseada de referencia.
    const rememberDesiredQty = () => { state.editorDesiredQty = parsePositive(qtyInput.value, 0.1); };
    if (nodes.editor.__batchClick) nodes.editor.removeEventListener('click', nodes.editor.__batchClick);
    nodes.editor.__batchClick = async (event) => {
      const btn = event.target.closest('[data-produccion-batch]');
      if (!btn || !window.laJamoneraBatchAdobo) return;
      event.preventDefault();
      const adoboId = btn.dataset.produccionBatch;
      const kgFalta = Number(btn.dataset.kg) || 0;
      const fecha = normalizeValue(dateInput.value) || toIsoDate();
      const hecho = await window.laJamoneraBatchAdobo.abrirPreparar(adoboId, { kgSugerido: kgFalta, fecha, motivo: `Para esta producción faltan ${kgFalta.toFixed(2)} kg de adobo.`, nombre: state.ingredientes?.[adoboId]?.name || '' });
      if (!hecho) return;
      const cfg = await window.laJamoneraBatchAdobo.adobos();
      const ids = [adoboId, ...((cfg[adoboId]?.componentes || []).map((c) => c.ingredientId))];
      await ensureInventoryDetailsForIds(ids, { force: true });
      await updateEditorPlan(true);
    };
    nodes.editor.addEventListener('click', nodes.editor.__batchClick);
    // Mientras se tipea se recalcula con una pausa corta (antes, un recálculo completo por tecla).
    let qtyInputTimer = null;
    qtyInput.addEventListener('input', () => {
      rememberDesiredQty();
      clearTimeout(qtyInputTimer);
      qtyInputTimer = setTimeout(() => { updateEditorPlan(); }, 250);
    });
    qtyInput.addEventListener('change', async () => { clearTimeout(qtyInputTimer); rememberDesiredQty(); await updateEditorPlan(); });
    qtyInput.addEventListener('blur', async () => { clearTimeout(qtyInputTimer); rememberDesiredQty(); await updateEditorPlan(); });
    nodes.editor.querySelector('#produccionQtyMaxBtn').addEventListener('click', async () => {
      const productionDate = normalizeValue(dateInput.value) || toIsoDate();
      analysis = analyzeRecipe(recipe, productionDate);
      qtyInput.value = Math.max(Number(analysis.maxKg || 0), Number(analysis.maxKgIncludingExpired || 0)).toFixed(2);
      rememberDesiredQty();
      await updateEditorPlan();
    });
    nodes.editor.querySelector('#produccionSaveManagersPrefBtn')?.addEventListener('click', async () => {
      const selected = [...nodes.editor.querySelectorAll('sl-checkbox[data-manager-check]')].filter((node) => node.checked).map((node) => node.value).filter(Boolean);
      state.config.preferredManagers = selected;
      state.config.preferredManagersByRecipe = {
        ...safeObject(state.config.preferredManagersByRecipe),
        [recipe.id]: selected
      };
      await persistConfig();
      await openIosSwal({ title: 'Preferencia guardada', html: '<p>Este/estos encargados se preseleccionarán en próximas producciones.</p>', icon: 'success', confirmButtonText: 'Entendido' });
    });
    nodes.editor.querySelector('#produccionSaveDraftBtn')?.addEventListener('click', async () => {
      await saveEditorDraft();
    });
    prepareThumbLoaders('.js-produccion-head-photo, .js-produccion-user-photo');
    const confirmProduction = async (opts = {}) => {
      try {
        await ensureInventoryDetailsForRecipe(recipe, { force: true, strict: true });
      } catch (error) {
        await openIosSwal({ title: 'No se pudo confirmar', html: `<p>${escapeHtml(error?.message || 'No se pudo leer el inventario actualizado.')}</p>`, icon: 'error', confirmButtonText: 'Entendido' });
        return;
      }
      const qty = parsePositive(qtyInput.value, 0.1);
      const date = normalizeValue(dateInput.value) || toIsoDate();
      const revalidated = buildPlanForRecipe(recipe, qty, date, { sinTrazabilidad: state.sinTrazabilidad, skipTraceIngredients: state.skipTraceIngredients, loteAntiguo: state.loteAntiguo });

      // Prompt si hay ingredientes con SOLO lotes bloqueados (future/expired)
      // y el usuario no resolvió (cambiar fecha o sin trazabilidad).
      // Detectamos ingredientes con missingQty > 0 que tienen lotes future
      // o expired disponibles pero ningún lote ok.
      // Lote antiguo: avisa pero permite, no mostramos este prompt bloqueante.
      if (!state.sinTrazabilidad && !state.loteAntiguo) {
        const blockedIngredients = revalidated.ingredientPlans
          .filter((row) => {
            if (row.infiniteStock || row.noTraceability) return false;
            if (row.isSubstitute) return false;
            const hasOkLot = (row.lots || []).some((lot) => lot.status === 'ok' || lot.status === 'soon');
            const hasFutureLot = (row.lots || []).some((lot) => lot.status === 'future' && Number(lot.availableQty || 0) > 0.0001);
            const hasExpiredStock = (row.lots || []).some((lot) => lot.status === 'expired' && Number(lot.availableQty || 0) > 0.0001);
            const substituteCovered = revalidated.ingredientPlans
              .filter((item) => item.isSubstitute && normalizeValue(item.sourceIngredientId) === normalizeValue(row.ingredientId))
              .reduce((sum, item) => sum + Number(item.neededQty || 0), 0);
            const rawMissing = Number(row.neededQty || row.requiredQty || 0) - (row.lots || []).reduce((acc, lot) => acc + Number(lot.takeQty || 0), 0);
            const missing = Math.max(0, rawMissing - substituteCovered);
            return missing > 0.0001 && !hasOkLot && (hasFutureLot || hasExpiredStock);
          })
          .map((row) => ({
            id: row.ingredientId,
            name: row.ingredientName,
            futureLot: (row.lots || []).find((lot) => lot.status === 'future' && Number(lot.availableQty || 0) > 0.0001),
            expiredLot: (row.lots || []).find((lot) => lot.status === 'expired' && Number(lot.availableQty || 0) > 0.0001)
          }));
        if (blockedIngredients.length) {
          const listHtml = blockedIngredients.map((b) => {
            const sugDate = b.futureLot?.entryDate || '';
            return `<li><strong>${escapeHtml(capitalize(b.name))}</strong>${sugDate ? ` — lote disponible desde ${escapeHtml(formatIsoEs(sugDate))}` : (b.expiredLot ? ' — sólo lotes vencidos' : '')}</li>`;
          }).join('');
          // Si hay varios ingredientes bloqueados con distintas fechas futuras,
          // sugerimos la MÁS TARDÍA (la que garantiza que todos tengan stock).
          const futureDates = blockedIngredients.map((b) => b.futureLot?.entryDate).filter(Boolean).sort();
          const suggestedDate = futureDates.length ? futureDates[futureDates.length - 1] : '';
          const action = await openIosSwal({
            title: 'Hay ingredientes bloqueados',
            html: `<p>Estos ingredientes no tienen lotes aptos para <strong>${escapeHtml(formatIsoEs(date))}</strong>:</p><ul style="text-align:left;margin:8px 0;">${listHtml}</ul><p>¿Cómo continuamos?</p>`,
            icon: 'warning',
            showCancelButton: true,
            showDenyButton: Boolean(suggestedDate),
            confirmButtonText: 'Sin trazabilidad',
            denyButtonText: suggestedDate ? `Usar ${formatIsoEs(suggestedDate)}` : 'Cambiar fecha',
            cancelButtonText: 'Cancelar',
            width: 600,
            customClass: {
              popup: 'produccion-blocked-alert',
              confirmButton: 'warning',
              denyButton: 'secondary',
              cancelButton: 'secondary'
            }
          });
          if (action.isDismissed) return; // Cancelar — no produce.
          if (action.isDenied && suggestedDate) {
            // Cambiar a fecha sugerida y revalidar. Limpiamos cualquier marca
            // previa de "sin trazabilidad" — la nueva fecha resuelve el bloqueo.
            state.sinTrazabilidad = false;
            if (state.skipTraceIngredients instanceof Set) state.skipTraceIngredients.clear();
            if (dateInput) {
              dateInput.value = suggestedDate;
              if (dateInput._flatpickr) dateInput._flatpickr.setDate(suggestedDate, false);
            }
            await updateEditorPlan();
            return;
          }
          if (action.isConfirmed) {
            // Sin trazabilidad SÓLO para los ingredientes bloqueados — no global.
            if (!(state.skipTraceIngredients instanceof Set)) state.skipTraceIngredients = new Set();
            blockedIngredients.forEach((b) => state.skipTraceIngredients.add(normalizeValue(b.id)));
            await updateEditorPlan();
            return confirmProduction({ showConfirmModal: true });
          }
        }
      }

      const revalidatedExpiredLots = revalidated.ingredientPlans.reduce((acc, row) => acc + row.lots.filter((lot) => lot.status === 'expired' && Number(lot.takeQty || 0) > 0.0001).length, 0);
      if (revalidatedExpiredLots > 0) {
        await openIosSwal({
          title: 'Hay carne vencida pendiente',
          icon: 'warning',
          confirmButtonText: 'Entendido'
        });
        state.editorPlan = revalidated;
        lotsWrap.innerHTML = buildLotsBreakdownHtml(state.editorPlan);
        renderRecipeHistory();
        return;
      }
      if (!revalidated.isValid && !state.sinTrazabilidad && !state.loteAntiguo) {
        await openIosSwal({
          title: 'Stock cambió durante la edición',
          html: `<p>Recalculamos y encontramos conflictos:</p><ul>${revalidated.conflicts.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`,
          icon: 'warning',
          confirmButtonText: 'Revisar'
        });
        state.editorPlan = revalidated;
        lotsWrap.innerHTML = buildLotsBreakdownHtml(state.editorPlan);
        renderRecipeHistory();
        return;
      }
      const managers = [...nodes.editor.querySelectorAll('sl-checkbox[data-manager-check]')].filter((node) => node.checked).map((node) => node.value).filter(Boolean);
      if (!managers.length) {
        await openIosSwal({
          title: 'Encargado requerido',
          html: '<p>Debés seleccionar al menos un encargado para continuar.</p>',
          icon: 'warning',
          confirmButtonText: 'Entendido'
        });
        const managersSection = nodes.editor.querySelector('[data-manager-check]')?.closest('.recipe-step-card');
        if (managersSection) {
          managersSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
          const firstManager = managersSection.querySelector('[data-manager-check]');
          firstManager?.focus({ preventScroll: true });
        }
        return;
      }
      // El vencimiento corre desde el ENVASADO (producción + estacionado), no
      // desde la fecha de producción. envasado = getRecipePackagingMeta().packagingDate
      // (= producción + agingDays, ajustado para no caer domingo). Si no hay
      // estacionado, packagingDate queda vacío y se usa la fecha de producción.
      const productExpiry = addDaysToIso(normalizeValue(getRecipePackagingMeta(recipe, date).packagingDate) || date, Number(recipe.shelfLifeDays || 0));
      const qtyGrams = qty * 1000;
      // Modal "Confirmar producción final" se muestra SIEMPRE.
      const hasSkipTrace = state.skipTraceIngredients instanceof Set && state.skipTraceIngredients.size > 0;
      const usersMap = safeObject(state.users);
      const managersHtml = managers.map((mid) => {
        const u = Object.values(usersMap).find((x) => normalizeValue(x.id) === mid || normalizeValue(x.email) === mid) || {};
        const fullName = normalizeValue(u.fullName || u.name || u.email || mid);
        return `<span class="pc-confirm-manager-chip"><sl-icon name="person"></sl-icon> ${escapeHtml(fullName)}</span>`;
      }).join('');
      // Confiamos en el flag del plan (`noTraceability`/`sinTrazabilidad`)
      // que setea buildPlanForRecipe — refleja correctamente per-ingrediente.
      // Agrupamos: ingrediente original como parent, sustitutos anidados debajo
      // con etiqueta "Sustituye a X" para que el resumen quede legible.
      const renderRowBadge = (row) => {
        const isInfinite = Boolean(row.infiniteStock);
        const sinTraz = !isInfinite && Boolean(row.noTraceability || row.sinTrazabilidad);
        const lotsCount = (row.lots || []).filter((lot) => Number(lot.takeQty || 0) > 0.0001).length;
        if (isInfinite) return '<span class="pc-confirm-infinite-badge"><sl-icon name="infinity"></sl-icon> Stock infinito</span>';
        if (sinTraz) return '<span class="pc-confirm-sin-traz-badge">Sin trazabilidad</span>';
        if (lotsCount) return `<small class="pc-confirm-lots-count">${lotsCount} lote${lotsCount === 1 ? '' : 's'}</small>`;
        return '';
      };
      const planGroupsOrder = [];
      const planGroupsMap = new Map();
      (revalidated.ingredientPlans || []).forEach((row) => {
        const key = normalizeValue(row.sourceIngredientId || row.ingredientId);
        if (!planGroupsMap.has(key)) {
          planGroupsMap.set(key, { parent: null, subs: [] });
          planGroupsOrder.push(key);
        }
        const entry = planGroupsMap.get(key);
        if (row.isSubstitute) entry.subs.push(row);
        else entry.parent = row;
      });
      const summaryRows = planGroupsOrder.map((key) => {
        const { parent, subs } = planGroupsMap.get(key);
        const parentTakeKg = parent ? (parent.lots || []).reduce((sum, lot) => sum + Number(lot.takeQty || 0), 0) : 0;
        const subsTotal = subs.reduce((sum, sub) => sum + Number(sub.neededQty || 0), 0);
        const parentNeed = parent ? Number(parent.requiredQty || parent.neededQty || 0) : subsTotal;
        const parentName = parent ? parent.ingredientName : (subs[0]?.sourceIngredientName || '');
        const parentInfinite = Boolean(parent?.infiniteStock);
        const parentSinTraz = !parentInfinite && Boolean(parent?.noTraceability || parent?.sinTrazabilidad);
        const fullyBySubstitute = !parentInfinite && parentTakeKg <= 0.0001 && subsTotal > 0.0001;
        let parentBadge;
        if (fullyBySubstitute) {
          parentBadge = '<span class="pc-confirm-substituted-badge"><i class="fa-solid fa-link"></i> Cubierto por sustituto</span>';
        } else {
          parentBadge = parent ? renderRowBadge(parent) : '';
        }
        const parentClass = parentInfinite ? 'is-infinite' : (parentSinTraz ? 'is-sin-traz' : (fullyBySubstitute ? 'is-substituted' : ''));
        const subsHtml = subs.map((sub) => {
          const subNeed = Number(sub.requiredQty || sub.neededQty || 0);
          const subBadge = renderRowBadge(sub);
          const subClass = Boolean(sub.infiniteStock) ? 'is-infinite' : (Boolean(sub.noTraceability || sub.sinTrazabilidad) ? 'is-sin-traz' : '');
          return `<li class="pc-confirm-substitute-row ${subClass}">
            <span class="pc-confirm-substitute-prefix"><i class="fa-solid fa-link"></i> Sustituye a <strong>${escapeHtml(capitalize(parentName))}</strong> con</span>
            <strong>${escapeHtml(capitalize(sub.ingredientName || ''))}</strong>
            <span class="pc-confirm-qty">${subNeed.toFixed(3)} kg</span>
            ${subBadge}
          </li>`;
        }).join('');
        return `<li class="pc-confirm-parent-row ${parentClass}">
          <div class="pc-confirm-parent-line">
            <strong>${escapeHtml(capitalize(parentName))}</strong>
            <span class="pc-confirm-qty">${parentNeed.toFixed(3)} kg</span>
            ${parentBadge}
          </div>
          ${subsHtml ? `<ul class="pc-confirm-substitute-list">${subsHtml}</ul>` : ''}
        </li>`;
      }).join('');
      const skipCount = (revalidated.ingredientPlans || []).filter((row) => !row.infiniteStock && Boolean(row.noTraceability || row.sinTrazabilidad)).length;
      const sinTrazBanner = state.loteAntiguo
        ? `<div class="pc-confirm-warning"><sl-icon name="calendar-minus"></sl-icon><span>Producción <strong>retroactiva (lote antiguo)</strong> para ${escapeHtml(formatIsoEs(date))}. <strong>No</strong> se descuenta stock ni se registra en producto/ingredientes. Sólo planilla + trazabilidad.</span></div>`
        : (skipCount > 0
          ? `<div class="pc-confirm-warning"><sl-icon name="exclamation-triangle-fill"></sl-icon><span>Se guardará <strong>sin trazabilidad</strong> ${skipCount} ingrediente${skipCount === 1 ? '' : 's'}. Revisá el listado antes de confirmar.</span></div>`
          : '');
      const confirm = await openIosSwal({
        title: 'Confirmar producción final',
        html: `<div class="text-start produccion-confirm-summary produccion-confirm-card">
          <div class="produccion-confirm-head">
            <span class="produccion-confirm-icon"><sl-icon name="check2-circle"></sl-icon></span>
            <div>
              <p class="produccion-confirm-kicker">Validación final</p>
              <p class="produccion-confirm-note">Revisá los datos antes de confirmar la producción.</p>
            </div>
          </div>
          ${sinTrazBanner}
          <div class="pc-confirm-product">
            <p class="pc-confirm-product-name">${escapeHtml(capitalize(recipe.title || '-'))}</p>
            ${recipe.nombreComercial ? `<p class="pc-confirm-product-comercial"><sl-icon name="tag" style="margin-right:4px"></sl-icon>${escapeHtml(capitalize(recipe.nombreComercial))}</p>` : ''}
          </div>
          <div class="pc-confirm-meta-grid">
            <div class="pc-confirm-meta-item">
              <sl-icon name="calendar-event" class="pc-confirm-meta-icon"></sl-icon>
              <div><small>Producción</small><strong>${escapeHtml(formatIsoEs(date))}</strong></div>
            </div>
            <div class="pc-confirm-meta-item is-vto">
              <sl-icon name="hourglass-split" class="pc-confirm-meta-icon"></sl-icon>
              <div><small>Vencimiento</small><strong>${escapeHtml(formatIsoEs(productExpiry || ''))}</strong></div>
            </div>
            <div class="pc-confirm-meta-item is-qty">
              <sl-icon name="speedometer2" class="pc-confirm-meta-icon"></sl-icon>
              <div><small>Total</small><strong>${qty.toFixed(3)} kg</strong><span>${qtyGrams.toFixed(0)} g</span></div>
            </div>
          </div>
          <div class="pc-confirm-section">
            <p class="pc-confirm-section-label"><sl-icon name="people"></sl-icon> Encargado/s</p>
            <div class="pc-confirm-managers">${managersHtml}</div>
          </div>
          <div class="pc-confirm-section">
            <p class="pc-confirm-section-label"><sl-icon name="list-check"></sl-icon> Insumos</p>
            <ul class="produccion-confirm-ingredients">${summaryRows}</ul>
          </div>
        </div>`,
        showCancelButton: true,
        confirmButtonText: 'Confirmar',
        cancelButtonText: 'Cancelar',
        customClass: { popup: 'produccion-confirm-alert', confirmButton: 'success', cancelButton: 'secondary' }
      });
      if (!confirm.isConfirmed) return;
      Swal.fire({
        title: 'Cargando producción...',
        html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Cargando producción"></sl-spinner></div>',
        allowOutsideClick: false,
        showConfirmButton: false,
        customClass: {
          popup: 'ios-alert produccion-loading-alert',
          title: 'ios-alert-title',
          htmlContainer: 'ios-alert-text'
        }
      });
      // Hasta guardar el registro de la producción, un error deja todo como estaba (se devuelve el stock si ya se
      // había descontado). Después de guardarlo la producción YA existe: un error en los pasos siguientes se avisa
      // como advertencia; antes se mostraba «No se pudo confirmar» y al reintentar se duplicaba la producción y el
      // descuento de stock.
      await flushReservationSync();
      let productionId = '';
      let inventoryTouched = false;
      let registroSaved = false;
      let inventarioNext = null;
      try {
        // La secuencia se lee del servidor (no de la caché de 45 s) y se saltea cualquier ID que ya exista: dos
        // usuarios confirmando a la vez obtenían el mismo ID y la segunda producción pisaba a la primera.
        window.dbLaJamoneraRest.clearCache?.(SEQUENCE_PATH);
        const sequence = Number(await window.dbLaJamoneraRest.read(SEQUENCE_PATH)) || 0;
        let nextSequence = sequence + 1;
        const dateToken = formatIsoToDmyCompact(date);
        const prefix = normalizeValue(state.config.idConfig?.prefix) || 'PROD-LJ';
        const buildProductionId = (seq) => `${prefix}-${dateToken}-${String(seq).padStart(4, '0')}`;
        for (let attempt = 0; attempt < 25; attempt += 1) {
          const candidate = buildProductionId(nextSequence);
          let taken = Boolean(state.registros?.[candidate]);
          if (!taken) {
            window.dbLaJamoneraRest.clearCache?.(`${REGISTROS_PATH}/${candidate}`);
            const existing = await window.dbLaJamoneraRest.read(`${REGISTROS_PATH}/${candidate}`);
            taken = Boolean(existing && typeof existing === 'object' && Object.keys(existing).length);
          }
          if (!taken) break;
          nextSequence += 1;
        }
        productionId = buildProductionId(nextSequence);
        const observations = normalizeValue(nodes.editor.querySelector('#produccionObsInput')?.value);
        // Lote antiguo (retroactivo): NO toca inventario. No descuenta stock ni
        // aplica resoluciones de vencidos. inventarioNext queda sin cambios.
        // El modal de confirmación pudo quedar abierto un rato: se relee el inventario del servidor justo antes de
        // descontar y se recalcula el plan. Si los lotes o cantidades cambiaron, no se guarda y se pide revisar.
        let inventoryBaseline = null;
        if (!state.loteAntiguo) {
          await ensureInventoryDetailsForRecipe(recipe, { force: true, strict: true });
          const freshPlan = buildPlanForRecipe(recipe, qty, date, { sinTrazabilidad: state.sinTrazabilidad, skipTraceIngredients: state.skipTraceIngredients, loteAntiguo: false });
          if (JSON.stringify(freshPlan.locks) !== JSON.stringify(revalidated.locks) || freshPlan.isValid !== revalidated.isValid) {
            const error = new Error('El stock de los insumos cambió mientras confirmabas (venta del local, egreso automático u otro usuario). No se guardó nada: revisá el desglose y volvé a confirmar.');
            error.code = 'inventory_changed';
            throw error;
          }
          inventoryBaseline = captureInventoryBaseline(getInventoryIdsFromPlans(revalidated));
        }
        const inventoryWithResolutions = state.loteAntiguo ? state.inventario : applyPendingExpiryActionsOnInventory(state.inventario);
        inventarioNext = state.loteAntiguo ? state.inventario : applyPlanOnInventory(inventoryWithResolutions, revalidated, productionId, date, 'consume');
        const packagingMeta = getRecipePackagingMeta(recipe, date);
        const agingDaysAtProduction = Number(packagingMeta.agingDays || 0);
        const recipeRnpa = safeObject(recipe.rnpa);
        const recipeRnpaExempt = Boolean(recipe.rnpaNotRequired || recipe.rnpaExempt || recipe.subproductNoRnpa);
        const companyRne = safeObject(state.config.rne);
        const packagingDate = packagingMeta.packagingDate;
        const snapshotIngredientPlans = enrichIngredientPlansWithSnapshots(revalidated.ingredientPlans);
        const registro = {
        id: productionId,
        recipeId: recipe.id,
        recipeTitle: recipe.title,
        recipeNombreComercial: normalizeValue(recipe.nombreComercial),
        productionDate: date,
        productExpiryDate: productExpiry,
        shelfLifeDaysAtProduction: Number(recipe.shelfLifeDays || 0),
        frozenShelfLifeExtensionAtProduction: Boolean(recipe.frozenShelfLifeExtension || recipe.freezingShelfLifeExtension || recipe.extendedByFreezing),
        agingDaysAtProduction,
        packagingDate,
        packagingDelayTypeAtProduction: packagingMeta.type,
        packagingDelayLabelAtProduction: packagingMeta.label,
        quantityKg: qty,
        managers,
        observations,
        lots: snapshotIngredientPlans,
        traceability: {
          generatedAt: nowTs(),
          company: {
            legalName: COMPANY_LEGAL_NAME,
            rne: normalizeRneRecord(companyRne)
          },
          product: {
            id: recipe.id,
            title: recipe.title,
            nombreComercial: normalizeValue(recipe.nombreComercial),
            packagingDelayType: packagingMeta.type,
            packagingDelayLabel: packagingMeta.label,
            frozenShelfLifeExtension: Boolean(recipe.frozenShelfLifeExtension || recipe.freezingShelfLifeExtension || recipe.extendedByFreezing),
            imageUrl: normalizeValue(recipe.imageUrl),
            rnpa: {
              number: normalizeValue(recipeRnpa.number),
              denomination: normalizeValue(recipeRnpa.denomination),
              brand: normalizeValue(recipeRnpa.brand),
              businessName: normalizeValue(recipeRnpa.businessName),
              exempt: recipeRnpaExempt,
              exemptReason: recipeRnpaExempt ? normalizeValue(recipe.rnpaExemptReason) || 'Venta mostrador' : '',
              expiryDate: normalizeValue(recipeRnpa.expiryDate),
              attachmentUrl: normalizeValue(recipeRnpa.attachmentUrl),
              attachmentType: normalizeValue(recipeRnpa.attachmentType),
              attachmentName: normalizeValue(recipeRnpa.attachmentName)
            }
          },
          ingredients: snapshotIngredientPlans.map((ingredientPlan) => {
            const hasSiblingSubstitute = hasSubstituteSibling(snapshotIngredientPlans, ingredientPlan);
            return {
            ingredientId: ingredientPlan.ingredientId,
            ingredientName: ingredientPlan.ingredientName,
            ingredientImageUrl: normalizeValue(state.ingredientes[ingredientPlan.ingredientId]?.imageUrl),
            requiredQty: getIngredientPlanUsedQty(ingredientPlan, { hasSiblingSubstitute }),
            unit: ingredientPlan.ingredientUnit,
            infiniteStock: Boolean(ingredientPlan.infiniteStock),
            noTraceability: Boolean(ingredientPlan.noTraceability),
            lots: (ingredientPlan.lots || []).map((lot) => ({
              entryId: lot.entryId,
              lotNumber: lot.lotNumber,
              takeQty: lot.takeQty,
              unit: lot.unit,
              expiryDate: lot.expiryDate,
              provider: lot.provider,
              providerRne: normalizeRneRecord(safeObject(lot.providerRne)),
              invoiceNumber: lot.invoiceNumber,
              invoiceImageUrls: Array.isArray(lot.invoiceImageUrls) ? lot.invoiceImageUrls : [],
              ptNumero: lot.ptNumero || '', ptFila: lot.ptFila || null,
              ptFileUrls: Array.isArray(lot.ptFileUrls) ? lot.ptFileUrls : [], loteDetalle: lot.loteDetalle || null
            }))
          };
          })
        },
        createdBy: getCurrentUserLabel(),
        createdAt: nowTs(),
        status: 'confirmada',
        sinTrazabilidad: Boolean(state.sinTrazabilidad),
        loteAntiguo: Boolean(state.loteAntiguo),
        reservationId: state.loteAntiguo ? '' : state.activeReservationId,
        planillaVersion: 1,
        publicTraceUrl: getPublicTraceUrlForProduction(productionId),
        exports: {},
        auditTrail: [{ action: 'creada', at: nowTs(), user: getCurrentUserLabel() }]
        };
        // `revalidated` es el plan validado que se acaba de aplicar sobre
        // inventarioNext (líneas arriba). Antes se referenciaba `plan` que no
        // existía en este scope y causaba ReferenceError al confirmar.
        const wasLoteAntiguo = Boolean(state.loteAntiguo);
        if (!wasLoteAntiguo) {
          // Sólo producción normal escribe inventario (descuento de ingredientes).
          inventoryTouched = true;
          await writeInventoryRecordsForPlans(inventarioNext, revalidated, { baseline: inventoryBaseline });
        }
        await window.dbLaJamoneraRest.write(SEQUENCE_PATH, nextSequence);
        await window.dbLaJamoneraRest.write(`${REGISTROS_PATH}/${productionId}`, registro);
        registroSaved = true;
        state.registros = { ...safeObject(state.registros), [productionId]: { ...registro, __detailLoaded: true } };
        state.pendingExpiryActions = {};
        // Desde acá la producción ya está guardada: cada paso que falle se junta y se avisa, sin cortar el resto.
        const followUpErrors = [];
        const followUp = async (label, task) => {
          try {
            await task();
          } catch (stepError) {
            console.error(`[Producción] ${label}:`, stepError);
            followUpErrors.push(label);
          }
        };
        await followUp('trazabilidad pública (QR)', () => publishPublicTrace(registro));
        if (!wasLoteAntiguo) {
          // Sólo producción normal registra el ingreso en el stock del producto.
          appendRecipeMovement(recipe.id, {
            id: `ing_${productionId}`,
            type: 'ingreso',
            qtyKg: qty,
            at: nowTs(),
            sourceId: productionId,
            sourceCode: productionId,
            label: 'Producción confirmada',
            date
          });
          await followUp('stock del producto elaborado', () => window.dbLaJamoneraRest.write(`${REPARTO_PATH}/productIndex/${recipe.id}`, stripUndefinedDeep(safeObject(state.reparto?.productIndex?.[recipe.id]))));
        }
        await followUp('auditoría', () => appendAudit({ action: wasLoteAntiguo ? 'produccion_lote_antiguo' : 'produccion_confirmada', productionId, before: null, after: registro, reason: wasLoteAntiguo ? 'produccion retroactiva (lote antiguo)' : 'confirmacion final' }));
        if (!wasLoteAntiguo) {
          state.config.lastProductionByRecipe[recipe.id] = nowTs();
          // Sólo esta clave: guardar toda la configuración con la copia local pisaba cambios que otro usuario
          // hubiera hecho mientras tanto (RNE, logo, umbrales).
          await followUp('configuración', () => window.dbLaJamoneraRest.write(`${CONFIG_PATH}/lastProductionByRecipe/${recipe.id}`, state.config.lastProductionByRecipe[recipe.id]));
          await followUp('liberar la reserva de stock', () => releaseReservation('confirmed'));
          await followUp('borrar el borrador', () => discardDraft());
        }
        state.loteAntiguo = false;
        // Producción terminada: el editor deja de estar activo (si no, al cerrar el modal se guardaba un borrador
        // «fantasma» de la producción ya confirmada).
        state.activeRecipeId = '';
        state.editorMode = 'produce';
        state.activeDraftId = '';
        await followUp('actualizar la pantalla', () => refreshData());
        renderList();
        Swal.close();
        const warningHtml = followUpErrors.length
          ? `<p class="text-muted" style="font-size:.85rem">La producción quedó guardada, pero no se pudo completar: ${escapeHtml(followUpErrors.join(', '))}. No la cargues de nuevo; recargá la página para ver los datos al día.</p>`
          : '';
        await openIosSwal({ title: 'Producción guardada', html: `<p>ID generado: <strong>${escapeHtml(productionId)}</strong></p>${warningHtml}`, icon: followUpErrors.length ? 'warning' : 'success', confirmButtonText: followUpErrors.length ? 'Entendido' : 'Genial' });
      } catch (error) {
        // Logueamos el error real para poder diagnosticar (antes el catch era
        // silencioso y no aparecía nada en consola).
        console.error('[Producción] Falló al confirmar producción:', error);
        let rollbackFailed = false;
        if (inventoryTouched && !registroSaved && productionId && error?.code !== 'inventory_changed') {
          // Se había empezado a descontar stock pero la producción no llegó a guardarse: se devuelve lo descontado
          // (sólo los consumos con este ID, así que vale también si el guardado se cortó a mitad).
          try {
            const ids = getInventoryIdsFromPlans(revalidated);
            await ensureInventoryDetailsForIds(ids, { force: true, strict: true });
            const restored = applyPlanOnInventory(state.inventario, revalidated, productionId, date, 'restore');
            await writeInventoryRecords(restored, ids);
            state.inventario = restored;
          } catch (rollbackError) {
            rollbackFailed = true;
            console.error('[Producción] No se pudo devolver el stock descontado:', rollbackError);
          }
        }
        Swal.close();
        const detail = error && (error.message || error.code) ? String(error.message || error.code) : 'Error desconocido';
        const rollbackHtml = rollbackFailed
          ? `<p><strong>Atención:</strong> parte del stock pudo haberse descontado sin que la producción se guardara (consumo ${escapeHtml(productionId)}). Revisá el inventario de los insumos antes de reintentar.</p>`
          : '';
        await openIosSwal({
          title: 'No se pudo confirmar',
          html: `<p>Ocurrió un error y la producción no quedó registrada.</p>${rollbackHtml}<p class="text-muted" style="font-size:.85rem"><strong>Detalle:</strong> ${escapeHtml(detail)}</p>`,
          icon: 'error',
          confirmButtonText: 'Entendido'
        });
        // Si el stock cambió, el desglose en pantalla queda recalculado con lo recién leído.
        if (error?.code === 'inventory_changed' && state.editorRenderSeq === editorRenderSeq) await updateEditorPlan();
      }
    };
    let isConfirmingProduction = false;
    nodes.editor.querySelector('#produccionConfirmBtn')?.addEventListener('click', async () => {
      if (isConfirmingProduction) return;
      isConfirmingProduction = true;
      confirmBtn.setAttribute('disabled', 'disabled');
      try {
        await confirmProduction();
      } finally {
        confirmBtn.removeAttribute('disabled');
        isConfirmingProduction = false;
      }
    });
    nodes.editor.querySelector('#produccionBackBtn').addEventListener('click', async () => {
      if (state.loteAntiguo) {
        const result = await openIosSwal({
          title: '¿Deseás salir?',
          html: '<p>Se cerrará la producción de lote antiguo. No se guarda borrador.</p>',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonText: 'Salir',
          cancelButtonText: 'Seguir'
        });
        if (!result.isConfirmed) return;
      } else if (!isViewOnly) {
        const result = await openIosSwal({
          title: '¿Deseás salir de esta producción?',
          html: '<p>Podés guardar el borrador para retomarlo más tarde o descartarlo.</p>',
          icon: 'warning',
          showCancelButton: true,
          showDenyButton: true,
          confirmButtonText: 'Guardar',
          denyButtonText: 'No guardar',
          cancelButtonText: 'Seguir'
        });
        if (result.isDismissed) return;
        if (result.isConfirmed) await saveEditorDraft();
        if (!result.isConfirmed && !result.isDenied) return;
        if (result.isDenied) {
          // «No guardar»: se suelta el stock reservado (antes quedaba bloqueado 10 minutos para los demás).
          cancelReservationSync();
          await flushReservationSync();
          await releaseReservation('discarded').catch((error) => console.warn('[Producción] No se pudo liberar la reserva.', error));
        }
      } else {
        const result = await openIosSwal({
          title: '¿Deseás salir de esta visualización?',
          html: '<p>Se cerrará la visualización.</p>',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonText: 'Salir',
          cancelButtonText: 'Seguir'
        });
        if (!result.isConfirmed) return;
      }
      cancelReservationSync();
      state.activeRecipeId = '';
      state.editorMode = 'produce';
      state.sinTrazabilidad = false;
      state.loteAntiguo = false;
      state.activeReservationId = '';
      if (state.reservationTick) {
        clearInterval(state.reservationTick);
        state.reservationTick = null;
      }
      renderList();
    });
    await updateEditorPlan();
    renderRecipeHistory();
    setStateView('editor');
  };
  const recomputeAnalysis = () => {
    state.analysis = Object.values(state.recetas).reduce((acc, recipe) => {
      acc[recipe.id] = analyzeRecipe(recipe);
      return acc;
    }, {});
  };
  const refreshData = async ({ silent = false } = {}) => {
    if (!silent) setStateView('loading');
    await window.laJamoneraReady;
    failedRegistroDetailIds.clear();
    failedInventoryDetailIds.clear();
    // Lecturas que fallaron (no las vacías): con un fallo no se reescribe nada en base a ese dato.
    const failedReads = new Set();
    const safeRead = async (path, fallback = {}) => {
      try {
        const value = await window.dbLaJamoneraRest.read(path);
        return value == null ? fallback : value;
      } catch (error) {
        failedReads.add(path);
        return fallback;
      }
    };
    const safeReadFirst = async (paths = [], fallback = {}) => {
      let anyFailed = false;
      for (const path of paths) {
        try {
          const value = await window.dbLaJamoneraRest.read(path);
          if (value != null) return value;
        } catch (error) {
          anyFailed = true;
        }
      }
      if (anyFailed) failedReads.add(paths[0]);
      return fallback;
    };
    const [recetas, ingredientes, inventario, config, reservas, drafts, registros, users, repartoStore, legacyRepartoStore, recipeGroups] = await Promise.all([
      safeReadFirst(['/recetas_index/items', '/recetas'], {}),
      safeReadFirst(['/ingredientes_index/items', '/ingredientes/items'], {}),
      safeReadFirst(['/inventario_index', '/inventario'], {}),
      safeRead(CONFIG_PATH, {}),
      safeRead(RESERVAS_PATH, {}),
      safeRead(DRAFTS_PATH, {}),
      safeReadFirst(['/produccion_index/registros', REGISTROS_PATH], {}),
      safeRead('/informes/users', {}),
      safeReadFirst(['/reparto_index', REPARTO_PATH], {}),
      safeRead(LEGACY_REPARTO_PATH, {}),
      safeReadFirst(['/recetas_index/groups', RECIPE_GROUPS_PATH], {})
    ]);
    state.recetas = safeObject(recetas);
    state.recipeGroups = safeObject(recipeGroups);
    state.ingredientes = safeObject(ingredientes);
    state.inventario = safeObject(inventario);
    state.reservas = safeObject(reservas);
    state.drafts = safeObject(drafts);
    state.registros = safeObject(registros);
    state.users = safeObject(users);
    await cargarSalidasPos();
    const nextRepartoStore = Object.keys(safeObject(repartoStore)).length
      ? repartoStore
      : legacyRepartoStore;
    state.reparto = normalizeDispatchStore(nextRepartoStore);
    state.repartoRecordsLoaded = Object.prototype.hasOwnProperty.call(safeObject(nextRepartoStore), 'registros');
    Object.values(safeObject(state.reparto.productIndex)).forEach((entry) => rebuildProductIndexEntryMetrics(entry));
    // Si la lectura de Reparto falló, el «vacío» es falso: reconstruir y guardar pisaba en la base la numeración de
    // salidas, la configuración del XLSX y el stock de cada producto (que quedaba sin los egresos).
    const repartoReadFailed = failedReads.has('/reparto_index')
      || (!Object.keys(safeObject(repartoStore)).length && failedReads.has(LEGACY_REPARTO_PATH));
    if (!repartoReadFailed && !Object.keys(safeObject(state.reparto.productIndex)).length) {
      try {
        if (!state.repartoRecordsLoaded) {
          await ensureRepartoRecordsLoaded();
        }
        rebuildProductIndexFromHistory();
        await window.dbLaJamoneraRest.write(REPARTO_PATH, state.reparto);
      } catch (error) {
        console.warn('[Producción] No se pudo persistir /Reparto al reconstruir índice.', error);
      }
    }
    if (!repartoReadFailed && !Object.keys(safeObject(repartoStore)).length && Object.keys(safeObject(legacyRepartoStore)).length) {
      try {
        await window.dbLaJamoneraRest.write(REPARTO_PATH, state.reparto);
      } catch (error) {
        console.warn('[Producción] No se pudo migrar /REPARTO a /Reparto.', error);
      }
    }
    state.configLoadFailed = failedReads.has(CONFIG_PATH);
    state.config = {
      globalMinKg: parsePositive(config?.globalMinKg, 1),
      recipeMinKg: safeObject(config?.recipeMinKg),
      lastProductionByRecipe: safeObject(config?.lastProductionByRecipe),
      preferredManagers: Array.isArray(config?.preferredManagers) ? config.preferredManagers : [],
      preferredManagersByRecipe: safeObject(config?.preferredManagersByRecipe),
      usersPreferences: safeObject(config?.usersPreferences),
      productExpiryAlertDays: Number.isFinite(Number(config?.productExpiryAlertDays)) && Number(config.productExpiryAlertDays) >= 0 ? Number(config.productExpiryAlertDays) : DEFAULT_PRODUCT_EXPIRY_ALERT_DAYS,
      idConfig: { prefix: normalizeValue(config?.idConfig?.prefix) || 'PROD-LJ' },
      companyLogoUrl: normalizeValue(config?.companyLogoUrl),
      rne: {
        number: normalizeValue(config?.rne?.number),
        expiryDate: normalizeValue(config?.rne?.expiryDate),
        infiniteExpiry: Boolean(config?.rne?.infiniteExpiry),
        attachmentUrl: normalizeValue(config?.rne?.attachmentUrl),
        attachmentType: normalizeValue(config?.rne?.attachmentType),
        validFrom: normalizeValue(config?.rne?.validFrom),
        updatedAt: Number(config?.rne?.updatedAt || 0),
        history: Array.isArray(config?.rne?.history) ? config.rne.history : []
      }
    };
    await cleanupExpiredReservations({ fresh: false });
    await cleanupExpiredDrafts({ fresh: false });
    recomputeAnalysis();
    state.lastRefreshAt = nowTs();
  };
  const openInventarioFromProduccion = async () => {
    const inventarioModal = document.getElementById('inventarioModal');
    if (!inventarioModal) return;
    // Cerrar producción, esperar el fin de la animación y recién ahí abrir inventario.
    LJModal.close(produccionModal);
    await LJModal.onceClosed(produccionModal);
    LJModal.open(inventarioModal);
  };
  // sl-input cubre tipeo y el botón de borrar (clearable).
  // Con una pausa corta: antes cada letra redibujaba la lista y la ficha completas.
  let listSearchTimer = null;
  nodes.search.addEventListener('sl-input', (event) => {
    state.search = event.target.value;
    clearTimeout(listSearchTimer);
    listSearchTimer = setTimeout(() => { if (state.view === 'list') renderList(); }, 150);
  });

  // Alterna entre vista compacta (filas de una línea, ordenadas por más
  // producidas) y vista desglosada (tarjetas completas). Preferencia local.
  const updateProduccionViewToggleBtn = () => {
    if (!nodes.viewToggleBtn) return;
    const compact = Boolean(state.compactList);
    nodes.viewToggleBtn.classList.toggle('is-active', compact);
    nodes.viewToggleBtn.innerHTML = compact
      ? '<i slot="prefix" class="fa-solid fa-table-cells-large"></i><span>Vista desglosada</span>'
      : '<i slot="prefix" class="fa-solid fa-list"></i><span>Vista compacta</span>';
    nodes.viewToggleBtn.title = compact ? 'Cambiar a vista desglosada' : 'Cambiar a vista compacta';
  };
  nodes.viewToggleBtn?.addEventListener('click', () => {
    state.compactList = !state.compactList;
    updateProduccionViewToggleBtn();
    renderList();
  });
  updateProduccionViewToggleBtn();

  // Listener delegado del strip de grupos: filtrar, crear, editar, eliminar,
  // administrar recetas asignadas. Es delegado porque el HTML se reescribe
  // en cada renderRecipeGroups().
  nodes.recipeGroups?.addEventListener('change', (event) => {
    const select = event.target.closest?.('[data-produccion-group-select]');
    if (!select) return;
    state.activeRecipeGroupId = normalizeValue(ljSelectValue(select)) || 'all';
    renderRecipeGroups();
    renderList();
  });
  nodes.recipeGroups?.addEventListener('click', async (event) => {
    if (event.target.closest('sl-menu-item[disabled]')) return;
    if (event.target.closest('[data-recipe-groups-toggle]')) {
      state.recipeGroupsCollapsed = !state.recipeGroupsCollapsed;
      try { localStorage.setItem('produccion_recipe_groups_collapsed', state.recipeGroupsCollapsed ? '1' : '0'); } catch (_) {}
      renderRecipeGroups();
      return;
    }
    const filterBtn = event.target.closest('[data-recipe-group-filter]');
    if (filterBtn) {
      state.activeRecipeGroupId = normalizeValue(filterBtn.dataset.recipeGroupFilter) || 'all';
      renderRecipeGroups();
      renderList();
      return;
    }
    if (event.target.closest('[data-recipe-group-create]')) {
      await openRecipeGroupForm('');
      return;
    }
    const editBtn = event.target.closest('[data-recipe-group-edit]');
    if (editBtn) {
      await openRecipeGroupForm(normalizeValue(editBtn.dataset.recipeGroupEdit));
      return;
    }
    const deleteBtn = event.target.closest('[data-recipe-group-delete]');
    if (deleteBtn) {
      await deleteRecipeGroup(normalizeValue(deleteBtn.dataset.recipeGroupDelete));
      return;
    }
    const manageBtn = event.target.closest('[data-recipe-group-manage]');
    if (manageBtn) {
      await openRecipeGroupAssign(normalizeValue(manageBtn.dataset.recipeGroupManage));
      return;
    }
  });

  nodes.list.addEventListener('scroll', updateProduccionListScrollHint);
  // Maestro-detalle: elegir receta re-renderiza conservando el scroll de la lista y el foco.
  const selectProdRecipe = (recipeId, { focus = false, openDetail = null } = {}) => {
    if (!recipeId) return;
    const listNode = nodes.list.querySelector('.prod-md-list');
    const scrollTop = listNode ? listNode.scrollTop : 0;
    state.prodSelectedId = recipeId;
    if (openDetail !== null) state.prodDetailOpen = openDetail;
    renderList();
    const nextList = nodes.list.querySelector('.prod-md-list');
    if (nextList) nextList.scrollTop = scrollTop;
    const detail = nodes.list.querySelector('.prod-md-detail');
    if (detail) detail.scrollTop = 0;
    if (focus) {
      const row = nodes.list.querySelector(`[data-prod-select="${CSS.escape(recipeId)}"]`);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: 'nearest' });
    }
  };
  nodes.list.addEventListener('keydown', (event) => {
    if (!event.target.closest?.('[data-prod-select]')) return;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = [...nodes.list.querySelectorAll('[data-prod-select]')];
    if (!items.length) return;
    event.preventDefault();
    const current = Math.max(0, items.findIndex((node) => node.dataset.prodSelect === state.prodSelectedId));
    let next = current;
    if (event.key === 'ArrowDown') next = Math.min(items.length - 1, current + 1);
    if (event.key === 'ArrowUp') next = Math.max(0, current - 1);
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = items.length - 1;
    selectProdRecipe(items[next].dataset.prodSelect, { focus: true });
  });
  nodes.list.addEventListener('click', async (event) => {
    const selectRow = event.target.closest('[data-prod-select]');
    if (selectRow) {
      selectProdRecipe(selectRow.dataset.prodSelect, { openDetail: true });
      return;
    }
    if (event.target.closest('[data-prod-detail-back]')) {
      state.prodDetailOpen = false;
      nodes.list.querySelector('[data-prod-md]')?.classList.remove('is-detail-open');
      nodes.list.querySelector(`[data-prod-select="${CSS.escape(state.prodSelectedId || '')}"]`)?.focus({ preventScroll: true });
      return;
    }
    const fpBtn = event.target.closest('[data-fp-trace], [data-fp-planilla], [data-fp-qr]');
    if (fpBtn) {
      const id = fpBtn.dataset.fpTrace || fpBtn.dataset.fpPlanilla || fpBtn.dataset.fpQr;
      if (!id) return;
      const reg = await ensureRegistroDetail(id);
      if (!reg) return;
      if (fpBtn.dataset.fpTrace) await openTraceability(reg);
      else if (fpBtn.dataset.fpQr) await openProductionQrPrintConfigurator(reg);
      else await window.laJamoneraPlanillaProduccion?.openByRegistro?.(reg, { companyLogoUrl: normalizeValue(state.config.companyLogoUrl), usersMap: safeObject(state.users), recetas: safeObject(state.recetas), allowInvoices: true });
      return;
    }
    // "Buscar en toda la base" cuando filtro de grupo activo y no hay matches.
    if (event.target.closest('[data-prod-search-all]')) {
      state.activeRecipeGroupId = 'all';
      renderRecipeGroups();
      renderList();
      return;
    }
    const expiryToggle = event.target.closest('[data-product-expiry-toggle]');
    if (expiryToggle) {
      const card = expiryToggle.closest('[data-production-expiry-alert]');
      const details = card?.querySelector('[data-product-expiry-details]');
      if (!details) return;
      const expanded = expiryToggle.getAttribute('aria-expanded') === 'true';
      expiryToggle.setAttribute('aria-expanded', expanded ? 'false' : 'true');
      details.hidden = expanded;
      expiryToggle.classList.toggle('is-open', !expanded);
      // Mostramos el card frame sólo cuando está expandido (consistente con
      // el alert del inventario): así colapsado se ve como un único pill.
      card?.classList.toggle('is-expanded', !expanded);
      return;
    }
    if (event.target.closest('[data-product-expiry-config]')) {
      await openProductExpiryDaysConfig();
      return;
    }
    if (event.target.closest('[data-product-expiry-select-all]')) {
      const card = event.target.closest('[data-production-expiry-alert]') || nodes.list;
      card.querySelectorAll('sl-checkbox[data-product-expiry-select]').forEach((checkbox) => {
        if (!checkbox.disabled) checkbox.checked = true;
      });
      return;
    }
    const resolveOneProductExpiry = event.target.closest('[data-product-expiry-resolve-one]');
    if (resolveOneProductExpiry) {
      const productionId = normalizeValue(resolveOneProductExpiry.dataset.productExpiryResolveOne);
      const row = getProductExpiryAlertRows().find((item) => item.productionId === productionId);
      if (!row) return;
      const resolutionType = await askProductExpiryResolutionType(1);
      if (!resolutionType) return;
      await resolveProductExpiryRows([row], resolutionType);
      return;
    }
    const resolveSelectedProductExpiry = event.target.closest('[data-product-expiry-resolve-selected]');
    const resolveAllProductExpiry = event.target.closest('[data-product-expiry-resolve-all]');
    if (resolveSelectedProductExpiry || resolveAllProductExpiry) {
      const allRows = getProductExpiryAlertRows().filter((row) => row.expired);
      const scope = event.target.closest('[data-production-expiry-alert]') || nodes.list;
      const selectedIds = new Set([...scope.querySelectorAll('sl-checkbox[data-product-expiry-select]')].filter((node) => node.checked).map((node) => normalizeValue(node.dataset.productExpirySelect)));
      const rows = resolveAllProductExpiry ? allRows : allRows.filter((row) => selectedIds.has(row.productionId));
      if (!rows.length) {
        await openIosSwal({ title: 'Sin seleccion', html: '<p>Selecciona al menos un lote vencido para resolver.</p>', icon: 'info' });
        return;
      }
      const resolutionType = await askProductExpiryResolutionType(rows.length);
      if (!resolutionType) return;
      await resolveProductExpiryRows(rows, resolutionType);
      return;
    }
    const openDraftBtn = event.target.closest('[data-open-draft]');
    if (openDraftBtn) {
      const draftId = openDraftBtn.dataset.openDraft;
      const draft = state.drafts[draftId];
      if (draft?.recipeId) {
        state.activeRecipeId = draft.recipeId;
        await renderEditor(draft.recipeId);
      }
      return;
    }
    const deleteDraftBtn = event.target.closest('[data-delete-draft]');
    if (deleteDraftBtn) {
      const draftId = deleteDraftBtn.dataset.deleteDraft;
      const draft = state.drafts[draftId];
      const confirmDelete = await openIosSwal({
        title: 'Descartar borrador',
        html: '<p>Se liberará el stock reservado y el borrador se eliminará.</p><small>Esta acción no se puede deshacer.</small>',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, descartar',
        cancelButtonText: 'Cancelar'
      });
      if (!confirmDelete.isConfirmed) return;
      const draftReservation = draft?.reservationId ? state.reservas?.[draft.reservationId] : null;
      if (draftReservation?.status === 'active') {
        await patchReservas({ [draft.reservationId]: { ...draftReservation, status: 'released', releasedAt: nowTs(), releasedReason: 'draft_deleted' } });
      }
      await writeDraftRecord(draftId, null);
      const next = { ...state.drafts };
      delete next[draftId];
      state.drafts = next;
      renderList();
      return;
    }
    const usersBtn = event.target.closest('[data-open-users-manager]');
    if (usersBtn) {
      const modal = document.getElementById('usersManagerModal');
      if (modal) LJModal.open(modal);
      return;
    }

    const ingredientsToggleBtn = event.target.closest('[data-toggle-ingredientes]');
    if (ingredientsToggleBtn) {
      const section = ingredientsToggleBtn.closest('.produccion-zone-ingredientes');
      if (section) {
        const isCollapsed = section.getAttribute('data-collapsed') === 'true';
        section.setAttribute('data-collapsed', isCollapsed ? 'false' : 'true');
      }
      event.stopPropagation();
      return;
    }

    const accionesToggleBtn = event.target.closest('[data-toggle-acciones]');
    if (accionesToggleBtn) {
      const section = accionesToggleBtn.closest('.produccion-zone-acciones');
      if (section) {
        const isCollapsed = section.getAttribute('data-collapsed') === 'true';
        section.setAttribute('data-collapsed', isCollapsed ? 'false' : 'true');
      }
      event.stopPropagation();
      return;
    }

    const stockBtn = event.target.closest('[data-open-production-stock]');
    if (stockBtn) {
      await openProductionStockLotsAlert(stockBtn.dataset.openProductionStock);
      return;
    }

    // Permite al usuario cambiar el período (en días) que define "Egresados".
    // Persiste en localStorage y re-renderiza todas las cards.
    if (event.target.closest('[data-egresados-period]')) {
      event.preventDefault();
      const current = getEgresadosPeriodDays();
      const result = await openIosSwal({
        title: 'Período de egresados',
        html: `
          <div class="produccion-period-form text-center">
            <p class="produccion-period-help"><small>Define cuántos días hacia atrás se cuentan los egresados que se muestran en la card.</small></p>
            <label class="lj-label produccion-period-label" for="egresadosPeriodInput">Días</label>
            <sl-input id="egresadosPeriodInput" type="number" min="1" max="365" step="1" class="swal2-input produccion-period-input" value="${current}"></sl-input>
            <div class="produccion-period-presets">
              ${[7, 15, 30, 60, 90].map((d) => `<sl-button variant="default" type="button" class="inventario-threshold-btn" data-period-preset="${d}">${d} días</sl-button>`).join('')}
            </div>
          </div>`,
        showCancelButton: true,
        confirmButtonText: 'Aplicar',
        cancelButtonText: 'Cancelar',
        didOpen: () => {
          document.querySelectorAll('[data-period-preset]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const inp = document.getElementById('egresadosPeriodInput');
              if (inp) inp.value = btn.dataset.periodPreset;
            });
          });
        },
        preConfirm: () => {
          const value = Number(document.getElementById('egresadosPeriodInput')?.value);
          if (!Number.isFinite(value) || value < 1 || value > 365) {
            Swal.showValidationMessage('Ingresá un número entre 1 y 365');
            return false;
          }
          return value;
        }
      });
      if (result.isConfirmed && Number.isFinite(Number(result.value))) {
        setEgresadosPeriodDays(Number(result.value));
        renderList();
      }
      return;
    }

    const moreBtn = event.target.closest('[data-recipe-more]');
    if (moreBtn) {
      const allMenus = nodes.list?.querySelectorAll('.produccion-more-menu');
      const menu = moreBtn.closest('.produccion-more-wrap')?.querySelector('.produccion-more-menu');
      allMenus?.forEach((m) => { if (m !== menu) m.classList.add('d-none'); });
      menu?.classList.toggle('d-none');
      event.stopPropagation();
      return;
    }

    if (!event.target.closest('.produccion-more-wrap')) {
      nodes.list?.querySelectorAll('.produccion-more-menu').forEach((m) => m.classList.add('d-none'));
    }

    const recipeImageBtn = event.target.closest('[data-recipe-image-view]');
    if (recipeImageBtn) {
      const recipe = state.recetas[recipeImageBtn.dataset.recipeImageView];
      const imageUrl = normalizeValue(recipe?.imageUrl);
      if (imageUrl) await window.laJamoneraOpenImageViewer?.([{ invoiceImageUrls: [imageUrl] }], 0, `Imagen · ${capitalize(recipe?.title || 'Receta')}`);
      return;
    }

    const sinTrazBtn = event.target.closest('[data-produce-sin-trazabilidad]');
    if (sinTrazBtn) {
      const recipeId = sinTrazBtn.dataset.produceSinTrazabilidad;
      state.activeRecipeId = recipeId;
      state.editorMode = 'produce';
      Swal.fire({
        title: 'Cargando producción...',
        html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Cargando producción"></sl-spinner></div>',
        allowOutsideClick: false,
        showConfirmButton: false,
        customClass: { popup: 'ios-alert produccion-loading-alert', title: 'ios-alert-title', htmlContainer: 'ios-alert-text' }
      });
      try {
        await renderEditor(recipeId, { mode: 'produce', sinTrazabilidad: true });
      } catch (error) {
        await openIosSwal({ title: 'No se pudo abrir producción', html: '<p>Hubo un error al preparar el editor. Intentá nuevamente.</p>', icon: 'error', confirmButtonText: 'Entendido' });
        state.activeRecipeId = '';
        state.editorMode = 'produce';
        state.sinTrazabilidad = false;
        setStateView('list');
      } finally {
        Swal.close();
      }
      return;
    }

    const loteAntiguoBtn = event.target.closest('[data-produce-lote-antiguo]');
    if (loteAntiguoBtn) {
      const recipeId = loteAntiguoBtn.dataset.produceLoteAntiguo;
      state.activeRecipeId = recipeId;
      state.editorMode = 'produce';
      Swal.fire({
        title: 'Cargando producción...',
        html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Cargando producción"></sl-spinner></div>',
        allowOutsideClick: false,
        showConfirmButton: false,
        customClass: { popup: 'ios-alert produccion-loading-alert', title: 'ios-alert-title', htmlContainer: 'ios-alert-text' }
      });
      try {
        await renderEditor(recipeId, { mode: 'produce', loteAntiguo: true });
      } catch (error) {
        await openIosSwal({ title: 'No se pudo abrir producción', html: '<p>Hubo un error al preparar el editor. Intentá nuevamente.</p>', icon: 'error', confirmButtonText: 'Entendido' });
        state.activeRecipeId = '';
        state.editorMode = 'produce';
        state.loteAntiguo = false;
        setStateView('list');
      } finally {
        Swal.close();
      }
      return;
    }

    const produceBtn = event.target.closest('[data-open-produccion]');
    if (produceBtn) {
      // Clicks dentro del menú "Más opciones" (header/divider) no deben
      // abrir la receta: en la fila compacta el article tiene data-open-produccion.
      if (event.target.closest('.produccion-more-menu')) return;
      state.activeRecipeId = produceBtn.dataset.openProduccion;
      state.editorMode = normalizeValue(produceBtn.dataset.openProduccionMode) === 'view' ? 'view' : 'produce';
      Swal.fire({
        title: 'Cargando producción...',
        html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Cargando producción"></sl-spinner></div>',
        allowOutsideClick: false,
        showConfirmButton: false,
        customClass: {
          popup: 'ios-alert produccion-loading-alert',
          title: 'ios-alert-title',
          htmlContainer: 'ios-alert-text'
        }
      });
      try {
        await renderEditor(state.activeRecipeId, { mode: state.editorMode });
      } catch (error) {
        await openIosSwal({ title: 'No se pudo abrir producción', html: '<p>Hubo un error al preparar el editor. Intentá nuevamente.</p>', icon: 'error', confirmButtonText: 'Entendido' });
        state.activeRecipeId = '';
        state.editorMode = 'produce';
        state.sinTrazabilidad = false;
        setStateView('list');
      } finally {
        Swal.close();
      }
      return;
    }
    if (event.target.closest('[data-open-inventario]')) {
      openInventarioFromProduccion();
      return;
    }
    const historyBtn = event.target.closest('[data-open-recipe-history]');
    if (historyBtn) {
      await openRecipeQuickHistory(historyBtn.dataset.openRecipeHistory);
      return;
    }
    const minBtn = event.target.closest('[data-set-recipe-min]');
    if (minBtn) {
      await openRecipeMinConfig(minBtn.dataset.setRecipeMin);
    }
  });
  produccionModal.addEventListener('click', async (event) => {
    if (event.target.closest('#produccionGlobalMinBtn')) {
      await openGlobalMinConfig();
      return;
    }
    if (event.target.closest('#produccionHistoryBtn')) {
      await openHistory();
      return;
    }
    if (event.target.closest('#produccionDispatchBtn')) {
      await openDispatch();
    }
  });
  nodes.historyBackBtn?.addEventListener('click', async () => {
    await runWithBackSpinner(async () => {
      await refreshData({ silent: true });
      setHistoryMode(false);
      renderList();
    });
  });
  nodes.historyApplyBtn?.addEventListener('click', () => {
    state.historySearch = normalizeValue(nodes.historySearch?.value);
    state.historyRange = normalizeValue(nodes.historyRange?.value);
    nodes.historyClearBtn?.classList.toggle('d-none', !(state.historyRange || state.historySearch));
    state.historyPage = 1;
    nodes.historyClearBtn?.classList.toggle('d-none', !(state.historyRange || state.historySearch));
    renderHistoryTable();
  });
  nodes.historySearch?.addEventListener('input', () => {
    state.historySearch = normalizeValue(nodes.historySearch?.value);
    state.historyPage = 1;
    nodes.historyClearBtn?.classList.toggle('d-none', !(state.historyRange || state.historySearch));
    renderHistoryTable();
  });

  nodes.historyClearBtn?.addEventListener('click', () => {
    state.historySearch = '';
    state.historyRange = '';
    if (nodes.historySearch) nodes.historySearch.value = '';
    if (nodes.historyRange) nodes.historyRange.value = '';
    nodes.historyClearBtn?.classList.add('d-none');
    state.historyPage = 1;
    renderHistoryTable();
  });
  nodes.historyExpandBtn?.addEventListener('click', async () => {
    let rows = getHistoryRows();
    const collapseMap = { ...state.historyTraceCollapse };
    let expandedPage = 1;
    const EXPANDED_PAGE_SIZE = 12;
    const refreshExpandedRows = () => {
      rows = getHistoryRows();
      const liveIds = new Set(rows.map((item) => normalizeValue(item.id)));
      Object.keys(collapseMap).forEach((id) => {
        if (!liveIds.has(normalizeValue(id))) delete collapseMap[id];
      });
      rows.forEach((item) => {
        if (collapseMap[item.id] !== undefined) return;
        if (hasRegistroTracePreview(item)) collapseMap[item.id] = true;
      });
      expandedPage = Math.min(Math.max(1, expandedPage), Math.max(1, Math.ceil(rows.length / EXPANDED_PAGE_SIZE)));
    };
    rows.forEach((item) => {
      if (collapseMap[item.id] !== undefined) return;
      if (hasRegistroTracePreview(item)) collapseMap[item.id] = true;
    });
    const totalPages = () => Math.max(1, Math.ceil(rows.length / EXPANDED_PAGE_SIZE));
    const getPageRows = () => {
      expandedPage = Math.min(Math.max(1, expandedPage), totalPages());
      const start = (expandedPage - 1) * EXPANDED_PAGE_SIZE;
      return rows.slice(start, start + EXPANDED_PAGE_SIZE);
    };
    const renderRows = () => getPageRows().length ? getPageRows().map((item, index) => {
      const manager = getManagerLabel(item);
      const traceRows = getTraceRowsFromRegistro(item);
      const hasTracePreview = hasRegistroTracePreview(item);
      const isCollapsed = collapseMap[item.id] === true;
      const planillaDisabled = hasPlanillaDisponible(item) ? '' : 'disabled';
      const traceHtml = (!isCollapsed && traceRows.length) ? traceRows.map((trace) => `<tr class="inventario-trace-row">
        <td><div class="inventario-trace-main"><img src="./IMG/Octicons-git-merge.svg" alt="merge" class="inventario-trace-icon"><span class="inventario-trace-avatar">${trace.ingredientImageUrl ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-produccion-thumb" src="${(window.ljThumb || String)(escapeHtml(trace.ingredientImageUrl))}" alt="${escapeHtml(trace.ingredientName)}">` : '<i class="fa-solid fa-carrot"></i>'}</span><span class="inventario-trace-label">${getTraceIngredientLabelHtml(trace)}</span></div></td>
        <td></td>
        <td><span class="produccion-trace-date">${escapeHtml(formatDateTime(trace.createdAt))}</span></td>
        <td class="inventario-trace-kilos">-${escapeHtml(trace.amount)}</td>
        <td>${escapeHtml(trace.lotNumber)}</td>
        <td><span class="produccion-trace-expiry">${escapeHtml(formatExpiryHuman(trace.expiryDate))}${normalizeLower(trace.expiryDate)==='no perecedero' ? '' : ' (VTO)'}</span></td>
        <td><span class="produccion-trace-badge">Trazabilidad</span></td>
        <td>-</td>
        <td>${trace.invoiceImageUrls.length ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-recipe-prod-trace-images='${encodeURIComponent(JSON.stringify(trace.invoiceImageUrls))}'><i slot="prefix" class="fa-regular fa-image"></i><span>Adjunto (${trace.invoiceImageUrls.length})</span></sl-button>` : '<sl-button variant="danger" type="button" class="inventario-no-photo-btn" disabled>Sin adjuntos</sl-button>'}</td>
        <td>-</td>
      </tr>`).join('') : '';
      const resolvedTraceHtml = traceHtml || (!isCollapsed && hasTracePreview ? renderTraceLoadingRow(10) : '');
      return `<tr class="inventario-row-tone ${index % 2 === 0 ? 'is-even-row' : 'is-odd-row'}"><td><div class="d-flex align-items-center gap-2">${hasTracePreview ? `<sl-button size="small" variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-prod-expanded-collapse="${escapeHtml(item.id || '')}" title="${isCollapsed ? 'Descolapsar' : 'Colapsar'}" aria-label="${isCollapsed ? 'Descolapsar' : 'Colapsar'}"><i class="fa-solid ${isRegistroDetailLoading(item) ? 'fa-circle-notch fa-spin' : (isCollapsed ? 'fa-expand' : 'fa-compress')}"></i></sl-button>` : ''}<span class="is-code">${escapeHtml(item.id)}</span></div></td><td>${renderProductionDateCell(item)}</td><td>${escapeHtml(capitalize(item.recipeTitle || '-'))}</td><td class="is-num">${Number(item.quantityKg || 0).toFixed(2)} kg</td><td>${escapeHtml(manager.name)} (${escapeHtml(manager.role)})</td><td class="produccion-vto-cell">${renderProductExpiryCell(item)}</td><td><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-recipe-prod-trace="${escapeHtml(item.id || '')}"><img slot="prefix" src="./IMG/family-tree-icon-no-bg.svg" alt="" style="width:14px;height:14px"><span>Trazabilidad</span></sl-button></td><td><div class="produccion-planilla-actions"><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-recipe-prod-planilla="${escapeHtml(item.id || '')}" ${planillaDisabled}><i slot="prefix" class="fa-regular fa-file-lines"></i><span>Planilla</span></sl-button><sl-button size="small" variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-recipe-prod-qr-print="${escapeHtml(item.id || '')}" title="Imprimir QR"><i class="fa-solid fa-qrcode"></i></sl-button></div></td><td>${renderTraceAttachmentsBtnHtml(item, traceRows, 'data-recipe-prod-trace-images')}</td><td><sl-button size="small" variant="default" type="button" class="lj-icon-btn is-danger inventario-threshold-btn" data-prod-cancel="${escapeHtml(item.id || '')}" title="Eliminar" aria-label="Eliminar"><i class="fa-solid fa-trash"></i></sl-button></td></tr>${resolvedTraceHtml}`;
    }).join('') : '<tr><td colspan="10" class="text-center">Sin producciones.</td></tr>';
    const renderExpandedContent = (popup) => {
      const host = popup.querySelector('#produccionExpandedHistoryHost');
      if (!host) return;
      refreshExpandedRows();
      hydrateRegistroDetailsForRows(getPageRows(), () => renderExpandedContent(popup), EXPANDED_PAGE_SIZE);
      const traceableRows = rows.filter((item) => hasRegistroTracePreview(item));
      const canCollapseRows = traceableRows.some((item) => collapseMap[item.id] !== true);
      const canExpandRows = traceableRows.some((item) => collapseMap[item.id] === true);
      const pages = totalPages();
      host.innerHTML = `<div class="inventario-print-row mb-2 inventario-trace-toolbar toolbar-scroll-x"><sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionExpandedHistoryCollapseAllRowsBtn" ${canCollapseRows ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-compress"></i><span>Colapsar</span></sl-button><sl-button variant="default" type="button" class="inventario-threshold-btn" id="produccionExpandedHistoryExpandAllRowsBtn" ${canExpandRows ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-expand"></i><span>Descolapsar</span></sl-button></div><div class="table-responsive inventario-table-compact-wrap"><table class="table recipe-table inventario-table-compact mb-0"><thead><tr><th>ID</th><th>Fecha</th><th>Producto</th><th>Cantidad</th><th>Responsable</th><th>Vencimiento</th><th>Trazabilidad</th><th>Planilla</th><th>Adjuntos</th><th>Acciones</th></tr></thead><tbody>${renderRows()}</tbody></table></div><div class="inventario-pagination enhanced"><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-prod-expanded-page="prev" ${expandedPage <= 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></sl-button><span>Página ${expandedPage} de ${pages}</span><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-prod-expanded-page="next" ${expandedPage >= pages ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></sl-button></div>`;
      prepareThumbLoaders('.js-produccion-thumb');
    };
    nodes.recipeGroups?.classList.add('d-none');
    await openIosSwal({
      ljModal: true,
      title: 'Producciones guardadas • La Jamonera',
      html: '<div id="produccionExpandedHistoryHost" class="inventario-expand-wrap"></div>',
      width: '92vw',
      confirmButtonText: 'Cerrar',
      willClose: () => {
        syncRecipeGroupsVisibility();
      },
      didOpen: (popup) => {
        renderExpandedContent(popup);
        popup.addEventListener('click', async (event) => {
          if (event.target.closest('#produccionExpandedHistoryCollapseAllRowsBtn')) {
            rows.forEach((item) => {
              if (hasRegistroTracePreview(item)) collapseMap[item.id] = true;
            });
            renderExpandedContent(popup);
            return;
          }
          if (event.target.closest('#produccionExpandedHistoryExpandAllRowsBtn')) {
            rows.forEach((item) => {
              if (hasRegistroTracePreview(item)) collapseMap[item.id] = false;
            });
            renderExpandedContent(popup);
            return;
          }
          const collapseBtn = event.target.closest('[data-prod-expanded-collapse]');
          if (collapseBtn) {
            const prodId = collapseBtn.dataset.prodExpandedCollapse;
            collapseMap[prodId] = !collapseMap[prodId];
            renderExpandedContent(popup);
            return;
          }
          const pageBtn = event.target.closest('[data-prod-expanded-page]');
          if (pageBtn) {
            expandedPage += pageBtn.dataset.prodExpandedPage === 'next' ? 1 : -1;
            renderExpandedContent(popup);
            return;
          }
          const qrPrintBtn = event.target.closest('[data-recipe-prod-qr-print]');
          if (qrPrintBtn) {
            const reg = await ensureRegistroDetail(qrPrintBtn.dataset.recipeProdQrPrint);
            if (reg) await openProductionQrPrintConfigurator(reg);
            return;
          }
          const traceBtn = event.target.closest('[data-recipe-prod-trace]');
          if (traceBtn) {
            const reg = await ensureRegistroDetail(traceBtn.dataset.recipeProdTrace);
            if (reg) await openTraceability(reg);
            return;
          }
          const traceImageBtn = event.target.closest('[data-recipe-prod-trace-images]');
          if (traceImageBtn && typeof window.laJamoneraOpenImageViewer === 'function') {
            const urls = JSON.parse(decodeURIComponent(traceImageBtn.dataset.recipeProdTraceImages || '[]'));
            if (Array.isArray(urls) && urls.length) {
              await window.laJamoneraOpenImageViewer([{ invoiceImageUrls: urls }], 0, 'Adjuntos de lote');
            }
            return;
          }
          const deleteBtn = event.target.closest('[data-prod-cancel]');
          if (deleteBtn) {
            const reg = await ensureRegistroDetail(deleteBtn.dataset.prodCancel);
            if (reg) {
              const deleted = await cancelProduction(reg);
              if (deleted) {
                refreshExpandedRows();
                renderExpandedContent(popup);
              }
            }
          }
        });
      },
      customClass: { confirmButton: 'secondary' }
    });
  });
  nodes.historyExcelBtn?.addEventListener('click', async () => {
    const rows = getHistoryRows();
    const payload = rows.flatMap((item) => {
      const manager = getManagerLabel(item);
      const main = {
        'ID producción': item.id || '-',
        'Fecha y hora': formatDateTime(item.createdAt),
        Producto: item.recipeTitle || '-',
        'Fabricado (KG.)': `${Number(item.quantityKg || 0).toFixed(2)} kg`,
        Responsable: manager.name,
        'VTO producto': formatProductExpiryLabel(item),
        Trazabilidad: '-',
        Acciones: '-'
      };
      const resolutions = (Array.isArray(item?.lots) ? item.lots : [])
        .flatMap((plan) => (Array.isArray(plan?.lots) ? plan.lots : [])
          .flatMap((lot) => (Array.isArray(lot?.expiryResolutions) ? lot.expiryResolutions : []).map((res) => ({
            'ID producción': '↳ RES',
            'Fecha y hora': formatDateTime(res.createdAt),
            Producto: item.recipeTitle || '-',
            'Fabricado (KG.)': `-${Number(res.qtyKg || 0).toFixed(2)} kg`,
            Responsable: res.type === 'decommissioned' ? 'Decomisado' : 'Vendido mostrador',
            'VTO producto': formatProductExpiryLabel(item),
            Trazabilidad: 'Resolución vencido',
            Acciones: '-',
            __tone: isHighlightedResolutionType(res.type) ? 'resolution_yellow' : 'normal'
          }))));
      const traces = getTraceRowsFromRegistro(item).map((trace) => ({
        'ID producción': `↳ ${trace.index}`,
        'Fecha y hora': formatDateTime(trace.createdAt),
        Producto: getTraceIngredientLabelText(trace),
        'Fabricado (KG.)': `-${trace.amount}`,
        Responsable: trace.lotNumber,
        'VTO producto': trace.expiryDate || '-',
        Trazabilidad: 'Adjunto',
        Acciones: '-',
        __tone: 'trace'
      }));
      return [main, ...resolutions, ...traces];
    });
    await exportStyledExcel({
      fileName: `producciones_periodo_${Date.now()}.xlsx`,
      sheetName: 'Producciones',
      headers: ['ID producción', 'Fecha y hora', 'Producto', 'Fabricado (KG.)', 'Responsable', 'VTO producto', 'Trazabilidad', 'Acciones'],
      rows: payload
    });
  });

  const openMassPlanillasByPeriod = async () => {
    if (!normalizeValue(state.historyRange)) {
      const rangeResult = await openIosSwal({
        title: 'Rango obligatorio para planilla',
        html: '<p>Seleccioná un rango de fechas antes de generar planillas masivas.</p><input id="massPlanillaRangeInput" class="lj-input mt-2" placeholder="Seleccionar rango de fechas" autocomplete="off">',
        showCancelButton: true,
        confirmButtonText: 'Continuar',
        cancelButtonText: 'Cancelar',
        didOpen: () => {
          const inp = document.getElementById('massPlanillaRangeInput');
          if (window.flatpickr && inp) {
            let pickedRange = '';
            disableCalendarSuggestions(inp);
            window.flatpickr(inp, {
              locale: window.flatpickr.l10ns?.es || undefined,
              mode: 'range',
              dateFormat: 'Y-m-d',
              allowInput: false,
              onClose: (_d, _s, instance) => {
                const from = instance.selectedDates[0] ? getArgentinaIsoDate(instance.selectedDates[0]) : '';
                const to = instance.selectedDates[1] ? getArgentinaIsoDate(instance.selectedDates[1]) : from;
                pickedRange = from && to ? `${from} a ${to}` : from;
                inp.value = pickedRange;
              }
            });
          }
        },
        preConfirm: () => {
          const val = normalizeValue(document.getElementById('massPlanillaRangeInput')?.value);
          if (!val) { Swal.showValidationMessage('Seleccioná un rango de fechas.'); return false; }
          return val;
        }
      });
      if (!rangeResult.isConfirmed) return;
      state.historyRange = rangeResult.value;
      const historyRangeInput = document.getElementById('historyRange');
      if (historyRangeInput) historyRangeInput.value = rangeResult.value;
    }
    const rows = getHistoryRows();
    if (!rows.length) {
      await openIosSwal({ title: 'Sin datos', html: '<p>No hay producciones para el período seleccionado.</p>', icon: 'info' });
      return;
    }

    const catalog = (() => {
      const production = {};
      rows.forEach((row) => {
        const id = normalizeValue(row.recipeId || row.recipeTitle);
        if (!id || production[id]) return;
        production[id] = {
          id,
          title: normalizeValue(row.recipeTitle) || 'Sin nombre',
          imageUrl: normalizeValue(row.recipeImageUrl || state.recetas?.[row.recipeId]?.imageUrl),
          kind: 'production'
        };
      });
      return { production: Object.values(production), ingredient: [] };
    })();

    const selector = await openIosSwal({
      title: 'Selector de productos',
      html: buildDispatchMassSelectorHtml(catalog),
      showCancelButton: true,
      confirmButtonText: 'Continuar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        const scopeGroup = document.querySelector('sl-radio-group[name="dispatchMassPlanillaScope"]');
        const list = document.getElementById('dispatchMassPlanillasScope');
        const qrScope = document.getElementById('dispatchMassQrScope');
        const toggle = () => {
          const scope = scopeGroup?.value || 'all';
          list?.classList.toggle('d-none', scope !== 'exclude');
          qrScope?.classList.toggle('d-none', scope !== 'with_qr');
        };
        scopeGroup?.addEventListener('change', toggle);
        toggle();
        prepareThumbLoaders('.js-dispatch-mass-thumb');
      },
      preConfirm: () => {
        const mode = document.querySelector('sl-radio-group[name="dispatchMassPlanillaScope"]')?.value || 'all';
        const selected = [...document.querySelectorAll('sl-checkbox[data-dispatch-mass-planilla-recipe]')].filter((node) => node.checked).map((node) => node.value);
        const qrKind = document.querySelector('sl-radio-group[name="dispatchMassQrKind"]')?.value || 'all';
        if (mode === 'exclude' && !selected.length) {
          Swal.showValidationMessage('Seleccioná al menos un producto o ingrediente para excluir.');
          return false;
        }
        return { mode, selected, qrKind };
      }
    });
    if (!selector.isConfirmed) return;

    const excluded = new Set(selector.value.mode === 'exclude' ? selector.value.selected : []);
    const filtered = rows.filter((row) => !excluded.has(normalizeValue(row.recipeId || row.recipeTitle || row.id)));
    if (!filtered.length) {
      await openIosSwal({ title: 'Sin resultados', html: '<p>El filtro dejó 0 planillas para imprimir.</p>', icon: 'warning' });
      return;
    }

    // Hidratamos ANTES de preguntar: sin los lots no sabemos si las producciones
    // tienen facturas adjuntas para ofrecer las hojas extra.
    await openIosSwal({
      title: 'Planillas masivas',
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Cargando datos"></sl-spinner></div><p>Cargando datos de las producciones...</p>',
      allowOutsideClick: false,
      showConfirmButton: false,
      customClass: { popup: 'produccion-loading-alert' },
      didOpen: async () => {
        try {
          await Promise.all(filtered.map((row) => ensureRegistroDetail(row.id)));
        } finally {
          Swal.close();
        }
      }
    });
    const hydratedRows = filtered.map((row) => getRegistroById(row.id) || row);
    const invoiceOptions = await window.laJamoneraPlanillaProduccion?.askInvoiceOptions?.(hydratedRows);
    if (invoiceOptions === null) return;

    await Swal.fire({
      title: 'Planillas masivas',
      html: '<div class="planilla-progress-wrap"><div class="planilla-progress-bar"><span id="massPlanillasProgressBar" style="width:0%"></span></div><p id="massPlanillasProgressText" class="planilla-progress-text">0% Preparando...</p></div>',
      allowOutsideClick: false,
      showConfirmButton: false,
      customClass: { popup: 'ios-alert produccion-loading-alert', title: 'ios-alert-title', htmlContainer: 'ios-alert-text' },
      didOpen: async () => {
        try {
          await window.laJamoneraPlanillaProduccion?.printBatch?.(hydratedRows, { companyLogoUrl: normalizeValue(state.config.companyLogoUrl), usersMap: safeObject(state.users), recetas: safeObject(state.recetas), invoiceOptions, allowInvoices: true }, (progress, label) => {
            const value = Math.max(0, Math.min(100, Number(progress) || 0));
            const bar = document.getElementById('massPlanillasProgressBar');
            const text = document.getElementById('massPlanillasProgressText');
            if (bar) bar.style.width = `${value}%`;
            if (text) text.textContent = `${value}% ${normalizeValue(label) || 'Procesando planillas...'}`;
          });
        } finally {
          Swal.close();
        }
      }
    });
  };
  const getDispatchProductCatalogByKind = (rows = []) => {
    const catalog = { production: {}, ingredient: {} };
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      (Array.isArray(row.products) ? row.products : []).forEach((product) => {
        const kind = normalizeValue(product.sourceType) === 'ingredient' ? 'ingredient' : 'production';
        const id = normalizeValue(product.recipeId || product.recipeTitle);
        if (!id || catalog[kind][id]) return;
        catalog[kind][id] = {
          id,
          title: normalizeValue(product.recipeTitle) || 'Sin nombre',
          imageUrl: normalizeValue(product.recipeImageUrl || state.recetas?.[product.recipeId]?.imageUrl),
          kind
        };
      });
    });
    return {
      production: Object.values(catalog.production),
      ingredient: Object.values(catalog.ingredient)
    };
  };

  const dispatchProductHasQr = (product = {}) => (Array.isArray(product.allocations) ? product.allocations : []).some((allocation) => Boolean(normalizeValue(allocation.traceUrl || allocation.productionId)));

  const filterDispatchProductsForMassPrint = (products = [], options = {}) => {
    const excluded = options.excluded instanceof Set ? options.excluded : new Set();
    const qrMode = normalizeValue(options.qrMode || 'all');
    const qrKind = normalizeValue(options.qrKind || 'all');
    return (Array.isArray(products) ? products : []).filter((product) => {
      const id = normalizeValue(product.recipeId || product.recipeTitle);
      const kind = normalizeValue(product.sourceType) === 'ingredient' ? 'ingredient' : 'production';
      if (excluded.has(id)) return false;
      if (qrMode === 'with_qr') {
        if (!dispatchProductHasQr(product)) return false;
        if (qrKind !== 'all' && kind !== qrKind) return false;
      }
      return true;
    });
  };

  const buildDispatchMassSelectorHtml = (catalog) => {
    const renderItems = (items, key) => items.length
      ? items.map((item) => `<sl-checkbox class="inventario-check-row inventario-selector-row dispatch-mass-selector-row" data-dispatch-mass-planilla-recipe="${key}" value="${escapeHtml(item.id)}"><span class="dispatch-xlsx-selector-label">${item.imageUrl ? `<span class="inventario-print-photo-wrap dispatch-mass-photo-wrap"><span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-dispatch-mass-thumb" src="${(window.ljThumb || String)(escapeHtml(item.imageUrl))}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async"></span>` : '<span class="inventario-print-photo-wrap dispatch-mass-photo-wrap"><span class="image-placeholder-circle-2 dispatch-product-placeholder"><i class="fa-solid fa-drumstick-bite dispatch-product-table-icon dispatch-product-row-icon"></i></span></span>'}<span>${escapeHtml(normalizeUpper(item.title))}</span></span></sl-checkbox>`).join('')
      : '';
    return `<div class="swal-stack-fields text-start">
      <sl-radio-group name="dispatchMassPlanillaScope" value="all" class="produccion-radio-list">
        <sl-radio value="all">Incluir todos los productos</sl-radio>
        <sl-radio value="exclude">Excluir algunos productos</sl-radio>
        <sl-radio value="with_qr">Incluir solo con QR de trazabilidad</sl-radio>
      </sl-radio-group>
      <div id="dispatchMassPlanillasScope" class="notify-specific-users-list d-none">
        <div class="step-block"><span class="selector-section-label">Productos</span>${renderItems(catalog.production, 'production')}</div>
        ${catalog.ingredient.length ? `<div class="step-block"><span class="selector-section-label">Ingredientes</span>${renderItems(catalog.ingredient, 'ingredient')}</div>` : ''}
      </div>
      <div id="dispatchMassQrScope" class="notify-specific-users-list d-none">
        <sl-radio-group name="dispatchMassQrKind" value="all" class="produccion-radio-list">
          <sl-radio value="all">Imprimir todo</sl-radio>
          <sl-radio value="production">Imprimir solo producciones</sl-radio>
          <sl-radio value="ingredient">Imprimir solo ingredientes</sl-radio>
        </sl-radio-group>
      </div>
    </div>`;
  };

  const openMassDispatchPlanillasByPeriod = async () => {
    // Igual que "Producciones guardadas": si no hay rango seleccionado, lo pedimos
    // antes del selector de exclusión.
    if (!normalizeValue(state.dispatchRange)) {
      const rangeResult = await openIosSwal({
        title: 'Rango obligatorio para planilla',
        html: '<p>Seleccioná un rango de fechas antes de generar planillas masivas.</p><input id="massDispatchPlanillaRangeInput" class="lj-input mt-2" placeholder="Seleccionar rango de fechas" autocomplete="off">',
        showCancelButton: true,
        confirmButtonText: 'Continuar',
        cancelButtonText: 'Cancelar',
        didOpen: () => {
          const inp = document.getElementById('massDispatchPlanillaRangeInput');
          if (window.flatpickr && inp) {
            let pickedRange = '';
            disableCalendarSuggestions(inp);
            window.flatpickr(inp, {
              locale: window.flatpickr.l10ns?.es || undefined,
              mode: 'range',
              dateFormat: 'Y-m-d',
              allowInput: false,
              onClose: (_d, _s, instance) => {
                const from = instance.selectedDates[0] ? getArgentinaIsoDate(instance.selectedDates[0]) : '';
                const to = instance.selectedDates[1] ? getArgentinaIsoDate(instance.selectedDates[1]) : from;
                pickedRange = from && to ? `${from} a ${to}` : from;
                inp.value = pickedRange;
              }
            });
          }
        },
        preConfirm: () => {
          const val = normalizeValue(document.getElementById('massDispatchPlanillaRangeInput')?.value);
          if (!val) { Swal.showValidationMessage('Seleccioná un rango de fechas.'); return false; }
          return val;
        }
      });
      if (!rangeResult.isConfirmed) return;
      state.dispatchRange = rangeResult.value;
      const dispatchRangeInput = document.getElementById('produccionDispatchRange');
      if (dispatchRangeInput) {
        dispatchRangeInput.value = rangeResult.value;
        if (dispatchRangeInput._flatpickr) dispatchRangeInput._flatpickr.setDate(normalizeValue(rangeResult.value).split(' a ').filter(Boolean), false);
      }
      state.dispatchPage = 1;
      renderDispatchHistoryTable();
    }
    const rows = getDispatchRows();
    if (!rows.length) {
      await openIosSwal({ title: 'Sin datos', html: '<p>No hay repartos para el período seleccionado.</p>', icon: 'info' });
      return;
    }

    const catalog = getDispatchProductCatalogByKind(rows);

    const selector = await openIosSwal({
      title: 'Selector de productos',
      html: buildDispatchMassSelectorHtml(catalog),
      showCancelButton: true,
      confirmButtonText: 'Continuar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        const scopeGroup = document.querySelector('sl-radio-group[name="dispatchMassPlanillaScope"]');
        const list = document.getElementById('dispatchMassPlanillasScope');
        const qrScope = document.getElementById('dispatchMassQrScope');
        const toggle = () => {
          const scope = scopeGroup?.value || 'all';
          list?.classList.toggle('d-none', scope !== 'exclude');
          qrScope?.classList.toggle('d-none', scope !== 'with_qr');
        };
        scopeGroup?.addEventListener('change', toggle);
        toggle();
        prepareThumbLoaders('.js-dispatch-mass-thumb');
      },
      preConfirm: () => {
        const mode = document.querySelector('sl-radio-group[name="dispatchMassPlanillaScope"]')?.value || 'all';
        const selected = [...document.querySelectorAll('sl-checkbox[data-dispatch-mass-planilla-recipe]')].filter((node) => node.checked).map((node) => node.value);
        const qrKind = document.querySelector('sl-radio-group[name="dispatchMassQrKind"]')?.value || 'all';
        if (mode === 'exclude' && !selected.length) {
          Swal.showValidationMessage('Seleccioná al menos un producto o ingrediente para excluir.');
          return false;
        }
        return { mode, selected, qrKind };
      }
    });
    if (!selector.isConfirmed) return;

    const excluded = new Set(selector.value.mode === 'exclude' ? selector.value.selected : []);
    const filtered = rows.map((row) => {
      const nextProducts = filterDispatchProductsForMassPrint(row.products, {
        excluded,
        qrMode: selector.value.mode === 'with_qr' ? 'with_qr' : 'all',
        qrKind: selector.value.qrKind || 'all'
      });
      return nextProducts.length ? { ...row, products: nextProducts } : null;
    }).filter(Boolean);
    if (!filtered.length) {
      await openIosSwal({ title: 'Sin resultados', html: '<p>El filtro dejó 0 planillas para imprimir.</p>', icon: 'warning' });
      return;
    }

    await Swal.fire({
      title: 'Planillas masivas',
      html: '<div class="planilla-progress-wrap"><div class="planilla-progress-bar"><span id="dispatchMassPlanillasProgressBar" style="width:0%"></span></div><p id="dispatchMassPlanillasProgressText" class="planilla-progress-text">0% Preparando...</p></div>',
      allowOutsideClick: false,
      showConfirmButton: false,
      customClass: { popup: 'ios-alert produccion-loading-alert', title: 'ios-alert-title', htmlContainer: 'ios-alert-text' },
      didOpen: async () => {
        try {
          await printDispatchPlanillasBatch(filtered, (progress) => {
            const value = Math.max(0, Math.min(100, Number(progress) || 0));
            const bar = document.getElementById('dispatchMassPlanillasProgressBar');
            const text = document.getElementById('dispatchMassPlanillasProgressText');
            if (bar) bar.style.width = `${value}%`;
            if (text) text.textContent = `${value}% Procesando planillas...`;
          });
        } finally {
          Swal.close();
        }
      }
    });
  };


  const openAssalExportByPeriod = async () => {
    const range = await askRequiredRangeForWeeklyProductionSheet();
    if (!range) return;
    const allDispatch = getDispatchRecordsList().sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
    const repartosInRange = allDispatch.filter((row) => {
      const day = getDispatchRowDateMeta(row).token;
      if (!day) return false;
      if (range.from && day < range.from) return false;
      if (range.to && day > range.to) return false;
      return true;
    });
    if (!repartosInRange.length) {
      await openIosSwal({ title: 'Sin datos', html: '<p>No hay repartos en el rango seleccionado.</p>', icon: 'info' });
      return;
    }
    const catalog = getDispatchProductCatalogByKind(repartosInRange);
    const selector = await openIosSwal({
      title: 'Selector de productos',
      html: buildDispatchMassSelectorHtml(catalog),
      showCancelButton: true,
      confirmButtonText: 'Continuar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        const scopeGroup = document.querySelector('sl-radio-group[name="dispatchMassPlanillaScope"]');
        const list = document.getElementById('dispatchMassPlanillasScope');
        const qrScope = document.getElementById('dispatchMassQrScope');
        const toggle = () => {
          const scope = scopeGroup?.value || 'all';
          list?.classList.toggle('d-none', scope !== 'exclude');
          qrScope?.classList.toggle('d-none', scope !== 'with_qr');
        };
        scopeGroup?.addEventListener('change', toggle);
        toggle();
        prepareThumbLoaders('.js-dispatch-mass-thumb');
      },
      preConfirm: () => {
        const mode = document.querySelector('sl-radio-group[name="dispatchMassPlanillaScope"]')?.value || 'all';
        const selected = [...document.querySelectorAll('sl-checkbox[data-dispatch-mass-planilla-recipe]')].filter((node) => node.checked).map((node) => node.value);
        const qrKind = document.querySelector('sl-radio-group[name="dispatchMassQrKind"]')?.value || 'all';
        if (mode === 'exclude' && !selected.length) {
          Swal.showValidationMessage('Seleccioná al menos un producto o ingrediente para excluir.');
          return false;
        }
        return { mode, selected, qrKind };
      }
    });
    if (!selector.isConfirmed) return;
    const excluded = new Set(selector.value.mode === 'exclude' ? selector.value.selected : []);
    const flat = [];
    repartosInRange.forEach((reparto) => {
      const client = { ...getDispatchClient(reparto.clientId), ...safeObject(reparto.clientSnapshot) };
      const dateIso = getDispatchRowDateMeta(reparto).token || toIsoDate(reparto.createdAt || nowTs());
      const vehicle = getDispatchVehicle(reparto.vehicleId);
      const vehicleLabel = `${vehicle.number || '-'} - ${vehicle.patent || '-'} - ${vehicle.brand || vehicle.type || '-'}`;
      const managerTokens = Array.isArray(reparto.managers) ? reparto.managers : [];
      const managerProfiles = Array.isArray(reparto.managerProfiles) ? reparto.managerProfiles : [];
      const managerLabel = managerTokens.length
        ? managerTokens.map((token) => {
          const manager = getManagerDisplay(token);
          return `${manager.name} (${manager.role})`;
        }).join(', ')
        : (managerProfiles.length
          ? managerProfiles.map((m) => `${normalizeValue(m.name) || 'Sin responsable'} (${normalizeValue(m.role) || 'Encargado'})`).join(', ')
          : 'Sin responsable (Encargado)');

      const products = filterDispatchProductsForMassPrint(reparto.products, {
        excluded,
        qrMode: selector.value.mode === 'with_qr' ? 'with_qr' : 'all',
        qrKind: selector.value.qrKind || 'all'
      });
      products.forEach((p) => {
        const allocations = Array.isArray(p.allocations) && p.allocations.length
          ? p.allocations
          : [{ lotNumber: '-', qtyKg: p.qtyKg }];

        allocations.forEach((a) => {
          flat.push({
            producto: (normalizeValue(p.recipeTitle) || '-').toUpperCase(),
            fechaIso: dateIso,
            fecha: (formatIsoEs(dateIso) || dateIso).toUpperCase(),
            cantidad: Number(a.qtyKg || 0),
            lote: (normalizeValue(a.lotNumber) || '-').toUpperCase(),
            cliente: (normalizeValue(client.name) || '-').toUpperCase(),
            vehiculo: vehicleLabel.toUpperCase(),
            controlo: managerLabel.toUpperCase()
          });
        });
      });
    });
    if (!flat.length) {
      await openIosSwal({ title: 'Sin resultados', html: '<p>El filtro dejó 0 productos para exportar.</p>', icon: 'warning' });
      return;
    }
    flat.sort((a, b) =>
      a.producto.localeCompare(b.producto, 'es', { sensitivity: 'base' })
      || a.lote.localeCompare(b.lote, 'es', { sensitivity: 'base' })
      || a.fechaIso.localeCompare(b.fechaIso));
    const headers = ['FECHA', 'CANTIDAD', 'LOTE', 'PRODUCTO', 'CLIENTE', 'VEHÍCULO (UTA-URA)', 'CONTROLO'];
    const xlsxRows = [];
    let bucket = [];
    const flushBucket = () => {
      if (!bucket.length) return;
      const total = bucket.reduce((acc, r) => acc + r.cantidad, 0);
      bucket.forEach((r) => xlsxRows.push({
        FECHA: r.fecha,
        CANTIDAD: Number(r.cantidad.toFixed(3)),
        LOTE: r.lote,
        PRODUCTO: r.producto,
        CLIENTE: r.cliente,
        'VEHÍCULO (UTA-URA)': r.vehiculo,
        CONTROLO: r.controlo
      }));
      xlsxRows.push({
        FECHA: 'TOTAL',
        CANTIDAD: Number(total.toFixed(3)),
        LOTE: '',
        PRODUCTO: bucket[0].producto,
        CLIENTE: '',
        'VEHÍCULO (UTA-URA)': '',
        CONTROLO: '',
        __tone: 'assal_total'
      });
      bucket = [];
    };
    flat.forEach((r, i) => {
      if (bucket.length && bucket[0].producto !== r.producto) flushBucket();
      bucket.push(r);
      if (i === flat.length - 1) flushBucket();
    });
    await exportStyledExcel({
      fileName: `assal_repartos_${range.from}_${range.to}.xlsx`,
      sheetName: 'Repartos Assal',
      headers,
      rows: xlsxRows,
      headerFill: 'FF000000'
    });
  };

  const parseWeeklyRangeValue = (value = '') => {
    const raw = normalizeValue(value);
    if (!raw) return { from: '', to: '' };
    const parts = raw.split(/\s+to\s+|\s+a\s+/i).map((item) => normalizeValue(item));
    return {
      from: parts[0] || '',
      to: parts[1] || parts[0] || ''
    };
  };
  const addIsoDays = (isoDate, days = 0) => {
    const date = new Date(`${normalizeValue(isoDate)}T00:00:00`);
    if (Number.isNaN(date.getTime())) return '';
    date.setDate(date.getDate() + Number(days || 0));
    return toIsoDate(date.getTime());
  };
  const askRequiredRangeForWeeklyProductionSheet = async () => {
    const picker = await openIosSwal({
      title: 'Rango obligatorio para planilla',
      customClass: { popup: 'weekly-range-alert' },
      html: '<p>Para evitar procesar datos infinitos, seleccioná un rango de fechas antes de continuar.</p><input id="sheetRangeInput" class="lj-input swal2-input w-100" placeholder="Seleccionar rango">',
      showCancelButton: true,
      confirmButtonText: 'Continuar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        const input = document.getElementById('sheetRangeInput');
        if (window.flatpickr && input) {
          const locale = { ...(window.flatpickr.l10ns?.es || {}), rangeSeparator: ' a ' };
          window.flatpickr(input, { locale, mode: 'range', dateFormat: 'Y-m-d', allowInput: false, disableMobile: true });
        }
      },
      preConfirm: () => {
        const parsed = parseWeeklyRangeValue(normalizeValue(document.getElementById('sheetRangeInput')?.value));
        if (!parsed.from || !parsed.to) {
          Swal.showValidationMessage('Debés seleccionar un rango completo (desde y hasta).');
          return false;
        }
        return parsed;
      }
    });
    return picker.isConfirmed ? picker.value : null;
  };
  const openWeeklyProductionPlanillaByPeriod = async () => {
    const range = await askRequiredRangeForWeeklyProductionSheet();
    if (!range) return;
    const allRows = Object.values(safeObject(state.registros || {}));
    const uniqueRecipes = Object.values(allRows.reduce((acc, row) => {
      const id = normalizeValue(row.recipeId || row.recipeTitle || row.id);
      if (!id) return acc;
      if (!acc[id]) {
        const recipe = safeObject(state.recetas?.[row.recipeId]);
        // Categoría y subcategoría vienen de la RECETA (nutrition.category /
        // nutrition.subcategory). Si la receta no tiene category definida,
        // fallback al nombre del grupo de recetas. Antes mezclaba ambos lo
        // que era confuso — ahora hay un orden claro: nutrition primero,
        // grupo como respaldo.
        const groupId = normalizeValue(recipe.recipeGroupId);
        const groupName = groupId ? normalizeValue(state.recipeGroups?.[groupId]?.name) : '';
        const nutrCategory = normalizeValue(recipe?.nutrition?.category);
        const nutrSubcategory = normalizeValue(recipe?.nutrition?.subcategory);
        acc[id] = {
          id,
          title: normalizeValue(row.recipeTitle) || normalizeValue(recipe.title) || 'Sin nombre',
          nombreComercial: normalizeValue(row.recipeNombreComercial || row?.traceability?.product?.nombreComercial || recipe.nombreComercial),
          imageUrl: normalizeValue(recipe.imageUrl || row?.traceability?.product?.imageUrl),
          category: nutrCategory || groupName || 'Sin categoría',
          subcategory: nutrSubcategory || ''
        };
      }
      return acc;
    }, {}));
    const selector = await openIosSwal({
      title: 'Selector de productos',
      html: `<div class="swal-stack-fields text-start"><sl-radio-group name="weeklyPlanillaScope" value="all" class="produccion-radio-list"><sl-radio value="all">Incluir todos los productos</sl-radio><sl-radio value="exclude">Excluir algunos productos</sl-radio></sl-radio-group><div id="weeklyPlanillasScope" class="notify-specific-users-list d-none"><div class="step-block"><span class="selector-section-label">Productos</span>${uniqueRecipes.map((item) => `<sl-checkbox class="inventario-check-row inventario-selector-row" data-weekly-planilla-recipe value="${escapeHtml(item.id)}"><span class="dispatch-xlsx-selector-label">${item.imageUrl ? `<span class="inventario-print-photo-wrap dispatch-mass-photo-wrap"><span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-weekly-production-thumb" style="width:42px;height:42px;border-radius:999px;object-fit:cover;" src="${(window.ljThumb || String)(escapeHtml(item.imageUrl))}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async"></span>` : '<span class="inventario-print-photo-wrap dispatch-mass-photo-wrap"><span class="image-placeholder-circle-2 dispatch-product-placeholder"><i class="fa-solid fa-drumstick-bite dispatch-product-table-icon dispatch-product-row-icon"></i></span></span>'}<span>${escapeHtml(normalizeUpper(item.title))}</span></span></sl-checkbox>`).join('')}</div></div></div>`,
      showCancelButton: true,
      confirmButtonText: 'Continuar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        const scopeGroup = document.querySelector('sl-radio-group[name="weeklyPlanillaScope"]');
        const list = document.getElementById('weeklyPlanillasScope');
        const toggle = () => list?.classList.toggle('d-none', (scopeGroup?.value || 'all') !== 'exclude');
        scopeGroup?.addEventListener('change', toggle);
        prepareThumbLoaders('.js-weekly-production-thumb');
      },
      preConfirm: () => {
        const mode = document.querySelector('sl-radio-group[name="weeklyPlanillaScope"]')?.value || 'all';
        const selected = [...document.querySelectorAll('sl-checkbox[data-weekly-planilla-recipe]')].filter((node) => node.checked).map((node) => node.value);
        if (mode === 'exclude' && !selected.length) {
          Swal.showValidationMessage('Seleccioná al menos un producto para excluir.');
          return false;
        }
        return { mode, selected };
      }
    });
    if (!selector.isConfirmed) return;
    const excluded = new Set(selector.value.mode === 'exclude' ? selector.value.selected : []);
    const products = uniqueRecipes.filter((item) => !excluded.has(item.id));
    if (!products.length) return;
    const docHtml = window.laJamoneraDocumentos.semanalHtml({
      rows: allRows,
      recipes: state.recetas,
      groups: state.recipeGroups,
      from: range.from,
      to: range.to,
      excluded,
      base: window.location.href
    });
    if (!docHtml) {
      await openIosSwal({ title: 'Sin producción', html: '<p>No hay producción registrada en ese período para los productos elegidos.</p>', icon: 'info', confirmButtonText: 'Entendido' });
      return;
    }
    await openIosSwal({
      ljModal: true,
      title: 'Planilla de Producción Semanal',
      width: 'min(1400px,98vw)',
      html: '<div class="planilla-toolbar"><sl-button variant="default" type="button" id="weeklyProductionPrintBtn"><i slot="prefix" class="fa-solid fa-print"></i><span>Imprimir</span></sl-button></div><iframe id="weeklyProductionFrame" title="Planilla de producción semanal" style="width:100%;height:74vh;border:0;display:block"></iframe>',
      confirmButtonText: 'Cerrar',
      customClass: { popup: 'produccion-trace-alert planilla-modal', confirmButton: 'secondary' },
      didOpen: (popup) => {
        const frame = popup.querySelector('#weeklyProductionFrame');
        frame.srcdoc = docHtml;
        popup.querySelector('#weeklyProductionPrintBtn')?.addEventListener('click', async () => {
          const win = frame.contentWindow;
          await waitPrintAssets(win);
          await win.document.fonts?.ready;
          win.focus();
          win.print();
        });
      }
    });
  };

  nodes.historyPrintBtn?.addEventListener('click', async () => {
    const ask = await openIosSwal({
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
        confirmButton: 'success',
        denyButton: 'danger',
        cancelButton: 'secondary'
      }
    });
    if (!askTrace.isConfirmed && !askTrace.isDenied) return;
    const includeTrace = askTrace.isConfirmed;
    const rows = getHistoryRows();
    const attachedImages = includeImages
      ? rows.flatMap((item) => getTraceRowsFromRegistro(item).flatMap((trace) => trace.invoiceImageUrls || []))
      : [];
    if (includeImages) {
      await preloadPrintImages(attachedImages);
    }
    const win = window.open('', '_blank', 'width=1300,height=900');
    if (!win) return;
    const bodyRows = rows.flatMap((item) => {
      const manager = getManagerLabel(item);
      const productImage = normalizeValue(item?.traceability?.product?.imageUrl) || normalizeValue(state.recetas?.[item.recipeId]?.imageUrl);
        const productCell = `<span style="display:inline-flex;align-items:center;gap:8px;">${productImage ? `<img src="${escapeHtml(productImage)}" style="width:28px;height:28px;border-radius:999px;object-fit:cover;border:1px solid #d7def2;">` : ''}<strong>${escapeHtml(normalizeUpper(item.recipeTitle || '-'))}</strong></span>`;
      const main = `<tr><td>${escapeHtml(item.id)}</td><td>${escapeHtml(formatIsoEs(item.productionDate))}</td><td>${productCell}</td><td class="is-num">${Number(item.quantityKg || 0).toFixed(2)} kg</td><td>${escapeHtml(manager.name)}<br><small>${escapeHtml(manager.role)}</small></td><td>${escapeHtml(formatProductExpiryLabel(item))} (VTO)</td></tr>`;
      const resolutions = (Array.isArray(item?.lots) ? item.lots : [])
        .flatMap((plan) => (Array.isArray(plan?.lots) ? plan.lots : [])
          .flatMap((lot) => (Array.isArray(lot?.expiryResolutions) ? lot.expiryResolutions : [])
            .filter((res) => isHighlightedResolutionType(res.type))
            .map((res) => `<tr class="is-resolution-row"><td>↳ RES</td><td>${escapeHtml(formatDateTime(res.createdAt))}</td><td>${escapeHtml(normalizeUpper(item.recipeTitle || '-'))}</td><td>-${Number(res.qtyKg || 0).toFixed(2)} kg</td><td>${escapeHtml(res.type === 'decommissioned' ? 'Decomisado' : 'Vendido en mostrador')}</td><td>${escapeHtml(formatProductExpiryLabel(item))} (VTO)</td></tr>`)));
      if (!includeTrace) return [main, ...resolutions];
      const traces = getTraceRowsFromRegistro(item).map((trace) => `<tr class="is-trace-row"><td>↳ ${trace.index}</td><td><span class="print-trace-date">${escapeHtml(formatDateTime(trace.createdAt))}</span></td><td><span style="display:inline-flex;align-items:center;gap:8px;">${trace.ingredientImageUrl ? `<img src="${(window.ljThumb || String)(escapeHtml(trace.ingredientImageUrl))}" style="width:22px;height:22px;border-radius:999px;object-fit:cover;border:1px solid #d7def2;">` : ''}<span>${getTraceIngredientLabelHtml(trace)}</span></span></td><td class="inventario-trace-kilos">-${escapeHtml(trace.amount)}</td><td>${escapeHtml(trace.lotNumber)}</td><td><span class="print-trace-vto">${escapeHtml(formatExpiryHuman(trace.expiryDate))}${normalizeLower(trace.expiryDate)==='no perecedero' ? '' : ' (VTO)'}</span></td></tr>`);
      return [main, ...resolutions, ...traces];
    }).join('');
    const tracesWithAttachments = rows.flatMap((item) => getTraceRowsFromRegistro(item).filter((trace) => Array.isArray(trace.invoiceImageUrls) && trace.invoiceImageUrls.length));
    const imagesHtml = includeImages && tracesWithAttachments.length
      ? `<section><h2 style="margin:16px 0 10px;font-size:18px;">Imágenes adjuntas del período</h2><div style="display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));">${tracesWithAttachments.map((trace) => `<figure style="margin:0;border:1px solid #d7def2;border-radius:12px;padding:10px;background:#fff;"><div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;"><figcaption style="font-size:12px;color:#4b5f8e;font-weight:700;">${escapeHtml(getTraceIngredientLabelText(trace))}</figcaption></div>${(trace.invoiceImageUrls || []).map((url, idx) => `<img src="${url}" style="width:100%;max-height:240px;object-fit:contain;border-radius:10px;margin-top:${idx ? '8px' : '0'};">`).join('')}</figure>`).join('')}</div></section>`
      : '';
    win.document.write(`<html><head><title>Producción por período</title><style>body{font-family:Inter,Arial;padding:20px;color:#1f2a44}table{width:100%;border-collapse:collapse}th,td{border:1px solid #d7def2;padding:6px;font-size:11px;vertical-align:top}th{background:#eef3ff;font-size:10px;text-transform:uppercase;letter-spacing:.04em}.is-trace-row td{background:#ffecef}.is-resolution-row td{background:#fff6d9}.print-trace-date{color:#1f6fd6;font-weight:700}.print-trace-vto{color:#b04a09;font-weight:700}</style></head><body><h1>Producción por período • La Jamonera</h1><table><thead><tr><th>Código</th><th>Fecha</th><th>Producto</th><th class="is-num">Kilos</th><th>Responsable</th><th>Vencimiento</th></tr></thead><tbody>${bodyRows || '<tr><td colspan="6">Sin datos</td></tr>'}</tbody></table>${imagesHtml}</body></html>`);
    win.document.close();
    win.focus();
    await waitPrintAssets(win);
    win.print();
  });
  nodes.historyMassPlanillasBtn?.addEventListener('click', openMassPlanillasByPeriod);
  nodes.historyWeeklyPlanillaBtn?.addEventListener('click', openWeeklyProductionPlanillaByPeriod);

  nodes.dispatchView?.addEventListener('click', (event) => {
    if (!state.dispatchCreateMode || !state.dispatchDraft) return;
    const vehicleInput = event.target.closest('#dispatchVehicleInput');
    if (vehicleInput) {
      showDispatchVehicleSuggestions(vehicleInput);
      return;
    }
    const productInput = event.target.closest('[data-dispatch-product-search]');
    if (productInput) {
      showDispatchProductSuggestions(productInput);
    }
  });

  nodes.dispatchView?.addEventListener('click', async (event) => {
    if (event.target.closest('#produccionDispatchBackBtn')) {
      if (state.dispatchCreateMode) {
        const canLeave = await confirmLeaveDispatchCreate();
        if (!canLeave) return;
      }
      if (state.dispatchXlsxMode) {
        const canLeaveXlsx = await confirmLeaveDispatchXlsxCreate();
        if (!canLeaveXlsx) return;
      }
      setDispatchMode(false);
      renderList();
      refreshData({ silent: true }).catch((error) => {
        console.warn('[produccion] refreshData back dispatch failed', error);
      });
      return;
    }
    if (event.target.closest('#produccionDispatchNewBtn')) {
      if (state.dispatchXlsxMode) {
        const canLeaveXlsx = await confirmLeaveDispatchXlsxCreate();
        if (!canLeaveXlsx) return;
      }
      state.dispatchXlsxMode = false;
      state.dispatchDraft = buildDispatchDraft();
      renderDispatchCreate(state.dispatchDraft);
      return;
    }
    if (event.target.closest('#produccionDispatchXlsxBtn')) {
      state.dispatchDraft = null;
      if (state.dispatchXlsxPendingResume && hasDispatchXlsxDraftChanges(state.dispatchXlsxDraft)) {
        const askResume = await openIosSwal({
          title: 'Importación pendiente',
          html: '<p>Tenés un archivo XLS/XLSX pendiente de la sesión anterior.</p><p>¿Querés continuar con ese archivo?</p>',
          showCancelButton: true,
          confirmButtonText: 'Continuar',
          cancelButtonText: 'Nuevo archivo'
        });
        if (!askResume.isConfirmed) {
          state.dispatchXlsxDraft = buildDispatchXlsxDraft();
        }
      } else if (!state.dispatchXlsxDraft || !hasDispatchXlsxDraftChanges(state.dispatchXlsxDraft)) {
        state.dispatchXlsxDraft = buildDispatchXlsxDraft();
      }
      state.dispatchXlsxPendingResume = false;
      renderDispatchXlsxCreate(state.dispatchXlsxDraft);
      return;
    }
    if (event.target.closest('#produccionDispatchBackToListBtn')) {
      const canLeave = state.dispatchXlsxMode ? await confirmLeaveDispatchXlsxCreate() : await confirmLeaveDispatchCreate();
      if (!canLeave) return;
      renderDispatchMain();
      return;
    }
    if (event.target.closest('#dispatchXlsxUploadBtn')) {
      nodes.dispatchView?.querySelector('#dispatchXlsxFileInput')?.click();
      return;
    }
    if (event.target.closest('#dispatchXlsxHistoryBtn')) {
      await openDispatchXlsxHistory();
      return;
    }
    if (event.target.closest('#dispatchXlsxConflictsBtn')) {
      const panel = document.getElementById('dispatchXlsxConflictsPanel');
      const btn = event.target.closest('#dispatchXlsxConflictsBtn');
      if (panel) {
        panel.classList.toggle('d-none');
        btn?.setAttribute('aria-expanded', panel.classList.contains('d-none') ? 'false' : 'true');
      }
      return;
    }
    if (event.target.closest('#dispatchXlsxConflictsFilterToggle')) {
      state.dispatchXlsxFilter = state.dispatchXlsxFilter === 'unrelated_only' ? 'all' : 'unrelated_only';
      state.dispatchXlsxPage = 1;
      if (state.dispatchXlsxDraft) renderDispatchXlsxCreate(state.dispatchXlsxDraft);
      return;
    }
    if (event.target.closest('#dispatchXlsxConflictsDisableAll') && state.dispatchXlsxDraft) {
      const draft = state.dispatchXlsxDraft;
      const cfg = getDispatchXlsxConfig();
      const draftRows = Array.isArray(draft.rows) ? draft.rows : [];
      const targets = draftRows.filter((r) => !normalizeValue(r.mappedTargetId) && !r.disabled);
      if (!targets.length) return;
      const confirm = await openIosSwal({
        title: `Deshabilitar ${targets.length} fila(s) sin relación`,
        html: '<p>Se deshabilitarán y la preferencia se guardará por producto para futuras importaciones.</p>',
        showCancelButton: true,
        confirmButtonText: 'Deshabilitar',
        cancelButtonText: 'Cancelar'
      });
      if (!confirm.isConfirmed) return;
      targets.forEach((r) => {
        r.disabled = true;
        const key = normalizeDispatchXlsxProductKey(r.sourceProduct);
        if (key) cfg.disabledProducts[key] = { sourceProduct: normalizeValue(r.sourceProduct), at: nowTs() };
      });
      await persistRepartoStore();
      recomputeDispatchXlsxDraftRows(draft);
      renderDispatchXlsxCreate(draft);
      return;
    }
    const xlsxPageBtn = event.target.closest('[data-dispatch-xlsx-page]');
    if (xlsxPageBtn && state.dispatchXlsxDraft) {
      const dir = normalizeValue(xlsxPageBtn.dataset.dispatchXlsxPage);
      state.dispatchXlsxPage = Math.max(1, (state.dispatchXlsxPage || 1) + (dir === 'next' ? 1 : -1));
      renderDispatchXlsxCreate(state.dispatchXlsxDraft);
      return;
    }
    const xlsxVehicleInput = event.target.closest('#dispatchXlsxVehicleInput');
    if (xlsxVehicleInput && state.dispatchXlsxDraft) {
      showDispatchXlsxVehicleSuggestions(xlsxVehicleInput);
      return;
    }
    if (event.target.closest('#dispatchXlsxAddVehicleBtn') && state.dispatchXlsxDraft) {
      const vehicle = await openCreateDispatchVehicle();
      if (vehicle) {
        state.dispatchXlsxDraft.vehicleId = vehicle.id;
        state.dispatchXlsxDraft.vehicleSearch = formatDispatchVehicleLabel(vehicle);
        renderDispatchXlsxCreate(state.dispatchXlsxDraft);
      }
      return;
    }
    if (event.target.closest('#dispatchXlsxManageVehiclesBtn') && state.dispatchXlsxDraft) {
      await openDispatchVehiclesManager();
      renderDispatchXlsxCreate(state.dispatchXlsxDraft);
      return;
    }
    const xlsxMapBtn = event.target.closest('[data-dispatch-xlsx-map]');
    if (xlsxMapBtn && state.dispatchXlsxDraft) {
      const rowId = normalizeValue(xlsxMapBtn.dataset.dispatchXlsxMap);
      const row = (Array.isArray(state.dispatchXlsxDraft.rows) ? state.dispatchXlsxDraft.rows : []).find((item) => item.id === rowId);
      if (!row) return;
      let selectedType = '';
      if (normalizeValue(row.mappedTargetId)) {
        const decide = await openIosSwal({
          title: 'Producto ya relacionado',
          html: `<p><strong>${escapeHtml(row.sourceProduct || 'Producto')}</strong> está relacionado con <strong>${escapeHtml(row.mappedTargetTitle || '-')}</strong>.</p>`,
          showCancelButton: true,
          showDenyButton: true,
          confirmButtonText: 'Editar relación',
          denyButtonText: 'Borrar relación',
          cancelButtonText: 'Cancelar'
        });
        if (decide.isDenied) {
          const key = normalizeDispatchXlsxProductKey(row.sourceProduct);
          const cfg = getDispatchXlsxConfig();
          delete cfg.productRules[key];
          applyDispatchXlsxRuleToDraftRows(row.sourceProduct);
          await persistRepartoStore();
          renderDispatchXlsxCreate(state.dispatchXlsxDraft);
          return;
        }
        if (!decide.isConfirmed) return;
      }
      selectedType = await askDispatchXlsxRelationType();
      if (!selectedType) return;
      const pick = await askDispatchXlsxTarget(selectedType);
      if (!pick) return;
      const key = normalizeDispatchXlsxProductKey(row.sourceProduct);
      const cfg = getDispatchXlsxConfig();
      cfg.productRules[key] = {
        sourceProduct: row.sourceProduct,
        targetType: selectedType,
        targetId: pick.targetId,
        ingredientTargets: Array.isArray(pick.ingredientTargets) ? pick.ingredientTargets : [],
        useCustomKg: toDispatchXlsxPositiveQty(pick.customKg) > 0,
        customKg: toDispatchXlsxPositiveQty(pick.customKg)
      };
      delete cfg.disabledProducts[key];
      applyDispatchXlsxRuleToDraftRows(row.sourceProduct);
      await persistRepartoStore();
      renderDispatchXlsxCreate(state.dispatchXlsxDraft);
      return;
    }
    const xlsxResolveConflictBtn = event.target.closest('[data-dispatch-xlsx-resolve-conflict]');
    if (xlsxResolveConflictBtn && state.dispatchXlsxDraft) {
      const rowId = normalizeValue(xlsxResolveConflictBtn.dataset.dispatchXlsxRow);
      const row = (Array.isArray(state.dispatchXlsxDraft.rows) ? state.dispatchXlsxDraft.rows : []).find((item) => item.id === rowId);
      if (!row) return;
      const conflictType = normalizeValue(xlsxResolveConflictBtn.dataset.dispatchXlsxResolveConflict);
      const ingredientId = normalizeValue(xlsxResolveConflictBtn.dataset.dispatchXlsxIngredient);
      const ask = await openIosSwal({
        title: 'Resolver conflicto de vencido',
        html: '<p>¿Cómo querés resolver este conflicto?</p><p><small>Se resolverá esta fila y luego se recalculará la previsualización del XLSX.</small></p>',
        showCancelButton: true,
        showDenyButton: true,
        confirmButtonText: 'Venta en mostrador',
        denyButtonText: 'Decomiso',
        cancelButtonText: 'Cancelar'
      });
      if (!ask.isConfirmed && !ask.isDenied) return;
      const selectedType = ask.isDenied ? 'decommissioned' : 'sold_counter';
      await resolveDispatchXlsxConflictsNow({
        draft: state.dispatchXlsxDraft,
        rowId,
        conflictType: conflictType === 'production' ? 'production' : 'ingredient',
        ingredientId,
        resolutionType: selectedType
      });
      return;
    }
    const xlsxFixAllDatesBtn = event.target.closest('#dispatchXlsxFixAllDatesBtn');
    if (xlsxFixAllDatesBtn && state.dispatchXlsxDraft) {
      applyDispatchXlsxSuggestedDates(state.dispatchXlsxDraft);
      renderDispatchXlsxCreate(state.dispatchXlsxDraft);
      return;
    }
    const xlsxFixDateBtn = event.target.closest('[data-dispatch-xlsx-fix-date]');
    if (xlsxFixDateBtn && state.dispatchXlsxDraft) {
      const rowId = normalizeValue(xlsxFixDateBtn.dataset.dispatchXlsxFixDate);
      const nextDate = normalizeDispatchDateToken(xlsxFixDateBtn.dataset.dispatchXlsxNextDate) || '';
      const row = (Array.isArray(state.dispatchXlsxDraft.rows) ? state.dispatchXlsxDraft.rows : []).find((item) => normalizeValue(item.id) === rowId);
      if (!row || !nextDate) return;
      row.invoiceDate = nextDate;
      applyDispatchXlsxSuggestedDates(state.dispatchXlsxDraft, [rowId]);
      renderDispatchXlsxCreate(state.dispatchXlsxDraft);
      return;
    }
    if (event.target.closest('#dispatchXlsxProcessBtn')) {
      await processDispatchXlsxRows();
      return;
    }
    if (event.target.closest('#dispatchAddProductBtn')) {
      state.dispatchDraft.lines.push({ id: makeId('dispatch_row'), recipeId: '', recipeSearch: '', qtyKg: '', allocations: [] });
      renderDispatchCreate(state.dispatchDraft);
      return;
    }
    if (event.target.closest('#dispatchAddVehicleBtn')) {
      const vehicle = await openCreateDispatchVehicle();
      if (vehicle) {
        state.dispatchDraft.vehicleId = vehicle.id;
        state.dispatchDraft.vehicleSearch = formatDispatchVehicleLabel(vehicle);
      }
      renderDispatchCreate(state.dispatchDraft);
      return;
    }
    if (event.target.closest('#dispatchManageVehiclesBtn')) {
      await openDispatchVehiclesManager();
      renderDispatchCreate(state.dispatchDraft);
      return;
    }
    const removeLineBtn = event.target.closest('[data-dispatch-remove]');
    if (removeLineBtn) {
      const idx = Number(removeLineBtn.dataset.dispatchRemove);
      state.dispatchDraft.lines = state.dispatchDraft.lines.filter((_, i) => i !== idx);
      if (!state.dispatchDraft.lines.length) state.dispatchDraft.lines.push({ id: makeId('dispatch_row'), recipeId: '', recipeSearch: '', qtyKg: '', allocations: [] });
      renderDispatchCreate(state.dispatchDraft);
      return;
    }
    if (event.target.closest('#dispatchQuickCreateClientBtn')) {
      const created = await openCreateDispatchClient('');
      if (created) {
        state.dispatchDraft.clientId = created.id;
        state.dispatchDraft.clientName = created.name;
        state.dispatchDraft.clientAddress = normalizeValue(created.address);
        state.dispatchDraft.clientCity = normalizeValue(created.city);
        state.dispatchDraft.clientProvince = normalizeValue(created.province) || 'Santa Fe';
        state.dispatchDraft.clientCountry = normalizeValue(created.country) || 'Argentina';
        renderDispatchCreate(state.dispatchDraft);
      }
      return;
    }
    if (event.target.closest('#dispatchQuickEditClientBtn')) {
      await openDispatchClientsManager();
      if (state.dispatchCreateMode && state.dispatchDraft) renderDispatchCreate(state.dispatchDraft);
      return;
    }
    if (event.target.closest('#dispatchAddCommentBtn')) {
      state.dispatchDraft.comments.push('');
      renderDispatchCreate(state.dispatchDraft);
      return;
    }
    if (event.target.closest('#dispatchAddProofBtn')) {
      if (!Array.isArray(state.dispatchDraft.proofs)) state.dispatchDraft.proofs = [];
      state.dispatchDraft.proofs.push({ name: '', url: '' });
      renderDispatchCreate(state.dispatchDraft);
      return;
    }
    const removeCommentBtn = event.target.closest('[data-dispatch-comment-remove]');
    if (removeCommentBtn) {
      const idx = Number(removeCommentBtn.dataset.dispatchCommentRemove);
      state.dispatchDraft.comments = state.dispatchDraft.comments.filter((_, i) => i !== idx);
      renderDispatchCreate(state.dispatchDraft);
      return;
    }
    const removeProofBtn = event.target.closest('[data-dispatch-proof-remove]');
    if (removeProofBtn) {
      const idx = Number(removeProofBtn.dataset.dispatchProofRemove);
      state.dispatchDraft.proofs = (Array.isArray(state.dispatchDraft.proofs) ? state.dispatchDraft.proofs : []).filter((_, i) => i !== idx);
      renderDispatchCreate(state.dispatchDraft);
      return;
    }
    const expiredActionBtn = event.target.closest('[data-dispatch-expired-action]');
    if (expiredActionBtn) {
      const idx = Number(expiredActionBtn.dataset.dispatchRow);
      const actionType = normalizeValue(expiredActionBtn.dataset.dispatchExpiredAction);
      const line = state.dispatchDraft.lines?.[idx];
      const recipeId = normalizeValue(line?.recipeId);
      const dispatchDate = normalizeValue(state.dispatchDraft.dispatchDate) || toIsoDate();
      if (!recipeId) {
        await openIosSwal({ title: 'Producto requerido', html: '<p>Seleccioná un producto válido antes de resolver lotes vencidos.</p>', icon: 'warning' });
        return;
      }
      const expiredLot = buildRecipeLotsForDispatch(recipeId).find((lot) => isDispatchLotExpiredForDate(lot, dispatchDate));
      if (!expiredLot || Number(expiredLot.availableKg || 0) <= 0.0001) {
        await openIosSwal({ title: 'Sin lotes vencidos', html: '<p>El lote vencido ya no está disponible para resolver.</p>', icon: 'info' });
        renderDispatchCreate(state.dispatchDraft);
        return;
      }
      const upcomingLot = buildRecipeLotsForDispatch(recipeId).find((lot) => isDispatchLotUsableForDate(lot, dispatchDate) && Number(lot.availableKg || 0) > 0.0001);
      const confirmTitle = actionType === 'decommissioned' ? '¿Marcar lote como decomisado?' : '¿Marcar lote como venta en sucursal?';
      const confirmText = actionType === 'decommissioned'
        ? 'Se descontará todo el disponible del lote vencido y se registrará un egreso como Decomisado, vinculado al número de producción.'
        : 'Se descontará todo el disponible del lote vencido y se registrará un egreso como Venta en Sucursal, vinculado al número de producción.';
      const extraLotText = upcomingLot
        ? `<small>Al confirmar cargaremos otro lote disponible: <strong>${escapeHtml(upcomingLot.lotNumber || '-')}</strong> con <strong>${Number(upcomingLot.availableKg || 0).toFixed(2)} kg</strong>.</small>`
        : '<small>Si no hay otro lote vigente, la fila del producto se quitará para que puedas seguir cargando el reparto.</small>';
      const confirm = await openIosSwal({
        title: confirmTitle,
        html: `<p>${confirmText}</p><p><strong>Lote:</strong> ${escapeHtml(expiredLot.lotNumber || '-')} · <strong>Vence:</strong> ${escapeHtml(formatIsoEs(expiredLot.expiryDate || ''))} · <strong>Disponible:</strong> ${Number(expiredLot.availableKg || 0).toFixed(2)} kg</p>${extraLotText}`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Confirmar',
        cancelButtonText: 'Cancelar'
      });
      if (!confirm.isConfirmed) return;
      const applied = await registerDispatchExpiredResolution({
        recipeId,
        lotNumber: normalizeValue(expiredLot.lotNumber),
        productionId: normalizeValue(expiredLot.productionId),
        qtyKg: Number(expiredLot.availableKg || 0),
        expiryDate: normalizeValue(expiredLot.expiryDate),
        resolutionType: actionType === 'decommissioned' ? 'decommissioned' : 'retail_sale',
        dispatchDate
      });
      if (!applied) return;
      const qtyRequested = Number(line.qtyKg || 0);
      const nextAlloc = allocateDispatchLots(recipeId, qtyRequested, dispatchDate);
      const stillExpired = (Array.isArray(nextAlloc.expiredLots) ? nextAlloc.expiredLots : getDispatchExpiredLots(nextAlloc.allocations, dispatchDate)).length > 0;
      if ((!nextAlloc.hasStock && !nextAlloc.futureLots?.length) || stillExpired) {
        state.dispatchDraft.lines = state.dispatchDraft.lines.filter((_, rowIdx) => rowIdx !== idx);
      }
      if (!state.dispatchDraft.lines.length) {
        state.dispatchDraft.lines.push({ id: makeId('dispatch_row'), recipeId: '', recipeSearch: '', qtyKg: '', allocations: [] });
      }
      await persistRepartoStore();
      renderDispatchCreate(state.dispatchDraft);
      return;
    }
    if (event.target.closest('#dispatchSaveBtn')) {
      // Un guardado a la vez (un segundo clic abría otra confirmación y podía guardar el reparto dos veces).
      if (state.dispatchSaving) return;
      const draft = state.dispatchDraft;
      if (!draft) return;
      draft.dispatchDate = normalizeValue(nodes.dispatchView.querySelector('#dispatchDateInput')?.value) || toIsoDate();
      draft.clientId = normalizeValue(nodes.dispatchView.querySelector('#dispatchClientId')?.value);
      draft.clientName = normalizeValue(nodes.dispatchView.querySelector('#dispatchClientInput')?.value);
      draft.vehicleId = normalizeValue(nodes.dispatchView.querySelector('#dispatchVehicleSelect')?.value);
      draft.clientAddress = normalizeValue(nodes.dispatchView.querySelector('#dispatchClientAddressInput')?.value);
      draft.clientCity = normalizeValue(nodes.dispatchView.querySelector('#dispatchClientCityInput')?.value);
      draft.clientProvince = normalizeValue(ljSelectValue(nodes.dispatchView.querySelector('#dispatchClientProvinceInput'))) || 'Santa Fe';
      draft.clientCountry = normalizeValue(nodes.dispatchView.querySelector('#dispatchClientCountryInput')?.value) || 'Argentina';
      draft.managers = [...nodes.dispatchView.querySelectorAll('sl-checkbox[data-dispatch-manager]')].filter((n) => n.checked).map((n) => normalizeValue(n.dataset.dispatchManager || n.value)).filter(Boolean);
      draft.comments = [...nodes.dispatchView.querySelectorAll('[data-dispatch-comment]')].map((n) => normalizeValue(n.value)).filter(Boolean);
      draft.proofs = Array.isArray(draft.proofs) ? draft.proofs.filter((item) => normalizeValue(item?.url)) : [];
      if (!draft.clientId) {
        await openIosSwal({ title: 'Cliente requerido', html: '<p>Seleccioná o creá un cliente.</p>', icon: 'warning' });
        return;
      }
      if (!draft.vehicleId) {
        await openIosSwal({ title: 'Vehículo requerido', html: '<p>Seleccioná o creá una UTA/URA.</p>', icon: 'warning' });
        return;
      }
      if (!draft.managers.length) {
        await openIosSwal({ title: 'Responsable requerido', html: '<p>Seleccioná al menos un responsable.</p>', icon: 'warning' });
        return;
      }
      if (!draft.lines.some((line) => normalizeValue(line.recipeId) && Number(line.qtyKg || 0) > 0)) {
        await openIosSwal({ title: 'Sin productos', html: '<p>Agregá al menos un producto para repartir.</p>', icon: 'warning' });
        return;
      }
      const normalizedProducts = [];
      for (const line of draft.lines) {
        const recipeId = normalizeValue(line.recipeId);
        const qtyKg = Number(line.qtyKg || 0);
        if (!recipeId) {
          await openIosSwal({ title: 'Producto incompleto', html: '<p>Seleccioná un producto válido en todas las filas cargadas.</p>', icon: 'warning' });
          return;
        }
        if (qtyKg <= 0) {
          await openIosSwal({ title: 'Cantidad inválida', html: '<p>Completá kilos mayores a 0 para cada fila.</p>', icon: 'warning' });
          return;
        }
        const recipe = safeObject(state.recetas[recipeId]);
        const allocated = allocateDispatchLots(recipeId, qtyKg, draft.dispatchDate);
        const expiredForDate = Array.isArray(allocated.expiredLots) ? allocated.expiredLots : getDispatchExpiredLots(allocated.allocations, draft.dispatchDate);
        if (!allocated.hasStock && expiredForDate.length) {
          await openIosSwal({
            title: 'Lote vencido detectado',
            html: `<p>${escapeHtml(capitalize(recipe.title || 'Receta'))} tiene lote vencido para la fecha ${escapeHtml(formatIsoEs(draft.dispatchDate || ''))}.</p><small>Resolvé la fila en rojo (Venta en Sucursal/Decomisado) o cambiá la fecha de reparto.</small>`,
            icon: 'warning'
          });
          return;
        }
        if (allocated.futureLots?.length && !allocated.hasStock) {
          const nextDate = normalizeValue(allocated.nextAvailableDate);
          const windows = allocated.futureLots.slice(0, 4).map((lot) => `<li><strong>${escapeHtml(lot.lotNumber || '-')}</strong>: ${escapeHtml(getDispatchLotWindowLabel(lot))} - ${Number(lot.availableKg || 0).toFixed(2)} kg</li>`).join('');
          await openIosSwal({
            title: 'Stock fuera de fecha',
            html: `<p>${escapeHtml(capitalize(recipe.title || 'Receta'))} tiene stock, pero no se puede repartir el ${escapeHtml(formatIsoEs(draft.dispatchDate || ''))} porque todavia no estaba elaborado.</p>${nextDate ? `<p>Podes repartir desde <strong>${escapeHtml(formatIsoEs(nextDate))}</strong> o cambiar la fecha con el calendario.</p>` : ''}<ul class="text-start">${windows}</ul>`,
            icon: 'warning'
          });
          return;
        }
        if (!allocated.hasStock) {
          await openIosSwal({ title: 'Stock insuficiente', html: `<p>${escapeHtml(capitalize(recipe.title || 'Receta'))}: faltan ${allocated.missingKg.toFixed(2)} kg.</p>`, icon: 'warning' });
          return;
        }
        normalizedProducts.push({
          recipeId,
          recipeTitle: normalizeValue(recipe.title),
          recipeImageUrl: normalizeValue(recipe.imageUrl),
          qtyKg: Number(qtyKg.toFixed(3)),
          allocations: allocated.allocations
        });
      }
      const selectedClient = getDispatchClient(draft.clientId);
      const selectedVehicle = getDispatchVehicle(draft.vehicleId);
      const managerSummary = draft.managers.map((token) => {
        const manager = getManagerDisplay(token);
        return `${escapeHtml(manager.name)} (${escapeHtml(manager.role)})`;
      }).join('<br>');
      const productsSummaryRows = normalizedProducts.map((item) => `<li><strong>${escapeHtml(item.recipeTitle || 'Producto')}</strong>: ${escapeHtml(getDispatchProductSummaryLabel(item))}</li>`).join('');
      const confirmSaveDispatch = await openIosSwal({
        title: 'Confirmar reparto final',
        html: `<div class="text-start produccion-confirm-summary produccion-confirm-card"><div class="produccion-confirm-head"><span class="produccion-confirm-icon"><sl-icon name="truck"></sl-icon></span><div><p class="produccion-confirm-kicker">Validación final</p><p class="produccion-confirm-note">Se descontará stock de productos al guardar el reparto.</p></div></div><p><strong><sl-icon name="calendar-event"></sl-icon> Fecha:</strong> <span>${escapeHtml(formatIsoEs(draft.dispatchDate || ''))}</span></p><p><strong><i class="fa-solid fa-user"></i> Cliente:</strong> <span>${escapeHtml(draft.clientName || selectedClient.name || '-')}</span></p><p><strong><i class="fa-solid fa-truck"></i> UTA/URA:</strong> <span>${escapeHtml(formatDispatchVehicleLabel(selectedVehicle))}</span></p><p><strong><sl-icon name="people"></sl-icon> Responsables:</strong><br>${managerSummary || '-'}</p><p><strong><sl-icon name="box-seam"></sl-icon> Productos:</strong></p><ul>${productsSummaryRows}</ul></div>`,
        showCancelButton: true,
        confirmButtonText: 'Guardar reparto',
        cancelButtonText: 'Cancelar',
        customClass: { popup: 'produccion-confirm-alert', confirmButton: 'success', cancelButton: 'secondary' }
      });
      if (!confirmSaveDispatch.isConfirmed || state.dispatchSaving) return;
      state.dispatchSaving = true;
      Swal.fire({
        title: 'Guardando reparto...',
        html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Guardando reparto"></sl-spinner></div>',
        allowOutsideClick: false,
        showConfirmButton: false,
        customClass: {
          popup: 'ios-alert produccion-loading-alert',
          title: 'ios-alert-title',
          htmlContainer: 'ios-alert-text'
        }
      });
      // Copia de lo que se toca en memoria: si el guardado falla se vuelve atrás. Antes el reparto fallido quedaba en
      // memoria y lo escribía el siguiente guardado de Reparto (y al reintentar se descontaba dos veces).
      const rollbackDayToken = formatIsoToDmyCompact(draft.dispatchDate);
      const rollbackSeq = state.reparto.sequenceByDate?.[rollbackDayToken];
      const rollbackIndex = normalizedProducts.reduce((acc, product) => {
        const id = normalizeValue(product.recipeId);
        if (id && !(id in acc)) acc[id] = state.reparto.productIndex?.[id] ? deepClone(state.reparto.productIndex[id]) : undefined;
        return acc;
      }, {});
      let rollbackRepartoId = '';
      try {
      const dayToken = formatIsoToDmyCompact(draft.dispatchDate);
      const seq = Number(state.reparto.sequenceByDate?.[dayToken] || 0) + 1;
      state.reparto.sequenceByDate[dayToken] = seq;
      const code = `REP-LJ-${dayToken}-${String(seq).padStart(3, '0')}`;
      const repartoId = makeId('reparto');
      rollbackRepartoId = repartoId;
      state.reparto.registros[repartoId] = {
        id: repartoId,
        code,
        dispatchDate: draft.dispatchDate,
        clientId: draft.clientId,
        vehicleId: draft.vehicleId,
        managers: draft.managers,
        managerProfiles: draft.managers.map((token) => {
          const manager = getManagerDisplay(token);
          return { id: token, name: manager.name, role: manager.role };
        }),
        comments: draft.comments,
        proofs: draft.proofs,
        clientSnapshot: {
          id: draft.clientId,
          name: draft.clientName,
          doc: normalizeValue(getDispatchClient(draft.clientId)?.doc),
          address: draft.clientAddress,
          city: draft.clientCity,
          province: draft.clientProvince,
          country: draft.clientCountry
        },
        products: normalizedProducts,
        createdAt: nowTs(),
        createdBy: getCurrentUserLabel()
      };
      normalizedProducts.forEach((product) => {
        appendRecipeMovement(product.recipeId, {
          id: `egr_${repartoId}_${product.recipeId}`,
          type: 'egreso',
          qtyKg: Number(product.qtyKg || 0),
          at: nowTs(),
          sourceId: repartoId,
          sourceCode: code,
          label: 'Reparto guardado',
          date: draft.dispatchDate
        });
      });
      // Sin carrera contra un reloj de 10 s: si «vencía» se avisaba error mientras el guardado seguía y terminaba
      // igual, y el reintento duplicaba el reparto.
      await persistRepartoStore();
      state.dispatchDraft = null;
      renderDispatchMain();
      Swal.close();
      await openIosSwal({ title: 'Reparto guardado', html: `<p>Código generado: <strong>${escapeHtml(code)}</strong></p>`, icon: 'success' });
      } catch (error) {
        console.error('[Producción] Falló al guardar el reparto:', error);
        if (rollbackRepartoId) delete state.reparto.registros[rollbackRepartoId];
        if (rollbackSeq === undefined) delete state.reparto.sequenceByDate[rollbackDayToken];
        else state.reparto.sequenceByDate[rollbackDayToken] = rollbackSeq;
        Object.entries(rollbackIndex).forEach(([id, entry]) => {
          if (entry === undefined) delete state.reparto.productIndex[id];
          else state.reparto.productIndex[id] = entry;
        });
        Swal.close();
        await openIosSwal({ title: 'No se pudo guardar', html: `<p>Ocurrió un error al guardar el reparto. Intentá nuevamente.</p>${error?.message ? `<p class="text-muted" style="font-size:.85rem"><strong>Detalle:</strong> ${escapeHtml(error.message)}</p>` : ''}`, icon: 'error' });
      } finally {
        state.dispatchSaving = false;
      }
      return;
    }
    if (event.target.closest('#produccionDispatchApplyBtn')) {
      state.dispatchSearch = normalizeValue(nodes.dispatchView.querySelector('#produccionDispatchSearch')?.value);
      state.dispatchRange = normalizeValue(state.dispatchRange || nodes.dispatchView.querySelector('#produccionDispatchRange')?.value);
      state.dispatchPage = 1;
      renderDispatchHistoryTable();
      nodes.dispatchView.querySelector('#produccionDispatchClearBtn')?.classList.toggle('d-none', !(state.dispatchRange || state.dispatchSearch));
      return;
    }
    if (event.target.closest('#produccionDispatchClearBtn')) {
      state.dispatchSearch = '';
      state.dispatchRange = '';
      const rangeInput = nodes.dispatchView.querySelector('#produccionDispatchRange');
      if (rangeInput) rangeInput.value = '';
      const searchInput = nodes.dispatchView.querySelector('#produccionDispatchSearch');
      if (searchInput) searchInput.value = '';
      state.dispatchPage = 1;
      renderDispatchMain();
      return;
    }
    if (event.target.closest('#produccionDispatchPrintBtn')) {
      const rows = getDispatchRows();
      if (!rows.length) {
        await openIosSwal({ title: 'Sin datos', html: '<p>No hay repartos para imprimir.</p>', icon: 'info' });
        return;
      }
      const askDetail = await openIosSwal({
        title: 'Incluir Desglose',
        html: '<p>¿Querés incluir los datos colapsados de Repartos donde ves el detalle de productos?</p>',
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
      if (!askDetail.isConfirmed && !askDetail.isDenied) return;
      const includeDetail = askDetail.isConfirmed;
      const win = window.open('', '_blank', 'width=1280,height=920');
      if (!win) return;
      win.document.write('<html><head><title>Cargando impresión...</title></head><body style="font-family:Inter,Arial,sans-serif;padding:16px;color:#223457;">Preparando impresión de repartos...</body></html>');
      win.document.close();
      const imageUrls = rows.flatMap((row) => {
        const products = Array.isArray(row.products) ? row.products : [];
        return products.map((item) => sanitizeImageUrl(item.recipeImageUrl || state.recetas?.[item.recipeId]?.imageUrl)).filter(Boolean);
      });
      await preloadPrintImages(imageUrls);
      const body = rows.flatMap((row, index) => {
        const client = { ...getDispatchClient(row.clientId), ...safeObject(row.clientSnapshot) };
        const products = Array.isArray(row.products) ? row.products : [];
        const expiries = [...new Set(products.flatMap((item) => (Array.isArray(item.allocations) ? item.allocations : []).map((l) => normalizeValue(l.expiryDate)).filter(Boolean)))];
        const expiryLabel = expiries.length === 1 ? formatIsoEs(expiries[0]) : (expiries.length ? 'Ver detalle' : '-');
        const locationText = getDispatchLocationLabel(row, client);
        const { groups, standalone } = getDispatchGroupedProducts(row);
        const repartoHead = `<tr class="is-dispatch-head-row"><td colspan="6"><div class="dispatch-print-head"><span class="dispatch-print-truck"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true"><path d="M0 3.5A1.5 1.5 0 0 1 1.5 2h9A1.5 1.5 0 0 1 12 3.5V5h1.02a1.5 1.5 0 0 1 1.17.563l1.481 1.85a1.5 1.5 0 0 1 .329.938V10.5a1.5 1.5 0 0 1-1.5 1.5H14a2 2 0 1 1-4 0H5a2 2 0 1 1-3.998-.085A1.5 1.5 0 0 1 0 10.5zm1.294 7.456A2 2 0 0 1 4.732 11h5.536a2 2 0 0 1 .732-.732V3.5a.5.5 0 0 0-.5-.5h-9a.5.5 0 0 0-.5.5v7a.5.5 0 0 0 .294.456M12 10a2 2 0 0 1 1.732 1h.768a.5.5 0 0 0 .5-.5V8.35a.5.5 0 0 0-.11-.312l-1.48-1.85A.5.5 0 0 0 13.02 6H12zm-9 1a1 1 0 1 0 0 2 1 1 0 0 0 0-2m9 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2"/></svg></span><div><h3>${escapeHtml(row.code || '-')}</h3><p>${escapeHtml(locationText)}</p></div></div></td></tr>`;
        const summary = `<tr class="inventario-row-tone ${index % 2 === 0 ? 'is-even-row' : 'is-odd-row'}"><td>${escapeHtml(formatDateTime(row.createdAt))}</td><td>${products.length === 1 ? '1 producto' : `${products.length} productos`}</td><td>${products.map((item) => escapeHtml(getDispatchProductSummaryLabel(item))).join('<br>')}</td><td>${escapeHtml(expiryLabel)}</td><td>${escapeHtml(row.code || '-')}</td><td>${escapeHtml(client.name || '-')}</td></tr>`;
        if (!includeDetail) return [repartoHead, summary];
        const groupedRows = groups.flatMap((group) => {
          const parentRow = `<tr class="dispatch-planilla-parent-row"><td colspan="6"><strong>${escapeHtml(group.label)}</strong></td></tr>`;
          const childRows = group.items.flatMap((item) => {
            const imageUrl = sanitizeImageUrl(item.recipeImageUrl || state.recetas?.[item.recipeId]?.imageUrl);
            const allocations = Array.isArray(item.allocations) && item.allocations.length
              ? item.allocations
              : [{ lotNumber: '-', qtyKg: item.qtyKg, expiryDate: '', productionId: '' }];
            return allocations.map((allocation) => {
              const allocationDisplay = getDispatchAllocationDisplay(item, allocation);
              return `<tr class="is-dispatch-trace-row"><td>↳ <span style="display:inline-flex;align-items:center;gap:8px;">${imageUrl ? `<img src="${(window.ljThumb || String)(escapeHtml(imageUrl))}" style="width:22px;height:22px;border-radius:999px;object-fit:cover;border:1px solid #d7def2;">` : ''}<span>${escapeHtml(item.recipeTitle || '-')}</span></span></td><td>${escapeHtml(allocationDisplay.label)}</td><td>${escapeHtml(allocation.lotNumber || '-')} · ${escapeHtml(allocationDisplay.label)}</td><td>${escapeHtml(formatIsoEs(allocation.expiryDate || '')) || '-'}</td><td>${(normalizeValue(allocation.productionId) || normalizeValue(allocation.traceUrl)) ? 'Trazabilidad' : 'Sin trazabilidad'}</td><td>${escapeHtml(client.name || '-')}</td></tr>`;
            });
          });
          return [parentRow, ...childRows];
        });
        const detailRows = standalone.flatMap((item) => {
          const imageUrl = sanitizeImageUrl(item.recipeImageUrl || state.recetas?.[item.recipeId]?.imageUrl);
          const allocations = Array.isArray(item.allocations) && item.allocations.length
            ? item.allocations
            : [{ lotNumber: '-', qtyKg: item.qtyKg, expiryDate: '', productionId: '' }];
          return allocations.map((allocation) => {
            const allocationDisplay = getDispatchAllocationDisplay(item, allocation);
            return `<tr class="is-dispatch-trace-row"><td>↳ <span style="display:inline-flex;align-items:center;gap:8px;">${imageUrl ? `<img src="${(window.ljThumb || String)(escapeHtml(imageUrl))}" style="width:22px;height:22px;border-radius:999px;object-fit:cover;border:1px solid #d7def2;">` : ''}<span>${escapeHtml(item.recipeTitle || '-')}</span></span></td><td>${escapeHtml(allocationDisplay.label)}</td><td>${escapeHtml(allocation.lotNumber || '-')} · ${escapeHtml(allocationDisplay.label)}</td><td>${escapeHtml(formatIsoEs(allocation.expiryDate || '')) || '-'}</td><td>${(normalizeValue(allocation.productionId) || normalizeValue(allocation.traceUrl)) ? 'Trazabilidad' : 'Sin trazabilidad'}</td><td>${escapeHtml(client.name || '-')}</td></tr>`;
          });
        });
        const locationRow = locationText
          ? `<tr class="is-dispatch-internal-row"><td colspan="6"><svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true" style="vertical-align:-1px;margin-right:6px"><path d="M8.707 1.5a1 1 0 0 0-1.414 0L.646 8.146a.5.5 0 0 0 .708.708L2 8.207V13.5A1.5 1.5 0 0 0 3.5 15h9a1.5 1.5 0 0 0 1.5-1.5V8.207l.646.647a.5.5 0 0 0 .708-.708L13 5.793V2.5a.5.5 0 0 0-.5-.5h-1a.5.5 0 0 0-.5.5v1.293zM13 7.207V13.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V7.207l5-5z"/></svg>${escapeHtml(locationText)}</td></tr>`
          : '';
        return [repartoHead, summary, ...groupedRows, ...detailRows, locationRow].filter(Boolean);
      }).join('');
      win.document.write(`<html><head><title>Repartos</title><style>body{font-family:Inter,Arial,sans-serif;padding:12px;color:#223457}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #d5def2;padding:8px;font-size:11px;vertical-align:top;word-break:break-word}th{background:#eef3ff;font-size:10px;text-transform:uppercase;letter-spacing:.03em}.is-dispatch-head-row td{background:#fff}.dispatch-print-head{display:flex;align-items:center;gap:10px}.dispatch-print-head h3{margin:0;font-size:26px;line-height:1.1;color:#1f2a44}.dispatch-print-head p{margin:2px 0 0;color:#6d7ca3;font-size:18px}.dispatch-print-truck{width:48px;height:48px;border-radius:999px;border:1px solid #d7def2;display:inline-flex;align-items:center;justify-content:center;background:#fff;font-size:24px}.is-dispatch-trace-row td{background:#ffecef;color:#1f2a44}.is-dispatch-internal-row td{background:#fff2e3;color:#1f2a44;font-weight:400;text-align:center}</style></head><body><h2>Salida de Productos</h2><table><thead><tr><th>Fecha</th><th>Productos</th><th>Cantidad</th><th>Vencimiento</th><th>Número de reparto</th><th>Cliente</th></tr></thead><tbody>${body || '<tr><td colspan="6">Sin datos</td></tr>'}</tbody></table></body></html>`);
      win.document.close();
      win.focus();
      await waitPrintAssets(win);
      win.print();
      return;
    }
    if (event.target.closest('#produccionDispatchExcelBtn')) {
      const headers = ['FECHA', 'PRODUCTOS', 'CANTIDAD (KG)', 'LOTE', 'VENCIMIENTO', 'NÚMERO DE REPARTO', 'CLIENTE', 'VEHÍCULO (UTA-URA)', 'CONTROLO'];
      const rows = getDispatchRows().flatMap((row) => {
        const products = Array.isArray(row.products) ? row.products : [];
        const expiries = [...new Set(products.flatMap((item) => (Array.isArray(item.allocations) ? item.allocations : []).map((l) => normalizeValue(l.expiryDate)).filter(Boolean)))];
        const expiryLabel = expiries.length === 1 ? formatIsoEs(expiries[0]) : (expiries.length ? 'Ver detalle' : '-');
        const client = { ...getDispatchClient(row.clientId), ...safeObject(row.clientSnapshot) };
        const vehicle = getDispatchVehicle(row.vehicleId);
        const vehicleLabel = `${vehicle.number || '-'} - ${vehicle.patent || '-'} - ${vehicle.brand || vehicle.type || '-'}`;
        const managerTokens = Array.isArray(row.managers) ? row.managers : [];
        const managerProfiles = Array.isArray(row.managerProfiles) ? row.managerProfiles : [];
        const managerLabel = managerTokens.length
          ? managerTokens.map((token) => {
            const manager = getManagerDisplay(token);
            return `${manager.name} (${manager.role})`;
          }).join(', ')
          : (managerProfiles.length
            ? managerProfiles.map((m) => `${normalizeValue(m.name) || 'Sin responsable'} (${normalizeValue(m.role) || 'Encargado'})`).join(', ')
            : 'Sin responsable (Encargado)');

        const summary = {
          FECHA: formatDateTime(row.createdAt).toUpperCase(),
          PRODUCTOS: `${products.length} ${products.length === 1 ? 'PRODUCTO' : 'PRODUCTOS'}`,
          'CANTIDAD (KG)': products.map((item) => getDispatchProductSummaryLabel(item)).join(' | ').toUpperCase(),
          LOTE: '-',
          VENCIMIENTO: expiryLabel.toUpperCase(),
          'NÚMERO DE REPARTO': (row.code || row.id || '-').toUpperCase(),
          CLIENTE: (client.name || '-').toUpperCase(),
          'VEHÍCULO (UTA-URA)': vehicleLabel.toUpperCase(),
          CONTROLO: managerLabel.toUpperCase()
        };
        const { groups, standalone } = getDispatchGroupedProducts(row);
        const groupedRows = groups.flatMap((group) => {
          const parentRow = {
            FECHA: (group.label || 'PRODUCTO RELACIONADO').toUpperCase(),
            PRODUCTOS: 'RELACIONADO',
            'CANTIDAD (KG)': group.items.map((item) => getDispatchProductSummaryLabel(item)).join(' | ').toUpperCase(),
            LOTE: '-',
            VENCIMIENTO: '',
            'NÚMERO DE REPARTO': 'GRUPO',
            CLIENTE: (client.name || '-').toUpperCase(),
            'VEHÍCULO (UTA-URA)': vehicleLabel.toUpperCase(),
            CONTROLO: managerLabel.toUpperCase(),
            __tone: 'group_parent'
          };
          const children = group.items.flatMap((item) => {
            const allocations = Array.isArray(item.allocations) && item.allocations.length
              ? item.allocations
              : [{ lotNumber: '-', qtyKg: item.qtyKg, expiryDate: '', productionId: '' }];
            return allocations.map((allocation) => {
              const allocationDisplay = getDispatchAllocationDisplay(item, allocation);
              return {
                FECHA: `↳ ${(item.recipeTitle || '-').toUpperCase()}`,
                PRODUCTOS: (allocationDisplay.label).toUpperCase(),
                'CANTIDAD (KG)': (allocationDisplay.label).toUpperCase(),
                LOTE: (allocation.lotNumber || '-').toUpperCase(),
                VENCIMIENTO: (formatIsoEs(allocation.expiryDate || '') || '-').toUpperCase(),
                'NÚMERO DE REPARTO': ((normalizeValue(allocation.productionId) || normalizeValue(allocation.traceUrl)) ? 'TRAZABILIDAD' : 'SIN TRAZABILIDAD'),
                CLIENTE: (client.name || '-').toUpperCase(),
                'VEHÍCULO (UTA-URA)': vehicleLabel.toUpperCase(),
                CONTROLO: managerLabel.toUpperCase(),
                __tone: 'trace'
              };
            });
          });
          return [parentRow, ...children];
        });
        const detailRows = standalone.flatMap((item) => {
          const allocations = Array.isArray(item.allocations) && item.allocations.length
            ? item.allocations
            : [{ lotNumber: '-', qtyKg: item.qtyKg, expiryDate: '', productionId: '' }];
          return allocations.map((allocation) => {
            const allocationDisplay = getDispatchAllocationDisplay(item, allocation);
            return {
              FECHA: `↳ ${(item.recipeTitle || '-').toUpperCase()}`,
              PRODUCTOS: (allocationDisplay.label).toUpperCase(),
              'CANTIDAD (KG)': (allocationDisplay.label).toUpperCase(),
              LOTE: (allocation.lotNumber || '-').toUpperCase(),
              VENCIMIENTO: (formatIsoEs(allocation.expiryDate || '') || '-').toUpperCase(),
              'NÚMERO DE REPARTO': ((normalizeValue(allocation.productionId) || normalizeValue(allocation.traceUrl)) ? 'TRAZABILIDAD' : 'SIN TRAZABILIDAD'),
              CLIENTE: (client.name || '-').toUpperCase(),
              'VEHÍCULO (UTA-URA)': vehicleLabel.toUpperCase(),
              CONTROLO: managerLabel.toUpperCase(),
              __tone: 'trace'
            };
          });
        });
        const locationLabel = getDispatchLocationLabel(row, client);
        const locationRow = locationLabel
          ? [{
            FECHA: `↳ USO INTERNO · ${locationLabel.toUpperCase()}`,
            PRODUCTOS: '',
            'CANTIDAD (KG)': '',
            LOTE: '',
            VENCIMIENTO: '',
            'NÚMERO DE REPARTO': '',
            CLIENTE: '',
            'VEHÍCULO (UTA-URA)': '',
            CONTROLO: '',
            __tone: 'internal_use',
            __mergeAcross: true
          }]
          : [];
        return [summary, ...groupedRows, ...detailRows, ...locationRow];
      });
      if (!rows.length) {
        await openIosSwal({ title: 'Sin datos', html: '<p>No hay repartos para exportar.</p>', icon: 'info' });
        return;
      }
      await exportStyledExcel({ fileName: `repartos_periodo_${Date.now()}.xlsx`, sheetName: 'Repartos', headers, rows });
      return;
    }
    if (event.target.closest('#produccionDispatchMassBtn')) {
      await openMassDispatchPlanillasByPeriod();
      return;
    }
    if (event.target.closest('#produccionDispatchAssalBtn')) {
      await openAssalExportByPeriod();
      return;
    }
    if (event.target.closest('#produccionDispatchExpandBtn')) {
      const rows = getDispatchRows();
      await openIosSwal({
        ljModal: true,
        title: 'Salida de Productos · Vista ampliada',
        width: '92vw',
        html: '<div id="dispatchExpandedWrap"></div>',
        confirmButtonText: 'Cerrar',
        didOpen: (popup) => {
          const pageSize = 8;
          let expandedPage = 1;
          const renderExpanded = () => {
            const pages = Math.max(1, Math.ceil(rows.length / pageSize));
            expandedPage = Math.min(Math.max(1, expandedPage), pages);
            const start = (expandedPage - 1) * pageSize;
            const slice = rows.slice(start, start + pageSize);
            const canCollapseRows = slice.some((row) => state.dispatchCollapse[row.id] === false);
            const canExpandRows = slice.some((row) => state.dispatchCollapse[row.id] !== false);
            const body = slice.map((row, index) => {
              const products = Array.isArray(row.products) ? row.products : [];
              const kg = products.reduce((acc, p) => acc + Number(p.qtyKg || 0), 0);
              const expiries = [...new Set(products.flatMap((item) => (Array.isArray(item.allocations) ? item.allocations : []).map((l) => normalizeValue(l.expiryDate)).filter(Boolean)))];
              const expiryLabel = expiries.length === 1 ? formatIsoEs(expiries[0]) : (expiries.length ? 'Ver detalle' : '-');
              const client = { ...getDispatchClient(row.clientId), ...safeObject(row.clientSnapshot) };
              const collapsed = state.dispatchCollapse[row.id] !== false;
              const { groups, standalone } = getDispatchGroupedProducts(row);
              const detail = !collapsed ? [
                ...groups.flatMap((group) => {
                  const parentRow = `<tr class="inventario-dispatch-group-row"><td colspan="8">${escapeHtml(group.label || 'Producto relacionado')}</td></tr>`;
                  const childRows = group.items.flatMap((item) => {
                    const allocations = Array.isArray(item.allocations) && item.allocations.length ? item.allocations : [{ lotNumber: '-', qtyKg: item.qtyKg, expiryDate: '', productionId: '' }];
                    return allocations.map((allocation) => {
                      const traceBtn = normalizeValue(allocation.productionId)
                        ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-trace="${escapeHtml(allocation.productionId)}"><img slot="prefix" src="./IMG/family-tree-icon-no-bg.svg" alt="" style="width:14px;height:14px"><span>Trazabilidad</span></sl-button>`
                        : '<span class="inventario-internal-no-trace">Sin trazabilidad</span>';
                      const imageUrl = sanitizeImageUrl(item.recipeImageUrl || state.recetas?.[item.recipeId]?.imageUrl);
                      const allocationDisplay = getDispatchAllocationDisplay(item, allocation);
                      return `<tr class="inventario-trace-row"><td><div class="inventario-trace-main"><img src="./IMG/Octicons-git-merge.svg" alt="merge" class="inventario-trace-icon"><span class="inventario-trace-avatar">${imageUrl ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-produccion-thumb" src="${(window.ljThumb || String)(escapeHtml(imageUrl))}" alt="${escapeHtml(item.recipeTitle)}">` : '<i class="fa-solid fa-drumstick-bite"></i>'}</span><span class="inventario-trace-label">${escapeHtml(item.recipeTitle || '-')} ${escapeHtml(allocationDisplay.label)}</span></div></td><td>${escapeHtml(allocationDisplay.label)}</td><td>${escapeHtml(allocation.lotNumber || '-')} · ${escapeHtml(allocationDisplay.label)}</td><td>${escapeHtml(formatIsoEs(allocation.expiryDate || '')) || '-'}</td><td>${traceBtn}</td><td>${escapeHtml(client.name || '-')}</td><td>-</td><td>-</td></tr>`;
                    });
                  });
                  return [parentRow, ...childRows];
                }),
                ...standalone.flatMap((item) => {
                  const allocations = Array.isArray(item.allocations) && item.allocations.length ? item.allocations : [{ lotNumber: '-', qtyKg: item.qtyKg, expiryDate: '', productionId: '' }];
                  return allocations.map((allocation) => {
                    const traceBtn = normalizeValue(allocation.productionId)
                      ? `<sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-prod-trace="${escapeHtml(allocation.productionId)}"><img slot="prefix" src="./IMG/family-tree-icon-no-bg.svg" alt="" style="width:14px;height:14px"><span>Trazabilidad</span></sl-button>`
                      : '<span class="inventario-internal-no-trace">Sin trazabilidad</span>';
                    const imageUrl = sanitizeImageUrl(item.recipeImageUrl || state.recetas?.[item.recipeId]?.imageUrl);
                    const allocationDisplay = getDispatchAllocationDisplay(item, allocation);
                    return `<tr class="inventario-trace-row"><td><div class="inventario-trace-main"><img src="./IMG/Octicons-git-merge.svg" alt="merge" class="inventario-trace-icon"><span class="inventario-trace-avatar">${imageUrl ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-produccion-thumb" src="${(window.ljThumb || String)(escapeHtml(imageUrl))}" alt="${escapeHtml(item.recipeTitle)}">` : '<i class="fa-solid fa-drumstick-bite"></i>'}</span><span class="inventario-trace-label">${escapeHtml(item.recipeTitle || '-')} ${escapeHtml(allocationDisplay.label)}</span></div></td><td>${escapeHtml(allocationDisplay.label)}</td><td>${escapeHtml(allocation.lotNumber || '-')} · ${escapeHtml(allocationDisplay.label)}</td><td>${escapeHtml(formatIsoEs(allocation.expiryDate || '')) || '-'}</td><td>${traceBtn}</td><td>${escapeHtml(client.name || '-')}</td><td>-</td><td>-</td></tr>`;
                  });
                })
              ].join('') : '';
              const locationLabel = getDispatchLocationLabel(row, client);
              const locationRow = !collapsed && locationLabel
                ? `<tr class="inventario-internal-use-row"><td colspan="8"><i class="fa-solid fa-house"></i> ${escapeHtml(locationLabel)}</td></tr>`
                : '';
              return `<tr class="inventario-row-tone ${index % 2 === 0 ? 'is-even-row' : 'is-odd-row'}"><td><div class="d-flex align-items-center gap-2">${products.length ? `<sl-button size="small" variant="default" type="button" class="lj-icon-btn inventario-threshold-btn" data-dispatch-expanded-collapse="${escapeHtml(row.id)}"><i class="fa-solid ${collapsed ? 'fa-expand' : 'fa-compress'}"></i></sl-button>` : ''}<span>${escapeHtml(formatDateTime(row.createdAt))}</span></div></td><td>${products.length === 1 ? '1 producto' : `${products.length} productos`}</td><td>${products.map((item) => escapeHtml(getDispatchProductSummaryLabel(item))).join('<br>')}</td><td>${escapeHtml(expiryLabel)}</td><td>${escapeHtml(row.code || '-')}</td><td>${escapeHtml(client.name || '-')}</td><td><sl-button size="small" variant="default" type="button" class="inventario-threshold-btn" data-dispatch-planilla="${escapeHtml(row.id)}"><i slot="prefix" class="fa-regular fa-file-lines"></i><span>Planilla</span></sl-button></td><td><sl-button size="small" variant="default" type="button" class="lj-icon-btn is-danger inventario-threshold-btn" data-dispatch-delete="${escapeHtml(row.id)}" title="Eliminar" aria-label="Eliminar"><i class="fa-solid fa-trash"></i></sl-button></td></tr>${detail}${locationRow}`;
            }).join('') || '<tr><td colspan="8">Sin datos.</td></tr>';
            popup.querySelector('#dispatchExpandedWrap').innerHTML = `<div class="inventario-print-row mb-2 inventario-trace-toolbar toolbar-scroll-x"><sl-button variant="default" type="button" class="inventario-threshold-btn" data-dispatch-expanded-collapse-all ${canCollapseRows ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-compress"></i><span>Colapsar</span></sl-button><sl-button variant="default" type="button" class="inventario-threshold-btn" data-dispatch-expanded-expand-all ${canExpandRows ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-expand"></i><span>Descolapsar</span></sl-button></div><div class="table-responsive inventario-table-compact-wrap"><table class="table recipe-table inventario-table-compact mb-0 produccion-dispatch-table-center"><thead><tr><th>Fecha de reparto</th><th>Productos</th><th>Cantidad</th><th>Vencimiento</th><th>Número de reparto</th><th>Cliente</th><th>Planilla</th><th>Acciones</th></tr></thead><tbody>${body}</tbody></table></div><div class="inventario-pagination enhanced"><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-dispatch-expanded-page="prev" ${expandedPage <= 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></sl-button><span>Página ${expandedPage} de ${pages}</span><sl-button variant="default" type="button" class="lj-icon-btn inventario-threshold-btn inventario-page-btn" data-dispatch-expanded-page="next" ${expandedPage >= pages ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></sl-button></div>`;
            prepareThumbLoaders('.js-produccion-thumb');
          };
          renderExpanded();
          popup.addEventListener('click', async (expandedEvent) => {
            const toggleBtn = expandedEvent.target.closest('[data-dispatch-expanded-collapse]');
            if (toggleBtn) {
              const id = toggleBtn.dataset.dispatchExpandedCollapse;
              const collapsed = state.dispatchCollapse[id] !== false;
              state.dispatchCollapse[id] = collapsed ? false : true;
              renderExpanded();
              renderDispatchHistoryTable();
              return;
            }
            if (expandedEvent.target.closest('[data-dispatch-expanded-collapse-all]')) {
              rows.forEach((row) => { state.dispatchCollapse[row.id] = true; });
              renderExpanded();
              renderDispatchHistoryTable();
              return;
            }
            if (expandedEvent.target.closest('[data-dispatch-expanded-expand-all]')) {
              rows.forEach((row) => { state.dispatchCollapse[row.id] = false; });
              renderExpanded();
              renderDispatchHistoryTable();
              return;
            }
            const pageBtn = expandedEvent.target.closest('[data-dispatch-expanded-page]');
            if (pageBtn) {
              expandedPage += pageBtn.dataset.dispatchExpandedPage === 'next' ? 1 : -1;
              renderExpanded();
              return;
            }
            const traceBtn = expandedEvent.target.closest('[data-prod-trace]');
            if (traceBtn) {
              const reg = await ensureRegistroDetail(traceBtn.dataset.prodTrace);
              if (reg) await openTraceability(reg);
              return;
            }
            const dispatchPlanillaBtn = expandedEvent.target.closest('[data-dispatch-planilla]');
            if (dispatchPlanillaBtn) {
              const dispatchRow = getDispatchRecordById(dispatchPlanillaBtn.dataset.dispatchPlanilla);
              if (dispatchRow.id) await openDispatchPlanilla(dispatchRow);
              return;
            }
            const dispatchDeleteBtn = expandedEvent.target.closest('[data-dispatch-delete]');
            if (dispatchDeleteBtn) {
              const dispatchRow = getDispatchRecordById(dispatchDeleteBtn.dataset.dispatchDelete);
              if (dispatchRow.id) await deleteDispatchRecord(dispatchRow);
            }
          });
        }
      });
      return;
    }
    const collapseBtn = event.target.closest('[data-dispatch-collapse]');
    if (collapseBtn) {
      const id = collapseBtn.dataset.dispatchCollapse;
      const collapsed = state.dispatchCollapse[id] !== false;
      state.dispatchCollapse[id] = collapsed ? false : true;
      renderDispatchHistoryTable();
      return;
    }
    const pageBtn = event.target.closest('[data-dispatch-page]');
    if (pageBtn) {
      state.dispatchPage += pageBtn.dataset.dispatchPage === 'next' ? 1 : -1;
      renderDispatchHistoryTable();
      return;
    }
    if (event.target.closest('#inventarioGlobalCollapseAllRowsBtn')) {
      getDispatchRows().forEach((row) => { state.dispatchCollapse[row.id] = true; });
      renderDispatchHistoryTable();
      return;
    }
    if (event.target.closest('#inventarioGlobalExpandAllRowsBtn')) {
      getDispatchRows().forEach((row) => { state.dispatchCollapse[row.id] = false; });
      renderDispatchHistoryTable();
      return;
    }
    const traceBtn = event.target.closest('[data-prod-trace]');
    if (traceBtn) {
      const reg = await ensureRegistroDetail(traceBtn.dataset.prodTrace);
      if (reg) await openTraceability(reg);
      return;
    }
    const dispatchPlanillaBtn = event.target.closest('[data-dispatch-planilla]');
    if (dispatchPlanillaBtn) {
      const dispatchRow = getDispatchRecordById(dispatchPlanillaBtn.dataset.dispatchPlanilla);
      if (dispatchRow.id) await openDispatchPlanilla(dispatchRow);
      return;
    }
    const dispatchDeleteBtn = event.target.closest('[data-dispatch-delete]');
    if (dispatchDeleteBtn) {
      const dispatchRow = getDispatchRecordById(dispatchDeleteBtn.dataset.dispatchDelete);
      if (dispatchRow.id) await deleteDispatchRecord(dispatchRow);
      return;
    }
  });

  nodes.dispatchView?.addEventListener('change', async (event) => {
    const xlsxInput = event.target.closest('#dispatchXlsxFileInput');
    if (xlsxInput && state.dispatchXlsxDraft) {
      const file = xlsxInput.files?.[0];
      if (!file) return;
      if (hasDispatchXlsxDraftChanges(state.dispatchXlsxDraft)) {
        const overwrite = await openIosSwal({
          title: 'Tabla XLS/XLSX ya cargada',
          html: '<p>Ya tenés una tabla cargada. Si importás otro archivo se sobreescribirá la vista actual.</p>',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonText: 'Cargar',
          cancelButtonText: 'Cancelar'
        });
        if (!overwrite.isConfirmed) {
          xlsxInput.value = '';
          return;
        }
      }
      try {
        const parsed = await parseDispatchXlsxWorkbook(file);
        state.dispatchXlsxDraft.rows = parsed.rows;
        state.dispatchXlsxDraft.uploadedFileName = file.name;
        state.dispatchXlsxPage = 1;
        state.dispatchXlsxFilter = 'all';
        state.dispatchXlsxDraft.uploadedAt = nowTs();
        state.dispatchXlsxUploadInProgress = true;
        renderDispatchXlsxCreate(state.dispatchXlsxDraft);
        uploadImageToStorage(file, 'reparto/xlsx').then(async (uploadedFileUrl) => {
          appendDispatchXlsxHistory({
            fileName: file.name,
            fileUrl: uploadedFileUrl,
            mimeType: file.type,
            sizeBytes: file.size,
            createdAt: state.dispatchXlsxDraft.uploadedAt
          });
          await persistRepartoStore();
        }).catch(async () => {
          await openIosSwal({ title: 'Carga parcial completada', html: '<p>Se cargó la tabla, pero falló la subida del archivo al historial.</p>', icon: 'warning' });
        }).finally(() => {
          state.dispatchXlsxUploadInProgress = false;
          if (state.dispatchXlsxMode && state.dispatchXlsxDraft) renderDispatchXlsxCreate(state.dispatchXlsxDraft);
        });
      } catch (error) {
        state.dispatchXlsxUploadInProgress = false;
        const code = normalizeValue(error?.message);
        const detail = code === 'headers_missing'
          ? 'No encontramos encabezados válidos (Nomb.Cli, Nro.Comprob, Fech.Emision, Det.Reng, Cantidad).'
          : 'No se pudo procesar el archivo. Verificá que sea XLS/XLSX válido.';
        await openIosSwal({ title: 'Error al procesar Excel', html: `<p>${detail}</p>`, icon: 'error' });
      }
      return;
    }
    const xlsxToggle = event.target.closest('[data-dispatch-xlsx-row-enabled]');
    if (xlsxToggle && state.dispatchXlsxDraft) {
      const rowId = normalizeValue(xlsxToggle.dataset.dispatchXlsxRowEnabled);
      const row = (Array.isArray(state.dispatchXlsxDraft.rows) ? state.dispatchXlsxDraft.rows : []).find((item) => item.id === rowId);
      if (!row) return;
      row.disabled = !xlsxToggle.checked;
      const key = normalizeDispatchXlsxProductKey(row.sourceProduct);
      const cfg = getDispatchXlsxConfig();
      if (row.disabled) {
        const ask = await openIosSwal({
          title: 'Deshabilitar producto',
          html: '<p>¿Deseás desactivarlo solo en esta fila o guardar la preferencia para este producto y futuras importaciones?</p>',
          showCancelButton: true,
          showDenyButton: true,
          confirmButtonText: 'Solo esta fila',
          denyButtonText: 'Guardar preferencia',
          cancelButtonText: 'Cancelar',
          customClass: { popup: 'dispatch-xlsx-disable-alert' }
        });
        if (!ask.isConfirmed && !ask.isDenied) {
          row.disabled = false;
          renderDispatchXlsxCreate(state.dispatchXlsxDraft);
          return;
        }
        if (ask.isDenied) cfg.disabledProducts[key] = true;
      } else {
        delete cfg.disabledProducts[key];
      }
      await persistRepartoStore();
      renderDispatchXlsxCreate(state.dispatchXlsxDraft);
      return;
    }
    const xlsxManagerCheck = event.target.closest('[data-dispatch-xlsx-manager]');
    if (xlsxManagerCheck && state.dispatchXlsxDraft) {
      state.dispatchXlsxDraft.managers = [...nodes.dispatchView.querySelectorAll('sl-checkbox[data-dispatch-xlsx-manager]')].filter((n) => n.checked)
        .map((n) => normalizeValue(n.dataset.dispatchXlsxManager || n.value))
        .filter(Boolean);
      return;
    }
    const xlsxDateInput = event.target.closest('[data-dispatch-xlsx-date]');
    if (xlsxDateInput && state.dispatchXlsxDraft) {
      const rowId = normalizeValue(xlsxDateInput.dataset.dispatchXlsxDate);
      const row = (Array.isArray(state.dispatchXlsxDraft.rows) ? state.dispatchXlsxDraft.rows : []).find((item) => normalizeValue(item.id) === rowId);
      if (!row) return;
      row.invoiceDate = normalizeDispatchDateToken(xlsxDateInput.value) || toIsoDate();
      recomputeDispatchXlsxDraftRows(state.dispatchXlsxDraft);
      renderDispatchXlsxCreate(state.dispatchXlsxDraft);
      return;
    }
    if (!state.dispatchCreateMode || !state.dispatchDraft) return;
    if (event.target.matches('#dispatchDateInput')) {
      state.dispatchDraft.dispatchDate = normalizeValue(event.target.value) || toIsoDate();
      renderDispatchCreate(state.dispatchDraft);
      return;
    }
    const proofInput = event.target.closest('[data-dispatch-proof-file]');
    if (proofInput) {
      const idx = Number(proofInput.dataset.dispatchProofFile);
      const file = proofInput.files?.[0];
      if (!file) return;
      const validType = [...ALLOWED_UPLOAD_TYPES, 'application/pdf'].includes(file.type);
      if (!validType) {
        await openIosSwal({ title: 'Adjunto inválido', html: '<p>Adjuntá imagen o PDF.</p>', icon: 'warning' });
        return;
      }
      if (file.size > MAX_UPLOAD_SIZE_BYTES) {
        await openIosSwal({ title: 'Archivo muy grande', html: '<p>Máximo permitido: 5MB.</p>', icon: 'warning' });
        return;
      }
      const uploaded = await uploadImageToStorage(file, 'reparto/comprobantes');
      if (!Array.isArray(state.dispatchDraft.proofs)) state.dispatchDraft.proofs = [];
      state.dispatchDraft.proofs[idx] = { name: file.name, url: uploaded };
      renderDispatchCreate(state.dispatchDraft);
      return;
    }
    const qtyInput = event.target.closest('[data-dispatch-qty]');
    if (qtyInput) {
      const idx = Number(qtyInput.dataset.dispatchQty);
      state.dispatchDraft.lines[idx].qtyKg = normalizeValue(qtyInput.value);
      renderDispatchCreate(state.dispatchDraft);
      return;
    }
    if (event.target.matches('#dispatchClientProvinceInput')) {
      state.dispatchDraft.clientProvince = normalizeValue(ljSelectValue(event.target)) || 'Santa Fe';
      return;
    }
  });

  let dispatchClientSuggestEl = null;
  let dispatchProductSuggestEl = null;
  let dispatchVehicleSuggestEl = null;
  const closeDispatchSuggests = () => {
    dispatchClientSuggestEl?.remove();
    dispatchProductSuggestEl?.remove();
    dispatchVehicleSuggestEl?.remove();
    dispatchClientSuggestEl = null;
    dispatchProductSuggestEl = null;
    dispatchVehicleSuggestEl = null;
  };
  const ensureFloatingSuggest = (type) => {
    const current = type === 'client'
      ? dispatchClientSuggestEl
      : (type === 'product' ? dispatchProductSuggestEl : dispatchVehicleSuggestEl);
    if (current) return current;
    const node = document.createElement('div');
    node.className = 'recipe-suggest-floating produccion-dispatch-floating-suggest';
    node.dataset.dispatchSuggest = type;
    document.body.appendChild(node);
    if (type === 'client') dispatchClientSuggestEl = node;
    else if (type === 'product') dispatchProductSuggestEl = node;
    else dispatchVehicleSuggestEl = node;
    return node;
  };
  const positionFloatingSuggest = (node, anchor) => {
    if (!node || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    node.style.position = 'absolute';
    node.style.left = `${rect.left + window.scrollX}px`;
    node.style.top = `${rect.bottom + window.scrollY + 4}px`;
    const maxWidth = Math.min(window.innerWidth - 24, 560);
    node.style.width = `${Math.min(Math.max(rect.width, 300), maxWidth)}px`;
    node.style.zIndex = '3300';
  };

  const showDispatchVehicleSuggestions = (vehicleInput) => {
    if (!state.dispatchDraft || !vehicleInput) return;
    const query = normalizeLower(vehicleInput.value);
    state.dispatchDraft.vehicleSearch = normalizeValue(vehicleInput.value);
    state.dispatchDraft.vehicleId = '';
    const hidden = nodes.dispatchView?.querySelector('#dispatchVehicleSelect');
    if (hidden) hidden.value = '';
    const list = Object.values(safeObject(state.reparto.vehicles || {}))
      .filter((item) => item.enabled !== false)
      .filter((item) => {
        const hay = normalizeLower(`${item.number || ''} ${item.patent || ''} ${item.brand || ''} ${item.type || ''}`);
        return hay.includes(query);
      })
      .slice(0, 8);
    const suggest = ensureFloatingSuggest('vehicle');
    positionFloatingSuggest(suggest, vehicleInput);
    suggest.innerHTML = `${list.map((item) => {
      const meta = getDispatchVehicleExpiryMeta(item);
      return `<button type="button" class="lj-tile recipe-suggest-item" data-dispatch-vehicle-pick="${escapeHtml(item.id)}"><span class="dispatch-vehicle-tone tone-${meta.tone}"></span><span><strong>${escapeHtml(item.number || item.id)}</strong><br><small>${escapeHtml(formatDispatchVehicleLabel(item))}</small></span></button>`;
    }).join('')}${query ? `<button type="button" class="lj-tile recipe-suggest-item recipe-suggest-create" data-dispatch-vehicle-create="1"><i class="fa-solid fa-plus"></i><span>Nueva unidad</span></button>` : ''}`;
    suggest.onclick = async (ev) => {
      const pick = ev.target.closest('[data-dispatch-vehicle-pick]');
      if (pick) {
        const vehicle = getDispatchVehicle(pick.dataset.dispatchVehiclePick);
        if (!vehicle.id) return;
        state.dispatchDraft.vehicleId = vehicle.id;
        state.dispatchDraft.vehicleSearch = formatDispatchVehicleLabel(vehicle);
        vehicleInput.value = state.dispatchDraft.vehicleSearch;
        if (hidden) hidden.value = vehicle.id;
        closeDispatchSuggests();
        return;
      }
      if (ev.target.closest('[data-dispatch-vehicle-create]')) {
        closeDispatchSuggests();
        const created = await openCreateDispatchVehicle();
        if (created) {
          state.dispatchDraft.vehicleId = created.id;
          state.dispatchDraft.vehicleSearch = formatDispatchVehicleLabel(created);
          renderDispatchCreate(state.dispatchDraft);
        }
      }
    };
  };

  const showDispatchXlsxVehicleSuggestions = (vehicleInput) => {
    if (!state.dispatchXlsxDraft || !vehicleInput) return;
    const query = normalizeLower(vehicleInput.value);
    state.dispatchXlsxDraft.vehicleSearch = normalizeValue(vehicleInput.value);
    state.dispatchXlsxDraft.vehicleId = '';
    const hidden = nodes.dispatchView?.querySelector('#dispatchXlsxVehicleSelect');
    if (hidden) hidden.value = '';
    const list = Object.values(safeObject(state.reparto.vehicles || {}))
      .filter((item) => item.enabled !== false)
      .filter((item) => {
        const hay = normalizeLower(`${item.number || ''} ${item.patent || ''} ${item.brand || ''} ${item.type || ''}`);
        return hay.includes(query);
      })
      .slice(0, 8);
    const suggest = ensureFloatingSuggest('vehicle');
    positionFloatingSuggest(suggest, vehicleInput);
    suggest.innerHTML = `${list.map((item) => {
      const meta = getDispatchVehicleExpiryMeta(item);
      return `<button type="button" class="lj-tile recipe-suggest-item" data-dispatch-xlsx-vehicle-pick="${escapeHtml(item.id)}"><span class="dispatch-vehicle-tone tone-${meta.tone}"></span><span><strong>${escapeHtml(item.number || item.id)}</strong><br><small>${escapeHtml(formatDispatchVehicleLabel(item))}</small></span></button>`;
    }).join('')}${query ? `<button type="button" class="lj-tile recipe-suggest-item recipe-suggest-create" data-dispatch-xlsx-vehicle-create="1"><i class="fa-solid fa-plus"></i><span>Nueva unidad</span></button>` : ''}`;
    suggest.onclick = async (ev) => {
      const pick = ev.target.closest('[data-dispatch-xlsx-vehicle-pick]');
      if (pick) {
        const vehicle = getDispatchVehicle(pick.dataset.dispatchXlsxVehiclePick);
        if (!vehicle.id) return;
        state.dispatchXlsxDraft.vehicleId = vehicle.id;
        state.dispatchXlsxDraft.vehicleSearch = formatDispatchVehicleLabel(vehicle);
        vehicleInput.value = state.dispatchXlsxDraft.vehicleSearch;
        if (hidden) hidden.value = vehicle.id;
        closeDispatchSuggests();
        return;
      }
      if (ev.target.closest('[data-dispatch-xlsx-vehicle-create]')) {
        closeDispatchSuggests();
        const created = await openCreateDispatchVehicle();
        if (created) {
          state.dispatchXlsxDraft.vehicleId = created.id;
          state.dispatchXlsxDraft.vehicleSearch = formatDispatchVehicleLabel(created);
          renderDispatchXlsxCreate(state.dispatchXlsxDraft);
        }
      }
    };
  };

  const showDispatchProductSuggestions = (productInput) => {
    if (!state.dispatchDraft || !productInput) return;
    const idx = Number(productInput.dataset.dispatchProductSearch);
    if (!Number.isFinite(idx) || !state.dispatchDraft.lines?.[idx]) return;
    const query = normalizeLower(productInput.value);
    state.dispatchDraft.lines[idx].recipeSearch = normalizeValue(productInput.value);
    state.dispatchDraft.lines[idx].recipeId = '';
    const suggest = ensureFloatingSuggest('product');
    positionFloatingSuggest(suggest, productInput);
    const recipes = Object.values(state.recetas)
      .filter((item) => !query || normalizeLower(item.title).includes(query))
      .slice(0, 8)
      .map((item) => ({ ...item, meta: getProducedStockMeta(item.id) }));
    suggest.innerHTML = `${recipes.map((item) => `<button type="button" class="lj-tile recipe-suggest-item" data-dispatch-product-pick="${escapeHtml(item.id)}" data-dispatch-row="${idx}"><span class="recipe-suggest-avatar-wrap">${sanitizeImageUrl(item.imageUrl) ? `<span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="recipe-suggest-avatar js-dispatch-suggest-thumb" src="${(window.ljThumb || String)(escapeHtml(sanitizeImageUrl(item.imageUrl)))}" alt="${escapeHtml(item.title)}">` : '<span class="image-placeholder-circle-2 dispatch-product-placeholder"><i class="fa-solid fa-drumstick-bite dispatch-product-table-icon dispatch-product-row-icon"></i></span>'}</span><span><strong>${escapeHtml(capitalize(item.title || 'Receta'))}</strong><br><small class="${item.meta.available > 0.0001 ? 'produccion-dispatch-ok' : 'text-danger'}">${item.meta.available > 0.0001 ? `Disponible: ${item.meta.available.toFixed(2)} kg` : 'Sin stock disponible'}</small></span></button>`).join('')}`;
    prepareThumbLoaders('.js-dispatch-suggest-thumb');
    suggest.onclick = (ev) => {
      const pick = ev.target.closest('[data-dispatch-product-pick]');
      if (!pick) return;
      const rowIdx = Number(pick.dataset.dispatchRow);
      const rec = safeObject(state.recetas[pick.dataset.dispatchProductPick]);
      state.dispatchDraft.lines[rowIdx].recipeId = normalizeValue(rec.id);
      state.dispatchDraft.lines[rowIdx].recipeSearch = normalizeValue(capitalize(rec.title || ''));
      closeDispatchSuggests();
      renderDispatchCreate(state.dispatchDraft);
    };
  };

  nodes.dispatchView?.addEventListener('input', async (event) => {
    if (!state.dispatchCreateMode && !state.dispatchXlsxMode) return;
    const activeIsXlsx = state.dispatchXlsxMode;
    const activeDraft = activeIsXlsx ? state.dispatchXlsxDraft : state.dispatchDraft;
    if (!activeDraft) return;
    const clientInput = event.target.closest('#dispatchClientInput');
    if (!activeIsXlsx && clientInput) {
      const query = normalizeLower(clientInput.value);
      state.dispatchDraft.clientName = normalizeValue(clientInput.value);
      state.dispatchDraft.clientId = '';
      state.dispatchDraft.clientAddress = '';
      state.dispatchDraft.clientCity = '';
      state.dispatchDraft.clientProvince = 'Santa Fe';
      state.dispatchDraft.clientCountry = 'Argentina';
      nodes.dispatchView.querySelector('#dispatchClientId').value = '';
      const list = Object.values(safeObject(state.reparto.clients))
        .filter((item) => normalizeLower(item.name).includes(query) || normalizeLower(item.doc).includes(query))
        .slice(0, 8);
      const suggest = ensureFloatingSuggest('client');
      positionFloatingSuggest(suggest, clientInput);
      suggest.innerHTML = `${list.map((item) => `<button type="button" class="lj-tile recipe-suggest-item" data-dispatch-client-pick="${escapeHtml(item.id)}"><span class="user-avatar-thumb dispatch-client-suggest-avatar">${escapeHtml(item.initials || 'U')}</span><span>${escapeHtml(item.name)}<br><small>${escapeHtml(item.doc || '-')}</small></span></button>`).join('')}${query ? `<button type="button" class="lj-tile recipe-suggest-item recipe-suggest-create" data-dispatch-client-create="1"><i class="fa-solid fa-plus"></i><span>Nuevo Cliente</span></button>` : ''}`;
      suggest.onclick = async (ev) => {
        const pick = ev.target.closest('[data-dispatch-client-pick]');
        if (pick) {
          const client = getDispatchClient(pick.dataset.dispatchClientPick);
          if (!client.id) return;
          state.dispatchDraft.clientId = client.id;
          state.dispatchDraft.clientName = client.name;
          state.dispatchDraft.clientAddress = normalizeValue(client.address);
          state.dispatchDraft.clientCity = normalizeValue(client.city);
          state.dispatchDraft.clientProvince = normalizeValue(client.province) || 'Santa Fe';
          state.dispatchDraft.clientCountry = normalizeValue(client.country) || 'Argentina';
          nodes.dispatchView.querySelector('#dispatchClientInput').value = client.name;
          nodes.dispatchView.querySelector('#dispatchClientId').value = client.id;
          closeDispatchSuggests();
          renderDispatchCreate(state.dispatchDraft);
          return;
        }
        if (ev.target.closest('[data-dispatch-client-create]')) {
          closeDispatchSuggests();
          const created = await openCreateDispatchClient('');
          if (created) {
            state.dispatchDraft.clientId = created.id;
            state.dispatchDraft.clientName = created.name;
            state.dispatchDraft.clientAddress = normalizeValue(created.address);
            state.dispatchDraft.clientCity = normalizeValue(created.city);
            state.dispatchDraft.clientProvince = normalizeValue(created.province) || 'Santa Fe';
            state.dispatchDraft.clientCountry = normalizeValue(created.country) || 'Argentina';
            renderDispatchCreate(state.dispatchDraft);
          }
        }
      };
      return;
    }
    if (activeIsXlsx) {
      const xlsxManagersSearchInput = event.target.closest('#dispatchXlsxManagersSearch');
      if (xlsxManagersSearchInput) {
        activeDraft.managerSearch = normalizeValue(xlsxManagersSearchInput.value);
        const query = normalizeLower(xlsxManagersSearchInput.value);
        nodes.dispatchView.querySelectorAll('.produccion-user-check[data-user-search]').forEach((row) => {
          const hay = normalizeLower(row.dataset.userSearch || '');
          row.classList.toggle('d-none', !!query && !hay.includes(query));
        });
        return;
      }
      const xlsxVehicleInput = event.target.closest('#dispatchXlsxVehicleInput');
      if (xlsxVehicleInput) {
        showDispatchXlsxVehicleSuggestions(xlsxVehicleInput);
        return;
      }
    }
    const addressInput = event.target.closest('#dispatchClientAddressInput');
    if (addressInput) { state.dispatchDraft.clientAddress = normalizeValue(addressInput.value); return; }
    const cityInput = event.target.closest('#dispatchClientCityInput');
    if (cityInput) { state.dispatchDraft.clientCity = normalizeValue(cityInput.value); return; }
    const countryInput = event.target.closest('#dispatchClientCountryInput');
    if (countryInput) { state.dispatchDraft.clientCountry = normalizeValue(countryInput.value); return; }

    const managersSearchInput = event.target.closest('#dispatchManagersSearch');
    if (managersSearchInput) {
      state.dispatchDraft.managerSearch = normalizeValue(managersSearchInput.value);
      const query = normalizeLower(managersSearchInput.value);
      nodes.dispatchView.querySelectorAll('.produccion-user-check[data-user-search]').forEach((row) => {
        const hay = normalizeLower(row.dataset.userSearch || '');
        row.classList.toggle('d-none', !!query && !hay.includes(query));
      });
      return;
    }

    const vehicleInput = event.target.closest('#dispatchVehicleInput');
    if (!activeIsXlsx && vehicleInput) {
      showDispatchVehicleSuggestions(vehicleInput);
      return;
    }

    const productInput = event.target.closest('[data-dispatch-product-search]');
    if (activeIsXlsx) return;
    if (!productInput) return;
    showDispatchProductSuggestions(productInput);
  });

  nodes.dispatchView?.addEventListener('focusin', (event) => {
    if (!state.dispatchXlsxMode || !state.dispatchXlsxDraft) return;
    const xlsxVehicleInput = event.target.closest('#dispatchXlsxVehicleInput');
    if (!xlsxVehicleInput) return;
    showDispatchXlsxVehicleSuggestions(xlsxVehicleInput);
  });

  document.addEventListener('click', (event) => {
    if (!state.dispatchCreateMode && !state.dispatchXlsxMode) return;
    if (event.target.closest('.produccion-dispatch-floating-suggest')) return;
    if (event.target.closest('#dispatchClientInput')) return;
    if (event.target.closest('#dispatchVehicleInput')) return;
    if (event.target.closest('#dispatchXlsxVehicleInput')) return;
    if (event.target.closest('[data-dispatch-product-search]')) return;
    closeDispatchSuggests();
  });

  nodes.historyTableWrap?.addEventListener('click', async (event) => {
    if (event.target.closest('#produccionHistoryCollapseAllRowsBtn')) {
      getHistoryRows().forEach((item) => {
        if (hasRegistroTracePreview(item)) state.historyTraceCollapse[item.id] = true;
      });
      renderHistoryTable();
      return;
    }
    if (event.target.closest('#produccionHistoryExpandAllRowsBtn')) {
      getHistoryRows().forEach((item) => {
        if (hasRegistroTracePreview(item)) state.historyTraceCollapse[item.id] = false;
      });
      renderHistoryTable();
      return;
    }
    const pageBtn = event.target.closest('[data-prod-page]');
    if (pageBtn) {
      state.historyPage += pageBtn.dataset.prodPage === 'next' ? 1 : -1;
      renderHistoryTable();
      return;
    }
    const planillaBtn = event.target.closest('[data-prod-planilla]');
    if (planillaBtn) {
      const reg = await ensureRegistroDetail(planillaBtn.dataset.prodPlanilla);
      if (reg) await window.laJamoneraPlanillaProduccion?.openByRegistro?.(reg, { companyLogoUrl: normalizeValue(state.config.companyLogoUrl), usersMap: safeObject(state.users), recetas: safeObject(state.recetas), allowInvoices: true });
      return;
    }
    const qrPrintBtn = event.target.closest('[data-prod-qr-print]');
    if (qrPrintBtn) {
      const reg = await ensureRegistroDetail(qrPrintBtn.dataset.prodQrPrint);
      if (reg) await openProductionQrPrintConfigurator(reg);
      return;
    }
    const traceBtn = event.target.closest('[data-prod-trace]');
    if (traceBtn) {
      const reg = await ensureRegistroDetail(traceBtn.dataset.prodTrace);
      if (reg) await openTraceability(reg);
      return;
    }
    const dispatchPlanillaBtn = event.target.closest('[data-dispatch-planilla]');
    if (dispatchPlanillaBtn) {
      const dispatchRow = getDispatchRecordById(dispatchPlanillaBtn.dataset.dispatchPlanilla);
      if (dispatchRow.id) await openDispatchPlanilla(dispatchRow);
      return;
    }
    const dispatchDeleteBtn = event.target.closest('[data-dispatch-delete]');
    if (dispatchDeleteBtn) {
      const dispatchRow = getDispatchRecordById(dispatchDeleteBtn.dataset.dispatchDelete);
      if (dispatchRow.id) await deleteDispatchRecord(dispatchRow);
      return;
    }
    const traceImageBtn = event.target.closest('[data-prod-trace-images]');
    if (traceImageBtn) {
      const urls = JSON.parse(decodeURIComponent(traceImageBtn.dataset.prodTraceImages || '[]'));
      if (Array.isArray(urls) && urls.length && typeof window.laJamoneraOpenImageViewer === 'function') {
        await window.laJamoneraOpenImageViewer([{ invoiceImageUrls: urls }], 0, 'Adjuntos de lote');
      }
      return;
    }
    const collapseBtn = event.target.closest('[data-prod-collapse]');
    if (collapseBtn) {
      const prodId = collapseBtn.dataset.prodCollapse;
      state.historyTraceCollapse[prodId] = !state.historyTraceCollapse[prodId];
      renderHistoryTable();
      return;
    }
    const printBtn = event.target.closest('[data-prod-print]');
    if (printBtn) {
      const reg = await ensureRegistroDetail(printBtn.dataset.prodPrint);
      if (reg) await printReport(reg);
      return;
    }
    const cancelBtn = event.target.closest('[data-prod-cancel]');
    if (cancelBtn) {
      const reg = await ensureRegistroDetail(cancelBtn.dataset.prodCancel);
      if (reg) {
        const deleted = await cancelProduction(reg);
        if (deleted) renderHistoryTable();
      }
    }
  });
  window.laJamoneraProduccionAPI = {
    getRegistroById: async (productionId) => {
      const id = normalizeValue(productionId);
      if (!id) return null;
      if (!state.registros[id]) await refreshData();
      return ensureRegistroDetail(id);
    },
    openTraceabilityById: async (productionId) => {
      const id = normalizeValue(productionId);
      if (!id) return;
      if (!state.registros[id]) {
        await refreshData();
      }
      const reg = await ensureRegistroDetail(id);
      if (!reg) {
        await openIosSwal({ title: 'Sin datos', html: '<p>No se encontró la producción solicitada.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
        return;
      }
      await openTraceability(reg);
    }
  };
  LJModal.on(produccionModal, 'shown', async () => {
    if (state.modalBootstrapping) return;
    state.modalBootstrapping = true;
    try {
      const hasLocalCache = Object.keys(safeObject(state.recetas)).length > 0;
      const shouldHardRefresh = !hasLocalCache || (nowTs() - Number(state.lastRefreshAt || 0)) > 45000;
      if (shouldHardRefresh) {
        await refreshData();
      } else {
        refreshData({ silent: true }).catch(() => {});
      }
      state.historyTraceCollapse = {};
      // Cada apertura del modal arranca en vista compacta.
      state.compactList = true;
      updateProduccionViewToggleBtn();
      if (state.resumeDispatchXlsxSession && hasDispatchXlsxDraftChanges(state.dispatchXlsxDraft)) {
        setDispatchMode(true);
        renderDispatchXlsxCreate(state.dispatchXlsxDraft);
      } else {
        setHistoryMode(false);
        renderList();
      }
      renderModalRneBadge();
      alignScrollActionsToRight(document);
      if (window.flatpickr && nodes.historyRange) {
        nodes.historyRange._flatpickr?.destroy?.();
        const locale = window.flatpickr.l10ns?.es || undefined;
        const dayMap = getProductionDayMap();
        disableCalendarSuggestions(nodes.historyRange);
        window.flatpickr(nodes.historyRange, {
          locale,
          mode: 'range',
          dateFormat: 'Y-m-d',
          allowInput: false,
          defaultDate: normalizeValue(state.historyRange).split(' a ').filter(Boolean),
          onDayCreate: (_dObj, _dStr, _fp, dayElem) => {
            const date = dayElem.dateObj ? getArgentinaIsoDate(dayElem.dateObj) : '';
            const count = dayMap[date];
            if (count) {
              const bubble = document.createElement('span');
              bubble.className = 'inventario-day-kg';
              bubble.textContent = `${count} prod.`;
              dayElem.appendChild(bubble);
            }
          },
          onClose: (_selectedDates, _dateStr, instance) => {
            const from = instance.selectedDates[0] ? getArgentinaIsoDate(instance.selectedDates[0]) : '';
            const to = instance.selectedDates[1] ? getArgentinaIsoDate(instance.selectedDates[1]) : '';
            nodes.historyRange.value = from && to ? `${from} a ${to}` : from;
          }
        });
      }
    } catch (error) {
      nodes.empty.querySelector('.ingredientes-empty-text').textContent = 'No se pudo cargar producción desde Firebase.';
      setStateView('empty');
    } finally {
      state.modalBootstrapping = false;
    }
  });
  LJModal.on(produccionModal, 'hidden', async () => {
    state.modalBootstrapping = false;
    if (state.activeRecipeId && state.editorMode !== 'view' && state.view === 'editor') {
      try {
        await saveEditorDraft();
      } catch (error) {
        console.warn('[Producción] No se pudo guardar el borrador al cerrar.', error);
      }
    }
    cancelReservationSync();
    const keepXlsxSession = state.dispatchXlsxMode && hasDispatchXlsxDraftChanges(state.dispatchXlsxDraft);
    state.dispatchXlsxPendingResume = keepXlsxSession;
    state.activeRecipeId = '';
    state.editorMode = 'produce';
    state.sinTrazabilidad = false;
    state.activeDraftId = '';
    state.activeReservationId = '';
    state.pendingExpiryActions = {};
    nodes.search.value = '';
    state.search = '';
    nodes.editor.innerHTML = '';
    state.historySearch = '';
    state.historyRange = '';
    state.historyPage = 1;
    if (nodes.historySearch) nodes.historySearch.value = '';
    if (nodes.historyRange) nodes.historyRange.value = '';
    setHistoryMode(false);
    setDispatchMode(false);
    state.dispatchCreateMode = false;
    state.dispatchDraft = null;
    state.dispatchRange = '';
    state.dispatchSearch = '';
    state.dispatchCollapse = {};
    state.dispatchPage = 1;
    state.dispatchXlsxMode = false;
    if (!keepXlsxSession) {
      state.dispatchXlsxDraft = null;
    }
    if (nodes.dispatchView) nodes.dispatchView.innerHTML = '';
    if (state.reservationTick) {
      clearInterval(state.reservationTick);
      state.reservationTick = null;
    }
    if (state.draftsTick) {
      clearInterval(state.draftsTick);
      state.draftsTick = null;
    }
  });
})();
