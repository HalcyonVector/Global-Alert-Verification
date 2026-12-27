import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Puts the results at the end of the page, so no view waits for a second download. */
const results = {
  name: 'results',
  transformIndexHtml() {
    const data = JSON.parse(readFileSync(new URL('./public/data.json', import.meta.url), 'utf8'));
    return [
      {
        tag: 'script',
        attrs: { type: 'application/json', id: 'data' },
        children: JSON.stringify(data).replaceAll('<', '\\u003c'),
        injectTo: 'body-prepend' as const,
      },
    ];
  },
};

// Relative paths, so the build works under the GitHub Pages project folder.
export default defineConfig({ base: './', plugins: [react(), results] });
