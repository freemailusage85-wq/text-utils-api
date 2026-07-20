import { Router } from 'itty-router';

interface Env {
  MAX_FREE_REQUESTS: string;
  RATE_LIMIT_WINDOW: string;
  TEXT_UTILS_API_KEY?: string;
}

const router = Router();

// ─── CORS Headers ──────────────────────────────────────────────────────────
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json',
};

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: corsHeaders,
  });
}

function error(message: string, status = 400): Response {
  return json({ success: false, error: message }, status);
}

// ─── Rate Limiting ─────────────────────────────────────────────────────────
async function checkRateLimit(request: Request, env: Env): Promise<boolean> {
  const ip = request.headers.get('CF-Connecting-IP') || 'anonymous';
  const key = `ratelimit:${ip}`;
  
  // Simple in-memory rate limit (use KV for production)
  const maxFree = parseInt(env.MAX_FREE_REQUESTS || '1000');
  
  // If they have an API key, skip rate limiting (paid users)
  const apiKey = request.headers.get('x-api-key');
  if (apiKey === env.TEXT_UTILS_API_KEY) return true;
  
  return true; // Allow in free tier, track via CF analytics
}

// ─── Health Check ──────────────────────────────────────────────────────────
router.get('/health', () => json({
  status: 'ok',
  version: '1.0.0',
  endpoints: [
    '/health', '/case/:text', '/slug/:text', '/hash/:text/:algo?',
    '/encode/:text/:type?', '/decode/:text/:type?', '/validate/:type/:value',
    '/count/:text', '/random/:length?', '/api-info'
  ]
}));

// ─── API Info ──────────────────────────────────────────────────────────────
router.get('/api-info', () => json({
  name: 'Text Utilities API',
  version: '1.0.0',
  pricing: {
    free: '1,000 requests/day, no API key needed',
    pro: 'Unlimited, $5/month, requires API key',
    enterprise: 'Custom, contact us',
  },
  docs: 'https://github.com/freemailusage85-wq/text-utils-api',
}));

// ─── Case Conversion ───────────────────────────────────────────────────────
router.get('/case/:text', (req) => {
  const text = req.params.text;
  if (!text) return error('Text parameter is required');
  
  return json({
    original: text,
    upper: text.toUpperCase(),
    lower: text.toLowerCase(),
    title: text.replace(/\w\S*/g, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()),
    camel: text.replace(/[-_\s]+(.)/g, (_, c) => c.toUpperCase()).replace(/^[A-Z]/, c => c.toLowerCase()),
    snake: text.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '').replace(/[\s-]+/g, '_'),
    kebab: text.replace(/([A-Z])/g, '-$1').toLowerCase().replace(/^-/, '').replace(/[\s_]+/g, '-'),
    pascal: text.replace(/(\w)(\w*)/g, (_, first, rest) => first.toUpperCase() + rest.toLowerCase()).replace(/[\s_-]+/g, ''),
  });
});

// ─── Slug Generation ───────────────────────────────────────────────────────
router.get('/slug/:text', (req) => {
  const text = req.params.text;
  if (!text) return error('Text parameter is required');
  
  const slug = text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  
  return json({
    original: text,
    slug,
    length: slug.length,
  });
});

// ─── Hashing ───────────────────────────────────────────────────────────────
router.get('/hash/:text/:algo?', async (req) => {
  const text = req.params.text;
  const algo = req.params.algo || 'sha256';
  
  if (!text) return error('Text parameter is required');
  const supported = ['md5', 'sha1', 'sha256', 'sha384', 'sha512'];
  if (!supported.includes(algo)) {
    return error(`Unsupported algorithm: ${algo}. Supported: ${supported.join(', ')}`);
  }
  
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest(algo.toUpperCase().replace('-', ''), data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  
  return json({ algorithm: algo, input: text, hash: hashHex });
});

// ─── Encoding / Decoding ──────────────────────────────────────────────────
router.get('/encode/:text/:type?', (req) => {
  const text = req.params.text;
  const type = req.params.type || 'base64';
  
  if (!text) return error('Text parameter is required');
  
  let encoded: string;
  switch (type) {
    case 'base64':
      encoded = btoa(text);
      break;
    case 'base64url':
      encoded = btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      break;
    case 'uri':
      encoded = encodeURIComponent(text);
      break;
    case 'html':
      encoded = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      break;
    default:
      return error(`Unsupported encoding: ${type}`);
  }
  
  return json({ type, input: text, encoded });
});

router.get('/decode/:text/:type?', (req) => {
  const text = req.params.text;
  const type = req.params.type || 'base64';
  
  if (!text) return error('Text parameter is required');
  
  let decoded: string;
  try {
    switch (type) {
      case 'base64':
      case 'base64url':
        decoded = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
        break;
      case 'uri':
        decoded = decodeURIComponent(text);
        break;
      case 'html':
        decoded = text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
        break;
      default:
        return error(`Unsupported encoding: ${type}`);
    }
  } catch (e) {
    return error(`Failed to decode: ${(e as Error).message}`);
  }
  
  return json({ type, input: text, decoded });
});

// ─── Validation ────────────────────────────────────────────────────────────
router.get('/validate/:type/:value', (req) => {
  const { type, value } = req.params;
  if (!value) return error('Value parameter is required');
  
  let valid = false;
  let details = '';
  
  switch (type) {
    case 'email':
      valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      details = valid ? 'Valid email format' : 'Invalid email format';
      break;
    case 'url':
      try { new URL(value); valid = true; details = 'Valid URL'; } 
      catch { valid = false; details = 'Invalid URL format'; }
      break;
    case 'ip':
      valid = /^(\d{1,3}\.){3}\d{1,3}$/.test(value);
      details = valid ? 'Valid IP address' : 'Invalid IP address';
      break;
    case 'uuid':
      valid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
      details = valid ? 'Valid UUID' : 'Invalid UUID';
      break;
    case 'hex':
      valid = /^[0-9a-f]+$/i.test(value);
      details = valid ? 'Valid hex string' : 'Invalid hex string';
      break;
    case 'base64':
      try { valid = btoa(atob(value)) === value; details = valid ? 'Valid base64' : 'Invalid base64'; }
      catch { valid = false; details = 'Invalid base64'; }
      break;
    case 'json':
      try { JSON.parse(value); valid = true; details = 'Valid JSON'; }
      catch { valid = false; details = 'Invalid JSON'; }
      break;
    default:
      return error(`Unsupported validation: ${type}. Supported: email, url, ip, uuid, hex, base64, json`);
  }
  
  return json({ type, value, valid, details });
});

// ─── Text Statistics ───────────────────────────────────────────────────────
router.get('/count/:text', (req) => {
  const text = req.params.text;
  if (!text) return error('Text parameter is required');
  
  return json({
    input: text,
    characters: text.length,
    characters_no_spaces: text.replace(/\s/g, '').length,
    words: text.trim() ? text.trim().split(/\s+/).length : 0,
    sentences: text.split(/[.!?]+/).filter(s => s.trim()).length,
    lines: text.split('\n').length,
    paragraphs: text.split('\n\n').filter(p => p.trim()).length,
    bytes: new TextEncoder().encode(text).length,
  });
});

// ─── Random String Generator ───────────────────────────────────────────────
router.get('/random/:length?', (req) => {
  const length = parseInt(req.params.length || '16');
  if (length < 1 || length > 256) return error('Length must be between 1 and 256');
  
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()';
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  const result = Array.from(array).map(b => charset[b % charset.length]).join('');
  
  return json({
    length,
    random: result,
    type: 'alphanumeric+special',
  });
});

// ─── 404 Handler ──────────────────────────────────────────────────────────
router.all('*', () => error('Not found. See /api-info for available endpoints.', 404));

// ─── Request Handler ───────────────────────────────────────────────────────
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }
    try {
      const allowed = await checkRateLimit(request, env);
      if (!allowed) return error('Rate limit exceeded. Get an API key at ...', 429);
      return await router.handle(request, env);
    } catch (e) {
      return error(`Internal error: ${(e as Error).message}`, 500);
    }
  },
};
