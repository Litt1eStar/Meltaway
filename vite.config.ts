import { appendFileSync } from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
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
