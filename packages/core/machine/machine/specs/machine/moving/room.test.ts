import { Program } from '../../../../../kernel/command/command.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import type { Laid } from '../../../__tests__/machine/host.adapter.ts';
import { over } from '../../../composition.ts';
import { hostFailed } from '../../../contract/modes.ts';
import { Moves } from '../../../internal/application/moves.ts';

const giga = 1024;

const sixtyFour = async (): Promise<number> => await Promise.resolve(64 * giga);

// value: a computer of 64 GB whose machines have the sizes given, in gigabytes; `boot` holds each start of a machine.
class Computer extends Host {
    readonly moves = new Moves();
    boot: ((id: string) => Promise<void>) | undefined;
    readonly memory = sixtyFour;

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

async function ask(host: Host, words: string, context = background()): Promise<string> {
    const program = new Program({ calls: over(host, []).calls, name: 'spwn' });
    const [exit, , said] = await program.told(context, ['machines', ...words.split(' ')]);
    return exit === 0 ? 'done' : said;
}

async function running(host: Host): Promise<readonly string[]> {
    const fleet = await host.machines();
    return fleet.filter((one) => one.state === 'running').map((one) => one.name);
}

// invariant: a start has room while the most memory of the machines that run or start, and its own, leaves 4 GB to the
// computer; it is refused without, or waits when it is told to, and nothing that runs is ever stopped for it.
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

    test.each(['start web', 'start web --plan', 'restart web --yes', 'restart web --plan'])(
        '%s is refused without room, naming what holds it',
        async (words) => {
            // Given - two machines that run and leave 4 GB free
            const host = new Computer({ dev: 32, mac: 24, web: 8 }, 'dev', 'mac');

            // When - a third is asked
            const said = await ask(host, words);

            // Then - it is refused, and nothing changed
            expect([said, await running(host)]).toStrictEqual([
                'machine.no-memory: web: needs 8 GB, 4 GB are free; dev holds 32 GB, mac holds 24 GB',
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
            'machine.no-memory: two: needs 20 GB, 8 GB are free; dev holds 32 GB, one holds 20 GB',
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
        await Bun.sleep(20);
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
        const program = new Program({ calls: over(host, []).calls, name: 'spwn' });

        // When - the plan is asked
        const [exit, told] = await program.told(
            background(),
            'machines start web --wait --plan'.split(' '),
        );

        // Then - it is not refused, and nothing starts
        expect([exit, await running(host)]).toStrictEqual([0, ['dev']]);
        expect(told).toContain('Wait for room: web: needs 32 GB, 20 GB are free; dev holds 40 GB');
    });

    test('starts that wait go in the order they came, and one told to go last after them', async () => {
        // Given - three starts that wait, the one that goes last first
        const host = new Computer({ dev: 40, last: 40, one: 40, two: 40 }, 'dev');
        const started: string[] = [];
        host.boot = async (id) => {
            started.push(id);
            await Promise.resolve();
        };
        const waiting = [];
        for (const words of ['start last --last', 'start one --wait', 'start two --wait']) {
            waiting.push(ask(host, words));
            await Bun.sleep(10);
        }

        // When - each that runs is stopped in turn
        for (const name of ['dev', 'one', 'two']) {
            await ask(host, `stop ${name} --yes`);
            await Bun.sleep(20);
        }

        // Then - each started in its turn
        expect([await Promise.all(waiting), started]).toStrictEqual([
            ['done', 'done', 'done'],
            ['one', 'two', 'last'],
        ]);
    });

    test('a start that waits and is cancelled leaves the line and starts nothing', async () => {
        // Given - two starts that wait
        const host = new Computer({ dev: 40, one: 40, two: 40 }, 'dev');
        const [context, cancel] = withCancel(background());
        const first = ask(host, 'start one --wait', context);
        await Bun.sleep(10);
        const second = ask(host, 'start two --wait');
        await Bun.sleep(10);

        // When - the first is cancelled, then the room is free
        cancel();
        const said = await first;
        await ask(host, 'stop dev --yes');

        // Then - the first says what it waited for, and the second starts
        expect([said, await second, await running(host)]).toStrictEqual([
            'machine.no-memory: one: needs 40 GB, 20 GB are free; dev holds 40 GB',
            'done',
            ['two'],
        ]);
    });
});
