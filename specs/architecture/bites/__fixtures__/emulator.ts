import type { Fixture } from '../../__setup__/bites.ts';

const proofs = "the emulator is a proof's, and a product file never imports it";

const api = 'the emulator is reached through its public API, @spwn/emulate';

const alone = 'the emulator imports no extension and nothing of the product';

export const fixturesI19: readonly Fixture[] = [
    {
        rule: 'I-19',
        breaks: 'a product file that imports the emulator by its name',
        patch: { 'core/engine/host/host.ts': "import { State } from '@spwn/emulate';\n" },
        says: [`core/engine/host/host.ts: imports @spwn/emulate: ${proofs}`],
    },
    {
        rule: 'I-19',
        breaks: 'a product file that imports a file of the emulator by its path',
        patch: { 'extensions/storage/extension.ts': "import '../../emulate/src/state.ts';\n" },
        says: [`extensions/storage/extension.ts: imports ../../emulate/src/state.ts: ${proofs}`],
    },
];

export const fixturesI20: readonly Fixture[] = [
    {
        rule: 'I-20',
        breaks: "an extension's proof that reaches into the emulator's source by a path",
        patch: {
            'extensions/accounts/__tests__/accounts.test.ts':
                "import { test } from 'bun:test';\nimport { State } from '../../../emulate/src/state.ts';\n",
        },
        says: [`extensions/accounts/__tests__/accounts.test.ts: imports ../../../emulate/src/state.ts: ${api}`],
    },
    {
        rule: 'I-20',
        breaks: "an extension's proof that names a subpath the emulator does not export",
        patch: {
            'extensions/accounts/__tests__/accounts.test.ts':
                "import { test } from 'bun:test';\nimport { State } from '@spwn/emulate/src/state.ts';\n",
        },
        says: [`extensions/accounts/__tests__/accounts.test.ts: imports @spwn/emulate/src/state.ts: ${api}`],
    },
];

export const fixturesI21: readonly Fixture[] = [
    {
        rule: 'I-21',
        breaks: 'the emulator that imports an extension',
        patch: { 'emulate/src/state.ts': "import '../../extensions/accounts/extension.ts';\n" },
        says: [`emulate/src/state.ts: imports ../../extensions/accounts/extension.ts: ${alone}`],
    },
    {
        rule: 'I-21',
        breaks: 'the emulator that imports a brick of the product',
        patch: { 'emulate/src/state.ts': "import '@spwn/core/kernel/call';\n" },
        says: [`emulate/src/state.ts: imports @spwn/core/kernel/call: ${alone}`],
    },
    {
        rule: 'I-21',
        breaks: "the emulator's own test that imports a brick of the product",
        patch: {
            'emulate/specs/state.test.ts':
                "import { test } from 'bun:test';\nimport '@spwn/core/kernel/call';\n",
        },
        says: [`emulate/specs/state.test.ts: imports @spwn/core/kernel/call: ${alone}`],
    },
];
