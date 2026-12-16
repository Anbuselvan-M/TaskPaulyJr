const test = require('node:test');
const assert = require('node:assert/strict');
const CallSheet = require('./sheet.js');

test('sortScenes and sortCast sort chronologically with natural tie-breaking', () => {
  const scenes = CallSheet.sortScenes([
    { id: 's10', number: 'S-10', description: 'Scene ten', time: '09:00' },
    { id: 's2a', number: 'S-2A', description: 'Scene two A', time: '09:00' },
    { id: 's2', number: 'S-2', description: 'Scene two', time: '09:00' },
    { id: 's1', number: 'S-1', description: 'Early scene', time: '06:30' },
  ]);
  assert.deepEqual(
    scenes.map((s) => s.number),
    ['S-1', 'S-2', 'S-2A', 'S-10']
  );

  const cast = CallSheet.sortCast([
    { id: 'c2', name: 'Ravi', character: 'Inspector', callTime: '06:00' },
    { id: 'c1', name: 'Arjun', character: 'Lead', callTime: '05:45' },
  ]);
  assert.deepEqual(
    cast.map((c) => c.name),
    ['Arjun', 'Ravi']
  );
});

test('formatTime handles midnight, noon, AM, PM, and missing times', () => {
  assert.equal(CallSheet.formatTime('00:00'), '12:00 AM');
  assert.equal(CallSheet.formatTime('06:30'), '06:30 AM');
  assert.equal(CallSheet.formatTime('12:00'), '12:00 PM');
  assert.equal(CallSheet.formatTime('13:15'), '01:15 PM');
  assert.equal(CallSheet.formatTime(''), 'TBD');
});

test('formatShootDate formats calendar day cleanly without UTC drift', () => {
  assert.equal(CallSheet.formatShootDate('2025-12-16'), 'Tue, 16 Dec 2025');
  assert.equal(CallSheet.formatShootDate('2026-12-16'), 'Wed, 16 Dec 2026');
  assert.equal(CallSheet.formatShootDate(''), 'Date TBD');
});

test('encodeSheetForUrl and decodeSheetFromUrl round-trip full sheet with Unicode', () => {
  const sample = CallSheet.createSampleSheet();
  sample.shootDay.location = 'Café Lumière — Kochi 🎬';
  sample.cast.push({
    id: 'c-unicode',
    name: 'Joséphine',
    character: 'Chloé',
    callTime: '09:15',
  });

  const encoded = CallSheet.encodeSheetForUrl(sample);
  const decoded = CallSheet.decodeSheetFromUrl(encoded);

  assert.ok(decoded);
  assert.equal(decoded.shootDay.title, 'Shoot Day 01');
  assert.equal(decoded.shootDay.project, 'Feature Film');
  assert.equal(decoded.shootDay.schedule, 'Schedule A');
  assert.match(decoded.shootDay.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(decoded.shootDay.location, 'Café Lumière — Kochi 🎬');
  assert.equal(decoded.shootDay.generalCall, '06:00');
  assert.equal(decoded.scenes.length, 4);
  assert.equal(decoded.cast.length, 7);
  assert.equal(decoded.cast[6].name, 'Joséphine');
  assert.equal(decoded.additional.locationDetails, 'Main House, Kochi');
  assert.equal(decoded.additional.parking, 'On-site (Crew & Cast)');
});

test('decodeSheetFromUrl returns null for malformed payloads', () => {
  assert.equal(CallSheet.decodeSheetFromUrl(''), null);
  assert.equal(CallSheet.decodeSheetFromUrl('not-valid-base64!!!'), null);
});

test('formatPdfTitle includes call sheet date and Pauly Jr Pictures Call Sheet', () => {
  const fixed = CallSheet.createEmptySheet();
  fixed.shootDay.date = '2026-12-16';
  assert.equal(
    CallSheet.formatPdfTitle(fixed),
    'Wed, 16 Dec 2026 - Pauly Jr Pictures Call Sheet'
  );

  const sample = CallSheet.createSampleSheet();
  const now = new Date();
  const expectedToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  assert.equal(sample.shootDay.date, expectedToday);
  assert.equal(
    CallSheet.formatPdfTitle(sample),
    `${CallSheet.formatShootDate(expectedToday)} - Pauly Jr Pictures Call Sheet`
  );
  assert.equal(sample.scenes[3].description, 'Wrap scene – at the cafe');
  assert.equal(sample.cast[5].character, 'cafe owner');

  const empty = CallSheet.createEmptySheet();
  assert.equal(CallSheet.formatPdfTitle(empty), 'Pauly Jr Pictures Call Sheet');
});

test('sheetsEqual and cloneSheet detect unsaved edits accurately', () => {
  const saved = CallSheet.createSampleSheet();
  const draft = CallSheet.cloneSheet(saved);

  assert.equal(CallSheet.sheetsEqual(saved, draft), true);

  // Changing internal row IDs alone should still be considered equal
  draft.scenes[0].id = 'different-scene-id';
  draft.cast[0].id = 'different-cast-id';
  assert.equal(CallSheet.sheetsEqual(saved, draft), true);

  draft.shootDay.location = 'Alleppey, Kerala';
  assert.equal(CallSheet.sheetsEqual(saved, draft), false);

  const draft2 = CallSheet.cloneSheet(saved);
  draft2.scenes.push({ id: 'sc-x', number: 'S-5', description: 'Night exterior', time: '18:00' });
  assert.equal(CallSheet.sheetsEqual(saved, draft2), false);

  const draft3 = CallSheet.cloneSheet(saved);
  draft3.cast[0].name = 'Vikram Rao';
  assert.equal(CallSheet.sheetsEqual(saved, draft3), false);

  const draft4 = CallSheet.cloneSheet(saved);
  draft4.additional.parking = 'Valet only';
  assert.equal(CallSheet.sheetsEqual(saved, draft4), false);
});

test('normalizeSheet sanitizes invalid inputs, strips blank rows, and validates formats', () => {
  assert.deepEqual(CallSheet.normalizeSheet(null), CallSheet.createEmptySheet());
  assert.deepEqual(CallSheet.normalizeSheet('bad'), CallSheet.createEmptySheet());

  const normalized = CallSheet.normalizeSheet({
    shootDay: {
      title: '  Shoot Day 02  ',
      project: '  Short Film ',
      schedule: ' Schedule B ',
      date: '16-12-2025', // invalid format (not YYYY-MM-DD)
      location: '  Mumbai  ',
      generalCall: '25:99', // invalid time
    },
    scenes: [
      { id: '', number: '', description: '', time: '' }, // completely blank -> stripped
      { id: 'sc-9', number: ' S-9 ', description: ' Rooftop ', time: '19:45' },
      { number: 'S-10', description: 'Bad time', time: '99:00' },
    ],
    cast: [
      { number: '', name: '', character: '', callTime: '' }, // completely blank -> stripped
      { name: ' Maya ', character: ' Lead ', callTime: '07:15' },
    ],
    additional: {
      locationDetails: '  Studio 4  ',
      parking: '  ',
      catering: ' Lunch 1 PM ',
      productionContact: 12345, // non-string -> ''
    },
  });

  assert.equal(normalized.shootDay.title, 'Shoot Day 02');
  assert.equal(normalized.shootDay.date, '');
  assert.equal(normalized.shootDay.generalCall, '');
  assert.equal(normalized.scenes.length, 2);
  assert.equal(normalized.scenes[0].number, 'S-9');
  assert.equal(normalized.scenes[1].time, '');
  assert.equal(normalized.cast.length, 1);
  assert.equal(normalized.cast[0].name, 'Maya');
  assert.equal(normalized.additional.locationDetails, 'Studio 4');
  assert.equal(normalized.additional.parking, '');
  assert.equal(normalized.additional.productionContact, '');

  // Impossible calendar date falls back cleanly without throwing
  assert.equal(CallSheet.formatShootDate('2025-02-31'), '2025-02-31');
});

test('buildShareUrl targets read-only view.html with encoded sheet hash', () => {
  const sample = CallSheet.createSampleSheet();
  const httpUrl = CallSheet.buildShareUrl('http://localhost:8000/index.html', sample);
  assert.ok(httpUrl.startsWith('http://localhost:8000/view.html#sheet='));

  const encoded = httpUrl.split('#sheet=')[1];
  const decoded = CallSheet.decodeSheetFromUrl(encoded);
  assert.ok(decoded);
  assert.equal(CallSheet.sheetsEqual(sample, decoded), true);
});
