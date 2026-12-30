import dns from 'node:dns/promises';
import net from 'node:net';
import crypto from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import {
  type Industry,
  type InnovationArticle,
  type RssSource,
  type SourceFetchResult,
  type FetchPipelineResponse,
} from '../src/types.ts';

const MAX_RESPONSE_BYTES = 2.5 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;
const MAX_ITEMS_PER_SOURCE = 20;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  cdataPropName: '__cdata',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
});

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // Reserved / TEST-NET-1 only (allows 192.0.66.x CDN)
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // Link-local
  }
  if (normalized.startsWith('ff')) return true; // Multicast
  // IPv4-mapped IPv6 address (::ffff:a.b.c.d)
  const v4Mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Mapped) {
    return isPrivateIPv4(v4Mapped[1]);
  }
  return false;
}

function isDisallowedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/\.$/, '');
  if (
    lower === 'localhost' ||
    lower === 'metadata.google.internal' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  return false;
}

export async function validateSafePublicUrl(rawUrl: string): Promise<URL> {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0 || rawUrl.length > 2048) {
    throw new Error('Feed URL must be a valid web address.');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// feed URLs are allowed.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Feed URLs must not contain embedded credentials.');
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (isDisallowedHostname(host)) {
    throw new Error('Private or local network URLs are not permitted.');
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4 && isPrivateIPv4(host)) {
    throw new Error('Private IPv4 addresses are not permitted.');
  }
  if (ipVersion === 6 && isPrivateIPv6(host)) {
    throw new Error('Private IPv6 addresses are not permitted.');
  }

  if (ipVersion === 0) {
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) {
      throw new Error('Unable to resolve feed hostname.');
    }
    for (const rec of records) {
      if (rec.family === 4 && isPrivateIPv4(rec.address)) {
        throw new Error('Feed domain resolves to a restricted private IP.');
      }
      if (rec.family === 6 && isPrivateIPv6(rec.address)) {
        throw new Error('Feed domain resolves to a restricted private IPv6 address.');
      }
    }
  }

  return parsed;
}

async function fetchUrlSafely(rawUrl: string): Promise<string> {
  let currentUrl = await validateSafePublicUrl(rawUrl);

  for (let hops = 0; hops <= MAX_REDIRECTS; hops++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'InnovationRadarAI/1.0 (+public-rss-reader)',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error(`Redirect (${response.status}) missing Location header.`);
        }
        if (hops === MAX_REDIRECTS) {
          throw new Error('Too many redirects while fetching feed.');
        }
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = await validateSafePublicUrl(nextUrl);
        continue;
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText || ''}`.trim());
      }

      const contentLength = response.headers.get('content-length');
      if (contentLength && Number(contentLength) > MAX_RESPONSE_BYTES) {
        throw new Error('Feed response exceeds the 2.5 MB size limit.');
      }

      if (!response.body) {
        const text = await response.text();
        if (Buffer.byteLength(text, 'utf8') > MAX_RESPONSE_BYTES) {
          throw new Error('Feed response exceeds the 2.5 MB size limit.');
        }
        return text;
      }

      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_RESPONSE_BYTES) {
            await reader.cancel();
            throw new Error('Feed response exceeds the 2.5 MB size limit.');
          }
          chunks.push(value);
        }
      }
      return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Feed request timed out after 10 seconds.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Unable to fetch feed.');
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (val == null) return [];
  return Array.isArray(val) ? val : [val];
}

function extractText(node: unknown): string {
  if (node == null) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    if (typeof obj.__cdata === 'string') return obj.__cdata;
    if (typeof obj['#text'] === 'string') return obj['#text'];
    if (typeof obj['#text'] === 'number') return String(obj['#text']);
  }
  return '';
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 1114112 ? String.fromCodePoint(n) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n < 1114112 ? String.fromCodePoint(n) : '';
    });
}

function stripHtml(raw: string): string {
  if (!raw) return '';
  const withoutScripts = raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const textOnly = withoutScripts.replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(textOnly).replace(/\s+/g, ' ').trim();
}

function sanitizeHttpUrl(candidate: unknown, baseUrl?: string): string | undefined {
  if (typeof candidate !== 'string') return undefined;
  const trimmed = decodeHtmlEntities(candidate).trim();
  if (!trimmed) return undefined;
  try {
    const parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function extractImageFromRaw(item: Record<string, unknown>, rawHtml: string, baseUrl: string): string | undefined {
  // 1. media:content / media:thumbnail
  const mediaContents = asArray(item['media:content'] as Record<string, unknown> | Record<string, unknown>[]);
  for (const media of mediaContents) {
    if (media && typeof media === 'object') {
      const url = sanitizeHttpUrl(media['@_url'], baseUrl);
      const medium = String(media['@_medium'] || '').toLowerCase();
      const type = String(media['@_type'] || '').toLowerCase();
      if (url && (medium === 'image' || type.startsWith('image/') || /\.(jpe?g|png|webp|avif)(\?|$)/i.test(url))) {
        return url;
      }
    }
  }

  const mediaThumbs = asArray(item['media:thumbnail'] as Record<string, unknown> | Record<string, unknown>[]);
  for (const thumb of mediaThumbs) {
    if (thumb && typeof thumb === 'object') {
      const url = sanitizeHttpUrl(thumb['@_url'], baseUrl);
      if (url) return url;
    }
  }

  // 2. media:group
  const mediaGroup = item['media:group'] as Record<string, unknown> | undefined;
  if (mediaGroup && typeof mediaGroup === 'object') {
    const groupImg = extractImageFromRaw(mediaGroup, '', baseUrl);
    if (groupImg) return groupImg;
  }

  // 3. enclosure
  const enclosures = asArray(item.enclosure as Record<string, unknown> | Record<string, unknown>[]);
  for (const enc of enclosures) {
    if (enc && typeof enc === 'object') {
      const type = String(enc['@_type'] || '').toLowerCase();
      const url = sanitizeHttpUrl(enc['@_url'], baseUrl);
      if (url && (type.startsWith('image/') || /\.(jpe?g|png|webp|avif)(\?|$)/i.test(url))) {
        return url;
      }
    }
  }

  // 4. First valid img tag inside description/content
  const imgMatch = rawHtml.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch && imgMatch[1]) {
    const candidate = sanitizeHttpUrl(imgMatch[1], baseUrl);
    if (candidate && !/(pixel|tracker|spacer|1x1|feedburner|doubleclick)/i.test(candidate)) {
      return candidate;
    }
  }

  return undefined;
}

function extractAtomLink(linkNode: unknown, baseUrl: string): string | undefined {
  const links = asArray(linkNode);
  // Prefer rel="alternate" or no rel
  for (const l of links) {
    if (typeof l === 'string') {
      const valid = sanitizeHttpUrl(l, baseUrl);
      if (valid) return valid;
    } else if (l && typeof l === 'object') {
      const obj = l as Record<string, unknown>;
      const rel = String(obj['@_rel'] || 'alternate').toLowerCase();
      const type = String(obj['@_type'] || '').toLowerCase();
      if ((rel === 'alternate' || !obj['@_rel']) && (!type || type.includes('html'))) {
        const valid = sanitizeHttpUrl(obj['@_href'], baseUrl);
        if (valid) return valid;
      }
    }
  }
  for (const l of links) {
    if (l && typeof l === 'object') {
      const valid = sanitizeHttpUrl((l as Record<string, unknown>)['@_href'], baseUrl);
      if (valid) return valid;
    }
  }
  return undefined;
}

interface RawParsedItem {
  title: string;
  url: string;
  publishedAt: string;
  description: string;
  rawHtml: string;
  imageUrl?: string;
}

export function parseFeedXml(xmlText: string, sourceUrl: string): { feedTitle?: string; items: RawParsedItem[] } {
  const trimmed = xmlText.trim();
  if (!trimmed.startsWith('<')) {
    throw new Error('Response does not look like valid XML / RSS / Atom.');
  }

  const parsed = xmlParser.parse(trimmed) as Record<string, unknown>;
  const items: RawParsedItem[] = [];
  let feedTitle: string | undefined;

  // RSS 2.0
  const rss = parsed.rss as Record<string, unknown> | undefined;
  if (rss && rss.channel) {
    const channel = rss.channel as Record<string, unknown>;
    feedTitle = stripHtml(extractText(channel.title)) || undefined;
    const rawItems = asArray(channel.item as Record<string, unknown> | Record<string, unknown>[]);
    for (const raw of rawItems.slice(0, MAX_ITEMS_PER_SOURCE)) {
      if (!raw || typeof raw !== 'object') continue;
      const title = stripHtml(extractText(raw.title));
      const url = sanitizeHttpUrl(extractText(raw.link) || extractText(raw.guid), sourceUrl);
      if (!title || !url) continue;

      const rawHtml =
        extractText(raw['content:encoded']) ||
        extractText(raw.description) ||
        extractText(raw.summary) ||
        '';
      const description = stripHtml(extractText(raw.description) || rawHtml).slice(0, 900);
      const dateRaw =
        extractText(raw.pubDate) ||
        extractText(raw['dc:date']) ||
        extractText(raw.published) ||
        extractText(raw.updated);
      const parsedDate = dateRaw ? new Date(dateRaw) : new Date();
      const publishedAt = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString();

      items.push({
        title,
        url,
        publishedAt,
        description,
        rawHtml,
        imageUrl: extractImageFromRaw(raw, rawHtml, sourceUrl),
      });
    }
    return { feedTitle, items };
  }

  // RSS 1.0 / RDF
  const rdf = parsed['rdf:RDF'] as Record<string, unknown> | undefined;
  if (rdf) {
    const channel = rdf.channel as Record<string, unknown> | undefined;
    feedTitle = channel ? stripHtml(extractText(channel.title)) || undefined : undefined;
    const rawItems = asArray(rdf.item as Record<string, unknown> | Record<string, unknown>[]);
    for (const raw of rawItems.slice(0, MAX_ITEMS_PER_SOURCE)) {
      if (!raw || typeof raw !== 'object') continue;
      const title = stripHtml(extractText(raw.title));
      const url = sanitizeHttpUrl(extractText(raw.link), sourceUrl);
      if (!title || !url) continue;
      const rawHtml = extractText(raw['content:encoded']) || extractText(raw.description) || '';
      const description = stripHtml(rawHtml).slice(0, 900);
      const dateRaw = extractText(raw['dc:date']) || extractText(raw.pubDate);
      const parsedDate = dateRaw ? new Date(dateRaw) : new Date();
      items.push({
        title,
        url,
        publishedAt: Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString(),
        description,
        rawHtml,
        imageUrl: extractImageFromRaw(raw, rawHtml, sourceUrl),
      });
    }
    return { feedTitle, items };
  }

  // Atom
  const feed = parsed.feed as Record<string, unknown> | undefined;
  if (feed) {
    feedTitle = stripHtml(extractText(feed.title)) || undefined;
    const entries = asArray(feed.entry as Record<string, unknown> | Record<string, unknown>[]);
    for (const entry of entries.slice(0, MAX_ITEMS_PER_SOURCE)) {
      if (!entry || typeof entry !== 'object') continue;
      const title = stripHtml(extractText(entry.title));
      const url = extractAtomLink(entry.link, sourceUrl) || sanitizeHttpUrl(extractText(entry.id), sourceUrl);
      if (!title || !url) continue;
      const rawHtml = extractText(entry.content) || extractText(entry.summary) || '';
      const description = stripHtml(extractText(entry.summary) || rawHtml).slice(0, 900);
      const dateRaw = extractText(entry.published) || extractText(entry.updated);
      const parsedDate = dateRaw ? new Date(dateRaw) : new Date();
      items.push({
        title,
        url,
        publishedAt: Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString(),
        description,
        rawHtml,
        imageUrl: extractImageFromRaw(entry, rawHtml, sourceUrl),
      });
    }
    return { feedTitle, items };
  }

  throw new Error('Unsupported feed format. Expected RSS 2.0, RSS 1.0 (RDF), or Atom.');
}

// Weighted keyword taxonomy across all 18 requested industries
const INDUSTRY_KEYWORDS: Record<Industry, string[]> = {
  'Artificial Intelligence': [
    'artificial intelligence', 'machine learning', 'neural network', 'llm', 'large language model',
    'deep learning', 'generative ai', 'foundation model', 'transformer', 'diffusion model',
    'computer vision', 'ai agent', 'ai model', 'ai chip', 'reinforcement learning', 'multimodal',
    'chatbot', 'nlp', 'natural language', 'hallucination', 'reasoning model',
  ],
  Robotics: [
    'robot', 'robotics', 'humanoid', 'autonomous robot', 'drone', 'uav', 'exoskeleton',
    'actuator', 'soft robot', 'swarm robot', 'quadruped', 'manipulation', 'cobots', 'boston dynamics',
    'microbot', 'surgical robot', 'autonomous machine',
  ],
  'Renewable Energy': [
    'solar', 'perovskite', 'wind turbine', 'battery', 'solid-state battery', 'lithium', 'sodium-ion',
    'fusion', 'hydrogen', 'electrolyzer', 'grid storage', 'photovoltaic', 'clean energy',
    'geothermal', 'tidal energy', 'nuclear fusion', 'microgrid', 'fuel cell', 'renewable',
    'energy storage', 'ev charging', 'megawatt', 'gigawatt',
  ],
  Aerospace: [
    'nasa', 'spacecraft', 'rocket', 'satellite', 'orbit', 'lunar', 'moon', 'mars', 'exoplanet',
    'jwst', 'telescope', 'asteroid', 'propulsion', 'aviation', 'electric aircraft', 'supersonic',
    'hypersonic', 'launch vehicle', 'space station', 'artemis', 'aerospace', 'astronomy',
    'evtol', 'spacewalk',
  ],
  Biotechnology: [
    'crispr', 'gene editing', 'genomics', 'dna', 'rna', 'mrna', 'protein', 'alphafold',
    'synthetic biology', 'cell therapy', 'stem cell', 'organoid', 'biomaterial', 'biotech',
    'enzyme', 'microbiome', 'bioprinting', 'molecular', 'bioengineering', 'sequence',
  ],
  Healthcare: [
    'clinical trial', 'cancer', 'tumor', 'vaccine', 'alzheimer', 'antibiotic', 'drug discovery',
    'medical', 'patient', 'therapy', 'diagnostic', 'implant', 'bci', 'brain-computer',
    'prosthetic', 'wearable', 'cardiac', 'diabetes', 'hospital', 'surgery', 'neuroscience',
    'imaging', 'mri', 'ultrasound', 'fda',
  ],
  Agriculture: [
    'agriculture', 'agtech', 'crop', 'soil', 'farming', 'fertilizer', 'irrigation', 'harvest',
    'precision farming', 'vertical farming', 'livestock', 'pesticide', 'drought-resistant',
    'seed', 'greenhouse', 'aquaculture', 'food production', 'alternative protein', 'agrifood',
    'fungus', 'plant', 'wheat', 'rice', 'maize',
  ],
  Automotive: [
    'electric vehicle', 'ev ', 'evs ', 'autonomous driving', 'self-driving', 'robotaxi', 'lidar',
    'automotive', 'powertrain', 'tesla', 'charging station', 'electric car', 'electric truck',
    'hybrid vehicle', 'vehicle battery', 'adas', 'brake', 'electric bike', 'e-bike',
  ],
  'Electrical Engineering': [
    'semiconductor', 'transistor', 'chip', 'microchip', 'circuit', 'photonics', 'superconductor',
    'voltage', 'capacitor', 'inverter', 'sensor', 'pcb', 'silicon', 'gallium nitride',
    'quantum computing', 'qubit', 'fpga', 'asic', 'electromagnetic', 'antenna', 'power grid',
  ],
  'Mechanical Engineering': [
    'metamaterial', 'aerodynamic', 'turbine', 'thermal', 'heat pump', 'fluid dynamics',
    'bearing', 'gearbox', 'hydraulics', 'pneumatic', 'alloy', 'graphene', 'composite material',
    'fatigue', 'tribology', 'hvac', 'cooling system', 'mechanical', 'propeller', 'engine',
  ],
  'Civil Engineering': [
    'bridge', 'tunnel', 'dam', 'seismic', 'earthquake-resistant', 'highway', 'railway',
    'urban transit', 'flood defense', 'coastal', 'water treatment', 'desalination',
    'stormwater', 'infrastructure', 'geotechnical', 'retaining wall', 'aqueduct',
  ],
  Construction: [
    'concrete', 'cement', '3d-printed house', 'mass timber', 'steel beam', 'building material',
    'construction', 'prefab', 'modular building', 'architecture', 'insulation', 'smart glass',
    'structural', 'skyscraper', 'brick', 'zero-carbon building',
  ],
  'Software Engineering': [
    'open-source', 'open source', 'compiler', 'programming language', 'rust ', 'python',
    'cybersecurity', 'encryption', 'cryptography', 'post-quantum', 'database', 'linux',
    'kernel', 'developer', 'api ', 'cloud computing', 'distributed system', 'webassembly',
    'debugging', 'software', 'algorithm', 'benchmark',
  ],
  Manufacturing: [
    '3d printing', 'additive manufacturing', 'cnc', 'laser sintering', 'factory', 'automation',
    'injection molding', 'lithography', 'euv', 'wafer', 'nanofabrication', 'digital twin',
    'supply chain', 'industrial', 'machining', 'welding', 'assembly line', 'smart factory',
  ],
  'Environmental Technology': [
    'carbon capture', 'dac', 'emissions', 'climate', 'recycling', 'microplastic', 'biodegradable',
    'decarbonization', 'pollution', 'air quality', 'water purification', 'methane',
    'plastic waste', 'sustainability', 'reforestation', 'ocean', 'biodiversity', 'zero waste',
  ],
  'Education Technology': [
    'edtech', 'education', 'classroom', 'university course', 'learning platform', 'tutoring',
    'curriculum', 'stem education', 'student learning', 'mooc', 'literacy', 'pedagogy',
    'virtual lab',
  ],
  Telecommunications: [
    '5g', '6g', 'fiber optic', 'telecom', 'wireless', 'starlink', 'satellite internet',
    'terahertz', 'spectrum', 'rf ', 'bandwidth', 'modem', 'broadband', 'optical network',
    'wifi 7', 'wi-fi 7', 'radio frequency',
  ],
  'Emerging Technologies': [
    'breakthrough', 'quantum', 'nanotechnology', 'wearable', 'ar ', 'vr ', 'spatial computing',
    'hologram', 'smart textile', 'novel material', 'fusion', 'researchers develop',
  ],
};

const INNOVATION_SIGNALS = [
  'breakthrough', 'first-ever', 'first ever', 'record-breaking', 'record', 'novel', 'new method',
  'researchers develop', 'engineers create', 'scientists discover', 'prototype', 'demonstrates',
  'efficiency', 'faster', 'cheaper', 'outperforms', 'doubles', 'triples', 'cuts', 'reduces',
  'clinical trial', 'peer-reviewed', 'nature', 'science', 'mit ', 'stanford', 'ieee', 'nasa',
  'open-source', 'open source', 'launch', 'unveils', 'milestone', 'quantum', 'next-generation',
  'sustainable', 'zero-emission', 'autonomous', 'implant', 'commercial', 'battery', 'fusion',
  'sensor', 'crispr', 'chip', 'robot', 'material', 'system', 'device', 'algorithm', 'study',
];

const IRRELEVANT_NOISE_PATTERNS = [
  /\b(black friday|cyber monday|prime day|best deals?|coupon|promo code|save \$|discount code|gift guide)\b/i,
  /\b(podcast episode|listen now|sponsored post|webinar|register now|subscribe to our|crossword|daily quiz)\b/i,
  /\b(horoscope|celebrity|box office|tv recap|movie review|video game review|wordle)\b/i,
];

const INDUSTRY_APPLICATIONS: Record<Industry, string[]> = {
  'Artificial Intelligence': [
    'Automated research synthesis and scientific modeling',
    'Decision support tools for engineering and enterprise workflows',
    'Lower-latency edge inference across consumer and industrial hardware',
  ],
  Robotics: [
    'Autonomous inspection, logistics, and hazardous-site operations',
    'Precision assistance in manufacturing assembly and healthcare',
    'Adaptive field robotics for agriculture and disaster response',
  ],
  'Renewable Energy': [
    'Higher-capacity grid storage and renewable generation integration',
    'Decarbonized industrial heat, backup power, and mobility charging',
    'Lower levelized energy costs for utility and off-grid deployments',
  ],
  Aerospace: [
    'Longer-duration orbital missions and deep-space observation',
    'More efficient propulsion, satellite deployment, and earth monitoring',
    'Safer autonomous flight systems and next-generation aviation materials',
  ],
  Biotechnology: [
    'Targeted biological engineering and accelerated therapeutic discovery',
    'Biomanufacturing of sustainable chemicals, foods, and materials',
    'Higher-precision molecular diagnostics and genomic screening',
  ],
  Healthcare: [
    'Earlier disease detection and less invasive clinical diagnostics',
    'Personalized treatment plans supported by measurable patient outcomes',
    'Improved medical device reliability and reduced hospital care burden',
  ],
  Agriculture: [
    'Water- and input-efficient crop cultivation under variable climates',
    'Automated pest, soil, and yield monitoring across large acreage',
    'Resilient food supply chains with lower chemical runoff',
  ],
  Automotive: [
    'Longer driving range, faster charging, and safer vehicle packs',
    'Enhanced driver-assistance perception in complex road conditions',
    'Lower lifecycle emissions across passenger and commercial fleets',
  ],
  'Electrical Engineering': [
    'Higher-density, lower-power semiconductors for compute and sensing',
    'Resilient power electronics for grids, data centers, and EVs',
    'Precision instrumentation for communications and scientific labs',
  ],
  'Mechanical Engineering': [
    'Lighter, stronger structural assemblies with improved thermal control',
    'Higher-efficiency rotating machinery, heat exchange, and actuators',
    'Extended component durability with lower maintenance overhead',
  ],
  'Civil Engineering': [
    'Longer-lived bridges, tunnels, and water infrastructure under climate stress',
    'Improved seismic resilience and flood mitigation for urban corridors',
    'Lower-cost structural monitoring and predictive asset maintenance',
  ],
  Construction: [
    'Lower-embodied-carbon structural materials for commercial and residential builds',
    'Faster modular fabrication with tighter safety and quality tolerances',
    'Energy-efficient building envelopes that reduce operational heating and cooling',
  ],
  'Software Engineering': [
    'More reliable, secure, and maintainable production software systems',
    'Higher developer productivity and stronger cryptographic protection',
    'Faster compute pipelines for large-scale data and cloud workloads',
  ],
  Manufacturing: [
    'Higher-yield precision fabrication with reduced material waste',
    'Automated quality inspection and flexible small-batch production',
    'Shorter prototyping-to-factory turnaround for hardware teams',
  ],
  'Environmental Technology': [
    'Scalable emissions capture, filtration, and circular material recovery',
    'Cleaner industrial water reuse and plastic-waste remediation',
    'Actionable environmental monitoring for cities and ecosystems',
  ],
  'Education Technology': [
    'Adaptive hands-on STEM training and accessible remote laboratories',
    'Personalized feedback loops supporting diverse learner paces',
    'Scalable curriculum tools for universities and technical programs',
  ],
  Telecommunications: [
    'Higher-throughput wireless backhaul and lower-latency connectivity',
    'Resilient rural and maritime broadband coverage via satellite/optical links',
    'Greater spectrum efficiency supporting dense IoT sensor networks',
  ],
  'Emerging Technologies': [
    'Cross-industry R&D platforms opening new hardware and software capabilities',
    'Early prototyping pathways for commercial science and engineering teams',
    'Foundational breakthroughs likely to influence adjacent applied sectors',
  ],
};

function classifyIndustry(title: string, description: string, fallback: Industry): Industry {
  const titleLower = title.toLowerCase();
  const bodyLower = description.toLowerCase();
  let bestIndustry: Industry = fallback;
  let bestScore = 0;

  for (const [industry, keywords] of Object.entries(INDUSTRY_KEYWORDS) as [Industry, string[]][]) {
    let score = 0;
    for (const kw of keywords) {
      if (titleLower.includes(kw)) score += 3;
      else if (bodyLower.includes(kw)) score += 1;
    }
    if (industry === fallback) score += 1.5; // slight nudge to curated source specialty
    if (score > bestScore) {
      bestScore = score;
      bestIndustry = industry;
    }
  }
  return bestIndustry;
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25);
}

function buildExtractiveSummary(title: string, description: string): string {
  const cleaned = description.trim();
  if (!cleaned) return title;
  const sentences = splitSentences(cleaned);
  if (sentences.length === 0) {
    return cleaned.length > 260 ? `${cleaned.slice(0, 257).trim()}…` : cleaned;
  }
  const picked: string[] = [];
  let charCount = 0;
  for (const s of sentences) {
    if (picked.length >= 2 || charCount + s.length > 340) break;
    picked.push(s);
    charCount += s.length;
  }
  return picked.length > 0 ? picked.join(' ') : sentences[0].slice(0, 320);
}

function buildWhyItMatters(title: string, description: string, industry: Industry, sourceName: string): string {
  const combined = `${title} ${description}`;
  const sentences = splitSentences(description);
  const impactSentence = sentences.find((s) =>
    /\b(could|may|allow|enable|reduce|improve|replace|help|unlock|potential|first|breakthrough|faster|cheaper|efficiency|million|billion|percent|%)\b/i.test(s)
  );
  if (impactSentence && impactSentence.length <= 240 && impactSentence !== buildExtractiveSummary(title, description)) {
    return impactSentence;
  }

  // Quantitative highlight extraction (strictly from the article text, never invented)
  const metricMatch = combined.match(/\b(\d+(?:\.\d+)?%\s+[a-z][a-z\s-]{2,26}|\d+(?:\.\d+)?\s*(?:times|x)\s+(?:faster|cheaper|stronger|more efficient|smaller|lighter))\b/i);
  if (metricMatch) {
    return `Reported by ${sourceName} as achieving "${metricMatch[1].trim()}", indicating measurable progress for ${industry.toLowerCase()}.`;
  }

  return `Highlighted by ${sourceName} as a notable development within ${industry.toLowerCase()}, signaling practical momentum from active research toward real-world engineering evaluation.`;
}

function buildApplications(industry: Industry, title: string, description: string): string[] {
  const defaults = INDUSTRY_APPLICATIONS[industry];
  const combined = `${title} ${description}`.toLowerCase();
  const tailored: string[] = [];

  if (/\b(battery|storage|grid|charge)\b/.test(combined)) {
    tailored.push('Grid-scale energy buffering and extended-range electric mobility');
  }
  if (/\b(sensor|detect|diagnostic|monitor)\b/.test(combined)) {
    tailored.push('Real-time field diagnostics and continuous automated monitoring');
  }
  if (/\b(material|polymer|alloy|concrete|membrane|coating)\b/.test(combined)) {
    tailored.push('Next-generation industrial materials with improved durability or sustainability');
  }
  if (/\b(clinical|patient|drug|therapy|cancer|hospital)\b/.test(combined)) {
    tailored.push('Clinical evaluation, diagnostic screening, and targeted patient care');
  }
  if (/\b(robot|drone|autonomous|navigation)\b/.test(combined)) {
    tailored.push('Autonomous field operations across logistics, inspection, and safety tasks');
  }
  if (/\b(chip|transistor|compute|photonic|quantum)\b/.test(combined)) {
    tailored.push('Higher-efficiency compute accelerators and precision electronics');
  }

  const merged = [...tailored];
  for (const d of defaults) {
    if (merged.length >= 3) break;
    if (!merged.includes(d)) merged.push(d);
  }
  return merged.slice(0, 3);
}

function canonicalizeUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const removeParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref', 'rss', 'oc', 'fbclid', 'gclid'];
    for (const p of removeParams) parsed.searchParams.delete(p);
    parsed.hash = '';
    const pathname = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin.toLowerCase()}${pathname}${parsed.search}`.toLowerCase();
  } catch {
    return rawUrl.toLowerCase().trim();
  }
}

function tokenizeTitle(title: string): Set<string> {
  const stop = new Set([
    'the', 'and', 'for', 'that', 'with', 'from', 'this', 'into', 'over', 'about', 'after',
    'new', 'how', 'why', 'what', 'when', 'where', 'can', 'could', 'will', 'may', 'more', 'most',
    'than', 'has', 'have', 'are', 'was', 'were', 'its', 'their', 'our', 'your', 'just', 'now',
  ]);
  return new Set(
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !stop.has(t))
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function computeRankScore(
  title: string,
  description: string,
  publishedAt: string,
  sourceName: string,
  hasImage: boolean
): { score: number; reasons: string[] } {
  const combined = `${title} ${description}`.toLowerCase();
  let score = 0;
  const reasons: string[] = [];

  // Recency (up to 35 pts)
  const ageHours = Math.max(0, (Date.now() - new Date(publishedAt).getTime()) / 3_600_000);
  if (ageHours <= 24) {
    score += 35;
    reasons.push('Published within 24 hours');
  } else if (ageHours <= 72) {
    score += 27;
    reasons.push('Published within 3 days');
  } else if (ageHours <= 168) {
    score += 18;
    reasons.push('Published this week');
  } else if (ageHours <= 336) {
    score += 8;
  }

  // Innovation signal keywords (up to 36 pts)
  let signalHits = 0;
  const matchedSignals: string[] = [];
  for (const sig of INNOVATION_SIGNALS) {
    if (combined.includes(sig)) {
      signalHits++;
      if (matchedSignals.length < 2) matchedSignals.push(sig.trim());
    }
  }
  const sigPoints = Math.min(36, signalHits * 6);
  score += sigPoints;
  if (matchedSignals.length > 0) {
    reasons.push(`Contains research signals (${matchedSignals.join(', ')})`);
  }

  // Quantitative evidence bonus (up to 12 pts)
  if (/\b\d+(?:\.\d+)?\s*(%|percent|times|x\b|mw\b|gw\b|ghz\b|thz\b|nm\b|km\b|celsius|°c)\b/i.test(combined)) {
    score += 12;
    reasons.push('Reports measurable figures');
  }

  // Primary research source bonus (up to 10 pts)
  if (/(nature|mit|nasa|ieee|sciencedaily|phys\.org|stanford|ars technica)/i.test(sourceName)) {
    score += 10;
    reasons.push('Primary research or engineering source');
  }

  // Summary depth & media completeness (up to 7 pts)
  if (description.length >= 160) score += 5;
  if (hasImage) score += 2;

  return { score, reasons: reasons.slice(0, 3) };
}

export async function testSingleFeed(rawUrl: string): Promise<{
  ok: boolean;
  feedTitle?: string;
  itemsFound: number;
  sampleTitles: string[];
  error?: string;
}> {
  try {
    const xml = await fetchUrlSafely(rawUrl);
    const parsed = parseFeedXml(xml, rawUrl);
    return {
      ok: true,
      feedTitle: parsed.feedTitle,
      itemsFound: parsed.items.length,
      sampleTitles: parsed.items.slice(0, 3).map((i) => i.title),
    };
  } catch (err) {
    return {
      ok: false,
      itemsFound: 0,
      sampleTitles: [],
      error: err instanceof Error ? err.message : 'Unable to fetch or parse RSS/Atom feed.',
    };
  }
}

export async function runResearchPipeline(sources: RssSource[]): Promise<FetchPipelineResponse> {
  const activeSources = sources.filter((s) => s.active && s.url);
  const fetchedAt = new Date().toISOString();

  const sourceResults: SourceFetchResult[] = [];
  const rawCollected: Array<{ item: RawParsedItem; source: RssSource }> = [];

  // Concurrency limit of 5 for polite, fast parallel fetching
  const queue = [...activeSources];
  const workers = Array.from({ length: Math.min(5, Math.max(1, queue.length)) }, async () => {
    while (queue.length > 0) {
      const source = queue.shift();
      if (!source) break;
      try {
        const xml = await fetchUrlSafely(source.url);
        const parsed = parseFeedXml(xml, source.url);
        for (const item of parsed.items) {
          rawCollected.push({ item, source });
        }
        sourceResults.push({
          sourceId: source.id,
          sourceName: source.name,
          url: source.url,
          ok: true,
          itemsFound: parsed.items.length,
          itemsKept: 0,
          fetchedAt: new Date().toISOString(),
        });
      } catch (err) {
        sourceResults.push({
          sourceId: source.id,
          sourceName: source.name,
          url: source.url,
          ok: false,
          itemsFound: 0,
          itemsKept: 0,
          error: err instanceof Error ? err.message : 'Failed to fetch feed.',
          fetchedAt: new Date().toISOString(),
        });
      }
    }
  });

  await Promise.all(workers);

  // Filter irrelevant noise & deduplicate
  const seenUrls = new Set<string>();
  const seenTokens: Set<string>[] = [];
  let irrelevantFiltered = 0;
  let duplicatesRemoved = 0;
  const keptArticles: InnovationArticle[] = [];

  // Sort newest first before dedup so we keep freshest version
  rawCollected.sort(
    (a, b) => new Date(b.item.publishedAt).getTime() - new Date(a.item.publishedAt).getTime()
  );

  for (const { item, source } of rawCollected) {
    const noiseHit = IRRELEVANT_NOISE_PATTERNS.some((re) => re.test(item.title) || re.test(item.description.slice(0, 120)));
    if (noiseHit) {
      irrelevantFiltered++;
      continue;
    }

    const canonUrl = canonicalizeUrl(item.url);
    if (seenUrls.has(canonUrl)) {
      duplicatesRemoved++;
      continue;
    }

    const tokens = tokenizeTitle(item.title);
    const isNearDuplicate = seenTokens.some((existing) => jaccardSimilarity(existing, tokens) >= 0.62);
    if (isNearDuplicate) {
      duplicatesRemoved++;
      continue;
    }

    seenUrls.add(canonUrl);
    seenTokens.push(tokens);

    const industry = classifyIndustry(item.title, item.description, source.defaultIndustry);
    const summary = buildExtractiveSummary(item.title, item.description);
    const whyItMatters = buildWhyItMatters(item.title, item.description, industry, source.name);
    const realWorldApplications = buildApplications(industry, item.title, item.description);
    const { score, reasons } = computeRankScore(
      item.title,
      item.description,
      item.publishedAt,
      source.name,
      Boolean(item.imageUrl)
    );

    const id = crypto.createHash('sha256').update(canonUrl).digest('hex').slice(0, 14);
    keptArticles.push({
      id,
      title: item.title,
      url: item.url,
      publishedAt: item.publishedAt,
      sourceName: source.name,
      sourceId: source.id,
      description: item.description,
      summary,
      whyItMatters,
      realWorldApplications,
      industry,
      imageUrl: item.imageUrl,
      rankScore: score,
      rankReasons: reasons,
      isTopPick: false,
    });
  }

  // Update per-source kept count
  const keptBySource = new Map<string, number>();
  for (const art of keptArticles) {
    keptBySource.set(art.sourceId, (keptBySource.get(art.sourceId) || 0) + 1);
  }
  for (const sr of sourceResults) {
    sr.itemsKept = keptBySource.get(sr.sourceId) || 0;
  }

  // Sort by rankScore descending, then recency
  keptArticles.sort((a, b) => {
    if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
    return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
  });

  // Select diverse Top 5 (preferring distinct industries when close in score)
  const topFive: InnovationArticle[] = [];
  const usedIndustries = new Set<Industry>();
  for (const art of keptArticles) {
    if (topFive.length >= 5) break;
    if (!usedIndustries.has(art.industry)) {
      art.isTopPick = true;
      topFive.push(art);
      usedIndustries.add(art.industry);
    }
  }
  for (const art of keptArticles) {
    if (topFive.length >= 5) break;
    if (!art.isTopPick) {
      art.isTopPick = true;
      topFive.push(art);
    }
  }

  // Deterministic issueKey based on today's date + top 5 article IDs to prevent accidental duplicate sends
  const datePart = fetchedAt.slice(0, 10);
  const hashPart = crypto
    .createHash('sha256')
    .update(topFive.map((a) => a.id).join('|') || datePart)
    .digest('hex')
    .slice(0, 8);
  const issueKey = `${datePart}-${hashPart}`;

  // Sort sourceResults alphabetically by name for predictable UI
  sourceResults.sort((a, b) => a.sourceName.localeCompare(b.sourceName));

  return {
    fetchedAt,
    totalRawItems: rawCollected.length,
    duplicatesRemoved,
    irrelevantFiltered,
    articles: keptArticles,
    topFive,
    sourceResults,
    issueKey,
  };
}
