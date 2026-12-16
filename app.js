/**
 * app.js — Editor & Preview controller for index.html.
 *
 * Sections in this file:
 * 1. Configuration, State & DOM Refs — Draft/saved state and element map
 * 2. Empty Starter State & Dirty UI  — Blank-on-open state, "Unsaved Changes!" & 3s "Saved!" badge
 * 3. Mode Switching & Form Sync      — Edit/Preview toggles, syncing inputs from draft state
 * 4. Inline Editors (Scenes & Cast)  — Shared row renderer, starter placeholder rows, deletion
 * 5. Form Validation                 — Required field checks & inline row validation on Save
 * 6. Preview, PDF & Share Actions    — Document rendering, print-to-PDF, clipboard/Web Share
 * 7. Event Binding & Initialization  — Wiring all user interactions and booting the app
 */
(function () {
  'use strict';

  /* =========================================================================
     1. CONFIGURATION, STATE & DOM REFS
     ========================================================================= */
  const LEGACY_STORAGE_KEYS = ['tiny-call-sheet:v2', 'tiny-call-sheet:v3'];
  const CallSheet = window.CallSheet;
  const Renderer = window.CallSheetRenderer;

  // Redirect older index.html#sheet=... URLs to the dedicated read-only view.html page
  if (window.location.hash && window.location.hash.startsWith('#sheet=')) {
    const viewUrl = new URL('view.html', window.location.href);
    viewUrl.hash = window.location.hash;
    window.location.replace(viewUrl.toString());
    return;
  }

  // savedSheet powers Preview, PDF, and Share links; draftSheet holds live form edits
  const state = {
    savedSheet: CallSheet.createEmptySheet(),
    draftSheet: CallSheet.createEmptySheet(),
    mode: 'edit',
  };

  // Cache all interactive DOM nodes once on startup
  const els = {
    appShell: document.getElementById('app-shell'),
    modeEditBtn: document.getElementById('mode-edit-btn'),
    modePreviewBtn: document.getElementById('mode-preview-btn'),

    form: document.getElementById('call-sheet-form'),
    shootTitle: document.getElementById('shoot-title'),
    shootProject: document.getElementById('shoot-project'),
    shootSchedule: document.getElementById('shoot-schedule'),
    shootDate: document.getElementById('shoot-date'),
    shootLocation: document.getElementById('shoot-location'),
    generalCall: document.getElementById('general-call'),

    addSceneBtn: document.getElementById('add-scene-btn'),
    scenesRows: document.getElementById('scenes-rows'),
    scenesEmptyHint: document.getElementById('scenes-empty-hint'),

    addCastBtn: document.getElementById('add-cast-btn'),
    castRows: document.getElementById('cast-rows'),
    castEmptyHint: document.getElementById('cast-empty-hint'),

    addLocationDetails: document.getElementById('add-location-details'),
    addParking: document.getElementById('add-parking'),
    addCatering: document.getElementById('add-catering'),
    addProductionContact: document.getElementById('add-production-contact'),

    editError: document.getElementById('edit-error'),
    loadSampleBtn: document.getElementById('load-sample-btn'),
    saveStatus: document.getElementById('save-status'),
    clearAllBtn: document.getElementById('clear-all-btn'),

    unsavedBanner: document.getElementById('unsaved-banner'),
    unsavedBackBtn: document.getElementById('unsaved-back-btn'),

    downloadPdfBtn: document.getElementById('download-pdf-btn'),
    shareLinkBtn: document.getElementById('share-link-btn'),
    shareFeedback: document.getElementById('share-feedback'),

    previewRefs: {
      title: document.getElementById('preview-title'),
      subtitle: document.getElementById('preview-subtitle'),
      date: document.getElementById('preview-date'),
      location: document.getElementById('preview-location'),
      generalCall: document.getElementById('preview-general-call'),
      scenesBody: document.getElementById('preview-scenes-body'),
      scenesEmpty: document.getElementById('preview-scenes-empty'),
      castBody: document.getElementById('preview-cast-body'),
      castEmpty: document.getElementById('preview-cast-empty'),
      additionalCard: document.getElementById('preview-additional-card'),
      tileLocationDetails: document.getElementById('tile-location-details'),
      tileParking: document.getElementById('tile-parking'),
      tileCatering: document.getElementById('tile-catering'),
      tileProductionContact: document.getElementById('tile-production-contact'),
      locationDetails: document.getElementById('preview-location-details'),
      parking: document.getElementById('preview-parking'),
      catering: document.getElementById('preview-catering'),
      productionContact: document.getElementById('preview-production-contact'),
    },
  };

  let feedbackTimer = null;
  let saveFeedbackTimer = null;
  let showingSavedFeedback = false;

  /* =========================================================================
     2. EMPTY STARTER STATE & UNSAVED STATUS TRACKING
     ========================================================================= */
  // Generate unique row IDs for dynamic Scene and Cast entries
  function makeId(prefix) {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
    }
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function createEmptySceneRow() {
    return { id: makeId('sc'), number: '', description: '', time: '' };
  }

  function createEmptyCastRow() {
    return { id: makeId('ca'), name: '', character: '', callTime: '' };
  }

  // Ensure Scenes & Cast each start with 1 blank placeholder row ready for direct typing
  function withStarterRows(sheet) {
    const draft = CallSheet.cloneSheet(sheet);
    if (draft.scenes.length === 0) {
      draft.scenes.push(createEmptySceneRow());
    }
    if (draft.cast.length === 0) {
      draft.cast.push(createEmptyCastRow());
    }
    return draft;
  }

  // Clear older localStorage keys so prior sessions never pre-fill on open/reload
  function clearLegacyStorage() {
    try {
      for (const key of LEGACY_STORAGE_KEYS) {
        window.localStorage.removeItem(key);
      }
    } catch (_err) {
      // Ignore storage access errors in restricted contexts.
    }
  }

  function hasUnsavedChanges() {
    return !CallSheet.sheetsEqual(state.draftSheet, state.savedSheet);
  }

  function clearSavedFeedbackTimer() {
    if (saveFeedbackTimer) {
      window.clearTimeout(saveFeedbackTimer);
      saveFeedbackTimer = null;
    }
    showingSavedFeedback = false;
  }

  // Show "Saved!" briefly after clicking Save, then hide automatically within 3 seconds
  function showSavedFeedback() {
    clearSavedFeedbackTimer();
    showingSavedFeedback = true;
    updateDirtyIndicators();
    saveFeedbackTimer = window.setTimeout(() => {
      saveFeedbackTimer = null;
      showingSavedFeedback = false;
      updateDirtyIndicators();
    }, 3000);
  }

  // Sync both the Preview unsaved warning banner and the footer status badge
  function updateDirtyIndicators() {
    const dirty = hasUnsavedChanges();
    els.unsavedBanner.hidden = !dirty;

    if (dirty) {
      clearSavedFeedbackTimer();
      els.saveStatus.textContent = 'Unsaved Changes!';
      els.saveStatus.classList.add('save-status-unsaved');
      els.saveStatus.classList.remove('save-status-saved');
      els.saveStatus.hidden = false;
      return;
    }

    if (showingSavedFeedback) {
      els.saveStatus.textContent = 'Saved!';
      els.saveStatus.classList.add('save-status-saved');
      els.saveStatus.classList.remove('save-status-unsaved');
      els.saveStatus.hidden = false;
      return;
    }

    els.saveStatus.textContent = '';
    els.saveStatus.hidden = true;
  }

  /* =========================================================================
     3. MODE SWITCHING & FORM SYNCHRONIZATION
     ========================================================================= */
  function updateDocumentTitle() {
    document.title = CallSheet.formatPdfTitle(state.savedSheet);
  }

  // Toggle between Page 1 (Edit Details) and Page 2 (Preview Call Sheet)
  function setMode(nextMode, scrollTop) {
    state.mode = nextMode === 'sheet' ? 'sheet' : 'edit';
    els.appShell.dataset.mode = state.mode;
    els.modeEditBtn.setAttribute('aria-pressed', String(state.mode === 'edit'));
    els.modePreviewBtn.setAttribute('aria-pressed', String(state.mode === 'sheet'));
    if (state.mode === 'sheet') {
      renderPreview();
    }
    if (scrollTop) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  // Push current draftSheet values into all static Shoot Details & Additional Details fields
  function syncStaticInputs() {
    const { shootDay, additional } = state.draftSheet;
    els.shootTitle.value = shootDay.title;
    els.shootProject.value = shootDay.project;
    els.shootSchedule.value = shootDay.schedule;
    els.shootDate.value = shootDay.date;
    els.shootLocation.value = shootDay.location;
    els.generalCall.value = shootDay.generalCall;

    els.addLocationDetails.value = additional.locationDetails;
    els.addParking.value = additional.parking;
    els.addCatering.value = additional.catering;
    els.addProductionContact.value = additional.productionContact;
  }

  function clearFieldError(input) {
    input.removeAttribute('aria-invalid');
    if (!els.editError.hidden) els.editError.hidden = true;
  }

  function clearEditError() {
    els.editError.hidden = true;
    els.editError.textContent = '';
    for (const el of els.form.querySelectorAll('[aria-invalid="true"]')) {
      el.removeAttribute('aria-invalid');
    }
  }

  // Replace draft state (used by Load Sample and Clear) and refresh all editor UI
  function applyDraftSheet(nextSheet) {
    state.draftSheet = nextSheet;
    clearEditError();
    syncStaticInputs();
    renderScenesEditor(false);
    renderCastEditor(false);
    updateDirtyIndicators();
  }

  /* =========================================================================
     4. INLINE EDITORS (SCENES & CAST)
     ========================================================================= */
  function createGripIcon() {
    const span = document.createElement('span');
    span.className = 'row-grip';
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML =
      '<svg viewBox="0 0 16 16" fill="currentColor"><circle cx="5" cy="3.5" r="1.2"/><circle cx="11" cy="3.5" r="1.2"/><circle cx="5" cy="8" r="1.2"/><circle cx="11" cy="8" r="1.2"/><circle cx="5" cy="12.5" r="1.2"/><circle cx="11" cy="12.5" r="1.2"/></svg>';
    return span;
  }

  function createTrashButton(label, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'icon-trash-btn';
    btn.setAttribute('aria-label', label);
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>';
    btn.addEventListener('click', onClick);
    return btn;
  }

  // Wrap an input with a mobile-only label so rows stack cleanly on small screens
  function wrapCell(labelText, inputEl, isWide) {
    const cell = document.createElement('div');
    cell.className = isWide ? 'mobile-cell mobile-cell-wide' : 'mobile-cell';
    const label = document.createElement('span');
    label.className = 'cell-label';
    label.textContent = labelText;
    label.setAttribute('aria-hidden', 'true');
    cell.append(label, inputEl);
    return cell;
  }

  function createRowInput({ type, value, placeholder, ariaLabel, onChange }) {
    const input = document.createElement('input');
    input.type = type;
    input.value = value;
    if (placeholder) input.placeholder = placeholder;
    input.setAttribute('aria-label', ariaLabel);
    input.addEventListener('input', () => {
      onChange(input.value);
      clearFieldError(input);
      updateDirtyIndicators();
    });
    return input;
  }

  // Shared row renderer used by both Scenes and Cast editors
  function renderInlineList({ items, containerEl, emptyHintEl, rowClassName, buildFields, getRemoveLabel, onRemove, focusLast }) {
    emptyHintEl.hidden = items.length > 0;

    containerEl.replaceChildren(
      ...items.map((item, idx) => {
        const row = document.createElement('div');
        row.className = `inline-row ${rowClassName}`;

        const cells = buildFields(item, idx).map((field) =>
          wrapCell(field.mobileLabel, createRowInput(field.input), field.isWide)
        );
        const trashBtn = createTrashButton(getRemoveLabel(item, idx), () => onRemove(item.id));

        row.append(createGripIcon(), ...cells, trashBtn);
        return row;
      })
    );

    if (focusLast && containerEl.lastElementChild) {
      const firstInput = containerEl.lastElementChild.querySelector('input');
      if (firstInput) firstInput.focus();
    }
  }

  function renderScenesEditor(focusLast) {
    renderInlineList({
      items: state.draftSheet.scenes,
      containerEl: els.scenesRows,
      emptyHintEl: els.scenesEmptyHint,
      rowClassName: 'inline-row-scene',
      focusLast,
      getRemoveLabel: (scene, idx) => `Remove scene ${scene.number || idx + 1}`,
      onRemove: (id) => {
        state.draftSheet.scenes = state.draftSheet.scenes.filter((s) => s.id !== id);
        renderScenesEditor(false);
        updateDirtyIndicators();
      },
      buildFields: (scene, idx) => [
        {
          mobileLabel: 'Time *',
          isWide: false,
          input: {
            type: 'time',
            value: scene.time,
            ariaLabel: `Scene ${idx + 1} time`,
            onChange: (val) => { scene.time = val; },
          },
        },
        {
          mobileLabel: 'Scene No. *',
          isWide: false,
          input: {
            type: 'text',
            value: scene.number,
            placeholder: 'S-1',
            ariaLabel: `Scene ${idx + 1} number`,
            onChange: (val) => { scene.number = val.trim(); },
          },
        },
        {
          mobileLabel: 'Description *',
          isWide: true,
          input: {
            type: 'text',
            value: scene.description,
            placeholder: 'Scene description',
            ariaLabel: `Scene ${idx + 1} description`,
            onChange: (val) => { scene.description = val.trim(); },
          },
        },
      ],
    });
  }

  function renderCastEditor(focusLast) {
    renderInlineList({
      items: state.draftSheet.cast,
      containerEl: els.castRows,
      emptyHintEl: els.castEmptyHint,
      rowClassName: 'inline-row-cast',
      focusLast,
      getRemoveLabel: (member, idx) => `Remove cast member ${member.name || idx + 1}`,
      onRemove: (id) => {
        state.draftSheet.cast = state.draftSheet.cast.filter((c) => c.id !== id);
        renderCastEditor(false);
        updateDirtyIndicators();
      },
      buildFields: (member, idx) => [
        {
          mobileLabel: 'Call Time *',
          isWide: false,
          input: {
            type: 'time',
            value: member.callTime,
            ariaLabel: `Cast ${idx + 1} call time`,
            onChange: (val) => { member.callTime = val; },
          },
        },
        {
          mobileLabel: 'Name *',
          isWide: false,
          input: {
            type: 'text',
            value: member.name,
            placeholder: 'Actor name',
            ariaLabel: `Cast ${idx + 1} name`,
            onChange: (val) => { member.name = val.trim(); },
          },
        },
        {
          mobileLabel: 'Character *',
          isWide: true,
          input: {
            type: 'text',
            value: member.character,
            placeholder: 'Character',
            ariaLabel: `Cast ${idx + 1} character`,
            onChange: (val) => { member.character = val.trim(); },
          },
        },
      ],
    });
  }

  /* =========================================================================
     5. FORM VALIDATION
     ========================================================================= */
  function showValidationError(input, message) {
    input.setAttribute('aria-invalid', 'true');
    els.editError.textContent = message;
    els.editError.hidden = false;
    input.focus();
    return false;
  }

  // Validate dynamic Scene / Cast rows; skips completely blank starter rows
  function validateInlineRows(containerEl, rowSelector, rowKind, fieldsDesc) {
    const rows = Array.from(containerEl.querySelectorAll(rowSelector));
    for (let i = 0; i < rows.length; i += 1) {
      const [firstInput, secondInput, thirdInput] = rows[i].querySelectorAll('input');
      const v1 = firstInput.value;
      const v2 = secondInput.value.trim();
      const v3 = thirdInput.value.trim();

      if (!v1 && !v2 && !v3) continue;

      if (!v1 || !v2 || !v3) {
        const firstEmpty = !v1 ? firstInput : !v2 ? secondInput : thirdInput;
        return showValidationError(
          firstEmpty,
          `Complete ${fieldsDesc} for ${rowKind} row ${i + 1}, or remove it.`
        );
      }
    }
    return true;
  }

  function validateForm() {
    clearEditError();

    const requiredShootFields = [
      [els.shootTitle, 'Enter a Shoot Day Title (e.g., Shoot Day 01).'],
      [els.shootProject, 'Enter a Project / Film name.'],
      [els.shootSchedule, 'Enter a Schedule label (e.g., Schedule A).'],
      [els.shootDate, 'Choose a Shoot Date.'],
      [els.shootLocation, 'Enter a Location.'],
      [els.generalCall, 'Choose a General Call Time.'],
    ];

    for (const [input, msg] of requiredShootFields) {
      if (!input.value.trim()) {
        return showValidationError(input, msg);
      }
    }

    if (
      !validateInlineRows(
        els.scenesRows,
        '.inline-row-scene',
        'Scene',
        'Time, Scene No., and Description'
      )
    ) {
      return false;
    }

    if (
      !validateInlineRows(
        els.castRows,
        '.inline-row-cast',
        'Cast',
        'Call Time, Name, and Character'
      )
    ) {
      return false;
    }

    return true;
  }

  /* =========================================================================
     6. PREVIEW, PDF EXPORT & SHARE LINK ACTIONS
     ========================================================================= */
  function renderPreview() {
    updateDocumentTitle();
    Renderer.renderCallSheet(state.savedSheet, els.previewRefs);
    updateDirtyIndicators();
  }

  function renderAll() {
    renderScenesEditor(false);
    renderCastEditor(false);
    renderPreview();
  }

  function showShareFeedback(message) {
    els.shareFeedback.textContent = message;
    if (feedbackTimer) {
      window.clearTimeout(feedbackTimer);
    }
    feedbackTimer = window.setTimeout(() => {
      els.shareFeedback.textContent = '';
    }, 3500);
  }

  async function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    helper.style.fontSize = '16px';
    document.body.append(helper);
    helper.focus();
    helper.select();
    helper.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    helper.remove();
    return ok;
  }

  /* =========================================================================
     7. EVENT BINDING & INITIALIZATION
     ========================================================================= */
  function bindEvents() {
    // Top-bar mode switcher & Preview "Back to Edit" button
    els.modeEditBtn.addEventListener('click', () => setMode('edit', true));
    els.modePreviewBtn.addEventListener('click', () => setMode('sheet', true));
    els.unsavedBackBtn.addEventListener('click', () => setMode('edit', true));

    // Live-bind Shoot Details inputs into draftSheet
    const shootDayBindings = [
      [els.shootTitle, 'title', true],
      [els.shootProject, 'project', true],
      [els.shootSchedule, 'schedule', true],
      [els.shootDate, 'date', false],
      [els.shootLocation, 'location', true],
      [els.generalCall, 'generalCall', false],
    ];
    for (const [input, key, shouldTrim] of shootDayBindings) {
      input.addEventListener('input', () => {
        state.draftSheet.shootDay[key] = shouldTrim ? input.value.trim() : input.value;
        clearFieldError(input);
        updateDirtyIndicators();
      });
    }

    // Live-bind optional Additional Details textareas into draftSheet
    const additionalBindings = [
      [els.addLocationDetails, 'locationDetails'],
      [els.addParking, 'parking'],
      [els.addCatering, 'catering'],
      [els.addProductionContact, 'productionContact'],
    ];
    for (const [textarea, key] of additionalBindings) {
      textarea.addEventListener('input', () => {
        state.draftSheet.additional[key] = textarea.value.trim();
        updateDirtyIndicators();
      });
    }

    // Add Scene & Add Cast row buttons
    els.addSceneBtn.addEventListener('click', () => {
      state.draftSheet.scenes.push(createEmptySceneRow());
      renderScenesEditor(true);
      updateDirtyIndicators();
    });

    els.addCastBtn.addEventListener('click', () => {
      state.draftSheet.cast.push(createEmptyCastRow());
      renderCastEditor(true);
      updateDirtyIndicators();
    });

    // Load Sample button — the only place that fills preset sample shoot data
    els.loadSampleBtn.addEventListener('click', () => {
      applyDraftSheet(CallSheet.createSampleSheet());
    });

    // Clear button — resets draft back to empty fields with starter placeholder rows
    els.clearAllBtn.addEventListener('click', () => {
      applyDraftSheet(withStarterRows(CallSheet.createEmptySheet()));
    });

    // Save button — validates, updates Preview/Share state, and shows "Saved!" for 3s
    els.form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!validateForm()) return;
      state.savedSheet = CallSheet.cloneSheet(state.draftSheet);
      showSavedFeedback();
      renderPreview();
      setMode('sheet', true);
    });

    // Download PDF (Print) & Share Link actions in Preview header
    els.downloadPdfBtn.addEventListener('click', () => {
      updateDocumentTitle();
      window.print();
    });

    window.addEventListener('beforeprint', updateDocumentTitle);

    els.shareLinkBtn.addEventListener('click', async () => {
      const shareUrl = CallSheet.buildShareUrl(window.location.href, state.savedSheet);

      try {
        const copied = await copyText(shareUrl);
        if (copied) {
          showShareFeedback('Link copied!');
          return;
        }
      } catch (_err) {
        // Fall through to mobile share or direct link.
      }

      if (navigator.share) {
        try {
          await navigator.share({
            title: CallSheet.formatPdfTitle(state.savedSheet),
            url: shareUrl,
          });
          showShareFeedback('Shared!');
          return;
        } catch (_err) {
          // User cancelled or share failed.
        }
      }

      window.open(shareUrl, '_blank', 'noopener');
      showShareFeedback('Opened link');
    });
  }

  function init() {
    clearLegacyStorage();
    state.savedSheet = CallSheet.createEmptySheet();
    state.draftSheet = withStarterRows(state.savedSheet);
    syncStaticInputs();
    bindEvents();
    setMode('edit');
    renderAll();

    // Ensure browser back/forward cache restoration keeps inputs synced to state
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) {
        syncStaticInputs();
        renderAll();
      }
    });
  }

  init();
})();
