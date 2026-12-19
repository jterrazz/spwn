import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'library',
    platform: 'node',
    presets: [test()],
    typescript: {
        roots: {
            contract:
                "the brick's one contract: rule I-04 lets a program reach a brick whose package is its package/ folder through package/contract/ alone",
        },
        tsconfig: {
            compilerOptions: {
                jsx: 'react-jsx',
                lib: ['DOM', 'DOM.Iterable', 'ESNext'],
            },
            reason: 'the components are drawn with React, in JSX, in the webview of the desktop app, so they read the DOM',
        },
    },
});
