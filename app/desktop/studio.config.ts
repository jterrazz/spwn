import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'library',
    platform: 'node',
    presets: [test()],
    typescript: {
        knip: {
            entry: {
                'specs/website/__setup__/next.ts':
                    'loaded by the page of a build of development, in place of `src/macos.ts`; no script imports it',
                'specs/website/__setup__/graphite.ts':
                    'loaded by `graphite.html`, the page of the new window in the proof build; no script imports it',
                'specs/website/graphite/__setup__/record.ts':
                    'run by `pnpm run graphite:record`, the recorder of the references of the new window; no script imports it',
                'specs/website/__setup__/proof.ts':
                    'loaded by `proof.html`, the page of the proof build; no script imports it',
            },
        },
        roots: {
            native: 'the process the system runs for the desktop app, in Rust: it holds the window and the link to the engine, and starts nothing',
        },
        tsconfig: {
            compilerOptions: {
                jsx: 'react-jsx',
                lib: ['DOM', 'DOM.Iterable', 'ESNext'],
                types: ['node', 'vite/client'],
            },
            reason: 'the page runs in the webview of the process, so it reads the DOM; its frame is drawn with React, in JSX; and it is bundled by vite, whose `import.meta.glob` a proof reads its recordings with',
        },
    },
});
