// Capa de datos sobre Supabase con la MISMA API que JS/firebase-init.js, para que los módulos
// no cambien: window.dbLaJamoneraRest (read/write/update…), window.dbLaJamonera.ref(path)
// (once/on/off/set/update/remove/child), window.storageLaJamonera.ref().child(path)
// (put/getDownloadURL/delete), window.authLaJamonera (currentUser, onAuthStateChanged,
// signInWithEmailAndPassword, signOut) y window.laJamoneraReady.
// Las rutas "estilo Firebase" las resuelven las RPC lj_get / lj_set / lj_update de la base, que
// reconstruyen y guardan exactamente el JSON de siempre y aplican los permisos por usuario.
(function ljSupabaseInit() {
  if (window.LJ_BACKEND !== 'supabase') return;
  const CFG = window.LJ_SUPABASE;

  const CACHE_TTL_MS = 45_000;
  const INDEX_CACHE_TTL_MS = 5 * 60_000;
  const READ_TIMEOUT_MS = 60_000;
  const cache = new Map();
  const pendingReads = new Map();

  const normalizePath = (path = '') => {
    const clean = String(path || '').trim().replace(/^\/+/, '').replace(/\/+$/, '');
    return clean ? `/${clean}` : '/';
  };
  const clone = (value) => {
    if (value === undefined) return null;
    try { return JSON.parse(JSON.stringify(value)); } catch (_) { return value; }
  };
  // Al invalidar una ruta también se marcan «viejas» las lecturas de esa ruta que están en vuelo: salieron antes
  // del cambio, así que su resultado no se guarda en caché ni se comparte con quien lea después.
  const invalidateCache = (path = '/') => {
    const target = normalizePath(path);
    const overlaps = (key) => target === '/' || key === target || key.startsWith(`${target}/`) || target.startsWith(`${key}/`);
    [...cache.keys()].forEach((key) => { if (overlaps(key)) cache.delete(key); });
    pendingReads.forEach((entry, key) => { if (overlaps(key)) entry.stale = true; });
  };
  const clearCacheAll = () => { cache.clear(); pendingReads.forEach((entry) => { entry.stale = true; }); };
  const setCache = (path, value) => cache.set(normalizePath(path), { value: clone(value), ts: Date.now() });
  const isIndexPath = (path = '') => /(^|\/)(ingredientes_index|inventario_index|recetas_index|produccion_index|informes_index|reparto_index|analisis_quimicos_index|_index_meta)(\/|$)/.test(normalizePath(path));
  const getCached = (path) => {
    const key = normalizePath(path);
    const entry = cache.get(key);
    if (!entry) return { hit: false };
    if (Date.now() - entry.ts > (isIndexPath(key) ? INDEX_CACHE_TTL_MS : CACHE_TTL_MS)) { cache.delete(key); return { hit: false }; }
    return { hit: true, value: clone(entry.value) };
  };
  // Las entradas vencidas sólo se borraban al volver a pedir la misma ruta: en una sesión larga quedaban en memoria
  // copias de todo lo consultado (un inventario completo son decenas de MB). Se barren una vez por minuto.
  setInterval(() => {
    const now = Date.now();
    cache.forEach((entry, key) => { if (now - entry.ts > (isIndexPath(key) ? INDEX_CACHE_TTL_MS : CACHE_TTL_MS)) cache.delete(key); });
  }, 60_000);

  // ---------- SDK y cliente ----------
  const loadSdk = () => new Promise((resolve, reject) => {
    if (window.supabase?.createClient) { resolve(); return; }
    const s = document.createElement('script');
    s.src = CFG.sdk;
    s.integrity = CFG.sdkIntegrity;
    s.crossOrigin = 'anonymous';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('No se pudo cargar Supabase. Revisá la conexión.'));
    document.head.appendChild(s);
  });
  let client = null;
  const clientReady = loadSdk().then(() => {
    client = window.supabase.createClient(CFG.url, CFG.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'lj-sb-auth' }
    });
    window.supabaseLaJamonera = client;
    return client;
  });

  // ---------- Errores legibles ----------
  const PERMISOS = {
    sin_sesion: 'Tu sesión expiró. Volvé a iniciar sesión.',
    sin_permiso_editar: 'No tenés permiso para modificar registros guardados. Pedile acceso a un administrador.',
    sin_permiso_borrar: 'No tenés permiso para eliminar registros. Pedile acceso a un administrador.',
    ruta_no_migrada: 'Esta función ya no está disponible.'
  };
  const toError = (error, label) => {
    const raw = String(error?.message || error || '');
    const code = Object.keys(PERMISOS).find((k) => raw.includes(k));
    const out = new Error(code ? PERMISOS[code] : `Error de ${label}: ${raw}`);
    out.code = code || error?.code || '';
    out.cause = error;
    return out;
  };
  // Fallas pasajeras (se cortó la red, 429, 502/503/504, la base sin conexiones libres): se reintenta con una
  // espera creciente en vez de mostrar el error al primer tropiezo.
  //  · Lecturas: hasta 3 intentos.
  //  · Escrituras (lj_set / lj_update): sólo si el servidor contestó 429 o 503, es decir, cuando rechazó el pedido
  //    sin ejecutarlo. Repetirlas es inocuo (guardan el mismo valor en la misma ruta). Ante un corte de red o un
  //    tiempo agotado NO se repiten: no se sabe si llegaron.
  const RETRY_WAITS_MS = [700, 2000];
  const READ_RPCS = new Set(['lj_get', 'lj_keys', 'lj_get_many', 'lj_sizes']);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const isTransientFailure = (status, error, isRead) => {
    if (status === 429 || status === 503) return true;
    if (!isRead) return false;
    if (status === 502 || status === 504) return true;
    // supabase-js devuelve status 0 y el texto del TypeError cuando fetch no llegó a conectar.
    return !status && /failed to fetch|networkerror|load failed|network request failed/i.test(String(error?.message || ''));
  };
  const rpc = async (fn, args, label) => {
    await clientReady;
    const isRead = READ_RPCS.has(fn);
    for (let attempt = 0; ; attempt += 1) {
      let timer;
      const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`Se agotó el tiempo de ${label}. Revisá la conexión a internet.`)), READ_TIMEOUT_MS); });
      try {
        const { data, error, status } = await Promise.race([client.rpc(fn, args), timeout]);
        if (!error) return data;
        if (attempt >= RETRY_WAITS_MS.length || navigator.onLine === false || !isTransientFailure(status, error, isRead)) throw toError(error, label);
      } finally { clearTimeout(timer); }
      await sleep(RETRY_WAITS_MS[attempt] + Math.random() * 400);
    }
  };

  // ---------- Auth (forma de Firebase) ----------
  let currentSession = null;
  const authListeners = new Set();
  const userFromSession = (session) => {
    if (!session?.user) return null;
    return {
      uid: session.user.id,
      email: session.user.email,
      metadata: session.user.user_metadata || {},
      getIdToken: async () => {
        await clientReady;
        const { data } = await client.auth.getSession();
        if (!data?.session) throw new Error('Sesión expirada');
        return data.session.access_token;
      }
    };
  };
  const authReady = clientReady.then(async () => {
    const { data } = await client.auth.getSession();
    currentSession = data?.session || null;
    client.auth.onAuthStateChange((_event, session) => {
      const before = currentSession?.user?.id || '';
      currentSession = session || null;
      if ((session?.user?.id || '') !== before) clearCacheAll();
      authListeners.forEach((cb) => { try { cb(userFromSession(currentSession)); } catch (e) { console.error(e); } });
    });
    return userFromSession(currentSession);
  });

  window.authLaJamonera = {
    get currentUser() { return userFromSession(currentSession); },
    onAuthStateChanged(cb, onError) {
      authListeners.add(cb);
      authReady.then((user) => cb(user), (error) => onError?.(error));
      return () => authListeners.delete(cb);
    },
    async signInWithEmailAndPassword(email, password) {
      await clientReady;
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) { const e = new Error(error.message); e.code = 'auth/invalid-credential'; throw e; }
      currentSession = data.session;
      return { user: userFromSession(data.session) };
    },
    async signOut() {
      await clientReady;
      clearCacheAll();
      await client.auth.signOut();
      currentSession = null;
    },
    async setPersistence() {}
  };

  const waitForAuth = async () => {
    const user = await authReady;
    if (currentSession?.user) return userFromSession(currentSession);
    if (!user) throw new Error('Usuario no autenticado.');
    return user;
  };

  // ---------- Lecturas (con lectura por partes para colecciones grandes) ----------
  // Colecciones pesadas: se leen por partes (claves + lotes de registros) con 3 pedidos en paralelo.
  const CHUNKED_READS = { '/inventario/items': 20, '/produccion/registros': 50, '/produccion/auditoria': 60, '/produccion/reservas': 200, '/Reparto/registros': 200, '/public_traces': 30 };
  const readChunked = async (key, size) => {
    const keys = await rpc('lj_keys', { p_path: key }, `lectura de ${key}`);
    if (!keys || !keys.length) return null;
    const batches = [];
    // Inventario: lotes armados por tamaño (los registros con mucho historial van solos).
    const sizes = key === '/inventario/items' ? await rpc('lj_sizes', { p_path: key }, `lectura de ${key}`).catch(() => null) : null;
    if (sizes) {
      const MAX_BYTES = 250_000;
      let current = []; let bytes = 0;
      keys.forEach((k) => {
        const b = Number(sizes[k] || 0);
        if (current.length && (bytes + b > MAX_BYTES || current.length >= size)) { batches.push(current); current = []; bytes = 0; }
        current.push(k); bytes += b;
      });
      if (current.length) batches.push(current);
    } else {
      for (let i = 0; i < keys.length; i += size) batches.push(keys.slice(i, i + size));
    }
    const parts = new Array(batches.length);
    let next = 0;
    const worker = async () => {
      while (next < batches.length) {
        const idx = next++;
        parts[idx] = await rpc('lj_get_many', { p_path: key, p_keys: batches[idx] }, `lectura de ${key}`);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    // Mismo orden de claves que Firebase (alfabético).
    const out = {};
    parts.forEach((part) => Object.assign(out, part || {}));
    return out;
  };
  // Reservas de stock: sólo importan las activas (las liberadas son historial y ya son miles).
  const readActiveReservations = async () => {
    await clientReady;
    const { data, error } = await client.from('produccion_reservas').select('id, raw').eq('estado', 'active');
    if (error) return readChunked('/produccion/reservas', CHUNKED_READS['/produccion/reservas']);
    const out = {};
    (data || []).forEach((row) => { if (row.raw) out[row.id] = row.raw; });
    return Object.keys(out).length ? out : null;
  };
  const readRemote = async (key) => {
    if (key === '/produccion/reservas') return readActiveReservations();
    if (CHUNKED_READS[key]) return readChunked(key, CHUNKED_READS[key]);
    if (key === '/inventario') {
      const [config, items, indexes] = await Promise.all([readRemote('/inventario/config'), readRemote('/inventario/items'), readRemote('/inventario/indexes')]);
      return stripEmpty({ config, items, indexes });
    }
    if (key === '/produccion') {
      const parts = ['config', 'registros', 'auditoria', 'reservas', 'drafts', 'sequence'];
      const values = await Promise.all(parts.map((p) => readRemote(`/produccion/${p}`)));
      return stripEmpty(Object.fromEntries(parts.map((p, i) => [p, values[i]])));
    }
    if (key === '/Reparto') {
      const parts = ['registros', 'clients', 'vehicles', 'xlsxConfig', 'localities', 'sequenceByDate', 'productIndex'];
      const values = await Promise.all(parts.map((p) => readRemote(`/Reparto/${p}`)));
      return stripEmpty(Object.fromEntries(parts.map((p, i) => [p, values[i]])));
    }
    return rpc('lj_get', { p_path: key }, `lectura de ${key}`);
  };
  const stripEmpty = (obj) => {
    const out = {};
    Object.entries(obj).forEach(([k, v]) => { if (v !== null && v !== undefined) out[k] = v; });
    return Object.keys(out).length ? out : null;
  };

  // "Foto" de cada registro de las colecciones que la app guarda enteras (Reparto, ingredientes, inventario,
  // recetas): al escribir la colección completa sólo se mandan los registros que cambiaron desde que se leyeron
  // (antes, cada salida de productos reescribía uno por uno los ~2.200 repartos). Tampoco pisa cambios ajenos
  // en registros que este usuario no tocó.
  const MAP_PARENTS = new Set(['/Reparto/registros', '/Reparto/clients', '/Reparto/vehicles', '/Reparto/productIndex', '/ingredientes/items', '/ingredientes/familias', '/inventario/items', '/recetas']);
  const childSnap = new Map();
  const snapJson = (v) => { try { return JSON.stringify(v === undefined ? null : v); } catch (_) { return null; } };
  const snapChildren = (base, obj) => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
    Object.entries(obj).forEach(([k, v]) => childSnap.set(`${base}/${k}`, snapJson(v)));
  };
  const snapFromRead = (key, value) => {
    if (!value || typeof value !== 'object') return;
    if (MAP_PARENTS.has(key)) snapChildren(key, value);
    else if (key === '/Reparto') ['clients', 'vehicles', 'productIndex', 'registros'].forEach((p) => snapChildren(`/Reparto/${p}`, value[p]));
    else if (key === '/ingredientes') { snapChildren('/ingredientes/items', value.items); snapChildren('/ingredientes/familias', value.familias); }
    else if (key === '/inventario') snapChildren('/inventario/items', value.items);
    else {
      const parent = key.slice(0, key.lastIndexOf('/'));
      if (MAP_PARENTS.has(parent)) childSnap.set(key, snapJson(value));
    }
  };
  const read = async (path) => {
    await waitForAuth();
    const key = normalizePath(path);
    const cached = getCached(key);
    if (cached.hit) return cached.value;
    const pending = pendingReads.get(key);
    // Una lectura en vuelo se comparte sólo si nadie escribió en esa ruta desde que salió.
    if (pending && !pending.stale) return clone(await pending.promise);
    const entry = { stale: false, promise: null };
    entry.promise = readRemote(key)
      .then((value) => {
        // Si mientras tanto se escribió en la ruta, el valor puede ser viejo: se entrega a quien lo pidió, pero no se cachea.
        if (!entry.stale) { setCache(key, value); snapFromRead(key, value); }
        return value;
      })
      .finally(() => { if (pendingReads.get(key) === entry) pendingReads.delete(key); });
    pendingReads.set(key, entry);
    return clone(await entry.promise);
  };

  // ---------- Escrituras ----------
  const syncIndexAfterWrite = async (path, value, mode) => {
    const service = window.laJamoneraIndexService;
    if (!service?.syncAfterWrite) return;
    try {
      await service.syncAfterWrite({ path: normalizePath(path), value: clone(value), mode });
      ['/ingredientes_index', '/inventario_index', '/recetas_index', '/produccion_index', '/informes_index', '/reparto_index', '/_index_meta'].forEach(invalidateCache);
    } catch (error) {
      console.warn('[Supabase indexes] No se pudo sincronizar el indice.', normalizePath(path), error);
    }
  };
  const setRemote = (key, value) => rpc('lj_set', { p_path: key, p_value: value === undefined ? null : value }, `escritura de ${key}`);
  // Igual que firebase-init: las raíces grandes se escriben hijo por hijo (sin borrar los que no vienen).
  const writeMapChildren = async (base, value) => {
    const entries = Object.entries(value && typeof value === 'object' && !Array.isArray(value) ? value : {})
      .map(([k, v]) => [k, v, snapJson(v)])
      .filter(([k, , json]) => json === null || childSnap.get(`${base}/${k}`) !== json);
    for (let i = 0; i < entries.length; i += 8) {
      await Promise.all(entries.slice(i, i + 8).map(async ([k, v, json]) => {
        await setRemote(`${base}/${k}`, v === undefined ? null : v);
        if (json !== null) childSnap.set(`${base}/${k}`, json);
      }));
    }
  };
  const writeChunkedRoot = async (key, value) => {
    const obj = value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    if (!obj) return setRemote(key, value);
    if (key === '/inventario') { await setRemote('/inventario/config', obj.config || {}); return writeMapChildren('/inventario/items', obj.items || {}); }
    if (key === '/ingredientes') {
      await setRemote('/ingredientes/config', obj.config || {});
      await writeMapChildren('/ingredientes/familias', obj.familias || {});
      return writeMapChildren('/ingredientes/items', obj.items || {});
    }
    if (key === '/recetas') return writeMapChildren('/recetas', obj);
    if (key === '/Reparto') {
      await setRemote('/Reparto/sequenceByDate', obj.sequenceByDate || {});
      await setRemote('/Reparto/localities', Array.isArray(obj.localities) ? obj.localities : []);
      await setRemote('/Reparto/xlsxConfig', obj.xlsxConfig || {});
      for (const part of ['clients', 'vehicles', 'productIndex', 'registros']) await writeMapChildren(`/Reparto/${part}`, obj[part] || {});
      return null;
    }
    return setRemote(key, value);
  };

  const write = async (path, value) => {
    await waitForAuth();
    const key = normalizePath(path);
    const cleanValue = value === undefined ? null : value;
    await writeChunkedRoot(key, clone(cleanValue));
    { const parent = key.slice(0, key.lastIndexOf('/')); if (MAP_PARENTS.has(parent)) childSnap.set(key, snapJson(cleanValue)); }
    invalidateCache(key);
    setCache(key, cleanValue);
    await syncIndexAfterWrite(key, cleanValue, 'write');
    return { ok: true };
  };
  const update = async (path, value) => {
    await waitForAuth();
    const key = normalizePath(path);
    const cleanValue = value === undefined ? null : value;
    await rpc('lj_update', { p_path: key, p_patch: clone(cleanValue) }, `actualización de ${key}`);
    invalidateCache(key);
    Object.keys(cleanValue || {}).forEach((k) => {
      invalidateCache(`${key === '/' ? '' : key}/${k}`);
      childSnap.delete(`${key === '/' ? '' : key}/${k}`);
    });
    childSnap.delete(key);
    await syncIndexAfterWrite(key, cleanValue, 'update');
    return { ok: true };
  };

  window.dbLaJamoneraRest = {
    read,
    write,
    update,
    rawWrite: write,
    rawUpdate: update,
    bulkUpdate: update,
    primeCache: (path, value) => setCache(path, value),
    clearCache: (path = '') => { if (!path) clearCacheAll(); else invalidateCache(path); }
  };

  // ---------- ref(path) estilo Firebase (subconjunto usado por el sitio) ----------
  const snapshotOf = (key, value) => ({ key: key.split('/').pop() || null, val: () => clone(value), exists: () => value !== null && value !== undefined });
  // personas no se publica en Realtime (tiene pin_hash): sólo los índices.
  const REALTIME = [
    { re: /^\/(ingredientes_index|inventario_index|recetas_index|reparto_index|produccion_index|informes_index|analisis_quimicos_index|_index_meta)(\/|$)/, table: 'rtdb_raw' }
  ];
  const listeners = new Map();
  const makeRef = (path) => {
    const key = normalizePath(path);
    return {
      key: key.split('/').pop() || null,
      toString: () => key,
      child: (sub) => makeRef(`${key}/${sub}`),
      async once() {
        await waitForAuth();
        const value = await readRemote(key);
        return snapshotOf(key, value);
      },
      set: async (value) => { await waitForAuth(); await setRemote(key, value === undefined ? null : value); invalidateCache(key); },
      update: async (value) => { await waitForAuth(); await rpc('lj_update', { p_path: key, p_patch: value }, `actualización de ${key}`); invalidateCache(key); },
      remove: async () => { await waitForAuth(); await setRemote(key, null); invalidateCache(key); },
      on(event, cb) {
        if (event !== 'value') return cb;
        // El primer aviso sale de la caché cuando la ruta se acaba de leer (antes repetía la lectura completa: en el
        // inicio eran ~1,2 MB de índices pedidos dos veces). Los avisos por cambios releen y dejan la caché al día,
        // así el que se entera del cambio y vuelve a leer no dispara otra descarga.
        const fire = async (fresh) => {
          try {
            if (fresh) invalidateCache(key);
            cb(snapshotOf(key, await read(key)));
          } catch (e) { console.warn('[Supabase realtime]', key, e); }
        };
        waitForAuth().then(() => fire(false)).catch(() => {});
        const rule = REALTIME.find((r) => r.re.test(key));
        if (rule) {
          clientReady.then(() => {
            let timer = null;
            const debounced = () => { clearTimeout(timer); timer = setTimeout(() => fire(true), 400); };
            const filter = rule.table === 'rtdb_raw' ? { filter: `path=eq.${key.split('/').slice(0, 2).join('/')}` } : {};
            const channel = client.channel(`lj:${key}:${Math.random().toString(36).slice(2, 7)}`)
              .on('postgres_changes', { event: '*', schema: 'public', table: rule.table, ...filter }, debounced)
              .subscribe();
            listeners.set(cb, channel);
          });
        }
        return cb;
      },
      off(_event, cb) {
        const channel = listeners.get(cb);
        if (channel && client) client.removeChannel(channel);
        listeners.delete(cb);
      },
      async transaction(fn) {
        await waitForAuth();
        const current = await readRemote(key);
        const next = fn(clone(current));
        if (next === undefined) return { committed: false, snapshot: snapshotOf(key, current) };
        await setRemote(key, next);
        invalidateCache(key);
        return { committed: true, snapshot: snapshotOf(key, next) };
      }
    };
  };
  window.dbLaJamonera = { ref: (path = '/') => makeRef(path), goOnline() {}, goOffline() {} };

  // ---------- Storage (bucket "archivos", URLs públicas) ----------
  const storagePath = (p) => String(p || '').replace(/^\/+/, '');
  // Toda foto se guarda en WebP reducida (una portada de 3 MB queda en ~100 KB). Portadas, avatares y
  // fotos de proveedores a 1024 px; facturas y adjuntos a 2000 px para que se sigan leyendo.
  // Se conserva el nombre del archivo (la URL ya la calculó quien sube). Si no achica, va el original.
  const COMPRESSIBLE = /^image\/(jpeg|png|webp|bmp)$/i;
  const toWebp = async (file, path) => {
    if (!file || !COMPRESSIBLE.test(file.type || '') || file.size < 120 * 1024 || typeof createImageBitmap !== 'function') return file;
    const small = /^(ingredientes|recetas|informes\/users|analisis_quimicos\/users|reparto\/vehiculos|inventario\/proveedores\/avatar|produccion\/logo)/.test(path);
    const maxSize = small ? 1024 : 2000;
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close?.();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', small ? 0.84 : 0.86));
      return blob && blob.type === 'image/webp' && blob.size < file.size ? blob : file;
    } catch (_) {
      return file;
    }
  };
  // Subidas: como mucho 3 a la vez (una factura de varias hojas abría una conexión por hoja y Storage contestaba
  // 429 «too_many_connections») y con reintento ante fallas pasajeras. Repetir es seguro: misma ruta y upsert.
  const MAX_UPLOADS = 3;
  const UPLOAD_RETRY_WAITS_MS = [1000, 2500, 5000];
  const UPLOAD_TIMEOUT_MS = 90_000;
  let uploadsRunning = 0;
  const uploadQueue = [];
  const acquireUploadSlot = () => {
    if (uploadsRunning < MAX_UPLOADS) { uploadsRunning += 1; return Promise.resolve(); }
    return new Promise((resolve) => uploadQueue.push(resolve));
  };
  // Si hay alguien esperando, el lugar pasa directo (sin liberar el contador).
  const releaseUploadSlot = () => { const next = uploadQueue.shift(); if (next) next(); else uploadsRunning -= 1; };
  const isTransientUploadError = (error) => {
    const status = Number(error?.status || error?.statusCode || 0);
    const text = `${error?.name || ''} ${error?.message || ''} ${error?.error || ''}`;
    return status === 429 || status >= 500 || /too[_ ]many|rate limit|timed? ?out|failed to fetch|networkerror|load failed|StorageUnknownError/i.test(text);
  };
  const makeStorageRef = (path = '') => ({
    fullPath: storagePath(path),
    child: (sub) => makeStorageRef(`${storagePath(path)}${path ? '/' : ''}${storagePath(sub)}`),
    async put(file, metadata = {}) {
      await waitForAuth();
      const body = await toWebp(file, storagePath(path));
      await acquireUploadSlot();
      try {
        for (let attempt = 0; ; attempt += 1) {
          // Tope por intento: una subida colgada (red que se cae sin cortar la conexión) ocupaba su lugar para siempre
          // y con 3 así se trababan todas las siguientes. Al vencer cuenta como falla pasajera: se reintenta (upsert,
          // misma ruta) y el finally libera el lugar.
          let uploadTimer = 0;
          const uploadTimeout = new Promise((resolve) => {
            uploadTimer = setTimeout(() => resolve({ error: { message: 'Upload timed out' } }), UPLOAD_TIMEOUT_MS);
          });
          const { error } = await Promise.race([client.storage.from(CFG.bucket).upload(storagePath(path), body, {
            upsert: true, contentType: body !== file ? 'image/webp' : (metadata.contentType || file?.type || undefined), cacheControl: '3600'
          }), uploadTimeout]).finally(() => clearTimeout(uploadTimer));
          if (!error) break;
          if (attempt >= UPLOAD_RETRY_WAITS_MS.length || navigator.onLine === false || !isTransientUploadError(error)) {
            throw new Error(`No se pudo subir el archivo: ${error.message}`);
          }
          console.warn('[Supabase storage] subida fallida, se reintenta', storagePath(path), error.message);
          await sleep(UPLOAD_RETRY_WAITS_MS[attempt] + Math.random() * 500);
        }
      } finally { releaseUploadSlot(); }
      return { ref: makeStorageRef(path), metadata: { fullPath: storagePath(path) } };
    },
    async getDownloadURL() {
      await clientReady;
      return client.storage.from(CFG.bucket).getPublicUrl(storagePath(path)).data.publicUrl;
    },
    async delete() {
      await waitForAuth();
      const { error } = await client.storage.from(CFG.bucket).remove([storagePath(path)]);
      if (error) throw new Error(`No se pudo borrar el archivo: ${error.message}`);
    }
  });
  window.storageLaJamonera = { ref: (path = '') => makeStorageRef(path) };

  window.appLaJamonera = { name: 'laJamonera', backend: 'supabase' };
  // Igual que Firebase: resuelve con el usuario actual o null (sin sesión).
  window.laJamoneraReady = authReady.then(() => userFromSession(currentSession));
})();
