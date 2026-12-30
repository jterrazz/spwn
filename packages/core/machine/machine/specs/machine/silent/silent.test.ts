import { asReading, background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { over } from '../../../composition.ts';
import { clockOf } from '../../../internal/domain/silence.ts';

// value: the instant a proof's clock starts at, moved by hand.
const start = new Date('2026-12-12T09:41:00Z').getTime();

// value: a fleet of a running dev and lab over the fake host, on a clock the proof moves, and the words it gives back.
function laid(system = 'linux'): {
    readonly host: Host;
    readonly fleet: ReturnType<typeof over>;
    readonly move: (ms: number) => void;
} {
    let now = start;
    const host = new Host(
        { name: 'dev', state: 'running', system },
        { name: 'lab', state: 'running' },
    );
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

async function startDev(fleet: ReturnType<typeof over>): Promise<void> {
    const starting = fleet.calls.find((call) => call.meta().name === 'machines.start');
    if (starting === undefined) {
        throw new Error('The fleet has no machines.start call.');
    }
    await starting.invoke(background(), '{"name":"dev"}');
}

describe('silent', () => {
    test('changing the caller project keeps the same boot and a stop retires its silence', async () => {
        // Given - two project roots using the same engine and guest
        const { fleet, host } = laid('macos');
        host.silent.add('dev');
        const other = fleet.reaching('/different');

        // When - both project views try to read the same login window
        await read(fleet, 'dev');
        await read(other, 'dev');
        const calls = host.ran.length;
        await other.stop(background(), 'dev');
        await host.start(background(), 'dev');
        await read(fleet, 'dev');

        // Then - the first boot is tried once and stopping through either view resets both
        expect([calls, host.ran.length]).toStrictEqual([1, 2]);
    });

    test('a failed action never brings the next background probe sooner nor pushes it away', async () => {
        // Given - a Mac at its login window, found silent by two readings
        const { fleet, host, move } = laid('macos');
        host.silent.add('dev');
        await read(fleet, 'dev');
        move(15_000);
        await read(fleet, 'dev');

        // When - an action fails every ten seconds, and the minute after the second reading ends
        for (let act = 0; act < 5; act += 1) {
            move(10_000);
            await fleet.run(background(), 'dev', ['true']).catch(() => undefined);
        }
        const acted = host.ran.length;
        move(9999);
        await read(fleet, 'dev');
        const before = host.ran.length;
        move(1);
        await read(fleet, 'dev');

        // Then - the five actions ran, and the reading ran at its minute alone
        expect([acted, before, host.ran.length]).toStrictEqual([7, 7, 8]);
    });

    test('a Mac left at its login window is asked once a minute at most, for as long as it takes', async () => {
        // Given - a Mac guest whose owner logs in a day later
        const { fleet, host, move } = laid('macos');
        host.silent.add('dev');

        // When - readers ask every second for an hour, then the owner logs in
        for (let second = 0; second < 3600; second += 1) {
            await read(fleet, 'dev');
            move(1000);
        }
        const hour = host.ran.length;
        host.silent.delete('dev');
        let waited = 0;
        while ((await read(fleet, 'dev')) !== 'ok') {
            move(1000);
            waited += 1;
        }

        // Then - one probe a minute and the first two, and the login is found within a minute with nobody's help
        expect([hour, waited <= 60]).toStrictEqual([61, true]);
    });

    test('a probe asked while a Mac boots is not the only one of that boot', async () => {
        // Given - a Mac whose agent answers nothing until its start has ended
        const { fleet, host } = laid('macos');
        await host.stop(background(), 'dev');
        const begin = host.start.bind(host);
        let during = '';
        host.start = async (context, id) => {
            await begin(context, id);
            host.silent.add('dev');
            during = await read(fleet, 'dev');
            host.silent.delete('dev');
        };

        // When - a reading comes in the middle of the start, and another once it ended
        await startDev(fleet);
        const after = await read(fleet, 'dev');

        // Then - the first said nothing of the machine that runs now
        expect([during.startsWith('failure.silent'), after]).toStrictEqual([true, 'ok']);
    });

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
        const before = host.ran.length;
        const said = await read(fleet, 'dev');

        // Then - the first read contacts dev immediately and gets an answer
        expect(host.ran.slice(before)).toStrictEqual(['dev']);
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
        await startDev(fleet);
        const before = host.ran.length;
        const said = await read(fleet, 'dev');

        // Then - the first read contacts dev immediately and gets an answer
        expect(host.ran.slice(before)).toStrictEqual(['dev']);
        expect(said).toBe('ok');
    });

    test('an act on a machine whose agent is silent always runs, and says the host failed, as any act the host does not answer', async () => {
        // Given - dev found silent by a reading
        const { fleet, host } = laid();
        host.silent.add('dev');
        await read(fleet, 'dev');

        // When - an act runs on dev
        const said = await fleet
            .run(background(), 'dev', ['true'])
            .then(() => 'ok')
            .catch((error: unknown) => held(error)?.mode.code ?? '');

        // Then - the host was asked again, and the act says the host failed
        expect([host.ran.length, said]).toStrictEqual([2, 'machine.host-failed']);
    });
});
