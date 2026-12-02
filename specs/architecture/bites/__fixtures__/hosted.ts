import type { Fixture } from '../../__setup__/bites.ts';

const why =
    "a proof that composes an emulated machine awaits the machine alone: the machine's time jumps once the job queue drains, so host I/O and a host timer go through machine.hosted, which refuses a jump while they are in flight";

const machine = "import { createMachine, ubuntu } from '@spwn/emulate';\n";
const proofFile = 'emulate/specs/emulator/kernel/slept.test.ts';
const composing = 'emulate/specs/emulator/kernel/__setup__/made.ts';

export const fixturesI31: readonly Fixture[] = [
    {
        rule: 'I-31',
        breaks: 'a proof that composes a machine and sleeps on the host',
        patch: {
            [proofFile]: `${machine}export const machine = createMachine(ubuntu, {});\nawait Bun.sleep(10);\n`,
        },
        says: [`${proofFile}: line 3 says Bun.sleep: ${why}`],
    },
    {
        rule: 'I-31',
        breaks: 'a proof that waits on a host timer, its machine composed by a file of setup it imports',
        patch: {
            [composing]: `${machine}export const made = createMachine(ubuntu, {});\n`,
            [proofFile]:
                "import { made } from './__setup__/made.ts';\nexport const kept = made;\nawait new Promise((resolve) => setTimeout(resolve, 10));\n",
        },
        says: [`${proofFile}: line 3 says setTimeout: ${why}`],
    },
    {
        rule: 'I-31',
        breaks: 'a proof that composes a machine and reads a file of the host that waits',
        patch: {
            [proofFile]: `${machine}import { readFile } from 'node:fs/promises';\nimport * as fs from 'node:fs';\nexport const machine = createMachine(ubuntu, {});\nexport const read = await readFile('/etc/hosts');\nfs.readFile('/etc/hosts', () => undefined);\nexport const kept = fs.readFileSync('/etc/hosts');\n`,
        },
        says: [
            `${proofFile}: line 5 says readFile: ${why}`,
            `${proofFile}: line 6 says fs.readFile: ${why}`,
        ],
    },
    {
        rule: 'I-31',
        breaks: 'a proof that composes a machine and fetches, or reads a file of Bun',
        patch: {
            [proofFile]: `${machine}export const machine = createMachine(ubuntu, {});\nexport const page = await fetch('http://localhost');\nexport const text = await Bun.file('/etc/hosts').text();\n`,
        },
        says: [
            `${proofFile}: line 3 says fetch: ${why}`,
            `${proofFile}: line 4 says Bun.file: ${why}`,
        ],
    },
];

// value: a proof that hands its host I/O to the machine, and one that composes none: the rule says nothing of either.
export const hostedKept: Readonly<Record<string, string>> = {
    [proofFile]: `${machine}export const machine = createMachine(ubuntu, {});\nexport const text = await machine.hosted(Bun.file('/etc/hosts').text());\nawait machine.hosted(Bun.sleep(10));\n`,
    'emulate/specs/emulator/kernel/alone.test.ts': 'await Bun.sleep(10);\n',
};
