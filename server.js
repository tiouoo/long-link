import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { decodeLink, encodeLink } from './long-link.js';

const port = Number(process.env.PORT ?? 3000);
const development = process.argv.includes('--dev');
const localOrigin = `http://localhost:${port}`;
const publicOrigin = new URL(process.env.PUBLIC_ORIGIN ?? (development ? localOrigin : 'https://l.chilo.top'));
if (!['https:', 'http:'].includes(publicOrigin.protocol)) throw new Error('PUBLIC_ORIGIN must use HTTP or HTTPS');

// Vercel's CDN limits the full URL to 14 KB before requests reach Express.
const pathLimit = process.env.VERCEL === '1' ? 14_000 - publicOrigin.origin.length - 1 : undefined;
const homePage = fileURLToPath(new URL('./views/index.html', import.meta.url));
const errorPage = fileURLToPath(new URL('./views/error.html', import.meta.url));
const assets = fileURLToPath(new URL('./public/assets/', import.meta.url));

const app = express();
app.disable('x-powered-by');
app.enable('strict routing');
app.use((request, response, next) => {
  response.set({
    'Content-Security-Policy': "default-src 'self'; font-src https://cdn.chilo.top; base-uri 'none'; frame-ancestors 'none'",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  });
  next();
});

app.use('/assets', express.static(assets, { redirect: false }));
app.get('/', (request, response) => response.sendFile(homePage));
app.post('/api/links', express.json({ limit: '64kb' }), (request, response) => {
  try {
    const { target, zero, one } = request.body ?? {};
    const path = encodeLink(target, zero, one, pathLimit);
    response.json({ url: `${publicOrigin.origin}/${path}` });
  } catch (error) {
    response.status(400).json({ error: error.message });
  }
});

app.get(/.*/, (request, response) => {
  response.set('Cache-Control', 'no-store');
  try {
    const destination = decodeLink(request.path.slice(1));
    response.location(destination).status(302).end();
  } catch {
    response.status(404).sendFile(errorPage);
  }
});

export default app;

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createServer({ maxHeaderSize: 64 * 1024 }, app).listen(port, () => {
    console.log(`Long Link → ${localOrigin}`);
  });
}
