import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'library',
    platform: 'node',
    presets: [test()],
    typescript: {
        tsconfig: {
            compilerOptions: {
                jsx: 'react-jsx',
                lib: ['DOM', 'DOM.Iterable', 'ESNext'],
            },
            reason: 'the components are drawn with React, in JSX, in the webview of the desktop app, so they read the DOM',
        },
    },
});
