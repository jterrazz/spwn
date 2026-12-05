import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'library',
    platform: 'browser',
    presets: [test()],
    typescript: {
        roots: {
            native: 'the process the system runs for the desktop app, in Rust: it holds the window and the link to the engine, and starts nothing',
        },
        tsconfig: {
            compilerOptions: { types: ['node', 'vite/client'] },
            reason: 'the page is bundled by vite, whose `import.meta.glob` a proof reads its recorded worlds with, and the configuration of the build runs on node',
        },
    },
});
