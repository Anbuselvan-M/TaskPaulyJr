/**
 * render.js — Shared DOM renderer for the Call Sheet document.
 *
 * Used by BOTH:
 * - index.html (Preview Call Sheet tab, via app.js)
 * - view.html  (Read-only shared link page, via view.js)
 *
 * To change how the Preview / PDF / Shared Call Sheet displays shoot header,
 * sorted Scene Schedule rows, Cast Call Times rows, or Additional Details tiles,
 * edit renderCallSheet() here once and both pages update together.
 */
(function () {
  'use strict';

  const CallSheet = window.CallSheet;

  function renderCallSheet(sheet, refs) {
    const { shootDay, scenes, cast, additional } = CallSheet.normalizeSheet(sheet);

    // 1. Header title & project/schedule subtitle
    refs.title.textContent = (shootDay.title || 'CALL SHEET').toUpperCase();
    const subtitleParts = [shootDay.project, shootDay.schedule].filter(Boolean);
    refs.subtitle.textContent = subtitleParts.join('  |  ');
    refs.subtitle.hidden = subtitleParts.length === 0;

    // 2. Summary bar (Date, Location, General Call)
    refs.date.textContent = CallSheet.formatShootDate(shootDay.date);
    refs.location.textContent = shootDay.location || 'Location TBD';
    refs.generalCall.textContent = CallSheet.formatTime(shootDay.generalCall);

    // 3. Scene Schedule table (sorted chronologically)
    const validScenes = CallSheet.sortScenes(
      scenes.filter((s) => s.number || s.description || s.time)
    );
    refs.scenesEmpty.hidden = validScenes.length > 0;
    refs.scenesBody.replaceChildren(
      ...validScenes.map((scene) => {
        const tr = document.createElement('tr');

        const tdTime = document.createElement('td');
        tdTime.className = 'col-time';
        tdTime.textContent = CallSheet.formatTime(scene.time);

        const tdNum = document.createElement('td');
        const pill = document.createElement('span');
        pill.className = 'scene-pill';
        pill.textContent = scene.number || '—';
        tdNum.append(pill);

        const tdDesc = document.createElement('td');
        tdDesc.textContent = scene.description || 'Untitled scene';

        tr.append(tdTime, tdNum, tdDesc);
        return tr;
      })
    );

    // 4. Cast Call Times table (sorted chronologically)
    const validCast = CallSheet.sortCast(
      cast.filter((c) => c.name || c.character || c.callTime)
    );
    refs.castEmpty.hidden = validCast.length > 0;
    refs.castBody.replaceChildren(
      ...validCast.map((member) => {
        const tr = document.createElement('tr');

        const tdTime = document.createElement('td');
        tdTime.className = 'col-time';
        tdTime.textContent = CallSheet.formatTime(member.callTime);

        const tdName = document.createElement('td');
        tdName.className = 'col-name';
        tdName.textContent = member.name || 'Unnamed';

        const tdChar = document.createElement('td');
        tdChar.textContent = member.character || '—';

        tr.append(tdTime, tdName, tdChar);
        return tr;
      })
    );

    // 5. Additional Details tiles (auto-hides blank tiles and empty section)
    const tiles = [
      [refs.tileLocationDetails, refs.locationDetails, additional.locationDetails],
      [refs.tileParking, refs.parking, additional.parking],
      [refs.tileCatering, refs.catering, additional.catering],
      [refs.tileProductionContact, refs.productionContact, additional.productionContact],
    ];
    let hasAdditional = false;
    for (const [tileEl, textEl, value] of tiles) {
      const trimmed = (value || '').trim();
      tileEl.hidden = !trimmed;
      textEl.textContent = trimmed;
      if (trimmed) hasAdditional = true;
    }
    refs.additionalCard.hidden = !hasAdditional;
  }

  window.CallSheetRenderer = { renderCallSheet };
})();
