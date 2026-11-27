/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// A new id for every build. The app keeps its own copy and compares it with
// version.json on the server to tell when a newer build is live.
const appVersion = new Date().toISOString();

/** Writes version.json next to index.html. */
function versionFile(): Plugin {
  return {
    name: 'dielingo-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: appVersion }),
      });
    },
  };
}

export default defineConfig({
  // Relative asset paths, so the build works from any folder (GitHub Pages
  // serves it from /<repository>/). Routing is hash-based, so this is safe.
  base: './',
  plugins: [react(), versionFile()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
  },
});
