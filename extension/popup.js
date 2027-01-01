import {
  buildVidNotesTargetUrl,
  validateAppBaseUrl,
  validateYouTubeUrl,
} from './youtube-utils.js';

const DEFAULT_APP_URL = 'http://localhost:5173';
const STORAGE_KEY_APP_URL = 'vidnotesAppUrl';

const statusCard = document.getElementById('status-card');
const statusLabel = document.getElementById('status-label');
const videoTitleEl = document.getElementById('video-title');
const videoIdRow = document.getElementById('video-id-row');
const videoIdEl = document.getElementById('video-id');
const urlInput = document.getElementById('url-input');
const validationMsg = document.getElementById('validation-msg');
const sendBtn = document.getElementById('send-btn');
const feedbackEl = document.getElementById('feedback');
const captureBtn = document.getElementById('capture-btn');
const frameCountEl = document.getElementById('frame-count');
const captureStatusEl = document.getElementById('capture-status');
const sendFramesBtn = document.getElementById('send-frames-btn');

let capturedFrames = [];
let lastCapturedTimestamp = -1;
const MIN_TIMESTAMP_GAP = 2; // seconds between duplicate captures

function updateFrameCount() {
  frameCountEl.textContent = `${capturedFrames.length} frame${capturedFrames.length === 1 ? '' : 's'}`;
  sendFramesBtn.disabled = capturedFrames.length === 0;
}

function showCaptureStatus(message, type = 'info') {
  captureStatusEl.textContent = message;
  captureStatusEl.className = `capture-status capture-status--${type}`;
  captureStatusEl.classList.remove('hidden');
}

function hideCaptureStatus() {
  captureStatusEl.classList.add('hidden');
}
const appUrlInput = document.getElementById('app-url-input');
const saveAppUrlBtn = document.getElementById('save-app-url-btn');
const appUrlMsg = document.getElementById('app-url-msg');

let currentAppUrl = DEFAULT_APP_URL;

function showFeedback(message, type) {
  feedbackEl.textContent = message;
  feedbackEl.className = `feedback feedback--${type}`;
}

function clearFeedback() {
  feedbackEl.textContent = '';
  feedbackEl.className = 'feedback hidden';
}

function updateValidationUi(rawUrl, tabTitle = '') {
  const result = validateYouTubeUrl(rawUrl);

  if (result.isValid && result.videoId) {
    statusCard.className = 'status-card status-card--valid';
    statusLabel.textContent = 'YouTube video detected';
    videoIdEl.textContent = result.videoId;
    videoIdRow.classList.remove('hidden');

    if (tabTitle) {
      videoTitleEl.textContent = tabTitle.replace(/\s*-\s*YouTube$/i, '');
      videoTitleEl.classList.remove('hidden');
    } else {
      videoTitleEl.classList.add('hidden');
    }

    validationMsg.textContent = '';
    validationMsg.classList.add('hidden');
    sendBtn.disabled = false;
    captureBtn.disabled = false;
  } else {
    statusCard.className = 'status-card status-card--invalid';
    statusLabel.textContent = rawUrl.trim()
      ? 'Unsupported or invalid URL'
      : 'No YouTube video detected';
    videoIdRow.classList.add('hidden');
    videoTitleEl.classList.add('hidden');

    validationMsg.textContent = result.errorMessage ?? 'Enter a valid YouTube video URL.';
    validationMsg.classList.remove('hidden');
    sendBtn.disabled = true;
    captureBtn.disabled = true;
  }

  return result;
}

async function loadAppUrl() {
  try {
    if (globalThis.chrome?.storage?.sync) {
      const stored = await chrome.storage.sync.get([STORAGE_KEY_APP_URL]);
      const saved = stored?.[STORAGE_KEY_APP_URL];
      if (typeof saved === 'string' && validateAppBaseUrl(saved).isValid) {
        currentAppUrl = validateAppBaseUrl(saved).normalizedUrl;
      }
    }
  } catch {
    currentAppUrl = DEFAULT_APP_URL;
  }
  appUrlInput.value = currentAppUrl;
}

async function detectActiveTab() {
  try {
    if (!globalThis.chrome?.tabs?.query) {
      updateValidationUi('');
      return;
    }

    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const activeTab = tabs?.[0];
    const tabUrl = activeTab?.url || activeTab?.pendingUrl || '';
    const tabTitle = activeTab?.title ?? '';

    if (tabUrl && validateYouTubeUrl(tabUrl).isValid) {
      urlInput.value = tabUrl;
      updateValidationUi(tabUrl, tabTitle);
    } else {
      urlInput.value = '';
      updateValidationUi(tabUrl, '');
    }
  } catch {
    statusCard.className = 'status-card status-card--invalid';
    statusLabel.textContent = 'Unable to read active tab URL';
    validationMsg.textContent = 'Paste a YouTube video link manually above.';
    validationMsg.classList.remove('hidden');
    sendBtn.disabled = true;
  }
}

urlInput.addEventListener('input', () => {
  clearFeedback();
  updateValidationUi(urlInput.value);
});

saveAppUrlBtn.addEventListener('click', async () => {
  const result = validateAppBaseUrl(appUrlInput.value);
  if (!result.isValid || !result.normalizedUrl) {
    appUrlMsg.textContent = result.errorMessage;
    appUrlMsg.style.color = '#dc2626';
    appUrlMsg.classList.remove('hidden');
    return;
  }

  currentAppUrl = result.normalizedUrl;
  appUrlInput.value = currentAppUrl;

  try {
    if (globalThis.chrome?.storage?.sync) {
      await chrome.storage.sync.set({ [STORAGE_KEY_APP_URL]: currentAppUrl });
    }
    appUrlMsg.textContent = 'Saved web app URL.';
    appUrlMsg.style.color = '#059669';
    appUrlMsg.classList.remove('hidden');
  } catch {
    appUrlMsg.textContent = 'Could not save URL to extension storage.';
    appUrlMsg.style.color = '#dc2626';
    appUrlMsg.classList.remove('hidden');
  }
});

sendBtn.addEventListener('click', async () => {
  clearFeedback();
  const ytValidation = updateValidationUi(urlInput.value);
  if (!ytValidation.isValid || !ytValidation.normalizedUrl) {
    showFeedback(ytValidation.errorMessage ?? 'Please enter a valid YouTube URL.', 'error');
    return;
  }

  const appValidation = validateAppBaseUrl(currentAppUrl);
  if (!appValidation.isValid || !appValidation.normalizedUrl) {
    showFeedback(
      appValidation.errorMessage ?? 'Configure a valid VidNotes AI web app URL in settings.',
      'error',
    );
    return;
  }

  const targetUrl = buildVidNotesTargetUrl(
    appValidation.normalizedUrl,
    ytValidation.normalizedUrl,
  );

  try {
    if (globalThis.chrome?.tabs?.create) {
      await chrome.tabs.create({ url: targetUrl });
    } else {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
    showFeedback('Opened VidNotes AI with this video ready to process.', 'success');
  } catch {
    showFeedback('Failed to open VidNotes AI tab. Check the app URL and try again.', 'error');
  }
});

captureBtn.addEventListener('click', async () => {
  hideCaptureStatus();
  clearFeedback();

  const ytValidation = updateValidationUi(urlInput.value);
  if (!ytValidation.isValid || !ytValidation.normalizedUrl) {
    showCaptureStatus('Open a valid YouTube video first.', 'error');
    return;
  }

  let tabs;
  try {
    tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  } catch {
    showCaptureStatus('Unable to access active tab.', 'error');
    return;
  }
  const activeTab = tabs?.[0];
  if (!activeTab?.id) {
    showCaptureStatus('No active tab found.', 'error');
    return;
  }

  captureBtn.disabled = true;
  captureBtn.textContent = 'Capturing...';

  try {
    const response = await chrome.tabs.sendMessage(activeTab.id, {
      type: 'VIDNOTES_CAPTURE_FRAME',
    });

    if (!response || !response.ok) {
      showCaptureStatus(response?.error ?? 'Capture failed.', 'error');
      return;
    }

    // Duplicate filtering: skip if timestamp is too close to last capture
    if (
      capturedFrames.length > 0 &&
      Math.abs(response.timestamp - lastCapturedTimestamp) < MIN_TIMESTAMP_GAP
    ) {
      showCaptureStatus(
        `Frame at ${response.timestamp}s is too close to previous capture. Skipped.`,
        'warning',
      );
      return;
    }

    capturedFrames.push({
      timestamp: response.timestamp,
      imageDataUrl: response.dataUrl,
    });
    lastCapturedTimestamp = response.timestamp;
    updateFrameCount();
    showCaptureStatus(`Captured frame at ${response.timestamp}s.`, 'success');
  } catch (err) {
    showCaptureStatus(
      err instanceof Error ? err.message : 'Capture failed. Ensure you are on a YouTube video page.',
      'error',
    );
  } finally {
    captureBtn.disabled = false;
    captureBtn.textContent = 'Capture Frame';
  }
});

sendFramesBtn.addEventListener('click', async () => {
  hideCaptureStatus();
  clearFeedback();

  const ytValidation = updateValidationUi(urlInput.value);
  if (!ytValidation.isValid || !ytValidation.normalizedUrl) {
    showFeedback('Please enter a valid YouTube URL.', 'error');
    return;
  }
  if (capturedFrames.length === 0) {
    showFeedback('No frames captured yet.', 'error');
    return;
  }

  const appValidation = validateAppBaseUrl(currentAppUrl);
  if (!appValidation.isValid || !appValidation.normalizedUrl) {
    showFeedback('Configure a valid VidNotes AI web app URL in settings.', 'error');
    return;
  }

  const targetUrl = buildVidNotesTargetUrl(
    appValidation.normalizedUrl,
    ytValidation.normalizedUrl,
  );

  try {
    let tab;
    if (globalThis.chrome?.tabs?.create) {
      tab = await chrome.tabs.create({ url: targetUrl });
    } else {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
      showFeedback('Opened VidNotes AI. Frames ready to send.', 'success');
      return;
    }

    // Wait for tab to load, then send frames via postMessage
    const listener = (tabId, changeInfo) => {
      if (tabId !== tab.id || changeInfo.status !== 'complete') return;
      chrome.tabs.onUpdated.removeListener(listener);
      chrome.tabs.sendMessage(tabId, {
        type: 'VIDNOTES_FRAME_CAPTURE',
        payload: {
          videoUrl: ytValidation.normalizedUrl,
          frames: capturedFrames.map((f) => ({
            timestamp: f.timestamp,
            imageDataUrl: f.imageDataUrl,
          })),
          source: 'extension',
        },
      }).catch(() => {
        // Fallback: try window.postMessage via scripting
      });
    };
    chrome.tabs.onUpdated.addListener(listener);

    showFeedback(`Sent ${capturedFrames.length} frame(s) to VidNotes AI.`, 'success');
    capturedFrames = [];
    lastCapturedTimestamp = -1;
    updateFrameCount();
  } catch {
    showFeedback('Failed to send frames. Check the app URL and try again.', 'error');
  }
});

void (async () => {
  await loadAppUrl();
  await detectActiveTab();
})();
