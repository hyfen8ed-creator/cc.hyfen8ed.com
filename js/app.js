/* ==========================================================================
   hyFen8ed Chord Charts (cc.hyfen8ed.com)
   Main Application Controller — Studio, Setlists, PWA, PDF Import & SBP Export
   ========================================================================== */

(function () {
  'use strict';

  const CE = window.ChordEngine;
  const AF = window.AudioFretboard;

  const STORAGE_KEYS = {
    SONGS: 'hyfen8ed_cc_songs_v1',
    SETLISTS: 'hyfen8ed_cc_setlists_v1',
    PREFS: 'hyfen8ed_cc_prefs_v1',
    PEDAL: 'hyfen8ed_cc_pedal_v1'
  };

  const PEDAL_ACTIONS = [
    { value: 'scroll-down', label: 'Scroll Down' },
    { value: 'scroll-up', label: 'Scroll Up' },
    { value: 'next-section', label: 'Next Section (Verse / Chorus)' },
    { value: 'prev-section', label: 'Previous Section' },
    { value: 'next-song', label: 'Next Song (Setlist / Library)' },
    { value: 'prev-song', label: 'Previous Song (Setlist / Library)' },
    { value: 'toggle-autoscroll', label: 'Toggle Auto-Scroll (Play / Pause)' },
    { value: 'toggle-rehearse', label: 'Toggle Rehearse Fullscreen View' },
    { value: 'strum-chord', label: 'Strum Preview Chord' },
    { value: 'none', label: 'Disabled (None)' }
  ];

  const PEDAL_PRESETS = {
    'pgup-pgdn': [
      { id: 'sw-1', label: 'Left Pedal', triggerCode: 'key:PageUp', triggerDisplay: 'PageUp', action: 'scroll-up' },
      { id: 'sw-2', label: 'Right Pedal', triggerCode: 'key:PageDown', triggerDisplay: 'PageDown', action: 'scroll-down' }
    ],
    'up-down': [
      { id: 'sw-1', label: 'Left Pedal', triggerCode: 'key:ArrowUp', triggerDisplay: 'ArrowUp', action: 'scroll-up' },
      { id: 'sw-2', label: 'Right Pedal', triggerCode: 'key:ArrowDown', triggerDisplay: 'ArrowDown', action: 'scroll-down' }
    ],
    'left-right': [
      { id: 'sw-1', label: 'Left Pedal', triggerCode: 'key:ArrowLeft', triggerDisplay: 'ArrowLeft', action: 'scroll-up' },
      { id: 'sw-2', label: 'Right Pedal', triggerCode: 'key:ArrowRight', triggerDisplay: 'ArrowRight', action: 'scroll-down' }
    ],
    'space-back': [
      { id: 'sw-1', label: 'Back Switch', triggerCode: 'key:Backspace', triggerDisplay: 'Backspace', action: 'scroll-up' },
      { id: 'sw-2', label: 'Main Pedal', triggerCode: 'key:Space', triggerDisplay: 'Space', action: 'scroll-down' }
    ],
    '4-switch': [
      { id: 'sw-1', label: 'Pedal 1 (Up)', triggerCode: 'key:PageUp', triggerDisplay: 'PageUp', action: 'scroll-up' },
      { id: 'sw-2', label: 'Pedal 2 (Down)', triggerCode: 'key:PageDown', triggerDisplay: 'PageDown', action: 'scroll-down' },
      { id: 'sw-3', label: 'Pedal 3 (Prev)', triggerCode: 'key:ArrowLeft', triggerDisplay: 'ArrowLeft', action: 'prev-song' },
      { id: 'sw-4', label: 'Pedal 4 (Next)', triggerCode: 'key:ArrowRight', triggerDisplay: 'ArrowRight', action: 'next-song' }
    ]
  };

  function getDefaultPedalConfig() {
    return {
      enabled: true,
      scrollStepPct: 65,
      debounceMs: 180,
      smoothScroll: true,
      wrapSetlistAtEdges: true,
      showHudToast: true,
      bindings: structuredClone(PEDAL_PRESETS['4-switch'])
    };
  }

  // Application State
  const state = {
    songs: [],
    setlists: [],
    activeSongId: null,
    activeSetlistId: null,
    transposeSemitones: 0,
    capoOverride: null,        // null = use song's {capo} directive
    capoDisplayMode: 'shapes', // 'shapes' | 'dual' | 'concert'
    accidentalPref: 'auto',    // 'auto' | 'sharps' | 'flats'
    voicingMode: 'full',       // 'full' | 'root' | 'bass' | 'nashville'
    showDiagrams: true,
    instrumentFilter: 'all',
    fontSize: 19,
    twoColumns: false,
    rehearseMode: false,
    selectedPreviewChord: 'G',
    autoScrollActive: false,
    autoScrollSpeed: 3,
    deferredInstallPrompt: null,
    pedal: getDefaultPedalConfig(),
    learningSwitchId: null,
    midiConnected: false,
    columns: {
      left: { open: true, pinned: false },
      center: { open: true, pinned: false },
      right: { open: true, pinned: false }
    },
    preRehearseColumns: null
  };

  // Per-song Undo / Redo history: { [songId]: { entries: [{ text, selStart, selEnd, ts }], index: number } }
  const lyricHistory = {};
  let isApplyingHistory = false;

  let autoScrollRaf = null;
  let autoScrollAccum = 0;
  let toastTimer = null;
  let pedalLastTriggerTs = 0;
  let pedalFlashTimer = null;

  // DOM Cache
  const el = {};

  function cacheDom() {
    const ids = [
      'studio-grid', 'global-drop-veil', 'pwa-status-pill', 'pedal-status-pill',
      'btn-open-import', 'btn-rehearse-mode', 'btn-print-pdf', 'btn-open-settings', 'btn-export-sbp', 'btn-install-pwa',
      'tab-btn-editor', 'tab-btn-library', 'tab-btn-setlists',
      'left-view-editor', 'left-view-library', 'left-view-setlists', 'song-count-badge',
      'input-meta-title', 'input-meta-artist', 'input-meta-tempo', 'input-meta-time',
      'btn-auto-convert-ug', 'btn-lyric-undo', 'btn-lyric-redo', 'chordpro-textarea', 'save-indicator', 'btn-new-song', 'btn-duplicate-song',
      'input-search-songs', 'btn-new-song-lib', 'song-library-list', 'btn-backup-json', 'input-restore-json',
      'select-active-setlist', 'btn-new-setlist', 'btn-delete-setlist',
      'select-add-to-setlist', 'btn-add-song-to-setlist', 'setlist-songs-list',
      'setlist-stepper', 'btn-prev-set-song', 'setlist-pos-label', 'btn-next-set-song',
      'range-font-size', 'label-font-size', 'btn-toggle-columns', 'btn-autoscroll', 'range-scroll-speed',
      'pane-left', 'pane-center', 'pane-center-scroller', 'pane-right',
      'top-toggle-left', 'top-toggle-center', 'top-toggle-right',
      'btn-pin-left', 'btn-pin-center', 'btn-pin-right',
      'btn-shut-left', 'btn-shut-center', 'btn-shut-right',
      'chart-sheet', 'sheet-title', 'sheet-artist',
      'badge-sung-key', 'badge-capo-wrap', 'badge-capo-label', 'badge-play-shapes', 'badge-tempo-wrap', 'badge-tempo',
      'sheet-form-strip', 'sheet-global-notes', 'sheet-sections',
      'sheet-chord-footer', 'footer-shape-mode-label', 'sheet-chord-diagrams',
      'key-picker-grid', 'btn-semi-down', 'btn-key-reset', 'btn-semi-up',
      'capo-summary-tag', 'select-capo', 'select-capo-display', 'capo-suggestions',
      'chk-show-diagrams', 'btn-reset-form', 'form-builder-list', 'select-add-section-form', 'btn-append-form-sec',
      'key-palette-grid', 'preview-svg-slot', 'preview-chord-name', 'preview-chord-hint',
      'btn-strum-preview', 'btn-insert-preview-chord',
      'select-instrument-filter', 'instrument-notes-list', 'form-add-note', 'select-new-note-inst', 'input-new-note-text',
      'dialog-import', 'modal-dropzone', 'input-import-file', 'textarea-paste-import', 'import-status-msg', 'btn-confirm-paste-import',
      'dialog-export-sbp', 'chk-export-custom-form', 'sbp-export-preview', 'btn-copy-sbp-clipboard', 'btn-save-pro-file',
      'dialog-install-help',
      'dialog-settings', 'chk-pedal-enabled', 'btn-connect-midi', 'btn-add-pedal-switch', 'pedal-bindings-list',
      'range-pedal-scroll-pct', 'label-pedal-scroll-pct', 'range-pedal-debounce', 'label-pedal-debounce',
      'chk-pedal-smooth-scroll', 'chk-pedal-wrap-setlist', 'chk-pedal-hud-toast',
      'pedal-test-monitor', 'pedal-test-dot', 'pedal-test-text', 'btn-reset-pedal-defaults',
      'toast'
    ];
    for (const id of ids) {
      el[id] = document.getElementById(id);
    }
  }

  /* ========================================================================
     Persistence & Initialization
     ======================================================================== */
  function loadState() {
    try {
      const savedSongs = localStorage.getItem(STORAGE_KEYS.SONGS);
      state.songs = savedSongs ? JSON.parse(savedSongs) : structuredClone(window.STARTER_SONGS || []);
      if (!Array.isArray(state.songs) || state.songs.length === 0) {
        state.songs = structuredClone(window.STARTER_SONGS || []);
      }

      const savedSets = localStorage.getItem(STORAGE_KEYS.SETLISTS);
      state.setlists = savedSets ? JSON.parse(savedSets) : structuredClone(window.STARTER_SETLISTS || []);
      if (!Array.isArray(state.setlists)) state.setlists = [];

      const savedPrefs = localStorage.getItem(STORAGE_KEYS.PREFS);
      if (savedPrefs) {
        const p = JSON.parse(savedPrefs);
        if (p.fontSize) state.fontSize = p.fontSize;
        if (typeof p.twoColumns === 'boolean') state.twoColumns = p.twoColumns;
        if (typeof p.showDiagrams === 'boolean') state.showDiagrams = p.showDiagrams;
        if (p.capoDisplayMode) state.capoDisplayMode = p.capoDisplayMode;
        if (p.activeSongId && state.songs.some((s) => s.id === p.activeSongId)) {
          state.activeSongId = p.activeSongId;
        }
        if (p.columns && typeof p.columns === 'object') {
          for (const key of ['left', 'center', 'right']) {
            if (p.columns[key]) {
              state.columns[key].open = p.columns[key].open !== false;
              state.columns[key].pinned = !!p.columns[key].pinned;
            }
          }
          // Guarantee at least one column is open on boot
          if (!state.columns.left.open && !state.columns.center.open && !state.columns.right.open) {
            state.columns.center.open = true;
          }
        }
      }
      const savedPedal = localStorage.getItem(STORAGE_KEYS.PEDAL);
      if (savedPedal) {
        const parsedPedal = JSON.parse(savedPedal);
        state.pedal = {
          ...getDefaultPedalConfig(),
          ...parsedPedal,
          bindings: Array.isArray(parsedPedal.bindings) && parsedPedal.bindings.length > 0
            ? parsedPedal.bindings
            : getDefaultPedalConfig().bindings
        };
      }
    } catch (err) {
      console.warn('Restoring default starter songs:', err);
      state.songs = structuredClone(window.STARTER_SONGS || []);
      state.setlists = structuredClone(window.STARTER_SETLISTS || []);
    }

    if (!state.activeSongId && state.songs[0]) {
      state.activeSongId = state.songs[0].id;
    }
    if (!state.activeSetlistId && state.setlists[0]) {
      state.activeSetlistId = state.setlists[0].id;
    }
  }

  function saveSongs() {
    localStorage.setItem(STORAGE_KEYS.SONGS, JSON.stringify(state.songs));
    if (el['save-indicator']) {
      const now = new Date();
      el['save-indicator'].textContent = `Saved offline · ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
  }

  function saveSetlists() {
    localStorage.setItem(STORAGE_KEYS.SETLISTS, JSON.stringify(state.setlists));
  }

  function savePrefs() {
    localStorage.setItem(
      STORAGE_KEYS.PREFS,
      JSON.stringify({
        fontSize: state.fontSize,
        twoColumns: state.twoColumns,
        showDiagrams: state.showDiagrams,
        capoDisplayMode: state.capoDisplayMode,
        activeSongId: state.activeSongId,
        columns: state.columns
      })
    );
  }

  function savePedalConfig() {
    localStorage.setItem(STORAGE_KEYS.PEDAL, JSON.stringify(state.pedal));
    renderPedalStatusPill();
  }

  function getActiveSong() {
    return state.songs.find((s) => s.id === state.activeSongId) || state.songs[0];
  }

  function showToast(msg) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 2800);
  }

  /* ========================================================================
     Musical Calculations & Rendering
     ======================================================================== */
  function computeMusicalContext(parsedDoc) {
    const rawKey = (parsedDoc.meta.key || 'G').trim();
    const isMinorKey = /m$/i.test(rawKey) && !/maj/i.test(rawKey);
    const rawKeyRoot = isMinorKey ? rawKey.slice(0, -1) : rawKey;
    const baseKeySemi = CE.parseNoteSemitone(rawKeyRoot) ?? 7;

    const sungKeySemi = ((baseKeySemi + state.transposeSemitones) % 12 + 12) % 12;
    const preferFlatsInitial = state.accidentalPref === 'flats' ||
      (state.accidentalPref === 'auto' && [5, 10, 3, 8, 1, 6].includes(sungKeySemi) && !isMinorKey);
    const sungKeyRootName = CE.semitoneToNote(sungKeySemi, preferFlatsInitial);
    const sungKey = sungKeyRootName + (isMinorKey ? 'm' : '');
    const useFlatsConcert = CE.shouldUseFlats(sungKey, state.accidentalPref);

    const activeCapo = state.capoOverride !== null ? state.capoOverride : (parsedDoc.meta.capo || 0);
    const shapeKeySemi = ((sungKeySemi - activeCapo) % 12 + 12) % 12;
    const shapeKeyRoot = CE.semitoneToNote(shapeKeySemi, state.accidentalPref === 'flats');
    const shapeKey = shapeKeyRoot + (isMinorKey ? 'm' : '');
    const useFlatsShapes = CE.shouldUseFlats(shapeKey, state.accidentalPref);

    return {
      isMinorKey,
      baseKeySemi,
      sungKeySemi,
      sungKeyRootName,
      sungKey,
      useFlatsConcert,
      activeCapo,
      shapeKeySemi,
      shapeKey,
      useFlatsShapes
    };
  }

  function getCenterScroller() {
    return el['pane-center-scroller'] || el['pane-center'];
  }

  /* ========================================================================
     Lyric Editor Undo / Redo History Engine
     ======================================================================== */
  function ensureSongHistory(song) {
    if (!song) return null;
    if (!lyricHistory[song.id]) {
      lyricHistory[song.id] = {
        entries: [{ text: song.chordPro || '', selStart: 0, selEnd: 0, ts: 0 }],
        index: 0
      };
    }
    return lyricHistory[song.id];
  }

  function updateUndoRedoButtons() {
    if (!el['btn-lyric-undo'] || !el['btn-lyric-redo']) return;
    const song = getActiveSong();
    const h = ensureSongHistory(song);
    if (!h) {
      el['btn-lyric-undo'].disabled = true;
      el['btn-lyric-redo'].disabled = true;
      return;
    }
    el['btn-lyric-undo'].disabled = h.index <= 0;
    el['btn-lyric-redo'].disabled = h.index >= h.entries.length - 1;
  }

  function recordLyricHistory(song, newText, selStart = null, selEnd = null, coalesce = false) {
    if (!song || isApplyingHistory) return;
    const h = ensureSongHistory(song);
    const ta = el['chordpro-textarea'];
    const sStart = selStart !== null ? selStart : (ta?.selectionStart ?? newText.length);
    const sEnd = selEnd !== null ? selEnd : (ta?.selectionEnd ?? sStart);
    const current = h.entries[h.index];

    if (current && current.text === newText) {
      current.selStart = sStart;
      current.selEnd = sEnd;
      updateUndoRedoButtons();
      return;
    }

    // Truncate forward redo stack when a new edit happens
    if (h.index < h.entries.length - 1) {
      h.entries = h.entries.slice(0, h.index + 1);
    }

    const now = Date.now();
    const addedChar = newText.length === (current?.text.length || 0) + 1
      ? newText[Math.max(0, sStart - 1)]
      : '';
    const isBoundaryChar = addedChar === ' ' || addedChar === '\n' || addedChar === '[' || addedChar === ']' || addedChar === '}';

    if (coalesce && h.index > 0 && !isBoundaryChar && now - current.ts < 480) {
      current.text = newText;
      current.selStart = sStart;
      current.selEnd = sEnd;
      current.ts = now;
    } else {
      h.entries.push({ text: newText, selStart: sStart, selEnd: sEnd, ts: now });
      if (h.entries.length > 150) {
        h.entries.shift();
      }
      h.index = h.entries.length - 1;
    }
    updateUndoRedoButtons();
  }

  function applyLyricHistoryStep(delta) {
    const song = getActiveSong();
    const h = ensureSongHistory(song);
    if (!song || !h) return;
    const nextIdx = h.index + delta;
    if (nextIdx < 0 || nextIdx >= h.entries.length) return;

    isApplyingHistory = true;
    h.index = nextIdx;
    const snap = h.entries[h.index];
    song.chordPro = snap.text;
    song.updatedAt = new Date().toISOString();

    const ta = el['chordpro-textarea'];
    ta.value = snap.text;
    ta.focus();
    const safeStart = Math.min(snap.selStart ?? snap.text.length, snap.text.length);
    const safeEnd = Math.min(snap.selEnd ?? safeStart, snap.text.length);
    ta.setSelectionRange(safeStart, safeEnd);

    syncQuickMetaInputsFromDoc();
    saveSongs();
    renderAll();
    updateUndoRedoButtons();
    isApplyingHistory = false;
  }

  /* ========================================================================
     Independent Column Open / Shut + Pin Controller
     ======================================================================== */
  const COLUMN_LABELS = {
    left: 'Write & Library',
    center: 'Live Stage Chart',
    right: 'Transpose & Tools'
  };

  function renderColumnsLayout() {
    const cols = state.columns;
    const isDesktop = !window.matchMedia('(max-width: 1100px)').matches;

    for (const key of ['left', 'center', 'right']) {
      const paneEl = el[`pane-${key}`];
      const topPill = el[`top-toggle-${key}`];
      const pinBtn = el[`btn-pin-${key}`];
      const shutBtn = el[`btn-shut-${key}`];
      const railBtn = paneEl?.querySelector('.pane-collapsed-rail');
      const colState = cols[key];

      if (paneEl) {
        paneEl.classList.toggle('is-shut', !colState.open);
      }
      if (railBtn) {
        railBtn.hidden = colState.open;
      }
      if (topPill) {
        topPill.classList.toggle('is-open', colState.open);
        topPill.classList.toggle('is-pinned', colState.pinned);
      }
      if (pinBtn) {
        pinBtn.setAttribute('aria-pressed', String(colState.pinned));
        pinBtn.textContent = colState.pinned ? '📌 Pinned' : '📌 Pin';
      }
      if (shutBtn) {
        shutBtn.classList.toggle('is-locked', colState.pinned);
        shutBtn.title = colState.pinned
          ? `${COLUMN_LABELS[key]} is pinned open — unpin first to shut`
          : `Shut ${COLUMN_LABELS[key]} column`;
      }
    }

    if (isDesktop && el['studio-grid']) {
      const L = cols.left.open;
      const C = cols.center.open;
      const R = cols.right.open;
      let tracks = '';

      if (L && C && R) {
        tracks = '370px minmax(0, 1fr) 355px';
      } else if (L && C && !R) {
        tracks = 'minmax(340px, 410px) minmax(0, 1fr) 38px';
      } else if (!L && C && R) {
        tracks = '38px minmax(0, 1fr) 355px';
      } else if (!L && C && !R) {
        tracks = '38px minmax(0, 1fr) 38px';
      } else if (L && !C && R) {
        tracks = 'minmax(0, 1.3fr) 38px minmax(320px, 0.85fr)';
      } else if (L && !C && !R) {
        tracks = 'minmax(0, 1fr) 38px 38px';
      } else if (!L && !C && R) {
        tracks = '38px 38px minmax(0, 1fr)';
      } else {
        cols.center.open = true;
        tracks = '38px minmax(0, 1fr) 38px';
      }
      el['studio-grid'].style.gridTemplateColumns = tracks;
    } else if (el['studio-grid']) {
      el['studio-grid'].style.gridTemplateColumns = '';
    }
  }

  function setColumnOpen(colKey, shouldOpen) {
    const col = state.columns[colKey];
    if (!col) return;

    if (!shouldOpen) {
      if (col.pinned) {
        showToast(`📌 ${COLUMN_LABELS[colKey]} is pinned open — unpin it first to shut.`);
        return;
      }
      const openCount = ['left', 'center', 'right'].filter((k) => state.columns[k].open).length;
      if (openCount <= 1) {
        showToast('Keep at least one column open.');
        return;
      }
      col.open = false;
    } else {
      col.open = true;
    }

    savePrefs();
    renderColumnsLayout();
  }

  function toggleColumnPin(colKey) {
    const col = state.columns[colKey];
    if (!col) return;
    col.pinned = !col.pinned;
    if (col.pinned && !col.open) {
      col.open = true;
    }
    savePrefs();
    renderColumnsLayout();
    showToast(
      col.pinned
        ? `📌 Pinned "${COLUMN_LABELS[colKey]}" open`
        : `Unpinned "${COLUMN_LABELS[colKey]}"`
    );
  }

  function selectSong(songId) {
    const song = state.songs.find((s) => s.id === songId);
    if (!song) return;
    state.activeSongId = song.id;
    state.transposeSemitones = 0;
    state.capoOverride = null;
    savePrefs();

    ensureSongHistory(song);
    el['chordpro-textarea'].value = song.chordPro;
    syncQuickMetaInputsFromDoc();
    updateUndoRedoButtons();
    renderAll();
  }

  function syncQuickMetaInputsFromDoc() {
    const song = getActiveSong();
    if (!song) return;
    const parsed = CE.parseChordProDocument(song.chordPro);
    el['input-meta-title'].value = parsed.meta.title || '';
    el['input-meta-artist'].value = parsed.meta.artist || '';
    el['input-meta-tempo'].value = parsed.meta.tempo || '';
    el['input-meta-time'].value = parsed.meta.time || '';
  }

  function upsertChordProDirective(text, tag, value) {
    const regex = new RegExp(`^\\{(?:${tag})\\s*:[^}]*\\}\\s*$`, 'im');
    const cleanVal = (value || '').trim();
    if (regex.test(text)) {
      if (!cleanVal && (tag === 'tempo|bpm' || tag === 'capo')) {
        return text.replace(regex, '').replace(/\n{3,}/g, '\n\n');
      }
      const primaryTag = tag.split('|')[0];
      return text.replace(regex, `{${primaryTag}: ${cleanVal}}`);
    }
    if (!cleanVal) return text;
    const primaryTag = tag.split('|')[0];
    return `{${primaryTag}: ${cleanVal}}\n` + text;
  }

  function renderAll() {
    const song = getActiveSong();
    if (!song) return;

    const parsed = CE.parseChordProDocument(song.chordPro);
    // Keep library metadata synced
    song.title = parsed.meta.title;
    song.artist = parsed.meta.artist;

    const ctx = computeMusicalContext(parsed);

    renderTopControlsState();
    renderStageChart(song, parsed, ctx);
    renderKeyPicker(ctx);
    renderCapoInspector(parsed, ctx);
    renderFormBuilder(song, parsed);
    renderPaletteAndPreview(ctx);
    renderInstrumentNotes(song, parsed);
    renderLibraryList();
    renderSetlistsUI();
  }

  function renderTopControlsState() {
    el['chart-sheet'].style.setProperty('--chord-font-size', `${state.fontSize}px`);
    el['range-font-size'].value = state.fontSize;
    el['label-font-size'].textContent = `${state.fontSize}px`;

    el['chart-sheet'].classList.toggle('two-columns', state.twoColumns);
    el['btn-toggle-columns'].setAttribute('aria-pressed', String(state.twoColumns));
    el['btn-toggle-columns'].textContent = state.twoColumns ? '2 Col' : '1 Col';

    document.body.classList.toggle('is-rehearse-mode', state.rehearseMode);
    el['btn-rehearse-mode'].setAttribute('aria-pressed', String(state.rehearseMode));
    el['btn-rehearse-mode'].querySelector('span').textContent = state.rehearseMode ? 'Exit Rehearse' : 'Rehearse View';

    el['chk-show-diagrams'].checked = state.showDiagrams;
    el['select-capo-display'].value = state.capoDisplayMode;
    renderPedalStatusPill();
    renderColumnsLayout();
    updateUndoRedoButtons();
  }

  function renderPedalStatusPill() {
    if (!el['pedal-status-pill']) return;
    const on = !!state.pedal.enabled;
    el['pedal-status-pill'].textContent = on ? 'PEDAL ON' : 'PEDAL OFF';
    el['pedal-status-pill'].classList.toggle('is-off', !on);
  }

  function renderStageChart(song, parsed, ctx) {
    el['sheet-title'].textContent = parsed.meta.title;
    el['sheet-artist'].textContent = parsed.meta.artist;
    el['badge-sung-key'].textContent = ctx.sungKey;

    if (ctx.activeCapo > 0) {
      el['badge-capo-wrap'].classList.add('has-capo');
      el['badge-capo-label'].textContent = `CAPO ${ctx.activeCapo}`;
      el['badge-play-shapes'].textContent = `Play ${ctx.shapeKey} Shapes`;
    } else {
      el['badge-capo-wrap'].classList.remove('has-capo');
      el['badge-capo-label'].textContent = 'NO CAPO';
      el['badge-play-shapes'].textContent = 'Open Standard';
    }

    const tempoParts = [];
    if (parsed.meta.tempo) tempoParts.push(`${parsed.meta.tempo} BPM`);
    if (parsed.meta.time) tempoParts.push(parsed.meta.time);
    if (tempoParts.length > 0) {
      el['badge-tempo-wrap'].hidden = false;
      el['badge-tempo'].textContent = tempoParts.join(' · ');
    } else {
      el['badge-tempo-wrap'].hidden = true;
    }

    // Determine ordered sections (Custom Song Form vs raw document order)
    let orderedSections = parsed.sections;
    if (Array.isArray(song.formOrder) && song.formOrder.length > 0) {
      const mapped = song.formOrder
        .map((id) => parsed.sections.find((s) => s.id === id))
        .filter(Boolean);
      if (mapped.length > 0) orderedSections = mapped;
    }

    // Count occurrences of identical labels so repeats render like Assemble Prelude: "Chorus (1/2)"
    const labelTotals = {};
    for (const sec of orderedSections) {
      labelTotals[sec.label] = (labelTotals[sec.label] || 0) + 1;
    }

    // Roadmap Pill Strip
    el['sheet-form-strip'].innerHTML = '';
    for (const sec of orderedSections) {
      const pill = document.createElement('span');
      pill.className = `roadmap-pill type-${sec.type}`;
      pill.textContent = sec.label;
      el['sheet-form-strip'].appendChild(pill);
    }

    // Global + Song-level Instrument Cues matching active filter
    const combinedTopNotes = [
      ...(song.instrumentNotes || []),
      ...parsed.globalNotes
    ].filter((n) => state.instrumentFilter === 'all' || n.instrument === 'all' || n.instrument === state.instrumentFilter);

    el['sheet-global-notes'].innerHTML = '';
    for (const note of combinedTopNotes) {
      const div = document.createElement('div');
      div.className = 'cue-banner';
      const tag = document.createElement('span');
      tag.className = 'cue-inst-tag';
      tag.textContent = note.instrument === 'all' ? 'BAND' : note.instrument;
      const txt = document.createElement('span');
      txt.textContent = note.text;
      div.append(tag, txt);
      el['sheet-global-notes'].appendChild(div);
    }

    // Render Sections & Chord-Over-Lyric Lines
    el['sheet-sections'].innerHTML = '';
    const labelSeen = {};
    const displayedShapeChords = new Set();

    for (const sec of orderedSections) {
      labelSeen[sec.label] = (labelSeen[sec.label] || 0) + 1;
      const total = labelTotals[sec.label];
      const headingText = total > 1 ? `${sec.label} (${labelSeen[sec.label]}/${total})` : sec.label;

      const secEl = document.createElement('section');
      secEl.className = `chart-section section-${sec.type}`;

      const h3 = document.createElement('h3');
      h3.className = 'section-heading';
      h3.textContent = headingText;
      secEl.appendChild(h3);

      // Section-specific instrument notes
      for (const n of sec.notes) {
        if (state.instrumentFilter === 'all' || n.instrument === 'all' || n.instrument === state.instrumentFilter) {
          const cue = document.createElement('div');
          cue.className = 'cue-banner';
          cue.style.marginBottom = '8px';
          cue.innerHTML = `<span class="cue-inst-tag">${escapeHtml(n.instrument)}</span><span>${escapeHtml(n.text)}</span>`;
          secEl.appendChild(cue);
        }
      }

      for (const line of sec.lines) {
        if (line.type === 'empty') {
          const sp = document.createElement('div');
          sp.className = 'chart-line-spacer';
          secEl.appendChild(sp);
          continue;
        }

        const lineDiv = document.createElement('div');
        lineDiv.className = `chart-line ${line.type === 'chords-only' ? 'is-chords-only' : ''}`;

        for (const seg of line.segments) {
          const pair = document.createElement('span');
          pair.className = 'chord-pair';

          if (seg.chord) {
            const concertChord = CE.transposeChord(seg.chord, state.transposeSemitones, ctx.useFlatsConcert);
            const capoShapeChord = CE.transposeChord(
              seg.chord,
              state.transposeSemitones - ctx.activeCapo,
              ctx.useFlatsShapes
            );

            let primaryRaw = capoShapeChord;
            let secondaryRaw = null;

            if (ctx.activeCapo === 0 || state.capoDisplayMode === 'concert') {
              primaryRaw = concertChord;
            } else if (state.capoDisplayMode === 'dual') {
              primaryRaw = capoShapeChord;
              secondaryRaw = concertChord;
            } else {
              primaryRaw = capoShapeChord;
            }

            const activeKeySemiForNumbers =
              (ctx.activeCapo > 0 && state.capoDisplayMode !== 'concert')
                ? ctx.shapeKeySemi
                : ctx.sungKeySemi;

            const primaryDisplay = CE.formatChordVoicing(primaryRaw, state.voicingMode, activeKeySemiForNumbers);
            displayedShapeChords.add(capoShapeChord);

            const chordBtn = document.createElement('button');
            chordBtn.type = 'button';
            chordBtn.className = 'chord-above';
            chordBtn.title = `Click to hear ${concertChord}${ctx.activeCapo > 0 ? ` (${capoShapeChord} shape on Capo ${ctx.activeCapo})` : ''}`;
            chordBtn.textContent = primaryDisplay;

            if (secondaryRaw && state.voicingMode !== 'nashville') {
              const sub = document.createElement('span');
              sub.className = 'concert-sub';
              sub.textContent = `(${CE.formatChordVoicing(secondaryRaw, state.voicingMode, ctx.sungKeySemi)})`;
              chordBtn.appendChild(sub);
            }

            chordBtn.addEventListener('click', () => {
              selectAndAuditionChord(capoShapeChord, ctx.activeCapo);
            });

            pair.appendChild(chordBtn);
          } else if (line.type !== 'chords-only' && line.segments.some((s) => s.chord)) {
            // Empty chord spacer so lyrics on lines with chords align cleanly along the baseline
            const emptyTop = document.createElement('span');
            emptyTop.className = 'chord-above';
            emptyTop.setAttribute('aria-hidden', 'true');
            emptyTop.textContent = '\u00A0';
            pair.appendChild(emptyTop);
          }

          if (seg.lyric && line.type !== 'chords-only') {
            const lyr = document.createElement('span');
            lyr.className = 'lyric-below';
            lyr.textContent = seg.lyric;
            pair.appendChild(lyr);
          }

          if (pair.childNodes.length > 0) {
            lineDiv.appendChild(pair);
          }
        }

        secEl.appendChild(lineDiv);
      }

      el['sheet-sections'].appendChild(secEl);
    }

    // Bottom Fretboard Diagrams
    if (state.showDiagrams && displayedShapeChords.size > 0) {
      el['sheet-chord-footer'].hidden = false;
      el['footer-shape-mode-label'].textContent =
        ctx.activeCapo > 0
          ? `Capo ${ctx.activeCapo} Shapes · Standard Tuning E A D G B E`
          : 'Open Standard Tuning E A D G B E';

      el['sheet-chord-diagrams'].innerHTML = '';
      for (const ch of displayedShapeChords) {
        const svg = AF.renderChordSvg(ch, 'compact');
        if (!svg) continue;
        const tile = document.createElement('div');
        tile.className = 'diagram-tile';
        tile.title = `Tap to strum ${ch}`;
        tile.innerHTML = `<span class="diagram-tile-name">${escapeHtml(ch)}</span>${svg}`;
        tile.addEventListener('click', () => selectAndAuditionChord(ch, ctx.activeCapo));
        el['sheet-chord-diagrams'].appendChild(tile);
      }
    } else {
      el['sheet-chord-footer'].hidden = true;
    }
  }

  function renderKeyPicker(ctx) {
    el['key-picker-grid'].innerHTML = '';
    for (const majKey of CE.ALL_MAJOR_KEYS) {
      const semi = CE.parseNoteSemitone(majKey);
      const displayLabel = ctx.isMinorKey
        ? CE.semitoneToNote(semi, state.accidentalPref === 'flats') + 'm'
        : CE.semitoneToNote(semi, state.accidentalPref === 'flats' || (state.accidentalPref === 'auto' && majKey.includes('b')));

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `key-btn ${semi === ctx.sungKeySemi ? 'is-active' : ''}`;
      btn.textContent = displayLabel;
      btn.addEventListener('click', () => {
        let diff = semi - ctx.baseKeySemi;
        if (diff > 6) diff -= 12;
        if (diff < -6) diff += 12;
        state.transposeSemitones = diff;
        renderAll();
      });
      el['key-picker-grid'].appendChild(btn);
    }

    document.querySelectorAll('[data-accidental]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.accidental === state.accidentalPref);
    });
  }

  function renderCapoInspector(parsed, ctx) {
    el['select-capo'].value = String(ctx.activeCapo);
    el['capo-summary-tag'].textContent =
      ctx.activeCapo > 0 ? `Capo ${ctx.activeCapo} → ${ctx.shapeKey}` : 'Open (No Capo)';

    // Transposed concert chords for smart Cowboy Capo suggestion
    const concertChords = parsed.uniqueChords.map((c) =>
      CE.transposeChord(c, state.transposeSemitones, ctx.useFlatsConcert)
    );
    const recs = CE.recommendCapoPositions(concertChords, ctx.sungKey).slice(0, 3);

    el['capo-suggestions'].innerHTML = '';
    recs.forEach((rec, idx) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `capo-rec-pill ${rec.capo === ctx.activeCapo ? 'is-best' : ''}`;
      const label = rec.capo === 0 ? `Open (${rec.shapeKey})` : `Capo ${rec.capo} (${rec.shapeKey} shapes)`;
      pill.textContent = idx === 0 ? `★ ${label}` : label;
      pill.title = `Chords: ${rec.shapesPreview.join(', ')}`;
      pill.addEventListener('click', () => {
        state.capoOverride = rec.capo;
        updateSongCapoDirective(rec.capo);
        renderAll();
      });
      el['capo-suggestions'].appendChild(pill);
    });
  }

  function updateSongCapoDirective(newCapo) {
    const song = getActiveSong();
    if (!song) return;
    ensureSongHistory(song);
    song.chordPro = upsertChordProDirective(song.chordPro, 'capo', newCapo > 0 ? String(newCapo) : '');
    el['chordpro-textarea'].value = song.chordPro;
    recordLyricHistory(song, song.chordPro, null, null, false);
    saveSongs();
  }

  function renderFormBuilder(song, parsed) {
    const currentOrder =
      Array.isArray(song.formOrder) && song.formOrder.length > 0
        ? song.formOrder.filter((id) => parsed.sections.some((s) => s.id === id))
        : parsed.sections.map((s) => s.id);

    el['form-builder-list'].innerHTML = '';
    currentOrder.forEach((secId, index) => {
      const sec = parsed.sections.find((s) => s.id === secId);
      if (!sec) return;
      const li = document.createElement('li');
      li.className = 'form-step-item';

      const nameSpan = document.createElement('span');
      nameSpan.textContent = `${index + 1}. ${sec.label}`;

      const actions = document.createElement('div');
      actions.className = 'song-item-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'icon-mini-btn';
      upBtn.textContent = '↑';
      upBtn.disabled = index === 0;
      upBtn.title = 'Move section up';
      upBtn.addEventListener('click', () => {
        const next = [...currentOrder];
        [next[index - 1], next[index]] = [next[index], next[index - 1]];
        song.formOrder = next;
        saveSongs();
        renderAll();
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'icon-mini-btn';
      downBtn.textContent = '↓';
      downBtn.disabled = index === currentOrder.length - 1;
      downBtn.title = 'Move section down';
      downBtn.addEventListener('click', () => {
        const next = [...currentOrder];
        [next[index + 1], next[index]] = [next[index], next[index + 1]];
        song.formOrder = next;
        saveSongs();
        renderAll();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-mini-btn danger';
      delBtn.textContent = '✕';
      delBtn.title = 'Remove from live song form';
      delBtn.addEventListener('click', () => {
        if (currentOrder.length <= 1) return;
        const next = currentOrder.filter((_, i) => i !== index);
        song.formOrder = next;
        saveSongs();
        renderAll();
      });

      actions.append(upBtn, downBtn, delBtn);
      li.append(nameSpan, actions);
      el['form-builder-list'].appendChild(li);
    });

    // Populate "+ Repeat" dropdown
    el['select-add-section-form'].innerHTML = '';
    for (const sec of parsed.sections) {
      const opt = document.createElement('option');
      opt.value = sec.id;
      opt.textContent = sec.label;
      el['select-add-section-form'].appendChild(opt);
    }
  }

  function renderPaletteAndPreview(ctx) {
    const activePlayKey = ctx.activeCapo > 0 ? ctx.shapeKey : ctx.sungKey;
    const palette = CE.getKeyPalette(activePlayKey, state.accidentalPref);

    if (!state.selectedPreviewChord && palette[0]) {
      state.selectedPreviewChord = palette[0].chord;
    }

    el['key-palette-grid'].innerHTML = '';
    for (const item of palette) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `palette-pill ${item.chord === state.selectedPreviewChord ? 'is-active' : ''}`;
      btn.innerHTML = `<span class="palette-chord">${escapeHtml(item.chord)}</span><span class="palette-roman">${escapeHtml(item.roman)}</span>`;
      btn.addEventListener('click', () => {
        selectAndAuditionChord(item.chord, ctx.activeCapo);
      });
      el['key-palette-grid'].appendChild(btn);
    }

    updateActivePreviewCard(ctx.activeCapo);
  }

  function selectAndAuditionChord(chordShapeName, capoOffset = 0) {
    state.selectedPreviewChord = chordShapeName;
    AF.strumChord(chordShapeName, capoOffset);
    updateActivePreviewCard(capoOffset);
    document.querySelectorAll('.palette-pill').forEach((p) => {
      const c = p.querySelector('.palette-chord')?.textContent;
      p.classList.toggle('is-active', c === chordShapeName);
    });
  }

  function updateActivePreviewCard(capoOffset = 0) {
    const ch = state.selectedPreviewChord || 'G';
    el['preview-chord-name'].textContent = ch;
    el['preview-svg-slot'].innerHTML = AF.renderChordSvg(ch, 'compact');
    el['preview-chord-hint'].textContent =
      capoOffset > 0
        ? `Capo ${capoOffset} shape · Sounds at concert pitch (${CE.transposeChord(ch, capoOffset, false)})`
        : 'Open Standard Tuning (E A D G B E)';
  }

  function renderInstrumentNotes(song, parsed) {
    if (!Array.isArray(song.instrumentNotes)) song.instrumentNotes = [];
    el['instrument-notes-list'].innerHTML = '';

    const filtered = song.instrumentNotes.filter(
      (n) => state.instrumentFilter === 'all' || n.instrument === 'all' || n.instrument === state.instrumentFilter
    );

    if (filtered.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'card-hint';
      empty.textContent = 'No instrument cues for this filter yet.';
      el['instrument-notes-list'].appendChild(empty);
      return;
    }

    for (const note of filtered) {
      const li = document.createElement('li');
      li.className = 'note-item';
      li.innerHTML = `<div><span class="cue-inst-tag">${escapeHtml(note.instrument)}</span> <span>${escapeHtml(note.text)}</span></div>`;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'icon-mini-btn danger';
      del.textContent = '✕';
      del.title = 'Delete note';
      del.addEventListener('click', () => {
        song.instrumentNotes = song.instrumentNotes.filter((x) => x.id !== note.id);
        saveSongs();
        renderAll();
      });
      li.appendChild(del);
      el['instrument-notes-list'].appendChild(li);
    }
  }

  function renderLibraryList() {
    el['song-count-badge'].textContent = String(state.songs.length);
    const q = (el['input-search-songs'].value || '').trim().toLowerCase();

    el['song-library-list'].innerHTML = '';
    const matches = state.songs.filter((s) => {
      if (!q) return true;
      return (
        (s.title || '').toLowerCase().includes(q) ||
        (s.artist || '').toLowerCase().includes(q) ||
        (s.chordPro || '').toLowerCase().includes(q)
      );
    });

    for (const s of matches) {
      const parsed = CE.parseChordProDocument(s.chordPro);
      const li = document.createElement('li');
      li.className = `song-item ${s.id === state.activeSongId ? 'is-selected' : ''}`;

      const info = document.createElement('div');
      info.className = 'song-item-info';
      info.innerHTML = `
        <div class="song-item-title">${escapeHtml(parsed.meta.title)}</div>
        <div class="song-item-sub">${escapeHtml(parsed.meta.artist)} · Key ${escapeHtml(parsed.meta.key)}${parsed.meta.capo ? ` · Capo ${parsed.meta.capo}` : ''}</div>
      `;

      const actions = document.createElement('div');
      actions.className = 'song-item-actions';
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-mini-btn danger';
      delBtn.textContent = '✕';
      delBtn.title = 'Delete song';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.songs.length <= 1) {
          showToast('Keep at least one chart in your library.');
          return;
        }
        state.songs = state.songs.filter((item) => item.id !== s.id);
        if (state.activeSongId === s.id) {
          state.activeSongId = state.songs[0].id;
          el['chordpro-textarea'].value = state.songs[0].chordPro;
          syncQuickMetaInputsFromDoc();
        }
        saveSongs();
        renderAll();
      });
      actions.appendChild(delBtn);

      li.append(info, actions);
      li.addEventListener('click', () => selectSong(s.id));
      el['song-library-list'].appendChild(li);
    }
  }

  function renderSetlistsUI() {
    el['select-active-setlist'].innerHTML = '';
    for (const set of state.setlists) {
      const opt = document.createElement('option');
      opt.value = set.id;
      opt.textContent = `${set.name} (${set.songIds.length})`;
      opt.selected = set.id === state.activeSetlistId;
      el['select-active-setlist'].appendChild(opt);
    }

    el['select-add-to-setlist'].innerHTML = '';
    for (const s of state.songs) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.title || 'Untitled';
      el['select-add-to-setlist'].appendChild(opt);
    }

    const activeSet = state.setlists.find((st) => st.id === state.activeSetlistId);
    el['setlist-songs-list'].innerHTML = '';

    if (!activeSet) {
      el['setlist-stepper'].hidden = true;
      return;
    }

    activeSet.songIds = activeSet.songIds.filter((id) => state.songs.some((s) => s.id === id));

    activeSet.songIds.forEach((songId, idx) => {
      const s = state.songs.find((x) => x.id === songId);
      if (!s) return;
      const li = document.createElement('li');
      li.className = `song-item ${s.id === state.activeSongId ? 'is-selected' : ''}`;
      li.innerHTML = `
        <div class="song-item-info">
          <div class="song-item-title">${idx + 1}. ${escapeHtml(s.title)}</div>
          <div class="song-item-sub">${escapeHtml(s.artist)}</div>
        </div>
      `;

      const actions = document.createElement('div');
      actions.className = 'song-item-actions';

      const up = document.createElement('button');
      up.type = 'button';
      up.className = 'icon-mini-btn';
      up.textContent = '↑';
      up.disabled = idx === 0;
      up.addEventListener('click', (e) => {
        e.stopPropagation();
        [activeSet.songIds[idx - 1], activeSet.songIds[idx]] = [activeSet.songIds[idx], activeSet.songIds[idx - 1]];
        saveSetlists();
        renderSetlistsUI();
      });

      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'icon-mini-btn danger';
      rm.textContent = '✕';
      rm.addEventListener('click', (e) => {
        e.stopPropagation();
        activeSet.songIds.splice(idx, 1);
        saveSetlists();
        renderSetlistsUI();
      });

      actions.append(up, rm);
      li.appendChild(actions);
      li.addEventListener('click', () => selectSong(s.id));
      el['setlist-songs-list'].appendChild(li);
    });

    // Stage Setlist Prev / Next Bar
    const posIdx = activeSet.songIds.indexOf(state.activeSongId);
    if (posIdx !== -1 && activeSet.songIds.length > 1) {
      el['setlist-stepper'].hidden = false;
      el['setlist-pos-label'].textContent = `${activeSet.name.split('—')[0].trim()} · ${posIdx + 1}/${activeSet.songIds.length}`;
      el['btn-prev-set-song'].disabled = posIdx === 0;
      el['btn-next-set-song'].disabled = posIdx === activeSet.songIds.length - 1;
    } else {
      el['setlist-stepper'].hidden = true;
    }
  }

  /* ========================================================================
     Import Engine (PDF, .pro/.cho/.txt, and Pasted Ultimate Guitar Text)
     ======================================================================== */
  async function handleImportedFile(file) {
    if (!file) return;
    const statusEl = el['import-status-msg'];
    if (statusEl) statusEl.textContent = `Parsing "${file.name}"...`;

    try {
      let chordProText = '';
      if (/\.pdf$/i.test(file.name)) {
        const buf = await file.arrayBuffer();
        chordProText = await CE.extractPdfToChordPro(buf, file.name);
      } else {
        const rawText = await file.text();
        const baseTitle = file.name.replace(/\.(pro|cho|chordpro|txt)$/i, '');
        chordProText = CE.convertRawToChordPro(rawText, { title: baseTitle, artist: 'Kyle Holloway' });
      }

      createNewSongFromChordPro(chordProText);
      if (el['dialog-import'].open) el['dialog-import'].close();
      if (statusEl) statusEl.textContent = '';
      showToast(`Imported "${file.name}" into ChordPro!`);
      const savedPedal = localStorage.getItem(STORAGE_KEYS.PEDAL);
      if (savedPedal) {
        const parsedPedal = JSON.parse(savedPedal);
        state.pedal = {
          ...getDefaultPedalConfig(),
          ...parsedPedal,
          bindings: Array.isArray(parsedPedal.bindings) && parsedPedal.bindings.length > 0
            ? parsedPedal.bindings
            : getDefaultPedalConfig().bindings
        };
      }
    } catch (err) {
      console.error('Import error:', err);
      if (statusEl) statusEl.textContent = `Import error: ${err.message}`;
      showToast(`Could not parse ${file.name}`);
    }
  }

  function createNewSongFromChordPro(chordProText) {
    const parsed = CE.parseChordProDocument(chordProText);
    const newSong = {
      id: 'song-' + Date.now(),
      title: parsed.meta.title || 'Imported Chart',
      artist: parsed.meta.artist || 'Kyle Holloway',
      updatedAt: new Date().toISOString(),
      formOrder: null,
      instrumentNotes: [],
      chordPro: chordProText
    };
    state.songs.unshift(newSong);
    saveSongs();
    selectSong(newSong.id);
  }

  /* ========================================================================
     SongBookPro (.pro) Export Suite
     ======================================================================== */
  function buildCurrentSbpOutput() {
    const song = getActiveSong();
    if (!song) return '';
    const parsed = CE.parseChordProDocument(song.chordPro);
    const ctx = computeMusicalContext(parsed);

    const modeRadio = document.querySelector('input[name="sbp-key-mode"]:checked');
    const bakeCapoShapes = !modeRadio || modeRadio.value === 'capo-shapes';
    const expandForm = el['chk-export-custom-form'].checked;

    return CE.exportToSongBookPro(parsed, {
      targetKey: bakeCapoShapes && ctx.activeCapo > 0 ? ctx.shapeKey : ctx.sungKey,
      capo: ctx.activeCapo,
      transposeSemitones: state.transposeSemitones,
      useFlats: bakeCapoShapes ? ctx.useFlatsShapes : ctx.useFlatsConcert,
      bakeCapoShapes,
      customFormLabels: expandForm ? song.formOrder : null,
      instrumentFilter: state.instrumentFilter
    });
  }

  function refreshSbpModalPreview() {
    el['sbp-export-preview'].textContent = buildCurrentSbpOutput();
  }

  async function saveProFileToDisk() {
    const song = getActiveSong();
    if (!song) return;
    const content = buildCurrentSbpOutput();
    const safeTitle = (song.title || 'ChordChart').replace(/[<>:"/\\|?*]+/g, '').trim() || 'ChordChart';
    const filename = `${safeTitle} - ${song.artist || 'Kyle Holloway'}.pro`;

    // Use File System Access API on Windows Chrome/Edge so Kyle can point directly to Desktop\add to sbp
    if ('showSaveFilePicker' in window) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [
            {
              description: 'SongBookPro ChordPro File (.pro)',
              accept: { 'text/plain': ['.pro', '.cho', '.chordpro'] }
            }
          ]
        });
        const writable = await handle.createWritable();
        await writable.write(content);
        await writable.close();
        el['dialog-export-sbp'].close();
        showToast(`Saved "${filename}" for SongBookPro!`);
        return;
        const savedPedal = localStorage.getItem(STORAGE_KEYS.PEDAL);
      if (savedPedal) {
        const parsedPedal = JSON.parse(savedPedal);
        state.pedal = {
          ...getDefaultPedalConfig(),
          ...parsedPedal,
          bindings: Array.isArray(parsedPedal.bindings) && parsedPedal.bindings.length > 0
            ? parsedPedal.bindings
            : getDefaultPedalConfig().bindings
        };
      }
    } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    // Standard browser download fallback
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    el['dialog-export-sbp'].close();
    showToast(`Downloaded "${filename}"`);
  }

  /* ========================================================================
     Stage Auto-Scroll Engine
     ======================================================================== */
  function toggleAutoScroll() {
    state.autoScrollActive = !state.autoScrollActive;
    el['btn-autoscroll'].setAttribute('aria-pressed', String(state.autoScrollActive));
    el['btn-autoscroll'].textContent = state.autoScrollActive ? '⏸ Scrolling' : 'Auto-Scroll';

    if (state.autoScrollActive) {
      let lastTs = performance.now();
      const step = (ts) => {
        if (!state.autoScrollActive) return;
        const dt = (ts - lastTs) / 1000;
        lastTs = ts;
        const pxPerSec = state.autoScrollSpeed * 9;
        autoScrollAccum += pxPerSec * dt;
        if (autoScrollAccum >= 1) {
          const whole = Math.floor(autoScrollAccum);
          getCenterScroller().scrollTop += whole;
          autoScrollAccum -= whole;
        }
        autoScrollRaf = requestAnimationFrame(step);
      };
      autoScrollRaf = requestAnimationFrame(step);
    } else if (autoScrollRaf) {
      cancelAnimationFrame(autoScrollRaf);
    }
  }

  /* ========================================================================
     Event Listeners & Modern Web Guidance Dialog Fallbacks
     ======================================================================== */
  function bindEvents() {
    // Modern Web Guidance MANDATORY fallback for <dialog closedby="any"> in browsers lacking native closedBy (e.g. Safari)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
        dialog.addEventListener('click', (event) => {
          if (event.target !== dialog) return;
          const rect = dialog.getBoundingClientRect();
          const isDialogContent =
            rect.top <= event.clientY &&
            event.clientY <= rect.top + rect.height &&
            rect.left <= event.clientX &&
            event.clientX <= rect.left + rect.width;
          if (!isDialogContent) dialog.close();
        });
      });
    }

    // Mobile workspace tabs
    el['studio-grid'].dataset.activeMobilePane = 'center';
    document.querySelectorAll('.mobile-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.paneTarget;
        el['studio-grid'].dataset.activeMobilePane = target;
        document.querySelectorAll('.mobile-tab').forEach((t) => t.classList.toggle('is-active', t === tab));
      });
    });

    // Left subtabs
    document.querySelectorAll('[data-left-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.leftTab;
        document.querySelectorAll('[data-left-tab]').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        el['left-view-editor'].hidden = mode !== 'editor';
        el['left-view-library'].hidden = mode !== 'library';
        el['left-view-setlists'].hidden = mode !== 'setlists';
      });
    });

    // Live ChordPro Editor + Unified Undo/Redo
    el['chordpro-textarea'].addEventListener('input', () => {
      const song = getActiveSong();
      if (!song) return;
      ensureSongHistory(song);
      song.chordPro = el['chordpro-textarea'].value;
      song.updatedAt = new Date().toISOString();
      recordLyricHistory(
        song,
        song.chordPro,
        el['chordpro-textarea'].selectionStart,
        el['chordpro-textarea'].selectionEnd,
        true
      );
      syncQuickMetaInputsFromDoc();
      saveSongs();
      renderAll();
    });

    el['chordpro-textarea'].addEventListener('keydown', (e) => {
      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        applyLyricHistoryStep(-1);
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        applyLyricHistoryStep(1);
      }
    });

    el['btn-lyric-undo'].addEventListener('click', () => applyLyricHistoryStep(-1));
    el['btn-lyric-redo'].addEventListener('click', () => applyLyricHistoryStep(1));

    // Column Open / Shut & Pin Listeners
    document.querySelectorAll('[data-col-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.colToggle;
        setColumnOpen(key, !state.columns[key].open);
      });
    });

    document.querySelectorAll('[data-col-shut]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setColumnOpen(btn.dataset.colShut, false);
      });
    });

    document.querySelectorAll('[data-col-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setColumnOpen(btn.dataset.colOpen, true);
      });
    });

    document.querySelectorAll('[data-col-pin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        toggleColumnPin(btn.dataset.colPin);
      });
    });

    window.addEventListener('resize', renderColumnsLayout);

    // Quick Metadata Sync -> ChordPro directives
    const bindMetaField = (inputEl, tagPattern) => {
      inputEl.addEventListener('input', () => {
        const song = getActiveSong();
        if (!song) return;
        ensureSongHistory(song);
        song.chordPro = upsertChordProDirective(song.chordPro, tagPattern, inputEl.value);
        el['chordpro-textarea'].value = song.chordPro;
        recordLyricHistory(song, song.chordPro, null, null, true);
        saveSongs();
        renderAll();
      });
    };
    bindMetaField(el['input-meta-title'], 'title|t');
    bindMetaField(el['input-meta-artist'], 'artist|st|subtitle');
    bindMetaField(el['input-meta-tempo'], 'tempo|bpm');
    bindMetaField(el['input-meta-time'], 'time');

    // Quick ChordPro snippet insertion
    document.querySelectorAll('[data-insert-snippet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        insertAtEditorCursor(btn.dataset.insertSnippet);
      });
    });

    // Convert pasted UG chords-over-lyrics right inside editor
    el['btn-auto-convert-ug'].addEventListener('click', () => {
      const song = getActiveSong();
      if (!song) return;
      ensureSongHistory(song);
      song.chordPro = CE.convertRawToChordPro(el['chordpro-textarea'].value, {
        title: el['input-meta-title'].value || 'Untitled Song',
        artist: el['input-meta-artist'].value || 'Kyle Holloway'
      });
      el['chordpro-textarea'].value = song.chordPro;
      recordLyricHistory(song, song.chordPro, 0, 0, false);
      syncQuickMetaInputsFromDoc();
      saveSongs();
      renderAll();
      showToast('Converted chords-over-lyrics to inline ChordPro!');
    });

    // New & Duplicate Song
    const handleNewChart = () => {
      const template = `{title: Untitled Song}\n{artist: Kyle Holloway}\n{key: G}\n{capo: 0}\n{tempo: 96}\n{time: 4/4}\n\n{c: Verse 1}\n[G]Start writing lyrics with [Cadd9]chords in brackets\n[Em7]Or drop any PDF / Ultimate Guitar [D]chart to parse automatically\n`;
      createNewSongFromChordPro(template);
      showToast('Created new chart');
    };
    el['btn-new-song'].addEventListener('click', handleNewChart);
    el['btn-new-song-lib'].addEventListener('click', handleNewChart);

    el['btn-duplicate-song'].addEventListener('click', () => {
      const song = getActiveSong();
      if (!song) return;
      const copyPro = upsertChordProDirective(song.chordPro, 'title|t', `${song.title} (Copy)`);
      createNewSongFromChordPro(copyPro);
      showToast('Duplicated chart');
    });

    // Library Search & JSON Backup/Restore
    el['input-search-songs'].addEventListener('input', renderLibraryList);

    el['btn-backup-json'].addEventListener('click', () => {
      const payload = JSON.stringify({ songs: state.songs, setlists: state.setlists }, null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hyfen8ed-chord-charts-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Library JSON backup downloaded');
    });

    el['input-restore-json'].addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (Array.isArray(data.songs) && data.songs.length > 0) {
          state.songs = data.songs;
          if (Array.isArray(data.setlists)) state.setlists = data.setlists;
          state.activeSongId = state.songs[0].id;
          saveSongs();
          saveSetlists();
          selectSong(state.activeSongId);
          showToast(`Restored ${state.songs.length} charts!`);
        }
      } catch {
        showToast('Invalid backup JSON file');
      }
    });

    // Setlists
    el['select-active-setlist'].addEventListener('change', (e) => {
      state.activeSetlistId = e.target.value;
      renderSetlistsUI();
    });

    el['btn-new-setlist'].addEventListener('click', () => {
      const name = prompt('New Setlist Name:', 'Story & Song Night Set');
      if (!name) return;
      const newSet = { id: 'set-' + Date.now(), name: name.trim(), songIds: [state.activeSongId] };
      state.setlists.push(newSet);
      state.activeSetlistId = newSet.id;
      saveSetlists();
      renderSetlistsUI();
      showToast(`Created setlist "${newSet.name}"`);
    });

    el['btn-delete-setlist'].addEventListener('click', () => {
      if (state.setlists.length <= 1) {
        showToast('Keep at least one setlist.');
        return;
      }
      state.setlists = state.setlists.filter((s) => s.id !== state.activeSetlistId);
      state.activeSetlistId = state.setlists[0]?.id || null;
      saveSetlists();
      renderSetlistsUI();
    });

    el['btn-add-song-to-setlist'].addEventListener('click', () => {
      const activeSet = state.setlists.find((s) => s.id === state.activeSetlistId);
      const songId = el['select-add-to-setlist'].value;
      if (!activeSet || !songId) return;
      if (!activeSet.songIds.includes(songId)) {
        activeSet.songIds.push(songId);
        saveSetlists();
        renderSetlistsUI();
        showToast('Added song to setlist');
      }
    });

    el['btn-prev-set-song'].addEventListener('click', () => {
      const activeSet = state.setlists.find((s) => s.id === state.activeSetlistId);
      if (!activeSet) return;
      const idx = activeSet.songIds.indexOf(state.activeSongId);
      if (idx > 0) selectSong(activeSet.songIds[idx - 1]);
    });

    el['btn-next-set-song'].addEventListener('click', () => {
      const activeSet = state.setlists.find((s) => s.id === state.activeSetlistId);
      if (!activeSet) return;
      const idx = activeSet.songIds.indexOf(state.activeSongId);
      if (idx !== -1 && idx < activeSet.songIds.length - 1) selectSong(activeSet.songIds[idx + 1]);
    });

    // Stage View Controls
    el['range-font-size'].addEventListener('input', (e) => {
      state.fontSize = Number(e.target.value);
      savePrefs();
      renderTopControlsState();
    });

    el['btn-toggle-columns'].addEventListener('click', () => {
      state.twoColumns = !state.twoColumns;
      savePrefs();
      renderTopControlsState();
    });

    el['btn-rehearse-mode'].addEventListener('click', () => {
      toggleRehearseModeRespectingPins();
    });

    el['btn-autoscroll'].addEventListener('click', toggleAutoScroll);
    el['range-scroll-speed'].addEventListener('input', (e) => {
      state.autoScrollSpeed = Number(e.target.value);
    });

    // Key & Transposition Controls
    el['btn-semi-down'].addEventListener('click', () => {
      state.transposeSemitones -= 1;
      renderAll();
    });
    el['btn-semi-up'].addEventListener('click', () => {
      state.transposeSemitones += 1;
      renderAll();
    });
    el['btn-key-reset'].addEventListener('click', () => {
      state.transposeSemitones = 0;
      renderAll();
    });

    document.querySelectorAll('[data-accidental]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.accidentalPref = btn.dataset.accidental;
        renderAll();
      });
    });

    // Capo Controls
    el['select-capo'].addEventListener('change', (e) => {
      const val = Number(e.target.value);
      state.capoOverride = val;
      updateSongCapoDirective(val);
      renderAll();
    });

    el['select-capo-display'].addEventListener('change', (e) => {
      state.capoDisplayMode = e.target.value;
      savePrefs();
      renderAll();
    });

    // Voicing Display & Fretboard Toggle
    document.querySelectorAll('[data-voicing]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.voicingMode = btn.dataset.voicing;
        document.querySelectorAll('[data-voicing]').forEach((b) =>
          b.classList.toggle('is-active', b === btn)
        );
        renderAll();
      });
    });

    el['chk-show-diagrams'].addEventListener('change', (e) => {
      state.showDiagrams = e.target.checked;
      savePrefs();
      renderAll();
    });

    // Custom Song Form Controls
    el['btn-append-form-sec'].addEventListener('click', () => {
      const song = getActiveSong();
      if (!song) return;
      const parsed = CE.parseChordProDocument(song.chordPro);
      const base =
        Array.isArray(song.formOrder) && song.formOrder.length > 0
          ? [...song.formOrder]
          : parsed.sections.map((s) => s.id);
      const toAdd = el['select-add-section-form'].value;
      if (toAdd) {
        base.push(toAdd);
        song.formOrder = base;
        saveSongs();
        renderAll();
      }
    });

    el['btn-reset-form'].addEventListener('click', () => {
      const song = getActiveSong();
      if (!song) return;
      song.formOrder = null;
      saveSongs();
      renderAll();
      showToast('Reset song form to original chart order');
    });

    // Palette Preview Strum & Insert
    el['btn-strum-preview'].addEventListener('click', () => {
      const song = getActiveSong();
      const parsed = CE.parseChordProDocument(song ? song.chordPro : '');
      const ctx = computeMusicalContext(parsed);
      AF.strumChord(state.selectedPreviewChord, ctx.activeCapo);
    });

    el['btn-insert-preview-chord'].addEventListener('click', () => {
      insertAtEditorCursor(`[${state.selectedPreviewChord}]`);
      showToast(`Inserted [${state.selectedPreviewChord}]`);
    });

    // Instrument Notes
    el['select-instrument-filter'].addEventListener('change', (e) => {
      state.instrumentFilter = e.target.value;
      renderAll();
    });

    el['form-add-note'].addEventListener('submit', (e) => {
      e.preventDefault();
      const song = getActiveSong();
      const txt = el['input-new-note-text'].value.trim();
      if (!song || !txt) return;
      if (!Array.isArray(song.instrumentNotes)) song.instrumentNotes = [];
      song.instrumentNotes.push({
        id: 'note-' + Date.now(),
        instrument: el['select-new-note-inst'].value,
        text: txt
      });
      el['input-new-note-text'].value = '';
      saveSongs();
      renderAll();
    });

    // Import Modal & Global File Drag-and-Drop
    el['btn-open-import'].addEventListener('click', () => {
      el['import-status-msg'].textContent = '';
      el['dialog-import'].showModal();
    });

    el['input-import-file'].addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) handleImportedFile(f);
      e.target.value = '';
    });

    el['btn-confirm-paste-import'].addEventListener('click', () => {
      const raw = el['textarea-paste-import'].value.trim();
      if (!raw) {
        el['import-status-msg'].textContent = 'Paste chords & lyrics or drop a PDF file above first.';
        return;
      }
      const converted = CE.convertRawToChordPro(raw, { title: 'Imported Song', artist: 'Kyle Holloway' });
      createNewSongFromChordPro(converted);
      el['textarea-paste-import'].value = '';
      el['dialog-import'].close();
      showToast('Parsed raw chart into ChordPro!');
    });

    // Drag & Drop anywhere on window
    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
        dragDepth++;
        el['global-drop-veil'].hidden = false;
      }
    });
    window.addEventListener('dragover', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
        e.preventDefault();
      }
    });
    window.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) el['global-drop-veil'].hidden = true;
    });
    window.addEventListener('drop', (e) => {
      dragDepth = 0;
      el['global-drop-veil'].hidden = true;
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        e.preventDefault();
        handleImportedFile(file);
      }
    });

    // Export PDF (Clean Paginated Print) & Export SongBookPro (.pro)
    el['btn-print-pdf'].addEventListener('click', () => {
      window.print();
    });

    el['btn-export-sbp'].addEventListener('click', () => {
      refreshSbpModalPreview();
      el['dialog-export-sbp'].showModal();
    });

    document.querySelectorAll('input[name="sbp-key-mode"]').forEach((r) => {
      r.addEventListener('change', refreshSbpModalPreview);
    });
    el['chk-export-custom-form'].addEventListener('change', refreshSbpModalPreview);

    el['btn-copy-sbp-clipboard'].addEventListener('click', async () => {
      await navigator.clipboard.writeText(buildCurrentSbpOutput());
      showToast('Copied ChordPro (.pro) to clipboard!');
    });

    el['btn-save-pro-file'].addEventListener('click', saveProFileToDisk);

    // PWA Installation (Standard Cross-Browser beforeinstallprompt + iOS fallback dialog)
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    if (!isStandalone) {
      el['btn-install-pwa'].hidden = false;
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      el['btn-install-pwa'].hidden = false;
    });

    window.addEventListener('appinstalled', () => {
      state.deferredInstallPrompt = null;
      el['btn-install-pwa'].hidden = true;
      showToast('hyFen8ed Chord Charts installed!');
    });

    el['btn-install-pwa'].addEventListener('click', async () => {
      if (state.deferredInstallPrompt) {
        state.deferredInstallPrompt.prompt();
        await state.deferredInstallPrompt.userChoice;
        state.deferredInstallPrompt = null;
      } else {
        el['dialog-install-help'].showModal();
      }
    });

    window.addEventListener('online', updateNetworkBadge);
    window.addEventListener('offline', updateNetworkBadge);

    bindPedalSettingsEvents();
  }

  /* ========================================================================
     Editable Foot Pedal Controller (Bluetooth/USB HID + Web MIDI)
     ======================================================================== */
  function renderPedalSettingsModal() {
    const p = state.pedal;
    el['chk-pedal-enabled'].checked = !!p.enabled;
    el['range-pedal-scroll-pct'].value = p.scrollStepPct;
    el['label-pedal-scroll-pct'].textContent = `${p.scrollStepPct}%`;
    el['range-pedal-debounce'].value = p.debounceMs;
    el['label-pedal-debounce'].textContent = `${p.debounceMs}ms`;
    el['chk-pedal-smooth-scroll'].checked = !!p.smoothScroll;
    el['chk-pedal-wrap-setlist'].checked = !!p.wrapSetlistAtEdges;
    el['chk-pedal-hud-toast'].checked = !!p.showHudToast;

    el['btn-connect-midi'].textContent = state.midiConnected ? 'MIDI Connected ✓' : 'Connect MIDI Pedal';

    el['pedal-bindings-list'].innerHTML = '';
    p.bindings.forEach((b) => {
      const isLearning = state.learningSwitchId === b.id;
      const row = document.createElement('div');
      row.className = `pedal-row ${isLearning ? 'is-learning' : ''}`;
      row.dataset.switchId = b.id;
      row.setAttribute('role', 'listitem');

      // 1. Editable Switch Label
      const labelInput = document.createElement('input');
      labelInput.type = 'text';
      labelInput.className = 'input';
      labelInput.value = b.label;
      labelInput.placeholder = 'Pedal Name';
      labelInput.setAttribute('aria-label', 'Pedal switch name');
      labelInput.addEventListener('input', () => {
        b.label = labelInput.value;
        savePedalConfig();
      });

      // 2. Stomp-to-Learn Trigger Button
      const learnBtn = document.createElement('button');
      learnBtn.type = 'button';
      learnBtn.className = 'pedal-learn-btn';
      learnBtn.title = 'Click, then stomp your foot pedal or press any key to map';
      learnBtn.innerHTML = isLearning
        ? `<span>Stomp Now...</span><span class="pedal-learn-tag">ESC</span>`
        : `<span>${escapeHtml(b.triggerDisplay || 'Unbound')}</span><span class="pedal-learn-tag">Learn</span>`;
      learnBtn.addEventListener('click', () => {
        state.learningSwitchId = state.learningSwitchId === b.id ? null : b.id;
        renderPedalSettingsModal();
        if (state.learningSwitchId) {
          el['pedal-test-text'].textContent = `Listening for "${b.label}" — stomp your pedal or press any key (Esc to cancel)...`;
        }
      });

      // 3. Assignable Stage Action Select
      const actionSelect = document.createElement('select');
      actionSelect.className = 'select';
      actionSelect.setAttribute('aria-label', `Action for ${b.label}`);
      for (const act of PEDAL_ACTIONS) {
        const opt = document.createElement('option');
        opt.value = act.value;
        opt.textContent = act.label;
        opt.selected = act.value === b.action;
        actionSelect.appendChild(opt);
      }
      actionSelect.addEventListener('change', () => {
        b.action = actionSelect.value;
        savePedalConfig();
      });

      // 4. Delete Switch Button
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-mini-btn danger';
      delBtn.textContent = '✕';
      delBtn.title = 'Remove switch';
      delBtn.addEventListener('click', () => {
        if (p.bindings.length <= 1) {
          showToast('Keep at least one pedal switch.');
          return;
        }
        p.bindings = p.bindings.filter((item) => item.id !== b.id);
        if (state.learningSwitchId === b.id) state.learningSwitchId = null;
        savePedalConfig();
        renderPedalSettingsModal();
      });

      row.append(labelInput, learnBtn, actionSelect, delBtn);
      el['pedal-bindings-list'].appendChild(row);
    });
  }

  function normalizeKeyboardTrigger(event) {
    // Ignore lone modifier presses when learning
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return null;
    const base = event.code === 'Space' ? 'Space' : (event.key.length === 1 ? event.key.toUpperCase() : event.key);
    const mods = [];
    if (event.ctrlKey) mods.push('Ctrl');
    if (event.altKey) mods.push('Alt');
    if (event.shiftKey && base.length > 1) mods.push('Shift');
    const display = mods.length > 0 ? `${mods.join('+')}+${base}` : base;
    return {
      code: `key:${display}`,
      display
    };
  }

  function handleIncomingPedalSignal(triggerCode, triggerDisplay, rawEvent = null) {
    // 1. If currently in Stomp-to-Learn mode, bind immediately!
    if (state.learningSwitchId) {
      const target = state.pedal.bindings.find((b) => b.id === state.learningSwitchId);
      if (target) {
        target.triggerCode = triggerCode;
        target.triggerDisplay = triggerDisplay;
        state.learningSwitchId = null;
        savePedalConfig();
        renderPedalSettingsModal();
        flashPedalMonitor(`Mapped "${target.label}" → ${triggerDisplay}`);
      }
      if (rawEvent) {
        rawEvent.preventDefault();
        rawEvent.stopPropagation();
      }
      return true;
    }

    if (!state.pedal.enabled) return false;

    const matched = state.pedal.bindings.find(
      (b) => b.triggerCode === triggerCode && b.action !== 'none'
    );
    if (!matched) return false;

    // Anti-bounce cooldown
    const now = performance.now();
    if (now - pedalLastTriggerTs < state.pedal.debounceMs) {
      if (rawEvent) rawEvent.preventDefault();
      return true;
    }
    pedalLastTriggerTs = now;

    if (rawEvent) {
      rawEvent.preventDefault();
    }

    executePedalAction(matched);
    return true;
  }

  function flashPedalMonitor(message, switchId = null) {
    if (el['pedal-test-text']) {
      el['pedal-test-text'].textContent = `⚡ ${message}`;
    }
    if (el['pedal-test-monitor']) {
      el['pedal-test-monitor'].classList.add('is-flash');
    }
    if (switchId) {
      const row = el['pedal-bindings-list']?.querySelector(`[data-switch-id="${switchId}"]`);
      if (row) row.classList.add('is-triggered');
    }
    clearTimeout(pedalFlashTimer);
    pedalFlashTimer = setTimeout(() => {
      el['pedal-test-monitor']?.classList.remove('is-flash');
      el['pedal-bindings-list']?.querySelectorAll('.is-triggered').forEach((r) => r.classList.remove('is-triggered'));
    }, 650);
  }

  function stepSongInSetlistOrLibrary(direction) {
    const activeSet = state.setlists.find((s) => s.id === state.activeSetlistId);
    const inSetIdx = activeSet ? activeSet.songIds.indexOf(state.activeSongId) : -1;

    if (activeSet && inSetIdx !== -1) {
      const targetIdx = inSetIdx + direction;
      if (targetIdx >= 0 && targetIdx < activeSet.songIds.length) {
        selectSong(activeSet.songIds[targetIdx]);
        getCenterScroller().scrollTop = 0;
        return true;
      }
      return false;
    }

    const libIdx = state.songs.findIndex((s) => s.id === state.activeSongId);
    const nextLibIdx = libIdx + direction;
    if (nextLibIdx >= 0 && nextLibIdx < state.songs.length) {
      selectSong(state.songs[nextLibIdx].id);
      getCenterScroller().scrollTop = 0;
      return true;
    }
    return false;
  }

  function jumpChartSection(direction) {
    const container = getCenterScroller();
    const sections = Array.from(el['sheet-sections'].querySelectorAll('.chart-section'));
    if (sections.length === 0) return;

    const currentTop = container.scrollTop;
    const containerRect = container.getBoundingClientRect();
    const offsets = sections.map((sec) => sec.getBoundingClientRect().top - containerRect.top + currentTop - 64);

    let targetOffset = null;
    if (direction > 0) {
      targetOffset = offsets.find((off) => off > currentTop + 16);
      if (targetOffset === undefined) targetOffset = container.scrollHeight;
    } else {
      for (let i = offsets.length - 1; i >= 0; i--) {
        if (offsets[i] < currentTop - 16) {
          targetOffset = Math.max(0, offsets[i]);
          break;
        }
      }
      if (targetOffset === null) targetOffset = 0;
    }

    container.scrollTo({
      top: targetOffset,
      behavior: state.pedal.smoothScroll ? 'smooth' : 'instant'
    });
  }

  function executePedalAction(binding) {
    const actionMeta = PEDAL_ACTIONS.find((a) => a.value === binding.action);
    const actionLabel = actionMeta ? actionMeta.label : binding.action;
    const container = getCenterScroller();
    const stepPx = Math.max(120, Math.round(container.clientHeight * (state.pedal.scrollStepPct / 100)));
    const behavior = state.pedal.smoothScroll ? 'smooth' : 'instant';

    let hudNote = `${binding.label}: ${actionLabel}`;

    switch (binding.action) {
      case 'scroll-down': {
        const atBottom = container.scrollTop + container.clientHeight >= container.scrollHeight - 8;
        if (atBottom && state.pedal.wrapSetlistAtEdges) {
          if (stepSongInSetlistOrLibrary(1)) {
            hudNote = `${binding.label}: Next Song → ${getActiveSong()?.title || ''}`;
          }
        } else {
          container.scrollBy({ top: stepPx, behavior });
        }
        break;
      }
      case 'scroll-up': {
        const atTop = container.scrollTop <= 6;
        if (atTop && state.pedal.wrapSetlistAtEdges) {
          if (stepSongInSetlistOrLibrary(-1)) {
            hudNote = `${binding.label}: Prev Song ← ${getActiveSong()?.title || ''}`;
          }
        } else {
          container.scrollBy({ top: -stepPx, behavior });
        }
        break;
      }
      case 'next-section':
        jumpChartSection(1);
        break;
      case 'prev-section':
        jumpChartSection(-1);
        break;
      case 'next-song':
        if (stepSongInSetlistOrLibrary(1)) {
          hudNote = `${binding.label}: ${getActiveSong()?.title || 'Next Song'}`;
        }
        break;
      case 'prev-song':
        if (stepSongInSetlistOrLibrary(-1)) {
          hudNote = `${binding.label}: ${getActiveSong()?.title || 'Previous Song'}`;
        }
        break;
      case 'toggle-autoscroll':
        toggleAutoScroll();
        hudNote = `${binding.label}: Auto-Scroll ${state.autoScrollActive ? 'ON' : 'OFF'}`;
        break;
      case 'toggle-rehearse':
        toggleRehearseModeRespectingPins();
        hudNote = `${binding.label}: Rehearse View ${state.rehearseMode ? 'ON' : 'OFF'}`;
        break;
      case 'strum-chord': {
        const song = getActiveSong();
        const parsed = CE.parseChordProDocument(song ? song.chordPro : '');
        const ctx = computeMusicalContext(parsed);
        AF.strumChord(state.selectedPreviewChord, ctx.activeCapo);
        break;
      }
      default:
        break;
    }

    flashPedalMonitor(`${binding.triggerDisplay} → ${hudNote}`, binding.id);
    if (state.pedal.showHudToast && !el['dialog-settings'].open) {
      showToast(`🦶 ${hudNote}`);
    }
  }

  async function connectWebMidiPedals() {
    if (!('requestMIDIAccess' in navigator)) {
      showToast('Web MIDI is not supported in this browser — Bluetooth/USB HID keyboard pedals work automatically!');
      return;
    }
    try {
      const midi = await navigator.requestMIDIAccess();
      const attachInputs = () => {
        for (const input of midi.inputs.values()) {
          input.onmidimessage = (msg) => {
            const [status, data1, data2] = msg.data;
            const cmd = status & 0xf0;
            // Note On with velocity > 0
            if (cmd === 0x90 && data2 > 0) {
              handleIncomingPedalSignal(`midi:note:${data1}`, `MIDI Note ${data1}`);
            } else if (cmd === 0xb0 && data2 >= 64) {
              // Control Change pedal press (e.g. CC 64 sustain or stompbox CC)
              handleIncomingPedalSignal(`midi:cc:${data1}`, `MIDI CC ${data1}`);
            } else if (cmd === 0xc0) {
              // Program Change foot controller
              handleIncomingPedalSignal(`midi:pc:${data1}`, `MIDI PC ${data1}`);
            }
          };
        }
      };
      attachInputs();
      midi.onstatechange = attachInputs;
      state.midiConnected = true;
      renderPedalSettingsModal();
      showToast('MIDI Foot Pedal inputs connected!');
    } catch (err) {
      showToast('MIDI permission denied or unavailable.');
    }
  }

  function bindPedalSettingsEvents() {
    const openSettings = () => {
      state.learningSwitchId = null;
      renderPedalSettingsModal();
      el['dialog-settings'].showModal();
    };

    el['btn-open-settings'].addEventListener('click', openSettings);
    el['pedal-status-pill'].addEventListener('click', openSettings);

    // Prevent Esc from closing the Settings dialog when the user is cancelling Stomp-to-Learn mode
    el['dialog-settings'].addEventListener('cancel', (e) => {
      if (state.learningSwitchId) {
        e.preventDefault();
        state.learningSwitchId = null;
        renderPedalSettingsModal();
        el['pedal-test-text'].textContent = 'Cancelled pedal learn.';
      }
    });

    el['dialog-settings'].addEventListener('close', () => {
      state.learningSwitchId = null;
    });

    el['chk-pedal-enabled'].addEventListener('change', (e) => {
      state.pedal.enabled = e.target.checked;
      savePedalConfig();
    });

    el['btn-connect-midi'].addEventListener('click', connectWebMidiPedals);

    document.querySelectorAll('[data-pedal-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.pedalPreset;
        if (PEDAL_PRESETS[key]) {
          state.pedal.bindings = structuredClone(PEDAL_PRESETS[key]);
          state.learningSwitchId = null;
          savePedalConfig();
          renderPedalSettingsModal();
          flashPedalMonitor(`Loaded preset: ${btn.textContent}`);
        }
      });
    });

    el['btn-add-pedal-switch'].addEventListener('click', () => {
      const nextNum = state.pedal.bindings.length + 1;
      const newId = 'sw-' + Date.now();
      state.pedal.bindings.push({
        id: newId,
        label: `Pedal ${nextNum}`,
        triggerCode: `key:Digit${Math.min(9, nextNum)}`,
        triggerDisplay: `Digit${Math.min(9, nextNum)}`,
        action: 'scroll-down'
      });
      state.learningSwitchId = newId;
      savePedalConfig();
      renderPedalSettingsModal();
      el['pedal-test-text'].textContent = `Stomp your pedal now to bind "Pedal ${nextNum}"...`;
    });

    el['range-pedal-scroll-pct'].addEventListener('input', (e) => {
      state.pedal.scrollStepPct = Number(e.target.value);
      el['label-pedal-scroll-pct'].textContent = `${state.pedal.scrollStepPct}%`;
      savePedalConfig();
    });

    el['range-pedal-debounce'].addEventListener('input', (e) => {
      state.pedal.debounceMs = Number(e.target.value);
      el['label-pedal-debounce'].textContent = `${state.pedal.debounceMs}ms`;
      savePedalConfig();
    });

    el['chk-pedal-smooth-scroll'].addEventListener('change', (e) => {
      state.pedal.smoothScroll = e.target.checked;
      savePedalConfig();
    });

    el['chk-pedal-wrap-setlist'].addEventListener('change', (e) => {
      state.pedal.wrapSetlistAtEdges = e.target.checked;
      savePedalConfig();
    });

    el['chk-pedal-hud-toast'].addEventListener('change', (e) => {
      state.pedal.showHudToast = e.target.checked;
      savePedalConfig();
    });

    el['btn-reset-pedal-defaults'].addEventListener('click', () => {
      state.pedal = getDefaultPedalConfig();
      state.learningSwitchId = null;
      savePedalConfig();
      renderPedalSettingsModal();
      flashPedalMonitor('Reset foot pedal settings to factory defaults');
    });

    // Global Keyboard / Bluetooth HID Foot Pedal Listener
    window.addEventListener(
      'keydown',
      (e) => {
        // 1. Stomp-to-Learn active inside Settings
        if (state.learningSwitchId) {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            state.learningSwitchId = null;
            renderPedalSettingsModal();
            el['pedal-test-text'].textContent = 'Cancelled pedal learn.';
            return;
          }
          const norm = normalizeKeyboardTrigger(e);
          if (norm) {
            handleIncomingPedalSignal(norm.code, norm.display, e);
          }
          return;
        }

        // 2. Never hijack typing inside text inputs, textareas, or selects
        const active = document.activeElement;
        if (active) {
          const tag = active.tagName;
          const isTextInput =
            tag === 'TEXTAREA' ||
            tag === 'SELECT' ||
            active.isContentEditable ||
            (tag === 'INPUT' && !['checkbox', 'radio', 'range', 'button'].includes(active.type));
          if (isTextInput) return;
        }

        // Ignore if another modal (Import / Export) is open, except Settings where Live Test works!
        if (
          (el['dialog-import']?.open || el['dialog-export-sbp']?.open || el['dialog-install-help']?.open) &&
          !el['dialog-settings']?.open
        ) {
          return;
        }

        if (e.repeat) return; // Ignore held key auto-repeat from sustained pedal press

        const norm = normalizeKeyboardTrigger(e);
        if (!norm) return;
        handleIncomingPedalSignal(norm.code, norm.display, e);
      },
      true
    );
  }

  function toggleRehearseModeRespectingPins() {
    state.rehearseMode = !state.rehearseMode;
    if (state.rehearseMode) {
      state.preRehearseColumns = {
        leftOpen: state.columns.left.open,
        centerOpen: state.columns.center.open,
        rightOpen: state.columns.right.open
      };
      state.columns.center.open = true;
      if (!state.columns.left.pinned) state.columns.left.open = false;
      if (!state.columns.right.pinned) state.columns.right.open = false;
    } else if (state.preRehearseColumns) {
      if (!state.columns.left.pinned) state.columns.left.open = state.preRehearseColumns.leftOpen;
      if (!state.columns.center.pinned) state.columns.center.open = state.preRehearseColumns.centerOpen;
      if (!state.columns.right.pinned) state.columns.right.open = state.preRehearseColumns.rightOpen;
      if (!state.columns.left.open && !state.columns.center.open && !state.columns.right.open) {
        state.columns.center.open = true;
      }
      state.preRehearseColumns = null;
    }
    savePrefs();
    renderTopControlsState();
  }

  function insertAtEditorCursor(snippet) {
    const song = getActiveSong();
    if (song) ensureSongHistory(song);
    const ta = el['chordpro-textarea'];
    ta.focus();
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    const before = ta.value.slice(0, start);
    const after = ta.value.slice(end);
    ta.value = before + snippet + after;
    const cursorOffset = snippet === '[]' ? start + 1 : start + snippet.length;
    ta.setSelectionRange(cursorOffset, cursorOffset);
    if (song) {
      song.chordPro = ta.value;
      recordLyricHistory(song, song.chordPro, cursorOffset, cursorOffset, false);
      syncQuickMetaInputsFromDoc();
      saveSongs();
      renderAll();
    }
  }

  function updateNetworkBadge() {
    if (!el['pwa-status-pill']) return;
    el['pwa-status-pill'].textContent = navigator.onLine ? 'OFFLINE READY' : 'OFFLINE MODE';
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
          console.warn('SW registration skipped:', err);
        });
      });
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ========================================================================
     Boot
     ======================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    cacheDom();
    loadState();
    bindEvents();
    updateNetworkBadge();
    registerServiceWorker();

    const initialSong = getActiveSong();
    if (initialSong) {
      ensureSongHistory(initialSong);
      el['chordpro-textarea'].value = initialSong.chordPro;
      syncQuickMetaInputsFromDoc();
    }
    renderAll();
  });
})();
