import { LearningMaterialType } from '../types';

export interface ResolvedEmbedResult {
  valid: boolean;
  normalizedUrl: string;
  embedUrl: string;
  detectedType: LearningMaterialType;
  sourceName: string;
  youtubeId?: string;
  thumbnailUrl?: string;
  error?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '169.254.169.254',
]);

function isPrivateIp(hostname: string): boolean {
  if (BLOCKED_HOSTNAMES.has(hostname.toLowerCase())) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  return false;
}

/**
 * Safely extracts a URL from raw user input, including pasted <iframe> snippets.
 * Never evaluates or injects HTML into the DOM.
 */
export function extractUrlFromInput(rawInput: string): string {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return '';

  // Support pasting <iframe src="https://..."></iframe> embed snippets safely
  const iframeSrcMatch = trimmed.match(/<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);
  let candidate = iframeSrcMatch ? iframeSrcMatch[1].trim() : trimmed;

  if (candidate.startsWith('//')) {
    candidate = `https:${candidate}`;
  } else if (
    !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate) &&
    /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$|\?|#)/.test(candidate)
  ) {
    candidate = `https://${candidate}`;
  }

  return candidate;
}

export function isSafeHttpUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    if (!parsed.hostname || isPrivateIp(parsed.hostname)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function extractYouTubeVideoId(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = parsed.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{6,20}$/.test(vParam)) {
        return vParam;
      }

      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        ['embed', 'shorts', 'live', 'v'].includes(parts[0]) &&
        /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

function extractVimeoId(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const match = parsed.pathname.match(/(\d{5,15})/);
      return match ? match[1] : null;
    }
  } catch {
    return null;
  }
  return null;
}

function resolveGoogleWorkspaceEmbed(urlStr: string): {
  embedUrl: string;
  sourceName: string;
  detectedType: LearningMaterialType;
} | null {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();

    if (host === 'drive.google.com') {
      const fileMatch = parsed.pathname.match(/\/file\/d\/([^/]+)/);
      if (fileMatch) {
        return {
          embedUrl: `https://drive.google.com/file/d/${fileMatch[1]}/preview`,
          sourceName: 'Google Drive',
          detectedType: 'document',
        };
      }
      const openId = parsed.searchParams.get('id');
      if (openId) {
        return {
          embedUrl: `https://drive.google.com/file/d/${openId}/preview`,
          sourceName: 'Google Drive',
          detectedType: 'document',
        };
      }
    }

    if (host === 'docs.google.com') {
      const docMatch = parsed.pathname.match(/\/(document|spreadsheets|presentation|forms)\/d\/([^/]+)/);
      if (docMatch) {
        const kind = docMatch[1];
        const id = docMatch[2];
        if (kind === 'presentation') {
          return {
            embedUrl: `https://docs.google.com/presentation/d/${id}/embed?start=false&loop=false&delayms=3000`,
            sourceName: 'Google Slides',
            detectedType: 'document',
          };
        }
        if (kind === 'forms') {
          return {
            embedUrl: `https://docs.google.com/forms/d/${id}/viewform?embedded=true`,
            sourceName: 'Google Forms',
            detectedType: 'website',
          };
        }
        return {
          embedUrl: `https://docs.google.com/${kind}/d/${id}/preview`,
          sourceName: kind === 'spreadsheets' ? 'Google Sheets' : 'Google Docs',
          detectedType: 'document',
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function resolveEmbedMaterial(
  rawInput: string,
  preferredType?: LearningMaterialType
): ResolvedEmbedResult {
  const candidate = extractUrlFromInput(rawInput);
  if (!candidate) {
    return {
      valid: false,
      normalizedUrl: '',
      embedUrl: '',
      detectedType: preferredType || 'website',
      sourceName: '',
      error: 'Vui lòng nhập đường dẫn URL hoặc mã nhúng hợp lệ.',
    };
  }

  if (!isSafeHttpUrl(candidate)) {
    return {
      valid: false,
      normalizedUrl: candidate,
      embedUrl: '',
      detectedType: preferredType || 'website',
      sourceName: '',
      error: 'URL không hợp lệ hoặc không được phép (chỉ hỗ trợ liên kết http:// hoặc https:// công khai).',
    };
  }

  // 1. Check YouTube
  const ytId = extractYouTubeVideoId(candidate);
  if (ytId) {
    return {
      valid: true,
      normalizedUrl: `https://www.youtube.com/watch?v=${ytId}`,
      embedUrl: `https://www.youtube.com/embed/${ytId}?rel=0`,
      detectedType: 'youtube',
      sourceName: 'YouTube',
      youtubeId: ytId,
      thumbnailUrl: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
    };
  }

  // 2. Check Vimeo
  const vimeoId = extractVimeoId(candidate);
  if (vimeoId) {
    return {
      valid: true,
      normalizedUrl: candidate,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
      detectedType: 'video',
      sourceName: 'Vimeo',
    };
  }

  // 3. Check Google Drive / Docs / Slides / Forms
  const googleEmbed = resolveGoogleWorkspaceEmbed(candidate);
  if (googleEmbed) {
    return {
      valid: true,
      normalizedUrl: candidate,
      embedUrl: googleEmbed.embedUrl,
      detectedType: preferredType || googleEmbed.detectedType,
      sourceName: googleEmbed.sourceName,
    };
  }

  // 4. Generic safe HTTPS website / document / PDF / interactive web
  try {
    const parsed = new URL(candidate);
    const hostLabel = parsed.hostname.replace(/^www\./, '');
    let finalEmbedUrl = candidate;

    // Canva support
    if (hostLabel.endsWith('canva.com') && !parsed.searchParams.has('embed')) {
      parsed.searchParams.set('embed', '');
      finalEmbedUrl = parsed.toString();
    }

    const isPdf = parsed.pathname.toLowerCase().endsWith('.pdf');
    const inferredType: LearningMaterialType =
      preferredType || (isPdf ? 'document' : 'website');

    return {
      valid: true,
      normalizedUrl: candidate,
      embedUrl: finalEmbedUrl,
      detectedType: inferredType,
      sourceName: hostLabel,
    };
  } catch {
    return {
      valid: false,
      normalizedUrl: candidate,
      embedUrl: '',
      detectedType: preferredType || 'website',
      sourceName: '',
      error: 'Đường dẫn URL không đúng định dạng.',
    };
  }
}
