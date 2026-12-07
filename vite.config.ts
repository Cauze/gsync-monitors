import { defineConfig } from 'vite';

// On GitHub Actions the site is served from https://<owner>.github.io/<repo>/,
// so derive the base path from the repository name. Locally (dev/preview) use "/".
const repo = process.env.GITHUB_REPOSITORY?.split('/')[1];
const base = process.env.GITHUB_ACTIONS && repo ? `/${repo}/` : '/';

export default defineConfig({
  base,
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  server: {
    port: 5173,
  },
});
