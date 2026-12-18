import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';

/**
 * Solo con `npm run dev`: atiende /api/fetch-headers con la misma función que se despliega en Vercel,
 * para probar el modo URL sin `vercel dev`. Aplica las mismas protecciones contra SSRF.
 * No participa en el build.
 */
const devApi = {
  name: 'dev-api',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/api/fetch-headers', async (req, res) => {
      const origin = `http://${req.headers.host}`;
      const { createHandler } = await server.ssrLoadModule('/api/fetch-headers.ts');
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
      const handler = (devApi.handler ??= createHandler({ devOrigin: origin }));
      const response = await handler(new Request(`${origin}/api/fetch-headers`, { method: req.method, headers: req.headers, body: hasBody ? Buffer.concat(chunks) : undefined }));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
    });
  },
};

// https://astro.build/config
// Sitio estático: sin adaptador ni SSR. La única función es api/fetch-headers.ts, que despliega Vercel.
// inlineStylesheets: 'never' → el CSS va en archivos externos, para que la CSP
// no necesite 'unsafe-inline' en style-src.
export default defineConfig({
  site: 'https://headers.rohdev.es',
  output: 'static',
  build: {
    inlineStylesheets: 'never',
  },
  // Sin inlining de assets pequeños: los scripts y fuentes quedan como archivos
  // propios (CSP: script-src y font-src 'self', sin data: ni 'unsafe-inline').
  vite: {
    plugins: [devApi],
    build: {
      assetsInlineLimit: 0,
    },
  },
  integrations: [tailwind({ applyBaseStyles: false })],
});
