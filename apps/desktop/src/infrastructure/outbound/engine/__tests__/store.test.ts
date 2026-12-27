import { describe, expect, test } from 'vitest';

import type { Read } from '../../../../application/fleet/read.ts';
import { changed, clock, eyes, heard, holding, last, line } from '../fleet/__tests__/bench.ts';
import { storeOf } from '../store.ts';
import type { Wants } from '../store.ts';
import { actsOf } from '../watched.ts';

const wanted = (call: string, more: Partial<Wants<unknown>> = {}): Wants<unknown> => ({
    ...more,
    call,
    read: (answer) => answer,
    what: call,
});

function bench() {
    const [engine, timer, acts, { see, visibility }] = [holding(), clock(), actsOf(), eyes()];
    const store = storeOf({ acts, timer, transport: engine.transport, visibility });
    const live = () => engine.of('facts.watch').filter((one) => !one.hung());
    return { acts, engine, live, see, store, timer };
}

const rowsOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

// value: the calls the watch of an input names.
const namedBy = (input: unknown): readonly string[] =>
    [...JSON.stringify(input).matchAll(/call\\":\\"(?<call>[a-z.]+)/gu)].map(
        (one) => one.groups?.call ?? '',
    );

const PAGE = ['settings.levels', 'storage.show', 'servers.list'];

describe('store', () => {
    test('hidden, a page has no watch, no call and no wait at all', async () => {
        // Given - a page of three reads, answered, then hidden
        const { engine, live, see, store, timer } = bench();
        for (const call of PAGE) {
            heard(store.follow(wanted(call)));
            engine.of(call)[0]?.tell(line({ answer: call }));
        }
        await Promise.resolve();
        const open = live().length;
        see(false);

        // When - a day passes
        timer.pass(86_400_000);
        await Promise.resolve();

        // Then - nothing was asked, and nothing is followed
        expect([open, live().length, engine.asked.length]).toStrictEqual([1, 0, 3]);
    });

    test('an open page asks each of its reads once, and no act of the window asks one again', async () => {
        // Given - one read drawn in two places, and two others
        const { acts, engine, live, store, timer } = bench();
        for (const call of [...PAGE, 'storage.show']) {
            heard(store.follow(wanted(call)));
        }
        for (const call of PAGE) {
            engine.of(call)[0]?.tell(line({ answer: call }));
        }
        await Promise.resolve();

        // When - an act of the window is answered, and an hour passes
        acts.answered('storage.free');
        timer.pass(3_600_000);

        // Then - three calls and one watch, which tells what the act changed
        expect(engine.asked.map(({ call }) => call)).toStrictEqual(PAGE);
        expect(live().map(({ input }) => namedBy(input))).toStrictEqual([PAGE]);
    });

    test('a page that is left lets go of what it alone shows', async () => {
        // Given - the servers of a page beside two reads that stay
        const { live, store } = bench();
        heard(store.follow(wanted('settings.levels')));
        heard(store.follow(wanted('storage.show')));
        const leave = store.follow(wanted('servers.list'))(() => undefined);
        await Promise.resolve();
        leave();
        await Promise.resolve();

        // Then - the one watch names them no more
        expect(live().map(({ input }) => namedBy(input))).toStrictEqual([
            ['settings.levels', 'storage.show'],
        ]);
    });

    test('a read a person asks for again is asked, whatever is held, and is old until it is answered', async () => {
        // Given - the images told by the watch, then shown by the button that reads them again
        const { engine, store } = bench();
        const images = store.follow(wanted('images.list'));
        heard(images);
        await changed(engine, 'images.list', { answer: 'one' });
        const before = engine.of('images.list').length;
        const again: Read<unknown>[] = [];
        images((read) => {
            again.push(read);
        }, true);
        const [first] = again;
        engine
            .of('images.list')
            .at(-1)
            ?.tell(line({ answer: 'two' }));

        // Then - one more call, the old list dated meanwhile, then the new one
        expect(engine.of('images.list').length - before).toBe(1);
        expect(first).toMatchObject({ kept: true, value: 'one' });
        expect(last(again)).toMatchObject({ kept: false, value: 'two' });
    });

    test('a private read is held by nothing once no page shows it', async () => {
        // Given - the accounts of a machine, drawn then left
        const { engine, store } = bench();
        const accounts = store.follow(wanted('accounts.list', { loose: true }));
        const leave = accounts(() => undefined);
        engine.of('accounts.list')[0]?.tell(line({ answer: 'ada' }));
        leave();
        await Promise.resolve();

        // Then - shown again, it waits and is asked anew
        expect(heard(accounts)[0]).toStrictEqual({ kind: 'waiting' });
        expect(engine.of('accounts.list')).toHaveLength(2);
    });

    test('what a list still says after a change is the same value as before', async () => {
        // Given - two servers, one of which changes
        const { engine, store } = bench();
        const reads = heard(store.follow(wanted('servers.list')));
        const [web, api] = [
            { name: 'web', state: 'on' },
            { name: 'api', state: 'on' },
        ];
        await changed(engine, 'servers.list', { answer: [web, api] });
        const was = last(reads);
        await changed(engine, 'servers.list', { answer: [{ ...web, state: 'off' }, api] });
        const now = last(reads);

        // Then - the row that did not change is the very one drawn, and the other is new
        const rows = [was, now].map((read) => (read?.kind === 'read' ? rowsOf(read.value) : []));
        expect(rows[1]?.[1]).toBe(rows[0]?.[1]);
        expect(rows[1]?.[0]).not.toBe(rows[0]?.[0]);
        expect(rows[1]).toStrictEqual([{ name: 'web', state: 'off' }, api]);
    });
});
