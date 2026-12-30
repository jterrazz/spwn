import { settled } from '@spwn/test/double';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { extensions, releasing } from '../../../apps/engine/extensions.ts';
import { over } from '../../../packages/core/engine/engine/composition.ts';
import type { Machinery } from '../../../packages/core/engine/engine/composition.ts';
import { createSystem, realKernel } from '../../../packages/core/engine/system/composition.ts';
import { thisMac } from '../../../packages/core/extension/machine.ts';
import { Program } from '../../../packages/core/kernel/command/command.ts';
import { background } from '../../../packages/core/kernel/confirmation/context.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: what each machine of the proof says it is: a Mac, a guest of macOS, one of Ubuntu, and `dark`, whose record
// holds no system and which answers nothing.
const systems: Readonly<Record<string, string>> = { dark: '', dev: 'linux', xcode: 'macos' };
const says: Readonly<Record<string, string>> = {
    dev: 'Linux\naarch64\nID=ubuntu\nID_LIKE=debian\nVERSION_ID="24.04"\n',
    xcode: 'Darwin\narm64\n27.0\n',
};
const macSays: Readonly<Record<string, string>> = {
    'sw_vers -productVersion': '27.0\n',
    'uname -m': 'arm64\n',
    'uname -s': 'Darwin\n',
};

const machinery: Machinery = {
    fleet: () => ({
        listed: async () => await Promise.resolve([thisMac, ...Object.keys(systems)]),
        locate: async (_context, name) => await Promise.resolve(name),
        names: async () => await Promise.resolve(Object.keys(systems)),
        run: async (_context, machine, command) => {
            const output = machine === thisMac ? macSays[command.join(' ')] : says[machine];
            return await (output === undefined
                ? Promise.reject(new Error(`${machine} does not answer`))
                : Promise.resolve({ exit: 0, output }));
        },
        system: async (_context, machine) => await Promise.resolve(systems[machine] ?? ''),
    }),
};

const made: string[] = [];
const closing: (() => Promise<void>)[] = [];

afterEach(settled);

async function released(): Promise<void> {
    for (const close of closing.splice(0)) {
        await close();
    }
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
}

type Run = (...args: readonly string[]) => Promise<string>;

// value: the engine over the seven extensions the program lists, asked as the command line asks it.
async function composed(): Promise<Run> {
    const core = over(
        { releasing, started: { pid: 0, since: '', socket: '' } },
        machinery,
        ...extensions,
    );
    const temporary = realpathSync(tmpdir());
    const scratch = mkdtempSync(join(temporary, 'standings-'));
    made.push(scratch);
    const state = join(scratch, 'state');
    const told = await createSystem(kernel).opened(state, scratch);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    const folder = await told.local.held(state);
    if (typeof folder === 'string') {
        throw new TypeError(folder);
    }
    closing.push(await core.remember(folder, told.local.uid));
    const program = new Program({ calls: core.calls, name: 'spwn' });
    return async (...args) => {
        const [exit, answered, refused] = await program.told(background(), args);
        return exit === 0 ? answered : refused;
    };
}

const row = /\{(?:"from":"(?<from>\w+)",)?"name":"(?<name>\w+)"[^{}]*?"state":"(?<state>\w+)"/gu;

// value: how each extension stands on a machine, and what decided it.
async function standing(run: Run, machine: string): Promise<string> {
    const said = await run('extensions', 'state', '--machine', machine);
    return [...said.matchAll(row)]
        .map(({ groups }) => `${groups?.name ?? ''} ${groups?.state ?? ''} ${groups?.from ?? '-'}`)
        .join(', ');
}

const machines = [thisMac, 'xcode', 'dev', 'dark'];

// value: how the seven stand on each kind of machine with no choice made, as `adapters.txt` and the defaults say.
const base = 'ports on default, servers off default, storage';
const onMac = `accounts on default, activity on default, awake on default, automations on default, ${base}`;
const onMacos = `accounts on default, activity on default, awake absent -, automations on default, ${base}`;
const onLinux = `accounts on default, activity on default, awake absent -, automations absent -, ${base}`;
const onDark = `accounts on default, activity on default, awake absent -, automations unread -, ${base}`;
const stands = [onMac, onMacos, onLinux, onDark];

describe('standings', () => {
    afterEach(released);

    test('each extension of the program is told on a Mac, a guest of macOS, one of Ubuntu and a machine that says nothing', async () => {
        // Given - the seven extensions, no choice made
        const run = await composed();
        const before = await Promise.all(machines.map(async (one) => await standing(run, one)));

        // When - storage is turned off for every machine
        await run('extensions', 'off', 'storage', '--all');
        const after = await Promise.all(machines.map(async (one) => await standing(run, one)));

        // Then - each stands as its adapters and the default say, and storage alone follows the choice
        expect(before).toStrictEqual(stands.map((one) => `${one} on default`));
        expect(after).toStrictEqual(stands.map((one) => `${one} off all`));
    });

    test('an extension that depends on a system nobody knows is not read, with why, and never told absent; the role alone rules one out', async () => {
        // Given - the machine dark, which answers nothing and whose record names no system
        const run = await composed();

        // When - its state is read, then automations and awake are planned off for every machine
        const state = await run('extensions', 'state', '--machine', 'dark');
        const automations = await run('extensions', 'off', 'automations', '--all', '--plan');
        const awake = await run('extensions', 'off', 'awake', '--all', '--plan');

        // Then - automations says why it is not known, there and in the plan; awake, of a host alone, is absent
        const why = 'dark has not said which system it runs, and its record names none';
        expect(state).toContain(`"name":"automations","says":"${why}`);
        expect(automations).toContain(`dark: unread, ${why}`);
        expect(automations).toContain('dev: absent, it does not run on that kind of machine');
        expect(awake).toContain('dark: absent, it does not run on that kind of machine');
    });
});
