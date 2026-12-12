import { asReading, background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { over } from '../../../composition.ts';
import { clockOf } from '../../../internal/domain/silence.ts';
import { Host } from '../__setup__/host.adapter.ts';

// value: the instant a proof's clock starts at, moved by hand.
const start = new Date('2026-12-12T09:41:00Z').getTime();

// value: a fleet of a running dev and lab over the fake host, on a clock the proof moves, and the words it gives back.
function laid(): {
    readonly host: Host;
    readonly fleet: ReturnType<typeof over>;
    readonly move: (ms: number) => void;
} {
    let now = start;
    const host = new Host({ name: 'dev', state: 'running' }, { name: 'lab', state: 'running' });
    const fleet = over(host, [], { clock: () => new Date(now) });
    return {
        fleet,
        host,
        move: (ms) => {
            now += ms;
        },
    };
}

// value: what a reading of a machine says: `ok`, or the code and the words of its failure.
async function read(fleet: ReturnType<typeof over>, machine: string): Promise<string> {
    try {
        await fleet.run(asReading(background()), machine, ['true']);
        return 'ok';
    } catch (error) {
        const failure = held(error);
        return `${failure?.mode.code ?? ''} ${failure?.subject ?? ''}`;
    }
}

describe('silent', () => {
    test('a reading of a machine whose agent is silent is refused at once with the time it fell silent, never run, until its wait passes; each silence after makes the wait longer, 2 s, 5 s, 15 s, then 60 s', async () => {
        // Given - dev, whose agent answers nothing
        const { fleet, host, move } = laid();
        host.silent.add('dev');
        const since = clockOf(new Date(start));

        // When - dev is read, read again at once, then after each wait, and just before each next one
        const said = [await read(fleet, 'dev'), await read(fleet, 'dev')];
        const runs = [host.ran.length];
        for (const wait of [2000, 5000, 15_000, 60_000, 60_000]) {
            move(wait - 1);
            said.push(await read(fleet, 'dev'));
            runs.push(host.ran.length);
            move(1);
            said.push(await read(fleet, 'dev'));
            runs.push(host.ran.length);
        }

        // Then - every reading says dev silent since its first silence; the host was asked once per wait passed
        expect(said).toStrictEqual(
            Array.from(
                { length: 12 },
                () => `failure.silent dev: its agent has not answered since ${since}`,
            ),
        );
        expect(runs).toStrictEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6]);
    });

    test("a silence is one machine's alone, and an answer forgets it: the next reading runs at once, and a silence after it starts again from its first wait", async () => {
        // Given - dev and lab, dev found silent
        const { fleet, host, move } = laid();
        host.silent.add('dev');
        await read(fleet, 'dev');

        // When - lab is read; dev answers, read before and after its wait; silent again later, read twice 2 s apart
        const lab = await read(fleet, 'lab');
        host.silent.delete('dev');
        const before = await read(fleet, 'dev');
        move(2000);
        const after = await read(fleet, 'dev');
        move(600_000);
        host.silent.add('dev');
        const again = await read(fleet, 'dev');
        move(2000);
        const runs = host.ran.length;
        await read(fleet, 'dev');

        // Then - lab answers, dev refused until its wait, then answers; a new silence has its own time and first wait
        expect([lab, before.split(':')[0], after, again, host.ran.length - runs]).toStrictEqual([
            'ok',
            'failure.silent dev',
            'ok',
            `failure.silent dev: its agent has not answered since ${clockOf(new Date(start + 602_000))}`,
            1,
        ]);
    });

    test('a stop forgets a silence: the reading after the machine runs again runs at once', async () => {
        // Given - dev found silent, which then answers again
        const { fleet, host } = laid();
        host.silent.add('dev');
        await read(fleet, 'dev');
        host.silent.delete('dev');

        // When - dev is stopped through the fleet, run again by the host alone, then read
        await fleet.stop(background(), 'dev');
        await host.start(background(), 'dev');
        const said = await read(fleet, 'dev');

        // Then - it answers
        expect(said).toBe('ok');
    });

    test('a start forgets a silence: the reading after it runs at once', async () => {
        // Given - dev found silent, which then answers again, stopped by the host alone
        const { fleet, host } = laid();
        host.silent.add('dev');
        await read(fleet, 'dev');
        host.silent.delete('dev');
        await host.stop(background(), 'dev');

        // When - dev is started through the fleet's call, then read
        const starting = fleet.calls.find((call) => call.meta().name === 'machines.start');
        await starting?.invoke(background(), '{"name":"dev"}');
        const said = await read(fleet, 'dev');

        // Then - it answers
        expect(said).toBe('ok');
    });

    test('an act on a machine whose agent is silent always runs, and says the host failed, as any act the host does not answer', async () => {
        // Given - dev found silent by a reading
        const { fleet, host } = laid();
        host.silent.add('dev');
        await read(fleet, 'dev');

        // When - an act runs on dev
        const said = await fleet.run(background(), 'dev', ['true']).then(
            () => 'ok',
            (error: unknown) => held(error)?.mode.code ?? '',
        );

        // Then - the host was asked again, and the act says the host failed
        expect([host.ran.length, said]).toStrictEqual([2, 'machine.host-failed']);
    });
});
