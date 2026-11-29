import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'library',
    platform: 'node',
    presets: [test()],
    typescript: {
        roots: {
            native: 'the process the system runs for the desktop app and the menu bar of macOS, in Rust and Swift: an outline, its README alone',
        },
    },
});
