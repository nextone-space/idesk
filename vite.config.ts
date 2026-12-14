import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  // Relative asset paths: the built dist/ can be served from any folder of any static host.
  base: './',
  plugins: [react()],
  resolve: { alias: { '@ui': fileURLToPath(new URL('./src/ui', import.meta.url)) } },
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
