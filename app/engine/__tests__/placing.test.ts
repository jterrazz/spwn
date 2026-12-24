import type { Handler } from '@spwn/core/kernel/call/call';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';

import { guarded, One } from '../guarded.ts';
import { holds } from '../held.ts';
import { placesOf } from '../placing.ts';
import { kept } from './__setup__/ground.ts';
import { names, naming, settled } from './__setup__/specimens.ts';

const words = ['source', 'destination', 'name', 'machine', 'overwrite'];

// value: the calls served over one lock table, a copy that lasts until it is let go, and what each said as it began.
function engine(...others: readonly string[]) {
    const letGo = Promise.withResolvers<undefined>();
    const ran: string[] = [];
    const copy = naming('machines.cp', words, async () => {
        ran.push('machines.cp');
        await letGo.promise;
        return 'machines.cp';
    });
    const beside = others.map((name) =>
        naming(name, words, async () => {
            ran.push(name);
            return await Promise.resolve(name);
        }),
    );
    const one = new One();
    const calls = guarded(one, background(), {
        calls: [{ ...copy, meta: () => ({ ...copy.meta(), halts: true }) }, ...beside],
        keyed: holds(names),
        log: kept(),
        now: () => 0,
        turn: {
            grace: 50,
            wait: async () => {
                await Bun.sleep(60);
            },
        },
    });
    return { calls, letGo, ran };
}

async function asked(handler: Handler | undefined, input: object, context = background()) {
    const answer = await settled(handler?.invoke(context, JSON.stringify(input)));
    return answer instanceof Error ? answer.message.split(':')[0] : answer;
}

const into = { destination: 'dev:~/', source: '/Users/someone/report.pdf' };

// invariant: a copy holds the machines it names and the place it lands at, and nothing else.
describe('placing', () => {
    test('an act on another machine runs beside a copy, and one on its machine waits', async () => {
        // Given - a copy into dev that lasts
        const { calls, letGo } = engine('machines.exec', 'machines.stop');
        const copying = asked(calls[0], into);
        await Bun.sleep(10);

        // When - a command runs on another machine, and that one and the copy's are stopped
        const said = await Promise.all([
            asked(calls[1], { machine: 'lab', name: 'lab' }),
            asked(calls[2], { machine: 'far' }),
            asked(calls[2], { machine: 'dev' }),
        ]);
        letGo.resolve(undefined);

        // Then - the other machine never waited, and the copy's own is held to its end
        expect([said, await copying]).toStrictEqual([
            ['machines.exec', 'machines.stop', 'engine.busy'],
            'machines.cp',
        ]);
    });

    test.each([
        ['/Users/someone/site', '/Users/someone/site', 'engine.busy'],
        ['/Users/someone/site/', '/Users/someone/site/assets', 'engine.busy'],
        ['/Users/someone/site', '/Users/someone/other', 'machines.cp'],
    ])('a copy that lands at %s and one at %s answer %#', async (first, second, expected) => {
        // Given - a copy out of dev that lasts, and one out of lab
        const { calls, letGo } = engine();
        const copying = asked(calls[0], { destination: first, source: 'dev:~/a' });
        await Bun.sleep(10);
        const other = asked(calls[0], { destination: second, source: 'lab:~/a' });
        await Bun.sleep(expected === 'engine.busy' ? 100 : 20);
        letGo.resolve(undefined);

        // Then - one place is written by one copy at a time
        expect([await other, await copying]).toStrictEqual([expected, 'machines.cp']);
    });

    test('a copy cancelled as it waits for its machine never runs', async () => {
        // Given - a copy into dev that lasts, and a second one that waits for it
        const { calls, letGo, ran } = engine();
        const copying = asked(calls[0], into);
        await Bun.sleep(10);
        const [context, cancel] = withCancel(background());
        const waiting = asked(calls[0], into, context);
        await Bun.sleep(10);

        // When - the second is cancelled
        cancel();
        const said = await waiting;
        letGo.resolve(undefined);
        await copying;

        // Then - it is told so, and it ran nothing
        expect([said, ran]).toStrictEqual(['engine.cancelled-queued', ['machines.cp']]);
    });

    test('a place is one spelling, under each folder above it, and none for a machine', () => {
        // Given - ends of a copy
        const ends = ['/a//b/', '/', 'dev:~/x', ''];

        // Then - each names the places it writes
        expect(ends.map(placesOf)).toStrictEqual([
            { above: ['place:/', 'place:/a'], at: 'place:/a/b' },
            { above: ['place:/'], at: 'place:/' },
            { above: [] },
            { above: [] },
        ]);
    });
});
