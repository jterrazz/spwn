import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
    build: {
        assetsInlineLimit: 0,
        outDir: mode === 'proof' ? 'dist-proof' : 'dist',
        rolldownOptions: { input: mode === 'proof' ? 'proof.html' : 'index.html' },
        target: 'esnext',
    },
    clearScreen: false,
}));
