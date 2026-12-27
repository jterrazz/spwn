import type { Fixture } from '../../__setup__/bites.ts';

const proofs = "the emulator is a proof's, and a product file never imports it";

const api = 'the emulator is reached through its public API, @spwn/test/double';

const alone = 'the emulator imports no extension and nothing of the product';

export const fixturesI19: readonly Fixture[] = [
    {
        rule: 'I-19',
        breaks: 'a product file that imports the emulator by its name',
        patch: { 'packages/core/engine/host/host.ts': "import { State } from '@spwn/test/double';\n" },
        says: [`packages/core/engine/host/host.ts: imports @spwn/test/double: ${proofs}`],
    },
    {
        rule: 'I-19',
        breaks: 'a product file that imports a file of the emulator by its path',
        patch: { 'packages/extensions/machines/storage/extension.ts': "import '../../../test/double/src/state.ts';\n" },
        says: [`packages/extensions/machines/storage/extension.ts: imports ../../../test/double/src/state.ts: ${proofs}`],
    },
];

export const fixturesI20: readonly Fixture[] = [
    {
        rule: 'I-20',
        breaks: "an extension's proof that reaches into the emulator's source by a path",
        patch: {
            'packages/extensions/machines/accounts/__tests__/accounts.test.ts':
                "import { test } from 'bun:test';\nimport { State } from '../../../../test/double/src/state.ts';\n",
        },
        says: [`packages/extensions/machines/accounts/__tests__/accounts.test.ts: imports ../../../../test/double/src/state.ts: ${api}`],
    },
    {
        rule: 'I-20',
        breaks: "an extension's proof that names a subpath the emulator does not export",
        patch: {
            'packages/extensions/machines/accounts/__tests__/accounts.test.ts':
                "import { test } from 'bun:test';\nimport { State } from '@spwn/test/double/src/state.ts';\n",
        },
        says: [`packages/extensions/machines/accounts/__tests__/accounts.test.ts: imports @spwn/test/double/src/state.ts: ${api}`],
    },
];

const loader =
    'the package data has one loader, packages/test/case/own.ts, which a proof imports as @spwn/test/data: a folder built from it by hand can attest or declare what no real run did';

export const fixturesI28: readonly Fixture[] = [
    {
        rule: 'I-28',
        breaks: "a proof that adds a row of its own to the package's data",
        patch: {
            'packages/test/specs/emulator/forged.test.ts':
                "import { packageData } from '@spwn/test/data';\nconst data = packageData();\nexport const forged = { files: { ...data.files, 'attested/macos.yaml': 'row' }, path: data.path };\n",
        },
        says: [`packages/test/specs/emulator/forged.test.ts: line 3 spreads the package's data: ${loader}`],
    },
    {
        rule: 'I-28',
        breaks: "a proof that adds a stand-in to the package's declared.txt",
        patch: {
            'specs/port/declared.test.ts':
                "import { packageData } from '@spwn/test/data';\nconst { files } = packageData();\nexport const forged = { files: { ...files, 'declared.txt': 'zzprobe\\n' }, path: 'in memory' };\n",
        },
        says: [`specs/port/declared.test.ts: line 3 spreads the package's data: ${loader}`],
    },
    {
        rule: 'I-28',
        breaks: 'a proof that reads packages/test/systems by its own path',
        patch: {
            'specs/port/reads.test.ts': "const systems = join(root, 'packages/test/systems');\n",
        },
        says: [`specs/port/reads.test.ts: line 1 names packages/test/systems: ${loader}`],
    },
    {
        rule: 'I-28',
        breaks: 'a proof that aliases the function that writes the package data in memory',
        patch: {
            'specs/port/alias.test.ts':
                "import { memoryPackageData as written } from '../../packages/test/double/src/data.ts';\nexport const forged = written({}, 'in memory');\n",
        },
        says: [`specs/port/alias.test.ts: line 1 names memoryPackageData: ${loader}`],
    },
    {
        rule: 'I-28',
        breaks: 'a proof that reaches the function that writes the package data in memory through a namespace',
        patch: {
            'specs/port/namespace.test.ts':
                "import * as data from '../../packages/test/double/src/data.ts';\nexport const forged = data.memoryPackageData({}, 'in memory');\n",
        },
        says: [`specs/port/namespace.test.ts: line 2 names memoryPackageData: ${loader}`],
    },
    {
        rule: 'I-28',
        breaks: 'a proof of the emulator outside its tests of strictness that writes the package data in memory',
        patch: {
            'packages/test/specs/oracle/memory.test.ts':
                "const forged = await import('../../double/src/data.ts');\nexport const folder = forged['memoryPackageData']({}, 'in memory');\n",
        },
        says: [`packages/test/specs/oracle/memory.test.ts: line 2 names memoryPackageData: ${loader}`],
    },
    {
        rule: 'I-28',
        breaks: 'a proof that reads a folder as the package data by a path of its own',
        patch: {
            'specs/port/reads.test.ts':
                "import { readPackageData } from '../../packages/test/double/src/data.ts';\nexport const forged = readPackageData('here', 'in memory');\n",
        },
        says: [
            `specs/port/reads.test.ts: line 1 names readPackageData: ${loader}`,
            `specs/port/reads.test.ts: line 2 names readPackageData: ${loader}`,
        ],
    },
    {
        rule: 'I-28',
        breaks: 'a proof that joins the path of packages/test/systems from its parts',
        patch: {
            'packages/test/specs/oracle/joins.test.ts':
                "const systems = join(root, 'packages', 'test', 'systems');\n",
        },
        says: [
            `packages/test/specs/oracle/joins.test.ts: line 1 joins packages/test/systems: ${loader}`,
        ],
    },
    {
        rule: 'I-28',
        breaks: 'a proof that reaches packages/test/systems by a path relative to its own folder',
        patch: {
            'packages/test/specs/oracle/relative.test.ts':
                "const systems = join(import.meta.dir, '..', '..', 'systems');\n",
        },
        says: [
            `packages/test/specs/oracle/relative.test.ts: line 1 joins packages/test/systems: ${loader}`,
        ],
    },
    {
        rule: 'I-28',
        breaks: 'a file of the package that reads a folder under the data by a path relative to its own folder',
        patch: {
            'packages/test/case/reads.ts':
                "const cases = join(import.meta.dir, '..', 'systems', 'kernel', 'cases');\n",
        },
        says: [`packages/test/case/reads.ts: line 1 joins packages/test/systems: ${loader}`],
    },
];

export const fixturesI21: readonly Fixture[] = [
    {
        rule: 'I-21',
        breaks: 'the emulator that imports an extension',
        patch: { 'packages/test/double/src/state.ts': "import '../../../../packages/extensions/machines/accounts/extension.ts';\n" },
        says: [`packages/test/double/src/state.ts: imports ../../../../packages/extensions/machines/accounts/extension.ts: ${alone}`],
    },
    {
        rule: 'I-21',
        breaks: 'the emulator that imports a brick of the product',
        patch: { 'packages/test/double/src/state.ts': "import '@spwn/core/kernel/call';\n" },
        says: [`packages/test/double/src/state.ts: imports @spwn/core/kernel/call: ${alone}`],
    },
    {
        rule: 'I-21',
        breaks: "the emulator's own test that imports a brick of the product",
        patch: {
            'packages/test/specs/emulator/state.test.ts':
                "import { test } from 'bun:test';\nimport '@spwn/core/kernel/call';\n",
        },
        says: [`packages/test/specs/emulator/state.test.ts: imports @spwn/core/kernel/call: ${alone}`],
    },
];
