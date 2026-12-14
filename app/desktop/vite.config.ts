import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

// value: a build of development is the page of a release whose entry hands the desktop the demo; a release
// value: loads `src/macos.ts`, which hands none.
const NEXT: Plugin = {
    name: 'next',
    transformIndexHtml: {
        handler: (html) => html.replace('/src/macos.ts', '/specs/website/__setup__/next.ts'),
        order: 'pre',
    },
};

// value: the pages of a proof: the old window's, and the new window's (`graphite.html`), built together in one build,
// value: since two builds begun together empty the folder they both write.
const PROOF = ['proof.html', 'graphite.html'];

export default defineConfig(({ mode }) => ({
    build: {
        assetsInlineLimit: 0,
        emptyOutDir: true,
        outDir: mode === 'proof' ? '../../.artifacts/desktop/proof' : 'dist',
        rolldownOptions: { input: mode === 'proof' ? PROOF : 'index.html' },
        target: 'esnext',
    },
    clearScreen: false,
    plugins: mode === 'next' ? [NEXT] : [],
}));
