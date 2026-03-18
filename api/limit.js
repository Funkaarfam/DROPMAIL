// api/limit.js
// GET /api/limit
// Returns how many email generations the current IP has left today.

import { kv } from '@vercel/kv';

const LIMIT       = 5;
const WINDOW_SECS = 60 * 60 * 24;

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip =
    req.headers['x-forwarded-for']?.split(',')[0].trim() ||
    req.headers['x-real-ip'] ||
    'unknown';

  const kvKey = `ratelimit:generate:${ip}`;

  try {
    const count = parseInt(await kv.get(kvKey) ?? '0', 10);
    const ttl   = count > 0 ? await kv.ttl(kvKey) : WINDOW_SECS;
    const used  = Math.min(count, LIMIT);
    const left  = Math.max(0, LIMIT - used);

    const hours   = Math.ceil(ttl / 3600);
    const minutes = Math.ceil((ttl % 3600) / 60);
    const resetIn = ttl > 3600
      ? `${hours}h ${minutes}m`
      : `${minutes} minute${minutes !== 1 ? 's' : ''}`;

    return res.status(200).json({
      limit:     LIMIT,
      used,
      remaining: left,
      blocked:   left === 0,
      resetIn:   left === 0 ? resetIn : null,
      ttl,
    });
  } catch (err) {
    console.error('[DropMail] KV limit check error:', err);
    // Fail open
    return res.status(200).json({ limit: LIMIT, used: 0, remaining: LIMIT, blocked: false });
  }
}
