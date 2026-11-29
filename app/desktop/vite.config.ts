import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
    build: {
        assetsInlineLimit: 0,
        emptyOutDir: true,
        outDir: mode === 'proof' ? '../../.artifacts/desktop/proof' : 'dist',
        rolldownOptions: { input: mode === 'proof' ? 'proof.html' : 'index.html' },
        target: 'esnext',
    },
    clearScreen: false,
}));
