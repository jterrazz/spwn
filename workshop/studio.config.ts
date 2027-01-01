import { workshop } from '@jterrazz/design/config';
import { test } from '@jterrazz/test/config';
import { defineConfig } from '@jterrazz/typescript/config';

export default defineConfig({
    kind: 'website',
    platform: 'react',
    presets: [
        test({ productExamples: ['kit/src', 'spwn/src'] }),
        workshop({ renderer: 'dom', declarations: 'design' }),
    ],
    test: {
        projects: {
            component: {
                reason: 'Story render tests need the same public UI aliases as the static review.',
                vite: 'vite.config.ts',
            },
        },
    },
    typescript: {
        tsconfig: {
            compilerOptions: {
                paths: {
                    '@spwn/components/*': ['../packages/ui/components/package/contract/*'],
                    '@parts/*': ['../apps/desktop/src/infrastructure/inbound/window/parts/*'],
                    '@window/*': ['../apps/desktop/src/infrastructure/inbound/window/ui/*'],
                },
                types: ['node', 'vite/client'],
            },
            include: ['kit', 'spwn'],
            reason: 'The browser host renders both project trees from their existing desktop and Graphite sources.',
        },
        roots: {
            kit: 'The Workshop project for Graphite component declarations.',
            spwn: 'The Workshop project for product views and their states.',
        },
        knip: {
            entry: {
                'src/__tests__/browser/*.mjs': 'Executed against the fixture window by review.sh.',
                'tokens.mjs': 'Generates the theme catalogue before running the Workshop.',
                'src/__tests__/review-all.mjs': 'Checks every state and scenario from review.sh.',
            },
        },
    },
});
