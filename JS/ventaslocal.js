// Ventas del local (ventaslocal.html): comprobantes de InfoManager IM5 que la Edge Function `api`
// copia a Supabase (im5_comprobantes / im5_items). Lee con RLS (admin o permiso «Ver ventas»),
// arma KPIs/gráficos con el RPC ventas_resumen y muestra la salud de la sincronización
// (ventas_config.estado). La config (días, horas, intervalo, KPIs) se guarda con ventas_config_guardar;
// las credenciales de IM5 van a Vault por /ventas/credenciales (solo admin).
(function ventasLocalModule() {
  const $ = (id) => document.getElementById(id);
  const TZ = 'America/Argentina/Buenos_Aires';
  const POR_PAGINA = window.matchMedia('(max-width: 767.98px)').matches ? 25 : 50;
  const notify = (type, title, message) => window.laJamoneraNotify?.show({ type, title, message });
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // «JAMON CRUDO EXPORTACION» → «Jamon crudo exportacion»: los nombres de IM5 vienen en mayúsculas y cuestan leer en las tarjetas.
  const oracion = (v) => { const s = String(v || '').trim().toLowerCase(); return s ? s[0].toUpperCase() + s.slice(1) : ''; };
  const fmtPesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
  const fmtPesos2 = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtNum = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
  const fmtFechaHora = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const fmtHora = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const pesos = (n) => fmtPesos.format(Number(n) || 0);
  const pesos2 = (n) => fmtPesos2.format(Number(n) || 0);

  const ERRORES = {
    sin_permiso_ventas: 'No tenés permiso para ver las ventas.',
    sin_credenciales: 'Faltan las credenciales de IM5: cargalas en Configuración → Conexión IM5.',
    ocupada: 'Ya hay una actualización en curso. Esperá un momento.',
    admin_required: 'Solo un administrador puede cambiar la conexión con IM5.',
    base_invalida: 'La base de datos no tiene un formato válido.',
    base_no_encontrada: 'IM5 no encuentra esa empresa. Poné el nombre de la base, el mismo que usás en el login de IM5 (ej. frigolajamonera01_base).',
    usuario_invalido: 'Falta el usuario.',
    password_requerida: 'Falta la contraseña.',
    horario_invalido: 'El horario no es válido: «desde» tiene que ser antes que «hasta».',
    intervalo_invalido: 'El intervalo no es válido.',
    dias_invalidos: 'Elegí al menos un día válido.',
    empresas_invalidas: 'Elegí al menos una empresa.',
    tipos_invalidos: 'Los tipos de comprobante no son válidos.',
    mail_invalido: 'Algún mail no es válido.',
    sin_mail_avisos: 'No hay mails guardados para los avisos.',
    fecha_invalida: 'La fecha no es válida.',
    antes_de_inicio: 'Esa fecha es anterior al inicio configurado.',
    mp_token_invalido: 'El token no tiene el formato de Mercado Pago (APP_USR-…).',
    mp_token_rechazado: 'Mercado Pago rechazó ese token.',
    mp_otra_cuenta: 'Ese token es de otra cuenta de Mercado Pago.',
    mp_token_vencido: 'El token de Mercado Pago venció: cargá el nuevo en Configuración → Mercado Pago.',
    ninjapos_clave_formato: 'Esa no parece la clave de NinjaPos: copiala completa del archivo.',
    ninjapos_clave_invalida: 'NinjaPos rechazó la clave (mal copiada o revocada).',
    ninjapos_ip_no_permitida: 'NinjaPos no permite pedidos desde este servidor (lista de IP).',
    ninjapos_mp_desconectado: 'Mercado Pago está desconectado en NinjaPos.',
    ninjapos_sin_token: 'NinjaPos no entregó el token.'
  };
  const textoError = (e) => {
    const m = String(e?.message || e?.error || e || '');
    const k = Object.keys(ERRORES).find((key) => m.includes(key));
    if (k) return ERRORES[k];
    if (/im5_401|im5_login/.test(m)) return 'IM5 rechazó el usuario o la contraseña.';
    if (/im5_sin_respuesta|im5_5\d\d/.test(m)) return 'InfoManager no respondió. Probá de nuevo en un rato.';
    return m || 'Error inesperado.';
  };

  // ---------- Fechas (hora de Argentina) ----------
  const isoAR = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const sumarDias = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const diasEntre = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
  const finDeMes = (iso) => { const d = new Date(`${iso.slice(0, 7)}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return d.toISOString().slice(0, 10); };
  const mesAnteriorDe = (iso) => { const d = new Date(`${iso.slice(0, 7)}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 10); };
  const diaSemana = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
  const fechaCorta = (iso) => { const [y, m, d] = iso.split('-'); return `${d}/${m}${y !== isoAR().slice(0, 4) ? `/${y.slice(2)}` : ''}`; };
  const haceCuanto = (ts) => {
    if (!ts) return 'nunca';
    const min = Math.round((Date.now() - Date.parse(ts)) / 60000);
    if (min < 1) return 'recién';
    if (min < 60) return `hace ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `hace ${h} h${min % 60 ? ` ${min % 60} min` : ''}`;
    return `hace ${Math.floor(h / 24)} d`;
  };
  const enCuanto = (ts) => {
    if (!ts) return '';
    const min = Math.round((Date.parse(ts) - Date.now()) / 60000);
    if (min <= 0) return 'en un momento';
    if (min < 60) return `en ${min} min`;
    const d = new Date(ts);
    return isoAR(d) === isoAR() ? `hoy ${fmtHora.format(d)}` : `${new Intl.DateTimeFormat('es-AR', { timeZone: TZ, weekday: 'short' }).format(d)} ${fmtHora.format(d)}`;
  };

  function rangoDe(clave) {
    const hoy = isoAR();
    if (clave === 'hoy') return { desde: hoy, hasta: hoy };
    if (clave === 'ayer') { const a = sumarDias(hoy, -1); return { desde: a, hasta: a }; }
    if (clave === 'semana') { const dow = (diaSemana(hoy) + 6) % 7; return { desde: sumarDias(hoy, -dow), hasta: hoy }; }
    if (clave === 'mes') return { desde: `${hoy.slice(0, 7)}-01`, hasta: hoy };
    if (clave === 'mesant') { const ini = mesAnteriorDe(hoy); return { desde: ini, hasta: finDeMes(ini) }; }
    return null;
  }
  // Período con qué comparar: el mes contra el mes anterior a la misma altura; el resto, el mismo largo justo antes.
  function rangoComparar(r, clave) {
    if (clave === 'mes') {
      const ini = mesAnteriorDe(r.desde); const largo = diasEntre(r.desde, r.hasta);
      const hasta = sumarDias(ini, largo); const fin = finDeMes(ini);
      return { desde: ini, hasta: hasta > fin ? fin : hasta, texto: 'el mes anterior a la misma altura' };
    }
    if (clave === 'mesant') { const ini = mesAnteriorDe(r.desde); return { desde: ini, hasta: finDeMes(ini), texto: 'el mes anterior' }; }
    if (clave === 'semana') { return { desde: sumarDias(r.desde, -7), hasta: sumarDias(r.hasta, -7), texto: 'la semana pasada a la misma altura' }; }
    const largo = diasEntre(r.desde, r.hasta) + 1;
    return { desde: sumarDias(r.desde, -largo), hasta: sumarDias(r.hasta, -largo), texto: largo === 1 ? (clave === 'hoy' ? 'ayer' : 'el día anterior') : `los ${largo} días anteriores` };
  }

  // ---------- Estado ----------
  const st = {
    sb: null, me: null, cfg: {}, estado: {},
    clave: 'hoy', rango: rangoDe('hoy'), empresa: null, comparar: true,
    turno: null, cajeras: [], // filtro por turno ('manana' hasta 16:29 · 'tarde' desde 16:30) y por cajera (usuario IM5 en mayúsculas)
    pagina: 0, total: 0, buscar: '', topModo: 'importe',
    resumen: null, resumenComp: null, charts: {}, corriendo: false
  };

  // ---------- KPIs ----------
  // color: franja de arriba de la tarjeta (índice de la paleta de los gráficos).
  const KPIS = [
    { key: 'total', titulo: 'Total vendido', icono: 'fa-sack-dollar', color: 0 },
    { key: 'comprobantes', titulo: 'Comprobantes', icono: 'fa-receipt', color: 5 },
    { key: 'ticket', titulo: 'Ticket promedio', icono: 'fa-basket-shopping', color: 4 },
    { key: 'turnos', titulo: 'Mañana / tarde', icono: 'fa-clock', color: 0 },
    { key: 'producto', titulo: 'Producto estrella ($)', icono: 'fa-star', color: 2 },
    { key: 'productoCant', titulo: 'Más vendido (cantidad)', icono: 'fa-weight-hanging', color: 6 },
    { key: 'medios', titulo: 'Medios de cobro', icono: 'fa-credit-card', color: 1 },
    { key: 'nc', titulo: 'Notas de crédito', icono: 'fa-rotate-left', color: 8 },
    { key: 'cajas', titulo: 'Caja que más vendió', icono: 'fa-cash-register', color: 3 },
    { key: 'hora', titulo: 'Hora pico', icono: 'fa-clock', color: 9 },
    { key: 'letras', titulo: 'Factura A / B', icono: 'fa-file-invoice', color: 7 }
  ];
  const KPI_POR_KEY = Object.fromEntries(KPIS.map((k) => [k.key, k]));

  function delta(actual, antes, { invertir = false } = {}) {
    if (!st.comparar || antes == null) return '';
    const a = Number(actual) || 0; const b = Number(antes) || 0;
    if (!b && !a) return '<span class="vl-delta is-igual">= sin cambios</span>';
    if (!b) return '<span class="vl-delta is-sube"><i class="fa-solid fa-arrow-trend-up"></i> nuevo</span>';
    const p = ((a - b) / Math.abs(b)) * 100;
    if (Math.abs(p) < 0.5) return '<span class="vl-delta is-igual">= igual</span>';
    const sube = p > 0;
    const bien = invertir ? !sube : sube;
    return `<span class="vl-delta ${bien ? 'is-sube' : 'is-baja'}"><i class="fa-solid fa-arrow-trend-${sube ? 'up' : 'down'}"></i> ${fmtNum.format(Math.round(Math.abs(p) * 10) / 10)}%</span>`;
  }
  // Minigráfico (SVG en línea, sin librería): área + línea con la evolución del período.
  function sparkline(valores, color) {
    const v = valores.map((x) => Number(x) || 0);
    if (v.length < 2 || !v.some(Boolean)) return '';
    const W = 120; const H = 34; const max = Math.max(...v); const min = Math.min(...v, 0);
    const pts = v.map((y, i) => [(i / (v.length - 1)) * W, H - 3 - ((y - min) / (max - min || 1)) * (H - 6)]);
    const linea = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
    return `<svg class="vl-kpi-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <path d="${linea}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  // Barra de proporciones (medios, A/B, cajas) con leyenda corta.
  function barraParte(partes) {
    const tot = partes.reduce((s, p) => s + Math.max(0, Number(p.valor) || 0), 0);
    if (!tot) return '';
    return `<div class="vl-kpi-barra">${partes.map((p) => `<i style="width:${((Math.max(0, Number(p.valor) || 0) / tot) * 100).toFixed(2)}%;background:${p.color}" title="${esc(p.nombre)} · ${fmtNum.format(Math.round((p.valor / tot) * 1000) / 10)}%"></i>`).join('')}</div>`;
  }
  // Serie para los minigráficos: por día si el período tiene varios días, si no por hora.
  function serie(r, campo) {
    if (st.rango.desde !== st.rango.hasta && (r.por_dia || []).length > 1) {
      const por = Object.fromEntries(r.por_dia.map((x) => [x.fecha, x]));
      const out = []; for (let d = st.rango.desde; d <= st.rango.hasta; d = sumarDias(d, 1)) { const x = por[d]; out.push(x ? (campo === 'ticket' ? Number(x.total) / Math.max(1, Number(x.cant)) : Number(x[campo])) : 0); }
      return out;
    }
    const horas = [...(r.por_hora || [])].sort((a, b) => a.hora - b.hora);
    return horas.map((x) => (campo === 'ticket' ? Number(x.total) / Math.max(1, Number(x.cant)) : Number(x[campo])));
  }
  // Medios tildados en la tarjeta «Medio de cobro principal» (se recuerdan en este navegador; null = sólo el principal).
  const MEDIOS_LS = 'lj.ventas.mediosKpi';
  function mediosElegidos() { try { const v = JSON.parse(localStorage.getItem(MEDIOS_LS)); return Array.isArray(v) ? v : null; } catch { return null; } }
  function guardarMedios(v) { try { if (v) localStorage.setItem(MEDIOS_LS, JSON.stringify(v)); else localStorage.removeItem(MEDIOS_LS); } catch { /* sin storage */ } }
  // Al tildar en el menú se actualizan valor, nota, barra y botón de la tarjeta sin reemplazarla
  // (reemplazarla cerraría el menú y no se podría tildar varios seguidos).
  function tocarMedio(ev) {
    const menu = ev.target.closest?.('.vl-med-menu'); if (!menu || !st.resumen) return;
    const items = [...menu.querySelectorAll('sl-menu-item[type="checkbox"]')];
    const v = ev.detail?.item?.value;
    if (v === '__todos' || v === '__ninguno') items.forEach((it, k) => { it.checked = v === '__todos' || k === 0; });
    else if (!items.some((it) => it.checked)) ev.detail.item.checked = true; // siempre queda al menos uno
    guardarMedios(items.filter((it) => it.checked).map((it) => it.value));
    const card = menu.closest('.vl-kpi'); const cont = $('vlKpis');
    const i = kpisActivos().indexOf('medios');
    const h = kpiHtml('medios', st.resumen, st.comparar ? st.resumenComp : null);
    const t = document.createElement('template'); t.innerHTML = h; const nuevo = t.content.firstElementChild;
    for (const sel of ['.vl-kpi-valor', '.vl-kpi-sub', '.vl-kpi-extra', '.vl-med-btn']) {
      const a = card.querySelector(sel); const b = nuevo.querySelector(sel);
      if (a && b) { a.className = b.className; a.innerHTML = b.innerHTML; }
    }
    if (cont._htmls && i >= 0) cont._htmls[i] = h;
  }
  function kpiHtml(key, r, c) {
    const def = KPI_POR_KEY[key];
    if (!def) return '';
    // Cargando: skeleton como los indicadores del inicio (ícono, título, valor, nota y la franja de abajo).
    if (!r) {
      const w = [62, 48, 55, 70, 44, 58, 50, 66, 40, 60][KPIS.indexOf(def) % 10];
      return `<article class="vl-kpi is-skeleton" aria-busy="true"><div class="vl-kpi-tit"><sl-skeleton effect="sheen" class="vl-sk-ico"></sl-skeleton><sl-skeleton effect="sheen" class="vl-sk-txt" style="width:${w}%"></sl-skeleton></div>
        <sl-skeleton effect="sheen" class="vl-sk-valor"></sl-skeleton><sl-skeleton effect="sheen" class="vl-sk-txt vl-sk-chico" style="width:${w + 14}%"></sl-skeleton>
        <sl-skeleton effect="sheen" class="vl-sk-extra"></sl-skeleton></article>`;
    }
    const P = NEUTROS(); const color = P[0];
    let valor = '—'; let sub = ''; let chico = false; let extra = ''; let foto = ''; let accion = '';
    if (r) {
      if (key === 'total') { valor = pesos(r.neto); sub = `${delta(r.neto, c?.neto)}${c ? `<span>antes ${pesos(c.neto)}</span>` : ''}`; extra = sparkline(serie(r, 'total'), color); }
      if (key === 'comprobantes') { valor = fmtNum.format(r.comprobantes); sub = `${delta(r.comprobantes, c?.comprobantes)}${c ? `<span>antes ${fmtNum.format(c.comprobantes)}</span>` : ''}`; extra = sparkline(serie(r, 'cant'), color); }
      if (key === 'ticket') { valor = pesos2(r.ticket); sub = `${delta(r.ticket, c?.ticket)}${c ? `<span>antes ${pesos(c.ticket)}</span>` : ''}`; extra = sparkline(serie(r, 'ticket'), color); }
      if (key === 'producto' || key === 'productoCant') {
        const p = (key === 'producto' ? r.top_importe : r.top_cantidad)?.[0];
        chico = true; valor = p ? esc(oracion(p.desc || p.cod)) : 'Sin datos';
        sub = p ? (key === 'producto' ? `${pesos(p.importe)} · ${fmtNum.format(p.cantidad)} ${esc(p.unidad || '')}` : `${fmtNum.format(p.cantidad)} ${esc(p.unidad || '')} · ${pesos(p.importe)}`) : (r.sin_items ? 'Faltan bajar productos' : '');
        const vk = p && st.catalogoListo ? vinculoDe(p.cod, st.catalogoListo) : null;
        if (vk?.item?.img) foto = `<img class="vl-kpi-foto" src="${esc((window.ljThumb || String)(vk.item.img, 360))}" alt="" loading="lazy">`;
        // Sin badge del producto vinculado (pedido de Lucas 29/12): la foto ya lo identifica.
      }
      if (key === 'medios') {
        // Medios tildables (pedido de Lucas 29/12): se suman los tildados; sin elección guardada, sólo el principal.
        const ms = (r.por_medio || []).filter((x) => Number(x.total) > 0); const m = ms[0]; const tot = ms.reduce((s, x) => s + Number(x.total || 0), 0);
        const guard = mediosElegidos(); let sel = new Set(ms.filter((x) => guard ? guard.includes(x.medio) : x === m).map((x) => x.medio));
        if (!sel.size && m) sel = new Set([m.medio]); // nada tildado (o medios que no están en el período): el principal
        const elegidos = ms.filter((x) => sel.has(x.medio)); const suma = elegidos.reduce((s, x) => s + Number(x.total || 0), 0);
        const pct = (v) => `${fmtNum.format(Math.round((Number(v) / tot) * 1000) / 10)}%`;
        if (!m) { chico = true; valor = 'Sin datos'; }
        else if (elegidos.length === 1) { chico = true; valor = esc(elegidos[0].medio); sub = `${pct(suma)} · ${pesos(suma)}`; }
        else { valor = pesos(suma); sub = `<span>${elegidos.length} medios · ${pct(suma)} del total</span>`; }
        extra = barraParte(ms.map((x) => ({ nombre: x.medio, valor: Number(x.total), color: sel.has(x.medio) ? P[0] : 'var(--lj-border-strong)' })));
        // Menú desplegable (no agranda la tarjeta): un ítem tildable por medio + Todos / Ninguno.
        if (ms.length > 1) {
          accion = `<sl-dropdown class="vl-med-dd" hoist stay-open-on-select placement="bottom-end" distance="4">
            <button type="button" slot="trigger" class="vl-med-btn" title="Elegir medios a sumar" aria-label="Elegir medios a sumar"><i class="fa-solid fa-sliders"></i>${sel.size > 1 ? `<b>${sel.size}</b>` : ''}</button>
            <sl-menu class="vl-med-menu">${ms.map((x) => `<sl-menu-item type="checkbox" value="${esc(x.medio)}" ${sel.has(x.medio) ? 'checked' : ''}><span class="vl-med-n">${esc(x.medio)}</span><span slot="suffix" class="vl-med-v">${pesos(x.total)} · ${pct(x.total)}</span></sl-menu-item>`).join('')}
            <sl-divider></sl-divider><sl-menu-item value="__todos">Tildar todos</sl-menu-item><sl-menu-item value="__ninguno">Sólo el principal</sl-menu-item></sl-menu></sl-dropdown>`;
        }
      }
      if (key === 'nc') {
        valor = pesos(r.nc_total); sub = `<span>${r.nc_cant} nota${r.nc_cant === 1 ? '' : 's'}</span>${delta(r.nc_total, c?.nc_total, { invertir: true })}`;
        const pct = Number(r.facturado) ? (Number(r.nc_total) / Number(r.facturado)) * 100 : 0;
        extra = `<div class="vl-kpi-medidor" title="${fmtNum.format(Math.round(pct * 10) / 10)}% de lo facturado"><i style="width:${Math.min(100, pct * 10).toFixed(1)}%;background:${color}"></i></div><small class="vl-kpi-mini">${fmtNum.format(Math.round(pct * 10) / 10)}% de lo facturado</small>`;
      }
      if (key === 'cajas') {
        const us = (r.por_usuario || []).filter((x) => Number(x.total) > 0); const u = us[0];
        chico = true; valor = u ? esc(nombreCajera(u.usuario)) : 'Sin datos';
        sub = u ? `${pesos(u.total)} · ${fmtNum.format(u.cant)} comp.` : '';
        extra = barraParte(us.slice(0, 6).map((x, i) => ({ nombre: x.usuario, valor: Number(x.total), color: P[(i + 3) % 10] })));
      }
      if (key === 'hora') {
        const hs = [...(r.por_hora || [])].sort((a, b) => a.hora - b.hora);
        const h = [...hs].sort((a, b) => Number(b.total) - Number(a.total))[0];
        valor = h ? `${String(h.hora).padStart(2, '0')}–${String(h.hora + 1).padStart(2, '0')} h` : '—';
        sub = h ? `${pesos(h.total)} · ${h.cant} comp.` : '';
        const max = Math.max(1, ...hs.map((x) => Number(x.total)));
        extra = hs.length ? `<div class="vl-kpi-horas">${hs.map((x) => `<i style="height:${Math.max(8, (Number(x.total) / max) * 100).toFixed(0)}%;background:${x === h ? color : 'var(--lj-border-strong)'}" title="${x.hora} h · ${pesos(x.total)}"></i>`).join('')}</div>` : '';
      }
      if (key === 'turnos') {
        // Totales de cada turno con el filtro de cajera pero sin el de turno: así se comparan aunque haya un turno elegido.
        const t = (k) => (r.por_turno || []).find((x) => x.turno === k) || { total: 0, cant: 0 };
        const m = t('manana'); const ta = t('tarde'); const tot = Number(m.total) + Number(ta.total);
        const cm = P[0]; const ct = P[1];
        chico = true;
        valor = `<span class="vl-ab ${st.turno === 'tarde' ? 'is-apagado' : ''}"><b class="vl-turno-tag">Mañana</b> ${pesos(m.total)}</span><span class="vl-ab ${st.turno === 'manana' ? 'is-apagado' : ''}"><b class="vl-turno-tag">Tarde</b> ${pesos(ta.total)}</span>`;
        sub = tot ? `${fmtNum.format(Math.round((Number(m.total) / tot) * 1000) / 10)}% a la mañana · ${fmtNum.format(m.cant)} y ${fmtNum.format(ta.cant)} comp.` : '';
        extra = barraParte([{ nombre: 'Mañana (hasta 16:29)', valor: Number(m.total), color: cm }, { nombre: 'Tarde (desde 16:30)', valor: Number(ta.total), color: ct }]);
      }
      if (key === 'letras') {
        const a = (r.por_letra || []).find((x) => x.letra === 'A'); const b = (r.por_letra || []).find((x) => x.letra === 'B');
        chico = true; valor = `<span class="vl-ab"><b style="color:${P[3]}">A</b> ${pesos(a?.total || 0)}</span><span class="vl-ab"><b style="color:${P[4]}">B</b> ${pesos(b?.total || 0)}</span>`;
        const tot = Number(a?.total || 0) + Number(b?.total || 0);
        sub = tot ? `${fmtNum.format(Math.round((Number(a?.total || 0) / tot) * 1000) / 10)}% a empresas` : '';
        extra = barraParte([{ nombre: 'Factura A', valor: Number(a?.total || 0), color: P[3] }, { nombre: 'Factura B', valor: Number(b?.total || 0), color: P[4] }]);
      }
    }
    return `<article class="vl-kpi ${r ? '' : 'is-cargando'} ${foto ? 'con-foto' : ''}" style="--k:${color}">
      <div class="vl-kpi-tit"><span class="vl-kpi-ico"><i class="fa-solid ${def.icono}"></i></span><span>${esc(def.titulo)}</span>${accion}</div>
      ${foto}<div class="vl-kpi-valor ${chico ? 'is-chico' : ''}">${valor}</div><div class="vl-kpi-sub">${sub}</div>${extra ? `<div class="vl-kpi-extra">${extra}</div>` : ''}</article>`;
  }
  const kpisActivos = () => (Array.isArray(st.cfg.kpis) && st.cfg.kpis.length ? st.cfg.kpis : KPIS.map((k) => k.key)).filter((k) => KPI_POR_KEY[k]);
  // Sólo se reemplazan las tarjetas que cambiaron: repintar todas hacía que la animación de entrada se
  // repitiera (los KPIs «cargaban dos veces» al llegar el catálogo, la config o el tema).
  function pintarKpis() {
    const cont = $('vlKpis');
    const htmls = kpisActivos().map((k) => kpiHtml(k, st.resumen, st.comparar ? st.resumenComp : null));
    const previos = cont._htmls || [];
    if (previos.length !== htmls.length) { cont.innerHTML = htmls.join(''); cont._htmls = htmls; return; }
    htmls.forEach((h, i) => {
      if (h === previos[i]) return;
      const nodo = cont.children[i];
      const t = document.createElement('template'); t.innerHTML = h;
      const nuevo = t.content.firstElementChild;
      // Ya visible (no viene del skeleton): sin animación de entrada.
      if (nodo && !nodo.classList.contains('is-skeleton')) nuevo.style.animation = 'none';
      if (nodo) nodo.replaceWith(nuevo); else cont.append(nuevo);
    });
    cont._htmls = htmls;
  }

  // ---------- Gráficos (ECharts) ----------
  // Se dibujan sólo con la pestaña «Gráficos» a la vista: un gráfico iniciado en un panel oculto mide 0 y
  // queda aplastado. Al mostrar la pestaña se dibuja (o se ajusta el tamaño).
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || undefined;
  const oscuro = () => document.documentElement.classList.contains('sl-theme-dark');
  // Tarjetas de KPIs con un solo tono (azul, celeste y gris): pedido de Lucas 29/12, sin multicolor, degradados ni fondos detrás de los íconos, y tampoco todo oscuro.
  const NEUTROS = () => { const n = oscuro() ? ['#60a5fa', '#bfdbfe', '#64748b'] : ['#2563eb', '#93c5fd', '#cbd5e1']; return Array.from({ length: 10 }, (_, i) => n[i % 3]); };
  const PALETA = () => (oscuro()
    ? ['#60a5fa', '#94a3b8', '#bfdbfe', '#3b82f6', '#64748b', '#93c5fd', '#cbd5e1', '#1d4ed8', '#475569', '#dbeafe']
    : ['#2563eb', '#94a3b8', '#93c5fd', '#1e3a8a', '#64748b', '#60a5fa', '#cbd5e1', '#1d4ed8', '#334155', '#bfdbfe']);
  const DIAS_SEM = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const esMovil = () => window.matchMedia('(max-width: 767.98px)').matches;
  const graficosVisibles = () => $('vlTabs')?.querySelector('sl-tab[panel="graficos"]')?.active;
  const corto = (v) => (Math.abs(v) >= 1e6 ? `${fmtNum.format(Math.round(v / 1e5) / 10)} M` : Math.abs(v) >= 1e3 ? `${fmtNum.format(Math.round(v / 1e3))} k` : fmtNum.format(v));
  // Colores lisos, sin degradado (pedido de Lucas 29/12). Horizontal: el color fuerte es el segundo; vertical y áreas: el primero.
  const degrade = (c1, c2, horizontal = false) => (horizontal ? c2 : c1);
  const aclarar = (hex, a) => `${hex}${Math.round(a * 255).toString(16).padStart(2, '0')}`;

  function chart(id) {
    const el = $(id);
    if (!window.echarts || !el) return null;
    if (el.querySelector('.vl-vacio')) el.innerHTML = '';
    if (!st.charts[id]) st.charts[id] = window.echarts.init(el, null, { renderer: 'canvas' });
    return st.charts[id];
  }
  function baseOpts() {
    const texto = css('--lj-muted'); const borde = css('--lj-border'); const fuerte = css('--lj-text');
    const fuente = css('--sl-font-sans') || 'Inter, system-ui, sans-serif';
    return {
      color: PALETA(),
      textStyle: { fontFamily: fuente, color: texto, fontSize: 12.5 },
      legend: { textStyle: { color: fuerte, fontSize: 12.5, fontWeight: 500 }, itemWidth: 12, itemHeight: 8, icon: 'roundRect' },
      grid: { left: 8, right: 14, top: 28, bottom: 6, containLabel: true },
      tooltip: { trigger: 'axis', backgroundColor: css('--lj-surface'), borderColor: borde, borderWidth: 1, padding: [10, 14], textStyle: { color: fuerte, fontSize: 13, fontFamily: fuente }, extraCssText: 'border-radius:8px;box-shadow:0 8px 24px rgba(15,23,42,.14)' },
      xAxis: { axisLine: { lineStyle: { color: borde } }, axisTick: { show: false }, axisLabel: { color: texto, fontSize: 12, fontWeight: 500, margin: 10 }, splitLine: { show: false } },
      yAxis: { axisLabel: { color: texto, fontSize: 12, fontWeight: 500, formatter: corto }, splitLine: { lineStyle: { color: borde, type: 'dashed' } } }
    };
  }
  function vacio(id, texto = 'Sin ventas en este período') {
    const c = st.charts[id]; if (c) { c.dispose(); delete st.charts[id]; }
    $(id).innerHTML = `<div class="vl-vacio">${esc(texto)}</div>`;
  }
  function pintarGraficos() {
    const r = st.resumen;
    if (!r || !graficosVisibles()) { st.graficosPendientes = true; return; }
    // ECharts se baja recién la primera vez que se muestran los gráficos (la pestaña de entrada es Comprobantes).
    if (!window.echarts) {
      st.graficosPendientes = true;
      window.ljLib?.('echarts').then((ok) => { if (ok) pintarGraficos(); else notify('error', 'Gráficos', 'No se pudo cargar la librería de gráficos.'); });
      return;
    }
    st.graficosPendientes = false;
    const c = st.comparar ? st.resumenComp : null;
    const P = PALETA();
    const texto = css('--lj-text'); const muted = css('--lj-muted'); const superficie = css('--lj-surface');

    // Por día: cada barra con el color de su día de la semana; la comparación como línea con área.
    // Con un solo día no aporta: se oculta («por hora» y «medios» quedan lado a lado).
    const unDia = st.rango.desde === st.rango.hasta;
    $('vlGDia').closest('.vl-card').hidden = unDia;
    if (unDia) { const c0 = st.charts.vlGDia; if (c0) { c0.dispose(); delete st.charts.vlGDia; } }
    else if (!(r.por_dia || []).length) vacio('vlGDia');
    else {
      const dias = []; for (let d = st.rango.desde; d <= st.rango.hasta; d = sumarDias(d, 1)) dias.push(d);
      const porDia = Object.fromEntries((r.por_dia || []).map((x) => [x.fecha, Number(x.total)]));
      const conVenta = dias.filter((d) => porDia[d]);
      const promedio = conVenta.length ? conVenta.reduce((s, d) => s + porDia[d], 0) / conVenta.length : 0;
      $('vlNotaDia').textContent = conVenta.length > 1 ? `Promedio por día con ventas: ${pesos(promedio)}` : '';
      const series = [{
        name: 'Período', type: 'bar', barMaxWidth: 38,
        data: dias.map((d) => { const col = P[0]; return { value: porDia[d] || 0, itemStyle: { color: degrade(col, aclarar(col, 0.55)), borderRadius: [4, 4, 0, 0] } }; }),
        markLine: conVenta.length > 1 ? { symbol: 'none', silent: true, data: [{ yAxis: promedio }], lineStyle: { color: muted, type: 'dotted', width: 1.5 }, label: { formatter: () => 'promedio', color: muted, fontSize: 11, position: 'insideEndTop' } } : undefined
      }];
      if (c && (c.por_dia || []).length) {
        const cr = rangoComparar(st.rango, st.clave);
        const cd = Object.fromEntries((c.por_dia || []).map((x) => [x.fecha, Number(x.total)]));
        series.push({ name: 'Comparación', type: 'line', smooth: true, symbol: 'circle', symbolSize: 6, z: 3,
          data: dias.map((_, i) => cd[sumarDias(cr.desde, i)] || 0),
          lineStyle: { color: P[4], width: 2, type: 'dashed' }, itemStyle: { color: P[4] },
          areaStyle: { color: degrade(aclarar(P[4], 0.22), aclarar(P[4], 0)) } });
      }
      const o = baseOpts();
      chart('vlGDia')?.setOption({ ...o,
        legend: series.length > 1 ? { top: 0, right: 0, textStyle: { color: muted, fontSize: 12.5 }, itemWidth: 14, itemHeight: 8, data: [{ name: 'Período', itemStyle: { color: P[0] } }, 'Comparación'] } : undefined,
        tooltip: { ...o.tooltip, valueFormatter: pesos, formatter: undefined, axisPointer: { type: 'shadow' } },
        xAxis: { ...o.xAxis, type: 'category', data: dias.map((d) => `${DIAS_SEM[diaSemana(d)]} ${fechaCorta(d)}`), axisLabel: { color: muted, hideOverlap: true } },
        yAxis: { ...o.yAxis, type: 'value' }, series }, true);
    }

    // Por hora: barras que van de frío a caliente según cuánto se vendió.
    if (!(r.por_hora || []).length) vacio('vlGHora', 'Sin horas registradas');
    else {
      const horas = r.por_hora.map((x) => x.hora); const min = Math.min(...horas); const max = Math.max(...horas);
      const lista = []; for (let h = min; h <= max; h++) lista.push(h);
      const por = Object.fromEntries(r.por_hora.map((x) => [x.hora, Number(x.total)]));
      const tope = Math.max(...Object.values(por));
      const o = baseOpts();
      chart('vlGHora')?.setOption({ ...o,
        tooltip: { ...o.tooltip, valueFormatter: pesos, axisPointer: { type: 'shadow' } },
        visualMap: { show: false, min: 0, max: tope || 1, dimension: 1, inRange: { color: oscuro() ? ['#1e3a8a', '#60a5fa'] : ['#bfdbfe', '#1d4ed8'] } },
        xAxis: { ...o.xAxis, type: 'category', data: lista.map((h) => `${String(h).padStart(2, '0')} h`) }, yAxis: { ...o.yAxis, type: 'value' },
        series: [{ type: 'bar', data: lista.map((h) => por[h] || 0), barMaxWidth: 28, itemStyle: { borderRadius: [4, 4, 0, 0] } }] }, true);
    }

    // Medios de cobro: anillo con el total en el centro.
    const medios = (r.por_medio || []).filter((m) => Number(m.total) > 0);
    if (!medios.length) vacio('vlGMedios');
    else {
      const tot = medios.reduce((s, m) => s + Number(m.total), 0);
      chart('vlGMedios')?.setOption({
        color: P, textStyle: { fontFamily: 'Inter, sans-serif', color: muted },
        tooltip: { ...baseOpts().tooltip, trigger: 'item', formatter: (p) => `<b>${esc(p.name)}</b><br>${pesos(p.value)} · ${fmtNum.format(p.percent)}%` },
        legend: { bottom: 0, type: 'plain', textStyle: { color: muted, fontSize: 12.5 }, itemWidth: 12, itemHeight: 12, icon: 'rect' },
        title: { text: corto(tot), subtext: 'cobrado', left: 'center', top: '35%', textStyle: { color: texto, fontSize: 18, fontWeight: 800 }, subtextStyle: { color: muted, fontSize: 11 } },
        series: [{ type: 'pie', radius: ['50%', '74%'], center: ['50%', '44%'], padAngle: 2, itemStyle: { borderRadius: 0, borderColor: superficie, borderWidth: 2 },
          label: { show: true, formatter: (p) => `${fmtNum.format(Math.round(p.percent))}%`, color: texto, fontWeight: 700, fontSize: 11 },
          labelLine: { length: 6, length2: 6 },
          data: medios.map((m) => ({ name: m.medio, value: Number(m.total) })) }]
      }, true);
    }

    // Top productos: cada barra de un color, con el importe/cantidad al final.
    const top = (st.topModo === 'cantidad' ? r.top_cantidad : r.top_importe) || [];
    if (!top.length) vacio('vlGTop', r.sin_items ? 'Todavía se están bajando los productos de estas ventas' : 'Sin productos en este período');
    else {
      const filas = [...top].reverse();
      const campo = st.topModo === 'cantidad' ? 'cantidad' : 'importe';
      const o = baseOpts();
      chart('vlGTop')?.setOption({ ...o,
        tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' }, formatter: (ps) => { const p = filas[ps[0].dataIndex]; return `<b>${esc(p.desc || p.cod)}</b><br>${pesos(p.importe)} · ${fmtNum.format(p.cantidad)} ${esc(p.unidad || '')}`; } },
        grid: { ...o.grid, right: 70 },
        xAxis: { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, show: !esMovil() } },
        yAxis: { type: 'category', data: filas.map((p) => { const t = oracion(p.desc || p.cod || ''); return t.length > 25 ? `${t.slice(0, 24)}…` : t; }), axisLabel: { color: css('--lj-text'), fontSize: 12.5, fontWeight: 500 }, axisLine: { lineStyle: { color: css('--lj-border') } }, axisTick: { show: false } },
        series: [{ type: 'bar', barMaxWidth: 20,
          data: filas.map((p, i) => { const col = P[0]; return { value: Number(p[campo]), itemStyle: { color: degrade(aclarar(col, 0.55), col, true), borderRadius: [0, 4, 4, 0] } }; }),
          label: { show: true, position: 'right', color: css('--lj-text'), fontSize: 12, fontWeight: 600, formatter: (x) => (campo === 'importe' ? corto(x.value) : fmtNum.format(x.value)) } }]
      }, true);
    }

    // Ventas por caja: barras horizontales por usuario.
    const cajas = (r.por_usuario || []).filter((u) => Number(u.total) > 0);
    if (!cajas.length) vacio('vlGCajas');
    else {
      const filas = [...cajas].slice(0, 8).reverse();
      const o = baseOpts();
      chart('vlGCajas')?.setOption({ ...o,
        tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' }, formatter: (ps) => { const u = filas[ps[0].dataIndex]; return `<b>${esc(u.usuario)}</b><br>${pesos(u.total)} · ${fmtNum.format(u.cant)} comprobantes`; } },
        grid: { ...o.grid, right: 64 },
        xAxis: { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, show: !esMovil() } },
        yAxis: { type: 'category', data: filas.map((u) => u.usuario), axisLabel: { color: texto, fontSize: 11 }, axisLine: { lineStyle: { color: css('--lj-border') } }, axisTick: { show: false } },
        series: [{ type: 'bar', barMaxWidth: 22,
          data: filas.map((u, i) => { const col = P[0]; return { value: Number(u.total), itemStyle: { color: degrade(aclarar(col, 0.55), col, true), borderRadius: [0, 4, 4, 0] } }; }),
          label: { show: true, position: 'right', color: css('--lj-text'), fontSize: 12, fontWeight: 600, formatter: (x) => corto(x.value) } }]
      }, true);
    }

    // Empresa (anillo interno) y factura A / B (anillo externo).
    const emps = (r.por_empresa || []).filter((e) => Number(e.total) > 0);
    const letras = (r.por_letra || []).filter((l) => Number(l.total) > 0);
    if (!emps.length && !letras.length) vacio('vlGEmpresa');
    else {
      const nombreEmp = { 1: 'Facturación', 2: 'Registradoras' };
      chart('vlGEmpresa')?.setOption({
        textStyle: { fontFamily: 'Inter, sans-serif', color: muted },
        tooltip: { ...baseOpts().tooltip, trigger: 'item', formatter: (p) => `<b>${esc(p.name)}</b><br>${pesos(p.value)} · ${fmtNum.format(p.percent)}%` },
        legend: { bottom: 0, type: 'plain', textStyle: { color: muted, fontSize: 12.5 }, itemWidth: 12, itemHeight: 12, icon: 'rect' },
        series: [
          { name: 'Empresa', type: 'pie', radius: ['0%', '38%'], center: ['50%', '45%'], itemStyle: { borderColor: superficie, borderWidth: 2 },
            label: { position: 'inner', color: '#fff', fontWeight: 700, fontSize: 11, formatter: (p) => `${fmtNum.format(Math.round(p.percent))}%` },
            data: emps.map((e, i) => ({ name: esMovil() ? `Emp. ${e.empresa}` : `Empresa ${e.empresa} · ${nombreEmp[e.empresa] || ''}`.trim(), value: Number(e.total), itemStyle: { color: [P[0], P[5], P[2]][i % 3] } })) },
          { name: 'Factura', type: 'pie', radius: ['50%', '72%'], center: ['50%', '45%'], padAngle: 2, itemStyle: { borderColor: superficie, borderWidth: 2 },
            label: { color: texto, fontWeight: 700, fontSize: 11, formatter: (p) => `${p.name.replace('Factura ', '')} ${fmtNum.format(Math.round(p.percent))}%` },
            labelLine: { length: 6, length2: 6 },
            data: letras.map((l) => ({ name: `Factura ${l.letra}`, value: Number(l.total), itemStyle: { color: l.letra === 'A' ? P[3] : P[4] } })) }
        ]
      }, true);
    }
    pintarGraficosExtra();
    pintarGraficosConc();
    requestAnimationFrame(ajustarGraficos);
  }

  // ---- Gráficos extra (función ventas_graficos): mañana/tarde por día, ticket por día, mapa de calor, día de la semana,
  // tamaño de tickets, medios por día, ranking completo de productos y cajeras por turno. Mismos filtros que arriba.
  const GX_IDS = ['vlGTicketDia', 'vlGCalor', 'vlGSemana', 'vlGTickets', 'vlGMedioDia'];
  const claveGx = () => `${st.rango.desde}|${st.rango.hasta}|${st.empresa || ''}|${st.turno || ''}|${st.cajeras.join(',')}`;
  function datosGx() {
    const clave = claveGx();
    if (st.gx?.clave === clave) return st.gx.promesa;
    const promesa = st.sb.rpc('ventas_graficos', { p_desde: st.rango.desde, p_hasta: st.rango.hasta, p_empresa: st.empresa || null,
      p_turno: st.turno, p_usuarios: st.cajeras.length ? st.cajeras : null }).then(({ data, error }) => { if (error) throw error; return data; });
    st.gx = { clave, promesa };
    promesa.catch(() => { if (st.gx?.clave === clave) st.gx = null; });
    return promesa;
  }
  const etiquetaTramo = (t) => (t.hasta == null ? `más de ${corto(t.desde)}` : Number(t.desde) === 0 ? `hasta ${corto(t.hasta)}` : `${corto(t.desde)} a ${corto(t.hasta)}`);
  async function pintarGraficosExtra() {
    const clave = claveGx();
    let g;
    try { g = await datosGx(); } catch (e) { GX_IDS.forEach((id) => vacio(id, textoError(e))); return; }
    if (claveGx() !== clave || !graficosVisibles() || !window.echarts || !g) return;
    const r = st.resumen || {};
    const P = PALETA(); const texto = css('--lj-text'); const muted = css('--lj-muted'); const borde = css('--lj-border');
    const unDia = st.rango.desde === st.rango.hasta;
    const dias = []; for (let d = st.rango.desde; d <= st.rango.hasta; d = sumarDias(d, 1)) dias.push(d);
    const etq = (d) => `${DIAS_SEM[diaSemana(d)]} ${fechaCorta(d)}`;

    // Datos clave arriba de los gráficos.
    const conVenta = (r.por_dia || []).filter((x) => Number(x.total) > 0);
    const hp = [...(r.por_hora || [])].sort((a, b) => Number(b.total) - Number(a.total))[0];
    const hechos = [
      ['Vendido', pesos(r.neto || 0)],
      !unDia && conVenta.length ? ['Promedio por día', pesos(conVenta.reduce((s, x) => s + Number(x.total), 0) / conVenta.length)] : null,
      !unDia && g.mejor_dia ? ['Mejor día', `${etq(g.mejor_dia.fecha)} · ${corto(g.mejor_dia.total)}`] : null,
      !unDia && g.peor_dia && conVenta.length > 1 ? ['Día más flojo', `${etq(g.peor_dia.fecha)} · ${corto(g.peor_dia.total)}`] : null,
      hp ? ['Hora pico', `${String(hp.hora).padStart(2, '0')} h · ${corto(hp.total)}`] : null,
      ['Ticket promedio', pesos(r.ticket || 0)],
      ['Productos distintos', fmtNum.format((g.productos || []).length)]
    ].filter(Boolean);
    $('vlGHechos').innerHTML = hechos.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('');

    // Ventas por día apiladas mañana / tarde (+ comparación como línea).
    if (!unDia && (g.dia_turno || []).length) {
      const val = (d, t) => Number((g.dia_turno.find((x) => x.fecha === d && x.turno === t) || {}).total || 0);
      const series = [
        { name: 'Mañana', type: 'bar', stack: 't', barMaxWidth: 38, itemStyle: { color: P[0] }, data: dias.map((d) => val(d, 'manana')) },
        { name: 'Tarde', type: 'bar', stack: 't', barMaxWidth: 38, itemStyle: { color: P[2], borderRadius: [4, 4, 0, 0] }, data: dias.map((d) => val(d, 'tarde')) }
      ];
      const c = st.comparar ? st.resumenComp : null;
      if (c && (c.por_dia || []).length) {
        const cr = rangoComparar(st.rango, st.clave);
        const cd = Object.fromEntries((c.por_dia || []).map((x) => [x.fecha, Number(x.total)]));
        series.push({ name: 'Comparación (total)', type: 'line', smooth: true, symbol: 'circle', symbolSize: 6, z: 3, data: dias.map((_, i) => cd[sumarDias(cr.desde, i)] || 0), lineStyle: { color: P[4], width: 2, type: 'dashed' }, itemStyle: { color: P[4] } });
      }
      const o = baseOpts();
      chart('vlGDia')?.setOption({ ...o, legend: { ...o.legend, top: 0, right: 0 }, grid: { ...o.grid, top: 34 },
        tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' }, formatter: (ps) => { const tot = ps.filter((p) => p.seriesName !== 'Comparación (total)').reduce((s, p) => s + Number(p.value || 0), 0);
          return `<b>${esc(ps[0].axisValue)}</b><br>${ps.map((p) => `${p.marker}${esc(p.seriesName)}: <b>${pesos(p.value)}</b>`).join('<br>')}<br>Total: <b>${pesos(tot)}</b>`; } },
        xAxis: { ...o.xAxis, type: 'category', data: dias.map(etq), axisLabel: { ...o.xAxis.axisLabel, hideOverlap: true } }, yAxis: { ...o.yAxis, type: 'value' }, series }, true);
    }

    // Ticket promedio (línea) y comprobantes (barras) por día.
    $('vlGTicketDia').closest('.vl-card').hidden = unDia;
    if (!unDia) {
      const pd = Object.fromEntries((r.por_dia || []).map((x) => [x.fecha, x]));
      const o = baseOpts();
      if (!(r.por_dia || []).length) vacio('vlGTicketDia');
      else chart('vlGTicketDia')?.setOption({ ...o, legend: { ...o.legend, top: 0, right: 0 }, grid: { ...o.grid, top: 34 },
        tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' } },
        xAxis: { ...o.xAxis, type: 'category', data: dias.map(etq), axisLabel: { ...o.xAxis.axisLabel, hideOverlap: true } },
        yAxis: [{ ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => fmtNum.format(v) } }, { ...o.yAxis, type: 'value', splitLine: { show: false } }],
        series: [
          { name: 'Comprobantes', type: 'bar', barMaxWidth: 30, itemStyle: { color: P[6], borderRadius: [3, 3, 0, 0] }, data: dias.map((d) => Number(pd[d]?.cant || 0)), tooltip: { valueFormatter: (v) => fmtNum.format(v) } },
          { name: 'Ticket promedio', type: 'line', yAxisIndex: 1, smooth: true, symbol: 'circle', symbolSize: 6, lineStyle: { color: P[0], width: 2.5 }, itemStyle: { color: P[0] },
            data: dias.map((d) => (Number(pd[d]?.cant) ? Math.round(Number(pd[d].total) / Number(pd[d].cant)) : null)), tooltip: { valueFormatter: (v) => (v == null ? '—' : pesos(v)) } }
        ] }, true);
    }

    // Mapa de calor día de la semana × hora.
    const dh = g.dia_hora || [];
    if (!dh.length) vacio('vlGCalor', 'Sin horas registradas');
    else {
      const horas = dh.map((x) => x.hora); const hMin = Math.min(...horas); const hMax = Math.max(...horas);
      const hs = []; for (let h = hMin; h <= hMax; h++) hs.push(h);
      const conDato = [1, 2, 3, 4, 5, 6, 0].filter((d) => dh.some((x) => x.dow === d)); // lunes primero
      const datos = []; let tope = 0;
      conDato.forEach((d, yi) => hs.forEach((h, xi) => { const x = dh.find((z) => z.dow === d && z.hora === h); const v = x ? Number(x.total) : 0; tope = Math.max(tope, v); datos.push([xi, yi, v, x ? Number(x.cant) : 0, Math.sqrt(Math.max(0, v))]); }));
      const o = baseOpts();
      const NOMD = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
      chart('vlGCalor')?.setOption({ textStyle: o.textStyle, grid: { left: 8, right: 14, top: 8, bottom: 44, containLabel: true },
        tooltip: { ...o.tooltip, trigger: 'item', formatter: (p) => `<b>${NOMD[conDato[p.value[1]]]} ${String(hs[p.value[0]]).padStart(2, '0')} h</b><br>${pesos(p.value[2])} · ${fmtNum.format(p.value[3])} comp.` },
        xAxis: { type: 'category', data: hs.map((h) => `${String(h).padStart(2, '0')} h`), axisLine: { show: false }, axisTick: { show: false }, axisLabel: o.xAxis.axisLabel },
        yAxis: { type: 'category', data: conDato.map((d) => DIAS_SEM[d]), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: texto, fontSize: 12.5, fontWeight: 500 } },
        // Color por raíz cuadrada: con una hora pico muy alta, el resto ya no queda todo del mismo celeste.
        visualMap: { dimension: 4, min: 0, max: Math.sqrt(tope) || 1, orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 10, itemHeight: 160, text: ['más', 'menos'], textStyle: { color: muted, fontSize: 11.5 },
          inRange: { color: oscuro() ? ['#1c212a', '#1e3a8a', '#60a5fa'] : ['#f1f5f9', '#93c5fd', '#1d4ed8'] } },
        series: [{ type: 'heatmap', data: datos, itemStyle: { borderColor: css('--lj-surface'), borderWidth: 2, borderRadius: 3 },
          label: { show: !esMovil() && hs.length <= 14, formatter: (p) => (p.value[2] ? corto(p.value[2]) : ''), fontSize: 10.5, color: texto } }] }, true);
    }

    // Promedio por día de la semana (total del día ÷ días con venta).
    const ds = g.dia_semana || [];
    if (!ds.length) vacio('vlGSemana');
    else {
      const orden = [1, 2, 3, 4, 5, 6, 0].filter((d) => ds.some((x) => x.dow === d));
      const o = baseOpts();
      chart('vlGSemana')?.setOption({ ...o,
        tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' }, formatter: (ps) => { const x = ds.find((z) => z.dow === orden[ps[0].dataIndex]); return `<b>${esc(ps[0].axisValue)}</b><br>Promedio: <b>${pesos(ps[0].value)}</b><br>${fmtNum.format(x.dias)} día(s) · ${pesos(x.total)} en total`; } },
        xAxis: { ...o.xAxis, type: 'category', data: orden.map((d) => DIAS_SEM[d]) }, yAxis: { ...o.yAxis, type: 'value' },
        series: [{ type: 'bar', barMaxWidth: 34, itemStyle: { color: P[0], borderRadius: [4, 4, 0, 0] }, data: orden.map((d) => { const x = ds.find((z) => z.dow === d); return Math.round(Number(x.total) / Math.max(1, Number(x.dias))); }),
          label: { show: !esMovil(), position: 'top', color: texto, fontSize: 11.5, fontWeight: 600, formatter: (x) => corto(x.value) } }] }, true);
    }

    // Tamaño de los tickets (cuántos comprobantes caen en cada tramo de importe).
    const tk = g.tickets || [];
    if (!tk.some((t) => Number(t.cant))) vacio('vlGTickets');
    else {
      const o = baseOpts(); const totC = tk.reduce((s, t) => s + Number(t.cant), 0);
      chart('vlGTickets')?.setOption({ ...o,
        tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' }, formatter: (ps) => { const t = tk[ps[0].dataIndex]; return `<b>${esc(etiquetaTramo(t))}</b><br>${fmtNum.format(t.cant)} comprobantes (${fmtNum.format(Math.round(t.cant / totC * 100))}%)<br>${pesos(t.total)} vendidos`; } },
        xAxis: { ...o.xAxis, type: 'category', data: tk.map(etiquetaTramo), axisLabel: { ...o.xAxis.axisLabel, interval: 0, rotate: esMovil() ? 30 : 0, fontSize: 11 } },
        yAxis: { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => fmtNum.format(v) } },
        series: [{ type: 'bar', barMaxWidth: 40, itemStyle: { color: P[0], borderRadius: [4, 4, 0, 0] }, data: tk.map((t) => Number(t.cant)),
          label: { show: true, position: 'top', color: texto, fontSize: 11.5, fontWeight: 600, formatter: (x) => `${fmtNum.format(Math.round(x.value / totC * 100))}%` } }] }, true);
    }

    // Medios de cobro por día (apilado).
    $('vlGMedioDia').closest('.vl-card').hidden = unDia;
    if (!unDia) {
      const dm = g.dia_medio || [];
      if (!dm.length) vacio('vlGMedioDia');
      else {
        const sumaM = (m) => dm.filter((x) => x.medio === m).reduce((s, x) => s + Number(x.total), 0);
        const medios = [...new Set(dm.map((x) => x.medio))].sort((a, b) => sumaM(b) - sumaM(a));
        const o = baseOpts();
        chart('vlGMedioDia')?.setOption({ ...o, legend: { ...o.legend, top: 0, left: 0, type: 'scroll' }, grid: { ...o.grid, top: 34 },
          tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' }, valueFormatter: pesos },
          xAxis: { ...o.xAxis, type: 'category', data: dias.map(etq), axisLabel: { ...o.xAxis.axisLabel, hideOverlap: true } }, yAxis: { ...o.yAxis, type: 'value' },
          series: medios.map((m, i) => ({ name: m, type: 'bar', stack: 'm', barMaxWidth: 34, itemStyle: { color: P[i % P.length] }, data: dias.map((d) => Number((dm.find((x) => x.fecha === d && x.medio === m) || {}).total || 0)) })) }, true);
      }
    }

    // Cajeras: mañana y tarde apiladas.
    const cj = (g.cajeras || []).filter((u) => Number(u.total) > 0).slice(0, 10).reverse();
    if (cj.length) {
      const o = baseOpts();
      chart('vlGCajas')?.setOption({ ...o, legend: { ...o.legend, top: 0, right: 0 }, grid: { ...o.grid, top: 30, right: 70 },
        tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' }, formatter: (ps) => { const u = cj[ps[0].dataIndex]; return `<b>${esc(nombreCajera(u.usuario))}</b><br>Mañana: ${pesos(u.manana)}<br>Tarde: ${pesos(u.tarde)}<br>${fmtNum.format(u.cant)} comprobantes · ticket ${pesos(u.ticket)}`; } },
        xAxis: { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, show: !esMovil() } },
        yAxis: { type: 'category', data: cj.map((u) => nombreCajera(u.usuario)), axisLabel: { color: texto, fontSize: 12.5, fontWeight: 500 }, axisLine: { lineStyle: { color: borde } }, axisTick: { show: false } },
        series: [
          { name: 'Mañana', type: 'bar', stack: 'c', barMaxWidth: 22, itemStyle: { color: P[0] }, data: cj.map((u) => Number(u.manana)) },
          { name: 'Tarde', type: 'bar', stack: 'c', barMaxWidth: 22, itemStyle: { color: P[2], borderRadius: [0, 4, 4, 0] }, data: cj.map((u) => Number(u.tarde)),
            label: { show: true, position: 'right', color: texto, fontSize: 12, fontWeight: 600, formatter: (x) => corto(Number(cj[x.dataIndex].total)) } }
        ] }, true);
    }

    pintarTablaProductos();
    requestAnimationFrame(ajustarGraficos);
  }

  // Ranking completo de productos con buscador (muestra 50; el Excel trae todos).
  function pintarTablaProductos() {
    const el = $('vlPTabla'); if (!el || !st.gx?.promesa) return;
    st.gx.promesa.then((g) => {
      const todos = g?.productos || [];
      const q = String($('vlPBuscar')?.value || '').trim().toLowerCase();
      const tot = todos.reduce((s, p) => s + Number(p.importe || 0), 0);
      const lista = todos.map((p, i) => ({ ...p, pos: i + 1 })).filter((p) => !q || `${p.desc} ${p.cod}`.toLowerCase().includes(q));
      $('vlPNota').textContent = `${fmtNum.format(todos.length)} productos${q ? ` · ${fmtNum.format(lista.length)} coinciden` : ''}`;
      if (!lista.length) { el.innerHTML = '<div class="vl-vacio">Sin productos</div>'; return; }
      el.innerHTML = `<table><thead><tr><th>#</th><th>Producto</th><th class="n">Cantidad</th><th class="n">Comprobantes</th><th class="n">Importe</th><th class="n">% del total</th></tr></thead><tbody>${
        lista.slice(0, 50).map((p) => { const pc = tot ? Number(p.importe) / tot * 100 : 0; return `<tr><td class="m">${p.pos}</td><td>${esc(oracion(p.desc || p.cod))} <small>${esc(p.cod || '')}</small></td><td class="n">${fmtNum.format(Math.round(Number(p.cantidad) * 100) / 100)}</td><td class="n">${fmtNum.format(p.comp)}</td><td class="n"><b>${pesos(p.importe)}</b></td><td class="n"><span class="vl-ptabla-pc"><i style="width:${Math.min(100, pc * 4).toFixed(1)}%"></i></span>${fmtNum.format(Math.round(pc * 10) / 10)}%</td></tr>`; }).join('')
      }</tbody></table>${lista.length > 50 ? `<p class="vl-ptabla-mas">Se muestran 50 de ${fmtNum.format(lista.length)}. El Excel trae la lista completa.</p>` : ''}`;
    }).catch(() => {});
  }

  // Excel con todo lo de la pestaña: una hoja por gráfico + una hoja con las imágenes de los gráficos.
  async function excelGraficos() {
    const btn = $('vlGExcel');
    if (btn.getAttribute('aria-busy') === 'true') return;
    btn.setAttribute('aria-busy', 'true');
    try {
      await window.ljLib?.('exceljs');
      if (!window.ExcelJS) throw new Error('No se pudo cargar la librería de Excel.');
      const r = st.resumen || {};
      const g = await datosGx();
      const unDia = st.rango.desde === st.rango.hasta;
      const dias = []; for (let d = st.rango.desde; d <= st.rango.hasta; d = sumarDias(d, 1)) dias.push(d);
      const NOMD = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
      const fecha = (iso) => new Date(`${iso}T12:00:00Z`);
      const PESO = '"$" #,##0.00'; const NUM = '#,##0'; const PCT = '0.0%';
      const wb = new window.ExcelJS.Workbook(); wb.creator = 'La Jamonera';
      const hoja = (nombre, cols, filas, fmt = {}) => {
        const ws = wb.addWorksheet(nombre);
        ws.columns = cols.map(([header, key, width]) => ({ header, key, width }));
        filas.forEach((f) => ws.addRow(f));
        Object.entries(fmt).forEach(([k, f]) => { ws.getColumn(k).numFmt = f; });
        const c = ws.getRow(1); c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2A44' } }; c.height = 22; c.alignment = { vertical: 'middle' };
        ws.views = [{ state: 'frozen', ySplit: 1 }];
        if (filas.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
        return ws;
      };
      const conVenta = (r.por_dia || []).filter((x) => Number(x.total) > 0);
      const turnoTxt = st.turno ? (st.turno === 'manana' ? 'mañana (hasta 16:29)' : 'tarde (desde 16:30)') : 'todo el día';
      const filasRes = [
        ['Período', `${fechaCorta(st.rango.desde)} al ${fechaCorta(st.rango.hasta)}`], ['Empresa', st.empresa ? String(st.empresa) : 'todas'],
        ['Turno', turnoTxt], ['Cajeras', st.cajeras.length ? st.cajeras.map(nombreCajera).join(', ') : 'todas'], ['', ''],
        ['Vendido (neto de notas de crédito)', Number(r.neto || 0), PESO], ['Facturado', Number(r.facturado || 0), PESO],
        ['Notas de crédito', Number(r.nc_total || 0), PESO], ['Cantidad de notas de crédito', Number(r.nc_cant || 0), NUM],
        ['Comprobantes', Number(r.comprobantes || 0), NUM], ['Ticket promedio', Number(r.ticket || 0), PESO],
        ['Días con venta', conVenta.length, NUM],
        ['Promedio por día con venta', conVenta.length ? conVenta.reduce((s, x) => s + Number(x.total), 0) / conVenta.length : 0, PESO],
        ['Mejor día', g.mejor_dia ? `${fechaCorta(g.mejor_dia.fecha)} · ${pesos(g.mejor_dia.total)}` : ''],
        ['Día más flojo', g.peor_dia ? `${fechaCorta(g.peor_dia.fecha)} · ${pesos(g.peor_dia.total)}` : ''],
        ['Productos distintos vendidos', (g.productos || []).length, NUM]
      ];
      const rs = hoja('Resumen', [['Dato', 'k', 34], ['Valor', 'v', 30]], filasRes.map(([k, v]) => ({ k, v })));
      filasRes.forEach(([, , f], i) => { if (f) rs.getCell(i + 2, 2).numFmt = f; });
      const pd = Object.fromEntries((r.por_dia || []).map((x) => [x.fecha, x]));
      const tv = (d, t) => (g.dia_turno || []).find((x) => x.fecha === d && x.turno === t) || {};
      const cmp = st.comparar ? st.resumenComp : null; const cr = cmp ? rangoComparar(st.rango, st.clave) : null;
      const cd = cmp ? Object.fromEntries((cmp.por_dia || []).map((x) => [x.fecha, Number(x.total)])) : {};
      hoja('Por día', [['Fecha', 'f', 12], ['Día', 'd', 11], ['Total', 't', 15], ['Mañana', 'm', 15], ['Tarde', 'ta', 15], ['Comprobantes', 'c', 13], ['Comp. mañana', 'cm', 13], ['Comp. tarde', 'ct', 12], ['Ticket promedio', 'tk', 15], ...(cmp ? [['Comparación', 'cp', 15], ['Variación', 'va', 11]] : [])],
        dias.map((d, i) => { const x = pd[d] || {}; const tot = Number(x.total || 0); const cant = Number(x.cant || 0); const cp = cmp ? (cd[sumarDias(cr.desde, i)] || 0) : null;
          return { f: fecha(d), d: NOMD[diaSemana(d)], t: tot, m: Number(tv(d, 'manana').total || 0), ta: Number(tv(d, 'tarde').total || 0), c: cant, cm: Number(tv(d, 'manana').cant || 0), ct: Number(tv(d, 'tarde').cant || 0), tk: cant ? tot / cant : null, cp, va: cmp && cp ? tot / cp - 1 : null }; }),
        { f: 'dd/mm/yyyy', t: PESO, m: PESO, ta: PESO, c: NUM, cm: NUM, ct: NUM, tk: PESO, ...(cmp ? { cp: PESO, va: PCT } : {}) });
      hoja('Por hora', [['Hora', 'h', 9], ['Total', 't', 15], ['Comprobantes', 'c', 13], ['% del total', 'p', 11]],
        (r.por_hora || []).map((x) => ({ h: `${String(x.hora).padStart(2, '0')}:00`, t: Number(x.total), c: Number(x.cant), p: Number(r.neto) ? Number(x.total) / Number(r.neto) : null })), { t: PESO, c: NUM, p: PCT });
      const dh = g.dia_hora || [];
      if (dh.length) {
        const hs = [...new Set(dh.map((x) => x.hora))].sort((a, b) => a - b);
        const ws = hoja('Día y hora', [['Día', 'd', 12], ...hs.map((h) => [`${String(h).padStart(2, '0')} h`, `h${h}`, 12]), ['Total', 'tot', 15]],
          [1, 2, 3, 4, 5, 6, 0].filter((d) => dh.some((x) => x.dow === d)).map((d) => { const f = { d: NOMD[d] }; let tot = 0; hs.forEach((h) => { const v = Number((dh.find((x) => x.dow === d && x.hora === h) || {}).total || 0); f[`h${h}`] = v || null; tot += v; }); f.tot = tot; return f; }));
        hs.forEach((h) => { ws.getColumn(`h${h}`).numFmt = PESO; }); ws.getColumn('tot').numFmt = PESO;
      }
      hoja('Día de la semana', [['Día', 'd', 12], ['Días con venta', 'n', 14], ['Total', 't', 15], ['Promedio por día', 'p', 16], ['Comprobantes', 'c', 13]],
        [1, 2, 3, 4, 5, 6, 0].map((d) => (g.dia_semana || []).find((x) => x.dow === d)).filter(Boolean).map((x) => ({ d: NOMD[x.dow], n: Number(x.dias), t: Number(x.total), p: Number(x.total) / Math.max(1, Number(x.dias)), c: Number(x.cant) })), { n: NUM, t: PESO, p: PESO, c: NUM });
      const totTk = (g.tickets || []).reduce((s, t) => s + Number(t.cant), 0);
      hoja('Tamaño de tickets', [['Tramo', 'tr', 22], ['Comprobantes', 'c', 13], ['% de comprobantes', 'pc', 17], ['Vendido', 't', 15]],
        (g.tickets || []).map((t) => ({ tr: etiquetaTramo(t), c: Number(t.cant), pc: totTk ? Number(t.cant) / totTk : null, t: Number(t.total) })), { c: NUM, pc: PCT, t: PESO });
      hoja('Medios de cobro', [['Medio', 'm', 24], ['Total', 't', 15], ['Comprobantes', 'c', 13], ['% del total', 'p', 11]],
        (r.por_medio || []).map((x) => ({ m: x.medio, t: Number(x.total), c: Number(x.cant), p: Number(r.neto) ? Number(x.total) / Number(r.neto) : null })), { t: PESO, c: NUM, p: PCT });
      if (!unDia && (g.dia_medio || []).length) {
        const medios = [...new Set(g.dia_medio.map((x) => x.medio))];
        const ws = hoja('Medios por día', [['Fecha', 'f', 12], ...medios.map((m, i) => [m, `m${i}`, 16])],
          dias.map((d) => { const f = { f: fecha(d) }; medios.forEach((m, i) => { f[`m${i}`] = Number((g.dia_medio.find((x) => x.fecha === d && x.medio === m) || {}).total || 0) || null; }); return f; }));
        ws.getColumn('f').numFmt = 'dd/mm/yyyy'; medios.forEach((_, i) => { ws.getColumn(`m${i}`).numFmt = PESO; });
      }
      const totP = (g.productos || []).reduce((s, p) => s + Number(p.importe || 0), 0);
      hoja('Productos', [['#', 'n', 6], ['Código', 'cod', 10], ['Producto', 'desc', 40], ['Unidad', 'u', 8], ['Cantidad', 'c', 12], ['Comprobantes', 'cp', 13], ['Importe', 'i', 15], ['% del total', 'p', 11]],
        (g.productos || []).map((p, i) => ({ n: i + 1, cod: p.cod, desc: p.desc, u: p.unidad, c: Number(p.cantidad), cp: Number(p.comp), i: Number(p.importe), p: totP ? Number(p.importe) / totP : null })), { c: '#,##0.##', cp: NUM, i: PESO, p: PCT });
      hoja('Cajeras', [['Cajera', 'u', 20], ['Total', 't', 15], ['Mañana', 'm', 15], ['Tarde', 'ta', 15], ['Comprobantes', 'c', 13], ['Ticket promedio', 'tk', 15], ['Notas de crédito', 'nc', 15], ['Cant. NC', 'ncc', 9], ['Días', 'd', 7]],
        (g.cajeras || []).map((u) => ({ u: nombreCajera(u.usuario), t: Number(u.total), m: Number(u.manana), ta: Number(u.tarde), c: Number(u.cant), tk: Number(u.ticket), nc: Number(u.nc_total), ncc: Number(u.nc_cant), d: Number(u.dias) })), { t: PESO, m: PESO, ta: PESO, c: NUM, tk: PESO, nc: PESO, ncc: NUM, d: NUM });
      const nomEmp = { 1: 'Facturación', 2: 'Registradoras' };
      hoja('Empresa y factura', [['Grupo', 'g', 12], ['Nombre', 'n', 22], ['Total', 't', 15], ['Comprobantes', 'c', 13]],
        [...(r.por_empresa || []).map((e) => ({ g: 'Empresa', n: `${e.empresa} · ${nomEmp[e.empresa] || ''}`, t: Number(e.total), c: Number(e.cant) })), ...(r.por_letra || []).map((l) => ({ g: 'Factura', n: l.letra, t: Number(l.total), c: Number(l.cant) }))], { t: PESO, c: NUM });
      // Imágenes de los gráficos visibles, en fondo blanco.
      const wsI = wb.addWorksheet('Gráficos');
      wsI.getColumn(1).width = 3;
      let fila = 1;
      const titulos = { vlGDia: 'Ventas por día · mañana y tarde', vlGTicketDia: 'Ticket promedio y comprobantes por día', vlGHora: 'Ventas por hora', vlGMedios: 'Medios de cobro', vlGCalor: 'Mapa de calor · día y hora', vlGSemana: 'Promedio por día de la semana', vlGTickets: 'Tamaño de los tickets', vlGMedioDia: 'Medios de cobro por día', vlGTop: 'Productos más vendidos', vlGCajas: 'Ventas por cajera', vlGEmpresa: 'Empresa y tipo de factura' };
      Object.entries(titulos).forEach(([id, t]) => {
        const c = st.charts[id]; const el = $(id);
        if (!c || !el || el.closest('[hidden]') || !el.offsetWidth) return;
        const w = el.offsetWidth; const h = el.offsetHeight;
        const url = c.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#ffffff' });
        wsI.getCell(fila, 2).value = t; wsI.getCell(fila, 2).font = { bold: true, size: 13 };
        const img = wb.addImage({ base64: url, extension: 'png' });
        const ancho = Math.min(900, w); const alto = Math.round(h * ancho / w);
        wsI.addImage(img, { tl: { col: 1, row: fila }, ext: { width: ancho, height: alto } });
        fila += Math.ceil(alto / 20) + 3;
      });
      const buf = await wb.xlsx.writeBuffer();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      a.download = `ventas-graficos_${st.rango.desde}_${st.rango.hasta}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      notify('success', 'Excel listo', `Resumen, ${fmtNum.format((g.productos || []).length)} productos, cajeras, días, horas y las imágenes de los gráficos.`);
    } catch (e) {
      notify('error', 'No se pudo armar el Excel', textoError(e));
    } finally { btn.removeAttribute('aria-busy'); }
  }

  // ---- Gráficos de la conciliación MP ↔ IM5 (mismo período y empresa que arriba) ----
  const VC_COL = { en_im5: '#15803d', por_grabar: '#22c55e', a_liberar: '#2563eb', revisar: '#d97706', diferencia: '#dc2626', faltantes: '#991b1b', resueltos: '#7c3aed' };
  const VC_NOM = { en_im5: 'Ya en IM5', por_grabar: 'Por grabar en IM5', a_liberar: 'A liberar', revisar: 'Revisar', diferencia: 'Diferencia', faltantes: 'No está en MP', resueltos: 'Resueltos a mano' };
  const VC_IDS = ['vcGEstado', 'vcGPlata', 'vcGComision', 'vcGDias', 'vcGLiberar', 'vcGErrores'];
  async function pintarGraficosConc() {
    const clave = `${st.rango.desde}|${st.rango.hasta}|${st.empresa || ''}`;
    if (!st.gconc || st.gconc.clave !== clave) {
      VC_IDS.forEach((id) => { const c = st.charts[id]; if (c) { c.dispose(); delete st.charts[id]; } const el = $(id); if (el) el.innerHTML = '<sl-skeleton effect="sheen" class="vc-g-sk"></sl-skeleton>'; });
      st.gconc = { clave, cargando: true };
      const { data, error } = await st.sb.rpc('conciliacion_mp_graficos', { p_desde: st.rango.desde, p_hasta: st.rango.hasta, p_empresa: st.empresa || null });
      if (st.gconc.clave !== clave) return;
      st.gconc = { clave, data: error ? null : data, error };
    }
    if (st.gconc.cargando || !graficosVisibles()) return;
    const g = st.gconc.data;
    VC_IDS.forEach((id) => $(id)?.querySelector('.vc-g-sk')?.remove());
    if (!g) { VC_IDS.forEach((id) => vacio(id, st.gconc.error ? textoError(st.gconc.error) : 'Sin datos de conciliación')); return; }
    const texto = css('--lj-text'); const muted = css('--lj-muted');
    const pct = (n) => `${fmtNum.format(Math.round(n * 10) / 10)}%`;
    const dias = g.por_dia || [];
    const etiqueta = (d) => `${DIAS_SEM[diaSemana(d)]} ${fechaCorta(d)}`;

    // 1. Estado por día (barras apiladas, colores de los chips).
    if (!dias.length) vacio('vcGEstado', 'Todavía no hay cruce para este período');
    else {
      const o = baseOpts();
      const claves = ['en_im5', 'por_grabar', 'a_liberar', 'revisar', 'diferencia', 'faltantes', 'resueltos'].filter((k) => dias.some((d) => Number(d[k])));
      const tot = dias.reduce((s, d) => s + claves.reduce((a2, k) => a2 + Number(d[k] || 0), 0), 0);
      $('vcGEstadoNota').textContent = `${fmtNum.format(tot)} cobros`;
      chart('vcGEstado')?.setOption({ ...o,
        legend: { top: 0, left: 0, type: 'scroll', textStyle: { color: muted, fontSize: 12.5 }, itemWidth: 12, itemHeight: 8 },
        grid: { ...o.grid, top: 34 },
        tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' }, valueFormatter: (v) => `${fmtNum.format(v)} cobros` },
        xAxis: { ...o.xAxis, type: 'category', data: dias.map((d) => etiqueta(d.fecha)), axisLabel: { color: muted, hideOverlap: true } },
        yAxis: { ...o.yAxis, type: 'value', axisLabel: { color: muted, formatter: (v) => fmtNum.format(v) } },
        series: claves.map((k, i) => ({ name: VC_NOM[k], type: 'bar', stack: 'e', barMaxWidth: 34, itemStyle: { color: VC_COL[k], borderRadius: i === claves.length - 1 ? [3, 3, 0, 0] : 0 }, data: dias.map((d) => Number(d[k] || 0)) }))
      }, true);
    }

    // 2. Cobrado vs acreditado neto, con la comisión como línea.
    if (!dias.some((d) => Number(d.cobrado))) vacio('vcGPlata', 'Sin cobros con Mercado Pago en este período');
    else {
      const o = baseOpts(); const P = PALETA();
      const cob = dias.reduce((s, d) => s + Number(d.cobrado || 0), 0); const com = dias.reduce((s, d) => s + Number(d.comision || 0), 0);
      $('vcGPlataNota').textContent = `Comisión: ${pesos(com)} (${pct(cob ? com / cob * 100 : 0)})`;
      chart('vcGPlata')?.setOption({ ...o,
        legend: { top: 0, right: 0, textStyle: { color: muted, fontSize: 12.5 }, itemWidth: 12, itemHeight: 8 },
        tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' }, valueFormatter: pesos },
        xAxis: { ...o.xAxis, type: 'category', data: dias.map((d) => etiqueta(d.fecha)), axisLabel: { color: muted, hideOverlap: true } },
        yAxis: [{ ...o.yAxis, type: 'value' }, { ...o.yAxis, type: 'value', splitLine: { show: false }, axisLabel: { color: muted, formatter: corto } }],
        series: [
          { name: 'Cobrado en IM5', type: 'bar', barMaxWidth: 22, itemStyle: { color: degrade(P[0], aclarar(P[0], 0.5)), borderRadius: [3, 3, 0, 0] }, data: dias.map((d) => Number(d.cobrado || 0)) },
          { name: 'Acreditado neto (MP)', type: 'bar', barMaxWidth: 22, itemStyle: { color: degrade(P[1], aclarar(P[1], 0.5)), borderRadius: [3, 3, 0, 0] }, data: dias.map((d) => Number(d.neto || 0)) },
          { name: 'Comisión', type: 'line', yAxisIndex: 1, smooth: true, symbol: 'circle', symbolSize: 5, lineStyle: { color: P[3], width: 2 }, itemStyle: { color: P[3] }, areaStyle: { color: degrade(aclarar(P[3], 0.25), aclarar(P[3], 0)) }, data: dias.map((d) => Number(d.comision || 0)) }
        ]
      }, true);
    }

    // 3. Comisión efectiva por medio.
    const medios = (g.por_medio || []).filter((m) => Number(m.cobrado_mp) > 0);
    if (!medios.length) vacio('vcGComision', 'Sin cobros cruzados con Mercado Pago');
    else {
      const o = baseOpts(); const P = PALETA();
      const filas = [...medios].reverse();
      const tc = medios.reduce((s, m) => s + Number(m.comision), 0); const tb = medios.reduce((s, m) => s + Number(m.cobrado_mp), 0);
      $('vcGComisionNota').textContent = `Total ${pesos(tc)} · ${pct(tb ? tc / tb * 100 : 0)}`;
      chart('vcGComision')?.setOption({ ...o,
        tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' }, formatter: (ps) => { const m = filas[ps[0].dataIndex]; return `<b>${esc(m.medio)}</b><br>Comisión ${pesos(m.comision)} sobre ${pesos(m.cobrado_mp)}<br>${pct(Number(m.comision) / Number(m.cobrado_mp) * 100)} · ${fmtNum.format(m.cobros)} cobros`; } },
        grid: { ...o.grid, right: 64 },
        xAxis: { ...o.yAxis, type: 'value', axisLabel: { color: muted, formatter: (v) => `${v}%`, show: !esMovil() } },
        yAxis: { type: 'category', data: filas.map((m) => m.medio), axisLabel: { color: texto, fontSize: 11 }, axisLine: { lineStyle: { color: css('--lj-border') } }, axisTick: { show: false } },
        series: [{ type: 'bar', barMaxWidth: 22, data: filas.map((m, i) => { const col = P[0]; return { value: Math.round(Number(m.comision) / Number(m.cobrado_mp) * 1000) / 10, itemStyle: { color: degrade(aclarar(col, 0.55), col, true), borderRadius: [0, 4, 4, 0] } }; }),
          label: { show: true, position: 'right', color: css('--lj-text'), fontSize: 12, fontWeight: 600, formatter: (x) => `${pct(x.value)}` } }]
      }, true);
    }

    // 4. Días hasta la liberación por medio.
    const conDias = (g.por_medio || []).filter((m) => m.dias_lib != null);
    if (!conDias.length) vacio('vcGDias', 'Sin liberaciones registradas');
    else {
      const o = baseOpts(); const P = PALETA();
      const filas = [...conDias].reverse();
      chart('vcGDias')?.setOption({ ...o,
        tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' }, formatter: (ps) => { const m = filas[ps[0].dataIndex]; return `<b>${esc(m.medio)}</b><br>${fmtNum.format(m.dias_lib)} días en promedio`; } },
        grid: { ...o.grid, right: 64 },
        xAxis: { ...o.yAxis, type: 'value', axisLabel: { color: muted, formatter: (v) => `${v} d`, show: !esMovil() } },
        yAxis: { type: 'category', data: filas.map((m) => m.medio), axisLabel: { color: texto, fontSize: 11 }, axisLine: { lineStyle: { color: css('--lj-border') } }, axisTick: { show: false } },
        series: [{ type: 'bar', barMaxWidth: 22, data: filas.map((m, i) => { const col = P[0]; return { value: Number(m.dias_lib), itemStyle: { color: degrade(aclarar(col, 0.55), col, true), borderRadius: [0, 4, 4, 0] } }; }),
          label: { show: true, position: 'right', color: css('--lj-text'), fontSize: 12, fontWeight: 600, formatter: (x) => (Number(x.value) < 1 ? 'en el día' : `${fmtNum.format(x.value)} días`) } }]
      }, true);
    }

    // 5. Calendario de liberaciones (próximos 30 días).
    const lib = g.liberaciones || [];
    if (!lib.length) vacio('vcGLiberar', 'No hay plata pendiente de liberar');
    else {
      const o = baseOpts(); const P = PALETA();
      const tot = lib.reduce((s, x) => s + Number(x.neto), 0);
      $('vcGLiberarNota').textContent = `Total ${pesos(tot)}`;
      chart('vcGLiberar')?.setOption({ ...o,
        tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' }, formatter: (ps) => { const x = lib[ps[0].dataIndex]; return `<b>${esc(etiqueta(x.fecha))}</b><br>${pesos(x.neto)} · ${fmtNum.format(x.n)} cobros`; } },
        xAxis: { ...o.xAxis, type: 'category', data: lib.map((x) => etiqueta(x.fecha)), axisLabel: { color: muted, hideOverlap: true } },
        yAxis: { ...o.yAxis, type: 'value' },
        series: [{ type: 'bar', barMaxWidth: 34, itemStyle: { color: degrade(P[0], aclarar(P[0], 0.45)), borderRadius: [4, 4, 0, 0] }, data: lib.map((x) => Number(x.neto)),
          label: { show: lib.length <= 10, position: 'top', color: muted, fontSize: 11, formatter: (x) => corto(x.value) } }]
      }, true);
    }

    // 6. Cupones mal tipeados por caja.
    const err = g.errores_caja || [];
    $('vcGErroresNota').textContent = g.errores_total ? `${fmtNum.format(g.errores_total)} en el período` : '';
    if (!err.length) vacio('vcGErrores', 'Sin cupones mal tipeados en este período');
    else {
      const o = baseOpts();
      const filas = [...err].slice(0, 8).reverse();
      chart('vcGErrores')?.setOption({ ...o,
        tooltip: { ...o.tooltip, axisPointer: { type: 'shadow' }, formatter: (ps) => { const u = filas[ps[0].dataIndex]; return `<b>${esc(u.usuario)}</b><br>${fmtNum.format(u.n)} cupones mal tipeados<br><span style="opacity:.7">ej.: ${esc(u.ejemplo || '')}</span>`; } },
        grid: { ...o.grid, right: 48 },
        xAxis: { ...o.yAxis, type: 'value', axisLabel: { color: muted, formatter: (v) => fmtNum.format(v), show: !esMovil() } },
        yAxis: { type: 'category', data: filas.map((u) => u.usuario), axisLabel: { color: texto, fontSize: 11 }, axisLine: { lineStyle: { color: css('--lj-border') } }, axisTick: { show: false } },
        series: [{ type: 'bar', barMaxWidth: 22, data: filas.map((u) => ({ value: Number(u.n), itemStyle: { color: PALETA()[0], borderRadius: [0, 4, 4, 0] } })),
          label: { show: true, position: 'right', color: css('--lj-text'), fontSize: 12, fontWeight: 600, formatter: (x) => fmtNum.format(x.value) } }]
      }, true);
    }
    requestAnimationFrame(ajustarGraficos);
  }
  const ajustarGraficos = () => Object.values(st.charts).forEach((c) => c.resize());
  window.addEventListener('resize', ajustarGraficos);

  // ---------- Datos ----------
  async function resumen(desde, hasta) {
    const { data, error } = await st.sb.rpc('ventas_resumen', { p_desde: desde, p_hasta: hasta, p_empresa: st.empresa,
      p_turno: st.turno, p_usuarios: st.cajeras.length ? st.cajeras : null });
    if (error) throw error;
    return data;
  }
  // Cada carga lleva un número: al cambiar rápido de período o empresa, la respuesta de una consulta vieja que
  // llega tarde ya no pisa los KPIs / la tabla / la conciliación del período nuevo.
  async function cargarResumen() {
    const seq = (st.seqResumen = (st.seqResumen || 0) + 1);
    st.resumen = null; st.resumenComp = null; pintarKpis();
    const comp = rangoComparar(st.rango, st.clave);
    const periodo = st.rango.desde === st.rango.hasta ? fechaCorta(st.rango.desde) : `${fechaCorta(st.rango.desde)} al ${fechaCorta(st.rango.hasta)}`;
    $('vlComparando').innerHTML = `${st.notaUltimo ? `<span class="vl-nota-ultimo"><i class="fa-solid fa-circle-info"></i>${esc(st.notaUltimo)}</span>` : ''}<i class="fa-regular fa-calendar"></i>${esc(periodo)}${st.comparar ? ` · comparando con ${esc(comp.texto)} (${esc(fechaCorta(comp.desde))}${comp.desde !== comp.hasta ? ` al ${esc(fechaCorta(comp.hasta))}` : ''})` : ''}${htmlFiltrosActivos()}`;
    try {
      // El catálogo (foto y vínculo del producto más vendido) se espera junto: así la tarjeta sale completa de una.
      const [r, c] = await Promise.all([resumen(st.rango.desde, st.rango.hasta), st.comparar ? resumen(comp.desde, comp.hasta) : Promise.resolve(null),
        Promise.resolve(cargarCatalogo()).catch(() => null)]);
      if (seq !== st.seqResumen) return;
      st.resumen = r; st.resumenComp = c; pintarCajeras();
      // «Hoy» sin ventas todavía (temprano, domingo, feriado): se muestra el último día con ventas, aclarado arriba.
      if (st.clave === 'hoy' && !hayFiltros() && !Number(r?.comprobantes || 0)) {
        let q = st.sb.from('im5_comprobantes').select('fecha').lt('fecha', st.rango.desde).eq('anulada', false).eq('tipo', 'FA');
        if (st.empresa) q = q.eq('empresa', st.empresa);
        const { data: ult } = await q.order('fecha', { ascending: false }).limit(1);
        if (seq !== st.seqResumen) return;
        const f = ult?.[0]?.fecha;
        if (f) {
          const nombreDia = (d) => `${DIAS_SEM[diaSemana(d)]} ${fechaCorta(d)}`;
          st.notaUltimo = `Hoy (${nombreDia(st.rango.desde)}) todavía no hay ventas: se muestran las del último día con ventas, ${nombreDia(f)}.`;
          st.clave = 'ultimo'; st.rango = { desde: f, hasta: f }; st.pagina = 0;
          cargarTabla(); if (concVisible()) cargarConciliacion();
          return cargarResumen();
        }
      }
    } catch (e) {
      if (seq !== st.seqResumen) return;
      notify('error', 'No se pudieron leer las ventas', textoError(e));
      st.resumen = {};
    }
    pintarKpis(); pintarGraficos();
  }

  const COLS = 'empresa,id,tipo,letra,punto_venta,numero,fecha,fecha_hora,cliente,cod_cliente,usuario,vendedor,condicion_venta,total,observaciones,anulada,cae,items_ok';
  function consultaComprobantes(cols = COLS, count = true) {
    let q = st.sb.from('im5_comprobantes').select(cols, count ? { count: 'exact' } : undefined)
      .gte('fecha', st.rango.desde).lte('fecha', st.rango.hasta);
    if (st.empresa) q = q.eq('empresa', st.empresa);
    if (st.turno) q = q.eq('turno', st.turno);
    // Cajera sin distinguir mayúsculas (IM5 manda «BRENDA» y «brenda»): ilike sin comodines = igual.
    if (st.cajeras.length) q = q.or(st.cajeras.map((c) => `usuario.ilike."${c.replace(/["\\%_*]/g, '')}"`).join(','));
    const b = st.buscar.replace(/[,()*%\\]/g, ' ').trim();
    if (b) {
      if (/^\d+$/.test(b)) q = q.or(`numero.eq.${b},cliente.ilike.*${b}*,cod_cliente.eq.${b}`);
      else q = q.or(`cliente.ilike.*${b}*,usuario.ilike.*${b}*,observaciones.ilike.*${b}*,vendedor.ilike.*${b}*`);
    }
    return q.order('fecha', { ascending: false }).order('fecha_hora', { ascending: false, nullsFirst: false }).order('id', { ascending: false });
  }
  // ---------- Medios de pago (logo de marca o ícono, con su color) ----------
  // Logos a color guardados en el sitio (IMG/pagos/): Mercado Pago, Visa, Mastercard, American Express.
  const LOGO = (n) => `./IMG/pagos/${n}.svg`;
  const COND_PAGO = { EF: 'Efectivo', TJ: 'Tarjeta', CH: 'Cheque', TR: 'Transferencia', DB: 'Débito', CC: 'Cuenta corriente' };
  const normal = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function medioPago(texto, cond) {
    const t = normal(texto); const c = String(cond || '').toUpperCase();
    if (/mercado ?pago/.test(t)) return { nombre: 'Mercado Pago', det: /qr/.test(t) ? 'QR' : /point/.test(t) ? 'Point' : '', logo: 'mercadopago', color: '#00B1EA' };
    if (/visa/.test(t)) return { nombre: 'Visa', logo: 'visa', color: '#1A1F71' };
    if (/master/.test(t)) return { nombre: 'Mastercard', logo: 'mastercard', color: '#EB001B' };
    if (/amex|american/.test(t)) return { nombre: 'American Express', logo: 'amex', color: '#2E77BC' };
    if (/cuenta corriente/.test(t) || c === 'CC') return { nombre: 'Cuenta corriente', icono: 'fa-file-invoice-dollar', color: '#7c3aed' };
    if (/banco|bco\.|cta\./.test(t) || c === 'TR') return { nombre: 'Transferencia', det: texto && !/transfer/.test(t) ? texto : '', icono: 'fa-building-columns', color: '#0891b2' };
    if (/tarjeta|credito|debito/.test(t) || c === 'TJ' || c === 'DB') return { nombre: /debito/.test(t) || c === 'DB' ? 'Débito' : 'Tarjeta de crédito', icono: 'fa-credit-card', color: '#2563eb' };
    if (/redondeo/.test(t)) return { nombre: 'Redondeo', icono: 'fa-scale-balanced', color: '#64748b' };
    if (/anticipo/.test(t)) return { nombre: 'Anticipo de cliente', icono: 'fa-hand-holding-dollar', color: '#ea580c' };
    if (/caja|efectivo/.test(t) || c === 'EF') return { nombre: 'Efectivo', det: /tesorer/.test(t) ? 'Tesorería' : '', icono: 'fa-money-bill-wave', color: '#16a34a' };
    if (c === 'CH') return { nombre: 'Cheque', icono: 'fa-money-check', color: '#0d9488' };
    return { nombre: texto || COND_PAGO[c] || 'Otro', icono: 'fa-wallet', color: '#64748b' };
  }
  function badgePago(texto, cond, extra = '') {
    const m = medioPago(texto, cond);
    const ico = m.logo ? `<img class="vl-pago-logo is-${m.logo}" src="${LOGO(m.logo)}" alt="" width="18" height="18">` : `<i class="fa-solid ${m.icono}"></i>`;
    return `<span class="vl-pago ${m.logo ? 'con-logo' : ''}" style="--c:${m.color}"><span class="vl-pago-ico">${ico}</span><span class="vl-pago-txt">${esc(m.nombre)}${m.det ? `<small>${esc(m.det)}</small>` : ''}</span>${extra ? `<small class="vl-pago-mas">${esc(extra)}</small>` : ''}</span>`;
  }
  // Avatar con iniciales y un color estable por nombre (cajas / usuarios).
  function avatar(nombre) {
    const n = String(nombre || '').trim();
    if (!n) return '';
    const ini = n.replace(/^cajera?\s+/i, '').split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
    let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return `<span class="vl-avatar" style="--c:${PALETA()[h % 10]}">${esc(ini)}</span>`;
  }

  const nombreComp = (r) => `${r.tipo === 'FA' ? 'Factura' : r.tipo === 'NC' ? 'N. crédito' : 'N. débito'} ${r.letra || ''} ${String(r.punto_venta || 0).padStart(4, '0')}-${String(r.numero || 0).padStart(8, '0')}`;
  function filaHtml(r) {
    const chip = r.tipo === 'NC' ? 'is-nc' : r.tipo === 'ND' ? 'is-nd' : 'is-fa';
    const d = r.fecha_hora ? new Date(r.fecha_hora) : null;
    const cliente = !r.cliente || /^c\.?\s?f\.?$/i.test(r.cliente.trim()) ? '<span class="vl-cf">Consumidor final</span>' : esc(r.cliente);
    return `<tr class="vl-fila ${r.anulada ? 'is-anulada' : ''}" data-emp="${r.empresa}" data-id="${r.id}" tabindex="0">
      <td><i class="fa-solid fa-chevron-right vl-exp"></i></td>
      <td class="vl-fecha"><b>${d ? esc(fmtHora.format(d)) : '—'}</b><span class="vl-dim">${esc(fechaCorta(r.fecha))}<span class="vl-ocultar-movil"> · Emp. ${r.empresa}</span></span></td>
      <td><span class="vl-chip ${chip}">${r.tipo}${r.letra ? ` ${esc(r.letra)}` : ''}</span><span class="vl-comp">${esc(String(r.punto_venta || 0).padStart(4, '0'))}-${esc(String(r.numero || 0).padStart(8, '0'))}</span>${r.anulada ? '<span class="vl-dim">Anulada</span>' : ''}</td>
      <td class="vl-cliente">${cliente}${r.observaciones && !/^factura im5$/i.test(r.observaciones.trim()) ? '<i class="fa-solid fa-comment-dots vl-obs-ico" title="Tiene observaciones"></i>' : ''}</td>
      <td class="vl-ocultar-movil"><span class="vl-caja">${avatar(r.usuario)}<span>${esc(r.usuario || '—')}${r.vendedor ? `<span class="vl-dim">${esc(r.vendedor)}</span>` : ''}</span></span></td>
      <td class="vl-ocultar-movil vl-cobro-celda" data-cobro="${r.empresa}:${r.id}">${badgePago(r.condicion_venta)}</td>
      <td class="vl-num ${r.tipo === 'NC' ? 'vl-total-nc' : ''}"><b class="vl-total">${r.tipo === 'NC' ? '−' : ''}${pesos2(r.total)}</b></td></tr>`;
  }
  async function cargarTabla() {
    const body = $('vlTablaBody');
    body.innerHTML = '<tr class="vl-tabla-vacia"><td colspan="7"><sl-spinner></sl-spinner></td></tr>';
    const desde = st.pagina * POR_PAGINA;
    const seq = (st.seqTabla = (st.seqTabla || 0) + 1);
    const { data, error, count } = await consultaComprobantes().range(desde, desde + POR_PAGINA - 1);
    if (seq !== st.seqTabla) return;
    if (error) { body.innerHTML = `<tr class="vl-tabla-vacia"><td colspan="7">${esc(textoError(error))}</td></tr>`; return; }
    st.total = count || 0;
    body.innerHTML = (data || []).length ? data.map(filaHtml).join('')
      : `<tr class="vl-tabla-vacia"><td colspan="7">${st.buscar ? 'Nada coincide con la búsqueda.' : 'No hay comprobantes en este período.'}</td></tr>`;
    body._filas = Object.fromEntries((data || []).map((r) => [`${r.empresa}:${r.id}`, r]));
    $('vlTablaCuenta').textContent = st.total ? fmtNum.format(st.total) : '';
    completarMedios(data || []);
    const hasta = Math.min(desde + POR_PAGINA, st.total);
    $('vlPagInfo').textContent = st.total ? `${desde + 1}–${hasta} de ${fmtNum.format(st.total)}` : '';
    $('vlPagAnt').disabled = st.pagina === 0;
    $('vlPagSig').disabled = hasta >= st.total;
  }

  // Columna «Cobro»: con qué se cobró de verdad (Mercado Pago, efectivo…), sacado de los recibos de la página.
  // Mientras tanto queda la condición de venta del comprobante.
  async function completarMedios(filas) {
    const porEmp = {};
    filas.forEach((f) => { (porEmp[f.empresa] = porEmp[f.empresa] || []).push(f.id); });
    try {
      for (const [emp, ids] of Object.entries(porEmp)) {
        const { data: recs } = await st.sb.from('im5_comprobante_recibos').select('comprobante_id,recibo_id').eq('empresa', Number(emp)).in('comprobante_id', ids);
        if (!recs?.length) continue;
        const { data: pagos } = await st.sb.from('im5_pagos').select('recibo_id,medio,cond_pago,importe').eq('empresa', Number(emp)).in('recibo_id', [...new Set(recs.map((x) => x.recibo_id))]);
        const porRecibo = {};
        (pagos || []).forEach((p) => { (porRecibo[p.recibo_id] = porRecibo[p.recibo_id] || []).push(p); });
        const porComp = {};
        recs.forEach((x) => { (porComp[x.comprobante_id] = porComp[x.comprobante_id] || []).push(...(porRecibo[x.recibo_id] || [])); });
        Object.entries(porComp).forEach(([id, ps]) => {
          const celda = document.querySelector(`[data-cobro="${emp}:${id}"]`);
          const reales = ps.filter((p) => !/redondeo/i.test(p.medio || ''));
          if (!celda || !reales.length) return;
          const principal = [...reales].sort((a, b) => Number(b.importe) - Number(a.importe))[0];
          const otros = new Set(reales.map((p) => medioPago(p.medio, p.cond_pago).nombre)).size - 1;
          celda.innerHTML = badgePago(principal.medio, principal.cond_pago, otros > 0 ? `+${otros}` : '');
        });
      }
    } catch { /* queda la condición de venta */ }
  }

  // ---------- Vínculos: artículo de IM5 → receta (Producción) o ingrediente (Inventario) ----------
  const capital = (s) => String(s || '').replace(/^\p{Ll}/u, (c) => c.toUpperCase());
  function cargarCatalogo(forzar = false) {
    if (st.catalogo && !forzar) return st.catalogo;
    st.catalogo = (async () => {
      const [ing, rec, vin, reg] = await Promise.all([
        st.sb.from('ingredientes').select('id,nombre,nombreRaw:raw->>name,img:raw->>imageUrl'),
        st.sb.from('recetas').select('id,titulo:raw->>title,comercial:raw->>nombreComercial,img:raw->>imageUrl'),
        st.sb.from('im5_articulo_vinculos').select('cod_articulo,descripcion,tipo,ref_id,estado,similitud,factor,componentes'),
        st.sb.from('inventario_registros').select('ingrediente_id,stock_unit')
      ]);
      const unidadDe = new Map((reg.data || []).map((r) => [r.ingrediente_id, r.stock_unit || '']));
      const items = new Map();
      (rec.data || []).forEach((r) => items.set(`receta:${r.id}`, { tipo: 'receta', id: r.id, nombre: capital(r.comercial || r.titulo), sub: r.comercial && r.titulo !== r.comercial ? capital(r.titulo) : '', img: r.img || '' }));
      (ing.data || []).forEach((r) => {
        const n = r.nombre || r.nombreRaw;
        if (!n || /^\(ingrediente eliminado/i.test(n)) return;
        items.set(`ingrediente:${r.id}`, { tipo: 'ingrediente', id: r.id, nombre: capital(n), sub: '', img: r.img || '', unidad: unidadDe.get(r.id) || '' });
      });
      st.vinc = new Map((vin.data || []).map((v) => [v.cod_articulo, v]));
      st.catalogoListo = items;
      return items;
    })().catch((e) => { st.catalogo = null; throw e; });
    return st.catalogo;
  }
  const puedeEditar = () => Boolean(st.me?.admin || st.me?.puede_editar);
  // Componentes de un vínculo: [{ item, cantidad }] (cantidad null = lo mismo que se vende). Un vínculo simple es
  // un componente con su factor; una promo o combo trae varios (igual que «Sacar a reparto» en Producción).
  const componentesDe = (v, items) => (Array.isArray(v?.componentes) && v.componentes.length
    ? v.componentes.map((c) => ({ item: items.get(`${c.tipo}:${c.ref_id}`), cantidad: c.cantidad == null || c.cantidad === '' ? null : Number(c.cantidad) }))
    : v?.ref_id ? [{ item: items.get(`${v.tipo}:${v.ref_id}`), cantidad: v.factor ? Number(v.factor) : null }] : []).filter((c) => c.item);
  function vinculoDe(cod, items) {
    const v = st.vinc?.get(String(cod));
    if (!v) return { estado: 'sin' };
    if (v.tipo === 'ninguno') return { estado: 'ninguno', v };
    const comps = componentesDe(v, items);
    if (!comps.length) return { estado: 'sin', v };
    return { estado: v.estado === 'sugerido' ? 'sugerido' : 'ok', v, item: comps[0].item, comps };
  }
  // Unidad en la que baja cada componente: el ingrediente en su unidad de stock; lo producido, siempre en kilos.
  const UNIDAD_CORTA = { kilos: 'kg', kilo: 'kg', kg: 'kg', gramos: 'g', g: 'g', litros: 'l', litro: 'l', l: 'l', ml: 'ml', unidades: 'u.', unidad: 'u.', u: 'u.', paquete: 'paq.', paquetes: 'paq.', lata: 'lata', rollos: 'rollo' };
  const unidadComp = (it) => (it.tipo === 'receta' ? 'kg' : UNIDAD_CORTA[normal(it.unidad)] || it.unidad || 'unid. de stock');
  const fmtCant = (n) => fmtNum.format(Math.round(Number(n) * 1000) / 1000);
  // «3 u. Pebete super pancho x12 + 6 u. Salchichas» (por cada 1 vendido).
  const textoComps = (comps) => comps.map((c) => (c.cantidad == null ? `${c.item.nombre} (lo vendido)` : `${fmtCant(c.cantidad)} ${unidadComp(c.item)} ${c.item.nombre}`)).join(' + ');
  function chipVinculo(vk) {
    if (vk.estado === 'sin') return '<span class="vl-vinc is-sin"><i class="fa-solid fa-link-slash"></i>Sin vincular</span>';
    if (vk.estado === 'ninguno') return '<span class="vl-vinc is-ninguno"><i class="fa-solid fa-ban"></i>No es de la fábrica</span>';
    const sug = vk.estado === 'sugerido' ? 'Sugerido · ' : '';
    if (vk.comps?.length > 1) {
      return `<span class="vl-vinc is-combo ${sug ? 'is-sugerido' : ''}" title="Por cada 1 vendido: ${esc(textoComps(vk.comps))}"><i class="fa-solid fa-layer-group"></i>${sug}Combo · ${esc(textoComps(vk.comps))}</span>`;
    }
    const r = vk.item.tipo === 'receta';
    const cant = vk.comps?.[0]?.cantidad;
    return `<span class="vl-vinc ${r ? 'is-receta' : 'is-ing'} ${sug ? 'is-sugerido' : ''}"><i class="fa-solid ${r ? 'fa-industry' : 'fa-boxes-stacked'}"></i>${sug}${r ? 'Producción' : 'Inventario'} · ${cant != null ? `${esc(fmtCant(cant))} ${esc(unidadComp(vk.item))} ` : ''}${esc(vk.item.nombre)}</span>`;
  }
  const imgHtml = (vk, clase = 'vl-prod-img') => {
    const url = vk.item?.img;
    const ph = vk.estado === 'ninguno' ? 'fa-tag' : vk.item?.tipo === 'receta' ? 'fa-industry' : 'fa-box-open';
    return `<span class="${clase}">${url ? `<img src="${esc((window.ljThumb || String)(url, 96))}" alt="" loading="lazy">` : `<i class="fa-solid ${ph}"></i>`}</span>`;
  };

  // Cobros del comprobante: recibos que lo cancelan → renglones de cobro (medio, cupón, id de pago de MP…).
  async function leerCobros(emp, id) {
    const { data: recs, error } = await st.sb.from('im5_comprobante_recibos').select('recibo_id,recibo_punto_venta,recibo_numero,importe_pagado')
      .eq('empresa', emp).eq('comprobante_id', id);
    if (error) return { error };
    if (!recs?.length) return { pagos: [] };
    const { data: pagos, error: e2 } = await st.sb.from('im5_pagos')
      .select('id,recibo_id,cond_pago,medio,importe,cupon,tarjeta_numero,autorizacion,lote,id_pago_externo,arancel,costo_financiero')
      .eq('empresa', emp).in('recibo_id', recs.map((x) => x.recibo_id)).order('id');
    return e2 ? { error: e2 } : { pagos: pagos || [], recibos: recs };
  }
  // Marca del medio de pago en grande (logo o ícono en su color) para la tarjeta de cobro.
  function marcaPago(texto, cond) {
    const m = medioPago(texto, cond);
    const ico = m.logo ? `<img src="${LOGO(m.logo)}" alt="" width="26" height="26">` : `<i class="fa-solid ${m.icono}"></i>`;
    return `<span class="vl-marca" style="--c:${m.color}"><span class="vl-marca-ico ${m.logo ? 'con-logo' : ''}">${ico}</span><span class="vl-marca-txt"><b>${esc(m.nombre)}</b>${m.det ? `<small>${esc(m.det)}</small>` : ''}</span></span>`;
  }
  // Mercado Pago: tarjeta real (payment_method_id), estado y lo que se acredita, consultado por la API.
  const MP_METODO = {
    debvisa: ['Visa débito', 'visa'], visa: ['Visa crédito', 'visa'], master: ['Mastercard crédito', 'mastercard'], debmaster: ['Mastercard débito', 'mastercard'],
    amex: ['American Express', 'amex'], maestro: ['Maestro', 'mastercard'], naranja: ['Naranja', ''], cabal: ['Cabal crédito', ''], debcabal: ['Cabal débito', ''],
    account_money: ['Dinero en cuenta de Mercado Pago', 'mercadopago'], consumer_credits: ['Mercado Crédito', 'mercadopago']
  };
  const MP_ESTADO = { approved: ['Aprobado', 'ok'], refunded: ['Devuelto', 'mal'], charged_back: ['Contracargo', 'mal'], cancelled: ['Cancelado', 'mal'], rejected: ['Rechazado', 'mal'], pending: ['Pendiente', 'esp'], in_process: ['En proceso', 'esp'], no_encontrado: ['No encontrado en MP', 'esp'] };
  const fmtFechaHoraLarga = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  function htmlMP(m) {
    const [estTxt, estCls] = MP_ESTADO[m.estado] || [m.estado || '—', 'esp'];
    if (m.estado === 'no_encontrado') return `<div class="vl-mp"><div class="vl-mp-head"><img src="${LOGO('mercadopago')}" alt="" width="18" height="18">Mercado Pago<span class="vl-mp-estado is-${estCls}">${estTxt}</span></div></div>`;
    const [metTxt, metLogo] = MP_METODO[m.metodo] || [m.metodo || '—', ''];
    const tarjeta = `${metLogo ? `<img class="vl-mp-tar" src="${LOGO(metLogo)}" alt="">` : ''}${esc(metTxt)}${m.ultimos4 ? ` •••• ${esc(m.ultimos4)}` : ''}`;
    const dato = (t, v) => (v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : '');
    return `<div class="vl-mp">
      <div class="vl-mp-head"><img src="${LOGO('mercadopago')}" alt="" width="18" height="18">Verificado en Mercado Pago<span class="vl-mp-estado is-${estCls}">${estTxt}</span></div>
      <dl class="vl-pago-datos vl-mp-datos">
        ${dato('Medio', tarjeta)}${Number(m.cuotas) > 1 ? dato('Cuotas', String(m.cuotas)) : ''}
        ${dato('Aprobado', m.aprobado_at ? esc(fmtFechaHoraLarga.format(new Date(m.aprobado_at))) : '')}
        ${dato('Se acredita', m.acreditacion_at ? esc(fmtFechaHoraLarga.format(new Date(m.acreditacion_at))) : '')}
      </dl>
      ${m.neto != null ? `<div class="vl-pago-neto">
        <span><small>Cobrado</small><b class="is-neutro">${pesos2(m.monto)}</b></span>
        ${Number(m.comision) ? `<span><small>Comisión MP</small><b>− ${pesos2(m.comision)}</b></span>` : ''}
        <span class="is-neto"><small>Neto acreditado</small><b>${pesos2(m.neto)}</b></span></div>` : ''}
    </div>`;
  }
  function htmlCobros(c, r, mp = {}) {
    if (c.error) return `<p class="vl-ayuda">${esc(textoError(c.error))}</p>`;
    if (!c.pagos.length) {
      return `<div class="vl-pago-card"><div class="vl-pago-card-top">${marcaPago(r.condicion_venta)}<b class="vl-pago-imp">${pesos2(r.total)}</b></div>
        <p class="vl-pago-nota">${r.items_ok ? 'Sin recibo de cobro: cuenta corriente o pendiente.' : 'El detalle del cobro se baja en la próxima actualización.'}</p></div>`;
    }
    const dato = (t, v) => (v ? `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>` : '');
    return c.pagos.map((p) => {
      const datos = [dato('ID de pago', p.id_pago_externo), dato('Cupón', p.cupon), dato('Tarjeta', p.tarjeta_numero ? `•••• ${String(p.tarjeta_numero).slice(-4)}` : ''), dato('Autorización', p.autorizacion), dato('Lote', p.lote)].join('');
      const arancel = Number(p.arancel) || 0; const costo = Number(p.costo_financiero) || 0;
      const neto = Number(p.importe) - arancel - costo;
      const m = p.id_pago_externo ? mp[String(p.id_pago_externo)] : null;
      return `<div class="vl-pago-card">
        <div class="vl-pago-card-top">${marcaPago(p.medio, p.cond_pago)}<b class="vl-pago-imp">${pesos2(p.importe)}</b></div>
        ${datos ? `<dl class="vl-pago-datos">${datos}</dl>` : ''}
        ${m ? htmlMP(m) : ''}
        ${!m && (arancel || costo) ? `<div class="vl-pago-neto">
          ${arancel ? `<span><small>Arancel</small><b>− ${pesos2(arancel)}</b></span>` : ''}
          ${costo ? `<span><small>Costo financiero</small><b>− ${pesos2(costo)}</b></span>` : ''}
          <span class="is-neto"><small>Neto recibido</small><b>${pesos2(neto)}</b></span></div>` : ''}
      </div>`;
    }).join('');
  }
  function htmlProductos(items, r, catalogo, aplic = {}) {
    if (items.error) return `<p class="vl-ayuda">${esc(textoError(items.error))}</p>`;
    if (!items.length) return `<p class="vl-ayuda">${r.items_ok ? 'Sin productos.' : 'Los productos de este comprobante se bajan en la próxima actualización.'}</p>`;
    const editar = puedeEditar();
    return `<ul class="vl-prods">${items.map((i) => {
      const vk = catalogo ? vinculoDe(i.cod_articulo, catalogo) : { estado: 'sin' };
      return `<li class="vl-prod ${vk.estado === 'sin' ? 'is-sin' : ''}">
        ${imgHtml(vk)}
        <span class="vl-prod-main"><b>${esc(i.descripcion || i.cod_articulo || '')}</b>${catalogo ? chipVinculo(vk) : ''}${htmlAplicacion(aplic[i.orden])}</span>
        <span class="vl-prod-cant"><b>${fmtNum.format(i.cantidad)} ${esc(i.unidad || '')}</b><small>× ${pesos2(i.precio_con_iva)}</small></span>
        <b class="vl-prod-imp">${pesos2(i.importe)}</b>
        ${editar && i.cod_articulo ? `<sl-icon-button class="vl-prod-edit" name="link-45deg" label="Vincular producto" data-vincular="${esc(i.cod_articulo)}" data-desc="${esc(i.descripcion || '')}"></sl-icon-button>` : ''}
      </li>`;
    }).join('')}</ul>`;
  }
  // Resultado de descontar el renglón del stock: lote/producción y cantidad, o por qué no.
  function htmlAplicacion(lista) {
    if (!lista?.length) return '';
    const ok = lista.filter((a) => a.estado === 'aplicado');
    const mal = lista.find((a) => a.estado === 'sin_stock');
    const exc = lista.find((a) => a.estado === 'excluido');
    const rev = lista.find((a) => a.estado === 'revertido');
    const partes = [];
    if (ok.length) partes.push(`<span class="vl-apl is-ok"><i class="fa-solid fa-arrow-down"></i>Descontado ${ok.map((a) => `${fmtNum.format(a.cantidad)} ${esc(a.unidad || '')} de ${esc(a.motivo || (a.destino === 'produccion' ? 'producción' : 'lote'))}`).join(' · ')}${ok[0].reparto_id ? ' (reparto)' : ''}</span>`);
    if (mal) partes.push(`<span class="vl-apl is-esp"><i class="fa-solid fa-circle-exclamation"></i>Sin stock: ${fmtNum.format(mal.cantidad || 0)} ${esc(mal.unidad || '')} no se descontaron</span>`);
    if (exc && !ok.length && !/sin vínculo/.test(exc.motivo || '')) partes.push(`<span class="vl-apl"><i class="fa-solid fa-ban"></i>${esc(capital(exc.motivo || 'No se descuenta'))}</span>`);
    if (rev) partes.push('<span class="vl-apl"><i class="fa-solid fa-rotate-left"></i>Revertido (comprobante anulado)</span>');
    return partes.join('');
  }
  async function pintarDetalle(det) {
    let catalogo = null;
    try { catalogo = await cargarCatalogo(); } catch { /* sin catálogo: se muestra sin vínculos */ }
    const { r, items, cobros } = det._datos;
    const totalItems = Array.isArray(items) ? items.reduce((s, i) => s + Number(i.importe || 0), 0) : 0;
    det.querySelector('.vl-detalle-in').innerHTML = `
      ${r.observaciones && !/^factura im5$/i.test(r.observaciones.trim()) ? `<div class="vl-detalle-obs"><b>Observaciones:</b> ${esc(r.observaciones)}</div>` : ''}
      <div class="vl-det-grid">
        <section>
          <p class="vl-detalle-tit"><i class="fa-solid fa-basket-shopping"></i> Productos${Array.isArray(items) && items.length ? ` <span>${items.length}</span>` : ''}</p>
          ${htmlProductos(items, r, catalogo, det._datos.aplic || {})}
          ${totalItems ? `<p class="vl-prods-total">Total productos <b>${pesos2(totalItems)}</b></p>` : ''}
        </section>
        <section>
          <p class="vl-detalle-tit"><i class="fa-solid fa-credit-card"></i> Cobro</p>
          <div class="vl-pagos">${htmlCobros(cobros, r, det._datos.mp || {})}</div>
          <p class="vl-detalle-tit vl-detalle-tit-2"><i class="fa-solid fa-file-invoice"></i> Comprobante</p>
          <dl class="vl-det-meta">
            <div><dt>Número</dt><dd>${esc(nombreComp(r))}</dd></div>
            ${r.usuario ? `<div><dt>Caja</dt><dd class="vl-caja">${avatar(r.usuario)}${esc(r.usuario)}</dd></div>` : ''}
            ${r.cod_cliente ? `<div><dt>Cliente</dt><dd>${esc(r.cliente && !/^c\.?\s?f\.?$/i.test(r.cliente.trim()) ? r.cliente : 'Consumidor final')} <span class="vl-dim-in">#${esc(r.cod_cliente)}</span></dd></div>` : ''}
            ${r.vendedor ? `<div><dt>Vendedor</dt><dd>${esc(r.vendedor)}</dd></div>` : ''}
            ${r.cae ? `<div><dt>CAE</dt><dd>${esc(r.cae)}</dd></div>` : ''}
          </dl>
        </section>
      </div>`;
  }
  async function toggleDetalle(tr) {
    const sig = tr.nextElementSibling;
    if (sig?.classList.contains('vl-detalle')) { sig.remove(); tr.classList.remove('is-abierta'); return; }
    tr.classList.add('is-abierta');
    const r = $('vlTablaBody')._filas?.[`${tr.dataset.emp}:${tr.dataset.id}`] || {};
    const det = document.createElement('tr');
    det.className = 'vl-detalle';
    det.innerHTML = '<td colspan="7"><div class="vl-detalle-in"><sl-spinner></sl-spinner></div></td>';
    tr.after(det);
    const emp = Number(tr.dataset.emp); const id = Number(tr.dataset.id);
    const [{ data, error }, cobros] = await Promise.all([
      st.sb.from('im5_items').select('orden,cod_articulo,descripcion,cantidad,unidad,precio_con_iva,importe,iva_por')
        .eq('empresa', emp).eq('comprobante_id', id).order('orden'),
      leerCobros(emp, id)
    ]);
    const items = error ? Object.assign([], { error }) : (data || []);
    // Qué se descontó de cada renglón (Inventario / Producción), si la sincronización con el stock ya lo procesó.
    const { data: apl } = await st.sb.from('im5_aplicaciones').select('orden,destino,lote_id,cantidad,unidad,estado,motivo,reparto_id').eq('empresa', emp).eq('comprobante_id', id);
    const aplic = {};
    (apl || []).forEach((a) => { (aplic[a.orden] = aplic[a.orden] || []).push(a); });
    det._datos = { r, items, cobros, mp: {}, aplic };
    await pintarDetalle(det);
    // Después, el detalle de Mercado Pago de los cobros que traen id de pago (no frena la apertura).
    const ids = (cobros.pagos || []).map((p) => p.id_pago_externo).filter(Boolean);
    if (ids.length) {
      try {
        const res = await window.laJamoneraProxy.postJson('/ventas/mp/pagos', { ids });
        const out = await res.json().catch(() => ({}));
        if (res.ok && out.ok !== false && Array.isArray(out.pagos) && out.pagos.length && det.isConnected) {
          det._datos.mp = Object.fromEntries(out.pagos.map((m) => [String(m.id_pago), m]));
          pintarDetalle(det);
        }
      } catch { /* sin Mercado Pago: queda lo de IM5 */ }
    }
  }
  const repintarDetalles = () => document.querySelectorAll('tr.vl-detalle').forEach((det) => { if (det._datos) pintarDetalle(det); });

  // Modal «Vincular producto»: elige la receta o el ingrediente de un artículo de IM5.
  const palabras = (s) => normal(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2).map((w) => w.replace(/(es|s)$/, ''));
  function puntaje(desc, item) {
    const a = new Set(palabras(desc)); if (!a.size) return 0;
    const b = palabras(`${item.nombre} ${item.sub}`);
    return b.filter((w) => a.has(w)).length / Math.max(a.size, 1) + (item.tipo === 'receta' ? 0.01 : 0);
  }
  async function abrirVincular(cod, desc) {
    if (!puedeEditar()) return notify('warning', 'Sin permiso', 'Necesitás permiso de edición para vincular productos.');
    let catalogo;
    try { catalogo = await cargarCatalogo(); } catch (e) { return notify('error', 'No se pudo leer el catálogo', textoError(e)); }
    const vk = vinculoDe(cod, catalogo);
    st.vincEdit = { cod: String(cod), desc: desc || st.vinc?.get(String(cod))?.descripcion || '', filtro: 'todos', catalogo,
      comps: (vk.comps || []).map((c) => ({ k: `${c.item.tipo}:${c.item.id}`, cantidad: c.cantidad == null ? '' : String(c.cantidad) })) };
    $('vlVincArt').innerHTML = `${imgHtml(vk, 'vl-vinc-art-img')}<div><small>Producto de InfoManager · código ${esc(cod)}</small><b>${esc(st.vincEdit.desc)}</b>${chipVinculo(vk)}</div>`;
    $('vlVincBuscar').value = '';
    document.querySelectorAll('[data-vinc-tipo]').forEach((b) => b.classList.toggle('active', b.dataset.vincTipo === 'todos'));
    $('vlVincQuitar').hidden = vk.estado === 'sin';
    $('vlVincComo').open = window.innerWidth > 640;
    pintarVincComps();
    pintarVincLista();
    $('vlVincDialog').show();
  }
  function pintarVincLista() {
    const e = st.vincEdit; if (!e) return;
    const q = normal(String($('vlVincBuscar').value ?? '').trim());
    let lista = [...e.catalogo.values()].filter((it) => e.filtro === 'todos' || it.tipo === e.filtro);
    if (q) lista = lista.filter((it) => normal(`${it.nombre} ${it.sub}`).includes(q));
    const elegidos = new Set(e.comps.map((c) => c.k));
    lista = lista.map((it) => ({ it, p: elegidos.has(`${it.tipo}:${it.id}`) ? 9 : puntaje(e.desc, it) }))
      .sort((a, b) => b.p - a.p || a.it.nombre.localeCompare(b.it.nombre)).slice(0, 80);
    $('vlVincLista').innerHTML = lista.length ? lista.map(({ it, p }) => {
      const k = `${it.tipo}:${it.id}`;
      const r = it.tipo === 'receta';
      const sel = elegidos.has(k);
      return `<li><button type="button" class="vl-vinc-op ${sel ? 'is-sel' : ''}" data-k="${esc(k)}" role="option" aria-selected="${sel}">
        <span class="vl-prod-img">${it.img ? `<img src="${esc((window.ljThumb || String)(it.img, 96))}" alt="" loading="lazy">` : `<i class="fa-solid ${r ? 'fa-industry' : 'fa-box-open'}"></i>`}</span>
        <span class="vl-vinc-op-txt"><b>${esc(it.nombre)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>
        <span class="vl-vinc ${r ? 'is-receta' : 'is-ing'}"><i class="fa-solid ${r ? 'fa-industry' : 'fa-boxes-stacked'}"></i>${r ? 'Producción · kg' : `Inventario · ${esc(unidadComp(it))}`}</span>
        ${p >= 0.5 && !sel ? '<span class="vl-vinc-parecido">Parecido</span>' : ''}
        <i class="fa-solid fa-circle-check vl-vinc-check"></i>
      </button></li>`;
    }).join('') : '<li class="vl-ayuda vl-vinc-vacio">Nada coincide con la búsqueda.</li>';
  }
  // Panel «Se descuenta»: los productos elegidos con cuánto baja cada uno por cada 1 vendido.
  const leerCant = (s) => { const n = Number(String(s ?? '').trim().replace(',', '.')); return String(s ?? '').trim() && Number.isFinite(n) && n > 0 ? n : null; };
  // Ayuda de cada componente: cuánto baja, o aviso si una promo por unidad deja vacío algo que va en kilos.
  function hintComp(c, it, porUnidad) {
    const r = it.tipo === 'receta';
    const u = unidadComp(it);
    const uTxt = esc(u.replace(/\.$/, ''));
    const vacio = leerCant(c.cantidad) == null;
    if (vacio && porUnidad && (r || u !== 'u.')) return `<small class="vl-comp-aviso"><i class="fa-solid fa-triangle-exclamation"></i>Se vende por unidad: poné cuántos ${r ? 'kg' : uTxt} trae cada una.</small>`;
    return `<small>${vacio ? `Vacío: baja lo mismo que se vende (en ${uTxt}).` : `Por cada 1 vendido baja ${esc(fmtCant(leerCant(c.cantidad)))} ${uTxt}.`}</small>`;
  }
  function pintarVincComps() {
    const e = st.vincEdit; if (!e) return;
    const porUnidad = pideCantidad(e.desc);
    $('vlVincComps').innerHTML = e.comps.length ? e.comps.map((c, i) => {
      const it = e.catalogo.get(c.k); if (!it) return '';
      const r = it.tipo === 'receta';
      const u = unidadComp(it);
      const aviso = `<span class="vl-comp-hint">${hintComp(c, it, porUnidad)}</span>`;
      return `<li class="vl-cmpt">
        <span class="vl-prod-img">${it.img ? `<img src="${esc((window.ljThumb || String)(it.img, 96))}" alt="" loading="lazy">` : `<i class="fa-solid ${r ? 'fa-industry' : 'fa-box-open'}"></i>`}</span>
        <span class="vl-comp-txt"><b>${esc(it.nombre)}</b><span class="vl-vinc ${r ? 'is-receta' : 'is-ing'}"><i class="fa-solid ${r ? 'fa-industry' : 'fa-boxes-stacked'}"></i>${r ? 'Producción' : 'Inventario'}</span>${aviso}</span>
        <sl-input class="vl-comp-cant" size="small" inputmode="decimal" placeholder="= vendido" value="${esc(c.cantidad)}" data-comp-cant="${i}"><span slot="suffix">${esc(u)}</span></sl-input>
        <sl-icon-button name="x-lg" label="Quitar" data-comp-quitar="${i}"></sl-icon-button>
      </li>`;
    }).join('') : '<li class="vl-ayuda vl-comp-vacio">Elegí abajo uno o más productos. Para una promo o combo, sumá cada producto que trae.</li>';
    pintarVincPrevia();
  }
  function pintarVincPrevia() {
    const e = st.vincEdit; if (!e) return;
    const comps = e.comps.map((c) => ({ item: e.catalogo.get(c.k), cantidad: leerCant(c.cantidad) })).filter((c) => c.item);
    $('vlVincPrevia').innerHTML = comps.length
      ? `<i class="fa-solid fa-calculator"></i><span>Si se venden <b>2</b>, baja: ${comps.map((c) => `<b>${c.cantidad == null ? '2' : esc(fmtCant(c.cantidad * 2))} ${esc(unidadComp(c.item))}</b> ${esc(c.item.nombre)}`).join(' + ')}.</span>`
      : '';
  }
  // Artículos que se venden por unidad (promos, cajas, «x 12 u»): sus componentes en kilos necesitan cantidad.
  const pideCantidad = (desc) => /\bx\s*\d+\s*(u\b|un\b|unid|und)|\bx\s*\d+\s*$|promo|combo|caja|oferta/i.test(String(desc || ''));
  function alternarComp(k) {
    const e = st.vincEdit; if (!e) return;
    const i = e.comps.findIndex((c) => c.k === k);
    if (i >= 0) e.comps.splice(i, 1); else e.comps.push({ k, cantidad: '' });
    pintarVincComps(); pintarVincLista();
  }
  async function guardarVinculo(tipo) {
    const e = st.vincEdit; if (!e) return;
    let fila;
    if (tipo === 'ninguno') {
      fila = { cod_articulo: e.cod, descripcion: e.desc || null, tipo: 'ninguno', ref_id: null, factor: null, componentes: null };
    } else {
      // Sólo productos que siguen existiendo (un ingrediente borrado no se guarda en silencio).
      const comps = e.comps.filter((c) => e.catalogo.has(c.k)).map((c) => { const i = c.k.indexOf(':'); return { tipo: c.k.slice(0, i), ref_id: c.k.slice(i + 1), cantidad: leerCant(c.cantidad) }; });
      if (!comps.length) return notify('warning', 'Elegí un producto', 'Tocá en la lista lo que es en la fábrica (para una promo, cada producto que trae), o marcá «No es de la fábrica».');
      const malos = e.comps.filter((c) => String(c.cantidad ?? '').trim() && leerCant(c.cantidad) == null);
      if (malos.length) return notify('warning', 'Cantidad inválida', 'Las cantidades tienen que ser números mayores a 0 (o vacías).');
      // Un solo producto: vínculo simple (tipo, ref_id, factor). Varios: lista de componentes; tipo/ref_id = el primero.
      fila = { cod_articulo: e.cod, descripcion: e.desc || null, tipo: comps[0].tipo, ref_id: comps[0].ref_id,
        factor: comps.length === 1 && comps[0].cantidad && comps[0].cantidad !== 1 ? comps[0].cantidad : null,
        componentes: comps.length > 1 ? comps : null };
    }
    Object.assign(fila, { estado: 'confirmado', similitud: null, updated_at: new Date().toISOString() });
    const { error } = await st.sb.from('im5_articulo_vinculos').upsert(fila, { onConflict: 'cod_articulo' });
    if (error) return notify('error', 'No se pudo guardar el vínculo', textoError(error));
    st.vinc.set(e.cod, fila);
    $('vlVincDialog').hide();
    const vk = vinculoDe(e.cod, e.catalogo);
    notify('success', 'Producto vinculado', tipo === 'ninguno' ? `${e.desc}: marcado como «no es de la fábrica».` : `${e.desc} → por cada 1 vendido: ${textoComps(vk.comps || [])}`);
    despuesDeVincular();
  }
  async function quitarVinculo() {
    const e = st.vincEdit; if (!e) return;
    const { error } = await st.sb.from('im5_articulo_vinculos').delete().eq('cod_articulo', e.cod);
    if (error) return notify('error', 'No se pudo quitar el vínculo', textoError(error));
    st.vinc.delete(e.cod);
    $('vlVincDialog').hide();
    despuesDeVincular();
  }
  function despuesDeVincular() { pintarKpis(); repintarDetalles(); if ($('vlArtDialog').open) pintarArticulos(); actualizarPendientes(); }

  // Modal «Productos de InfoManager»: todos los artículos vendidos, con su vínculo; para ir completando.
  async function abrirArticulos() {
    $('vlArtDialog').show();
    $('vlArtLista').innerHTML = '<li class="vl-art-cargando"><sl-spinner></sl-spinner></li>';
    try {
      const [{ data, error }] = await Promise.all([st.sb.rpc('ventas_articulos'), cargarCatalogo(true)]);
      if (error) throw error;
      st.articulos = (data || []).sort((a, b) => Number(b.importe) - Number(a.importe));
      $('vlArtSugerir').hidden = !puedeEditar();
      pintarArticulos();
    } catch (e) { $('vlArtLista').innerHTML = `<li class="vl-ayuda">${esc(textoError(e))}</li>`; }
  }
  function estadoArticulo(a, catalogo) { return vinculoDe(a.cod_articulo, catalogo).estado; }
  async function pintarArticulos() {
    const catalogo = await cargarCatalogo();
    const arts = st.articulos || [];
    const cuenta = { sin: 0, sugerido: 0, ok: 0, ninguno: 0 };
    arts.forEach((a) => { cuenta[estadoArticulo(a, catalogo)] += 1; });
    Object.entries(cuenta).forEach(([k, n]) => { const el = document.querySelector(`[data-art-cuenta="${k}"]`); if (el) el.textContent = fmtNum.format(n); });
    const todos = document.querySelector('[data-art-cuenta="todos"]'); if (todos) todos.textContent = fmtNum.format(arts.length);
    const filtro = st.artFiltro || 'sin';
    const q = normal(String($('vlArtBuscar').value ?? '').trim());
    const editar = puedeEditar();
    const lista = arts.filter((a) => (filtro === 'todos' || estadoArticulo(a, catalogo) === filtro) && (!q || normal(`${a.descripcion} ${a.cod_articulo}`).includes(q)));
    $('vlArtConfirmarTodos').hidden = !(editar && filtro === 'sugerido' && lista.length);
    $('vlArtLista').innerHTML = lista.length ? lista.map((a) => {
      const vk = vinculoDe(a.cod_articulo, catalogo);
      return `<li class="vl-art">
        ${imgHtml(vk)}
        <span class="vl-art-main"><b>${esc(a.descripcion || a.cod_articulo)}</b>
          <small>Código ${esc(a.cod_articulo)} · ${pesos(a.importe)} vendidos · ${fmtNum.format(a.comprobantes)} comp.${a.ultima_venta ? ` · última ${esc(fechaCorta(a.ultima_venta))}` : ''}</small>
          ${chipVinculo(vk)}</span>
        <span class="vl-art-acc">
          ${editar && vk.estado === 'sugerido' ? `<sl-button size="small" variant="success" data-art-confirmar="${esc(a.cod_articulo)}"><i slot="prefix" class="fa-solid fa-check"></i>Confirmar</sl-button>` : ''}
          ${editar ? `<sl-button size="small" variant="default" data-vincular="${esc(a.cod_articulo)}" data-desc="${esc(a.descripcion || '')}"><i slot="prefix" class="fa-solid fa-link"></i>${vk.estado === 'sin' ? 'Vincular' : 'Cambiar'}</sl-button>` : ''}
        </span></li>`;
    }).join('') : `<li class="vl-ayuda vl-vinc-vacio">${filtro === 'sin' ? '¡Todos los productos tienen vínculo!' : 'No hay productos en este grupo.'}</li>`;
  }
  async function confirmarSugeridos(cods) {
    if (!cods.length) return;
    const ahora = new Date().toISOString();
    const { error } = await st.sb.from('im5_articulo_vinculos').update({ estado: 'confirmado', updated_at: ahora }).in('cod_articulo', cods);
    if (error) return notify('error', 'No se pudo confirmar', textoError(error));
    cods.forEach((c) => { const v = st.vinc.get(c); if (v) v.estado = 'confirmado'; });
    notify('success', 'Vínculos confirmados', `${cods.length} producto${cods.length === 1 ? '' : 's'}.`);
    despuesDeVincular();
  }
  async function sugerirAutomatico() {
    const btn = $('vlArtSugerir'); btn.loading = true;
    try {
      const { data, error } = await st.sb.rpc('ventas_articulos_sugerir', { p_umbral: 0.5 });
      if (error) throw error;
      await cargarCatalogo(true);
      notify('success', 'Sugerencias listas', data ? `${data} producto${data === 1 ? '' : 's'} con sugerencia nueva. Revisalos en «Sugeridos».` : 'No hay productos nuevos para sugerir.');
      pintarArticulos(); actualizarPendientes();
    } catch (e) { notify('error', 'No se pudo sugerir', textoError(e)); } finally { btn.loading = false; }
  }
  async function actualizarPendientes() {
    try {
      const catalogo = await cargarCatalogo();
      const { data } = await st.sb.rpc('ventas_articulos');
      if (data) st.articulos = data.sort((a, b) => Number(b.importe) - Number(a.importe));
      const n = (st.articulos || []).filter((a) => ['sin', 'sugerido'].includes(estadoArticulo(a, catalogo))).length;
      $('vlArtPend').textContent = n ? fmtNum.format(n) : '';
    } catch { /* sin datos: sin contador */ }
  }

  // ---------- Salud ----------
  async function cargarConfig() {
    const { data, error } = await st.sb.from('ventas_config').select('config, estado').eq('id', 1).maybeSingle();
    if (error) throw error;
    st.cfg = data?.config || {}; st.estado = data?.estado || {};
  }
  function saludActual() {
    const e = st.estado || {};
    if (st.corriendo || (e.corriendo && Date.now() - Date.parse(e.corriendo.desde) < 5 * 60000)) return { estado: 'corriendo', titulo: 'Actualizando…', detalle: 'Bajando ventas de IM5' };
    if (!e.ultimaCorrida && !e.ultimaOk) return { estado: 'atrasada', titulo: 'Sin datos todavía', detalle: e.error || 'Todavía no corrió ninguna actualización' };
    if (e.ok === false) return { estado: 'error', titulo: 'Falló la última actualización', detalle: e.error || '' };
    const pendiente = !e.historialTerminado ? 'trayendo el historial' : e.pendientesItems ? `faltan detalles de ${fmtNum.format(e.pendientesItems)}` : '';
    const atrasada = st.cfg.activa !== false && e.proxima && Date.now() - Date.parse(e.proxima) > 40 * 60000;
    // Etiquetas cortas del widget: [ícono, texto]
    const partes = [
      ['fa-clock', haceCuanto(e.ultimaOk || e.ultimaCorrida)],
      st.cfg.activa === false ? ['fa-pause', 'automática apagada'] : e.proxima ? ['fa-forward', `próxima ${enCuanto(e.proxima)}`] : null,
      pendiente ? ['fa-hourglass-half', pendiente] : null
    ].filter(Boolean);
    return {
      estado: atrasada ? 'atrasada' : 'ok',
      titulo: atrasada ? 'Atrasada' : 'Sincronizada',
      partes,
      detalle: [`Actualizado ${haceCuanto(e.ultimaOk || e.ultimaCorrida)}`, st.cfg.activa === false ? 'automática apagada' : e.proxima ? `próxima ${enCuanto(e.proxima)}` : '', pendiente].filter(Boolean).join(' · ')
    };
  }
  function pintarSalud() {
    const s = saludActual();
    const btn = $('vlSalud');
    btn.dataset.estado = s.estado;
    $('vlSaludTitulo').textContent = s.titulo;
    // Renglón 2: cuándo se actualizó y la próxima. Renglón 3 (si hay): lo que falta completar.
    const partes = s.partes || [];
    const pend = partes.find(([ico]) => ico === 'fa-hourglass-half');
    $('vlSaludDetalle').textContent = partes.length
      ? partes.filter((p) => p !== pend).map(([ico, t]) => (ico === 'fa-clock' ? `Actualizado ${t}` : t)).join(' · ')
      : (s.detalle ? textoError(s.detalle) : ' ');
    $('vlSaludExtra').textContent = pend ? `Completando ${pend[1].replace(/^faltan detalles de /, '')} detalles de cobro` : '';
    btn.title = s.detalle ? `${s.titulo} · ${textoError(s.detalle)}` : s.titulo;
  }
  function pintarSaludDetalle() {
    const e = st.estado || {};
    const bf = e.backfill || {};
    const empresas = Array.isArray(st.cfg.empresas) ? st.cfg.empresas : [1, 2];
    const historial = empresas.map((emp) => {
      const b = bf[emp] || {};
      return `<div class="vl-salud-dato"><small>Historial · empresa ${emp}</small><b>${b.terminado ? 'Completo' : b.hasta ? `Llegó a ${new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(new Date(`${b.hasta}T12:00:00Z`))}` : 'Sin empezar'}</b>
        <span class="vl-dim">${fmtNum.format(b.total || 0)} comprobantes</span></div>`;
    }).join('');
    // Últimas corridas: las de los últimos 3 días (la sincronización borra las más viejas), de a 10 por página.
    const todas = (e.corridas || []).filter((c) => Date.parse(c.fin) >= Date.now() - 3 * 86400e3);
    const POR_PAG = 10;
    const paginas = Math.max(1, Math.ceil(todas.length / POR_PAG));
    st.corridasPag = Math.min(st.corridasPag || 0, paginas - 1);
    const malas = todas.filter((c) => !c.ok).length;
    const corridas = todas.slice(st.corridasPag * POR_PAG, (st.corridasPag + 1) * POR_PAG).map((c) => `<li class="${c.ok ? '' : 'is-mal'}"><span class="${c.ok ? 'ok' : 'mal'}"><i class="fa-solid ${c.ok ? 'fa-circle-check' : 'fa-circle-xmark'}"></i></span>
      <span>${esc(fmtFechaHora.format(new Date(c.fin)))} · ${c.modo === 'manual' ? 'manual' : 'automática'}</span>
      <span>${c.ok ? (c.frenadoIm5 ? 'pausa por límite de IM5' : `${c.nuevos} nuevos · ${c.items} con productos`) : esc(textoError(c.error || 'error'))} · ${Math.round((c.ms || 0) / 1000)} s</span></li>`).join('');
    const pie = todas.length > POR_PAG ? `<div class="vl-corridas-pie"><span>${st.corridasPag * POR_PAG + 1}–${Math.min((st.corridasPag + 1) * POR_PAG, todas.length)} de ${fmtNum.format(todas.length)}</span>
      <div><sl-button size="small" variant="default" data-corr-pag="-1" ${st.corridasPag === 0 ? 'disabled' : ''} aria-label="Más nuevas"><i class="fa-solid fa-chevron-left"></i></sl-button>
      <sl-button size="small" variant="default" data-corr-pag="1" ${st.corridasPag >= paginas - 1 ? 'disabled' : ''} aria-label="Más viejas"><i class="fa-solid fa-chevron-right"></i></sl-button></div></div>` : '';
    const pend = Number(e.pendientesItems || 0);
    $('vlSaludCuerpo').innerHTML = `
      ${e.ok === false && e.error ? `<div class="vl-salud-error"><b>Último error:</b> ${esc(textoError(e.error))}${e.erroresSeguidos > 1 ? ` · ${e.erroresSeguidos} veces seguidas` : ''}</div>` : ''}
      <div class="vl-salud-grid">
        <div class="vl-salud-dato"><small>Última actualización buena</small><b>${e.ultimaOk ? esc(fmtFechaHora.format(new Date(e.ultimaOk))) : 'Nunca'}</b><span class="vl-dim">${esc(haceCuanto(e.ultimaOk))}</span></div>
        <div class="vl-salud-dato"><small>Próxima automática</small><b>${st.cfg.activa === false ? 'Apagada' : e.proxima ? esc(fmtFechaHora.format(new Date(e.proxima))) : '—'}</b><span class="vl-dim">${esc(resumenHorario(st.cfg))}</span></div>
        ${historial}
        <div class="vl-salud-dato"><small>Productos por bajar</small><b>${pend ? `${fmtNum.format(pend)} comprobantes` : 'Al día'}</b><span class="vl-dim">${pend ? 'se completan en las próximas corridas' : '&nbsp;'}</span></div>
      </div>
      <p class="vl-salud-sub">Últimas corridas <span class="vl-salud-sub-nota">· últimos 3 días · ${fmtNum.format(todas.length)} corridas${malas ? ` · ${malas} con error` : ''}</span></p>
      <ul class="vl-corridas">${corridas || '<li><span>Todavía no hay corridas.</span></li>'}</ul>${pie}`;
  }
  function resumenHorario(cfg) {
    const nombres = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
    const dias = (cfg.dias || []).map(Number).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const cada = Number(cfg.cadaMin || 120);
    const txtCada = cada >= 1440 ? 'una vez al día' : cada >= 60 ? `cada ${cada / 60} h` : `cada ${cada} min`;
    const txtDias = dias.join(',') === '1,2,3,4,5' ? 'de lunes a viernes' : dias.length === 7 ? 'todos los días' : dias.map((d) => nombres[d]).join(', ');
    return `${txtCada}, ${txtDias}, de ${cfg.desde ?? 8} a ${cfg.hasta ?? 19} h`;
  }
  async function refrescarSalud() {
    try { await cargarConfig(); } catch { /* sin red: se mantiene lo último */ }
    pintarSalud();
    if ($('vlSaludDialog').open) pintarSaludDetalle();
  }

  async function actualizarAhora() {
    if (st.corriendo) return;
    st.corriendo = true; pintarSalud();
    const btn = $('vlActualizar'); btn.loading = true;
    try {
      const res = await window.laJamoneraProxy.postJson('/ventas/sync', {});
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      const r = out.resumen || {};
      notify('success', 'Ventas actualizadas', `${r.nuevos || 0} comprobantes nuevos${r.items ? ` · ${r.items} con productos` : ''}.`);
    } catch (e) {
      notify('error', 'No se pudo actualizar', textoError(e));
    } finally {
      st.corriendo = false; btn.loading = false;
      await refrescarSalud();
      // Si se estaba mostrando el último día con ventas porque hoy no había, se vuelve a probar con hoy.
      if (st.notaUltimo) { st.clave = 'hoy'; st.rango = rangoDe('hoy'); st.notaUltimo = ''; st.pagina = 0; }
      await Promise.all([cargarResumen(), cargarTabla()]);
    }
  }

  // ---------- Config ----------
  function abrirConfig() {
    const cfg = st.cfg;
    const horas = Array.from({ length: 24 }, (_, h) => `<sl-option value="${h}">${String(h).padStart(2, '0')}:00</sl-option>`).join('');
    $('cfgDesde').innerHTML = horas; $('cfgHasta').innerHTML = horas;
    customElements.whenDefined('sl-option').then(() => {
      $('cfgActiva').checked = cfg.activa !== false;
      pintarCfgConc(cfg.conciliacion || {});
      $('cfgDesde').value = String(cfg.desde ?? 8);
      $('cfgHasta').value = String(cfg.hasta ?? 19);
      $('cfgCada').value = String(cfg.cadaMin ?? 120);
      $('cfgMail').value = cfg.mailAvisos || '';
      document.querySelectorAll('#cfgDias button').forEach((b) => b.setAttribute('aria-pressed', String((cfg.dias || [1, 2, 3, 4, 5]).map(Number).includes(Number(b.dataset.dia)))));
      document.querySelectorAll('[data-cfg-empresa]').forEach((c) => { c.checked = (cfg.empresas || [1, 2]).map(Number).includes(Number(c.dataset.cfgEmpresa)); });
      document.querySelectorAll('[data-cfg-tipo]').forEach((c) => { c.checked = (cfg.tipos || ['FA', 'NC', 'ND']).includes(c.dataset.cfgTipo); });
      st.kpisEdit = [...kpisActivos(), ...KPIS.map((k) => k.key).filter((k) => !kpisActivos().includes(k))].map((k) => ({ key: k, on: kpisActivos().includes(k) }));
      pintarKpisEdit();
      actualizarResumenCfg();
    });
    customElements.whenDefined('sl-switch').then(() => {
      const p = posCfg();
      $('posActivo').checked = Boolean(p.activo); $('posDesde').value = p.desde || '';
      $('posMateriaPrima').checked = p.excluirMateriaPrima !== false; $('posIaVencidos').checked = p.iaSoloVencidos !== false;
      $('posSinStock').checked = p.avisarSinStock !== false; $('posRepartos').checked = p.repartos?.activo !== false;
      $('posUsuario').value = p.repartos?.usuario || 'BRENDA'; $('posExigeObs').checked = p.repartos?.exigeObs !== false;
      if (!$('posSimFecha').value) $('posSimFecha').value = isoAR();
    });
    const esAdmin = Boolean(st.me?.admin);
    document.querySelectorAll('[data-solo-admin]').forEach((t) => { t.hidden = !esAdmin; });
    if (esAdmin) { cargarEstadoCred(); cargarEstadoMP(); }
    $('vlConfigDialog').show();
  }
  function leerCfgForm() {
    return {
      activa: $('cfgActiva').checked,
      dias: [...document.querySelectorAll('#cfgDias button[aria-pressed="true"]')].map((b) => Number(b.dataset.dia)),
      desde: Number(String($('cfgDesde').value ?? '')), hasta: Number(String($('cfgHasta').value ?? '')),
      cadaMin: Number(String($('cfgCada').value ?? '')),
      empresas: [...document.querySelectorAll('[data-cfg-empresa]')].filter((c) => c.checked).map((c) => Number(c.dataset.cfgEmpresa)),
      tipos: [...document.querySelectorAll('[data-cfg-tipo]')].filter((c) => c.checked).map((c) => c.dataset.cfgTipo),
      mailAvisos: String($('cfgMail').value ?? '').trim(),
      kpis: (st.kpisEdit || []).filter((k) => k.on).map((k) => k.key)
    };
  }
  function actualizarResumenCfg() {
    const f = leerCfgForm();
    $('cfgResumen').textContent = f.activa ? `Se actualiza ${resumenHorario(f)} (hora de Argentina). Además podés tocar «Actualizar ahora» cuando quieras.` : 'La actualización automática está apagada: solo se actualiza con «Actualizar ahora».';
  }
  function pintarKpisEdit() {
    $('cfgKpis').innerHTML = st.kpisEdit.map((k, i) => {
      const def = KPI_POR_KEY[k.key];
      return `<li class="${k.on ? '' : 'is-apagado'}" data-i="${i}"><i class="fa-solid ${def.icono}"></i><span>${esc(def.titulo)}</span>
        <sl-icon-button name="arrow-up" label="Subir" data-mover="-1" ${i === 0 ? 'disabled' : ''}></sl-icon-button>
        <sl-icon-button name="arrow-down" label="Bajar" data-mover="1" ${i === st.kpisEdit.length - 1 ? 'disabled' : ''}></sl-icon-button>
        <sl-switch size="small" ${k.on ? 'checked' : ''} data-kpi-on></sl-switch></li>`;
    }).join('');
  }
  // ¿El formulario del POS cambió algo respecto de lo guardado? (sólo los campos que muestra el formulario)
  function posCambio(nuevo, antes) {
    const a = { ...posCfg(), ...(antes || {}) };
    const r0 = a.repartos || {};
    return nuevo.activo !== Boolean(a.activo) || nuevo.desde !== String(a.desde || '')
      || nuevo.excluirMateriaPrima !== (a.excluirMateriaPrima !== false) || nuevo.iaSoloVencidos !== (a.iaSoloVencidos !== false)
      || nuevo.avisarSinStock !== (a.avisarSinStock !== false) || nuevo.repartos.activo !== (r0.activo !== false)
      || nuevo.repartos.usuario !== (String(r0.usuario || 'BRENDA').trim().toUpperCase() || 'BRENDA') || nuevo.repartos.exigeObs !== (r0.exigeObs !== false);
  }
  async function guardarConfig() {
    const f = leerCfgForm();
    const cfgPosAntes = st.cfg.pos;
    if (!f.dias.length) return notify('warning', 'Revisá la configuración', ERRORES.dias_invalidos);
    if (!f.empresas.length) return notify('warning', 'Revisá la configuración', ERRORES.empresas_invalidas);
    if (!f.tipos.length) return notify('warning', 'Revisá la configuración', 'Elegí al menos un tipo de comprobante.');
    if (f.desde > f.hasta) return notify('warning', 'Revisá la configuración', ERRORES.horario_invalido);
    const btn = $('cfgGuardar'); btn.loading = true;
    try {
      const { data, error } = await st.sb.rpc('ventas_config_guardar', { p_config: f });
      if (error) throw error;
      st.cfg = data || f;
      // La config del POS se manda sólo si cambió: el RPC rearma «repartos» con usuario/activo/exigeObs y borra el
      // resto (unidades del día, artículo de envío, excluirRecetas, materiaPrimaVentaLocal). Así guardar horarios
      // o KPIs no toca esas reglas.
      const posNuevo = leerPosForm();
      if ((st.me?.admin || st.me?.puede_editar) && posCambio(posNuevo, cfgPosAntes)) {
        const { data: pos, error: e2 } = await st.sb.rpc('ventas_pos_config_guardar', { p_pos: posNuevo });
        if (e2) throw e2;
        st.cfg.pos = pos;
      }
      if (st.me?.admin) {
        const cc = leerCfgConc();
        if (cc.modo === 'semanal' && !cc.dias.length) throw new Error('Elegí al menos un día para el cruce.');
        if (cc.modo === 'horas' && cc.desde > cc.hasta) throw new Error('La franja del cruce está al revés (desde > hasta).');
        const { data: conc, error: e3 } = await st.sb.rpc('conciliacion_config_guardar', { p_conc: cc });
        if (e3) throw e3;
        st.cfg.conciliacion = conc;
      }
      notify('success', 'Configuración guardada', resumenHorario(st.cfg));
      $('vlConfigDialog').hide();
      pintarKpis(); pintarSalud();
    } catch (e) {
      notify('error', 'No se pudo guardar', textoError(e));
    } finally { btn.loading = false; }
  }
  async function cargarEstadoCred() {
    const el = $('cfgCredEstado');
    el.className = 'vl-cred-estado'; el.textContent = 'Revisando…';
    try {
      const res = await window.laJamoneraProxy.getJson('/ventas/credenciales');
      const out = await res.json();
      if (!res.ok || out.ok === false) throw new Error(out.error);
      if (out.configurada) {
        el.className = 'vl-cred-estado is-ok';
        el.innerHTML = `<i class="fa-solid fa-circle-check"></i> Conectado como <b>${esc(out.usuario)}</b> en <b>${esc(out.base)}</b>.`;
        $('cfgBase').value = out.base; $('cfgUsuario').value = out.usuario;
      } else {
        el.className = 'vl-cred-estado is-falta';
        el.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Todavía no hay credenciales cargadas.';
      }
    } catch (e) { el.textContent = textoError(e); }
  }
  // ---------- Ventas del POS → Inventario / Producción ----------
  const posCfg = () => ({ activo: false, desde: '', excluirMateriaPrima: true, iaSoloVencidos: true, avisarSinStock: true, repartos: { activo: true, usuario: 'BRENDA', exigeObs: true }, ...(st.cfg.pos || {}) });
  function leerPosForm() {
    return {
      activo: $('posActivo').checked, desde: String($('posDesde').value || ''),
      excluirMateriaPrima: $('posMateriaPrima').checked, iaSoloVencidos: $('posIaVencidos').checked, avisarSinStock: $('posSinStock').checked,
      repartos: { activo: $('posRepartos').checked, usuario: String($('posUsuario').value ?? '').trim().toUpperCase() || 'BRENDA', exigeObs: $('posExigeObs').checked }
    };
  }
  async function simularPos() {
    const fecha = String($('posSimFecha').value || isoAR());
    const btn = $('posSimular'); btn.loading = true;
    const caja = $('posSimRes'); caja.innerHTML = '<sl-spinner></sl-spinner>';
    try {
      const res = await window.laJamoneraProxy.postJson('/ventas/pos/simular', { desde: fecha, hasta: fecha, detalle: true });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      const grupos = {};
      (out.detalle || []).filter((d) => d.estado !== 'reparto').forEach((d) => {
        const k = `${d.estado}|${d.estado === 'aplicado' ? (d.destino === 'produccion' ? 'Producción' : 'Inventario') : d.motivo}`;
        (grupos[k] = grupos[k] || { estado: d.estado, motivo: k.split('|')[1], n: 0, arts: new Set() }).n += 1;
        grupos[k].arts.add(d.articulo);
      });
      const ETQ = { aplicado: ['Se descuenta', 'ok'], sin_stock: ['Sin stock (se ignora)', 'esp'], excluido: ['No se descuenta', 'neutro'] };
      const repartos = (out.detalle || []).filter((d) => d.estado === 'reparto');
      caja.innerHTML = `
        <div class="vl-pos-sim-cifras">
          <span><b>${fmtNum.format(out.comprobantes)}</b>ventas</span><span class="is-ok"><b>${fmtNum.format(out.aplicados)}</b>renglones se descuentan</span>
          <span class="is-esp"><b>${fmtNum.format(out.sinStock)}</b>sin stock</span><span><b>${fmtNum.format(out.excluidos)}</b>no se descuentan</span><span><b>${fmtNum.format(out.repartos)}</b>repartos</span>
        </div>
        <ul class="vl-pos-sim-lista">${Object.values(grupos).sort((a, b) => b.n - a.n).map((g) => `<li><span class="vl-mp-estado is-${ETQ[g.estado]?.[1] || 'esp'}">${ETQ[g.estado]?.[0] || g.estado}</span>
          <div><b>${esc(capital(g.motivo))} · ${g.n}</b><small>${esc([...g.arts].slice(0, 8).join(', '))}${g.arts.size > 8 ? ` y ${g.arts.size - 8} más` : ''}</small></div></li>`).join('')}
          ${repartos.map((r) => `<li><span class="vl-mp-estado is-ok">Reparto</span><div><b>${esc(r.comp)}</b><small>${esc(r.motivo)}</small></div></li>`).join('')}</ul>
        <p class="vl-ayuda">Simulación del ${esc(fechaCorta(fecha))}: no se tocó el stock. «Sin vínculo» se resuelve en el botón «Productos».</p>`;
    } catch (e) { caja.innerHTML = `<p class="vl-ayuda">${esc(textoError(e))}</p>`; } finally { btn.loading = false; }
  }

  async function cargarEstadoMP() {
    const el = $('cfgMpEstado');
    el.className = 'vl-cred-estado'; el.textContent = 'Revisando…';
    try {
      const res = await window.laJamoneraProxy.getJson('/ventas/mp/credenciales');
      const out = await res.json();
      if (!res.ok || out.ok === false) throw new Error(out.error);
      if (!out.configurada) { el.className = 'vl-cred-estado is-falta'; el.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Mercado Pago no está conectado.'; return; }
      if (out.error) { el.className = 'vl-cred-estado is-falta'; el.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> NinjaPos: ${esc(textoError(new Error(out.error)))}`; return; }
      if (out.vencido) { el.className = 'vl-cred-estado is-falta'; el.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> El token venció: cargá el nuevo que generó el otro sistema.'; return; }
      const vence = out.vence ? new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(out.vence)) : '';
      el.className = 'vl-cred-estado is-ok';
      el.innerHTML = `<i class="fa-solid fa-circle-check"></i> Conectado a la cuenta <b>${esc(out.cuenta?.nickname || out.cuenta?.id || '')}</b>${out.ninjapos ? ' · token vía <b>NinjaPos</b> (se renueva solo)' : vence ? ` · token cargado a mano, vence el <b>${esc(vence)}</b>` : ''}.`;
    } catch (e) { el.textContent = textoError(e); }
  }
  async function guardarNinjaPos() {
    const btn = $('cfgMpNinjaGuardar'); btn.loading = true;
    try {
      const res = await window.laJamoneraProxy.postJson('/ventas/mp/credenciales', { ninjasoft_key: String($('cfgMpNinja').value ?? '').trim() });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      $('cfgMpNinja').value = '';
      notify('success', 'Conectado vía NinjaPos', `Cuenta ${out.cuenta?.nickname || out.cuenta?.id || ''}. Ya podés borrar el archivo del escritorio.`);
      cargarEstadoMP();
    } catch (e) { notify('error', 'No se pudo conectar con NinjaPos', textoError(e)); } finally { btn.loading = false; }
  }
  async function guardarMP() {
    const btn = $('cfgMpGuardar'); btn.loading = true;
    try {
      const res = await window.laJamoneraProxy.postJson('/ventas/mp/credenciales', { access_token: String($('cfgMpToken').value ?? '').trim() });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      $('cfgMpToken').value = '';
      notify('success', 'Mercado Pago conectado', `Cuenta ${out.cuenta?.nickname || out.cuenta?.id || ''}.`);
      cargarEstadoMP();
    } catch (e) { notify('error', 'No se pudo conectar Mercado Pago', textoError(e)); } finally { btn.loading = false; }
  }
  async function guardarCred() {
    const btn = $('cfgCredGuardar'); btn.loading = true;
    try {
      const body = { base: String($('cfgBase').value ?? '').trim(), usuario: String($('cfgUsuario').value ?? '').trim(), password: String($('cfgPassword').value ?? '') };
      const res = await window.laJamoneraProxy.postJson('/ventas/credenciales', body);
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      $('cfgPassword').value = '';
      notify('success', 'Conexión con IM5 lista', `Entró como ${out.usuario} (${Math.round((out.ms || 0) / 100) / 10} s).`);
      cargarEstadoCred();
    } catch (e) {
      notify('error', 'No se pudo conectar con IM5', textoError(e));
    } finally { btn.loading = false; }
  }

  // ---------- Excel ----------
  async function exportarExcel() {
    const btn = $('vlExcel');
    if (btn.loading) return;
    btn.loading = true;
    // ExcelJS se baja recién acá (ya no en cada carga de página).
    await window.ljLib?.('exceljs');
    if (!window.ExcelJS) { btn.loading = false; return notify('error', 'Excel', 'No se pudo cargar la librería de Excel.'); }
    try {
      const filas = [];
      for (let desde = 0; desde < 50000; desde += 1000) {
        const { data, error } = await consultaComprobantes(COLS, false).range(desde, desde + 999);
        if (error) throw error;
        filas.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      const items = [];
      for (const emp of [...new Set(filas.map((f) => f.empresa))]) {
        const ids = filas.filter((f) => f.empresa === emp).map((f) => f.id);
        for (let i = 0; i < ids.length; i += 200) {
          // Paginado: la API devuelve como máximo 1000 filas por consulta. Una tanda de 200 comprobantes con más de
          // 1000 renglones salía recortada sin aviso (y el total del Excel se informaba como completo).
          const tanda = ids.slice(i, i + 200);
          items.push(...await leerTodo(() => st.sb.from('im5_items').select('empresa,comprobante_id,orden,cod_articulo,descripcion,cantidad,unidad,precio_con_iva,importe,iva_por')
            .eq('empresa', emp).in('comprobante_id', tanda).order('comprobante_id').order('orden').order('item_id')));
        }
      }
      const porId = Object.fromEntries(filas.map((f) => [`${f.empresa}:${f.id}`, f]));
      const wb = new window.ExcelJS.Workbook();
      wb.creator = 'La Jamonera';
      const estiloCab = (ws) => {
        const fila = ws.getRow(1);
        fila.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        fila.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF173D73' } };
        fila.alignment = { vertical: 'middle' };
        fila.height = 22;
        ws.views = [{ state: 'frozen', ySplit: 1 }];
        ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columns.length } };
      };
      const ws = wb.addWorksheet('Comprobantes');
      ws.columns = [
        { header: 'Fecha', key: 'fecha', width: 12 }, { header: 'Hora', key: 'hora', width: 8 }, { header: 'Empresa', key: 'empresa', width: 9 },
        { header: 'Tipo', key: 'tipo', width: 6 }, { header: 'Letra', key: 'letra', width: 6 }, { header: 'Pto. venta', key: 'pv', width: 10 },
        { header: 'Número', key: 'numero', width: 11 }, { header: 'Cliente', key: 'cliente', width: 30 }, { header: 'Caja / usuario', key: 'usuario', width: 18 },
        { header: 'Vendedor', key: 'vendedor', width: 18 }, { header: 'Cobro', key: 'cobro', width: 18 }, { header: 'Total', key: 'total', width: 14 },
        { header: 'Neto (− NC)', key: 'neto', width: 14 }, { header: 'Anulada', key: 'anulada', width: 9 }, { header: 'Observaciones', key: 'obs', width: 40 }, { header: 'CAE', key: 'cae', width: 16 }
      ];
      filas.forEach((f) => ws.addRow({
        fecha: new Date(`${f.fecha}T12:00:00Z`), hora: f.fecha_hora ? fmtHora.format(new Date(f.fecha_hora)) : '', empresa: f.empresa, tipo: f.tipo, letra: f.letra,
        pv: f.punto_venta, numero: f.numero, cliente: f.cliente, usuario: f.usuario, vendedor: f.vendedor, cobro: f.condicion_venta, total: Number(f.total),
        neto: f.anulada ? 0 : Number(f.total) * (f.tipo === 'NC' ? -1 : 1), anulada: f.anulada ? 'Sí' : '', obs: f.observaciones, cae: f.cae
      }));
      ws.getColumn('fecha').numFmt = 'dd/mm/yyyy';
      ws.getColumn('total').numFmt = '"$" #,##0.00'; ws.getColumn('neto').numFmt = '"$" #,##0.00';
      estiloCab(ws);
      const wi = wb.addWorksheet('Productos');
      wi.columns = [
        { header: 'Fecha', key: 'fecha', width: 12 }, { header: 'Comprobante', key: 'comp', width: 24 }, { header: 'Código', key: 'cod', width: 12 },
        { header: 'Producto', key: 'desc', width: 36 }, { header: 'Cantidad', key: 'cant', width: 11 }, { header: 'Unidad', key: 'uni', width: 9 },
        { header: 'Precio c/IVA', key: 'precio', width: 14 }, { header: 'Importe', key: 'importe', width: 14 }, { header: 'IVA %', key: 'iva', width: 8 }
      ];
      items.forEach((i) => {
        const c = porId[`${i.empresa}:${i.comprobante_id}`] || {};
        wi.addRow({ fecha: c.fecha ? new Date(`${c.fecha}T12:00:00Z`) : null, comp: c.tipo ? nombreComp(c) : i.comprobante_id, cod: i.cod_articulo, desc: i.descripcion,
          cant: Number(i.cantidad), uni: i.unidad, precio: i.precio_con_iva == null ? null : Number(i.precio_con_iva), importe: Number(i.importe), iva: i.iva_por == null ? null : Number(i.iva_por) });
      });
      wi.getColumn('fecha').numFmt = 'dd/mm/yyyy';
      wi.getColumn('precio').numFmt = '"$" #,##0.00'; wi.getColumn('importe').numFmt = '"$" #,##0.00';
      estiloCab(wi);
      const buf = await wb.xlsx.writeBuffer();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      a.download = `ventas-local_${st.rango.desde}_${st.rango.hasta}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      notify('success', 'Excel listo', `${fmtNum.format(filas.length)} comprobantes y ${fmtNum.format(items.length)} renglones de productos.`);
    } catch (e) {
      notify('error', 'No se pudo armar el Excel', textoError(e));
    } finally { btn.loading = false; }
  }


  // ---------- Conciliación Mercado Pago ↔ IM5 ----------
  // Lee conciliacion_mp (la calcula la función api a diario o con «Actualizar cruce») para el período elegido.
  const EST_CONC = {
    conciliado: ['Conciliado', 'is-ok', 'fa-circle-check', 'Mismo cobro en IM5 y en Mercado Pago, ya liberado.'],
    pendiente_liberacion: ['A liberar', 'is-info', 'fa-hourglass-half', 'Cruza bien, pero Mercado Pago todavía no liberó la plata.'],
    revisar: ['Revisar', 'is-esp', 'fa-eye', 'Cruzó por importe y hora, o el cupón de IM5 está mal cargado y se encontró por un número parecido. Revisalo: si está bien, se puede grabar.'],
    dif_importe: ['Diferencia', 'is-mal', 'fa-scale-unbalanced', 'El importe de IM5 no coincide con el de Mercado Pago.'],
    falta_en_mp: ['No está en MP', 'is-mal', 'fa-circle-question', 'IM5 dice que se cobró con Mercado Pago pero no aparece ese pago.'],
    falta_en_im5: ['Sin venta en IM5', 'is-neu', 'fa-file-circle-plus', 'Pago de Mercado Pago que no tiene una venta en IM5 (otro canal, transferencia, etc.). No es un error: si después aparece la venta, se cruza solo.'],
    devuelto: ['Devuelto en MP', 'is-esp', 'fa-rotate-left', 'Mercado Pago lo devolvió o canceló.'],
    devolucion: ['Devolución', 'is-neu', 'fa-rotate-left', 'Renglón negativo de IM5 (nota de crédito devuelta).'],
    anulado_im5: ['Anulado en IM5', 'is-neu', 'fa-ban', 'El comprobante se anuló en InfoManager: no hay nada que conciliar.']
  };
  const ORDEN_CONC = ['todos', 'antes', 'listos', 'conciliado', 'pendiente_liberacion', 'revisar', 'dif_importe', 'falta_en_mp', 'falta_en_im5', 'devuelto', 'devolucion', 'resueltos', 'grabados'];
  st.conc = { filtro: 'todos', filas: [], sel: new Set(), cargando: false, limite: 100, grab: null, nGrab: 0 };
  const RESOL = {
    aceptado: ['Aceptar la diferencia', 'fa-handshake', 'El importe o el pago no coinciden pero está bien así.'],
    otro_canal: ['Es de otro canal', 'fa-store-slash', 'Pago de MP que no es del local (web, otro punto de venta, transferencia).'],
    fuera_de_im5: ['Se registra fuera de IM5', 'fa-file-circle-xmark', 'Cobro que no va a tener comprobante en InfoManager.'],
    error_cajera: ['Error de la cajera', 'fa-user-pen', 'Medio o cupón mal cargado: se corrige en InfoManager.'],
    ignorado: ['Ignorar', 'fa-eye-slash', 'No hace falta conciliarlo.']
  };
  const DIAS_TXT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const hh = (n) => `${String(n).padStart(2, '0')}:00`;
  function textoFrecuencia(c = {}) {
    if (c.activa === false) return 'Cruce automático apagado';
    const m = c.modo || 'diario';
    if (m === 'horas') return `Automática cada ${c.cadaHoras || 6} h, de ${hh(c.desde ?? 8)} a ${hh(c.hasta ?? 21)}`;
    if (m === 'semanal') return `Automática los ${(c.dias || [1, 2, 3, 4, 5, 6]).map((d) => DIAS_TXT[d]).join(', ')} a las ${hh(c.hora ?? 7)}`;
    if (m === 'cada_dias') return `Automática cada ${c.cadaDias || 1} día${Number(c.cadaDias) === 1 ? '' : 's'} a las ${hh(c.hora ?? 7)}`;
    return `Automática todos los días a las ${hh(c.hora ?? 7)}`;
  }
  const esAdmin = () => Boolean(st.me?.admin);
  // Problema = una venta real de IM5 que no cierra con MP. Un pago de MP sin venta (falta_en_im5) no es error.
  const PROBLEMAS = ['revisar', 'dif_importe', 'falta_en_mp', 'devuelto'];
  const conProblema = (f) => !f.resuelto_at && !f.grabado_im5_at && !f.im5_conciliado && PROBLEMAS.includes(f.estado);
  const liberado = (f) => f.mp_liberacion_at && Date.parse(f.mp_liberacion_at) <= Date.now();
  // «Revisar» con el mismo importe y pago aprobado también se puede grabar: elegirlo es la revisión.
  // Lo resuelto a mano no se graba (se decidió no informarlo a IM5).
  const grabable = (f) => !f.resuelto_at && (f.estado === 'conciliado' || (f.estado === 'revisar' && f.mp_pago_id && f.mp_estado === 'approved' && Math.abs(Number(f.importe) - Number(f.mp_monto)) <= 0.10)) && !f.grabado_im5_at && !f.im5_conciliado && liberado(f) && String(f.clave).startsWith('im5:');
  const fmtDiaHora = (ts) => (ts ? `${fmtDia(ts)} ${fmtHora.format(new Date(ts))}` : '—');
  const fmtDia = (ts) => (ts ? new Intl.DateTimeFormat('es-AR', { timeZone: TZ, day: '2-digit', month: '2-digit' }).format(new Date(ts)) : '—');
  async function leerTodo(armar) {
    const out = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await armar().range(i, i + 999);
      if (error) throw error;
      out.push(...(data || []));
      if (!data || data.length < 1000) return out;
    }
  }
  async function cargarConciliacion() {
    // Antes una carga en curso hacía ignorar la siguiente: al cambiar de período mientras cargaba quedaban los
    // cobros del período anterior. Ahora gana la última y la vieja se descarta al llegar.
    const seq = (st.conc.seq = (st.conc.seq || 0) + 1);
    st.conc.cargando = true;
    const { desde, hasta } = st.rango;
    $('vcBody').innerHTML = '<tr><td colspan="9" class="vl-cargando"><sl-spinner></sl-spinner></td></tr>';
    try {
      // Además del período: lo pendiente de fechas anteriores (no conciliado en IM5, no grabado, no resuelto a mano)
      // sigue visible hasta que se cierre.
      // «Ya en IM5» no depende del período: es el historial completo de lo conciliado en InfoManager.
      st.conc.grab = null;
      const [res, filas, est, antes, nGrab] = await Promise.all([
        st.sb.rpc('conciliacion_mp_resumen', { p_desde: desde, p_hasta: hasta }),
        // Los pagos de MP sin venta en IM5 (falta_en_im5) no se contemplan: la conciliación parte de las ventas.
        leerTodo(() => st.sb.from('conciliacion_mp').select('*').gte('fecha', desde).lte('fecha', hasta).neq('estado', 'falta_en_im5').order('fecha_hora', { ascending: false, nullsFirst: false }).order('clave')),
        st.sb.from('conciliacion_mp_estado').select('*').eq('id', 1).maybeSingle(),
        leerTodo(() => st.sb.from('conciliacion_mp').select('*').lt('fecha', desde).is('grabado_im5_at', null).is('resuelto_at', null)
          .or('im5_conciliado.is.null,im5_conciliado.eq.false').not('estado', 'in', '(devolucion,anulado_im5,falta_en_im5)').order('fecha_hora', { ascending: false, nullsFirst: false }).order('clave')),
        st.sb.from('conciliacion_mp').select('clave', { count: 'exact', head: true }).or('grabado_im5_at.not.is.null,im5_conciliado.eq.true')
      ]);
      if (seq !== st.conc.seq) return;
      st.conc.nGrab = nGrab?.count || 0;
      st.conc.estado = est?.data || {};
      if (res.error) throw res.error;
      st.conc.resumen = res.data || {};
      const deEmpresa = (arr) => (st.empresa ? arr.filter((f) => f.empresa == null || f.empresa === st.empresa) : arr);
      st.conc.antes = deEmpresa(antes).map((f) => ({ ...f, _antes: true }));
      st.conc.filas = [...st.conc.antes, ...deEmpresa(filas)];
      st.conc.sel = new Set([...st.conc.sel].filter((k) => st.conc.filas.some((f) => f.clave === k && grabable(f))));
      pintarConciliacion();
    } catch (e) {
      if (seq !== st.conc.seq) return;
      $('vcBody').innerHTML = `<tr><td colspan="9" class="vl-ayuda">${esc(textoError(e))}</td></tr>`;
    } finally { if (seq === st.conc.seq) st.conc.cargando = false; }
    if (seq === st.conc.seq && st.conc.filtro === 'grabados') cargarGrabados();
  }
  // Todo lo conciliado en IM5 (grabado desde acá o conciliado allá), de cualquier fecha, lo último grabado primero.
  async function cargarGrabados() {
    if (st.conc.grab || st.conc.cargandoGrab) return;
    st.conc.cargandoGrab = true;
    $('vcBody').innerHTML = '<tr><td colspan="9" class="vl-cargando"><sl-spinner></sl-spinner></td></tr>';
    try {
      const filas = await leerTodo(() => st.sb.from('conciliacion_mp').select('*').or('grabado_im5_at.not.is.null,im5_conciliado.eq.true')
        .order('grabado_im5_at', { ascending: false, nullsFirst: false }).order('fecha_hora', { ascending: false, nullsFirst: false }).order('clave'));
      st.conc.grab = st.empresa ? filas.filter((f) => f.empresa == null || f.empresa === st.empresa) : filas;
      st.conc.nGrab = st.conc.grab.length;
    } catch (e) {
      st.conc.grab = [];
      notify('error', 'No se pudo leer lo conciliado en IM5', textoError(e));
    } finally { st.conc.cargandoGrab = false; }
    if (st.conc.filtro === 'grabados') pintarConciliacion();
  }
  // Grupo de una grabación: día + quién (el automático graba de a tandas en la misma corrida).
  const grupoGrab = (f) => (f.grabado_im5_at ? `${fmtDia(f.grabado_im5_at)}|${f.grabado_por || ''}` : 'im5');
  const nombreQuien = (q) => (!q ? '' : q === 'automático' ? 'automático' : String(q).split('@')[0]);
  async function excelGrabados() {
    await window.ljLib?.('exceljs');
    if (!window.ExcelJS) return notify('error', 'Excel', 'No se pudo cargar la librería de Excel.');
    const filas = st.conc.grab || [];
    const wb = new window.ExcelJS.Workbook();
    wb.creator = 'La Jamonera';
    const ws = wb.addWorksheet('Ya en IM5');
    ws.columns = [
      { header: 'Grabado en IM5', key: 'grab', width: 18 }, { header: 'Por', key: 'por', width: 16 }, { header: 'Fecha cobro', key: 'fecha', width: 12 },
      { header: 'Empresa', key: 'emp', width: 9 }, { header: 'Comprobante', key: 'comp', width: 22 }, { header: 'Medio', key: 'medio', width: 18 },
      { header: 'Cupón / id', key: 'cupon', width: 16 }, { header: 'Importe', key: 'imp', width: 14 }, { header: 'Pago MP', key: 'mp', width: 16 },
      { header: 'Neto MP', key: 'neto', width: 14 }, { header: 'Liberado MP', key: 'lib', width: 12 }, { header: 'Resumen IM5', key: 'res', width: 12 }
    ];
    filas.forEach((f) => ws.addRow({
      grab: f.grabado_im5_at ? new Date(f.grabado_im5_at) : null, por: f.grabado_im5_at ? nombreQuien(f.grabado_por) : 'conciliado en IM5',
      fecha: f.fecha ? new Date(`${f.fecha}T12:00:00Z`) : null, emp: f.empresa, comp: f.comprobante, medio: f.medio, cupon: f.cupon,
      imp: f.importe == null ? null : Number(f.importe), mp: f.mp_pago_id, neto: f.mp_neto == null ? null : Number(f.mp_neto),
      lib: f.mp_liberacion_at ? new Date(f.mp_liberacion_at) : null, res: f.grabado_resumen
    }));
    ws.getColumn('grab').numFmt = 'dd/mm/yyyy hh:mm'; ws.getColumn('fecha').numFmt = 'dd/mm/yyyy'; ws.getColumn('lib').numFmt = 'dd/mm/yyyy';
    ws.getColumn('imp').numFmt = '"$" #,##0.00'; ws.getColumn('neto').numFmt = '"$" #,##0.00';
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0057FF' } };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    ws.autoFilter = { from: 'A1', to: 'L1' };
    const buf = await wb.xlsx.writeBuffer();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `conciliado-en-im5_${isoAR()}.xlsx`; // fecha de Argentina (toISOString de noche daba mañana)
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function pintarConciliacion() {
    const { filas } = st.conc;
    let r = st.conc.resumen || {};
    // Mismo diseño que los indicadores de arriba (vl-kpi): ícono de color, valor grande y una barra de proporción.
    // Los pendientes de antes del período suman a A liberar y Diferencias (lo resuelto o cerrado no).
    const ant = st.conc.antes || [];
    const difAntes = ant.filter((f) => ['dif_importe', 'falta_en_mp', 'revisar'].includes(f.estado)).length;
    const libAntes = ant.filter((f) => f.estado === 'pendiente_liberacion').reduce((s2, f) => s2 + Number(f.mp_neto || 0), 0);
    r = { ...r, diferencias: Number(r.diferencias || 0) + difAntes, pendiente_liberar: Number(r.pendiente_liberar || 0) + libAntes };
    const cobrado = Number(r.cobrado_im5) || 0;
    const pctDe = (n, tot) => (tot > 0 ? Math.max(0, Math.min(100, (Number(n) || 0) / tot * 100)) : 0);
    const medidor = (pct, color, txt) => `<div class="vl-kpi-medidor" title="${esc(txt)}"><i style="width:${pct.toFixed(1)}%;background:${color}"></i></div><small class="vl-kpi-mini">${esc(txt)}</small>`;
    const pe = r.por_estado || {};
    const nListos = filas.filter(grabable).length;
    const nProb = filas.filter(conProblema).length;
    const kpi = (ico, tit, val, sub, color, extra = '') => `<article class="vl-kpi" style="--k:${color}">
      <div class="vl-kpi-tit"><span class="vl-kpi-ico"><i class="fa-solid ${ico}"></i></span><span>${esc(tit)}</span></div>
      <div class="vl-kpi-valor">${val}</div><div class="vl-kpi-sub">${sub}</div>${extra ? `<div class="vl-kpi-extra">${extra}</div>` : ''}</article>`;
    const barraEstados = (() => {
      const partes = [['conciliado', '#16a34a'], ['pendiente_liberacion', '#2563eb'], ['revisar', '#d97706'], ['dif_importe', '#dc2626'], ['falta_en_mp', '#b91c1c']].map(([k, color]) => ({ nombre: EST_CONC[k][0], valor: Number(pe[k]) || 0, color })).filter((x) => x.valor);
      return partes.length ? barraParte(partes) : '';
    })();
    $('vcKpis').innerHTML = [
      kpi('fa-cash-register', 'Cobrado en IM5', pesos(r.cobrado_im5), `${fmtNum.format(r.cobros || 0)} cobros`, '#0ea5e9', barraEstados),
      kpi('fa-building-columns', 'Acreditado (MP)', pesos(r.acreditado_mp), 'neto de lo conciliado', '#16a34a', medidor(pctDe(r.acreditado_mp, cobrado), '#16a34a', `${fmtNum.format(Math.round(pctDe(r.acreditado_mp, cobrado)))}% de lo cobrado`)),
      kpi('fa-percent', 'Comisiones', pesos(r.comisiones), 'cargos de Mercado Pago', '#9333ea', medidor(pctDe(r.comisiones, cobrado) * 10, '#9333ea', `${fmtNum.format(Math.round(pctDe(r.comisiones, cobrado) * 10) / 10)}% de lo cobrado`)),
      kpi('fa-hourglass-half', 'A liberar', pesos(r.pendiente_liberar), 'todavía no disponible', '#2563eb', medidor(pctDe(r.pendiente_liberar, cobrado), '#2563eb', `${fmtNum.format(Math.round(pctDe(r.pendiente_liberar, cobrado)))}% de lo cobrado`)),
      // Mismo criterio que el chip «Con problema» (período + días anteriores, sin lo resuelto ni lo ya en IM5).
      kpi('fa-triangle-exclamation', 'Con problema', fmtNum.format(nProb), r.resueltos ? `${fmtNum.format(r.resueltos)} resueltos a mano` : 'para revisar o resolver', nProb ? '#dc2626' : '#16a34a',
        medidor(pctDe(nProb, filas.length), nProb ? '#dc2626' : '#16a34a', `${fmtNum.format(Math.round(pctDe(nProb, filas.length) * 10) / 10)}% de lo que se ve`)),
      kpi('fa-file-signature', 'Por grabar en IM5', fmtNum.format(nListos), `${fmtNum.format(st.conc.nGrab)} ya en IM5 en total`, '#0057ff', medidor(pctDe(st.conc.nGrab, st.conc.nGrab + nListos), '#0057ff', `${fmtNum.format(Math.round(pctDe(st.conc.nGrab, st.conc.nGrab + nListos)))}% ya grabado`))
    ].join('');
    const e = st.conc.estado || {};
    const c = st.cfg?.conciliacion || {};
    $('vcCron').innerHTML = `<span class="vc-cron-chip ${c.activa === false ? 'is-off' : ''}"><i class="fa-solid ${c.activa === false ? 'fa-pause' : 'fa-clock-rotate-left'}"></i>${esc(textoFrecuencia(c))}</span>`
      + `<span>Último cruce: <b>${r.actualizado ? esc(fmtDiaHora(r.actualizado)) : '—'}</b>${e.ultima_at && e.ultima_ok === false ? ` <span class="vc-cron-mal" title="${esc(e.ultimo_error || '')}"><i class="fa-solid fa-triangle-exclamation"></i> falló el último automático</span>` : ''}</span>`
      + (c.activa === false ? '' : `<span>Próximo: <b>${e.proxima_at ? esc(fmtDiaHora(e.proxima_at)) : '—'}</b></span>`)
      + (c.activa !== false && c.grabarAuto ? `<span class="vc-cron-chip"><i class="fa-solid fa-robot"></i>Graba solo en IM5${e.ultimo_resultado?.grabado?.grabadas ? ` · último: ${fmtNum.format(e.ultimo_resultado.grabado.grabadas)}` : ''}</span>` : '');
    const cuenta = { antes: (st.conc.antes || []).length, todos: filas.length, listos: filas.filter(grabable).length, grabados: st.conc.nGrab, resueltos: filas.filter((f) => f.resuelto_at).length };
    filas.forEach((f) => { if (!f.resuelto_at) cuenta[f.estado] = (cuenta[f.estado] || 0) + 1; });
    const nombreFiltro = { antes: ['Pendientes de antes', 'fa-clock-rotate-left'], todos: ['Todos', 'fa-layer-group'], listos: ['Listos para grabar', 'fa-file-signature'], grabados: ['Ya en IM5', 'fa-check-double'], resueltos: ['Resueltos a mano', 'fa-screwdriver-wrench'] };
    cuenta.problemas = filas.filter(conProblema).length;
    // Dos grupos que bajan de renglón (sin scroll lateral): qué ver y por estado del cruce.
    const nombres = { todos: ['Todos', 'fa-layer-group'], problemas: ['Con problema', 'fa-triangle-exclamation'], listos: ['Por grabar en IM5', 'fa-file-signature'],
      antes: ['Días anteriores', 'fa-clock-rotate-left'], grabados: ['Ya en IM5', 'fa-check-double'], resueltos: ['Resueltos a mano', 'fa-screwdriver-wrench'] };
    const chip = (k) => {
      const [txt, ico] = nombres[k] || [EST_CONC[k][0], EST_CONC[k][2]];
      return `<sl-button variant="default" size="small" class="analisis-type-chip ${st.conc.filtro === k ? 'active' : ''} ${k === 'problemas' && cuenta.problemas ? 'vc-chip-mal' : ''}" data-vc-filtro="${k}"><i slot="prefix" class="fa-solid ${ico}"></i>${txt}<span slot="suffix" class="analisis-chip-count">${fmtNum.format(cuenta[k] || 0)}</span></sl-button>`;
    };
    const ver = ['todos', 'problemas', 'listos', 'antes', 'grabados', 'resueltos'].filter((k) => k === 'todos' || cuenta[k]);
    const estados = ['conciliado', 'pendiente_liberacion', 'revisar', 'dif_importe', 'falta_en_mp', 'devuelto', 'devolucion', 'anulado_im5'].filter((k) => cuenta[k]);
    $('vcFiltros').innerHTML = `<div class="vc-grupo"><span class="vc-grupo-lbl">Ver</span>${ver.map(chip).join('')}</div>`
      + (estados.length ? `<div class="vc-grupo"><span class="vc-grupo-lbl">Estado</span>${estados.map(chip).join('')}</div>` : '')
      + `<sl-switch size="small" class="vc-ocultar" id="vcOcultarConc" ${st.conc.ocultarConc ? 'checked' : ''}>Ocultar conciliados</sl-switch>`;
    const f0 = st.conc.filtro;
    const verGrab = f0 === 'grabados';
    if (verGrab && !st.conc.grab) { cargarGrabados(); return; }
    const ocultarConc = Boolean(st.conc.ocultarConc) && !verGrab;
    const lista = verGrab ? st.conc.grab : filas.filter((f) => !(ocultarConc && (f.estado === 'conciliado' || f.grabado_im5_at || f.im5_conciliado)) && (f0 === 'todos' || f0 === 'antes' ? (f0 === 'todos' || f._antes) : f0 === 'problemas' ? conProblema(f) : f0 === 'listos' ? grabable(f) : f0 === 'grabados' ? (f.grabado_im5_at || f.im5_conciliado) : f0 === 'resueltos' ? Boolean(f.resuelto_at) : f.estado === f0 && !f.resuelto_at));
    const admin = esAdmin();
    const nAntes = verGrab ? 0 : lista.filter((f) => f._antes).length;
    let sepPeriodo = false;
    // Vista «Ya en IM5»: encabezado con el total y un separador por grabación (día + quién) con su cantidad e importe.
    const grupos = new Map();
    if (verGrab) lista.forEach((f) => { const g = grupos.get(grupoGrab(f)) || { n: 0, imp: 0 }; g.n += 1; g.imp += Number(f.importe || 0); grupos.set(grupoGrab(f), g); });
    const cabGrab = verGrab ? `<tr class="vc-sep vc-grab-cab"><td colspan="9"><div class="vc-grab-fila"><div><i class="fa-solid fa-check-double"></i> Conciliado en InfoManager <b>${fmtNum.format(lista.length)}</b><span>${pesos2(lista.reduce((s2, f) => s2 + Number(f.importe || 0), 0))} · de todas las fechas (no depende del período elegido) · lo último grabado arriba.</span></div>${lista.length ? '<span class="vc-grab-acc"><sl-button size="small" variant="default" id="vcGrabVerificar"><i slot="prefix" class="fa-solid fa-shield-halved"></i>Verificar en IM5</sl-button><sl-button size="small" variant="default" id="vcGrabExcel"><i slot="prefix" class="fa-solid fa-file-excel"></i>Descargar Excel</sl-button></span>' : ''}</div></td></tr>` : '';
    $('vcBody').innerHTML = lista.length ? cabGrab + lista.slice(0, st.conc.limite).map((f, idx) => {
      const gAct = verGrab ? grupoGrab(f) : null;
      const sep = verGrab ? (idx === 0 || gAct !== grupoGrab(lista[idx - 1]) ? `<tr class="vc-sep is-periodo"><td colspan="9"><i class="fa-solid fa-file-signature"></i> ${f.grabado_im5_at ? `Grabado el ${esc(fmtDia(f.grabado_im5_at))}${f.grabado_por ? ` · ${esc(nombreQuien(f.grabado_por))}` : ''}` : 'Conciliado directo en IM5'} <b>${fmtNum.format(grupos.get(gAct).n)}</b><span>${pesos2(grupos.get(gAct).imp)}</span></td></tr>` : '')
        : idx === 0 && f._antes
        ? `<tr class="vc-sep"><td colspan="9"><i class="fa-solid fa-clock-rotate-left"></i> De días anteriores <b>${fmtNum.format(nAntes)}</b><span>${fmtNum.format(lista.filter((x) => x._antes && conProblema(x)).length)} con problema · ${fmtNum.format(lista.filter((x) => x._antes && grabable(x)).length)} por grabar en IM5 · siguen acá hasta que se concilien en IM5 o los resuelvas.</span></td></tr>`
        : (!f._antes && !sepPeriodo && nAntes && (sepPeriodo = true)) ? '<tr class="vc-sep is-periodo"><td colspan="9"><i class="fa-solid fa-calendar-day"></i> Del período elegido</td></tr>' : '';
      const [txt, clase, ico, ayuda] = EST_CONC[f.estado] || [f.estado, '', 'fa-circle', ''];
      const g = grabable(f);
      const enIm5 = f.grabado_im5_at || f.im5_conciliado;
      const mp = f.mp_pago_id ? `<b>#${esc(f.mp_pago_id)}</b><span class="vl-dim">${esc(f.mp_origen === 'PSP_TRANSFER' ? 'Transferencia' : f.mp_origen || f.mp_estado || '')}${f.motivo_match ? ` · cruzó por ${esc({ id_externo: 'id del Point', cupon: 'n° de operación', importe_hora: 'importe y hora', cupon_mal: 'número mal tipeado por la cajera · mismo importe' }[f.motivo_match] || f.motivo_match)}` : ''}</span>` : '<span class="vl-dim">—</span>';
      return `${sep}<tr class="${g ? 'is-grabable' : ''} ${f._antes ? 'is-antes' : ''}">
        <td class="vc-col-sel">${g && admin ? `<sl-checkbox size="small" data-vc-sel="${esc(f.clave)}" ${st.conc.sel.has(f.clave) ? 'checked' : ''} aria-label="Elegir"></sl-checkbox>` : enIm5 ? '<i class="fa-solid fa-check-double vc-ok" title="Ya conciliado en IM5"></i>' : ''}</td>
        <td class="vl-fecha"><b>${esc(fmtDiaHora(f.fecha_hora))}</b>${f._antes ? `<span class="vc-antes-tag">${esc(String(f.fecha).slice(8, 10))}/${esc(String(f.fecha).slice(5, 7))}/${esc(String(f.fecha).slice(2, 4))} · ${f.estado === 'conciliado' ? 'falta grabar en IM5' : 'pendiente'}</span>` : ''}${f.empresa ? `<span class="vl-dim">Emp. ${f.empresa}</span>` : ''}</td>
        <td>${f.comprobante ? `<b>${esc(f.comprobante)}</b><span class="vl-dim">${esc(f.medio || '')}${f.cupon ? ` · ${/point/i.test(f.medio || '') ? 'id' : 'cupón'} ${esc(f.cupon)}` : ''}</span>` : '<span class="vl-dim">Sin cobro en IM5</span>'}</td>
        <td class="vl-num">${f.importe != null ? `<b>${pesos2(f.importe)}</b>` : '—'}</td>
        <td class="vc-mp">${mp}</td>
        <td class="vl-num">${f.mp_monto != null ? `<b>${pesos2(f.mp_monto)}</b><span class="vl-dim">neto ${pesos2(f.mp_neto)}</span>` : '—'}</td>
        <td class="vl-ocultar-movil">${f.mp_liberacion_at ? `${esc(fmtDia(f.mp_liberacion_at))}${liberado(f) ? '' : ' <span class="vl-dim">(pendiente)</span>'}` : '—'}</td>
        <td>${f.resuelto_at ? `<span class="vc-estado is-res" title="${esc(f.resolucion_nota || '')}"><i class="fa-solid ${RESOL[f.resolucion]?.[1] || 'fa-check'}"></i>${esc(RESOL[f.resolucion]?.[0] || 'Resuelto')}</span><span class="vl-dim">era: ${esc(txt)}${f.resuelto_por ? ` · ${esc(String(f.resuelto_por).split('@')[0])}` : ''}</span>` : `<span class="vc-estado ${clase}" title="${esc(ayuda)}"><i class="fa-solid ${ico}"></i>${esc(txt)}</span>`}${f.estado === 'dif_importe' && !f.resuelto_at ? `<span class="vl-dim">dif. ${pesos2(f.diferencia)}</span>` : ''}${!f.resuelto_at && f.cupon && f.mp_pago_id && ['cupon_mal', 'importe_hora'].includes(f.motivo_match) ? htmlDifCupon(f.cupon, f.mp_pago_id) : ''}${f.motivo_match === 'manual' ? '<span class="vl-dim">vinculado a mano</span>' : ''}${enIm5 ? `<span class="vl-dim">${f.grabado_im5_at ? `Grabado en IM5 ${esc(fmtDiaHora(f.grabado_im5_at))}${f.grabado_resumen ? ` · resumen ${esc(String(f.grabado_resumen))}` : ''}` : 'Conciliado en IM5'}</span>` : ''}</td>
        <td class="vc-col-acc">${admin && (f.resuelto_at || f.motivo_match === 'manual' || ['revisar', 'dif_importe', 'falta_en_mp', 'falta_en_im5', 'devuelto'].includes(f.estado)) && !enIm5 ? `<sl-button size="small" variant="${f.resuelto_at ? 'text' : 'default'}" data-vc-resolver="${esc(f.clave)}">${f.resuelto_at || f.motivo_match === 'manual' ? 'Ver' : 'Resolver'}</sl-button>` : enIm5 && String(f.clave).startsWith('im5:') ? `<sl-button size="small" variant="default" data-vc-detalle="${esc(f.clave)}"><i slot="prefix" class="fa-solid fa-magnifying-glass"></i>Detalle</sl-button>` : ''}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="9" class="vl-ayuda vc-vacio">${filas.length ? 'No hay cobros en este grupo.' : 'Todavía no hay cruce para este período: tocá «Actualizar cruce».'}</td></tr>`;
    $('vcPie').innerHTML = lista.length > st.conc.limite ? `Se muestran ${fmtNum.format(st.conc.limite)} de ${fmtNum.format(lista.length)}. <sl-button size="small" variant="default" id="vcMas">Mostrar 100 más</sl-button>` : '';
    const listos = filas.filter(grabable);
    $('vcSelTodos').checked = Boolean(listos.length) && listos.every((f) => st.conc.sel.has(f.clave));
    $('vcSelTodos').disabled = !admin || !listos.length;
    $('vcGrabar').disabled = !st.conc.sel.size;
    $('vcSelN').textContent = st.conc.sel.size ? ` (${fmtNum.format(st.conc.sel.size)})` : '';
    $('vcTabCuenta').textContent = r.diferencias ? fmtNum.format(r.diferencias) : '';
  }
  async function actualizarCruce() {
    const { desde, hasta } = st.rango;
    if (diasEntre(desde, hasta) > 62) return notify('warning', 'Período muy largo', 'El cruce se actualiza de a 2 meses como mucho. Elegí un período más corto.');
    const btn = $('vcActualizar'); btn.loading = true;
    try {
      const res = await window.laJamoneraProxy.postJson('/conciliacion/cruzar', { desde, hasta });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      notify('success', 'Cruce actualizado', `${fmtNum.format(out.filas || 0)} cobros revisados${out.im5?.error ? ' (no se pudo leer lo conciliado en IM5)' : ''}.`);
      await cargarConciliacion();
    } catch (e) { notify('error', 'No se pudo cruzar', textoError(e)); } finally { btn.loading = false; }
  }
  async function previaGrabar() {
    const claves = [...st.conc.sel];
    if (!claves.length) return;
    const btn = $('vcGrabar'); btn.loading = true;
    try {
      const res = await window.laJamoneraProxy.postJson('/conciliacion/grabar', { claves, confirmar: false });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      st.conc.previa = out;
      $('vcPrevia').innerHTML = `
        <p class="vl-ayuda">Se marcan como <b>conciliados</b> en IM5 (Conciliación de Tarjetas), con la fecha de acreditación real de Mercado Pago y el resumen = día de liberación. Es contabilidad: revisá antes de confirmar.</p>
        <div class="vc-previa-tot"><div><span>Cupones</span><b>${fmtNum.format(out.cantidad)}</b></div><div><span>Total cobrado</span><b>${pesos2(out.total)}</b></div><div><span>Neto acreditado</span><b>${pesos2(out.neto)}</b></div></div>
        ${out.cantidad ? `<ul class="vc-previa-lista">${out.tarjetas.map((t) => `<li><b>${esc(t.comprobante || '')}</b><span>MP #${esc(t.mp_pago_id || '')} · acreditado ${esc(fechaCorta(t.fec_acreditacion))}</span><b>${pesos2(t.importe)}</b></li>`).join('')}</ul>` : ''}
        ${out.descartadas?.length ? `<p class="vl-apl is-esp"><i class="fa-solid fa-circle-exclamation"></i>${fmtNum.format(out.descartadas.length)} no se graban: ${esc([...new Set(out.descartadas.map((d) => d.motivo))].join(', '))}.</p>` : ''}
        ${out.primeraVez ? '<p class="vl-apl is-esp"><i class="fa-solid fa-flask"></i><span>Primera vez: se graba <b>uno solo</b> (el primero de la lista) para revisarlo en la pantalla de IM5 (Contabilidad → Conciliación de Tarjetas). Si está bien, después se graba el resto.</span></p>' : ''}`;
      $('vcConfirmo').checked = false;
      $('vcConfirmar').disabled = true;
      $('vcConfirmar').hidden = !out.cantidad;
      $('vcConfirmo').hidden = !out.cantidad;
      $('vcDialog').show();
    } catch (e) { notify('error', 'No se pudo armar la vista previa', textoError(e)); } finally { btn.loading = false; }
  }
  async function confirmarGrabar() {
    // Se graba exactamente lo que mostró la vista previa.
    const claves = (st.conc.previa?.tarjetas || []).map((t) => t.clave).filter(Boolean);
    if (!claves.length) return;
    const btn = $('vcConfirmar');
    // Un segundo clic mientras IM5 responde mandaba otra vez la misma grabación.
    if (btn.loading) return;
    btn.loading = true;
    try {
      const res = await window.laJamoneraProxy.postJson('/conciliacion/grabar', { claves, confirmar: true });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      $('vcDialog').hide();
      if (out.errores?.length) notify('warning', `Grabados ${out.grabadas} de ${out.cantidad}`, `IM5 respondió: ${out.errores[0]}`);
      else {
        const v = Array.isArray(out.verificados) ? out.verificados : [];
        const okv = v.filter((x) => x.conciliado === 'S').length;
        notify(okv === out.grabadas ? 'success' : 'warning', 'Grabado en InfoManager', `${fmtNum.format(out.grabadas)} cupón${out.grabadas === 1 ? '' : 'es'} grabado${out.grabadas === 1 ? '' : 's'}. Verificado en IM5: ${fmtNum.format(okv)} de ${fmtNum.format(out.grabadas)} con conciliado = S.`);
      }
      st.conc.sel.clear();
      await cargarConciliacion();
    } catch (e) { notify('error', 'No se pudo grabar en IM5', textoError(e)); } finally { btn.loading = false; }
  }
  // Detalle de un cobro ya conciliado: lo de IM5, lo de Mercado Pago, lo que se grabó y lo que IM5 tiene ahora
  // (se relee en el momento y se compara: conciliado = S, resumen y fecha de acreditación).
  const kv = (filas) => `<dl class="vc-kv">${filas.filter(([, v]) => v !== '' && v != null).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const fechaCortaIso = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
  async function abrirDetalleIm5(clave) {
    const f = (st.conc.grab || []).find((x) => x.clave === clave) || st.conc.filas.find((x) => x.clave === clave);
    if (!f) return;
    const origen = f.mp_origen === 'PSP_TRANSFER' ? 'Transferencia' : f.mp_origen || '';
    const cruzo = { id_externo: 'id del Point', cupon: 'n° de operación', manual: 'vínculo a mano', importe_hora: 'importe y hora', cupon_mal: 'número parecido' }[f.motivo_match] || f.motivo_match || '';
    $('vcDetTitulo').textContent = f.comprobante || 'Detalle en InfoManager';
    $('vcDetCuerpo').innerHTML = `
      <div class="vc-res-lados">
        <div><span>InfoManager</span><b>${esc(f.comprobante || '')}</b><small>${esc(f.medio || '')}${f.cupon ? ` · ${esc(f.cupon)}` : ''}</small><b class="vc-res-imp">${pesos2(f.importe)}</b></div>
        <i class="fa-solid fa-arrows-left-right"></i>
        <div><span>Mercado Pago</span>${f.mp_pago_id ? `<b>#${esc(f.mp_pago_id)}</b><small>${esc(fmtDiaHora(f.mp_aprobado_at))}${origen ? ` · ${esc(origen)}` : ''}</small><b class="vc-res-imp">${pesos2(f.mp_monto)}</b>` : '<small>—</small>'}</div>
      </div>
      <p class="vl-detalle-tit"><i class="fa-solid fa-receipt"></i> Venta en InfoManager</p>
      ${kv([['Comprobante', esc(f.comprobante || '')], ['Recibo', esc(f.recibo || '')], ['Fecha y hora', esc(fmtDiaHora(f.fecha_hora))], ['Empresa', f.empresa ? esc(String(f.empresa)) : ''], ['Medio', esc(f.medio || '')], ['Cupón / id', esc(f.cupon || '')], ['Importe', pesos2(f.importe)]])}
      <p class="vl-detalle-tit vl-detalle-tit-2"><i class="fa-solid fa-building-columns"></i> Pago en Mercado Pago</p>
      ${kv([['N° de operación', f.mp_pago_id ? `#${esc(f.mp_pago_id)}` : ''], ['Origen', esc(origen)], ['Aprobado', esc(fmtDiaHora(f.mp_aprobado_at))], ['Bruto', pesos2(f.mp_monto)], ['Comisión', f.mp_comision != null ? pesos2(f.mp_comision) : ''], ['Neto', pesos2(f.mp_neto)], ['Liberado', esc(fmtDia(f.mp_liberacion_at))], ['Cruzó por', esc(cruzo)]])}
      <p class="vl-detalle-tit vl-detalle-tit-2"><i class="fa-solid fa-file-signature"></i> Lo que se grabó</p>
      ${kv([['Grabado el', esc(fmtDiaHora(f.grabado_im5_at))], ['Por', esc(nombreQuien(f.grabado_por))], ['Resumen', esc(f.grabado_resumen ? String(f.grabado_resumen) : '')], ['Fecha de acreditación', esc(fmtDia(f.mp_liberacion_at))]])}
      <p class="vl-detalle-tit vl-detalle-tit-2"><i class="fa-solid fa-shield-halved"></i> Cómo está ahora en InfoManager</p>
      <div id="vcDetIm5"><p class="vl-ayuda"><sl-spinner></sl-spinner> Leyendo InfoManager…</p></div>
      <div class="vl-dialog-pie"><span class="vl-flex"></span><sl-button variant="default" id="vcDetCerrar">Cerrar</sl-button></div>`;
    $('vcDetDialog').show();
    try {
      const res = await window.laJamoneraProxy.postJson('/conciliacion/verificar', { claves: [clave] });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      const d = (out.detalle || [])[0];
      const t = d?.im5;
      if (!t) { $('vcDetIm5').innerHTML = '<div class="vl-apl is-esp"><i class="fa-solid fa-triangle-exclamation"></i><span>El cupón no aparece en Conciliación de Tarjetas de IM5.</span></div>'; return; }
      const chk = (ok, txt) => `<span class="vc-chk ${ok === false ? 'is-mal' : ok ? 'is-ok' : ''}"><i class="fa-solid ${ok === false ? 'fa-xmark' : ok ? 'fa-check' : 'fa-minus'}"></i>${esc(txt)}</span>`;
      $('vcDetIm5').innerHTML = `<div class="vc-chks">${chk(d.checks.conciliado, t.conciliado === 'S' ? 'Conciliado (S)' : `Conciliado: ${t.conciliado || 'N'}`)}${chk(d.checks.resumen, `Resumen ${t.resumen ?? '—'}`)}${chk(d.checks.acreditacion, `Acreditado ${fechaCortaIso(t.fec_acreditacion_real || t.fecha_acreditacion)}`)}</div>
        ${kv([['Recibo en IM5', esc(`${t.tipo_comprobante || ''} ${t.numero || ''}`.trim())], ['Fecha', esc(fechaCortaIso(t.fecha))], ['Cliente', esc(t.cliente || '')], ['Tarjeta', esc(t.tarjeta || '')], ['Plan', esc(t.plan || '')], ['Cupón', esc(t.cupon || '')], ['Importe', t.importe != null ? pesos2(Number(t.importe)) : ''], ['Importe acreditado', t.importe_acreditacion != null ? pesos2(Number(t.importe_acreditacion)) : ''], ['Fecha de acreditación', esc(fechaCortaIso(t.fec_acreditacion_real || t.fecha_acreditacion))], ['Resumen', esc(t.resumen != null ? String(t.resumen) : '')], ['Lote / liquidación', esc(`${t.lote ?? 0} / ${t.liquidacion ?? 0}`)], ['Conciliado el', esc(fechaCortaIso(t.fec_conciliacion))]])}
        ${d.motivos?.length ? `<div class="vl-apl is-esp"><i class="fa-solid fa-triangle-exclamation"></i><span>${esc(d.motivos.join(' · '))}</span></div>` : '<div class="vl-mp-aviso"><i class="fa-solid fa-circle-check"></i><span>InfoManager tiene este cupón conciliado tal cual se grabó.</span></div>'}`;
    } catch (e) { $('vcDetIm5').innerHTML = `<p class="vl-ayuda">${esc(textoError(e))}</p>`; }
  }
  // Relee IM5 y compara todo lo grabado.
  async function verificarGrabados(btn) {
    if (btn) btn.loading = true;
    try {
      const res = await window.laJamoneraProxy.postJson('/conciliacion/verificar', {});
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      if (!out.problemas?.length) notify('success', 'Todo bien en InfoManager', `${fmtNum.format(out.bien)} de ${fmtNum.format(out.total)} cupones conciliados en IM5 con el resumen y la fecha de acreditación correctos.`);
      else {
        notify('warning', `${fmtNum.format(out.problemas.length)} cupones con diferencias en IM5`, out.problemas.slice(0, 5).map((p) => `${p.comprobante}: ${p.motivos.join(', ')}`).join(' · '));
      }
    } catch (e) { notify('error', 'No se pudo verificar en IM5', textoError(e)); } finally { if (btn) btn.loading = false; }
  }
  // Resolver una diferencia: vincular con el pago/cobro correcto, aceptar, marcar el motivo o deshacer.
  async function abrirResolver(clave) {
    const f = st.conc.filas.find((x) => x.clave === clave); if (!f) return;
    st.conc.res = { f, motivo: f.resolucion || '' };
    const [txt, clase, ico, ayuda] = EST_CONC[f.estado] || [f.estado, '', 'fa-circle', ''];
    const im5 = clave.startsWith('im5:');
    $('vcResCuerpo').innerHTML = `
      <div class="vc-res-lados">
        <div><span>InfoManager</span>${f.comprobante ? `<b>${esc(f.comprobante)}</b><small>${esc(f.medio || '')}${f.cupon ? ` · ${esc(f.cupon)}` : ''}</small><b class="vc-res-imp">${pesos2(f.importe)}</b>` : '<small>Sin cobro en IM5</small>'}</div>
        <i class="fa-solid fa-arrows-left-right"></i>
        <div><span>Mercado Pago</span>${f.mp_pago_id ? `<b>#${esc(f.mp_pago_id)}</b><small>${esc(fmtDiaHora(f.mp_aprobado_at))} · ${esc(f.mp_estado || '')}</small><b class="vc-res-imp">${pesos2(f.mp_monto)}</b>` : '<small>Sin pago en MP</small>'}</div>
      </div>
      <p class="vc-res-estado"><span class="vc-estado ${clase}"><i class="fa-solid ${ico}"></i>${esc(txt)}</span> ${esc(ayuda)}</p>${f.cupon && f.mp_pago_id ? htmlDifCupon(f.cupon, f.mp_pago_id) : ''}
      ${f.resuelto_at || f.motivo_match === 'manual' ? `<div class="vl-mp-aviso"><i class="fa-solid fa-circle-check"></i><span>${f.resuelto_at ? `Resuelto: <b>${esc(RESOL[f.resolucion]?.[0] || f.resolucion)}</b> por ${esc(f.resuelto_por || '—')} el ${esc(fmtDiaHora(f.resuelto_at))}${f.resolucion_nota ? ` · «${esc(f.resolucion_nota)}»` : ''}` : 'Vinculado a mano.'} <sl-button size="small" variant="default" id="vcResDeshacer"><i slot="prefix" class="fa-solid fa-rotate-left"></i>Deshacer</sl-button></span></div>` : ''}
      <p class="vl-detalle-tit"><i class="fa-solid fa-link"></i> ${im5 ? 'Vincular con el pago correcto de Mercado Pago' : 'Vincular con un cobro de InfoManager'}</p>
      <ul class="vc-cands" id="vcCands"><li class="vl-ayuda"><sl-spinner></sl-spinner> Buscando parecidos…</li></ul>
      ${im5 ? '<div class="vc-res-manual"><sl-input id="vcResMpId" size="small" placeholder="O pegá el n° de operación de MP" inputmode="numeric"></sl-input><sl-button size="small" variant="default" id="vcResVincular">Vincular</sl-button></div>' : ''}
      <p class="vl-detalle-tit vl-detalle-tit-2"><i class="fa-solid fa-flag"></i> O marcarlo como resuelto</p>
      <div class="vc-motivos">${Object.entries(RESOL).map(([k, [t, i, d]]) => `<button type="button" class="vc-motivo ${st.conc.res.motivo === k ? 'is-sel' : ''}" data-motivo="${k}"><i class="fa-solid ${i}"></i><b>${esc(t)}</b><small>${esc(d)}</small></button>`).join('')}</div>
      <sl-textarea id="vcResNota" rows="2" resize="auto" placeholder="Nota (opcional): por qué, qué se corrigió…" value="${esc(f.resolucion_nota || '')}"></sl-textarea>
      <div class="vl-dialog-pie"><span class="vl-flex"></span><sl-button variant="default" id="vcResCerrar">Cerrar</sl-button><sl-button variant="primary" id="vcResGuardar" ${st.conc.res.motivo ? '' : 'disabled'}><i slot="prefix" class="fa-solid fa-check"></i>Marcar resuelto</sl-button></div>`;
    $('vcResDialog').show();
    try {
      const res = await window.laJamoneraProxy.postJson('/conciliacion/candidatos', { clave });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      const cs = out.candidatos || [];
      $('vcCands').innerHTML = cs.length ? cs.map((c) => `<li class="${c.usado ? 'is-usado' : ''}">
        <div><b>${c.tipo === 'mp' ? `#${esc(c.id)}` : esc(c.comprobante)}</b><small>${esc(fmtDiaHora(c.fecha_hora))}${c.tipo === 'mp' ? ` · ${esc(c.origen || '')}` : ` · ${esc(c.medio || '')}${c.cupon ? ` · ${esc(c.cupon)}` : ''}`} · ${c.minutos < 120 ? `${c.minutos} min` : `${Math.round(c.minutos / 60)} h`} de diferencia${c.parecido <= 3 ? ` · número ${c.parecido ? 'parecido' : 'igual'}` : ''}${c.usado ? ' · ya está cruzado con otro cobro' : ''}</small></div>
        <b class="${Math.abs(c.dif) > 0.01 ? 'vc-dif' : 'vc-igual'}">${pesos2(c.monto)}${Math.abs(c.dif) > 0.01 ? `<small>dif. ${pesos2(c.dif)}</small>` : '<small>mismo importe</small>'}</b>
        <sl-button size="small" variant="${Math.abs(c.dif) <= 0.01 && !c.usado ? 'primary' : 'default'}" data-vc-vincular="${esc(c.id)}">Vincular</sl-button></li>`).join('') : '<li class="vl-ayuda">No hay pagos parecidos (± 2 días, importe o número cercano).</li>';
    } catch (e) { $('vcCands').innerHTML = `<li class="vl-ayuda">${esc(textoError(e))}</li>`; }
  }
  async function accionResolver(accion, extra = {}) {
    const r = st.conc.res; if (!r) return;
    try {
      const res = await window.laJamoneraProxy.postJson('/conciliacion/resolver', { clave: r.f.clave, accion, nota: String($('vcResNota')?.value ?? ''), ...extra });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      $('vcResDialog').hide();
      notify('success', accion === 'vincular' ? 'Vinculado' : accion === 'deshacer' ? 'Se deshizo' : 'Marcado como resuelto', accion === 'vincular' && out.fila ? `Quedó ${EST_CONC[out.fila.estado]?.[0] || out.fila.estado}.` : '');
      await cargarConciliacion();
    } catch (e) { notify('error', 'No se pudo resolver', textoError(e)); }
  }

  // ---- Configuración de la conciliación ----
  function pintarCfgConc(c = {}) {
    const horas = (id) => { const s = $(id); if (!s.children.length) s.innerHTML = Array.from({ length: 24 }, (_, i) => `<sl-option value="${i}">${hh(i)}</sl-option>`).join(''); };
    ['cfgConcHora', 'cfgConcDesde', 'cfgConcHasta'].forEach(horas);
    $('cfgConcActiva').checked = c.activa !== false;
    $('cfgConcGrabarAuto').checked = c.grabarAuto === true;
    $('cfgConcModo').value = c.modo || 'diario';
    $('cfgConcHora').value = String(c.hora ?? 7);
    $('cfgConcCadaDias').value = String(c.cadaDias || 1);
    $('cfgConcCadaHoras').value = String(c.cadaHoras || 6);
    $('cfgConcDesde').value = String(c.desde ?? 8);
    $('cfgConcHasta').value = String(c.hasta ?? 21);
    $('cfgConcDiasAtras').value = String(c.diasAtras || 35);
    document.querySelectorAll('#cfgConcDias button').forEach((b) => b.setAttribute('aria-pressed', String((c.dias || [1, 2, 3, 4, 5, 6]).map(Number).includes(Number(b.dataset.cdia)))));
    const av = { diferencias: true, listos: true, cierre: true, resumen: false, falla: true, ...(c.avisos || {}) };
    $('cfgAvDif').checked = av.diferencias; $('cfgAvListos').checked = av.listos; $('cfgAvCierre').checked = av.cierre; $('cfgAvResumen').checked = av.resumen; $('cfgAvFalla').checked = av.falla;
    $('cfgAvListosDia').value = String(c.diaListos ?? 1);
    $('cfgConcMails').value = c.mails || '';
    modoCfgConc();
  }
  function leerCfgConc() {
    const n = (id, d) => { const v = Number(String($(id).value ?? '').trim()); return Number.isFinite(v) && v > 0 ? Math.round(v) : d; };
    return {
      activa: Boolean($('cfgConcActiva').checked), grabarAuto: Boolean($('cfgConcGrabarAuto').checked), modo: String($('cfgConcModo').value || 'diario'),
      hora: Number($('cfgConcHora').value ?? 7), cadaDias: n('cfgConcCadaDias', 1), cadaHoras: n('cfgConcCadaHoras', 6),
      desde: Number($('cfgConcDesde').value ?? 8), hasta: Number($('cfgConcHasta').value ?? 21), diasAtras: n('cfgConcDiasAtras', 35),
      dias: [...document.querySelectorAll('#cfgConcDias button[aria-pressed="true"]')].map((b) => Number(b.dataset.cdia)),
      avisos: { diferencias: Boolean($('cfgAvDif').checked), listos: Boolean($('cfgAvListos').checked), cierre: Boolean($('cfgAvCierre').checked), resumen: Boolean($('cfgAvResumen').checked), falla: Boolean($('cfgAvFalla').checked) },
      diaListos: Number($('cfgAvListosDia').value ?? 1), mails: String($('cfgConcMails').value ?? '').trim()
    };
  }
  function modoCfgConc() {
    const m = String($('cfgConcModo').value || 'diario');
    document.querySelectorAll('[data-conc-modo]').forEach((el) => { el.hidden = !el.dataset.concModo.split(' ').includes(m); });
    $('cfgConcResumen').textContent = textoFrecuencia(leerCfgConc());
  }
  async function avisoConc(tipo, enviar) {
    try {
      const res = await window.laJamoneraProxy.postJson('/conciliacion/aviso', { tipo, enviar });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      if (enviar) return notify('success', 'Mail de prueba enviado', (out.destinos || []).join(', '));
      // Se abre desde Configuración (otro sl-dialog): al final del body para quedar por encima de ese modal.
      document.body.appendChild($('vcMailDialog'));
      $('vcMailFrame').srcdoc = out.html; $('vcMailDialog').show();
    } catch (e) { notify('error', enviar ? 'No se pudo enviar' : 'No se pudo armar la vista previa', textoError(e)); }
  }

  // ---- Cupón de IM5 vs n° de pago de MP, dígito por dígito (Levenshtein con backtrace) ----
  // Devuelve las operaciones para pasar de a (IM5) a b (MP): eq, sub (cambiado), del (sobra en IM5), ins (falta en IM5).
  function difDigitos(a, b) {
    a = String(a || '').replace(/\D/g, ''); b = String(b || '').replace(/\D/g, '');
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    const ops = [];
    let i = a.length; let j = b.length;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) { ops.push({ t: a[i - 1] === b[j - 1] ? 'eq' : 'sub', a: a[i - 1], b: b[j - 1] }); i--; j--; }
      else if (i > 0 && d[i][j] === d[i - 1][j] + 1) { ops.push({ t: 'del', a: a[i - 1], b: '' }); i--; }
      else { ops.push({ t: 'ins', a: '', b: b[j - 1] }); j--; }
    }
    return ops.reverse();
  }
  // Frase humana del error de tipeo.
  function fraseDif(ops) {
    const dif = ops.filter((o) => o.t !== 'eq');
    if (!dif.length) return 'Mismo número';
    if (dif.length === 1) {
      const o = dif[0];
      if (o.t === 'ins') return `Le falta un ${o.b}`;
      if (o.t === 'del') return `Tiene un ${o.a} de más`;
      return `Tipeó ${o.a} en vez de ${o.b}`;
    }
    // Dos dígitos vecinos invertidos (54 en vez de 45).
    const k = ops.findIndex((o) => o.t === 'sub');
    if (dif.length === 2 && ops[k + 1]?.t === 'sub' && ops[k].a === ops[k + 1].b && ops[k].b === ops[k + 1].a) return `Invirtió ${ops[k].b}${ops[k + 1].b} (puso ${ops[k].a}${ops[k + 1].a})`;
    const de = dif.filter((o) => o.t === 'del').length; const fa = dif.filter((o) => o.t === 'ins').length; const ca = dif.filter((o) => o.t === 'sub').length;
    return [ca && `${ca} cambiado${ca === 1 ? '' : 's'}`, fa && `${fa} faltante${fa === 1 ? '' : 's'}`, de && `${de} de más`].filter(Boolean).join(' · ').replace(/^/, `${dif.length} dígitos distintos: `);
  }
  // Bloque: IM5 arriba, MP abajo, alineados; distintos en rojo/verde, sobrante tachado, faltante como hueco.
  function htmlDifCupon(cupon, mpId, { copiar = true } = {}) {
    const a = String(cupon || '').replace(/\D/g, ''); const b = String(mpId || '').replace(/\D/g, '');
    if (!a || !b || a === b) return '';
    const ops = difDigitos(a, b);
    const celda = (o, lado) => {
      const v = lado === 'a' ? o.a : o.b;
      const cls = o.t === 'eq' ? '' : o.t === 'sub' ? (lado === 'a' ? 'is-mal' : 'is-bien') : o.t === 'del' ? (lado === 'a' ? 'is-sobra' : 'is-hueco') : (lado === 'a' ? 'is-falta' : 'is-bien');
      return `<span class="vc-dg ${cls}">${v ? esc(v) : '&nbsp;'}</span>`;
    };
    return `<div class="vc-dif">
      <div class="vc-dif-filas" role="img" aria-label="${esc(`Cupón en IM5 ${a}, pago en Mercado Pago ${b}: ${fraseDif(ops)}`)}">
        <span class="vc-dif-lbl">IM5</span><span class="vc-dif-num">${ops.map((o) => celda(o, 'a')).join('')}</span>
        <span class="vc-dif-lbl">MP</span><span class="vc-dif-num">${ops.map((o) => celda(o, 'b')).join('')}</span>
      </div>
      <span class="vc-dif-frase"><i class="fa-solid fa-keyboard"></i>${esc(fraseDif(ops))}</span>
      ${copiar ? `<button type="button" class="vc-copiar" data-copiar="${esc(b)}" title="Copiar el número correcto para corregirlo en IM5"><i class="fa-regular fa-copy"></i>Copiar ${esc(b)}</button>` : ''}
    </div>`;
  }
  const concVisible = () => $('vlTabs')?.querySelector('sl-tab[panel="conciliacion"]')?.active;

  // ---------- Eventos ----------
  // ---------- Filtro por turno y cajera ----------
  const TURNOS = { manana: { nombre: 'Mañana', horas: 'hasta 16:29', icono: 'fa-sun' }, tarde: { nombre: 'Tarde', horas: 'desde 16:30', icono: 'fa-moon' } };
  const hayFiltros = () => Boolean(st.turno || st.cajeras.length);
  const nombreCajera = (u) => String(u || '').replace(/^cajera?\s+/i, '').toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase());
  function htmlFiltrosActivos() {
    if (!hayFiltros()) return '';
    const p = [];
    if (st.turno) p.push(`<span class="vl-filtro-pill"><i class="fa-regular ${TURNOS[st.turno].icono}"></i>${TURNOS[st.turno].nombre} · ${TURNOS[st.turno].horas}<button type="button" data-quitar-turno aria-label="Quitar filtro de turno">✕</button></span>`);
    st.cajeras.forEach((c) => p.push(`<span class="vl-filtro-pill"><i class="fa-regular fa-user"></i>${esc(nombreCajera(c))}<button type="button" data-quitar-cajera="${esc(c)}" aria-label="Quitar ${esc(nombreCajera(c))}">✕</button></span>`));
    return ` · filtrado por ${p.join('')}<button type="button" class="vl-filtro-limpiar" data-limpiar-filtros>Limpiar filtros</button>`;
  }
  // Botones de cajera: las del período con el filtro de turno (r.cajeras); las elegidas siguen aunque no tengan ventas.
  function pintarCajeras() {
    const cont = $('vlCajeras'); if (!cont) return;
    const lista = [...(st.resumen?.cajeras || [])].filter((x) => x.usuario !== 'Sin dato');
    st.cajeras.forEach((c) => { if (!lista.some((x) => x.usuario === c)) lista.push({ usuario: c, cant: 0 }); });
    const abierto = cont.classList.contains('open');
    const etiqueta = st.cajeras.length ? st.cajeras.map(nombreCajera).join(', ') : 'Todas';
    const item = (val, txt, cant, on) => `<button type="button" role="menuitemcheckbox" aria-checked="${on}" class="vl-dd-it ${on ? 'is-on' : ''}" data-cajera="${esc(val)}"><span class="vl-dd-chk" aria-hidden="true"><i class="fa-solid fa-check"></i></span>${esc(txt)}${cant == null ? '' : `<span class="vl-dd-n">${fmtNum.format(cant)}</span>`}</button>`;
    cont.innerHTML = `<button type="button" class="vl-dd-btn ${st.cajeras.length ? 'is-act' : ''}" data-dd-abrir aria-haspopup="true" aria-expanded="${abierto}"><span class="vl-dd-lbl">Cajera</span><b>${esc(etiqueta)}</b><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button>
      <div class="vl-dd-menu" role="menu">${item('', 'Todas', null, !st.cajeras.length)}<div class="vl-dd-sep"></div>${lista.length ? lista.map((x) => item(x.usuario, nombreCajera(x.usuario), x.cant, st.cajeras.includes(x.usuario))).join('') : `<span class="vl-dd-vacio">${st.resumen ? 'Sin ventas en el período' : 'Cargando…'}</span>`}</div>`;
  }
  function pintarTurno() {
    document.querySelectorAll('[data-turno]').forEach((b) => b.classList.toggle('active', (b.dataset.turno || '') === (st.turno || '')));
  }
  function aplicarFiltros() {
    st.pagina = 0; pintarTurno(); pintarCajeras();
    cargarResumen(); cargarTabla();
  }
  function elegirRango(clave, rango) {
    st.clave = clave; st.rango = rango; st.pagina = 0; st.notaUltimo = '';
    document.querySelectorAll('[data-rango]').forEach((b) => b.classList.toggle('active', b.dataset.rango === clave));
    $('vlRangoTexto').textContent = clave === 'custom' ? `${fechaCorta(rango.desde)} – ${fechaCorta(rango.hasta)}` : '';
    cargarResumen(); cargarTabla();
    if (concVisible()) cargarConciliacion();
  }
  function cablear() {
    let fp = null;
    if (window.flatpickr) {
      fp = window.flatpickr($('vlRangoInput'), {
        mode: 'range', dateFormat: 'Y-m-d', locale: window.flatpickr.l10ns?.es || 'default', maxDate: isoAR(),
        positionElement: document.querySelector('[data-rango="custom"]'),
        onClose: (sel) => {
          if (sel.length !== 2) return;
          const f = (d) => isoAR(d);
          elegirRango('custom', { desde: f(sel[0]), hasta: f(sel[1]) });
        }
      });
    }
    document.querySelectorAll('[data-rango]').forEach((b) => b.addEventListener('click', () => {
      const clave = b.dataset.rango;
      if (clave === 'custom') { fp?.open(); return; }
      elegirRango(clave, rangoDe(clave));
    }));
    $('vlEmpresa').addEventListener('sl-change', (e) => { const v = String(e.target.value); st.empresa = v === 'todas' ? null : Number(v); st.pagina = 0; cargarResumen(); cargarTabla(); });
    $('vlComparar').addEventListener('sl-change', (e) => { st.comparar = e.target.checked; cargarResumen(); });
    document.querySelectorAll('[data-turno]').forEach((b) => b.addEventListener('click', () => { st.turno = b.dataset.turno || null; aplicarFiltros(); }));
    $('vlCajeras').addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target.closest('[data-dd-abrir]')) { $('vlCajeras').classList.toggle('open'); pintarCajeras(); return; }
      const b = e.target.closest('[data-cajera]'); if (!b) return;
      const c = b.dataset.cajera;
      if (!c) st.cajeras = [];
      else st.cajeras = st.cajeras.includes(c) ? st.cajeras.filter((x) => x !== c) : [...st.cajeras, c];
      aplicarFiltros();
    });
    document.addEventListener('click', () => { if ($('vlCajeras').classList.contains('open')) { $('vlCajeras').classList.remove('open'); pintarCajeras(); } });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('vlCajeras').classList.contains('open')) { $('vlCajeras').classList.remove('open'); pintarCajeras(); } });
    $('vlComparando').addEventListener('click', (e) => {
      if (e.target.closest('[data-quitar-turno]')) { st.turno = null; aplicarFiltros(); return; }
      const q = e.target.closest('[data-quitar-cajera]');
      if (q) { st.cajeras = st.cajeras.filter((x) => x !== q.dataset.quitarCajera); aplicarFiltros(); return; }
      if (e.target.closest('[data-limpiar-filtros]')) { st.turno = null; st.cajeras = []; aplicarFiltros(); }
    });
    $('vlTopModo').addEventListener('sl-change', (e) => { st.topModo = String(e.target.value); pintarGraficos(); });
    $('vlGExcel').addEventListener('click', excelGraficos);
    $('vlKpis').addEventListener('sl-select', tocarMedio);
    $('vlPBuscar').addEventListener('sl-input', () => pintarTablaProductos());
    let tBuscar = 0;
    const onBuscar = (e) => { clearTimeout(tBuscar); tBuscar = setTimeout(() => { st.buscar = String(e.target.value ?? ''); st.pagina = 0; cargarTabla(); }, 350); };
    $('vlBuscar').addEventListener('sl-input', onBuscar);
    $('vlBuscar').addEventListener('sl-clear', onBuscar);
    $('vlPagAnt').addEventListener('click', () => { if (st.pagina > 0) { st.pagina -= 1; cargarTabla(); } });
    $('vlPagSig').addEventListener('click', () => { st.pagina += 1; cargarTabla(); });
    $('vlTablaBody').addEventListener('click', (e) => {
      const v = e.target.closest('[data-vincular]');
      if (v) { e.stopPropagation(); abrirVincular(v.dataset.vincular, v.dataset.desc); return; }
      const tr = e.target.closest('tr.vl-fila'); if (tr) toggleDetalle(tr);
    });
    // Vínculos de productos
    $('vlArtBtn').addEventListener('click', abrirArticulos);
    document.querySelectorAll('[data-art-filtro]').forEach((b) => b.addEventListener('click', () => {
      st.artFiltro = b.dataset.artFiltro;
      document.querySelectorAll('[data-art-filtro]').forEach((x) => x.classList.toggle('active', x === b));
      pintarArticulos();
    }));
    let tArt = 0;
    $('vlArtBuscar').addEventListener('sl-input', () => { clearTimeout(tArt); tArt = setTimeout(pintarArticulos, 200); });
    $('vlArtBuscar').addEventListener('sl-clear', pintarArticulos);
    // Rueda vertical sobre los chips de filtro → scroll lateral (en compu no hay barra táctil).
    document.querySelectorAll('.vl-dialog .analisis-type-chips').forEach((el) => el.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
      e.preventDefault(); el.scrollLeft += e.deltaY;
    }, { passive: false }));
    $('vlArtLista').addEventListener('click', (e) => {
      const v = e.target.closest('[data-vincular]'); if (v) { abrirVincular(v.dataset.vincular, v.dataset.desc); return; }
      const c = e.target.closest('[data-art-confirmar]'); if (c) confirmarSugeridos([c.dataset.artConfirmar]);
    });
    $('vlArtSugerir').addEventListener('click', sugerirAutomatico);
    $('vlArtConfirmarTodos').addEventListener('click', async () => {
      const catalogo = await cargarCatalogo();
      const q = normal(String($('vlArtBuscar').value ?? '').trim());
      confirmarSugeridos((st.articulos || []).filter((a) => estadoArticulo(a, catalogo) === 'sugerido' && (!q || normal(`${a.descripcion} ${a.cod_articulo}`).includes(q))).map((a) => a.cod_articulo));
    });
    document.querySelectorAll('[data-vinc-tipo]').forEach((b) => b.addEventListener('click', () => {
      if (!st.vincEdit) return;
      st.vincEdit.filtro = b.dataset.vincTipo;
      document.querySelectorAll('[data-vinc-tipo]').forEach((x) => x.classList.toggle('active', x === b));
      pintarVincLista();
    }));
    $('vlVincBuscar').addEventListener('sl-input', pintarVincLista);
    $('vlVincBuscar').addEventListener('sl-clear', pintarVincLista);
    $('vlVincLista').addEventListener('click', (e) => {
      const op = e.target.closest('.vl-vinc-op'); if (!op || !st.vincEdit) return;
      alternarComp(op.dataset.k);
    });
    $('vlVincComps').addEventListener('sl-input', (e) => {
      const i = Number(e.target.closest('[data-comp-cant]')?.dataset.compCant); if (!st.vincEdit || !Number.isInteger(i)) return;
      const c = st.vincEdit.comps[i];
      c.cantidad = String(e.target.value ?? '');
      const it = st.vincEdit.catalogo.get(c.k);
      const hint = e.target.closest('.vl-cmpt')?.querySelector('.vl-comp-hint');
      if (it && hint) hint.innerHTML = hintComp(c, it, pideCantidad(st.vincEdit.desc));
      pintarVincPrevia();
    });
    $('vlVincComps').addEventListener('click', (e) => {
      const b = e.target.closest('[data-comp-quitar]'); if (!b || !st.vincEdit) return;
      st.vincEdit.comps.splice(Number(b.dataset.compQuitar), 1);
      pintarVincComps(); pintarVincLista();
    });
    $('vlVincGuardar').addEventListener('click', () => guardarVinculo('combo'));
    $('vlVincNinguno').addEventListener('click', () => guardarVinculo('ninguno'));
    $('vlVincQuitar').addEventListener('click', quitarVinculo);
    $('vlVincCancelar').addEventListener('click', () => $('vlVincDialog').hide());
    $('vlTablaBody').addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const tr = e.target.closest('tr.vl-fila'); if (tr) { e.preventDefault(); toggleDetalle(tr); } });
    $('vlActualizar').addEventListener('click', actualizarAhora);
    $('vlExcel').addEventListener('click', exportarExcel);
    $('vlSalud').addEventListener('click', () => { st.corridasPag = 0; pintarSaludDetalle(); $('vlSaludDialog').show(); });
    $('vlSaludCuerpo').addEventListener('click', (e) => {
      const b = e.target.closest('[data-corr-pag]'); if (!b || b.disabled) return;
      st.corridasPag = Math.max(0, (st.corridasPag || 0) + Number(b.dataset.corrPag)); pintarSaludDetalle();
    });
    $('vlConfigBtn').addEventListener('click', abrirConfig);
    $('cfgMailPrueba').addEventListener('click', mandarMailPrueba);
    // Pestaña «Gráficos»: se dibujan al mostrarse (y se reajustan si ya estaban).
    $('vlTabs').addEventListener('sl-tab-show', (e) => { if (e.detail?.name === 'conciliacion') cargarConciliacion(); });
    $('vcActualizar').addEventListener('click', actualizarCruce);
    $('vcGrabar').addEventListener('click', previaGrabar);
    $('vcConfirmar').addEventListener('click', confirmarGrabar);
    $('vcBody').addEventListener('click', (e) => { const b = e.target.closest('[data-vc-resolver]'); if (b) abrirResolver(b.dataset.vcResolver); });
    // Copiar el n° correcto de MP (para corregir el cupón en IM5), en la tabla y en Resolver.
    document.addEventListener('click', async (e) => {
      const b = e.target.closest?.('[data-copiar]'); if (!b) return;
      try { await navigator.clipboard.writeText(b.dataset.copiar); notify('success', 'Copiado', `${b.dataset.copiar}: pegalo en el cupón del cobro en IM5.`); }
      catch { notify('warning', 'No se pudo copiar', b.dataset.copiar); }
    });
    $('vcResCuerpo').addEventListener('click', (e) => {
      const m = e.target.closest('[data-motivo]');
      if (m && st.conc.res) { st.conc.res.motivo = m.dataset.motivo; $('vcResCuerpo').querySelectorAll('.vc-motivo').forEach((x) => x.classList.toggle('is-sel', x === m)); $('vcResGuardar').disabled = false; return; }
      const v = e.target.closest('[data-vc-vincular]'); if (v) return accionResolver('vincular', { mp_pago_id: v.dataset.vcVincular });
      if (e.target.closest('#vcResVincular')) { const id = String($('vcResMpId').value ?? '').replace(/\D/g, ''); if (!id) return notify('warning', 'Falta el número', 'Pegá el n° de operación de Mercado Pago.'); return accionResolver('vincular', { mp_pago_id: id }); }
      if (e.target.closest('#vcResGuardar')) return accionResolver(st.conc.res.motivo);
      if (e.target.closest('#vcResDeshacer')) return accionResolver('deshacer');
      if (e.target.closest('#vcResCerrar')) $('vcResDialog').hide();
    });
    $('cfgConcModo').addEventListener('sl-change', modoCfgConc);
    ['cfgConcHora', 'cfgConcDesde', 'cfgConcHasta', 'cfgConcActiva'].forEach((id) => $(id).addEventListener('sl-change', modoCfgConc));
    ['cfgConcCadaDias', 'cfgConcCadaHoras'].forEach((id) => $(id).addEventListener('sl-input', modoCfgConc));
    $('cfgConcDias').addEventListener('click', (e) => { const b = e.target.closest('button[data-cdia]'); if (!b) return; b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); modoCfgConc(); });
    document.querySelector('.vc-avisos').addEventListener('click', (e) => {
      const p = e.target.closest('[data-av-previa]'); if (p) return avisoConc(p.dataset.avPrevia, false);
      const t = e.target.closest('[data-av-prueba]'); if (t) return avisoConc(t.dataset.avPrueba, true);
    });
    $('vcCancelar').addEventListener('click', () => $('vcDialog').hide());
    $('vcConfirmo').addEventListener('sl-change', (e) => { $('vcConfirmar').disabled = !e.target.checked; });
    $('vcFiltros').addEventListener('sl-change', (e) => { if (e.target.id !== 'vcOcultarConc') return; st.conc.ocultarConc = e.target.checked; st.conc.limite = 100; pintarConciliacion(); });
    $('vcFiltros').addEventListener('click', (e) => { const b = e.target.closest('[data-vc-filtro]'); if (!b) return; st.conc.filtro = b.dataset.vcFiltro; st.conc.limite = 100; pintarConciliacion(); });
    $('vcPie').addEventListener('click', (e) => { if (!e.target.closest('#vcMas')) return; st.conc.limite += 100; pintarConciliacion(); });
    $('vcDetCuerpo').addEventListener('click', (e) => { if (e.target.closest('#vcDetCerrar')) $('vcDetDialog').hide(); });
    $('vcBody').addEventListener('click', (e) => {
      const d = e.target.closest('[data-vc-detalle]'); if (d) return abrirDetalleIm5(d.dataset.vcDetalle);
      if (e.target.closest('#vcGrabVerificar')) return verificarGrabados(e.target.closest('#vcGrabVerificar'));
      if (!e.target.closest('#vcGrabExcel')) return;
      excelGrabados().catch((err) => notify('error', 'No se pudo armar el Excel', textoError(err)));
    });
    $('vcBody').addEventListener('sl-change', (e) => {
      const k = e.target.closest('[data-vc-sel]')?.dataset.vcSel; if (!k) return;
      if (e.target.checked) st.conc.sel.add(k); else st.conc.sel.delete(k);
      $('vcGrabar').disabled = !st.conc.sel.size; $('vcSelN').textContent = st.conc.sel.size ? ` (${fmtNum.format(st.conc.sel.size)})` : '';
      const listos = st.conc.filas.filter(grabable); $('vcSelTodos').checked = Boolean(listos.length) && listos.every((f) => st.conc.sel.has(f.clave));
    });
    $('vcSelTodos').addEventListener('sl-change', (e) => {
      st.conc.sel = e.target.checked ? new Set(st.conc.filas.filter(grabable).map((f) => f.clave)) : new Set();
      pintarConciliacion();
    });
    $('vlTabs').addEventListener('sl-tab-show', (e) => {
      if (e.detail?.name !== 'graficos') return;
      requestAnimationFrame(() => { if (st.graficosPendientes || !Object.keys(st.charts).length) pintarGraficos(); else ajustarGraficos(); });
    });
    $('cfgCancelar').addEventListener('click', () => $('vlConfigDialog').hide());
    $('cfgGuardar').addEventListener('click', guardarConfig);
    $('cfgCredGuardar').addEventListener('click', guardarCred);
    $('cfgMpGuardar').addEventListener('click', guardarMP);
    $('cfgMpNinjaGuardar').addEventListener('click', guardarNinjaPos);
    $('posSimular').addEventListener('click', simularPos);
    $('cfgDias').addEventListener('click', (e) => { const b = e.target.closest('button[data-dia]'); if (!b) return; b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); actualizarResumenCfg(); });
    ['cfgActiva', 'cfgDesde', 'cfgHasta', 'cfgCada'].forEach((id) => $(id).addEventListener('sl-change', actualizarResumenCfg));
    $('cfgKpis').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mover]'); if (!btn) return;
      const i = Number(btn.closest('li').dataset.i); const j = i + Number(btn.dataset.mover);
      if (j < 0 || j >= st.kpisEdit.length) return;
      [st.kpisEdit[i], st.kpisEdit[j]] = [st.kpisEdit[j], st.kpisEdit[i]];
      pintarKpisEdit();
    });
    $('cfgKpis').addEventListener('sl-change', (e) => {
      if (!e.target.matches('[data-kpi-on]')) return;
      const i = Number(e.target.closest('li').dataset.i);
      st.kpisEdit[i].on = e.target.checked;
      e.target.closest('li').classList.toggle('is-apagado', !e.target.checked);
    });
    // Salud: se relee cada 20 s con la pestaña a la vista; los textos «hace X» se mueven cada 30 s.
    setInterval(() => { if (document.visibilityState === 'visible') refrescarSalud(); }, 20000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refrescarSalud(); });
    // Cambio de tema: ECharts no lee CSS, se vuelven a dibujar con los colores nuevos.
    let temaOscuro = oscuro();
    new MutationObserver(() => {
      const ahora = oscuro();
      if (ahora === temaOscuro) return;
      temaOscuro = ahora;
      pintarKpis();
      Object.values(st.charts).forEach((c) => c.dispose()); st.charts = {}; pintarGraficos();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }

  // Manda el aviso de falla (marcado «prueba») a los mails guardados. Si el campo cambió y no se guardó, avisa.
  async function mandarMailPrueba() {
    const btn = $('cfgMailPrueba');
    const enCampo = String($('cfgMail').value ?? '').trim();
    if (enCampo !== String(st.cfg.mailAvisos || '').trim()) return notify('warning', 'Guardá primero', 'La prueba va a los mails guardados: tocá «Guardar» y después probá.');
    if (!enCampo) return notify('warning', 'Falta el mail', 'Cargá al menos un mail para los avisos.');
    btn.loading = true;
    try {
      const res = await window.laJamoneraProxy.postJson('/ventas/aviso-prueba', {});
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok === false) throw new Error(out.error || `Error ${res.status}`);
      notify('success', 'Mail de prueba enviado', `Llega a ${(out.destinos || []).join(', ')} en unos segundos.`);
    } catch (e) {
      notify('error', 'No se pudo mandar la prueba', /email_no_configurado/.test(String(e?.message)) ? 'Falta configurar el envío de mails (Configuración → Email).' : textoError(e));
    } finally { btn.loading = false; }
  }

  async function iniciar() {
    await window.laJamoneraReady;
    st.me = await window.LJMe;
    $('vlCargando').remove();
    if (!st.me?.ver_ventas) { $('vlSinPermiso').hidden = false; return; }
    st.sb = window.supabaseLaJamonera;
    $('vlApp').hidden = false;
    // Shoelace puede activar la pestaña antes de definir sl-tab-panel (carga diferida): el panel queda
    // oculto. Cuando están los tres componentes se alinean los paneles con la pestaña activa.
    Promise.all(['sl-tab-group', 'sl-tab', 'sl-tab-panel'].map((t) => customElements.whenDefined(t))).then(() => requestAnimationFrame(() => {
      document.querySelectorAll('sl-tab-group').forEach((g) => {
        const activa = g.querySelector(':scope > sl-tab[active]')?.panel || g.querySelector(':scope > sl-tab')?.panel;
        g.querySelectorAll(':scope > sl-tab').forEach((t) => { t.active = t.panel === activa; });
        g.querySelectorAll(':scope > sl-tab-panel').forEach((p) => { p.active = p.name === activa; });
      });
    }));
    try { await cargarConfig(); } catch (e) { notify('error', 'No se pudo leer la configuración', textoError(e)); }
    pintarSalud();
    cablear();
    await Promise.all([cargarResumen(), cargarTabla()]);
    actualizarPendientes();
    cargarCatalogo().then(pintarKpis).catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
