import { Program } from '../../../../../kernel/command/command.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import type { Laid } from '../../../__tests__/machine/host.adapter.ts';
import { Line } from '../../../__tests__/machine/line.ts';
import { over } from '../../../composition.ts';
import { hostFailed } from '../../../contract/modes.ts';
import { macOS } from '../../../internal/domain/machine.ts';

const giga = 1024;

const sixtyFour = async (): Promise<number> => await Promise.resolve(64 * giga);

// value: a computer of 64 GB whose machines have the sizes given, in gigabytes; `boot` holds each start of a machine,
// and `owed` names those kept running, which hold their room while they are stopped.
class Computer extends Host {
    readonly moves = new Line();
    boot: ((id: string) => Promise<void>) | undefined;
    memory: () => Promise<number> = sixtyFour;
    owed: readonly string[] = [];

    constructor(sizes: Readonly<Record<string, number>>, ...up: readonly string[]) {
        super(
            ...Object.keys(sizes).map((name): Laid => ({
                name,
                state: up.includes(name) ? 'running' : 'stopped',
            })),
        );
        this.sizes = new Map(
            Object.entries(sizes).map(([id, size]) => [id, { memory: size * giga }]),
        );
    }

    override async start(context: Context, id: string): Promise<void> {
        await this.boot?.(id);
        await super.start(context, id);
    }
}

const twoOwed = async () => await Promise.resolve(new Set(['two']));

const callsOf = (host: Computer) =>
    over(host, [], {
        clock: () => new Date(0),
        owed: async () => await Promise.resolve(new Set(host.owed)),
    }).calls;

async function ask(host: Computer, words: string, context = background()): Promise<string> {
    const program = new Program({ calls: callsOf(host), name: 'spwn' });
    const [exit, , said] = await program.told(context, ['machines', ...words.split(' ')]);
    return exit === 0 ? 'done' : said;
}

async function running(host: Host): Promise<readonly string[]> {
    const fleet = await host.machines();
    return fleet.filter((one) => one.state === 'running').map((one) => one.name);
}

// value: a machine stopped with nobody asking Spwn, once the one start that waits looked again.
async function crashed(host: Computer, name: string): Promise<void> {
    await host.moves.looks.reaches(1);
    await host.stop(background(), name);
    for (const look of [2, 3]) {
        host.moves.begin('')();
        await host.moves.looks.reaches(look);
    }
}

// invariant: a start a person asks may fill the memory of the computer, and is refused beyond it unless told `--anyway`;
// one that waits leaves 4 GB to the computer. Nothing that runs is ever stopped for either.
describe('room', () => {
    test('a machine of 24 GB starts beside one of 32 GB on a computer of 64 GB', async () => {
        // Given - a server that runs, and a second machine
        const host = new Computer({ dev: 32, mac: 24 }, 'dev');

        // Then - the second one starts
        expect([await ask(host, 'start mac'), await running(host)]).toStrictEqual([
            'done',
            ['dev', 'mac'],
        ]);
    });

    test.each([
        ['4 and 4 on 8', 8, 4, 4],
        ['8 and 8 on 16', 16, 8, 8],
        ['16 and 8 on 24', 24, 16, 8],
        ['24 and 8 on 32', 32, 24, 8],
    ])('a person may fill the whole memory: %s GB', async (_name, memory, dev, web) => {
        // Given - a machine that runs, and one that takes all the rest
        const host = new Computer({ dev, web }, 'dev');
        host.memory = async () => await Promise.resolve(memory * giga);

        // Then - it starts
        await expect(ask(host, 'start web')).resolves.toBe('done');
    });

    test('a start told `--anyway` goes on without room, and never as a third macOS guest', async () => {
        // Given - no room for web, and two macOS guests that run beside a third
        const host = new Computer({ dev: 60, web: 8 }, 'dev');
        const macs = new Host(
            { name: 'one', state: 'running', system: macOS },
            { name: 'two', state: 'running', system: macOS },
            { name: 'three', state: 'stopped', system: macOS },
        );

        // When - both are asked
        const started = await ask(host, 'start web --anyway');
        const program = new Program({ calls: over(macs, []).calls, name: 'spwn' });
        const told = await program.told(background(), 'machines start three --anyway'.split(' '));

        // Then - web runs, and three is refused
        expect([started, await running(host), told[2]]).toStrictEqual([
            'done',
            ['dev', 'web'],
            'machine.two-macs: three: one and two run',
        ]);
    });

    test.each(['start web', 'start web --plan', 'restart web --yes', 'restart web --plan'])(
        '%s is refused without room, naming what holds it',
        async (words) => {
            // Given - two machines that run and leave 8 GB free
            const host = new Computer({ dev: 32, mac: 24, web: 9 }, 'dev', 'mac');

            // When - a third is asked
            const said = await ask(host, words);

            // Then - it is refused, and nothing changed
            expect([said, await running(host)]).toStrictEqual([
                'machine.no-memory: web: needs 9 GB, 8 GB are free; dev holds 32 GB, mac holds 24 GB',
                ['dev', 'mac'],
            ]);
        },
    );

    test('of two starts asked at once one alone takes the last room', async () => {
        // Given - room for one of two machines
        const host = new Computer({ dev: 32, one: 20, two: 20 }, 'dev');

        // When - both are asked at once
        const said = await Promise.all([ask(host, 'start one'), ask(host, 'start two')]);

        // Then - one runs, and the other names it
        expect(said.toSorted()).toStrictEqual([
            'done',
            'machine.no-memory: two: needs 20 GB, 12 GB are free; dev holds 32 GB, one holds 20 GB',
        ]);
    });

    test('a start that fails gives its room back', async () => {
        // Given - a machine whose start fails, and room for one
        const host = new Computer({ dev: 32, one: 20, two: 20 }, 'dev');
        host.fails.set('one', hostFailed);

        // When - it is started, then the other
        const said = [await ask(host, 'start one'), await ask(host, 'start two')];

        // Then - the other has the room
        expect([said[0]?.startsWith(hostFailed.code), said[1]]).toStrictEqual([true, 'done']);
    });

    test('a restart keeps its room between its stop and its start', async () => {
        // Given - a machine being restarted, stopped and not running yet
        const host = new Computer({ dev: 32, one: 20, two: 20 }, 'dev', 'one');
        const reached = Promise.withResolvers<undefined>();
        const goes = Promise.withResolvers<undefined>();
        host.boot = async () => {
            reached.resolve(undefined);
            await goes.promise;
        };
        const restarting = ask(host, 'restart one --yes');
        await reached.promise;

        // When - another is started meanwhile
        const during = await ask(host, 'start two');
        goes.resolve(undefined);

        // Then - it is refused, and the first runs again
        expect([during.startsWith('machine.no-memory: two'), await restarting]).toStrictEqual([
            true,
            'done',
        ]);
    });

    test('a start told to wait starts once a machine stopped', async () => {
        // Given - a start that waits
        const host = new Computer({ dev: 40, web: 32 }, 'dev');
        const waiting = ask(host, 'start web --wait');
        await host.moves.stood.reaches(1);
        const before = await running(host);

        // When - the machine that holds the room is stopped
        await ask(host, 'stop dev --yes');

        // Then - the start ends, and only then
        expect([before, await waiting, await running(host)]).toStrictEqual([
            ['dev'],
            'done',
            ['web'],
        ]);
    });

    test('the plan of a start that waits says what it waits for first', async () => {
        // Given - no room
        const host = new Computer({ dev: 40, web: 32 }, 'dev');
        const program = new Program({ calls: callsOf(host), name: 'spwn' });

        // When - the plan is asked
        const [exit, told] = await program.told(
            background(),
            'machines start web --wait --plan'.split(' '),
        );

        // Then - it is not refused, and nothing starts
        expect([exit, await running(host)]).toStrictEqual([0, ['dev']]);
        expect(told).toContain(
            'Wait for room: web: needs 32 GB, 20 GB are free beside the 4 GB kept for the Mac; dev holds 40 GB',
        );
    });

    test('starts that wait go in the order they came', async () => {
        // Given - two starts that wait, and what says that each boots
        const host = new Computer({ dev: 40, one: 40, two: 40 }, 'dev');
        const started: string[] = [];
        host.boot = async (id) => {
            started.push(id);
            await Promise.resolve();
        };
        const one = ask(host, 'start one --wait');
        await host.moves.stood.reaches(1);
        const two = ask(host, 'start two --wait');
        await host.moves.stood.reaches(2);

        // When - each that runs is stopped in turn
        await ask(host, 'stop dev --yes');
        const first = await one;
        await ask(host, 'stop one --yes');

        // Then - each started in its turn
        expect([first, await two, started]).toStrictEqual(['done', 'done', ['one', 'two']]);
    });

    test('a kept machine that stopped by itself holds its room against a start that waits', async () => {
        // Given - a kept server that holds the room, and a start that waits for it
        const host = new Computer({ dev: 40, web: 32 }, 'dev');
        host.owed = ['dev'];
        const waiting = ask(host, 'start web --wait');
        await host.moves.stood.reaches(1);

        // When - the server stops by itself, Spwn brings it back, then its owner stops it
        await crashed(host, 'dev');
        const back = await over(host, []).start(background(), 'dev', () => undefined);
        const during = await running(host);
        host.owed = [];
        await ask(host, 'stop dev --yes');

        // Then - the server came back, and the other started once it was stopped for good
        expect([back, during, await waiting, await running(host)]).toStrictEqual([
            undefined,
            ['dev'],
            'done',
            ['web'],
        ]);
    });

    test('a kept machine that stopped holds no room against a start that does not wait', async () => {
        // Given - a kept server that is stopped, and no room for both
        const host = new Computer({ dev: 40, web: 32 });
        host.owed = ['dev'];

        // Then - the other one its owner starts goes on
        await expect(ask(host, 'start web')).resolves.toBe('done');
    });

    test('a kept machine that cannot start beside those that run holds no room', async () => {
        // Given - a server that runs, a kept machine too big to run beside it, and one that fits
        const host = new Computer({ dev: 40, mac: 30, web: 16 }, 'dev');
        host.owed = ['mac'];

        // Then - the one that fits starts
        await expect(ask(host, 'start web --wait')).resolves.toBe('done');
    });

    test('a kept macOS guest that stopped keeps its place against a start that waits', async () => {
        // Given - one macOS guest that runs, a kept one that is stopped, and a third
        const host = new Host(
            { name: 'one', state: 'running', system: macOS },
            { name: 'two', state: 'stopped', system: macOS },
            { name: 'three', state: 'stopped', system: macOS },
        );
        const program = new Program({
            calls: over(host, [], { owed: twoOwed }).calls,
            name: 'spwn',
        });
        const plan = async (told: string) =>
            await program.told(background(), `machines start three --plan${told}`.split(' '));

        // When - the plan of the third is asked, told to wait then not
        const [waits, goes] = [await plan(' --wait'), await plan('')];

        // Then - it waits for the kept one, and goes on when it was not told to wait
        expect(waits[1]).toContain('Wait for room: three: one and two run');
        expect(goes[1]).not.toContain('Wait for room');
    });

    test.each([
        ['20 GB start', 20, ['dev', 'web']],
        ['22 GB wait, though a person may start them', 22, ['dev']],
    ])('a start nobody watches leaves 4 GB to the computer: %s', async (_name, web, expected) => {
        // Given - 24 GB free of 64
        const host = new Computer({ dev: 40, web }, 'dev');

        // When - Spwn starts the machine by itself
        const lacks = await over(host, []).start(background(), 'web', () => undefined);

        // Then - it runs only when 4 GB are left
        expect([lacks === undefined, await running(host)]).toStrictEqual([web === 20, expected]);
    });

    test('a start that waits looks again after 5 seconds, with nothing said of a stop', async () => {
        // Given - a start that waits, and the timer it sets
        const host = new Computer({ dev: 40, web: 32 }, 'dev');
        const beat = Promise.withResolvers<() => void>();
        const timers = vi.spyOn(globalThis, 'setTimeout').mockImplementation(
            Object.assign((wake: () => void, after?: number) => {
                if (after === 5000) {
                    beat.resolve(wake);
                }
                return 0;
            }, setTimeout),
        );
        const waiting = ask(host, 'start web --wait');
        const wake = await beat.promise;
        timers.mockRestore();

        // When - the machine stops with nobody asking Spwn, and the 5 seconds end
        await host.stop(background(), 'dev');
        wake();

        // Then - the start goes on
        await expect(waiting).resolves.toBe('done');
    });

    test('of two kept machines that are stopped, one told to wait does not wait for the other', async () => {
        // Given - two kept machines with room for one
        const host = new Computer({ dev: 40, web: 32 });
        host.owed = ['dev', 'web'];

        // Then - the one its owner starts goes on
        await expect(ask(host, 'start web --wait')).resolves.toBe('done');
    });

    test('a start judged on what was read before another one ended reads again', async () => {
        // Given - a start of two held after it read the machines, one stopped
        const host = new Computer({ dev: 32, one: 20, two: 20 }, 'dev');
        const reached = Promise.withResolvers<undefined>();
        const goes = Promise.withResolvers<undefined>();
        host.memory = async () => {
            host.memory = sixtyFour;
            reached.resolve(undefined);
            await goes.promise;
            return await sixtyFour();
        };
        const second = ask(host, 'start two');
        await reached.promise;

        // When - one starts whole meanwhile
        const first = await ask(host, 'start one');
        goes.resolve(undefined);

        // Then - two sees it, and is refused
        expect([first, await second]).toStrictEqual([
            'done',
            'machine.no-memory: two: needs 20 GB, 12 GB are free; dev holds 32 GB, one holds 20 GB',
        ]);
    });

    test('a start that waits and is cancelled leaves the line and starts nothing', async () => {
        // Given - two starts that wait
        const host = new Computer({ dev: 40, one: 40, two: 40 }, 'dev');
        const [context, cancel] = withCancel(background());
        const first = ask(host, 'start one --wait', context);
        await host.moves.stood.reaches(1);
        const second = ask(host, 'start two --wait');
        await host.moves.stood.reaches(2);

        // When - the first is cancelled, then the room is free
        cancel();
        const said = await first;
        await ask(host, 'stop dev --yes');

        // Then - the first says what it waited for, and the second starts
        expect([said, await second, await running(host)]).toStrictEqual([
            'machine.no-memory: one: needs 40 GB, 20 GB are free beside the 4 GB kept for the Mac; dev holds 40 GB',
            'done',
            ['two'],
        ]);
    });
});
