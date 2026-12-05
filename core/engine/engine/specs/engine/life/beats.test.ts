import { background } from '../../../../../kernel/confirmation/context.ts';
import { Beats, idleEvery, watchedEvery } from '../../../internal/application/beats.ts';

// value: a fleet of three machines, `dev` and `ops` running and `lab` stopped, whose beats are written down by the
// moment of the tick that started them; a machine named in `failing` fails its beat, and one in `hanging` never ends it
// until it is let go.
function fleet(failing: readonly string[] = []): {
    readonly beats: Beats;
    readonly beaten: string[];
    readonly hung: Map<string, () => void>;
    readonly hanging: Set<string>;
    readonly moment: { at: number };
} {
    const beaten: string[] = [];
    const hanging = new Set<string>();
    const hung = new Map<string, () => void>();
    const moment = { at: 0 };
    const beats = new Beats({
        beat: async (_context, machine) => {
            beaten.push(`${String(moment.at)} ${machine}`);
            if (hanging.has(machine)) {
                await new Promise<void>((resolve) => {
                    hung.set(machine, resolve);
                });
            }
            if (failing.includes(machine)) {
                throw new Error(`${machine} could not be beaten`);
            }
        },
        names: async () => await Promise.resolve(['dev', 'lab', 'ops']),
        stopped: async (_context, machine) => await Promise.resolve(machine === 'lab'),
    });
    return { beats, beaten, hanging, hung, moment };
}

async function tick(given: ReturnType<typeof fleet>, at: number): Promise<void> {
    given.moment.at = at;
    await given.beats.tick(background(), at);
}

describe('beats', () => {
    test('the cadence is the oracle’s: every 2 s while a window watches a machine, every minute otherwise', () => {
        // Given - the oracle's cadence (E/activity/tiers.go:12-13)
        // When - the engine's is read
        // Then - it is the same
        expect([watchedEvery, idleEvery]).toStrictEqual([2000, 60_000]);
    });

    test('a machine a window watches is beaten every 2 s, every other running machine every minute, a stopped one never', async () => {
        // Given - the three machines, first seen at the start, then a page of dev read
        const given = fleet();
        await tick(given, 0);
        given.beats.seen('machine/dev/activity', '');

        // When - the clock ticks every second for a minute
        for (let at = 1000; at <= 60_000; at += 1000) {
            await tick(given, at);
        }

        // Then - dev is beaten every 2 s while its page was read within the last 10 s, then waits its minute; ops is
        // beaten once at the minute, lab never
        expect(given.beaten).toStrictEqual([
            '2000 dev',
            '4000 dev',
            '6000 dev',
            '8000 dev',
            '10000 dev',
            '60000 ops',
        ]);
    });

    test('a page of every machine read for one machine watches it; for all of them, or a page of no machine, none', async () => {
        // Given - the three machines seen at the start, then a page of every machine read for ops, and two that watch none
        const given = fleet();
        await tick(given, 0);
        given.beats.seen('machine/activity', 'ops');
        given.beats.seen('machine/activity', 'all');
        given.beats.seen('agent/agents', '');

        // When - the clock ticks at 2 s
        await tick(given, 2000);

        // Then - ops alone is beaten
        expect(given.beaten).toStrictEqual(['2000 ops']);
    });

    test('a machine still beating is not beaten again, and a beat that fails stops no other', async () => {
        // Given - dev failing, ops that hangs, both watched
        const given = fleet(['dev']);
        given.hanging.add('ops');
        await tick(given, 0);
        given.beats.seen('machine/dev/activity', '');
        given.beats.seen('machine/ops/activity', '');

        // When - the clock ticks at 2 s, without waiting for ops, then at 4 s, then ops ends and the clock ticks at 6 s
        given.moment.at = 2000;
        const first = given.beats.tick(background(), 2000);
        await tick(given, 4000);
        given.hung.get('ops')?.();
        await first;
        given.hanging.clear();
        await tick(given, 6000);

        // Then - dev is beaten each time though it fails, ops once while it hangs and again once it ended
        expect(given.beaten).toStrictEqual(['2000 dev', '2000 ops', '4000 dev', '6000 dev', '6000 ops']);
    });
});
