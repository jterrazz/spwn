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

const loader =
    'the package data has one loader, emulate/specs/__setup__/data.ts, which a proof imports as @spwn/emulate/data: a folder built from it by hand can attest or declare what no real run did';

export const fixturesI28: readonly Fixture[] = [
    {
        rule: 'I-28',
        breaks: "a proof that adds a row of its own to the package's data",
        patch: {
            'emulate/specs/emulator/forged.test.ts':
                "import { packageData } from '@spwn/emulate/data';\nconst data = packageData();\nexport const forged = { files: { ...data.files, 'attested/macos.yaml': 'row' }, path: data.path };\n",
        },
        says: [`emulate/specs/emulator/forged.test.ts: line 3 spreads the package's data: ${loader}`],
    },
    {
        rule: 'I-28',
        breaks: "a proof that adds a stand-in to the package's declared.txt",
        patch: {
            'specs/port/declared.test.ts':
                "import { packageData } from '@spwn/emulate/data';\nconst { files } = packageData();\nexport const forged = { files: { ...files, 'declared.txt': 'zzprobe\\n' }, path: 'in memory' };\n",
        },
        says: [`specs/port/declared.test.ts: line 3 spreads the package's data: ${loader}`],
    },
    {
        rule: 'I-28',
        breaks: 'a proof that reads specs/systems by its own path',
        patch: {
            'specs/port/reads.test.ts': "const systems = join(root, 'specs/systems');\n",
        },
        says: [`specs/port/reads.test.ts: line 1 names specs/systems: ${loader}`],
    },
    {
        rule: 'I-28',
        breaks: 'a proof that seals a folder of its own',
        patch: {
            'specs/port/seals.test.ts':
                "import { seal } from '../../emulate/src/data.ts';\nexport const forged = seal({ 'declared.txt': 'zzprobe\\n' }, 'in memory');\n",
        },
        says: [`specs/port/seals.test.ts: line 2 calls seal: ${loader}`],
    },
    {
        rule: 'I-28',
        breaks: "a proof outside the emulator's own tests that writes a sealed folder in memory",
        patch: {
            'specs/port/memory.test.ts':
                "import { inMemory } from '@spwn/emulate/data';\nexport const forged = inMemory({ 'declared.txt': 'zzprobe\\n' }, 'in memory');\n",
        },
        says: [`specs/port/memory.test.ts: line 2 calls inMemory: ${loader}`],
    },
    {
        rule: 'I-28',
        breaks: 'a proof that joins the path of specs/systems from its parts',
        patch: {
            'emulate/specs/oracle/joins.test.ts': "const systems = join(root, 'specs', 'systems');\n",
        },
        says: [`emulate/specs/oracle/joins.test.ts: line 1 joins specs/systems: ${loader}`],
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
