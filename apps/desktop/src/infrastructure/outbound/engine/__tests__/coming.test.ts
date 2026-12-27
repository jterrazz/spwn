import { describe, expect, test } from 'vitest';

import type { Pending } from '../../../../application/fleet/read.ts';
import { once } from '../deadline.ts';
import { clock, holding, line } from '../fleet/__tests__/bench.ts';
import { waitsOf } from '../transport.ts';

const CALL = 'machinefile.plan';
const failing = (code: string) => line({ failure: { code, type: 'failed', when: 'not yet' } });
const coming = failing('plugins.list-downloading');
const WORDS = "Downloading Ubuntu's list of software.";

function reading() {
    const engine = holding();
    const timer = clock();
    const waits = waitsOf();
    const leaving = new AbortController();
    const said: (Pending | undefined)[] = [];
    waits.waiting((read) => {
        said.push(read);
    });
    const read = once(
        { timer, transport: engine.transport, waits },
        { call: CALL, input: { machine: 'lab' }, word: {} },
        { signal: leaving.signal, reopen: () => undefined },
    );
    const refuse = (after: number): void => {
        timer.pass(after);
        engine.of(CALL).at(-1)?.tell(coming);
    };
    return { asked: () => engine.of(CALL), leaving, read, refuse, said, timer };
}

describe('coming', () => {
    test('a plan that waits for the list is asked again by itself until it passes', async () => {
        // Given - two tries of fifteen seconds that find the list still coming
        const { asked, read, refuse, said, timer } = reading();
        refuse(15_000);
        refuse(15_000);
        timer.pass(5000);
        const shown = said.at(-1);
        asked()
            .at(-1)
            ?.tell(line({ answer: { steps: [] } }));

        // Then - one line with no button, one call at a time, and the answer
        expect(shown).toMatchObject({ kind: 'waiting', acting: WORDS });
        expect(shown?.retry).toBeUndefined();
        expect(asked().map((one) => one.hung())).toStrictEqual([true, true, true]);
        await expect(read).resolves.toMatchObject({ kind: 'answer' });
        expect(said.at(-1)).toBeUndefined();
    });

    test('a reader that draws the wait itself is told it, and no other notice is', () => {
        // Given - the page of a setup, which leaves nothing to ask again
        const engine = holding();
        const timer = clock();
        const waits = waitsOf();
        const [shared, own]: [(Pending | undefined)[], string[]] = [[], []];
        waits.waiting((read) => {
            shared.push(read);
        });
        void once(
            { timer, transport: engine.transport, waits },
            { call: CALL, input: { machine: 'lab' }, word: {} },
            {
                coming: (says) => {
                    own.push(says);
                },
            },
        );
        timer.pass(1500);
        engine.of(CALL)[0]?.tell(coming);
        timer.pass(5000);

        // Then - it is said in one place
        expect(own).toStrictEqual([WORDS.slice(0, -1)]);
        expect(shared.filter(Boolean)).toStrictEqual([]);
        expect(engine.of(CALL)).toHaveLength(2);
    });

    test('an act refused for that list is told so, and never sent twice', async () => {
        // Given - an installation refused because the list still comes
        const engine = holding();
        const timer = clock();
        const read = once(
            { timer, transport: engine.transport, waits: waitsOf() },
            { call: 'machinefile.apply', input: { machine: 'lab' }, word: { confirmed: true } },
        );
        timer.pass(1500);
        engine.of('machinefile.apply')[0]?.tell(coming);
        timer.pass(60_000);

        // Then - only a person repeats an act
        await expect(read).resolves.toMatchObject({
            failure: { code: 'plugins.list-downloading' },
        });
        expect(engine.of('machinefile.apply')).toHaveLength(1);
    });

    test('an engine that answers at once is not asked in a loop', () => {
        // Given - a try refused with no wait
        const { asked, refuse, timer } = reading();
        refuse(0);
        const before = asked().length;
        timer.pass(1000);

        // Then - the next one waits its second
        expect([before, asked().length]).toStrictEqual([1, 2]);
    });

    test.each([0, 15_000])('leaving after a try of %i ms ends the wait', async (after) => {
        // Given - a reader who leaves while the list comes
        const { asked, leaving, read, refuse, said, timer } = reading();
        refuse(after);
        leaving.abort();
        const count = asked().length;
        timer.pass(60_000);

        // Then - nothing more is asked or said
        await expect(read).resolves.toMatchObject({ kind: 'lost' });
        expect(asked()).toHaveLength(count);
        expect(said.at(-1)).toBeUndefined();
    });

    test('another failure ends the wait', async () => {
        // Given - a list that fails for good
        const failed = reading();
        failed.refuse(15_000);
        failed.asked().at(-1)?.tell(failing('plugins.step-failed'));

        // Then - it is said as any failure is
        await expect(failed.read).resolves.toMatchObject({
            failure: { code: 'plugins.step-failed' },
        });
        expect(failed.asked()).toHaveLength(2);
    });

    test('a list that never comes is given up after half an hour', async () => {
        // Given - tries of fifteen seconds, more of them than half an hour holds
        const { asked, read, refuse } = reading();
        for (let tries = 0; tries < 130; tries += 1) {
            refuse(15_000);
        }

        // Then - the reader is told, and nothing is asked after
        await expect(read).resolves.toMatchObject({
            failure: { code: 'plugins.list-downloading' },
        });
        expect(asked()).toHaveLength(120);
    });
});
