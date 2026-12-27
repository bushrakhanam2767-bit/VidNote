import type { YouTubeValidationResult } from './types';

const YOUTUBE_VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

const SUPPORTED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

export const SAMPLE_YOUTUBE_URLS: ReadonlyArray<{ label: string; url: string }> = [
  {
    label: 'React Architecture Talk',
    url: 'https://www.youtube.com/watch?v=8pDqJVdNa44',
  },
  {
    label: 'System Design Short',
    url: 'https://youtu.be/F2FmTdLtb_4',
  },
];

/**
 * Extracts a valid 11-character YouTube video ID from common YouTube URL formats.
 */
export function extractYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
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

  // Handle youtu.be/<id>
  if (hostname === 'youtu.be' || hostname === 'www.youtu.be') {
    const segment = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    return YOUTUBE_VIDEO_ID_REGEX.test(segment) ? segment : null;
  }

  // Handle youtube.com/watch?v=<id>
  const watchId = parsed.searchParams.get('v');
  if (watchId && YOUTUBE_VIDEO_ID_REGEX.test(watchId)) {
    return watchId;
  }

  // Handle /shorts/<id>, /embed/<id>, /live/<id>, /v/<id>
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

/**
 * Validates a YouTube URL and returns a structured validation result
 * suitable for inline form feedback.
 */
export function validateYouTubeUrl(rawUrl: string): YouTubeValidationResult {
  const trimmed = rawUrl.trim();

  if (!trimmed) {
    return {
      isValid: false,
      videoId: null,
      normalizedUrl: null,
      errorMessage: null,
    };
  }

  let parsed: URL;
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
      errorMessage: 'Please enter a valid URL (e.g., https://youtube.com/watch?v=...).',
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!SUPPORTED_YOUTUBE_HOSTS.has(hostname)) {
    return {
      isValid: false,
      videoId: null,
      normalizedUrl: null,
      errorMessage: 'Only YouTube links (youtube.com or youtu.be) are supported.',
    };
  }

  if (
    parsed.pathname.startsWith('/playlist') &&
    !parsed.searchParams.get('v')
  ) {
    return {
      isValid: false,
      videoId: null,
      normalizedUrl: null,
      errorMessage: 'Please paste a link to a specific YouTube video, not a playlist.',
    };
  }

  const videoId = extractYouTubeVideoId(trimmed);
  if (!videoId) {
    return {
      isValid: false,
      videoId: null,
      normalizedUrl: null,
      errorMessage:
        'Could not find a valid YouTube video ID. Check the link and try again.',
    };
  }

  return {
    isValid: true,
    videoId,
    normalizedUrl: `https://www.youtube.com/watch?v=${videoId}`,
    errorMessage: null,
  };
}
