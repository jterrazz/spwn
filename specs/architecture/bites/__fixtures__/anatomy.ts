import type { Fixture } from '../../__setup__/bites.ts';

const undeclared = 'neither a brick nor a name its zone declares';

const ofTheCore = 'packages/core/specs holds the proofs of packages/core/core.ts alone';

export const fixturesV01: readonly Fixture[] = [
    {
        rule: 'V-01',
        breaks: 'a name the anatomy does not know',
        patch: { 'packages/primitives/library/helpers/x.ts': 'export const x = 0;\n' },
        says: ['packages/primitives/library/helpers: not a name of the anatomy'],
    },
    {
        rule: 'V-01',
        breaks: 'a folder of internal that is no layer',
        patch: { 'packages/primitives/library/internal/utils/x.ts': 'export const x = 0;\n' },
        says: ['packages/primitives/library/internal/utils: not a layer'],
    },
    {
        rule: 'V-01',
        breaks: 'a folder of a zone that is no brick',
        patch: { 'packages/primitives/notes/x.md': 'soon\n' },
        says: [`packages/primitives/notes: ${undeclared}`],
    },
    {
        rule: 'V-01',
        breaks: 'a folder of core that is no zone',
        patch: { 'packages/core/shared/x.ts': 'export const x = 0;\n' },
        says: ['packages/core/shared: sits among zones and is not one'],
    },
    {
        rule: 'V-01',
        breaks: 'a folder of the API it does not declare',
        patch: { 'packages/core/extension/plugins/x.ts': 'export const x = 0;\n' },
        says: [`packages/core/extension/plugins: ${undeclared}`],
    },
    {
        rule: 'V-01',
        breaks: 'a folder an extension may not hold',
        patch: { 'packages/extensions/machines/storage/composition/x.ts': 'export const x = 0;\n' },
        says: ['packages/extensions/machines/storage/composition: not a name of the anatomy'],
    },
    {
        rule: 'V-01',
        breaks: 'a second list in a program',
        patch: { 'apps/composition/more.ts': 'export const more = 0;\n' },
        says: ['apps/composition: not a name of the anatomy'],
    },
    {
        rule: 'V-01',
        breaks: 'a second file beside the one that composes the core',
        patch: { 'packages/core/more.ts': 'export const more = 0;\n' },
        says: ['packages/core/more.ts: sits among zones and is not one'],
    },
    {
        rule: 'V-01',
        breaks: 'a fourth file of a workspace at the root of a member',
        patch: { 'packages/extensions/bunfig.toml': '\n' },
        says: [`packages/extensions/bunfig.toml: ${undeclared}`],
    },
    {
        rule: 'V-01',
        breaks: 'a file of a workspace at the root of a zone of core',
        patch: { 'packages/core/kernel/package.json': '{}\n' },
        says: [`packages/core/kernel/package.json: ${undeclared}`],
    },
    {
        rule: 'V-01',
        breaks: 'a file of a workspace in a brick',
        patch: { 'packages/primitives/library/tsconfig.json': '{}\n' },
        says: ['packages/primitives/library/tsconfig.json: not a name of the anatomy'],
    },
    {
        rule: 'V-01',
        breaks: 'a second file of TypeScript beside the composition of a brick',
        patch: { 'packages/primitives/library/wiring.ts': 'export const wiring = 0;\n' },
        says: ['packages/primitives/library/wiring.ts: not a name of the anatomy'],
    },
    {
        rule: 'V-01',
        breaks: 'a brick of the kernel that holds a folder',
        patch: { 'packages/core/kernel/call/internal/x.ts': 'export const x = 0;\n' },
        says: ['packages/core/kernel/call/internal: not a name of the anatomy'],
    },
    {
        rule: 'V-01',
        breaks: 'a file of the infrastructure outside any adapter',
        patch: { 'packages/primitives/library/internal/infrastructure/files.ts': 'export const files = 0;\n' },
        says: ['packages/primitives/library/internal/infrastructure/files.ts: an adapter is a folder of the infrastructure layer'],
    },
    {
        rule: 'V-01',
        breaks: 'a file of the composition\'s proofs that proves something else than the composed core',
        patch: {
            'packages/core/specs/core/stray/stray.test.ts': "import { x } from '../../../kernel/call/call.ts';\nexport const y = x;\n",
            'packages/core/specs/core/notes.md': 'soon\n',
        },
        says: [
            `packages/core/specs/core/notes.md: no proof of packages/core/core.ts: ${ofTheCore}`,
            `packages/core/specs/core/stray/stray.test.ts: no proof of packages/core/core.ts: ${ofTheCore}`,
        ],
    },
    {
        rule: 'V-01',
        breaks: 'a product file that imports from the composition\'s proofs',
        patch: {
            'packages/core/core.ts': "import './specs/core/__setup__/bench.ts';\n",
            'packages/primitives/library/composition.ts': "import '../../core/specs/core/__setup__/bench.ts';\n",
        },
        says: [
            `packages/core/core.ts: imports packages/core/specs/core/__setup__/bench.ts: ${ofTheCore}`,
            `packages/primitives/library/composition.ts: imports packages/core/specs/core/__setup__/bench.ts: ${ofTheCore}`,
        ],
    },
];
