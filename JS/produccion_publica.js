(function produccionPublicaPage() {
  const loadingNode = document.getElementById('publicTraceLoading');
  const dataNode = document.getElementById('publicTraceData');
  if (!loadingNode || !dataNode) return;

  const normalize = (v) => String(v || '').trim();
  const safeObject = (value) => (value && typeof value === 'object' ? value : {});
  const escapeHtml = (value) => String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  const formatDateTime = (value) => {
    const d = new Date(Number(value));
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  const formatIsoEs = (iso) => {
    const text = normalize(iso);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!match) return text || '-';
    return `${match[3]}-${match[2]}-${match[1]}`;
  };
  const formatExpiryHuman = (value) => {
    const raw = normalize(value);
    if (!raw) return '-';
    if (raw.toLowerCase() === 'no perecedero') return 'No perecedero';
    return formatIsoEs(raw);
  };
  const normalizeRneRecord = (source = {}) => ({
    number: normalize(source?.number),
    expiryDate: normalize(source?.expiryDate),
    infiniteExpiry: Boolean(source?.infiniteExpiry),
    observations: normalize(source?.observations || source?.observation || source?.observacion),
    attachmentUrl: normalize(source?.attachmentUrl),
    attachmentType: normalize(source?.attachmentType),
    validFrom: normalize(source?.validFrom),
    updatedAt: Number(source?.updatedAt || 0)
  });
  const normalizeRnpaRecord = (source = {}) => ({
    number: normalize(source?.number),
    denomination: normalize(source?.denomination),
    brand: normalize(source?.brand),
    businessName: normalize(source?.businessName),
    exempt: Boolean(source?.exempt || source?.rnpaExempt || source?.rnpaNotRequired || source?.subproductNoRnpa),
    exemptReason: normalize(source?.exemptReason || source?.rnpaExemptReason),
    expiryDate: normalize(source?.expiryDate),
    attachmentUrl: normalize(source?.attachmentUrl),
    attachmentType: normalize(source?.attachmentType),
    attachmentName: normalize(source?.attachmentName)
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
  const hasRneNumber = (source = {}) => Boolean(normalize(source?.number));
  const hasRnpaInfo = (source = {}) => {
    const rnpa = safeObject(source);
    return Boolean(rnpa.exempt || normalize(rnpa.number) || normalize(rnpa.denomination) || normalize(rnpa.brand) || normalize(rnpa.businessName));
  };
  // Backend Supabase: una sola llamada pública (rpc traza_publica, sin login) con las mismas formas
  // que las lecturas de Firebase; publicRead/readNode responden desde ese resultado.
  const SUPABASE = window.LJ_BACKEND === 'supabase';
  let publicBundle = null;
  const loadPublicBundle = async (id, recipeId = '') => {
    // El HTML ya pidió la trazabilidad al empezar a cargar (window.ljTracePrefetch): se usa esa respuesta una sola
    // vez; si falló, se vuelve a pedir acá como siempre.
    const early = window.ljTracePrefetch;
    if (!recipeId && early?.bundle && early.id === id) {
      window.ljTracePrefetch = null;
      try { return safeObject(await early.bundle); } catch (_) { /* se reintenta abajo */ }
    }
    const cfg = window.LJ_SUPABASE;
    const res = await fetch(`${cfg.url}/rest/v1/rpc/traza_publica`, {
      method: 'POST',
      headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_id: id, p_recipe: recipeId || null })
    });
    if (!res.ok) throw new Error(`traza_publica ${res.status}`);
    return safeObject(await res.json());
  };
  // Totales de salidas de la producción (ventas del local y repartos). Sin datos o error: no se muestran.
  const leerSalidasPublicas = async (id) => {
    const cfg = window.LJ_SUPABASE;
    if (!SUPABASE || !cfg?.url || !id) return {};
    try {
      const res = await fetch(`${cfg.url}/rest/v1/rpc/traza_publica_salidas`, {
        method: 'POST',
        headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_id: id })
      });
      return res.ok ? safeObject(await res.json()) : {};
    } catch (_) { return {}; }
  };
  const bundleRead = async (path) => {
    const parts = String(path || '').split('/').filter(Boolean);
    if (parts[0] === 'produccion' && parts[1] === 'config' && parts[2] === 'rne') return publicBundle?.rne ?? null;
    if (parts[0] === 'recetas' && parts.length === 3) {
      publicBundle.recipeLoads = publicBundle.recipeLoads || {};
      if (!publicBundle.recipeLoads[parts[1]]) {
        publicBundle.recipeLoads[parts[1]] = loadPublicBundle(publicBundle.id || '', parts[1]).then((extra) => safeObject(extra.recipe));
      }
      return (await publicBundle.recipeLoads[parts[1]])[parts[2]] ?? null;
    }
    if (parts[0] === 'public_traces') return publicBundle?.trace ?? null;
    if (parts[0] === 'produccion' && parts[1] === 'registros') return publicBundle?.registro ?? null;
    return null;
  };
  const readNode = async (path) => {
    if (SUPABASE) return bundleRead(path);
    const snapshot = await window.dbLaJamonera.ref(path).once('value');
    return snapshot.val();
  };
  const publicRead = async (path, fallback = null) => {
    if (SUPABASE) {
      try {
        const value = await bundleRead(path);
        return value === undefined || value === null ? fallback : value;
      } catch (error) {
        return fallback;
      }
    }
    try {
      const snapshot = await window.dbLaJamonera.ref(path).once('value');
      const value = snapshot.val();
      return value === undefined || value === null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  };
  const enrichPublicRegistries = async (registro = {}) => {
    const enriched = JSON.parse(JSON.stringify(registro || {}));
    enriched.traceability = safeObject(enriched.traceability);
    enriched.traceability.company = safeObject(enriched.traceability.company);
    enriched.traceability.product = safeObject(enriched.traceability.product);

    const companyRne = normalizeRneRecord(enriched.traceability.company.rne);
    if (!hasRneNumber(companyRne)) {
      const publicCompanyRne = normalizeRneRecord(await publicRead('/produccion/config/rne', {}));
      enriched.traceability.company.rne = mergeRneRecords(companyRne, publicCompanyRne);
    }

    const recipeId = normalize(enriched.recipeId || enriched.traceability.product.id);
    const productRnpa = normalizeRnpaRecord(enriched.traceability.product.rnpa);
    if (recipeId && !hasRnpaInfo(productRnpa)) {
      const [rnpa, rnpaNotRequired, rnpaExempt, subproductNoRnpa, rnpaExemptReason] = await Promise.all([
        publicRead(`/recetas/${recipeId}/rnpa`, {}),
        publicRead(`/recetas/${recipeId}/rnpaNotRequired`, false),
        publicRead(`/recetas/${recipeId}/rnpaExempt`, false),
        publicRead(`/recetas/${recipeId}/subproductNoRnpa`, false),
        publicRead(`/recetas/${recipeId}/rnpaExemptReason`, '')
      ]);
      enriched.traceability.product.rnpa = mergeRnpaRecords(productRnpa, {
        ...safeObject(rnpa),
        exempt: Boolean(rnpaNotRequired || rnpaExempt || subproductNoRnpa),
        exemptReason: normalize(rnpaExemptReason) || 'Venta mostrador'
      });
    }

    return enriched;
  };
  const getUnitMeta = (unitRaw) => {
    const unit = normalize(unitRaw).toLowerCase();
    const massMap = {
      kg: 1000, kilo: 1000, kilos: 1000, kilogramo: 1000, kilogramos: 1000,
      g: 1, gr: 1, gramo: 1, gramos: 1,
      mg: 0.001, miligramo: 0.001, miligramos: 0.001
    };
    const volumeMap = {
      l: 1000, lt: 1000, litro: 1000, litros: 1000,
      ml: 1, mililitro: 1, mililitros: 1, cc: 1
    };
    if (massMap[unit]) return { factor: massMap[unit] };
    if (volumeMap[unit]) return { factor: volumeMap[unit] };
    return { factor: 1 };
  };
  const toBase = (qty, unit) => {
    const amount = Number(qty || 0);
    if (!Number.isFinite(amount)) return Number.NaN;
    return amount * getUnitMeta(unit).factor;
  };
  const getIngredientPlanUsedQty = (item = {}, { hasSiblingSubstitute = false } = {}) => {
    const lots = Array.isArray(item?.lots) ? item.lots : [];
    const usedFromLots = lots.reduce((sum, lot) => sum + Number(lot?.takeQty || 0), 0);
    if (usedFromLots > 0.0001) return Number(usedFromLots.toFixed(4));
    if (item?.infiniteStock || item?.noTraceability) return Number(((item?.neededQty ?? item?.requiredQty) || 0).toFixed(4));
    if (item?.isSubstitute || hasSiblingSubstitute) return 0;
    return Number(((item?.neededQty ?? item?.requiredQty) || 0).toFixed(4));
  };
  const addDaysToIso = (isoDate, days) => {
    const text = normalize(isoDate);
    if (!text) return '';
    const date = new Date(`${text}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return '';
    date.setUTCDate(date.getUTCDate() + Number(days || 0));
    return date.toISOString().slice(0, 10);
  };
  const moveIsoFromSunday = (isoDate) => {
    const text = normalize(isoDate);
    if (!text) return '';
    const cursor = new Date(`${text}T00:00:00Z`);
    if (Number.isNaN(cursor.getTime())) return '';
    while (cursor.getUTCDay() === 0) cursor.setUTCDate(cursor.getUTCDate() + 1);
    return cursor.toISOString().slice(0, 10);
  };
  const resolvePackaging = (registro = {}) => {
    const type = normalize(registro?.packagingDelayTypeAtProduction || registro?.packagingDelayType || registro?.traceability?.product?.packagingDelayType);
    const isFreeze = type === 'freeze_before_packaging';
    const agingDays = Number(registro?.agingDaysAtProduction || 0);
    const packagingDate = normalize(registro?.packagingDate) || (agingDays > 0 ? moveIsoFromSunday(addDaysToIso(registro?.productionDate, agingDays)) : '');
    return {
      agingDays,
      packagingDate,
      label: isFreeze ? 'CONGELADO PREVIO A ENVASADO' : 'ENVASADO',
      daysLabel: isFreeze ? 'días de congelado previo a envasado' : 'días de estacionado'
    };
  };
  const hasSubstituteSibling = (plans = [], plan = {}) => {
    const sourceId = normalize(plan?.sourceIngredientId || plan?.ingredientId);
    return (Array.isArray(plans) ? plans : []).some((candidate) => candidate?.isSubstitute && normalize(candidate?.sourceIngredientId || candidate?.ingredientId) === sourceId);
  };
  const getIngredientPlanQtyKg = (item = {}, options = {}) => {
    const qty = getIngredientPlanUsedQty(item, options);
    const base = toBase(qty, item?.ingredientUnit || item?.unit);
    if (!Number.isFinite(base)) return 0;
    return Number((base / 1000).toFixed(6));
  };

  // Un mismo lote de proveedor puede venir cargado como varias entradas de
  // inventario. La trazabilidad publica debe mostrar el lote real, no cada
  // entrada interna: se consolidan sumando lo usado.
  const mergeTraceLotsByLotNumber = (lots = []) => {
    const merged = [];
    const index = {};
    (Array.isArray(lots) ? lots : []).forEach((lot, position) => {
      const lotNumber = normalize(lot?.lotNumber);
      const key = lotNumber
        ? [
          lotNumber.toLowerCase(),
          normalize(lot?.expiryDate),
          normalize(lot?.provider).toLowerCase(),
          normalize(lot?.unit).toLowerCase(),
          (lot?.isFrozen || lot?.frozen) ? 'F' : 'N'
        ].join('::')
        : `entry::${normalize(lot?.entryId) || position}`;
      const existing = index[key];
      if (!existing) {
        const clone = {
          ...lot,
          entryIds: [normalize(lot?.entryId)].filter(Boolean),
          mergedEntries: 1
        };
        index[key] = clone;
        merged.push(clone);
        return;
      }
      existing.takeQty = Number((Number(existing.takeQty || 0) + Number(lot?.takeQty || 0)).toFixed(4));
      existing.mergedEntries += 1;
      const entryId = normalize(lot?.entryId);
      if (entryId && !existing.entryIds.includes(entryId)) existing.entryIds.push(entryId);
    });
    return merged;
  };

  const getId = () => {
    const params = new URLSearchParams(window.location.search);
    const queryId = normalize(params.get('id'));
    if (queryId) return queryId;
    const parts = (window.location.pathname || '').split('/').filter(Boolean);
    return normalize(parts[parts.length - 1]);
  };

  const MERMAID_URL = 'https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js';
  // La descarga de Mermaid arranca enseguida (sin ejecutar nada); el <script> se inserta recién cuando los datos
  // ya se ven, y usa esta misma descarga.
  const preloadMermaid = () => {
    if (window.mermaid || document.getElementById('la-jamonera-mermaid-preload')) return;
    const link = document.createElement('link');
    link.id = 'la-jamonera-mermaid-preload';
    link.rel = 'preload';
    link.as = 'script';
    link.href = MERMAID_URL;
    document.head.appendChild(link);
  };
  // La página se revela cuando el <html> recibe la clase lj-ready (puerta de carga del HTML). Tope por si no llega.
  const waitForReveal = () => new Promise((resolve) => {
    const root = document.documentElement;
    if (root.classList.contains('lj-ready')) { resolve(); return; }
    const observer = new MutationObserver(() => {
      if (!root.classList.contains('lj-ready')) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    setTimeout(() => { observer.disconnect(); resolve(); }, 3000);
  });
  // Deja que el navegador pinte antes de seguir (con tope: en una pestaña en segundo plano rAF no corre).
  const nextPaint = () => new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    requestAnimationFrame(() => requestAnimationFrame(finish));
    setTimeout(finish, 600);
  });

  const ensureMermaid = async () => {
    if (window.mermaid) return true;
    const load = (src, id) => new Promise((resolve) => {
      const existing = document.getElementById(id);
      if (existing) {
        resolve(Boolean(window.mermaid));
        return;
      }
      const s = document.createElement('script');
      s.id = id;
      s.src = src;
      s.async = true;
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      // Si el CDN no contesta no se espera para siempre: se avisa que el diagrama no se pudo cargar.
      setTimeout(() => resolve(Boolean(window.mermaid)), 25000);
      document.head.appendChild(s);
    });
    const ok = await load(MERMAID_URL, 'la-jamonera-mermaid-public');
    if (!ok || !window.mermaid) return false;
    window.mermaid.initialize(window.LJTraceDiagram?.mermaidConfig?.() || { startOnLoad: false, securityLevel: 'loose', theme: 'base' });
    return true;
  };
  const hasFrozenShelfLifeExtension = (registro = {}) =>
    Boolean(registro?.frozenShelfLifeExtensionAtProduction || registro?.traceability?.product?.frozenShelfLifeExtension);
  const getFrozenShelfLifeExtensionLabel = () => 'Vencimiento extendido por congelamiento a -18°C';

  const buildDefinition = (registro, config = {}) => {
    const allPlans = Array.isArray(registro?.lots) ? registro.lots : [];
    const ingredients = allPlans.filter((plan) => getIngredientPlanUsedQty(plan, { hasSiblingSubstitute: hasSubstituteSibling(allPlans, plan) }) > 0.0001);
    const totalIngredientsKg = allPlans.reduce((sum, item) => sum + getIngredientPlanQtyKg(item, { hasSiblingSubstitute: hasSubstituteSibling(allPlans, item) }), 0);
    const mermaKg = Math.max(0, totalIngredientsKg - Number(registro?.quantityKg || 0));
    const managerToken = Array.isArray(registro?.managers) && registro.managers[0] ? registro.managers[0] : '';
    const userMap = safeObject(config?.usersMap);
    const managerUser = safeObject(userMap[managerToken]);
    const manager = normalize(managerUser.fullName || managerUser.name || managerToken || 'Responsable');
    const companyRne = normalize(registro?.traceability?.company?.rne?.number || '-');
    const productRnpa = normalize(registro?.traceability?.product?.rnpa?.number || '-');
    const packaging = resolvePackaging(registro);
    const frozenShelfLifeExtension = hasFrozenShelfLifeExtension(registro);
    const frozenShelfLifeExtensionNodeLabel = frozenShelfLifeExtension ? `<br/><b>${escapeHtml(getFrozenShelfLifeExtensionLabel())}</b>` : '';
    const lines = [
      `flowchart ${window.LJTraceDiagram?.isMobile?.() ? 'TB' : 'LR'}`,
      `C["<b>FRIGORIFICO LA JAMONERA SA</b>"]:::toneCompany`,
      `CR["<b>RNE EMPRESA</b><br/>${escapeHtml(companyRne)}"]:::toneRegistry`,
      `P["<b>${escapeHtml((registro?.recipeTitle || 'Producto').toUpperCase())}</b>"]:::toneProduct`,
      `RNPA["<b>RNPA</b><br/>${escapeHtml(productRnpa)}"]:::toneRegistry`,
      `R["<b>PRODUCCIÓN</b> ${Number(registro?.quantityKg || 0).toFixed(2)} KG<br/><b>Fecha:</b> ${escapeHtml(formatIsoEs(registro?.productionDate || ''))}"]:::toneProduction`,
      `L["<b>LOTE:</b> ${escapeHtml(registro?.id || '-')}<br/><b>VTO:</b> ${escapeHtml(formatIsoEs(registro?.productExpiryDate || ''))}${frozenShelfLifeExtensionNodeLabel}"]:::toneLot`,
      `M["<b>ENCARGADO:</b> ${escapeHtml(manager)}"]:::toneManager`,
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
      lines.push(`E["<b>${escapeHtml(packaging.label)}</b><br/><b>+${packaging.agingDays} ${escapeHtml(packaging.daysLabel)}</b><br/>${escapeHtml(formatIsoEs(packaging.packagingDate))}"]:::toneManager`);
      lines.push('R -.-> E');
    }
    ingredients.forEach((plan, idx) => {
      const lots = Array.isArray(plan?.lots) && plan.lots.length ? mergeTraceLotsByLotNumber(plan.lots.filter((lot) => Number(lot?.takeQty || 0) > 0.0001)) : [{}];
      const nodeId = `ING_${idx + 1}`;
      const traceIngredient = (Array.isArray(registro?.traceability?.ingredients) ? registro.traceability.ingredients : []).find((row) => normalize(row?.ingredientId) === normalize(plan?.ingredientId));
      const usedQty = getIngredientPlanUsedQty(plan, { hasSiblingSubstitute: hasSubstituteSibling(allPlans, plan) });
      const relationLabel = ''; // sin «sustituye a» (Lucas, 01/11/2026)
      lines.push(`${nodeId}["<b>${idx + 1}. ${escapeHtml((plan?.ingredientName || traceIngredient?.ingredientName || 'Ingrediente').toUpperCase())}</b>${relationLabel}<br/><b>Usado total:</b> ${escapeHtml(String(Number(usedQty || 0).toFixed(3)))} ${escapeHtml(plan?.ingredientUnit || plan?.unit || '')}<br/><b>Lotes usados:</b> ${lots.length}"]:::toneIngredient`);
      lines.push(`I --> ${nodeId}`);
      const traceLots = Array.isArray(traceIngredient?.lots) ? traceIngredient.lots : [];
      let previousLotNodeId = '';
      lots.forEach((lot, lotIndex) => {
        // Los lots del plan vienen consolidados por numero de lote, asi que el
        // indice ya no alinea con traceability.ingredients[].lots: se busca por
        // numero de lote y, si no hay, por alguna de las entradas consolidadas.
        const lotNumberKey = normalize(lot?.lotNumber);
        const lotEntryIds = Array.isArray(lot?.entryIds) ? lot.entryIds : [];
        const traceLot = (lotNumberKey ? traceLots.find((row) => normalize(row?.lotNumber) === lotNumberKey) : null)
          || (lotEntryIds.length ? traceLots.find((row) => normalize(row?.entryId) && lotEntryIds.includes(normalize(row?.entryId))) : null)
          || traceLots[lotIndex]
          || {};
        const lotNodeId = `${nodeId}_LOT_${lotIndex + 1}`;
        const rneId = `${lotNodeId}_RNE`;
        const providerRne = normalize(lot?.providerRne?.number || traceLot?.providerRne?.number || '-');
        const takeQty = Number(lot?.takeQty || traceLot?.takeQty || 0);
        const mergedEntriesLabel = Number(lot?.mergedEntries || 1) > 1 ? `<br/><b>Ingresos del lote:</b> ${Number(lot.mergedEntries)}` : '';
        lines.push(`${lotNodeId}["<b>LOTE ${lotIndex + 1}</b><br/>${escapeHtml(lot?.lotNumber || traceLot?.lotNumber || lot?.entryId || traceLot?.entryId || '-')}<br/><b>Usado:</b> ${escapeHtml(takeQty.toFixed(3))} ${escapeHtml(lot?.unit || plan?.ingredientUnit || plan?.unit || '')}${mergedEntriesLabel}<br/><b>Proveedor:</b> ${escapeHtml(lot?.provider || traceLot?.provider || '-')}<br/><b>VTO:</b> ${escapeHtml(formatExpiryHuman(lot?.expiryDate || traceLot?.expiryDate || ''))}"]:::toneLot`);
        lines.push(`${rneId}["<b>RNE PROVEEDOR</b><br/>${escapeHtml(providerRne || '-')}"]:::toneRegistry`);
        lines.push(`${nodeId} -.->|LOTE ${lotIndex + 1}| ${lotNodeId}`);
        lines.push(`${lotNodeId} -.->|RNE| ${rneId}`);
        // Corte que salió de un desposte: se muestra la pieza de origen con su lote y PT.
        const desp = lot?.despostadoDe || traceLot?.despostadoDe;
        if (desp && desp.ingredientName) {
          const despPt = normalize(desp.ptNumero) || (normalize(desp.ptSolicitud) ? `Solic. ${desp.ptSolicitud}` : '');
          lines.push(`${lotNodeId}_DESP["<b>DESPOSTE</b><br/>de ${escapeHtml(String(desp.ingredientName).toUpperCase())}<br/><b>Lote:</b> ${escapeHtml(desp.lotNumber || '-')}${despPt ? `<br/><b>PT:</b> ${escapeHtml(despPt)}` : ''}<br/><b>Fecha:</b> ${escapeHtml(formatIsoEs(desp.fecha || ''))}"]:::toneDesp`);
          lines.push(`${lotNodeId} -.->|DESPOSTE| ${lotNodeId}_DESP`);
        }
        // Lote de adobo: el batch y las especias con su lote (IT v03).
        const batch = lot?.batchDe || traceLot?.batchDe;
        if (batch && Array.isArray(batch.componentes)) {
          lines.push(`${lotNodeId}_BATCH["<b>BATCH DE ADOBO ${escapeHtml(batch.sigla || '')}</b><br/>${escapeHtml(String(batch.kg ?? ''))} kg · ${escapeHtml(formatIsoEs(batch.fecha || ''))}"]:::toneDesp`);
          lines.push(`${lotNodeId} -.->|BATCH| ${lotNodeId}_BATCH`);
          batch.componentes.forEach((comp, compIndex) => {
            const lotes = Array.isArray(comp.lotes) ? comp.lotes : [];
            const detalle = comp.infinito ? escapeHtml(comp.nota || 'Stock infinito, sin lote')
              : lotes.map((l) => `${escapeHtml(l.lotNumber || '-')} · ${escapeHtml(String(l.kg ?? ''))} kg`).join('<br/>');
            lines.push(`${lotNodeId}_BATCH_C${compIndex}["<b>${escapeHtml(String(comp.ingredientName || '').toUpperCase())}</b><br/>${detalle}"]:::toneLot`);
            lines.push(`${lotNodeId}_BATCH -.-> ${lotNodeId}_BATCH_C${compIndex}`);
          });
        }
        if (previousLotNodeId) lines.push(`${previousLotNodeId} -.-> ${lotNodeId}`);
        previousLotNodeId = lotNodeId;
      });
    });
    // Hacia adelante (sólo totales; clientes y direcciones quedan dentro del sistema).
    const salidas = safeObject(config?.salidas);
    const vendidoKg = Number(salidas.vendidoKg || 0);
    const nRep = Number(salidas.repartos || 0);
    if (vendidoKg > 0) {
      lines.push(`OUT_V["<b>VENDIDO EN EL LOCAL</b><br/>${vendidoKg.toFixed(3)} KG"]:::toneSale`);
      lines.push('L ==> OUT_V');
    }
    if (nRep > 0) {
      lines.push(`OUT_R["<b>REPARTOS</b><br/>${nRep} ${nRep === 1 ? 'reparto' : 'repartos'} · ${Number(salidas.repartidoKg || 0).toFixed(3)} KG"]:::toneSale`);
      lines.push('L ==> OUT_R');
    }
    lines.push('classDef toneSale fill:#dcfce7,stroke:#16a34a,color:#14532d,stroke-width:1.6px;');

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
    lines.push('classDef toneDesp fill:#d9ecff,stroke:#5b9bd5,color:#0c3a66,stroke-width:1.5px;');
    return lines.join('\n');
  };

  const ensureLocalImageViewer = () => {
    if (typeof window.laJamoneraOpenImageViewer === 'function') return window.laJamoneraOpenImageViewer;

    const viewerNodes = {
      modal: document.getElementById('imageViewerModal'),
      stage: document.getElementById('viewerStage'),
      image: document.getElementById('viewerImage'),
      spinner: document.getElementById('viewerStageSpinner'),
      document: document.getElementById('viewerDocument'),
      prev: document.getElementById('viewerPrevBtn'),
      next: document.getElementById('viewerNextBtn'),
      zoomIn: document.getElementById('viewerZoomInBtn'),
      zoomOut: document.getElementById('viewerZoomOutBtn'),
      back: document.getElementById('viewerBackBtn'),
      counter: document.getElementById('viewerCounter')
    };

    if (!viewerNodes.modal || !window.LJModal) return null;

    const state = { images: [], index: 0 };
    const zoom = window.LJVisorZoom?.attach({
      stage: viewerNodes.stage,
      image: viewerNodes.image,
      zoomIn: viewerNodes.zoomIn,
      zoomOut: viewerNodes.zoomOut
    });
    const setScale = () => zoom?.reset();

    const isViewerPdfUrl = (url) => /\.pdf(?:$|[?#])/i.test(String(url || '').split('?')[0] || '');
    const ensurePdfPlaceholder = () => {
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
      node.style.color = 'var(--lj-brand)';
      viewerNodes.document?.insertAdjacentElement('afterend', node);
      return node;
    };

    const render = () => {
      const item = state.images[state.index];
      if (!item || !viewerNodes.image) return;
      if (viewerNodes.counter) {
        viewerNodes.counter.textContent = `${state.index + 1}/${state.images.length}`;
        viewerNodes.counter.classList.toggle('d-none', state.images.length <= 1);
      }
      const isPdf = isViewerPdfUrl(item.src);
      const pdfPlaceholder = ensurePdfPlaceholder();
      viewerNodes.image.classList.toggle('d-none', isPdf);
      viewerNodes.zoomIn?.classList.toggle('d-none', isPdf);
      viewerNodes.zoomOut?.classList.toggle('d-none', isPdf);
      viewerNodes.spinner?.classList.remove('d-none');
      viewerNodes.stage?.classList.toggle('is-image', !isPdf);
      if (isPdf && !item.sinPaginas && window.LJVisorZoom?.usarPaginas()) {
        // En celular el PDF dentro de un iframe no se puede mirar bien: se muestra como imágenes.
        viewerNodes.document?.classList.add('d-none');
        pdfPlaceholder?.classList.add('d-none');
        window.LJVisorZoom.expandirPdf(state.images, state.index).then(() => {
          if (state.images[state.index]?.src === item.src && !item.sinPaginas) return;
          render();
        });
        return;
      }
      if (!isPdf) {
        // Imagen: ocultamos iframe + placeholder, mostramos img.
        if (viewerNodes.document) {
          viewerNodes.document.classList.add('d-none');
          viewerNodes.document.src = '';
          viewerNodes.document.onload = null;
        }
        pdfPlaceholder?.classList.add('d-none');
        viewerNodes.image.classList.remove('is-loaded');
        zoom?.reset();
        viewerNodes.image.src = item.src;
      } else {
        // PDF inline en el iframe.
        if (viewerNodes.document) {
          viewerNodes.document.classList.remove('d-none');
          viewerNodes.document.src = `${item.src}#view=FitH`;
          viewerNodes.document.onload = () => viewerNodes.spinner?.classList.add('d-none');
        }
        pdfPlaceholder?.classList.add('d-none');
        if (pdfPlaceholder) {
          pdfPlaceholder.innerHTML = `<i class="fa-regular fa-file-pdf" style="font-size:44px;color:var(--lj-danger);"></i><strong>Documento PDF adjunto</strong><p style="margin:0;color:var(--lj-muted);">Si el visor interno no carga el PDF, abrilo en una pestaña.</p><sl-button variant="primary" href="${escapeHtml(item.src)}" target="_blank" rel="noopener noreferrer"><i slot="prefix" class="fa-solid fa-up-right-from-square"></i>Abrir PDF</sl-button>`;
        }
        viewerNodes.image.src = '';
      }
    };

    viewerNodes.image?.addEventListener('load', () => {
      viewerNodes.spinner?.classList.add('d-none');
      viewerNodes.image?.classList.add('is-loaded');
    });
    viewerNodes.image?.addEventListener('error', () => viewerNodes.spinner?.classList.add('d-none'));

    viewerNodes.prev?.addEventListener('click', () => {
      if (!state.images.length) return;
      state.index = (state.index - 1 + state.images.length) % state.images.length;
      setScale(1);
      render();
    });
    viewerNodes.next?.addEventListener('click', () => {
      if (!state.images.length) return;
      state.index = (state.index + 1) % state.images.length;
      setScale(1);
      render();
    });
    viewerNodes.back?.addEventListener('click', () => LJModal.close(viewerNodes.modal));

    const openAttachmentViewer = async (entries, startIndex = 0, title = 'Adjuntos') => {
      const images = entries.flatMap((item) => (Array.isArray(item?.invoiceImageUrls) ? item.invoiceImageUrls : [])
        .map((url) => normalize(url))
        .filter(Boolean)
        .map((src) => ({ src })));
      if (!images.length) return;
      const titleNode = viewerNodes.modal.querySelector('.lj-dialog-heading');
      if (titleNode) titleNode.textContent = title;
      viewerNodes.modal.setAttribute('label', title);
      state.images = images;
      state.index = Math.min(Math.max(0, startIndex), images.length - 1);
      setScale(1);
      render();
      LJModal.open(viewerNodes.modal);
    };

    window.laJamoneraOpenImageViewer = openAttachmentViewer;
    return openAttachmentViewer;
  };

  const openWithMainViewer = async (urls, title) => {
    const cleanUrls = Array.isArray(urls)
      ? urls.map((url) => normalize(url)).filter((url) => url && !/^\s*(javascript|vbscript|data:text\/html)/i.test(url))
      : [];
    if (!cleanUrls.length) return;
    const viewer = ensureLocalImageViewer();
    if (typeof viewer !== 'function') return;
    await viewer([{ invoiceImageUrls: cleanUrls }], 0, title);
  };

  const TRACE_PENDING_RNE = 'Pendiente';
  const TRACE_PENDING_RNPA = 'Pendiente';
  const INFINITE_STOCK_NOTICE = 'Stock infinito: marca, lote y vencimiento no aplican.';
  const COMPRA_LOCAL_NOTICE = 'Comercio local (consumidor final): marca, lote y vencimiento no aplican.';
  const AGUA_NOTICE = 'Agua: marca, lote y vencimiento no aplican.';
  const esAgua = (plan) => /^agua$/i.test(String(plan?.ingredientName || plan?.sourceIngredientName || '').trim());
  const infiniteNoticeFor = (plans = []) => {
    if (plans.length && plans.every(esAgua)) return AGUA_NOTICE;
    return plans.some((plan) => plan?.compraLocal) ? COMPRA_LOCAL_NOTICE : INFINITE_STOCK_NOTICE;
  };

  const formatCompactQty = (value, unit = '') => {
    const amount = Number(value || 0);
    if (!Number.isFinite(amount)) return `0 ${unit}`.trim();
    const digits = amount >= 10 ? 2 : 3;
    return `${amount.toFixed(digits)} ${unit}`.trim();
  };

  const getTraceRneDisplay = (source = {}) => normalize(source?.number) || TRACE_PENDING_RNE;

  const getTraceRnpaNumberDisplay = (source = {}) => {
    if (source?.exempt) {
      const reason = normalize(source?.exemptReason) || 'Venta mostrador';
      return `No requiere RNPA - ${reason}`;
    }
    return normalize(source?.number) || TRACE_PENDING_RNPA;
  };

  const getTraceRnpaDetailDisplay = (source = {}) => {
    if (source?.exempt) return '';
    const detail = normalize(source?.denomination || source?.brand || source?.businessName);
    if (detail) return detail;
    return normalize(source?.number) ? '' : TRACE_PENDING_RNPA;
  };

  const resolveProviderRneFromLot = (lot = {}) => normalizeRneRecord(safeObject(lot?.providerRne));

  const getManagerDisplay = (token, usersMap = {}) => {
    const user = safeObject(usersMap[token]);
    const raw = normalize(token);
    const fallbackName = raw && !raw.startsWith('usr_') ? raw : 'Sin responsable';
    return {
      name: normalize(user?.fullName || user?.name) || fallbackName,
      role: normalize(user?.position || user?.role || user?.sector) || 'Encargado'
    };
  };

  const renderPublicTrace = async (registro, config) => {
    const companyRne = normalizeRneRecord(safeObject(registro?.traceability?.company?.rne));
    const productRnpa = normalizeRnpaRecord(safeObject(registro?.traceability?.product?.rnpa));
    const productRnpaNumber = getTraceRnpaNumberDisplay(productRnpa);
    const productRnpaLabel = getTraceRnpaDetailDisplay(productRnpa);
    const companyRneAttachment = normalize(companyRne.attachmentUrl);
    const rnpaAttachment = normalize(productRnpa.attachmentUrl);
    const commercialName = normalize(registro?.recipeNombreComercial || registro?.traceability?.product?.nombreComercial);
    const packaging = resolvePackaging(registro);
    const frozenShelfLifeExtension = hasFrozenShelfLifeExtension(registro);
    const usersMap = safeObject(config?.usersMap);
    const allPlans = Array.isArray(registro?.lots) ? registro.lots : [];
    const traceIngredients = Array.isArray(registro?.traceability?.ingredients) ? registro.traceability.ingredients : [];

    const groupedIngredients = Object.values(allPlans.reduce((acc, item, index) => {
      const key = normalize(item?.sourceIngredientId || item?.ingredientId || `trace_${index}`);
      if (!acc[key]) {
        acc[key] = {
          sourceIngredientId: key,
          sourceIngredientName: normalize(item?.sourceIngredientName || item?.ingredientName || 'Ingrediente'),
          plans: []
        };
      }
      acc[key].plans.push(item);
      return acc;
    }, {}));

    // PT del lote (número y fila en la planilla de ingresos) y «cómo se armó el número de lote» (Lucas, 01/11/2026).
    const tracePtLabel = (lot) => {
      const pt = normalize(lot?.ptNumero);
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
    const ingredientsHtml = groupedIngredients.map((group, idx) => {
      const item = group.plans[0] || {};
      const traceIngredient = traceIngredients.find((row) => normalize(row?.ingredientId) === normalize(item?.ingredientId));
      const ingredientImage = normalize(item?.ingredientImageUrl || traceIngredient?.ingredientImageUrl);
      const mergedLots = group.plans.flatMap((plan) => (Array.isArray(plan.lots) ? plan.lots : [])).filter((lot) => Number(lot?.takeQty || 0) > 0.0001);
      const hasInfiniteStock = group.plans.some((plan) => plan?.infiniteStock || plan?.noTraceability);
      const aggregatedImages = mergedLots.flatMap((lot) => (Array.isArray(lot?.invoiceImageUrls) ? lot.invoiceImageUrls : []));
      const providerRneRows = mergedLots.map((lot) => resolveProviderRneFromLot(lot));
      const providerRneSummary = providerRneRows.find((row) => row.number) || providerRneRows.find((row) => row.observations) || providerRneRows.find((row) => row.attachmentUrl) || { number: '', observations: '', attachmentUrl: '' };
      const totalUsedQty = group.plans.reduce((sum, plan) => sum + getIngredientPlanUsedQty(plan, { hasSiblingSubstitute: group.plans.some((candidate) => candidate?.isSubstitute) }), 0);

      const lotCards = mergedLots.map((lot) => {
        const takenQty = Number(lot?.takeQty || 0);
        const availableQty = Number(lot?.availableQty || 0);
        const remainingQty = Math.max(0, availableQty - takenQty);
        const providerRne = resolveProviderRneFromLot(lot);
        const unitLabel = lot?.unit || item?.ingredientUnit || '';
        const usedPct = availableQty > 0 ? Math.max(4, Math.min(100, Math.round((takenQty / availableQty) * 100))) : 100;
        const rneText = getTraceRneDisplay(providerRne);
        const ptText = normalize(lot?.ptNumero);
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
            <div><dt><i class="fa-solid fa-dolly"></i> Ingresó</dt><dd>${escapeHtml(normalize(lot?.entryDate) ? formatIsoEs(lot.entryDate) : '-')}</dd></div>
          </dl>
          ${normalize(providerRne.observations) ? `<p class="tl-obs"><i class="fa-solid fa-circle-info"></i> ${escapeHtml(providerRne.observations)}</p>` : ''}
          ${ptText ? `<div class="tl-pt"><i class="fa-solid fa-file-shield"></i><div><strong>PT ${escapeHtml(ptText)}</strong>${lot?.ptFila ? `<span>Fila ${escapeHtml(lot.ptFila)} de la planilla de ingresos</span>` : '<span>Permiso de tránsito / certificado sanitario</span>'}</div></div>` : ''}
          ${traceLoteDetalleHtml(lot)}
          <div class="produccion-trace-card-actions tl-acciones">${Array.isArray(lot?.invoiceImageUrls) && lot.invoiceImageUrls.length ? `<sl-button variant="default" size="small" type="button" class="public-trace-btn" data-public-images='${encodeURIComponent(JSON.stringify(lot.invoiceImageUrls))}'><i slot="prefix" class="fa-solid fa-paperclip"></i>Ver adjunto (${lot.invoiceImageUrls.length})</sl-button>` : '<sl-button variant="danger" outline size="small" type="button" class="public-trace-btn public-trace-btn-missing" disabled>Sin adjuntos</sl-button>'}${Array.isArray(lot?.ptFileUrls) && lot.ptFileUrls.length ? `<sl-button variant="default" size="small" type="button" class="public-trace-btn" data-public-images='${encodeURIComponent(JSON.stringify(lot.ptFileUrls))}'><i slot="prefix" class="fa-solid fa-file-shield"></i>Ver PT (${lot.ptFileUrls.length})</sl-button>` : ''}${providerRne.attachmentUrl ? `<sl-button variant="default" size="small" type="button" class="public-trace-btn" data-public-images='${encodeURIComponent(JSON.stringify([providerRne.attachmentUrl]))}'><i slot="prefix" class="fa-regular fa-eye"></i>Ver adjunto RNE</sl-button>` : '<sl-button variant="danger" outline size="small" type="button" class="public-trace-btn public-trace-btn-missing" disabled>RNE sin adjunto</sl-button>'}</div>
        </article>`;
      }).join('');

      return `<article class="produccion-trace-ingredient-card">
        <header>
          <div class="produccion-trace-ingredient-head-main">
            <span class="produccion-trace-ingredient-index">${idx + 1}</span>
            <span class="produccion-trace-ingredient-avatar">${ingredientImage ? `<img src="${escapeHtml(ingredientImage)}" alt="${escapeHtml(item?.ingredientName || 'Ingrediente')}">` : '<i class="fa-solid fa-carrot"></i>'}</span>
            <div>
              <h6><i class="fa-solid fa-box-open"></i> ${escapeHtml(group.sourceIngredientName || item?.ingredientName || item?.ingredientId || 'Ingrediente')}</h6>
              ${group.plans.some((plan) => plan.isSubstitute && getIngredientPlanUsedQty(plan) > 0.0001) ? `<small><i class="fa-solid fa-list"></i> Desglose de cortes usados: ${escapeHtml(group.plans.filter((plan) => plan.isSubstitute && getIngredientPlanUsedQty(plan) > 0.0001).map((plan) => plan.ingredientName).join(' + ') || '-')}</small>` : ''}
              ${hasInfiniteStock ? `<small><i class="fa-solid fa-infinity"></i> ${group.plans.every(esAgua) ? 'Marca, lote y vencimiento: no aplica' : (group.plans.some((plan) => plan?.compraLocal) ? 'Comercio local (consumidor final)' : 'Stock infinito sin trazabilidad')}</small>` : ''}
              <small>Cantidad usada: ${escapeHtml(formatCompactQty(totalUsedQty, item?.unit || item?.ingredientUnit || ''))}</small>
              <small> - RNE proveedor: <strong>${escapeHtml(getTraceRneDisplay(providerRneSummary))}</strong></small>
              ${normalize(providerRneSummary.observations) ? `<small> - Obs. RNE: <strong>${escapeHtml(providerRneSummary.observations)}</strong></small>` : ''}
            </div>
          </div>
          <div class="produccion-trace-card-actions">${aggregatedImages.length ? `<sl-button variant="default" size="small" type="button" class="public-trace-btn" data-public-images='${encodeURIComponent(JSON.stringify(aggregatedImages))}'><i slot="prefix" class="fa-regular fa-images"></i>Ver adjunto (${aggregatedImages.length})</sl-button>` : '<sl-button variant="danger" outline size="small" type="button" class="public-trace-btn public-trace-btn-missing" disabled>Sin adjuntos</sl-button>'}${providerRneSummary.attachmentUrl ? `<sl-button variant="default" size="small" type="button" class="public-trace-btn" data-public-images='${encodeURIComponent(JSON.stringify([providerRneSummary.attachmentUrl]))}'><i slot="prefix" class="fa-regular fa-eye"></i>Ver adjunto RNE</sl-button>` : '<sl-button variant="danger" outline size="small" type="button" class="public-trace-btn public-trace-btn-missing" disabled>RNE sin adjunto</sl-button>'}</div>
        </header>
        <div class="produccion-trace-lots">${lotCards || (hasInfiniteStock ? `<div class="produccion-lote-infinite-note"><i class="fa-solid fa-infinity" aria-hidden="true"></i><span>${escapeHtml(infiniteNoticeFor(group.plans))}</span></div>` : '<p class="m-0">Sin lotes asociados.</p>')}</div>
      </article>`;
    }).join('') || '<p class="ingrediente-empty-list">Sin desglose de lotes para esta producción.</p>';

    const managersHtml = (Array.isArray(registro?.managers) ? registro.managers : []).map((token) => {
      const manager = getManagerDisplay(token, usersMap);
      return `<span class="produccion-trace-chip"><i class="fa-solid fa-user-tie"></i><strong>${escapeHtml(manager.name)}</strong><small>${escapeHtml(manager.role)}</small></span>`;
    }).join('') || '<span class="produccion-trace-chip"><i class="fa-solid fa-user-xmark"></i><strong>Sin responsable</strong><small>Encargado</small></span>';

    dataNode.innerHTML = `<section class="produccion-trace-v2 produccion-trace-apple-viewer">
      <div class="produccion-trace-diagram-wrap">
        <div class="produccion-trace-diagram">
          <article class="produccion-trace-summary">
            <h6><i class="fa-solid fa-diagram-project"></i> Trazabilidad ${escapeHtml(registro.id)}</h6>
            <div class="produccion-trace-grid">
              <p><strong>Empresa</strong><span>FRIGORIFICO LA JAMONERA SA</span></p>
              <p><strong>RNE empresa</strong><span>${escapeHtml(getTraceRneDisplay(companyRne))}</span></p>
              <p><strong>Producto</strong><span>${escapeHtml(registro.recipeTitle || '-')}</span></p>
              ${commercialName ? `<p><strong>Nombre comercial</strong><span>${escapeHtml(commercialName)}</span></p>` : ''}
              <p><strong>RNPA</strong><span>${escapeHtml(productRnpaNumber)}</span></p>
              ${productRnpaLabel ? `<p><strong>Detalle RNPA</strong><span>${escapeHtml(productRnpaLabel)}</span></p>` : ''}
              <p><strong>Cantidad final</strong><span>${Number(registro.quantityKg || 0).toFixed(2)} kg</span></p>
              ${frozenShelfLifeExtension ? `<p><strong>Vencimiento</strong><span>${escapeHtml(getFrozenShelfLifeExtensionLabel())}</span></p>` : ''}
              ${packaging.agingDays > 0 && packaging.packagingDate ? `<p><strong>${escapeHtml(packaging.label)}</strong><span>${escapeHtml(formatIsoEs(packaging.packagingDate))} (+${packaging.agingDays})</span></p>` : ''}
              <p><strong>Fecha</strong><span>${escapeHtml(formatDateTime(registro.createdAt))}</span></p>
              <p><strong>Estado</strong><span>${escapeHtml(registro.status || '-')}</span></p>
            </div>
            <div class="produccion-trace-card-actions">
              ${companyRneAttachment ? '<sl-button variant="default" size="small" type="button" class="public-trace-btn" id="publicCompanyRneAttachmentBtn"><i slot="prefix" class="fa-regular fa-eye"></i>Ver adjunto RNE empresa</sl-button>' : '<sl-button variant="danger" outline size="small" type="button" class="public-trace-btn public-trace-btn-missing" disabled>RNE empresa sin adjunto</sl-button>'}
              ${productRnpa.exempt ? '<sl-button variant="default" size="small" type="button" class="public-trace-btn" disabled><i slot="prefix" class="fa-solid fa-store"></i>RNPA no requerido</sl-button>' : (rnpaAttachment ? '<sl-button variant="default" size="small" type="button" class="public-trace-btn" id="publicRnpaAttachmentBtn"><i slot="prefix" class="fa-regular fa-eye"></i>Ver adjunto RNPA</sl-button>' : '<sl-button variant="danger" outline size="small" type="button" class="public-trace-btn public-trace-btn-missing" disabled>RNPA sin adjunto</sl-button>')}
            </div>
            <div class="produccion-trace-managers">${managersHtml}</div>
            <div class="public-trace-planilla-row"><sl-button variant="primary" id="publicOpenPlanillaBtn" type="button" class="public-open-planilla-btn"><i slot="prefix" class="fa-regular fa-file-lines"></i>Ver planilla</sl-button></div>
          </article>
          <div class="produccion-trace-mermaid-wrap" data-public-mermaid><div class="produccion-trace-mermaid-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner><p>Generando diagrama...</p></div></div>
          <div class="produccion-trace-ingredients">${ingredientsHtml}</div>
        </div>
      </div>
    </section>`;

    dataNode.querySelector('#publicOpenPlanillaBtn')?.addEventListener('click', async () => {
      await window.laJamoneraPlanillaProduccion?.openByRegistro?.(registro, { usersMap: safeObject(config?.usersMap) });
    });
    dataNode.querySelector('#publicCompanyRneAttachmentBtn')?.addEventListener('click', async () => openWithMainViewer([companyRneAttachment], 'Adjunto RNE empresa'));
    dataNode.querySelector('#publicRnpaAttachmentBtn')?.addEventListener('click', async () => openWithMainViewer([rnpaAttachment], 'Adjunto RNPA'));
    dataNode.querySelectorAll('[data-public-images]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        let urls = [];
        try {
          urls = JSON.parse(decodeURIComponent(btn.dataset.publicImages || '[]'));
        } catch (error) {
          urls = [];
        }
        await openWithMainViewer(urls, 'Adjuntos');
      });
    });

    // Los datos ya están armados: se muestran sin esperar al diagrama (Mermaid pesa varios MB y viene de un CDN;
    // con conexión lenta la trazabilidad quedaba oculta detrás del spinner, y para siempre si el CDN no respondía).
    // Orden: la página se revela, se muestran y pintan los datos, y recién después se ejecuta Mermaid, que ocupa
    // el procesador varios segundos en un teléfono.
    const hasDiagram = Boolean(dataNode.querySelector('[data-public-mermaid]'));
    if (hasDiagram) preloadMermaid();
    await waitForReveal();
    loadingNode.classList.add('d-none');
    dataNode.classList.remove('d-none');
    if (hasDiagram) await nextPaint();

    const mermaidHost = dataNode.querySelector('[data-public-mermaid]');
    if (mermaidHost) {
      // Todo lo del diagrama va dentro de este try: si Mermaid falla (carga, initialize o render) sólo se avisa en su
      // recuadro. Antes un error de ensureMermaid() llegaba al catch de run() y borraba los datos ya mostrados.
      try {
        const hasMermaid = await ensureMermaid();
        if (hasMermaid) {
          // Visor compartido con Producción (JS/ui/trace-diagram.js).
          await window.LJTraceDiagram.render(mermaidHost, buildDefinition(registro, { ...config, salidas: await leerSalidasPublicas(registro?.id) }));
        } else {
          mermaidHost.innerHTML = '<p class="m-0">No se pudo cargar Mermaid.</p>';
        }
      } catch (error) {
        mermaidHost.innerHTML = '<p class="m-0">No se pudo renderizar el diagrama.</p>';
      }
    }
  };

  const run = async () => {
    const id = getId();
    if (!id) {
      loadingNode.classList.add('d-none');
      dataNode.classList.remove('d-none');
      dataNode.innerHTML = '<div class="ingrediente-empty-list">No se indicó número de producción.</div>';
      return;
    }
    try {
      if (SUPABASE) {
        const bundle = await loadPublicBundle(id);
        publicBundle = { ...bundle, id };
      } else {
        await window.laJamoneraReady;
      }
      let publicTrace = safeObject(await readNode(`/public_traces/${id}`));
      if (!Object.keys(publicTrace).length) {
        const legacyRegistro = safeObject(await readNode(`/produccion/registros/${id}`));
        publicTrace = Object.keys(legacyRegistro).length
          ? { registro: legacyRegistro, config: {} }
          : {};
      }
      const registroBase = safeObject(publicTrace.registro);
      if (!Object.keys(registroBase).length) throw new Error('No encontrado');
      const registro = await enrichPublicRegistries(registroBase);
      const cfg = safeObject(publicTrace.config);
      await renderPublicTrace(registro, cfg);
    } catch (error) {
      dataNode.innerHTML = '<div class="ingrediente-empty-list">No se pudo cargar la trazabilidad pública solicitada.</div>';
    } finally {
      loadingNode.classList.add('d-none');
      dataNode.classList.remove('d-none');
    }
  };

  run();
})();
