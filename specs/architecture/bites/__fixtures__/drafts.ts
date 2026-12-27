import type { Fixture } from '../../__setup__/bites.ts';

const imported = 'a draft is reading, never a module of the engine: nothing imports it';
const read = 'a draft is reading, never a module of the engine: no target of the Makefile reads it';
const draft = '__drafts__/outline/primitives/spec/package/src/index.ts';

export const fixturesI32: readonly Fixture[] = [
    {
        rule: 'I-32',
        breaks: 'a brick of the engine that imports a draft by its path',
        patch: {
            [draft]: 'export const check = 0;\n',
            'packages/core/machine/machine/composition.ts':
                "import { check } from '../../../../__drafts__/outline/primitives/spec/package/src/index.ts';\nexport const checked = check;\n",
        },
        says: [
            `packages/core/machine/machine/composition.ts: imports ../../../../__drafts__/outline/primitives/spec/package/src/index.ts: ${imported}`,
        ],
    },
    {
        rule: 'I-32',
        breaks: 'a proof that imports a draft again through a module of its own',
        patch: {
            [draft]: 'export const check = 0;\n',
            'specs/drafted.ts': "export { check } from '../__drafts__/outline/primitives/spec/package/src/index.ts';\n",
        },
        says: [
            `specs/drafted.ts: imports ../__drafts__/outline/primitives/spec/package/src/index.ts: ${imported}`,
        ],
    },
    {
        rule: 'I-32',
        breaks: 'a target of the Makefile that reads a draft',
        patch: {
            Makefile:
                '# value: a comment may name __drafts__, a recipe may not.\ncheck:\n\tbun test ./packages/core\n\tbun test ./__drafts__/outline\n',
        },
        says: [`Makefile:4: reads __drafts__: ${read}`],
    },
];
