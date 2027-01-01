/**
 * Content script injected into YouTube pages.
 * Captures the currently visible video frame as a data URL with timestamp.
 * Does NOT download or store video files — only captures the visible frame.
 */
(function () {
  'use strict';

  const MESSAGE_TYPE_CAPTURE = 'VIDNOTES_CAPTURE_FRAME';
  const MESSAGE_TYPE_GET_INFO = 'VIDNOTES_GET_VIDEO_INFO';

  function getVideoElement() {
    return document.querySelector('video');
  }

  function getVideoInfo() {
    const video = getVideoElement();
    if (!video) {
      return { available: false, reason: 'No video element found on this page.' };
    }
    const url = window.location.href;
    return {
      available: true,
      currentTime: Math.max(0, Math.round(video.currentTime)),
      duration: Math.max(0, Math.round(video.duration || 0)),
      paused: video.paused,
      readyState: video.readyState,
      url,
    };
  }

  function captureFrame() {
    const video = getVideoElement();
    if (!video) {
      return { ok: false, error: 'No video element found.' };
    }
    if (video.readyState < 2) {
      return { ok: false, error: 'Video not ready for capture.' };
    }
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      return { ok: false, error: 'Video has no dimensions yet.' };
    }

    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { ok: false, error: 'Canvas context unavailable.' };
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const timestamp = Math.max(0, Math.round(video.currentTime));
      return { ok: true, dataUrl, timestamp };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Capture failed.' };
    }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== 'object') return false;

    if (message.type === MESSAGE_TYPE_GET_INFO) {
      sendResponse(getVideoInfo());
      return true;
    }

    if (message.type === MESSAGE_TYPE_CAPTURE) {
      sendResponse(captureFrame());
      return true;
    }

    return false;
  });
})();
