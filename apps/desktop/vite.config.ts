import { channelOf } from '@spwn/core/kernel/program/channels';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

// value: a build of development is the page of a release whose entry hands the desktop the fixture; a release
// value: loads `src/macos.ts`, which hands none.
const DEMO: Plugin = {
    name: 'demo',
    transformIndexHtml: {
        handler: (html) => html.replace('/src/macos.ts', '/specs/website/__setup__/next.ts'),
        order: 'pre',
    },
};

// invariant: either installed channel draws the real engine. Only the demo substitutes a fixture.
// The proof draws the release references. Component tests and a source build take the kernel's default channel.
function channel(mode: string): string {
    if (mode === 'proof') {
        return 'release';
    }
    return channelOf(
        ['development', 'production', 'demo', 'test'].includes(mode) ? undefined : mode,
    );
}

export default defineConfig(({ mode }) => ({
    build: {
        assetsInlineLimit: 0,
        emptyOutDir: true,
        outDir: mode === 'proof' ? '../../.artifacts/desktop/proof' : 'dist',
        rolldownOptions: { input: mode === 'proof' ? 'proof.html' : 'index.html' },
        target: 'esnext',
    },
    clearScreen: false,
    // invariant: the isolated component harness has no asset server. Built windows use files on their own origin.
    resolve: {
        alias:
            mode === 'test'
                ? [
                      {
                          find: /^(?<file>.*\/assets\/[^/]+\.(?:svg|webp))\?url$/u,
                          replacement: '$<file>?url&inline',
                      },
                  ]
                : [],
    },
    define: { SPWN_CHANNEL: JSON.stringify(channel(mode)) },
    plugins: mode === 'demo' ? [DEMO] : [],
}));
