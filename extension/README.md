# VidNotes AI — Chrome/Chromium Browser Extension (Manifest V3)

A lightweight, privacy-conscious Manifest V3 extension that detects the current YouTube video and sends it directly to the VidNotes AI web application ready for processing.

## Files

- `manifest.json` — Manifest V3 configuration using minimum permissions (`activeTab`, `storage`).
- `popup.html` — Branded VidNotes AI popup UI.
- `popup.css` — Scoped light-theme styles matching the web app.
- `popup.js` — Active tab detection, validation, app URL settings, and `Send to VidNotes AI` action.
- `youtube-utils.js` — Shared YouTube URL validation, video ID extraction, and safe target URL builder.
- `icons/icon.svg` — Branded vector icon displayed in the popup header.

## Permissions & Security

- **`activeTab`**: Reads the active tab's URL/title only when you click the extension icon (no broad `<all_urls>` host permissions).
- **`storage`**: Stores your configured VidNotes AI web app URL (`http://localhost:5173` by default).
- **No secrets**: No Gemini API keys, backend tokens, or private credentials are stored or referenced anywhere in the extension.
- **URL validation**: Only `http://` / `https://` YouTube video URLs (`youtube.com/watch`, `youtu.be`, `/shorts/`, `/embed/`, `/live/`, `/v/`) are accepted, and only `http://` / `https://` web app origins are permitted.

## Local Installation (Chrome / Edge / Brave)

1. Start the VidNotes AI web app (and FastAPI backend if generating AI notes):
   ```powershell
   # Terminal 1 — Backend
   cd E:\VidNote\backend
   python -m uvicorn app.main:app --reload --port 8000

   # Terminal 2 — Frontend
   cd E:\VidNote
   npm run dev
   ```
2. Open your browser's extensions page:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked**.
5. Select the folder: `E:\VidNote\extension`.
6. Pin **VidNotes AI — YouTube Companion** to the toolbar for quick access.

## Usage

1. Open any YouTube video (`watch?v=...`, `youtu.be/...`, `/shorts/...`, `/embed/...`, `/live/...`).
2. Click the **VidNotes AI** extension icon.
3. Confirm the detected video title and 11-character Video ID (or paste a YouTube URL manually).
4. Click **Send to VidNotes AI**.
5. VidNotes AI opens in a new tab (`http://localhost:5173/?video=<encoded_url>`) with the URL pre-filled and validated in `VideoInputSection`, ready for language/style selection and **Generate Notes**.
6. To point the extension at a deployed VidNotes AI domain, expand **Web app URL settings** in the popup, enter the `https://` URL, and click **Save**.

## Optional Toolbar Icons (PNG)

Chrome MV3 uses PNG files for toolbar icons in `manifest.json`. The extension omits the `icons` manifest field so it loads cleanly out of the box with zero missing-asset errors. If you want custom toolbar icons, export `icons/icon.svg` to `icon16.png`, `icon48.png`, and `icon128.png` and add:

```json
"icons": {
  "16": "icons/icon16.png",
  "48": "icons/icon48.png",
  "128": "icons/icon128.png"
}
```

## Message Contract

### Frame Capture (extension → web app)
```js
window.postMessage({
  type: 'VIDNOTES_FRAME_CAPTURE',
  payload: {
    videoUrl: 'https://www.youtube.com/watch?v=VIDEO_ID',
    frames: [{ timestamp: 120, imageDataUrl: 'data:image/jpeg;base64,...' }],
    source: 'extension'
  }
}, '*');
```

### Video Handoff (extension → web app)
```js
window.postMessage({
  type: 'VIDNOTES_EXTENSION_HANDOFF',
  payload: { videoUrl: 'https://www.youtube.com/watch?v=VIDEO_ID', source: 'extension', token: 'optional' }
}, '*');
```

## Frame Capture Details
- User-controlled: click "Capture Frame" button
- Captures only the visible video frame via canvas.drawImage (no video download)
- Timestamps attached from video.currentTime (rounded to seconds)
- Duplicate filtering: min 2s gap between captures
- Permissions: activeTab, storage, scripting + YouTube host permissions
- No API keys exposed in extension code
