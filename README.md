# Page by Page Reader

Read PDF books aloud in the browser. No login and no server: your file stays on your device.

## Features
- Sentence-by-sentence read-aloud with highlighting
- Loads only the pages near your position, for large books
- Resumes where you stopped
- Voice, speed and pitch controls
- Skips blank cover pages and repeated headers and footers

## Built with
JavaScript, PDF.js, Web Speech API, IndexedDB, localStorage

## Run locally
    python -m http.server
Open http://localhost:8000

## Limitations
- Scanned PDFs need OCR first
- Available voices depend on your device and browser
- Audio may stop when the screen is locked
- An internet connection is needed to load PDF.js
