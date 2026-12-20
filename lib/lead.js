import { availability, readSettings, telegram } from './telegram.js';
import { createHash } from 'node:crypto';

function validText(value, limit) {
  return typeof value === 'string' && value.length <= limit &&
    !/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/.test(value);
}

export function normalize(data) {
  if (!data || typeof data !== 'object' || data.website) return null;
  const { name, telegram, niche, link = '', intent } = data;
  if (!['audit', 'consult'].includes(intent) ||
      !validText(name, 80) || !name.trim() ||
      !validText(telegram, 64) || !validText(niche, 100) || !niche.trim() ||
      !validText(link, 180)) return null;
  const user = telegram.trim().match(/^(?:(?:https?:\/\/)?t\.me\/|@)?([a-z][a-z0-9_]{3,31})\/?$/i);
  if (!user || (link.trim() && !/^(?:(?:https?:\/\/)?t\.me\/|@)[a-z0-9_+\-]{3,120}\/?$/i.test(link.trim()))) return null;
  return { name:name.trim(), telegram:'@' + user[1], niche:niche.trim(), link:link.trim(), intent };
}

async function deliver(token, chat, lead, send) {
  const text = [
    lead.intent === 'audit' ? '🔎 Запит на аудит ніші' : '📩 Заявка на консультацію',
    '', 'Ім’я: ' + lead.name, 'Telegram: ' + lead.telegram, 'Ніша: ' + lead.niche,
    ...(lead.link ? ['Канал: ' + lead.link] : []), 'Сторінка: LEET Agency'
  ].join('\n');
  const {data, reason} = await telegram(token, 'sendMessage', {
    chat_id:chat, text, link_preview_options:{is_disabled:true}
  }, send, AbortSignal.timeout(10000));
  if (reason) return reason;
  const recipient = chat.startsWith('@')
    ? data?.chat?.username && ('@' + data.chat.username).toLowerCase() === chat.toLowerCase()
    : String(data?.chat?.id) === chat;
  return data?.message_id && recipient ? 'sent' : 'unconfirmed';
}

const hash = value => createHash('sha256').update(value).digest('hex');
function reply(status, headers = {}) {
  return Response.json({ok:status === 200}, {status, headers:{'Cache-Control':'no-store', ...headers}});
}

export function createHandler(env = process.env, send = fetch) {
  const settings = readSettings(env);
  const {token, chat} = settings;
  const status = availability(settings, send);
  // Short-lived, per-instance limits. Only hashes and timestamps stay in memory.
  const attempts = new Map(), deliveries = new Map();
  function allow(key, maximum, now) {
    const current = attempts.get(key) ?? {count:0, expires:now + 600000};
    if (current.count >= maximum) return false;
    current.count++;
    attempts.set(key, current);
    return true;
  }

  return async function handle(request) {
    if (request.method === 'GET') {
      const delivery = await status();
      return Response.json({delivery}, {headers:{'Cache-Control':'no-store'}});
    }
    if (request.method !== 'POST') return reply(405, {Allow:'GET, POST'});
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) return reply(415);
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) return reply(403);
    if (request.headers.get('sec-fetch-site') === 'cross-site') return reply(403);
    if (Number(request.headers.get('content-length')) > 4096) return reply(413);
    let data;
    try {
      const raw = await request.text();
      if (Buffer.byteLength(raw) > 4096) return reply(413);
      data = JSON.parse(raw);
    } catch {
      return reply(400);
    }
    const lead = normalize(data);
    if (!lead) return reply(422);
    if (!token || !chat) return reply(503);
    const now = Date.now();
    for (const map of [attempts, deliveries]) {
      for (const [key, entry] of map) if (entry.expires <= now) map.delete(key);
    }
    const key = hash(JSON.stringify(lead));
    const last = deliveries.get(key);
    if (last) return reply(last.done ? 200 : 409);
    const ip = request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-real-ip') || 'local';
    if (attempts.get('total')?.count >= 30 || !allow(hash(ip), 5, now) || !allow('total', 30, now)) {
      return reply(429, {'Retry-After':'600'});
    }
    deliveries.set(key, {expires:now + 20000, done:false});
    try {
      const result = await deliver(token, chat, lead, send);
      if (['channel','permissions','settings'].includes(result)) {
        deliveries.delete(key);
        return reply(503);
      }
      if (result === 'sent') {
        deliveries.set(key, {expires:Date.now() + 300000, done:true});
        return reply(200);
      }
    } catch {
      // Never log the Telegram URL, form contents or upstream error.
    }
    deliveries.delete(key);
    return reply(502);
  };
}
