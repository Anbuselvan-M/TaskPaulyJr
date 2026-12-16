/**
 * sheet.js — Core data model, sorting, formatting, and URL-sharing helpers.
 *
 * Sections in this file:
 * 1. Sheet Builders          — createEmptySheet(), createSampleSheet() ("Load Sample" button)
 * 2. Validation & Formatting — formatTime(), formatShootDate(), formatPdfTitle()
 * 3. Normalization & Sorting — normalizeSheet(), cloneSheet(), sheetsEqual(), sortScenes(), sortCast()
 * 4. Share Link Encoding     — encodeSheetForUrl(), decodeSheetFromUrl(), buildShareUrl()
 *
 * Loaded as window.CallSheet in browsers and exported via module.exports for Node tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CallSheet = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* -------------------------------------------------------------------------
     1. Sheet Builders (Empty Placeholder Sheet & Sample Sheet)
     ------------------------------------------------------------------------- */

  /**
   * Create an empty call sheet data object.
   * @returns {object}
   */
  function createEmptySheet() {
    return {
      shootDay: {
        title: '',
        project: '',
        schedule: '',
        date: '',
        location: '',
        generalCall: '',
      },
      scenes: [],
      cast: [],
      additional: {
        locationDetails: '',
        parking: '',
        catering: '',
        productionContact: '',
      },
    };
  }

  // Return today's local calendar date as YYYY-MM-DD (avoids UTC day-shift)
  function getTodayDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Create the Pauly Jr. Pictures sample shoot shown when clicking "Load Sample".
   * @returns {object}
   */
  function createSampleSheet() {
    return {
      shootDay: {
        title: 'Shoot Day 01',
        project: 'Feature Film',
        schedule: 'Schedule A',
        date: getTodayDateString(),
        location: 'Kochi, Kerala',
        generalCall: '06:00',
      },
      scenes: [
        {
          id: 'sc-1',
          number: 'S-1',
          description: 'Establishing – House exterior, morning',
          time: '06:30',
        },
        {
          id: 'sc-2',
          number: 'S-2',
          description: 'Conversation between Arjun and Meera',
          time: '08:00',
        },
        {
          id: 'sc-3',
          number: 'S-3',
          description: 'Arjun receives a phone call',
          time: '10:30',
        },
        {
          id: 'sc-4',
          number: 'S-4',
          description: 'Wrap scene – at the cafe',
          time: '13:00',
        },
      ],
      cast: [
        {
          id: 'ca-1',
          name: 'Arjun Varma',
          character: 'Arjun',
          callTime: '05:45',
        },
        {
          id: 'ca-2',
          name: 'Meera Nair',
          character: 'Meera',
          callTime: '05:45',
        },
        {
          id: 'ca-3',
          name: 'Ravi Shankar',
          character: 'Inspector',
          callTime: '06:00',
        },
        {
          id: 'ca-4',
          name: 'Latha Menon',
          character: "Arjun's Mother",
          callTime: '06:00',
        },
        {
          id: 'ca-5',
          name: 'Kiran Das',
          character: 'Friend',
          callTime: '07:30',
        },
        {
          id: 'ca-6',
          name: 'Sreeraj P.',
          character: 'cafe owner',
          callTime: '07:30',
        },
      ],
      additional: {
        locationDetails: 'Main House, Kochi',
        parking: 'On-site (Crew & Cast)',
        catering: 'Breakfast: 07:00 AM\nLunch: 12:30 PM',
        productionContact: 'Rohan Menon (Producer)\n+91 90000 00000',
      },
    };
  }

  /* -------------------------------------------------------------------------
     2. Validation & Formatting Helpers (internal & public)
     ------------------------------------------------------------------------- */
  // Used internally by normalizeSheet() and formatShootDate()
  function isValidDateString(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  }

  // Used internally by normalizeSheet(), parseTimeMinutes(), and formatTime()
  function isValidTimeString(value) {
    return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  }

  /**
   * Convert HH:MM to minutes since midnight, or Infinity if missing/invalid.
   * @param {string} timeStr
   * @returns {number}
   */
  function parseTimeMinutes(timeStr) {
    if (!isValidTimeString(timeStr)) return Number.POSITIVE_INFINITY;
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  }

  /**
   * Format HH:MM into zero-padded 12-hour display (e.g. "06:30 AM", "01:00 PM").
   * @param {string} timeStr
   * @returns {string}
   */
  function formatTime(timeStr) {
    if (!isValidTimeString(timeStr)) return 'TBD';
    const [hours24, minutes] = timeStr.split(':').map(Number);
    const period = hours24 >= 12 ? 'PM' : 'AM';
    const hours12 = hours24 % 12 || 12;
    return `${String(hours12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`;
  }

  /**
   * Format YYYY-MM-DD safely in local calendar terms (e.g. "Tue, 16 Dec 2025").
   * @param {string} dateStr
   * @returns {string}
   */
  function formatShootDate(dateStr) {
    if (!isValidDateString(dateStr)) return 'Date TBD';
    const [year, month, day] = dateStr.split('-').map(Number);
    const localDate = new Date(year, month - 1, day);
    if (
      localDate.getFullYear() !== year ||
      localDate.getMonth() !== month - 1 ||
      localDate.getDate() !== day
    ) {
      return dateStr;
    }
    const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(localDate);
    const monthName = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(localDate);
    return `${weekday}, ${String(day).padStart(2, '0')} ${monthName} ${year}`;
  }

  function compareNatural(a, b) {
    return String(a || '').localeCompare(String(b || ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    });
  }

  /* -------------------------------------------------------------------------
     3. Normalization, Comparison & Chronological Sorting
     ------------------------------------------------------------------------- */
  function trimText(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  /**
   * Sanitize and normalize a parsed call sheet object.
   * @param {unknown} raw
   * @returns {object}
   */
  function normalizeSheet(raw) {
    const empty = createEmptySheet();
    if (!raw || typeof raw !== 'object') return empty;

    const shootDayRaw = raw.shootDay && typeof raw.shootDay === 'object' ? raw.shootDay : {};
    const shootDay = {
      title: trimText(shootDayRaw.title),
      project: trimText(shootDayRaw.project),
      schedule: trimText(shootDayRaw.schedule),
      date: isValidDateString(shootDayRaw.date) ? shootDayRaw.date : '',
      location: trimText(shootDayRaw.location),
      generalCall: isValidTimeString(shootDayRaw.generalCall) ? shootDayRaw.generalCall : '',
    };

    const scenes = Array.isArray(raw.scenes)
      ? raw.scenes
          .filter((item) => item && typeof item === 'object')
          .map((item, idx) => ({
            id: typeof item.id === 'string' && item.id ? item.id : `sc-${idx + 1}`,
            number: trimText(item.number),
            description: trimText(item.description),
            time: isValidTimeString(item.time) ? item.time : '',
          }))
          .filter((item) => item.number || item.description || item.time)
      : [];

    const cast = Array.isArray(raw.cast)
      ? raw.cast
          .filter((item) => item && typeof item === 'object')
          .map((item, idx) => ({
            id: typeof item.id === 'string' && item.id ? item.id : `ca-${idx + 1}`,
            name: trimText(item.name),
            character: trimText(item.character),
            callTime: isValidTimeString(item.callTime) ? item.callTime : '',
          }))
          .filter((item) => item.name || item.character || item.callTime)
      : [];

    const additionalRaw =
      raw.additional && typeof raw.additional === 'object' ? raw.additional : {};
    const additional = {
      locationDetails: trimText(additionalRaw.locationDetails),
      parking: trimText(additionalRaw.parking),
      catering: trimText(additionalRaw.catering),
      productionContact: trimText(additionalRaw.productionContact),
    };

    return { shootDay, scenes, cast, additional };
  }

  /**
   * Sort scenes by time ascending, then naturally by scene number.
   * @param {Array} scenes
   * @returns {Array}
   */
  function sortScenes(scenes) {
    return [...scenes].sort((a, b) => {
      const timeDiff = parseTimeMinutes(a.time) - parseTimeMinutes(b.time);
      if (timeDiff !== 0) return timeDiff;
      return compareNatural(a.number, b.number);
    });
  }

  /**
   * Sort cast by call time ascending, then by name.
   * @param {Array} cast
   * @returns {Array}
   */
  function sortCast(cast) {
    return [...cast].sort((a, b) => {
      const timeDiff = parseTimeMinutes(a.callTime) - parseTimeMinutes(b.callTime);
      if (timeDiff !== 0) return timeDiff;
      return compareNatural(a.name, b.name);
    });
  }

  /* -------------------------------------------------------------------------
     4. Share-Link Encoding & Decoding (#sheet=... base64url JSON payload)
     ------------------------------------------------------------------------- */

  /**
   * Encode a call sheet into a compact UTF-8 safe base64url string for URL hashes.
   * @param {object} sheet
   * @returns {string}
   */
  function encodeSheetForUrl(sheet) {
    const normalized = normalizeSheet(sheet);
    const compact = {
      t: normalized.shootDay.title,
      p: normalized.shootDay.project,
      k: normalized.shootDay.schedule,
      d: normalized.shootDay.date,
      l: normalized.shootDay.location,
      g: normalized.shootDay.generalCall,
      s: normalized.scenes.map((sc) => [sc.number, sc.description, sc.time]),
      c: normalized.cast.map((ca) => [ca.name, ca.character, ca.callTime]),
      a: [
        normalized.additional.locationDetails,
        normalized.additional.parking,
        normalized.additional.catering,
        normalized.additional.productionContact,
      ],
    };
    const json = JSON.stringify(compact);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64 =
      typeof btoa === 'function'
        ? btoa(binary)
        : Buffer.from(bytes).toString('base64');
    return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  /**
   * Decode a URL hash payload back into a normalized call sheet.
   * Returns null if invalid or corrupted.
   * @param {string} encoded
   * @returns {object|null}
   */
  function decodeSheetFromUrl(encoded) {
    if (typeof encoded !== 'string' || !encoded.trim()) return null;
    try {
      let base64 = encoded.trim().replace(/-/g, '+').replace(/_/g, '/');
      while (base64.length % 4 !== 0) {
        base64 += '=';
      }
      let bytes;
      if (typeof atob === 'function') {
        const binary = atob(base64);
        bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
      } else {
        bytes = new Uint8Array(Buffer.from(base64, 'base64'));
      }
      const json = new TextDecoder().decode(bytes);
      const compact = JSON.parse(json);
      if (!compact || typeof compact !== 'object') return null;

      const addArr = Array.isArray(compact.a) ? compact.a : [];

      return normalizeSheet({
        shootDay: {
          title: compact.t || '',
          project: compact.p || '',
          schedule: compact.k || '',
          date: compact.d || '',
          location: compact.l || '',
          generalCall: compact.g || '',
        },
        scenes: Array.isArray(compact.s)
          ? compact.s.map((row, idx) =>
              Array.isArray(row)
                ? {
                    id: `sc-${idx + 1}`,
                    number: row[0] || '',
                    description: row[1] || '',
                    time: row[2] || '',
                  }
                : null
            )
          : [],
        cast: Array.isArray(compact.c)
          ? compact.c.map((row, idx) =>
              Array.isArray(row)
                ? {
                    id: `ca-${idx + 1}`,
                    name: row[0] || '',
                    character: row[1] || '',
                    callTime: row[2] || '',
                  }
                : null
            )
          : [],
        additional: {
          locationDetails: addArr[0] || '',
          parking: addArr[1] || '',
          catering: addArr[2] || '',
          productionContact: addArr[3] || '',
        },
      });
    } catch (_err) {
      return null;
    }
  }

  /**
   * Deep-clone a call sheet object cleanly.
   * @param {object} sheet
   * @returns {object}
   */
  function cloneSheet(sheet) {
    const normalized = normalizeSheet(sheet);
    return {
      shootDay: { ...normalized.shootDay },
      scenes: normalized.scenes.map((scene) => ({ ...scene })),
      cast: normalized.cast.map((member) => ({ ...member })),
      additional: { ...normalized.additional },
    };
  }

  /**
   * Compare two sheets by semantic content (ignoring internal row ids).
   * @param {object} a
   * @param {object} b
   * @returns {boolean}
   */
  function sheetsEqual(a, b) {
    const left = normalizeSheet(a);
    const right = normalizeSheet(b);

    if (JSON.stringify(left.shootDay) !== JSON.stringify(right.shootDay)) return false;
    if (JSON.stringify(left.additional) !== JSON.stringify(right.additional)) return false;
    if (left.scenes.length !== right.scenes.length) return false;
    if (left.cast.length !== right.cast.length) return false;

    for (let i = 0; i < left.scenes.length; i += 1) {
      const ls = left.scenes[i];
      const rs = right.scenes[i];
      if (ls.number !== rs.number || ls.description !== rs.description || ls.time !== rs.time) {
        return false;
      }
    }

    for (let i = 0; i < left.cast.length; i += 1) {
      const lc = left.cast[i];
      const rc = right.cast[i];
      if (lc.name !== rc.name || lc.character !== rc.character || lc.callTime !== rc.callTime) {
        return false;
      }
    }

    return true;
  }

  /**
   * Build a read-only share URL pointing to view.html#sheet=...
   * @param {string} currentHref
   * @param {object} sheet
   * @returns {string}
   */
  function buildShareUrl(currentHref, sheet) {
    const encoded = encodeSheetForUrl(sheet);
    const viewUrl = new URL('view.html', currentHref);
    viewUrl.search = '';
    viewUrl.hash = `sheet=${encoded}`;
    return viewUrl.toString();
  }

  /**
   * Build the document/PDF title containing the shoot date and studio name.
   * @param {object} sheet
   * @returns {string}
   */
  function formatPdfTitle(sheet) {
    const normalized = normalizeSheet(sheet);
    if (normalized.shootDay.date) {
      return `${formatShootDate(normalized.shootDay.date)} - Pauly Jr Pictures Call Sheet`;
    }
    return 'Pauly Jr Pictures Call Sheet';
  }

  // Export only the public API consumed by app.js, render.js, view.js, and tests
  return {
    createEmptySheet,
    createSampleSheet,
    formatTime,
    formatShootDate,
    formatPdfTitle,
    cloneSheet,
    sheetsEqual,
    buildShareUrl,
    normalizeSheet,
    sortScenes,
    sortCast,
    encodeSheetForUrl,
    decodeSheetFromUrl,
  };
});
