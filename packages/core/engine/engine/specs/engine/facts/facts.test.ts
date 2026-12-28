import { example } from '@spwn/extensions/example';

import { adapted, chainOf, on } from '../../../../../extension/adapter.ts';
import { defineCall } from '../../../../../extension/bind.ts';
import { machineSpace } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { refillable } from '../../../../../kernel/record/record.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { awake } from '../../../__tests__/engine/opened.ts';
import { over } from '../../../composition.ts';
import { notHere } from '../../../contract/facts.ts';
import { asked, askedOfAMac, factsOf, Known, store } from '../../../internal/application/facts.ts';

// value: what a work was refused with, empty when it was not.
async function refusedOf(work: () => Promise<void>): Promise<string> {
    try {
        await work();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: an extension whose one part is placed on `written`, and whose one call, `<name>.read`, answers that it ran.
function placedOn(name: string, written: string): Extension {
    return {
        adapters: [adapted('reading', [on(written)])],
        calls: [
            defineCall({
                command: { on: 'machine', refuses: [] },
                declaration: {
                    answers: wire.document('', { ran: wire.bool() }),
                    errors: [],
                    example: `${name} read --on dev`,
                    fresh: { after: [], most: 60 },
                    inputs: {},
                    mark: 'reads',
                    name: `${name}.read`,
                    summary: 'Say that it ran.',
                },
                run: async () => await Promise.resolve({ ran: true }),
            }),
        ],
        name,
        space: machineSpace,
        summary: 'A part of the proofs placed on one system.',
    };
}

// value: what real machines answer the one command.
const ubuntu = [
    'Linux',
    'aarch64',
    'PRETTY_NAME="Ubuntu 24.04.1 LTS"',
    'NAME="Ubuntu"',
    'VERSION_ID="24.04"',
    'ID=ubuntu',
    'ID_LIKE=debian',
    '',
].join('\n');
const debian = [
    'Linux',
    'aarch64',
    'PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"',
    'VERSION_ID="12"',
    'ID=debian',
    '',
].join('\n');
const fedora = ['Linux', 'x86_64', 'NAME="Fedora Linux"', 'VERSION_ID=41', 'ID=fedora', ''].join(
    '\n',
);
const rocky = [
    'Linux',
    'aarch64',
    'ID="rocky"',
    'ID_LIKE="rhel centos fedora"',
    'VERSION_ID="9.4"',
    '',
].join('\n');
const bare = ['Linux', 'aarch64', ''].join('\n');
const mac = [
    'Darwin',
    'arm64',
    'ProductName:\t\tmacOS',
    'ProductVersion:\t\t26.1',
    'BuildVersion:\t\t25B78',
    '',
].join('\n');

describe('facts', () => {
    test('a machine says what it is in the one answer, and its chain follows from it alone', () => {
        // Given - the answers of Ubuntu 24.04, Debian 12, Fedora, Rocky, a Linux with no distribution, and macOS 26

        // When - each is read, as a guest, and This Mac as the host
        const read = [ubuntu, debian, fedora, rocky, bare].map((answer) =>
            factsOf('guest', answer, ''),
        );
        const host = factsOf('host', mac, '');

        // Then - each says its system, distribution, likeness, version and architecture, and its chain
        expect([...read, host].map((facts) => [facts, chainOf(facts)])).toStrictEqual([
            [
                {
                    arch: 'aarch64',
                    distro: 'ubuntu',
                    like: ['debian'],
                    role: 'guest',
                    system: 'linux',
                    version: '24.04',
                },
                ['ubuntu', 'debian', 'linux', 'unix', 'any'],
            ],
            [
                {
                    arch: 'aarch64',
                    distro: 'debian',
                    like: [],
                    role: 'guest',
                    system: 'linux',
                    version: '12',
                },
                ['debian', 'linux', 'unix', 'any'],
            ],
            [
                {
                    arch: 'x86_64',
                    distro: 'fedora',
                    like: [],
                    role: 'guest',
                    system: 'linux',
                    version: '41',
                },
                ['fedora', 'linux', 'unix', 'any'],
            ],
            [
                {
                    arch: 'aarch64',
                    distro: 'rocky',
                    like: ['rhel', 'centos', 'fedora'],
                    role: 'guest',
                    system: 'linux',
                    version: '9.4',
                },
                ['rocky', 'rhel', 'centos', 'fedora', 'linux', 'unix', 'any'],
            ],
            [
                {
                    arch: 'aarch64',
                    distro: '',
                    like: [],
                    role: 'guest',
                    system: 'linux',
                    version: '',
                },
                ['linux', 'unix', 'any'],
            ],
            [
                {
                    arch: 'arm64',
                    distro: 'macos',
                    like: [],
                    role: 'host',
                    system: 'macos',
                    version: '26.1',
                },
                ['macos', 'unix', 'any'],
            ],
        ]);
    });

    test('a machine is asked once per start, keeps what it said while it cannot answer, and says its record when never read', async () => {
        // Given - a Debian guest that answers until it stops, and a guest that never answers, recorded as Linux
        const ran: string[] = [];
        let answering = true;
        const known = new Known({
            recorded: async (_context, machine) =>
                await Promise.resolve(machine === 'lab' ? 'linux' : ''),
            run: async (_context, machine, command) => {
                ran.push(`${machine}: ${command.join(' ')}`);
                if (!answering || machine === 'lab') {
                    throw new Error('the machine does not answer');
                }
                return await Promise.resolve({ exit: 0, output: debian });
            },
            shelf: inProcess,
        });
        const shelf = inProcess();
        const kept = new Known({
            recorded: async () => await Promise.resolve(''),
            run: async () => {
                if (!answering) {
                    throw new Error('the machine does not answer');
                }
                return await Promise.resolve({ exit: 0, output: debian });
            },
            shelf: () => shelf,
        });

        // When - dev is asked twice, stopped, asked again while it does not answer; lab is asked; This Mac is held
        const first = await known.of(background(), 'dev');
        await known.of(background(), 'dev');
        await kept.of(background(), 'dev');
        known.stopped('dev');
        kept.stopped('dev');
        answering = false;
        const afterStop = await kept.of(background(), 'dev');
        const never = await known.of(background(), 'lab');

        // Then - dev ran the one command once while it ran; it keeps its row stopped; lab says its record's system
        expect(ran.filter((line) => line.startsWith('dev:'))).toStrictEqual([
            `dev: ${asked.join(' ')}`,
        ]);
        expect([first.distro, afterStop.distro, afterStop.role]).toStrictEqual([
            'debian',
            'debian',
            'guest',
        ]);
        expect([never.system, never.distro, known.held(thisMac).role]).toStrictEqual([
            'linux',
            '',
            'host',
        ]);
    });

    // invariant: a guest that does not answer within its time has its command stopped, and says the system its record
    // holds, never waits on, never no system: a Mac at its login window answers nothing.
    test('a guest that answers nothing in its time is stopped, and every part is handed the system its record holds', async () => {
        // Given - a Mac guest whose command never ends until it is stopped, recorded as a Mac, given 20 ms to answer
        const stopped: boolean[] = [];
        const known = new Known({
            recorded: async () => await Promise.resolve('macos'),
            run: async (context) =>
                await new Promise((_resolve, reject) => {
                    context.signal.addEventListener('abort', () => {
                        stopped.push(true);
                        reject(new Error('stopped'));
                    });
                }),
            shelf: inProcess,
            within: 20,
        });

        // When - a part that adapts reads it, and one that does not is handed what it is
        const read = await known.of(background(), 'mac');
        const handed = await known.seen(background(), 'mac', false);

        // Then - its command was stopped, and both say its record's system, never none
        expect([stopped, read.system, handed.system]).toStrictEqual([[true], 'macos', 'macos']);
    });

    test('what a machine says is kept under its creation, so a machine made again under its name reads none of it', async () => {
        // Given - a Debian guest `dev` made at 09:00, then made again at 10:00 and silent, each read by a new engine
        const context = background();
        const shelf = inProcess();
        let creation = 'dev@20261207T090000Z';
        let answering = true;
        const engine = (): Known =>
            new Known({
                creation: async () => await Promise.resolve(creation),
                recorded: async () => await Promise.resolve('linux'),
                run: async () => {
                    if (!answering) {
                        throw new Error('the machine does not answer');
                    }
                    return await Promise.resolve({ exit: 0, output: debian });
                },
                shelf: () => shelf,
            });

        // When - the first is asked, then the one made again
        await engine().of(context, 'dev');
        creation = 'dev@20261207T100000Z';
        answering = false;
        const again = await engine().of(context, 'dev');
        const rows = await shelf.all(context);

        // Then - the row is the first creation's, and the one made again says its record alone
        expect([rows.map((row) => `${row.store} ${row.key}`), again.distro]).toStrictEqual([
            ['engine.facts dev@20261207T090000Z'],
            '',
        ]);
    });

    test('what the machines say is kept in a store a reset empties, since each is asked again', () => {
        // Given - the store the engine keeps what each machine said in

        // When - its name and what a reset does to it are read

        // Then - it is `engine.facts`, and a reset empties it with the other stores filled again
        expect([store.name, store.keeping]).toStrictEqual(['engine.facts', refillable]);
    });

    test('the Mac the engine runs on is asked by three pinned reads, each its argv alone, and says what a Mac is', async () => {
        // Given - This Mac, which answers its kernel, its architecture and its version, one read each
        const ran: string[] = [];
        const answers = new Map([
            ['uname -s', 'Darwin\n'],
            ['uname -m', 'arm64\n'],
            ['sw_vers -productVersion', '26.1\n'],
        ]);
        const known = new Known({
            recorded: async () => await Promise.resolve(''),
            run: async (_context, machine, command) => {
                ran.push(`${machine}: ${command.join(' ')}`);
                return await Promise.resolve({
                    exit: 0,
                    output: answers.get(command.join(' ')) ?? '',
                });
            },
            shelf: inProcess,
        });

        // When - This Mac is asked what it is
        const host = await known.of(background(), thisMac);

        // Then - it ran the three reads and no shell, and says macOS 26.1 on arm64, the host
        expect([ran, host]).toStrictEqual([
            askedOfAMac.map((read) => `${thisMac}: ${read.join(' ')}`),
            {
                arch: 'arm64',
                distro: 'macos',
                like: [],
                role: 'host',
                system: 'macos',
                version: '26.1',
            },
        ]);
    });

    test('a call of an extension named for a machine it does not apply to is refused before its handler runs', async () => {
        // Given - `dev`, a Debian guest; one extension placed on macOS, one placed on Debian, each a call that runs
        const ran: string[] = [];
        const core = over(
            { started: { pid: 0, since: '', socket: '' } },
            {
                fleet: () => ({
                    locate: async (_context, machine) => await Promise.resolve(machine),
                    names: async () => await Promise.resolve(['dev']),
                    run: async () => await Promise.resolve({ exit: 0, output: debian }),
                }),
            },
            example(),
            placedOn('macs', 'macos'),
            placedOn('debians', 'debian'),
        );
        await awake(core);

        // When - each call is asked of `dev`
        const told = [];
        for (const name of ['macs.read', 'debians.read']) {
            const call = core.calls.find((one) => one.meta().name === name);
            told.push(
                await refusedOf(async () => {
                    await call?.invoke(background(), '{"machine":"dev"}');
                    ran.push(name);
                }),
            );
        }

        // When - a page watches the macOS one
        const [context, cancel] = withCancel(background());
        const lines: string[] = [];
        const want = [JSON.stringify({ call: 'macs.read', input: { machine: 'dev' } })];
        const watch = core.calls.find((one) => one.meta().name === 'facts.watch');
        const watched = watch?.invoke(context, JSON.stringify({ want }), (line) => {
            lines.push(JSON.stringify(line));
            cancel();
        });
        await watched?.catch(() => undefined);

        // Then - it is told by its code, as the call is
        expect(lines.join('\n')).toContain(`"code":"${notHere.code}"`);

        // Then - the macOS one is refused in the engine's words and never ran; the Debian one ran
        expect([
            told[0]?.startsWith(`${notHere.code}: macs on dev`),
            told[1],
            ran.length,
        ]).toStrictEqual([true, '', 1]);
    });
});
