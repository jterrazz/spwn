import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'library',
    platform: 'node',
    presets: [test()],
    test: {
        projects: {
            component: {
                reason: 'The component harness needs local artwork without a second HTTP request.',
                vite: 'vite.config.ts',
            },
        },
    },
    typescript: {
        knip: {
            entry: {
                'specs/website/__setup__/proof.ts':
                    'loaded by `proof.html`, the page of the window in the proof build; no script imports it',
                'specs/website/__setup__/ran.ts':
                    'run by `make stories`, the check that every story ran; no script imports it',
                'specs/website/window/__setup__/first.ts':
                    'run by `pnpm run test:stories` before the stories, the first page of WebKit; no script imports it',
                'specs/website/window/__setup__/record.ts':
                    'run by `pnpm run stories:record`, the recorder of the references of the window; no script imports it',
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
