import { parseTypedKey } from './media.js';

export function resolvePublicOrigin(overrideOrigin) {
  const candidate = overrideOrigin || (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_SITE_URL : null);
  if (candidate) {
    try {
      const u = new URL(candidate);
      if ((u.protocol === 'https:' || u.protocol === 'http:') && !['localhost', '127.0.0.1', '::1'].includes(u.hostname)) {
        return u.origin;
      }
    } catch {
      // ignore invalid
    }
  }
  if (typeof window !== 'undefined' && window.location) {
    const { protocol, hostname, origin } = window.location;
    if ((protocol === 'https:' || protocol === 'http:') && !['localhost', '127.0.0.1', '::1'].includes(hostname)) {
      return origin;
    }
  }
  return null;
}

export function buildCanonicalPath(entity) {
  if (!entity || !entity.type) return null;

  switch (entity.type) {
    case 'movie': {
      const id = String(entity.sourceId || '').trim();
      if (!/^tmdb:[1-9][0-9]*$/.test(id)) return null;
      return `/movies/${id}`;
    }
    case 'series': {
      const id = String(entity.sourceId || '').trim();
      if (!/^tmdb:[1-9][0-9]*$/.test(id)) return null;
      const base = `/series/${id}`;
      if (entity.season !== undefined && entity.season !== null) {
        const params = new URLSearchParams();
        params.set('season', String(entity.season));
        if (entity.episode !== undefined && entity.episode !== null) {
          params.set('episode', String(entity.episode));
        }
        return `${base}?${params.toString()}`;
      }
      return base;
    }
    case 'person': {
      const pid = Number(entity.id);
      if (!Number.isSafeInteger(pid) || pid <= 0) return null;
      return `/people/${pid}`;
    }
    case 'calendar': {
      const params = new URLSearchParams();
      if (entity.month && /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(entity.month)) {
        params.set('month', entity.month);
      }
      if (entity.region && /^[A-Z]{2}$/.test(entity.region)) {
        params.set('region', entity.region);
      }
      const qs = params.toString();
      return qs ? `/calendar?${qs}` : '/calendar';
    }
    case 'compare':
    case 'movie-night': {
      const validKeys = [];
      const seen = new Set();
      for (const raw of entity.keys || []) {
        const parsed = parseTypedKey(raw);
        if (parsed && !seen.has(parsed.key)) {
          seen.add(parsed.key);
          validKeys.push(parsed.key);
        }
      }
      if (validKeys.length < 2 || validKeys.length > 4) return null;
      const params = new URLSearchParams();
      params.set('keys', validKeys.join(','));
      return `/${entity.type}?${params.toString()}`;
    }
    default:
      return null;
  }
}

export function buildSharePayload(entity, { publicOrigin } = {}) {
  const path = buildCanonicalPath(entity);
  const origin = resolvePublicOrigin(publicOrigin);
  const url = path && origin ? `${origin}${path}` : null;

  let title = entity?.title || 'ThiraiView';
  let text = entity?.text || `Check out ${title} on ThiraiView`;

  if (entity?.type === 'calendar' && entity?.eventDate) {
    text = `${entity.title} (${entity.eventDate}) on ThiraiView`;
  } else if (entity?.type === 'movie-night' && entity?.resultSummary) {
    text = entity.resultSummary;
  }

  return {
    title,
    text,
    path,
    url,
    textOnly: !url,
  };
}

export async function triggerNativeShare(payload, nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav || typeof nav.share !== 'function') {
    return { status: 'unsupported' };
  }
  const shareData = payload.url
    ? { title: payload.title, text: payload.text, url: payload.url }
    : { title: payload.title, text: payload.text };

  try {
    await nav.share(shareData);
    return { status: 'shared' };
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    return { status: 'failed', error: err?.message || 'Share failed' };
  }
}

export async function copyToClipboard(value, nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!value) return { status: 'failed' };
  if (!nav?.clipboard?.writeText) {
    return { status: 'denied' };
  }
  try {
    await nav.clipboard.writeText(value);
    return { status: 'copied' };
  } catch {
    return { status: 'denied' };
  }
}
