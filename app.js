/**
 * app.js — Editor & Preview controller for index.html.
 *
 * Where to make changes:
 * - localStorage persistence key & sample data migration: STORAGE_KEY, loadFromStorage()
 * - Saved vs. draft state & "Saved!" / "Unsaved Changes!" indicator: updateDirtyIndicators()
 * - Inline Scene / Cast row editors: renderScenesEditor(), renderCastEditor()
 * - Required-field validation on Save: validateForm()
 * - Button click / input handlers (Save, Clear, Load Sample, Share, Download PDF): bindEvents()
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'tiny-call-sheet:v2';
  const CallSheet = window.CallSheet;
  const Renderer = window.CallSheetRenderer;

  // Backward-compatible redirect if someone opens an older index.html#sheet=... URL
  if (window.location.hash && window.location.hash.startsWith('#sheet=')) {
    const viewUrl = new URL('view.html', window.location.href);
    viewUrl.hash = window.location.hash;
    window.location.replace(viewUrl.toString());
    return;
  }

  // savedSheet drives Preview Call Sheet and Share links; draftSheet holds unsaved edits
  const state = {
    savedSheet: CallSheet.createEmptySheet(),
    draftSheet: CallSheet.createEmptySheet(),
    mode: 'edit',
  };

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

  function makeId(prefix) {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
    }
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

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

  function loadFromStorage() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw === null) {
        return CallSheet.createSampleSheet();
      }
      const loaded = CallSheet.normalizeSheet(JSON.parse(raw));
      loaded.scenes = loaded.scenes.map((scene) =>
        scene.id === 'sc-4' && scene.description === 'Wrap scene – at the café'
          ? { ...scene, description: 'Wrap scene – at the cafe' }
          : scene
      );
      loaded.cast = loaded.cast.map((member) =>
        member.id === 'ca-6' && member.character === 'Café Owner'
          ? { ...member, character: 'cafe owner' }
          : member
      );
      return loaded;
    } catch (_err) {
      return CallSheet.createSampleSheet();
    }
  }

  function persistSavedSheet() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.savedSheet));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function hasUnsavedChanges() {
    return !CallSheet.sheetsEqual(state.draftSheet, state.savedSheet);
  }

  function updateDirtyIndicators() {
    const dirty = hasUnsavedChanges();
    els.unsavedBanner.hidden = !dirty;
    if (dirty) {
      els.saveStatus.textContent = 'Unsaved Changes!';
      els.saveStatus.classList.add('save-status-unsaved');
      els.saveStatus.classList.remove('save-status-saved');
    } else {
      els.saveStatus.textContent = 'Saved!';
      els.saveStatus.classList.add('save-status-saved');
      els.saveStatus.classList.remove('save-status-unsaved');
    }
  }

  function updateDocumentTitle() {
    document.title = CallSheet.formatPdfTitle(state.savedSheet);
  }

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

  function clearEditError() {
    els.editError.hidden = true;
    els.editError.textContent = '';
    for (const el of els.form.querySelectorAll('[aria-invalid="true"]')) {
      el.removeAttribute('aria-invalid');
    }
  }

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

  function renderScenesEditor(focusLast) {
    const scenes = state.draftSheet.scenes;
    els.scenesEmptyHint.hidden = scenes.length > 0;

    els.scenesRows.replaceChildren(
      ...scenes.map((scene, idx) => {
        const row = document.createElement('div');
        row.className = 'inline-row inline-row-scene';

        const timeInput = document.createElement('input');
        timeInput.type = 'time';
        timeInput.value = scene.time;
        timeInput.setAttribute('aria-label', `Scene ${idx + 1} time`);
        timeInput.addEventListener('input', () => {
          scene.time = timeInput.value;
          timeInput.removeAttribute('aria-invalid');
          updateDirtyIndicators();
        });

        const numInput = document.createElement('input');
        numInput.type = 'text';
        numInput.value = scene.number;
        numInput.placeholder = 'S-1';
        numInput.setAttribute('aria-label', `Scene ${idx + 1} number`);
        numInput.addEventListener('input', () => {
          scene.number = numInput.value.trim();
          numInput.removeAttribute('aria-invalid');
          updateDirtyIndicators();
        });

        const descInput = document.createElement('input');
        descInput.type = 'text';
        descInput.className = 'row-desc-input';
        descInput.value = scene.description;
        descInput.placeholder = 'Scene description';
        descInput.setAttribute('aria-label', `Scene ${idx + 1} description`);
        descInput.addEventListener('input', () => {
          scene.description = descInput.value.trim();
          descInput.removeAttribute('aria-invalid');
          updateDirtyIndicators();
        });

        const trashBtn = createTrashButton(`Remove scene ${scene.number || idx + 1}`, () => {
          state.draftSheet.scenes = state.draftSheet.scenes.filter((s) => s.id !== scene.id);
          renderScenesEditor(false);
          updateDirtyIndicators();
        });

        row.append(
          createGripIcon(),
          wrapCell('Time *', timeInput, false),
          wrapCell('Scene No. *', numInput, false),
          wrapCell('Description *', descInput, true),
          trashBtn
        );
        return row;
      })
    );

    if (focusLast && els.scenesRows.lastElementChild) {
      const firstInput = els.scenesRows.lastElementChild.querySelector('input');
      if (firstInput) firstInput.focus();
    }
  }

  function renderCastEditor(focusLast) {
    const cast = state.draftSheet.cast;
    els.castEmptyHint.hidden = cast.length > 0;

    els.castRows.replaceChildren(
      ...cast.map((member, idx) => {
        const row = document.createElement('div');
        row.className = 'inline-row inline-row-cast';

        const timeInput = document.createElement('input');
        timeInput.type = 'time';
        timeInput.value = member.callTime;
        timeInput.setAttribute('aria-label', `Cast ${idx + 1} call time`);
        timeInput.addEventListener('input', () => {
          member.callTime = timeInput.value;
          timeInput.removeAttribute('aria-invalid');
          updateDirtyIndicators();
        });

        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.value = member.name;
        nameInput.placeholder = 'Actor name';
        nameInput.setAttribute('aria-label', `Cast ${idx + 1} name`);
        nameInput.addEventListener('input', () => {
          member.name = nameInput.value.trim();
          nameInput.removeAttribute('aria-invalid');
          updateDirtyIndicators();
        });

        const charInput = document.createElement('input');
        charInput.type = 'text';
        charInput.className = 'row-char-input';
        charInput.value = member.character;
        charInput.placeholder = 'Character';
        charInput.setAttribute('aria-label', `Cast ${idx + 1} character`);
        charInput.addEventListener('input', () => {
          member.character = charInput.value.trim();
          charInput.removeAttribute('aria-invalid');
          updateDirtyIndicators();
        });

        const trashBtn = createTrashButton(`Remove cast member ${member.name || idx + 1}`, () => {
          state.draftSheet.cast = state.draftSheet.cast.filter((c) => c.id !== member.id);
          renderCastEditor(false);
          updateDirtyIndicators();
        });

        row.append(
          createGripIcon(),
          wrapCell('Call Time *', timeInput, false),
          wrapCell('Name *', nameInput, false),
          wrapCell('Character *', charInput, true),
          trashBtn
        );
        return row;
      })
    );

    if (focusLast && els.castRows.lastElementChild) {
      const firstInput = els.castRows.lastElementChild.querySelector('input');
      if (firstInput) firstInput.focus();
    }
  }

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
        input.setAttribute('aria-invalid', 'true');
        els.editError.textContent = msg;
        els.editError.hidden = false;
        input.focus();
        return false;
      }
    }

    const sceneRowEls = Array.from(els.scenesRows.querySelectorAll('.inline-row-scene'));
    for (let i = 0; i < sceneRowEls.length; i += 1) {
      const inputs = sceneRowEls[i].querySelectorAll('input');
      const [timeInput, numInput, descInput] = inputs;
      if (!timeInput.value || !numInput.value.trim() || !descInput.value.trim()) {
        const firstEmpty = !timeInput.value
          ? timeInput
          : !numInput.value.trim()
            ? numInput
            : descInput;
        firstEmpty.setAttribute('aria-invalid', 'true');
        els.editError.textContent = `Complete Time, Scene No., and Description for Scene row ${i + 1}, or remove it.`;
        els.editError.hidden = false;
        firstEmpty.focus();
        return false;
      }
    }

    const castRowEls = Array.from(els.castRows.querySelectorAll('.inline-row-cast'));
    for (let i = 0; i < castRowEls.length; i += 1) {
      const inputs = castRowEls[i].querySelectorAll('input');
      const [timeInput, nameInput, charInput] = inputs;
      if (!timeInput.value || !nameInput.value.trim() || !charInput.value.trim()) {
        const firstEmpty = !timeInput.value
          ? timeInput
          : !nameInput.value.trim()
            ? nameInput
            : charInput;
        firstEmpty.setAttribute('aria-invalid', 'true');
        els.editError.textContent = `Complete Call Time, Name, and Character for Cast row ${i + 1}, or remove it.`;
        els.editError.hidden = false;
        firstEmpty.focus();
        return false;
      }
    }

    return true;
  }

  function bindEvents() {
    els.modeEditBtn.addEventListener('click', () => setMode('edit', true));
    els.modePreviewBtn.addEventListener('click', () => setMode('sheet', true));
    els.unsavedBackBtn.addEventListener('click', () => setMode('edit', true));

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
        input.removeAttribute('aria-invalid');
        if (!els.editError.hidden) els.editError.hidden = true;
        updateDirtyIndicators();
      });
    }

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

    els.addSceneBtn.addEventListener('click', () => {
      state.draftSheet.scenes.push({
        id: makeId('sc'),
        number: '',
        description: '',
        time: '',
      });
      renderScenesEditor(true);
      updateDirtyIndicators();
    });

    els.addCastBtn.addEventListener('click', () => {
      state.draftSheet.cast.push({
        id: makeId('ca'),
        name: '',
        character: '',
        callTime: '',
      });
      renderCastEditor(true);
      updateDirtyIndicators();
    });

    els.loadSampleBtn.addEventListener('click', () => {
      state.draftSheet = CallSheet.createSampleSheet();
      clearEditError();
      syncStaticInputs();
      renderScenesEditor(false);
      renderCastEditor(false);
      updateDirtyIndicators();
    });

    els.clearAllBtn.addEventListener('click', () => {
      state.draftSheet = CallSheet.createEmptySheet();
      clearEditError();
      syncStaticInputs();
      renderScenesEditor(false);
      renderCastEditor(false);
      updateDirtyIndicators();
    });

    els.form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!validateForm()) return;
      state.savedSheet = CallSheet.cloneSheet(state.draftSheet);
      persistSavedSheet();
      renderPreview();
      setMode('sheet', true);
    });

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
    state.savedSheet = loadFromStorage();
    state.draftSheet = CallSheet.cloneSheet(state.savedSheet);
    syncStaticInputs();
    bindEvents();
    setMode('edit');
    renderAll();
  }

  init();
})();
