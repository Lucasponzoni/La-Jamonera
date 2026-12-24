(function analisisModule() {
  const analisisModal = document.getElementById('analisisModal');
  if (!analisisModal) return;

  const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024;
  const DRAFT_KEY = 'laJamoneraAnalisisDraft';
  const USER_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const RECORDS_PER_PAGE = 9;

  const ANALYSIS_TYPES = [
    { value: 'agua',          label: 'Agua',         icon: 'fa-droplet'     },
    { value: 'alimentos',     label: 'Alimentos',    icon: 'fa-utensils'    },
    { value: 'productos',     label: 'Productos',    icon: 'fa-box'         },
    { value: 'superficies',   label: 'Superficies',  icon: 'fa-broom'       },
    { value: 'ambiente',      label: 'Ambiente',     icon: 'fa-wind'        },
    { value: 'materia_prima', label: 'Materia Prima', icon: 'fa-seedling'   },
    { value: 'bebidas',       label: 'Bebidas',      icon: 'fa-glass-water' },
    { value: 'otro',          label: 'Otro',         icon: 'fa-microscope'  }
  ];

  const IMPORTANCE_LEVELS = [
    { max: 14,  label: 'Sin observaciones', icon: 'fa-circle-check',         tone: 'ok'       },
    { max: 28,  label: 'Conforme',          icon: 'fa-thumbs-up',            tone: 'ok'       },
    { max: 42,  label: 'Aceptable',         icon: 'fa-thumbs-up',            tone: 'normal'   },
    { max: 56,  label: 'Normal',            icon: 'fa-circle-minus',         tone: 'normal'   },
    { max: 70,  label: 'Atención',          icon: 'fa-circle-exclamation',   tone: 'warn'     },
    { max: 84,  label: 'No conforme',       icon: 'fa-triangle-exclamation', tone: 'high'     },
    { max: 100, label: 'Crítico',           icon: 'fa-bell',                 tone: 'critical' }
  ];
  // Ícono + texto del nivel (sin emojis).
  const importanceLabelHtml = (meta) => `<span class="importance-label-inner"><i class="fa-solid ${meta.icon}" aria-hidden="true"></i><span>${meta.label}</span></span>`;

  // DOM refs
  const analisisLoading           = document.getElementById('analisisLoading');
  const analisisData              = document.getElementById('analisisData');
  const openAnalisisUserFormBtn   = document.getElementById('openAnalisisUserFormBtn');
  const analisisUsersList         = document.getElementById('analisisUsersList');
  const analisisDateInput         = document.getElementById('analisisDateInput');
  const analisisUserSelect        = document.getElementById('analisisUserSelect');
  const analisisEditor            = document.getElementById('analisisEditor');
  const analisisFontSizeSelect    = document.getElementById('analisisFontSizeSelect');
  const analisisFormatBlockSelect = document.getElementById('analisisFormatBlockSelect');
  const analisisTextColorInput    = document.getElementById('analisisTextColorInput');
  const analisisHighlightColorInput = document.getElementById('analisisHighlightColorInput');
  const analisisApplyHighlightBtn = document.getElementById('analisisApplyHighlightBtn');
  const analisisToggleEmojiPanel  = document.getElementById('analisisToggleEmojiPanel');
  const analisisEmojiPanel        = document.getElementById('analisisEmojiPanel');
  const analisisPreview           = document.getElementById('analisisPreview');
  const analisisAttachFilesBtn    = document.getElementById('analisisAttachFilesBtn');
  const analisisAttachmentsInput  = document.getElementById('analisisAttachmentsInput');
  const analisisAttachmentsGrid   = document.getElementById('analisisAttachmentsGrid');
  const saveAnalisisBtn           = document.getElementById('saveAnalisisBtn');
  const clearAnalisisBtn          = document.getElementById('clearAnalisisBtn');
  const analisisImportanceRange   = document.getElementById('analisisImportanceRange');
  const analisisImportanceLabel   = document.getElementById('analisisImportanceLabel');
  const analisisObservations      = document.getElementById('analisisObservations');
  const analisisSampleId          = document.getElementById('analisisSampleId');
  const analisisLabSelect         = document.getElementById('analisisLab');
  const analisisLabNew            = document.getElementById('analisisLabNew');
  const analisisTypeSelector      = document.getElementById('analisisTypeSelector');
  const analisisTypeHidden        = document.getElementById('analisisTypeHidden');
  const analisisFormatIABtn       = document.getElementById('analisisFormatIABtn');

  const analisisBoardLoading      = document.getElementById('analisisBoardLoading');
  const analisisBoardEmpty        = document.getElementById('analisisBoardEmpty');
  const analisisCardsGrid         = document.getElementById('analisisCardsGrid');
  const analisisPagination        = document.getElementById('analisisPagination');
  const openFilterAnalisisBtn     = document.getElementById('openFilterAnalisisBtn');
  const clearFilterAnalisisBtn    = document.getElementById('clearFilterAnalisisBtn');
  const analisisFilterInput       = document.getElementById('analisisFilterInput');
  const analisisTypeFilterPanel   = document.getElementById('analisisTypeFilterPanel');

  const imageViewerModalEl  = document.getElementById('analisisImageViewerModal');
  const viewerImage         = document.getElementById('analisisViewerImage');
  const viewerStageSpinner  = document.getElementById('analisisViewerStageSpinner');
  const viewerBackBtn       = document.getElementById('analisisViewerBackBtn');
  const viewerPrevBtn       = document.getElementById('analisisViewerPrevBtn');
  const viewerNextBtn       = document.getElementById('analisisViewerNextBtn');
  const viewerZoomInBtn     = document.getElementById('analisisViewerZoomInBtn');
  const viewerZoomOutBtn    = document.getElementById('analisisViewerZoomOutBtn');

  const state = {
    users: {},
    attachments: [],
    records: [],
    filteredRecords: [],
    activeRange: null,
    activeTypeFilter: '',
    search: '',
    currentPage: 1,
    viewerImages: [],
    imageViewerIndex: 0,
    viewerScale: 1,
    editingId: null,
    editingOriginal: null,
    editingOriginalPath: null
  };

  let datePicker         = null;
  let filterPicker       = null;
  let imageViewerModal   = null;
  let initialLoadPromise = null;
  let boardRenderSeq     = 0;

  // ── utils ──────────────────────────────────────────────────────────────────
  const normalizeValue = (v) => String(v || '').trim();
  const normalizeLower = (v) => normalizeValue(v).toLowerCase();
  const normalizePin = (v) => normalizeValue(v);
  const pinsMatch = (entered, stored) => normalizePin(entered) === normalizePin(stored);
  const makeId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const escapeHtml = (v) => String(v || '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

  // LJAlert (sl-dialog) se apila solo sobre el modal abierto: sin target ni manejo de foco manual.
  const openSwal = (opts) => Swal.fire({
    ...opts,
    customClass: {
      popup: `ios-alert informes-alert ${opts?.customClass?.popup || ''}`.trim(),
      title: 'ios-alert-title', htmlContainer: 'ios-alert-text',
      confirmButton: 'primary',
      denyButton:    'secondary',
      cancelButton:  'secondary',
      ...opts?.customClass
    }
  });

  const initialsFromName = (name) =>
    normalizeValue(name).split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '';

  const getImportanceMeta = (val) => {
    const v = Math.min(100, Math.max(0, Math.round(Number(val) || 50)));
    return IMPORTANCE_LEVELS.find((l) => v <= l.max) || IMPORTANCE_LEVELS[IMPORTANCE_LEVELS.length - 1];
  };

  const getAnalysisTypeMeta = (value) =>
    ANALYSIS_TYPES.find((t) => t.value === value) || { value: value || 'otro', label: value || 'Otro', icon: 'fa-microscope' };

  const typeIcon = (meta) => `<i class="fa-solid ${meta.icon || 'fa-microscope'}"></i>`;

  const getDateLabel = (ts) => new Date(Number(ts) || Date.now())
    .toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  const getDateParts = (date) => ({
    year:  String(date.getFullYear()),
    month: String(date.getMonth() + 1).padStart(2, '0'),
    day:   String(date.getDate()).padStart(2, '0')
  });

  const getCurrentDate = () => datePicker?.selectedDates?.[0] || new Date();
  // Fecha (rama aaaa/mm/dd) del análisis que se está editando.
  const getEditingDate = () => {
    const original = state.editingOriginal;
    if (!state.editingId || !original?.year || !original?.month || !original?.day) return null;
    const date = new Date(Number(original.year), Number(original.month) - 1, Number(original.day));
    return Number.isNaN(date.getTime()) ? null : date;
  };

  const fileIcon = (file) => {
    const n = normalizeLower(file?.name || file?.filename || '');
    if (n.endsWith('.pdf'))  return 'file-earmark-pdf';
    if (n.endsWith('.doc') || n.endsWith('.docx')) return 'file-earmark-word';
    if (n.endsWith('.xls') || n.endsWith('.xlsx') || n.endsWith('.csv')) return 'file-earmark-excel';
    return 'file-earmark-text';
  };

  const getAttachmentName = (item) => item?.file?.name || item?.name || 'Adjunto';
  const getAttachmentType = (item) => item?.type || (normalizeLower(getAttachmentName(item)).match(/\.(png|jpe?g|webp|gif)$/) ? 'image' : 'doc');
  const getAttachmentPreviewUrl = (item) => item?.previewUrl || item?.url || '';
  const getAttachmentSize = (item) => Number(item?.file?.size ?? item?.size ?? 0);
  const getAttachmentMime = (item) => item?.file?.type || item?.mime || '';
  const shouldRevokeAttachmentPreview = (item) => Boolean(item?.previewUrl && !item?.existing);
  const toExistingAttachmentItem = (item) => ({
    id: item?.id || makeId('att_saved'),
    existing: true,
    name: getAttachmentName(item),
    type: getAttachmentType(item),
    mime: getAttachmentMime(item),
    size: getAttachmentSize(item),
    url: item?.url || '',
    previewUrl: getAttachmentType(item) === 'image' ? (item?.url || '') : ''
  });

  const renderUserAvatar = (user) => {
    if (user.photoUrl) return `<span class="user-avatar-thumb"><span class="thumb-loading"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span><img class="thumb-image js-user-photo" src="${(window.ljThumb || String)(user.photoUrl)}" alt="${escapeHtml(user.fullName)}"></span>`;
    const ini = initialsFromName(user.fullName);
    return `<span class="user-avatar-thumb user-avatar-initials">${ini || '<sl-icon name="person-fill"></sl-icon>'}</span>`;
  };

  const prepareThumbLoaders = (selector) => {
    document.querySelectorAll(selector).forEach((img) => {
      const spinner = img.closest('.user-avatar-thumb')?.querySelector('.thumb-loading');
      const done = () => { img.classList.add('is-loaded'); spinner?.remove(); };
      if (img.complete) done();
      else { img.addEventListener('load', done, { once: true }); img.addEventListener('error', () => spinner?.remove(), { once: true }); }
    });
  };

  // ── state ──────────────────────────────────────────────────────────────────
  const setModalState = (key) => {
    analisisLoading?.classList.toggle('d-none', key !== 'loading');
    analisisData?.classList.toggle('d-none', key !== 'data');
  };

  const setBoardState = (key) => {
    analisisBoardLoading?.classList.toggle('d-none', key !== 'loading');
    analisisBoardEmpty?.classList.toggle('d-none',  key !== 'empty');
    analisisCardsGrid?.classList.toggle('d-none',   key !== 'data');
    analisisPagination?.classList.toggle('d-none',  key !== 'data');
  };

  // ── laboratorio select dinámico ────────────────────────────────────────────
  const getUniqueLabs = () => {
    const labs = new Set();
    state.records.forEach((r) => { if (r.laboratory) labs.add(r.laboratory); });
    return [...labs].sort((a, b) => a.localeCompare(b));
  };

  const getLabValue = () => {
    if (!analisisLabSelect) return '';
    const value = ljSelectValue(analisisLabSelect);
    if (value === '__nuevo__') return normalizeValue(analisisLabNew?.value);
    return value;
  };

  // "Sin laboratorio" es el placeholder del sl-select (clearable para volver a vacío).
  const renderLabSelect = (currentValue = '') => {
    if (!analisisLabSelect) return;
    const labs = getUniqueLabs();
    analisisLabSelect.innerHTML = `${labs.map((l) => `<sl-option value="${ljOptionValue(l)}">${escapeHtml(l)}</sl-option>`).join('')}
      <sl-option value="__nuevo__">+ Agregar nuevo...</sl-option>`;
    ljSetSelectValue(analisisLabSelect, currentValue && currentValue !== '__nuevo__' ? currentValue : '');
  };

  analisisLabSelect?.addEventListener('change', () => {
    const isNew = ljSelectValue(analisisLabSelect) === '__nuevo__';
    analisisLabNew?.classList.toggle('d-none', !isNew);
    if (isNew) analisisLabNew?.focus();
    else if (analisisLabNew) analisisLabNew.value = '';
  });

  // ── users ──────────────────────────────────────────────────────────────────
  const renderUsers = () => {
    const users = Object.values(state.users).sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)));
    const usersSummary = document.getElementById('analisisUsersSummary');
    if (usersSummary) usersSummary.textContent = `${users.length} ${users.length === 1 ? 'usuario' : 'usuarios'}`;
    if (!users.length) {
      analisisUsersList.innerHTML = '<div class="informes-empty">No hay usuarios cargados.</div>';
      renderUserSelect(); return;
    }
    analisisUsersList.innerHTML = users.map((u) => `
      <div class="informe-user-circle-wrap">
        <article class="informe-user-circle" data-user-id="${u.id}">
          ${renderUserAvatar(u)}
          <div class="informe-user-main">
            <h6>${escapeHtml(u.fullName)}</h6>
            <p>${escapeHtml(u.position)}</p>
            <small class="email-user">${escapeHtml(u.email || '')}</small>
          </div>
        </article>
        <div class="informe-user-actions">
          <sl-button variant="default" size="small" class="lj-icon-btn family-manage-btn" type="button" data-user-edit="${u.id}" title="Editar" aria-label="Editar"><i class="fa-solid fa-pen"></i></sl-button>
          <sl-button variant="default" size="small" class="lj-icon-btn family-manage-btn" type="button" data-user-delete="${u.id}" title="Eliminar" aria-label="Eliminar"><i class="fa-solid fa-trash"></i></sl-button>
        </div>
      </div>`).join('');
    renderUserSelect();
    prepareThumbLoaders('#analisisUsersList .js-user-photo');
  };

  const renderUserSelect = () => {
    const users = Object.values(state.users).sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)));
    const cur = ljSelectValue(analisisUserSelect);
    if (analisisUserSelect) {
      // "Seleccioná un usuario" es el placeholder del sl-select.
      analisisUserSelect.innerHTML = `${users.map((u) => `<sl-option value="${ljOptionValue(u.id)}">${escapeHtml(u.fullName)} (${escapeHtml(u.position)})</sl-option>`).join('')}
        <sl-option value="create">Crear nuevo usuario</sl-option>`;
      ljSetSelectValue(analisisUserSelect, cur && state.users[cur] ? cur : '');
    }
  };

  const loadUsers = async ({ force = false } = {}) => {
    await window.laJamoneraReady;
    if (force) window.dbLaJamoneraRest?.clearCache?.('/informes/users');
    const users = await window.dbLaJamoneraRest.read('/informes/users');
    state.users = (users && typeof users === 'object') ? users : {};
    renderUsers();
    return state.users;
  };

  const openUserForm = async (initial = null) => {
    let pendingUpload = null;
    const result = await openSwal({
      title: initial ? 'Editar usuario' : 'Crear usuario',
      showCancelButton: true,
      confirmButtonText: initial ? 'Guardar cambios' : 'Crear usuario',
      cancelButtonText: 'Cancelar',
      customClass: { popup: 'informes-user-form-alert ingredientes-alert' },
      html: `
        <div class="ingrediente-form-grid">
          <section class="step-block">
            <h6 class="step-title">1) Datos personales</h6>
            <div class="step-content">
              <sl-input id="aqUserFullName" label="Nombre y apellido *" autocomplete="off" placeholder="Ej: Juan Pérez" value="${initial ? escapeHtml(initial.fullName) : ''}"></sl-input>
              <sl-input id="aqUserPosition" label="Puesto en la empresa *" autocomplete="off" placeholder="Ej: Bromatólogo" value="${initial ? escapeHtml(initial.position) : ''}"></sl-input>
              <sl-input id="aqUserEmail" label="Email *" type="email" autocomplete="off" placeholder="usuario@empresa.com" value="${initial ? escapeHtml(initial.email || '') : ''}"></sl-input>
              <sl-input id="aqUserPin" label="Clave de 4 dígitos *" type="password" password-toggle maxlength="4" inputmode="numeric" autocomplete="new-password" placeholder="${escapeHtml(window.ljPinPlaceholder(initial))}" value="${escapeHtml(window.ljPinFieldValue(initial))}"></sl-input>
            </div>
          </section>
          <section class="step-block">
            <h6 class="step-title">2) Fotografía (opcional)</h6>
            <div class="step-content">
              <div id="aqPhotoPreview" class="image-preview-circle">${initial?.photoUrl ? `<img src="${escapeHtml(initial.photoUrl)}" alt="Foto">` : '<span class="image-placeholder-circle-2 user-initials-preview"><sl-icon name="person-fill"></sl-icon></span>'}</div>
              <input id="aqPhotoInput" type="file" class="image-file-input" accept="image/*" hidden>
              <sl-button id="aqPhotoPickBtn" type="button" variant="default" class="users-photo-pick"><i slot="prefix" class="fa-solid fa-camera"></i>Elegir foto</sl-button>
            </div>
          </section>
        </div>`,
      didOpen: () => {
        const nameInput  = document.getElementById('aqUserFullName');
        const photoInput = document.getElementById('aqPhotoInput');
        const preview    = document.getElementById('aqPhotoPreview');
        document.getElementById('aqPhotoPickBtn')?.addEventListener('click', () => photoInput.click());
        const updateInitials = () => {
          if (pendingUpload || initial?.photoUrl) return;
          const ini = initialsFromName(nameInput.value);
          preview.innerHTML = ini
            ? `<span class="image-placeholder-circle-2 user-initials-preview">${ini}</span>`
            : '<span class="image-placeholder-circle-2 user-initials-preview"><sl-icon name="person-fill"></sl-icon></span>';
        };
        nameInput.addEventListener('input', updateInitials);
        updateInitials();
        photoInput.addEventListener('change', () => {
          const file = photoInput.files?.[0];
          if (!file || !USER_PHOTO_TYPES.includes(file.type) || file.size > MAX_UPLOAD_SIZE_BYTES) { photoInput.value = ''; return; }
          pendingUpload = file;
          preview.innerHTML = `<img src="${URL.createObjectURL(file)}" alt="Vista previa">`;
        });
      },
      preConfirm: async () => {
        const fullName = normalizeValue(document.getElementById('aqUserFullName').value);
        const position = normalizeValue(document.getElementById('aqUserPosition').value);
        const email    = normalizeLower(document.getElementById('aqUserEmail').value);
        const pin      = window.ljPinResolve(document.getElementById('aqUserPin').value, initial);
        if (!fullName || !position || !email) { Swal.showValidationMessage('Completá nombre, puesto e email.'); return false; }
        if (!/^\S+@\S+\.\S+$/.test(email))   { Swal.showValidationMessage('Email inválido.'); return false; }
        if (!pin)                             { Swal.showValidationMessage('La clave debe tener 4 dígitos.'); return false; }
        let photoUrl = initial?.photoUrl || '';
        if (pendingUpload) {
          try { await window.laJamoneraReady; photoUrl = await uploadToStorage(pendingUpload, 'analisis_quimicos/users'); }
          catch (e) { Swal.showValidationMessage('No se pudo subir la foto.'); return false; }
        }
        return { fullName, position, email, pin, photoUrl };
      }
    });
    if (!result.isConfirmed) return null;
    const id = initial?.id || makeId('aqu');
    const payload = { id, ...result.value, createdAt: initial?.createdAt || Date.now(), updatedAt: Date.now() };
    // Sólo el registro tocado: escribir el mapa entero borraba en el servidor a las personas que esta pantalla no
    // tenía cargadas (las creadas desde otra sesión, o todas si la lista no había llegado a cargar).
    await window.dbLaJamoneraRest.write(`/informes/users/${id}`, payload);
    state.users[id] = payload;
    renderUsers();
    return id;
  };

  // ── attachments ────────────────────────────────────────────────────────────
  const renderAttachments = () => {
    if (!state.attachments.length) {
      analisisAttachmentsGrid.innerHTML = '<div class="informes-empty">No hay archivos adjuntos.</div>';
      return;
    }
    analisisAttachmentsGrid.innerHTML = state.attachments.map((item, idx) => {
      const itemType = getAttachmentType(item);
      const itemName = getAttachmentName(item);
      const itemUrl = getAttachmentPreviewUrl(item);
      if (itemType === 'image') {
        return `<button type="button" class="lj-tile attachment-card" data-view-image="${idx}">
          <span class="attachment-loader"><sl-spinner class="meta-spinner-login" aria-label="Cargando"></sl-spinner></span>
          <img src="${escapeHtml(itemUrl)}" alt="${escapeHtml(itemName)}" class="attachment-image js-attachment-preview">
        </button>`;
      }
      const isPdf = normalizeLower(itemName).endsWith('.pdf');
      return `<div class="attachment-card attachment-doc${isPdf ? ' attachment-pdf' : ''}">
        <sl-icon name="${fileIcon(item.file || { name: itemName })}"></sl-icon>
        <span>${escapeHtml(itemName)}</span>
        <sl-button variant="text" size="small" class="lj-icon-btn remove-attachment-btn is-danger" type="button" data-remove-attachment="${idx}" title="Quitar" aria-label="Quitar"><i class="fa-solid fa-xmark"></i></sl-button>
      </div>`;
    }).join('');
    analisisAttachmentsGrid.querySelectorAll('.js-attachment-preview').forEach((img) => {
      const loader = img.parentElement.querySelector('.attachment-loader');
      const done   = () => { img.classList.add('is-loaded'); loader?.remove(); };
      if (img.complete) done();
      else { img.addEventListener('load', done, { once: true }); img.addEventListener('error', () => loader?.remove(), { once: true }); }
    });
  };

  // ── draft ──────────────────────────────────────────────────────────────────
  const saveDraft = () => {
    // El borrador es del análisis NUEVO: mientras se edita uno existente no se toca.
    if (state.editingId) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        html:         analisisEditor?.innerHTML || '',
        observations: analisisObservations?.value || '',
        importance:   analisisImportanceRange?.value || '50',
        typeValue:    analisisTypeHidden?.value || '',
        sampleId:     analisisSampleId?.value || '',
        lab:          getLabValue()
      }));
    } catch (e) {}
  };

  const restoreDraft = () => {
    try {
      if (state.editingId) return;
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d.html && analisisEditor)               analisisEditor.innerHTML = d.html;
      if (d.observations && analisisObservations) analisisObservations.value = d.observations;
      if (d.importance && analisisImportanceRange) { analisisImportanceRange.value = d.importance; updateImportanceLabel(); }
      if (d.typeValue)    selectAnalysisType(d.typeValue);
      if (d.sampleId && analisisSampleId) analisisSampleId.value = d.sampleId;
      if (d.lab) renderLabSelect(d.lab);
      updatePreview();
    } catch (e) {}
  };

  const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} };

  // ── type selector ──────────────────────────────────────────────────────────
  const selectAnalysisType = (value) => {
    if (analisisTypeHidden) analisisTypeHidden.value = value;
    analisisTypeSelector?.querySelectorAll('.analisis-type-option').forEach((el) => {
      el.classList.toggle('selected', el.dataset.type === value);
    });
  };

  // ── importance ─────────────────────────────────────────────────────────────
  const updateImportanceLabel = () => {
    if (!analisisImportanceRange || !analisisImportanceLabel) return;
    const meta = getImportanceMeta(analisisImportanceRange.value);
    analisisImportanceLabel.innerHTML = importanceLabelHtml(meta);
    analisisImportanceLabel.className = `importance-label tone-${meta.tone}`;
  };

  const updatePreview = () => {
    if (analisisPreview) analisisPreview.innerHTML = analisisEditor?.innerHTML || '';
  };

  // ── editor toolbar ─────────────────────────────────────────────────────────
  // Última selección dentro del editor (los sl-select/sl-button pueden sacarla al tomar el foco).
  let editorRange = null;
  document.addEventListener('selectionchange', () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && analisisEditor?.contains(sel.anchorNode)) editorRange = sel.getRangeAt(0).cloneRange();
  });
  const restoreEditorSelection = () => {
    const sel = window.getSelection();
    if (!analisisEditor || !editorRange || !sel || !editorRange.startContainer.isConnected) return;
    if (sel.rangeCount && analisisEditor.contains(sel.anchorNode)) return;
    analisisEditor.focus();
    sel.removeAllRanges();
    sel.addRange(editorRange);
  };

  const setupEditorToolbar = () => {
    analisisData?.querySelectorAll('.editor-btn[data-cmd]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        document.execCommand(btn.dataset.cmd, false, null);
        analisisEditor?.focus();
        updatePreview(); saveDraft();
      });
    });

    // El sl-select se lleva el foco: restauramos la selección del editor antes de aplicar el formato.
    analisisFormatBlockSelect?.addEventListener('change', () => {
      restoreEditorSelection();
      document.execCommand('formatBlock', false, ljSelectValue(analisisFormatBlockSelect));
      analisisEditor?.focus(); updatePreview(); saveDraft();
    });

    analisisFontSizeSelect?.addEventListener('change', () => {
      restoreEditorSelection();
      document.execCommand('fontSize', false, ljSelectValue(analisisFontSizeSelect));
      analisisEditor?.focus(); updatePreview(); saveDraft();
    });

    analisisTextColorInput?.addEventListener('input', () => {
      restoreEditorSelection();
      document.execCommand('foreColor', false, analisisTextColorInput.value);
      analisisEditor?.focus();
    });

    analisisApplyHighlightBtn?.addEventListener('mousedown', (e) => e.preventDefault());
    analisisApplyHighlightBtn?.addEventListener('click', () => {
      restoreEditorSelection();
      document.execCommand('hiliteColor', false, analisisHighlightColorInput?.value || '#ffff00');
      analisisEditor?.focus(); updatePreview(); saveDraft();
    });

    analisisEditor?.addEventListener('input', () => { updatePreview(); saveDraft(); });
    analisisEditor?.addEventListener('paste',  () => setTimeout(() => { updatePreview(); saveDraft(); }, 0));

    const EMOJIS = ['😊','😄','😐','😶','⚠️','🚨','✅','❌','📋','🔬','💧','🍖','🧴','🧽','🌬️','🌾','🥤','📊','📈','📉','🔴','🟡','🟢','⚡','🧪','💉','🌡️','⚗️','🏭'];
    if (analisisEmojiPanel) {
      analisisEmojiPanel.innerHTML = EMOJIS.map((e) => `<button type="button" class="lj-tile emoji-btn" data-emoji="${e}">${e}</button>`).join('');
      analisisEmojiPanel.addEventListener('click', (e) => {
        const btn = e.target.closest('.emoji-btn');
        if (!btn) return;
        restoreEditorSelection();
        analisisEditor?.focus();
        document.execCommand('insertText', false, btn.dataset.emoji);
        analisisEmojiPanel.classList.remove('is-open');
        updatePreview(); saveDraft();
      });
    }

    analisisToggleEmojiPanel?.addEventListener('click', (e) => {
      e.stopPropagation();
      analisisEmojiPanel?.classList.toggle('is-open');
    });

    document.addEventListener('click', (e) => {
      if (!analisisEmojiPanel) return;
      if (!analisisEmojiPanel.contains(e.target) && e.target !== analisisToggleEmojiPanel)
        analisisEmojiPanel.classList.remove('is-open');
    });
  };

  // ── IA formatter ───────────────────────────────────────────────────────────
  // Google Gemini vía Cloud Function (window.LJAI). Devuelve el JSON chat/completions.
  const callIaApi = (payload) => window.LJAI.chat(payload);

  const formatWithIA = async () => {
    const editorHtml = normalizeValue(analisisEditor?.innerHTML);
    if (!editorHtml || editorHtml === '<br>') {
      await openSwal({ title: 'Sin contenido', html: '<p>Escribí algo en el editor antes de usar la IA.</p>', icon: 'warning', confirmButtonText: 'Entendido' });
      return;
    }
    const btn = analisisFormatIABtn;
    const originalHtml = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<sl-spinner class="meta-spinner-login" aria-label="Procesando"></sl-spinner> Procesando...';
    }
    try {
      const tempDiv   = document.createElement('div');
      tempDiv.innerHTML = editorHtml;
      const plainText = (tempDiv.textContent || tempDiv.innerText || '').trim();
      const typeMeta  = getAnalysisTypeMeta(analisisTypeHidden?.value);
      const obs       = normalizeValue(analisisObservations?.value);

      const payload = {
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content: `Sos un asistente especializado en análisis de laboratorio bromatológico y químico. Formateá el texto de un análisis (tipo: ${typeMeta.label}) en HTML estructurado profesional.

REGLAS:
1. <h3 style="color:#1f2a44;margin:14px 0 6px;font-size:1.05rem;font-weight:700;border-bottom:2px solid #e2e8f4;padding-bottom:4px;"> para títulos
2. <h4 style="color:#2d4f8a;margin:10px 0 4px;font-size:0.92rem;font-weight:600;"> para subtítulos
3. <p style="margin:0 0 8px;line-height:1.6;"> para párrafos
4. <ul style="margin:4px 0 10px;padding-left:20px;"><li style="margin-bottom:4px;"> para listas
5. <mark style="background:#fff3cd;padding:2px 4px;border-radius:3px;font-weight:600;"> para valores fuera de norma, alertas, no conformidades
6. <mark style="background:#d4edda;padding:2px 4px;border-radius:3px;"> para valores conformes explícitos
7. Mantené TODA la información original sin inventar datos
8. Respondé SOLO con HTML, sin markdown ni bloques de código`
          },
          { role: 'user', content: `Formateá este análisis:\n\n${plainText}${obs ? `\n\nObservaciones: ${obs}` : ''}` }
        ]
      };

      const data     = await callIaApi(payload);
      let content    = data?.choices?.[0]?.message?.content || '';
      content = content.replace(/^```html?\s*/i, '').replace(/\s*```$/i, '').trim();
      if (!content) throw new Error('La IA no devolvió contenido.');

      analisisEditor.innerHTML = content;
      updatePreview(); saveDraft();
      window.laJamoneraNotify?.show({ type: 'success', title: 'Texto formateado', message: 'La IA estructuró el análisis correctamente.' });
    } catch (err) {
      await openSwal({ title: 'Error con IA', html: `<p>No se pudo conectar con la IA.</p><small style="color:#888;">${escapeHtml(err?.message || '')}</small>`, icon: 'error', confirmButtonText: 'Entendido' });
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = originalHtml; }
    }
  };

  // ── storage ────────────────────────────────────────────────────────────────
  const uploadToStorage = async (file, basePath) => {
    const ext     = (file.name.split('.').pop() || 'bin').toLowerCase();
    const refPath = `${basePath}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const ref     = window.storageLaJamonera.ref().child(refPath);
    await ref.put(file);
    return ref.getDownloadURL();
  };

  // ── PIN ────────────────────────────────────────────────────────────────────
  const promptUserKey = () => openSwal({
    title: 'Verificar clave',
    input: 'password',
    inputClass: 'informes-key-input',
    inputLabel: 'Ingresá la clave de 4 dígitos',
    inputAttributes: { maxlength: 4, inputmode: 'numeric', autocomplete: 'new-password' },
    confirmButtonText: 'Validar', showCancelButton: true, cancelButtonText: 'Cancelar',
    customClass: { popup: 'informes-key-alert' },
    didOpen: () => {
      const input = document.querySelector('.swal2-input.informes-key-input');
      if (input) { input.setAttribute('autocomplete', 'new-password'); input.setAttribute('autocorrect', 'off'); input.setAttribute('autocapitalize', 'off'); input.setAttribute('spellcheck', 'false'); }
    },
    preConfirm: (val) => {
      if (!/^\d{4}$/.test(String(val || ''))) { Swal.showValidationMessage('La clave debe tener 4 dígitos numéricos.'); return false; }
      return normalizePin(val);
    }
  });

  // ── save ───────────────────────────────────────────────────────────────────
  const saveAnalisis = async () => {
    const userId  = normalizeValue(ljSelectValue(analisisUserSelect));
    const html    = normalizeValue(analisisEditor?.innerHTML);
    const typeVal = normalizeValue(analisisTypeHidden?.value);

    if (!userId || !state.users[userId]) { await openSwal({ title: 'Falta usuario', html: '<p>Seleccioná un usuario válido.</p>', icon: 'warning', confirmButtonText: 'Entendido' }); return; }
    if (!html)    { await openSwal({ title: 'Falta contenido', html: '<p>Escribí el contenido del análisis.</p>', icon: 'warning', confirmButtonText: 'Entendido' }); return; }
    if (!typeVal) { await openSwal({ title: 'Falta tipo', html: '<p>Seleccioná el tipo de análisis.</p>', icon: 'warning', confirmButtonText: 'Entendido' }); return; }

    const keyCheck = await promptUserKey();
    // Sin conexión para refrescar la lista se valida con la que ya está cargada (antes el guardado se cortaba sin aviso).
    if (keyCheck.isConfirmed) await loadUsers({ force: true }).catch(() => {});
    if (!keyCheck.isConfirmed || !(await window.ljVerifyPin({ ...state.users[userId], id: state.users[userId]?.id || userId }, keyCheck.value))) {
      if (keyCheck.isConfirmed) await openSwal({ title: 'Clave incorrecta', html: '<p>No coincide la clave del usuario.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return;
    }

    // Al editar sin selector de fecha disponible se conserva la fecha del análisis (nunca "hoy").
    const date      = (!datePicker && getEditingDate()) || getCurrentDate();
    const { year, month, day } = getDateParts(date);
    // Un análisis NUEVO cuyo guardado falló a mitad de camino (registro escrito, índice no) reusa el mismo id al
    // reintentar: antes se generaba otro y quedaba duplicado.
    if (!state.editingId && !state.pendingRecordId) state.pendingRecordId = makeId('aqr');
    const recordId  = state.editingId || state.pendingRecordId;
    const wasEditing = Boolean(state.editingId);

    Swal.fire({
      title: 'Guardando análisis...',
      html: '<div class="informes-saving-spinner"><sl-spinner class="meta-spinner-login" aria-label="Guardando"></sl-spinner></div>',
      allowOutsideClick: false, allowEscapeKey: false, showConfirmButton: false,
      customClass: { popup: 'ios-alert informes-alert informes-saving-alert', title: 'ios-alert-title', htmlContainer: 'ios-alert-text' }
    });

    try {
      await window.laJamoneraReady;
      const attachmentsSaved = [];
      for (const item of state.attachments) {
        if (item.existing) {
          attachmentsSaved.push({
            name: getAttachmentName(item),
            type: getAttachmentType(item),
            mime: getAttachmentMime(item),
            size: getAttachmentSize(item),
            url: item.url || getAttachmentPreviewUrl(item)
          });
          continue;
        }
        const folder = item.type === 'image' ? 'images' : 'docs';
        const url = await uploadToStorage(item.file, `analisis_quimicos/${year}/${month}/${day}/${recordId}/${folder}`);
        attachmentsSaved.push({ name: item.file.name, type: item.type, mime: item.file.type, size: item.file.size, url });
      }

      const typeMeta = getAnalysisTypeMeta(typeVal);
      const labValue = getLabValue();
      const basePath = `/analisis_quimicos/${year}/${month}/${day}/${recordId}`;
      const payload  = {
        id: recordId, createdAt: state.editingOriginal?.createdAt || Date.now(), updatedAt: Date.now(), reportDate: `${year}-${month}-${day}`,
        userId, userName: state.users[userId].fullName,
        userPosition: state.users[userId].position, userEmail: state.users[userId].email || '',
        analysisType: typeVal, analysisLabel: typeMeta.label,
        html, observations: normalizeValue(analisisObservations?.value),
        sampleId: normalizeValue(analisisSampleId?.value), laboratory: labValue,
        importance: Number(analisisImportanceRange?.value || 50),
        attachments: attachmentsSaved,
        comments: state.editingOriginal?.comments || {}
      };

      await window.dbLaJamoneraRest.write(basePath, payload);
      await window.dbLaJamoneraRest.write(`/analisis_quimicos_index/${year}/${month}/${day}/${recordId}`, {
        id: recordId, reportDate: `${year}-${month}-${day}`,
        userId, userName: state.users[userId].fullName,
        analysisType: typeVal, analysisLabel: typeMeta.label,
        importance: payload.importance, createdAt: payload.createdAt,
        attachmentsCount: attachmentsSaved.length, commentsCount: Object.keys(state.editingOriginal?.comments || {}).length,
        sampleId: payload.sampleId, laboratory: labValue
      });
      if (!wasEditing) state.pendingRecordId = '';

      if (state.editingOriginalPath && state.editingOriginalPath !== basePath) {
        // El análisis cambió de fecha. En Supabase el registro se guarda por id: la escritura de arriba ya lo mudó de
        // día, y escribir null en la ruta vieja lo borra POR ID (se perdía el análisis recién guardado). La copia
        // vieja sólo existe, y sólo hay que borrarla, en el backend anterior (un registro por ruta).
        if (window.LJ_BACKEND !== 'supabase') await window.dbLaJamoneraRest.write(state.editingOriginalPath, null);
        await window.dbLaJamoneraRest.write(`/analisis_quimicos_index/${state.editingOriginal.year}/${state.editingOriginal.month}/${state.editingOriginal.day}/${recordId}`, null);
      }

      state.attachments.forEach((a) => { if (shouldRevokeAttachmentPreview(a)) URL.revokeObjectURL(a.previewUrl); });
      state.attachments = [];
      renderAttachments();
      if (analisisEditor) analisisEditor.innerHTML = '';
      if (analisisObservations) analisisObservations.value = '';
      if (analisisSampleId) analisisSampleId.value = '';
      if (analisisImportanceRange) { analisisImportanceRange.value = '50'; updateImportanceLabel(); }
      selectAnalysisType('');
      updatePreview();
      // El borrador guardado es el del análisis nuevo: una edición no lo descarta.
      if (!wasEditing) clearDraft();
      finishEditing();

      await loadRecordsBoard();
      renderLabSelect();
      Swal.close();
      LJModal.close(analisisModal);
      await openSwal({ title: 'Análisis guardado', html: '<p>El análisis fue almacenado correctamente.</p>', icon: 'success', confirmButtonText: 'Cerrar' });
    } catch (err) {
      Swal.close();
      await openSwal({ title: 'Error al guardar', html: '<p>No se pudo guardar. Reintentá.</p>', icon: 'error', confirmButtonText: 'Entendido' });
    }
  };

  // ── collect records ────────────────────────────────────────────────────────
  const collectRecords = async () => {
    await window.laJamoneraReady;
    let tree = null;
    try { tree = await window.dbLaJamoneraRest.read('/analisis_quimicos_index'); } catch (e) {}
    if (!tree) { try { tree = await window.dbLaJamoneraRest.read('/analisis_quimicos'); } catch (e) {} }
    const out = [];
    if (!tree || typeof tree !== 'object') return out;
    Object.keys(tree).forEach((year) => {
      if (year === 'users') return;
      Object.keys(tree[year] || {}).forEach((month) => {
        Object.keys(tree[year][month] || {}).forEach((day) => {
          Object.keys(tree[year][month][day] || {}).forEach((id) => {
            const r = tree[year][month][day][id];
            if (!r || typeof r !== 'object' || (!r.createdAt && !r.html)) return;
            out.push({ ...r, id: r.id || id, year, month, day });
          });
        });
      });
    });
    out.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
    return out;
  };

  const ensureRecordDetail = async (record) => {
    if (!record?.__indexLite && record?.html) return record;
    const { id, year, month, day } = record || {};
    if (!id || !year || !month || !day) return record;
    try {
      const detail = await window.dbLaJamoneraRest.read(`/analisis_quimicos/${year}/${month}/${day}/${id}`);
      if (!detail || typeof detail !== 'object') return record;
      const merged = { ...record, ...detail, id: detail.id || id, year, month, day, __indexLite: false };
      const idx = state.records.findIndex((r) => r.id === id);
      if (idx >= 0) state.records[idx] = merged;
      const fi  = state.filteredRecords.findIndex((r) => r.id === id);
      if (fi >= 0) state.filteredRecords[fi] = merged;
      return merged;
    } catch (e) { return record; }
  };

  // ── filters ────────────────────────────────────────────────────────────────
  const applyFilters = () => {
    let src = state.records;
    if (state.activeRange) {
      const s = new Date(state.activeRange[0]); s.setHours(0, 0, 0, 0);
      const e = new Date(state.activeRange[1]); e.setHours(23, 59, 59, 999);
      src = src.filter((r) => { const ts = Number(r.createdAt || 0); return ts >= s.getTime() && ts <= e.getTime(); });
    }
    updateTypeCounts(src);
    if (state.activeTypeFilter) src = src.filter((r) => r.analysisType === state.activeTypeFilter);
    state.filteredRecords = src;
  };

  // Contadores de los chips por tipo (sobre el rango de fechas activo). Sin resultados → chip deshabilitado.
  const updateTypeCounts = (records) => {
    if (!analisisTypeFilterPanel) return;
    const counts = {};
    records.forEach((r) => { counts[r.analysisType] = (counts[r.analysisType] || 0) + 1; });
    analisisTypeFilterPanel.querySelectorAll('[data-type-count]').forEach((badge) => {
      const type = badge.dataset.typeCount;
      const n = type ? (counts[type] || 0) : records.length;
      badge.textContent = String(n);
      const chip = badge.closest('.analisis-type-chip');
      if (chip && type) chip.disabled = !n && !chip.classList.contains('active');
    });
  };

  // ── board ──────────────────────────────────────────────────────────────────
  const renderBoardPagination = (total) => {
    if (!analisisPagination) return;
    if (total <= 1) { analisisPagination.innerHTML = ''; return; }
    const cur = state.currentPage;
    const pages = Array.from({ length: total }, (_, i) => i + 1)
      .map((p) => `<sl-button size="small" variant="${p === cur ? 'primary' : 'default'}" class="informes-page-btn" data-page="${p}">${p}</sl-button>`)
      .join('');
    analisisPagination.innerHTML = `<nav class="informes-page-nav" aria-label="Paginación de análisis">
      <sl-button size="small" variant="default" class="informes-page-btn" data-page="${Math.max(1, cur - 1)}"${cur === 1 ? ' disabled' : ''} aria-label="Página anterior" title="Página anterior"><i class="fa-solid fa-chevron-left"></i></sl-button>
      ${pages}
      <sl-button size="small" variant="default" class="informes-page-btn" data-page="${Math.min(total, cur + 1)}"${cur === total ? ' disabled' : ''} aria-label="Página siguiente" title="Página siguiente"><i class="fa-solid fa-chevron-right"></i></sl-button>
    </nav>`;
  };

  const matchesRecordSearch = (record) => {
    const user = state.users[record.userId] || {};
    const haystack = [
      getAnalysisTypeMeta(record.analysisType).label, record.sampleId, record.laboratory,
      user.fullName, record.userName, user.position, record.userPosition,
      record.createdAt ? getDateLabel(record.createdAt) : ''
    ].join(' ').toLowerCase();
    return haystack.includes(state.search);
  };

  const renderRecordsBoard = async () => {
    const seq    = ++boardRenderSeq;
    const isFiltered = state.activeRange || state.activeTypeFilter;
    const baseSource = isFiltered ? state.filteredRecords : state.records;
    const source = state.search ? baseSource.filter(matchesRecordSearch) : baseSource;
    if (!source.length) { setBoardState('empty'); return; }

    if (analisisCardsGrid) analisisCardsGrid.innerHTML = '';

    const total  = Math.max(1, Math.ceil(source.length / RECORDS_PER_PAGE));
    state.currentPage = Math.min(state.currentPage, total);
    const start  = (state.currentPage - 1) * RECORDS_PER_PAGE;
    const items  = await Promise.all(source.slice(start, start + RECORDS_PER_PAGE).map(ensureRecordDetail));
    if (seq !== boardRenderSeq) return;

    analisisCardsGrid.innerHTML = items.map((record) => {
      const user        = state.users[record.userId] || {};
      const typeMeta    = getAnalysisTypeMeta(record.analysisType);
      const importance  = getImportanceMeta(record.importance);
      const displayName = user.fullName || record.userName || 'Usuario';
      const attachments = Array.isArray(record.attachments) ? record.attachments : [];
      const ts          = Number(record.createdAt || 0);
      const d           = ts ? new Date(ts) : null;
      const dateStr     = d ? `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}` : '-';
      const timeStr     = d ? d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '';

      return `<article class="informe-card informe-row analisis-row" data-record-id="${record.id}">
        <div class="informe-row-avatar"><span class="analisis-row-icon" aria-hidden="true">${typeIcon(typeMeta)}</span></div>
        <div class="informe-row-main">
          <div class="informe-row-head">
            <h3 class="informe-row-title">${escapeHtml(typeMeta.label)}${record.sampleId ? ` · <span class="analisis-row-sample">${escapeHtml(record.sampleId)}</span>` : ''}</h3>
            <span class="importance-chip importance-${importance.tone}">${importanceLabelHtml(importance)}</span>
          </div>
          <p class="informe-row-sub">${escapeHtml(displayName)} · ${escapeHtml(user.position || record.userPosition || 'Sin puesto')}</p>
          <div class="informe-row-meta">
            <span><i class="fa-regular fa-calendar"></i> ${dateStr}${timeStr ? `, ${timeStr}` : ''}</span>
            <span><i class="fa-solid fa-flask"></i> ${record.laboratory ? escapeHtml(record.laboratory) : 'Sin laboratorio'}</span>
            <span title="Adjuntos"><i class="fa-solid fa-paperclip"></i> ${attachments.length}</span>
          </div>
        </div>
        <div class="informe-row-actions">
          <div class="informe-row-icons">
            <sl-button variant="default" size="small" class="lj-icon-btn informe-icon-btn" type="button" data-print-record="${record.id}" title="Imprimir" aria-label="Imprimir"><i class="fa-solid fa-print"></i></sl-button>
            <sl-button variant="default" size="small" class="lj-icon-btn informe-icon-btn is-edit" type="button" data-edit-record="${record.id}" title="Editar" aria-label="Editar"><i class="fa-solid fa-pen"></i></sl-button>
            <sl-button variant="default" size="small" class="lj-icon-btn informe-icon-btn danger" type="button" data-delete-record="${record.id}" title="Eliminar" aria-label="Eliminar"><i class="fa-solid fa-trash"></i></sl-button>
          </div>
          <sl-button variant="primary" size="small" class="informe-view-btn" type="button" data-view-record="${record.id}" title="Ver análisis">Ver análisis</sl-button>
        </div>
      </article>`;
    }).join('');
    renderBoardPagination(total);
    setBoardState('data');
  };

  const loadRecordsBoard = async () => {
    setBoardState('loading');
    try {
      state.records = await collectRecords();
      applyFilters();
      await renderRecordsBoard();
    } catch (e) { setBoardState('empty'); }
  };

  // ── view detail ────────────────────────────────────────────────────────────
  const viewRecord = async (recordId) => {
    const record = state.records.find((r) => r.id === recordId);
    if (!record) return;
    const full     = await ensureRecordDetail(record);
    const typeMeta = getAnalysisTypeMeta(full.analysisType);
    const imp      = getImportanceMeta(full.importance);
    const user     = state.users[full.userId] || {};
    const displayName  = user.fullName || full.userName || 'Usuario';
    const attachments  = Array.isArray(full.attachments) ? full.attachments : [];
    const images  = attachments.filter((a) => a.type === 'image');
    const docs    = attachments.filter((a) => a.type !== 'image');

    const imgsHtml = images.length
      ? `<div class="aq-detail-images">
          ${images.map((a, i) => `<figure class="aq-detail-figure" data-view-detail-image="${i}">
            <img src="${escapeHtml(a.url)}" alt="${escapeHtml(a.name)}">
            <figcaption>${escapeHtml(a.name)}</figcaption>
          </figure>`).join('')}
        </div>`
      : '<p class="aq-detail-empty">Sin imágenes.</p>';

    const docsHtml = docs.length
      ? `<ul class="aq-detail-docs">${docs.map((a) => `<li><a href="${escapeHtml(a.url)}" target="_blank" rel="noopener">${escapeHtml(a.name)}</a></li>`).join('')}</ul>`
      : '<p class="aq-detail-empty">Sin documentos.</p>';

    await openSwal({
      ljModal: true,
      title: `${escapeHtml(typeMeta.label)}${full.sampleId ? ` · N° ${escapeHtml(full.sampleId)}` : ''}`,
      tags: `<span class="importance-chip importance-${imp.tone}">${importanceLabelHtml(imp)}</span>`,
      width: 860,
      html: `<div class="aq-detail">
        <div class="report-author-row">
          ${renderUserAvatar({ ...user, fullName: displayName })}
          <div class="report-author-text">
            <strong>${escapeHtml(displayName)}</strong>
            <small>${[user.position ? `<span>${escapeHtml(user.position)}</span>` : '', full.laboratory ? `<span><i class="fa-solid fa-flask" aria-hidden="true"></i> ${escapeHtml(full.laboratory)}</span>` : ''].filter(Boolean).join('<span class="report-author-dot" aria-hidden="true">·</span>') || '<span>Sin puesto</span>'}</small>
          </div>
          <div class="report-author-meta">
            <span>${typeIcon(typeMeta)}${escapeHtml(typeMeta.label)}${full.sampleId ? ` · Muestra ${escapeHtml(full.sampleId)}` : ''}</span>
            <span><i class="fa-regular fa-calendar" aria-hidden="true"></i>${getDateLabel(full.createdAt)}</span>
          </div>
        </div>
        <div class="aq-detail-content">${full.html || '<p>Sin contenido</p>'}</div>
        ${full.observations ? `<div class="aq-detail-obs"><strong>Observaciones</strong><p>${escapeHtml(full.observations)}</p></div>` : ''}
        <div class="aq-detail-section"><h5>Imágenes adjuntas</h5>${imgsHtml}</div>
        <div class="aq-detail-section"><h5>Documentos y PDFs</h5>${docsHtml}</div>
      </div>`,
      showCancelButton: false, confirmButtonText: 'Cerrar',
      customClass: { popup: 'informes-detail-alert', confirmButton: 'secondary' },
      didOpen: () => {
        prepareThumbLoaders('.report-author-row .js-user-photo');
        document.querySelectorAll('[data-view-detail-image]').forEach((fig) => {
          fig.addEventListener('click', () => openViewerWithImages(images, parseInt(fig.dataset.viewDetailImage, 10)));
        });
      }
    });
  };

  // ── edit ───────────────────────────────────────────────────────────────────
  const editRecord = async (recordId) => {
    const record = state.records.find((r) => r.id === recordId);
    if (!record) return;
    const full = await ensureRecordDetail(record);
    // Si el detalle no llegó a cargar, el formulario se abría vacío y al guardar se reemplazaba el análisis completo
    // por lo que hubiera en pantalla (perdiendo contenido y adjuntos).
    if (!normalizeValue(full?.html)) {
      await openSwal({ title: 'No se pudo abrir', html: '<p>No se pudo leer el análisis completo. Revisá la conexión y volvé a intentar.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return;
    }
    await loadUsers({ force: true }).catch(() => {});
    const keyCheck = await promptUserKey();
    if (!keyCheck.isConfirmed) return;
    const user = state.users[full.userId];
    if (!user || !(await window.ljVerifyPin({ ...user, id: user.id || full.userId }, keyCheck.value))) {
      await openSwal({ title: 'Clave incorrecta', html: '<p>No coincide la clave.</p>', icon: 'error', confirmButtonText: 'Entendido' }); return;
    }
    state.editingId = recordId;
    state.editingOriginal = full;
    state.editingOriginalPath = `/analisis_quimicos/${full.year}/${full.month}/${full.day}/${recordId}`;

    LJModal.open(analisisModal);
    await new Promise((res) => setTimeout(res, 400));
    // La carga propia del formulario (usuarios, laboratorios) arranca al abrirlo: si terminaba después de llenar los
    // campos, vaciaba el laboratorio del análisis que se está editando.
    if (initialLoadPromise) await initialLoadPromise.catch(() => {});
    // El formulario muestra la fecha del análisis. Antes quedaba la de hoy y, al guardar, cambiaba de día sin pedirlo.
    const originalDate = getEditingDate();
    if (datePicker && originalDate) datePicker.setDate(originalDate, false);

    if (analisisEditor)         analisisEditor.innerHTML = full.html || '';
    if (analisisObservations)   analisisObservations.value = full.observations || '';
    if (analisisSampleId)       analisisSampleId.value = full.sampleId || '';
    if (analisisImportanceRange) { analisisImportanceRange.value = full.importance || 50; updateImportanceLabel(); }
    if (full.analysisType) selectAnalysisType(full.analysisType);
    if (analisisUserSelect) ljSetSelectValue(analisisUserSelect, full.userId || '');
    renderLabSelect(full.laboratory || '');
    state.attachments.forEach((a) => { if (shouldRevokeAttachmentPreview(a)) URL.revokeObjectURL(a.previewUrl); });
    state.attachments = (Array.isArray(full.attachments) ? full.attachments : []).map(toExistingAttachmentItem);
    renderAttachments();

    state.records = state.records.filter((r) => r.id !== recordId);
    applyFilters();
    updatePreview();
  };

  // ── delete ─────────────────────────────────────────────────────────────────
  const deleteRecord = async (recordId) => {
    const record = state.records.find((r) => r.id === recordId);
    if (!record) return;
    const confirm = await openSwal({
      title: 'Eliminar análisis', html: '<p>Esta acción no se puede deshacer.</p>', icon: 'warning',
      showCancelButton: true, confirmButtonText: 'Eliminar', cancelButtonText: 'Cancelar',
      customClass: { confirmButton: 'danger' }
    });
    if (!confirm.isConfirmed) return;
    await loadUsers({ force: true }).catch(() => {});
    const keyCheck = await promptUserKey();
    if (!keyCheck.isConfirmed) return;
    const user = state.users[record.userId];
    if (!user || !(await window.ljVerifyPin({ ...user, id: user.id || record.userId }, keyCheck.value))) {
      await openSwal({ title: 'Clave incorrecta', html: '<p>No coincide la clave.</p>', icon: 'error', confirmButtonText: 'Entendido' }); return;
    }
    try {
      await window.laJamoneraReady;
      await window.dbLaJamoneraRest.write(`/analisis_quimicos/${record.year}/${record.month}/${record.day}/${recordId}`, null);
      await window.dbLaJamoneraRest.write(`/analisis_quimicos_index/${record.year}/${record.month}/${record.day}/${recordId}`, null);
      state.records = state.records.filter((r) => r.id !== recordId);
      applyFilters();
      await renderRecordsBoard();
      window.laJamoneraNotify?.show({ type: 'success', title: 'Eliminado', message: 'Análisis eliminado.' });
    } catch (e) {
      await openSwal({ title: 'Error', html: '<p>No se pudo eliminar.</p>', icon: 'error', confirmButtonText: 'Entendido' });
    }
  };

  // ── print ──────────────────────────────────────────────────────────────────
  const printRecord = async (recordId) => {
    const record = state.records.find((r) => r.id === recordId);
    if (!record) return;
    const full     = await ensureRecordDetail(record);
    const typeMeta = getAnalysisTypeMeta(full.analysisType);
    const user     = state.users[full.userId] || {};

    const choice = await openSwal({
      title: 'Imprimir análisis', html: '<p>¿Incluir imágenes adjuntas?</p>',
      showDenyButton: true, showCancelButton: true,
      confirmButtonText: 'Con imágenes', denyButtonText: 'Sin imágenes', cancelButtonText: 'Cancelar',
      scrollbarPadding: false, scrollBehavior: 'inside',
      customClass: { confirmButton: 'success', denyButton: 'secondary', cancelButton: 'secondary' }
    });
    if (!choice.isConfirmed && !choice.isDenied) return;

    const attachments = Array.isArray(full.attachments) ? full.attachments : [];
    const images  = choice.isConfirmed ? attachments.filter((a) => a.type === 'image') : [];
    const docs    = attachments.filter((a) => a.type !== 'image');

    const win = window.open('', '_blank', 'width=1300,height=900');
    if (!win) return;

    win.document.write(`<!DOCTYPE html><html><head><title>Análisis ${escapeHtml(typeMeta.label)}</title>
      <style>body{font-family:Inter,Arial,sans-serif;padding:24px;color:#1f2a44}h1{font-size:22px;margin:0 0 6px}.meta{margin:0 0 14px;color:#55607f;font-size:13px}.content{border:1px solid #d7def2;border-radius:12px;padding:14px;background:#fff}mark{background:#fff3cd;padding:1px 3px;border-radius:3px}.obs{background:#fffbea;border:1px solid #f0d060;border-radius:10px;padding:10px 14px;margin-top:10px}.print-logo{display:block;margin:0 auto 10px;max-height:50px;width:auto}</style>
      </head><body>
      <img src="${escapeHtml(new URL('./IMG/ABR LOGO.png', window.location.href).href)}" alt="ABR" class="print-logo">
      <h1>Análisis químico — ${escapeHtml(typeMeta.label)}</h1>
      <p class="meta"><strong>Usuario:</strong> ${escapeHtml(user.fullName || full.userName || '-')} · <strong>Fecha:</strong> ${getDateLabel(full.createdAt)}${full.sampleId ? ` · <strong>Muestra:</strong> ${escapeHtml(full.sampleId)}` : ''}${full.laboratory ? ` · <strong>Lab:</strong> ${escapeHtml(full.laboratory)}` : ''}</p>
      <section class="content">${full.html || '<p>Sin contenido</p>'}</section>
      ${full.observations ? `<div class="obs"><strong>Observaciones:</strong><p style="margin:4px 0 0;">${escapeHtml(full.observations)}</p></div>` : ''}
      <h2 style="margin:16px 0 8px;font-size:16px;">Imágenes adjuntas</h2>
      ${images.length ? `<div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));">${images.map((a,i) => `<figure style="margin:0;border:1px solid #d7def2;border-radius:10px;padding:8px;"><img src="${escapeHtml(a.url)}" style="width:100%;max-height:260px;object-fit:contain;border-radius:8px;"><figcaption style="font-size:11px;color:#4b5f8e;margin-top:4px;">${escapeHtml(a.name||`Imagen ${i+1}`)}</figcaption></figure>`).join('')}</div>` : '<p style="color:#5a6482;">Sin imágenes.</p>'}
      <h2 style="margin:16px 0 8px;font-size:16px;">Documentos</h2>
      ${docs.length ? `<ul style="padding-left:18px;">${docs.map((a) => `<li><a href="${escapeHtml(a.url)}" target="_blank">${escapeHtml(a.name)}</a></li>`).join('')}</ul>` : '<p style="color:#5a6482;">Sin documentos.</p>'}
      </body></html>`);
    win.document.close(); win.focus();
    await new Promise((res) => {
      const imgs = [...(win.document.images || [])];
      if (!imgs.length) { res(); return; }
      let n = 0;
      imgs.forEach((img) => { const d = () => { n++; if (n >= imgs.length) res(); }; if (img.complete) d(); else { img.addEventListener('load', d, {once:true}); img.addEventListener('error', d, {once:true}); } });
    });
    win.print();
  };

  // ── image viewer ───────────────────────────────────────────────────────────
  // Visor propio sobre sl-dialog: se apila sobre el modal/alerta abiertos por orden de apertura.
  const ensureImageViewer = () => {
    if (!imageViewerModal && imageViewerModalEl) {
      imageViewerModal = { show: () => LJModal.open(imageViewerModalEl), hide: () => LJModal.close(imageViewerModalEl) };
    }
  };

  const openViewerWithImages = (images, startIndex = 0) => {
    ensureImageViewer();
    if (!imageViewerModal || !images.length) return;
    state.viewerImages = images; state.imageViewerIndex = startIndex; state.viewerScale = 1;
    showViewerImage(startIndex);
    imageViewerModal.show();
  };

  const showViewerImage = (idx) => {
    if (!viewerImage) return;
    const safeIdx = Math.max(0, Math.min(state.viewerImages.length - 1, idx));
    state.imageViewerIndex = safeIdx; state.viewerScale = 1;
    viewerImage.style.transform = 'scale(1)';
    if (viewerStageSpinner) viewerStageSpinner.style.display = '';
    viewerImage.classList.remove('is-loaded');
    viewerImage.src = '';
    const img = state.viewerImages[safeIdx];
    if (img?.url) {
      viewerImage.onload  = () => { viewerImage.classList.add('is-loaded'); if (viewerStageSpinner) viewerStageSpinner.style.display = 'none'; };
      viewerImage.onerror = () => { if (viewerStageSpinner) viewerStageSpinner.style.display = 'none'; };
      viewerImage.src = img.url;
    }
  };

  viewerPrevBtn?.addEventListener('click', () => showViewerImage(state.imageViewerIndex - 1));
  viewerNextBtn?.addEventListener('click', () => showViewerImage(state.imageViewerIndex + 1));
  viewerBackBtn?.addEventListener('click', () => imageViewerModal?.hide());
  viewerZoomInBtn?.addEventListener('click',  () => { state.viewerScale = Math.min(4, state.viewerScale + 0.25); if (viewerImage) viewerImage.style.transform = `scale(${state.viewerScale})`; });
  viewerZoomOutBtn?.addEventListener('click', () => { state.viewerScale = Math.max(0.5, state.viewerScale - 0.25); if (viewerImage) viewerImage.style.transform = `scale(${state.viewerScale})`; });

  // ── date filter (igual patrón que Informes.js) ─────────────────────────────
  const setupDateFilter = () => {
    if (!openFilterAnalisisBtn || !analisisFilterInput || !window.flatpickr) return;

    filterPicker = flatpickr(analisisFilterInput, {
      mode: 'range',
      dateFormat: 'Y-m-d',
      locale: window.flatpickr?.l10ns?.es || undefined,
      positionElement: openFilterAnalisisBtn,
      appendTo: openFilterAnalisisBtn.parentElement,
      disableMobile: true,
      onReady: (_d, _s, fp) => {
        fp.calendarContainer.classList.add('informes-filter-calendar');
      },
      onClose: (selectedDates) => {
        if (selectedDates.length === 2) {
          state.activeRange = [selectedDates[0], selectedDates[1]];
          clearFilterAnalisisBtn?.classList.remove('d-none');
          applyFilters(); state.currentPage = 1;
          void renderRecordsBoard();
        }
      }
    });

    openFilterAnalisisBtn.addEventListener('click', () => {
      if (filterPicker) { filterPicker.redraw(); filterPicker.open(); }
    });

    clearFilterAnalisisBtn?.addEventListener('click', () => {
      if (filterPicker) filterPicker.clear();
      state.activeRange = null;
      clearFilterAnalisisBtn.classList.add('d-none');
      applyFilters(); state.currentPage = 1;
      void renderRecordsBoard();
    });
  };

  // ── type filter chips ──────────────────────────────────────────────────────
  const setupTypeFilter = () => {
    analisisTypeFilterPanel?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-type-filter]');
      if (!chip) return;
      analisisTypeFilterPanel.querySelectorAll('.analisis-type-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.activeTypeFilter = chip.dataset.typeFilter;
      state.currentPage = 1;
      applyFilters();
      void renderRecordsBoard();
    });
  };

  // ── event wiring ───────────────────────────────────────────────────────────
  analisisPagination?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-page]');
    if (!btn) return;
    state.currentPage = parseInt(btn.dataset.page, 10);
    void renderRecordsBoard();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  analisisCardsGrid?.addEventListener('click', async (e) => {
    if (e.target.closest('[data-view-record]'))   { await viewRecord(e.target.closest('[data-view-record]').dataset.viewRecord); return; }
    if (e.target.closest('[data-edit-record]'))   { await editRecord(e.target.closest('[data-edit-record]').dataset.editRecord); return; }
    if (e.target.closest('[data-delete-record]')) { await deleteRecord(e.target.closest('[data-delete-record]').dataset.deleteRecord); return; }
    if (e.target.closest('[data-print-record]'))  { await printRecord(e.target.closest('[data-print-record]').dataset.printRecord); return; }
  });

  // Editar o eliminar una persona pide su clave, igual que en Informes (son las mismas personas). Antes acá se podía
  // cambiar la clave de cualquiera sin conocerla y después firmar informes y análisis en su nombre.
  const verifyUserPin = async (user, userId) => {
    const keyCheck = await promptUserKey();
    if (!keyCheck.isConfirmed) return false;
    if (!(await window.ljVerifyPin({ ...user, id: user.id || userId }, keyCheck.value))) {
      await openSwal({ title: 'Clave incorrecta', html: '<p>No coincide la clave del usuario.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      return false;
    }
    return true;
  };

  analisisUsersList?.addEventListener('click', async (e) => {
    if (e.target.closest('[data-user-edit]')) {
      const uid = e.target.closest('[data-user-edit]').dataset.userEdit;
      const user = state.users[uid];
      if (!user || !(await verifyUserPin(user, uid))) return;
      try {
        await openUserForm(user);
      } catch (error) {
        await openSwal({ title: 'No se pudo guardar', html: '<p>No se pudo guardar la persona. Revisá la conexión y volvé a intentar.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      }
      return;
    }
    if (e.target.closest('[data-user-delete]')) {
      const uid = e.target.closest('[data-user-delete]').dataset.userDelete;
      const user = state.users[uid];
      if (!user || !(await verifyUserPin(user, uid))) return;
      const ok  = await openSwal({ title: 'Eliminar usuario', html: `<p>Se eliminará a ${escapeHtml(user.fullName || 'esta persona')}.</p>`, icon: 'warning', showCancelButton: true, confirmButtonText: 'Eliminar', cancelButtonText: 'Cancelar', customClass: { confirmButton: 'danger' } });
      if (!ok.isConfirmed) return;
      try {
        await window.dbLaJamoneraRest.write(`/informes/users/${uid}`, null);
      } catch (error) {
        await openSwal({ title: 'No se pudo eliminar', html: '<p>Revisá la conexión y volvé a intentar.</p>', icon: 'error', confirmButtonText: 'Entendido' });
        return;
      }
      delete state.users[uid];
      renderUsers();
    }
  });

  analisisTypeSelector?.addEventListener('click', (e) => {
    const opt = e.target.closest('.analisis-type-option');
    if (!opt) return;
    selectAnalysisType(opt.dataset.type);
    saveDraft();
  });

  analisisUserSelect?.addEventListener('change', async () => {
    if (ljSelectValue(analisisUserSelect) === 'create') {
      ljSetSelectValue(analisisUserSelect, '');
      const id = await openUserForm();
      if (id) ljSetSelectValue(analisisUserSelect, id);
    }
  });

  openAnalisisUserFormBtn?.addEventListener('click', () => openUserForm());
  analisisImportanceRange?.addEventListener('input', () => { updateImportanceLabel(); saveDraft(); });
  analisisObservations?.addEventListener('input', saveDraft);

  analisisAttachFilesBtn?.addEventListener('click', () => analisisAttachmentsInput?.click());
  analisisAttachmentsInput?.addEventListener('change', () => {
    Array.from(analisisAttachmentsInput.files || []).forEach((file) => {
      if (file.size > MAX_UPLOAD_SIZE_BYTES) { window.laJamoneraNotify?.show({ type: 'error', title: 'Archivo muy grande', message: `${file.name} supera los 10 MB.` }); return; }
      const type = file.type.startsWith('image/') ? 'image' : 'doc';
      state.attachments.push({ id: makeId('att'), file, type, previewUrl: type === 'image' ? URL.createObjectURL(file) : null });
    });
    analisisAttachmentsInput.value = '';
    renderAttachments();
  });

  analisisAttachmentsGrid?.addEventListener('click', (e) => {
    if (e.target.closest('[data-view-image]')) {
      const idx    = parseInt(e.target.closest('[data-view-image]').dataset.viewImage, 10);
      const images = state.attachments.filter((a) => getAttachmentType(a) === 'image').map((a) => ({ url: getAttachmentPreviewUrl(a), name: getAttachmentName(a) }));
      const imgIdx = state.attachments.slice(0, idx + 1).filter((a) => getAttachmentType(a) === 'image').length - 1;
      openViewerWithImages(images, Math.max(0, imgIdx)); return;
    }
    if (e.target.closest('[data-remove-attachment]')) {
      const idx  = parseInt(e.target.closest('[data-remove-attachment]').dataset.removeAttachment, 10);
      const item = state.attachments[idx];
      if (shouldRevokeAttachmentPreview(item)) URL.revokeObjectURL(item.previewUrl);
      state.attachments.splice(idx, 1);
      renderAttachments();
    }
  });

  saveAnalisisBtn?.addEventListener('click', saveAnalisis);

  const resetAnalisisForm = () => {
    if (analisisEditor)         analisisEditor.innerHTML = '';
    if (analisisObservations)   analisisObservations.value = '';
    if (analisisSampleId)       analisisSampleId.value = '';
    if (analisisImportanceRange) { analisisImportanceRange.value = '50'; updateImportanceLabel(); }
    state.attachments.forEach((a) => { if (shouldRevokeAttachmentPreview(a)) URL.revokeObjectURL(a.previewUrl); });
    state.attachments = [];
    renderAttachments();
    selectAnalysisType('');
    renderLabSelect();
    updatePreview();
  };

  // Termina la edición en curso (guardada o descartada). Devuelve true si había una.
  function finishEditing() {
    const wasEditing = Boolean(state.editingId);
    state.editingId = null;
    state.editingOriginal = null;
    state.editingOriginalPath = null;
    // El selector vuelve a hoy para que el próximo análisis nuevo no herede la fecha del que se editó.
    if (wasEditing && datePicker) datePicker.setDate(new Date(), false);
    return wasEditing;
  }

  clearAnalisisBtn?.addEventListener('click', async () => {
    const ok = await openSwal({ title: 'Borrar todo', html: '<p>¿Borrar el análisis en progreso?</p>', icon: 'warning', showCancelButton: true, confirmButtonText: 'Borrar', cancelButtonText: 'Cancelar' });
    if (!ok.isConfirmed) return;
    resetAnalisisForm();
    // Descartar una edición vuelve a mostrar el análisis en el tablero y no toca el borrador del análisis nuevo.
    if (finishEditing()) loadRecordsBoard();
    else clearDraft();
  });

  // Cerrar el formulario sin guardar descarta la edición. Antes quedaba "editando" en memoria: el formulario seguía
  // con el análisis viejo y el siguiente «Nuevo análisis» se guardaba encima de ese registro.
  LJModal.on(analisisModal, 'hide', () => {
    if (!state.editingId) return;
    resetAnalisisForm();
    finishEditing();
    loadRecordsBoard();
  });

  analisisFormatIABtn?.addEventListener('click', formatWithIA);

  // Buscador de la lista (filtra lo ya cargado: tipo, muestra, laboratorio, usuario, fecha).
  const analisisSearchInput = document.getElementById('analisisSearchInput');
  let analisisSearchTimer = null;
  analisisSearchInput?.addEventListener('sl-input', () => {
    clearTimeout(analisisSearchTimer);
    analisisSearchTimer = setTimeout(() => {
      state.search = normalizeLower(analisisSearchInput.value);
      state.currentPage = 1;
      void renderRecordsBoard();
    }, 200);
  });

  // Sección plegable de usuarios en el modal (como "Familias" en ingredientes).
  const analisisUsersToggle = document.getElementById('analisisUsersToggle');
  analisisUsersToggle?.addEventListener('click', () => {
    const collapse = !analisisUsersList.classList.contains('d-none');
    analisisUsersList.classList.toggle('d-none', collapse);
    analisisUsersToggle.setAttribute('aria-expanded', String(!collapse));
    const icon = analisisUsersToggle.querySelector('i');
    if (icon) icon.className = `fa-solid ${collapse ? 'fa-chevron-right' : 'fa-chevron-down'}`;
  });

  // ── init ───────────────────────────────────────────────────────────────────
  const loadData = async () => {
    setModalState('loading');
    try {
      await loadUsers();
      renderAttachments();
      setModalState('data');
      renderLabSelect();
      restoreDraft();
      updateImportanceLabel();
    } catch (e) {
      await openSwal({ title: 'Error', html: '<p>No se pudieron cargar los datos.</p>', icon: 'error', confirmButtonText: 'Entendido' });
      setModalState('data');
    }
  };

  const ensureInitialLoad = async () => {
    if (initialLoadPromise) return initialLoadPromise;
    initialLoadPromise = loadData();
    try { await initialLoadPromise; } finally { initialLoadPromise = null; }
  };

  setupEditorToolbar();
  setupDateFilter();
  setupTypeFilter();

  LJModal.on(analisisModal, 'show', () => {
    if (!datePicker && window.flatpickr) {
      datePicker = flatpickr(analisisDateInput, { dateFormat: 'd/m/Y', defaultDate: new Date(), locale: window.flatpickr?.l10ns?.es || undefined });
    }
    ensureImageViewer();
    updatePreview();
    updateImportanceLabel();
    ensureInitialLoad();
  });

  window.laJamoneraReady?.then(async () => {
    state.records = await collectRecords();
    applyFilters();
    await renderRecordsBoard();
    renderLabSelect();
  }).catch(() => setBoardState('empty'));

})();
