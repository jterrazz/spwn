import { member, workspace } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

// value: the sound tree with the emulator in it: the specs member that exports it, its public API and one file of
// its source.
const emulator = {
    'pnpm-workspace.yaml': `${workspace}    - 'specs'\n`,
    'specs/package.json': member('@spwn/specs', {
        exports: {
            './systems': './systems/__setup__/index.ts',
            './systems/cases': './systems/__setup__/cases.ts',
        },
    }),
    'specs/systems/__setup__/index.ts': "export { State } from './state.ts';\n",
    'specs/systems/__setup__/cases.ts': 'export const ledger = 0;\n',
    'specs/systems/__setup__/state.ts': 'export class State {}\n',
};

const proofs = "the emulator is a proof's, and a product file never imports it";

const api = 'the emulator is reached through its public API, @spwn/specs/systems';

const alone = 'the emulator imports no extension and nothing of the product';

export const fixturesI19: readonly Fixture[] = [
    {
        rule: 'I-19',
        breaks: 'a product file that imports the emulator by its name',
        patch: { ...emulator, 'core/engine/host/host.ts': "import { State } from '@spwn/specs/systems';\n" },
        says: [`core/engine/host/host.ts: imports @spwn/specs/systems: ${proofs}`],
    },
    {
        rule: 'I-19',
        breaks: 'a product file that imports a file of the emulator by its path',
        patch: { ...emulator, 'extensions/storage/extension.ts': "import '../../specs/systems/__setup__/state.ts';\n" },
        says: [`extensions/storage/extension.ts: imports ../../specs/systems/__setup__/state.ts: ${proofs}`],
    },
];

export const fixturesI20: readonly Fixture[] = [
    {
        rule: 'I-20',
        breaks: "an extension's proof that reaches into the emulator's source by a path",
        patch: {
            ...emulator,
            'extensions/accounts/__tests__/accounts.test.ts':
                "import { test } from 'bun:test';\nimport { State } from '../../../specs/systems/__setup__/state.ts';\n",
        },
        says: [`extensions/accounts/__tests__/accounts.test.ts: imports ../../../specs/systems/__setup__/state.ts: ${api}`],
    },
    {
        rule: 'I-20',
        breaks: "an extension's proof that names a subpath the emulator does not export",
        patch: {
            ...emulator,
            'extensions/accounts/__tests__/accounts.test.ts':
                "import { test } from 'bun:test';\nimport { State } from '@spwn/specs/systems/__setup__/state.ts';\n",
        },
        says: [`extensions/accounts/__tests__/accounts.test.ts: imports @spwn/specs/systems/__setup__/state.ts: ${api}`],
    },
];

export const fixturesI21: readonly Fixture[] = [
    {
        rule: 'I-21',
        breaks: 'the emulator that imports an extension',
        patch: {
            ...emulator,
            'specs/systems/__setup__/state.ts': "import '../../../extensions/accounts/extension.ts';\n",
        },
        says: [`specs/systems/__setup__/state.ts: imports ../../../extensions/accounts/extension.ts: ${alone}`],
    },
    {
        rule: 'I-21',
        breaks: 'the emulator that imports a brick of the product',
        patch: {
            ...emulator,
            'specs/systems/__setup__/state.ts': "import '@spwn/core/kernel/call';\n",
        },
        says: [`specs/systems/__setup__/state.ts: imports @spwn/core/kernel/call: ${alone}`],
    },
];
