// api/generate.js
// Serverless proxy — POST /api/generate
// Rate limited: 5 emails per IP per 24 hours using Vercel KV.
// API key never reaches the browser.

import { kv } from '@vercel/kv';

const LIMIT       = 5;          // max emails per IP
const WINDOW_SECS = 60 * 60 * 24; // 24-hour window

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const API_KEY = process.env.AXILON_API_KEY;
  if (!API_KEY) {
    console.error('[DropMail] AXILON_API_KEY env var not set');
    return res.status(500).json({ error: 'Server misconfiguration' });
  }

  // ── Rate Limiting ────────────────────────────────────────────
  // Get the real IP — Vercel sets x-forwarded-for
  const ip =
    req.headers['x-forwarded-for']?.split(',')[0].trim() ||
    req.headers['x-real-ip'] ||
    'unknown';

  // Key resets every 24h automatically via KV TTL
  const kvKey = `ratelimit:generate:${ip}`;

  try {
    // Atomic increment — returns new value after increment
    const count = await kv.incr(kvKey);

    // First request: set the 24h expiry
    if (count === 1) {
      await kv.expire(kvKey, WINDOW_SECS);
    }

    // Get the remaining TTL so we can tell the user when it resets
    const ttl = await kv.ttl(kvKey);

    if (count > LIMIT) {
      const hours   = Math.ceil(ttl / 3600);
      const minutes = Math.ceil((ttl % 3600) / 60);
      const resetIn = ttl > 3600
        ? `${hours}h ${minutes}m`
        : `${minutes} minute${minutes !== 1 ? 's' : ''}`;

      return res.status(429).json({
        error:    'Rate limit reached',
        message:  `You've used all ${LIMIT} free emails for today. Resets in ${resetIn}.`,
        limit:    LIMIT,
        used:     count - 1,
        resetIn,
        ttl,
      });
    }

    // Attach usage headers so the frontend can show remaining count
    res.setHeader('X-RateLimit-Limit',     String(LIMIT));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, LIMIT - count)));
    res.setHeader('X-RateLimit-Reset',     String(Date.now() + ttl * 1000));

  } catch (kvErr) {
    // If KV is unavailable, log and allow the request through
    // (fail open so the site doesn't break if KV goes down)
    console.error('[DropMail] KV rate-limit error:', kvErr);
  }
  // ─────────────────────────────────────────────────────────────

  try {
    const upstream = await fetch('https://mail.axilon.app/api/email/generate', {
      method:  'POST',
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type':  'application/json',
        'User-Agent':    'AxilonMail-API-Client/1.0',
      },
      body: JSON.stringify(req.body ?? {}),
    });

    const data = await upstream.json();

    if (!upstream.ok) {
      return res.status(upstream.status).json(data);
    }

    return res.status(200).json(data);

  } catch (err) {
    console.error('[DropMail] generate proxy error:', err);
    return res.status(502).json({ error: 'Upstream request failed' });
  }
}
