import { channelOf } from '@spwn/core/kernel/configuration/channels';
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
// The proof draws the release references. A source build takes the kernel's default channel.
function channel(mode: string): string {
    if (mode === 'proof') {
        return 'release';
    }
    return channelOf(['development', 'production', 'demo'].includes(mode) ? undefined : mode);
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
    define: { SPWN_CHANNEL: JSON.stringify(channel(mode)) },
    plugins: mode === 'demo' ? [DEMO] : [],
}));
