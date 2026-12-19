# hyFen8ed Chord Charts (`cc.hyfen8ed.com`)

**Charts. Setlists. Rehearse.** — Offline-first Progressive Web App (PWA) for **cc.hyfen8ed.com**, engineered for Windows, Web, iPad, and Android alongside **SongBookPro**.

## Features
- **Write & Import in Seconds:** Full ChordPro live editor plus drag-and-drop **Ultimate Guitar / SongSelect PDF** layout parser (powered 100% offline via bundled `PDF.js`), `.pro` / `.cho` / `.txt` import, and chords-over-lyrics converter.
- **Built for How You Actually Play:**
  - **12-Key Instant Transposition** with smart `Auto / ♯ / ♭` enharmonic spelling.
  - **Capo Shapes Alongside Sung Key** + **Standard-Tuning Cowboy Chord Capo Advisor** (`E A D G B E`).
  - **Chord Voicing Display:** Full Chords, Root Only, Bass Only, and Nashville Numbers (`1-4-5`).
  - **Custom Song Forms:** Non-destructively reorder or repeat Verses, Choruses, and Bridges with automatic `Chorus (1/2)` badges.
  - **Chord Palette, SVG Fretboards & Acoustic Playback:** Audition any chord in the key via physical-modeled Karplus-Strong steel-string Web Audio synthesis.
  - **Per-Instrument Notes:** Filterable cues for Acoustic Guitar, Vocals, Bass, Keys, and Drums.
- **Setlists & Stage Rehearsal:** Distraction-free Rehearse View, 1-Col / 2-Col layout, variable Auto-Scroll, and Prev/Next Setlist navigation.
- **SongBookPro `.pro` & Paginated PDF Export:** 1-click `.pro` file save (`C:\Users\hyfen\Desktop\add to sbp`) and crisp black-on-white `@media print` paginated PDF export.

## Zero-Dollar Deployment (`cc.hyfen8ed.com`)
- **Cloudflare Pages (Recommended — matches `hyfen8ed.com` DNS):** Deploy root directory `.` (no build command needed; `_headers` and `_redirects` included) and bind custom domain `cc.hyfen8ed.com`.
- **Firebase Hosting:** Pre-configured via `firebase.json`.
