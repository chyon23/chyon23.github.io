import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// GitHub numbers go into the HTML at build time, so search engines and visitors without WebGL can read them.
const facts = {
  name: 'facts',
  transformIndexHtml(html) {
    const d = JSON.parse(readFileSync(new URL('./public/data.json', import.meta.url), 'utf8'));
    const day = new Date(`${d.busiest[0]}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    const values = { TOTAL: d.total, REPOS: d.repos, LANG: `${d.languages[0][0]} ${Math.round(d.languages[0][1])}%`, BUSIEST: day, 'BUSIEST-N': d.busiest[1] };
    return html.replace(/%([A-Z-]+)%/g, (token, key) => {
      if (!(key in values)) throw new Error(`index.html asks for an unknown fact: ${token}`);
      return values[key];
    });
  },
};

// GitHub Pages user site (chyon23.github.io) is served from the root.
export default defineConfig({
  base: '/',
  plugins: [facts],
  build: { target: 'es2022', chunkSizeWarningLimit: 800 }, // top-level await in scene.js; three.js alone is ~600 kB
});
