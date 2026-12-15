import { example } from '@spwn/extensions/example';

import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { FailureError, refused as refusedType } from '../../../../../kernel/failure/failure.ts';
import { Mode, unexpected } from '../../../../../kernel/failure/mode.ts';
import { marker } from '../../../../../kernel/secret/value.ts';
import { over } from '../../../composition.ts';
import type { Line, Log, Process, Spaces, World } from '../../../composition.ts';

const started = { pid: 41, since: '', socket: '' };

// value: a stop the machines refuse.
const released = new Mode({
    code: 'machines.kept',
    repair: 'stop it by what keeps it',
    type: refusedType,
    when: 'something else keeps this machine running',
});

// value: the engine held open, which records each end it was asked, and keeps each unless an end was asked before.
function ending(before = false): { readonly ends: boolean[]; readonly process: Process } {
    const ends: boolean[] = [];
    return {
        ends,
        process: {
            answers: () => true,
            end: (again) => {
                ends.push(again);
                return !before;
            },
            held: () => true,
        },
    };
}

// value: the failure a command was refused with, or none.
async function failureOf(
    world: Omit<World, 'started'>,
    spaces: Spaces,
    ...args: readonly string[]
): Promise<FailureError | undefined> {
    const core = over({ started, ...world }, spaces, example());
    try {
        await new Program({ calls: core.calls, name: 'spwn' }).answer(background(), args, () => {});
        return undefined;
    } catch (error) {
        return error instanceof FailureError ? error : undefined;
    }
}

// value: the machines, as a fleet that cannot list them gives them, counting each time it was asked.
function unlisted(said: unknown): { readonly asked: { count: number }; readonly spaces: Spaces } {
    const asked = { count: 0 };
    return {
        asked,
        spaces: {
            fleet: () => ({
                names: async () => {
                    asked.count += 1;
                    await Promise.resolve();
                    throw said;
                },
            }),
        },
    };
}

async function told(
    world: Omit<World, 'started'>,
    spaces: Spaces,
    ...args: readonly string[]
): Promise<readonly [number, string, string]> {
    const core = over({ started, ...world }, spaces, example());
    const [exit, answered, refused] = await new Program({ calls: core.calls, name: 'spwn' }).told(
        background(),
        args,
    );
    return [exit, answered.trim(), refused];
}

// value: every value of a field of that name an answer holds, in its order.
function fields(answered: string, name: string): readonly string[] {
    return [...answered.matchAll(new RegExp(`"${name}":"(?<value>[^"]*)"`, 'gu'))].map(
        (found) => found.groups?.value ?? '',
    );
}

// value: machines that stop each one but `db`, which ran not, and refuse to stop the one kept.
function stopping(kept: string): Spaces {
    return {
        fleet: () => ({
            names: async () => await Promise.resolve(['web', 'dev', 'db']),
            stop: async (_context, machine) => {
                await Promise.resolve();
                if (machine === kept) {
                    throw new FailureError(released, machine);
                }
                return machine !== 'db';
            },
        }),
    };
}

// value: a log that holds the lines it is handed, under the file it names.
function holding(lines: readonly Line[]): Log {
    return {
        file: () => '/state/logs/engine.log',
        read: async (_context, _follow, each) => {
            each(lines);
            await Promise.resolve();
        },
    };
}

describe('life', () => {
    test('testAQuitThatCannotNameTheMachinesItStopsRefuses', async () => {
        // Given - the engine held open over machines that cannot be listed
        const held = ending();
        const { spaces } = unlisted(new Error('tart: the machines could not be listed'));

        // When - it is asked to quit and stop its machines
        const [exit, , refused] = await told(
            { process: held.process },
            spaces,
            'engine',
            'quit',
            '--stop-machines',
            '--yes',
        );

        // Then - refused engine.machines-unread in what the fleet said, and the engine was not asked to end
        expect([
            exit !== 0,
            refused.startsWith('engine.machines-unread: machines: '),
            refused.includes('the machines could not be listed'),
            held.ends,
        ]).toStrictEqual([true, true, true, []]);
    });

    test('testAPlainQuitListsNoMachine', async () => {
        // Given - the engine held open over machines that cannot be listed
        const held = ending();
        const { asked, spaces } = unlisted(new Error('tart: the machines could not be listed'));

        // When - it is asked to quit
        const [exit, answered, refused] = await told(
            { process: held.process },
            spaces,
            'engine',
            'quit',
            '--yes',
        );

        // Then - it closes with no machine stopped, the fleet never asked, and the engine asked to end, not again
        expect([exit, answered, refused, asked.count, held.ends]).toStrictEqual([
            0,
            '{"stopped":[]}',
            '',
            0,
            [false],
        ]);
    });

    test('testTheDoctorSaysNoSecretTheFleetSaid', async () => {
        // Given - a token the program that runs the machines says, in a plain error and in a failure of its subject
        const token = `ghp_${'A1b2C3d4E5'.repeat(4)}`;
        const saids = [
            new Error(`tart: the registry refused ${token}`),
            new FailureError(unexpected, `the registry refused ${token}`),
            new FailureError(
                unexpected,
                `the registry refused ${token}`,
                new FailureError(unexpected, token, new Error(`tart: ${token}`)),
            ),
        ];

        // When - the doctor is asked of the engine held open over each
        const answers = await Promise.all(
            saids.map(async (said) => {
                const [, answered, refused] = await told(
                    { process: ending().process },
                    unlisted(said).spaces,
                    'engine',
                    'doctor',
                );
                return [
                    refused,
                    answered.includes('"check":"hypervisor"'),
                    answered.includes(token),
                    answered.includes(marker),
                ];
            }),
        );

        // Then - each says the hypervisor's finding, screened
        expect(answers).toStrictEqual([
            ['', true, false, true],
            ['', true, false, true],
            ['', true, false, true],
        ]);
    });

    test('a quit asked to stop the machines stops each that runs, sorted, and refuses on one whose stop is refused', async () => {
        // Given - three machines, one of them stopped already, then the same with one whose stop is refused
        const held = ending();

        // When - each is asked to quit and stop its machines
        const stopped = await told(
            { process: held.process },
            stopping(''),
            'engine',
            'quit',
            '--stop-machines',
            '--yes',
        );
        const kept = await told(
            { process: ending().process },
            stopping('dev'),
            'engine',
            'quit',
            '--stop-machines',
            '--yes',
        );

        const failure = await failureOf(
            { process: ending().process },
            stopping('dev'),
            'engine',
            'quit',
            '--stop-machines',
            '--yes',
        );

        // Then - the first stopped dev and web and ended; the second refused on dev, said as any refused stop with its repair
        expect([
            stopped,
            held.ends,
            kept[2],
            failure?.mode.when,
            failure?.mode.repair,
        ]).toStrictEqual([
            [0, '{"stopped":["dev","web"]}', ''],
            [false],
            'engine.machine-kept: dev',
            'this machine refused to stop, so it was not stopped and Spwn stays open',
            'stop it by what refused it, or quit without --stop-machines',
        ]);
    });

    test('a quit or a restart whose end the engine does not keep, an end asked before it, is refused engine.busy and answers nothing', async () => {
        // Given - the engine held open, an end already asked of it
        const quitting = ending(true);
        const restarting = ending(true);

        // When - it is asked to quit, then to restart
        const quit = await told({ process: quitting.process }, {}, 'engine', 'quit', '--yes');
        const restart = await told({ process: restarting.process }, {}, 'engine', 'restart');

        // Then - each refused engine.busy with no answer, its end asked once
        expect([
            quit[0] !== 0,
            quit[1],
            quit[2].startsWith('engine.busy'),
            restart[0] !== 0,
            restart[1],
            restart[2].startsWith('engine.busy'),
            quitting.ends,
            restarting.ends,
        ]).toStrictEqual([true, '', true, true, '', true, [false], [true]]);
    });

    test('a restart asks the engine to end and start again, and answers the pid of its process', async () => {
        // Given - the engine held open
        const held = ending();

        // When - it is asked to restart
        const answered = await told({ process: held.process }, {}, 'engine', 'restart');

        // Then - the pid of the process that composed it, and an end asked again
        expect([answered, held.ends]).toStrictEqual([[0, '{"pid":41}', ''], [true]]);
    });

    test('the plans of a quit and a restart name the log as the one file they write, and end nothing', async () => {
        // Given - the engine held open with its log
        const held = ending();
        const world = { log: holding([]), process: held.process };

        // When - each is asked for its plan
        const quitting = await told(world, {}, 'engine', 'quit', '--plan');
        const restarting = await told(world, {}, 'engine', 'restart', '--plan');

        // Then - the log written, nothing ended
        expect([
            quitting[0],
            quitting[1].includes('/state/logs/engine.log'),
            restarting[1].includes('/state/logs/engine.log'),
            held.ends,
        ]).toStrictEqual([0, true, true, []]);
    });

    test('the log is read filtered by the part that wrote it, then cut to the lines asked from its end', async () => {
        // Given - five lines, two of them the example's
        const lines: Line[] = [
            { at: '2026-12-03T10:00:00Z', from: 'engine', says: 'opened' },
            { at: '2026-12-03T10:01:00Z', from: 'example', says: 'one' },
            { at: '2026-12-03T10:02:00Z', from: 'engine', says: 'two' },
            { at: '2026-12-03T10:03:00Z', from: 'example', says: 'three' },
            { at: '2026-12-03T10:04:00Z', from: 'engine', says: 'quit' },
        ];
        const world = { log: holding(lines) };

        // When - it is read whole, by the example's lines, and its last two
        const read = await Promise.all([
            told(world, {}, 'engine', 'logs'),
            told(world, {}, 'engine', 'logs', '--extension', 'example'),
            told(world, {}, 'engine', 'logs', '--lines', '2'),
            told(world, {}, 'engine', 'logs', '--lines', 'many'),
            told(world, {}, 'engine', 'logs', '--since', '2w'),
        ]);

        // Then - five, the example's two, the last two, and the two refusals
        expect(
            read.map(([exit, answered, refused]) =>
                exit === 0 ? fields(answered, 'says') : refused,
            ),
        ).toStrictEqual([
            ['opened', 'one', 'two', 'three', 'quit'],
            ['one', 'three'],
            ['three', 'quit'],
            'engine.bad-lines: many',
            'engine.bad-since: 2w',
        ]);
    });

    test('a log that cannot be read refuses engine.logs-unread', async () => {
        // Given - a log whose reader fails
        const world = {
            log: {
                file: () => '/state/logs/engine.log',
                read: async () => {
                    await Promise.resolve();
                    throw new Error('the log could not be opened');
                },
            },
        };

        // When - it is read
        const [exit, answered, refused] = await told(world, {}, 'engine', 'logs');

        // Then - refused in the engine's words, nothing answered
        expect([exit !== 0, answered, refused.startsWith('engine.logs-unread')]).toStrictEqual([
            true,
            '',
            true,
        ]);
    });

    test('the doctor of no engine held open says Spwn is not open, the socket left first, and the program found on the PATH sent', async () => {
        // Given - a process that holds no engine, finds another program first on the PATH, and a socket left
        const process: Process = {
            answers: () => false,
            first: async (_name, search) =>
                await Promise.resolve({ own: false, path: `${search[1] ?? ''}/spwn-next` }),
            foreign: async () => await Promise.resolve(''),
            stale: async () => await Promise.resolve('/state/engine.sock'),
        };

        // When - the doctor is asked with the caller's PATH
        const [, answered] = await told({ process }, {}, 'engine', 'doctor', '--path', '/a:/b');

        // Then - the path, the socket, then open, in that order
        expect(fields(answered, 'check')).toStrictEqual(['path', 'socket', 'open']);
    });

    test('the doctor links the command from the running copy of the app', async () => {
        const path = '/Users/o/Applications/Spwn Next.app/Contents/Resources/bin/spwn';
        const process: Process = { answers: () => false, bundled: () => path };
        const [, answered] = await told({ process }, {}, 'engine', 'doctor', '--path', '/nowhere');
        expect(fields(answered, 'repair')[0]).toBe(
            "link spwn-next into a folder on PATH with `ln -s '/Users/o/Applications/Spwn Next.app/Contents/Resources/bin/spwn' ~/.local/bin/spwn-next`, then run doctor again",
        );
    });

    test('a doctor sent no PATH judges none: it never says that no program of Spwn is on it, and searches nothing', async () => {
        // Given - a process that holds no engine, and would find no program on any PATH it searched
        const searched: (readonly string[])[] = [];
        const process: Process = {
            answers: () => false,
            first: async (_name, search) => {
                searched.push(search);
                return await Promise.resolve({ own: false, path: '' });
            },
            foreign: async () => await Promise.resolve(''),
        };

        // When - the doctor is asked with no PATH, then with an empty one
        const [, bare] = await told({ process }, {}, 'engine', 'doctor');
        const [, empty] = await told({ process }, {}, 'engine', 'doctor', '--path', '');

        // Then - only that Spwn is not open, and no PATH was searched
        expect([fields(bare, 'check'), fields(empty, 'check'), searched]).toStrictEqual([
            ['open'],
            ['open'],
            [],
        ]);
    });
});
