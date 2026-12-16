# Pauly Jr. Pictures Call Sheet

A tiny, zero-dependency film shoot call sheet app with no sign-in required.

## Project Map (Where to Edit)

| File | Purpose |
| :--- | :--- |
| [index.html](index.html) | Main app shell with sticky header, **Edit Details** form, and **Preview Call Sheet** page |
| [view.html](view.html) | Dedicated read-only page opened by shared `#sheet=...` links |
| [styles.css](styles.css) | Theme colors (`:root`), layout grids, button states, mobile breakpoints, and `@media print` PDF styling |
| [sheet.js](sheet.js) | Data schema, `createSampleSheet()`, time/date/PDF-title formatters, chronological sorting, and `#sheet=` URL encoding |
| [render.js](render.js) | Shared DOM renderer used by both Preview (`index.html`) and Read-Only View (`view.html`) |
| [app.js](app.js) | Placeholder-first state, draft-vs-saved indicators, inline row editors, validation, and Share/PDF actions |
| [view.js](view.js) | Entry script for `view.html` that decodes `#sheet=...` and renders the read-only call sheet |
| [sheet.test.js](sheet.test.js) | Node unit tests for `sheet.js` |
| [app.test.js](app.test.js) | Node DOM & flow tests for `app.js`, `render.js`, and `view.js` |
| [pauly-jr-logo.png](pauly-jr-logo.png) | Transparent Pauly Jr. Pictures logo used in the header and call sheet |

## Run Locally

```sh
python3 -m http.server 8000
```

Then open **http://localhost:8000**.

## Run Tests

```sh
node --test
```
