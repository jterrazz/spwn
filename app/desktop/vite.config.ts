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

// value: where each mode builds, and from which page: the proof and the new window each into their own folder, since
// value: builds begun together empty the folder they write.
const BUILDS: Readonly<Record<string, { readonly input: string; readonly outDir: string }>> = {
    graphite: { input: 'graphite.html', outDir: '../../.artifacts/desktop/graphite' },
    proof: { input: 'proof.html', outDir: '../../.artifacts/desktop/proof' },
};

export default defineConfig(({ mode }) => ({
    build: {
        assetsInlineLimit: 0,
        emptyOutDir: true,
        outDir: BUILDS[mode]?.outDir ?? 'dist',
        rolldownOptions: { input: BUILDS[mode]?.input ?? 'index.html' },
        target: 'esnext',
    },
    clearScreen: false,
    plugins: mode === 'next' ? [NEXT] : [],
}));
