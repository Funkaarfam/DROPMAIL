// api/inbox.js
// Serverless proxy — GET /api/inbox?email=xxx
// Forwards to Axilon. API key never reaches the browser.

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const API_KEY = process.env.AXILON_API_KEY;
  if (!API_KEY) {
    console.error('[DropMail] AXILON_API_KEY env var not set');
    return res.status(500).json({ error: 'Server misconfiguration' });
  }

  const { email } = req.query;
  if (!email || typeof email !== 'string') {
    return res.status(400).json({ error: 'Missing email parameter' });
  }

  // Basic email format guard — prevent path traversal / injection
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Invalid email format' });
  }

  try {
    const upstream = await fetch(
      `https://mail.axilon.app/api/email/inbox/${encodeURIComponent(email)}`,
      {
        method:  'GET',
        headers: {
          'Authorization': `Bearer ${API_KEY}`,
          'Content-Type':  'application/json',
          'User-Agent':    'AxilonMail-API-Client/1.0',
        },
      }
    );

    const data = await upstream.json();

    if (!upstream.ok) {
      return res.status(upstream.status).json(data);
    }

    return res.status(200).json(data);

  } catch (err) {
    console.error('[DropMail] inbox proxy error:', err);
    return res.status(502).json({ error: 'Upstream request failed' });
  }
}
