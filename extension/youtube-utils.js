/**
 * Pure YouTube URL validation utilities for the VidNotes AI Chrome Extension.
 * Mirrors src/components/video-input/youtubeValidation.ts.
 */

const YOUTUBE_VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

const SUPPORTED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

export function extractYouTubeVideoId(rawUrl) {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return null;

  let parsed;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    parsed = new URL(withProtocol);
  } catch {
    return null;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!SUPPORTED_YOUTUBE_HOSTS.has(hostname)) {
    return null;
  }

  if (hostname === 'youtu.be' || hostname === 'www.youtu.be') {
    const segment = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    return YOUTUBE_VIDEO_ID_REGEX.test(segment) ? segment : null;
  }

  const watchId = parsed.searchParams.get('v');
  if (watchId && YOUTUBE_VIDEO_ID_REGEX.test(watchId)) {
    return watchId;
  }

  const pathSegments = parsed.pathname.split('/').filter(Boolean);
  if (pathSegments.length >= 2) {
    const [prefix, candidateId] = pathSegments;
    if (
      (prefix === 'shorts' ||
        prefix === 'embed' ||
        prefix === 'live' ||
        prefix === 'v') &&
      YOUTUBE_VIDEO_ID_REGEX.test(candidateId)
    ) {
      return candidateId;
    }
  }

  return null;
}

export function validateYouTubeUrl(rawUrl) {
  const trimmed = String(rawUrl ?? '').trim();

  if (!trimmed) {
    return {
      isValid: false,
      videoId: null,
      normalizedUrl: null,
      errorMessage: 'No YouTube video URL detected on this page.',
    };
  }

  let parsed;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    parsed = new URL(withProtocol);
  } catch {
    return {
      isValid: false,
      videoId: null,
      normalizedUrl: null,
      errorMessage: 'Invalid URL format. Please paste a valid YouTube video link.',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      isValid: false,
      videoId: null,
      normalizedUrl: null,
      errorMessage: 'Unsupported URL scheme. Only http/https YouTube links are allowed.',
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!SUPPORTED_YOUTUBE_HOSTS.has(hostname)) {
    return {
      isValid: false,
      videoId: null,
      normalizedUrl: null,
      errorMessage: 'This page is not a YouTube video. Open a YouTube video or paste its link below.',
    };
  }

  if (parsed.pathname.startsWith('/playlist') && !parsed.searchParams.get('v')) {
    return {
      isValid: false,
      videoId: null,
      normalizedUrl: null,
      errorMessage: 'Playlists are not supported directly. Open a specific YouTube video.',
    };
  }

  const videoId = extractYouTubeVideoId(trimmed);
  if (!videoId) {
    return {
      isValid: false,
      videoId: null,
      normalizedUrl: null,
      errorMessage: 'Could not find a valid 11-character YouTube video ID in this URL.',
    };
  }

  return {
    isValid: true,
    videoId,
    normalizedUrl: `https://www.youtube.com/watch?v=${videoId}`,
    errorMessage: null,
  };
}

export function validateAppBaseUrl(rawUrl) {
  const trimmed = String(rawUrl ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { isValid: false, normalizedUrl: null, errorMessage: 'App URL is required.' };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        isValid: false,
        normalizedUrl: null,
        errorMessage: 'App URL must start with http:// or https://.',
      };
    }
    return {
      isValid: true,
      normalizedUrl: `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, ''),
      errorMessage: null,
    };
  } catch {
    return {
      isValid: false,
      normalizedUrl: null,
      errorMessage: 'Enter a valid VidNotes AI web app URL (e.g., http://localhost:5173).',
    };
  }
}

export function buildVidNotesTargetUrl(appBaseUrl, normalizedYouTubeUrl) {
  const url = new URL(appBaseUrl);
  url.searchParams.set('video', normalizedYouTubeUrl);
  return url.toString();
}
