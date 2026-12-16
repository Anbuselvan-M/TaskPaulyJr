/**
 * view.js — Entry script for the read-only shared page (view.html).
 *
 * Sections:
 * 1. DOM References       — Target nodes inside view.html
 * 2. URL Hash Decoding    — Reads #sheet=... and renders or shows fallback error
 * 3. Lifecycle Listeners  — Re-renders automatically on hashchange
 */
(function () {
  'use strict';

  const CallSheet = window.CallSheet;
  const Renderer = window.CallSheetRenderer;

  const docEl = document.getElementById('call-sheet-doc');
  const missingEl = document.getElementById('view-missing');

  const refs = {
    title: document.getElementById('view-title'),
    subtitle: document.getElementById('view-subtitle'),
    date: document.getElementById('view-date'),
    location: document.getElementById('view-location'),
    generalCall: document.getElementById('view-general-call'),
    scenesBody: document.getElementById('view-scenes-body'),
    scenesEmpty: document.getElementById('view-scenes-empty'),
    castBody: document.getElementById('view-cast-body'),
    castEmpty: document.getElementById('view-cast-empty'),
    additionalCard: document.getElementById('view-additional-card'),
    tileLocationDetails: document.getElementById('view-tile-location-details'),
    tileParking: document.getElementById('view-tile-parking'),
    tileCatering: document.getElementById('view-tile-catering'),
    tileProductionContact: document.getElementById('view-tile-production-contact'),
    locationDetails: document.getElementById('view-location-details'),
    parking: document.getElementById('view-parking'),
    catering: document.getElementById('view-catering'),
    productionContact: document.getElementById('view-production-contact'),
  };

  function renderSharedView() {
    const hash = window.location.hash || '';
    const encoded = hash.startsWith('#sheet=') ? hash.slice('#sheet='.length) : '';
    const sheet = CallSheet.decodeSheetFromUrl(encoded);

    if (!sheet) {
      docEl.hidden = true;
      missingEl.hidden = false;
      document.title = 'Pauly Jr Pictures Call Sheet';
      return;
    }

    missingEl.hidden = true;
    docEl.hidden = false;
    document.title = CallSheet.formatPdfTitle(sheet);
    Renderer.renderCallSheet(sheet, refs);
  }

  window.addEventListener('hashchange', renderSharedView);
  renderSharedView();
})();
