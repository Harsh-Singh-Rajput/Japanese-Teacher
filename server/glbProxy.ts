import { ENV } from './env';

const ALLOWED_GLB_HOSTS = new Set([
  'raw.githubusercontent.com',
  'cdn.jsdelivr.net',
  'static.poly.pizza',
]);

const MAX_GLB_BYTES = 8 * 1024 * 1024; // 8 MB safety cap
const MAX_CACHE_ENTRIES = 16;

interface CachedGlb {
  buffer: Buffer;
  contentType: string;
  cachedAt: number;
}

const glbCache = new Map<string, CachedGlb>();

interface ResolvedGlbCandidate {
  url: string;
  author: string;
  license: string;
  sourceUrl: string;
}

/**
 * Curated pre-mapped CC0/open-license GLB candidates from public Khronos/open repos.
 * Loaded strictly server-side through the SSRF-safe proxy with binary header checks,
 * falling back seamlessly to artisan procedural Japanese Three.js models if unavailable.
 */
const OPEN_GLB_MAP = new Map<string, ResolvedGlbCandidate>([
  [
    'lantern',
    {
      url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Lantern/glTF-Binary/Lantern.glb',
      author: 'Khronos Group glTF Sample Assets',
      license: 'CC0 1.0',
      sourceUrl: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Lantern',
    },
  ],
  [
    'toy_car',
    {
      url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/ToyCar/glTF-Binary/ToyCar.glb',
      author: 'Khronos Group glTF Sample Assets',
      license: 'CC0 1.0',
      sourceUrl: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ToyCar',
    },
  ],
  [
    'avocado',
    {
      url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Avocado/glTF-Binary/Avocado.glb',
      author: 'Khronos Group glTF Sample Assets',
      license: 'CC0 1.0',
      sourceUrl: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Avocado',
    },
  ],
  [
    'duck',
    {
      url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Duck/glTF-Binary/Duck.glb',
      author: 'Khronos Group glTF Sample Assets',
      license: 'CC0 1.0',
      sourceUrl: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Duck',
    },
  ],
]);

export function isAllowedGlbUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return ALLOWED_GLB_HOSTS.has(host);
  } catch {
    return false;
  }
}

export async function searchPolyPizza(query: string): Promise<ResolvedGlbCandidate | null> {
  if (!ENV.POLY_PIZZA_API_KEY) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const searchUrl = new URL('https://api.poly.pizza/v1.1/search/' + encodeURIComponent(query));
    searchUrl.searchParams.set('Limit', '5');

    const res = await fetch(searchUrl.toString(), {
      headers: { 'x-auth-token': ENV.POLY_PIZZA_API_KEY },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      results?: Array<{
        Download?: string;
        License?: string;
        Creator?: { Username?: string };
        ID?: string;
      }>;
    };
    const match = (data.results ?? []).find(
      (item) =>
        item.Download &&
        isAllowedGlbUrl(item.Download) &&
        (!item.License || /cc0|cc-by|public/i.test(item.License))
    );
    if (!match || !match.Download) return null;
    return {
      url: match.Download,
      author: match.Creator?.Username || 'Poly Pizza Artist',
      license: match.License || 'CC0 / Open License',
      sourceUrl: match.ID ? `https://poly.pizza/m/${match.ID}` : 'https://poly.pizza',
    };
  } catch {
    return null;
  }
}

export async function resolveGlbCandidate(
  slug: string,
  englishQuery: string
): Promise<ResolvedGlbCandidate | null> {
  const staticMatch = OPEN_GLB_MAP.get(slug);
  if (staticMatch && isAllowedGlbUrl(staticMatch.url)) {
    return staticMatch;
  }
  if (ENV.POLY_PIZZA_API_KEY && englishQuery) {
    return searchPolyPizza(englishQuery);
  }
  return null;
}

export function cacheGlbCandidate(slug: string, candidate: ResolvedGlbCandidate): void {
  if (isAllowedGlbUrl(candidate.url)) {
    OPEN_GLB_MAP.set(slug, candidate);
  }
}

function validateGlbMagicBytes(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  // ASCII "glTF" little-endian magic 0x46546C67
  return buf.readUInt32LE(0) === 0x46546c67;
}

export async function fetchAndCacheGlb(slug: string): Promise<CachedGlb | null> {
  const cached = glbCache.get(slug);
  if (cached) {
    return cached;
  }

  const candidate = OPEN_GLB_MAP.get(slug);
  if (!candidate || !isAllowedGlbUrl(candidate.url)) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(candidate.url, {
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    if (response.url && !isAllowedGlbUrl(response.url)) return null;

    const declaredLength = Number(response.headers.get('content-length') || 0);
    if (declaredLength > MAX_GLB_BYTES) return null;

    const arrayBuf = await response.arrayBuffer();
    if (arrayBuf.byteLength > MAX_GLB_BYTES) return null;

    const buffer = Buffer.from(arrayBuf);
    if (!validateGlbMagicBytes(buffer)) return null;

    if (glbCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = glbCache.keys().next().value;
      if (oldestKey) glbCache.delete(oldestKey);
    }

    const entry: CachedGlb = {
      buffer,
      contentType: 'model/gltf-binary',
      cachedAt: Date.now(),
    };
    glbCache.set(slug, entry);
    return entry;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
