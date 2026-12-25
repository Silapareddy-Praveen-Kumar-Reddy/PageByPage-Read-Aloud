# PageByPage Read Aloud

Read PDF books, articles and web pages aloud. No login and no server: everything stays on your device.

## Features
- Browser extension (Edge, Chrome, Firefox): click the toolbar icon on any article to read it aloud, with ads and menus removed (Mozilla Readability)
- Also opens PDF, text and HTML files
- Sentence-by-sentence read-aloud with highlighting
- Loads only the pages near your position, for large books
- Resumes where you stopped
- Voice, speed and pitch controls
- Skips blank cover pages and repeated headers and footers

## Built with
JavaScript, PDF.js (Apache 2.0), Mozilla Readability (Apache 2.0), Web Speech API, IndexedDB, localStorage

## Run locally
    python -m http.server
Open http://localhost:8000

## Limitations
- Reading web pages needs the browser extension; the GitHub Pages version opens files only
- Pages that need a login or load text late may extract poorly
- Scanned PDFs need OCR first
- Available voices depend on your device and browser
- Audio may stop when the screen is locked
- An internet connection is needed to load PDF.js

## Project structure
- `index.html`: the web version (PDF files only), served by GitHub Pages
- `extension/`: the Edge and Chrome extension
- `firefox/manifest.json`: the Firefox manifest. Copy it over `extension/manifest.json` to build the Firefox package
