const DEFAULT_GIFT = {
  name: 'Birthday Girl',
  nickname: 'My love',
  passcode: '2006-12-06',
  letter: '',
  signoff: '',
  cover: null,
  gallery: [],
  music: null,
  candleMusic: null
};
const MAX_PHOTO_SIZE = 5_900_000;
const MAX_MUSIC_SIZE = 20_000_000;
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MUSIC_TYPES = new Set(['audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/webm']);
const encoder = new TextEncoder();

function headers(url, extra = {}) {
  return {
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    ...extra
  };
}

function json(url, status, value, extra = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: headers(url, { 'Content-Type': 'application/json; charset=utf-8', ...extra })
  });
}

function fail(url, status, error) {
  return json(url, status, { error });
}

function readCookies(request) {
  return new Map((request.headers.get('Cookie') || '').split(';').map(part => {
    const index = part.indexOf('=');
    return index < 0 ? ['', ''] : [part.slice(0, index).trim(), part.slice(index + 1).trim()];
  }).filter(([key]) => key));
}

function base64Url(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value) {
  const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function hmacKey(env) {
  if (!env.COOKIE_SECRET || env.COOKIE_SECRET.length < 32) throw Error('Configure the COOKIE_SECRET Worker secret.');
  return crypto.subtle.importKey('raw', encoder.encode(env.COOKIE_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function signToken(env, payload) {
  const body = base64Url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(env), encoder.encode(body));
  return body + '.' + base64Url(new Uint8Array(signature));
}

async function verifyToken(env, token, role) {
  if (!token || !env.COOKIE_SECRET) return null;
  const [body, signature, extra] = token.split('.');
  if (!body || !signature || extra) return null;
  try {
    const valid = await crypto.subtle.verify('HMAC', await hmacKey(env), fromBase64Url(signature), encoder.encode(body));
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body)));
    if (payload.role !== role || payload.expires <= Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

async function isAdmin(request, env) {
  return !!await verifyToken(env, readCookies(request).get('birthday_session'), 'admin');
}

async function isGuest(request, env, token) {
  const access = readCookies(request).get('birthday_access_' + token);
  const payload = await verifyToken(env, access, 'guest');
  return payload?.gift === token;
}

function cookieOptions(url) {
  return '; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800' + (url.protocol === 'https:' ? '; Secure' : '');
}

async function getGift(env) {
  const row = await env.DB.prepare('SELECT settings FROM gift WHERE id=1').first();
  return row ? { ...DEFAULT_GIFT, ...JSON.parse(row.settings) } : { ...DEFAULT_GIFT };
}

function mediaView(item, prefix) {
  return item ? { ...item, url: prefix + 'media/' + item.id } : null;
}

async function validateMedia(env, item, music = false) {
  if (!item) return null;
  if (typeof item.id !== 'string' || !/^[a-f0-9]{32}$/.test(item.id)) {
    throw Error('Upload each photo and music file in this Cloudflare Setup before saving.');
  }
  const type = String(item.type || '');
  if (!(music ? MUSIC_TYPES : PHOTO_TYPES).has(type)) throw Error('Choose a supported photo or audio file.');
  const stored = await env.MEDIA.getWithMetadata(item.id, { type: 'arrayBuffer' });
  const maxSize = music ? MAX_MUSIC_SIZE : MAX_PHOTO_SIZE;
  if (!stored.value || stored.value.byteLength > maxSize || stored.metadata?.contentType !== type) {
    throw Error('An uploaded file is missing or invalid. Upload it again.');
  }
  return { id: item.id, type, caption: String(item.caption || '').trim().slice(0, 200) };
}

function validPasscode(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const stamp = Date.parse(value + 'T00:00:00.000Z');
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value;
}

async function readJson(request, maxBytes) {
  const type = request.headers.get('Content-Type') || '';
  if (!type.toLowerCase().startsWith('application/json')) throw Object.assign(Error('Expected JSON.'), { status: 415 });
  const length = Number(request.headers.get('Content-Length') || 0);
  if (length > maxBytes) throw Object.assign(Error('Request too large.'), { status: 413 });
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) throw Object.assign(Error('Request too large.'), { status: 413 });
  try {
    return JSON.parse(text);
  } catch {
    throw Object.assign(Error('Invalid request.'), { status: 400 });
  }
}

async function asset(request, env, path = '/') {
  const response = await env.ASSETS.fetch(new Request(new URL(path, request.url)));
  const responseHeaders = new Headers(response.headers);
  for (const [name, value] of Object.entries(headers(new URL(request.url)))) responseHeaders.set(name, value);
  return new Response(response.body, { status: response.status, headers: responseHeaders });
}

async function login(request, env, url) {
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12) return fail(url, 503, 'Set the ADMIN_PASSWORD Worker secret before signing in.');
  if (!env.COOKIE_SECRET) return fail(url, 503, 'Set the COOKIE_SECRET Worker secret before signing in.');
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const key = await hmacKey(env);
  const ipDigest = base64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(ip))));
  const now = Date.now();
  const previous = await env.DB.prepare('SELECT window_started, attempts FROM login_attempts WHERE ip_hash=?').bind(ipDigest).first();
  const attempts = previous && now - previous.window_started < 60_000 ? previous.attempts : 0;
  if (attempts >= 10) return fail(url, 429, 'Wait one minute before trying again.');
  await env.DB.prepare('INSERT INTO login_attempts (ip_hash, window_started, attempts) VALUES (?, ?, ?) ON CONFLICT(ip_hash) DO UPDATE SET window_started=excluded.window_started, attempts=excluded.attempts')
    .bind(ipDigest, attempts ? previous.window_started : now, attempts + 1).run();
  const input = await readJson(request, 4096);
  const [expected, supplied] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(env.ADMIN_PASSWORD)),
    crypto.subtle.digest('SHA-256', encoder.encode(typeof input.password === 'string' ? input.password : ''))
  ]);
  const expectedBytes = new Uint8Array(expected), suppliedBytes = new Uint8Array(supplied);
  let mismatch = 0;
  for (let index = 0; index < expectedBytes.length; index++) mismatch |= expectedBytes[index] ^ suppliedBytes[index];
  if (mismatch) return fail(url, 401, 'Incorrect password.');
  await env.DB.prepare('DELETE FROM login_attempts WHERE ip_hash=?').bind(ipDigest).run();
  const token = await signToken(env, { role: 'admin', expires: now + 8 * 60 * 60 * 1000 });
  return json(url, 200, { ok: true }, { 'Set-Cookie': 'birthday_session=' + token + cookieOptions(url) });
}

async function upload(request, env, url) {
  if (!await isAdmin(request, env)) return fail(url, 401, 'Sign in first.');
  const kind = url.searchParams.get('kind');
  const music = kind === 'music' || kind === 'candle-music';
  const type = (request.headers.get('Content-Type') || '').toLowerCase().split(';')[0].trim();
  const allowed = music ? MUSIC_TYPES.has(type) : kind === 'photo' && PHOTO_TYPES.has(type);
  if (!allowed) return fail(url, 415, 'Choose a supported photo or audio file.');
  const maxSize = music ? MAX_MUSIC_SIZE : MAX_PHOTO_SIZE;
  const sizeError = music ? 'Music must be under 20 MB.' : 'Each photo must be under 6 MB.';
  const length = Number(request.headers.get('Content-Length') || 0);
  if (length > maxSize) return fail(url, 413, sizeError);
  const data = await request.arrayBuffer();
  if (!data.byteLength || data.byteLength > maxSize) return fail(url, data.byteLength ? 413 : 400, data.byteLength ? sizeError : 'Choose a file to upload.');
  const id = crypto.randomUUID().replace(/-/g, '');
  await env.MEDIA.put(id, data, { metadata: { contentType: type } });
  return json(url, 200, { id, type, url: '/api/preview/media/' + id });
}

async function saveGift(request, env, url) {
  if (!await isAdmin(request, env)) return fail(url, 401, 'Sign in first.');
  const input = await readJson(request, 40_000);
  const name = String(input.name || '').trim().slice(0, 80);
  const nickname = String(input.nickname || '').trim().slice(0, 80);
  if (!name || !nickname) return fail(url, 400, 'Enter her name and nickname.');
  if (!Array.isArray(input.gallery) || input.gallery.length !== 5) return fail(url, 400, 'Use the six photo slots provided in setup.');
  const music = await validateMedia(env, input.music, true);
  const candleMusic = await validateMedia(env, input.candleMusic, true);
  if (!validPasscode(input.passcode)) return fail(url, 400, 'Choose a valid envelope passcode date.');
  const previous = await getGift(env);
  const gift = {
    name,
    nickname,
    passcode: input.passcode,
    letter: String(input.letter || '').slice(0, 15000),
    signoff: String(input.signoff || '').slice(0, 100),
    cover: await validateMedia(env, input.cover),
    gallery: await Promise.all(input.gallery.map(item => validateMedia(env, item))),
    music,
    candleMusic
  };
  await env.DB.prepare('INSERT INTO gift (id, settings) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET settings=excluded.settings')
    .bind(JSON.stringify(gift)).run();
  const keep = new Set([gift.cover, ...gift.gallery, gift.music, gift.candleMusic].filter(Boolean).map(item => item.id));
  for (const old of [previous.cover, ...previous.gallery, previous.music, previous.candleMusic].filter(Boolean)) {
    if (!keep.has(old.id)) await env.MEDIA.delete(old.id);
  }
  return json(url, 200, { ok: true });
}

async function mediaResponse(request, env, url, token, preview, admin) {
  if (preview && !admin) return fail(url, 401, 'Sign in first.');
  if (!preview && !await isGuest(request, env, token)) return fail(url, 401, 'Enter the envelope passcode first.');
  const id = url.pathname.split('/').pop();
  if (!/^[a-f0-9]{32}$/.test(id)) return fail(url, 404, 'File not found.');
  const gift = await getGift(env);
  const item = [gift.cover, ...gift.gallery, gift.music, gift.candleMusic].find(entry => entry?.id === id);
  if (!item) return fail(url, 404, 'File not found.');
  const object = await env.MEDIA.getWithMetadata(id, { type: 'stream', cacheTtl: 86400 });
  if (!object.value || object.metadata?.contentType !== item.type) return fail(url, 404, 'File not found.');
  return new Response(object.value, {
    headers: headers(url, {
      'Cache-Control': 'private, max-age=31536000, immutable',
      'Content-Type': item.type
    })
  });
}

async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!env.ASSETS) return fail(url, 503, 'Cloudflare static assets are not configured.');
  if (request.method === 'GET' && ['/app.js', '/style.css'].includes(path)) return asset(request, env, path);
  if (request.method === 'GET' && (path === '/' || path === '/setup')) return asset(request, env);
  if (!env.DB || !env.MEDIA) return fail(url, 503, 'Cloudflare storage bindings are not configured.');

  if (path === '/api/login' && request.method === 'POST') return login(request, env, url);
  if (!env.SHARE_TOKEN || !/^[a-f0-9]{48}$/.test(env.SHARE_TOKEN)) return fail(url, 503, 'Set the SHARE_TOKEN Worker secret before using the gift link.');
  const admin = await isAdmin(request, env);
  if (request.method === 'GET' && (path === '/setup/' + env.SHARE_TOKEN || path === '/gift/' + env.SHARE_TOKEN)) return asset(request, env);
  if (request.method === 'GET' && path === '/preview') return admin ? asset(request, env) : fail(url, 401, 'Sign in at /setup first.');
  if (path === '/api/setup/upload' && request.method === 'POST') return upload(request, env, url);
  if (path === '/api/setup' && request.method === 'GET') {
    if (!admin) return fail(url, 401, 'Sign in first.');
    const gift = await getGift(env);
    return json(url, 200, {
      gift: {
        ...gift,
        cover: mediaView(gift.cover, '/api/preview/'),
        gallery: gift.gallery.map(item => mediaView(item, '/api/preview/')),
        music: mediaView(gift.music, '/api/preview/'),
        candleMusic: mediaView(gift.candleMusic, '/api/preview/')
      },
      link: '/gift/' + env.SHARE_TOKEN
    });
  }
  if (path === '/api/setup' && request.method === 'POST') return saveGift(request, env, url);

  const previewMatch = path.match(/^\/api\/preview\/(status|finale|candle-music|media\/[^/]+|passcode)$/);
  const guestMatch = path.match(/^\/api\/gift\/([a-f0-9]{48})\/(status|finale|candle-music|media\/[^/]+|passcode)$/);
  const preview = !!previewMatch;
  const route = preview ? previewMatch : guestMatch;
  if (!route) return fail(url, 404, 'Page unavailable.');
  const token = preview ? env.SHARE_TOKEN : route[1];
  const action = preview ? route[1] : route[2];
  if (token !== env.SHARE_TOKEN) return fail(url, 404, 'Gift not found.');
  if (preview && !admin) return fail(url, 401, 'Sign in first.');
  const gift = await getGift(env);

  if (action === 'passcode') {
    if (request.method !== 'POST') return fail(url, 405, 'Enter the passcode to continue.');
    const input = await readJson(request, 4096);
    if (input.passcode !== gift.passcode) return fail(url, 401, 'That date did not unlock the envelope. Try again.');
    if (preview) return json(url, 200, { ok: true });
    const access = await signToken(env, { role: 'guest', gift: token, expires: Date.now() + 8 * 60 * 60 * 1000 });
    return json(url, 200, { ok: true }, { 'Set-Cookie': 'birthday_access_' + token + '=' + access + cookieOptions(url) });
  }
  if (request.method !== 'GET') return fail(url, 404, 'Page unavailable.');
  if (action === 'status') return json(url, 200, { nickname: gift.nickname });
  if (action.startsWith('media/')) return mediaResponse(request, env, url, token, preview, admin);
  if (!preview && !await isGuest(request, env, token)) return fail(url, 401, 'Enter the envelope passcode first.');
  if (action === 'candle-music') {
    const prefix = preview ? '/api/preview/' : '/api/gift/' + token + '/';
    return json(url, 200, { music: gift.candleMusic ? prefix + 'media/' + gift.candleMusic.id : null });
  }
  if (action === 'finale') {
    if (!gift.music) return fail(url, 400, 'Upload music in setup before opening the birthday finale.');
    const prefix = preview ? '/api/preview/' : '/api/gift/' + token + '/';
    const photo = item => item ? { src: prefix + 'media/' + item.id, caption: item.caption || '' } : { src: null, caption: '' };
    return json(url, 200, {
      name: gift.name,
      nickname: gift.nickname,
      letter: gift.letter,
      signoff: gift.signoff,
      cover: photo(gift.cover),
      gallery: gift.gallery.map(photo),
      music: prefix + 'media/' + gift.music.id
    });
  }
  return fail(url, 404, 'Page unavailable.');
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (error) {
      console.error(error);
      const url = new URL(request.url);
      return fail(url, error.status || 500, error.status ? error.message : 'The request could not be completed.');
    }
  }
};
