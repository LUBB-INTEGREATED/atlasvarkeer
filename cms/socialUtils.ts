export type SocialChannelKey = 'instagram' | 'linkedin' | 'tiktok' | 'facebook';

export interface SocialChannelMeta {
  key: SocialChannelKey;
  name: string;
  urlPrefixDisplay: string;
  placeholder: string;
  allowedHosts: string[];
  helperNl: string;
  helperEn: string;
}

export const SOCIAL_CHANNEL_ORDER: SocialChannelKey[] = [
  'instagram',
  'linkedin',
  'tiktok',
  'facebook',
];

export const SOCIAL_CHANNELS: Record<SocialChannelKey, SocialChannelMeta> = {
  instagram: {
    key: 'instagram',
    name: 'Instagram',
    urlPrefixDisplay: 'instagram.com/',
    placeholder: 'atlasholland',
    allowedHosts: ['instagram.com', 'instagr.am'],
    helperNl: 'Vul uw Instagram-gebruikersnaam in of plak een Instagram-link.',
    helperEn: 'Enter your Instagram username or paste an Instagram link.',
  },
  linkedin: {
    key: 'linkedin',
    name: 'LinkedIn',
    urlPrefixDisplay: 'linkedin.com/company/',
    placeholder: 'atlas-holland-bv',
    allowedHosts: ['linkedin.com'],
    helperNl: 'Vul uw LinkedIn bedrijfs-ID in of plak een LinkedIn-link.',
    helperEn: 'Enter your LinkedIn company ID or paste a LinkedIn link.',
  },
  tiktok: {
    key: 'tiktok',
    name: 'TikTok',
    urlPrefixDisplay: 'tiktok.com/@',
    placeholder: 'atlasholland',
    allowedHosts: ['tiktok.com'],
    helperNl: 'Vul uw TikTok-gebruikersnaam in of plak een TikTok-link.',
    helperEn: 'Enter your TikTok username or paste a TikTok link.',
  },
  facebook: {
    key: 'facebook',
    name: 'Facebook',
    urlPrefixDisplay: 'facebook.com/',
    placeholder: 'atlasholland',
    allowedHosts: ['facebook.com', 'fb.com', 'fb.me'],
    helperNl: 'Vul uw Facebook pagina-ID in of plak een Facebook-link.',
    helperEn: 'Enter your Facebook page ID or paste a Facebook link.',
  },
};

const KNOWN_PLATFORM_HOSTS: { domain: string; name: string }[] = [
  { domain: 'instagram.com', name: 'Instagram' },
  { domain: 'instagr.am', name: 'Instagram' },
  { domain: 'linkedin.com', name: 'LinkedIn' },
  { domain: 'tiktok.com', name: 'TikTok' },
  { domain: 'facebook.com', name: 'Facebook' },
  { domain: 'fb.com', name: 'Facebook' },
  { domain: 'fb.me', name: 'Facebook' },
  { domain: 'youtube.com', name: 'YouTube' },
  { domain: 'youtu.be', name: 'YouTube' },
  { domain: 'x.com', name: 'X (Twitter)' },
  { domain: 'twitter.com', name: 'X (Twitter)' },
  { domain: 'wa.me', name: 'WhatsApp' },
  { domain: 'whatsapp.com', name: 'WhatsApp' },
];

function hostMatchesDomain(host: string, domain: string): boolean {
  const h = host.toLowerCase().replace(/^www\./, '');
  const d = domain.toLowerCase();
  return h === d || h.endsWith(`.${d}`);
}

function detectPlatformName(host: string): string | null {
  for (const item of KNOWN_PLATFORM_HOSTS) {
    if (hostMatchesDomain(host, item.domain)) {
      return item.name;
    }
  }
  return null;
}

/**
 * Checks whether raw input looks like a URL or domain rather than a plain handle/ID.
 * Carefully avoids misclassifying usernames with dots (e.g. "atlas.holland").
 */
function looksLikeUrl(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (/^(https?:\/\/|\/\/|www\.)/i.test(s)) return true;

  // Matches known domains with or without a trailing path (e.g. "instagram.com/atlas" or "facebook.com")
  const firstSegment = s.split('/')[0].toLowerCase().replace(/^www\./, '');
  for (const item of KNOWN_PLATFORM_HOSTS) {
    if (hostMatchesDomain(firstSegment, item.domain)) {
      return true;
    }
  }

  // Matches general domains with common TLDs followed by "/" (e.g. "example.nl/foo")
  if (
    /^[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|nl|net|org|io|co|be|de|eu|me|tv|gg|app|dev|site|info|biz)(\/|$|\?)/i.test(
      s
    )
  ) {
    return true;
  }

  return false;
}

export function buildSocialUrl(channel: SocialChannelKey, rawHandle: string): string {
  const clean = rawHandle.trim().replace(/^\/+|\/+$/g, '');
  if (!clean) return '';

  switch (channel) {
    case 'instagram': {
      const handle = clean.replace(/^@+/, '');
      return handle ? `https://instagram.com/${handle}` : '';
    }
    case 'tiktok': {
      const handle = clean.replace(/^@+/, '');
      return handle ? `https://tiktok.com/@${handle}` : '';
    }
    case 'linkedin': {
      if (/^(in|company|school|showcase)\//i.test(clean)) {
        return `https://linkedin.com/${clean}`;
      }
      return `https://linkedin.com/company/${clean}`;
    }
    case 'facebook': {
      return `https://facebook.com/${clean}`;
    }
  }
}

export function extractSocialHandle(channel: SocialChannelKey, storedUrl: string): string {
  const raw = (storedUrl || '').trim();
  if (!raw) return '';

  if (!looksLikeUrl(raw)) {
    return cleanBareHandle(channel, raw);
  }

  try {
    const normalized = /^https?:\/\//i.test(raw)
      ? raw
      : raw.startsWith('//')
      ? `https:${raw}`
      : `https://${raw}`;
    const parsed = new URL(normalized);
    const meta = SOCIAL_CHANNELS[channel];
    const isAllowed = meta.allowedHosts.some((d) => hostMatchesDomain(parsed.hostname, d));
    if (!isAllowed) {
      return '';
    }
    return extractHandleFromParsedUrl(channel, parsed);
  } catch {
    return '';
  }
}

function cleanBareHandle(channel: SocialChannelKey, raw: string): string {
  let clean = raw.trim().replace(/\s+/g, '');
  if (!clean) return '';

  if (channel === 'instagram' || channel === 'tiktok') {
    clean = clean.replace(/^@+/, '').replace(/^\/+|\/+$/g, '');
    return clean.split(/[/?#]/)[0] || '';
  }

  if (channel === 'linkedin') {
    clean = clean.replace(/^\/+|\/+$/g, '').split(/[?#]/)[0] || '';
    if (/^company\//i.test(clean)) {
      return clean.replace(/^company\//i, '').split('/')[0] || '';
    }
    if (/^(in|school|showcase)\//i.test(clean)) {
      const parts = clean.split('/').filter(Boolean);
      return parts.length >= 2 ? `${parts[0].toLowerCase()}/${parts[1]}` : '';
    }
    return clean.split('/')[0] || '';
  }

  // Facebook
  clean = clean.replace(/^\/+|\/+$/g, '');
  if (/^profile\.php\?id=\d+/i.test(clean)) {
    return clean;
  }
  return clean.split(/[?#]/)[0] || '';
}

function extractHandleFromParsedUrl(channel: SocialChannelKey, parsed: URL): string {
  const pathname = parsed.pathname.replace(/^\/+|\/+$/g, '');
  const segments = pathname ? pathname.split('/').filter(Boolean) : [];

  switch (channel) {
    case 'instagram': {
      if (segments.length === 0) return '';
      const first = segments[0].replace(/^@+/, '');
      // Skip non-profile root paths if pasted accidentally
      if (['p', 'reel', 'reels', 'stories', 'explore', 'accounts'].includes(first.toLowerCase())) {
        return '';
      }
      return first;
    }
    case 'tiktok': {
      if (segments.length === 0) return '';
      const first = segments[0].replace(/^@+/, '');
      if (['discover', 'explore', 'following', 'foryou', 'upload'].includes(first.toLowerCase())) {
        return '';
      }
      return first;
    }
    case 'linkedin': {
      if (segments.length === 0) return '';
      const firstLower = segments[0].toLowerCase();
      if (firstLower === 'company' && segments[1]) {
        return segments[1];
      }
      if ((firstLower === 'in' || firstLower === 'school' || firstLower === 'showcase') && segments[1]) {
        return `${firstLower}/${segments[1]}`;
      }
      if (['feed', 'jobs', 'messaging', 'notifications', 'mynetwork'].includes(firstLower)) {
        return '';
      }
      return segments[0];
    }
    case 'facebook': {
      if (segments.length === 0) return '';
      if (segments[0].toLowerCase() === 'profile.php') {
        const idParam = parsed.searchParams.get('id');
        return idParam ? `profile.php?id=${idParam}` : '';
      }
      if (segments[0].toLowerCase() === 'pages' && segments.length >= 3) {
        return `pages/${segments[1]}/${segments[2]}`;
      }
      if (segments[0].toLowerCase() === 'p' && segments[1]) {
        return `p/${segments[1]}`;
      }
      if (['watch', 'marketplace', 'groups', 'events', 'login', 'sharer'].includes(segments[0].toLowerCase())) {
        return segments[1] ? `${segments[0]}/${segments[1]}` : '';
      }
      return segments[0];
    }
  }
}

export interface ParsedSocialResult {
  valid: boolean;
  handle: string;
  url: string;
  extractedFromUrl: boolean;
  errorNl?: string;
  errorEn?: string;
}

export function parseSocialInput(
  channel: SocialChannelKey,
  rawInput: string
): ParsedSocialResult {
  const trimmed = rawInput.trim();
  const meta = SOCIAL_CHANNELS[channel];

  if (!trimmed) {
    return { valid: true, handle: '', url: '', extractedFromUrl: false };
  }

  if (looksLikeUrl(trimmed)) {
    try {
      const normalized = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : trimmed.startsWith('//')
        ? `https:${trimmed}`
        : `https://${trimmed}`;
      const parsed = new URL(normalized);
      const isAllowed = meta.allowedHosts.some((d) =>
        hostMatchesDomain(parsed.hostname, d)
      );

      if (!isAllowed) {
        const otherPlatform = detectPlatformName(parsed.hostname);
        return {
          valid: false,
          handle: '',
          url: '',
          extractedFromUrl: false,
          errorNl: otherPlatform
            ? `Deze link hoort bij ${otherPlatform}, niet bij ${meta.name}. Plak een ${meta.name}-link of vul alleen het ID in.`
            : `Ongeldige link voor ${meta.name}. Plak een ${meta.name}-link of vul alleen het kanaal-ID in.`,
          errorEn: otherPlatform
            ? `This link belongs to ${otherPlatform}, not ${meta.name}. Paste a ${meta.name} link or enter only the ID.`
            : `Invalid link for ${meta.name}. Paste a ${meta.name} link or enter only the channel ID.`,
        };
      }

      const handle = extractHandleFromParsedUrl(channel, parsed);
      if (!handle) {
        return {
          valid: false,
          handle: '',
          url: '',
          extractedFromUrl: false,
          errorNl: `Geen profiel- of pagina-ID gevonden in deze ${meta.name}-link. Vul uw gebruikersnaam of volledige profiel-URL in.`,
          errorEn: `No profile or page ID found in this ${meta.name} link. Enter your username or full profile URL.`,
        };
      }

      return {
        valid: true,
        handle,
        url: buildSocialUrl(channel, handle),
        extractedFromUrl: true,
      };
    } catch {
      return {
        valid: false,
        handle: '',
        url: '',
        extractedFromUrl: false,
        errorNl: `Ongeldige ${meta.name}-link. Vul alleen uw gebruikersnaam of kanaal-ID in.`,
        errorEn: `Invalid ${meta.name} link. Enter only your username or channel ID.`,
      };
    }
  }

  const handle = cleanBareHandle(channel, trimmed);
  return {
    valid: true,
    handle,
    url: buildSocialUrl(channel, handle),
    extractedFromUrl: false,
  };
}

export function formatSocialDisplayLabel(
  channel: SocialChannelKey,
  handle: string,
  fallbackLabel: string
): string {
  if (!handle) return SOCIAL_CHANNELS[channel].name;
  if (channel === 'instagram' || channel === 'tiktok') {
    return `@${handle.replace(/^@+/, '')}`;
  }
  return fallbackLabel || SOCIAL_CHANNELS[channel].name;
}
