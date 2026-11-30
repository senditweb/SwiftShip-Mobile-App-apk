import type { IncomingMessage, ServerResponse } from 'node:http';

const UPSTREAM_ORIGIN = 'https://app.swiftship.sendit.co.in';

async function readRawBody(req: IncomingMessage): Promise<Buffer | undefined> {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD') {
    return undefined;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk));
  }
  return chunks.length > 0 ? Buffer.concat(chunks) : undefined;
}

export function resolveUpstreamPath(rawUrl: string): string {
  const parsed = new URL(rawUrl || '/api', 'http://localhost');
  const rewrittenPath = parsed.searchParams.get('__proxy_path');
  if (rewrittenPath !== null) {
    parsed.searchParams.delete('__proxy_path');
    const cleanSegment = rewrittenPath.replace(/^\/+/, '');
    const qs = parsed.searchParams.toString();
    return `/api/${cleanSegment}${qs ? `?${qs}` : ''}`;
  }
  return `${parsed.pathname}${parsed.search}`;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const rawPath = resolveUpstreamPath(req.url || '');
    if (
      !rawPath.startsWith('/api') ||
      rawPath.startsWith('//') ||
      rawPath.includes('\\') ||
      rawPath.includes('\0')
    ) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Bad Request', message: 'Invalid API path' }));
      return;
    }

    const targetUrl = new URL(rawPath, UPSTREAM_ORIGIN);
    if (targetUrl.origin !== UPSTREAM_ORIGIN || !targetUrl.pathname.startsWith('/api')) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Forbidden', message: 'Target origin or path boundary violation' }));
      return;
    }

    const headers = new Headers();
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader) {
      headers.set('authorization', authHeader);
    }
    const contentType = req.headers['content-type'];
    if (typeof contentType === 'string' && contentType) {
      headers.set('content-type', contentType);
    }
    const accept = req.headers.accept;
    if (typeof accept === 'string' && accept) {
      headers.set('accept', accept);
    }

    const method = (req.method || 'GET').toUpperCase();
    const bodyBuffer = await readRawBody(req);

    const upstreamRes = await fetch(targetUrl.toString(), {
      method,
      headers,
      body: bodyBuffer && bodyBuffer.length > 0 ? new Uint8Array(bodyBuffer) : undefined,
    });

    const responseBuffer = Buffer.from(await upstreamRes.arrayBuffer());
    const upstreamContentType = upstreamRes.headers.get('content-type');
    if (upstreamContentType) {
      res.setHeader('Content-Type', upstreamContentType);
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    res.statusCode = upstreamRes.status;
    res.end(responseBuffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstream proxy request failed';
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Bad Gateway', message }));
  }
}
