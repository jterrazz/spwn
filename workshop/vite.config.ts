import { workshop } from '@jterrazz/design/workshop/vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = import.meta.dirname;
export default defineConfig(({ mode }) => ({
    base: './',
    optimizeDeps:
        mode === 'test' ? { include: ['@jterrazz/design/journeys', '@jterrazz/test'] } : {},
    plugins: [react(), ...(mode === 'review' || mode === 'test' ? [] : [workshop(root)])],
    resolve: {
        dedupe: ['react', 'react-dom'],
        alias: {
            '@spwn/components': resolve(root, '../packages/ui/components/package/contract'),
            '@parts': resolve(root, '../apps/desktop/src/infrastructure/inbound/window/parts'),
            '@window': resolve(root, '../apps/desktop/src/infrastructure/inbound/window/ui'),
        },
    },
    build: {
        outDir: resolve(root, '../.artifacts/design-review'),
        emptyOutDir: true,
        assetsInlineLimit: 100_000,
        rolldownOptions: { input: resolve(root, 'review.html') },
    },
}));
