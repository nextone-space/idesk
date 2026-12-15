import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Excalidraw's fonts, served by the app under excalidraw/fonts/ instead of a CDN: no outside request, works offline. */
function excalidrawFonts(): Plugin {
  const root = fileURLToPath(new URL('./node_modules/@excalidraw/excalidraw/dist/prod/fonts', import.meta.url));
  const files = () => readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.woff2')).map((f) => f.replaceAll('\\', '/'));
  return {
    name: 'excalidraw-fonts',
    configureServer(server) {
      const known = new Set(files());
      server.middlewares.use('/excalidraw/fonts', (req, res, next) => {
        const name = decodeURIComponent((req.url ?? '').split('?')[0]!.slice(1));
        if (!known.has(name)) return next();
        res.setHeader('Content-Type', 'font/woff2');
        res.end(readFileSync(join(root, name)));
      });
    },
    generateBundle() {
      for (const f of files()) this.emitFile({ type: 'asset', fileName: `excalidraw/fonts/${f}`, source: readFileSync(join(root, f)) });
    },
  };
}

export default defineConfig({
  // Relative asset paths: the built dist/ can be served from any folder of any static host.
  base: './',
  plugins: [react(), excalidrawFonts()],
  resolve: { alias: { '@ui': fileURLToPath(new URL('./src/ui', import.meta.url)) } },
  // Excalidraw reads this flag; there is no `process` in the browser.
  define: { 'process.env.IS_PREACT': JSON.stringify('false') },
  build: {
    // React in its own chunk: it changes rarely, so browsers keep it cached across app releases.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: (id: string) => (/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id) ? 'react' : null) }],
        },
      },
    },
  },
});
