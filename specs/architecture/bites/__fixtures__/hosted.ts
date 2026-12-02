import type { Fixture } from '../../__setup__/bites.ts';

const why =
    "a proof that composes an emulated machine awaits only what the machine, its kernel or machine.hosted hands it: the machine's time jumps once the job queue drains, so anything else it awaits may let the time move under it";

const machine = "import { composeMachine, ubuntu } from '@spwn/test/double';\n";
const composed = 'export const machine = composeMachine(ubuntu, {});\n';
const proofFile = 'packages/test/specs/emulator/kernel/slept.test.ts';
const composing = 'packages/test/specs/emulator/kernel/__setup__/made.ts';

function awaiting(breaks: string, lines: string, says: readonly [number, string][]): Fixture {
    return {
        breaks,
        patch: { [proofFile]: `${machine}${composed}${lines}` },
        rule: 'I-31',
        says: says.map(([line, what]) => `${proofFile}: line ${String(line)} ${what}: ${why}`),
    };
}

const declared = 'packages/test/specs/emulator/kernel/held.specification.ts';
const declaring =
    "import { specification } from '@spwn/test/specification';\nimport { ubuntu } from '@spwn/test/systems';\nexport const { cleanup, integration } = specification.integration({ services: { machine: ubuntu.compose() } });\n";
const chained = 'packages/test/specs/emulator/kernel/slept/slept.spec.ts';

export const fixturesI31: readonly Fixture[] = [
    {
        breaks: 'a spec whose chain, on a specification that composes a machine, sleeps on the host in its act',
        patch: {
            [chained]:
                "import { integration } from '../held.specification.ts';\nexport const slept = await integration.call(async () => {\n    await Bun.sleep(1);\n});\n",
            [declared]: declaring,
        },
        rule: 'I-31',
        says: [`${chained}: line 3 awaits Bun.sleep(1): ${why}`],
    },
    {
        breaks: "a spec whose chain, on a specification that composes a machine by its file's path, reads a file of the host in its act",
        patch: {
            [chained]:
                "import { integration } from '../held.specification.ts';\nexport const read = await integration.call(async ({ machine }) => [machine, await Bun.file('/etc/hosts').text()]);\n",
            [declared]:
                "import { ubuntu } from '../../../double/src/services.ts';\nimport { specification } from '../../../specification/specification.ts';\nexport const { cleanup, integration } = specification.integration({ services: { machine: ubuntu.compose() } });\n",
        },
        rule: 'I-31',
        says: [`${chained}: line 2 awaits Bun.file('/etc/hosts').text(): ${why}`],
    },
    {
        breaks: 'a spec whose chain is handed a named act that sleeps on the host',
        patch: {
            [chained]:
                "import { integration } from '../held.specification.ts';\nasync function act() {\n    await Bun.sleep(1);\n}\nexport const slept = await integration.call(act);\n",
            [declared]: declaring,
        },
        rule: 'I-31',
        says: [`${chained}: line 5 hands on act, which waits on what the machine does not hand: ${why}`],
    },
    {
        breaks: 'a spec whose chain is handed an act that is a member of a record, and sleeps on the host',
        patch: {
            [chained]:
                "import { integration } from '../held.specification.ts';\nconst acts = {\n    async act() {\n        await Bun.sleep(1);\n    },\n};\nexport const slept = await integration.call(acts.act);\n",
            [declared]: declaring,
        },
        rule: 'I-31',
        says: [`${chained}: line 7 hands on acts.act, which waits on what the machine does not hand: ${why}`],
    },
    awaiting('a proof that composes a machine and sleeps on the host','await Bun.sleep(10);\n', [
        [3, 'awaits Bun.sleep(10)'],
    ]),
    {
        breaks: 'a proof that waits on a host timer, its machine composed by a file of setup it imports',
        patch: {
            [composing]: `${machine}export const made = composeMachine(ubuntu, {});\n`,
            [proofFile]:
                "import { made } from './__setup__/made.ts';\nexport const kept = await made.hosted(Bun.sleep(1));\nawait new Promise((resolve) => setTimeout(resolve, 10));\n",
        },
        rule: 'I-31',
        says: [
            `${proofFile}: line 3 awaits new Promise((resolve) => setTimeout(resolve, 10)): ${why}`,
        ],
    },
    awaiting(
        'a proof that composes a machine and reads a file of the host that waits',
        "import { readFile } from 'node:fs/promises';\nexport const read = await readFile('/etc/hosts');\n",
        [[4, "awaits readFile('/etc/hosts')"]],
    ),
    awaiting(
        'a proof that composes a machine and fetches, or reads a file of Bun',
        "export const page = await fetch('http://localhost');\nexport const text = await Bun.file('/etc/hosts').text();\n",
        [
            [3, "awaits fetch('http://localhost')"],
            [4, "awaits Bun.file('/etc/hosts').text()"],
        ],
    ),
    awaiting(
        'a proof that sleeps on the timers of node under another name',
        "import { setTimeout as pause } from 'node:timers/promises';\nawait pause(10);\n",
        [[4, 'awaits pause(10)']],
    ),
    awaiting(
        "a proof that waits on the host's timer reached through globalThis",
        'const later = globalThis.setTimeout;\nawait new Promise((resolve) => later(resolve, 10));\n',
        [[4, 'awaits new Promise((resolve) => later(resolve, 10))']],
    ),
    awaiting(
        "a proof that waits for a turn of the host's event loop",
        'await new Promise(setImmediate);\n',
        [[3, 'awaits new Promise(setImmediate)']],
    ),
    awaiting(
        'a proof that waits for a program of the host to end',
        "const child = Bun.spawn(['true']);\nawait child.exited;\n",
        [[4, 'awaits child.exited']],
    ),
    awaiting(
        "a proof that runs the host's shell",
        'await Bun.$`true`;\n',
        [[3, 'awaits Bun.$`true`']],
    ),
    awaiting(
        'a proof that runs a program of the host by child_process',
        "import { exec } from 'node:child_process';\nimport { promisify } from 'node:util';\nconst run = promisify(exec);\nawait run('true');\n",
        [[6, "awaits run('true')"]],
    ),
    awaiting(
        "a proof that waits on the host's digest",
        "const { subtle } = crypto;\nawait subtle.digest('SHA-256', new Uint8Array(1));\n",
        [[4, "awaits subtle.digest('SHA-256', new Uint8Array(1))"]],
    ),
    awaiting(
        'a proof that loads the files of the host by a dynamic import',
        "const files = await import('node:fs/promises');\nawait files.readFile('/etc/hosts');\n",
        [
            [3, "awaits import('node:fs/promises')"],
            [4, "awaits files.readFile('/etc/hosts')"],
        ],
    ),
    awaiting(
        'a proof that sleeps on the host through a name given to Bun',
        'const B = Bun;\nawait B.sleep(10);\n',
        [[4, 'awaits B.sleep(10)']],
    ),
    awaiting(
        "a proof whose helper hands back the host's sleep, and one handed to the runner",
        'async function rest(ms: number): Promise<void> {\n    await machine.hosted(Bun.sleep(ms));\n    return Bun.sleep(ms);\n}\nasync function idle(): Promise<void> {\n    await Bun.sleep(1);\n}\nawait rest(10);\nafterEach(idle);\n',
        [
            [10, 'awaits rest(10)'],
            [11, 'hands on idle, which waits on what the machine does not hand'],
        ],
    ),
];

// value: a proof that hands its host I/O to the machine, one that follows the machine's values through names, helpers,
// callbacks and joins, one that composes none, and a spec on a specification that awaits its chain and the host
// outside the chain's act: the rule says nothing of any.
export const hostedKept: Readonly<Record<string, string>> = {
    [declared]: declaring,
    [chained]:
        "import { integration } from '../held.specification.ts';\nawait Bun.sleep(1);\nexport const ended = await integration.call(({ machine }) => machine);\n",
    [proofFile]: `${machine}${composed}export const text = await machine.hosted(Bun.file('/etc/hosts').text());\nawait machine.hosted(Bun.sleep(10));\n`,
    'packages/test/specs/emulator/kernel/alone.test.ts': 'await Bun.sleep(10);\n',
    'packages/test/specs/emulator/kernel/followed.test.ts': `${machine}const systems = [{ name: 'linux', system: ubuntu }] as const;\nasync function started(at: (typeof systems)[number]) {\n    const made = composeMachine(at.system, {});\n    const { clock } = made.process({ gid: 20, uid: 501, umask: 0o022 });\n    await clock.timer(clock.now() + 10);\n    return { clock, made };\n}\ntest.each(systems)('%s', async (at) => {\n    const { clock, made } = await started(at);\n    let now = clock.now();\n    now = await Promise.all([clock.timer(now + 1), made.hosted(Bun.sleep(1))]).then(() => clock.now());\n    await expect(made.hosted(Promise.reject(new Error(String(now))))).rejects.toThrow('1');\n});\n`,
};
