import { appendFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** Link previews need full addresses. Build with SITE_URL=https://your.site/ when the address is known. */
const site = process.env.SITE_URL ?? '';

export default defineConfig({
  // Relative paths, so the game also works inside a folder.
  base: './',
  plugins: [
    { name: 'site-address', transformIndexHtml: (html) => html.replaceAll('SITE_URL/', site && `${site.replace(/\/$/, '')}/`) },
    {
      // Development only: the speed test sends its results here, so nobody has to type them over.
      name: 'speed-test-results',
      configureServer(server) {
        server.middlewares.use('/speed-test-result', (req, res) => {
          let body = '';
          req.on('data', (part) => { if (body.length < 4000) body += part; });
          req.on('end', () => {
            appendFileSync('speed-test.log', `${JSON.stringify(body)}\n`);
            res.end('ok');
          });
        });
      },
    },
  ],
});
