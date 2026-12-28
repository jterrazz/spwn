import { describe, expect, test } from 'vitest';

import type { Read } from '../../../../application/fleet/read.ts';
import type { Wanted } from '../fact.ts';
import { factsOf } from '../facts.ts';
import {
    ABSENT,
    changed,
    clock,
    eyes,
    heard,
    holding,
    last,
    line,
    timeOf,
} from '../fleet/__tests__/bench.ts';
import { waitsOf } from '../transport.ts';
import { actsOf } from '../watched.ts';

type Drawn = readonly [unknown, boolean, string | undefined];

const drawn = (read: Read<unknown> | undefined): Drawn | undefined =>
    read?.kind === 'read' ? [read.value, read.kept, read.refresh?.kind] : undefined;

const wanted = (call: string, more: Partial<Wanted> = {}) => ({
    ...more,
    call,
    input: {},
    what: call,
});

function bench() {
    const [engine, timer, { see, visibility }] = [holding(), clock(), eyes()];
    const facts = factsOf({ timer, transport: engine.transport, visibility });
    return { engine, facts, see, timer };
}

const wants = (input: unknown): unknown => input;

describe('facts', () => {
    test('two reads on one page are one watch, and a change tells its own fact alone', async () => {
        // Given - the ports and the needs, each answered once by its ordinary call
        const { engine, facts } = bench();
        const [ports, needs] = [
            heard(facts(wanted('ports.list'))),
            heard(facts(wanted('needs.list'))),
        ];
        engine.of('ports.list')[0]?.tell(line({ answer: 'p1' }));
        engine.of('needs.list')[0]?.tell(line({ answer: 'n1' }));
        const before = needs.length;
        await changed(engine, 'ports.list', { answer: 'p2' });
        const told = needs.slice(before).map(drawn);
        await changed(engine, 'ports.list', { answer: 'p3' });

        // Then - one watch, no second call, and the needs say nothing new
        expect([engine.of('facts.watch').length, engine.asked.length]).toStrictEqual([1, 2]);
        expect(drawn(last(ports))).toStrictEqual(['p3', false, undefined]);
        expect(told.every((one) => one?.[0] === 'n1')).toBe(true);
        expect(drawn(last(needs))).toStrictEqual(['n1', false, undefined]);
    });

    test('a read a page adds is watched with the others, and the watch before it is hung up', async () => {
        // Given - the ports watched alone
        const { engine, facts } = bench();
        const ports = heard(facts(wanted('ports.list')));
        await Promise.resolve();

        // When - the page adds the needs, and later one read more
        heard(facts(wanted('needs.list')));
        await Promise.resolve();
        heard(facts(wanted('machines.list')));
        await changed(engine, 'ports.list', { answer: 'p1' });

        // Then - the engine is left with one watch, which names all three
        const live = engine.of('facts.watch').filter((one) => !one.hung());
        expect(live.map(({ input }) => input)).toMatchObject([{ want: { length: 3 } }]);
        expect(drawn(last(ports))).toStrictEqual(['p1', false, undefined]);
    });

    test('hidden, nothing is asked nor waited for; shown again, only what is missing by revision', async () => {
        // Given - the ports told at revision 7 of the run e1
        const { engine, facts, see, timer } = bench();
        const ports = heard(facts(wanted('ports.list')));
        await changed(engine, 'ports.list', { answer: 'p1' }, { rev: 7 });

        // When - the window is hidden for an hour, then shown
        see(false);
        const hung = engine.of('facts.watch').map((one) => one.hung());
        timer.pass(3_600_000);
        const asleep = engine.asked.length + engine.of('facts.watch').length;
        see(true);
        await Promise.resolve();

        // Then - the last answer is drawn dated, and one watch names the run and the revision
        expect([hung, asleep]).toStrictEqual([[true], 2]);
        expect(drawn(last(ports))).toStrictEqual(['p1', true, undefined]);
        expect(engine.asked).toHaveLength(1);
        expect(wants(engine.of('facts.watch').at(-1)?.input)).toStrictEqual({
            epoch: 'e1',
            want: ['{"call":"ports.list","input":{},"rev":7}'],
        });
        await changed(engine, 'needs.list', { answer: '' });
        expect(drawn(last(ports))).toStrictEqual(['p1', false, undefined]);
    });

    test('a first message that is whole within the same run leaves what it does not tell dated', async () => {
        // Given - the ports held at revision 7, and the window shown again
        const { engine, facts, see } = bench();
        const ports = heard(facts(wanted('ports.list')));
        await changed(engine, 'ports.list', { answer: 'p1' }, { rev: 7 });
        see(false);
        see(true);
        await Promise.resolve();

        // When - the engine of the same run says it never told that revision, then tells the fact
        const said = { epoch: 'e1', facts: [], gone: [], keys: ['ports.list'], whole: true };
        engine
            .of('facts.watch')
            .at(-1)
            ?.tell(line({ each: said }));
        const before = drawn(last(ports));
        await changed(engine, 'ports.list', { answer: 'p2' }, { rev: 2 });

        // Then - the old answer never passes for a true one, and the told one is
        expect(before).toStrictEqual(['p1', true, undefined]);
        expect(drawn(last(ports))).toStrictEqual(['p2', false, undefined]);
    });

    test('a fact a first message holds as stale is drawn dated until it is told again', async () => {
        // Given - the ports held, and the window shown again after an act elsewhere
        const { engine, facts, see } = bench();
        const ports = heard(facts(wanted('ports.list')));
        await changed(engine, 'ports.list', { answer: 'p1' }, { rev: 7 });
        see(false);
        see(true);

        // When - the first message holds it stale, then it is told once read, in the same words
        await changed(engine, 'ports.list', { answer: 'p1' }, { rev: 7, stale: true });
        const stale = drawn(last(ports));
        await changed(engine, 'ports.list', { answer: 'p1' }, { rev: 7 });

        // Then - it is dated at first, and true once told again
        expect(stale).toStrictEqual(['p1', true, undefined]);
        expect(drawn(last(ports))).toStrictEqual(['p1', false, undefined]);
    });

    test('a fact nobody looks at while the engine starts again is asked anew when it is shown', async () => {
        // Given - the needs told at revision 7 then left, and the ports that stay
        const { engine, facts } = bench();
        heard(facts(wanted('ports.list')));
        const leave = facts(wanted('needs.list'))(() => undefined);
        await changed(engine, 'needs.list', { answer: 'n1' }, { rev: 7 });
        leave();

        // When - another run of the engine tells the ports, then the needs are shown again
        await changed(engine, 'ports.list', { answer: 'p1' }, { epoch: 'e2', rev: 1 });
        const needs = heard(facts(wanted('needs.list')));
        await Promise.resolve();

        // Then - no revision of the run that ended is named, and what is held stays dated until it is told
        expect(wants(engine.of('facts.watch').at(-1)?.input)).toMatchObject({
            epoch: 'e2',
            want: [expect.any(String), '{"call":"needs.list","input":{},"rev":0}'],
        });
        expect(drawn(last(needs))?.slice(0, 2)).toStrictEqual(['n1', true]);
    });

    test('a list read before an act of this window never passes for the one after it', async () => {
        // Given - the machines told, then an act of this window answered
        const [engine, timer, acts] = [holding(), clock(), actsOf()];
        const facts = factsOf({ acts, timer, transport: engine.transport });
        const machines = heard(facts(wanted('machines.list', { acted: true })));
        await changed(engine, 'machines.list', { answer: 'm1' }, { at: timeOf(timer) });
        const before = timeOf(timer) + 5;
        timer.pass(10);
        acts.answered('machines.start');

        // When - a list read before that answer is told, then one read since
        await changed(engine, 'machines.list', { answer: 'm2' }, { at: before });
        const old = drawn(last(machines));
        timer.pass(10);
        await changed(engine, 'machines.list', { answer: 'm3' }, { at: timeOf(timer) });

        // Then - only the second is true
        expect(old?.slice(0, 2)).toStrictEqual(['m2', true]);
        expect(drawn(last(machines))).toStrictEqual(['m3', false, undefined]);
    });

    test('an engine cut off leaves the page, dated, and the watch comes back alone', async () => {
        // Given - the ports drawn, then the engine gone
        const { engine, facts, timer } = bench();
        const ports = heard(facts(wanted('ports.list')));
        await changed(engine, 'ports.list', { answer: 'p1' }, { rev: 7 });
        engine.of('facts.watch')[0]?.tell(ABSENT);
        const cut = drawn(last(ports));

        // When - the wait ends and the new run tells the fact
        timer.pass(60_000);
        await changed(engine, 'ports.list', { answer: 'p2' }, { epoch: 'e2', rev: 1 });

        // Then - nothing was emptied, and one more watch was opened
        expect(cut).toStrictEqual(['p1', true, 'unread']);
        expect(engine.of('facts.watch')).toHaveLength(2);
        expect(drawn(last(ports))).toStrictEqual(['p2', false, undefined]);
    });

    test('an answer that fails leaves what the page drew, dated, and the watch asks for it whole', async () => {
        // Given - the ports drawn from the watch, then read again
        const { engine, facts, timer } = bench();
        const follow = facts(wanted('ports.list'));
        const ports = heard(follow);
        await changed(engine, 'ports.list', { answer: 'p1' }, { rev: 7 });
        follow(() => undefined, true);
        engine
            .of('ports.list')
            .at(-1)
            ?.tell(line({ failure: { code: 'ports.unread', when: 'the disk is slow' } }));
        const failed = drawn(last(ports));

        // When - the stream breaks and opens again
        engine.of('facts.watch').at(-1)?.tell(ABSENT);
        timer.pass(60_000);
        await Promise.resolve();

        // Then - the old answer stays, and no revision of it is claimed
        expect(failed).toStrictEqual(['p1', true, 'unread']);
        expect(JSON.stringify(engine.of('facts.watch').at(-1)?.input)).not.toContain('7');
    });

    test.each([
        ['while the connection is cut', true],
        ['and the connection is cut before its answer', false],
    ])('a fact asked again %s is asked once more when it comes back', async (_, isCut) => {
        // Given - the ports told, and a connection that ends before or after the press
        const { engine, facts, timer } = bench();
        const follow = facts(wanted('ports.list'));
        const ports = heard(follow);
        const cut = (): void => {
            engine.of('facts.watch').at(-1)?.tell(ABSENT);
        };
        const press = (): void => {
            timer.pass(10);
            follow(() => undefined, true);
        };
        const waits = (): void => {
            timer.pass(60_000);
        };
        await changed(engine, 'ports.list', { answer: 'p1' }, { at: timeOf(timer), rev: 7 });
        for (const step of isCut ? [cut, press] : [press, cut, waits]) {
            step();
        }

        // When - the engine of the same run has nothing newer to tell, and answers the call
        await changed(engine, 'needs.list', { answer: '' });
        const before = drawn(last(ports));
        engine
            .of('ports.list')
            .findLast((one) => !one.hung())
            ?.tell(line({ answer: 'p1' }));

        // Then - what was held stays dated until then, and is true after
        expect(before?.slice(0, 2)).toStrictEqual(['p1', true]);
        expect(drawn(last(ports))).toStrictEqual(['p1', false, undefined]);
    });

    test('a fact whose read failed is asked again when a page shows it once more', async () => {
        // Given - the ports drawn, then told unread, beside a fact that keeps the watch open
        const { engine, facts } = bench();
        heard(facts(wanted('needs.list')));
        const leave = facts(wanted('ports.list'))(() => undefined);
        await changed(engine, 'ports.list', { answer: 'p1' }, { rev: 7 });
        const failure = { code: 'ports.unread', when: 'the disk is slow' };
        await changed(engine, 'ports.list', { failure }, { rev: 8 });
        leave();
        const { length } = engine.of('ports.list');

        // When - a page shows them again
        const ports = heard(facts(wanted('ports.list')));

        // Then - the call is asked, and its answer drawn
        expect(engine.of('ports.list')).toHaveLength(length + 1);
        engine
            .of('ports.list')
            .at(-1)
            ?.tell(line({ answer: 'p2' }));
        expect(drawn(last(ports))).toStrictEqual(['p2', false, undefined]);
    });

    test('a press is not answered by the failure it asks again after', async () => {
        // Given - the ports unread, and their button pressed
        const { engine, facts, timer } = bench();
        const ports = heard(facts(wanted('ports.list')));
        const start = timeOf(timer);
        const failure = { code: 'ports.unread', when: 'the disk is slow' };
        timer.pass(10_000);
        engine.of('ports.list')[0]?.tell(line({ failure }));
        const failed = last(ports);
        timer.pass(50);
        const press = failed?.kind === 'unread' ? failed.retry : undefined;
        press?.();

        // When - the watch tells that same failure a moment later
        await changed(engine, 'ports.list', { failure }, { at: start });
        const pressed = last(ports)?.kind;
        engine.of('ports.list').at(-1)?.tell(line({ failure }));

        // Then - the page waits for what was asked, and its own failure is said
        expect([failed?.kind, pressed, last(ports)?.kind]).toStrictEqual([
            'unread',
            'waiting',
            'unread',
        ]);
        expect(engine.of('ports.list')).toHaveLength(2);
    });

    test('a button pressed once its page left, or its window hid, asks nothing', () => {
        // Given - two reads that failed, each with its button
        const [engine, timer, { see, visibility }] = [holding(), clock(), eyes()];
        const facts = factsOf({ timer, transport: engine.transport, visibility });
        const presses: (() => void)[] = [];
        const shows = (call: string) =>
            facts(wanted(call))((read) => {
                presses.push(...(read.kind === 'unread' && read.retry ? [read.retry] : []));
            });
        const [leaves] = [shows('ports.list'), shows('rules.list')];
        const failure = { code: 'ports.unread', when: 'the disk is slow' };
        engine.of('ports.list')[0]?.tell(line({ failure }));
        engine.of('rules.list')[0]?.tell(line({ failure }));

        // When - one page leaves and the window hides, each before its button is pressed
        leaves?.();
        presses[0]?.();
        see(false);
        presses[1]?.();

        // Then - neither read is asked again
        expect(presses).toHaveLength(2);
        expect(
            [engine.of('ports.list'), engine.of('rules.list')].map((all) => all.length),
        ).toStrictEqual([1, 1]);
    });

    test('a wait is said for a page that says its waits, never for a quiet one', () => {
        // Given - a fact a quiet reader watches first
        const [engine, timer, { visibility }, waits] = [holding(), clock(), eyes(), waitsOf()];
        const facts = factsOf({ timer, transport: engine.transport, visibility, waits });
        const said: boolean[] = [];
        waits.waiting((read) => {
            said.push(read !== undefined);
        });
        heard(facts(wanted('checks.list', { quiet: true })));
        timer.pass(5000);
        const quiet = said.some(Boolean);

        // When - a page that says its waits shows another
        heard(facts(wanted('rules.list')));
        timer.pass(5000);

        // Then - the first said nothing, and the second did
        expect([quiet, said.some(Boolean)]).toStrictEqual([false, true]);
    });
});
